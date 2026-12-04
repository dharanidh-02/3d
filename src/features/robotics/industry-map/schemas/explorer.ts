/**
 * Task 2 Industry Map: schemas for robot families, the four-zone digital factory, the two
 * research lifecycles and IFR application mapping.
 *
 * Extends Feature 2 (Industry Map) without replacing it. Industries, classification types,
 * systems, machines, components, workflows and roles are reused from Features 1–2 by ID.
 */

import type { MachineId, SourceReference } from '../../knowledge/schemas/types';

/** Platform evidence labels (STRUCTURE.md R3). */
export type EvidenceLabel = 'Verified' | 'Inferred' | 'Generic';

export const INSUFFICIENT_INFORMATION = 'Public information insufficient to verify this detail.' as const;

/** A value with its own evidence label and references. */
export interface Evidenced<T> {
    value: T;
    evidence: EvidenceLabel;
    sources: SourceReference[];
}

/** Robot family coverage in the research (Timeline: four families in depth, the rest at overview level). */
export type FamilyCoverage = 'research-detailed' | 'overview-only';

export interface RobotFamilyRecord {
    id: string;
    /** Number in the team classification reference (1–12). */
    number: number;
    /** Exact name from the team classification reference. */
    name: string;
    /** Subtypes exactly as listed in the team classification reference. */
    subtypes: string[];
    coverage: FamilyCoverage;
    coverageNote: string;
    /** Sector boundary (STRUCTURE.md R7), e.g. aerial robots belong to Aerospace & Drones. */
    sectorBoundaryNote?: string;
    /** A scope limit set by the project (for example humanoids are exploration only). */
    scopeNote?: string;
    description: Evidenced<string>;
    /** Matching research §2.6.1 top-level class, when one exists. */
    researchTopLevelClass: Evidenced<string | null>;
    /** Feature 1 classification records (robot types / configurations) in this family. */
    classificationIds: string[];
    domainIds: string[];
    operatingPrinciple: Evidenced<string>;
    operatingEnvironment: Evidenced<string>;
    motionCharacteristics: Evidenced<string>;
    degreesOfFreedom: Evidenced<string>;
    payloadCharacteristics: Evidenced<string>;
    navigationOrPositioning: Evidenced<string>;
    commonSensors: Evidenced<string[]>;
    commonActuators: Evidenced<string[]>;
    /** "Additional typical equipment" from the team reference §3, where listed. */
    additionalEquipment: Evidenced<string[]>;
    safetyStandards: Evidenced<string[]>;
    relatedMachineIds: MachineId[];
    relatedComponentIds: string[];
    applicationIds: string[];
    zoneIds: string[];
    sources: SourceReference[];
}

/* ---------------- Four-zone digital factory (research §7) ---------------- */

/** Interaction codes from the research §7 interaction legend. */
export type InteractionCode = 'V' | 'R' | 'Z' | 'I' | 'E' | 'In' | 'C' | 'Co' | 'D' | 'Rp' | 'T' | 'S' | 'Tr';

export interface FactoryEquipmentItem {
    id: string;
    /** Object name as written in the research §7 object table. */
    object: string;
    category: string;
    whatLearnerSees: string;
    /** The "what the learner sees" column split into its listed items (same words, same order). */
    parts: string[];
    /** Interactions column of the research §7 object table for this row. */
    interactions: InteractionCode[];
    /** Research page of the table row. */
    page: number;
    /** Assigning objects to zones is an inference: the research lists objects but not their zone. */
    zoneAssignment: EvidenceLabel;
    /** Named area inside the zone (engineering bay areas named in §7), where one applies. */
    areaId?: string;
    /** Parts Explorer records for this object. */
    componentIds: string[];
    glossaryIds: string[];
    teardownProductId?: string;
}

/** A named area inside a zone, as named in research §7. */
export interface ZoneArea {
    id: string;
    name: string;
    note: Evidenced<string>;
}

export interface DigitalFactoryZone {
    id: string;
    order: number;
    /** Zone name as written in research §7. */
    name: string;
    description: Evidenced<string>;
    responsibilities: Evidenced<string[]>;
    /** Areas named by the research inside this zone. */
    areas: ZoneArea[];
    equipment: FactoryEquipmentItem[];
    machineIds: MachineId[];
    robotFamilyIds: string[];
    /** Feature 2 industrial systems located in this zone. */
    systemIds: string[];
    componentIds: string[];
    sensorsAndActuators: Evidenced<string[]>;
    dataInputs: Evidenced<string[]>;
    dataOutputs: Evidenced<string[]>;
    /** Feature 1 / Feature 2 workflows carried out in this zone. */
    workflowIds: string[];
    roleIds: string[];
    sources: SourceReference[];
}

export interface ZoneLink {
    id: string;
    fromZoneId: string;
    toZoneId: string;
    kind: 'information' | 'instruction' | 'material' | 'maintenance';
    carries: string;
    /** Systems or protocols exactly as named in the research, where named. */
    via: string[];
    evidence: EvidenceLabel;
    sources: SourceReference[];
}

/* ---------------- Lifecycles (research §6.0.1 and §6.0.2) ---------------- */

export type LifecycleKind = 'robot-product' | 'robot-cell';

export interface LifecycleStage {
    id: string;
    lifecycle: LifecycleKind;
    order: number;
    /** Stage name exactly as in the research table. */
    name: string;
    /** "Detailed operations" column, verbatim in meaning. */
    activities: string[];
    /** "Main roles" column as written. */
    roleNames: string[];
    /** Feature 1 roles that correspond to the role names (mapping is Inferred). */
    roleIds: string[];
    /** "Key outputs" column. */
    keyOutputs: string[];
    validationRequirements: Evidenced<string[]>;
    relatedMachineIds: MachineId[];
    relatedComponentIds: string[];
    /** Existing Feature 2 LIFECYCLE_STAGES records that overlap this stage. */
    featureTwoStageIds: string[];
    sources: SourceReference[];
    /** The research §6.1 robot cell delivery table row for this stage, where the table has one (Verified). */
    delivery?: StageDelivery;
    /** Rows of the research §6.0.2 table this stage covers. Matching the rows to the stage is a platform mapping (Inferred). */
    tableRows?: string[];
    /** Items in the 3D factory where the stage can be seen or practised (platform mapping). */
    factoryNodeIds?: string[];
}

/** One row of the research §6.1 robot cell delivery table. */
export interface StageDelivery {
    /** The stage name used in the §6.1 table, which can differ slightly from the lifecycle name. */
    tableStage: string;
    who: string[];
    inputs: string[];
    tools: string[];
    decisions: string[];
    outputs: string[];
    validation: string[];
    mistakes: string[];
    failurePoints: string[];
    page: number;
}

export interface LifecycleLink {
    id: string;
    robotStageId: string;
    cellStageId: string;
    relationship: string;
    evidence: EvidenceLabel;
    sources: SourceReference[];
}

/* ---------------- Industrial applications (research §2.6.8, §9.3) ---------------- */

export interface IndustrialApplication {
    id: string;
    name: string;
    /** IFR application class code(s), or null when the application is not an IFR industrial class. */
    ifrCodes: string[];
    ifrClass: string | null;
    description: Evidenced<string>;
    industryIds: string[];
    robotFamilyIds: string[];
    /** Feature 1 classification types typically used. */
    classificationIds: string[];
    machineIds: MachineId[];
    componentIds: string[];
    /** Feature 2 systems whose operating process is the typical workflow. */
    systemIds: string[];
    operationalRequirements: Evidenced<string[]>;
    safetyConsiderations: Evidenced<string[]>;
    learningPathIds: string[];
    zoneIds: string[];
    sources: SourceReference[];
}

export interface IndustryMapExplorerDataset {
    families: RobotFamilyRecord[];
    zones: DigitalFactoryZone[];
    zoneLinks: ZoneLink[];
    robotLifecycle: LifecycleStage[];
    cellLifecycle: LifecycleStage[];
    lifecycleLinks: LifecycleLink[];
    applications: IndustrialApplication[];
}

export interface ExplorerSearchResult {
    kind: 'industry' | 'family' | 'subtype' | 'classification' | 'zone' | 'equipment' | 'scene-node' | 'lifecycle-stage' | 'application' | 'machine' | 'system';
    /** Owning record for nested results: family ID for a subtype, zone ID for equipment. */
    parentId?: string;
    id: string;
    name: string;
    matchedFields: string[];
    score: number;
}

export interface ExplorerValidationIssue {
    severity: 'error' | 'warning';
    code: string;
    entityType: string;
    entityId: string;
    message: string;
}

export interface ExplorerValidationReport {
    valid: boolean;
    totals: {
        families: number;
        researchDetailedFamilies: number;
        overviewFamilies: number;
        zones: number;
        zoneLinks: number;
        robotLifecycleStages: number;
        cellLifecycleStages: number;
        lifecycleLinks: number;
        applications: number;
    };
    errors: ExplorerValidationIssue[];
    warnings: ExplorerValidationIssue[];
}

/* ---------------- Scene graph (research §7 drill-down) ---------------- */

export interface SceneNode {
    id: string;
    /** Position in the research §7 drill-down sequence (1 = Factory). */
    order: number;
    /** Name as written in the research scene graph. */
    name: string;
    parentId: string | null;
    /** Verified when the research states the nesting; Inferred when the research only gives the sequence. */
    parentEvidence: EvidenceLabel;
    parentNote: string;
    /** Object-table row whose interactions apply to this node. */
    objectId: string;
    zoneId: string;
    componentIds: string[];
    glossaryIds: string[];
    machineId?: MachineId;
    teardownProductId?: string;
}

/* ---------------- Family categories (research §2.6.1 top-level classes) ---------------- */

export interface FamilyCategory {
    id: string;
    /** Class name as written in research §2.6.1, or the label for families the research does not class. */
    name: string;
    definition: Evidenced<string>;
    familyIds: string[];
}
