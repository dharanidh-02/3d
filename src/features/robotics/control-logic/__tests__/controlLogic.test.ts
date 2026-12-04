import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../../learning-paths/tracks/data/tracks';
import { GENERIC_SIX_AXIS } from '../../system-simulation/engine/robot';
import { getModuleModes } from '../../ui/modes';
import { PLC_NOTES, ST_NOT_SUPPORTED, ST_SUPPORTED, STANDARDS_NOTICE } from '../data/content';
import {
    BrowserProjectStore,
    LADDER_INSTRUCTIONS,
    PLC_PROJECTS,
    SAFETY_NOTICE,
    SCAN_TIME_MS,
    addBranch,
    addElement,
    addGroup,
    addOutput,
    addRung,
    addWorkVariable,
    callBlock,
    compileLadder,
    compileStructuredText,
    compileWork,
    contactChoices,
    createPlc,
    describeRung,
    evaluateInterlock,
    formatTime,
    getIoSnapshot,
    getPlcProject,
    moveElement,
    moveRung,
    parseExpression,
    parseStoredWork,
    parseTimeLiteral,
    removeBranch,
    removeElement,
    removeOutput,
    removeRung,
    resetPlc,
    robotPoseSignals,
    robotSignals,
    runScans,
    runScenario,
    rungCondition,
    scanOnce,
    setInput,
    starterWork,
    startPlc,
    stopPlc,
    traceRung,
    updateElement,
    updateOutput,
    evaluateOnState,
    type BlockState,
    type CompileResult,
    type LadderProgram,
    type PlcState,
    type Value,
    type VariableDeclaration,
} from '../index';

const ROOT = process.cwd();
const read = (...p: string[]) => readFileSync(join(ROOT, 'src', 'features', 'robotics', 'control-logic', ...p), 'utf8');

const bool = (name: string, kind: VariableDeclaration['kind'], initial = false): VariableDeclaration => ({ name, type: 'BOOL', kind, address: name, description: name, initial });
const IO: VariableDeclaration[] = [bool('A', 'input'), bool('B', 'input'), bool('C', 'input'), bool('Y', 'output'), bool('Z', 'output')];

const st = (source: string, variables: VariableDeclaration[] = IO): CompileResult => compileStructuredText(source, variables);
const errorsOf = (c: CompileResult) => c.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message);

/** Starts a PLC, applies inputs, runs scans and returns the state. */
function run(c: CompileResult, inputs: Record<string, Value> = {}, scans = 1, from?: PlcState): PlcState {
    assert.ok(c.ok && c.program, errorsOf(c).join(' | '));
    let s = from ?? startPlc(createPlc(c.variables));
    for (const [n, v] of Object.entries(inputs)) s = setInput(s, c.variables, n, v);
    return runScans(c.program, c.variables, s, scans);
}

/** A one-rung ladder from text groups, for tests. */
function ladderOf(groups: string[][], output = 'Y'): LadderProgram {
    let n = 0;
    return {
        rungs: [
            {
                id: 'r1',
                comment: '',
                groups: groups.map((branches, gi) => ({ id: `g${gi}`, branches: branches.map((b, bi) => ({ id: `g${gi}b${bi}`, elements: b.split('&').filter((x) => x.trim()).map((x) => ({ id: `e${++n}`, kind: 'contact' as const, variable: x.trim().replace('!', ''), negated: x.trim().startsWith('!') })) })) })),
                outputs: [{ id: 'o1', kind: 'coil', variable: output }],
            },
        ],
    };
}

const truthTable = (c: CompileResult, names: string[], output = 'Y'): boolean[] => {
    const rows: boolean[] = [];
    for (let m = 0; m < 1 << names.length; m++) {
        const inputs = Object.fromEntries(names.map((n, i) => [n, !!(m & (1 << i))]));
        rows.push(run(c, inputs).outputs[output] === true);
    }
    return rows;
};

describe('Task 10 Control Logic Lab', () => {
    it('1. loads six complete projects that compile in both languages', () => {
        assert.deepEqual(PLC_PROJECTS.map((p) => p.title), ['Motor Start/Stop Control', 'Conveyor Belt Control', 'Object Detection and Sorting', 'Tank Filling Control', 'Traffic Signal Control', 'Robot Cell Start Permissive']);
        const terms = new Set(GLOSSARY_TERMS.map((t) => t.id));
        const units = new Set(DEFAULT_LEARNING_TRACKS_DATASET.units.map((u) => u.id));
        for (const p of PLC_PROJECTS) {
            assert.equal(getPlcProject(p.id), p);
            assert.ok(p.problem && p.objective && p.explanation && p.requirements.length >= 3 && p.expectedBehaviour.length >= 2 && p.scenario.length >= 5, p.id);
            assert.ok(p.variables.some((v) => v.kind === 'input') && p.variables.some((v) => v.kind === 'output'));
            assert.equal(new Set(p.variables.map((v) => v.name)).size, p.variables.length);
            assert.equal(new Set(p.variables.map((v) => v.address)).size, p.variables.length, 'every variable has its own simulated address');
            for (const v of p.variables) assert.ok(/^(IN|OUT|M)-\d+$/.test(v.address) && v.description.length > 3);
            for (const id of p.glossaryTermIds) assert.ok(terms.has(id), `${p.id}: ${id}`);
            for (const id of p.unitIds) assert.ok(units.has(id), `${p.id}: ${id}`);
            for (const language of ['ladder', 'structured-text'] as const) {
                const c = compileWork(p, starterWork(p, language));
                assert.deepEqual(errorsOf(c), [], `${p.id} ${language}`);
                assert.deepEqual(c.diagnostics, [], `${p.id} ${language}: no warnings either`);
            }
        }
        assert.equal(getPlcProject('nope'), undefined);
    });

    it('2. variable declarations', () => {
        const c = st('VAR Count : INT := 3; Level : REAL := 1.5; Delay : TIME := T#2s; Flag : BOOL := TRUE; T1 : TON; END_VAR Y := Flag;');
        assert.deepEqual(errorsOf(c), []);
        const declared = c.variables.filter((v) => v.kind === 'internal');
        assert.deepEqual(declared.map((v) => [v.name, v.type, v.initial]), [['Count', 'INT', 3], ['Level', 'REAL', 1.5], ['Delay', 'TIME', 2000], ['Flag', 'BOOL', true], ['T1', 'TON', undefined]]);
        const plc = createPlc(c.variables);
        assert.deepEqual([plc.memory.Count, plc.memory.Level, plc.memory.Delay, plc.memory.Flag, plc.blocks.T1.type], [3, 1.5, 2000, true, 'TON']);
        // Re-declaring an I/O variable with the same type is accepted (as in the worked example).
        assert.deepEqual(errorsOf(st('VAR A : BOOL; Y : BOOL; END_VAR Y := A;')), []);
        assert.match(errorsOf(st('VAR A : INT; END_VAR Y := TRUE;'))[0], /"A" is BOOL in the I\/O list but declared here as INT/);
        assert.match(errorsOf(st('VAR X : BOOL; X : BOOL; END_VAR Y := X;'))[0], /declared twice/);
        assert.match(errorsOf(st('VAR X : STRING; END_VAR'))[0], /not supported/);
        assert.match(errorsOf(st('VAR X : WORD; END_VAR'))[0], /not a supported type/);
        assert.match(errorsOf(st('VAR X : INT := TRUE; END_VAR'))[0], /initial value must be a INT constant/);
        assert.match(errorsOf(st('VAR X : BOOL;'))[0], /END_VAR/);
        assert.deepEqual([parseTimeLiteral('500ms'), parseTimeLiteral('5s'), parseTimeLiteral('1m30s'), parseTimeLiteral('abc'), parseTimeLiteral('5')], [500, 5000, 90000, null, null]);
        assert.deepEqual([formatTime(500), formatTime(3000), formatTime(120000)], ['T#500ms', 'T#3s', 'T#2m']);
    });

    it('3-4. ladder contacts and output coils', () => {
        const no = compileLadder(ladderOf([['A']]), IO);
        assert.deepEqual(truthTable(no, ['A']), [false, true], 'normally open: passes when TRUE');
        const nc = compileLadder(ladderOf([['!A']]), IO);
        assert.deepEqual(truthTable(nc, ['A']), [true, false], 'normally closed: passes when FALSE');
        // An output coil follows its rung in both directions.
        let s = run(no, { A: true });
        assert.equal(s.outputs.Y, true);
        s = run(no, { A: false }, 1, s);
        assert.equal(s.outputs.Y, false);
        // Set and reset coils latch.
        const latch: LadderProgram = { rungs: [{ ...ladderOf([['A']]).rungs[0], outputs: [{ id: 'o1', kind: 'set', variable: 'Y' }] }, { ...ladderOf([['B']]).rungs[0], id: 'r2', outputs: [{ id: 'o2', kind: 'reset', variable: 'Y' }] }] };
        const lc = compileLadder(latch, IO.filter((v) => v.name !== 'Z'));
        s = run(lc, { A: true });
        s = run(lc, { A: false }, 3, s);
        assert.equal(s.outputs.Y, true, 'set coil holds after the rung goes false');
        s = run(lc, { B: true }, 1, s);
        assert.equal(s.outputs.Y, false, 'reset coil clears it');
        s = run(lc, { A: true, B: true }, 1, s);
        assert.equal(s.outputs.Y, false, 'the later rung (reset) wins in one scan');
        // An unconditional rung (a plain wire) is always true.
        assert.equal(run(compileLadder(ladderOf([['']]), IO)).outputs.Y, true);
        assert.deepEqual(contactChoices([...IO, { name: 'T1', type: 'TON', kind: 'internal', address: 'M-1', description: '' }]), ['A', 'B', 'C', 'Y', 'Z', 'T1.Q']);
        assert.equal(LADDER_INSTRUCTIONS.length, 9);
    });

    it('5-6. series (AND) and parallel (OR) ladder logic, with power flow', () => {
        const series = compileLadder(ladderOf([['A & B']]), IO);
        assert.deepEqual(truthTable(series, ['A', 'B']), [false, false, false, true]);
        const parallel = compileLadder(ladderOf([['A', 'B']]), IO);
        assert.deepEqual(truthTable(parallel, ['A', 'B']), [false, true, true, true]);
        // (A OR B) AND NOT C
        const mixedLadder = ladderOf([['A', 'B'], ['!C']]);
        const mixed = compileLadder(mixedLadder, IO);
        assert.deepEqual(truthTable(mixed, ['A', 'B', 'C']), [false, true, true, true, false, false, false, false]);
        assert.equal(describeRung(mixedLadder.rungs[0]), '(A OR B) AND NOT C -> Y');
        assert.deepEqual(rungCondition(mixedLadder.rungs[0]), parseExpression('(A OR B) AND NOT C'), 'the rung compiles to the same expression as the text');

        // Power flow traced from PLC memory.
        const s = run(mixed, { A: false, B: true, C: false });
        const trace = traceRung(mixedLadder.rungs[0], (e) => evaluateOnState(e, s, mixed.variables) === true);
        assert.deepEqual(trace, { power: true, groups: [{ power: true, branches: [{ power: false, elements: [false] }, { power: true, elements: [true] }] }, { power: true, branches: [{ power: true, elements: [true] }] }] });
        const blocked = run(mixed, { C: true }, 1, s);
        const t2 = traceRung(mixedLadder.rungs[0], (e) => evaluateOnState(e, blocked, mixed.variables) === true);
        assert.deepEqual([t2.power, t2.groups[0].power, t2.groups[1].power, blocked.outputs.Y], [false, true, false, false], 'power stops at the open contact');
        // An unconfigured contact shows no power instead of failing.
        const unset = addElement(ladderOf([['A']]), 'r1', 'g0b0', 'contact');
        assert.equal(traceRung(unset.rungs[0], () => true).groups[0].branches[0].elements[1], false);
    });

    it('5b. the ladder edit operations change the executable model', () => {
        let l: LadderProgram = { rungs: [] };
        l = addRung(l);
        const rungId = l.rungs[0].id;
        const branchId = l.rungs[0].groups[0].branches[0].id;
        assert.ok(compileLadder(l, IO).diagnostics.some((d) => /has no output/.test(d.message)));
        l = addElement(l, rungId, branchId, 'contact');
        const e1 = l.rungs[0].groups[0].branches[0].elements[0].id;
        l = updateElement(l, rungId, e1, { variable: 'A' });
        l = addOutput(l, rungId, 'coil');
        assert.match(errorsOf(compileLadder(l, IO))[0], /Rung 1: Choose a variable for the coil/);
        l = updateOutput(l, rungId, l.rungs[0].outputs[0].id, { variable: 'Y' });
        assert.deepEqual(truthTable(compileLadder(l, IO), ['A']), [false, true]);
        // Add a parallel branch with B, then a series group with NOT C.
        l = addBranch(l, rungId, l.rungs[0].groups[0].id);
        const b2 = l.rungs[0].groups[0].branches[1].id;
        l = addElement(l, rungId, b2, 'contact');
        l = updateElement(l, rungId, l.rungs[0].groups[0].branches[1].elements[0].id, { variable: 'B' });
        l = addGroup(l, rungId);
        const b3 = l.rungs[0].groups[1].branches[0].id;
        l = addElement(l, rungId, b3, 'contact');
        l = updateElement(l, rungId, l.rungs[0].groups[1].branches[0].elements[0].id, { variable: 'C', negated: true });
        assert.equal(describeRung(l.rungs[0]), '(A OR B) AND NOT C -> Y');
        assert.deepEqual(truthTable(compileLadder(l, IO), ['A', 'B', 'C']), [false, true, true, true, false, false, false, false]);
        const allIds = [l.rungs[0].id, ...l.rungs[0].outputs.map((o) => o.id), ...l.rungs[0].groups.flatMap((g) => [g.id, ...g.branches.flatMap((b) => [b.id, ...b.elements.map((e) => e.id)])])];
        assert.equal(new Set(allIds).size, allIds.length, 'ids are unique');
        // Rearranging and removing.
        l = addElement(l, rungId, branchId, 'contact');
        const e2 = l.rungs[0].groups[0].branches[0].elements[1].id;
        l = updateElement(l, rungId, e2, { variable: 'C' });
        l = moveElement(l, rungId, e2, -1);
        assert.deepEqual(l.rungs[0].groups[0].branches[0].elements.map((e) => (e.kind === 'contact' ? e.variable : '')), ['C', 'A']);
        assert.deepEqual(moveElement(l, rungId, e2, -1), l, 'moving past the end changes nothing');
        l = removeElement(l, rungId, e2);
        l = removeBranch(l, rungId, b2);
        l = removeBranch(l, rungId, b3);
        assert.equal(describeRung(l.rungs[0]), 'A -> Y', 'removing the last branch of a group removes the group');
        l = addRung(l);
        const second = l.rungs[1].id;
        assert.deepEqual(moveRung(l, second, -1).rungs.map((r) => r.id), [second, rungId]);
        assert.equal(moveRung(l, rungId, -1), l);
        l = removeOutput(l, rungId, l.rungs[0].outputs[0].id);
        assert.equal(l.rungs[0].outputs.length, 0);
        assert.equal(removeRung(l, second).rungs.length, 1);
    });

    it('7. Structured Text parsing', () => {
        assert.deepEqual(parseExpression('A OR B AND NOT C'), parseExpression('A OR (B AND (NOT C))'), 'AND binds tighter than OR, NOT tightest');
        assert.deepEqual(parseExpression('1 + 2 * 3 > 6 AND A'), parseExpression('((1 + (2 * 3)) > 6) AND A'));
        assert.notDeepEqual(parseExpression('(A OR B) AND C'), parseExpression('A OR B AND C'));
        assert.deepEqual(parseExpression('T1.q'), { kind: 'member', instance: 'T1', member: 'Q' });
        assert.deepEqual(parseExpression('T#1m30s'), { kind: 'literal', type: 'TIME', value: 90000 });
        // Keywords are case-insensitive; comments are ignored.
        const c = st(`(* block
            comment *)
            if a_is_not_a_var = 1 then y := true; end_if; // line comment`, [...IO, { name: 'a_is_not_a_var', type: 'INT', kind: 'internal', address: 'M-1', description: '' }, bool('y', 'output')]);
        assert.deepEqual(errorsOf(c), []);
        // Errors carry a line and column and say what was expected.
        const bad = st('Y := A AND ;\nZ := B;');
        assert.equal(bad.ok, false);
        assert.deepEqual([bad.diagnostics[0].line, bad.diagnostics[0].column], [1, 12]);
        assert.match(bad.diagnostics[0].message, /Expected a value, but found ";"/);
        assert.match(errorsOf(st('Y := A\nZ := B;'))[0], /Expected ";" at the end of the assignment, but found "Z"/);
        assert.deepEqual([st('Y := A\nZ := B;').diagnostics[0].line], [2]);
        assert.match(errorsOf(st('IF A THEN Y := TRUE;'))[0], /Expected "ELSIF" or "ELSE" or "END_IF" before the end of the program/);
        assert.match(errorsOf(st('Y = A;'))[0], /Expected ":=" or "\("/);
        assert.match(errorsOf(st('Y := A $ B;'))[0], /Unexpected character "\$"/);
        assert.match(errorsOf(st('(* open'))[0], /comment is not closed/);
        assert.match(errorsOf(st('FOR i := 1 TO 3 DO END_FOR;'))[0], /"FOR" is not supported/);
        assert.match(errorsOf(st('WHILE A DO END_WHILE;'))[0], /"WHILE" is not supported/);
        // It is parsed, never executed as JavaScript.
        assert.equal(st('Y := alert(1);').ok, false);
        assert.equal(st('Y := (function(){ return true })();').ok, false);
        assert.equal(read('engine', 'structuredText.ts').includes('eval('), false);
        assert.equal(/new Function/.test(read('engine', 'structuredText.ts') + read('engine', 'runtime.ts')), false);
    });

    it('8-9. Structured Text execution, IF / ELSIF / ELSE and CASE', () => {
        // The worked example from the task brief runs as written.
        const example = st(`VAR
    StartButton : BOOL;
    StopButton : BOOL;
    MotorOutput : BOOL;
END_VAR

IF StartButton AND NOT StopButton THEN
    MotorOutput := TRUE;
ELSE
    MotorOutput := FALSE;
END_IF;`, [bool('StartButton', 'input'), bool('StopButton', 'input'), bool('MotorOutput', 'output')]);
        assert.deepEqual(truthTable(example, ['StartButton', 'StopButton'], 'MotorOutput'), [false, true, false, false]);

        const branches = st(`VAR N : INT; R : INT; END_VAR
            IF A AND B THEN R := 1; ELSIF A THEN R := 2; ELSIF B THEN R := 3; ELSE R := 4; END_IF;
            Y := R = 1; Z := R >= 3;`);
        const r = (a: boolean, b: boolean) => run(branches, { A: a, B: b }).memory.R;
        assert.deepEqual([r(true, true), r(true, false), r(false, true), r(false, false)], [1, 2, 3, 4]);
        // IF without ELSE leaves the value alone.
        const hold = st('IF A THEN Y := TRUE; END_IF;');
        let s = run(hold, { A: true });
        s = run(hold, { A: false }, 2, s);
        assert.equal(s.outputs.Y, true);

        const arithmetic = st(`VAR I : INT; X : REAL; END_VAR
            I := (7 + 5) * 2 - 20 / 3 MOD 4; X := 7 / 2.0 + I; Y := I = 22 AND X = 25.5 AND -I < 0 AND 3 <> 4 AND (TRUE XOR FALSE);`);
        s = run(arithmetic);
        assert.deepEqual([s.memory.I, s.memory.X, s.outputs.Y], [22, 25.5, true], 'INT division truncates; * / MOD bind tighter than + -');

        const cases = st(`VAR Step : INT; Out : INT; END_VAR
            IF A THEN Step := Step + 1; END_IF;
            CASE Step OF
                0: Out := 10;
                1, 2: Out := 20; Y := TRUE;
                3: Out := 30;
            ELSE Out := 99;
            END_CASE;`);
        s = run(cases);
        assert.equal(s.memory.Out, 10);
        s = run(cases, { A: true }, 1, s);
        assert.deepEqual([s.memory.Step, s.memory.Out, s.outputs.Y], [1, 20, true]);
        s = run(cases, {}, 1, s);
        assert.equal(s.memory.Out, 20, 'second label of the same branch');
        s = run(cases, {}, 1, s);
        assert.equal(s.memory.Out, 30);
        s = run(cases, {}, 1, s);
        assert.equal(s.memory.Out, 99, 'ELSE branch');

        // Type errors are caught before the program runs.
        assert.match(errorsOf(st('Y := 5;'))[0], /Cannot assign a INT value to "Y", which is BOOL/);
        assert.match(errorsOf(st('IF 5 THEN Y := TRUE; END_IF;'))[0], /An IF condition must be a BOOL expression/);
        assert.match(errorsOf(st('Y := A AND 3;'))[0], /AND needs BOOL values/);
        assert.match(errorsOf(st('Y := Nope;'))[0], /Unknown variable "Nope"/);
        assert.match(errorsOf(st('VAR T1 : TON; END_VAR Y := T1;'))[0], /Use one of its outputs, for example T1\.Q/);
        assert.match(errorsOf(st('VAR T1 : TON; END_VAR Y := T1.CV;'))[0], /A TON has no output "CV"/);
        assert.match(errorsOf(st('CASE A OF 1: Y := TRUE; END_CASE;'))[0], /CASE selector must be an INT/);
        assert.match(errorsOf(st('VAR N : INT; END_VAR CASE N OF 1: Y := TRUE; 1: Y := FALSE; END_CASE;'))[0], /CASE value 1 is listed twice/);
        assert.match(errorsOf(st('A := TRUE;'))[0], /"A" is an input/);
        assert.ok(st('Y := A;').diagnostics.some((d) => d.severity === 'warning' && /Output "Z" is never written/.test(d.message)));
    });

    it('10-12. inputs, outputs and the order of the scan cycle', () => {
        const c = st('Y := A; Z := Y;');
        let s = createPlc(c.variables);
        assert.deepEqual([s.status, s.scan, s.inputs.A, s.outputs.Y], ['stopped', 0, false, false]);
        assert.equal(scanOnce(c.program!, c.variables, s), s, 'a stopped PLC does not scan');
        s = startPlc(s);
        // An input change is latched at the start of the next scan, not immediately.
        s = setInput(s, c.variables, 'A', true);
        assert.deepEqual([s.inputs.A, s.memory.A, s.outputs.Y], [true, false, false], 'panel changed; input image and outputs not yet');
        s = scanOnce(c.program!, c.variables, s);
        assert.deepEqual([s.scan, s.memory.A, s.outputs.Y, s.outputs.Z], [1, true, true, true], 'read, execute top to bottom, then write');
        assert.deepEqual(s.lastScan, { number: 1, inputs: { A: true, B: false, C: false }, outputs: { Y: true, Z: true }, simulatedMs: SCAN_TIME_MS, statementsExecuted: 2 });
        assert.equal(s.elapsedMs, SCAN_TIME_MS);
        // Statement order matters: Z reads the Y of the previous scan when it comes first.
        const reversed = st('Z := Y; Y := A;');
        let t = run(reversed, { A: true });
        assert.deepEqual([t.outputs.Y, t.outputs.Z], [true, false]);
        t = run(reversed, {}, 1, t);
        assert.equal(t.outputs.Z, true, 'one scan later');
        // Outputs change only at the end of a scan: an output written twice shows its last value.
        assert.equal(run(st('Y := TRUE; Y := FALSE; Z := A;')).outputs.Y, false);
        // Invalid input changes are ignored.
        assert.equal(setInput(s, c.variables, 'Y', true), s, 'an output cannot be set from the panel');
        assert.equal(setInput(s, c.variables, 'Nope', true), s);
        assert.equal(setInput(s, c.variables, 'A', 5), s, 'wrong type');
        assert.equal(setInput(s, c.variables, 'A', true), s, 'no change');
        const io = getIoSnapshot(s, c.variables);
        assert.deepEqual(io.map((p) => [p.name, p.kind, p.value]), [['A', 'input', true], ['B', 'input', false], ['C', 'input', false], ['Y', 'output', true], ['Z', 'output', true]]);
        assert.ok(s.log.some((l) => l.message === 'Output Y changed to TRUE.') && s.log.some((l) => l.message === 'Input A set to TRUE.'));
        // STOP switches every output off but keeps memory; scanning ends.
        const stopped = stopPlc(s, c.variables);
        assert.deepEqual([stopped.status, stopped.outputs.Y, stopped.outputs.Z, stopped.memory.Y], ['stopped', false, false, true]);
        assert.equal(scanOnce(c.program!, c.variables, stopped), stopped);
        assert.equal(SCAN_TIME_MS, 100);
    });

    it('13. timers: TON and TOF on deterministic simulated time', () => {
        const ton = st('VAR T1 : TON; END_VAR T1(IN := A, PT := T#500ms); Y := T1.Q;');
        let s = run(ton, { A: true });
        assert.deepEqual([s.blocks.T1.et, s.outputs.Y], [0, false], 'the first scan with IN starts the timer');
        s = run(ton, {}, 4, s);
        assert.deepEqual([s.blocks.T1.et, s.outputs.Y], [400, false]);
        s = run(ton, {}, 1, s);
        assert.deepEqual([s.blocks.T1.et, s.outputs.Y, s.blocks.T1.preset], [500, true, 500], 'done after PT / scan time further scans');
        s = run(ton, {}, 5, s);
        assert.equal(s.blocks.T1.et, 500, 'ET stops at PT');
        assert.ok(s.log.some((l) => l.message === 'TON T1.Q became TRUE.'));
        s = run(ton, { A: false }, 1, s);
        assert.deepEqual([s.blocks.T1.et, s.outputs.Y], [0, false], 'IN off resets at once');
        // An input shorter than the preset never finishes it.
        s = run(ton, { A: true }, 3, s);
        s = run(ton, { A: false }, 1, s);
        s = run(ton, { A: true }, 3, s);
        assert.equal(s.outputs.Y, false);

        const tof = st('VAR T1 : TOF; END_VAR T1(IN := A, PT := T#300ms); Y := T1.Q;');
        s = run(tof);
        assert.equal(s.outputs.Y, false, 'off until IN has been on');
        s = run(tof, { A: true }, 1, s);
        assert.equal(s.outputs.Y, true, 'on at once with IN');
        s = run(tof, { A: false }, 3, s);
        assert.deepEqual([s.blocks.T1.et, s.outputs.Y], [200, true], 'held after IN goes off');
        s = run(tof, {}, 1, s);
        assert.deepEqual([s.blocks.T1.et, s.outputs.Y], [300, false], 'off after the preset');
        s = run(tof, { A: true }, 1, s);
        s = run(tof, { A: false }, 2, s);
        s = run(tof, { A: true }, 1, s);
        assert.deepEqual([s.blocks.T1.et, s.outputs.Y], [0, true], 'IN back on restarts the hold');
        // The block function itself, with a different scan time.
        const b: BlockState = { type: 'TON', q: false, et: 0, cv: 0, previous: false, preset: 0 };
        let x = callBlock(b, { IN: true, PT: 100 }, 50);
        x = callBlock(x, { IN: true, PT: 100 }, 50);
        x = callBlock(x, { IN: true, PT: 100 }, 50);
        assert.deepEqual([x.et, x.q], [100, true]);
        assert.equal(callBlock(b, { IN: true, PT: 0 }, 50).q, true, 'a zero preset is done at once');
        assert.match(errorsOf(st('VAR T1 : TON; END_VAR T1(IN := A); Y := T1.Q;'))[0], /needs the input PT/);
        assert.match(errorsOf(st('VAR T1 : TON; END_VAR T1(IN := A, PT := 5); Y := T1.Q;'))[0], /Input PT of T1 needs TIME, not INT/);
        assert.match(errorsOf(st('VAR T1 : TON; END_VAR T1(IN := A, PT := T#1s, CU := A); Y := T1.Q;'))[0], /A TON has no input "CU"/);
        assert.match(errorsOf(st('Nope(IN := A, PT := T#1s);'))[0], /Unknown timer or counter "Nope"/);
    });

    it('14. counters: CTU counts rising edges and resets', () => {
        const c = st('VAR C1 : CTU; END_VAR C1(CU := A, R := B, PV := 3); Y := C1.Q; Z := C1.CV >= 2;');
        let s = run(c, { A: true }, 5);
        assert.equal(s.blocks.C1.cv, 1, 'an input held on for five scans is one count');
        const pulse = (state: PlcState) => run(c, { A: true }, 1, run(c, { A: false }, 1, state));
        s = pulse(s);
        assert.deepEqual([s.blocks.C1.cv, s.outputs.Y, s.outputs.Z], [2, false, true]);
        s = pulse(s);
        assert.deepEqual([s.blocks.C1.cv, s.outputs.Y, s.blocks.C1.preset], [3, true, 3], 'Q at the preset');
        s = pulse(s);
        assert.equal(s.blocks.C1.cv, 4, 'keeps counting past the preset');
        s = run(c, { B: true }, 1, s);
        assert.deepEqual([s.blocks.C1.cv, s.outputs.Y], [0, false], 'reset');
        s = run(c, { A: false }, 1, s);
        s = run(c, { A: true }, 1, s);
        assert.equal(s.blocks.C1.cv, 0, 'reset has priority over counting');
        s = run(c, { B: false, A: false }, 1, s);
        s = run(c, { A: true }, 1, s);
        assert.equal(s.blocks.C1.cv, 1);
        // R is optional in a call.
        assert.deepEqual(errorsOf(st('VAR C1 : CTU; END_VAR C1(CU := A, PV := 2); Y := C1.Q;')), []);
    });

    it('15-16. interlocks explain why an output is inhibited, and stop conditions win', () => {
        const p = getPlcProject('robot-cell-permissive')!;
        const c = compileWork(p, starterWork(p));
        const def = p.interlocks[0];
        let s = createPlc(c.variables);
        assert.equal(evaluateInterlock(def, s, c.variables).reason, 'RobotEnable is off because the PLC is not running.');
        s = run(c);
        let e = evaluateInterlock(def, s, c.variables);
        assert.deepEqual([e.permitted, e.outputOn, e.conditions.every((x) => x.satisfied)], [true, false, true]);
        assert.equal(e.reason, 'RobotEnable is off although every permissive holds. Press Cell start with the robot at home.');
        s = run(c, { CellStart: true }, 1, s);
        e = evaluateInterlock(def, s, c.variables);
        assert.deepEqual([e.outputOn, e.reason], [true, 'RobotEnable is on: every permissive condition holds.']);
        // Stop conditions: each one alone removes the enable, even while start is held.
        for (const [name, value, label] of [['GuardDoorClosed', false, 'Guard door closed'], ['EStopHealthy', false, 'Emergency stop healthy'], ['AirPressureOk', false, 'Air pressure present'], ['RobotInAuto', false, 'Robot in automatic'], ['CellStop', true, 'Cell stop not pressed']] as const) {
            const t = run(c, { [name]: value }, 1, s);
            const ev = evaluateInterlock(def, t, c.variables);
            assert.equal(t.outputs.RobotEnable, false, `${name} stops the robot although Start is still pressed`);
            assert.deepEqual([ev.permitted, ev.outputOn], [false, false]);
            assert.equal(ev.reason, `RobotEnable is inhibited by: ${label}.`);
        }
        const two = evaluateInterlock(def, run(c, { GuardDoorClosed: false, AirPressureOk: false }, 1, s), c.variables);
        assert.equal(two.reason, 'RobotEnable is inhibited by: Guard door closed; Air pressure present.');
        // The output is never on while a listed permissive is missing, in any project.
        for (const project of PLC_PROJECTS) {
            const compiled = compileWork(project, starterWork(project));
            let state = startPlc(createPlc(compiled.variables));
            for (const step of project.scenario) {
                for (const [n, v] of Object.entries(step.set ?? {})) state = setInput(state, compiled.variables, n, v);
                for (let i = 0; i < step.scans; i++) {
                    state = scanOnce(compiled.program!, compiled.variables, state);
                    for (const d of project.interlocks) {
                        const ev = evaluateInterlock(d, state, compiled.variables);
                        if (ev.outputOn) assert.ok(ev.permitted, `${project.id}: ${d.output} on with a permissive missing at scan ${state.scan}`);
                    }
                }
            }
        }
        // A condition that cannot be evaluated is reported, not treated as satisfied.
        const broken = evaluateInterlock({ id: 'x', output: 'RobotEnable', name: 'x', conditions: [{ label: 'Bad', expression: 'Nope AND' }] }, s, c.variables);
        assert.deepEqual([broken.conditions[0].satisfied, broken.permitted, broken.conditions[0].error !== null], [false, false, true]);
        assert.match(SAFETY_NOTICE, /not a certified safety PLC/);
        assert.match(SAFETY_NOTICE, /do not replace certified safety circuits/);
    });

    it('17. invalid ladder programs are reported with the rung', () => {
        const messages = (l: LadderProgram, v: VariableDeclaration[] = IO) => compileLadder(l, v).diagnostics.map((d) => `${d.severity}: ${d.message}`);
        const base = ladderOf([['A']]);
        assert.ok(messages({ rungs: [] }).includes('warning: The program has no rungs.'));
        assert.ok(messages({ rungs: [{ ...base.rungs[0], outputs: [] }] }).includes('error: Rung 1 has no output. Add a coil, timer or counter.'));
        assert.ok(messages(ladderOf([['Nope']])).includes('error: Rung 1: Unknown variable "Nope".'));
        assert.ok(messages(ladderOf([['A']], 'A')).some((m) => /"A" is an input/.test(m)));
        assert.ok(messages(addElement(base, 'r1', 'g0b0', 'contact')).includes('error: Rung 1: Choose a variable for this contact.'));
        const compare = updateElement(addElement(base, 'r1', 'g0b0', 'compare'), 'r1', 'e1', {});
        assert.ok(messages(compare).some((m) => /Enter a comparison/.test(m)));
        const notCompare = { rungs: [{ ...base.rungs[0], groups: [{ id: 'g', branches: [{ id: 'b', elements: [{ id: 'e', kind: 'compare' as const, expression: 'A AND B' }] }] }] }] };
        assert.ok(messages(notCompare).some((m) => /is not a comparison/.test(m)));
        const twoCoils: LadderProgram = { rungs: [base.rungs[0], { ...ladderOf([['B']]).rungs[0], id: 'r2' }] };
        assert.ok(messages(twoCoils).some((m) => /warning: Rung 2: "Y" is also driven by an output coil in rung 1/.test(m)));
        const wrongBlock: LadderProgram = { rungs: [{ ...base.rungs[0], outputs: [{ id: 'o', kind: 'TON', instance: 'C1', presetMs: 100 }] }] };
        assert.ok(messages(wrongBlock, [...IO, { name: 'C1', type: 'CTU', kind: 'internal', address: 'M-1', description: '' }]).some((m) => /Rung 1: "C1" is declared as CTU, not TON/.test(m)));
        assert.equal(compileLadder(twoCoils, IO).ok, true, 'warnings do not stop the program');
        assert.deepEqual(compileLadder(ladderOf([['Nope']]), IO).diagnostics[0].rungId, 'r1');
        // A project variable can be added for ladder, with validation.
        const p = PLC_PROJECTS[0];
        const work = starterWork(p);
        const added = addWorkVariable(p, work, 'RunTimer', 'TON');
        assert.ok(typeof added !== 'string' && added.extraVariables[0].name === 'RunTimer');
        assert.equal(addWorkVariable(p, work, 'StartButton', 'BOOL'), '"StartButton" already exists.');
        assert.match(addWorkVariable(p, work, '9lives', 'BOOL') as string, /starts with a letter/);
        assert.ok(typeof added !== 'string' && compileWork(p, added).variables.some((v) => v.name === 'RunTimer'));
    });

    it('18. runtime errors stop the PLC safely with a clear message', () => {
        const div = st('VAR N : INT; D : INT; END_VAR IF A THEN N := 10 / D; END_IF; Y := TRUE;');
        let s = run(div);
        assert.deepEqual([s.status, s.outputs.Y], ['running', true]);
        s = run(div, { A: true }, 1, s);
        assert.equal(s.status, 'fault');
        assert.equal(s.fault, 'Runtime error in scan 2: Division by zero. The PLC is in FAULT and all outputs are off.');
        assert.equal(s.outputs.Y, false, 'every output is switched off');
        assert.equal(s.scan, 1, 'the failed scan is not counted as completed');
        assert.equal(scanOnce(div.program!, div.variables, s), s, 'a faulted PLC does not scan');
        assert.equal(startPlc(s), s, 'it must be reset first');
        assert.ok(s.log.some((l) => l.kind === 'fault'));
        const overflow = st('VAR N : INT := 32000; END_VAR N := N + 500; Y := TRUE;');
        s = run(overflow, {}, 2);
        assert.equal(s.status, 'fault');
        assert.match(s.fault!, /INT overflow: the result 33000 is outside -32768 to 32767/);
        assert.match(run(st('VAR N : INT; END_VAR N := 5 MOD N; Y := TRUE;')).fault!, /Division by zero/);
        // The scenario runner reports a fault instead of passing.
        const p = PLC_PROJECTS[0];
        const faulty = compileStructuredText('VAR N : INT; END_VAR N := 1 / N; MotorOutput := TRUE; RunLamp := TRUE;', p.variables);
        const result = runScenario(p, faulty);
        assert.deepEqual([result.compiled, result.passed, result.fault !== null, result.steps.length], [true, false, true, 1]);
        assert.deepEqual(runScenario(p, st('Y := ;', p.variables)), { compiled: false, passed: false, steps: [], fault: null });
    });

    it('19. reset returns the PLC to its initial state', () => {
        const p = getPlcProject('object-sorting')!;
        const c = compileWork(p, starterWork(p));
        let s = run(c, { PartSensor: true, MetalSensor: true }, 3);
        assert.ok(s.scan === 3 && s.blocks.PartCounter.cv === 1 && s.outputs.Diverter === true && s.log.length > 0);
        s = resetPlc(c.variables);
        assert.deepEqual(s, createPlc(c.variables));
        assert.deepEqual([s.status, s.scan, s.elapsedMs, s.blocks.PartCounter.cv, s.inputs.PartSensor, s.outputs.Diverter, s.log.length, s.fault], ['stopped', 0, 0, 0, false, false, 0, null]);
        // Initial values come back too.
        const robot = getPlcProject('robot-cell-permissive')!;
        const rc = compileWork(robot, starterWork(robot));
        assert.equal(resetPlc(rc.variables).inputs.EStopHealthy, true);
    });

    it('20. every project scenario passes in both languages, and the two languages agree scan by scan', () => {
        for (const p of PLC_PROJECTS) {
            const ladder = compileWork(p, starterWork(p, 'ladder'));
            const text = compileWork(p, starterWork(p, 'structured-text'));
            for (const [name, c] of [['ladder', ladder], ['structured text', text]] as const) {
                const r = runScenario(p, c);
                assert.equal(r.passed, true, `${p.id} (${name}): ${r.steps.filter((s) => !s.passed).map((s) => `${s.step.description} ${JSON.stringify(s.differences)}`).join('; ')}`);
                assert.equal(r.steps.length, p.scenario.length);
                assert.deepEqual(runScenario(p, c), r, 'deterministic');
            }
            // Same inputs, same outputs after every single scan.
            let a = startPlc(createPlc(ladder.variables));
            let b = startPlc(createPlc(text.variables));
            let scans = 0;
            for (const step of p.scenario) {
                for (const [n, v] of Object.entries(step.set ?? {})) {
                    a = setInput(a, ladder.variables, n, v);
                    b = setInput(b, text.variables, n, v);
                }
                for (let i = 0; i < step.scans; i++) {
                    a = scanOnce(ladder.program!, ladder.variables, a);
                    b = scanOnce(text.program!, text.variables, b);
                    assert.deepEqual(a.outputs, b.outputs, `${p.id}: outputs differ at scan ${a.scan}`);
                    scans++;
                }
            }
            assert.ok(scans >= 6, p.id);
        }
        // A wrong program fails its scenario, with the differing output named.
        const p = PLC_PROJECTS[0];
        const noSealIn = compileStructuredText('MotorOutput := StartButton AND NOT StopButton AND EStopHealthy; RunLamp := MotorOutput;', p.variables);
        const r = runScenario(p, noSealIn);
        assert.equal(r.passed, false);
        const failed = r.steps.find((s) => !s.passed)!;
        assert.equal(failed.step.description, 'Start released: the seal-in holds.');
        assert.deepEqual(failed.differences, [{ name: 'MotorOutput', expected: true, actual: false }, { name: 'RunLamp', expected: true, actual: false }]);
    });

    it('21. saved work, the robot link and the screen wiring', () => {
        const p = PLC_PROJECTS[0];
        const memory = new Map<string, string>();
        const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
        const store = new BrowserProjectStore(storage);
        assert.equal(store.load(p), null);
        const edited = { ...starterWork(p, 'structured-text'), structuredText: 'MotorOutput := StartButton; RunLamp := FALSE;' };
        store.save(edited);
        assert.deepEqual(new BrowserProjectStore(storage).load(p), edited, 'survives a reload');
        assert.equal(store.load(PLC_PROJECTS[1]), null, 'projects are saved separately');
        store.clear(p.id);
        assert.equal(store.load(p), null);
        assert.equal(parseStoredWork('not json', p), null);
        assert.equal(parseStoredWork(JSON.stringify({ ...edited, projectId: 'other' }), p), null);
        assert.equal(parseStoredWork(JSON.stringify({ ...edited, ladder: { rungs: [{ id: 1 }] } }), p), null);
        assert.equal(parseStoredWork(JSON.stringify({ ...edited, language: 'python' }), p), null);
        assert.throws(() => new BrowserProjectStore(null).save(edited), /cannot be saved/);

        // Robot signals come from the System Simulation Lab's kinematics engine.
        assert.deepEqual(robotSignals(GENERIC_SIX_AXIS.home), { RobotAtHome: true, RobotClearOfSingularity: true, pose: 'Custom pose' });
        const moved = GENERIC_SIX_AXIS.home.map((q, i) => (i === 1 ? q + 0.2 : q));
        assert.equal(robotSignals(moved).RobotAtHome, false);
        assert.deepEqual(robotPoseSignals().map((s) => [s.presetId, s.RobotAtHome, s.RobotClearOfSingularity]), [['home', true, true], ['reach-forward', false, true], ['wrist-singular', false, false], ['elbow-singular', false, false], ['shoulder-singular', false, false]]);
        // Driving the PLC input from a robot pose changes what the program allows.
        const cell = getPlcProject('robot-cell-permissive')!;
        const c = compileWork(cell, starterWork(cell));
        const away = run(c, { RobotAtHome: robotSignals(moved).RobotAtHome, CellStart: true });
        assert.equal(away.outputs.RobotEnable, false);
        assert.equal(run(c, { RobotAtHome: robotSignals(GENERIC_SIX_AXIS.home).RobotAtHome }, 1, away).outputs.RobotEnable, true);

        const lab = read('ui', 'ControlLogicLab.tsx');
        const editor = read('ui', 'LadderEditor.tsx');
        for (const call of ['compileWork(project, work)', 'scanOnce(program, variables', 'setInput(s, variables', 'traceRung(rung', 'evaluateInterlock(d, plc, variables)', 'runScenario(project, compiled)', 'getIoSnapshot(plc, variables)', 'robotPoseSignals()', 'store.save(work)']) assert.ok(lab.includes(call), call);
        for (const op of ['addRung(', 'addElement(', 'addBranch(', 'addGroup(', 'addOutput(', 'updateElement(', 'updateOutput(', 'moveElement(', 'moveRung(', 'removeElement(', 'removeBranch(', 'removeOutput(', 'removeRung(']) assert.ok(editor.includes(op), op);
        for (const text of ['SAFETY_NOTICE', 'STANDARDS_NOTICE', '<PracticeSimulationChip', 'does not represent the scan time of a real PLC', 'Run', 'Scan once', 'Stop', 'Reset', 'Save project', 'Restore starter', 'Messages', 'Runtime log', 'Variable monitor', 'Interlocks', 'Scan cycle', 'aria-label="Structured Text program"', 'role="alert"', 'not real PLC addresses']) assert.ok(lab.includes(text), text);
        for (const file of [lab, editor]) {
            assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(file), false, 'no hard-coded colours');
            assert.equal(/\p{Extended_Pictographic}/u.test(file), false, 'no emoji');
        }
        assert.ok(lab.includes('xl:grid-cols-[280px_minmax(0,1fr)_320px]') && editor.includes('overflow-x-auto'));

        const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'labs', 'plc', 'page.tsx'), 'utf8');
        assert.ok(page.includes('<ModuleShell moduleId="control-logic-lab">') && !page.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'control-logic-lab')!.implementation, 'built');
        assert.deepEqual(getModuleModes('control-logic-lab').map((m) => m.availability), ['available', 'planned', 'available', 'available', 'planned', 'planned', 'planned']);

        assert.deepEqual(PLC_NOTES.map((n) => n.title), ['PLC fundamentals', 'PLC architecture', 'Scan cycle', 'Ladder Logic', 'Structured Text', 'Digital inputs and outputs', 'Timers and counters', 'Interlocks', 'PLC troubleshooting']);
        const terms = new Set(GLOSSARY_TERMS.map((t) => t.id));
        for (const n of PLC_NOTES) for (const id of n.glossaryTermIds) assert.ok(terms.has(id), `${n.id}: ${id}`);
        assert.match(STANDARDS_NOTICE, /not a conforming implementation/);
        assert.ok(ST_SUPPORTED.length >= 6 && ST_NOT_SUPPORTED.some((s) => /FOR, WHILE and REPEAT/.test(s)));
    });
});
