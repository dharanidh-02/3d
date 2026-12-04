/**
 * Feature 2: Industry Map — Core Schemas & TypeScript Interfaces
 *
 * Reuses Feature 1 (Robotics Knowledge Foundation) entities by ID without duplicating them.
 * Pure domain types, independent of UI components.
 */

import type {
    SourceReference,
    MachineId,
    IndustryRecord,
    DomainRecord,
    ClassificationRecord,
    MachineRecord,
    SubsystemRecord,
    ComponentRecord,
    FailureRecord,
} from '../../knowledge/schemas/types';

export type CompetencyLevel =
    | 'Aware'
    | 'Guided'
    | 'Independent'
    | 'Proficient'
    | 'Job-ready';

/** Module 4 & 5: Industrial System Layer */
export interface SystemRecord {
    id: string;
    name: string;
    description: string;
    purpose: string;
    industryIds: string[];
    domainIds: string[];
    classificationIds: string[];
    /** Module 5 breakdown */
    primaryMachineIds: MachineId[];
    supportingMachineIds: MachineId[];
    automationEquipmentIds: string[];
    sensorIds: string[];
    controlEquipmentIds: string[];
    safetyEquipmentIds: string[];
    /** Aggregated machine & subsystem links */
    machineIds: MachineId[];
    subsystemIds: string[];
    componentIds: string[];
    operatingProcess: string;
    inputs: string[];
    outputs: string[];
    workflowIds: string[];
    safetyConsiderations: string[];
    roleIds: string[];
    sources: SourceReference[];
}

/** Module 6: Lifecycle Stages (15 stages) */
export interface LifecycleStageRecord {
    id: string;
    order: number;
    name: string;
    lifecycleTrack: 'oem-product' | 'cell-application' | 'shared';
    description: string;
    keyOutputs: string[];
    responsibleRoleIds: string[];
    sources: SourceReference[];
}

/** Module 6: System-Specific Engineering Workflows */
export interface IndustryWorkflowRecord {
    id: string;
    name: string;
    description: string;
    lifecycleStageIds: string[];
    industryIds: string[];
    systemIds: string[];
    machineIds: MachineId[];
    requiredComponentIds: string[];
    sequenceOfActivities: string[];
    inputs: string[];
    expectedOutputs: string[];
    responsibleRoleIds: string[];
    toolsAndTechnologies: string[];
    safetyConsiderations: string[];
    relatedFailureIds: string[];
    assessmentOpportunities: string[];
    sources: SourceReference[];
}

/** Module 7: Industry Map Role Extension (references Feature 1 RoleRecord by id) */
export interface IndustryRoleProfile {
    id: string;
    name: string;
    description: string;
    responsibilities: string[];
    industryIds: string[];
    systemIds: string[];
    machineIds: MachineId[];
    workflowIds: string[];
    technicalKnowledge: string[];
    toolsAndTechnologies: string[];
    requiredCompetencies: CompetencyLevel[];
    careerSkillIds: string[];
    sources: SourceReference[];
}

/** Module 8: Career Skill Mapping */
export type SkillCategory =
    | 'robot-engineering'
    | 'automation-and-plc'
    | 'motion-and-control'
    | 'sensing-and-perception'
    | 'safety-and-compliance'
    | 'maintenance-and-diagnostics'
    | 'mobile-and-ai'
    | 'manufacturing-operations';

export interface CareerSkillRecord {
    id: string;
    name: string;
    description: string;
    category: SkillCategory;
    roleIds: string[];
    workflowIds: string[];
    requiredKnowledge: string[];
    relatedMachineIds: MachineId[];
    relatedComponentIds: string[];
    competencyLevel: CompetencyLevel;
    assessmentCriteria: string[];
    sources: SourceReference[];
}

/** Supporting Simulation & Assessment Nodes for the 13-Step Mapping */
export interface SimulationScenarioRef {
    id: string;
    name: string;
    simulationTier: string;
    failureId: string;
    description: string;
}

export interface AssessmentRef {
    id: string;
    name: string;
    scenarioId: string;
    criteria: string;
    careerSkillId: string;
}

/** Section 5: Thirteen-Step Industry Mapping Model */
export interface ThirteenStepMapping {
    id: string;
    industryId: string;
    classificationId: string;
    systemId: string;
    machineId: MachineId;
    componentId: string;
    operation: string;
    roleId: string;
    workflowId: string;
    failureId: string;
    simulationScenarioId: string;
    simulationDescription: string;
    threeDInteraction: string;
    assessmentId: string;
    assessmentCriteria: string;
    careerSkillId: string;
    sources: SourceReference[];
}

/** Section 6: Industry Map Relationship Edge */
export type IndustryMapEntityKind =
    | 'industry'
    | 'domain'
    | 'classification'
    | 'system'
    | 'machine'
    | 'subsystem'
    | 'component'
    | 'workflow'
    | 'role'
    | 'skill'
    | 'failure'
    | 'scenario'
    | 'assessment';

export type IndustryMapRelationshipType =
    | 'INDUSTRY_DOMAIN'
    | 'DOMAIN_CLASSIFICATION'
    | 'INDUSTRY_SYSTEM'
    | 'SYSTEM_MACHINE'
    | 'MACHINE_SUBSYSTEM'
    | 'SUBSYSTEM_COMPONENT'
    | 'SYSTEM_WORKFLOW'
    | 'WORKFLOW_ROLE'
    | 'ROLE_SKILL'
    | 'MACHINE_FAILURE'
    | 'FAILURE_SCENARIO'
    | 'SCENARIO_ASSESSMENT';

export interface IndustryMapEdge {
    id: string;
    type: IndustryMapRelationshipType;
    fromKind: IndustryMapEntityKind;
    fromId: string;
    toKind: IndustryMapEntityKind;
    toId: string;
}

/** Dataset container */
export interface IndustryMapDataset {
    systems: SystemRecord[];
    lifecycleStages: LifecycleStageRecord[];
    workflows: IndustryWorkflowRecord[];
    roles: IndustryRoleProfile[];
    skills: CareerSkillRecord[];
    simulations: SimulationScenarioRef[];
    assessments: AssessmentRef[];
    mappings: ThirteenStepMapping[];
}

/** Query & Retrieval Return Types */
export interface IndustryOverview {
    industry: IndustryRecord;
    domains: DomainRecord[];
    classifications: ClassificationRecord[];
    systems: SystemRecord[];
    machines: MachineRecord[];
    components: ComponentRecord[];
    workflows: IndustryWorkflowRecord[];
    roles: IndustryRoleProfile[];
    skills: CareerSkillRecord[];
}

export interface CompleteIndustryPath {
    industry: IndustryRecord;
    domains: DomainRecord[];
    classifications: ClassificationRecord[];
    systems: SystemRecord[];
    machines: MachineRecord[];
    subsystems: SubsystemRecord[];
    components: ComponentRecord[];
    workflows: IndustryWorkflowRecord[];
    roles: IndustryRoleProfile[];
    skills: CareerSkillRecord[];
    thirteenStepMappings: ThirteenStepMapping[];
}

export interface SystemEngineeringPath {
    system: SystemRecord;
    industries: IndustryRecord[];
    domains: DomainRecord[];
    classifications: ClassificationRecord[];
    primaryMachines: MachineRecord[];
    supportingMachines: MachineRecord[];
    subsystems: SubsystemRecord[];
    components: ComponentRecord[];
    workflows: IndustryWorkflowRecord[];
    roles: IndustryRoleProfile[];
    skills: CareerSkillRecord[];
    failures: FailureRecord[];
}

export interface IndustryMapSearchResult {
    kind: IndustryMapEntityKind;
    id: string;
    name: string;
    description: string;
    matchedFields: string[];
    score: number;
}

/** Section 10: Validation Report */
export interface IndustryMapValidationIssue {
    severity: 'error' | 'warning';
    code: string;
    entityKind?: IndustryMapEntityKind | 'mapping' | 'relationship';
    entityId?: string;
    message: string;
}

export interface IndustryMapValidationReport {
    valid: boolean;
    totals: {
        industriesMapped: number;
        domainsConnected: number;
        classificationsConnected: number;
        systems: number;
        machinesLinked: number;
        lifecycleStages: number;
        workflows: number;
        roles: number;
        skills: number;
        relationshipEdges: number;
        completeMappingPaths: number;
        incompleteMappingPaths: number;
    };
    duplicateRecords: IndustryMapValidationIssue[];
    invalidReferences: IndustryMapValidationIssue[];
    errors: IndustryMapValidationIssue[];
    warnings: IndustryMapValidationIssue[];
}
