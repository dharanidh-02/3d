/**
 * Feature 3: Parts Explorer — Core Schemas & TypeScript Interfaces
 *
 * Reuses Feature 1 (Knowledge Foundation) and Feature 2 (Industry Map) entities by ID.
 * Pure domain types, independent of UI components.
 */

import type {
    SourceReference,
    MachineId,
    ComponentFamily,
    ComponentRecord,
    MachineRecord,
    SubsystemRecord,
} from '../../knowledge/schemas/types';
import type {
    SystemRecord,
    IndustryWorkflowRecord,
    IndustryRoleProfile,
} from '../../industry-map/schemas/types';

export type ComponentCoverageStatus = 'research-verified' | 'proposed-extension';

/** Section 4: Component Family & Category */
export interface ComponentFamilyRecord {
    id: ComponentFamily;
    name: string;
    description: string;
    categoryIds: string[];
    sources: SourceReference[];
}

export interface ComponentCategoryRecord {
    id: string;
    name: string;
    familyId: ComponentFamily;
    description: string;
    componentIds: string[];
    sources: SourceReference[];
}

/** Module 4: Internal Component Structure */
export interface InternalPartRecord {
    id: string;
    componentId: string;
    name: string;
    function: string;
    location: string;
    workingPrinciple: string;
    connectionsToOtherParts: string[];
    failurePossibilities: string[];
    threeDVisualisationRelevance: string;
    designVariabilityNote?: string;
    sources: SourceReference[];
}

/** Module 5: Technical Specifications */
export interface TechnicalSpecificationItem {
    key: string;
    label: string;
    value: string;
    unit?: string;
    verified: boolean;
    note?: string;
}

export interface ComponentSpecificationProfile {
    componentId: string;
    specifications: TechnicalSpecificationItem[];
    sources: SourceReference[];
}

/** Module 7: Operating Parameters */
export interface OperatingParameterRecord {
    id: string;
    name: string;
    description: string;
    unit: string;
    typicalRange: string;
    limits: string;
    isIllustrative: boolean;
    relatedComponentIds: string[];
    engineeringSignificance: string;
    sources: SourceReference[];
}

/** Module 8: Component Failure Knowledge */
export type FailureSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface ComponentFailureRecord {
    id: string;
    name: string;
    description: string;
    affectedComponentIds: string[];
    possibleCauses: string[];
    observableSymptoms: string[];
    alarmIndicators: string[];
    relatedParameterIds: string[];
    performanceImpact: string;
    diagnosticMethods: string[];
    maintenanceConsiderations: string[];
    recoveryConsiderations: string[];
    severity: FailureSeverity;
    feature1FailureId?: string;
    sources: SourceReference[];
}

/** Section 9: Component Learning Information */
export type LearningActivityType =
    | 'identify-component'
    | 'identify-internal-parts'
    | 'match-function'
    | 'trace-connections'
    | 'interpret-parameters'
    | 'identify-abnormal-behaviour'
    | 'match-symptoms-to-failure'
    | 'select-diagnostic-approach';

export interface LearningActivityRef {
    id: string;
    componentId: string;
    type: LearningActivityType;
    title: string;
    prompt: string;
    expectedOutcome: string;
}

export interface ComponentLearningProfile {
    componentId: string;
    whatIsIt: string;
    whyIsItUsed: string;
    howDoesItWork: string;
    whatAreInternalParts: string;
    howIsItConnected: string;
    importantSpecificationsSummary: string;
    affectingParametersSummary: string;
    whatCanGoWrong: string;
    howToDiagnose: string;
    whereUsedInIndustry: string;
    activities: LearningActivityRef[];
    sources: SourceReference[];
}

/** Section 10: 3D Readiness Metadata (no fake URLs) */
export type ThreeDAssetAvailability =
    | 'Available'
    | 'Not Available'
    | 'Required'
    | 'Under Research'
    | 'Requires Validation';

export type Supported3DFormat = 'glTF' | 'URDF' | 'MJCF' | 'USD';

export interface Component3DReadinessMetadata {
    modelId: string;
    componentId: string;
    availability: ThreeDAssetAvailability;
    assetSource: string;
    supportedFormats: Supported3DFormat[];
    internalPartIds: string[];
    explodedViewAvailable: boolean;
    partLabels: string[];
    modelHierarchy: string[];
    visualisationNotes: string;
}

/** Unified Parts Explorer Component Entry (wraps Feature 1 ComponentRecord + extensions) */
export interface ExplorerComponentRecord {
    id: string;
    name: string;
    alternativeNames: string[];
    categoryId: string;
    familyId: ComponentFamily;
    coverageStatus: ComponentCoverageStatus;
    primaryFunction: string;
    secondaryFunctions: string[];
    systemImportance: string;
    removalOrFailureImpact: string;
    operationalSequence: string[];
    mechanicalInterfaces: string[];
    electricalConnections: string[];
    communicationInterfaces: string[];
    powerRequirements: string;
    dataExchange: string[];
    /** Reference to underlying Feature 1 ComponentRecord (for all 57 F1 components, or extension record) */
    base: ComponentRecord;
}

/** Section 6: Relationship Engine */
export type PartsExplorerEntityKind =
    | 'component'
    | 'category'
    | 'family'
    | 'internal-part'
    | 'subsystem'
    | 'machine'
    | 'system'
    | 'industry'
    | 'parameter'
    | 'failure'
    | 'workflow'
    | 'role'
    | 'learning-activity';

export type PartsExplorerRelationshipType =
    | 'COMPONENT_CATEGORY'
    | 'COMPONENT_FAMILY'
    | 'COMPONENT_INTERNAL_PART'
    | 'COMPONENT_SUBSYSTEM'
    | 'COMPONENT_MACHINE'
    | 'COMPONENT_SYSTEM'
    | 'COMPONENT_INDUSTRY'
    | 'COMPONENT_CONNECTED_COMPONENT'
    | 'COMPONENT_PARAMETER'
    | 'COMPONENT_FAILURE'
    | 'COMPONENT_WORKFLOW'
    | 'COMPONENT_ROLE'
    | 'COMPONENT_LEARNING_ACTIVITY';

export interface PartsExplorerEdge {
    id: string;
    type: PartsExplorerRelationshipType;
    fromKind: PartsExplorerEntityKind;
    fromId: string;
    toKind: PartsExplorerEntityKind;
    toId: string;
}

/** Complete Knowledge Bundle */
export interface CompleteComponentKnowledge {
    component: ExplorerComponentRecord;
    category?: ComponentCategoryRecord;
    family?: ComponentFamilyRecord;
    internalParts: InternalPartRecord[];
    specifications?: ComponentSpecificationProfile;
    parameters: OperatingParameterRecord[];
    connectedComponents: ExplorerComponentRecord[];
    machines: MachineRecord[];
    subsystems: SubsystemRecord[];
    systems: SystemRecord[];
    failures: ComponentFailureRecord[];
    workflows: IndustryWorkflowRecord[];
    roles: IndustryRoleProfile[];
    learning?: ComponentLearningProfile;
    threeDReadiness?: Component3DReadinessMetadata;
    sources: SourceReference[];
}

/** Search & Filter */
export interface ComponentFilterCriteria {
    categoryId?: string;
    familyId?: ComponentFamily;
    machineId?: MachineId;
    subsystemId?: string;
    industryId?: string;
    failureSeverity?: FailureSeverity;
    coverageStatus?: ComponentCoverageStatus;
    technologyKeyword?: string;
}

export interface ComponentSearchResult {
    component: ExplorerComponentRecord;
    matchedFields: string[];
    score: number;
}

/** Dataset & Validation */
export interface PartsExplorerDataset {
    families: ComponentFamilyRecord[];
    categories: ComponentCategoryRecord[];
    components: ExplorerComponentRecord[];
    internalParts: InternalPartRecord[];
    specifications: ComponentSpecificationProfile[];
    parameters: OperatingParameterRecord[];
    failures: ComponentFailureRecord[];
    learningProfiles: ComponentLearningProfile[];
    threeDMetadata: Component3DReadinessMetadata[];
}

export interface PartsExplorerValidationIssue {
    severity: 'error' | 'warning';
    code: string;
    entityKind?: PartsExplorerEntityKind | '3d-metadata' | 'specification' | 'source';
    entityId?: string;
    message: string;
}

export interface PartsExplorerValidationReport {
    valid: boolean;
    totals: {
        components: number;
        categories: number;
        families: number;
        internalParts: number;
        specifications: number;
        parameters: number;
        failures: number;
        relationships: number;
        sourceReferences: number;
    };
    missingReferences: PartsExplorerValidationIssue[];
    duplicateIds: PartsExplorerValidationIssue[];
    errors: PartsExplorerValidationIssue[];
    warnings: PartsExplorerValidationIssue[];
}
