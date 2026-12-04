/**
 * Task 3 Product Teardowns: types for the six-product catalogue and the reusable
 * exploration engine (hierarchy, viewer state, guided tours, assets, modes).
 *
 * Products are thin records over existing entities: the servo motor is the Feature 3
 * component "servo-motor"; the other five are Feature 1/4 machines. Engineering knowledge
 * is resolved from Features 1, 3 and 4 at query time and never duplicated here.
 */

import type { MachineId, SourceReference } from '../../knowledge/schemas/types';
import type { OperatingModeId } from '../schemas/types';
import type { CameraState, ViewerAction, ViewerState, TourState } from '../module/types';
import type { EvidenceLabel, Evidenced } from '../../industry-map/schemas/explorer';

export type { EvidenceLabel, Evidenced };

export type ProductKind =
    /** One component opened down to its internal parts (servo motor). */
    | 'component-assembly'
    /** A machine: subsystems, components, internal parts where documented. */
    | 'machine'
    /** A system of separate equipment, not one physical product (PLC cell). */
    | 'system';

export interface TeardownProductDefinition {
    id: string;
    /** Order in the Timeline Plan (1 = servo motor proof of concept). */
    order: number;
    name: string;
    category: string;
    kind: ProductKind;
    /** Feature 1 machine, for machine and system products. */
    machineId: MachineId | null;
    /** Feature 3 component opened by this product, for component-assembly products. */
    rootComponentId: string | null;
    /** Industry Map robot family, when the product belongs to one. */
    robotFamilyId: string | null;
    /** Example model the research used for this product. Never a claim about the 3D content. */
    researchExampleModel: Evidenced<string | null>;
    modelSpecificityNote: string;
    /** Curated guided-tour order (entity IDs). When omitted, the tour follows assembly order. */
    tourEntityOrder?: string[];
    /** Robotics Labs (Feature 6) that practise on this product. */
    relatedLabIds: string[];
    sources: SourceReference[];
}

/* ---------------- Assembly hierarchy ---------------- */

export type TeardownEntityType = 'product' | 'subsystem' | 'component' | 'internal-part';

/**
 * common: part of the general construction described by the sources.
 * varies-by-model: presence or design differs between manufacturers or variants.
 * confirmed-for-model: verified against a specific model's documentation (none yet).
 */
export type PartStatus = 'common' | 'varies-by-model' | 'confirmed-for-model';

export interface TeardownNode {
    nodeId: string;
    productId: string;
    entityId: string;
    entityType: TeardownEntityType;
    name: string;
    parentNodeId: string | null;
    childNodeIds: string[];
    depth: number;
    /** Order among siblings, outside-in (used for assembly sequence and explode spacing). */
    assemblyOrder: number;
    partStatus: PartStatus;
    variabilityNote?: string;
    /** Evidence for the parent-child placement of this node. */
    placementEvidence: EvidenceLabel;
    /** Mesh/group name a 3D asset must use for this node (asset naming contract). */
    meshName: string;
    sources: SourceReference[];
}

export type ConnectionKind = 'mechanical' | 'electrical' | 'data-feedback' | 'physical';

export interface NodeConnection {
    kind: ConnectionKind;
    description: string;
    /** Other node in the same product, when the connection is to a modelled part. */
    toNodeId?: string;
    evidence: EvidenceLabel;
}

/* ---------------- Viewer state (engine) ---------------- */

// Viewer state and actions are defined once in the sector-neutral teardown module.
export type { CameraState, ViewerAction, ViewerState, TourState };

/* ---------------- Guided tours ---------------- */

export interface TourStep {
    id: string;
    sequence: number;
    title: string;
    explanation: string;
    explanationEvidence: EvidenceLabel;
    /** Entity the step is about (component or internal part). */
    entityId: string;
    /** Node to highlight in the hierarchy and viewer. */
    highlightNodeId: string;
    /** Camera viewpoint for a 3D asset. null until a validated asset defines viewpoints. */
    viewpoint: CameraState | null;
    learningObjective: string;
    sources: SourceReference[];
}

export interface TourDefinition {
    id: string;
    productId: string;
    title: string;
    steps: TourStep[];
}

/* ---------------- 3D assets ---------------- */

export type AssetFormat = 'GLB' | 'glTF' | 'STEP' | 'STL' | 'OBJ' | 'URDF' | 'USD';
export type AssetAvailability = 'available' | 'missing';
export type AssetValidation = 'validated' | 'pending' | 'not-applicable';

export interface ProductAssetRecord {
    assetId: string;
    productId: string;
    /** Format of the registered file, or the format required when missing. */
    format: AssetFormat;
    /** Public path of a real file. null when no asset exists. Never invented. */
    location: string | null;
    source: string;
    licence: string;
    units: string;
    scale: string;
    coordinateFrame: string;
    /** meshName → entityId. null when no asset exists. */
    componentMapping: Record<string, string> | null;
    hierarchyReference: string;
    availability: AssetAvailability;
    validation: AssetValidation;
    /** What must be supplied to make this product viewable in 3D. */
    requirements: string[];
}

/* ---------------- Modes ---------------- */

export type ModeCapability =
    /** Fully usable in the teardown today. */
    | 'available'
    /** Read-only engineering information; no interactive control. */
    | 'information-only'
    /** Not offered here; no control is shown. */
    | 'unavailable';

export interface ProductModeState {
    modeId: OperatingModeId;
    name: string;
    capability: ModeCapability;
    reason: string;
    content: string[];
    contentEvidence: EvidenceLabel;
}

/* ---------------- Validation ---------------- */

export interface TeardownExplorerIssue {
    severity: 'error' | 'warning';
    code: string;
    entityType: string;
    entityId: string;
    message: string;
}

export interface TeardownExplorerReport {
    valid: boolean;
    totals: { products: number; nodes: number; tours: number; tourSteps: number; assetsAvailable: number; assetsMissing: number };
    errors: TeardownExplorerIssue[];
    warnings: TeardownExplorerIssue[];
}
