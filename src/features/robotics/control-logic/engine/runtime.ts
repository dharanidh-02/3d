/**
 * Task 10 Control Logic Lab: the PLC runtime. One deterministic engine executes the shared
 * Program for both Ladder Logic and Structured Text. Pure functions: every call returns a new
 * state, and time advances only by the simulated scan time.
 *
 * Scan cycle (one call of scanOnce):
 *   1. read inputs     the input panel values are copied into memory (the input image);
 *                      a change made during a scan is seen by the next scan
 *   2. execute         the program runs once, top to bottom, on memory
 *   3. write outputs   output variables are copied from memory to the output panel
 *   4. timers          advance by the simulated scan time when they are called in step 2
 *   5. record          scan number, snapshots and events are logged
 *
 * SIMPLIFICATIONS: one program, one task, a fixed simulated scan time (SCAN_TIME_MS, a
 * Practice simulation value that says nothing about a real PLC), no retentive memory, no
 * forcing, no interrupts. A runtime error puts the PLC in FAULT with every output off.
 */

import { INT_MAX, INT_MIN, isBlockType, symbolTable, typeOf, type BlockType, type DataType, type Expr, type Program, type Statement, type SymbolTable, type Value, type VariableDeclaration } from './program';

/** Simulated duration of one scan, in milliseconds. A Practice simulation value. */
export const SCAN_TIME_MS = 100;
const LOG_LIMIT = 200;

export type PlcStatus = 'stopped' | 'running' | 'fault';

export interface BlockState {
    type: BlockType;
    q: boolean;
    /** Elapsed time of a timer, in milliseconds. */
    et: number;
    /** Count of a counter. */
    cv: number;
    /** The IN or CU input at the previous call. */
    previous: boolean;
    /** Last preset passed in (PT in ms, or PV), for display. */
    preset: number;
}

export interface LogEntry {
    scan: number;
    kind: 'status' | 'output' | 'block' | 'fault' | 'input';
    message: string;
}

export interface ScanRecord {
    number: number;
    inputs: Record<string, Value>;
    outputs: Record<string, Value>;
    simulatedMs: number;
    statementsExecuted: number;
}

export interface PlcState {
    status: PlcStatus;
    scan: number;
    /** Simulated time since the PLC was started, in milliseconds. */
    elapsedMs: number;
    /** Input panel: what the simulated field devices present. */
    inputs: Record<string, Value>;
    /** Program memory: input image, internal variables and output image. */
    memory: Record<string, Value>;
    blocks: Record<string, BlockState>;
    /** Output panel: what the simulated outputs are driving. */
    outputs: Record<string, Value>;
    lastScan: ScanRecord | null;
    log: LogEntry[];
    fault: string | null;
}

export class RuntimeError extends Error {}

const defaultValue = (type: DataType): Value => (type === 'BOOL' ? false : 0);

export function createPlc(variables: VariableDeclaration[]): PlcState {
    const memory: Record<string, Value> = {};
    const blocks: Record<string, BlockState> = {};
    const inputs: Record<string, Value> = {};
    const outputs: Record<string, Value> = {};
    for (const v of variables) {
        if (isBlockType(v.type)) {
            blocks[v.name] = { type: v.type, q: false, et: 0, cv: 0, previous: false, preset: 0 };
            continue;
        }
        const value = v.initial ?? defaultValue(v.type);
        memory[v.name] = value;
        if (v.kind === 'input') inputs[v.name] = value;
        if (v.kind === 'output') outputs[v.name] = defaultValue(v.type);
    }
    return { status: 'stopped', scan: 0, elapsedMs: 0, inputs, memory, blocks, outputs, lastScan: null, log: [], fault: null };
}

const withLog = (log: LogEntry[], entries: LogEntry[]): LogEntry[] => [...log, ...entries].slice(-LOG_LIMIT);

/** Changes a simulated input. Unknown names, non-inputs and values of the wrong type are ignored. */
export function setInput(state: PlcState, variables: VariableDeclaration[], name: string, value: Value): PlcState {
    const v = variables.find((x) => x.name === name);
    if (!v || v.kind !== 'input' || isBlockType(v.type)) return state;
    const ok = v.type === 'BOOL' ? typeof value === 'boolean' : typeof value === 'number' && Number.isFinite(value) && (v.type !== 'INT' || (Number.isInteger(value) && value >= INT_MIN && value <= INT_MAX));
    if (!ok || state.inputs[name] === value) return state;
    return { ...state, inputs: { ...state.inputs, [name]: value }, log: withLog(state.log, [{ scan: state.scan, kind: 'input', message: `Input ${name} set to ${typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : value}.` }]) };
}

export function startPlc(state: PlcState): PlcState {
    if (state.status !== 'stopped') return state;
    return { ...state, status: 'running', log: withLog(state.log, [{ scan: state.scan, kind: 'status', message: 'PLC set to RUN.' }]) };
}

function outputsOff(state: PlcState, variables: VariableDeclaration[]): Record<string, Value> {
    const off: Record<string, Value> = {};
    for (const v of variables) if (v.kind === 'output' && !isBlockType(v.type)) off[v.name] = defaultValue(v.type);
    return { ...state.outputs, ...off };
}

/** STOP: scanning ends and every output is switched off. Memory is kept until Reset. */
export function stopPlc(state: PlcState, variables: VariableDeclaration[]): PlcState {
    if (state.status !== 'running') return state;
    return { ...state, status: 'stopped', outputs: outputsOff(state, variables), log: withLog(state.log, [{ scan: state.scan, kind: 'status', message: 'PLC set to STOP. All outputs are off.' }]) };
}

/** Reset: back to the initial values, scan 0, STOP. Input panel values are reset too. */
export function resetPlc(variables: VariableDeclaration[]): PlcState {
    return createPlc(variables);
}

/* ---------------- Expression evaluation ---------------- */

interface Context {
    memory: Record<string, Value>;
    blocks: Record<string, BlockState>;
    symbols: SymbolTable;
}

const intResult = (v: number): number => {
    if (v < INT_MIN || v > INT_MAX) throw new RuntimeError(`INT overflow: the result ${v} is outside ${INT_MIN} to ${INT_MAX}.`);
    return v;
};

export function evaluate(expr: Expr, ctx: Context): Value {
    switch (expr.kind) {
        case 'literal':
            return expr.value;
        case 'variable':
            return ctx.memory[expr.name];
        case 'member': {
            const b = ctx.blocks[expr.instance];
            return expr.member === 'Q' ? b.q : expr.member === 'ET' ? b.et : b.cv;
        }
        case 'not':
            return !evaluate(expr.operand, ctx);
        case 'negate': {
            const v = -(evaluate(expr.operand, ctx) as number);
            return typeOf(expr, ctx.symbols) === 'INT' ? intResult(v) : v;
        }
        case 'binary': {
            const op = expr.operator;
            // AND and OR evaluate both sides, as a PLC does (no short circuit).
            const l = evaluate(expr.left, ctx);
            const r = evaluate(expr.right, ctx);
            switch (op) {
                case 'AND':
                    return (l as boolean) && (r as boolean);
                case 'OR':
                    return (l as boolean) || (r as boolean);
                case 'XOR':
                    return l !== r;
                case '=':
                    return l === r;
                case '<>':
                    return l !== r;
                case '<':
                    return l < r;
                case '>':
                    return l > r;
                case '<=':
                    return l <= r;
                case '>=':
                    return l >= r;
            }
            const a = l as number;
            const b = r as number;
            const isInt = typeOf(expr, ctx.symbols) === 'INT';
            if ((op === '/' || op === 'MOD') && b === 0) throw new RuntimeError('Division by zero.');
            const raw = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? (isInt ? Math.trunc(a / b) : a / b) : a % b;
            if (!Number.isFinite(raw)) throw new RuntimeError('The result of a REAL calculation is not a finite number.');
            return isInt ? intResult(raw) : raw;
        }
    }
}

/* ---------------- Timers and counters ---------------- */

/**
 * TON: Q becomes TRUE when IN has been TRUE for PT. The scan in which IN first becomes TRUE
 * starts the timer at 0; each later scan with IN still TRUE adds the scan time.
 * TOF: Q is TRUE while IN is TRUE and stays TRUE for PT after IN goes FALSE.
 * CTU: CV counts rising edges of CU; R sets it to 0; Q is TRUE when CV >= PV.
 */
export function callBlock(block: BlockState, inputs: Record<string, Value>, scanMs: number): BlockState {
    if (block.type === 'CTU') {
        const cu = !!inputs.CU;
        const pv = (inputs.PV as number) ?? 0;
        let cv = block.cv;
        if (inputs.R) cv = 0;
        else if (cu && !block.previous && cv < INT_MAX) cv++;
        return { ...block, cv, q: cv >= pv, previous: cu, preset: pv };
    }
    const input = !!inputs.IN;
    const pt = Math.max(0, (inputs.PT as number) ?? 0);
    if (block.type === 'TON') {
        if (!input) return { ...block, et: 0, q: false, previous: false, preset: pt };
        const et = block.previous ? Math.min(pt, block.et + scanMs) : 0;
        return { ...block, et, q: et >= pt, previous: true, preset: pt };
    }
    // TOF
    if (input) return { ...block, et: 0, q: true, previous: true, preset: pt };
    if (!block.q) return { ...block, previous: false, preset: pt };
    const et = block.previous ? 0 : Math.min(pt, block.et + scanMs);
    return { ...block, et, q: et < pt, previous: false, preset: pt };
}

/* ---------------- Execution ---------------- */

function execute(statements: Statement[], ctx: Context, scanMs: number, counter: { n: number }, variables: Map<string, VariableDeclaration>): void {
    for (const s of statements) {
        counter.n++;
        const write = (name: string, value: Value) => {
            const v = variables.get(name)!;
            ctx.memory[name] = v.type === 'INT' ? intResult(value as number) : value;
        };
        switch (s.kind) {
            case 'assign':
                write(s.target, evaluate(s.value, ctx));
                break;
            case 'set':
                if (evaluate(s.condition, ctx)) ctx.memory[s.target] = true;
                break;
            case 'reset':
                if (evaluate(s.condition, ctx)) ctx.memory[s.target] = false;
                break;
            case 'if': {
                const branch = s.branches.find((b) => evaluate(b.condition, ctx) === true);
                execute(branch ? branch.body : s.otherwise, ctx, scanMs, counter, variables);
                break;
            }
            case 'case': {
                const value = evaluate(s.selector, ctx) as number;
                const match = s.cases.find((c) => c.values.includes(value));
                execute(match ? match.body : s.otherwise, ctx, scanMs, counter, variables);
                break;
            }
            case 'call': {
                const inputs: Record<string, Value> = {};
                for (const [name, expr] of Object.entries(s.inputs)) inputs[name] = evaluate(expr, ctx);
                ctx.blocks[s.instance] = callBlock(ctx.blocks[s.instance], inputs, scanMs);
                break;
            }
        }
    }
}

const show = (v: Value): string => (typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v));

/** One complete scan. Does nothing unless the PLC is running. */
export function scanOnce(program: Program, variables: VariableDeclaration[], state: PlcState, scanMs: number = SCAN_TIME_MS): PlcState {
    if (state.status !== 'running') return state;
    const number = state.scan + 1;
    const byName = new Map(variables.map((v) => [v.name, v]));
    // 1. Read inputs into the input image.
    const memory = { ...state.memory };
    const inputSnapshot: Record<string, Value> = {};
    for (const v of variables) {
        if (v.kind !== 'input' || isBlockType(v.type)) continue;
        memory[v.name] = state.inputs[v.name];
        inputSnapshot[v.name] = state.inputs[v.name];
    }
    // 2. Execute the program once.
    const ctx: Context = { memory, blocks: { ...state.blocks }, symbols: symbolTable(variables) };
    const counter = { n: 0 };
    try {
        execute(program.statements, ctx, scanMs, counter, byName);
    } catch (e) {
        if (!(e instanceof RuntimeError)) throw e;
        const message = `Runtime error in scan ${number}: ${e.message} The PLC is in FAULT and all outputs are off.`;
        return { ...state, status: 'fault', fault: message, outputs: outputsOff(state, variables), log: withLog(state.log, [{ scan: number, kind: 'fault', message }]) };
    }
    // 3. Write the output image to the outputs.
    const outputs: Record<string, Value> = {};
    const events: LogEntry[] = [];
    for (const v of variables) {
        if (v.kind !== 'output' || isBlockType(v.type)) continue;
        outputs[v.name] = memory[v.name];
        if (state.outputs[v.name] !== memory[v.name]) events.push({ scan: number, kind: 'output', message: `Output ${v.name} changed to ${show(memory[v.name])}.` });
    }
    // 4. (Timers advanced when called.) 5. Record.
    for (const [name, b] of Object.entries(ctx.blocks)) {
        if (b.q !== state.blocks[name].q) events.push({ scan: number, kind: 'block', message: `${b.type} ${name}.Q became ${show(b.q)}.` });
    }
    return {
        ...state,
        scan: number,
        elapsedMs: state.elapsedMs + scanMs,
        memory,
        blocks: ctx.blocks,
        outputs,
        lastScan: { number, inputs: inputSnapshot, outputs, simulatedMs: scanMs, statementsExecuted: counter.n },
        log: withLog(state.log, events),
    };
}

export function runScans(program: Program, variables: VariableDeclaration[], state: PlcState, count: number, scanMs: number = SCAN_TIME_MS): PlcState {
    let s = state;
    for (let i = 0; i < count && s.status === 'running'; i++) s = scanOnce(program, variables, s, scanMs);
    return s;
}

/** Evaluates a BOOL expression on the current memory (for power flow and interlock display). */
export function evaluateOnState(expr: Expr, state: PlcState, variables: VariableDeclaration[]): Value {
    return evaluate(expr, { memory: state.memory, blocks: state.blocks, symbols: symbolTable(variables) });
}

export interface IoPoint {
    name: string;
    address: string;
    type: DataType;
    kind: 'input' | 'output';
    value: Value;
    description: string;
}

/** The simulated I/O states, for the I/O panel and for other modules to read. */
export function getIoSnapshot(state: PlcState, variables: VariableDeclaration[]): IoPoint[] {
    return variables
        .filter((v): v is VariableDeclaration & { type: DataType; kind: 'input' | 'output' } => v.kind !== 'internal' && !isBlockType(v.type))
        .map((v) => ({ name: v.name, address: v.address, type: v.type, kind: v.kind, value: v.kind === 'input' ? state.inputs[v.name] : state.outputs[v.name], description: v.description }));
}
