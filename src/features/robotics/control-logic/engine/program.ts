/**
 * Task 10 Control Logic Lab: the shared program model.
 *
 * Ladder Logic and Structured Text both compile to the same Program (a list of statements
 * over typed variables), and one runtime executes it. This is an educational subset inspired
 * by IEC 61131-3; it is not a conforming implementation of the standard.
 */

export type DataType = 'BOOL' | 'INT' | 'REAL' | 'TIME';
export type BlockType = 'TON' | 'TOF' | 'CTU';
export type SymbolType = DataType | BlockType;
export type Value = boolean | number;

export type VariableKind = 'input' | 'output' | 'internal';

export interface VariableDeclaration {
    name: string;
    type: SymbolType;
    kind: VariableKind;
    /** A simulated identifier for the learner to refer to. Not a real PLC hardware address. */
    address: string;
    description: string;
    initial?: Value;
}

export type BinaryOperator = 'AND' | 'OR' | 'XOR' | '=' | '<>' | '<' | '>' | '<=' | '>=' | '+' | '-' | '*' | '/' | 'MOD';

export type Expr =
    | { kind: 'literal'; type: DataType; value: Value }
    | { kind: 'variable'; name: string }
    /** Output of a timer or counter instance: T1.Q, T1.ET, C1.CV. */
    | { kind: 'member'; instance: string; member: string }
    | { kind: 'not'; operand: Expr }
    | { kind: 'negate'; operand: Expr }
    | { kind: 'binary'; operator: BinaryOperator; left: Expr; right: Expr };

export interface SourcePosition {
    line: number;
    column: number;
}

export type Statement = (
    | { kind: 'assign'; target: string; value: Expr }
    /** Ladder set coil: target becomes TRUE while the condition is TRUE, and stays TRUE. */
    | { kind: 'set'; target: string; condition: Expr }
    /** Ladder reset coil: target becomes FALSE while the condition is TRUE. */
    | { kind: 'reset'; target: string; condition: Expr }
    | { kind: 'if'; branches: { condition: Expr; body: Statement[] }[]; otherwise: Statement[] }
    | { kind: 'case'; selector: Expr; cases: { values: number[]; body: Statement[] }[]; otherwise: Statement[] }
    /** Call of a timer or counter instance with named inputs. */
    | { kind: 'call'; instance: string; block: BlockType; inputs: Record<string, Expr> }
) & { position?: SourcePosition; rungId?: string };

export interface Program {
    statements: Statement[];
}

export interface Diagnostic {
    severity: 'error' | 'warning';
    message: string;
    line?: number;
    column?: number;
    rungId?: string;
}

export interface CompileResult {
    ok: boolean;
    program: Program | null;
    /** The project variables plus any declared in the program text. */
    variables: VariableDeclaration[];
    diagnostics: Diagnostic[];
}

export const BLOCK_INPUTS: Record<BlockType, Record<string, DataType>> = {
    TON: { IN: 'BOOL', PT: 'TIME' },
    TOF: { IN: 'BOOL', PT: 'TIME' },
    CTU: { CU: 'BOOL', R: 'BOOL', PV: 'INT' },
};

export const BLOCK_OUTPUTS: Record<BlockType, Record<string, DataType>> = {
    TON: { Q: 'BOOL', ET: 'TIME' },
    TOF: { Q: 'BOOL', ET: 'TIME' },
    CTU: { Q: 'BOOL', CV: 'INT' },
};

export const isBlockType = (t: SymbolType): t is BlockType => t === 'TON' || t === 'TOF' || t === 'CTU';
export const INT_MIN = -32768;
export const INT_MAX = 32767;

export class CompileError extends Error {
    constructor(
        message: string,
        public readonly position?: SourcePosition
    ) {
        super(message);
    }
}

export type SymbolTable = Map<string, SymbolType>;

export function symbolTable(variables: VariableDeclaration[]): SymbolTable {
    return new Map(variables.map((v) => [v.name, v.type]));
}

const NUMERIC = new Set<DataType>(['INT', 'REAL']);

/** Static type of an expression. Throws CompileError for an unknown name or a type mismatch. */
export function typeOf(expr: Expr, symbols: SymbolTable, position?: SourcePosition): DataType {
    const fail = (message: string): never => {
        throw new CompileError(message, position);
    };
    switch (expr.kind) {
        case 'literal':
            return expr.type;
        case 'variable': {
            const t = symbols.get(expr.name);
            if (!t) return fail(`Unknown variable "${expr.name}".`);
            if (isBlockType(t)) return fail(`"${expr.name}" is a ${t} instance. Use one of its outputs, for example ${expr.name}.Q.`);
            return t;
        }
        case 'member': {
            const t = symbols.get(expr.instance);
            if (!t) return fail(`Unknown timer or counter "${expr.instance}".`);
            if (!isBlockType(t)) return fail(`"${expr.instance}" is not a timer or counter, so it has no "${expr.member}".`);
            const out = BLOCK_OUTPUTS[t][expr.member];
            if (!out) return fail(`A ${t} has no output "${expr.member}". Its outputs are ${Object.keys(BLOCK_OUTPUTS[t]).join(' and ')}.`);
            return out;
        }
        case 'not':
            if (typeOf(expr.operand, symbols, position) !== 'BOOL') fail('NOT needs a BOOL value.');
            return 'BOOL';
        case 'negate': {
            const t = typeOf(expr.operand, symbols, position);
            if (!NUMERIC.has(t)) fail('A minus sign needs an INT or REAL value.');
            return t;
        }
        case 'binary': {
            const l = typeOf(expr.left, symbols, position);
            const r = typeOf(expr.right, symbols, position);
            const op = expr.operator;
            if (op === 'AND' || op === 'OR' || op === 'XOR') {
                if (l !== 'BOOL' || r !== 'BOOL') fail(`${op} needs BOOL values on both sides.`);
                return 'BOOL';
            }
            if (op === '=' || op === '<>' || op === '<' || op === '>' || op === '<=' || op === '>=') {
                const comparable = l === r || (NUMERIC.has(l) && NUMERIC.has(r));
                if (!comparable) fail(`Cannot compare ${l} with ${r}.`);
                if (l === 'BOOL' && op !== '=' && op !== '<>') fail(`BOOL values can only be compared with = or <>.`);
                return 'BOOL';
            }
            if (!NUMERIC.has(l) || !NUMERIC.has(r)) fail(`"${op}" needs INT or REAL values, not ${l} and ${r}.`);
            if (op === 'MOD' && (l !== 'INT' || r !== 'INT')) fail('MOD needs INT values.');
            return l === 'REAL' || r === 'REAL' ? 'REAL' : 'INT';
        }
    }
}

/** Whether a value of type `from` may be assigned to a variable of type `to`. */
export function assignable(to: DataType, from: DataType): boolean {
    return to === from || (to === 'REAL' && from === 'INT');
}

/** Type-checks a whole program against the symbols. Returns diagnostics (empty when valid). */
export function checkProgram(program: Program, symbols: SymbolTable): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    const visit = (s: Statement) => {
        const at = { line: s.position?.line, column: s.position?.column, rungId: s.rungId };
        const guard = (fn: () => void) => {
            try {
                fn();
            } catch (e) {
                if (!(e instanceof CompileError)) throw e;
                diagnostics.push({ severity: 'error', message: e.message, ...at });
            }
        };
        const target = (name: string): DataType | null => {
            const t = symbols.get(name);
            if (!t) throw new CompileError(`Unknown variable "${name}".`);
            if (isBlockType(t)) throw new CompileError(`"${name}" is a ${t} instance and cannot be assigned. Call it instead.`);
            return t;
        };
        const bool = (e: Expr, what: string) => {
            if (typeOf(e, symbols, s.position) !== 'BOOL') throw new CompileError(`${what} must be a BOOL expression.`);
        };
        switch (s.kind) {
            case 'assign':
                guard(() => {
                    const to = target(s.target)!;
                    const from = typeOf(s.value, symbols, s.position);
                    if (!assignable(to, from)) throw new CompileError(`Cannot assign a ${from} value to "${s.target}", which is ${to}.`);
                });
                break;
            case 'set':
            case 'reset':
                guard(() => {
                    if (target(s.target) !== 'BOOL') throw new CompileError(`A ${s.kind} coil needs a BOOL variable; "${s.target}" is not BOOL.`);
                    bool(s.condition, 'The rung condition');
                });
                break;
            case 'if':
                for (const b of s.branches) {
                    guard(() => bool(b.condition, 'An IF condition'));
                    b.body.forEach(visit);
                }
                s.otherwise.forEach(visit);
                break;
            case 'case':
                guard(() => {
                    if (typeOf(s.selector, symbols, s.position) !== 'INT') throw new CompileError('A CASE selector must be an INT expression.');
                    const seen = new Set<number>();
                    for (const c of s.cases) for (const v of c.values) {
                        if (seen.has(v)) throw new CompileError(`CASE value ${v} is listed twice.`);
                        seen.add(v);
                    }
                });
                s.cases.forEach((c) => c.body.forEach(visit));
                s.otherwise.forEach(visit);
                break;
            case 'call':
                guard(() => {
                    const t = symbols.get(s.instance);
                    if (!t) throw new CompileError(`Unknown timer or counter "${s.instance}".`);
                    if (t !== s.block) throw new CompileError(`"${s.instance}" is declared as ${t}, not ${s.block}.`);
                    const allowed = BLOCK_INPUTS[s.block];
                    for (const [name, value] of Object.entries(s.inputs)) {
                        const want = allowed[name];
                        if (!want) throw new CompileError(`A ${s.block} has no input "${name}". Its inputs are ${Object.keys(allowed).join(', ')}.`);
                        const got = typeOf(value, symbols, s.position);
                        if (!assignable(want, got)) throw new CompileError(`Input ${name} of ${s.instance} needs ${want}, not ${got}.`);
                    }
                });
                break;
        }
    };
    program.statements.forEach(visit);
    return diagnostics;
}

/** Names of the variables a program writes (assignment, set or reset). */
export function writtenVariables(program: Program): Set<string> {
    const out = new Set<string>();
    const visit = (s: Statement) => {
        if (s.kind === 'assign' || s.kind === 'set' || s.kind === 'reset') out.add(s.target);
        else if (s.kind === 'if') [...s.branches.flatMap((b) => b.body), ...s.otherwise].forEach(visit);
        else if (s.kind === 'case') [...s.cases.flatMap((c) => c.body), ...s.otherwise].forEach(visit);
    };
    program.statements.forEach(visit);
    return out;
}

/** Input-written errors and never-written-output warnings, shared by both languages. */
export function usageDiagnostics(program: Program, variables: VariableDeclaration[]): Diagnostic[] {
    const written = writtenVariables(program);
    const out: Diagnostic[] = [];
    for (const v of variables) {
        if (v.kind === 'input' && written.has(v.name)) out.push({ severity: 'error', message: `"${v.name}" is an input. A program cannot write to an input.` });
        if (v.kind === 'output' && !written.has(v.name)) out.push({ severity: 'warning', message: `Output "${v.name}" is never written by the program.` });
    }
    return out;
}

/** Text form of a duration in milliseconds, as a TIME literal. */
export function formatTime(ms: number): string {
    if (ms % 60000 === 0 && ms >= 60000) return `T#${ms / 60000}m`;
    if (ms % 1000 === 0) return `T#${ms / 1000}s`;
    return `T#${ms}ms`;
}

export function formatValue(value: Value | undefined, type: DataType): string {
    if (value === undefined) return '';
    if (type === 'BOOL') return value ? 'TRUE' : 'FALSE';
    if (type === 'TIME') return formatTime(value as number);
    if (type === 'REAL') return String(Math.round((value as number) * 1000) / 1000);
    return String(value);
}
