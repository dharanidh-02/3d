import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LEARNING_TOPICS } from '../data/topics';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { DeviceDashboardDataSource, loadDashboard } from '../../dashboard/service';
import type { DashboardModuleDefinition } from '../../dashboard/types';
import {
    BrowserLearningStateStore,
    DEFAULT_LEARNING_TRACKS_DATASET as DS,
    DEVICE_STORAGE_NOTE,
    InMemoryLearningStateStore,
    LEARNING_PATHS_HREF,
    LearningError,
    LearningPathsService,
    PASS_PERCENT,
    checkLearningPrerequisites,
    detectTopicCycles,
    emptyLearnerState,
    enrol,
    getAllLearningPaths,
    getCatalogueTotals,
    getLearningActivities,
    getLearningAssessments,
    getLearningPathById,
    getLearningPathPrerequisites,
    getLearningPathsByCategory,
    getLearningUnitById,
    getLearningUnits,
    getLockedLearningUnits,
    getNextLearningUnit,
    getRecommendedLearningSequence,
    getRelatedPlatformModules,
    getTopicsByUnit,
    getUnitsByComponent,
    getUnitsByExperiment,
    parseStoredState,
    recommendNextLearning,
    validateLearningTracks,
    type LearnerLearningState,
    type LearningTracksDataset,
    type LearningUnitRecord,
} from '../tracks/index';

const ROOT = process.cwd();
const APP = join(ROOT, 'src', 'app', 'robotics', '(app)');
const ME = 'learner-1';
const ENG = 'track-robotics-engineer';
const AUTO = 'track-automation';

/** A service with a controllable clock that advances one minute per call. */
function makeService(options: { passed?: string[]; dataset?: LearningTracksDataset } = {}) {
    let tick = 0;
    const store = new InMemoryLearningStateStore();
    const service = new LearningPathsService(store, {
        now: () => new Date(Date.UTC(2026, 11, 1, 9, tick++)),
        labResults: options.passed ? { getPassedExperimentIds: () => options.passed! } : undefined,
        dataset: options.dataset,
    });
    return { service, store };
}

const correctAnswers = (unitId: string, ds: LearningTracksDataset = DS) => ds.assessments.find((a) => a.unitId === unitId)!.questions.map((q) => q.correctIndex);

/** Does everything the completion criteria ask for, through the public API. */
function completeUnit(service: LearningPathsService, unitId: string, ds: LearningTracksDataset = DS) {
    const unit = ds.units.find((u) => u.id === unitId)!;
    service.updateLearningProgress(ME, unitId, { action: 'start' });
    for (const topicId of unit.completionConditions.requiredTopicIds) service.updateLearningProgress(ME, unitId, { action: 'complete-topic', topicId });
    for (const activityId of unit.completionConditions.requiredActivityIds) service.updateLearningProgress(ME, unitId, { action: 'complete-activity', activityId });
    return service.updateLearningProgress(ME, unitId, { action: 'submit-assessment', assessmentId: unit.assessmentIds[0], answers: correctAnswers(unitId, ds) });
}

const code = (fn: () => unknown): string => {
    try {
        fn();
    } catch (e) {
        return e instanceof LearningError ? e.code : `other:${String(e)}`;
    }
    return 'no-error';
};

describe('Task 6 Learning Paths (tracks)', () => {
    it('1. has the five Timeline learning paths with complete, valid records', () => {
        const paths = getAllLearningPaths();
        assert.deepEqual(paths.map((p) => p.title), ['Robotics Engineer', 'Automation', 'Perception', 'Physical AI', 'Technician']);
        assert.deepEqual(paths.map((p) => p.trackCategory), ['robotics-engineer', 'automation', 'perception', 'physical-ai', 'technician']);
        assert.deepEqual(paths.map((p) => p.moduleIds.length), [10, 10, 8, 7, 10]);
        for (const p of paths) {
            assert.equal(p.availability, 'available');
            assert.ok(p.description && p.targetLearner && p.learningObjectives.length && p.completionCriteria.length && p.roleIds.length && p.industryIds.length && p.domainIds.length);
            assert.ok(p.estimatedDurationHours > 0 && p.sources.length > 0 && p.competencyIds.length > 0);
            assert.equal(getLearningPathById(p.id), p);
            assert.deepEqual(getLearningPathsByCategory(p.trackCategory), [p]);
            assert.deepEqual(getLearningPathPrerequisites(p.id), []);
        }
        const report = validateLearningTracks();
        assert.deepEqual(report.errors, []);
        assert.equal(report.valid, true);
        assert.deepEqual(report.totals, { tracks: 5, units: 45, topics: 117, activities: 90, assessments: 45, questions: 135, competencies: 14, proposedUnits: 4 });
        assert.equal(getCatalogueTotals().units, 45);
    });

    it('1b. unit order follows research §5.1 and proposed units are labelled, never presented as research', () => {
        const steps = (pathId: string) => getLearningUnits(pathId).flatMap((u) => u.researchSteps);
        assert.deepEqual(steps(AUTO), ['Electrical basics', 'sensors and I/O', 'pneumatics', 'motors and VFDs', 'PLC (ladder → ST → SFC)', 'HMI/SCADA', 'networks', 'safety circuits', 'virtual commissioning', 'line project']);
        assert.deepEqual(steps(ENG), ['Mathematics', 'Physics', 'Programming', 'Electronics and sensors', 'Actuators and drives', 'Kinematics and dynamics', 'Control', 'ROS 2', 'Simulation', 'Perception', 'Motion planning', 'AI for robotics', 'Safety', 'Integration', 'Real-world project']);
        assert.deepEqual(steps('track-perception'), ['Linear algebra', 'image processing', 'camera models and calibration', '3D geometry', 'deep learning', 'point clouds', 'pose estimation', 'bin-picking project']);
        assert.deepEqual(steps('track-physical-ai'), ['Python + PyTorch', 'RL foundations', 'simulation and randomisation', 'imitation learning', 'sim-to-real', 'VLA/foundation models', 'learned-manipulation project']);
        assert.deepEqual(steps('track-technician'), ['Workshop safety', 'electrical and mechanical basics', 'drawings', 'robot operation and jogging', 'preventive maintenance', 'fault finding']);
        const proposed = DS.units.filter((u) => u.origin === 'proposed');
        assert.deepEqual([...new Set(proposed.map((u) => u.pathId))], ['track-technician']);
        for (const u of proposed) assert.ok(u.evidence !== 'Verified' && u.sources.length === 0 && u.researchSteps.length === 0);
        for (const u of DS.units.filter((x) => x.origin === 'research-sequence')) assert.ok(u.sources.every((s) => s.section === '§5.1' && s.page === 50));
        assert.equal(getLearningPathById(ENG)!.sequenceEvidence, 'Inferred', 'grouping 15 research steps into 10 units is not a research claim');
    });

    it('2. retrieves units in sequence with every required field', () => {
        const units = getLearningUnits(ENG);
        assert.deepEqual(units.map((u) => u.sequence), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        assert.deepEqual(units.map((u) => u.id), getLearningPathById(ENG)!.moduleIds);
        for (const u of DS.units) {
            assert.equal(getLearningUnitById(u.id), u);
            assert.ok(u.title && u.description && u.learningObjectives.length && u.estimatedDurationMinutes > 0 && u.difficultyLevel && u.completionCriteria.length === 3);
            assert.ok(u.topicIds.length >= 2 && u.activityIds.length >= 1 && u.assessmentIds.length === 1 && u.relatedPlatformModuleIds.length >= 1);
        }
        assert.equal(getLearningUnitById('nope'), undefined);
        assert.deepEqual(getLearningUnits('nope'), []);
    });

    it('3. topics link to existing components, machines, references and experiments, and reuse Feature 5 content', () => {
        for (const u of DS.units) {
            const topics = getTopicsByUnit(u.id);
            assert.deepEqual(topics.map((t) => t.id), u.topicIds);
            for (const t of topics) assert.ok(t.title && t.explanation && t.learningOutcomes.length);
        }
        const reused = DS.topics.filter((t) => t.contentTopicId);
        assert.ok(reused.length >= 30, `${reused.length} topics point at an existing Feature 5 topic`);
        for (const t of reused) {
            const source = LEARNING_TOPICS.find((x) => x.id === t.contentTopicId)!;
            assert.equal(t.evidence, 'Verified');
            for (const s of source.sources) assert.ok(t.sources.includes(s), 'the Feature 5 source object is reused, not copied');
        }
        for (const t of DS.topics.filter((x) => !x.sources.length)) assert.equal(t.evidence, 'Generic');
        assert.ok(getUnitsByComponent('servo-motor').length >= 3);
        assert.ok(getUnitsByExperiment('exp-plc-io-checkout').some((u) => u.pathId === AUTO));
        // An optional topic never blocks the required topic after it.
        const withOptional = DS.topics.filter((t) => t.optional);
        assert.ok(withOptional.length >= 5);
        for (const t of DS.topics) for (const p of t.prerequisiteTopicIds) assert.equal(DS.topics.find((x) => x.id === p)!.optional, false);
    });

    it('4. prerequisites block locked units, including across paths', () => {
        let state = enrol(emptyLearnerState(ME), ENG, '2026-12-01T09:00:00.000Z');
        assert.equal(checkLearningPrerequisites('eng-u01', state).satisfied, true);
        const check = checkLearningPrerequisites('eng-u02', state);
        assert.equal(check.satisfied, false);
        assert.deepEqual(check.missingModuleIds, ['eng-u01']);
        assert.equal(checkLearningPrerequisites('nope', state).satisfied, false);
        assert.deepEqual(getLockedLearningUnits(ENG, state).map((u) => u.id), getLearningUnits(ENG).slice(1).map((u) => u.id));

        const { service } = makeService();
        service.enrol(ME, ENG);
        assert.equal(code(() => service.updateLearningProgress(ME, 'eng-u02', { action: 'start' })), 'PREREQUISITES_NOT_MET');
        assert.equal(code(() => service.updateLearningProgress(ME, 'auto-u01', { action: 'start' })), 'NOT_ENROLLED');
        completeUnit(service, 'eng-u01');
        assert.equal(service.checkLearningPrerequisites('eng-u02', ME).satisfied, true);

        // Cross-path: a unit of one path requires a unit of another path.
        const cross: LearningTracksDataset = { ...DS, units: DS.units.map((u) => (u.id === 'auto-u01' ? { ...u, prerequisiteModuleIds: ['eng-u01'] } : u)) };
        assert.deepEqual(validateLearningTracks(cross).errors, []);
        state = enrol(emptyLearnerState(ME), AUTO, '2026-12-01T09:00:00.000Z', cross);
        assert.equal(checkLearningPrerequisites('auto-u01', state, cross).satisfied, false);
        const x = makeService({ dataset: cross });
        x.service.enrol(ME, AUTO);
        assert.equal(code(() => x.service.updateLearningProgress(ME, 'auto-u01', { action: 'start' })), 'PREREQUISITES_NOT_MET');
        const blocked = x.service.getNextRecommendation(ME);
        assert.equal(blocked.kind, 'prerequisite-unit');
        assert.equal(blocked.unitId, 'eng-u01');
        x.service.enrol(ME, ENG);
        completeUnit(x.service, 'eng-u01', cross);
        assert.equal(x.service.checkLearningPrerequisites('auto-u01', ME).satisfied, true, 'a unit completed in another path satisfies the prerequisite');
    });

    it('5. detects circular dependencies between units and between topics', () => {
        assert.deepEqual(validateLearningTracks().circularDependencies, []);
        const cyclic: LearningTracksDataset = { ...DS, units: DS.units.map((u) => (u.id === 'eng-u01' ? { ...u, prerequisiteModuleIds: ['eng-u03'] } : u)) };
        const report = validateLearningTracks(cyclic);
        assert.equal(report.valid, false);
        assert.ok(report.circularDependencies.length > 0 && report.errors.some((e) => e.code === 'CIRCULAR_DEPENDENCY'));
        assert.throws(() => getRecommendedLearningSequence(ENG, emptyLearnerState(ME), cyclic), /circular dependency/i);
        const self: LearningTracksDataset = { ...DS, units: DS.units.map((u) => (u.id === 'eng-u01' ? { ...u, prerequisiteModuleIds: ['eng-u01'] } : u)) };
        assert.ok(validateLearningTracks(self).errors.some((e) => e.code === 'SELF_PREREQUISITE'));
        assert.equal(detectTopicCycles([{ id: 'a', prerequisiteTopicIds: ['b'] }, { id: 'b', prerequisiteTopicIds: ['a'] }]).length, 1);
        assert.deepEqual(detectTopicCycles(DS.topics), []);
    });

    it('6. generates a deterministic sequence with correct statuses', () => {
        const fresh = enrol(emptyLearnerState(ME), ENG, '2026-12-01T09:00:00.000Z');
        const seq = getRecommendedLearningSequence(ENG, fresh);
        assert.deepEqual(seq.map((s) => s.module.id), getLearningPathById(ENG)!.moduleIds);
        assert.deepEqual(seq.map((s) => s.status), ['available', ...Array(9).fill('locked')]);
        assert.deepEqual(getRecommendedLearningSequence(ENG, fresh), seq);
        assert.deepEqual(getRecommendedLearningSequence('nope', fresh), []);
        assert.equal(getNextLearningUnit(ENG, fresh)!.id, 'eng-u01');

        const { service } = makeService();
        service.enrol(ME, ENG);
        completeUnit(service, 'eng-u01');
        completeUnit(service, 'eng-u02');
        assert.deepEqual(service.getRecommendedLearningSequence(ENG, ME).map((s) => s.status), ['completed', 'completed', 'available', ...Array(7).fill('locked')]);
        assert.deepEqual(service.getAvailableLearningUnits(ENG, ME).map((u) => u.id), ['eng-u03']);
        assert.equal(service.getNextLearningUnit(ENG, ME)!.id, 'eng-u03');
        assert.equal(service.getLockedLearningUnits(ENG, ME).length, 7);
    });

    it('7. completes a unit only when every completion criterion is met', () => {
        const { service } = makeService();
        service.enrol(ME, ENG);
        const unit = getLearningUnitById('eng-u01')!;
        const status = () => service.getPathUnitProgress(ENG, ME)[0];
        assert.equal(status().status, 'available', 'opening the path completes nothing');
        assert.equal(code(() => service.updateLearningProgress(ME, unit.id, { action: 'complete-topic', topicId: unit.topicIds[0] })), 'UNIT_NOT_STARTED');
        assert.equal(code(() => service.updateLearningProgress(ME, unit.id, { action: 'submit-assessment', assessmentId: unit.assessmentIds[0], answers: correctAnswers(unit.id) })), 'UNIT_NOT_STARTED');

        service.updateLearningProgress(ME, unit.id, { action: 'start' });
        assert.equal(status().status, 'in-progress', 'starting a unit does not complete it');
        assert.equal(service.getCompletedLearningUnits(ME).length, 0);

        assert.equal(code(() => service.updateLearningProgress(ME, unit.id, { action: 'complete-topic', topicId: unit.topicIds[1] })), 'TOPIC_PREREQUISITES_NOT_MET');
        for (const topicId of unit.completionConditions.requiredTopicIds) service.updateLearningProgress(ME, unit.id, { action: 'complete-topic', topicId });
        assert.equal(status().status, 'in-progress', 'topics alone do not complete the unit');

        const activities = getLearningActivities(unit.id);
        const labActivity = activities.find((a) => a.completionMode === 'lab-result')!;
        assert.equal(labActivity.required, false);
        assert.equal(code(() => service.updateLearningProgress(ME, unit.id, { action: 'complete-activity', activityId: labActivity.id })), 'LAB_RESULT_REQUIRED');
        for (const activityId of unit.completionConditions.requiredActivityIds) service.updateLearningProgress(ME, unit.id, { action: 'complete-activity', activityId });
        assert.equal(status().status, 'in-progress', 'activities and topics without a passed check do not complete the unit');
        assert.deepEqual(status().missingRequirements, ['Pass the knowledge check.']);

        const assessmentId = unit.assessmentIds[0];
        const wrong = correctAnswers(unit.id).map((c) => (c + 1) % 4);
        const failed = service.updateLearningProgress(ME, unit.id, { action: 'submit-assessment', assessmentId, answers: wrong });
        assert.equal(failed.attempt!.result.passed, false);
        assert.equal(failed.progress.status, 'in-progress');
        assert.equal(code(() => service.updateLearningProgress(ME, unit.id, { action: 'submit-assessment', assessmentId, answers: [0] })), 'INVALID_ANSWERS');
        assert.equal(code(() => service.updateLearningProgress(ME, unit.id, { action: 'submit-assessment', assessmentId, answers: [0, 1, 9] })), 'INVALID_ANSWERS');

        const passed = service.updateLearningProgress(ME, unit.id, { action: 'submit-assessment', assessmentId, answers: correctAnswers(unit.id) });
        assert.equal(passed.attempt!.result.passed, true);
        assert.equal(passed.progress.status, 'completed');
        assert.deepEqual(service.getCompletedLearningUnits(ME).map((u) => u.id), ['eng-u01']);
        // Items of another unit are rejected, and unknown items raise a clear error.
        assert.equal(code(() => service.updateLearningProgress(ME, 'eng-u01', { action: 'complete-topic', topicId: 'eng-u02-t1' })), 'INVALID_STATE');
        assert.equal(code(() => service.updateLearningProgress(ME, 'eng-u01', { action: 'complete-topic', topicId: 'nope' })), 'UNKNOWN_TOPIC');
        assert.equal(code(() => service.updateLearningProgress(ME, 'nope', { action: 'start' })), 'UNKNOWN_UNIT');
    });

    it('8. calculates learner progress from the stored records', () => {
        const { service } = makeService();
        assert.equal(service.getLearnerLearningProgress(ME).overall.completionPercent, null);
        service.enrol(ME, ENG);
        let p = service.getLearnerLearningProgress(ME);
        assert.equal(p.overall.completionPercent, 0);
        assert.equal(p.paths[0].status, 'Not Started');
        completeUnit(service, 'eng-u01');
        service.updateLearningProgress(ME, 'eng-u02', { action: 'start' });
        p = service.getLearnerLearningProgress(ME);
        const path = p.paths[0];
        assert.equal(path.completionPercent, 10);
        assert.deepEqual([path.completedUnits, path.inProgressUnits, path.availableUnits, path.lockedUnits, path.remainingUnits, path.totalUnits], [1, 1, 0, 8, 9, 10]);
        const u1 = getLearningUnitById('eng-u01')!;
        assert.equal(path.completedTopics, u1.completionConditions.requiredTopicIds.length);
        assert.equal(path.completedActivities, u1.completionConditions.requiredActivityIds.length);
        assert.equal(path.assessmentsPassed, 1);
        assert.equal(path.estimatedMinutesCompleted, u1.estimatedDurationMinutes);
        assert.equal(path.status, 'In Progress');
        assert.equal(p.overall.completedUnits, 1);
        assert.equal(p.overall.lastActivityDate, path.lastActivityDate);
        assert.equal(p.history[0].kind, 'unit-started', 'history is latest first');
        assert.deepEqual([...new Set(p.history.map((h) => h.kind))].sort(), ['activity-completed', 'assessment-attempt', 'enrolled', 'topic-completed', 'unit-completed', 'unit-started']);

        // A whole path.
        const full = makeService();
        full.service.enrol(ME, 'track-physical-ai');
        for (const id of getLearningPathById('track-physical-ai')!.moduleIds) completeUnit(full.service, id);
        const done = full.service.getLearnerLearningProgress(ME).paths[0];
        assert.equal(done.completionPercent, 100);
        assert.equal(done.status, 'Completed');
        assert.equal(full.service.getProgress(ME)[0].status, 'Completed');
    });

    it('8b. keeps history when the curriculum changes', () => {
        const { service, store } = makeService();
        service.enrol(ME, ENG);
        completeUnit(service, 'eng-u01');
        const saved = store.load(ME)!;
        saved.records[0].completedModuleIds.push('eng-retired-unit');
        saved.records[0].completedTopicIds.push('eng-retired-topic');
        store.save(saved);
        const p = service.getLearnerLearningProgress(ME);
        assert.equal(p.paths[0].completedUnits, 1, 'a retired unit is not counted');
        service.updateLearningProgress(ME, 'eng-u02', { action: 'start' });
        const after = store.load(ME)!;
        assert.ok(after.records[0].completedModuleIds.includes('eng-retired-unit') && after.records[0].completedTopicIds.includes('eng-retired-topic'), 'retired IDs are kept, not deleted');
        assert.ok(after.records[0].completedModuleIds.includes('eng-u01'));
        // A completed unit stays completed even if its criteria are tightened later.
        const stricter: LearningTracksDataset = { ...DS, units: DS.units.map((u): LearningUnitRecord => (u.id === 'eng-u01' ? { ...u, completionConditions: { ...u.completionConditions, requiredTopicIds: u.topicIds } } : u)) };
        const strict = new LearningPathsService(store, { dataset: stricter });
        assert.equal(strict.getPathUnitProgress(ENG, ME)[0].status, 'completed');
    });

    it('9. supports several enrolled paths with one active path', () => {
        const { service } = makeService();
        service.enrol(ME, ENG);
        service.enrol(ME, AUTO);
        assert.equal(service.getState(ME).activePathId, AUTO);
        service.enrol(ME, AUTO);
        assert.equal(service.getState(ME).records.length, 2, 'enrolling twice does not duplicate the record');
        completeUnit(service, 'auto-u01');
        service.setActivePath(ME, ENG);
        completeUnit(service, 'eng-u01');
        const p = service.getLearnerLearningProgress(ME);
        assert.deepEqual(p.paths.map((x) => [x.pathId, x.completedUnits, x.active]), [[ENG, 1, true], [AUTO, 1, false]]);
        assert.equal(p.overall.completionPercent, 10);
        assert.equal(p.overall.totalUnits, 20);
        assert.deepEqual(service.getRecommendedLearningPaths(ME).map((x) => x.id), ['track-perception', 'track-physical-ai', 'track-technician']);
        assert.equal(code(() => service.setActivePath(ME, 'track-perception')), 'NOT_ENROLLED');
        assert.equal(code(() => service.enrol(ME, 'nope')), 'UNKNOWN_PATH');
        // Learners are isolated.
        assert.equal(service.getLearnerLearningProgress('learner-2').paths.length, 0);
        assert.equal(code(() => service.getState('')), 'ACCESS_DENIED');
    });

    it('10. awards competencies only from assessment or practical evidence', () => {
        const { service } = makeService();
        service.enrol(ME, ENG);
        const unit = getLearningUnitById('eng-u01')!;
        service.updateLearningProgress(ME, unit.id, { action: 'start' });
        for (const topicId of unit.completionConditions.requiredTopicIds) service.updateLearningProgress(ME, unit.id, { action: 'complete-topic', topicId });
        for (const activityId of unit.completionConditions.requiredActivityIds) service.updateLearningProgress(ME, unit.id, { action: 'complete-activity', activityId });
        assert.ok(service.getLearningCompetencies(ME).every((c) => c.status === 'Not evidenced'), 'opening, studying and self-declared activities are not competency evidence');

        service.updateLearningProgress(ME, unit.id, { action: 'submit-assessment', assessmentId: unit.assessmentIds[0], answers: correctAnswers(unit.id) });
        const competencies = service.getLearningCompetencies(ME);
        for (const c of competencies) {
            const mapped = unit.competencyIds.includes(c.competency.id);
            assert.equal(c.status !== 'Not evidenced', mapped, c.competency.id);
            if (mapped) {
                assert.equal(c.status, 'Developing');
                assert.deepEqual(c.knowledgeEvidenceUnitIds, [unit.id]);
                assert.match(c.note, /Demonstrated in simulation\. Not a licence or authorisation\./);
            }
        }
        for (const c of DS.competencies) assert.ok(DS.units.some((u) => u.competencyIds.includes(c.id)), c.id);
        for (const name of ['Robotics fundamentals', 'Robot classification', 'Component identification', 'Motion and kinematics', 'PLC programming', 'Industrial automation', 'Machine vision', 'Robot perception', 'Sensor integration', 'Troubleshooting', 'Safety awareness', 'Commissioning']) {
            assert.ok(DS.competencies.some((c) => c.name === name), name);
        }

        // Practical evidence comes only from a passed lab experiment.
        const lab = makeService({ passed: ['exp-servo-speed-torque-power'] });
        lab.service.enrol(ME, ENG);
        const motion = lab.service.getLearningCompetencies(ME).find((c) => c.competency.id === 'motion-kinematics')!;
        assert.deepEqual(motion.practicalEvidenceExperimentIds, ['exp-servo-speed-torque-power']);
        assert.equal(motion.status, 'Developing');
        const labActivity = getLearningActivities('eng-u01').find((a) => a.experimentId === 'exp-servo-speed-torque-power')!;
        assert.ok(lab.service.getState(ME).records[0].completedActivityIds.includes(labActivity.id), 'the lab result completes the lab activity');

        // Demonstrated: every mapped unit of the enrolled path is passed.
        const full = makeService();
        full.service.enrol(ME, 'track-physical-ai');
        for (const id of getLearningPathById('track-physical-ai')!.moduleIds) completeUnit(full.service, id);
        const afterPath = full.service.getLearningCompetencies(ME);
        assert.equal(afterPath.find((c) => c.competency.id === 'robot-learning')!.status, 'Demonstrated');
        assert.equal(afterPath.find((c) => c.competency.id === 'plc-programming')!.status, 'Not evidenced');
    });

    it('11. integrates assessments: scoring, pass mark, retained attempts and practical references', () => {
        assert.equal(PASS_PERCENT, 80);
        for (const u of DS.units) {
            const [a] = getLearningAssessments(u.id);
            assert.equal(a.questions.length, 3);
            assert.equal(a.passPercent, PASS_PERCENT);
            assert.deepEqual(a.competencyIds, u.competencyIds);
            assert.deepEqual(a.practicalExperimentIds, getLearningActivities(u.id).filter((x) => x.experimentId).map((x) => x.experimentId));
        }
        const { service } = makeService();
        service.enrol(ME, ENG);
        service.updateLearningProgress(ME, 'eng-u01', { action: 'start' });
        const answers = correctAnswers('eng-u01');
        const twoRight = [answers[0], answers[1], (answers[2] + 1) % 4];
        const r1 = service.updateLearningProgress(ME, 'eng-u01', { action: 'submit-assessment', assessmentId: 'eng-u01-check', answers: twoRight });
        assert.deepEqual([r1.attempt!.correct, r1.attempt!.total, r1.attempt!.result.scorePercent, r1.attempt!.result.passed], [2, 3, 67, false]);
        assert.deepEqual(r1.attempt!.perQuestion.map((q) => q.correct), [true, true, false]);
        const r2 = service.updateLearningProgress(ME, 'eng-u01', { action: 'submit-assessment', assessmentId: 'eng-u01-check', answers });
        assert.equal(r2.attempt!.result.scorePercent, 100);
        assert.deepEqual([r2.progress.attempts, r2.progress.bestScorePercent, r2.progress.assessmentPassed], [2, 100, true]);
        const results = service.getProgress(ME)[0].assessmentResults;
        assert.deepEqual(results.map((r) => [r.assessmentId, r.passed, r.scorePercent]), [['eng-u01-check', false, 67], ['eng-u01-check', true, 100]]);
        assert.equal(r2.progress.status, 'in-progress', 'a passed check alone does not complete the unit');
        const withPractical = DS.assessments.filter((a) => a.practicalAssessmentIds.length);
        assert.ok(withPractical.length >= 10, 'existing Feature 5 assessment mappings are referenced, not copied');
        const numeric = DS.assessments.flatMap((a) => a.questions).filter((q) => q.prompt.startsWith('Practice simulation:'));
        assert.equal(numeric.length, 1, 'invented numbers are labelled');
    });

    it('12. recommends the next step deterministically, in priority order', () => {
        const none = recommendNextLearning(emptyLearnerState(ME));
        assert.deepEqual([none.kind, none.pathId, none.unitId, none.href], ['enrol', ENG, 'eng-u01', LEARNING_PATHS_HREF]);

        const { service } = makeService();
        service.enrol(ME, ENG);
        let r = service.getNextRecommendation(ME);
        assert.deepEqual([r.kind, r.unitId, r.prerequisitesMet, r.estimatedMinutes], ['next-unit', 'eng-u01', true, 90]);
        assert.equal(r.prerequisiteStatus, 'No prerequisites.');
        service.updateLearningProgress(ME, 'eng-u01', { action: 'start' });
        r = service.getNextRecommendation(ME);
        assert.deepEqual([r.kind, r.unitId], ['continue-unit', 'eng-u01']);
        assert.match(r.reason, /Pass the knowledge check/);
        assert.deepEqual(service.getNextRecommendation(ME), r, 'same state, same recommendation');

        // An in-progress unit in another enrolled path still comes before a new unit of the active path.
        service.enrol(ME, AUTO);
        assert.deepEqual([service.getNextRecommendation(ME).kind, service.getNextRecommendation(ME).unitId], ['continue-unit', 'eng-u01']);
        completeUnit(service, 'eng-u01');
        // Working on a unit makes its path the active one, so the active path's next unit comes first.
        assert.equal(service.getState(ME).activePathId, ENG);
        r = service.getNextRecommendation(ME);
        assert.deepEqual([r.kind, r.pathId, r.unitId], ['next-unit', ENG, 'eng-u02']);
        assert.match(r.prerequisiteStatus, /Mathematics and physics foundations/);
        service.setActivePath(ME, AUTO);
        r = service.getNextRecommendation(ME);
        assert.deepEqual([r.kind, r.pathId, r.unitId], ['next-unit', AUTO, 'auto-u01'], 'the active path comes first');

        // A locked unit is never recommended.
        for (const s of [service.getState(ME)]) {
            const rec = recommendNextLearning(s);
            assert.equal(checkLearningPrerequisites(rec.unitId!, s).satisfied, true);
        }

        // Path complete: practical (only when the lab module is built), supplementary, then a new path.
        const full = makeService();
        full.service.enrol(ME, 'track-physical-ai');
        for (const id of getLearningPathById('track-physical-ai')!.moduleIds) completeUnit(full.service, id);
        const state = full.service.getState(ME);
        const supplementary = recommendNextLearning(state);
        assert.equal(supplementary.kind, 'supplementary', 'no lab module is built, so the optional topic comes next');
        assert.equal(supplementary.unitId, 'pai-u01');
        const built: DashboardModuleDefinition[] = DASHBOARD_MODULES.map((m) => (m.href ? { ...m, implementation: 'built' } : m));
        assert.equal(recommendNextLearning(state, DS, { registry: built }).kind, 'supplementary', 'no practical step while lab results cannot be recorded');
        const practical = recommendNextLearning(state, DS, { registry: built, labResultsAvailable: true });
        assert.equal(practical.kind, 'practical-activity');
        assert.ok(built.some((m) => m.href === practical.href));
        const optionalTopic = DS.topics.find((t) => t.unitId === 'pai-u01' && t.optional)!;
        full.service.updateLearningProgress(ME, 'pai-u01', { action: 'complete-topic', topicId: optionalTopic.id });
        const next = full.service.getNextRecommendation(ME);
        assert.deepEqual([next.kind, next.pathId, next.unitId], ['new-path', 'track-perception', 'perc-u01']);

        // Everything complete.
        const allDone: LearnerLearningState = {
            learnerId: ME,
            activePathId: ENG,
            startedUnitIds: [],
            history: [],
            records: DS.tracks.map((p) => ({ learnerId: ME, pathId: p.id, enrolmentDate: 'x', currentModuleId: null, completedModuleIds: [...p.moduleIds], completedTopicIds: DS.topics.map((t) => t.id), completedActivityIds: [], assessmentResults: [], competencyLevel: 'L5', completionPercentage: 100, lastActivityDate: 'x', status: 'Completed' })),
        };
        assert.equal(recommendNextLearning(allDone).kind, 'all-complete');
    });

    it('13. feeds the Dashboard from the same progress records', async () => {
        const { service } = makeService();
        const session = { learnerId: ME, storageNote: DEVICE_STORAGE_NOTE };
        const load = async () => {
            const r = await loadDashboard(new DeviceDashboardDataSource(service, session), () => new Date('2026-12-01T12:00:00.000Z'));
            assert.equal(r.status, 'ok');
            return r.status === 'ok' ? r.model : null!;
        };
        let model = await load();
        assert.equal(model.overall.enrolledPathCount, 0);
        assert.equal(model.nextStep.unitId, 'eng-u01', 'not enrolled: the first unit of the main path');
        assert.ok(model.notices.includes(DEVICE_STORAGE_NOTE));
        const lp = () => model.modules.find((m) => m.module.id === 'learning-paths')!;
        assert.deepEqual([lp().displayStatus, lp().totalItems, lp().navigable], ['Available', 45, true]);

        service.enrol(ME, ENG);
        completeUnit(service, 'eng-u01');
        service.updateLearningProgress(ME, 'eng-u02', { action: 'start' });
        model = await load();
        assert.equal(model.activePath?.pathId, ENG);
        assert.equal(model.activePath?.title, 'Robotics Engineer');
        assert.equal(model.activePath?.completionPercent, 10);
        assert.deepEqual(model.activePath?.completedUnits, [{ id: 'eng-u01', title: 'Mathematics and physics foundations' }]);
        assert.equal(model.overall.completedUnits, 1);
        assert.equal(model.overall.unitProgressPercent, 10);
        assert.deepEqual([lp().displayStatus, lp().completedItems, lp().completionPercent], ['In Progress', 1, 2]);
        const mine = service.getNextRecommendation(ME);
        assert.deepEqual([model.nextStep.kind, model.nextStep.unitId, model.nextStep.href], ['continue-unit', mine.unitId, LEARNING_PATHS_HREF]);
        assert.ok(model.recentActivity.some((a) => a.kind === 'assessment-recorded' && a.title.includes('Mathematics and physics foundations') && a.href === '/paths'));

        completeUnit(service, 'eng-u02');
        model = await load();
        assert.equal(model.nextStep.unitId, service.getNextRecommendation(ME).unitId);
        assert.equal(model.nextStep.unitId, 'eng-u03');
    });

    it('14. every navigation destination is a real, built route', () => {
        const sector = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'sector.ts'), 'utf8');
        const navHrefs = new Set([...sector.matchAll(/href: '([^']+)'/g)].map((x) => x[1]));
        const page = (href: string) => join(APP, ...href.split('/').filter(Boolean), 'page.tsx');
        assert.ok(navHrefs.has(LEARNING_PATHS_HREF) && existsSync(page(LEARNING_PATHS_HREF)));
        const pathsPage = readFileSync(page(LEARNING_PATHS_HREF), 'utf8');
        assert.ok(pathsPage.includes('LearningPaths') && !pathsPage.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'learning-paths')!.implementation, 'built');

        const linked = new Set<string>();
        for (const u of DS.units) {
            for (const m of getRelatedPlatformModules(u.id)) {
                assert.equal(m.href !== null, m.built, 'only built modules are linked');
                if (m.href) {
                    linked.add(m.module.id);
                    assert.ok(existsSync(page(m.href)), m.href);
                    assert.ok(!readFileSync(page(m.href), 'utf8').includes('ModulePlaceholder'), `${m.href} is a placeholder`);
                }
            }
        }
        assert.deepEqual([...linked].sort(), ['ai-vision-lab', 'build-repair-bench', 'control-logic-lab', 'industry-map', 'machine-operation-lab', 'networks-protocols-lab', 'parts-explorer', 'product-teardowns', 'reference-library', 'safety-procedures-lab', 'system-simulation-lab', 'test-measurement-lab']);
        for (const a of DS.activities.filter((x) => x.required)) assert.ok(linked.has(a.platformModuleId), `required activity ${a.id} must be possible today`);
        for (const name of ['Industry Map', 'Product Teardowns', 'Parts Explorer', 'Reference Library', 'System Simulation Lab', 'Control Logic Lab', 'AI & Vision Lab']) {
            const mod = DASHBOARD_MODULES.find((m) => m.name === name)!;
            assert.ok(DS.units.some((u) => u.relatedPlatformModuleIds.includes(mod.id)), `${name} is linked from a unit`);
        }
        const ui = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'learning-paths', 'tracks', 'ui', 'LearningPaths.tsx'), 'utf8');
        assert.ok(ui.includes("from '@/features/sector-shell/nav'") && !ui.includes("from 'next/link'"));
        assert.deepEqual([...ui.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]), [], 'no hard-coded routes: links come from the module registry');
    });

    it('15. handles empty and error states', () => {
        const { service } = makeService();
        const empty = service.getLearnerLearningProgress(ME);
        assert.deepEqual([empty.paths.length, empty.overall.completionPercent, empty.overall.lastActivityDate, empty.history.length], [0, null, null, 0]);
        assert.deepEqual(service.getCompletedLearningUnits(ME), []);
        assert.deepEqual(getTopicsByUnit('nope'), []);
        assert.deepEqual(getLearningActivities('nope'), []);
        assert.deepEqual(getRelatedPlatformModules('nope'), []);
        assert.equal(code(() => service.getPathUnitProgress('nope', ME)), 'no-error');
        assert.deepEqual(service.getPathUnitProgress('nope', ME), []);

        // Stored data that is missing or malformed is ignored, never trusted.
        assert.equal(parseStoredState(null, ME), null);
        assert.equal(parseStoredState('not json', ME), null);
        assert.equal(parseStoredState('{"learnerId":"someone-else","records":[],"startedUnitIds":[],"history":[]}', ME), null);
        assert.equal(parseStoredState(`{"learnerId":"${ME}","records":[{"pathId":1}],"startedUnitIds":[],"history":[]}`, ME), null);
        const memory = new Map<string, string>();
        const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) };
        const browser = new LearningPathsService(new BrowserLearningStateStore(storage));
        browser.enrol(ME, ENG);
        assert.equal(new LearningPathsService(new BrowserLearningStateStore(storage)).getState(ME).records[0].pathId, ENG, 'progress survives a reload');
        const unavailable = new LearningPathsService(new BrowserLearningStateStore(null));
        assert.equal(unavailable.getState(ME).records.length, 0);
        assert.throws(() => unavailable.enrol(ME, ENG), /cannot be saved/);

        const ui = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'learning-paths', 'tracks', 'ui', 'LearningPaths.tsx'), 'utf8');
        for (const text of ['Loading your learning paths', 'could not be loaded', 'Try again', 'Not enrolled', 'Nothing recorded yet', 'This path has no units yet', 'role="alert"', 'aria-busy']) assert.ok(ui.includes(text), text);
    });

    it('16-17. UI source uses responsive layout and theme tokens only (static check, not a browser test)', () => {
        const ui = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'learning-paths', 'tracks', 'ui', 'LearningPaths.tsx'), 'utf8');
        for (const cls of ['grid-cols-2', 'md:grid-cols-2', 'lg:grid-cols-4', 'xl:grid-cols-2', 'xl:grid-cols-3', 'flex-wrap', 'min-w-0']) assert.ok(ui.includes(cls), cls);
        assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(ui), false, 'no hard-coded colours');
        assert.equal(/\b(bg|text|border)-(white|black|gray|slate|zinc|neutral|red|green|blue|yellow)-?\d*/.test(ui), false, 'theme tokens only');
        assert.equal(/\p{Extended_Pictographic}/u.test(ui), false, 'no emoji');
        for (const token of ['<ProgressIndicator', 'aria-pressed', '<fieldset', '<legend', 'aria-label']) assert.ok(ui.includes(token), token);
        const data = DS.units.map((u) => JSON.stringify(u)).join('') + JSON.stringify(DS.topics) + JSON.stringify(DS.assessments);
        assert.equal(/\p{Extended_Pictographic}/u.test(data), false, 'no emoji in content');
    });
});
