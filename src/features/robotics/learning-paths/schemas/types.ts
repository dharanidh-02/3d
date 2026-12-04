/**
 * Feature 5: Learning Paths — Core Schemas & TypeScript Interfaces
 *
 * Reuses Features 1–4 (Knowledge Foundation, Industry Map, Parts Explorer, Product Teardowns).
 * Pure domain types, independent of UI components.
 */

import type { SourceReference, MachineId } from '../../knowledge/schemas/types';

/** Section 6: Learner Competency Levels (L0–L5), kept distinct from Simulation Engine Tiers (T0–T4) */
export type CompetencyLevelCode = 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5';

export interface CompetencyLevelDefinition {
    code: CompetencyLevelCode;
    name: 'Aware' | 'Explorer' | 'Operator' | 'Practitioner' | 'Job-ready' | 'Advanced';
    description: string;
    measurableCriteria: string;
}

export type LearningPathCategory =
    | 'robotics-fundamentals'
    | 'industrial-robotics'
    | 'industrial-automation'
    | 'mobile-robotics'
    | 'physical-ai';

/** Section 5: Learning Path */
export interface LearningPathRecord {
    id: string;
    title: string;
    description: string;
    category: LearningPathCategory;
    targetLearner: string;
    difficultyLevel: CompetencyLevelCode;
    estimatedDurationHours: number;
    industryIds: string[];
    domainIds: string[];
    roleIds: string[];
    prerequisitePathIds: string[];
    moduleIds: string[];
    learningObjectives: string[];
    requiredActivityIds: string[];
    assessmentIds: string[];
    expectedCompetencies: CompetencyLevelCode[];
    completionCriteria: string[];
    sources: SourceReference[];
}

/** Section 7: Learning Module */
export interface LearningModuleRecord {
    id: string;
    pathId: string;
    title: string;
    description: string;
    learningObjectives: string[];
    topicIds: string[];
    prerequisiteModuleIds: string[];
    optionalPrerequisiteModuleIds?: string[];
    alternativePrerequisiteGroups?: string[][];
    requiredKnowledgeEntities: {
        machineIds: MachineId[];
        subsystemIds: string[];
        componentIds: string[];
    };
    relatedMachineIds: MachineId[];
    relatedComponentIds: string[];
    relatedWorkingPrinciples: string[];
    activityIds: string[];
    assessmentIds: string[];
    difficultyLevel: CompetencyLevelCode;
    estimatedDurationMinutes: number;
    completionConditions: {
        requiredTopicIds: string[];
        requiredActivityIds: string[];
        requiredAssessmentIds: string[];
    };
    sources: SourceReference[];
}

/** Section 8: Learning Topic mapped to Features 1–4 */
export interface LearningTopicRecord {
    id: string;
    moduleId: string;
    title: string;
    description: string;
    isOptional?: boolean;
    domainId: string;
    machineIds: MachineId[];
    subsystemIds: string[];
    componentIds: string[];
    internalPartIds: string[];
    workingPrinciple: string;
    operatingParameterIds: string[];
    failureIds: string[];
    activityIds: string[];
    careerSkillIds: string[];
    prerequisiteTopicIds: string[];
    sources: SourceReference[];
}

/** Section 10: Learning Activities */
export type LearningActivityType =
    | 'read-and-understand'
    | 'component-identification'
    | 'machine-exploration'
    | 'working-principle-analysis'
    | 'signal-tracing'
    | 'parameter-interpretation'
    | 'system-relationship-mapping'
    | 'fault-identification'
    | 'troubleshooting-exercise'
    | 'engineering-scenario'
    | 'design-exercise'
    | 'programming-exercise'
    | 'simulation-exercise'
    | 'reflection-and-explanation';

export interface LearningActivityRecord {
    id: string;
    title: string;
    description: string;
    activityType: LearningActivityType;
    learningObjectives: string[];
    topicId: string;
    machineId?: MachineId;
    componentId?: string;
    requiredPrerequisites: string[];
    instructions: string[];
    expectedOutcome: string;
    difficulty: CompetencyLevelCode;
    estimatedMinutes: number;
    assessmentCriteria: string[];
}

/** Section 11: Assessment Mapping */
export type AssessmentType =
    | 'multiple-choice'
    | 'component-identification'
    | 'classification-exercise'
    | 'sequence-ordering'
    | 'knowledge-question'
    | 'engineering-calculation'
    | 'scenario-based'
    | 'fault-diagnosis'
    | 'troubleshooting-task'
    | 'design-task'
    | 'practical-engineering-report';

export interface AssessmentMappingRecord {
    id: string;
    moduleId: string;
    topicId: string;
    competencyLevel: CompetencyLevelCode;
    assessmentType: AssessmentType;
    learningObjectives: string[];
    evaluationCriteria: string[];
    passingRequirements: string;
    evidenceRequirements: string[];
    sources: SourceReference[];
}

/** Section 12: Role-Based Learning Pathway */
export interface RoleLearningPathway {
    roleId: string;
    roleDescription: string;
    requiredKnowledgeAreas: string[];
    recommendedPathIds: string[];
    requiredModuleIds: string[];
    requiredComponentIds: string[];
    relevantMachineIds: MachineId[];
    workflowIds: string[];
    technicalSkills: string[];
    expectedCompetencyLevel: CompetencyLevelCode;
    assessmentIds: string[];
    completionCriteria: string[];
    honestDisclaimer: string;
    sources: SourceReference[];
}

/** Section 13: Learner Progress Foundation (separate from static definitions) */
export type LearningStatus =
    | 'Not Started'
    | 'In Progress'
    | 'Completed'
    | 'Paused'
    | 'Needs Review';

export interface AssessmentResultRecord {
    assessmentId: string;
    passed: boolean;
    scorePercent: number;
    completedAt: string;
}

export interface LearnerProgressRecord {
    learnerId: string;
    pathId: string;
    enrolmentDate: string;
    currentModuleId: string | null;
    completedModuleIds: string[];
    completedTopicIds: string[];
    completedActivityIds: string[];
    assessmentResults: AssessmentResultRecord[];
    competencyLevel: CompetencyLevelCode;
    completionPercentage: number;
    lastActivityDate: string;
    status: LearningStatus;
}

/** Section 9 & 15: Prerequisite & Sequence Engine */
export interface PrerequisiteCheckResult {
    satisfied: boolean;
    missingModuleIds: string[];
    missingAlternativeGroups: string[][];
    satisfiedOptionalModuleIds: string[];
    reason: string;
}

export interface LearningSequenceStep {
    order: number;
    module: LearningModuleRecord;
    status: 'completed' | 'available' | 'locked';
    reason: string;
}

export interface NextModuleRecommendation {
    module: LearningModuleRecord | null;
    reason: string;
    missingPrerequisites: string[];
}

/** Dataset, Search & Validation */
export interface LearningPathsDataset {
    competencyLevels: CompetencyLevelDefinition[];
    paths: LearningPathRecord[];
    modules: LearningModuleRecord[];
    topics: LearningTopicRecord[];
    activities: LearningActivityRecord[];
    assessments: AssessmentMappingRecord[];
    rolePathways: RoleLearningPathway[];
}

export interface LearningPathSearchResult {
    path: LearningPathRecord;
    matchedFields: string[];
    score: number;
}

export interface LearningValidationIssue {
    severity: 'error' | 'warning';
    code: string;
    entityType?: string;
    entityId?: string;
    message: string;
}

export interface LearningPathsValidationReport {
    valid: boolean;
    totals: {
        learningPaths: number;
        learningModules: number;
        topics: number;
        activities: number;
        assessmentMappings: number;
        rolePathways: number;
        prerequisiteRelationships: number;
        competencyMappings: number;
    };
    circularDependencies: LearningValidationIssue[];
    missingReferences: LearningValidationIssue[];
    duplicateIds: LearningValidationIssue[];
    errors: LearningValidationIssue[];
    warnings: LearningValidationIssue[];
}
