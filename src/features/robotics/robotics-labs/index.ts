/**
 * Feature 6: Robotics Labs — Public Barrel Export
 *
 * Backend only (no UI). Reuses Features 1–5 by ID.
 */

export * from './schemas/types';

export {
    LABS,
    LAB_DEFINITIONS,
    EXPERIMENTS,
    ENGINEERING_PARAMETERS,
    CALCULATIONS,
    TROUBLESHOOTING_EXERCISES,
    ASSESSMENT_PROFILES,
    DEFAULT_ROBOTICS_LABS_DATASET,
    attachExperimentsToLabs,
} from './data/index';

export * as formulas from './engineering/formulas';
export { FormulaDomainError, planar2RInverse } from './engineering/formulas';
export {
    validateParameterValue,
    validateExperimentValues,
    runCalculation,
    evaluateExperimentCalculations,
    compareWithTolerance,
    getPracticeDefaults,
    CalculationError,
} from './engineering/engine';

export {
    EXECUTION_STATES,
    TERMINAL_STATES,
    TRANSITION_RULES,
    canTransition,
    findTransition,
    buildExperimentWorkflow,
    getSubmissionRequirements,
} from './workflow/stateMachine';

export { assessExecution, validateAssessmentProfile, isCriterionApplicable, ASSESSMENT_DISCLAIMER } from './assessment/engine';

export {
    InMemoryLabExecutionRepository,
    InMemoryLearningProgressProvider,
    type LabExecutionRepository,
    type LearningProgressProvider,
} from './execution/repository';
export { RoboticsLabsService, LabServiceError, type ExecutionUpdate, type LabsServiceDeps } from './execution/service';

export * from './queries/retrieval';
export { buildLabRelationships, LAB_RELATIONSHIPS, getLabRelationshipsForEntity } from './relationships/graph';
export { buildGroundedAIContext, checkAIOutput, AI_PROHIBITED_ACTIONS } from './ai/grounding';
export { validateRoboticsLabs, assertValidRoboticsLabs } from './validators/validate';
