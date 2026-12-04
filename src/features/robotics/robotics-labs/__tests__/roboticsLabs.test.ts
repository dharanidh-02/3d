import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { assertValidKnowledgeDataset } from '../../knowledge/index';
import { assertValidIndustryMap } from '../../industry-map/index';
import { assertValidPartsExplorer } from '../../parts-explorer/index';
import { assertValidProductTeardowns } from '../../product-teardowns/index';
import { assertValidLearningPaths, type LearnerProgressRecord } from '../../learning-paths/index';
import {
    DEFAULT_ROBOTICS_LABS_DATASET,
    EXPERIMENTS,
    LABS,
    RoboticsLabsService,
    LabServiceError,
    InMemoryLearningProgressProvider,
    InMemoryLabExecutionRepository,
    getAllLabs,
    getLabById,
    getLabsByCategory,
    getLabsByDomain,
    getLabsByIndustry,
    getLabsByMachine,
    getExperimentsByLab,
    getExperimentById,
    getExperimentsByComponent,
    getExperimentsByLearningPath,
    getExperimentWorkflow,
    getExperimentEquipment,
    getExperimentTraceability,
    getTroubleshootingExerciseDetail,
    validateRoboticsLabs,
    assertValidRoboticsLabs,
    validateParameterValue,
    validateExperimentValues,
    evaluateExperimentCalculations,
    compareWithTolerance,
    canTransition,
    TRANSITION_RULES,
    formulas,
    planar2RInverse,
    FormulaDomainError,
    buildGroundedAIContext,
    checkAIOutput,
    validateAssessmentProfile,
    ASSESSMENT_PROFILES,
    type ActorContext,
    type ExperimentExecutionRecord,
    type ExperimentRecord,
} from '../index';

const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

const LEARNER = 'learner-1';
const me: ActorContext = { actorId: LEARNER, role: 'learner' };
const other: ActorContext = { actorId: 'learner-2', role: 'learner' };
const instructor: ActorContext = { actorId: 'inst-1', role: 'instructor' };

function progressRecord(completedModuleIds: string[], overrides: Partial<LearnerProgressRecord> = {}): LearnerProgressRecord {
    return {
        learnerId: LEARNER,
        pathId: 'path-robotics-fundamentals',
        enrolmentDate: '2026-12-01',
        currentModuleId: 'mod-fund-kinematics-actuation',
        completedModuleIds,
        completedTopicIds: [],
        completedActivityIds: [],
        assessmentResults: [],
        competencyLevel: 'L1',
        completionPercentage: 33,
        lastActivityDate: '2026-12-01',
        status: 'In Progress',
        ...overrides,
    };
}

function makeService(modules: string[] = []) {
    const lp = new InMemoryLearningProgressProvider();
    lp.set(LEARNER, [progressRecord(modules)]);
    let t = Date.parse('2026-12-01T09:00:00Z');
    let n = 0;
    const svc = new RoboticsLabsService({
        learningProgress: lp,
        repository: new InMemoryLabExecutionRepository(),
        clock: () => new Date((t += 60_000)),
        idGenerator: () => `exec-${++n}`,
    });
    return { svc, lp };
}

/** Drives an experiment from start to submission with correct answers. */
function completeCorrectly(
    svc: RoboticsLabsService,
    exp: ExperimentRecord,
    inputs: Record<string, number | string>,
    opts: { skipSafety?: boolean; wrongCause?: boolean; measuredOffsetPercent?: number } = {}
): ExperimentExecutionRecord {
    let ex = svc.startExperiment(exp.id, LEARNER, me);
    assert.equal(ex.status, 'READY');
    ex = svc.updateExperimentExecution(ex.id, { action: 'begin' }, me);
    if (!opts.skipSafety) ex = svc.updateExperimentExecution(ex.id, { action: 'confirm-safety-checks', checkIds: exp.safetyChecks.map((c) => c.id) }, me);
    if (exp.identificationTargets.length) {
        ex = svc.updateExperimentExecution(ex.id, { action: 'identify', answers: exp.identificationTargets.filter((t) => !t.optional).map((t) => ({ entityKind: t.entityKind, entityId: t.entityId })) }, me);
    }
    if (exp.sequenceTask) ex = svc.updateExperimentExecution(ex.id, { action: 'submit-sequence', order: exp.sequenceTask.expectedOrder }, me);
    for (const s of [...exp.procedure].sort((a, b) => a.order - b.order)) ex = svc.updateExperimentExecution(ex.id, { action: 'complete-procedure-step', stepId: s.id }, me);
    if (Object.keys(inputs).length) ex = svc.updateExperimentExecution(ex.id, { action: 'set-inputs', values: inputs }, me);
    const calc = evaluateExperimentCalculations(exp, inputs, DEFAULT_ROBOTICS_LABS_DATASET);
    if (exp.calculations.length) ex = svc.updateExperimentExecution(ex.id, { action: 'set-learner-calculations', values: calc.values }, me);
    if (exp.measuredParameterIds.length) {
        const k = 1 + (opts.measuredOffsetPercent ?? 0) / 100;
        const measured = Object.fromEntries(exp.measuredParameterIds.map((m) => [m, calc.values[m] * k]));
        ex = svc.updateExperimentExecution(ex.id, { action: 'set-measured-values', values: measured }, me);
    }
    for (const o of exp.expectedObservations) {
        ex = svc.recordExperimentObservation(ex.id, { expectedObservationId: o.id, text: `Observed: ${o.expectedKeywords.join(', ')} behaved as predicted by the model and data.` }, me);
    }
    if (exp.troubleshootingExerciseId) {
        const tsx = DEFAULT_ROBOTICS_LABS_DATASET.troubleshootingExercises.find((t) => t.id === exp.troubleshootingExerciseId)!;
        const cause = opts.wrongCause ? tsx.candidateCauses.find((c) => !c.isRootCause)! : tsx.candidateCauses.find((c) => c.isRootCause)!;
        ex = svc.updateExperimentExecution(
            ex.id,
            {
                action: 'submit-fault-diagnosis',
                diagnosis: {
                    selectedCauseId: cause.id,
                    diagnosticStepIds: [...tsx.diagnosticSteps].sort((a, b) => a.order - b.order).map((s) => s.id),
                    partsReplaced: [...tsx.justifiedPartReplacements],
                    correctiveActionSummary: tsx.expectedCorrectiveActions[0],
                    hintsUsed: 0,
                },
            },
            me
        );
    }
    return svc.updateExperimentExecution(ex.id, { action: 'submit' }, me);
}

const FK_INPUTS = { 'ep-link1-length': 0.4, 'ep-link2-length': 0.3, 'ep-joint1-angle': 30, 'ep-joint2-angle': 45 };

describe('Feature 6: Robotics Labs', () => {
    it('1. lab catalogue: creation, retrieval and filters', () => {
        assert.equal(getAllLabs().length, 14);
        const lab = getLabById('lab-servo-motion');
        assert.ok(lab);
        assert.equal(lab.category, 'servo-motion-control');
        assert.equal(getLabById('nope'), undefined);
        const categories = new Set(LABS.map((l) => l.category));
        for (const c of ['robotics-fundamentals', 'industrial-robot', 'robotic-manipulator', 'industrial-automation', 'sensors-actuators', 'servo-motion-control', 'end-effector-gripper', 'machine-vision', 'mobile-robotics', 'autonomous-navigation', 'physical-ai'] as const) {
            assert.ok(categories.has(c), `missing category ${c}`);
            assert.ok(getLabsByCategory(c).length > 0);
        }
        assert.ok(getLabsByDomain('mobile-robotics').every((l) => l.domainIds.includes('mobile-robotics')));
        assert.ok(getLabsByIndustry('warehousing-and-logistics').length > 0);
        assert.ok(getLabsByMachine('M7').some((l) => l.id === 'lab-machine-safety'));
        assert.equal(LABS.filter((l) => l.verificationStatus === 'research-verified').length, 11);
        assert.equal(LABS.filter((l) => l.verificationStatus === 'proposed').length, 3);
        assert.ok(LABS.filter((l) => l.verificationStatus === 'proposed').every((l) => l.implementationStatus.route === 'no-route'));
    });

    it('2–3. experiment catalogue and lab-to-experiment relationships are consistent', () => {
        assert.equal(EXPERIMENTS.length, 35);
        for (const lab of LABS) {
            assert.ok(lab.experimentIds.length > 0, `${lab.id} has no experiments`);
            for (const id of lab.experimentIds) assert.equal(getExperimentById(id)?.labId, lab.id);
            assert.deepEqual(getExperimentsByLab(lab.id).map((e) => e.id), lab.experimentIds);
        }
        const types = new Set(EXPERIMENTS.map((e) => e.experimentType));
        assert.equal(types.size, 12, 'all 12 experiment types represented');
        for (const e of EXPERIMENTS) {
            assert.ok(e.objective && e.learningOutcomes.length && e.procedure.length && e.safetyChecks.length, `${e.id} incomplete`);
        }
    });

    it('4. machine and component references resolve to Features 1, 3 and 4', () => {
        const servoExps = getExperimentsByComponent('servo-motor');
        assert.ok(servoExps.some((e) => e.id === 'exp-servo-internal-identification'));
        const eq = getExperimentEquipment('exp-servo-internal-identification')!;
        const servo = eq.components.find((c) => c.componentId === 'servo-motor');
        assert.ok(servo && servo.found);
        if (servo && servo.found) {
            const partIds = servo.internalParts.map((p) => p.id);
            for (const p of ['servo-stator', 'servo-rotor', 'servo-windings', 'servo-magnets', 'servo-shaft', 'servo-bearings', 'servo-encoder-unit', 'servo-brake-assembly']) assert.ok(partIds.includes(p), p);
            assert.ok(servo.internalParts.find((p) => p.id === 'servo-brake-assembly')!.optionalInThisExperiment, 'brake is variant-dependent');
            assert.ok(servo.unverifiedSpecifications.some((s) => s.key === 'rated_torque'), 'unverified spec flagged, not invented');
            assert.ok(servo.failureModes.length > 0);
        }
        assert.ok(eq.components.some((c) => c.componentId === 'servo-drive-amplifier' && c.found));
        const trace = getExperimentTraceability('exp-servo-internal-identification')!;
        assert.ok(trace.industries.length && trace.domains.length && trace.machines.includes('M1') && trace.subsystems.length && trace.components.includes('servo-motor'));
        assert.ok(getExperimentsByLearningPath('path-industrial-robotics').length > 0);
        assert.equal(getExperimentsByLearningPath('missing').length, 0);
    });

    it('5. prerequisite verification uses Feature 5 progress and completed experiments', () => {
        const { svc, lp } = makeService([]);
        const r = svc.checkExperimentPrerequisites('exp-servo-speed-torque-power', LEARNER, me);
        assert.equal(r.satisfied, false);
        assert.deepEqual(r.missingModuleIds, ['mod-fund-kinematics-actuation']);
        assert.deepEqual(r.missingExperimentIds, ['exp-servo-internal-identification']);
        const ex = svc.startExperiment('exp-servo-speed-torque-power', LEARNER, me);
        assert.equal(ex.status, 'PREREQUISITES_PENDING');
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'begin' }, me), (e: LabServiceError) => e.code === 'INVALID_TRANSITION');
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'recheck-prerequisites' }, me), (e: LabServiceError) => e.code === 'VALIDATION_FAILED');
        lp.set(LEARNER, [progressRecord(['mod-fund-kinematics-actuation'])]);
        assert.equal(svc.checkExperimentPrerequisites('exp-servo-speed-torque-power', LEARNER, me).missingModuleIds.length, 0);
    });

    it('6. state transitions: valid ones allowed, invalid ones rejected, opening does not complete', () => {
        assert.ok(canTransition('IN_PROGRESS', 'PAUSED'));
        assert.ok(!canTransition('NOT_STARTED', 'COMPLETED'));
        assert.ok(!canTransition('IN_PROGRESS', 'COMPLETED'));
        assert.ok(!TRANSITION_RULES.some((r) => r.from === 'COMPLETED' || r.from === 'FAILED'));
        const { svc } = makeService(['mod-fund-anatomy']);
        let ex = svc.startExperiment('exp-manip-planar-fk', LEARNER, me);
        assert.equal(ex.status, 'READY');
        assert.throws(() => svc.evaluateExperiment(ex.id, me), (e: LabServiceError) => e.code === 'INVALID_TRANSITION');
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'pause' }, me), (e: LabServiceError) => e.code === 'INVALID_TRANSITION');
        ex = svc.updateExperimentExecution(ex.id, { action: 'begin' }, me);
        ex = svc.updateExperimentExecution(ex.id, { action: 'pause' }, me);
        assert.equal(ex.status, 'PAUSED');
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'set-inputs', values: FK_INPUTS }, me), (e: LabServiceError) => e.code === 'INVALID_TRANSITION');
        ex = svc.updateExperimentExecution(ex.id, { action: 'resume' }, me);
        assert.equal(ex.status, 'IN_PROGRESS');
        assert.ok(ex.activeDurationSeconds > 0, 'active time accrued before pause');
        assert.notEqual(ex.status, 'COMPLETED');
        assert.throws(() => svc.startExperiment('exp-manip-planar-fk', LEARNER, me), (e: LabServiceError) => e.code === 'ACTIVE_ATTEMPT_EXISTS');
        const wf = getExperimentWorkflow('exp-manip-planar-fk')!;
        assert.equal(wf.stages.length, 13);
        assert.equal(wf.states.length, 9);
    });

    it('7. parameter validation enforces type, bounds, integer and enum rules', () => {
        const defs = new Map(DEFAULT_ROBOTICS_LABS_DATASET.parameters.map((p) => [p.id, p]));
        assert.equal(validateParameterValue(defs.get('ep-motor-speed-rpm')!, 3000).length, 0);
        assert.ok(validateParameterValue(defs.get('ep-motor-speed-rpm')!, -1).length > 0);
        assert.ok(validateParameterValue(defs.get('ep-gear-ratio')!, 0).length > 0, 'exclusive minimum');
        assert.ok(validateParameterValue(defs.get('ep-cup-count')!, 2.5).length > 0, 'integer');
        assert.ok(validateParameterValue(defs.get('ep-vacuum-level')!, 150).length > 0, 'cannot exceed atmosphere');
        assert.ok(validateParameterValue(defs.get('ep-observed-direction')!, 'sideways').length > 0, 'enum');
        assert.ok(validateParameterValue(defs.get('ep-motor-torque')!, Number.NaN).length > 0);
        assert.ok(validateParameterValue(defs.get('ep-motor-torque')!, '5').length > 0);
        const exp = getExperimentById('exp-manip-planar-fk')!;
        const issues = validateExperimentValues({ 'ep-unknown': 1 }, exp.inputParameters, DEFAULT_ROBOTICS_LABS_DATASET, { requireAll: true });
        assert.ok(issues.some((i) => i.field === 'ep-unknown'));
        assert.ok(issues.some((i) => i.field === 'ep-link1-length'));
        // Configurable model-specific parameters carry no default.
        for (const id of ['ep-rated-payload', 'ep-approach-speed-k', 'ep-intrusion-allowance-c', 'ep-backlash-limit', 'ep-battery-alarm-threshold']) {
            assert.equal(defs.get(id)!.valueBasis, 'configurable');
            assert.equal(defs.get(id)!.defaultValue, undefined);
        }
    });

    it('8. engineering calculations are correct and deterministic', () => {
        close(formulas.rpmToRadPerSecond(3000), 100 * Math.PI);
        close(formulas.mechanicalPower(2, 100), 200);
        close(formulas.gearOutputSpeed(3000, 100), 30);
        close(formulas.gearOutputTorque(1.5, 100, 80), 120);
        close(formulas.planar2RForwardX(1, 1, 0, 90), 1);
        close(formulas.planar2RForwardY(1, 1, 0, 90), 1);
        const ik = planar2RInverse(1, 1, 1, 1);
        assert.ok(ik.reachable);
        close(formulas.planar2RForwardX(1, 1, ik.elbowDown!.theta1Deg, ik.elbowDown!.theta2Deg), 1);
        close(formulas.planar2RForwardY(1, 1, ik.elbowUp!.theta1Deg, ik.elbowUp!.theta2Deg), 1);
        assert.equal(planar2RInverse(1, 1, 3, 0).reachable, false);
        close(formulas.staticGravityTorque(10, 9.80665, 0.5), 49.03325);
        close(formulas.percentOvershoot(10, 10.4), 4);
        assert.equal(formulas.percentOvershoot(10, 9.8), 0);
        close(formulas.euclidean3d(0.3, 0.4, 0), 0.5);
        close(formulas.percentReduction(6.6, 6.0), (0.6 / 6.6) * 100);
        close(formulas.oeePercent(90, 80, 95), 68.4);
        close(formulas.safetyDistance(2000, 0.3, 850), 1450);
        close(formulas.screwLinearVelocity(3000, 10), 500);
        close(formulas.wheelOdometryDistance(4096, 4096, 0.2), Math.PI * 0.2);
        assert.equal(formulas.encoderCountsPerRev(20), 1048576);
        close(formulas.countsToAngleDeg(262144, 1048576), 90);
        close(formulas.vacuumHoldForce(60, 50, 4), 60000 * Math.PI * 0.025 ** 2 * 4);
        close(formulas.requiredLiftForce(20, 9.80665, 5, 2), 20 * 14.80665 * 2);
        close(formulas.pneumaticCylinderForce(6, 20), 6e5 * Math.PI * 0.01 ** 2);
        close(formulas.frictionGripRequiredForce(2, 9.80665, 5, 2, 0.3, 2), (2 * 14.80665 * 2) / 0.6);
        assert.throws(() => formulas.gearOutputSpeed(100, 0), FormulaDomainError);
        assert.throws(() => formulas.ratioPercent(5, 4), FormulaDomainError);
        assert.throws(() => formulas.precisionPercent(0, 0), FormulaDomainError);
        assert.throws(() => formulas.requiredLiftForce(1, 9.8, 0, 0.5), FormulaDomainError);
        // Chained experiment calculation and determinism.
        const exp = getExperimentById('exp-manip-planar-fk')!;
        const a = evaluateExperimentCalculations(exp, FK_INPUTS, DEFAULT_ROBOTICS_LABS_DATASET);
        const b = evaluateExperimentCalculations(exp, FK_INPUTS, DEFAULT_ROBOTICS_LABS_DATASET);
        assert.deepEqual(a, b);
        close(a.values['ep-tcp-x'], 0.4 * Math.cos(Math.PI / 6) + 0.3 * Math.cos((75 * Math.PI) / 180));
        close(a.values['ep-max-reach'], 0.7);
        const vac = evaluateExperimentCalculations(
            getExperimentById('exp-gripper-vacuum-design')!,
            { 'ep-vacuum-level': 60, 'ep-cup-diameter': 50, 'ep-cup-count': 4, 'ep-part-mass': 5, 'ep-gravity': 9.80665, 'ep-acceleration': 5, 'ep-safety-factor': 2 },
            DEFAULT_ROBOTICS_LABS_DATASET
        );
        close(vac.values['ep-hold-force-margin'], vac.values['ep-vacuum-hold-force'] - vac.values['ep-required-hold-force']);
        const cmp = compareWithTolerance('x', 'm', 100, 101.5, 2, 'measured');
        assert.ok(cmp.withinTolerance);
        assert.ok(!compareWithTolerance('x', 'm', 100, 103, 2, 'measured').withinTolerance);
    });

    it('9 & 12. observation recording, result comparison and passing assessment', () => {
        const { svc } = makeService(['mod-fund-anatomy']);
        const exp = getExperimentById('exp-manip-planar-fk')!;
        let ex = completeCorrectly(svc, exp, FK_INPUTS);
        assert.equal(ex.status, 'SUBMITTED');
        assert.equal(ex.observations.length, exp.expectedObservations.length);
        assert.ok(ex.resultComparisons.length >= 5);
        assert.ok(ex.resultComparisons.every((c) => c.withinTolerance));
        ex = svc.evaluateExperiment(ex.id, me);
        assert.equal(ex.status, 'COMPLETED');
        assert.ok(ex.assessment!.passed);
        assert.ok(ex.assessment!.totalPercent >= 90, `score ${ex.assessment!.totalPercent}`);
        assert.equal(ex.assessment!.disclaimer, 'Demonstrated in simulation. Not a licence or authorisation.');
        assert.ok(ex.assessment!.criterionScores.every((c) => c.criterion !== 'fault-identification'), 'inapplicable criteria excluded');
        const total = ex.assessment!.criterionScores.reduce((s, c) => s + c.weightedPoints, 0);
        close(total, ex.assessment!.totalPercent, 0.01);
        assert.throws(() => svc.recordExperimentObservation(ex.id, { text: 'late note' }, me), (e: LabServiceError) => e.code === 'RECORD_LOCKED');
        const report = svc.getExperimentReportData(ex.id, me);
        assert.equal(report.status, 'COMPLETED');
        assert.equal(report.practiceSimulationLabel, 'Practice simulation');
    });

    it('10. multiple attempts are preserved, not overwritten', () => {
        const { svc } = makeService(['mod-fund-anatomy']);
        const exp = getExperimentById('exp-manip-planar-fk')!;
        let first = completeCorrectly(svc, exp, FK_INPUTS, { measuredOffsetPercent: 20 });
        first = svc.evaluateExperiment(first.id, me);
        let second = completeCorrectly(svc, exp, FK_INPUTS);
        second = svc.evaluateExperiment(second.id, me);
        const history = svc.getLearnerLabHistory(LEARNER, me);
        assert.equal(history.length, 2);
        assert.deepEqual(history.map((h) => h.attemptNumber), [1, 2]);
        assert.notEqual(history[0].id, history[1].id);
        assert.ok(first.assessment!.totalPercent < second.assessment!.totalPercent, 'measurement error lowers score');
        assert.equal(svc.getExecution(first.id, me).assessment!.totalPercent, first.assessment!.totalPercent, 'earlier attempt unchanged');
    });

    it('11 & 12. fault diagnosis links to verified knowledge and is scored deterministically', () => {
        const detail = getTroubleshootingExerciseDetail('tsx-servo-overheating')!;
        assert.equal(detail.exercise.evidence, 'confirmed-knowledge');
        assert.ok(detail.failures.some((f) => f.id === 'overheating'));
        assert.ok(detail.componentFailures.some((f) => f.id === 'cf-servo-overheating'));
        assert.ok(detail.machineFailureMappings.some((m) => m.id === 'mf-m1-motor-overheat'));
        assert.ok(detail.rootCauseHidden && detail.exercise.candidateCauses.every((c) => !c.isRootCause), 'root cause hidden from learner view');
        assert.equal(getTroubleshootingExerciseDetail('tsx-incorrect-direction')!.exercise.evidence, 'proposed-educational-scenario');

        const exp = getExperimentById('exp-sensor-photoeye-reliability')!;
        const inputs = { 'ep-successful-trials': 20, 'ep-total-trials': 20 };
        const good = makeService(['mod-fund-sensors-safety']);
        const okEx = good.svc.evaluateExperiment(completeCorrectly(good.svc, exp, inputs).id, me);
        const bad = makeService(['mod-fund-sensors-safety']);
        const badEx = bad.svc.evaluateExperiment(completeCorrectly(bad.svc, exp, inputs, { wrongCause: true }).id, me);
        const fi = (x: ExperimentExecutionRecord) => x.assessment!.criterionScores.find((c) => c.criterion === 'fault-identification')!.score;
        assert.equal(fi(okEx), 1);
        assert.equal(fi(badEx), 0);
        assert.ok(okEx.assessment!.totalPercent > badEx.assessment!.totalPercent);
        // Repeat evaluation of identical evidence gives identical score.
        const again = makeService(['mod-fund-sensors-safety']);
        const againEx = again.svc.evaluateExperiment(completeCorrectly(again.svc, exp, inputs).id, me);
        assert.equal(againEx.assessment!.totalPercent, okEx.assessment!.totalPercent);
    });

    it('12. safety gate fails an otherwise good attempt; profiles validate', () => {
        for (const p of ASSESSMENT_PROFILES) assert.deepEqual(validateAssessmentProfile(p), []);
        assert.ok(validateAssessmentProfile({ ...ASSESSMENT_PROFILES[0], passThresholdPercent: 0 }).length > 0);
        const { svc } = makeService([]);
        const exp = getExperimentById('exp-fund-robot-system-identification')!;
        let ex = svc.startExperiment(exp.id, LEARNER, me);
        ex = svc.updateExperimentExecution(ex.id, { action: 'begin' }, me);
        // Procedure steps are blocked until safety is verified.
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'complete-procedure-step', stepId: exp.procedure[0].id }, me), (e: LabServiceError) => e.code === 'SAFETY_NOT_VERIFIED');
        // Hold point skipped -> recorded violation -> safety gate.
        const holdExp = getExperimentById('exp-fund-servo-disassembly-sequence')!;
        const s2 = makeService([]);
        const first = s2.svc.evaluateExperiment(completeCorrectly(s2.svc, getExperimentById('exp-fund-robot-system-identification')!, {}).id, me);
        assert.equal(first.status, 'COMPLETED');
        let h = s2.svc.startExperiment(holdExp.id, LEARNER, me);
        h = s2.svc.updateExperimentExecution(h.id, { action: 'begin' }, me);
        h = s2.svc.updateExperimentExecution(h.id, { action: 'confirm-safety-checks', checkIds: holdExp.safetyChecks.map((c) => c.id) }, me);
        assert.throws(() => s2.svc.updateExperimentExecution(h.id, { action: 'complete-procedure-step', stepId: holdExp.procedure[2].id }, me), (e: LabServiceError) => e.code === 'SAFETY_NOT_VERIFIED');
        assert.equal(s2.svc.getExecution(h.id, me).safetyViolations.length, 1);
        // Finish everything else correctly: the recorded violation still fails the attempt.
        for (const s of holdExp.procedure) h = s2.svc.updateExperimentExecution(h.id, { action: 'complete-procedure-step', stepId: s.id }, me);
        h = s2.svc.updateExperimentExecution(h.id, { action: 'identify', answers: holdExp.identificationTargets.map((t) => ({ entityKind: t.entityKind, entityId: t.entityId })) }, me);
        h = s2.svc.updateExperimentExecution(h.id, { action: 'submit-sequence', order: holdExp.sequenceTask!.expectedOrder }, me);
        for (const o of holdExp.expectedObservations) h = s2.svc.recordExperimentObservation(h.id, { expectedObservationId: o.id, text: `The ${o.expectedKeywords.join(' ')} order matters to avoid damage.` }, me);
        h = s2.svc.updateExperimentExecution(h.id, { action: 'submit' }, me);
        h = s2.svc.evaluateExperiment(h.id, me);
        assert.equal(h.status, 'FAILED');
        assert.ok(h.assessment!.safetyGateTriggered);
        assert.ok(h.assessment!.totalPercent > 50, 'score alone would not explain the failure');
    });

    it('13. learner progress, Feature 5 integration and recommendations', () => {
        const { svc } = makeService(['mod-fund-anatomy']);
        svc.recordLabAccess('lab-robotic-manipulator', LEARNER, me);
        const exp = getExperimentById('exp-fund-robot-system-identification')!;
        svc.evaluateExperiment(completeCorrectly(svc, exp, {}).id, me);
        const p = svc.getLearnerExperimentProgress(LEARNER, me);
        assert.equal(p.experimentsAttempted, 1);
        assert.equal(p.experimentsCompleted, 1);
        assert.equal(p.totalAttempts, 1);
        assert.ok(p.labsAccessed.some((l) => l.labId === 'lab-robotics-fundamentals'));
        assert.ok(p.labsAccessed.some((l) => l.labId === 'lab-robotic-manipulator'));
        assert.ok(p.skillsPractised.includes('robot-configuration'));
        assert.ok(p.totalActiveSeconds > 0);
        assert.ok(p.pendingPrerequisites.some((x) => x.experimentId === 'exp-manip-reducer-torque'));
        assert.equal(p.completionHistory[0].status, 'COMPLETED');
        const updated = svc.applyLabResultsToLearningProgress(progressRecord(['mod-fund-anatomy']), me);
        assert.ok(updated.completedActivityIds.includes('act-fund-classify'));
        assert.ok(updated.assessmentResults.some((r) => r.assessmentId === 'assess-fund-terminology'));
        assert.deepEqual(updated.completedModuleIds, ['mod-fund-anatomy'], 'modules are not auto-completed');
        const recs = svc.getRecommendedExperiments(LEARNER, me, 10);
        assert.ok(recs.length > 0);
        assert.ok(recs.every((r) => r.experiment.id !== exp.id), 'completed experiments not recommended');
        assert.ok(recs.every((r) => svc.checkExperimentPrerequisites(r.experiment.id, LEARNER, me).satisfied));
        assert.deepEqual(svc.getRecommendedExperiments(LEARNER, me, 10).map((r) => r.experiment.id), recs.map((r) => r.experiment.id), 'deterministic');
    });

    it('14. invalid and incomplete submissions are rejected', () => {
        const { svc } = makeService(['mod-fund-anatomy']);
        const exp = getExperimentById('exp-manip-planar-fk')!;
        let ex = svc.startExperiment(exp.id, LEARNER, me);
        ex = svc.updateExperimentExecution(ex.id, { action: 'begin' }, me);
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'submit' }, me), (e: LabServiceError) => e.code === 'SUBMISSION_INCOMPLETE' && e.issues.length > 3);
        ex = svc.updateExperimentExecution(ex.id, { action: 'confirm-safety-checks', checkIds: exp.safetyChecks.map((c) => c.id) }, me);
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'set-inputs', values: { 'ep-link1-length': -1 } }, me), (e: LabServiceError) => e.code === 'VALIDATION_FAILED');
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'set-inputs', values: { 'ep-not-declared': 1 } }, me), (e: LabServiceError) => e.code === 'VALIDATION_FAILED');
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'confirm-safety-checks', checkIds: ['bogus'] }, me), (e: LabServiceError) => e.code === 'VALIDATION_FAILED');
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'complete-procedure-step', stepId: 'nope' }, me), (e: LabServiceError) => e.code === 'VALIDATION_FAILED');
        assert.throws(() => svc.recordExperimentObservation(ex.id, { text: '   ' }, me), (e: LabServiceError) => e.code === 'VALIDATION_FAILED');
        assert.throws(() => svc.updateExperimentExecution(ex.id, { action: 'submit-fault-diagnosis', diagnosis: { selectedCauseId: 'x', diagnosticStepIds: [], partsReplaced: [], correctiveActionSummary: 'x', hintsUsed: 0 } }, me), (e: LabServiceError) => e.code === 'VALIDATION_FAILED');
        assert.equal(svc.getExecution(ex.id, me).status, 'IN_PROGRESS', 'rejected writes leave state unchanged');
        assert.throws(() => svc.startExperiment('exp-missing', LEARNER, me), (e: LabServiceError) => e.code === 'NOT_FOUND');
    });

    it('15. access control and data integrity', () => {
        const { svc } = makeService(['mod-fund-anatomy']);
        const ex = svc.startExperiment('exp-manip-planar-fk', LEARNER, me);
        assert.throws(() => svc.getExecution(ex.id, other), (e: LabServiceError) => e.code === 'ACCESS_DENIED');
        assert.throws(() => svc.startExperiment('exp-manip-planar-fk', LEARNER, other), (e: LabServiceError) => e.code === 'ACCESS_DENIED');
        assert.throws(() => svc.getLearnerLabHistory(LEARNER, other), (e: LabServiceError) => e.code === 'ACCESS_DENIED');
        assert.equal(svc.getExecution(ex.id, instructor).id, ex.id, 'instructor may read');
        // Returned records are copies: mutating them does not change stored data.
        const copy = svc.getExecution(ex.id, me);
        copy.status = 'COMPLETED';
        assert.equal(svc.getExecution(ex.id, me).status, 'READY');
        // Optimistic concurrency.
        const repo = new InMemoryLabExecutionRepository();
        repo.insert({ ...copy, status: 'READY', version: 0 });
        assert.equal(repo.update({ ...copy, version: 1 }, 5), false);
        // Catalogue integrity across all features.
        const report = validateRoboticsLabs();
        assert.deepEqual(report.errors.map((e) => `${e.code} ${e.entityId} ${e.message}`), []);
        assert.ok(report.valid);
        assert.equal(report.totals.labs, 14);
        assert.equal(report.totals.experiments, 35);
        assert.ok(report.totals.relationships > 300);
        // Corrupted copy is detected.
        const broken = { ...DEFAULT_ROBOTICS_LABS_DATASET, experiments: [...EXPERIMENTS, { ...EXPERIMENTS[0], componentIds: ['ghost-part'], labId: 'ghost-lab' }] };
        const bad = validateRoboticsLabs(broken);
        assert.equal(bad.valid, false);
        assert.ok(bad.duplicateIds.length > 0);
        assert.ok(bad.missingReferences.some((m) => m.message.includes('ghost-part')));
        assert.ok(bad.missingReferences.some((m) => m.message.includes('ghost-lab')));
    });

    it('AI grounding only exposes deterministic numbers and flags unsupported claims', () => {
        const { svc } = makeService(['mod-fund-anatomy']);
        const ex = completeCorrectly(svc, getExperimentById('exp-manip-planar-fk')!, FK_INPUTS);
        const ctx = buildGroundedAIContext('summarise-results', 'exp-manip-planar-fk', ex);
        assert.ok(ctx.allowedNumbers.includes(0.7));
        assert.ok(ctx.prohibitedActions.length >= 6);
        assert.ok(ctx.uncertaintyNotes.some((n) => n.includes('Practice simulation')));
        assert.ok(checkAIOutput('The maximum reach is 0.7 m.', ctx).acceptable);
        assert.deepEqual(checkAIOutput('The reach is 2.35 m.', ctx).unsupportedNumbers, [2.35]);
        assert.ok(checkAIOutput('You passed this experiment.', ctx).prohibitedClaims.length > 0);
        assert.ok(checkAIOutput('Just bypass the safety scanner.', ctx).prohibitedClaims.length > 0);
    });

    it('Features 1–5 remain valid alongside Feature 6', () => {
        assert.doesNotThrow(() => assertValidKnowledgeDataset());
        assert.doesNotThrow(() => assertValidIndustryMap());
        assert.doesNotThrow(() => assertValidPartsExplorer());
        assert.doesNotThrow(() => assertValidProductTeardowns());
        assert.doesNotThrow(() => assertValidLearningPaths());
        assert.doesNotThrow(() => assertValidRoboticsLabs());
    });
});
