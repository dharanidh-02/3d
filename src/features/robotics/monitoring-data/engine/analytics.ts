/**
 * Task 14 Monitoring & Data Lab: the monitoring data service and the analytics. Pure functions.
 *
 * One function, getMonitoringView, turns a production state and a set of filters into every
 * number, table and chart series the page shows, so that all of them always describe the same
 * filtered data. Alarm rows are the machine engine's own alarm records with their own status
 * rule (alarmStatus); this file only filters, groups and counts them.
 */

import { alarmStatus, type AlarmCode, type AlarmRecord, type AlarmStatus, type Severity } from '../../machine-operation/engine/machine';
import { calculateOee, type OeeResult } from './oee';
import { CELL_ID, IDEAL_CYCLE_MS, clockOf, getAlarmRecords, type CycleRecord, type CycleStatus, type MonitoringEvent, type ProductionState } from './production';

/* ---------------- Filters ---------------- */

export type RangeId = 'all' | 'last-1' | 'last-2' | 'last-5';
export const RANGES: { id: RangeId; label: string; ms: number | null }[] = [
    { id: 'all', label: 'Whole session', ms: null },
    { id: 'last-1', label: 'Last 1 minute', ms: 60000 },
    { id: 'last-2', label: 'Last 2 minutes', ms: 120000 },
    { id: 'last-5', label: 'Last 5 minutes', ms: 300000 },
];

export type KpiCategory = 'all' | 'availability' | 'performance' | 'quality' | 'oee';

export interface Filters {
    rangeId: RangeId;
    /** A production cell id, or 'all'. */
    cellId: string;
    severity: Severity | 'all';
    status: AlarmStatus | 'all';
    component: string;
    category: string;
    cycleStatus: CycleStatus | 'all';
    kpi: KpiCategory;
}

export const DEFAULT_FILTERS: Filters = { rangeId: 'all', cellId: 'all', severity: 'all', status: 'all', component: 'all', category: 'all', cycleStatus: 'all', kpi: 'all' };
export const hasActiveFilters = (f: Filters): boolean => (Object.keys(DEFAULT_FILTERS) as (keyof Filters)[]).some((k) => f[k] !== DEFAULT_FILTERS[k]);

/** The production cells that exist. This platform simulates one. */
export const CELLS: { id: string; name: string }[] = [{ id: CELL_ID, name: 'Practice robot cell 1' }];

export interface TimeWindow {
    fromMs: number;
    toMs: number;
}

/** The time window of a range: it always ends at the present simulated time. */
export function getWindow(state: ProductionState, rangeId: RangeId): TimeWindow {
    const toMs = clockOf(state);
    const range = RANGES.find((r) => r.id === rangeId) ?? RANGES[0];
    return { fromMs: range.ms === null ? 0 : Math.max(0, toMs - range.ms), toMs };
}

/* ---------------- Alarms ---------------- */

/** Where an alarm of the machine engine belongs, for filtering. Descriptive data only. */
export const ALARM_META: Record<AlarmCode, { component: string; category: string }> = {
    ESTOP: { component: 'Emergency-stop chain', category: 'Safety' },
    INTERLOCK: { component: 'Protective devices', category: 'Safety' },
    OVERLOAD: { component: 'Robot drive', category: 'Machine' },
    AIR_PRESSURE: { component: 'Pneumatic supply', category: 'Process' },
    PLC_STOPPED: { component: 'Cell PLC', category: 'Machine' },
    PROGRAM_STOPPED: { component: 'Robot program', category: 'Operation' },
    MOTION_INHIBITED: { component: 'Robot', category: 'Operation' },
};

export const ALARM_COMPONENTS = [...new Set(Object.values(ALARM_META).map((m) => m.component))];
export const ALARM_CATEGORIES = [...new Set(Object.values(ALARM_META).map((m) => m.category))];
export const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low'];
export const ALARM_STATUSES: AlarmStatus[] = ['active', 'acknowledged', 'cleared', 'historical'];
export const STATUS_LABEL: Record<AlarmStatus, string> = { active: 'Active', acknowledged: 'Acknowledged', cleared: 'Cleared, not acknowledged', historical: 'Historical' };

export interface AlarmRow {
    record: AlarmRecord;
    cellId: string;
    component: string;
    category: string;
    status: AlarmStatus;
    acknowledged: boolean;
    resolved: boolean;
    /** How long the condition lasted; null while it is still present. */
    durationMs: number | null;
}

export function toAlarmRow(record: AlarmRecord): AlarmRow {
    const meta = ALARM_META[record.code];
    return { record, cellId: CELL_ID, component: meta.component, category: meta.category, status: alarmStatus(record), acknowledged: record.acknowledgedAtMs !== null, resolved: record.clearedAtMs !== null, durationMs: record.clearedAtMs === null ? null : record.clearedAtMs - record.raisedAtMs };
}

export function filterAlarmRows(rows: AlarmRow[], filters: Filters, window: TimeWindow): AlarmRow[] {
    return rows.filter(
        (r) =>
            (filters.cellId === 'all' || r.cellId === filters.cellId) &&
            r.record.raisedAtMs >= window.fromMs &&
            r.record.raisedAtMs <= window.toMs &&
            (filters.severity === 'all' || r.record.severity === filters.severity) &&
            (filters.status === 'all' || r.status === filters.status) &&
            (filters.component === 'all' || r.component === filters.component) &&
            (filters.category === 'all' || r.category === filters.category)
    );
}

export interface Count {
    label: string;
    count: number;
}

/** Counts by a key, in the given order (or by count, largest first). Zero counts are kept only for a given order. */
export function countBy<T>(items: T[], key: (item: T) => string, order?: string[]): Count[] {
    const counts = new Map<string, number>();
    for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
    if (order) return order.map((label) => ({ label, count: counts.get(label) ?? 0 }));
    return [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export interface AlarmAnalytics {
    total: number;
    byStatus: Record<AlarmStatus, number>;
    bySeverity: Count[];
    /** Most frequently raised alarms, most frequent first. */
    byTitle: Count[];
    byComponent: Count[];
    byCell: Count[];
    /** Alarms raised per time bucket. */
    frequency: { fromMs: number; toMs: number; count: number }[];
}

export function analyseAlarms(rows: AlarmRow[], window: TimeWindow): AlarmAnalytics {
    const byStatus = Object.fromEntries(ALARM_STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length])) as Record<AlarmStatus, number>;
    return {
        total: rows.length,
        byStatus,
        bySeverity: countBy(rows, (r) => r.record.severity, SEVERITIES),
        byTitle: countBy(rows, (r) => r.record.title),
        byComponent: countBy(rows, (r) => r.component),
        byCell: countBy(rows, (r) => r.cellId),
        frequency: buckets(window).map((b) => ({ ...b, count: rows.filter((r) => r.record.raisedAtMs >= b.fromMs && (r.record.raisedAtMs < b.toMs || b.toMs === window.toMs)).length })),
    };
}

/* ---------------- Time buckets ---------------- */

const MIN_BUCKET_MS = 30000;
const MAX_BUCKETS = 8;

/** Equal buckets across the window: at most eight, and never shorter than 30 s. */
export function buckets(window: TimeWindow): TimeWindow[] {
    const span = window.toMs - window.fromMs;
    if (span <= 0) return [];
    const size = Math.max(MIN_BUCKET_MS, Math.ceil(span / MAX_BUCKETS / 1000) * 1000);
    const out: TimeWindow[] = [];
    for (let from = window.fromMs; from < window.toMs; from += size) out.push({ fromMs: from, toMs: Math.min(window.toMs, from + size) });
    return out;
}

/* ---------------- OEE from the collected data ---------------- */

export interface ProductionTotals {
    plannedTimeMs: number;
    downtimeMs: number;
    plannedStopMs: number;
    totalUnits: number;
    goodUnits: number;
}

/** What was collected inside a window: times from the state intervals, units from cycles that ended in it. */
export function totalsIn(state: ProductionState, window: TimeWindow): ProductionTotals {
    const now = clockOf(state);
    let running = 0;
    let down = 0;
    let plannedStop = 0;
    for (const i of state.intervals) {
        const overlap = Math.min(i.toMs ?? now, window.toMs) - Math.max(i.fromMs, window.fromMs);
        if (overlap <= 0) continue;
        if (i.state === 'running') running += overlap;
        else if (i.state === 'down') down += overlap;
        else plannedStop += overlap;
    }
    const units = state.cycles.filter((c) => c.unit !== null && c.endMs > window.fromMs && c.endMs <= window.toMs);
    return { plannedTimeMs: running + down, downtimeMs: down, plannedStopMs: plannedStop, totalUnits: units.length, goodUnits: units.filter((c) => c.unit === 'good').length };
}

export function oeeIn(state: ProductionState, window: TimeWindow): OeeResult {
    const t = totalsIn(state, window);
    return calculateOee({ plannedTimeMs: t.plannedTimeMs, downtimeMs: t.downtimeMs, idealCycleMs: IDEAL_CYCLE_MS, totalUnits: t.totalUnits, goodUnits: t.goodUnits });
}

export interface TrendPoint extends TimeWindow {
    availability: number | null;
    performance: number | null;
    quality: number | null;
    oee: number | null;
}

/** OEE and its components per time bucket. A bucket with no data for a value has null there. */
export function oeeTrend(state: ProductionState, window: TimeWindow): TrendPoint[] {
    return buckets(window).map((b) => {
        const r = oeeIn(state, b);
        return { ...b, availability: r.availability, performance: r.performance, quality: r.quality, oee: r.oee };
    });
}

/* ---------------- Downtime ---------------- */

export interface DowntimeEntry extends TimeWindow {
    durationMs: number;
    cause: string;
    alarmId: string | null;
    open: boolean;
}

/** Consequence alarms: they follow a stop, they do not explain it. */
const CONSEQUENCE: AlarmCode[] = ['PROGRAM_STOPPED', 'MOTION_INHIBITED'];
const SEVERITY_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
export const NO_ALARM_CAUSE = 'Stopped by the operator (no alarm)';
/** An alarm raised within this time of the start of a stop is taken as its cause. */
export const CAUSE_WINDOW_MS = 300;

/**
 * Downtime periods inside the window with a cause. Rule: the cause is the most severe alarm
 * (other than the consequence alarms) raised within 0.3 s of the start of the stop; with no
 * such alarm the stop is put down to the operator.
 */
export function downtimeIn(state: ProductionState, window: TimeWindow): DowntimeEntry[] {
    const now = clockOf(state);
    const alarms = getAlarmRecords(state).filter((a) => !CONSEQUENCE.includes(a.code));
    return state.intervals
        .filter((i) => i.state === 'down')
        .map((i) => ({ fromMs: Math.max(i.fromMs, window.fromMs), toMs: Math.min(i.toMs ?? now, window.toMs), start: i.fromMs, open: i.toMs === null }))
        .filter((i) => i.toMs > i.fromMs)
        .map((i) => {
            const cause = alarms.filter((a) => Math.abs(a.raisedAtMs - i.start) <= CAUSE_WINDOW_MS).sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])[0];
            return { fromMs: i.fromMs, toMs: i.toMs, durationMs: i.toMs - i.fromMs, cause: cause ? cause.title : NO_ALARM_CAUSE, alarmId: cause?.id ?? null, open: i.open };
        });
}

export function downtimeByCause(entries: DowntimeEntry[]): { cause: string; durationMs: number; stops: number }[] {
    const map = new Map<string, { durationMs: number; stops: number }>();
    for (const e of entries) {
        const current = map.get(e.cause) ?? { durationMs: 0, stops: 0 };
        map.set(e.cause, { durationMs: current.durationMs + e.durationMs, stops: current.stops + 1 });
    }
    return [...map.entries()].map(([cause, v]) => ({ cause, ...v })).sort((a, b) => b.durationMs - a.durationMs || a.cause.localeCompare(b.cause));
}

/* ---------------- Cycle times ---------------- */

/** A completed cycle longer than this many times the ideal cycle time is listed as long. A configured rule, not a judgement. */
export const LONG_CYCLE_FACTOR = 1.2;
export const LONG_CYCLE_LIMIT_MS = Math.round(IDEAL_CYCLE_MS * LONG_CYCLE_FACTOR);
export const isLongCycle = (cycle: CycleRecord): boolean => cycle.status === 'completed' && cycle.durationMs > LONG_CYCLE_LIMIT_MS;

export function filterCycles(cycles: CycleRecord[], filters: Filters, window: TimeWindow): CycleRecord[] {
    return cycles.filter((c) => (filters.cellId === 'all' || c.cellId === filters.cellId) && c.endMs > window.fromMs && c.endMs <= window.toMs && (filters.cycleStatus === 'all' || c.status === filters.cycleStatus));
}

export interface CycleStats {
    /** Completed cycles the statistics are calculated from. */
    count: number;
    /** All cycle records, including those that ended without a unit. */
    recorded: number;
    averageMs: number | null;
    minMs: number | null;
    maxMs: number | null;
    latestMs: number | null;
    /** Population standard deviation. */
    stdDevMs: number | null;
    /** Standard deviation as a percentage of the average. */
    variationPercent: number | null;
    longCount: number;
}

/** Statistics of the completed cycles. With none, every statistic is null. */
export function cycleStats(cycles: CycleRecord[]): CycleStats {
    const completed = cycles.filter((c) => c.status === 'completed');
    if (!completed.length) return { count: 0, recorded: cycles.length, averageMs: null, minMs: null, maxMs: null, latestMs: null, stdDevMs: null, variationPercent: null, longCount: 0 };
    const durations = completed.map((c) => c.durationMs);
    const average = durations.reduce((a, b) => a + b, 0) / durations.length;
    const stdDev = Math.sqrt(durations.reduce((sum, d) => sum + (d - average) ** 2, 0) / durations.length);
    return { count: completed.length, recorded: cycles.length, averageMs: average, minMs: Math.min(...durations), maxMs: Math.max(...durations), latestMs: completed[completed.length - 1].durationMs, stdDevMs: stdDev, variationPercent: average > 0 ? (stdDev / average) * 100 : null, longCount: completed.filter(isLongCycle).length };
}

export const HISTOGRAM_BIN_MS = 500;

/** How many completed cycles fall into each 0.5 s band of duration. */
export function cycleHistogram(cycles: CycleRecord[]): { fromMs: number; toMs: number; count: number }[] {
    const durations = cycles.filter((c) => c.status === 'completed').map((c) => c.durationMs);
    if (!durations.length) return [];
    const first = Math.floor(Math.min(...durations) / HISTOGRAM_BIN_MS) * HISTOGRAM_BIN_MS;
    const last = Math.floor(Math.max(...durations) / HISTOGRAM_BIN_MS) * HISTOGRAM_BIN_MS;
    const bins: { fromMs: number; toMs: number; count: number }[] = [];
    for (let from = first; from <= last; from += HISTOGRAM_BIN_MS) bins.push({ fromMs: from, toMs: from + HISTOGRAM_BIN_MS, count: durations.filter((d) => d >= from && d < from + HISTOGRAM_BIN_MS).length });
    return bins;
}

/* ---------------- Timeline ---------------- */

/** The alarm life cycle as events, read from the alarm records. */
export function alarmEvents(records: AlarmRecord[]): MonitoringEvent[] {
    const out: MonitoringEvent[] = [];
    for (const a of records) {
        const meta = ALARM_META[a.code];
        const base = { source: meta.component, relatedId: a.id };
        out.push({ ...base, id: `${a.id}-raised`, atMs: a.raisedAtMs, type: 'alarm-raised', message: `Alarm ${a.id} raised: ${a.title}.`, context: `Severity ${a.severity}. ${a.trigger}` });
        if (a.acknowledgedAtMs !== null) out.push({ ...base, id: `${a.id}-ack`, atMs: a.acknowledgedAtMs, type: 'alarm-acknowledged', message: `Alarm ${a.id} acknowledged: ${a.title}.`, context: 'Acknowledging records that the operator has seen the alarm. It does not remove the cause.' });
        if (a.clearedAtMs !== null) out.push({ ...base, id: `${a.id}-cleared`, atMs: a.clearedAtMs, type: 'alarm-cleared', message: `Alarm ${a.id} condition cleared: ${a.title}.`, context: `The condition lasted ${((a.clearedAtMs - a.raisedAtMs) / 1000).toFixed(1)} s.` });
    }
    return out;
}

const TYPE_ORDER = ['condition', 'state-change', 'alarm-raised', 'cycle-ended', 'cycle-complete', 'machine-stop', 'downtime', 'planned-stop', 'alarm-acknowledged', 'alarm-cleared', 'machine-start'];

/** Every event in the window, oldest first. Events at the same instant keep a fixed, meaningful order. */
export function timelineIn(state: ProductionState, window: TimeWindow, cellId = 'all'): MonitoringEvent[] {
    if (cellId !== 'all' && cellId !== CELL_ID) return [];
    return [...state.events, ...alarmEvents(getAlarmRecords(state))]
        .filter((e) => e.atMs >= window.fromMs && e.atMs <= window.toMs)
        .sort((a, b) => a.atMs - b.atMs || TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.id.localeCompare(b.id));
}

export const EVENT_TYPE_LABEL: Record<MonitoringEvent['type'], string> = {
    'machine-start': 'Machine start',
    'machine-stop': 'Machine stop',
    'cycle-complete': 'Cycle completed',
    'cycle-ended': 'Cycle ended early',
    'alarm-raised': 'Alarm raised',
    'alarm-acknowledged': 'Alarm acknowledged',
    'alarm-cleared': 'Alarm cleared',
    downtime: 'Downtime',
    'planned-stop': 'Planned stop',
    'state-change': 'State change',
    condition: 'Condition',
};

/* ---------------- The view ---------------- */

export interface MonitoringView {
    filters: Filters;
    window: TimeWindow;
    /** False when the selected cell has no data source. */
    cellKnown: boolean;
    /** True once production has been started in this dataset. */
    hasProduction: boolean;
    oee: OeeResult;
    totals: ProductionTotals;
    trend: TrendPoint[];
    alarmRows: AlarmRow[];
    alarms: AlarmAnalytics;
    /** Alarms whose condition is present now (not limited by the time range). */
    activeAlarmsNow: number;
    cycles: CycleRecord[];
    cycleStats: CycleStats;
    histogram: { fromMs: number; toMs: number; count: number }[];
    /** The same statistics for the equally long period before the window; null for the whole session. */
    previousCycleStats: CycleStats | null;
    downtime: DowntimeEntry[];
    downtimeCauses: { cause: string; durationMs: number; stops: number }[];
    timeline: MonitoringEvent[];
}

const EMPTY_WINDOW_STATE = { intervals: [], cycles: [] };

export function getMonitoringView(state: ProductionState, filters: Filters): MonitoringView {
    const window = getWindow(state, filters.rangeId);
    const cellKnown = filters.cellId === 'all' || CELLS.some((c) => c.id === filters.cellId);
    // A cell with no data source contributes nothing: every figure is then empty, not borrowed.
    const source: ProductionState = cellKnown ? state : { ...state, ...EMPTY_WINDOW_STATE, events: [] };
    const alarmRows = cellKnown ? filterAlarmRows(getAlarmRecords(state).map(toAlarmRow), filters, window) : [];
    const cycles = filterCycles(source.cycles, filters, window);
    const span = window.toMs - window.fromMs;
    const previous = filters.rangeId === 'all' || window.fromMs === 0 ? null : cycleStats(filterCycles(source.cycles, filters, { fromMs: Math.max(0, window.fromMs - span), toMs: window.fromMs }));
    const downtime = downtimeIn(source, window);
    return {
        filters,
        window,
        cellKnown,
        hasProduction: cellKnown && state.startedAtMs !== null,
        oee: oeeIn(source, window),
        totals: totalsIn(source, window),
        trend: oeeTrend(source, window),
        alarmRows: [...alarmRows].reverse(),
        alarms: analyseAlarms(alarmRows, window),
        activeAlarmsNow: cellKnown ? getAlarmRecords(state).filter((a) => a.clearedAtMs === null).length : 0,
        cycles,
        cycleStats: cycleStats(cycles),
        histogram: cycleHistogram(cycles),
        previousCycleStats: previous,
        downtime,
        downtimeCauses: downtimeByCause(downtime),
        timeline: timelineIn(source, window),
    };
}

/** Events and alarms that belong to one cycle: its own events, and everything during it. */
export function cycleDetail(state: ProductionState, cycle: CycleRecord): { events: MonitoringEvent[]; alarms: AlarmRow[] } {
    const events = timelineIn(state, { fromMs: cycle.startMs, toMs: cycle.endMs }).filter((e) => e.relatedId === cycle.id || (e.type !== 'cycle-complete' && e.type !== 'cycle-ended'));
    return { events, alarms: getAlarmRecords(state).filter((a) => a.raisedAtMs >= cycle.startMs && a.raisedAtMs <= cycle.endMs).map(toAlarmRow) };
}

/** Events around an alarm: its own life cycle and what happened within 3 s of it being raised. */
export function alarmDetail(state: ProductionState, row: AlarmRow): { lifecycle: MonitoringEvent[]; related: MonitoringEvent[] } {
    const all = timelineIn(state, { fromMs: 0, toMs: clockOf(state) });
    return { lifecycle: all.filter((e) => e.relatedId === row.record.id), related: all.filter((e) => e.relatedId !== row.record.id && Math.abs(e.atMs - row.record.raisedAtMs) <= 3000) };
}

/* ---------------- Export ---------------- */

export interface ExportFile {
    filename: string;
    content: string;
    /** Data rows, without the header. */
    rows: number;
}

const csvCell = (value: string | number | null): string => {
    const text = value === null ? '' : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function toCsv(header: string[], rows: (string | number | null)[][]): string {
    return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const seconds = (ms: number | null): string | null => (ms === null ? null : (ms / 1000).toFixed(1));
const fraction = (v: number | null): string | null => (v === null ? null : (v * 100).toFixed(1));

/** The four reports, built from the view, so they contain exactly what the filters show. */
export function buildExports(view: MonitoringView): Record<'alarms' | 'cycles' | 'oee' | 'events', ExportFile> {
    const alarmRows = view.alarmRows.map((r) => [r.record.id, r.record.title, r.component, r.category, r.record.severity, seconds(r.record.raisedAtMs), STATUS_LABEL[r.status], seconds(r.record.acknowledgedAtMs), seconds(r.record.clearedAtMs), r.record.description]);
    const cycleRows = view.cycles.map((c) => [c.id, c.cellId, seconds(c.startMs), seconds(c.endMs), seconds(c.durationMs), c.status, c.unit, c.minSpeedPercent, isLongCycle(c) ? 'yes' : 'no', c.endEvent]);
    const o = view.oee;
    const oeeRows: (string | number | null)[][] = [
        ['Time range', `${seconds(view.window.fromMs)} to ${seconds(view.window.toMs)}`, 's (simulated)'],
        ['Planned production time', seconds(o.plannedTimeMs), 's'],
        ['Downtime', seconds(o.downtimeMs), 's'],
        ['Operating time', seconds(o.operatingTimeMs), 's'],
        ['Ideal cycle time', seconds(o.idealCycleMs), 's'],
        ['Total units', o.totalUnits, 'units'],
        ['Good units', o.goodUnits, 'units'],
        ['Rejected units', o.rejectedUnits, 'units'],
        ['Availability', fraction(o.availability), '%'],
        ['Performance', fraction(o.performance), '%'],
        ['Quality', fraction(o.quality), '%'],
        ['OEE', fraction(o.oee), '%'],
        ...o.notes.map((n) => ['Note', n, ''] as (string | number | null)[]),
    ];
    const eventRows = view.timeline.map((e) => [e.id, seconds(e.atMs), EVENT_TYPE_LABEL[e.type], e.source, e.message, e.context]);
    const note = 'Practice simulation data';
    return {
        alarms: { filename: 'alarm-log.csv', rows: alarmRows.length, content: toCsv(['Alarm ID', 'Title', 'Component', 'Category', 'Severity', 'Raised (s)', 'Status', 'Acknowledged (s)', 'Cleared (s)', `Description (${note})`], alarmRows) },
        cycles: { filename: 'cycle-times.csv', rows: cycleRows.length, content: toCsv(['Cycle ID', 'Cell', 'Start (s)', 'End (s)', 'Duration (s)', 'Status', 'Unit', 'Lowest speed (%)', 'Above the long-cycle limit', `End event (${note})`], cycleRows) },
        oee: { filename: 'oee-summary.csv', rows: oeeRows.length, content: toCsv(['Item', 'Value', `Unit (${note})`], oeeRows) },
        events: { filename: 'production-events.csv', rows: eventRows.length, content: toCsv(['Event ID', 'Time (s)', 'Type', 'Source', 'Message', `Context (${note})`], eventRows) },
    };
}
