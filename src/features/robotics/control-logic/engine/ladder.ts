/**
 * Task 10 Control Logic Lab: Ladder Logic model, compiler, power-flow trace and edit operations.
 *
 * A rung is a row of GROUPS in series. A group is one or more BRANCHES in parallel. A branch
 * is a row of contacts (or comparisons) in series. So a rung reads:
 *     (branch OR branch ...) AND (branch OR branch ...) ... -> outputs
 * This covers series logic, parallel logic and the usual seal-in circuit. Nested parallel
 * branches inside a branch are not supported.
 *
 * SUPPORTED INSTRUCTIONS: normally open contact, normally closed contact, comparison,
 * output coil, set coil, reset coil, TON, TOF, CTU.
 * The rung compiles to the same Program the Structured Text compiler produces.
 */

import { CompileError, checkProgram, isBlockType, symbolTable, usageDiagnostics, type CompileResult, type Diagnostic, type Expr, type Program, type Statement, type VariableDeclaration } from './program';
import { parseExpression } from './structuredText';

export type LadderElement = { id: string; kind: 'contact'; variable: string; negated: boolean } | { id: string; kind: 'compare'; expression: string };

export interface LadderBranch {
    id: string;
    elements: LadderElement[];
}

export interface LadderGroup {
    id: string;
    branches: LadderBranch[];
}

export type LadderOutput =
    | { id: string; kind: 'coil' | 'set' | 'reset'; variable: string }
    | { id: string; kind: 'TON' | 'TOF'; instance: string; presetMs: number }
    | { id: string; kind: 'CTU'; instance: string; preset: number; resetVariable: string | null };

export interface LadderRung {
    id: string;
    comment: string;
    groups: LadderGroup[];
    outputs: LadderOutput[];
}

export interface LadderProgram {
    rungs: LadderRung[];
}

export const LADDER_INSTRUCTIONS: { symbol: string; name: string; description: string }[] = [
    { symbol: '-| |-', name: 'Normally open contact', description: 'Passes power when its variable is TRUE.' },
    { symbol: '-|/|-', name: 'Normally closed contact', description: 'Passes power when its variable is FALSE.' },
    { symbol: '-[ ]-', name: 'Comparison', description: 'Passes power when a comparison such as C1.CV >= 5 is TRUE.' },
    { symbol: '-( )-', name: 'Output coil', description: 'Its variable follows the rung: TRUE with power, FALSE without.' },
    { symbol: '-(S)-', name: 'Set coil', description: 'With power, its variable becomes TRUE and stays TRUE.' },
    { symbol: '-(R)-', name: 'Reset coil', description: 'With power, its variable becomes FALSE.' },
    { symbol: 'TON', name: 'On-delay timer', description: 'Q becomes TRUE after the rung has had power for the preset time.' },
    { symbol: 'TOF', name: 'Off-delay timer', description: 'Q stays TRUE for the preset time after the rung loses power.' },
    { symbol: 'CTU', name: 'Up counter', description: 'Counts each time the rung gains power; Q is TRUE at the preset count.' },
];

const TRUE: Expr = { kind: 'literal', type: 'BOOL', value: true };

/** A contact reads a BOOL variable or a timer/counter output such as T1.Q. */
function reference(name: string): Expr {
    const [instance, member, extra] = name.split('.');
    if (!name.trim() || extra !== undefined) throw new CompileError('Choose a variable for this contact.');
    return member !== undefined ? { kind: 'member', instance, member: member.toUpperCase() } : { kind: 'variable', name };
}

export function elementExpression(element: LadderElement): Expr {
    if (element.kind === 'contact') {
        const ref = reference(element.variable);
        return element.negated ? { kind: 'not', operand: ref } : ref;
    }
    if (!element.expression.trim()) throw new CompileError('Enter a comparison, for example C1.CV >= 5.');
    const expr = parseExpression(element.expression);
    if (expr.kind !== 'binary' || !['=', '<>', '<', '>', '<=', '>='].includes(expr.operator)) throw new CompileError(`"${element.expression}" is not a comparison. Use =, <>, <, >, <= or >=.`);
    return expr;
}

const all = (parts: Expr[], operator: 'AND' | 'OR'): Expr => (parts.length ? parts.reduce((left, right) => ({ kind: 'binary', operator, left, right })) : TRUE);

/** The condition of a rung: groups ANDed, branches ORed, elements ANDed. An empty branch is a plain wire. */
export function rungCondition(rung: LadderRung): Expr {
    return all(rung.groups.map((g) => all(g.branches.map((b) => all(b.elements.map(elementExpression), 'AND')), 'OR')), 'AND');
}

function outputStatement(output: LadderOutput, condition: Expr, rungId: string): Statement {
    switch (output.kind) {
        case 'coil':
            if (!output.variable) throw new CompileError('Choose a variable for the coil.');
            return { kind: 'assign', target: output.variable, value: condition, rungId };
        case 'set':
        case 'reset':
            if (!output.variable) throw new CompileError(`Choose a variable for the ${output.kind} coil.`);
            return { kind: output.kind, target: output.variable, condition, rungId };
        case 'TON':
        case 'TOF':
            if (!output.instance) throw new CompileError(`Choose a ${output.kind} instance.`);
            if (!(output.presetMs >= 0)) throw new CompileError('The timer preset must be zero or more.');
            return { kind: 'call', instance: output.instance, block: output.kind, inputs: { IN: condition, PT: { kind: 'literal', type: 'TIME', value: output.presetMs } }, rungId };
        case 'CTU':
            if (!output.instance) throw new CompileError('Choose a CTU instance.');
            if (!Number.isInteger(output.preset) || output.preset < 0) throw new CompileError('The counter preset must be a whole number, zero or more.');
            return { kind: 'call', instance: output.instance, block: 'CTU', inputs: { CU: condition, R: output.resetVariable ? reference(output.resetVariable) : { kind: 'literal', type: 'BOOL', value: false }, PV: { kind: 'literal', type: 'INT', value: output.preset } }, rungId };
    }
}

export function compileLadder(ladder: LadderProgram, variables: VariableDeclaration[]): CompileResult {
    const diagnostics: Diagnostic[] = [];
    const statements: Statement[] = [];
    const coils = new Map<string, number>();
    ladder.rungs.forEach((rung, index) => {
        const label = `Rung ${index + 1}`;
        if (!rung.outputs.length) {
            diagnostics.push({ severity: 'error', message: `${label} has no output. Add a coil, timer or counter.`, rungId: rung.id });
            return;
        }
        try {
            const condition = rungCondition(rung);
            for (const output of rung.outputs) {
                statements.push(outputStatement(output, condition, rung.id));
                if (output.kind === 'coil') {
                    if (coils.has(output.variable)) diagnostics.push({ severity: 'warning', message: `${label}: "${output.variable}" is also driven by an output coil in rung ${coils.get(output.variable)}. The later rung decides its value.`, rungId: rung.id });
                    coils.set(output.variable, index + 1);
                }
            }
        } catch (e) {
            if (!(e instanceof CompileError)) throw e;
            diagnostics.push({ severity: 'error', message: `${label}: ${e.message}`, rungId: rung.id });
        }
    });
    const program: Program = { statements };
    const rungNumber = (id?: string) => ladder.rungs.findIndex((r) => r.id === id) + 1;
    for (const d of checkProgram(program, symbolTable(variables))) diagnostics.push({ ...d, message: d.rungId ? `Rung ${rungNumber(d.rungId)}: ${d.message}` : d.message });
    if (!ladder.rungs.length) diagnostics.push({ severity: 'warning', message: 'The program has no rungs.' });
    diagnostics.push(...usageDiagnostics(program, variables));
    const ok = !diagnostics.some((d) => d.severity === 'error');
    return { ok, program: ok ? program : null, variables, diagnostics };
}

/* ---------------- Power flow ---------------- */

export interface RungTrace {
    power: boolean;
    groups: { power: boolean; branches: { power: boolean; elements: boolean[] }[] }[];
}

/**
 * Power flow through a rung for the given evaluator (the PLC memory after the last scan).
 * An element that cannot be evaluated (not configured yet) is shown without power.
 */
export function traceRung(rung: LadderRung, evaluateBool: (expr: Expr) => boolean): RungTrace {
    const safe = (element: LadderElement): boolean => {
        try {
            return evaluateBool(elementExpression(element)) === true;
        } catch {
            return false;
        }
    };
    let power = true;
    const groups = rung.groups.map((g) => {
        const branches = g.branches.map((b) => {
            const elements = b.elements.map(safe);
            return { power: elements.every(Boolean), elements };
        });
        const groupPower = power && branches.some((b) => b.power);
        power = groupPower;
        return { power: groupPower, branches };
    });
    return { power, groups };
}

/** Plain-text reading of a rung, for screen readers and logs. */
export function describeRung(rung: LadderRung): string {
    const element = (e: LadderElement) => (e.kind === 'contact' ? `${e.negated ? 'NOT ' : ''}${e.variable || '?'}` : e.expression || '?');
    const groups = rung.groups.map((g) => {
        const branches = g.branches.map((b) => (b.elements.length ? b.elements.map(element).join(' AND ') : 'TRUE'));
        return branches.length > 1 ? `(${branches.join(' OR ')})` : branches[0];
    });
    const outputs = rung.outputs.map((o) => ('variable' in o ? `${o.kind === 'coil' ? '' : `${o.kind.toUpperCase()} `}${o.variable || '?'}` : `${o.kind} ${o.instance || '?'}`));
    return `${groups.length ? groups.join(' AND ') : 'TRUE'} -> ${outputs.join(', ') || 'no output'}`;
}

/* ---------------- Edit operations (pure) ---------------- */

/** A new id that is not used anywhere in the program. */
function nextId(ladder: LadderProgram, prefix: string): string {
    const used = new Set<string>();
    for (const r of ladder.rungs) {
        used.add(r.id);
        r.outputs.forEach((o) => used.add(o.id));
        for (const g of r.groups) {
            used.add(g.id);
            for (const b of g.branches) {
                used.add(b.id);
                b.elements.forEach((e) => used.add(e.id));
            }
        }
    }
    let n = 1;
    while (used.has(`${prefix}${n}`)) n++;
    return `${prefix}${n}`;
}

const mapRung = (ladder: LadderProgram, rungId: string, fn: (rung: LadderRung) => LadderRung): LadderProgram => ({ rungs: ladder.rungs.map((r) => (r.id === rungId ? fn(r) : r)) });

export function addRung(ladder: LadderProgram): LadderProgram {
    const id = nextId(ladder, 'r');
    const withRung: LadderProgram = { rungs: [...ladder.rungs, { id, comment: '', groups: [], outputs: [] }] };
    return addGroup(withRung, id);
}

export function removeRung(ladder: LadderProgram, rungId: string): LadderProgram {
    return { rungs: ladder.rungs.filter((r) => r.id !== rungId) };
}

export function moveRung(ladder: LadderProgram, rungId: string, direction: -1 | 1): LadderProgram {
    const i = ladder.rungs.findIndex((r) => r.id === rungId);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= ladder.rungs.length) return ladder;
    const rungs = [...ladder.rungs];
    [rungs[i], rungs[j]] = [rungs[j], rungs[i]];
    return { rungs };
}

export function setRungComment(ladder: LadderProgram, rungId: string, comment: string): LadderProgram {
    return mapRung(ladder, rungId, (r) => ({ ...r, comment }));
}

/** Adds a series group with one empty branch at the end of the rung. */
export function addGroup(ladder: LadderProgram, rungId: string): LadderProgram {
    const groupId = nextId(ladder, 'g');
    const branchId = nextId(ladder, 'b');
    return mapRung(ladder, rungId, (r) => ({ ...r, groups: [...r.groups, { id: groupId, branches: [{ id: branchId, elements: [] }] }] }));
}

/** Adds a parallel branch to a group. */
export function addBranch(ladder: LadderProgram, rungId: string, groupId: string): LadderProgram {
    const id = nextId(ladder, 'b');
    return mapRung(ladder, rungId, (r) => ({ ...r, groups: r.groups.map((g) => (g.id === groupId ? { ...g, branches: [...g.branches, { id, elements: [] }] } : g)) }));
}

export function addElement(ladder: LadderProgram, rungId: string, branchId: string, kind: 'contact' | 'compare'): LadderProgram {
    const id = nextId(ladder, 'e');
    const element: LadderElement = kind === 'contact' ? { id, kind, variable: '', negated: false } : { id, kind, expression: '' };
    return mapRung(ladder, rungId, (r) => ({ ...r, groups: r.groups.map((g) => ({ ...g, branches: g.branches.map((b) => (b.id === branchId ? { ...b, elements: [...b.elements, element] } : b)) })) }));
}

export function updateElement(ladder: LadderProgram, rungId: string, elementId: string, patch: Partial<{ variable: string; negated: boolean; expression: string }>): LadderProgram {
    return mapRung(ladder, rungId, (r) => ({ ...r, groups: r.groups.map((g) => ({ ...g, branches: g.branches.map((b) => ({ ...b, elements: b.elements.map((e) => (e.id === elementId ? ({ ...e, ...patch } as LadderElement) : e)) })) })) }));
}

/** Moves an element one place left or right inside its branch. */
export function moveElement(ladder: LadderProgram, rungId: string, elementId: string, direction: -1 | 1): LadderProgram {
    return mapRung(ladder, rungId, (r) => ({
        ...r,
        groups: r.groups.map((g) => ({
            ...g,
            branches: g.branches.map((b) => {
                const i = b.elements.findIndex((e) => e.id === elementId);
                const j = i + direction;
                if (i < 0 || j < 0 || j >= b.elements.length) return b;
                const elements = [...b.elements];
                [elements[i], elements[j]] = [elements[j], elements[i]];
                return { ...b, elements };
            }),
        })),
    }));
}

export function removeElement(ladder: LadderProgram, rungId: string, elementId: string): LadderProgram {
    return mapRung(ladder, rungId, (r) => ({ ...r, groups: r.groups.map((g) => ({ ...g, branches: g.branches.map((b) => ({ ...b, elements: b.elements.filter((e) => e.id !== elementId) })) })) }));
}

/** Removes a parallel branch; a group left with no branch is removed too. */
export function removeBranch(ladder: LadderProgram, rungId: string, branchId: string): LadderProgram {
    return mapRung(ladder, rungId, (r) => ({ ...r, groups: r.groups.map((g) => ({ ...g, branches: g.branches.filter((b) => b.id !== branchId) })).filter((g) => g.branches.length > 0) }));
}

export function addOutput(ladder: LadderProgram, rungId: string, kind: LadderOutput['kind']): LadderProgram {
    const id = nextId(ladder, 'o');
    const output: LadderOutput = kind === 'TON' || kind === 'TOF' ? { id, kind, instance: '', presetMs: 1000 } : kind === 'CTU' ? { id, kind, instance: '', preset: 1, resetVariable: null } : { id, kind, variable: '' };
    return mapRung(ladder, rungId, (r) => ({ ...r, outputs: [...r.outputs, output] }));
}

export function updateOutput(ladder: LadderProgram, rungId: string, outputId: string, patch: Partial<{ variable: string; instance: string; presetMs: number; preset: number; resetVariable: string | null }>): LadderProgram {
    return mapRung(ladder, rungId, (r) => ({ ...r, outputs: r.outputs.map((o) => (o.id === outputId ? ({ ...o, ...patch } as LadderOutput) : o)) }));
}

export function removeOutput(ladder: LadderProgram, rungId: string, outputId: string): LadderProgram {
    return mapRung(ladder, rungId, (r) => ({ ...r, outputs: r.outputs.filter((o) => o.id !== outputId) }));
}

/** Names a contact may read: BOOL variables and the Q output of every timer and counter. */
export function contactChoices(variables: VariableDeclaration[]): string[] {
    return variables.flatMap((v) => (v.type === 'BOOL' ? [v.name] : isBlockType(v.type) ? [`${v.name}.Q`] : []));
}
