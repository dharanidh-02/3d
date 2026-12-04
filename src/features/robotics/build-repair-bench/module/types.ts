/**
 * Build & Repair Bench: the content format. Sector-neutral.
 *
 * Everything a sector shows on the bench is data in this format: its equipment, the places
 * where components fit, the components, the tools, the activities with their steps, and the
 * rules that decide whether a component may be fitted. The screen and the engine in this
 * folder contain no sector words and import nothing from a sector folder.
 */

export type Evidence = 'Verified' | 'Inferred' | 'Generic';

export interface BenchSource {
    document: string;
    section: string;
    page: number;
    /** Text that appears on the cited page. */
    match: string;
}

export type AttributeValue = string | number;

export interface ComponentDef {
    id: string;
    name: string;
    /** What sort of component it is. A slot accepts components of one kind. */
    kind: string;
    description: string;
    /** What it does in the equipment, in one sentence. */
    function: string;
    /** Values the compatibility rules and the calculated figures read. */
    attributes: Record<string, AttributeValue>;
    /** What the learner is shown. */
    specs: { label: string; value: string; practiceSimulation: boolean }[];
    /** A page with more about this component, when there is one. */
    link?: { label: string; href: string };
    evidence: Evidence;
    sources: BenchSource[];
}

/** A place on the equipment where one component fits. */
export interface SlotDef {
    id: string;
    name: string;
    description: string;
    /** The kind of component it takes. */
    accepts: string;
    required: boolean;
    /** Slots that must be filled before this one can be (the assembly order). */
    dependsOn: string[];
    /** Slots this one is joined to, with the kind of joint. */
    connections: { slotId: string; by: string }[];
}

export interface EquipmentDef {
    id: string;
    name: string;
    description: string;
    slots: SlotDef[];
    /** What is fitted before any work is done. */
    initial: Record<string, string | null>;
    /** Values of the equipment itself that the rules read. */
    attributes: Record<string, AttributeValue>;
    specs: { label: string; value: string; practiceSimulation: boolean }[];
}

export interface ToolDef {
    id: string;
    name: string;
    kind: 'tool' | 'material';
    description: string;
}

export type RuleOp = 'eq' | 'lte' | 'gte' | 'in';

/** Where the right-hand side of a rule comes from. */
export type RuleRef = { from: 'equipment'; key: string } | { from: 'slot'; slotId: string; attribute: string } | { from: 'value'; value: AttributeValue };

/** A compatibility rule for the component in one slot. Skipped while either side is absent. */
export interface RuleDef {
    id: string;
    slotId: string;
    attribute: string;
    op: RuleOp;
    ref: RuleRef;
    /** Shown when the rule is broken. */
    message: string;
}

/** A figure calculated from the configuration: base, plus and minus attribute sums over slots. */
export interface DerivedDef {
    id: string;
    label: string;
    unit: string;
    base: number | { equipment: string };
    add?: { slotIds: string[]; attribute: string };
    subtract?: { slotIds: string[]; attribute: string };
    practiceSimulation: boolean;
}

/** Something the finished configuration must satisfy. */
export interface RequirementDef {
    id: string;
    description: string;
    left: { derived: string } | { slotId: string; attribute: string };
    op: RuleOp;
    value: AttributeValue;
    message: string;
}

export interface AdjustItem {
    id: string;
    label: string;
    unit: string;
    start: number;
    target: number;
    tolerance: number;
    min: number;
    max: number;
    step: number;
}

interface StepBase {
    id: string;
    title: string;
    instruction: string;
    /** Shown once the step is done. */
    explanation: string;
    /** Tools and materials that must be on the bench for this step. */
    toolIds?: string[];
}

export type StepDef =
    /** A check the learner carries out and confirms. */
    | (StepBase & { type: 'confirm' })
    | (StepBase & { type: 'remove'; slotId: string })
    | (StepBase & { type: 'fit'; slotId: string })
    | (StepBase & { type: 'choice'; options: { id: string; label: string }[]; correct: string })
    /** Name the function of the component in a slot. */
    | (StepBase & { type: 'identify'; slotId: string })
    /** Bring each value to its target within its tolerance. */
    | (StepBase & { type: 'adjust'; items: AdjustItem[] });

export type ReviewStatus = 'pending-review' | 'approved';

export interface WorkflowDef {
    id: string;
    /** The kind of activity, as the sector names it. */
    activity: string;
    title: string;
    summary: string;
    objective: string;
    equipmentId: string;
    /** guided: fixed steps in order. free: the learner fits and removes components, then asks for the check. */
    mode: 'guided' | 'free';
    /** The configuration the work starts from. */
    start: 'initial' | 'empty';
    /** Tools and materials the activity needs. */
    toolIds: string[];
    /** Components on the bench that may be fitted. */
    candidateIds: string[];
    steps: StepDef[];
    rules: RuleDef[];
    derived: DerivedDef[];
    requirements: RequirementDef[];
    /** Has a qualified person reviewed this content? */
    review: { status: ReviewStatus; note: string };
    evidence: Evidence;
    sources: BenchSource[];
}

export interface BenchNote {
    id: string;
    title: string;
    text: string;
    evidence: Evidence;
    sources: BenchSource[];
}

/** Everything one sector supplies. */
export interface BenchConfig {
    title: string;
    description: string;
    /** The statement that this is a simulation, shown at the top. */
    notice: string;
    /** What the simulation is not. */
    boundaries: string[];
    equipment: EquipmentDef[];
    components: ComponentDef[];
    tools: ToolDef[];
    workflows: WorkflowDef[];
    notes: BenchNote[];
}
