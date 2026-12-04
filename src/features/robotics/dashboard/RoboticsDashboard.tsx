'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { SECTOR } from '@/sector.config';
import { Link } from '@/features/sector-shell/nav';
import { ErrorState, LoadingState, ProgressIndicator } from '../ui/states';
import { useModuleShell } from '../ui/ModuleShell';
import { MODES, getModulesForMode } from '../ui/modes';
import { NAV_GROUPS } from './registry';
import { BrowserLearningStateStore, DEVICE_LEARNER_ID, DEVICE_STORAGE_NOTE } from '../learning-paths/tracks/browserStore';
import { LearningPathsService } from '../learning-paths/tracks/service';
import { BrowserExamProgressStore, emptyExamProgress, getExamActivity } from '../exam-prep/progress';
import { DeviceDashboardDataSource, loadDashboard } from './service';
import type { DashboardDataSource, DashboardLoadResult, DashboardModel, DashboardModuleState, ModuleDisplayStatus } from './types';

const STATUS_TONE: Record<ModuleDisplayStatus, string> = {
    Completed: 'bg-good-soft text-good',
    'In Progress': 'bg-accent-soft text-accent',
    Available: 'bg-stamp-soft text-stamp',
    Locked: 'bg-warn-soft text-warn',
    'Coming Soon': 'bg-sunk text-muted',
};

const STATUS_FILTERS: ('All' | ModuleDisplayStatus)[] = ['All', 'Available', 'In Progress', 'Completed', 'Locked', 'Coming Soon'];

function formatDate(iso: string | null): string {
    if (!iso) return 'No activity yet';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: iso.length > 10 ? 'short' : undefined });
}

function StatTile({ label, value, hint }: { label: string; value: string; hint: string }) {
    return (
        <div className="card p-4">
            <div className="text-muted text-[13px] font-semibold">{label}</div>
            <div className="text-[28px] font-extrabold leading-tight mt-1">{value}</div>
            <div className="text-muted text-[13px] mt-1">{hint}</div>
        </div>
    );
}

function ModuleCard({ s }: { s: DashboardModuleState }) {
    const body = (
        <>
            <div className="flex items-start gap-3">
                <Glyph e={s.module.icon} size={36} tile />
                <div className="min-w-0 flex-1">
                    <div className="text-muted text-[12px] font-semibold">
                        Module {s.module.number} · {s.module.category}
                    </div>
                    <div className="font-bold text-[16px] leading-tight">{s.module.name}</div>
                </div>
                <span className={`chip shrink-0 ${STATUS_TONE[s.displayStatus]}`}>{s.displayStatus}</span>
            </div>
            <p className="text-muted text-[14px] flex-1">{s.module.description}</p>
            {s.completionPercent !== null && (
                <div className="space-y-1">
                    <ProgressIndicator value={s.completionPercent} label={`${s.module.name} progress`} />
                    <div className="text-muted text-[12px]">
                        {s.completionPercent} % · {s.completedItems} of {s.totalItems}
                    </div>
                </div>
            )}
            <div className="text-muted text-[12px]">{s.statusReason}</div>
        </>
    );
    if (!s.navigable || !s.module.href) {
        return (
            <div className="card p-4 flex flex-col gap-3 opacity-80" aria-disabled="true" title="No page yet">
                {body}
            </div>
        );
    }
    return (
        <Link href={s.module.href} className="card card-hover p-4 flex flex-col gap-3">
            {body}
        </Link>
    );
}

function DashboardView({ model, onRefresh, refreshing }: { model: DashboardModel; onRefresh: () => void; refreshing: boolean }) {
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>('All');
    const [byMode, setByMode] = useState(false);
    const { mode } = useModuleShell();
    const modeLabel = MODES.find((m) => m.id === mode)?.label ?? mode;
    const { overall, moduleStats: st, nextStep: next, activePath } = model;

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        const inMode = byMode ? new Set(getModulesForMode(mode).map((m) => m.id)) : null;
        return model.modules.filter(
            (s) =>
                (!inMode || inMode.has(s.module.id)) &&
                (status === 'All' || s.displayStatus === status) &&
                (!q || s.module.name.toLowerCase().includes(q) || s.module.description.toLowerCase().includes(q) || s.module.category.toLowerCase().includes(q))
        );
    }, [model.modules, query, status, byMode, mode]);

    return (
        <div className="space-y-8">
            {/* Section 1: welcome and overview */}
            <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0">
                    <h1 className="text-[28px] sm:text-[30px] font-extrabold leading-tight">
                        {model.learner?.displayName ? `Welcome back, ${model.learner.displayName}` : SECTOR.name}
                    </h1>
                    <p className="text-muted text-[15px] mt-2 max-w-[880px]">{SECTOR.intro}</p>
                    <p className="text-[15px] mt-2">
                        <span className="text-muted">Current learning path: </span>
                        <span className="font-semibold">{activePath ? activePath.title : 'None yet'}</span>
                    </p>
                </div>
                <div className="flex flex-wrap gap-2 self-start lg:self-auto">
                    <Link href={next.href} className="btn btn-primary btn-sm">
                        {next.kind.startsWith('continue') ? 'Continue learning' : 'Start learning'}
                    </Link>
                    <button type="button" className="btn btn-sm" onClick={onRefresh} disabled={refreshing}>
                        {refreshing ? 'Refreshing' : 'Refresh'}
                    </button>
                </div>
            </section>

            {model.notices.length > 0 && (
                <div className="card p-4 bg-warn-soft border-line text-[14px] space-y-1" role="status">
                    {model.notices.map((n) => (
                        <p key={n}>{n}</p>
                    ))}
                </div>
            )}

            {/* Section 2: progress summary */}
            <section aria-labelledby="dash-progress">
                <h2 id="dash-progress" className="text-[13px] font-bold tracking-[0.08em] uppercase text-muted mb-3">
                    Progress summary
                </h2>
                <div className="card p-5 mb-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="font-bold text-[16px]">Overall module completion</div>
                        <div className="text-[22px] font-extrabold">{st.overallCompletionPercent} %</div>
                    </div>
                    <div className="mt-2">
                        <ProgressIndicator value={st.overallCompletionPercent} label="Overall module completion" />
                    </div>
                    <p className="text-muted text-[13px] mt-2">
                        {st.completed} of {st.trackedModules} modules that record progress are complete. {st.notTracked} of {st.totalModules} modules do not record progress yet.
                        {overall.unitProgressPercent !== null && ` Learning units: ${overall.completedUnits} completed, ${overall.pendingUnits} pending (${overall.unitProgressPercent} %).`}
                    </p>
                </div>
                <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                    <StatTile label="Completed modules" value={String(st.completed)} hint="All required items done" />
                    <StatTile label="In progress" value={String(st.inProgress)} hint="Started, not finished" />
                    <StatTile label="Not started" value={String(st.notStarted)} hint="Tracked, no activity" />
                    <StatTile label="Last activity" value={overall.lastActivityDate ? formatDate(overall.lastActivityDate).split(',')[0] : 'None'} hint={overall.lastActivityDate ? formatDate(overall.lastActivityDate) : 'No activity recorded'} />
                </div>
                {(overall.completedPaths.length > 0 || model.competency.paths.length > 0 || model.competency.skillsDemonstrated.length > 0) && (
                    <div className="card p-4 mt-4 text-[14px] space-y-2">
                        {overall.completedPaths.length > 0 && <p>Completed learning paths: {overall.completedPaths.map((p) => p.title).join(', ')}</p>}
                        {model.competency.paths.map((p) => (
                            <p key={p.pathId}>
                                {p.title}: competency {p.levelName} ({p.level})
                            </p>
                        ))}
                        {model.competency.skillsDemonstrated.length > 0 && <p>Skills demonstrated in simulation: {model.competency.skillsDemonstrated.join(', ')}</p>}
                        <p className="text-muted text-[12px]">Demonstrated in simulation. Not a licence or authorisation.</p>
                    </div>
                )}
            </section>

            {/* Section 3: continue learning */}
            <section aria-labelledby="dash-next">
                <h2 id="dash-next" className="text-[13px] font-bold tracking-[0.08em] uppercase text-muted mb-3">
                    {next.kind.startsWith('continue') ? 'Continue learning' : 'Next learning step'}
                </h2>
                <div className="card p-5 flex flex-col gap-4 md:flex-row md:items-center">
                    <div className="flex-1 min-w-0 space-y-2">
                        <div className="font-bold text-[18px] leading-tight">{next.title}</div>
                        <div className="flex flex-wrap gap-2">
                            {next.pathTitle && <span className="chip bg-accent-soft text-accent">{next.pathTitle}</span>}
                            <span className="chip bg-sunk text-muted">{next.moduleName}</span>
                            {next.difficulty && <span className="chip bg-sunk text-muted">Level {next.difficulty}</span>}
                            {next.estimatedMinutes !== undefined && <span className="chip bg-sunk text-muted">About {next.estimatedMinutes} min</span>}
                            <span className="chip bg-stamp-soft text-stamp">{next.progressStatus}</span>
                        </div>
                        <p className="text-[14px]">{next.reason}</p>
                        <p className="text-muted text-[13px]">Prerequisites: {next.prerequisiteNote}</p>
                    </div>
                    <Link href={next.href} className="btn btn-primary self-start md:self-center">
                        {next.kind === 'all-complete' ? 'View my progress' : next.kind.startsWith('continue') ? 'Continue' : 'Start'}
                    </Link>
                </div>
            </section>

            {/* Section 4: all modules */}
            <section aria-labelledby="dash-modules">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-3">
                    <h2 id="dash-modules" className="text-[13px] font-bold tracking-[0.08em] uppercase text-muted">
                        All modules ({model.modules.length})
                    </h2>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search modules"
                            aria-label="Search modules"
                            className="card px-3 py-2 text-[14px] w-full sm:w-[220px]"
                        />
                        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status" className="card px-3 py-2 text-[14px]">
                            {STATUS_FILTERS.map((f) => (
                                <option key={f} value={f}>
                                    {f}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
                <label className="flex items-center gap-2 text-[14px] mb-2">
                    <input type="checkbox" checked={byMode} onChange={(e) => setByMode(e.target.checked)} />
                    Only modules planned for the {modeLabel} mode (selected in the mode bar above)
                </label>
                {filtered.length === 0 && <p className="text-muted text-[14px]">No modules match this search.</p>}
                {NAV_GROUPS.map((cat) => {
                    const items = filtered.filter((s) => s.module.navGroup === cat);
                    if (!items.length) return null;
                    return (
                        <div key={cat} className="mt-5">
                            <h3 className="font-bold text-[15px] mb-3">{cat}</h3>
                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                                {items.map((s) => (
                                    <ModuleCard key={s.module.id} s={s} />
                                ))}
                            </div>
                        </div>
                    );
                })}
            </section>

            {/* Section 5: recent activity */}
            <section aria-labelledby="dash-activity">
                <h2 id="dash-activity" className="text-[13px] font-bold tracking-[0.08em] uppercase text-muted mb-3">
                    Recent activity
                </h2>
                {model.recentActivity.length === 0 ? (
                    <div className="card p-5 text-[14px] text-muted">
                        {model.authenticated ? 'No learning activity recorded yet. Start the next learning step above.' : 'Activity appears here once you are signed in and start learning.'}
                    </div>
                ) : (
                    <ul className="card divide-y divide-[var(--line)]">
                        {model.recentActivity.map((a, i) => (
                            <li key={`${a.at}-${i}`} className="p-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0">
                                    <div className="font-semibold text-[14px]">{a.href ? <Link href={a.href}>{a.title}</Link> : a.title}</div>
                                    <div className="text-muted text-[13px]">{a.detail}</div>
                                </div>
                                <div className="text-muted text-[13px] shrink-0">{formatDate(a.at)}</div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}

/** Robotics Dashboard (Timeline Task 1): progress, next learning step and all 27 modules. */
export function RoboticsDashboard({ source }: { source?: DashboardDataSource }) {
    const dataSource = useMemo(
        () => source ?? new DeviceDashboardDataSource(new LearningPathsService(new BrowserLearningStateStore()), { learnerId: DEVICE_LEARNER_ID, storageNote: DEVICE_STORAGE_NOTE }, (learnerId) =>
                getExamActivity(new BrowserExamProgressStore().load(learnerId) ?? emptyExamProgress(learnerId))
            ),
        [source]
    );
    const [result, setResult] = useState<DashboardLoadResult | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async () => {
        setRefreshing(true);
        const r = await loadDashboard(dataSource);
        setResult(r);
        setRefreshing(false);
    }, [dataSource]);

    useEffect(() => {
        let cancelled = false;
        loadDashboard(dataSource).then((r) => {
            if (!cancelled) setResult(r);
        });
        return () => {
            cancelled = true;
        };
    }, [dataSource]);

    if (!result) {
        return (
            <div className="space-y-4">
                <h1 className="text-[28px] font-extrabold leading-tight">{SECTOR.name}</h1>
                <LoadingState label="Loading your dashboard" />
            </div>
        );
    }
    if (result.status === 'error') {
        return (
            <div className="space-y-4">
                <h1 className="text-[28px] font-extrabold leading-tight">{SECTOR.name}</h1>
                <ErrorState title="The dashboard could not load your progress." message={result.message} onRetry={load} />
            </div>
        );
    }
    return <DashboardView model={result.model} onRefresh={load} refreshing={refreshing} />;
}
