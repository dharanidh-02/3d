/**
 * Task 6 Learning Paths: service layer (the API other modules call).
 *
 * State is read and written through a LearningStateStore. The platform has no sign-in or
 * learner database yet, so the app uses the browser store (browserStore.ts); tests and a
 * future platform-backed store use the same interface.
 */

import type { LearnerProgressRecord, LearningSequenceStep, PrerequisiteCheckResult } from '../schemas/types';
import * as catalogue from './catalogue';
import { DEFAULT_LEARNING_TRACKS_DATASET } from './data/tracks';
import {
    LearningError,
    checkLearningPrerequisites,
    completeActivity,
    completeTopic,
    emptyLearnerState,
    enrol,
    getAvailableLearningUnits,
    getCompletedLearningUnits,
    getLearnerLearningProgress,
    getLearningCompetencies,
    getLockedLearningUnits,
    getNextLearningUnit,
    getPathUnitProgress,
    getRecommendedLearningSequence,
    getUnitProgress,
    recordLabResults,
    setActivePath,
    startUnit,
    submitKnowledgeCheck,
    type LearnerLearningProgress,
} from './progress';
import { getRecommendedLearningPaths, recommendNextLearning } from './recommendation';
import type {
    AssessmentAttemptResult,
    CompetencyProgress,
    LearnerLearningState,
    LearningRecommendation,
    LearningTrackRecord,
    LearningTracksDataset,
    LearningUnitRecord,
    TrackCategory,
    UnitProgressView,
} from './types';

export interface LearningStateStore {
    load(learnerId: string): LearnerLearningState | null;
    save(state: LearnerLearningState): void;
}

export class InMemoryLearningStateStore implements LearningStateStore {
    private readonly states = new Map<string, string>();
    load(learnerId: string): LearnerLearningState | null {
        const raw = this.states.get(learnerId);
        return raw ? (JSON.parse(raw) as LearnerLearningState) : null;
    }
    save(state: LearnerLearningState): void {
        this.states.set(state.learnerId, JSON.stringify(state));
    }
}

/** Passed Robotics Labs experiments (existing Feature 6 results). */
export interface LabResultsProvider {
    getPassedExperimentIds(learnerId: string): string[];
}

export type LearningProgressUpdate =
    | { action: 'start' }
    | { action: 'complete-topic'; topicId: string }
    | { action: 'complete-activity'; activityId: string }
    | { action: 'submit-assessment'; assessmentId: string; answers: number[] };

export interface LearningServiceOptions {
    now?: () => Date;
    labResults?: LabResultsProvider;
    dataset?: LearningTracksDataset;
}

export class LearningPathsService {
    private readonly ds: LearningTracksDataset;
    private readonly now: () => string;

    constructor(
        private readonly store: LearningStateStore,
        private readonly options: LearningServiceOptions = {}
    ) {
        this.ds = options.dataset ?? DEFAULT_LEARNING_TRACKS_DATASET;
        this.now = () => (options.now ?? (() => new Date()))().toISOString();
    }

    /* ---- Catalogue ---- */
    getAllLearningPaths(): LearningTrackRecord[] {
        return catalogue.getAllLearningPaths(this.ds);
    }
    getLearningPathById(pathId: string) {
        return catalogue.getLearningPathById(pathId, this.ds);
    }
    getLearningPathsByCategory(category: TrackCategory) {
        return catalogue.getLearningPathsByCategory(category, this.ds);
    }
    getLearningUnits(pathId: string) {
        return catalogue.getLearningUnits(pathId, this.ds);
    }
    getLearningUnitById(unitId: string) {
        return catalogue.getLearningUnitById(unitId, this.ds);
    }
    getTopicsByUnit(unitId: string) {
        return catalogue.getTopicsByUnit(unitId, this.ds);
    }
    getLearningPathPrerequisites(pathId: string) {
        return catalogue.getLearningPathPrerequisites(pathId, this.ds);
    }
    getLearningActivities(unitId: string) {
        return catalogue.getLearningActivities(unitId, this.ds);
    }
    getLearningAssessments(unitId: string) {
        return catalogue.getLearningAssessments(unitId, this.ds);
    }

    /* ---- Learner state ---- */
    private passed(learnerId: string): string[] {
        return this.options.labResults?.getPassedExperimentIds(learnerId) ?? [];
    }

    /** Loads the learner's state and applies any new lab results. */
    getState(learnerId: string): LearnerLearningState {
        if (!learnerId?.trim()) throw new LearningError('ACCESS_DENIED', 'A learner is required.');
        const stored = this.store.load(learnerId);
        if (stored && stored.learnerId !== learnerId) throw new LearningError('ACCESS_DENIED', 'A learner may only read their own progress.');
        const state = stored ?? emptyLearnerState(learnerId);
        const withLabs = recordLabResults(state, this.passed(learnerId), this.now(), this.ds);
        if (withLabs !== state) this.store.save(withLabs);
        return withLabs;
    }

    private commit(next: LearnerLearningState): LearnerLearningState {
        this.store.save(next);
        return next;
    }

    enrol(learnerId: string, pathId: string): LearnerLearningState {
        return this.commit(enrol(this.getState(learnerId), pathId, this.now(), this.ds));
    }

    setActivePath(learnerId: string, pathId: string): LearnerLearningState {
        return this.commit(setActivePath(this.getState(learnerId), pathId, this.now(), this.ds));
    }

    checkLearningPrerequisites(unitId: string, learnerId: string): PrerequisiteCheckResult {
        return checkLearningPrerequisites(unitId, this.getState(learnerId), this.ds);
    }

    getNextLearningUnit(pathId: string, learnerId: string): LearningUnitRecord | null {
        return getNextLearningUnit(pathId, this.getState(learnerId), this.ds);
    }

    getRecommendedLearningSequence(pathId: string, learnerId: string): LearningSequenceStep[] {
        return getRecommendedLearningSequence(pathId, this.getState(learnerId), this.ds);
    }

    getAvailableLearningUnits(pathId: string, learnerId: string): LearningUnitRecord[] {
        return getAvailableLearningUnits(pathId, this.getState(learnerId), this.ds);
    }

    getLockedLearningUnits(pathId: string, learnerId: string): LearningUnitRecord[] {
        return getLockedLearningUnits(pathId, this.getState(learnerId), this.ds);
    }

    getPathUnitProgress(pathId: string, learnerId: string): UnitProgressView[] {
        return getPathUnitProgress(pathId, this.getState(learnerId), this.ds, this.passed(learnerId));
    }

    getLearnerLearningProgress(learnerId: string): LearnerLearningProgress {
        return getLearnerLearningProgress(this.getState(learnerId), this.ds, this.passed(learnerId));
    }

    /** Applies one learner action to a unit. The item must belong to the unit. */
    updateLearningProgress(learnerId: string, unitId: string, data: LearningProgressUpdate): { progress: UnitProgressView; attempt?: AssessmentAttemptResult } {
        const state = this.getState(learnerId);
        const now = this.now();
        const belongs = (owner: string | undefined, what: string) => {
            if (owner !== unitId) throw new LearningError('INVALID_STATE', `The ${what} does not belong to unit "${unitId}".`);
        };
        let next: LearnerLearningState;
        let attempt: AssessmentAttemptResult | undefined;
        if (data.action === 'start') {
            next = startUnit(state, unitId, now, this.ds);
        } else if (data.action === 'complete-topic') {
            belongs(this.ds.topics.find((t) => t.id === data.topicId)?.unitId ?? unitId, 'topic');
            next = completeTopic(state, data.topicId, now, this.ds);
        } else if (data.action === 'complete-activity') {
            belongs(this.ds.activities.find((a) => a.id === data.activityId)?.unitId ?? unitId, 'activity');
            next = completeActivity(state, data.activityId, now, this.ds);
        } else {
            belongs(this.ds.assessments.find((a) => a.id === data.assessmentId)?.unitId ?? unitId, 'assessment');
            const r = submitKnowledgeCheck(state, data.assessmentId, data.answers, now, this.ds);
            next = r.state;
            attempt = r.attempt;
        }
        if (next !== state) this.commit(next);
        return { progress: getUnitProgress(unitId, next, this.ds, this.passed(learnerId)), attempt };
    }

    getCompletedLearningUnits(learnerId: string): LearningUnitRecord[] {
        return getCompletedLearningUnits(this.getState(learnerId), this.ds);
    }

    getLearningCompetencies(learnerId: string): CompetencyProgress[] {
        return getLearningCompetencies(this.getState(learnerId), this.ds, this.passed(learnerId));
    }

    getRecommendedLearningPaths(learnerId: string): LearningTrackRecord[] {
        return getRecommendedLearningPaths(this.getState(learnerId), this.ds);
    }

    getNextRecommendation(learnerId: string): LearningRecommendation {
        return recommendNextLearning(this.getState(learnerId), this.ds, { passedExperimentIds: this.passed(learnerId), labResultsAvailable: !!this.options.labResults });
    }

    /**
     * Feature 5 progress records for the learner. This is the Robotics Labs
     * LearningProgressProvider shape, so the Dashboard reads the same records.
     */
    getProgress(learnerId: string): LearnerProgressRecord[] {
        const state = this.getState(learnerId);
        return state.records.map((r) => ({ ...r, currentModuleId: r.currentModuleId && state.startedUnitIds.includes(r.currentModuleId) ? r.currentModuleId : null }));
    }
}
