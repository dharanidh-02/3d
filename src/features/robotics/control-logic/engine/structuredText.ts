/**
 * Task 10 Control Logic Lab: Structured Text front end (tokenizer and parser).
 *
 * The text is parsed into the shared Program model; it is never evaluated as JavaScript.
 *
 * SUPPORTED SUBSET (inspired by IEC 61131-3 Structured Text, simplified for teaching):
 *   VAR ... END_VAR            declarations: name : BOOL | INT | REAL | TIME | TON | TOF | CTU [:= initial];
 *   name := expression;        assignment
 *   IF .. THEN .. ELSIF .. ELSE .. END_IF;
 *   CASE int OF 1: .. 2, 3: .. ELSE .. END_CASE;
 *   T1(IN := a, PT := T#5s);   timer and counter calls with named inputs
 *   operators                  NOT, AND, OR, XOR, = <> < > <= >=, + - * / MOD, parentheses
 *   literals                   TRUE, FALSE, 12, 1.5, T#500ms, T#5s, T#1m30s
 *   comments                   (* ... *) and // ...
 *
 * NOT SUPPORTED: FOR, WHILE and REPEAT loops, arrays, structures, strings, functions and
 * user function blocks, other data types, pragmas, VAR_INPUT/VAR_OUTPUT sections.
 * Simplification: variable names are case-sensitive (keywords are not).
 */

import { BLOCK_INPUTS, CompileError, checkProgram, isBlockType, symbolTable, usageDiagnostics, type BinaryOperator, type BlockType, type CompileResult, type DataType, type Diagnostic, type Expr, type Program, type SourcePosition, type Statement, type SymbolType, type Value, type VariableDeclaration } from './program';

type TokenKind = 'identifier' | 'number' | 'time' | 'symbol' | 'keyword' | 'end';

interface Token {
    kind: TokenKind;
    text: string;
    value?: number;
    isReal?: boolean;
    position: SourcePosition;
}

const KEYWORDS = new Set(['VAR', 'END_VAR', 'IF', 'THEN', 'ELSIF', 'ELSE', 'END_IF', 'CASE', 'OF', 'END_CASE', 'TRUE', 'FALSE', 'AND', 'OR', 'XOR', 'NOT', 'MOD', 'BOOL', 'INT', 'REAL', 'TIME', 'TON', 'TOF', 'CTU']);
const UNSUPPORTED = new Set(['FOR', 'WHILE', 'REPEAT', 'END_FOR', 'END_WHILE', 'END_REPEAT', 'FUNCTION', 'FUNCTION_BLOCK', 'PROGRAM', 'ARRAY', 'STRING', 'VAR_INPUT', 'VAR_OUTPUT', 'RETURN', 'EXIT']);
const SYMBOLS = [':=', '<>', '<=', '>=', ';', ':', ',', '(', ')', '.', '+', '-', '*', '/', '=', '<', '>'];
const TIME_UNITS: Record<string, number> = { ms: 1, s: 1000, m: 60000, h: 3600000 };

/** Milliseconds of a TIME literal body such as "5s", "500ms" or "1m30s". null when malformed. */
export function parseTimeLiteral(body: string): number | null {
    const parts = [...body.toLowerCase().matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/g)];
    if (!parts.length || parts.map((p) => p[0]).join('') !== body.toLowerCase()) return null;
    return Math.round(parts.reduce((sum, p) => sum + Number(p[1]) * TIME_UNITS[p[2]], 0));
}

export function tokenize(source: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    let line = 1;
    let column = 1;
    const advance = (n: number) => {
        for (let k = 0; k < n; k++) {
            if (source[i] === '\n') {
                line++;
                column = 1;
            } else column++;
            i++;
        }
    };
    while (i < source.length) {
        const rest = source.slice(i);
        const position = { line, column };
        let m: RegExpMatchArray | null;
        if ((m = rest.match(/^\s+/))) advance(m[0].length);
        else if (rest.startsWith('//')) advance((rest.match(/^[^\n]*/) as RegExpMatchArray)[0].length);
        else if (rest.startsWith('(*')) {
            const end = rest.indexOf('*)');
            if (end < 0) throw new CompileError('This comment is not closed. Add *) at its end.', position);
            advance(end + 2);
        } else if ((m = rest.match(/^(?:T|TIME)#([0-9a-zA-Z.]+)/i))) {
            const ms = parseTimeLiteral(m[1]);
            if (ms === null) throw new CompileError(`"${m[0]}" is not a valid TIME value. Examples: T#500ms, T#5s, T#1m30s.`, position);
            tokens.push({ kind: 'time', text: m[0], value: ms, position });
            advance(m[0].length);
        } else if ((m = rest.match(/^\d+(\.\d+)?/))) {
            tokens.push({ kind: 'number', text: m[0], value: Number(m[0]), isReal: !!m[1], position });
            advance(m[0].length);
        } else if ((m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/))) {
            const upper = m[0].toUpperCase();
            if (UNSUPPORTED.has(upper)) throw new CompileError(`"${upper}" is not supported in this lab's Structured Text subset.`, position);
            tokens.push(KEYWORDS.has(upper) ? { kind: 'keyword', text: upper, position } : { kind: 'identifier', text: m[0], position });
            advance(m[0].length);
        } else {
            const symbol = SYMBOLS.find((s) => rest.startsWith(s));
            if (!symbol) throw new CompileError(`Unexpected character "${source[i]}".`, position);
            tokens.push({ kind: 'symbol', text: symbol, position });
            advance(symbol.length);
        }
    }
    tokens.push({ kind: 'end', text: 'end of program', position: { line, column } });
    return tokens;
}

class Parser {
    private at = 0;
    constructor(private readonly tokens: Token[]) {}

    private get token(): Token {
        return this.tokens[this.at];
    }
    private is(text: string): boolean {
        return (this.token.kind === 'symbol' || this.token.kind === 'keyword') && this.token.text === text;
    }
    private take(text: string): boolean {
        if (!this.is(text)) return false;
        this.at++;
        return true;
    }
    private expect(text: string, why: string): void {
        if (!this.take(text)) throw new CompileError(`Expected "${text}" ${why}, but found "${this.token.text}".`, this.token.position);
    }
    private identifier(why: string): Token {
        if (this.token.kind !== 'identifier') throw new CompileError(`Expected a name ${why}, but found "${this.token.text}".`, this.token.position);
        return this.tokens[this.at++];
    }

    /* ----- declarations ----- */
    declarations(): { name: string; type: SymbolType; initial?: Value; position: SourcePosition }[] {
        const out: { name: string; type: SymbolType; initial?: Value; position: SourcePosition }[] = [];
        while (this.take('VAR')) {
            while (!this.is('END_VAR')) {
                if (this.token.kind === 'end') throw new CompileError('This VAR block is not closed. Add END_VAR.', this.token.position);
                const name = this.identifier('for the variable');
                this.expect(':', 'after the variable name');
                const typeToken = this.token;
                if (typeToken.kind !== 'keyword' || !['BOOL', 'INT', 'REAL', 'TIME', 'TON', 'TOF', 'CTU'].includes(typeToken.text)) throw new CompileError(`"${typeToken.text}" is not a supported type. Use BOOL, INT, REAL, TIME, TON, TOF or CTU.`, typeToken.position);
                this.at++;
                const type = typeToken.text as SymbolType;
                let initial: Value | undefined;
                if (this.take(':=')) {
                    if (isBlockType(type)) throw new CompileError(`A ${type} instance cannot have an initial value.`, this.token.position);
                    initial = this.constant(type);
                }
                this.expect(';', 'at the end of the declaration');
                out.push({ name: name.text, type, initial, position: name.position });
            }
            this.expect('END_VAR', 'to close the VAR block');
            this.take(';');
        }
        return out;
    }

    private constant(type: DataType): Value {
        const t = this.token;
        const negative = this.take('-');
        const v = this.token;
        this.at++;
        if (type === 'BOOL' && v.kind === 'keyword' && (v.text === 'TRUE' || v.text === 'FALSE') && !negative) return v.text === 'TRUE';
        if (type === 'TIME' && v.kind === 'time' && !negative) return v.value!;
        if ((type === 'INT' || type === 'REAL') && v.kind === 'number' && (type === 'REAL' || !v.isReal)) return negative ? -v.value! : v.value!;
        throw new CompileError(`The initial value must be a ${type} constant.`, t.position);
    }

    /* ----- statements ----- */
    statements(stop: string[]): Statement[] {
        const out: Statement[] = [];
        while (!stop.some((s) => this.is(s))) {
            if (this.token.kind === 'end') {
                if (stop.length) throw new CompileError(`Expected ${stop.map((s) => `"${s}"`).join(' or ')} before the end of the program.`, this.token.position);
                break;
            }
            out.push(this.statement());
        }
        return out;
    }

    private statement(): Statement {
        const position = this.token.position;
        if (this.take('IF')) {
            const branches: { condition: Expr; body: Statement[] }[] = [];
            let otherwise: Statement[] = [];
            const condition = this.expression();
            this.expect('THEN', 'after the IF condition');
            branches.push({ condition, body: this.statements(['ELSIF', 'ELSE', 'END_IF']) });
            while (this.take('ELSIF')) {
                const c = this.expression();
                this.expect('THEN', 'after the ELSIF condition');
                branches.push({ condition: c, body: this.statements(['ELSIF', 'ELSE', 'END_IF']) });
            }
            if (this.take('ELSE')) otherwise = this.statements(['END_IF']);
            this.expect('END_IF', 'to close the IF');
            this.expect(';', 'after END_IF');
            return { kind: 'if', branches, otherwise, position };
        }
        if (this.take('CASE')) {
            const selector = this.expression();
            this.expect('OF', 'after the CASE selector');
            const cases: { values: number[]; body: Statement[] }[] = [];
            let otherwise: Statement[] = [];
            while (!this.is('END_CASE') && !this.is('ELSE')) {
                if (this.token.kind !== 'number' || this.token.isReal) throw new CompileError(`Expected a whole-number CASE value, but found "${this.token.text}".`, this.token.position);
                const values = [this.tokens[this.at++].value!];
                while (this.take(',')) {
                    if (this.token.kind !== 'number' || this.token.isReal) throw new CompileError('Expected a whole number after the comma.', this.token.position);
                    values.push(this.tokens[this.at++].value!);
                }
                this.expect(':', 'after the CASE value');
                cases.push({ values, body: this.caseBody() });
            }
            if (this.take('ELSE')) otherwise = this.statements(['END_CASE']);
            this.expect('END_CASE', 'to close the CASE');
            this.expect(';', 'after END_CASE');
            return { kind: 'case', selector, cases, otherwise, position };
        }
        const name = this.identifier('at the start of a statement');
        if (this.take(':=')) {
            const value = this.expression();
            this.expect(';', 'at the end of the assignment');
            return { kind: 'assign', target: name.text, value, position };
        }
        if (this.take('(')) {
            const inputs: Record<string, Expr> = {};
            while (!this.is(')')) {
                const input = this.identifier('for the input');
                this.expect(':=', `after the input name "${input.text}"`);
                if (input.text.toUpperCase() in inputs) throw new CompileError(`Input "${input.text}" is given twice.`, input.position);
                inputs[input.text.toUpperCase()] = this.expression();
                if (!this.take(',')) break;
            }
            this.expect(')', 'to close the call');
            this.expect(';', 'at the end of the call');
            // The block type is filled in by the compiler from the declaration.
            return { kind: 'call', instance: name.text, block: 'TON', inputs, position };
        }
        throw new CompileError(`Expected ":=" or "(" after "${name.text}".`, this.token.position);
    }

    /** Statements of one CASE branch: up to the next "value:" label, ELSE or END_CASE. */
    private caseBody(): Statement[] {
        const out: Statement[] = [];
        while (!this.is('END_CASE') && !this.is('ELSE') && this.token.kind !== 'number') {
            if (this.token.kind === 'end') throw new CompileError('Expected "END_CASE" before the end of the program.', this.token.position);
            out.push(this.statement());
        }
        return out;
    }

    /* ----- expressions, lowest precedence first ----- */
    expression(): Expr {
        return this.binary(0);
    }

    private static readonly LEVELS: BinaryOperator[][] = [['OR'], ['XOR'], ['AND'], ['=', '<>', '<', '>', '<=', '>='], ['+', '-'], ['*', '/', 'MOD']];

    private binary(level: number): Expr {
        if (level === Parser.LEVELS.length) return this.unary();
        let left = this.binary(level + 1);
        for (;;) {
            const operator = Parser.LEVELS[level].find((o) => this.is(o));
            if (!operator) return left;
            this.at++;
            left = { kind: 'binary', operator, left, right: this.binary(level + 1) };
        }
    }

    private unary(): Expr {
        if (this.take('NOT')) return { kind: 'not', operand: this.unary() };
        if (this.take('-')) return { kind: 'negate', operand: this.unary() };
        const t = this.token;
        if (this.take('(')) {
            const inner = this.expression();
            this.expect(')', 'to close the bracket');
            return inner;
        }
        this.at++;
        if (t.kind === 'keyword' && (t.text === 'TRUE' || t.text === 'FALSE')) return { kind: 'literal', type: 'BOOL', value: t.text === 'TRUE' };
        if (t.kind === 'number') return { kind: 'literal', type: t.isReal ? 'REAL' : 'INT', value: t.value! };
        if (t.kind === 'time') return { kind: 'literal', type: 'TIME', value: t.value! };
        if (t.kind === 'identifier') {
            if (this.take('.')) return { kind: 'member', instance: t.text, member: this.identifier('after the dot').text.toUpperCase() };
            return { kind: 'variable', name: t.text };
        }
        throw new CompileError(`Expected a value, but found "${t.text}".`, t.position);
    }

    end(): void {
        if (this.token.kind !== 'end') throw new CompileError(`Unexpected "${this.token.text}".`, this.token.position);
    }
}

/** Parses one expression (used for ladder comparison elements and interlock conditions). */
export function parseExpression(text: string): Expr {
    const parser = new Parser(tokenize(text));
    const expr = parser.expression();
    parser.end();
    return expr;
}

/**
 * Compiles Structured Text against the project variables. A name declared in VAR that is
 * already a project variable must have the same type; other names become internal variables.
 */
export function compileStructuredText(source: string, projectVariables: VariableDeclaration[]): CompileResult {
    const diagnostics: Diagnostic[] = [];
    const variables = [...projectVariables];
    try {
        const parser = new Parser(tokenize(source));
        const declared = parser.declarations();
        const seen = new Set<string>();
        let internal = 0;
        for (const d of declared) {
            if (seen.has(d.name)) throw new CompileError(`"${d.name}" is declared twice.`, d.position);
            seen.add(d.name);
            const existing = variables.find((v) => v.name === d.name);
            if (existing) {
                if (existing.type !== d.type) throw new CompileError(`"${d.name}" is ${existing.type} in the I/O list but declared here as ${d.type}.`, d.position);
            } else variables.push({ name: d.name, type: d.type, kind: 'internal', address: `M-${++internal}`, description: 'Declared in the program', initial: d.initial });
        }
        const program: Program = { statements: parser.statements([]) };
        parser.end();
        const symbols = symbolTable(variables);
        // Give every call the block type of its declared instance, and require all inputs.
        const bind = (s: Statement) => {
            if (s.kind === 'call') {
                const t = symbols.get(s.instance);
                if (t && isBlockType(t)) {
                    s.block = t as BlockType;
                    const missing = Object.keys(BLOCK_INPUTS[s.block]).filter((n) => !(n in s.inputs) && n !== 'R');
                    if (missing.length) diagnostics.push({ severity: 'error', message: `The call of ${s.instance} needs the input ${missing.join(' and ')}.`, line: s.position?.line, column: s.position?.column });
                }
            } else if (s.kind === 'if') [...s.branches.flatMap((b) => b.body), ...s.otherwise].forEach(bind);
            else if (s.kind === 'case') [...s.cases.flatMap((c) => c.body), ...s.otherwise].forEach(bind);
        };
        program.statements.forEach(bind);
        diagnostics.push(...checkProgram(program, symbols));
        diagnostics.push(...usageDiagnostics(program, variables));
        const ok = !diagnostics.some((d) => d.severity === 'error');
        return { ok, program: ok ? program : null, variables, diagnostics };
    } catch (e) {
        if (!(e instanceof CompileError)) throw e;
        return { ok: false, program: null, variables, diagnostics: [{ severity: 'error', message: e.message, line: e.position?.line, column: e.position?.column }] };
    }
}
