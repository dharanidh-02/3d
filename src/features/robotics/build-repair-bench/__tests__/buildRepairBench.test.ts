import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { getModuleModes } from '../../ui/modes';
import {
    BrowserBenchStore,
    benchReducer,
    computeDerived,
    createBench,
    currentStep,
    evaluateRule,
    finishIssues,
    fitIssues,
    getDerivedValues,
    getEquipment,
    getRunSummary,
    getWorkflow,
    identifyOptions,
    parseStoredProgress,
    removeIssues,
    runProgress,
    runReducer,
    startRun,
    validateBenchConfig,
    type BenchConfig,
    type BenchState,
    type RunAction,
    type RunState,
} from '../module/index';
import { ROBOTICS_BENCH as C } from '../sector/benchConfig';

const ROOT = process.cwd();
const FEATURE = join(ROOT, 'src', 'features', 'robotics', 'build-repair-bench');
const AT = '2026-12-02T10:00:00.000Z';

const begin = (id: string, config: BenchConfig = C): RunState => startRun(config, id)!;
const act = (run: RunState, ...actions: RunAction[]): RunState => actions.reduce((r, a) => runReducer(C, r, a), run);
const tools = (run: RunState, ...ids: string[]): RunState => act(run, ...ids.map((toolId): RunAction => ({ type: 'toggle-tool', toolId })));
const step = (stepId: string, extra: { componentId?: string; answer?: string } = {}): RunAction => ({ type: 'step', stepId, ...extra });
const allTools = (id: string): RunState => tools(begin(id), ...getWorkflow(C, id)!.toolIds);

/** The actions that complete each guided workflow correctly. */
const SOLUTIONS: Record<string, RunAction[]> = {
    'gripper-change': [step('stopped'), step('supplies-off'), step('remove-old'), step('fit-new', { componentId: 'gripper-vacuum' }), step('reconnect'), step('tool-data', { answer: 'tcp' }), step('function-test')],
    'motor-swap': [step('stopped'), step('support'), step('remove-old'), step('fit-new', { componentId: 'motor-spare' }), step('connectors'), step('after', { answer: 'master' }), step('remove-support')],
    remastering: [step('why', { answer: 'battery' }), step('mode'), ...['J1', 'J2', 'J3', 'J4', 'J5', 'J6'].map((itemId): RunAction => ({ type: 'set-adjust', itemId, value: 0 })), step('align'), step('store'), step('verify', { answer: 'taught' }), step('record')],
    'reverse-engineering': [
        step('identify-motor', { answer: 'td-motor' }),
        step('identify-reducer', { answer: 'td-reducer' }),
        step('identify-encoder', { answer: 'td-encoder' }),
        step('identify-output', { answer: 'td-output' }),
        step('chain', { answer: 'right' }),
        step('remove-encoder'),
        step('remove-output'),
        step('remove-motor'),
        step('remove-reducer'),
        step('fit-reducer', { componentId: 'td-reducer' }),
        step('fit-motor', { componentId: 'td-motor' }),
        step('fit-encoder', { componentId: 'td-encoder' }),
        step('fit-output', { componentId: 'td-output' }),
        step('after', { answer: 'master' }),
    ],
};
const fit = (slotId: string, componentId: string): RunAction => ({ type: 'fit', slotId, componentId });
const BUILD_OK: RunAction[] = [fit('adapter', 'adapter-a'), fit('changer', 'changer-1'), fit('body', 'body-parallel'), fit('elements', 'fingers')];

function researchPages(): Map<number, string> {
    const file = join(ROOT, 'docs', 'research', 'Sector Research — Robotics, Physical AI & Industrial Automation.txt');
    const pages = new Map<number, string>();
    let buffer: string[] = [];
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        buffer.push(line);
        const m = line.match(/Page (\d+) of 105/);
        if (m) {
            pages.set(Number(m[1]), buffer.join('\n'));
            buffer = [];
        }
    }
    return pages;
}

describe('Task 16 Build & Repair Bench', () => {
    it('1. the sector configuration loads and is valid', () => {
        assert.deepEqual(validateBenchConfig(C), []);
        assert.deepEqual(C.workflows.map((w) => w.activity), ['Gripper change', 'Motor swap', 'Remastering', 'Build from scratch', 'Customisation', 'Reverse engineering']);
        assert.deepEqual(C.workflows.map((w) => w.mode), ['guided', 'guided', 'guided', 'free', 'free', 'guided']);
        for (const w of C.workflows) {
            assert.ok(getEquipment(C, w.equipmentId), w.id);
            assert.ok(w.title && w.summary && w.objective, w.id);
            assert.equal(w.review.status, 'pending-review', `${w.id}: nothing here has been reviewed by a technician`);
        }
        assert.match(C.notice, /Educational simulation/);
        assert.match(C.notice, /does not qualify or authorise/);
        assert.ok(C.boundaries.some((b) => /not a 3D model/.test(b)));
        // A broken configuration is reported, not run.
        const broken: BenchConfig = { ...C, workflows: [{ ...C.workflows[0], equipmentId: 'nope' }, { ...C.workflows[1], candidateIds: ['ghost'], toolIds: ['ghost-tool'] }] };
        assert.deepEqual(validateBenchConfig(broken), ['gripper-change: unknown equipment nope.', 'motor-swap: unknown component ghost.', 'motor-swap: unknown tool ghost-tool.', 'motor-swap/support: tool axis-support is not in the tool list of the workflow.', 'motor-swap/remove-old: tool hex-keys is not in the tool list of the workflow.', 'motor-swap/remove-old: tool axis-support is not in the tool list of the workflow.', 'motor-swap/fit-new: tool hex-keys is not in the tool list of the workflow.', 'motor-swap/fit-new: tool torque-wrench is not in the tool list of the workflow.', 'motor-swap/remove-support: tool axis-support is not in the tool list of the workflow.']);
        assert.ok(validateBenchConfig({ ...C, components: [...C.components, C.components[0]] }).includes('Two components share an id.'));
        assert.equal(startRun(C, 'nope'), null);
    });

    it('2. opening a workflow completes nothing', () => {
        for (const w of C.workflows) {
            const run = begin(w.id);
            assert.equal(run.status, 'in-progress', w.id);
            assert.deepEqual(run.done, []);
            assert.equal(runProgress(C, run) < 100, true, w.id);
            assert.equal(getRunSummary(C, run).completed, false);
        }
        let state: BenchState = benchReducer(C, createBench(), { type: 'start', workflowId: 'gripper-change' });
        assert.deepEqual(state.progress['gripper-change'], { attempts: 1, completions: 0, fewestMistakes: null, lastCompletedAt: null });
        state = benchReducer(C, state, { type: 'leave' });
        assert.equal(state.run, null);
        assert.equal(state.progress['gripper-change'].completions, 0);
        assert.equal(benchReducer(C, state, { type: 'start', workflowId: 'nope' }), state);
    });

    it('3. every guided workflow can be completed by the correct actions, and only then', () => {
        for (const [id, actions] of Object.entries(SOLUTIONS)) {
            let run = allTools(id);
            const total = getWorkflow(C, id)!.steps.length;
            for (const a of actions) {
                assert.equal(run.status, 'in-progress', `${id}: not complete before the last step`);
                run = act(run, a);
                assert.notEqual(run.feedback?.kind, 'error', `${id}: ${JSON.stringify(a)} was refused: ${run.feedback?.messages.join(' ')}`);
            }
            assert.equal(run.status, 'completed', id);
            assert.equal(run.done.length, total);
            assert.equal(run.mistakes, 0);
            assert.equal(runProgress(C, run), 100);
            assert.equal(currentStep(C, run), null);
            // A completed run accepts nothing more.
            assert.equal(act(run, { type: 'toggle-tool', toolId: 'hammer' }), run);
        }
        assert.equal(getRunSummary(C, act(allTools('gripper-change'), ...SOLUTIONS['gripper-change'])).configuration[0].component, 'Vacuum gripper');
    });

    it('4. sequence: a step out of order is refused and changes nothing', () => {
        let run = allTools('gripper-change');
        const before = run.config;
        run = act(run, step('remove-old'));
        assert.equal(run.feedback!.kind, 'error');
        assert.match(run.feedback!.messages[0], /This comes first: Confirm the arm is stopped/);
        assert.deepEqual(run.config, before, 'the gripper is still fitted');
        assert.deepEqual(run.done, []);
        assert.equal(run.mistakes, 1);
        run = act(run, step('fit-new', { componentId: 'gripper-vacuum' }), step('function-test'));
        assert.equal(run.mistakes, 3);
        assert.deepEqual(run.done, []);
        // A step that is already done, or does not exist, is ignored.
        run = act(run, step('stopped'));
        assert.equal(act(run, step('stopped')), run);
        assert.equal(act(run, step('nope')), run);
        // Skipping the last check leaves the work incomplete.
        const almost = act(allTools('gripper-change'), ...SOLUTIONS['gripper-change'].slice(0, -1));
        assert.equal(almost.status, 'in-progress');
        assert.equal(runProgress(C, almost), 85);
    });

    it('5. tools and materials: a step is refused while something it needs is missing', () => {
        let run = act(begin('gripper-change'), step('stopped'), step('supplies-off'), step('remove-old'));
        assert.equal(run.feedback!.title, 'Something is missing from the bench');
        assert.match(run.feedback!.messages[0], /This step needs: Hex key set\./);
        assert.equal(run.config.tool, 'gripper-parallel');
        run = act(tools(run, 'hex-keys'), step('remove-old'));
        assert.equal(run.config.tool, null);
        run = act(run, step('fit-new', { componentId: 'gripper-vacuum' }));
        assert.match(run.feedback!.messages[0], /Torque wrench/);
        // A wrong tool on the bench does not help.
        run = act(tools(run, 'hammer'), step('fit-new', { componentId: 'gripper-vacuum' }));
        assert.equal(run.config.tool, null);
        // Putting a tool down again removes it.
        assert.deepEqual(tools(tools(begin('motor-swap'), 'axis-support'), 'axis-support').tools, []);
        assert.equal(tools(begin('motor-swap'), 'no-such-tool').tools.length, 0);
        // The axis must be supported before the motor comes out.
        const motor = act(tools(begin('motor-swap'), 'hex-keys', 'torque-wrench'), step('stopped'), step('support'));
        assert.equal(motor.feedback!.kind, 'error');
        assert.match(motor.feedback!.messages[0], /Axis support/);
    });

    it('6. component compatibility is decided by the configured rules', () => {
        const ready = act(allTools('gripper-change'), step('stopped'), step('supplies-off'), step('remove-old'));
        const tryFit = (componentId: string) => act(ready, step('fit-new', { componentId }));
        const reasons = (componentId: string) => tryFit(componentId).feedback!.messages;
        assert.deepEqual(reasons('gripper-vacuum-electric'), ['It needs a supply that this arm does not bring to the tool.']);
        assert.deepEqual(reasons('gripper-vacuum-large'), ['Its flange interface does not match the flange of the arm.', 'It is heavier than the tool mass limit of the arm.']);
        assert.deepEqual(reasons('gripper-parallel-long'), ['It fits the arm, but it cannot hold a flat carton that has no sides to grip.'], 'compatible with the arm, wrong for the job');
        assert.match(reasons('motor-spare')[0], /not on the bench/);
        assert.equal(tryFit('gripper-vacuum-large').config.tool, null, 'a refused component is not fitted');
        assert.equal(tryFit('gripper-vacuum').config.tool, 'gripper-vacuum');
        assert.match(act(ready, step('fit-new')).feedback!.messages[0], /Choose a component/);
        // Motors: each wrong candidate fails for its own reason.
        const axis = act(allTools('motor-swap'), step('stopped'), step('support'), step('remove-old'));
        const motor = (componentId: string) => act(axis, step('fit-new', { componentId })).feedback!.messages;
        assert.deepEqual(motor('motor-no-brake'), ['It has no holding brake, and this axis is loaded by gravity.']);
        assert.deepEqual(motor('motor-small'), ['Its rated torque is below what the axis requires.']);
        assert.deepEqual(motor('motor-other-frame'), ['Its mounting does not fit the axis.', 'Its shaft does not fit the reducer input.']);
        assert.deepEqual(motor('motor-other-encoder'), ['The drive cannot read its encoder.']);
        assert.equal(act(axis, step('fit-new', { componentId: 'motor-spare' })).config.motor, 'motor-spare');
        // The rule evaluator itself.
        const w = getWorkflow(C, 'motor-swap')!;
        const e = getEquipment(C, w.equipmentId)!;
        const torque = w.rules.find((r) => r.id === 'torque')!;
        assert.equal(evaluateRule(C, e, { motor: 'motor-spare' }, torque), true);
        assert.equal(evaluateRule(C, e, { motor: 'motor-small' }, torque), false);
        assert.equal(evaluateRule(C, e, { motor: null }, torque), null, 'nothing fitted: the rule does not apply yet');
        // The rules are data: changing the equipment changes the verdict.
        const stronger: BenchConfig = { ...C, equipment: C.equipment.map((x) => (x.id === 'axis-drive' ? { ...x, attributes: { ...x.attributes, requiredTorqueNm: 6 } } : x)) };
        assert.deepEqual(fitIssues(stronger, w, { motor: null }, 'motor', 'motor-spare'), ['Its rated torque is below what the axis requires.']);
    });

    it('7. wrong answers and unfinished adjustments are refused', () => {
        let run = act(allTools('remastering'), step('why', { answer: 'program' }));
        assert.equal(run.feedback!.title, 'Not correct');
        assert.deepEqual(run.done, []);
        run = act(run, step('why'), step('why', { answer: 'battery' }), step('mode'));
        assert.equal(run.mistakes, 2);
        // Alignment: every axis has to be inside its tolerance.
        assert.deepEqual(run.adjust, { J1: 3.5, J2: -2, J3: 4.5, J4: -6, J5: 1.5, J6: -3 });
        run = act(run, step('align'));
        assert.match(run.feedback!.messages[0], /Still outside its tolerance: J1 offset from its mark, J2/);
        for (const id of ['J1', 'J2', 'J3', 'J4', 'J5']) run = act(run, { type: 'set-adjust', itemId: id, value: 0.5 });
        run = act(run, { type: 'set-adjust', itemId: 'J6', value: 1 }, step('align'));
        assert.deepEqual(run.feedback!.messages, ['Still outside its tolerance: J6 offset from its mark.'], '0.5 is inside the tolerance, 1.0 is not');
        run = act(run, { type: 'set-adjust', itemId: 'J6', value: -0.5 }, step('align'));
        assert.ok(run.done.includes('align'));
        // Values are limited to the range; unknown items and non-numbers are ignored.
        assert.equal(act(run, { type: 'set-adjust', itemId: 'J1', value: 99 }).adjust.J1, 10);
        assert.equal(act(run, { type: 'set-adjust', itemId: 'J9', value: 1 }), run);
        assert.equal(act(run, { type: 'set-adjust', itemId: 'J1', value: Number.NaN }), run);
        // Identification: the function of another component is not accepted.
        const rev = begin('reverse-engineering');
        assert.equal(identifyOptions(C, rev).length, 4);
        assert.equal(act(rev, step('identify-motor', { answer: 'td-reducer' })).feedback!.title, 'Not correct');
        assert.deepEqual(act(rev, step('identify-motor', { answer: 'td-motor' })).done, ['identify-motor']);
    });

    it('8. assembly and disassembly order follow the construction', () => {
        const w = getWorkflow(C, 'reverse-engineering')!;
        const full = begin('reverse-engineering').config;
        assert.deepEqual(removeIssues(C, w, full, 'reducer'), ['Remove this first: Motor mount, Output side.']);
        assert.deepEqual(removeIssues(C, w, full, 'motor'), ['Remove this first: Encoder mount.']);
        assert.deepEqual(removeIssues(C, w, full, 'encoder'), []);
        assert.deepEqual(removeIssues(C, w, { ...full, encoder: null }, 'encoder'), ['Nothing is fitted at Encoder mount.']);
        const empty = { reducer: null, motor: null, encoder: null, output: null };
        assert.deepEqual(fitIssues(C, w, empty, 'encoder', 'td-encoder'), ['Fit this first: Motor mount.']);
        assert.deepEqual(fitIssues(C, w, empty, 'reducer', 'td-motor'), ['Reducer seat takes a component of the kind "Reducer". Servo motor with brake is a "Servo motor".']);
        assert.deepEqual(fitIssues(C, w, full, 'reducer', 'td-reducer'), ['Reducer seat is still occupied. Remove what is fitted first.']);
        assert.deepEqual(fitIssues(C, w, empty, 'reducer', 'td-reducer'), []);
        assert.deepEqual(fitIssues(C, w, empty, 'ghost', 'td-reducer'), ['That place does not exist on this equipment.']);
    });

    it('9. build from scratch: free assembly, validated on request', () => {
        let run = begin('build-from-scratch');
        assert.deepEqual(Object.values(run.config), [null, null, null, null, null], 'the build starts empty');
        // Nothing is valid yet.
        run = act(run, { type: 'finish' });
        assert.equal(run.status, 'in-progress');
        assert.deepEqual(run.feedback!.messages, ['Nothing is fitted at: Adapter plate, Tool changer, Gripper body, Gripping elements.', 'The tool is too heavy: less than 4.0 kg of payload is left for the part.', 'Not on the bench: Hex key set, Torque wrench, Fastener set.'].filter((m) => !/too heavy/.test(m)));
        // Order and compatibility.
        assert.match(act(run, fit('body', 'body-parallel')).feedback!.messages[0], /Fit this first: Tool changer/);
        assert.deepEqual(act(run, fit('adapter', 'adapter-b')).feedback!.messages, ['The adapter plate does not match the flange of the arm.']);
        run = act(run, fit('adapter', 'adapter-a'));
        assert.deepEqual(act(run, fit('changer', 'changer-2')).feedback!.messages, ['The tool changer does not match the coupling of the adapter plate.']);
        run = act(run, fit('changer', 'changer-1'));
        assert.deepEqual(act(run, fit('body', 'body-electric')).feedback!.messages, ['The gripper body needs a supply that this arm does not bring to the tool.']);
        run = act(run, fit('body', 'body-vacuum'));
        assert.deepEqual(act(run, fit('elements', 'fingers')).feedback!.messages, ['The gripping elements do not fit this type of body.']);
        run = act(run, fit('elements', 'cups'));
        // Complete, but the tools are not on the bench.
        assert.deepEqual(act(run, { type: 'finish' }).feedback!.messages, ['Not on the bench: Hex key set, Torque wrench, Fastener set.']);
        run = act(tools(run, 'hex-keys', 'torque-wrench', 'fasteners'), { type: 'finish' });
        assert.equal(run.status, 'completed');
        // The figures are calculated from the fitted parts.
        const values = Object.fromEntries(getRunSummary(C, run).derived.map((d) => [d.id, d.value]));
        assert.deepEqual(values, { 'tool-mass': 1.55, remaining: 4.45 });
        // Both valid builds pass; guided actions do nothing in a free workflow and the reverse.
        const other = act(tools(begin('build-from-scratch'), 'hex-keys', 'torque-wrench', 'fasteners'), ...BUILD_OK, { type: 'finish' });
        assert.equal(other.status, 'completed');
        assert.equal(getDerivedValues(C, getWorkflow(C, 'build-from-scratch')!, other.config)[1].value, 4);
        assert.equal(act(allTools('gripper-change'), fit('tool', 'gripper-vacuum'), { type: 'finish' }).status, 'in-progress');
        assert.deepEqual(act(allTools('gripper-change'), { type: 'remove', slotId: 'tool' }).config, begin('gripper-change').config);
    });

    it('10. customisation: changes show their effect and must meet the new job', () => {
        const w = getWorkflow(C, 'customisation')!;
        let run = allTools('customisation');
        assert.deepEqual(run.config, { adapter: 'adapter-a', changer: 'changer-1', body: 'body-parallel', elements: 'fingers', sensor: null });
        const remaining = (r: RunState) => getDerivedValues(C, w, r.config).find((d) => d.id === 'remaining')!.value;
        assert.equal(remaining(run), 4);
        assert.deepEqual(act(run, { type: 'finish' }).feedback!.messages, ['A flat sheet has no sides to grip: the tool must hold it from above.', 'Nothing on the tool reports whether a part is held.', 'Less than 4.3 kg of payload is left for the part.']);
        // The body cannot come off while the fingers are on it.
        assert.deepEqual(act(run, { type: 'remove', slotId: 'body' }).feedback!.messages, ['Remove this first: Gripping elements.']);
        run = act(run, { type: 'remove', slotId: 'elements' });
        assert.equal(remaining(run), 4.2, 'every change shows in the figures at once');
        run = act(run, { type: 'remove', slotId: 'body' }, fit('body', 'body-vacuum'), fit('elements', 'cups'));
        assert.equal(remaining(run), 4.45);
        assert.deepEqual(act(run, { type: 'finish' }).feedback!.messages, ['Nothing on the tool reports whether a part is held.']);
        run = act(run, fit('sensor', 'part-sensor'), { type: 'finish' });
        assert.equal(run.status, 'completed');
        assert.equal(remaining(run), 4.4);
        assert.deepEqual(getRunSummary(C, run).requirements.map((r) => r.met), [true, true, true]);
        // The same component cannot be fitted twice.
        assert.match(act(allTools('customisation'), fit('sensor', 'fingers')).feedback!.messages[0], /already fitted elsewhere/);
        // Derived figures are plain arithmetic over the configuration.
        const e = getEquipment(C, w.equipmentId)!;
        assert.equal(computeDerived(C, e, { adapter: 'adapter-a' }, w.derived[0]), 0.3);
        assert.equal(computeDerived(C, e, {}, w.derived[1]), 6);
        assert.deepEqual(finishIssues(C, w, run.config, w.toolIds), []);
    });

    it('11. progress is recorded only on completion, and survives a reload', () => {
        let state: BenchState = benchReducer(C, createBench(), { type: 'start', workflowId: 'motor-swap' });
        const send = (s: BenchState, action: RunAction) => benchReducer(C, s, { type: 'run', action, at: AT });
        for (const id of getWorkflow(C, 'motor-swap')!.toolIds) state = send(state, { type: 'toggle-tool', toolId: id });
        state = send(state, step('remove-old'));
        state = send(state, step('stopped'));
        assert.equal(state.progress['motor-swap'].completions, 0);
        for (const a of SOLUTIONS['motor-swap'].slice(1)) state = send(state, a);
        assert.deepEqual(state.progress['motor-swap'], { attempts: 1, completions: 1, fewestMistakes: 1, lastCompletedAt: AT });
        // A cleaner second attempt improves the record.
        state = benchReducer(C, state, { type: 'start', workflowId: 'motor-swap' });
        for (const id of getWorkflow(C, 'motor-swap')!.toolIds) state = send(state, { type: 'toggle-tool', toolId: id });
        for (const a of SOLUTIONS['motor-swap']) state = send(state, a);
        assert.deepEqual(state.progress['motor-swap'], { attempts: 2, completions: 2, fewestMistakes: 0, lastCompletedAt: AT });
        assert.equal(benchReducer(C, createBench(), { type: 'run', action: step('stopped'), at: AT }).run, null);
        // Storage.
        const memory = new Map<string, string>();
        const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
        const store = new BrowserBenchStore(C, 'test.key', storage);
        assert.deepEqual(store.load(), {});
        store.save(state.progress);
        assert.deepEqual(new BrowserBenchStore(C, 'test.key', storage).load(), state.progress);
        assert.deepEqual(benchReducer(C, createBench(), { type: 'load-progress', progress: store.load() }).progress, state.progress);
        // Tampered or malformed records are dropped.
        assert.deepEqual(parseStoredProgress(C, 'not json'), {});
        assert.deepEqual(parseStoredProgress(C, '[1]'), {});
        const forged = (p: object) => parseStoredProgress(C, JSON.stringify({ 'motor-swap': p }));
        assert.deepEqual(forged({ attempts: 1, completions: 5, fewestMistakes: 0, lastCompletedAt: AT }), {}, 'more completions than attempts');
        assert.deepEqual(forged({ attempts: 2, completions: 1, fewestMistakes: 0, lastCompletedAt: null }), {}, 'a completion without a date');
        assert.deepEqual(forged({ attempts: -1, completions: 0, fewestMistakes: null, lastCompletedAt: null }), {});
        assert.deepEqual(parseStoredProgress(C, JSON.stringify({ 'unknown-workflow': { attempts: 1, completions: 1, fewestMistakes: 0, lastCompletedAt: AT } })), {});
        store.clear();
        assert.deepEqual(store.load(), {});
        assert.deepEqual(new BrowserBenchStore(C, 'k', null).load(), {});
    });

    it('12. the module is sector-neutral and runs another sector unchanged', () => {
        // No sector words and no sector imports in the reusable module.
        const words = /\b(robot|robotic|gripper|motor|servo|flange|axis|axes|PLC|encoder|reducer|arm|pendant|welding|conveyor|mastering|remaster\w*)\b/i;
        for (const f of readdirSync(join(FEATURE, 'module'))) {
            const text = readFileSync(join(FEATURE, 'module', f), 'utf8');
            const found = text.match(words);
            assert.equal(found, null, `module/${f} contains the sector word "${found?.[0]}"`);
            const imports = [...text.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
            for (const i of imports) assert.ok(i.startsWith('./') || i === 'react' || i === '@/features/sector-shell/nav', `module/${f} imports ${i}`);
            assert.ok(!/\p{Extended_Pictographic}/u.test(text), `module/${f} contains an emoji`);
        }
        // A configuration from a different sector, with nothing in common with robotics.
        const bakery: BenchConfig = {
            title: 'Oven bench',
            description: 'A second sector.',
            notice: 'Simulation.',
            boundaries: [],
            equipment: [{ id: 'oven', name: 'Deck oven', description: 'An oven.', slots: [{ id: 'door-seal', name: 'Door seal seat', description: 'Around the door.', accepts: 'Seal', required: true, dependsOn: [], connections: [] }, { id: 'door', name: 'Door hinge', description: 'On the frame.', accepts: 'Door', required: true, dependsOn: ['door-seal'], connections: [{ slotId: 'door-seal', by: 'closes onto' }] }], initial: { 'door-seal': 'seal-old', door: 'door-1' }, attributes: { maxTempC: 300 }, specs: [] }],
            components: [
                { id: 'seal-old', name: 'Worn seal', kind: 'Seal', description: 'd', function: 'Keeps the heat in.', attributes: { ratedTempC: 320 }, specs: [], evidence: 'Generic', sources: [] },
                { id: 'seal-new', name: 'New seal', kind: 'Seal', description: 'd', function: 'Keeps the heat in.', attributes: { ratedTempC: 320 }, specs: [], evidence: 'Generic', sources: [] },
                { id: 'seal-cold', name: 'Fridge seal', kind: 'Seal', description: 'd', function: 'Keeps the cold in.', attributes: { ratedTempC: 60 }, specs: [], evidence: 'Generic', sources: [] },
                { id: 'door-1', name: 'Door', kind: 'Door', description: 'd', function: 'Closes the chamber.', attributes: {}, specs: [], evidence: 'Generic', sources: [] },
            ],
            tools: [{ id: 'scraper', name: 'Scraper', kind: 'tool', description: 'd' }],
            workflows: [{ id: 'seal-change', activity: 'Seal change', title: 'Change the door seal', summary: 's', objective: 'o', equipmentId: 'oven', mode: 'guided', start: 'initial', toolIds: ['scraper'], candidateIds: ['seal-new', 'seal-cold', 'door-1'], steps: [{ id: 'cool', type: 'confirm', title: 'Confirm the oven is cold', instruction: 'i', explanation: 'e' }, { id: 'door-off', type: 'remove', slotId: 'door', title: 'Take the door off', instruction: 'i', explanation: 'e' }, { id: 'seal-off', type: 'remove', slotId: 'door-seal', title: 'Remove the seal', instruction: 'i', explanation: 'e', toolIds: ['scraper'] }, { id: 'seal-on', type: 'fit', slotId: 'door-seal', title: 'Fit a seal', instruction: 'i', explanation: 'e' }, { id: 'door-on', type: 'fit', slotId: 'door', title: 'Refit the door', instruction: 'i', explanation: 'e' }], rules: [{ id: 'temp', slotId: 'door-seal', attribute: 'ratedTempC', op: 'gte', ref: { from: 'equipment', key: 'maxTempC' }, message: 'The seal is not rated for the oven temperature.' }], derived: [], requirements: [], review: { status: 'pending-review', note: 'Test data.' }, evidence: 'Generic', sources: [] }],
            notes: [],
        };
        assert.deepEqual(validateBenchConfig(bakery), []);
        const run = (r: RunState, ...a: RunAction[]) => a.reduce((x, y) => runReducer(bakery, x, y), r);
        let r = run(begin('seal-change', bakery), { type: 'toggle-tool', toolId: 'scraper' }, step('cool'), step('seal-off'));
        assert.match(r.feedback!.messages[0], /This comes first: Take the door off/);
        r = run(r, step('door-off'), step('seal-off'), step('seal-on', { componentId: 'seal-cold' }));
        assert.deepEqual(r.feedback!.messages, ['The seal is not rated for the oven temperature.']);
        r = run(r, step('seal-on', { componentId: 'seal-new' }), step('door-on', { componentId: 'door-1' }));
        assert.equal(r.status, 'completed');
        assert.equal(r.mistakes, 2);
    });

    it('13. content honesty, sources and wiring', () => {
        const pages = researchPages();
        const cited = [...C.notes.flatMap((n) => n.sources), ...C.workflows.flatMap((w) => w.sources), ...C.components.flatMap((c) => c.sources)];
        assert.ok(cited.length >= 10);
        for (const src of cited) assert.ok(pages.get(src.page)?.includes(src.match), `"${src.match}" is not on page ${src.page}`);
        for (const item of [...C.notes, ...C.workflows]) assert.equal(item.sources.length > 0, item.evidence === 'Verified', `${item.id}: Verified content cites the research; Generic content does not`);
        // Every figure shown for a component or a piece of equipment is labelled as invented.
        for (const spec of [...C.components.flatMap((c) => c.specs), ...C.equipment.flatMap((e) => e.specs)]) assert.equal(spec.practiceSimulation, true, spec.label);
        for (const d of C.workflows.flatMap((w) => w.derived)) assert.equal(d.practiceSimulation, true);
        // No manufacturer is named and no real interface size or torque is claimed.
        const text = readFileSync(join(FEATURE, 'sector', 'benchConfig.ts'), 'utf8');
        assert.ok(!/\b(FANUC|KUKA|ABB|Yaskawa|Schunk|Zimmer|Robotiq|Harmonic Drive|Nabtesco|Siemens)\b/.test(text));
        assert.ok(!/ISO 9409-1-\d|\bM\d+ screws?\b/.test(text));
        assert.ok(!/\p{Extended_Pictographic}/u.test(text));
        // Wiring.
        const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'labs', 'repair-bench', 'page.tsx'), 'utf8');
        assert.ok(page.includes('<ModuleShell moduleId="build-repair-bench">') && !page.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'build-repair-bench')!.implementation, 'built');
        assert.deepEqual(getModuleModes('build-repair-bench').map((m) => m.availability), ['available', 'planned', 'available', 'planned', 'planned', 'planned', 'planned']);
        const screen = readFileSync(join(FEATURE, 'module', 'BuildRepairBench.tsx'), 'utf8');
        assert.ok(screen.includes('benchReducer') && screen.includes('Component diagram, not a 3D model'));
        assert.ok(screen.includes('Demonstrated in simulation. Not a licence or authorisation.'));
        const wrapper = readFileSync(join(FEATURE, 'RoboticsBuildRepairBench.tsx'), 'utf8');
        assert.ok(wrapper.includes('config={ROBOTICS_BENCH}'));
    });
});
