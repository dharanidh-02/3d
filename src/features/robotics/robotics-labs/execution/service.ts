/**
 * Feature 6: experiment execution service (Modules 3, 6, 8 and 9).
 *
 * Lifecycle: start -> (prerequisites) -> begin -> identify / confirm safety / log steps /
 * enter parameters / record observations / diagnose -> submit (results calculated) ->
 * evaluate (deterministic) -> COMPLETED or FAILED. Each start creates a NEW attempt record;
 * earlier attempts are preserved. Opening an experiment never completes it.
 */

import type {
    ActorContext,
    EvidenceReference,
    ExperimentExecutionRecord,
    ExperimentExecutionState,
    ExperimentProgressSummary,
    ExperimentRecommendation,
    ExperimentRecord,
    FaultDiagnosisSubmission,
    LabServiceErrorCode,
    LearnerLabProgress,
    ParameterValueMap,
    PrerequisiteVerification,
    RoboticsLabsDataset,
    TransitionTrigger,
    ValidationMessage,
    WorkflowStageId,
    CompetencyGap,
    PendingPrerequisite,
} from '../schemas/types';
import type { AssessmentResultRecord, LearnerProgressRecord, CompetencyLevelCode } from '../../learning-paths/schemas/types';
import { DEFAULT_ROBOTICS_LABS_DATASET } from '../data/index';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import {
    compareWithTolerance,
    evaluateExperimentCalculations,
    toleranceForOutput,
    validateExperimentValues,
} from '../engineering/engine';
import { ACTIVE_STATES, TERMINAL_STATES, findTransition } from '../workflow/stateMachine';
import { assessExecution, COMPETENCY_DEMONSTRATED_THRESHOLD } from '../assessment/engine';
import {
    InMemoryLabExecutionRepository,
    InMemoryLearningProgressProvider,
    type LabExecutionRepository,
    type LearningProgressProvider,
} from './repository';

export class LabServiceError extends Error {
    constructor(
        public readonly code: LabServiceErrorCode,
        message: string,
        public readonly issues: ValidationMessage[] = []
    ) {
        super(message);
        this.name = 'LabServiceError';
    }
}

export interface LabsServiceDeps {
    dataset?: RoboticsLabsDataset;
    repository?: LabExecutionRepository;
    learningProgress?: LearningProgressProvider;
    clock?: () => Date;
    idGenerator?: () => string;
}

/** Discriminated update commands accepted by updateExperimentExecution. */
export type ExecutionUpdate =
    | { action: 'recheck-prerequisites' }
    | { action: 'begin' }
    | { action: 'pause' }
    | { action: 'resume' }
    | { action: 'abandon'; reason: string }
    | { action: 'identify'; answers: { entityKind: 'component' | 'internal-part'; entityId: string }[] }
    | { action: 'submit-sequence'; order: string[] }
    | { action: 'confirm-safety-checks'; checkIds: string[] }
    | { action: 'complete-procedure-step'; stepId: string }
    | { action: 'set-inputs'; values: ParameterValueMap }
    | { action: 'set-measured-values'; values: Record<string, number> }
    | { action: 'set-learner-calculations'; values: Record<string, number> }
    | { action: 'submit-fault-diagnosis'; diagnosis: FaultDiagnosisSubmission }
    | { action: 'add-evidence'; evidence: Omit<EvidenceReference, 'addedAt' | 'id'> & { id?: string } }
    | { action: 'submit' };

const LEVEL_ORDER: CompetencyLevelCode[] = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'];

export class RoboticsLabsService {
    readonly dataset: RoboticsLabsDataset;
    private readonly repo: LabExecutionRepository;
    private readonly progress: LearningProgressProvider;
    private readonly clock: () => Date;
    private readonly nextId: () => string;

    constructor(deps: LabsServiceDeps = {}) {
        this.dataset = deps.dataset ?? DEFAULT_ROBOTICS_LABS_DATASET;
        this.repo = deps.repository ?? new InMemoryLabExecutionRepository();
        this.progress = deps.learningProgress ?? new InMemoryLearningProgressProvider();
        this.clock = deps.clock ?? (() => new Date());
        let counter = 0;
        this.nextId = deps.idGenerator ?? (() => `exec-${Date.now().toString(36)}-${(++counter).toString(36)}`);
    }

    /* ---------------- access control ---------------- */

    private assertLearnerAccess(actor: ActorContext, learnerId: string): void {
        if (!actor?.actorId) throw new LabServiceError('ACCESS_DENIED', 'An authenticated actor is required.');
        if (actor.role === 'learner' && actor.actorId !== learnerId) {
            throw new LabServiceError('ACCESS_DENIED', 'Learners may only access their own lab records.');
        }
    }

    private now(): string {
        return this.clock().toISOString();
    }

    private experiment(id: string): ExperimentRecord {
        const e = this.dataset.experiments.find((x) => x.id === id);
        if (!e) throw new LabServiceError('NOT_FOUND', `Experiment "${id}" not found.`);
        return e;
    }

    private load(executionId: string, actor: ActorContext): ExperimentExecutionRecord {
        const ex = this.repo.get(executionId);
        if (!ex) throw new LabServiceError('NOT_FOUND', `Execution "${executionId}" not found.`);
        this.assertLearnerAccess(actor, ex.learnerId);
        return ex;
    }

    private save(ex: ExperimentExecutionRecord): ExperimentExecutionRecord {
        const expected = ex.version;
        const next = { ...ex, version: ex.version + 1, lastUpdatedAt: this.now() };
        if (!this.repo.update(next, expected)) {
            throw new LabServiceError('CONCURRENT_MODIFICATION', 'The execution was modified by another request; reload and retry.');
        }
        return next;
    }

    private transition(ex: ExperimentExecutionRecord, trigger: TransitionTrigger, actor: ActorContext, reason?: string): void {
        const rule = findTransition(ex.status, trigger);
        if (!rule) {
            throw new LabServiceError('INVALID_TRANSITION', `Cannot "${trigger}" from state ${ex.status}.`);
        }
        const at = this.now();
        if (ex.status === 'IN_PROGRESS' && ex.activeSince) {
            ex.activeDurationSeconds += Math.max(0, (Date.parse(at) - Date.parse(ex.activeSince)) / 1000);
            ex.activeSince = undefined;
        }
        if (rule.to === 'IN_PROGRESS') {
            ex.activeSince = at;
            ex.startedAt = ex.startedAt ?? at;
        }
        ex.stateHistory.push({ from: ex.status, to: rule.to, trigger, at, actorId: actor.actorId, reason });
        ex.status = rule.to;
    }

    private markStage(ex: ExperimentExecutionRecord, stage: WorkflowStageId): void {
        if (!ex.completedStages.includes(stage)) ex.completedStages.push(stage);
    }

    private requireState(ex: ExperimentExecutionRecord, states: ExperimentExecutionState[], action: string): void {
        if (TERMINAL_STATES.includes(ex.status)) {
            throw new LabServiceError('RECORD_LOCKED', `Execution is ${ex.status}; historical attempts cannot be modified.`);
        }
        if (!states.includes(ex.status)) {
            throw new LabServiceError('INVALID_TRANSITION', `"${action}" is not allowed in state ${ex.status}.`);
        }
    }

    private requireSafety(ex: ExperimentExecutionRecord, exp: ExperimentRecord, action: string): void {
        const confirmed = new Set(ex.safetyChecksConfirmed.map((c) => c.checkId));
        const missing = exp.safetyChecks.filter((c) => !confirmed.has(c.id));
        if (missing.length) {
            throw new LabServiceError(
                'SAFETY_NOT_VERIFIED',
                `Safety verification must be completed before "${action}".`,
                missing.map((m) => ({ field: m.id, message: m.description }))
            );
        }
    }

    /* ---------------- prerequisites ---------------- */

    checkExperimentPrerequisites(experimentId: string, learnerId: string, actor: ActorContext): PrerequisiteVerification {
        this.assertLearnerAccess(actor, learnerId);
        const exp = this.experiment(experimentId);
        const completedModules = new Set(this.progress.getProgress(learnerId).flatMap((p) => p.completedModuleIds));
        const passedExperiments = new Set(
            this.repo.listByLearner(learnerId).filter((r) => r.status === 'COMPLETED').map((r) => r.experimentId)
        );
        const missingModuleIds = exp.prerequisites.learningModuleIds.filter((m) => !completedModules.has(m));
        const missingExperimentIds = exp.prerequisites.experimentIds.filter((e) => !passedExperiments.has(e));
        const satisfied = missingModuleIds.length === 0 && missingExperimentIds.length === 0;
        return {
            experimentId,
            learnerId,
            satisfied,
            missingModuleIds,
            missingExperimentIds,
            reason: satisfied
                ? 'All prerequisites satisfied.'
                : `Missing modules: ${missingModuleIds.join(', ') || 'none'}; missing experiments: ${missingExperimentIds.join(', ') || 'none'}.`,
        };
    }

    /* ---------------- lifecycle ---------------- */

    recordLabAccess(labId: string, learnerId: string, actor: ActorContext): void {
        this.assertLearnerAccess(actor, learnerId);
        if (!this.dataset.labs.some((l) => l.id === labId)) throw new LabServiceError('NOT_FOUND', `Lab "${labId}" not found.`);
        this.repo.recordLabAccess({ learnerId, labId, accessedAt: this.now() });
    }

    startExperiment(experimentId: string, learnerId: string, actor: ActorContext): ExperimentExecutionRecord {
        this.assertLearnerAccess(actor, learnerId);
        if (!learnerId?.trim()) throw new LabServiceError('VALIDATION_FAILED', 'learnerId is required.');
        const exp = this.experiment(experimentId);
        const previous = this.repo.listByLearnerAndExperiment(learnerId, experimentId);
        const active = previous.find((p) => ACTIVE_STATES.includes(p.status));
        if (active) {
            throw new LabServiceError('ACTIVE_ATTEMPT_EXISTS', `Attempt ${active.attemptNumber} (${active.id}) is still ${active.status}.`);
        }
        const now = this.now();
        const ex: ExperimentExecutionRecord = {
            id: this.nextId(),
            learnerId,
            experimentId,
            labId: exp.labId,
            attemptNumber: previous.length + 1,
            status: 'NOT_STARTED',
            version: 0,
            stateHistory: [],
            prerequisitesSatisfiedAtStart: false,
            completedStages: ['experiment-selection'],
            identificationAnswers: [],
            safetyChecksConfirmed: [],
            procedureLog: [],
            inputValues: {},
            measuredValues: {},
            learnerCalculatedValues: {},
            calculatedValues: {},
            calculationResults: [],
            observations: [],
            resultComparisons: [],
            errors: [],
            warnings: [],
            safetyViolations: [],
            evidence: [],
            createdAt: now,
            lastUpdatedAt: now,
            activeDurationSeconds: 0,
        };
        const check = this.checkExperimentPrerequisites(experimentId, learnerId, actor);
        ex.prerequisitesSatisfiedAtStart = check.satisfied;
        this.transition(ex, check.satisfied ? 'prerequisites-met' : 'prerequisites-missing', actor, check.reason);
        if (check.satisfied) this.markStage(ex, 'prerequisite-verification');
        this.repo.insert(ex);
        this.repo.recordLabAccess({ learnerId, labId: exp.labId, accessedAt: now });
        return ex;
    }

    updateExperimentExecution(executionId: string, update: ExecutionUpdate, actor: ActorContext): ExperimentExecutionRecord {
        const ex = this.load(executionId, actor);
        const exp = this.experiment(ex.experimentId);
        const at = this.now();
        const work: ExperimentExecutionState[] = ['IN_PROGRESS'];

        switch (update.action) {
            case 'recheck-prerequisites': {
                this.requireState(ex, ['PREREQUISITES_PENDING'], update.action);
                const check = this.checkExperimentPrerequisites(ex.experimentId, ex.learnerId, actor);
                if (!check.satisfied) {
                    throw new LabServiceError('VALIDATION_FAILED', check.reason, [
                        ...check.missingModuleIds.map((m) => ({ field: 'learningModuleIds', message: m })),
                        ...check.missingExperimentIds.map((m) => ({ field: 'experimentIds', message: m })),
                    ]);
                }
                this.transition(ex, 'prerequisites-met', actor, check.reason);
                this.markStage(ex, 'prerequisite-verification');
                break;
            }
            case 'begin':
                this.requireState(ex, ['READY'], update.action);
                this.transition(ex, 'begin', actor);
                this.markStage(ex, 'experiment-preparation');
                break;
            case 'pause':
                this.requireState(ex, ['IN_PROGRESS'], update.action);
                this.transition(ex, 'pause', actor);
                break;
            case 'resume':
                this.requireState(ex, ['PAUSED'], update.action);
                this.transition(ex, 'resume', actor);
                break;
            case 'abandon':
                this.requireState(ex, ['PREREQUISITES_PENDING', 'READY', 'IN_PROGRESS', 'PAUSED'], update.action);
                this.transition(ex, 'abandon', actor, update.reason || 'Abandoned');
                ex.completedAt = at;
                break;
            case 'identify': {
                this.requireState(ex, work, update.action);
                const known = new Set([
                    ...this.knownComponentIds(),
                    ...this.knownInternalPartIds(),
                ]);
                const bad = update.answers.filter((a) => !known.has(a.entityId));
                if (bad.length) {
                    throw new LabServiceError('VALIDATION_FAILED', 'Unknown entity IDs in identification answers.', bad.map((b) => ({ field: b.entityId, message: 'Unknown component or internal part.' })));
                }
                for (const a of update.answers) {
                    if (!ex.identificationAnswers.some((x) => x.entityId === a.entityId && x.entityKind === a.entityKind)) {
                        ex.identificationAnswers.push({ ...a, at });
                    }
                }
                this.markStage(ex, 'equipment-identification');
                break;
            }
            case 'submit-sequence':
                this.requireState(ex, work, update.action);
                if (!exp.sequenceTask) throw new LabServiceError('VALIDATION_FAILED', 'This experiment has no sequence task.');
                ex.sequenceAnswer = [...update.order];
                this.markStage(ex, 'equipment-identification');
                break;
            case 'confirm-safety-checks': {
                this.requireState(ex, work, update.action);
                const valid = new Set(exp.safetyChecks.map((c) => c.id));
                const bad = update.checkIds.filter((id) => !valid.has(id));
                if (bad.length) throw new LabServiceError('VALIDATION_FAILED', 'Unknown safety check IDs.', bad.map((b) => ({ field: b, message: 'Unknown safety check.' })));
                for (const id of update.checkIds) {
                    if (!ex.safetyChecksConfirmed.some((c) => c.checkId === id)) ex.safetyChecksConfirmed.push({ checkId: id, at });
                }
                if (exp.safetyChecks.every((c) => ex.safetyChecksConfirmed.some((x) => x.checkId === c.id))) this.markStage(ex, 'safety-verification');
                break;
            }
            case 'complete-procedure-step': {
                this.requireState(ex, work, update.action);
                this.requireSafety(ex, exp, update.action);
                const step = exp.procedure.find((s) => s.id === update.stepId);
                if (!step) throw new LabServiceError('VALIDATION_FAILED', `Unknown procedure step "${update.stepId}".`);
                if (ex.procedureLog.some((l) => l.stepId === step.id)) throw new LabServiceError('VALIDATION_FAILED', `Step "${step.id}" already logged.`);
                // Hold points: every earlier hold-point step must be logged before a later step.
                const pendingHold = exp.procedure.find((s) => s.holdPoint && s.order < step.order && !ex.procedureLog.some((l) => l.stepId === s.id));
                if (pendingHold) {
                    ex.safetyViolations.push({ code: 'HOLD_POINT_SKIPPED', message: `Step ${step.id} attempted before hold point ${pendingHold.id}.`, at });
                    this.save(ex);
                    throw new LabServiceError('SAFETY_NOT_VERIFIED', `Hold point "${pendingHold.id}" must be completed before "${step.id}".`);
                }
                ex.procedureLog.push({ stepId: step.id, at, sequence: ex.procedureLog.length + 1 });
                if (exp.procedure.every((s) => ex.procedureLog.some((l) => l.stepId === s.id))) this.markStage(ex, 'procedure-execution');
                break;
            }
            case 'set-inputs': {
                this.requireState(ex, work, update.action);
                this.requireSafety(ex, exp, update.action);
                const issues = validateExperimentValues(update.values, exp.inputParameters, this.dataset, { requireAll: false });
                if (issues.length) throw new LabServiceError('VALIDATION_FAILED', 'Invalid input parameters.', issues);
                ex.inputValues = { ...ex.inputValues, ...update.values };
                this.markStage(ex, 'parameter-input');
                break;
            }
            case 'set-measured-values': {
                this.requireState(ex, work, update.action);
                this.requireSafety(ex, exp, update.action);
                const uses = exp.measuredParameterIds.map((id) => ({ parameterId: id, required: true }));
                const issues = validateExperimentValues(update.values, uses, this.dataset, { requireAll: false });
                if (issues.length) throw new LabServiceError('VALIDATION_FAILED', 'Invalid measured values.', issues);
                ex.measuredValues = { ...ex.measuredValues, ...update.values };
                break;
            }
            case 'set-learner-calculations': {
                this.requireState(ex, work, update.action);
                const issues = validateExperimentValues(update.values, exp.outputParameters, this.dataset, { requireAll: false });
                if (issues.length) throw new LabServiceError('VALIDATION_FAILED', 'Invalid learner-calculated values.', issues);
                ex.learnerCalculatedValues = { ...ex.learnerCalculatedValues, ...update.values };
                break;
            }
            case 'submit-fault-diagnosis': {
                this.requireState(ex, work, update.action);
                const exercise = this.dataset.troubleshootingExercises.find((t) => t.id === exp.troubleshootingExerciseId);
                if (!exercise) throw new LabServiceError('VALIDATION_FAILED', 'This experiment has no troubleshooting exercise.');
                const d = update.diagnosis;
                const issues: ValidationMessage[] = [];
                if (!exercise.candidateCauses.some((c) => c.id === d.selectedCauseId)) issues.push({ field: 'selectedCauseId', message: 'Unknown cause.' });
                for (const s of d.diagnosticStepIds) if (!exercise.diagnosticSteps.some((x) => x.id === s)) issues.push({ field: 'diagnosticStepIds', message: `Unknown step ${s}.` });
                for (const p of d.partsReplaced) if (!exercise.replaceableParts.includes(p)) issues.push({ field: 'partsReplaced', message: `Unknown part ${p}.` });
                if (!Number.isInteger(d.hintsUsed) || d.hintsUsed < 0 || d.hintsUsed > exercise.hints.length) issues.push({ field: 'hintsUsed', message: `Must be 0–${exercise.hints.length}.` });
                if (!d.correctiveActionSummary?.trim()) issues.push({ field: 'correctiveActionSummary', message: 'Required.' });
                if (issues.length) throw new LabServiceError('VALIDATION_FAILED', 'Invalid fault diagnosis.', issues);
                ex.faultDiagnosis = { ...d, diagnosticStepIds: [...d.diagnosticStepIds], partsReplaced: [...d.partsReplaced] };
                this.markStage(ex, 'fault-identification');
                break;
            }
            case 'add-evidence':
                this.requireState(ex, ['IN_PROGRESS', 'PAUSED', 'SUBMITTED'], update.action);
                if (!update.evidence.description?.trim()) throw new LabServiceError('VALIDATION_FAILED', 'Evidence description is required.');
                ex.evidence.push({ ...update.evidence, id: update.evidence.id ?? `ev-${ex.evidence.length + 1}`, addedAt: at });
                break;
            case 'submit':
                return this.submit(ex, exp, actor);
        }
        return this.save(ex);
    }

    recordExperimentObservation(
        executionId: string,
        observation: { expectedObservationId?: string; text: string; values?: Record<string, number> },
        actor: ActorContext
    ): ExperimentExecutionRecord {
        const ex = this.load(executionId, actor);
        const exp = this.experiment(ex.experimentId);
        this.requireState(ex, ['IN_PROGRESS'], 'record-observation');
        if (!observation.text?.trim()) throw new LabServiceError('VALIDATION_FAILED', 'Observation text is required.');
        if (observation.expectedObservationId && !exp.expectedObservations.some((o) => o.id === observation.expectedObservationId)) {
            throw new LabServiceError('VALIDATION_FAILED', `Unknown observation prompt "${observation.expectedObservationId}".`);
        }
        for (const [k, v] of Object.entries(observation.values ?? {})) {
            if (typeof v !== 'number' || !Number.isFinite(v)) throw new LabServiceError('VALIDATION_FAILED', `Observation value "${k}" must be a finite number.`);
        }
        ex.observations.push({
            id: `${ex.id}-obs-${ex.observations.length + 1}`,
            executionId: ex.id,
            expectedObservationId: observation.expectedObservationId,
            text: observation.text.trim(),
            values: observation.values,
            recordedAt: this.now(),
            recordedBy: actor.actorId,
        });
        this.markStage(ex, 'observation-recording');
        return this.save(ex);
    }

    /** Lists what is still missing before submission. Empty list means ready to submit. */
    getSubmissionGaps(ex: ExperimentExecutionRecord, exp: ExperimentRecord): ValidationMessage[] {
        const gaps: ValidationMessage[] = [];
        for (const c of exp.safetyChecks) if (!ex.safetyChecksConfirmed.some((x) => x.checkId === c.id)) gaps.push({ field: 'safetyChecks', message: `Unconfirmed: ${c.id}` });
        for (const s of exp.procedure) if (!ex.procedureLog.some((l) => l.stepId === s.id)) gaps.push({ field: 'procedure', message: `Step not logged: ${s.id}` });
        for (const t of exp.identificationTargets) {
            if (!t.optional && !ex.identificationAnswers.length) {
                gaps.push({ field: 'identification', message: 'No identification answers submitted.' });
                break;
            }
        }
        if (exp.sequenceTask && !ex.sequenceAnswer?.length) gaps.push({ field: 'sequence', message: 'Sequence answer missing.' });
        gaps.push(...validateExperimentValues(ex.inputValues, exp.inputParameters, this.dataset, { requireAll: true }));
        for (const m of exp.measuredParameterIds) if (typeof ex.measuredValues[m] !== 'number') gaps.push({ field: m, message: 'Measured value missing.' });
        for (const o of exp.outputParameters) if (typeof ex.learnerCalculatedValues[o.parameterId] !== 'number') gaps.push({ field: o.parameterId, message: 'Learner-calculated value missing.' });
        for (const o of exp.expectedObservations) if (o.required && !ex.observations.some((r) => r.expectedObservationId === o.id)) gaps.push({ field: o.id, message: 'Required observation missing.' });
        if (exp.troubleshootingExerciseId && !ex.faultDiagnosis) gaps.push({ field: 'faultDiagnosis', message: 'Fault diagnosis missing.' });
        return gaps;
    }

    private submit(ex: ExperimentExecutionRecord, exp: ExperimentRecord, actor: ActorContext): ExperimentExecutionRecord {
        this.requireState(ex, ['IN_PROGRESS'], 'submit');
        const gaps = this.getSubmissionGaps(ex, exp);
        if (gaps.length) {
            throw new LabServiceError('SUBMISSION_INCOMPLETE', `Submission incomplete: ${gaps.length} requirement(s) missing.`, gaps);
        }
        this.applyCalculations(ex, exp);
        if (ex.errors.some((e) => e.code === 'CALCULATION_ERROR')) {
            const issues = ex.errors.filter((e) => e.code === 'CALCULATION_ERROR').map((e) => ({ field: 'calculation', message: e.message }));
            throw new LabServiceError('VALIDATION_FAILED', 'Inputs produce an invalid calculation; correct them before submitting.', issues);
        }
        ex.submittedAt = this.now();
        this.transition(ex, 'submit', actor);
        this.markStage(ex, 'result-comparison');
        return this.save(ex);
    }

    private applyCalculations(ex: ExperimentExecutionRecord, exp: ExperimentRecord): void {
        const at = this.now();
        ex.errors = ex.errors.filter((e) => e.code !== 'CALCULATION_ERROR');
        const outcome = evaluateExperimentCalculations(exp, ex.inputValues, this.dataset);
        ex.calculationResults = outcome.results;
        ex.calculatedValues = outcome.values;
        for (const e of outcome.errors) ex.errors.push({ code: 'CALCULATION_ERROR', message: `${e.calculationId}: ${e.message}`, at });
        const units = new Map(this.dataset.parameters.map((p) => [p.id, p.unit]));
        ex.resultComparisons = [];
        for (const [pid, expected] of Object.entries(outcome.values)) {
            const tol = toleranceForOutput(exp, pid, this.dataset) ?? 1;
            const learner = ex.learnerCalculatedValues[pid];
            if (typeof learner === 'number') ex.resultComparisons.push(compareWithTolerance(pid, units.get(pid) ?? '', expected, learner, tol, 'learner-calculated'));
            const measured = ex.measuredValues[pid];
            if (typeof measured === 'number') ex.resultComparisons.push(compareWithTolerance(pid, units.get(pid) ?? '', expected, measured, tol, 'measured'));
        }
        ex.warnings = ex.warnings.filter((w) => w.code !== 'OUT_OF_TOLERANCE');
        for (const c of ex.resultComparisons) {
            if (!c.withinTolerance) ex.warnings.push({ code: 'OUT_OF_TOLERANCE', message: `${c.parameterId} (${c.actualSource}) differs by ${c.relativeDifferencePercent.toFixed(2)} %.`, at });
        }
        this.markStage(ex, 'result-calculation');
    }

    /** Runs the deterministic engine on current inputs. Read-only preview while in progress; persisted after submission. */
    calculateExperimentResults(executionId: string, actor: ActorContext): ExperimentExecutionRecord {
        const ex = this.load(executionId, actor);
        const exp = this.experiment(ex.experimentId);
        if (TERMINAL_STATES.includes(ex.status)) return ex;
        this.applyCalculations(ex, exp);
        if (ex.status === 'IN_PROGRESS' || ex.status === 'SUBMITTED') return this.save(ex);
        return ex;
    }

    evaluateExperiment(executionId: string, actor: ActorContext): ExperimentExecutionRecord {
        const ex = this.load(executionId, actor);
        const exp = this.experiment(ex.experimentId);
        this.requireState(ex, ['SUBMITTED'], 'evaluate');
        this.transition(ex, 'begin-evaluation', actor);
        const profile = this.dataset.assessmentProfiles.find((p) => p.id === exp.assessmentProfileId);
        if (!profile) throw new LabServiceError('NOT_FOUND', `Assessment profile "${exp.assessmentProfileId}" not found.`);
        const exercise = this.dataset.troubleshootingExercises.find((t) => t.id === exp.troubleshootingExerciseId);
        const at = this.now();
        ex.assessment = assessExecution(exp, ex, profile, exercise, actor.actorId, at);
        this.transition(ex, ex.assessment.passed ? 'pass' : 'fail', actor, `Score ${ex.assessment.totalPercent} %${ex.assessment.safetyGateTriggered ? ' (safety gate)' : ''}`);
        ex.completedAt = at;
        this.markStage(ex, 'experiment-completion');
        this.markStage(ex, 'report-preparation');
        return this.save(ex);
    }

    getExecution(executionId: string, actor: ActorContext): ExperimentExecutionRecord {
        return this.load(executionId, actor);
    }

    /** Structured report data for a future report view (no rendering). */
    getExperimentReportData(executionId: string, actor: ActorContext) {
        const ex = this.load(executionId, actor);
        const exp = this.experiment(ex.experimentId);
        return {
            experiment: { id: exp.id, title: exp.title, labId: exp.labId, objective: exp.objective, verificationStatus: exp.verificationStatus },
            attemptNumber: ex.attemptNumber,
            status: ex.status,
            inputs: ex.inputValues,
            calculations: ex.calculationResults,
            comparisons: ex.resultComparisons,
            observations: ex.observations,
            faultDiagnosis: ex.faultDiagnosis,
            assessment: ex.assessment,
            evidence: ex.evidence,
            timeline: ex.stateHistory,
            activeDurationSeconds: ex.activeDurationSeconds,
            practiceSimulationLabel: exp.usesPracticeSimulationValues ? 'Practice simulation' : undefined,
            disclaimer: 'Demonstrated in simulation. Not a licence or authorisation.',
        };
    }

    /* ---------------- Module 9: progress ---------------- */

    getLearnerLabHistory(learnerId: string, actor: ActorContext): ExperimentExecutionRecord[] {
        this.assertLearnerAccess(actor, learnerId);
        return this.repo.listByLearner(learnerId).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.attemptNumber - b.attemptNumber);
    }

    getLearnerExperimentProgress(learnerId: string, actor: ActorContext): LearnerLabProgress {
        const history = this.getLearnerLabHistory(learnerId, actor);
        const access = this.repo.listLabAccess(learnerId);

        const labsAccessed = [...new Set(access.map((a) => a.labId))].map((labId) => {
            const rows = access.filter((a) => a.labId === labId).map((a) => a.accessedAt).sort();
            return { labId, firstAccessedAt: rows[0], lastAccessedAt: rows[rows.length - 1], accessCount: rows.length };
        });

        const byExp = new Map<string, ExperimentExecutionRecord[]>();
        for (const h of history) byExp.set(h.experimentId, [...(byExp.get(h.experimentId) ?? []), h]);
        const experiments: ExperimentProgressSummary[] = [...byExp.entries()].map(([experimentId, rows]) => {
            rows.sort((a, b) => a.attemptNumber - b.attemptNumber);
            const scores = rows.map((r) => r.assessment?.totalPercent).filter((s): s is number => typeof s === 'number');
            const latestScored = [...rows].reverse().find((r) => r.assessment);
            return {
                experimentId,
                labId: rows[0].labId,
                attempts: rows.length,
                completed: rows.some((r) => r.status === 'COMPLETED'),
                latestStatus: rows[rows.length - 1].status,
                bestScorePercent: scores.length ? Math.max(...scores) : null,
                latestScorePercent: latestScored?.assessment?.totalPercent ?? null,
                totalActiveSeconds: rows.reduce((s, r) => s + r.activeDurationSeconds, 0),
                firstAttemptAt: rows[0].createdAt,
                lastAttemptAt: rows[rows.length - 1].createdAt,
            };
        });

        const skillsPractised = new Set<string>();
        const skillsDemonstrated = new Set<string>();
        const competencyGaps: CompetencyGap[] = [];
        for (const [experimentId, rows] of byExp) {
            const exp = this.dataset.experiments.find((e) => e.id === experimentId);
            const latest = [...rows].reverse().find((r) => r.assessment)?.assessment;
            if (!exp || !latest) continue;
            for (const ev of latest.competencyEvidence) {
                skillsPractised.add(ev.careerSkillId);
                if (ev.demonstrated) skillsDemonstrated.add(ev.careerSkillId);
                if (ev.scorePercent < COMPETENCY_DEMONSTRATED_THRESHOLD) {
                    const link = exp.competencies.find((c) => c.careerSkillId === ev.careerSkillId);
                    competencyGaps.push({
                        careerSkillId: ev.careerSkillId,
                        experimentId,
                        criteria: link?.criteria ?? [],
                        latestScorePercent: ev.scorePercent,
                        reason: `Latest evidence ${ev.scorePercent} % is below ${COMPETENCY_DEMONSTRATED_THRESHOLD} %.`,
                    });
                }
            }
        }

        const accessedLabs = new Set(labsAccessed.map((l) => l.labId));
        const pendingPrerequisites: PendingPrerequisite[] = [];
        for (const exp of this.dataset.experiments) {
            if (!accessedLabs.has(exp.labId)) continue;
            if (experiments.some((e) => e.experimentId === exp.id && e.completed)) continue;
            const check = this.checkExperimentPrerequisites(exp.id, learnerId, actor);
            if (!check.satisfied) pendingPrerequisites.push({ experimentId: exp.id, missingModuleIds: check.missingModuleIds, missingExperimentIds: check.missingExperimentIds });
        }

        return {
            learnerId,
            labsAccessed,
            experiments,
            experimentsAttempted: experiments.length,
            experimentsCompleted: experiments.filter((e) => e.completed).length,
            totalAttempts: history.length,
            totalActiveSeconds: history.reduce((s, r) => s + r.activeDurationSeconds, 0),
            skillsPractised: [...skillsPractised].sort(),
            skillsDemonstrated: [...skillsDemonstrated].sort(),
            competencyGaps,
            pendingPrerequisites,
            completionHistory: history
                .filter((h) => h.status === 'COMPLETED' || h.status === 'FAILED')
                .map((h) => ({ executionId: h.id, experimentId: h.experimentId, status: h.status as 'COMPLETED' | 'FAILED', scorePercent: h.assessment?.totalPercent ?? null, at: h.completedAt ?? h.lastUpdatedAt })),
        };
    }

    /**
     * Feature 5 connection: returns an updated copy of a learning-path progress record with
     * activities fulfilled by passed experiments and assessment evidence appended. Pure: the
     * caller persists it. Never marks modules complete (Feature 5 rules decide that).
     */
    applyLabResultsToLearningProgress(progress: LearnerProgressRecord, actor: ActorContext): LearnerProgressRecord {
        const history = this.getLearnerLabHistory(progress.learnerId, actor);
        const completedActivityIds = new Set(progress.completedActivityIds);
        const results: AssessmentResultRecord[] = [...progress.assessmentResults];
        for (const h of history) {
            if (!h.assessment) continue;
            const exp = this.dataset.experiments.find((e) => e.id === h.experimentId);
            if (!exp) continue;
            if (h.status === 'COMPLETED') for (const a of exp.learning.fulfilsActivityIds) completedActivityIds.add(a);
            for (const assessmentId of exp.learning.evidenceForAssessmentIds) {
                const exists = results.some((r) => r.assessmentId === assessmentId && r.completedAt === h.assessment!.evaluatedAt);
                if (!exists) results.push({ assessmentId, passed: h.assessment.passed, scorePercent: h.assessment.totalPercent, completedAt: h.assessment.evaluatedAt });
            }
        }
        return { ...progress, completedActivityIds: [...completedActivityIds], assessmentResults: results, lastActivityDate: this.now() };
    }

    getRecommendedExperiments(learnerId: string, actor: ActorContext, limit = 5): ExperimentRecommendation[] {
        this.assertLearnerAccess(actor, learnerId);
        const progress = this.getLearnerExperimentProgress(learnerId, actor);
        const lp = this.progress.getProgress(learnerId);
        const enrolledPaths = new Set(lp.map((p) => p.pathId));
        const currentModules = new Set(lp.map((p) => p.currentModuleId).filter((x): x is string => !!x));
        const levelIdx = Math.max(0, ...lp.map((p) => LEVEL_ORDER.indexOf(p.competencyLevel)));
        const gapSkills = new Set(progress.competencyGaps.map((g) => g.careerSkillId));
        const completed = new Set(progress.experiments.filter((e) => e.completed).map((e) => e.experimentId));
        const active = new Set(progress.experiments.filter((e) => ACTIVE_STATES.includes(e.latestStatus)).map((e) => e.experimentId));

        const recs: ExperimentRecommendation[] = [];
        for (const exp of this.dataset.experiments) {
            if (completed.has(exp.id) || active.has(exp.id)) continue;
            if (!this.checkExperimentPrerequisites(exp.id, learnerId, actor).satisfied) continue;
            const reasons: string[] = ['Prerequisites satisfied.'];
            let score = 10;
            const lab = this.dataset.labs.find((l) => l.id === exp.labId);
            if (lab && lab.relatedLearningPathIds.some((p) => enrolledPaths.has(p))) {
                score += 20;
                reasons.push('Supports an enrolled learning path.');
            }
            if (exp.learning.learningModuleIds.some((m) => currentModules.has(m))) {
                score += 25;
                reasons.push('Practises the current learning module.');
            }
            const gapHits = exp.competencies.filter((c) => gapSkills.has(c.careerSkillId)).length;
            if (gapHits) {
                score += 15 * gapHits;
                reasons.push('Addresses an identified competency gap.');
            }
            const diff = Math.abs(LEVEL_ORDER.indexOf(exp.difficultyLevel) - levelIdx);
            score -= diff * 5;
            if (exp.verificationStatus === 'research-verified') score += 2;
            recs.push({ experiment: exp, score, reasons });
        }
        return recs.sort((a, b) => b.score - a.score || a.experiment.id.localeCompare(b.experiment.id)).slice(0, limit);
    }

    private knownComponentIds(): string[] {
        return DEFAULT_PARTS_EXPLORER_DATASET.components.map((c) => c.id);
    }

    private knownInternalPartIds(): string[] {
        return DEFAULT_PARTS_EXPLORER_DATASET.internalParts.map((p) => p.id);
    }
}
