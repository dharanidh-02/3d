/**
 * Feature 4: Product Teardowns — Core Schemas & TypeScript Interfaces
 *
 * Reuses Feature 1 (Knowledge Foundation), Feature 2 (Industry Map), and Feature 3 (Parts Explorer).
 * Pure domain types, independent of UI components.
 */

import type {
    SourceReference,
    MachineId,
    MachineRecord,
    SubsystemRecord,
    ClassificationRecord,
    IndustryRecord,
} from '../../knowledge/schemas/types';
import type {
    SystemRecord,
    IndustryWorkflowRecord,
    IndustryRoleProfile,
} from '../../industry-map/schemas/types';
import type {
    ExplorerComponentRecord,
    InternalPartRecord,
    ThreeDAssetAvailability,
    Supported3DFormat,
    CompleteComponentKnowledge,
} from '../../parts-explorer/schemas/types';

export type OperatingModeId =
    | 'learn'
    | 'explore'
    | 'operate'
    | 'program'
    | 'commission'
    | 'fault-finding'
    | 'optimise';

/** Module 2: Machine Architecture */
export interface MachineArchitecture {
    machineId: MachineId;
    mainAssembly: string;
    mechanicalStructure: string;
    electricalSystem: string;
    electronicSystem: string;
    actuationSystem: string;
    sensingSystem: string;
    controlSystem: string;
    communicationSystem: string;
    safetySystem: string;
    endEffectorSystem?: string;
    parentChildNotes: string;
}

/** Module 3 & 4: Subsystem-to-Component Mapping inside a Machine */
export interface MachineSubsystemMapping {
    subsystemId: string;
    componentIds: string[];
    roleInMachine: string;
}

/** Section 10: Machine Operating Information */
export interface MachineOperatingParameter {
    name: string;
    description: string;
    unit?: string;
    isIllustrative: boolean;
}

export interface MachineOperatingInformation {
    machineId: MachineId;
    inputs: string[];
    outputs: string[];
    operatingSequence: string[];
    controls: string[];
    sensors: string[];
    actuators: string[];
    processParameters: MachineOperatingParameter[];
    performanceIndicators: string[];
    monitoringInformation: string[];
    safetyConditions: string[];
}

/** Core Machine Teardown Record (M1–M14) */
export interface MachineTeardownRecord {
    machineId: MachineId;
    architecture: MachineArchitecture;
    subsystemMappings: MachineSubsystemMapping[];
    operatingInformation: MachineOperatingInformation;
    relatedSystemIds: string[];
    operatingModeIds: OperatingModeId[];
    sources: SourceReference[];
}

/** Module 1: Machine Overview (assembled from Feature 1 + Feature 2 + Teardown) */
export interface MachineOverview {
    machine: MachineRecord;
    industries: IndustryRecord[];
    systems: SystemRecord[];
    classifications: ClassificationRecord[];
    roles: IndustryRoleProfile[];
    workflows: IndustryWorkflowRecord[];
    mainOperations: string[];
}

/** Section 6: Assembly Hierarchy Engine */
export type AssemblyEntityType = 'machine' | 'subsystem' | 'component' | 'internal-part';

export interface AssemblyNode {
    nodeId: string;
    entityId: string;
    entityType: AssemblyEntityType;
    parentNodeId: string | null;
    childNodeIds: string[];
    displayName: string;
    assemblyOrder: number;
    threeDAssetRef?: string;
    sources: SourceReference[];
}

/** Section 7: 3D Teardown Asset Metadata */
export interface Machine3DAssetMetadata {
    machineId: MachineId;
    assetId: string;
    availability: ThreeDAssetAvailability;
    assetSource: string;
    supportedFormats: Supported3DFormat[];
    modelHierarchy: string[];
    coordinateSystem: string;
    units: string;
    scaleInfo: string;
    assemblyMetadata: string;
    explodedViewMetadata: string;
    componentIds: string[];
    internalPartIds: string[];
    validationStatus: 'Pending' | 'Validated' | 'Requires Validation';
}

/** Section 8: Exploded View Configuration (separate from engineering knowledge) */
export interface ExplodedPartConfig {
    partId: string;
    displayLabel: string;
    assemblyGroup: string;
    parentAssembly: string;
    childAssemblies: string[];
    transformStatus: 'pending' | 'validated';
    originalPosition?: [number, number, number];
    originalRotation?: [number, number, number];
    explodedPosition?: [number, number, number];
    explodedRotation?: [number, number, number];
    explodeDistance?: number;
    visibilityStatus: 'visible' | 'hidden' | 'isolated';
}

export interface MachineExplodedViewConfig {
    machineId: MachineId;
    status: 'pending' | 'configured';
    note: string;
    parts: ExplodedPartConfig[];
}

/** Section 11: Machine Operating Modes (7 Modes) */
export interface OperatingModeDefinition {
    id: OperatingModeId;
    name: string;
    description: string;
    availableMachineInfo: string[];
    requiredKnowledge: string[];
    supportedOperations: string[];
    expectedLearnerOutcome: string;
    relatedWorkflowIds: string[];
    relatedAssessmentActivities: string[];
}

/** Section 12: Machine Failure & Fault Mapping */
export interface MachineFailureMapping {
    id: string;
    machineId: MachineId;
    failureId: string;
    failureName: string;
    affectedSubsystemId: string;
    affectedComponentId: string;
    observableSymptoms: string[];
    alarmInformation: string[];
    possibleCauses: string[];
    performanceImpact: string;
    diagnosticApproach: string;
    troubleshootingWorkflowId: string;
    maintenanceAction: string;
    recoveryConsiderations: string;
    sources: SourceReference[];
}

/** Section 13: Machine-Level Learning Activities */
export type ActivityDifficulty = 'guided' | 'standard' | 'expert';

export interface MachineLearningActivity {
    id: string;
    machineId: MachineId;
    name: string;
    description: string;
    learningObjective: string;
    requiredKnowledge: string[];
    relatedComponentIds: string[];
    expectedOutcome: string;
    assessmentCriteria: string[];
    difficultyLevel: ActivityDifficulty;
}

/** Complete Machine Teardown Bundle */
export interface CompleteMachineTeardown {
    overview: MachineOverview;
    architecture: MachineArchitecture;
    subsystems: SubsystemRecord[];
    components: ExplorerComponentRecord[];
    componentKnowledge: CompleteComponentKnowledge[];
    internalParts: InternalPartRecord[];
    assemblyHierarchy: AssemblyNode[];
    operatingInformation: MachineOperatingInformation;
    operatingModes: OperatingModeDefinition[];
    failureScenarios: MachineFailureMapping[];
    learningActivities: MachineLearningActivity[];
    threeDAssetMetadata?: Machine3DAssetMetadata;
    explodedViewConfig?: MachineExplodedViewConfig;
    sources: SourceReference[];
}

/** Dataset & Validation */
export interface ProductTeardownsDataset {
    machines: MachineTeardownRecord[];
    operatingModes: OperatingModeDefinition[];
    failureMappings: MachineFailureMapping[];
    learningActivities: MachineLearningActivity[];
    threeDAssets: Machine3DAssetMetadata[];
    explodedViews: MachineExplodedViewConfig[];
    customAssemblyNodes?: AssemblyNode[];
}

export interface TeardownSearchResult {
    machine: MachineRecord;
    matchedFields: string[];
    score: number;
}

export interface TeardownValidationIssue {
    severity: 'error' | 'warning';
    code: string;
    entityType?: string;
    entityId?: string;
    message: string;
}

export interface TeardownValidationReport {
    valid: boolean;
    totals: {
        teardownMachines: number;
        assemblyNodes: number;
        subsystemsMapped: number;
        componentMappings: number;
        internalPartsMapped: number;
        operatingModes: number;
        failureMappings: number;
        learningActivities: number;
        available3DAssets: number;
        missing3DAssets: number;
        incompleteExplodedViews: number;
    };
    brokenRelationships: TeardownValidationIssue[];
    errors: TeardownValidationIssue[];
    warnings: TeardownValidationIssue[];
}
