/**
 * Build & Repair Bench: the task engine. Pure, deterministic and sector-neutral.
 *
 * It runs any workflow of a BenchConfig: it keeps the configuration of the equipment, checks
 * every action against the sequence, the tools on the bench and the configured compatibility
 * rules, and decides when the work is complete. A workflow is never complete because it was
 * opened: every step has to be carried out and accepted.
 */

import type { AttributeValue, BenchConfig, ComponentDef, DerivedDef, EquipmentDef, RequirementDef, RuleDef, RuleOp, SlotDef, StepDef, ToolDef, WorkflowDef } from './types';

export type Configuration = Record<string, string | null>;

export interface Feedback {
    kind: 'ok' | 'error' | 'info';
    title: string;
    messages: string[];
}

export interface LogEntry {
    ok: boolean;
    text: string;
}

export interface RunState {
    workflowId: string;
    config: Configuration;
    /** The configuration when the work began. */
    startConfig: Configuration;
    /** Ids of the steps done, in order. */
    done: string[];
    /** Tools and materials the learner has put on the bench. */
    tools: string[];
    /** Present values of adjustable items. */
    adjust: Record<string, number>;
    /** Actions that were refused. */
    mistakes: number;
    feedback: Feedback | null;
    log: LogEntry[];
    status: 'in-progress' | 'completed';
}

export type RunAction =
    | { type: 'toggle-tool'; toolId: string }
    | { type: 'step'; stepId: string; componentId?: string; answer?: string }
    | { type: 'set-adjust'; itemId: string; value: number }
    | { type: 'fit'; slotId: string; componentId: string }
    | { type: 'remove'; slotId: string }
    | { type: 'finish' };

/* ---------------- Look-ups ---------------- */

export const getWorkflow = (config: BenchConfig, id: string): WorkflowDef | undefined => config.workflows.find((w) => w.id === id);
export const getEquipment = (config: BenchConfig, id: string): EquipmentDef | undefined => config.equipment.find((e) => e.id === id);
export const getComponent = (config: BenchConfig, id: string | null | undefined): ComponentDef | undefined => (id ? config.components.find((c) => c.id === id) : undefined);
export const getTool = (config: BenchConfig, id: string): ToolDef | undefined => config.tools.find((t) => t.id === id);
const slotOf = (equipment: EquipmentDef, id: string): SlotDef | undefined => equipment.slots.find((s) => s.id === id);

/* ---------------- Rules ---------------- */

function compare(left: AttributeValue, op: RuleOp, right: AttributeValue): boolean {
    switch (op) {
        case 'eq':
            return left === right;
        case 'lte':
            return typeof left === 'number' && typeof right === 'number' && left <= right;
        case 'gte':
            return typeof left === 'number' && typeof right === 'number' && left >= right;
        case 'in':
            return String(right).split('|').includes(String(left));
    }
}

/** true: satisfied. false: broken. null: not applicable yet (one side is absent). */
export function evaluateRule(config: BenchConfig, equipment: EquipmentDef, configuration: Configuration, rule: RuleDef): boolean | null {
    const left = getComponent(config, configuration[rule.slotId])?.attributes[rule.attribute];
    const ref = rule.ref;
    const right = ref.from === 'equipment' ? equipment.attributes[ref.key] : ref.from === 'value' ? ref.value : getComponent(config, configuration[ref.slotId])?.attributes[ref.attribute];
    if (left === undefined || right === undefined) return null;
    return compare(left, rule.op, right);
}

/** Messages of every rule the configuration breaks. With slotId: only rules that involve that slot. */
export function ruleIssues(config: BenchConfig, workflow: WorkflowDef, configuration: Configuration, slotId?: string): string[] {
    const equipment = getEquipment(config, workflow.equipmentId)!;
    return workflow.rules.filter((r) => !slotId || r.slotId === slotId || (r.ref.from === 'slot' && r.ref.slotId === slotId)).filter((r) => evaluateRule(config, equipment, configuration, r) === false).map((r) => r.message);
}

const sumOver = (config: BenchConfig, configuration: Configuration, part: { slotIds: string[]; attribute: string } | undefined): number => (part ? part.slotIds.reduce((sum, id) => sum + (Number(getComponent(config, configuration[id])?.attributes[part.attribute]) || 0), 0) : 0);

export function computeDerived(config: BenchConfig, equipment: EquipmentDef, configuration: Configuration, derived: DerivedDef): number {
    const base = typeof derived.base === 'number' ? derived.base : Number(equipment.attributes[derived.base.equipment]) || 0;
    return Math.round((base + sumOver(config, configuration, derived.add) - sumOver(config, configuration, derived.subtract)) * 1000) / 1000;
}

export interface DerivedValue {
    id: string;
    label: string;
    unit: string;
    value: number;
    practiceSimulation: boolean;
}

export function getDerivedValues(config: BenchConfig, workflow: WorkflowDef, configuration: Configuration): DerivedValue[] {
    const equipment = getEquipment(config, workflow.equipmentId)!;
    return workflow.derived.map((d) => ({ id: d.id, label: d.label, unit: d.unit, value: computeDerived(config, equipment, configuration, d), practiceSimulation: d.practiceSimulation }));
}

export function requirementMet(config: BenchConfig, workflow: WorkflowDef, configuration: Configuration, requirement: RequirementDef): boolean {
    const equipment = getEquipment(config, workflow.equipmentId)!;
    const left = requirement.left;
    const value = 'derived' in left ? (() => { const d = workflow.derived.find((x) => x.id === left.derived); return d ? computeDerived(config, equipment, configuration, d) : undefined; })() : getComponent(config, configuration[left.slotId])?.attributes[left.attribute];
    return value !== undefined && compare(value, requirement.op, requirement.value);
}

/** Why a component may not be fitted to a slot now. Empty when it may. */
export function fitIssues(config: BenchConfig, workflow: WorkflowDef, configuration: Configuration, slotId: string, componentId: string): string[] {
    const equipment = getEquipment(config, workflow.equipmentId)!;
    const slot = slotOf(equipment, slotId);
    const component = getComponent(config, componentId);
    if (!slot) return ['That place does not exist on this equipment.'];
    if (!component || !workflow.candidateIds.includes(componentId)) return ['That component is not on the bench.'];
    if (configuration[slotId]) return [`${slot.name} is still occupied. Remove what is fitted first.`];
    if (Object.entries(configuration).some(([id, fitted]) => id !== slotId && fitted === componentId)) return [`${component.name} is already fitted elsewhere.`];
    if (component.kind !== slot.accepts) return [`${slot.name} takes a component of the kind "${slot.accepts}". ${component.name} is a "${component.kind}".`];
    const missing = slot.dependsOn.filter((id) => !configuration[id]).map((id) => slotOf(equipment, id)?.name ?? id);
    if (missing.length) return [`Fit this first: ${missing.join(', ')}.`];
    return ruleIssues(config, workflow, { ...configuration, [slotId]: componentId }, slotId);
}

/** Why the component in a slot may not be removed now. Empty when it may. */
export function removeIssues(config: BenchConfig, workflow: WorkflowDef, configuration: Configuration, slotId: string): string[] {
    const equipment = getEquipment(config, workflow.equipmentId)!;
    const slot = slotOf(equipment, slotId);
    if (!slot) return ['That place does not exist on this equipment.'];
    if (!configuration[slotId]) return [`Nothing is fitted at ${slot.name}.`];
    const holding = equipment.slots.filter((s) => s.dependsOn.includes(slotId) && configuration[s.id]).map((s) => s.name);
    return holding.length ? [`Remove this first: ${holding.join(', ')}.`] : [];
}

/** Everything that is wrong with a configuration as a finished result. */
export function finishIssues(config: BenchConfig, workflow: WorkflowDef, configuration: Configuration, tools: string[]): string[] {
    const equipment = getEquipment(config, workflow.equipmentId)!;
    const issues: string[] = [];
    const empty = equipment.slots.filter((s) => s.required && !configuration[s.id]).map((s) => s.name);
    if (empty.length) issues.push(`Nothing is fitted at: ${empty.join(', ')}.`);
    issues.push(...ruleIssues(config, workflow, configuration));
    for (const r of workflow.requirements) if (!requirementMet(config, workflow, configuration, r)) issues.push(r.message);
    const missingTools = workflow.toolIds.filter((id) => !tools.includes(id)).map((id) => getTool(config, id)?.name ?? id);
    if (missingTools.length) issues.push(`Not on the bench: ${missingTools.join(', ')}.`);
    return issues;
}

/* ---------------- Runs ---------------- */

export function startRun(config: BenchConfig, workflowId: string): RunState | null {
    const workflow = getWorkflow(config, workflowId);
    const equipment = workflow && getEquipment(config, workflow.equipmentId);
    if (!workflow || !equipment) return null;
    const startConfig: Configuration = Object.fromEntries(equipment.slots.map((s) => [s.id, workflow.start === 'empty' ? null : (equipment.initial[s.id] ?? null)]));
    const adjust: Record<string, number> = {};
    for (const step of workflow.steps) if (step.type === 'adjust') for (const item of step.items) adjust[item.id] = item.start;
    return { workflowId, config: startConfig, startConfig, done: [], tools: [], adjust, mistakes: 0, feedback: null, log: [], status: 'in-progress' };
}

/** The step the learner is on, or null when every step is done (or the workflow has none). */
export function currentStep(config: BenchConfig, run: RunState): StepDef | null {
    return getWorkflow(config, run.workflowId)?.steps.find((s) => !run.done.includes(s.id)) ?? null;
}

/** The functions a learner may choose from when identifying a component: one per component fitted at the start. */
export function identifyOptions(config: BenchConfig, run: RunState): { id: string; label: string }[] {
    return Object.values(run.startConfig)
        .map((id) => getComponent(config, id))
        .filter((c): c is ComponentDef => !!c)
        .map((c) => ({ id: c.id, label: c.function }))
        .sort((a, b) => a.label.localeCompare(b.label));
}

const refuse = (run: RunState, title: string, messages: string[]): RunState => ({ ...run, mistakes: run.mistakes + 1, feedback: { kind: 'error', title, messages }, log: [...run.log, { ok: false, text: `${title}: ${messages.join(' ')}` }] });
const accept = (run: RunState, title: string, messages: string[], change: Partial<RunState> = {}): RunState => ({ ...run, ...change, feedback: { kind: 'ok', title, messages }, log: [...run.log, { ok: true, text: title }] });

function doStep(config: BenchConfig, workflow: WorkflowDef, run: RunState, action: Extract<RunAction, { type: 'step' }>): RunState {
    const step = workflow.steps.find((s) => s.id === action.stepId);
    if (!step || run.done.includes(step.id)) return run;
    const next = currentStep(config, run)!;
    if (next.id !== step.id) return refuse(run, 'Not yet', [`This comes first: ${next.title}.`]);
    const missing = (step.toolIds ?? []).filter((id) => !run.tools.includes(id)).map((id) => getTool(config, id)?.name ?? id);
    if (missing.length) return refuse(run, 'Something is missing from the bench', [`This step needs: ${missing.join(', ')}.`]);
    let configuration = run.config;
    switch (step.type) {
        case 'confirm':
            break;
        case 'remove': {
            const issues = removeIssues(config, workflow, configuration, step.slotId);
            if (issues.length) return refuse(run, 'It cannot be removed', issues);
            configuration = { ...configuration, [step.slotId]: null };
            break;
        }
        case 'fit': {
            if (!action.componentId) return refuse(run, 'Nothing chosen', ['Choose a component from the bench.']);
            const issues = fitIssues(config, workflow, configuration, step.slotId, action.componentId);
            if (issues.length) return refuse(run, `${getComponent(config, action.componentId)?.name ?? 'That component'} does not fit`, issues);
            configuration = { ...configuration, [step.slotId]: action.componentId };
            // In a guided workflow the choice is final, so what the job requires of this place is checked now.
            const slotId = step.slotId;
            const unmet = workflow.requirements.filter((r) => 'slotId' in r.left && r.left.slotId === slotId && !requirementMet(config, workflow, configuration, r)).map((r) => r.message);
            if (unmet.length) return refuse(run, `${getComponent(config, action.componentId)?.name ?? 'That component'} does not suit the job`, unmet);
            break;
        }
        case 'choice':
            if (!action.answer) return refuse(run, 'No answer', ['Choose an answer.']);
            if (action.answer !== step.correct) return refuse(run, 'Not correct', ['Think about what the step is for, then choose again.']);
            break;
        case 'identify': {
            if (!action.answer) return refuse(run, 'No answer', ['Choose the function of the component.']);
            const fitted = configuration[step.slotId] ?? run.startConfig[step.slotId];
            if (action.answer !== fitted) return refuse(run, 'Not correct', ['That is the function of another component. Look at what this one is joined to.']);
            break;
        }
        case 'adjust': {
            const off = step.items.filter((item) => Math.abs(run.adjust[item.id] - item.target) > item.tolerance + 1e-9).map((item) => item.label);
            if (off.length) return refuse(run, 'Not within tolerance', [`Still outside its tolerance: ${off.join(', ')}.`]);
            break;
        }
    }
    const done = [...run.done, step.id];
    const completed = done.length === workflow.steps.length;
    // The last step also has to leave a valid result.
    if (completed) {
        const issues = finishIssues(config, workflow, configuration, [...workflow.toolIds]);
        if (issues.length) return refuse(run, 'The result is not valid', issues);
    }
    return accept(run, `Done: ${step.title}`, [step.explanation], { config: configuration, done, status: completed ? 'completed' : 'in-progress' });
}

export function runReducer(config: BenchConfig, run: RunState, action: RunAction): RunState {
    const workflow = getWorkflow(config, run.workflowId);
    if (!workflow || run.status !== 'in-progress') return run;
    switch (action.type) {
        case 'toggle-tool':
            if (!getTool(config, action.toolId)) return run;
            return { ...run, tools: run.tools.includes(action.toolId) ? run.tools.filter((t) => t !== action.toolId) : [...run.tools, action.toolId] };
        case 'set-adjust': {
            const item = workflow.steps.flatMap((s) => (s.type === 'adjust' ? s.items : [])).find((i) => i.id === action.itemId);
            if (!item || !Number.isFinite(action.value)) return run;
            return { ...run, adjust: { ...run.adjust, [item.id]: Math.min(item.max, Math.max(item.min, action.value)) } };
        }
        case 'step':
            return doStep(config, workflow, run, action);
        case 'fit': {
            if (workflow.mode !== 'free') return run;
            const issues = fitIssues(config, workflow, run.config, action.slotId, action.componentId);
            const name = getComponent(config, action.componentId)?.name ?? 'That component';
            if (issues.length) return refuse(run, `${name} does not fit`, issues);
            return accept(run, `Fitted: ${name}`, [], { config: { ...run.config, [action.slotId]: action.componentId } });
        }
        case 'remove': {
            if (workflow.mode !== 'free') return run;
            const issues = removeIssues(config, workflow, run.config, action.slotId);
            if (issues.length) return refuse(run, 'It cannot be removed', issues);
            const name = getComponent(config, run.config[action.slotId])?.name ?? 'Component';
            return accept(run, `Removed: ${name}`, [], { config: { ...run.config, [action.slotId]: null } });
        }
        case 'finish': {
            if (workflow.mode !== 'free') return run;
            const issues = finishIssues(config, workflow, run.config, run.tools);
            if (issues.length) return refuse(run, 'The result is not valid yet', issues);
            return accept(run, 'The configuration is valid', ['Every place is filled, every rule is satisfied and every requirement is met.'], { status: 'completed' });
        }
    }
}

/** Progress of a run in whole percent. A free workflow counts its filled required places. */
export function runProgress(config: BenchConfig, run: RunState): number {
    if (run.status === 'completed') return 100;
    const workflow = getWorkflow(config, run.workflowId)!;
    if (workflow.mode === 'guided') return Math.floor((run.done.length / workflow.steps.length) * 100);
    const required = getEquipment(config, workflow.equipmentId)!.slots.filter((s) => s.required);
    return Math.min(95, Math.floor((required.filter((s) => run.config[s.id]).length / Math.max(1, required.length)) * 95));
}

export interface RunSummary {
    completed: boolean;
    stepsDone: number;
    stepsTotal: number;
    mistakes: number;
    configuration: { slot: string; component: string }[];
    derived: DerivedValue[];
    requirements: { description: string; met: boolean }[];
}

export function getRunSummary(config: BenchConfig, run: RunState): RunSummary {
    const workflow = getWorkflow(config, run.workflowId)!;
    const equipment = getEquipment(config, workflow.equipmentId)!;
    return {
        completed: run.status === 'completed',
        stepsDone: run.done.length,
        stepsTotal: workflow.steps.length,
        mistakes: run.mistakes,
        configuration: equipment.slots.map((s) => ({ slot: s.name, component: getComponent(config, run.config[s.id])?.name ?? 'Empty' })),
        derived: getDerivedValues(config, workflow, run.config),
        requirements: workflow.requirements.map((r) => ({ description: r.description, met: requirementMet(config, workflow, run.config, r) })),
    };
}

/* ---------------- Bench state and progress ---------------- */

export interface WorkflowProgress {
    attempts: number;
    completions: number;
    /** Fewest refused actions in a completed attempt. */
    fewestMistakes: number | null;
    lastCompletedAt: string | null;
}

export type BenchProgress = Record<string, WorkflowProgress>;

export interface BenchState {
    run: RunState | null;
    progress: BenchProgress;
}

export type BenchAction = { type: 'start'; workflowId: string } | { type: 'run'; action: RunAction; at: string } | { type: 'leave' } | { type: 'load-progress'; progress: BenchProgress };

export const createBench = (progress: BenchProgress = {}): BenchState => ({ run: null, progress });
const EMPTY: WorkflowProgress = { attempts: 0, completions: 0, fewestMistakes: null, lastCompletedAt: null };

export function benchReducer(config: BenchConfig, state: BenchState, action: BenchAction): BenchState {
    switch (action.type) {
        case 'load-progress':
            return { ...state, progress: action.progress };
        case 'leave':
            return state.run ? { ...state, run: null } : state;
        case 'start': {
            const run = startRun(config, action.workflowId);
            if (!run) return state;
            const before = state.progress[action.workflowId] ?? EMPTY;
            return { run, progress: { ...state.progress, [action.workflowId]: { ...before, attempts: before.attempts + 1 } } };
        }
        case 'run': {
            if (!state.run) return state;
            const run = runReducer(config, state.run, action.action);
            if (run === state.run) return state;
            if (run.status !== 'completed' || state.run.status === 'completed') return { ...state, run };
            const before = state.progress[run.workflowId] ?? EMPTY;
            return { run, progress: { ...state.progress, [run.workflowId]: { ...before, completions: before.completions + 1, fewestMistakes: before.fewestMistakes === null ? run.mistakes : Math.min(before.fewestMistakes, run.mistakes), lastCompletedAt: action.at } } };
        }
    }
}

/** Reads stored progress, dropping anything malformed or for a workflow the configuration does not have. */
export function parseStoredProgress(config: BenchConfig, raw: string | null): BenchProgress {
    if (!raw) return {};
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        return {};
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
    const progress: BenchProgress = {};
    for (const [id, value] of Object.entries(data as Record<string, unknown>)) {
        if (!getWorkflow(config, id) || !value || typeof value !== 'object') continue;
        const p = value as Record<string, unknown>;
        if (!count(p.attempts) || !count(p.completions) || p.completions > p.attempts) continue;
        if (!(p.fewestMistakes === null || count(p.fewestMistakes)) || !(p.lastCompletedAt === null || typeof p.lastCompletedAt === 'string')) continue;
        if ((p.completions === 0) !== (p.lastCompletedAt === null)) continue;
        progress[id] = { attempts: p.attempts, completions: p.completions, fewestMistakes: p.fewestMistakes as number | null, lastCompletedAt: p.lastCompletedAt as string | null };
    }
    return progress;
}

interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

export class BrowserBenchStore {
    constructor(
        private readonly config: BenchConfig,
        private readonly key: string,
        private readonly storage: KeyValueStorage | null = typeof window === 'undefined' ? null : window.localStorage
    ) {}
    load(): BenchProgress {
        return this.storage ? parseStoredProgress(this.config, this.storage.getItem(this.key)) : {};
    }
    save(progress: BenchProgress): void {
        this.storage?.setItem(this.key, JSON.stringify(progress));
    }
    clear(): void {
        this.storage?.removeItem(this.key);
    }
}

/* ---------------- Validation of a sector configuration ---------------- */

/** Structural check of what a sector supplies. Returns the problems found. */
export function validateBenchConfig(config: BenchConfig): string[] {
    const problems: string[] = [];
    const unique = (label: string, ids: string[]) => {
        if (new Set(ids).size !== ids.length) problems.push(`Two ${label} share an id.`);
    };
    unique('components', config.components.map((c) => c.id));
    unique('pieces of equipment', config.equipment.map((e) => e.id));
    unique('tools', config.tools.map((t) => t.id));
    unique('workflows', config.workflows.map((w) => w.id));
    const componentIds = new Set(config.components.map((c) => c.id));
    const toolIds = new Set(config.tools.map((t) => t.id));
    for (const e of config.equipment) {
        const slotIds = new Set(e.slots.map((s) => s.id));
        unique(`places of ${e.id}`, e.slots.map((s) => s.id));
        for (const s of e.slots) {
            for (const id of [...s.dependsOn, ...s.connections.map((c) => c.slotId)]) if (!slotIds.has(id)) problems.push(`${e.id}/${s.id} refers to a place that does not exist: ${id}.`);
            const fitted = e.initial[s.id];
            if (fitted && !componentIds.has(fitted)) problems.push(`${e.id}/${s.id} starts with an unknown component: ${fitted}.`);
            if (fitted && getComponent(config, fitted)!.kind !== s.accepts) problems.push(`${e.id}/${s.id} starts with a component of the wrong kind.`);
        }
    }
    for (const w of config.workflows) {
        const equipment = getEquipment(config, w.equipmentId);
        if (!equipment) {
            problems.push(`${w.id}: unknown equipment ${w.equipmentId}.`);
            continue;
        }
        const slotIds = new Set(equipment.slots.map((s) => s.id));
        for (const id of w.candidateIds) if (!componentIds.has(id)) problems.push(`${w.id}: unknown component ${id}.`);
        for (const id of w.toolIds) if (!toolIds.has(id)) problems.push(`${w.id}: unknown tool ${id}.`);
        if (w.mode === 'guided' && !w.steps.length) problems.push(`${w.id}: a guided workflow needs steps.`);
        unique(`steps of ${w.id}`, w.steps.map((s) => s.id));
        for (const s of w.steps) {
            for (const id of s.toolIds ?? []) if (!w.toolIds.includes(id)) problems.push(`${w.id}/${s.id}: tool ${id} is not in the tool list of the workflow.`);
            if ((s.type === 'remove' || s.type === 'fit' || s.type === 'identify') && !slotIds.has(s.slotId)) problems.push(`${w.id}/${s.id}: unknown place ${s.slotId}.`);
            if (s.type === 'choice' && !s.options.some((o) => o.id === s.correct)) problems.push(`${w.id}/${s.id}: the correct answer is not among the options.`);
            if (s.type === 'adjust') for (const i of s.items) if (!(i.min <= i.target && i.target <= i.max && i.tolerance >= 0 && i.step > 0)) problems.push(`${w.id}/${s.id}/${i.id}: the target is outside the range.`);
        }
        for (const r of w.rules) {
            if (!slotIds.has(r.slotId)) problems.push(`${w.id}/${r.id}: unknown place ${r.slotId}.`);
            if (r.ref.from === 'slot' && !slotIds.has(r.ref.slotId)) problems.push(`${w.id}/${r.id}: unknown place ${r.ref.slotId}.`);
            if (r.ref.from === 'equipment' && !(r.ref.key in equipment.attributes)) problems.push(`${w.id}/${r.id}: the equipment has no value "${r.ref.key}".`);
        }
        for (const q of w.requirements) if ('derived' in q.left && !w.derived.some((d) => d.id === (q.left as { derived: string }).derived)) problems.push(`${w.id}/${q.id}: unknown calculated figure.`);
        if (!w.review.note.trim()) problems.push(`${w.id}: the review note is empty.`);
    }
    return problems;
}
