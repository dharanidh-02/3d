/**
 * Feature 6: Robotics Labs — Core Schemas & TypeScript Interfaces
 *
 * Reuses Features 1–5 by ID (Knowledge Foundation, Industry Map, Parts Explorer,
 * Product Teardowns, Learning Paths). Pure domain types, independent of UI components.
 *
 * Static catalogue (labs, experiments, parameters, calculations, troubleshooting exercises,
 * assessment profiles) is kept strictly separate from learner runtime records
 * (executions, observations, assessments, progress).
 */

import type { SourceReference, MachineId } from '../../knowledge/schemas/types';
import type { CompetencyLevelCode } from '../../learning-paths/schemas/types';

export type { SourceReference, MachineId };

/* ------------------------------------------------------------------ */
/* Evidence and status                                                 */
/* ------------------------------------------------------------------ */

/**
 * research-verified: the lab/experiment is named as a lab, simulation, practical task or
 *   project in the Sector Research (§9.2, §14, §15, §21) or NAV_VALIDATION.
 * proposed: requested by platform requirements and grounded in verified component/failure
 *   knowledge, but not itself named as a lab or task in the research.
 */
export type LabVerificationStatus = 'research-verified' | 'proposed';

/** Implementation status of the surrounding layers (this feature delivers the backend only). */
export interface LabImplementationStatus {
    backend: 'implemented';
    route: 'placeholder-page' | 'no-route';
    routePath?: string;
    ui: 'not-started';
    simulation: 'not-started' | 'requires-server-decision';
    phase: 1 | 2 | 3 | null;
}

/* ------------------------------------------------------------------ */
/* Module 1: Lab Catalogue                                             */
/* ------------------------------------------------------------------ */

export type LabCategory =
    | 'robotics-fundamentals'
    | 'industrial-robot'
    | 'robotic-manipulator'
    | 'industrial-automation'
    | 'sensors-actuators'
    | 'servo-motion-control'
    | 'end-effector-gripper'
    | 'machine-vision'
    | 'mobile-robotics'
    | 'autonomous-navigation'
    | 'physical-ai'
    | 'machine-safety';

export interface LabEquipmentItem {
    name: string;
    kind: 'tool' | 'instrument' | 'software' | 'ppe' | 'fixture';
    /** True when the item exists only inside the simulation (hardware-free learning, §19). */
    simulated: boolean;
}

export interface LabDefinition {
    id: string;
    name: string;
    description: string;
    category: LabCategory;
    industryIds: string[];
    domainIds: string[];
    machineIds: MachineId[];
    componentIds: string[];
    targetLearner: string;
    targetLevel: CompetencyLevelCode;
    prerequisiteModuleIds: string[];
    learningObjectives: string[];
    requiredEquipment: LabEquipmentItem[];
    safetyRequirements: string[];
    estimatedCompletionMinutes: number;
    difficultyLevel: CompetencyLevelCode;
    relatedLearningPathIds: string[];
    verificationStatus: LabVerificationStatus;
    verificationNote: string;
    implementationStatus: LabImplementationStatus;
    sources: SourceReference[];
}

/** Lab record with experiment IDs derived from the experiment catalogue (no drift). */
export interface LabRecord extends LabDefinition {
    experimentIds: string[];
}

/* ------------------------------------------------------------------ */
/* Module 5: Engineering Parameters & Calculations                     */
/* ------------------------------------------------------------------ */

export type ParameterDataType = 'number' | 'integer' | 'boolean' | 'enum';
export type ParameterClassification = 'input' | 'output' | 'input-output';

/**
 * Where a parameter's default value comes from.
 * physical-constant: universal constant (e.g. g = 9.80665 m/s²).
 * practice-simulation: invented teaching value, must be labelled "Practice simulation".
 * configurable: no default; must be supplied from a verified, model-specific datasheet.
 */
export type ParameterValueBasis = 'physical-constant' | 'practice-simulation' | 'configurable';

export interface ParameterValidationRules {
    required?: boolean;
    integer?: boolean;
    /** Value must be strictly greater than min (min itself is invalid). */
    exclusiveMin?: boolean;
    enumValues?: string[];
}

export interface EngineeringParameterDefinition {
    id: string;
    name: string;
    symbol: string;
    unit: string;
    dataType: ParameterDataType;
    /** Physical-validity bounds, not manufacturer limits. */
    min?: number;
    max?: number;
    defaultValue?: number | boolean | string;
    valueBasis: ParameterValueBasis;
    validation: ParameterValidationRules;
    classification: ParameterClassification;
    relatedComponentIds: string[];
    /** Link to the Feature 3 operating parameter, where one exists. */
    partsExplorerParameterId?: string;
    description: string;
}

export type ParameterValue = number | boolean | string;
export type ParameterValueMap = Record<string, ParameterValue>;

/** Deterministic formula implementations available to calculations (engineering/formulas.ts). */
export type FormulaKey =
    | 'rpm-to-rad-per-s'
    | 'mechanical-power'
    | 'gear-output-speed'
    | 'gear-output-torque'
    | 'planar-2r-fk-x'
    | 'planar-2r-fk-y'
    | 'sum'
    | 'difference'
    | 'static-gravity-torque'
    | 'percent-overshoot'
    | 'euclidean-3d'
    | 'percent-reduction'
    | 'relative-change-percent'
    | 'travel-time'
    | 'oee-percent'
    | 'ratio-percent'
    | 'precision-percent'
    | 'recall-percent'
    | 'safety-distance'
    | 'screw-linear-velocity'
    | 'tangential-velocity'
    | 'wheel-odometry-distance'
    | 'encoder-counts-per-rev'
    | 'counts-to-angle-deg'
    | 'angular-resolution-deg'
    | 'vacuum-hold-force'
    | 'required-lift-force'
    | 'pneumatic-cylinder-force'
    | 'friction-grip-required-force';

export interface CalculationDefinition {
    id: string;
    name: string;
    formulaKey: FormulaKey;
    formula: string;
    description: string;
    /** Ordered argument list: each argument is an engineering parameter ID. */
    inputParameterIds: string[];
    outputParameterId: string;
    /** Assumptions the learner must understand (e.g. rigid link, no friction). */
    assumptions: string[];
    sources: SourceReference[];
}

export interface CalculationResult {
    calculationId: string;
    outputParameterId: string;
    value: number;
    unit: string;
    inputs: Record<string, number>;
}

/* ------------------------------------------------------------------ */
/* Module 2: Experiment Management                                     */
/* ------------------------------------------------------------------ */

export type ExperimentType =
    | 'component-identification'
    | 'component-working-principle'
    | 'assembly-disassembly'
    | 'motion-kinematics'
    | 'sensor-measurement'
    | 'actuator-control'
    | 'robot-programming'
    | 'industrial-automation-logic'
    | 'fault-diagnosis'
    | 'calibration-maintenance'
    | 'performance-optimisation'
    | 'system-integration';

export interface ProcedureStep {
    id: string;
    order: number;
    instruction: string;
    safetyCritical: boolean;
    /** Hold point: learner must confirm before the next step (procedure-safety pattern). */
    holdPoint?: boolean;
}

export interface SafetyCheck {
    id: string;
    description: string;
}

export interface ExperimentParameterUse {
    parameterId: string;
    required: boolean;
    /** Experiment-specific narrower bounds; must lie inside the parameter definition bounds. */
    min?: number;
    max?: number;
    /** Practice-simulation default for this experiment (labelled as such). */
    practiceValue?: number;
}

export interface ExperimentCalculationUse {
    calculationId: string;
    /** Relative tolerance used when comparing measured or learner values to the engine result. */
    tolerancePercent: number;
}

export type AcceptanceOperator = '<=' | '>=' | '<' | '>' | 'between';

export interface AcceptanceCriterion {
    id: string;
    description: string;
    parameterId: string;
    operator: AcceptanceOperator;
    value: number;
    upperValue?: number;
    /** Which value is checked: engine-calculated, learner-measured output, or a learner-entered input reading. */
    source: 'calculated' | 'measured' | 'input';
}

export interface ExpectedObservation {
    id: string;
    prompt: string;
    required: boolean;
    /** Deterministic quality check: the observation should mention these concepts. */
    expectedKeywords: string[];
    minLength: number;
}

export interface IdentificationTarget {
    entityKind: 'component' | 'internal-part';
    entityId: string;
    /** Optional targets reflect model-specific construction (e.g. brake only on braked variants). */
    optional: boolean;
    variabilityNote?: string;
}

export interface SequenceTask {
    description: string;
    /** Correct order of entity or step IDs (e.g. disassembly order). */
    expectedOrder: string[];
}

export type AssessmentCriterionKey =
    | 'prerequisite-completion'
    | 'component-identification'
    | 'procedure-correctness'
    | 'parameter-accuracy'
    | 'measurement-accuracy'
    | 'observation-quality'
    | 'fault-identification'
    | 'troubleshooting-approach'
    | 'final-result'
    | 'safety-compliance';

export interface ExperimentCompetencyLink {
    /** Feature 2 career skill ID. */
    careerSkillId: string;
    /** Criteria whose scores are evidence for this skill. */
    criteria: AssessmentCriterionKey[];
}

export interface ExperimentPrerequisites {
    /** Feature 5 learning modules the learner must have completed. */
    learningModuleIds: string[];
    /** Other experiments the learner must have COMPLETED (passed). */
    experimentIds: string[];
}

export interface ExperimentLearningLinks {
    /** Feature 5 modules this experiment practises. */
    learningModuleIds: string[];
    /** Feature 5 activities that a passed experiment fulfils. */
    fulfilsActivityIds: string[];
    /** Feature 5 assessment mappings this experiment provides evidence for. */
    evidenceForAssessmentIds: string[];
}

export interface ExperimentRecord {
    id: string;
    title: string;
    labId: string;
    experimentType: ExperimentType;
    objective: string;
    problemStatement: string;
    engineeringBackground: string;
    componentIds: string[];
    internalPartIds: string[];
    machineIds: MachineId[];
    requiredTools: string[];
    prerequisites: ExperimentPrerequisites;
    procedure: ProcedureStep[];
    safetyChecks: SafetyCheck[];
    safetyInstructions: string[];
    expectedObservations: ExpectedObservation[];
    inputParameters: ExperimentParameterUse[];
    outputParameters: ExperimentParameterUse[];
    calculations: ExperimentCalculationUse[];
    /** Output parameters the learner must measure (simulation or bench reading). */
    measuredParameterIds: string[];
    identificationTargets: IdentificationTarget[];
    sequenceTask?: SequenceTask;
    troubleshootingExerciseId?: string;
    failureIds: string[];
    componentFailureIds: string[];
    expectedResults: string[];
    acceptanceCriteria: AcceptanceCriterion[];
    learningOutcomes: string[];
    assessmentProfileId: string;
    competencies: ExperimentCompetencyLink[];
    learning: ExperimentLearningLinks;
    estimatedDurationMinutes: number;
    difficultyLevel: CompetencyLevelCode;
    verificationStatus: LabVerificationStatus;
    verificationNote: string;
    /** True when any value in this experiment is an invented teaching number. */
    usesPracticeSimulationValues: boolean;
    sources: SourceReference[];
}

/* ------------------------------------------------------------------ */
/* Module 7: Fault Diagnosis & Troubleshooting Exercises               */
/* ------------------------------------------------------------------ */

/**
 * confirmed-knowledge: symptoms/causes/actions come from Feature 1/3/4 failure records.
 * proposed-educational-scenario: a teaching scenario not present in the verified failure base.
 */
export type TroubleshootingEvidence = 'confirmed-knowledge' | 'proposed-educational-scenario';

export interface CandidateCause {
    id: string;
    description: string;
    isRootCause: boolean;
}

export interface DiagnosticStep {
    id: string;
    order: number;
    description: string;
    relevantParameterIds: string[];
    /** Steps that are expected before any corrective action (scored for approach). */
    essential: boolean;
}

export interface TroubleshootingExercise {
    id: string;
    title: string;
    faultDescription: string;
    machineIds: MachineId[];
    componentIds: string[];
    observableSymptoms: string[];
    candidateCauses: CandidateCause[];
    diagnosticSteps: DiagnosticStep[];
    relevantParameterIds: string[];
    expectedCorrectiveActions: string[];
    /** Parts a learner might swap; swapping any not in `justifiedPartReplacements` is penalised (§14). */
    replaceableParts: string[];
    justifiedPartReplacements: string[];
    verificationProcedure: string;
    safetyConsiderations: string[];
    /** Static, deterministic hints (hint budget pattern, research §18.1). */
    hints: string[];
    evidence: TroubleshootingEvidence;
    knowledgeLinks: {
        failureIds: string[];
        componentFailureIds: string[];
        machineFailureMappingIds: string[];
    };
    sources: SourceReference[];
}

/* ------------------------------------------------------------------ */
/* Module 8: Experiment Assessment                                     */
/* ------------------------------------------------------------------ */

export interface AssessmentProfile {
    id: string;
    name: string;
    description: string;
    /** Weights 0–100. A weight of 0 means the criterion is not assessed. */
    weights: Record<AssessmentCriterionKey, number>;
    passThresholdPercent: number;
    /** When true, any safety non-compliance fails the attempt regardless of score (§13, E6). */
    safetyGate: boolean;
    /** Graded tolerance: values between tol and (tol x multiplier) earn partial credit. */
    partialCreditToleranceMultiplier: number;
    /** Score per hint used, subtracted from troubleshooting approach (0–1). */
    hintPenalty: number;
    /** Score per unjustified part replacement, subtracted from troubleshooting approach (0–1). */
    unnecessaryReplacementPenalty: number;
    sources: SourceReference[];
}

export interface CriterionScore {
    criterion: AssessmentCriterionKey;
    weight: number;
    /** 0–1 raw score. */
    score: number;
    weightedPoints: number;
    details: string[];
}

export interface ExperimentAssessmentResult {
    executionId: string;
    experimentId: string;
    profileId: string;
    criterionScores: CriterionScore[];
    totalPercent: number;
    passThresholdPercent: number;
    safetyGateTriggered: boolean;
    passed: boolean;
    evaluatedAt: string;
    evaluatedBy: string;
    /** Competency evidence derived from criterion scores. */
    competencyEvidence: CompetencyEvidence[];
    /** Honesty label carried by every result (§19, R5). */
    disclaimer: string;
}

export interface CompetencyEvidence {
    careerSkillId: string;
    scorePercent: number;
    demonstrated: boolean;
    targetLevel: CompetencyLevelCode;
}

/* ------------------------------------------------------------------ */
/* Module 3: Practical Experiment Workflow                             */
/* ------------------------------------------------------------------ */

export type ExperimentExecutionState =
    | 'NOT_STARTED'
    | 'PREREQUISITES_PENDING'
    | 'READY'
    | 'IN_PROGRESS'
    | 'PAUSED'
    | 'SUBMITTED'
    | 'UNDER_EVALUATION'
    | 'COMPLETED'
    | 'FAILED';

export type WorkflowStageId =
    | 'experiment-selection'
    | 'prerequisite-verification'
    | 'experiment-preparation'
    | 'equipment-identification'
    | 'safety-verification'
    | 'procedure-execution'
    | 'parameter-input'
    | 'observation-recording'
    | 'result-calculation'
    | 'result-comparison'
    | 'fault-identification'
    | 'experiment-completion'
    | 'report-preparation';

export interface WorkflowStageDefinition {
    id: WorkflowStageId;
    order: number;
    name: string;
    description: string;
    /** Whether this stage applies to the given experiment. */
    applicable: boolean;
    /** States in which the stage's actions are accepted. */
    allowedStates: ExperimentExecutionState[];
}

export interface ExperimentWorkflow {
    experimentId: string;
    states: ExperimentExecutionState[];
    transitions: StateTransitionRule[];
    stages: WorkflowStageDefinition[];
    submissionRequirements: string[];
}

export type TransitionTrigger =
    | 'start'
    | 'prerequisites-met'
    | 'prerequisites-missing'
    | 'begin'
    | 'pause'
    | 'resume'
    | 'submit'
    | 'begin-evaluation'
    | 'pass'
    | 'fail'
    | 'abandon';

export interface StateTransitionRule {
    from: ExperimentExecutionState;
    to: ExperimentExecutionState;
    trigger: TransitionTrigger;
    description: string;
}

/* ------------------------------------------------------------------ */
/* Module 6: Observation & Result Recording (runtime, per learner)     */
/* ------------------------------------------------------------------ */

export interface StateHistoryEntry {
    from: ExperimentExecutionState;
    to: ExperimentExecutionState;
    trigger: TransitionTrigger;
    at: string;
    actorId: string;
    reason?: string;
}

export interface IdentificationAnswer {
    entityKind: 'component' | 'internal-part';
    entityId: string;
    at: string;
}

export interface ProcedureLogEntry {
    stepId: string;
    at: string;
    sequence: number;
}

export interface ObservationRecord {
    id: string;
    executionId: string;
    expectedObservationId?: string;
    text: string;
    values?: Record<string, number>;
    recordedAt: string;
    recordedBy: string;
}

export interface FaultDiagnosisSubmission {
    selectedCauseId: string;
    diagnosticStepIds: string[];
    partsReplaced: string[];
    correctiveActionSummary: string;
    hintsUsed: number;
}

export interface EvidenceReference {
    id: string;
    kind: 'image' | 'file' | 'log' | 'trend' | 'report';
    description: string;
    /** Storage is platform-owned; only a reference is kept here. */
    uri?: string;
    addedAt: string;
}

export interface ResultComparison {
    parameterId: string;
    unit: string;
    expected: number;
    actual: number;
    actualSource: 'measured' | 'learner-calculated';
    absoluteDifference: number;
    relativeDifferencePercent: number;
    tolerancePercent: number;
    withinTolerance: boolean;
}

export interface ExecutionMessage {
    code: string;
    message: string;
    at: string;
}

export interface ExperimentExecutionRecord {
    id: string;
    learnerId: string;
    experimentId: string;
    labId: string;
    attemptNumber: number;
    status: ExperimentExecutionState;
    /** Optimistic-concurrency version, incremented on every write. */
    version: number;
    stateHistory: StateHistoryEntry[];
    prerequisitesSatisfiedAtStart: boolean;
    completedStages: WorkflowStageId[];
    identificationAnswers: IdentificationAnswer[];
    sequenceAnswer?: string[];
    safetyChecksConfirmed: { checkId: string; at: string }[];
    procedureLog: ProcedureLogEntry[];
    inputValues: ParameterValueMap;
    measuredValues: Record<string, number>;
    learnerCalculatedValues: Record<string, number>;
    calculatedValues: Record<string, number>;
    calculationResults: CalculationResult[];
    observations: ObservationRecord[];
    faultDiagnosis?: FaultDiagnosisSubmission;
    resultComparisons: ResultComparison[];
    errors: ExecutionMessage[];
    warnings: ExecutionMessage[];
    safetyViolations: ExecutionMessage[];
    evidence: EvidenceReference[];
    createdAt: string;
    startedAt?: string;
    submittedAt?: string;
    completedAt?: string;
    lastUpdatedAt: string;
    /** Seconds spent IN_PROGRESS (paused time excluded). */
    activeDurationSeconds: number;
    /** Timestamp of the last transition into IN_PROGRESS (used for duration accounting). */
    activeSince?: string;
    assessment?: ExperimentAssessmentResult;
}

/* ------------------------------------------------------------------ */
/* Module 9: Learner Progress & Lab History                            */
/* ------------------------------------------------------------------ */

export interface LabAccessRecord {
    learnerId: string;
    labId: string;
    accessedAt: string;
}

export interface ExperimentProgressSummary {
    experimentId: string;
    labId: string;
    attempts: number;
    completed: boolean;
    latestStatus: ExperimentExecutionState;
    bestScorePercent: number | null;
    latestScorePercent: number | null;
    totalActiveSeconds: number;
    firstAttemptAt: string;
    lastAttemptAt: string;
}

export interface CompetencyGap {
    careerSkillId: string;
    experimentId: string;
    criteria: AssessmentCriterionKey[];
    latestScorePercent: number;
    reason: string;
}

export interface PendingPrerequisite {
    experimentId: string;
    missingModuleIds: string[];
    missingExperimentIds: string[];
}

export interface LearnerLabProgress {
    learnerId: string;
    labsAccessed: { labId: string; firstAccessedAt: string; lastAccessedAt: string; accessCount: number }[];
    experiments: ExperimentProgressSummary[];
    experimentsAttempted: number;
    experimentsCompleted: number;
    totalAttempts: number;
    totalActiveSeconds: number;
    skillsPractised: string[];
    skillsDemonstrated: string[];
    competencyGaps: CompetencyGap[];
    pendingPrerequisites: PendingPrerequisite[];
    completionHistory: { executionId: string; experimentId: string; status: 'COMPLETED' | 'FAILED'; scorePercent: number | null; at: string }[];
}

export interface PrerequisiteVerification {
    experimentId: string;
    learnerId: string;
    satisfied: boolean;
    missingModuleIds: string[];
    missingExperimentIds: string[];
    reason: string;
}

export interface ExperimentRecommendation {
    experiment: ExperimentRecord;
    score: number;
    reasons: string[];
}

/* ------------------------------------------------------------------ */
/* Service context, access control and errors                          */
/* ------------------------------------------------------------------ */

export type ActorRole = 'learner' | 'instructor' | 'system';

export interface ActorContext {
    actorId: string;
    role: ActorRole;
}

export type LabServiceErrorCode =
    | 'NOT_FOUND'
    | 'ACCESS_DENIED'
    | 'INVALID_TRANSITION'
    | 'VALIDATION_FAILED'
    | 'SAFETY_NOT_VERIFIED'
    | 'SUBMISSION_INCOMPLETE'
    | 'RECORD_LOCKED'
    | 'CONCURRENT_MODIFICATION'
    | 'ACTIVE_ATTEMPT_EXISTS';

export interface ValidationMessage {
    field: string;
    message: string;
}

/* ------------------------------------------------------------------ */
/* Relationship graph                                                  */
/* ------------------------------------------------------------------ */

export type LabEntityKind =
    | 'industry'
    | 'domain'
    | 'machine'
    | 'subsystem'
    | 'component'
    | 'internal-part'
    | 'lab'
    | 'experiment'
    | 'learning-path'
    | 'learning-module'
    | 'learning-activity'
    | 'assessment-mapping'
    | 'failure'
    | 'component-failure'
    | 'machine-failure-mapping'
    | 'parameter'
    | 'calculation'
    | 'assessment-criterion'
    | 'troubleshooting-exercise'
    | 'career-skill';

export type LabRelationshipType =
    | 'LAB_SERVES_INDUSTRY'
    | 'LAB_IN_DOMAIN'
    | 'LAB_USES_MACHINE'
    | 'LAB_USES_COMPONENT'
    | 'LAB_HAS_EXPERIMENT'
    | 'LAB_SUPPORTS_PATH'
    | 'EXPERIMENT_USES_MACHINE'
    | 'EXPERIMENT_USES_COMPONENT'
    | 'EXPERIMENT_USES_INTERNAL_PART'
    | 'EXPERIMENT_COVERS_FAILURE'
    | 'EXPERIMENT_COVERS_COMPONENT_FAILURE'
    | 'EXPERIMENT_USES_PARAMETER'
    | 'EXPERIMENT_USES_CALCULATION'
    | 'EXPERIMENT_ASSESSED_BY'
    | 'EXPERIMENT_PRACTISES_MODULE'
    | 'EXPERIMENT_FULFILS_ACTIVITY'
    | 'EXPERIMENT_EVIDENCES_ASSESSMENT'
    | 'EXPERIMENT_HAS_TROUBLESHOOTING'
    | 'EXPERIMENT_REQUIRES_EXPERIMENT'
    | 'EXPERIMENT_REQUIRES_MODULE'
    | 'EXPERIMENT_DEVELOPS_SKILL'
    | 'TROUBLESHOOTING_LINKS_FAILURE'
    | 'TROUBLESHOOTING_LINKS_MACHINE_FAILURE';

export interface LabRelationshipEdge {
    id: string;
    type: LabRelationshipType;
    fromKind: LabEntityKind;
    fromId: string;
    toKind: LabEntityKind;
    toId: string;
}

/* ------------------------------------------------------------------ */
/* Dataset & validation                                                */
/* ------------------------------------------------------------------ */

export interface RoboticsLabsDataset {
    labs: LabRecord[];
    experiments: ExperimentRecord[];
    parameters: EngineeringParameterDefinition[];
    calculations: CalculationDefinition[];
    troubleshootingExercises: TroubleshootingExercise[];
    assessmentProfiles: AssessmentProfile[];
}

export interface LabsValidationIssue {
    severity: 'error' | 'warning';
    code: string;
    entityType?: string;
    entityId?: string;
    message: string;
}

export interface LabsValidationReport {
    valid: boolean;
    totals: {
        labs: number;
        researchVerifiedLabs: number;
        proposedLabs: number;
        experiments: number;
        researchVerifiedExperiments: number;
        proposedExperiments: number;
        parameters: number;
        calculations: number;
        troubleshootingExercises: number;
        confirmedTroubleshootingExercises: number;
        proposedTroubleshootingExercises: number;
        assessmentProfiles: number;
        relationships: number;
    };
    missingReferences: LabsValidationIssue[];
    duplicateIds: LabsValidationIssue[];
    orphans: LabsValidationIssue[];
    errors: LabsValidationIssue[];
    warnings: LabsValidationIssue[];
}

/* ------------------------------------------------------------------ */
/* Section 6: AI integration contracts (grounding only)                */
/* ------------------------------------------------------------------ */

export type AIAssistPurpose =
    | 'explain-concept'
    | 'contextual-hint'
    | 'explain-observation'
    | 'troubleshooting-guidance'
    | 'summarise-results';

export interface GroundedFact {
    text: string;
    origin: string;
    evidence: 'verified' | 'inferred' | 'practice-simulation' | 'learner-recorded' | 'deterministic-calculation';
}

export interface GroundedAIContext {
    purpose: AIAssistPurpose;
    experimentId: string;
    executionId?: string;
    facts: GroundedFact[];
    /** Numbers the AI is allowed to quote (deterministic results and recorded values only). */
    allowedNumbers: number[];
    uncertaintyNotes: string[];
    prohibitedActions: string[];
    instructions: string;
}

export interface AIOutputCheck {
    acceptable: boolean;
    unsupportedNumbers: number[];
    prohibitedClaims: string[];
}

/** Port implemented by the platform AI tutor (lead-owned). Not implemented in this feature. */
export interface LabAIAssistantPort {
    explain(context: GroundedAIContext, learnerQuestion: string): Promise<string>;
}
