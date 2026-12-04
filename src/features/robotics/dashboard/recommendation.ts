/**
 * Task 1 Dashboard: deterministic next-step recommendation.
 *
 * Priority:
 *  1. Continue an already-started lab experiment (READY, IN_PROGRESS or PAUSED).
 *  2. Continue the active path's current unit if it is incomplete and its prerequisites are met.
 *  3. Otherwise the next eligible unit of the active path (Feature 5 recommendNextModule,
 *     which verifies prerequisites).
 *  4. No active path: the first eligible unit of an introductory path (no prerequisite paths).
 *  5. Everything in enrolled paths complete: the first unlocked path not yet enrolled,
 *     otherwise a completion message.
 * No randomness and no LLM. A unit with unmet mandatory prerequisites is never recommended.
 */

import type { LearnerProgressRecord, LearningModuleRecord, LearningPathRecord } from '../learning-paths/schemas/types';
import { checkModulePrerequisites, generateLearningSequence } from '../learning-paths/prerequisites/engine';
import { recommendNextModule } from '../learning-paths/progression/service';
import type { ExperimentExecutionRecord, ExperimentRecord } from '../robotics-labs/schemas/types';
import type { DashboardModuleDefinition, NextStepRecommendation } from './types';
import { pathCompletionPercent, validCompletedUnits } from './progress';

export interface RecommendationContext {
    paths: LearningPathRecord[];
    modules: LearningModuleRecord[];
    progress: LearnerProgressRecord[];
    experiments: ExperimentRecord[];
    executions: ExperimentExecutionRecord[];
    registry: DashboardModuleDefinition[];
}

/** Units have no page of their own yet, so unit steps open Learning Paths. */
export const LEARNING_PATHS_HREF = '/paths';
const STARTED = ['READY', 'IN_PROGRESS', 'PAUSED'];

/** The record the learner is actively following: incomplete, most recent activity first. */
export function selectActivePathRecord(paths: LearningPathRecord[], progress: LearnerProgressRecord[]): LearnerProgressRecord | null {
    const candidates = progress
        .filter((r) => {
            const path = paths.find((p) => p.id === r.pathId);
            return path && pathCompletionPercent(path, r) < 100;
        })
        .sort((a, b) => b.lastActivityDate.localeCompare(a.lastActivityDate) || a.pathId.localeCompare(b.pathId));
    return candidates[0] ?? null;
}

function unitStep(
    kind: NextStepRecommendation['kind'],
    path: LearningPathRecord,
    unit: LearningModuleRecord,
    reason: string,
    progressStatus: string
): NextStepRecommendation {
    return {
        kind,
        title: unit.title,
        pathId: path.id,
        pathTitle: path.title,
        moduleName: 'Learning Paths',
        unitId: unit.id,
        difficulty: unit.difficultyLevel,
        estimatedMinutes: unit.estimatedDurationMinutes,
        reason,
        prerequisitesMet: true,
        prerequisiteNote: unit.prerequisiteModuleIds.length ? `Prerequisites complete: ${unit.prerequisiteModuleIds.join(', ')}.` : 'No prerequisites.',
        href: LEARNING_PATHS_HREF,
        progressStatus,
    };
}

function firstAvailableUnit(path: LearningPathRecord, modules: LearningModuleRecord[], completedModuleIds: string[]): LearningModuleRecord | undefined {
    const seq = generateLearningSequence(path.id, modules, { completedModuleIds });
    return seq.find((s) => s.status === 'available')?.module;
}

export function recommendNextStep(ctx: RecommendationContext): NextStepRecommendation {
    // 1. Continue a started experiment.
    const started = ctx.executions
        .filter((x) => STARTED.includes(x.status))
        .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt) || a.id.localeCompare(b.id))[0];
    if (started) {
        const exp = ctx.experiments.find((e) => e.id === started.experimentId);
        const owner = ctx.registry.find((m) => m.progressSource.kind === 'labs' && m.progressSource.labIds.includes(started.labId));
        if (exp && owner) {
            const href = owner.href ?? LEARNING_PATHS_HREF;
            return {
                kind: 'continue-experiment',
                title: exp.title,
                moduleName: owner.name,
                experimentId: exp.id,
                difficulty: exp.difficultyLevel,
                estimatedMinutes: exp.estimatedDurationMinutes,
                reason: `You started attempt ${started.attemptNumber} of this experiment and have not finished it.`,
                prerequisitesMet: started.prerequisitesSatisfiedAtStart,
                prerequisiteNote: started.prerequisitesSatisfiedAtStart ? 'Prerequisites were satisfied when you started.' : 'Prerequisites were pending at start.',
                href,
                progressStatus: started.status === 'PAUSED' ? 'Paused' : started.status === 'READY' ? 'Ready to begin' : 'In progress',
            };
        }
    }

    // Units completed in ANY path count toward prerequisites (paths share units, e.g. mod-fund-anatomy).
    const allCompleted = new Set(
        ctx.progress.flatMap((r) => {
            const p = ctx.paths.find((x) => x.id === r.pathId);
            return p ? validCompletedUnits(p, r) : [];
        })
    );

    // 2–3. Active path.
    const active = selectActivePathRecord(ctx.paths, ctx.progress);
    if (active) {
        const path = ctx.paths.find((p) => p.id === active.pathId)!;
        const completed = validCompletedUnits(path, active);
        const record = { ...active, completedModuleIds: [...allCompleted] };
        const current = ctx.modules.find((m) => m.id === active.currentModuleId && m.pathId === path.id);
        if (current && !completed.includes(current.id) && checkModulePrerequisites(current, record).satisfied) {
            return unitStep('continue-unit', path, current, `This is your current unit in ${path.title}.`, 'In progress');
        }
        const next = recommendNextModule(path.id, ctx.modules, record);
        if (next.module) {
            return unitStep('next-unit', path, next.module, `Next unit in ${path.title} after ${completed.length} completed unit(s); its prerequisites are complete.`, 'Not started');
        }
        // Active path is blocked by missing prerequisites: fall through to an eligible introductory unit.
    }

    // 4. Introductory unit when there is no enrolment, or the active path is blocked.
    const enrolled = new Set(ctx.progress.map((p) => p.pathId));
    if (active || enrolled.size === 0) {
        for (const path of ctx.paths.filter((p) => p.prerequisitePathIds.length === 0)) {
            const unit = firstAvailableUnit(path, ctx.modules, [...allCompleted]);
            if (unit && !allCompleted.has(unit.id)) {
                return unitStep('introductory-unit', path, unit, `A starting unit with no unmet prerequisites in ${path.title}.`, 'Not started');
            }
        }
    }

    // 5. Enrolled paths complete (or blocked): suggest another unlocked path.
    const completedPaths = new Set(
        ctx.progress.filter((r) => {
            const p = ctx.paths.find((x) => x.id === r.pathId);
            return p && pathCompletionPercent(p, r) === 100;
        }).map((r) => r.pathId)
    );
    for (const path of ctx.paths) {
        if (enrolled.has(path.id)) continue;
        if (!path.prerequisitePathIds.every((id) => completedPaths.has(id))) continue;
        const unit = firstAvailableUnit(path, ctx.modules, [...allCompleted]);
        if (unit) {
            return unitStep('new-path', path, unit, `You have finished your current path work. ${path.title} is unlocked and you have not started it.`, 'Not started');
        }
    }

    return {
        kind: 'all-complete',
        title: 'All available learning units are complete',
        moduleName: 'My Progress',
        reason: 'Every unlocked learning path you can start has been completed.',
        prerequisitesMet: true,
        prerequisiteNote: 'Not applicable.',
        href: '/progress',
        progressStatus: 'Completed',
    };
}
