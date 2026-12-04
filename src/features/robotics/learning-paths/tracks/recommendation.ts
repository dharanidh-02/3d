/**
 * Task 6 Learning Paths: deterministic next-step recommendation.
 *
 * Priority (first match wins):
 *   0. Not enrolled anywhere: start the first unit of the first track (the research's example
 *      linear pathway, Robotics Engineer).
 *   1. Continue a unit that is in progress (active path first, then most recent activity).
 *   2. The next incomplete unit whose prerequisites are complete (active path first).
 *   3. A path is blocked: the missing prerequisite unit that can be started now.
 *   4. A practical lab activity of a completed unit, when its lab module is built and lab
 *      results are reported to Learning Paths.
 *   5. Supplementary learning: an optional topic of a completed unit not yet studied.
 *   6. Enrolled paths complete: the next suggested track not yet enrolled, else a completion message.
 *
 * No randomness and no language model. Completion, eligibility and competency are decided
 * only by the rules in progress.ts.
 */

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import type { DashboardModuleDefinition } from '../../dashboard/types';
import { DEFAULT_LEARNING_TRACKS_DATASET } from './data/tracks';
import { completedUnitIds, getPathUnitProgress } from './progress';
import type { LearnerLearningState, LearningRecommendation, LearningTrackRecord, LearningTracksDataset, LearningUnitRecord } from './types';

const DS = DEFAULT_LEARNING_TRACKS_DATASET;

/** Units have no page of their own: every unit step opens Learning Paths. */
export const LEARNING_PATHS_HREF = '/paths';

export interface RecommendationOptions {
    passedExperimentIds?: string[];
    registry?: DashboardModuleDefinition[];
    /** True when passed lab experiments are reported to Learning Paths. Without that, a lab activity could never be completed, so none is recommended. */
    labResultsAvailable?: boolean;
}

function prerequisiteNote(unit: LearningUnitRecord, ds: LearningTracksDataset): string {
    if (!unit.prerequisiteModuleIds.length) return 'No prerequisites.';
    return `Prerequisites complete: ${unit.prerequisiteModuleIds.map((id) => ds.units.find((u) => u.id === id)?.title ?? id).join(', ')}.`;
}

function unitStep(kind: LearningRecommendation['kind'], path: LearningTrackRecord, unit: LearningUnitRecord, reason: string, ds: LearningTracksDataset): LearningRecommendation {
    return {
        kind,
        activityTitle: unit.title,
        pathId: path.id,
        pathTitle: path.title,
        unitId: unit.id,
        unitTitle: unit.title,
        reason,
        prerequisitesMet: true,
        prerequisiteStatus: prerequisiteNote(unit, ds),
        estimatedMinutes: unit.estimatedDurationMinutes,
        difficulty: unit.difficultyLevel,
        href: LEARNING_PATHS_HREF,
    };
}

/** Enrolled paths that still exist: the active one first, then the most recently active. */
function orderedEnrolledPaths(state: LearnerLearningState, ds: LearningTracksDataset): LearningTrackRecord[] {
    return state.records
        .filter((r) => ds.tracks.some((p) => p.id === r.pathId))
        .sort((a, b) => Number(b.pathId === state.activePathId) - Number(a.pathId === state.activePathId) || b.lastActivityDate.localeCompare(a.lastActivityDate) || a.pathId.localeCompare(b.pathId))
        .map((r) => ds.tracks.find((p) => p.id === r.pathId)!);
}

export function recommendNextLearning(state: LearnerLearningState, ds: LearningTracksDataset = DS, options: RecommendationOptions = {}): LearningRecommendation {
    const registry = options.registry ?? DASHBOARD_MODULES;
    const passedLab = new Set(options.passedExperimentIds ?? []);
    const paths = orderedEnrolledPaths(state, ds);

    // 0. Not enrolled.
    if (!paths.length) {
        const path = ds.tracks.find((p) => p.availability === 'available');
        const unit = path ? ds.units.find((u) => u.id === path.moduleIds[0]) : undefined;
        if (path && unit) {
            return { ...unitStep('enrol', path, unit, `You are not enrolled in a learning path. ${path.title} is the main path; enrol to start its first unit.`, ds), activityTitle: `Enrol in ${path.title}` };
        }
    }

    const views = new Map(paths.map((p) => [p.id, getPathUnitProgress(p.id, state, ds, [...passedLab])]));

    // 1. Continue an in-progress unit.
    for (const path of paths) {
        const v = views.get(path.id)!.find((x) => x.status === 'in-progress');
        if (v) return unitStep('continue-unit', path, v.unit, `You started this unit in ${path.title} and have not completed it. Still to do: ${v.missingRequirements.join(' ')}`, ds);
    }

    // 2. Next eligible unit.
    for (const path of paths) {
        const list = views.get(path.id)!;
        const v = list.find((x) => x.status === 'available');
        if (v) {
            const done = list.filter((x) => x.status === 'completed').length;
            return unitStep('next-unit', path, v.unit, `Next unit in ${path.title} after ${done} of ${list.length} completed; its prerequisites are complete.`, ds);
        }
    }

    // 3. Blocked by a prerequisite in another path.
    const done = completedUnitIds(state, ds);
    for (const path of paths) {
        const locked = views.get(path.id)!.find((x) => x.status === 'locked');
        if (!locked) continue;
        for (const missingId of locked.missingPrerequisiteIds) {
            const unit = ds.units.find((u) => u.id === missingId);
            const owner = unit ? ds.tracks.find((p) => p.id === unit.pathId) : undefined;
            if (!unit || !owner || owner.availability !== 'available') continue;
            if (!unit.prerequisiteModuleIds.every((id) => done.has(id))) continue;
            const enrolled = state.records.some((r) => r.pathId === owner.id);
            return unitStep('prerequisite-unit', owner, unit, `${locked.unit.title} in ${path.title} needs this unit first.${enrolled ? '' : ` Enrol in ${owner.title} to start it.`}`, ds);
        }
    }

    // 4. A practical lab activity of a completed unit, only when its module is built and results can be recorded.
    for (const path of options.labResultsAvailable ? paths : []) {
        for (const v of views.get(path.id)!.filter((x) => x.status === 'completed')) {
            for (const a of ds.activities.filter((x) => x.unitId === v.unit.id && x.experimentId)) {
                if (passedLab.has(a.experimentId!)) continue;
                const mod = registry.find((m) => m.id === a.platformModuleId);
                if (!mod || mod.implementation !== 'built' || !mod.href) continue;
                return {
                    kind: 'practical-activity',
                    activityTitle: a.name,
                    pathId: path.id,
                    pathTitle: path.title,
                    unitId: v.unit.id,
                    unitTitle: v.unit.title,
                    reason: `You completed ${v.unit.title}. This lab experiment is its practical evidence and you have not passed it yet.`,
                    prerequisitesMet: true,
                    prerequisiteStatus: 'The unit is complete.',
                    estimatedMinutes: null,
                    difficulty: v.unit.difficultyLevel,
                    href: mod.href,
                };
            }
        }
    }

    // 5. Supplementary: an optional topic of a completed unit.
    for (const path of paths) {
        const record = state.records.find((r) => r.pathId === path.id)!;
        for (const v of views.get(path.id)!.filter((x) => x.status === 'completed')) {
            const topic = ds.topics.find((t) => t.unitId === v.unit.id && t.optional && !record.completedTopicIds.includes(t.id));
            if (topic) {
                return {
                    kind: 'supplementary',
                    activityTitle: topic.title,
                    pathId: path.id,
                    pathTitle: path.title,
                    unitId: v.unit.id,
                    unitTitle: v.unit.title,
                    reason: `An optional topic of ${v.unit.title} that you have not studied. It does not affect completion.`,
                    prerequisitesMet: true,
                    prerequisiteStatus: 'The unit is complete.',
                    estimatedMinutes: null,
                    difficulty: v.unit.difficultyLevel,
                    href: LEARNING_PATHS_HREF,
                };
            }
        }
    }

    // 6. Another path.
    const enrolledIds = new Set(state.records.map((r) => r.pathId));
    const order = [...paths.flatMap((p) => p.suggestedNextTrackIds), ...ds.tracks.map((p) => p.id)];
    for (const id of order) {
        const path = ds.tracks.find((p) => p.id === id);
        if (!path || enrolledIds.has(id) || path.availability !== 'available') continue;
        const unit = ds.units.find((u) => u.id === path.moduleIds[0]);
        if (!unit || !unit.prerequisiteModuleIds.every((u) => done.has(u))) continue;
        return { ...unitStep('new-path', path, unit, `You have completed the units of your enrolled path${paths.length === 1 ? '' : 's'}. ${path.title} is the suggested next path.`, ds), activityTitle: `Enrol in ${path.title}` };
    }

    return {
        kind: 'all-complete',
        activityTitle: 'All learning paths are complete',
        pathId: null,
        pathTitle: null,
        unitId: null,
        unitTitle: null,
        reason: 'Every unit of every learning path is complete.',
        prerequisitesMet: true,
        prerequisiteStatus: 'Not applicable.',
        estimatedMinutes: null,
        difficulty: null,
        href: LEARNING_PATHS_HREF,
    };
}

/** Tracks the learner could start next, in the deterministic suggested order. */
export function getRecommendedLearningPaths(state: LearnerLearningState, ds: LearningTracksDataset = DS): LearningTrackRecord[] {
    const enrolled = new Set(state.records.map((r) => r.pathId));
    const paths = orderedEnrolledPaths(state, ds);
    const order = [...new Set([...paths.flatMap((p) => p.suggestedNextTrackIds), ...ds.tracks.map((p) => p.id)])];
    return order.map((id) => ds.tracks.find((p) => p.id === id)).filter((p): p is LearningTrackRecord => !!p && !enrolled.has(p.id) && p.availability === 'available');
}
