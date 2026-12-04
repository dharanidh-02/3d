/**
 * Task 1 Dashboard: deterministic progress rules.
 *
 * Learning-path unit progress  = completed units in the path / units in the path × 100
 *   (reuses Feature 5 calculateCompletionPercentage; stored percentages are not trusted).
 * Lab-backed module progress   = experiments with a COMPLETED attempt / experiments in the
 *   module's labs × 100.
 * Overall module completion    = completed tracked modules / tracked modules × 100.
 *
 * Module status:
 *   completed   : every required item is complete (100 %).
 *   in-progress : at least one item started (an enrolled path, or any experiment attempt,
 *                 including a failed one) but not 100 %.
 *   not-started : progress is tracked but there is no record. Opening a lab does not count.
 *   not-tracked : the module has no progress source yet (never shown as complete).
 * Display status: modules that are not built show "Coming Soon" whatever the learner data.
 */

import type { LearnerProgressRecord, LearningPathRecord } from '../learning-paths/schemas/types';
import { calculateCompletionPercentage } from '../learning-paths/progression/service';
import type { ExperimentExecutionRecord, ExperimentRecord, LabRecord } from '../robotics-labs/schemas/types';
import type { DashboardModuleDefinition, DashboardModuleState, LearnerModuleStatus, ModuleStatistics } from './types';

export interface ProgressContext {
    authenticated: boolean;
    paths: LearningPathRecord[];
    progress: LearnerProgressRecord[];
    labs: LabRecord[];
    experiments: ExperimentRecord[];
    executions: ExperimentExecutionRecord[];
}

export const percent = (done: number, total: number): number => (total <= 0 ? 0 : Math.round((done / total) * 100));

/** Completed module IDs restricted to units that really belong to the path. */
export function validCompletedUnits(path: LearningPathRecord, record: LearnerProgressRecord): string[] {
    const inPath = new Set(path.moduleIds);
    return [...new Set(record.completedModuleIds)].filter((id) => inPath.has(id));
}

export function pathCompletionPercent(path: LearningPathRecord, record: LearnerProgressRecord): number {
    return calculateCompletionPercentage(path, { completedModuleIds: validCompletedUnits(path, record) });
}

function learnerStatusFor(done: number, total: number, started: boolean): LearnerModuleStatus {
    if (total > 0 && done >= total) return 'completed';
    return started || done > 0 ? 'in-progress' : 'not-started';
}

export function computeModuleState(def: DashboardModuleDefinition, ctx: ProgressContext): DashboardModuleState {
    const navigable = def.href !== null && def.implementation !== 'no-route';
    let learnerStatus: LearnerModuleStatus = 'not-tracked';
    let completedItems = 0;
    let totalItems = 0;
    let completionPercent: number | null = null;
    let reason = 'This module does not record progress yet.';
    let locked = false;

    if (def.progressSource.kind === 'learning-paths') {
        totalItems = ctx.paths.reduce((s, p) => s + p.moduleIds.length, 0);
        if (ctx.authenticated) {
            for (const rec of ctx.progress) {
                const path = ctx.paths.find((p) => p.id === rec.pathId);
                if (path) completedItems += validCompletedUnits(path, rec).length;
            }
            learnerStatus = learnerStatusFor(completedItems, totalItems, ctx.progress.length > 0);
            completionPercent = percent(completedItems, totalItems);
            reason = `${completedItems} of ${totalItems} learning units completed.`;
        } else {
            reason = 'Sign in to record learning-path progress.';
        }
    } else if (def.progressSource.kind === 'labs') {
        const labIds = new Set(def.progressSource.labIds);
        const exps = ctx.experiments.filter((e) => labIds.has(e.labId));
        totalItems = exps.length;
        if (ctx.authenticated) {
            const mine = ctx.executions.filter((x) => labIds.has(x.labId));
            completedItems = exps.filter((e) => mine.some((x) => x.experimentId === e.id && x.status === 'COMPLETED')).length;
            learnerStatus = learnerStatusFor(completedItems, totalItems, mine.length > 0);
            completionPercent = percent(completedItems, totalItems);
            reason = `${completedItems} of ${totalItems} experiments completed.`;
            const completedModules = new Set(ctx.progress.flatMap((p) => p.completedModuleIds));
            const prereqs = ctx.labs.filter((l) => labIds.has(l.id)).flatMap((l) => l.prerequisiteModuleIds);
            locked = mine.length === 0 && prereqs.length > 0 && prereqs.every((m) => !completedModules.has(m));
        } else {
            reason = 'Sign in to record lab progress.';
        }
    }

    let displayStatus: DashboardModuleState['displayStatus'];
    if (def.implementation !== 'built') {
        displayStatus = 'Coming Soon';
        reason = `${def.implementation === 'no-route' ? 'Not built and no page yet.' : 'Page in preparation.'} ${reason}`;
    } else if (locked) {
        displayStatus = 'Locked';
        reason = 'Complete the prerequisite learning units first.';
    } else if (learnerStatus === 'completed') displayStatus = 'Completed';
    else if (learnerStatus === 'in-progress') displayStatus = 'In Progress';
    else displayStatus = 'Available';

    return { module: def, displayStatus, learnerStatus, completionPercent, completedItems, totalItems, navigable, statusReason: reason.trim() };
}

export function computeModuleStatistics(states: DashboardModuleState[]): ModuleStatistics {
    const tracked = states.filter((s) => s.learnerStatus !== 'not-tracked');
    const completed = tracked.filter((s) => s.learnerStatus === 'completed').length;
    return {
        totalModules: states.length,
        trackedModules: tracked.length,
        completed,
        inProgress: tracked.filter((s) => s.learnerStatus === 'in-progress').length,
        notStarted: tracked.filter((s) => s.learnerStatus === 'not-started').length,
        notTracked: states.length - tracked.length,
        overallCompletionPercent: percent(completed, tracked.length),
    };
}
