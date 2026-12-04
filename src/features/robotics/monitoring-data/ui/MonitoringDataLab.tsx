'use client';

import { useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { EvidenceChip, PracticeSimulationChip, Sources } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { getCellStatus } from '../../safety-procedures/engine/cell';
import {
    CALCULATION_ASSUMPTIONS,
    DATA_ORIGIN_NOTE,
    MONITORING_NOTES,
    TUTOR_LIMITS,
    getModuleLinks,
    getNotes,
    type NoteTopic,
} from '../content';
import {
    ALARM_CATEGORIES,
    ALARM_COMPONENTS,
    ALARM_STATUSES,
    CELLS,
    DEFAULT_FILTERS,
    EVENT_TYPE_LABEL,
    LONG_CYCLE_FACTOR,
    LONG_CYCLE_LIMIT_MS,
    RANGES,
    SEVERITIES,
    STATUS_LABEL,
    alarmDetail,
    buildExports,
    cycleDetail,
    getMonitoringView,
    hasActiveFilters,
    isLongCycle,
    type AlarmRow,
    type ExportFile,
    type Filters,
    type KpiCategory,
    type RangeId,
} from '../engine/analytics';
import {
    EXERCISE_OEE_INPUT,
    MONITORING_EXERCISES,
    evaluateExercise,
    getAnswerKey,
    type ExerciseResult,
} from '../engine/exercises';
import { OEE_COMPONENT_LABEL, lowestComponent, percent } from '../engine/oee';
import {
    CELL_ID,
    IDEAL_CYCLE_MS,
    MONITORING_NOTICE,
    PROGRAM_NAME,
    clockOf,
    createProduction,
    getPracticeRun,
    isProducing,
    productionReducer,
    type CycleRecord,
    type CycleStatus,
    type MonitoringEvent,
} from '../engine/production';
import { BarChart, LineChart, type Bar } from './MonitoringCharts';

type LabTab = 'overview' | 'oee' | 'alarms' | 'cycles' | 'history' | 'exercises';
type DataSourceId = 'practice' | 'live';

const TABS: { id: LabTab; label: string; topic: NoteTopic }[] = [
    { id: 'overview', label: 'Dashboard', topic: 'overview' },
    { id: 'oee', label: 'OEE monitoring', topic: 'oee' },
    { id: 'alarms', label: 'Alarm log', topic: 'alarms' },
    { id: 'cycles', label: 'Cycle-time analysis', topic: 'cycles' },
    { id: 'history', label: 'History & events', topic: 'history' },
    { id: 'exercises', label: 'Guided exercises', topic: 'overview' },
];

const SEVERITY_TONE: Record<string, string> = {
    critical: 'bg-bad-soft text-bad',
    high: 'bg-warn-soft text-warn',
    medium: 'bg-accent-soft text-accent',
    low: 'bg-sunk text-muted',
};

const ALARM_STATUS_TONE: Record<string, string> = {
    active: 'bg-bad-soft text-bad',
    acknowledged: 'bg-warn-soft text-warn',
    cleared: 'bg-accent-soft text-accent',
    historical: 'bg-sunk text-muted',
};

const fmtSec = (ms: number | null): string => (ms === null ? 'No data' : `${(ms / 1000).toFixed(1)} s`);
const fmtClock = (ms: number): string => `T+${(ms / 1000).toFixed(1)} s`;
const fmtPct = (v: number | null): string => percent(v, 'No data');

function Panel({ title, children, aside, id }: { title: string; children: ReactNode; aside?: ReactNode; id: string }) {
    return (
        <section className="card p-4 space-y-3 min-w-0" aria-labelledby={id}>
            <div className="flex flex-wrap items-center gap-2">
                <h2 id={id} className="font-extrabold text-[16px] flex-1 min-w-0">
                    {title}
                </h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

function KpiCard({
    label,
    value,
    detail,
    highlight,
    tone,
}: {
    label: string;
    value: string;
    detail?: string;
    highlight?: boolean;
    tone?: string;
}) {
    return (
        <div className={`rounded-lg border p-3 min-w-0 ${highlight ? 'border-accent bg-accent-soft' : 'border-line bg-sunk'}`}>
            <div className="text-[12px] text-muted">{label}</div>
            <div className={`mt-1 text-xl font-extrabold tabular-nums ${tone ?? ''}`}>{value}</div>
            {detail && <div className="mt-0.5 text-[12px] text-muted">{detail}</div>}
        </div>
    );
}

function triggerCsvDownload(file: ExportFile): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    try {
        const blob = new Blob([file.content], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        return true;
    } catch {
        return false;
    }
}

export function MonitoringDataLab() {
    const { mode, setTopic } = useModuleShell();
    const [tab, setTab] = useState<LabTab>('overview');
    const [dataSource, setDataSource] = useState<DataSourceId>('practice');
    const [liveState, dispatch] = useReducer(productionReducer, undefined, createProduction);
    const [liveRunning, setLiveRunning] = useState(false);
    const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
    const [selectedAlarmId, setSelectedAlarmId] = useState<string | null>(null);
    const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
    const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
    const [exportStatus, setExportStatus] = useState<string | null>(null);
    const [lastMode, setLastMode] = useState(mode);

    // Guided exercises state
    const [activeExerciseId, setActiveExerciseId] = useState<string>(MONITORING_EXERCISES[0].id);
    const [answersByExercise, setAnswersByExercise] = useState<Record<string, Record<string, string>>>({});
    const [resultsByExercise, setResultsByExercise] = useState<Record<string, ExerciseResult | null>>({});

    // Mode bar integration: switch to relevant tab when user changes mode
    if (mode !== lastMode) {
        setLastMode(mode);
        if (mode === 'fault-finding') setTab('alarms');
        else if (mode === 'optimise') setTab('oee');
        else if (mode === 'operate') {
            setDataSource('live');
            setTab('overview');
        }
    }

    // Live simulation ticker (when running in Live session)
    useEffect(() => {
        if (dataSource !== 'live' || !liveRunning || liveState.paused) return;
        const id = window.setInterval(() => {
            dispatch({ type: 'tick', seconds: 0.2 });
        }, 200);
        return () => window.clearInterval(id);
    }, [dataSource, liveRunning, liveState.paused]);

    const practiceState = useMemo(() => getPracticeRun(), []);
    const activeState = dataSource === 'practice' ? practiceState : liveState;
    const view = useMemo(() => getMonitoringView(activeState, filters), [activeState, filters]);

    // Sync AI Tutor topic with current tab
    useEffect(() => {
        const label = TABS.find((t) => t.id === tab)?.label ?? 'Dashboard';
        setTopic(`Monitoring & Data Lab: ${label} (${dataSource === 'practice' ? 'Practice production run' : 'Live session'})`);
    }, [tab, dataSource, setTopic]);

    const selectedCellName =
        filters.cellId === 'all'
            ? 'All cells (Practice robot cell 1)'
            : CELLS.find((c) => c.id === filters.cellId)?.name ?? `${filters.cellId} (No data source)`;

    const monitoringStatus =
        dataSource === 'practice'
            ? 'Recorded simulation run'
            : liveState.paused
              ? 'Paused'
              : liveRunning
                ? 'Live collecting'
                : 'Standby';

    const cellStatus = getCellStatus(activeState.cell);
    const producing = isProducing(activeState.cell);

    const selectedAlarm: AlarmRow | null = useMemo(() => {
        if (!view.alarmRows.length) return null;
        return view.alarmRows.find((r) => r.record.id === selectedAlarmId) ?? view.alarmRows[0];
    }, [view.alarmRows, selectedAlarmId]);

    const selectedAlarmContext = useMemo(() => {
        return selectedAlarm ? alarmDetail(activeState, selectedAlarm) : null;
    }, [activeState, selectedAlarm]);

    const selectedCycle: CycleRecord | null = useMemo(() => {
        if (!view.cycles.length) return null;
        return view.cycles.find((c) => c.id === selectedCycleId) ?? view.cycles[view.cycles.length - 1];
    }, [view.cycles, selectedCycleId]);

    const selectedCycleContext = useMemo(() => {
        return selectedCycle ? cycleDetail(activeState, selectedCycle) : null;
    }, [activeState, selectedCycle]);

    const selectedEvent: MonitoringEvent | null = useMemo(() => {
        if (!view.timeline.length) return null;
        return view.timeline.find((e) => e.id === selectedEventId) ?? view.timeline[view.timeline.length - 1];
    }, [view.timeline, selectedEventId]);

    const exportsMap = useMemo(() => buildExports(view), [view]);

    const handleExport = (kind: 'alarms' | 'cycles' | 'oee' | 'events') => {
        const file = exportsMap[kind];
        const ok = triggerCsvDownload(file);
        setExportStatus(
            ok
                ? `Exported ${file.filename} (${file.rows} data row${file.rows === 1 ? '' : 's'}) matching current filters.`
                : `Export failed: browser download is unavailable in this environment.`
        );
    };

    const currentTopic = TABS.find((t) => t.id === tab)?.topic ?? 'overview';
    const topicNotes = useMemo(() => getNotes(currentTopic), [currentTopic]);
    const moduleLinks = useMemo(() => getModuleLinks(), []);

    // Chart series
    const trendLabels = view.trend.map((p) => `${Math.round(p.fromMs / 1000)}-${Math.round(p.toMs / 1000)}s`);
    const oeeSeries = [
        { id: 'oee', label: 'OEE', values: view.trend.map((p) => (p.oee === null ? null : p.oee * 100)), slot: 0 },
        { id: 'avail', label: 'Availability', values: view.trend.map((p) => (p.availability === null ? null : p.availability * 100)), slot: 1 },
        { id: 'perf', label: 'Performance', values: view.trend.map((p) => (p.performance === null ? null : p.performance * 100)), slot: 2 },
        { id: 'qual', label: 'Quality', values: view.trend.map((p) => (p.quality === null ? null : p.quality * 100)), slot: 3 },
    ];

    const completedCycles = view.cycles.filter((c) => c.status === 'completed');
    const cycleTrendLabels = completedCycles.map((c) => c.id);
    const cycleTrendSeries = [
        { id: 'cycle', label: 'Cycle duration', values: completedCycles.map((c) => c.durationMs / 1000), slot: 0 },
    ];
    const maxCycleSec = Math.max(10, Math.ceil(((view.cycleStats.maxMs ?? IDEAL_CYCLE_MS) / 1000) * 1.15));

    const cycleBars: Bar[] = completedCycles.map((c) => ({
        label: c.id,
        value: c.durationMs / 1000,
        flagged: isLongCycle(c),
        detail: `Min speed ${c.minSpeedPercent} % · ${c.unit ?? 'no unit'}`,
    }));

    const histogramBars: Bar[] = view.histogram.map((h) => ({
        label: `${(h.fromMs / 1000).toFixed(1)}s`,
        value: h.count,
        detail: `${(h.fromMs / 1000).toFixed(1)}–${(h.toMs / 1000).toFixed(1)} s`,
    }));

    const componentBars: Bar[] = [
        { label: 'Availability', value: view.oee.availability === null ? 0 : view.oee.availability * 100, detail: fmtPct(view.oee.availability) },
        { label: 'Performance', value: view.oee.performance === null ? 0 : view.oee.performance * 100, detail: fmtPct(view.oee.performance) },
        { label: 'Quality', value: view.oee.quality === null ? 0 : view.oee.quality * 100, detail: fmtPct(view.oee.quality) },
        { label: 'OEE', value: view.oee.oee === null ? 0 : view.oee.oee * 100, flagged: true, detail: fmtPct(view.oee.oee) },
    ];

    const alarmFreqBars: Bar[] = view.alarms.frequency.map((f) => ({
        label: `${Math.round(f.fromMs / 1000)}s`,
        value: f.count,
        detail: `${Math.round(f.fromMs / 1000)}–${Math.round(f.toMs / 1000)} s`,
    }));

    const activeExercise = MONITORING_EXERCISES.find((e) => e.id === activeExerciseId) ?? MONITORING_EXERCISES[0];
    const exerciseKey = useMemo(() => getAnswerKey(activeExercise.id, practiceState), [activeExercise.id, practiceState]);
    const exerciseAnswers = answersByExercise[activeExercise.id] ?? {};
    const exerciseResult = resultsByExercise[activeExercise.id] ?? null;

    const lowestFactor = lowestComponent(view.oee);

    return (
        <div className="space-y-5">
            {/* Header & Data Source Banner */}
            <section className="card p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <PracticeSimulationChip />
                            <span className="chip bg-sunk text-[12px]">{monitoringStatus}</span>
                            <span className="chip bg-sunk text-[12px]">
                                Clock: {fmtClock(clockOf(activeState))}
                            </span>
                        </div>
                        <p className="text-[13px] text-muted">{MONITORING_NOTICE}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor="mon-source" className="text-[12px] font-semibold text-muted">
                            Data source:
                        </label>
                        <select
                            id="mon-source"
                            value={dataSource}
                            onChange={(e) => setDataSource(e.target.value as DataSourceId)}
                            className="rounded-lg border border-line bg-sunk px-2.5 py-1.5 text-[13px]"
                        >
                            <option value="practice">Practice production run (7 min simulation)</option>
                            <option value="live">Live cell session (interactive)</option>
                        </select>
                        <button
                            type="button"
                            onClick={() => dispatch({ type: 'tick', seconds: dataSource === 'live' ? 0.2 : 0 })}
                            className="btn text-[13px]"
                        >
                            Refresh
                        </button>
                    </div>
                </div>

                {/* Status Metadata Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[12px]">
                    <div className="rounded-lg border border-line bg-sunk px-3 py-2">
                        <span className="text-muted">Selected production cell: </span>
                        <span className="font-semibold">{selectedCellName}</span>
                    </div>
                    <div className="rounded-lg border border-line bg-sunk px-3 py-2">
                        <span className="text-muted">Time range: </span>
                        <span className="font-semibold">
                            {RANGES.find((r) => r.id === filters.rangeId)?.label} ({fmtClock(view.window.fromMs)} – {fmtClock(view.window.toMs)})
                        </span>
                    </div>
                    <div className="rounded-lg border border-line bg-sunk px-3 py-2">
                        <span className="text-muted">Cell state: </span>
                        <span className="font-semibold">
                            {cellStatus} ({producing ? 'producing' : 'idle / stopped'})
                        </span>
                    </div>
                    <div className="rounded-lg border border-line bg-sunk px-3 py-2">
                        <span className="text-muted">Data-source status: </span>
                        <span className="font-semibold">
                            {view.cellKnown ? `Connected (${PROGRAM_NAME})` : 'No data source for selected cell'}
                        </span>
                    </div>
                </div>

                {/* Live Session Controls */}
                {dataSource === 'live' && (
                    <div className="rounded-lg border border-line bg-sunk p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold">Live Cell Controls (Practice simulation)</span>
                            <span className="text-[12px] text-muted">
                                Drive the simulated robot cell to generate real cycles, alarms, and downtime.
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => {
                                    dispatch({ type: 'cell', action: { type: 'start-cycle' } });
                                    setLiveRunning(true);
                                }}
                            >
                                Start cycle
                            </button>
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => dispatch({ type: 'cell', action: { type: 'stop-cycle' } })}
                            >
                                Stop cycle
                            </button>
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => dispatch({ type: 'cell', action: { type: 'press-estop', id: 'panel' } })}
                            >
                                Press E-Stop
                            </button>
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => {
                                    dispatch({ type: 'cell', action: { type: 'release-estop', id: 'panel' } });
                                    dispatch({ type: 'cell', action: { type: 'request-reset' } });
                                    dispatch({ type: 'cell', action: { type: 'return-home' } });
                                }}
                            >
                                Release &amp; Reset
                            </button>
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => dispatch({ type: 'set-quality-fault', on: !activeState.qualityFault })}
                            >
                                {activeState.qualityFault ? 'Clear quality fault' : 'Inject quality fault'}
                            </button>
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => dispatch({ type: 'set-air-pressure', ok: !activeState.cell.machine.airPressureOk })}
                            >
                                {activeState.cell.machine.airPressureOk ? 'Drop air pressure' : 'Restore air pressure'}
                            </button>
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => dispatch({ type: 'planned-stop' })}
                            >
                                Declare planned stop
                            </button>
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => dispatch({ type: 'advance', seconds: 15 })}
                            >
                                Advance +15 s
                            </button>
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => dispatch({ type: 'set-paused', paused: !liveState.paused })}
                            >
                                {liveState.paused ? 'Resume monitoring' : 'Pause monitoring'}
                            </button>
                            <button
                                type="button"
                                className="btn text-[12px]"
                                onClick={() => {
                                    setLiveRunning(false);
                                    dispatch({ type: 'reset' });
                                }}
                            >
                                Reset live session
                            </button>
                        </div>
                    </div>
                )}

                {/* Navigation Sub-tabs */}
                <div className="flex flex-wrap gap-2 pt-1" role="tablist" aria-label="Monitoring sections">
                    {TABS.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={tab === t.id}
                            onClick={() => setTab(t.id)}
                            className={`btn text-[13px] ${tab === t.id ? 'border-accent bg-accent-soft font-semibold' : ''}`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </section>

            {/* Reusable Data Exploration & Filter Bar */}
            {tab !== 'exercises' && (
                <section className="card p-4 space-y-3" aria-label="Data exploration filters">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[13px] font-bold">Filters &amp; Export</span>
                        <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => handleExport('oee')} className="btn text-[12px]">
                                Export OEE CSV
                            </button>
                            <button type="button" onClick={() => handleExport('alarms')} className="btn text-[12px]">
                                Export Alarms CSV
                            </button>
                            <button type="button" onClick={() => handleExport('cycles')} className="btn text-[12px]">
                                Export Cycles CSV
                            </button>
                            <button type="button" onClick={() => handleExport('events')} className="btn text-[12px]">
                                Export Events CSV
                            </button>
                            {hasActiveFilters(filters) && (
                                <button
                                    type="button"
                                    onClick={() => setFilters(DEFAULT_FILTERS)}
                                    className="btn text-[12px]"
                                >
                                    Clear filters
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-2 text-[12px]">
                        <div>
                            <label htmlFor="f-range" className="block text-muted mb-1">Time range</label>
                            <select
                                id="f-range"
                                value={filters.rangeId}
                                onChange={(e) => setFilters({ ...filters, rangeId: e.target.value as RangeId })}
                                className="w-full rounded-lg border border-line bg-sunk px-2 py-1.5"
                            >
                                {RANGES.map((r) => (
                                    <option key={r.id} value={r.id}>{r.label}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="f-cell" className="block text-muted mb-1">Production cell</label>
                            <select
                                id="f-cell"
                                value={filters.cellId}
                                onChange={(e) => setFilters({ ...filters, cellId: e.target.value })}
                                className="w-full rounded-lg border border-line bg-sunk px-2 py-1.5"
                            >
                                <option value="all">All cells</option>
                                {CELLS.map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                                <option value="cell-2">Cell 2 (unintegrated)</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="f-sev" className="block text-muted mb-1">Alarm severity</label>
                            <select
                                id="f-sev"
                                value={filters.severity}
                                onChange={(e) => setFilters({ ...filters, severity: e.target.value as Filters['severity'] })}
                                className="w-full rounded-lg border border-line bg-sunk px-2 py-1.5"
                            >
                                <option value="all">All severities</option>
                                {SEVERITIES.map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="f-status" className="block text-muted mb-1">Alarm status</label>
                            <select
                                id="f-status"
                                value={filters.status}
                                onChange={(e) => setFilters({ ...filters, status: e.target.value as Filters['status'] })}
                                className="w-full rounded-lg border border-line bg-sunk px-2 py-1.5"
                            >
                                <option value="all">All statuses</option>
                                {ALARM_STATUSES.map((s) => (
                                    <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="f-comp" className="block text-muted mb-1">Component</label>
                            <select
                                id="f-comp"
                                value={filters.component}
                                onChange={(e) => setFilters({ ...filters, component: e.target.value })}
                                className="w-full rounded-lg border border-line bg-sunk px-2 py-1.5"
                            >
                                <option value="all">All components</option>
                                {ALARM_COMPONENTS.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="f-cat" className="block text-muted mb-1">Alarm category</label>
                            <select
                                id="f-cat"
                                value={filters.category}
                                onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                                className="w-full rounded-lg border border-line bg-sunk px-2 py-1.5"
                            >
                                <option value="all">All categories</option>
                                {ALARM_CATEGORIES.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="f-cycle" className="block text-muted mb-1">Cycle status</label>
                            <select
                                id="f-cycle"
                                value={filters.cycleStatus}
                                onChange={(e) => setFilters({ ...filters, cycleStatus: e.target.value as CycleStatus | 'all' })}
                                className="w-full rounded-lg border border-line bg-sunk px-2 py-1.5"
                            >
                                <option value="all">All cycles</option>
                                <option value="completed">Completed</option>
                                <option value="stopped">Stopped</option>
                                <option value="aborted">Aborted</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="f-kpi" className="block text-muted mb-1">KPI focus</label>
                            <select
                                id="f-kpi"
                                value={filters.kpi}
                                onChange={(e) => setFilters({ ...filters, kpi: e.target.value as KpiCategory })}
                                className="w-full rounded-lg border border-line bg-sunk px-2 py-1.5"
                            >
                                <option value="all">All KPIs</option>
                                <option value="oee">OEE</option>
                                <option value="availability">Availability</option>
                                <option value="performance">Performance</option>
                                <option value="quality">Quality</option>
                            </select>
                        </div>
                    </div>

                    {exportStatus && (
                        <p className="text-[12px] text-muted" role="status">{exportStatus}</p>
                    )}
                </section>
            )}

            {/* Missing Cell Data Source State */}
            {!view.cellKnown && tab !== 'exercises' && (
                <section className="card p-6 text-center space-y-2">
                    <p className="font-bold text-[15px]">No data source for {filters.cellId}</p>
                    <p className="text-[13px] text-muted">
                        This platform currently simulates one robot cell ({CELL_ID}). Unintegrated cells report empty metrics rather than borrowing figures from another cell.
                    </p>
                    <div>
                        <button type="button" onClick={() => setFilters({ ...filters, cellId: 'all' })} className="btn text-[13px]">
                            Switch to all available cells
                        </button>
                    </div>
                </section>
            )}

            {/* TAB 1: MAIN MONITORING DASHBOARD */}
            {tab === 'overview' && (
                <div className="space-y-5">
                    {/* Top section: Production KPI cards */}
                    <Panel id="kpi-overview" title="Production KPI Overview" aside={<PracticeSimulationChip />}>
                        {!view.hasProduction ? (
                            <p className="text-[14px] text-muted">
                                No production has started in this session yet. Start a cycle or advance the simulation to collect Availability, Performance, Quality, OEE, and cycle-time data.
                            </p>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <KpiCard
                                    label="Availability"
                                    value={fmtPct(view.oee.availability)}
                                    detail={`${fmtSec(view.oee.operatingTimeMs)} / ${fmtSec(view.oee.plannedTimeMs)}`}
                                    highlight={filters.kpi === 'availability'}
                                />
                                <KpiCard
                                    label="Performance"
                                    value={fmtPct(view.oee.performance)}
                                    detail={`Ideal ${fmtSec(view.oee.idealCycleMs)} · ${view.oee.totalUnits} units`}
                                    highlight={filters.kpi === 'performance'}
                                />
                                <KpiCard
                                    label="Quality"
                                    value={fmtPct(view.oee.quality)}
                                    detail={`${view.oee.goodUnits} good / ${view.oee.rejectedUnits} rejected`}
                                    highlight={filters.kpi === 'quality'}
                                />
                                <KpiCard
                                    label="Overall OEE"
                                    value={fmtPct(view.oee.oee)}
                                    detail={lowestFactor ? `Lowest: ${OEE_COMPONENT_LABEL[lowestFactor]}` : 'A × P × Q'}
                                    highlight={filters.kpi === 'oee'}
                                />
                                <KpiCard
                                    label="Total production cycles"
                                    value={String(view.cycleStats.recorded)}
                                    detail={`${view.cycleStats.count} completed`}
                                />
                                <KpiCard
                                    label="Completed units"
                                    value={String(view.oee.totalUnits)}
                                    detail={`${view.oee.goodUnits} good`}
                                />
                                <KpiCard
                                    label="Active alarms"
                                    value={String(view.activeAlarmsNow)}
                                    detail={`${view.alarms.total} in selected range`}
                                    tone={view.activeAlarmsNow > 0 ? 'text-bad' : ''}
                                />
                                <KpiCard
                                    label="Average cycle time"
                                    value={fmtSec(view.cycleStats.averageMs)}
                                    detail={`Min ${fmtSec(view.cycleStats.minMs)} · Max ${fmtSec(view.cycleStats.maxMs)}`}
                                />
                            </div>
                        )}
                    </Panel>

                    {/* Centre section: OEE trend, Cycle-time trend, Component comparison */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <Panel id="dash-oee-trend" title="OEE & Component Trends">
                            <LineChart
                                name="OEE trend"
                                series={oeeSeries}
                                xLabels={trendLabels}
                                yMax={100}
                                unit="%"
                                format={(v) => `${v.toFixed(1)} %`}
                            />
                        </Panel>
                        <Panel id="dash-cycle-trend" title="Cycle-Time Trend">
                            <LineChart
                                name="Cycle-time trend"
                                series={cycleTrendSeries}
                                xLabels={cycleTrendLabels}
                                yMax={maxCycleSec}
                                unit="s"
                                format={(v) => `${v.toFixed(1)} s`}
                            />
                        </Panel>
                    </div>

                    <Panel id="dash-perf-comp" title="Production Performance Comparison">
                        <BarChart
                            name="OEE component comparison"
                            bars={componentBars}
                            unit="%"
                            format={(v) => `${v.toFixed(1)} %`}
                            flaggedLabel="Overall OEE"
                        />
                    </Panel>

                    {/* Bottom section: Recent alarms, Production activity, Event history */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <Panel id="dash-recent-alarms" title="Recent Alarm Events" aside={<button type="button" onClick={() => setTab('alarms')} className="btn text-[12px]">View all</button>}>
                            {view.alarmRows.length === 0 ? (
                                <p className="text-[13px] text-muted">No alarm events match the current filters.</p>
                            ) : (
                                <ul className="space-y-2 text-[13px]">
                                    {view.alarmRows.slice(0, 5).map((r) => (
                                        <li key={r.record.id} className="rounded-lg border border-line bg-sunk p-2.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold">{r.record.id}: {r.record.title}</span>
                                                <span className={`chip text-[11px] ${SEVERITY_TONE[r.record.severity]}`}>{r.record.severity}</span>
                                            </div>
                                            <div className="text-[12px] text-muted mt-0.5">
                                                {r.component} · {fmtClock(r.record.raisedAtMs)} · {STATUS_LABEL[r.status]}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>

                        <Panel id="dash-prod-activity" title="Recent Production Cycles" aside={<button type="button" onClick={() => setTab('cycles')} className="btn text-[12px]">View all</button>}>
                            {view.cycles.length === 0 ? (
                                <p className="text-[13px] text-muted">No production cycles match the current filters.</p>
                            ) : (
                                <ul className="space-y-2 text-[13px]">
                                    {[...view.cycles].reverse().slice(0, 5).map((c) => (
                                        <li key={c.id} className="rounded-lg border border-line bg-sunk p-2.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold">{c.id} ({c.status})</span>
                                                <span className="font-semibold tabular-nums">{fmtSec(c.durationMs)}</span>
                                            </div>
                                            <div className="text-[12px] text-muted mt-0.5">
                                                {fmtClock(c.startMs)} → {fmtClock(c.endMs)} · {c.unit ?? 'no unit'}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>

                        <Panel id="dash-event-history" title="Machine Event History" aside={<button type="button" onClick={() => setTab('history')} className="btn text-[12px]">View all</button>}>
                            {view.timeline.length === 0 ? (
                                <p className="text-[13px] text-muted">No events recorded in the selected range.</p>
                            ) : (
                                <ul className="space-y-2 text-[13px]">
                                    {[...view.timeline].reverse().slice(0, 5).map((e) => (
                                        <li key={e.id} className="rounded-lg border border-line bg-sunk p-2.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold">{EVENT_TYPE_LABEL[e.type]}</span>
                                                <span className="text-[12px] text-muted tabular-nums">{fmtClock(e.atMs)}</span>
                                            </div>
                                            <div className="text-[12px] text-muted mt-0.5">{e.message}</div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>
                </div>
            )}

            {/* TAB 2: OEE MONITORING */}
            {tab === 'oee' && (
                <div className="space-y-5">
                    <Panel id="oee-calc" title="OEE Calculation Breakdown" aside={<PracticeSimulationChip />}>
                        <p className="text-[14px]">
                            <strong>OEE = Availability × Performance × Quality</strong>. Missing inputs are never replaced with zeroes; any component lacking valid inputs displays <em>No data</em>.
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="rounded-lg border border-line bg-sunk p-3 space-y-1 text-[13px]">
                                <div className="font-bold">Availability: {fmtPct(view.oee.availability)}</div>
                                <p className="text-muted">Operating time / Planned production time</p>
                                <div>Planned production: <span className="font-semibold tabular-nums">{fmtSec(view.oee.plannedTimeMs)}</span></div>
                                <div>Operating time: <span className="font-semibold tabular-nums">{fmtSec(view.oee.operatingTimeMs)}</span></div>
                                <div>Downtime: <span className="font-semibold tabular-nums">{fmtSec(view.oee.downtimeMs)}</span></div>
                                <div>Planned stops excluded: <span className="font-semibold tabular-nums">{fmtSec(view.totals.plannedStopMs)}</span></div>
                            </div>
                            <div className="rounded-lg border border-line bg-sunk p-3 space-y-1 text-[13px]">
                                <div className="font-bold">Performance: {fmtPct(view.oee.performance)}</div>
                                <p className="text-muted">(Ideal cycle × Total units) / Operating time</p>
                                <div>Ideal cycle time: <span className="font-semibold tabular-nums">{fmtSec(view.oee.idealCycleMs)}</span></div>
                                <div>Operating time: <span className="font-semibold tabular-nums">{fmtSec(view.oee.operatingTimeMs)}</span></div>
                                <div>Total production: <span className="font-semibold tabular-nums">{view.oee.totalUnits} units</span></div>
                            </div>
                            <div className="rounded-lg border border-line bg-sunk p-3 space-y-1 text-[13px]">
                                <div className="font-bold">Quality: {fmtPct(view.oee.quality)}</div>
                                <p className="text-muted">Good units / Total units</p>
                                <div>Total units: <span className="font-semibold tabular-nums">{view.oee.totalUnits}</span></div>
                                <div>Good units: <span className="font-semibold tabular-nums">{view.oee.goodUnits}</span></div>
                                <div>Rejected units: <span className="font-semibold tabular-nums">{view.oee.rejectedUnits}</span></div>
                            </div>
                            <div className="rounded-lg border border-accent bg-accent-soft p-3 space-y-1 text-[13px]">
                                <div className="font-bold">Overall OEE: {fmtPct(view.oee.oee)}</div>
                                <p className="text-muted">Product of Availability, Performance, and Quality</p>
                                <div>
                                    Largest loss:{' '}
                                    <span className="font-semibold">
                                        {lowestFactor ? `${OEE_COMPONENT_LABEL[lowestFactor]} (${fmtPct(view.oee[lowestFactor])})` : 'No data'}
                                    </span>
                                </div>
                                {view.oee.notes.length > 0 && (
                                    <ul className="list-disc pl-4 text-[12px] text-muted pt-1">
                                        {view.oee.notes.map((n, i) => <li key={i}>{n}</li>)}
                                    </ul>
                                )}
                            </div>
                        </div>
                    </Panel>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <Panel id="oee-trend-chart" title="Historical OEE & Component Trends">
                            <LineChart
                                name="OEE and component trends"
                                series={oeeSeries}
                                xLabels={trendLabels}
                                yMax={100}
                                unit="%"
                                format={(v) => `${v.toFixed(1)} %`}
                            />
                        </Panel>
                        <Panel id="oee-comp-chart" title="Component Comparison">
                            <BarChart
                                name="OEE component comparison"
                                bars={componentBars}
                                unit="%"
                                format={(v) => `${v.toFixed(1)} %`}
                                flaggedLabel="Overall OEE"
                            />
                        </Panel>
                    </div>

                    <Panel id="oee-assumptions" title="Calculation Assumptions & Missing-Data Rules">
                        <ul className="list-disc pl-5 text-[13px] space-y-1 text-muted">
                            {CALCULATION_ASSUMPTIONS.map((a, i) => (
                                <li key={i}>{a}</li>
                            ))}
                        </ul>
                    </Panel>
                </div>
            )}

            {/* TAB 3: ALARM LOG ANALYSIS */}
            {tab === 'alarms' && (
                <div className="space-y-5">
                    <Panel
                        id="alarm-overview"
                        title="Alarm Overview"
                        aside={
                            dataSource === 'live' && (
                                <button
                                    type="button"
                                    onClick={() => dispatch({ type: 'acknowledge-all' })}
                                    className="btn text-[12px]"
                                >
                                    Acknowledge all active
                                </button>
                            )
                        }
                    >
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                            <KpiCard label="Total alarm events" value={String(view.alarms.total)} />
                            <KpiCard label="Active alarms" value={String(view.alarms.byStatus.active)} tone={view.alarms.byStatus.active > 0 ? 'text-bad' : ''} />
                            <KpiCard label="Acknowledged" value={String(view.alarms.byStatus.acknowledged)} />
                            <KpiCard label="Cleared (unack)" value={String(view.alarms.byStatus.cleared)} />
                            <KpiCard label="Historical" value={String(view.alarms.byStatus.historical)} />
                        </div>
                    </Panel>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                        <div className="lg:col-span-7">
                            <Panel id="alarm-table" title={`Alarm Log (${view.alarmRows.length})`}>
                                {view.alarmRows.length === 0 ? (
                                    <p className="text-[13px] text-muted">No alarms match the selected filters.</p>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-[12px]">
                                            <thead>
                                                <tr className="text-left text-muted border-b border-line">
                                                    <th className="py-2 pr-2">ID</th>
                                                    <th className="py-2 pr-2">Title</th>
                                                    <th className="py-2 pr-2">Component</th>
                                                    <th className="py-2 pr-2">Severity</th>
                                                    <th className="py-2 pr-2">Time</th>
                                                    <th className="py-2 pr-2">Status</th>
                                                    <th className="py-2">Ack / Res</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {view.alarmRows.map((row) => {
                                                    const isSel = selectedAlarm?.record.id === row.record.id;
                                                    return (
                                                        <tr
                                                            key={row.record.id}
                                                            onClick={() => setSelectedAlarmId(row.record.id)}
                                                            className={`border-b border-line cursor-pointer ${isSel ? 'bg-accent-soft' : 'hover:bg-sunk'}`}
                                                        >
                                                            <td className="py-2 pr-2 font-semibold">{row.record.id}</td>
                                                            <td className="py-2 pr-2">{row.record.title}</td>
                                                            <td className="py-2 pr-2 text-muted">{row.component}</td>
                                                            <td className="py-2 pr-2">
                                                                <span className={`chip text-[11px] ${SEVERITY_TONE[row.record.severity]}`}>{row.record.severity}</span>
                                                            </td>
                                                            <td className="py-2 pr-2 tabular-nums">{fmtClock(row.record.raisedAtMs)}</td>
                                                            <td className="py-2 pr-2">
                                                                <span className={`chip text-[11px] ${ALARM_STATUS_TONE[row.status]}`}>{row.status}</span>
                                                            </td>
                                                            <td className="py-2 text-muted">
                                                                {row.acknowledged ? 'Ack' : 'Unack'} / {row.resolved ? 'Cleared' : 'Open'}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </Panel>
                        </div>

                        <div className="lg:col-span-5">
                            <Panel id="alarm-detail" title="Alarm Detail">
                                {!selectedAlarm ? (
                                    <p className="text-[13px] text-muted">Select an alarm row to inspect its condition and lifecycle.</p>
                                ) : (
                                    <div className="space-y-3 text-[13px]">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-bold">{selectedAlarm.record.id}: {selectedAlarm.record.title}</span>
                                            <span className={`chip text-[11px] ${SEVERITY_TONE[selectedAlarm.record.severity]}`}>{selectedAlarm.record.severity}</span>
                                        </div>
                                        <p>{selectedAlarm.record.description}</p>
                                        <div className="rounded-lg border border-line bg-sunk p-2.5 space-y-1 text-[12px]">
                                            <div><strong>Triggering condition:</strong> {selectedAlarm.record.trigger}</div>
                                            <div><strong>Machine / component:</strong> {selectedAlarm.component} ({selectedAlarm.category})</div>
                                            <div><strong>Raised at:</strong> {fmtClock(selectedAlarm.record.raisedAtMs)}</div>
                                            <div><strong>Current status:</strong> {STATUS_LABEL[selectedAlarm.status]}</div>
                                            <div><strong>Duration:</strong> {selectedAlarm.durationMs === null ? 'Still active' : fmtSec(selectedAlarm.durationMs)}</div>
                                        </div>
                                        {dataSource === 'live' && !selectedAlarm.acknowledged && (
                                            <button
                                                type="button"
                                                onClick={() => dispatch({ type: 'acknowledge', id: selectedAlarm.record.id })}
                                                className="btn text-[12px]"
                                            >
                                                Acknowledge {selectedAlarm.record.id}
                                            </button>
                                        )}
                                        {selectedAlarmContext && (
                                            <div className="space-y-2">
                                                <div className="text-[12px] font-bold text-muted">Lifecycle &amp; Related Events (±3 s)</div>
                                                <ul className="space-y-1 text-[12px]">
                                                    {[...selectedAlarmContext.lifecycle, ...selectedAlarmContext.related].map((ev) => (
                                                        <li key={ev.id} className="rounded border border-line bg-sunk px-2.5 py-1.5">
                                                            <span className="font-semibold tabular-nums">{fmtClock(ev.atMs)}</span> — {ev.message}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </Panel>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <Panel id="alarm-freq-chart" title="Alarm Frequency Over Time">
                            <BarChart
                                name="Alarm frequency"
                                bars={alarmFreqBars}
                                unit="alarms"
                                format={(v) => `${Math.round(v)}`}
                            />
                        </Panel>
                        <Panel id="alarm-dist" title="Severity, Most Frequent & Component Distribution">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px]">
                                <div>
                                    <div className="font-bold mb-1">By severity</div>
                                    <ul className="space-y-1">
                                        {view.alarms.bySeverity.map((c) => (
                                            <li key={c.label} className="flex justify-between rounded bg-sunk px-2 py-1">
                                                <span>{c.label}</span>
                                                <span className="font-semibold tabular-nums">{c.count}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                                <div>
                                    <div className="font-bold mb-1">Most frequent</div>
                                    <ul className="space-y-1">
                                        {view.alarms.byTitle.slice(0, 5).map((c) => (
                                            <li key={c.label} className="flex justify-between gap-2 rounded bg-sunk px-2 py-1">
                                                <span className="truncate">{c.label}</span>
                                                <span className="font-semibold tabular-nums">{c.count}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                                <div>
                                    <div className="font-bold mb-1">By component</div>
                                    <ul className="space-y-1">
                                        {view.alarms.byComponent.map((c) => (
                                            <li key={c.label} className="flex justify-between gap-2 rounded bg-sunk px-2 py-1">
                                                <span className="truncate">{c.label}</span>
                                                <span className="font-semibold tabular-nums">{c.count}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        </Panel>
                    </div>
                </div>
            )}

            {/* TAB 4: CYCLE-TIME ANALYSIS */}
            {tab === 'cycles' && (
                <div className="space-y-5">
                    <Panel id="cycle-metrics" title="Cycle-Time Metrics">
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                            <KpiCard label="Average cycle time" value={fmtSec(view.cycleStats.averageMs)} />
                            <KpiCard label="Minimum" value={fmtSec(view.cycleStats.minMs)} />
                            <KpiCard label="Maximum" value={fmtSec(view.cycleStats.maxMs)} />
                            <KpiCard label="Latest completed" value={fmtSec(view.cycleStats.latestMs)} />
                            <KpiCard
                                label="Variation (CV)"
                                value={view.cycleStats.variationPercent === null ? 'No data' : `${view.cycleStats.variationPercent.toFixed(1)} %`}
                                detail={view.cycleStats.stdDevMs === null ? undefined : `σ = ${fmtSec(view.cycleStats.stdDevMs)}`}
                            />
                            <KpiCard
                                label="Recorded cycles"
                                value={String(view.cycleStats.recorded)}
                                detail={`${view.cycleStats.longCount} above ${LONG_CYCLE_FACTOR}× limit`}
                            />
                        </div>
                        {view.previousCycleStats && (
                            <p className="text-[12px] text-muted">
                                Previous equal period comparison: {view.previousCycleStats.count} completed cycles, average {fmtSec(view.previousCycleStats.averageMs)}.
                            </p>
                        )}
                    </Panel>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <Panel id="cycle-bars" title={`Cycle-by-Cycle Comparison (Limit: ${LONG_CYCLE_FACTOR}× ideal = ${fmtSec(LONG_CYCLE_LIMIT_MS)})`}>
                            <BarChart
                                name="Cycle-by-cycle duration"
                                bars={cycleBars}
                                unit="s"
                                format={(v) => `${v.toFixed(1)} s`}
                                limit={{ value: LONG_CYCLE_LIMIT_MS / 1000, label: 'Long-cycle limit' }}
                                flaggedLabel={`Above ${LONG_CYCLE_FACTOR}× ideal`}
                                selected={selectedCycle ? completedCycles.findIndex((c) => c.id === selectedCycle.id) : null}
                                onSelect={(idx) => {
                                    const target = completedCycles[idx];
                                    if (target) setSelectedCycleId(target.id);
                                }}
                            />
                        </Panel>

                        <Panel id="cycle-hist" title="Cycle-Time Distribution">
                            <BarChart
                                name="Cycle-time distribution"
                                bars={histogramBars}
                                unit="cycles"
                                format={(v) => `${Math.round(v)}`}
                            />
                        </Panel>
                    </div>

                    <Panel id="cycle-investigation" title="Cycle-Time Investigation">
                        {!selectedCycle ? (
                            <p className="text-[13px] text-muted">No cycle records match the current filters.</p>
                        ) : (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-[13px]">
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <label htmlFor="sel-cycle" className="font-semibold">Select cycle:</label>
                                        <select
                                            id="sel-cycle"
                                            value={selectedCycle.id}
                                            onChange={(e) => setSelectedCycleId(e.target.value)}
                                            className="rounded-lg border border-line bg-sunk px-2.5 py-1 text-[13px]"
                                        >
                                            {view.cycles.map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    {c.id} — {fmtSec(c.durationMs)} ({c.status})
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="rounded-lg border border-line bg-sunk p-3 space-y-1 text-[12px]">
                                        <div><strong>Program:</strong> {selectedCycle.program}</div>
                                        <div><strong>Window:</strong> {fmtClock(selectedCycle.startMs)} → {fmtClock(selectedCycle.endMs)}</div>
                                        <div><strong>Duration:</strong> {fmtSec(selectedCycle.durationMs)} (Ideal: {fmtSec(IDEAL_CYCLE_MS)})</div>
                                        <div><strong>Minimum speed during cycle:</strong> {selectedCycle.minSpeedPercent} %</div>
                                        <div><strong>Unit outcome:</strong> {selectedCycle.unit ?? 'No unit (cycle did not complete)'}</div>
                                        <div><strong>End event:</strong> {selectedCycle.endEvent}</div>
                                        <div>
                                            <strong>Configured rule check:</strong>{' '}
                                            {isLongCycle(selectedCycle)
                                                ? `Exceeds ${LONG_CYCLE_FACTOR}× ideal cycle time (${fmtSec(LONG_CYCLE_LIMIT_MS)})`
                                                : `Within configured ${LONG_CYCLE_FACTOR}× limit`}
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="font-semibold text-[12px] text-muted">Events &amp; Alarms During {selectedCycle.id}</div>
                                    {selectedCycleContext && (selectedCycleContext.events.length > 0 || selectedCycleContext.alarms.length > 0) ? (
                                        <ul className="space-y-1 text-[12px]">
                                            {selectedCycleContext.events.map((ev) => (
                                                <li key={ev.id} className="rounded border border-line bg-sunk px-2.5 py-1.5">
                                                    <span className="font-semibold tabular-nums">{fmtClock(ev.atMs)}</span> — {ev.message}
                                                </li>
                                            ))}
                                            {selectedCycleContext.alarms.map((al) => (
                                                <li key={al.record.id} className="rounded border border-line bg-warn-soft px-2.5 py-1.5">
                                                    Alarm {al.record.id}: {al.record.title} ({al.record.severity})
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="text-[12px] text-muted">No special events or alarms occurred during this cycle.</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </Panel>
                </div>
            )}

            {/* TAB 5: HISTORICAL DATA & EVENT TIMELINE */}
            {tab === 'history' && (
                <div className="space-y-5">
                    <Panel id="downtime-summary" title="Recorded Downtime Periods & Causes">
                        {view.downtime.length === 0 ? (
                            <p className="text-[13px] text-muted">No downtime recorded in the selected time range.</p>
                        ) : (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-[13px]">
                                <ul className="space-y-1.5">
                                    {view.downtime.map((d, i) => (
                                        <li key={i} className="rounded-lg border border-line bg-sunk px-3 py-2 flex items-center justify-between gap-2">
                                            <div>
                                                <div className="font-semibold">{d.cause}</div>
                                                <div className="text-[12px] text-muted">{fmtClock(d.fromMs)} → {fmtClock(d.toMs)}{d.open ? ' (open)' : ''}</div>
                                            </div>
                                            <span className="font-bold tabular-nums">{fmtSec(d.durationMs)}</span>
                                        </li>
                                    ))}
                                </ul>
                                <div className="space-y-1.5">
                                    <div className="font-bold text-[12px] text-muted">Downtime by Cause</div>
                                    {view.downtimeCauses.map((c) => (
                                        <div key={c.cause} className="rounded-lg border border-line bg-sunk px-3 py-2 flex items-center justify-between gap-2">
                                            <span>{c.cause} ({c.stops} stop{c.stops === 1 ? '' : 's'})</span>
                                            <span className="font-bold tabular-nums">{fmtSec(c.durationMs)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </Panel>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                        <div className="lg:col-span-7">
                            <Panel id="event-timeline" title={`Chronological Event Timeline (${view.timeline.length})`}>
                                {view.timeline.length === 0 ? (
                                    <p className="text-[13px] text-muted">No events recorded in the selected time range.</p>
                                ) : (
                                    <ul className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1 text-[12px]">
                                        {view.timeline.map((ev) => {
                                            const active = selectedEvent?.id === ev.id;
                                            return (
                                                <li key={ev.id}>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedEventId(ev.id)}
                                                        className={`w-full text-left rounded-lg border p-2.5 ${active ? 'border-accent bg-accent-soft' : 'border-line bg-sunk hover:border-muted'}`}
                                                    >
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="font-semibold">{EVENT_TYPE_LABEL[ev.type]} · {ev.source}</span>
                                                            <span className="tabular-nums text-muted">{fmtClock(ev.atMs)}</span>
                                                        </div>
                                                        <div className="mt-0.5 text-muted">{ev.message}</div>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </Panel>
                        </div>

                        <div className="lg:col-span-5">
                            <Panel id="event-context" title="Event & Machine Context">
                                {!selectedEvent ? (
                                    <p className="text-[13px] text-muted">Select an event from the timeline to inspect its context.</p>
                                ) : (
                                    <div className="space-y-2 text-[13px]">
                                        <div className="font-bold">{selectedEvent.id} — {EVENT_TYPE_LABEL[selectedEvent.type]}</div>
                                        <p>{selectedEvent.message}</p>
                                        <div className="rounded-lg border border-line bg-sunk p-3 text-[12px] space-y-1">
                                            <div><strong>Timestamp:</strong> {fmtClock(selectedEvent.atMs)}</div>
                                            <div><strong>Source:</strong> {selectedEvent.source}</div>
                                            <div><strong>Context:</strong> {selectedEvent.context}</div>
                                            {selectedEvent.relatedId && <div><strong>Related ID:</strong> {selectedEvent.relatedId}</div>}
                                        </div>
                                    </div>
                                )}
                            </Panel>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 6: GUIDED EXERCISES */}
            {tab === 'exercises' && (
                <div className="space-y-5">
                    <Panel id="ex-selector" title="Guided Monitoring Exercises" aside={<PracticeSimulationChip />}>
                        <p className="text-[13px] text-muted">{DATA_ORIGIN_NOTE}</p>
                        <div className="flex flex-wrap gap-2">
                            {MONITORING_EXERCISES.map((ex) => (
                                <button
                                    key={ex.id}
                                    type="button"
                                    onClick={() => setActiveExerciseId(ex.id)}
                                    className={`btn text-[13px] ${activeExercise.id === ex.id ? 'border-accent bg-accent-soft font-semibold' : ''}`}
                                >
                                    {ex.number}. {ex.title}
                                </button>
                            ))}
                        </div>
                    </Panel>

                    <Panel id="ex-body" title={`Exercise ${activeExercise.number}: ${activeExercise.title}`}>
                        <div className="space-y-3 text-[13px]">
                            <p><strong>Learning objective:</strong> {activeExercise.objective}</p>
                            <p><strong>Dataset:</strong> {activeExercise.dataset}</p>

                            {activeExercise.id === 'ex-oee' && (
                                <div className="rounded-lg border border-line bg-sunk p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-[12px]">
                                    <div>Planned time: <strong>{EXERCISE_OEE_INPUT.plannedTimeMs / 60000} min</strong></div>
                                    <div>Downtime: <strong>{EXERCISE_OEE_INPUT.downtimeMs / 60000} min</strong></div>
                                    <div>Ideal cycle: <strong>{EXERCISE_OEE_INPUT.idealCycleMs / 1000} s</strong></div>
                                    <div>Total units: <strong>{EXERCISE_OEE_INPUT.totalUnits}</strong></div>
                                    <div>Good units: <strong>{EXERCISE_OEE_INPUT.goodUnits}</strong></div>
                                </div>
                            )}

                            <div>
                                <div className="font-semibold mb-1">Instructions:</div>
                                <ol className="list-decimal pl-5 space-y-1 text-muted">
                                    {activeExercise.instructions.map((inst, i) => (
                                        <li key={i}>{inst}</li>
                                    ))}
                                </ol>
                            </div>

                            <div className="space-y-2.5 pt-2">
                                {activeExercise.questions.map((q) => {
                                    const val = exerciseAnswers[q.id] ?? '';
                                    const k = exerciseKey[q.id];
                                    return (
                                        <div key={q.id} className="rounded-lg border border-line bg-sunk p-3 space-y-1.5">
                                            <label htmlFor={`q-${q.id}`} className="block font-semibold text-[13px]">{q.label}</label>
                                            {q.kind === 'choice' ? (
                                                <select
                                                    id={`q-${q.id}`}
                                                    value={val}
                                                    onChange={(e) =>
                                                        setAnswersByExercise({
                                                            ...answersByExercise,
                                                            [activeExercise.id]: { ...exerciseAnswers, [q.id]: e.target.value },
                                                        })
                                                    }
                                                    className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px]"
                                                >
                                                    <option value="">Select an answer</option>
                                                    {(k?.options ?? []).map((opt) => (
                                                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        id={`q-${q.id}`}
                                                        type="number"
                                                        step="any"
                                                        value={val}
                                                        onChange={(e) =>
                                                            setAnswersByExercise({
                                                                ...answersByExercise,
                                                                [activeExercise.id]: { ...exerciseAnswers, [q.id]: e.target.value },
                                                            })
                                                        }
                                                        className="w-40 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px]"
                                                    />
                                                    <span className="text-muted text-[12px]">{q.unit}</span>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setResultsByExercise({
                                            ...resultsByExercise,
                                            [activeExercise.id]: evaluateExercise(activeExercise.id, practiceState, exerciseAnswers),
                                        })
                                    }
                                    className="btn text-[13px] border-accent bg-accent-soft font-semibold"
                                >
                                    Check answers
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setDataSource('practice');
                                        setFilters(DEFAULT_FILTERS);
                                        setTab(activeExercise.section);
                                    }}
                                    className="btn text-[13px]"
                                >
                                    Inspect {activeExercise.section} data
                                </button>
                            </div>

                            {exerciseResult && (
                                <div className={`rounded-lg border p-3 space-y-2 ${exerciseResult.passed ? 'border-good bg-good-soft' : 'border-warn bg-warn-soft'}`}>
                                    <div className="font-bold">
                                        {!exerciseResult.evaluated
                                            ? 'Not evaluated yet'
                                            : exerciseResult.passed
                                              ? 'All answers verified'
                                              : 'Review your answers'}
                                    </div>
                                    {exerciseResult.questions.length > 0 && (
                                        <ul className="space-y-1 text-[12px]">
                                            {exerciseResult.questions.map((qr) => (
                                                <li key={qr.id}>
                                                    <strong>{qr.label}:</strong> your answer <em>{qr.answer}</em> —{' '}
                                                    {qr.correct ? 'Correct' : `Expected ${qr.expected}`}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    <p className="text-[12px]">{exerciseResult.explanation}</p>
                                </div>
                            )}

                            <div className="text-[12px] text-muted pt-1">
                                <strong>Evaluation criteria:</strong> {activeExercise.criteria}
                            </div>
                        </div>
                    </Panel>
                </div>
            )}

            {/* Educational Notes (with Evidence Labels) & Cross-Module Integration */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Panel id="mon-notes" title="Engineering Reference Notes">
                    <div className="space-y-3">
                        {(topicNotes.length ? topicNotes : MONITORING_NOTES.slice(0, 3)).map((note) => (
                            <div key={note.id} className="rounded-lg border border-line bg-sunk p-3 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-[14px]">{note.title}</span>
                                    <EvidenceChip label={note.evidence} />
                                </div>
                                <p className="text-[13px]">{note.text}</p>
                                <Sources sources={note.sources} />
                            </div>
                        ))}
                        <p className="text-[12px] text-muted">{TUTOR_LIMITS}</p>
                    </div>
                </Panel>

                <Panel id="mon-integrations" title="Connected Modules & Data Sources">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {moduleLinks.map((m) =>
                            m.href ? (
                                <Link key={m.id} href={m.href} className="rounded-lg border border-line bg-sunk p-2.5 hover:border-accent block">
                                    <div className="flex items-center gap-2 font-semibold text-[13px]">
                                        <Glyph e={m.icon} size={15} />
                                        <span>{m.name}</span>
                                    </div>
                                    <p className="text-[12px] text-muted mt-0.5">{m.detail}</p>
                                </Link>
                            ) : (
                                <div key={m.id} className="rounded-lg border border-line bg-sunk p-2.5 opacity-80">
                                    <div className="flex items-center gap-2 font-semibold text-[13px]">
                                        <Glyph e={m.icon} size={15} />
                                        <span>{m.name}</span>
                                        <span className="chip text-[10px]">Planned</span>
                                    </div>
                                    <p className="text-[12px] text-muted mt-0.5">{m.detail}</p>
                                </div>
                            )
                        )}
                    </div>
                </Panel>
            </div>
        </div>
    );
}
