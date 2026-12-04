/**
 * Task 6 Learning Paths: prerequisites, sequence, learner progress and competencies.
 *
 * All rules are deterministic and reuse Feature 5:
 *   - prerequisites  : checkModulePrerequisites
 *   - sequence       : generateLearningSequence (topological order, throws on a cycle)
 *   - unit completion: canCompleteModule (required topics + required activities + passed check)
 *   - path percentage: calculateCompletionPercentage
 *
 * Rules specific to the tracks:
 *   - A unit completed in ANY enrolled path counts toward prerequisites (cross-path).
 *   - Opening or starting a unit never completes it.
 *   - A self-declared activity counts toward unit completion but is never competency evidence.
 *   - Competency evidence is a passed knowledge check or a passed lab experiment only.
 *   - Records keep IDs that no longer exist in the curriculum; views ignore them, nothing is deleted.
 */

import { checkModulePrerequisites, generateLearningSequence } from '../prerequisites/engine';
import { calculateCompletionPercentage, canCompleteModule } from '../progression/service';
import type { AssessmentResultRecord, LearnerProgressRecord, LearningSequenceStep, PrerequisiteCheckResult } from '../schemas/types';
import { DEFAULT_LEARNING_TRACKS_DATASET } from './data/tracks';
import {
    SIMULATION_DISCLAIMER,
    type AssessmentAttemptResult,
    type CompetencyProgress,
    type LearnerLearningState,
    type LearningEvent,
    type LearningTracksDataset,
    type LearningUnitRecord,
    type PathProgressView,
    type UnitAssessmentRecord,
    type UnitProgressView,
    type UnitStatus,
} from './types';

const DS = DEFAULT_LEARNING_TRACKS_DATASET;

export type LearningErrorCode =
    | 'UNKNOWN_PATH'
    | 'UNKNOWN_UNIT'
    | 'UNKNOWN_TOPIC'
    | 'UNKNOWN_ACTIVITY'
    | 'UNKNOWN_ASSESSMENT'
    | 'PATH_NOT_AVAILABLE'
    | 'PATH_PREREQUISITES_NOT_MET'
    | 'NOT_ENROLLED'
    | 'PREREQUISITES_NOT_MET'
    | 'UNIT_NOT_STARTED'
    | 'TOPIC_PREREQUISITES_NOT_MET'
    | 'LAB_RESULT_REQUIRED'
    | 'INVALID_ANSWERS'
    | 'ACCESS_DENIED'
    | 'INVALID_STATE';

export class LearningError extends Error {
    constructor(
        public readonly code: LearningErrorCode,
        message: string
    ) {
        super(message);
        this.name = 'LearningError';
    }
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const percent = (done: number, total: number): number => (total <= 0 ? 0 : Math.round((done / total) * 100));

export function emptyLearnerState(learnerId: string): LearnerLearningState {
    return { learnerId, activePathId: null, records: [], startedUnitIds: [], history: [] };
}

function recordFor(state: LearnerLearningState, pathId: string): LearnerProgressRecord | undefined {
    return state.records.find((r) => r.pathId === pathId);
}

/** Completed unit IDs that still exist in the curriculum and belong to the record's path. */
export function completedUnitIds(state: LearnerLearningState, ds: LearningTracksDataset = DS): Set<string> {
    const done = new Set<string>();
    for (const r of state.records) {
        const path = ds.tracks.find((p) => p.id === r.pathId);
        if (!path) continue;
        for (const id of r.completedModuleIds) if (path.moduleIds.includes(id)) done.add(id);
    }
    return done;
}

/* ---------------- Prerequisites and sequence ---------------- */

export function checkLearningPrerequisites(unitId: string, state: LearnerLearningState, ds: LearningTracksDataset = DS): PrerequisiteCheckResult {
    const unit = ds.units.find((u) => u.id === unitId);
    if (!unit) return { satisfied: false, missingModuleIds: [], missingAlternativeGroups: [], satisfiedOptionalModuleIds: [], reason: `Unit "${unitId}" does not exist.` };
    return checkModulePrerequisites(unit, { completedModuleIds: [...completedUnitIds(state, ds)] });
}

/** Ordered units of a path with completed / available / locked status. Throws on a circular dependency. */
export function getRecommendedLearningSequence(pathId: string, state: LearnerLearningState, ds: LearningTracksDataset = DS): LearningSequenceStep[] {
    return generateLearningSequence(pathId, ds.units, { completedModuleIds: [...completedUnitIds(state, ds)] });
}

function unitStatus(unit: LearningUnitRecord, state: LearnerLearningState, done: Set<string>, ds: LearningTracksDataset): { status: UnitStatus; reason: string; missing: string[] } {
    if (done.has(unit.id)) return { status: 'completed', reason: 'All completion criteria were met.', missing: [] };
    const check = checkModulePrerequisites(unit, { completedModuleIds: [...done] });
    if (!check.satisfied) {
        const names = check.missingModuleIds.map((id) => ds.units.find((u) => u.id === id)?.title ?? id);
        return { status: 'locked', reason: `Complete first: ${names.join(', ')}.`, missing: check.missingModuleIds };
    }
    if (state.startedUnitIds.includes(unit.id)) return { status: 'in-progress', reason: 'You started this unit and have not completed it.', missing: [] };
    return { status: 'available', reason: unit.prerequisiteModuleIds.length ? 'Prerequisites are complete.' : 'No prerequisites.', missing: [] };
}

function passedLabActivityIds(unit: LearningUnitRecord, ds: LearningTracksDataset, passedExperimentIds: string[]): string[] {
    const passed = new Set(passedExperimentIds);
    return ds.activities.filter((a) => a.unitId === unit.id && a.experimentId && passed.has(a.experimentId)).map((a) => a.id);
}

export function getUnitProgress(unitId: string, state: LearnerLearningState, ds: LearningTracksDataset = DS, passedExperimentIds: string[] = []): UnitProgressView {
    const unit = ds.units.find((u) => u.id === unitId);
    if (!unit) throw new LearningError('UNKNOWN_UNIT', `Unit "${unitId}" does not exist.`);
    const done = completedUnitIds(state, ds);
    const { status, reason, missing } = unitStatus(unit, state, done, ds);
    const record = recordFor(state, unit.pathId);
    const topics = new Set(record?.completedTopicIds ?? []);
    const activities = new Set([...(record?.completedActivityIds ?? []), ...passedLabActivityIds(unit, ds, passedExperimentIds)]);
    const attempts = (record?.assessmentResults ?? []).filter((r) => unit.assessmentIds.includes(r.assessmentId));
    const { requiredTopicIds, requiredActivityIds } = unit.completionConditions;
    const assessmentPassed = attempts.some((r) => r.passed);

    const missingRequirements: string[] = [];
    if (status !== 'completed') {
        for (const id of requiredTopicIds) if (!topics.has(id)) missingRequirements.push(`Study the topic "${ds.topics.find((t) => t.id === id)?.title ?? id}".`);
        for (const id of requiredActivityIds) if (!activities.has(id)) missingRequirements.push(`Confirm the activity "${ds.activities.find((a) => a.id === id)?.name ?? id}".`);
        if (!assessmentPassed) missingRequirements.push('Pass the knowledge check.');
    }
    return {
        unit,
        status,
        reason,
        missingPrerequisiteIds: missing,
        topicsDone: requiredTopicIds.filter((id) => topics.has(id)).length,
        topicsRequired: requiredTopicIds.length,
        activitiesDone: requiredActivityIds.filter((id) => activities.has(id)).length,
        activitiesRequired: requiredActivityIds.length,
        assessmentPassed,
        bestScorePercent: attempts.length ? Math.max(...attempts.map((r) => r.scorePercent)) : null,
        attempts: attempts.length,
        missingRequirements,
    };
}

export function getPathUnitProgress(pathId: string, state: LearnerLearningState, ds: LearningTracksDataset = DS, passedExperimentIds: string[] = []): UnitProgressView[] {
    return getRecommendedLearningSequence(pathId, state, ds).map((s) => getUnitProgress(s.module.id, state, ds, passedExperimentIds));
}

/** Units the learner can work on now (in progress or available). */
export function getAvailableLearningUnits(pathId: string, state: LearnerLearningState, ds: LearningTracksDataset = DS): LearningUnitRecord[] {
    return getPathUnitProgress(pathId, state, ds).filter((v) => v.status === 'available' || v.status === 'in-progress').map((v) => v.unit);
}

export function getLockedLearningUnits(pathId: string, state: LearnerLearningState, ds: LearningTracksDataset = DS): LearningUnitRecord[] {
    return getPathUnitProgress(pathId, state, ds).filter((v) => v.status === 'locked').map((v) => v.unit);
}

/** The unit to work on next in a path: an in-progress unit first, then the first available one. */
export function getNextLearningUnit(pathId: string, state: LearnerLearningState, ds: LearningTracksDataset = DS): LearningUnitRecord | null {
    const views = getPathUnitProgress(pathId, state, ds);
    return (views.find((v) => v.status === 'in-progress') ?? views.find((v) => v.status === 'available'))?.unit ?? null;
}

/* ---------------- State changes (pure: each returns a new state) ---------------- */

function event(state: LearnerLearningState, e: LearningEvent): void {
    state.history.push(e);
}

function touch(record: LearnerProgressRecord, now: string): void {
    record.lastActivityDate = now;
    if (record.status !== 'Completed') record.status = 'In Progress';
}

export function enrol(state: LearnerLearningState, pathId: string, now: string, ds: LearningTracksDataset = DS): LearnerLearningState {
    const path = ds.tracks.find((p) => p.id === pathId);
    if (!path) throw new LearningError('UNKNOWN_PATH', `Learning path "${pathId}" does not exist.`);
    if (path.availability !== 'available') throw new LearningError('PATH_NOT_AVAILABLE', `${path.title} is not available yet.`);
    const next = clone(state);
    if (recordFor(next, pathId)) {
        if (!next.activePathId) next.activePathId = pathId;
        return next;
    }
    const completedPaths = new Set(next.records.filter((r) => r.status === 'Completed').map((r) => r.pathId));
    const missing = path.prerequisitePathIds.filter((id) => !completedPaths.has(id));
    if (missing.length) throw new LearningError('PATH_PREREQUISITES_NOT_MET', `Complete first: ${missing.join(', ')}.`);
    next.records.push({
        learnerId: next.learnerId,
        pathId,
        enrolmentDate: now,
        currentModuleId: null,
        completedModuleIds: [],
        completedTopicIds: [],
        completedActivityIds: [],
        assessmentResults: [],
        competencyLevel: 'L0',
        completionPercentage: 0,
        lastActivityDate: now,
        status: 'Not Started',
    });
    next.activePathId = pathId;
    event(next, { at: now, kind: 'enrolled', pathId, detail: `Enrolled in ${path.title}.` });
    return next;
}

export function setActivePath(state: LearnerLearningState, pathId: string, now: string, ds: LearningTracksDataset = DS): LearnerLearningState {
    if (!recordFor(state, pathId)) throw new LearningError('NOT_ENROLLED', 'Enrol in the path before making it your active path.');
    if (state.activePathId === pathId) return state;
    const next = clone(state);
    next.activePathId = pathId;
    event(next, { at: now, kind: 'active-path-set', pathId, detail: `Active path set to ${ds.tracks.find((p) => p.id === pathId)?.title ?? pathId}.` });
    return next;
}

function requireUnit(unitId: string, ds: LearningTracksDataset): LearningUnitRecord {
    const unit = ds.units.find((u) => u.id === unitId);
    if (!unit) throw new LearningError('UNKNOWN_UNIT', `Unit "${unitId}" does not exist.`);
    return unit;
}

function requireWorkable(state: LearnerLearningState, unit: LearningUnitRecord, ds: LearningTracksDataset): LearnerProgressRecord {
    const record = recordFor(state, unit.pathId);
    if (!record) throw new LearningError('NOT_ENROLLED', 'Enrol in the learning path first.');
    const started = state.startedUnitIds.includes(unit.id) || completedUnitIds(state, ds).has(unit.id);
    if (!started) throw new LearningError('UNIT_NOT_STARTED', `Start the unit "${unit.title}" first.`);
    return record;
}

/** Starts or resumes a unit. Starting never completes anything. */
export function startUnit(state: LearnerLearningState, unitId: string, now: string, ds: LearningTracksDataset = DS): LearnerLearningState {
    const unit = requireUnit(unitId, ds);
    if (!recordFor(state, unit.pathId)) throw new LearningError('NOT_ENROLLED', 'Enrol in the learning path first.');
    const check = checkLearningPrerequisites(unitId, state, ds);
    if (!check.satisfied) throw new LearningError('PREREQUISITES_NOT_MET', check.reason);
    const next = clone(state);
    const record = recordFor(next, unit.pathId)!;
    const done = completedUnitIds(next, ds).has(unitId);
    next.activePathId = unit.pathId;
    if (!done) record.currentModuleId = unitId;
    if (!done && !next.startedUnitIds.includes(unitId)) {
        next.startedUnitIds.push(unitId);
        touch(record, now);
        event(next, { at: now, kind: 'unit-started', pathId: unit.pathId, unitId, detail: `Started ${unit.title}.` });
    }
    return next;
}

/** Marks the unit complete only if the Feature 5 completion rule is satisfied. */
function completeUnitIfEligible(next: LearnerLearningState, unit: LearningUnitRecord, now: string, ds: LearningTracksDataset): void {
    const done = completedUnitIds(next, ds);
    if (done.has(unit.id)) return;
    const record = recordFor(next, unit.pathId)!;
    const eligible = canCompleteModule(unit, { ...record, completedModuleIds: [...done] }).eligible;
    if (!eligible) return;
    const path = ds.tracks.find((p) => p.id === unit.pathId)!;
    record.completedModuleIds.push(unit.id);
    record.completionPercentage = calculateCompletionPercentage(path, { completedModuleIds: record.completedModuleIds });
    if (unit.difficultyLevel > record.competencyLevel) record.competencyLevel = unit.difficultyLevel;
    event(next, { at: now, kind: 'unit-completed', pathId: path.id, unitId: unit.id, detail: `Completed ${unit.title}.` });
    if (record.completionPercentage === 100) {
        record.status = 'Completed';
        record.currentModuleId = null;
        event(next, { at: now, kind: 'path-completed', pathId: path.id, detail: `Completed ${path.title}.` });
    } else {
        record.currentModuleId = getNextLearningUnit(path.id, next, ds)?.id ?? null;
    }
}

export function completeTopic(state: LearnerLearningState, topicId: string, now: string, ds: LearningTracksDataset = DS): LearnerLearningState {
    const topic = ds.topics.find((t) => t.id === topicId);
    if (!topic) throw new LearningError('UNKNOWN_TOPIC', `Topic "${topicId}" does not exist.`);
    const unit = requireUnit(topic.unitId, ds);
    const current = requireWorkable(state, unit, ds);
    if (current.completedTopicIds.includes(topicId)) return state;
    const missing = topic.prerequisiteTopicIds.filter((id) => !current.completedTopicIds.includes(id));
    if (missing.length) {
        const names = missing.map((id) => ds.topics.find((t) => t.id === id)?.title ?? id);
        throw new LearningError('TOPIC_PREREQUISITES_NOT_MET', `Study first: ${names.join(', ')}.`);
    }
    const next = clone(state);
    const record = recordFor(next, unit.pathId)!;
    record.completedTopicIds.push(topicId);
    touch(record, now);
    event(next, { at: now, kind: 'topic-completed', pathId: unit.pathId, unitId: unit.id, itemId: topicId, detail: `Studied the topic ${topic.title}.` });
    completeUnitIfEligible(next, unit, now, ds);
    return next;
}

/** Confirms a self-declared activity. Lab activities are completed only by a lab result. */
export function completeActivity(state: LearnerLearningState, activityId: string, now: string, ds: LearningTracksDataset = DS): LearnerLearningState {
    const activity = ds.activities.find((a) => a.id === activityId);
    if (!activity) throw new LearningError('UNKNOWN_ACTIVITY', `Activity "${activityId}" does not exist.`);
    if (activity.completionMode === 'lab-result') throw new LearningError('LAB_RESULT_REQUIRED', 'This activity is completed only by a passed Robotics Labs experiment.');
    const unit = requireUnit(activity.unitId, ds);
    const current = requireWorkable(state, unit, ds);
    if (current.completedActivityIds.includes(activityId)) return state;
    const next = clone(state);
    const record = recordFor(next, unit.pathId)!;
    record.completedActivityIds.push(activityId);
    touch(record, now);
    event(next, { at: now, kind: 'activity-completed', pathId: unit.pathId, unitId: unit.id, itemId: activityId, detail: `Confirmed the activity ${activity.name}.` });
    completeUnitIfEligible(next, unit, now, ds);
    return next;
}

/** Records lab activities for experiments the learner has passed in Robotics Labs (existing Feature 6 results). */
export function recordLabResults(state: LearnerLearningState, passedExperimentIds: string[], now: string, ds: LearningTracksDataset = DS): LearnerLearningState {
    const passed = new Set(passedExperimentIds);
    let next: LearnerLearningState | null = null;
    for (const activity of ds.activities) {
        if (!activity.experimentId || !passed.has(activity.experimentId)) continue;
        const unit = requireUnit(activity.unitId, ds);
        const record = recordFor(next ?? state, unit.pathId);
        if (!record || record.completedActivityIds.includes(activity.id)) continue;
        next = next ?? clone(state);
        const target = recordFor(next, unit.pathId)!;
        target.completedActivityIds.push(activity.id);
        event(next, { at: now, kind: 'activity-completed', pathId: unit.pathId, unitId: unit.id, itemId: activity.id, detail: `Lab experiment passed: ${activity.name}.` });
    }
    return next ?? state;
}

export function scoreKnowledgeCheck(assessment: UnitAssessmentRecord, answers: number[], now: string): AssessmentAttemptResult {
    const total = assessment.questions.length;
    if (!Array.isArray(answers) || answers.length !== total || answers.some((a, i) => !Number.isInteger(a) || a < 0 || a >= assessment.questions[i].options.length)) {
        throw new LearningError('INVALID_ANSWERS', 'Answer every question before submitting.');
    }
    const perQuestion = assessment.questions.map((question, i) => ({ questionId: question.id, correct: answers[i] === question.correctIndex, explanation: question.explanation }));
    const correct = perQuestion.filter((p) => p.correct).length;
    const scorePercent = percent(correct, total);
    return { result: { assessmentId: assessment.id, passed: scorePercent >= assessment.passPercent, scorePercent, completedAt: now }, correct, total, perQuestion };
}

/** Scores a knowledge check and keeps the attempt. Every attempt is kept; none is overwritten. */
export function submitKnowledgeCheck(
    state: LearnerLearningState,
    assessmentId: string,
    answers: number[],
    now: string,
    ds: LearningTracksDataset = DS
): { state: LearnerLearningState; attempt: AssessmentAttemptResult } {
    const assessment = ds.assessments.find((a) => a.id === assessmentId);
    if (!assessment) throw new LearningError('UNKNOWN_ASSESSMENT', `Assessment "${assessmentId}" does not exist.`);
    const unit = requireUnit(assessment.unitId, ds);
    requireWorkable(state, unit, ds);
    const attempt = scoreKnowledgeCheck(assessment, answers, now);
    const next = clone(state);
    const record = recordFor(next, unit.pathId)!;
    record.assessmentResults.push(attempt.result);
    touch(record, now);
    event(next, {
        at: now,
        kind: 'assessment-attempt',
        pathId: unit.pathId,
        unitId: unit.id,
        itemId: assessmentId,
        detail: `${attempt.result.passed ? 'Passed' : 'Did not pass'} the knowledge check for ${unit.title} with ${attempt.result.scorePercent} %.`,
    });
    completeUnitIfEligible(next, unit, now, ds);
    return { state: next, attempt };
}

/* ---------------- Views ---------------- */

export function getPathProgress(pathId: string, state: LearnerLearningState, ds: LearningTracksDataset = DS, passedExperimentIds: string[] = []): PathProgressView {
    const path = ds.tracks.find((p) => p.id === pathId);
    if (!path) throw new LearningError('UNKNOWN_PATH', `Learning path "${pathId}" does not exist.`);
    const record = recordFor(state, pathId);
    const views = getPathUnitProgress(pathId, state, ds, passedExperimentIds);
    const count = (s: UnitStatus) => views.filter((v) => v.status === s).length;
    const completed = count('completed');
    const unitIds = new Set(path.moduleIds);
    const topicIds = new Set(ds.topics.filter((t) => unitIds.has(t.unitId)).map((t) => t.id));
    const activities = ds.activities.filter((a) => unitIds.has(a.unitId));
    const passedLab = new Set(passedExperimentIds);
    const doneActivities = new Set(record?.completedActivityIds ?? []);
    const passedChecks = new Set((record?.assessmentResults ?? []).filter((r) => r.passed).map((r) => r.assessmentId));
    return {
        pathId,
        enrolled: !!record,
        active: state.activePathId === pathId,
        completionPercent: percent(completed, views.length),
        completedUnits: completed,
        inProgressUnits: count('in-progress'),
        availableUnits: count('available'),
        lockedUnits: count('locked'),
        remainingUnits: views.length - completed,
        totalUnits: views.length,
        completedTopics: (record?.completedTopicIds ?? []).filter((id) => topicIds.has(id)).length,
        completedActivities: activities.filter((a) => doneActivities.has(a.id) || (a.experimentId !== null && passedLab.has(a.experimentId))).length,
        totalActivities: activities.length,
        assessmentsPassed: path.assessmentIds.filter((id) => passedChecks.has(id)).length,
        estimatedMinutesCompleted: views.filter((v) => v.status === 'completed').reduce((s, v) => s + v.unit.estimatedDurationMinutes, 0),
        lastActivityDate: record?.lastActivityDate ?? null,
        status: record ? (completed === views.length && views.length > 0 ? 'Completed' : record.status) : 'Not Enrolled',
    };
}

export interface LearnerLearningProgress {
    learnerId: string;
    activePathId: string | null;
    paths: PathProgressView[];
    overall: {
        /** Completed units / units of the enrolled paths × 100. null when not enrolled. */
        completionPercent: number | null;
        completedUnits: number;
        inProgressUnits: number;
        totalUnits: number;
        completedTopics: number;
        completedActivities: number;
        assessmentsPassed: number;
        estimatedMinutesCompleted: number;
        lastActivityDate: string | null;
    };
    /** Latest first. */
    history: LearningEvent[];
}

export function getLearnerLearningProgress(state: LearnerLearningState, ds: LearningTracksDataset = DS, passedExperimentIds: string[] = []): LearnerLearningProgress {
    const paths = state.records.filter((r) => ds.tracks.some((p) => p.id === r.pathId)).map((r) => getPathProgress(r.pathId, state, ds, passedExperimentIds));
    const sum = (f: (p: PathProgressView) => number) => paths.reduce((s, p) => s + f(p), 0);
    const dates = paths.map((p) => p.lastActivityDate).filter((d): d is string => !!d).sort();
    const total = sum((p) => p.totalUnits);
    return {
        learnerId: state.learnerId,
        activePathId: state.activePathId,
        paths,
        overall: {
            completionPercent: paths.length ? percent(sum((p) => p.completedUnits), total) : null,
            completedUnits: sum((p) => p.completedUnits),
            inProgressUnits: sum((p) => p.inProgressUnits),
            totalUnits: total,
            completedTopics: sum((p) => p.completedTopics),
            completedActivities: sum((p) => p.completedActivities),
            assessmentsPassed: sum((p) => p.assessmentsPassed),
            estimatedMinutesCompleted: sum((p) => p.estimatedMinutesCompleted),
            lastActivityDate: dates.length ? dates[dates.length - 1] : null,
        },
        history: [...state.history].reverse(),
    };
}

export function getCompletedLearningUnits(state: LearnerLearningState, ds: LearningTracksDataset = DS): LearningUnitRecord[] {
    const done = completedUnitIds(state, ds);
    return ds.units.filter((u) => done.has(u.id));
}

function passedResults(state: LearnerLearningState): AssessmentResultRecord[] {
    return state.records.flatMap((r) => r.assessmentResults.filter((x) => x.passed));
}

/**
 * Competency progress from evidence only: passed knowledge checks and passed lab experiments.
 * Developing   : some evidence.
 * Demonstrated : the knowledge check of every mapped unit in the learner's enrolled paths is passed.
 */
export function getLearningCompetencies(state: LearnerLearningState, ds: LearningTracksDataset = DS, passedExperimentIds: string[] = []): CompetencyProgress[] {
    const passedChecks = new Set(passedResults(state).map((r) => r.assessmentId));
    const passedLab = new Set(passedExperimentIds);
    const enrolled = new Set(state.records.map((r) => r.pathId));
    return ds.competencies.map((competency) => {
        const mapped = ds.units.filter((u) => u.competencyIds.includes(competency.id));
        const inEnrolled = mapped.filter((u) => enrolled.has(u.pathId));
        const knowledge = mapped.filter((u) => u.assessmentIds.some((id) => passedChecks.has(id)));
        const practical = [...new Set(ds.assessments.filter((a) => mapped.some((u) => u.id === a.unitId)).flatMap((a) => a.practicalExperimentIds))].filter((id) => passedLab.has(id));
        const allEnrolledPassed = inEnrolled.length > 0 && inEnrolled.every((u) => knowledge.includes(u));
        const status = allEnrolledPassed ? 'Demonstrated' : knowledge.length || practical.length ? 'Developing' : 'Not evidenced';
        const note =
            status === 'Not evidenced'
                ? 'No assessment or practical evidence yet.'
                : `${knowledge.length} knowledge check(s) passed${practical.length ? ` and ${practical.length} lab experiment(s) passed` : '; no practical lab evidence yet'}. ${SIMULATION_DISCLAIMER}`;
        return { competency, status, knowledgeEvidenceUnitIds: knowledge.map((u) => u.id), practicalEvidenceExperimentIds: practical, mappedUnitIds: mapped.map((u) => u.id), note };
    });
}
