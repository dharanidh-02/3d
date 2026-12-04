/**
 * Robotics Knowledge Foundation — Core Domain Schemas & TypeScript Interfaces
 *
 * Pure domain types independent of UI components.
 * Supports: Industry -> Domain -> Classification -> System/Machine -> Subsystem -> Component -> Knowledge.
 */

export type EvidenceType =
    | 'fact'
    | 'finding'
    | 'interpretation'
    | 'platform'
    | 'assumption'
    | 'validate';

export interface SourceReference {
    documentName: string;
    section?: string;
    page?: number;
    evidenceType?: EvidenceType;
    note?: string;
}

export const UNVERIFIED_DETAIL_NOTE = 'Public information insufficient to verify this detail.' as const;

export type EntityKind =
    | 'industry'
    | 'domain'
    | 'classification'
    | 'machine'
    | 'subsystem'
    | 'component'
    | 'workflow'
    | 'failure'
    | 'role';

/** Module 1: Industry Catalogue */
export interface IndustryRecord {
    id: string;
    name: string;
    isicReference?: string;
    description: string;
    mainApplications: string[];
    relevantDomainIds: string[];
    typicalMachineIds: string[];
    typicalWorkflowIds: string[];
    associatedRoleIds: string[];
    relatedClassificationIds: string[];
    sources: SourceReference[];
}

/** Module 2: Robotics Domain Catalogue */
export interface DomainRecord {
    id: string;
    name: string;
    description: string;
    purpose: string;
    characteristics: string[];
    applications: string[];
    relatedIndustryIds: string[];
    classificationIds: string[];
    associatedMachineIds: string[];
    relevantTechnologies: string[];
    sources: SourceReference[];
}

/** Module 3: Robot Classification Catalogue */
export type ClassificationCategory =
    | 'industrial-manipulator-configurations'
    | 'collaborative-robots'
    | 'mobile-robotics'
    | 'humanoid-and-legged-robotics'
    | 'service-and-specialised-robotics'
    | 'industrial-automation-systems';

export type ClassificationDimension =
    | 'configuration'
    | 'collaboration-mode'
    | 'mobility'
    | 'locomotion'
    | 'application-domain'
    | 'control-architecture';

export interface ClassificationRecord {
    id: string;
    name: string;
    category: ClassificationCategory;
    dimension: ClassificationDimension;
    domainId: string;
    parentId?: string;
    childIds?: string[];
    description: string;
    workingPrinciple: string;
    characteristics: string[];
    typicalApplications: string[];
    advantages: string[];
    limitations: string[];
    relatedMachineIds: string[];
    relatedSubsystemIds: string[];
    relatedComponentIds: string[];
    sources: SourceReference[];
}

/** Module 4: Machine and Equipment Catalogue (M1–M14) */
export type MachineId =
    | 'M1'
    | 'M2'
    | 'M3'
    | 'M4'
    | 'M5'
    | 'M6'
    | 'M7'
    | 'M8'
    | 'M9'
    | 'M10'
    | 'M11'
    | 'M12'
    | 'M13'
    | 'M14';

export interface MachineRecord {
    id: MachineId;
    name: string;
    category: string;
    classificationIds: string[];
    description: string;
    purpose: string;
    workingPrinciple: string;
    industryIds: string[];
    applications: string[];
    processStage: string;
    subsystemIds: string[];
    componentIds: string[];
    inputSignals: string[];
    outputSignals: string[];
    operatingParameters: string[];
    safetyRequirements: string[];
    typicalWorkflowIds: string[];
    commonFailures: string[];
    failureIds: string[];
    maintenanceRequirements: string[];
    relatedRoleIds: string[];
    sources: SourceReference[];
}

/** Module 5: Subsystem Catalogue */
export interface SubsystemRecord {
    id: string;
    name: string;
    description: string;
    purpose: string;
    workingPrinciple: string;
    mainFunctions: string[];
    parentMachineIds: MachineId[];
    componentIds: string[];
    inputInformation: string[];
    outputInformation: string[];
    failureConditions: string[];
    maintenanceConsiderations: string[];
    sources: SourceReference[];
}

/** Module 6: Component Knowledge Catalogue */
export type ComponentFamily =
    | 'manipulator-and-motion'
    | 'automation-and-material-flow'
    | 'perception-and-vision'
    | 'safety'
    | 'mobile-robotics'
    | 'end-effector';

export interface ComponentIdentity {
    id: string;
    name: string;
    category: ComponentFamily;
    description: string;
}

export interface ComponentPurpose {
    whyItExists: string;
    mainFunctions: string[];
    industrialApplications: string[];
}

export interface ComponentWorkingPrinciple {
    operatingMechanism: string;
    internalOperation: string;
    technicalPrinciples: string[];
}

export interface ComponentTechnicalInformation {
    specifications: string[];
    operatingParameters: string[];
    inputSignals: string[];
    outputSignals: string[];
}

export interface ComponentConnections {
    parentSubsystemIds: string[];
    compatibleMachineIds: MachineId[];
    connectedComponentIds: string[];
    interfaces: string[];
}

export interface ComponentEngineeringKnowledge {
    selectionConsiderations: string[];
    advantages: string[];
    limitations: string[];
    integrationConsiderations: string[];
}

export interface ComponentFailureKnowledge {
    commonFailures: string[];
    symptoms: string[];
    possibleCauses: string[];
    diagnosticMethods: string[];
    maintenanceConsiderations: string[];
    failureIds: string[];
}

export interface ComponentLearningInformation {
    whatToUnderstand: string[];
    whatToObserve: string[];
    whatToInvestigate: string[];
    practicalEngineeringActivities: string[];
}

export interface ComponentRecord {
    id: string;
    identity: ComponentIdentity;
    purpose: ComponentPurpose;
    workingPrinciple: ComponentWorkingPrinciple;
    technicalInformation: ComponentTechnicalInformation;
    connections: ComponentConnections;
    engineeringKnowledge: ComponentEngineeringKnowledge;
    failureKnowledge: ComponentFailureKnowledge;
    learningInformation: ComponentLearningInformation;
    relatedRoleIds: string[];
    sources: SourceReference[];
}

/** Supporting Knowledge Records: Workflows, Failures, Roles */
export interface WorkflowRecord {
    id: string;
    name: string;
    category: 'cell-delivery' | 'deployment' | 'operations' | 'maintenance' | 'safety' | 'ai-development';
    description: string;
    stages: string[];
    machineIds: MachineId[];
    roleIds: string[];
    commonMistakes: string[];
    sources: SourceReference[];
}

export interface FailureRecord {
    id: string;
    name: string;
    type:
        | 'hardware'
        | 'sensor'
        | 'software'
        | 'software-ai'
        | 'communication'
        | 'power'
        | 'control'
        | 'environmental'
        | 'configuration'
        | 'human-error'
        | 'safety-event';
    symptoms: string[];
    dataToInspect: string[];
    diagnosisMethod: string;
    rootCauses: string[];
    correctiveAction: string;
    verification: string;
    virtualReproducibility: 'yes' | 'partly' | 'no';
    affectedMachineIds: MachineId[];
    affectedComponentIds: string[];
    sources: SourceReference[];
}

export interface RoleRecord {
    id: string;
    name: string;
    coverage: 'core' | 'support';
    description: string;
    responsibilities: string[];
    requiredKnowledge: string[];
    technicalSkills: string[];
    tools: string[];
    relatedMachineIds: MachineId[];
    relatedComponentIds: string[];
    sources: SourceReference[];
}

/** Relationship Graph */
export type RelationshipType =
    | 'INDUSTRY_USES_DOMAIN'
    | 'INDUSTRY_USES_MACHINE'
    | 'DOMAIN_HAS_CLASSIFICATION'
    | 'CLASSIFICATION_PARENT_OF'
    | 'CLASSIFICATION_CLASSIFIES_MACHINE'
    | 'MACHINE_HAS_SUBSYSTEM'
    | 'SUBSYSTEM_CONTAINS_COMPONENT'
    | 'COMPONENT_CONNECTS_COMPONENT'
    | 'MACHINE_IN_WORKFLOW'
    | 'COMPONENT_HAS_FAILURE'
    | 'COMPONENT_USED_BY_ROLE';

export interface KnowledgeRelationship {
    id: string;
    type: RelationshipType;
    fromKind: EntityKind;
    fromId: string;
    toKind: EntityKind;
    toId: string;
    description?: string;
}

/** Validation */
export interface ValidationIssue {
    severity: 'error' | 'warning';
    code: string;
    entityKind?: EntityKind;
    entityId?: string;
    message: string;
}

export interface ValidationReport {
    valid: boolean;
    totals: {
        industries: number;
        domains: number;
        classifications: number;
        machines: number;
        subsystems: number;
        components: number;
        workflows: number;
        failures: number;
        roles: number;
        relationships: number;
    };
    missingReferences: ValidationIssue[];
    duplicateIds: ValidationIssue[];
    errors: ValidationIssue[];
    warnings: ValidationIssue[];
}

/** Search */
export interface SearchResultItem {
    kind: EntityKind;
    id: string;
    name: string;
    category?: string;
    description: string;
    matchedFields: string[];
    score: number;
}

export interface KnowledgeDataset {
    industries: IndustryRecord[];
    domains: DomainRecord[];
    classifications: ClassificationRecord[];
    machines: MachineRecord[];
    subsystems: SubsystemRecord[];
    components: ComponentRecord[];
    workflows: WorkflowRecord[];
    failures: FailureRecord[];
    roles: RoleRecord[];
}
