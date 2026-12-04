/**
 * Robotics Model Library: the one data model behind Product Teardowns.
 *
 *   Robot family -> Robot model -> Product assembly (component tree + 3D geometry)
 *     -> Learning content -> Explore -> Guided assembly -> Independent practice -> Repair -> Customisation
 *
 * Every screen reads these records; nothing about a robot is written twice. Geometry is built
 * from a configuration, so Explore, Assemble, Repair and Customise all draw the same parts.
 */

import type { SceneModel } from '../product-teardowns/module/scene';

/** Platform evidence labels (STRUCTURE.md R3). */
export type Evidence = 'Verified' | 'Inferred' | 'Generic';

/** Where a 3D model comes from. Shown on every card and above every viewer. */
export type ModelProvenance = 'Manufacturer CAD' | 'Licensed engineering model' | 'Platform-created model' | 'Simplified educational model';

/** Same split as the Industry Map: families the research covers in depth, and families it only names. */
export type FamilyCoverage = 'research-detailed' | 'overview-only';

export interface SourcedText {
    text: string;
    evidence: Evidence;
    /** Research references such as "Sector Research §2.6.2, p. 12". Empty for Generic text. */
    sources: string[];
}

/* ---------------- Families ---------------- */

export interface RobotFamily {
    id: string;
    /** Order in the Product Teardowns catalogue (1-12). */
    number: number;
    name: string;
    shortName: string;
    coverage: FamilyCoverage;
    coverageNote: string;
    definition: SourcedText;
    architecture: SourcedText;
    typicalDof: SourcedText;
    strengths: SourcedText;
    typicalApplications: SourcedText;
    /** Industry Map families this one belongs to (team classification reference). */
    industryMapFamilyIds: string[];
    /** Knowledge-base classification ids (robot types). */
    classificationIds: string[];
    /** Research machines (M1-M14) that are examples of this family. */
    researchMachineIds: string[];
}

/* ---------------- Components ---------------- */

export type ComponentCategory =
    | 'assembly'
    | 'structure'
    | 'actuator'
    | 'transmission'
    | 'sensor'
    | 'bearing'
    | 'brake'
    | 'controller'
    | 'power'
    | 'cabling'
    | 'end-effector'
    | 'mobility'
    | 'safety';

export interface SpecRow {
    label: string;
    value: string;
    /** Practice simulation values are invented for teaching and are labelled as such. */
    kind: 'practice-simulation' | 'typical-range' | 'description';
}

export interface ComponentDef {
    /** Unique within the robot model. Every drawn part of the component carries this id as its node. */
    id: string;
    name: string;
    category: ComponentCategory;
    /** Parent in the product assembly tree. null only for the root. */
    parentId: string | null;
    /** Parts Explorer component id: shared record, shared 3D model, shared compatibility. */
    partRef?: string;
    /** What this component does in this robot. */
    role: string;
    material: string;
    materialEvidence: Evidence;
    specs?: SpecRow[];
    maintenance?: string;
    /** Cell equipment drawn for context (pallet, conveyor, mounting frame): not part of the robot, not assembled. */
    fixture?: boolean;
}

/* ---------------- Joints and motion ---------------- */

export interface JointDef {
    id: string;
    name: string;
    type: 'revolute' | 'prismatic' | 'continuous';
    /** Scene channel the geometry reads. Revolute: radians; prismatic: scene units (metres). */
    channel: string;
    /** Display units: degrees for revolute and continuous, millimetres for prismatic. */
    min: number;
    max: number;
    home: number;
    /** Components that drive or measure this joint (highlighted while it moves). */
    componentIds: string[];
    description: string;
}

export interface Pose {
    label: string;
    joints: Record<string, number>;
    /** End-effector state: 0 open / off, 1 closed / on. */
    tool?: number;
}

export interface MotionSequence {
    id: string;
    name: string;
    description: string;
    poses: Pose[];
}

/** Practice simulation parameters of the generic model. Never a manufacturer's rating. */
export interface SimulationParameters {
    payloadKg: number;
    reachMm: number;
    repeatabilityMm?: number;
    speedNote: string;
    massKg: number;
    /** Seconds to move between two poses at 100 % speed. */
    moveSeconds: number;
}

/* ---------------- Assembly ---------------- */

export type ConnectionKind = 'mechanical' | 'electrical' | 'feedback' | 'pneumatic' | 'data';

export interface AssemblyConnection {
    id: string;
    kind: ConnectionKind;
    label: string;
}

export interface AssemblyStep {
    /** Component installed in this step. */
    componentId: string;
    /** Sub-components that arrive fitted to this one and are installed with it (a motor's brake and encoder). */
    alsoInstalls?: string[];
    /** Component it attaches to; null for the first part placed on the floor or stand. */
    mountOn: string | null;
    /** Where it attaches, as the learner must choose it. */
    mountPoint: string;
    orientation: { correct: string; options: string[] };
    /** Connections that must be made in this step. */
    connections: AssemblyConnection[];
    /** Plausible but wrong connections offered alongside the right ones. */
    wrongConnections: AssemblyConnection[];
    explanation: string;
    hint: string;
}

/* ---------------- Repair ---------------- */

export interface RepairInspection {
    id: string;
    label: string;
    finding: string;
    /** True when this check points at the fault. */
    relevant: boolean;
}

export interface RepairCause {
    id: string;
    text: string;
    correct: boolean;
    feedback: string;
}

export interface RepairReplacement {
    id: string;
    label: string;
    compatible: boolean;
    reason: string;
}

export interface RepairScenario {
    id: string;
    title: string;
    difficulty: 'Guided' | 'Independent' | 'Proficient';
    faultyComponentId: string;
    symptoms: string[];
    inspections: RepairInspection[];
    causes: RepairCause[];
    /** Components removed to reach the faulty one, in order (the faulty one is removed last). */
    removeOrder: string[];
    replacements: RepairReplacement[];
    reconnect: string[];
    /** Joint exercised by the functional test, when there is one. */
    testJointId?: string;
    testDescription: string;
    safetyNote: string;
}

/* ---------------- Customisation ---------------- */

export interface CustomOption {
    id: string;
    label: string;
    description: string;
    /** Adds to the rated capacity (motors, gearboxes, structure). */
    capacityKg?: number;
    /** Mass the arm must carry (end effectors, sensors on the tool). */
    loadKg?: number;
    /** Adds to (or takes from) reach. */
    reachMm?: number;
    /** Options that must also be selected. */
    requires?: string[];
    /** Options that cannot be combined with this one. */
    conflicts?: string[];
    /** Shown when the option is chosen. */
    note?: string;
}

export interface CustomGroup {
    id: string;
    label: string;
    kind: 'base' | 'mounting' | 'links' | 'drive' | 'sensors' | 'end-effector' | 'module' | 'power';
    multi?: boolean;
    options: CustomOption[];
}

/** Selected option ids per group: one id, or a list for multi-select groups. */
export type RobotConfig = Record<string, string | string[]>;

export interface SavedDesign {
    id: string;
    robotId: string;
    name: string;
    config: RobotConfig;
    savedAt: string;
}

/* ---------------- Learning ---------------- */

export interface LearnContent {
    definition: SourcedText;
    purpose: SourcedText;
    workingPrinciple: SourcedText;
    architecture: SourcedText;
    dof: SourcedText;
    materials: SourcedText;
    actuation: SourcedText;
    sensors: SourcedText;
    controller: SourcedText;
    advantages: string[];
    limitations: string[];
    maintenance: string[];
    commonFaults: string[];
    /** Industrial usage notes beyond the application list. */
    industrialUsage: SourcedText;
}

/* ---------------- Robot model ---------------- */

export interface RobotModelDef {
    id: string;
    familyId: string;
    name: string;
    /** Generic engineering model: never a manufacturer product name. */
    genericLabel: string;
    /** Robot type within the family, used for search and filtering ("SCARA robot", "AMR"). Set by the catalogue. */
    robotType: string;
    /**
     * How complete the model is. "detailed": a detailed engineering model of a robot the research
     * covers in depth. "overview": an educational overview model of a family the research only
     * names; simpler geometry, every mode still works on it. Set by the catalogue.
     */
    detail: 'detailed' | 'overview';
    description: string;
    applications: string[];
    characteristics: string[];
    provenance: ModelProvenance;
    provenanceNote: string;
    /** Industry Map links: knowledge industries and IFR application classes. */
    industryIds: string[];
    applicationIds: string[];
    /** Knowledge classification this model is an example of. */
    classificationId: string;
    components: ComponentDef[];
    joints: JointDef[];
    sequences: MotionSequence[];
    /** Name of the end-effector action ("Close gripper", "Vacuum on"), when the model has one. */
    toolAction?: { on: string; off: string };
    sim: SimulationParameters;
    learn: LearnContent;
    assembly: AssemblyStep[];
    repairs: RepairScenario[];
    customGroups: CustomGroup[];
    defaultConfig: RobotConfig;
    /** Builds the 3D assembly for a configuration. Every drawn part's node is a component id. */
    build: (config: RobotConfig) => SceneModel;
    /** Channels that follow from the joints (linkages, balancers, body height), from joint channel values. */
    extraChannels?: (channels: Record<string, number>, config: RobotConfig) => Record<string, number>;
    /** Component records for a configuration (tool name and Parts Explorer link follow the chosen tool). */
    componentsFor?: (config: RobotConfig) => ComponentDef[];
    /** Camera azimuth (degrees) that looks at the front of the robot. */
    frontAzimuthDeg: number;
}

/** What a model file builds: the catalogue adds the robot type and detail level when they are not set here. */
export type RobotModelSource = Omit<RobotModelDef, 'robotType' | 'detail'> & Partial<Pick<RobotModelDef, 'robotType' | 'detail'>>;
