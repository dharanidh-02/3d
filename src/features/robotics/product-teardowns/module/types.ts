/**
 * Teardown module: sector-neutral types.
 *
 * The module explores any assembled product: a catalogue, a hierarchy of nodes, a schematic view,
 * information cards and guided tours. Every word the learner reads comes from a TeardownConfig
 * written by the sector. Nothing in this folder names a sector, a product or a part.
 */

import type { CadProductSpec } from './cadAssembly';
import type { Programme } from './programme';
import type { SceneModel } from './scene';
import type { ProductSimulation } from './simulation';

/** Platform evidence labels (STRUCTURE.md R3), shared by every sector. */
export type Evidence = 'Verified' | 'Inferred' | 'Generic';

/* ---------------- Viewer state ---------------- */

export interface CameraState {
    azimuthDeg: number;
    elevationDeg: number;
    distance: number;
    target: [number, number, number];
}

export interface ViewerState {
    productId: string;
    selectedNodeId: string | null;
    highlightedNodeIds: string[];
    hiddenNodeIds: string[];
    /** 0 = assembled, 1 = fully exploded. */
    explodeFactor: number;
    camera: CameraState;
    /** Incremented whenever the camera is reset, so a 3D view can re-frame. */
    cameraResetCount: number;
}

export type ViewerAction =
    | { type: 'load-product'; productId: string }
    | { type: 'select'; nodeId: string }
    | { type: 'clear-selection' }
    | { type: 'highlight'; nodeIds: string[] }
    | { type: 'toggle-visibility'; nodeId: string }
    | { type: 'set-visibility'; nodeId: string; visible: boolean }
    | { type: 'isolate'; nodeId: string }
    | { type: 'show-all' }
    | { type: 'explode' }
    | { type: 'assemble' }
    | { type: 'set-explode-factor'; factor: number }
    | { type: 'reset-assembly' }
    | { type: 'rotate'; azimuthDeltaDeg: number; elevationDeltaDeg: number }
    | { type: 'zoom'; factor: number }
    | { type: 'pan'; dx: number; dy: number }
    | { type: 'reset-camera' };

/** How the reducer finds nodes. A sector adapts its own hierarchy to this. */
export interface TreeIndex {
    hasProduct(productId: string): boolean;
    node(productId: string, nodeId: string): { id: string; parentId: string | null; childIds: string[] } | undefined;
    allIds(productId: string): string[];
}

/* ---------------- Tours ---------------- */

export interface TourState {
    tourId: string;
    active: boolean;
    index: number;
    completed: boolean;
}

/** The smallest shape the tour state machine needs. */
export interface TourLike {
    id: string;
    steps: unknown[];
}

/** What the schematic shows during a tour step. */
export interface StepView {
    /** Node whose parts are drawn and which is selected. */
    focusNodeId: string;
    highlightNodeIds: string[];
    explodeFactor: number;
    /** Schematic camera. Not a viewpoint of a real 3D model. */
    azimuthDeg: number;
    elevationDeg: number;
}

export interface TourStepView {
    id: string;
    /** Short stage name, such as an introduction or a summary. */
    stage: string;
    title: string;
    explanation: string;
    evidence: Evidence;
    objective: string;
    view: StepView;
    sources: string[];
    /** Simulation actions applied when the step opens, so the step can show the product working. */
    simActions?: [string, (boolean | number | string)?][];
    /** Reset the simulation before applying the actions. */
    simReset?: boolean;
}

export interface TourView {
    id: string;
    title: string;
    steps: TourStepView[];
}

/* ---------------- Content ---------------- */

export interface NodeView {
    id: string;
    parentId: string | null;
    childIds: string[];
    name: string;
    kindLabel: string;
    depth: number;
    order: number;
    evidence: Evidence;
    status?: { label: string; tone: 'neutral' | 'warn' | 'good' };
    note?: string;
}

export interface CardItem {
    text: string;
    /** Selecting the item selects this node. */
    nodeId?: string;
    practice?: boolean;
    evidence?: Evidence;
}

export interface CardSection {
    title: string;
    text?: string;
    items?: CardItem[];
    groups?: { title: string; items: CardItem[] }[];
}

export interface NodeCard {
    sections: CardSection[];
    sources: string[];
    /** Links into other modules, such as the parts catalogue. */
    links: { label: string; href: string }[];
}

export interface OverviewField {
    label: string;
    value: string | string[] | null;
    evidence: Evidence;
    sources: string[];
}

export interface KeyConcept {
    id: string;
    title: string;
    body: string;
    evidence: Evidence;
    sources: string[];
}

export interface Notice {
    tone: 'warn' | 'info';
    text: string;
}

export interface AssetView {
    available: boolean;
    /** Shown when no model exists. */
    missingTitle: string;
    requirements: string[];
    statusLine: string;
}

export interface ModuleLink {
    id: string;
    label: string;
    href: string | null;
    available: boolean;
}

export interface ReadOnlySection {
    title: string;
    reason: string;
    items: string[];
    evidence: Evidence;
}

export interface ProductView {
    id: string;
    order: number;
    name: string;
    category: string;
    /** Optional catalogue grouping supplied by the sector, such as a product family. */
    catalogueGroup?: string | null;
    badge: string | null;
    rootId: string;
    nodes: NodeView[];
    cards: Record<string, NodeCard>;
    tour: TourView;
    overview: OverviewField[];
    concepts: KeyConcept[];
    notices: Notice[];
    asset: AssetView;
    readOnly: ReadOnlySection[];
    related: ModuleLink[];
    sources: string[];
    /** Text given to the tutor as the current topic. */
    tutorTopic: string;
    /** 3D model with separate parts, when one exists. Without it the schematic is drawn. */
    model?: SceneModel;
    /** Operating simulation that drives the model. */
    simulation?: ProductSimulation<unknown>;
    /** Returns the scene for a supported practice configuration. */
    configureModel?: (configuration: Record<string, string>) => SceneModel;
    /** Engineering workspace description. With it (and a model and simulation) the CAD workspace is shown. */
    cad?: CadProductSpec;
    /** Catalogue card: display title, one-line summary and an optional picture. */
    card?: ProductCard;
    /** Practice programme for Program mode, run through the simulation's controls. */
    programme?: Programme;
    /** Evidence-backed practice tasks assembled from the sector's shared component records. */
    practice?: ProductPractice;
}

export interface PracticeComponentOption {
    id: string;
    name: string;
    familyId: string;
    compatibleMachineIds: string[];
}

export interface AssemblyPracticeSlot extends PracticeComponentOption {
    nodeId: string;
    parentId: string;
    parentName: string;
    candidates: PracticeComponentOption[];
}

export interface ConfigurationPracticeGroup {
    id: string;
    label: string;
    defaultComponentId: string;
    options: PracticeComponentOption[];
}

export interface ProductPractice {
    machineId: string | null;
    assemblySlots: AssemblyPracticeSlot[];
    configurationGroups: ConfigurationPracticeGroup[];
}

export interface ProductCard {
    title: string;
    summary: string;
    image?: string;
    /** Where the picture comes from and what it is not. Shown under the picture. */
    imageNote?: string;
}

export interface TeardownLabels {
    title: string;
    intro: string;
    catalogue: string;
    catalogueFilterLabel: string;
    catalogueAllLabel: string;
    catalogueOpenLabel: string;
    catalogueBackLabel: string;
    productNumber: (order: number) => string;
    workspace: (name: string) => string;
    schematicNotice: string;
    hierarchy: string;
    info: string;
    tour: string;
    concepts: string;
    overview: string;
    readOnly: string;
    related: string;
    progress: string;
    progressNote: string;
    learnHint: string;
    exploreHint: string;
    /** Shown in Operate, Fault finding and Optimise. */
    simHint: string;
}

export interface TeardownConfig {
    labels: TeardownLabels;
    products: ProductView[];
    /** Products shown in the main catalogue; other records may support related map views. */
    catalogueProductIds?: string[];
    /** localStorage key for this browser's record of tours and inspected parts. */
    progressKey: string;
}

/* ---------------- Local progress ---------------- */

export interface TeardownProgress {
    /** Products whose tour was finished. */
    toursCompleted: string[];
    /** "productId:nodeId" for every node opened in the information card. */
    inspected: string[];
}
