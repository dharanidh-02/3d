/**
 * Feature 6, Module 3: experiment lifecycle state machine.
 *
 * Kept in the Robotics layer because the shared state-machine engine (E4) is not yet
 * implemented and shared engines may not be edited without lead approval. The rule table
 * is plain data so it can migrate to E4 later without behaviour change.
 */

import type {
    ExperimentExecutionState,
    ExperimentRecord,
    ExperimentWorkflow,
    StateTransitionRule,
    TransitionTrigger,
    WorkflowStageDefinition,
} from '../schemas/types';

export const EXECUTION_STATES: ExperimentExecutionState[] = [
    'NOT_STARTED',
    'PREREQUISITES_PENDING',
    'READY',
    'IN_PROGRESS',
    'PAUSED',
    'SUBMITTED',
    'UNDER_EVALUATION',
    'COMPLETED',
    'FAILED',
];

export const TERMINAL_STATES: ExperimentExecutionState[] = ['COMPLETED', 'FAILED'];
export const ACTIVE_STATES: ExperimentExecutionState[] = ['PREREQUISITES_PENDING', 'READY', 'IN_PROGRESS', 'PAUSED', 'SUBMITTED', 'UNDER_EVALUATION'];

export const TRANSITION_RULES: StateTransitionRule[] = [
    { from: 'NOT_STARTED', to: 'READY', trigger: 'prerequisites-met', description: 'Experiment selected and all prerequisites satisfied.' },
    { from: 'NOT_STARTED', to: 'PREREQUISITES_PENDING', trigger: 'prerequisites-missing', description: 'Experiment selected but prerequisites are missing.' },
    { from: 'PREREQUISITES_PENDING', to: 'READY', trigger: 'prerequisites-met', description: 'Prerequisites re-checked and now satisfied.' },
    { from: 'READY', to: 'IN_PROGRESS', trigger: 'begin', description: 'Learner begins preparation and execution.' },
    { from: 'IN_PROGRESS', to: 'PAUSED', trigger: 'pause', description: 'Learner pauses; active time stops accruing.' },
    { from: 'PAUSED', to: 'IN_PROGRESS', trigger: 'resume', description: 'Learner resumes.' },
    { from: 'IN_PROGRESS', to: 'SUBMITTED', trigger: 'submit', description: 'All submission requirements met; results calculated.' },
    { from: 'SUBMITTED', to: 'UNDER_EVALUATION', trigger: 'begin-evaluation', description: 'Deterministic assessment started.' },
    { from: 'UNDER_EVALUATION', to: 'COMPLETED', trigger: 'pass', description: 'Assessment passed and safety gate clear.' },
    { from: 'UNDER_EVALUATION', to: 'FAILED', trigger: 'fail', description: 'Assessment below threshold or safety gate triggered.' },
    { from: 'PREREQUISITES_PENDING', to: 'FAILED', trigger: 'abandon', description: 'Attempt abandoned.' },
    { from: 'READY', to: 'FAILED', trigger: 'abandon', description: 'Attempt abandoned.' },
    { from: 'IN_PROGRESS', to: 'FAILED', trigger: 'abandon', description: 'Attempt abandoned.' },
    { from: 'PAUSED', to: 'FAILED', trigger: 'abandon', description: 'Attempt abandoned.' },
];

export function findTransition(from: ExperimentExecutionState, trigger: TransitionTrigger): StateTransitionRule | undefined {
    return TRANSITION_RULES.find((r) => r.from === from && r.trigger === trigger);
}

export function canTransition(from: ExperimentExecutionState, to: ExperimentExecutionState): boolean {
    return TRANSITION_RULES.some((r) => r.from === from && r.to === to);
}

export function getWorkflowStages(experiment: ExperimentRecord): WorkflowStageDefinition[] {
    const hasEquipment = experiment.identificationTargets.length > 0 || !!experiment.sequenceTask;
    const hasParams = experiment.inputParameters.length > 0;
    const hasCalcs = experiment.calculations.length > 0;
    const hasCompare = hasCalcs && (experiment.measuredParameterIds.length > 0 || experiment.calculations.length > 0);
    const work: ExperimentExecutionState[] = ['IN_PROGRESS'];
    const stage = (
        id: WorkflowStageDefinition['id'],
        order: number,
        name: string,
        description: string,
        applicable: boolean,
        allowedStates: ExperimentExecutionState[]
    ): WorkflowStageDefinition => ({ id, order, name, description, applicable, allowedStates });
    return [
        stage('experiment-selection', 1, 'Experiment selection', 'Learner selects the experiment; a new attempt record is created.', true, ['NOT_STARTED']),
        stage('prerequisite-verification', 2, 'Prerequisite verification', 'Learning modules and prior experiments are checked.', true, ['NOT_STARTED', 'PREREQUISITES_PENDING']),
        stage('experiment-preparation', 3, 'Experiment preparation', 'Learner reviews objective, background, tools and procedure.', true, ['READY']),
        stage('equipment-identification', 4, 'Equipment and component identification', 'Learner identifies components/internal parts or orders a sequence.', hasEquipment, work),
        stage('safety-verification', 5, 'Safety verification', 'All safety checks confirmed; gates procedure steps and parameter entry.', true, work),
        stage('procedure-execution', 6, 'Procedure execution', 'Procedure steps logged in order; hold points respected.', true, work),
        stage('parameter-input', 7, 'Parameter input', 'Input values and measured values entered and validated.', hasParams, work),
        stage('observation-recording', 8, 'Observation recording', 'Structured observations recorded against prompts.', experiment.expectedObservations.length > 0, work),
        stage('result-calculation', 9, 'Result calculation', 'Deterministic engine computes outputs.', hasCalcs, ['IN_PROGRESS', 'SUBMITTED']),
        stage('result-comparison', 10, 'Result comparison', 'Measured and learner-calculated values compared with engine results.', hasCompare, ['SUBMITTED']),
        stage('fault-identification', 11, 'Fault identification', 'Root cause, diagnostic steps and replacements submitted.', !!experiment.troubleshootingExerciseId, work),
        stage('experiment-completion', 12, 'Experiment completion', 'Deterministic assessment decides COMPLETED or FAILED.', true, ['SUBMITTED', 'UNDER_EVALUATION']),
        stage('report-preparation', 13, 'Report generation data', 'Structured report data assembled for a future report view.', true, ['COMPLETED', 'FAILED']),
    ];
}

export function getSubmissionRequirements(experiment: ExperimentRecord): string[] {
    const req = ['All safety checks confirmed', 'All procedure steps logged'];
    if (experiment.identificationTargets.some((t) => !t.optional)) req.push('All mandatory identification targets answered');
    if (experiment.sequenceTask) req.push('Sequence answer submitted');
    if (experiment.inputParameters.some((p) => p.required)) req.push('All required input parameters entered and valid');
    if (experiment.measuredParameterIds.length) req.push('All measured values entered');
    if (experiment.calculations.length) req.push('Learner-calculated value entered for every calculated output');
    if (experiment.expectedObservations.some((o) => o.required)) req.push('All required observations recorded');
    if (experiment.troubleshootingExerciseId) req.push('Fault diagnosis submitted');
    return req;
}

export function buildExperimentWorkflow(experiment: ExperimentRecord): ExperimentWorkflow {
    return {
        experimentId: experiment.id,
        states: EXECUTION_STATES,
        transitions: TRANSITION_RULES,
        stages: getWorkflowStages(experiment),
        submissionRequirements: getSubmissionRequirements(experiment),
    };
}
