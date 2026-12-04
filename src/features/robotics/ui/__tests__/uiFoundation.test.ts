import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES, NAV_GROUPS } from '../../dashboard/registry';
import type { DashboardModuleDefinition } from '../../dashboard/types';
import { MODES, getBreadcrumb, getDefaultMode, getModuleModes, getModulesForMode, getRelatedModules, selectMode } from '../modes';
import { DEMO_TUTOR_CLIENT, INITIAL_TUTOR_STATE, TUTOR_DEMO_NOTICE, TUTOR_GRADING_REFUSAL, demoTutorReply, getSuggestedQuestions, isGradingRequest, tutorReducer, type TutorState } from '../tutor';

const ROOT = process.cwd();
const ROBOTICS = join(ROOT, 'src', 'features', 'robotics');
const APP = join(ROOT, 'src', 'app', 'robotics', '(app)');
const read = (...parts: string[]) => readFileSync(join(ROBOTICS, ...parts), 'utf8');
const pageFile = (href: string) => (href === '/home' ? join(APP, 'page.tsx') : join(APP, ...href.split('/').filter(Boolean), 'page.tsx'));

/** The navigation entries of sector.ts, in file order. */
function sectorNav(): { href: string; label: string; group: string | null }[] {
    const text = read('sector.ts');
    return [...text.matchAll(/\{\n\s+href: '([^']+)',\n\s+label: '((?:[^'\\]|\\.)*)',\n\s+icon: '[^']+',\n(?:\s+group: '([^']*)',\n)?/g)].map((m) => ({ href: m[1], label: m[2].replace(/\\'/g, "'"), group: m[3] ?? null }));
}

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        return statSync(full).isDirectory() ? sourceFiles(full) : /\.tsx?$/.test(name) ? [full] : [];
    });
}

const CTX = { moduleId: 'glossary', moduleName: 'Glossary' };

describe('UI foundation', () => {
    it('1. the sidebar lists the 27 Timeline modules in four groups, in order, with their exact names', () => {
        const nav = sectorNav();
        const inNav = nav.filter((n) => n.group !== null);
        assert.equal(inNav.length, 27);
        assert.deepEqual(inNav.map((n) => n.label), DASHBOARD_MODULES.map((m) => m.name));
        assert.deepEqual(inNav.map((n) => n.href), DASHBOARD_MODULES.map((m) => m.href));
        assert.deepEqual(inNav.map((n) => n.group), DASHBOARD_MODULES.map((m) => m.navGroup));
        assert.deepEqual([...new Set(inNav.map((n) => n.group))], [...NAV_GROUPS]);
        assert.deepEqual([...NAV_GROUPS], ['Main Navigation', 'Engineering Laboratories', 'Engineering Studios', 'Learning & Career']);
        const count = (g: string) => DASHBOARD_MODULES.filter((m) => m.navGroup === g).length;
        assert.deepEqual(NAV_GROUPS.map(count), [8, 9, 6, 4]);
        const names = (g: string) => DASHBOARD_MODULES.filter((m) => m.navGroup === g).map((m) => m.name);
        assert.deepEqual(names('Engineering Studios'), ['Design Studio', 'Safety & Reliability Studio', 'Site & Mission Planner', 'Process & Production Lab', 'Digital Twin', 'Virtual Commissioning']);
        assert.deepEqual(names('Learning & Career'), ['Industry Scenarios', 'Capstone', 'Role Explorer', 'My Progress']);
        // Groups are contiguous, so each heading appears once in the sidebar.
        const groups = inNav.map((n) => n.group);
        assert.equal(groups.filter((g, i) => g !== groups[i - 1]).length, 4);
        assert.deepEqual(nav.filter((n) => n.group === null).map((n) => n.href), ['/labs/physical-ai', '/settings', '/search']);
        assert.equal(new Set(nav.map((n) => n.href)).size, nav.length, 'no route twice');
    });

    it('2. every navigation entry opens a real page built on the shared template', () => {
        for (const n of sectorNav()) assert.ok(existsSync(pageFile(n.href)), `${n.href} has no page`);
        assert.equal(DASHBOARD_MODULES.filter((m) => !m.href).length, 0, 'every module has a route');
        for (const m of DASHBOARD_MODULES) {
            const page = readFileSync(pageFile(m.href!), 'utf8');
            assert.ok(page.includes(`moduleId="${m.id}"`), `${m.name} page passes its module id to the template`);
            if (m.implementation === 'built') assert.ok(/<ModuleShell moduleId=/.test(page) && !page.includes('ModulePlaceholder'), `${m.name} is wrapped in ModuleShell`);
            else assert.ok(page.includes('<RoboticsModulePlaceholder moduleId='), `${m.name} uses the not-built template`);
        }
        assert.deepEqual(DASHBOARD_MODULES.filter((m) => m.implementation === 'built').map((m) => m.id), ['dashboard', 'industry-map', 'product-teardowns', 'parts-explorer', 'reference-library', 'learning-paths', 'glossary', 'exam-prep', 'system-simulation-lab', 'control-logic-lab', 'machine-operation-lab', 'safety-procedures-lab', 'test-measurement-lab', 'monitoring-data-lab', 'networks-protocols-lab', 'build-repair-bench', 'ai-vision-lab']);
        assert.equal(DASHBOARD_MODULES.filter((m) => m.implementation === 'placeholder').length, 10, 'a page existing does not make a module built');
    });

    it('3. defines the seven modes once and decides availability per module', () => {
        assert.deepEqual(MODES.map((m) => m.label), ['Learn', 'Explore', 'Operate', 'Program', 'Commission', 'Fault finding', 'Optimise']);
        for (const m of MODES) assert.ok(m.description.length > 10);
        const availability = (id: string) => getModuleModes(id).map((m) => m.availability);
        assert.deepEqual(availability('glossary'), ['available', 'available', 'not-applicable', 'not-applicable', 'not-applicable', 'not-applicable', 'not-applicable']);
        assert.deepEqual(availability('learning-paths'), ['available', ...Array(6).fill('not-applicable')]);
        assert.deepEqual(availability('digital-twin'), Array(7).fill('planned'), 'a lab that is not built offers nothing yet');
        assert.deepEqual(availability('dashboard'), Array(7).fill('available'));
        assert.deepEqual(availability('nope'), Array(7).fill('not-applicable'));
        for (const m of DASHBOARD_MODULES) {
            const modes = getModuleModes(m.id);
            assert.equal(modes.length, 7);
            if (m.implementation !== 'built') assert.ok(modes.every((x) => x.availability !== 'available'), `${m.name}: no mode is available before it is built`);
            for (const x of modes) assert.ok(x.note.length > 0);
        }
        // When a lab is built, its planned modes become available.
        const built: DashboardModuleDefinition[] = DASHBOARD_MODULES.map((m) => (m.id === 'digital-twin' ? { ...m, implementation: 'built' } : m));
        assert.deepEqual(getModuleModes('digital-twin', built).map((m) => m.availability), Array(7).fill('available'));

        assert.equal(getDefaultMode('glossary'), 'learn');
        assert.equal(getDefaultMode('digital-twin'), 'learn');
        assert.equal(selectMode('learn', 'explore', 'glossary'), 'explore');
        assert.equal(selectMode('learn', 'operate', 'glossary'), 'learn', 'a mode the module does not offer cannot be selected');
        assert.equal(selectMode('learn', 'operate', 'digital-twin'), 'learn', 'a planned mode cannot be selected');
        assert.equal(selectMode('learn', 'nonsense', 'glossary'), 'learn');
        // Labs and studios operate machines; Product Teardowns also operates its product simulations.
        assert.ok(getModulesForMode('operate').every((m) => m.navGroup === 'Engineering Laboratories' || m.navGroup === 'Engineering Studios' || m.id === 'product-teardowns'));
        assert.equal(getModulesForMode('operate').length, 16);
        assert.equal(getModulesForMode('learn').length, 26, 'every module except the Dashboard');
    });

    it('4. there is one mode bar, one tutor panel and one module template, used everywhere', () => {
        const files = sourceFiles(ROBOTICS).filter((f) => !f.includes('__tests__'));
        const defining = (pattern: RegExp) => files.filter((f) => pattern.test(readFileSync(f, 'utf8'))).map((f) => f.slice(ROBOTICS.length + 1).replace(/\\/g, '/'));
        assert.deepEqual(defining(/export function ModeBar\(/), ['ui/ModeBar.tsx']);
        assert.deepEqual(defining(/export function AITutorPanel\(/), ['ui/AITutorPanel.tsx']);
        assert.deepEqual(defining(/export function ModuleShell\(/), ['ui/ModuleShell.tsx']);
        assert.deepEqual(defining(/export function EvidenceChip\(/), ['ui/evidence.tsx']);
        assert.deepEqual(defining(/function ProgressBar\(|export function ProgressIndicator\(/), ['ui/states.tsx'], 'one progress indicator');
        assert.deepEqual(defining(/<ModeBar /), ['ui/ModuleShell.tsx'], 'modules never render their own mode bar');
        const shell = read('ui', 'ModuleShell.tsx');
        for (const part of ['<Breadcrumb', '<ModeBar', '<AITutorPanel', 'Related modules', 'aria-label="Breadcrumb"', 'aria-expanded={tutorOpen}', "from '@/sector.config'", "from '@/features/sector-shell/nav'"]) assert.ok(shell.includes(part), part);
        assert.ok(!/from '@\/platform\/engine-shell/.test(shell), 'the template sits inside the shared frame; it does not replace it');
    });

    it('5. breadcrumbs and related modules resolve to real modules', () => {
        assert.deepEqual(getBreadcrumb('dashboard'), [{ label: 'Dashboard', href: null }]);
        assert.deepEqual(getBreadcrumb('glossary'), [{ label: 'Dashboard', href: '/home' }, { label: 'Main Navigation', href: null }, { label: 'Glossary', href: null }]);
        assert.deepEqual(getBreadcrumb('digital-twin').map((c) => c.label), ['Dashboard', 'Engineering Studios', 'Digital Twin']);
        assert.deepEqual(getBreadcrumb('nope'), []);
        for (const m of DASHBOARD_MODULES) {
            const related = getRelatedModules(m.id);
            assert.ok(related.length >= 1 && related.length <= 3, m.name);
            assert.ok(!related.some((r) => r.id === m.id));
            assert.equal(new Set(related.map((r) => r.id)).size, related.length);
            for (const r of related) assert.ok(r.href && existsSync(pageFile(r.href)), `${m.name} -> ${r.name}`);
        }
        assert.deepEqual(getRelatedModules('nope'), []);
    });

    it('6. the AI Tutor panel covers collapsed, expanded, loading, conversation, error and empty states', () => {
        let s: TutorState = INITIAL_TUTOR_STATE;
        assert.deepEqual([s.open, s.status, s.messages.length], [false, 'idle', 0], 'collapsed and empty to start');
        s = tutorReducer(s, { type: 'toggle' });
        assert.equal(s.open, true);
        assert.equal(tutorReducer(s, { type: 'ask', question: '   ' }), s, 'an empty question is ignored');
        s = tutorReducer(s, { type: 'ask', question: 'What is a PLC?' });
        assert.deepEqual([s.status, s.messages.length, s.messages[0].role], ['loading', 1, 'learner']);
        assert.equal(tutorReducer(s, { type: 'ask', question: 'Another?' }), s, 'no second question while loading');
        s = tutorReducer(s, { type: 'fail', message: 'Service unavailable' });
        assert.deepEqual([s.status, s.error, s.pendingQuestion], ['error', 'Service unavailable', 'What is a PLC?']);
        s = tutorReducer(s, { type: 'ask', question: 'What is a PLC?' });
        assert.deepEqual([s.status, s.messages.length], ['loading', 1], 'a retry does not repeat the question in the conversation');
        s = tutorReducer(s, { type: 'reply', reply: demoTutorReply('What is a PLC?', CTX) });
        assert.deepEqual([s.status, s.messages.length, s.messages[1].role, s.error === null, s.pendingQuestion], ['idle', 2, 'tutor', true, null]);
        assert.equal(tutorReducer(s, { type: 'reply', reply: { kind: 'refusal', text: 'x' } }), s, 'a late reply is ignored');
        s = tutorReducer(s, { type: 'close' });
        assert.deepEqual([s.open, s.messages.length], [false, 2], 'collapsing keeps the conversation');
        s = tutorReducer(tutorReducer(s, { type: 'open' }), { type: 'clear' });
        assert.deepEqual([s.open, s.messages.length, s.status], [true, 0, 'idle']);

        const panel = read('ui', 'AITutorPanel.tsx');
        for (const text of ['TUTOR_DEMO_NOTICE', 'Suggested questions', 'No questions yet', '<LoadingState', '<ErrorState', 'Context:', 'selected:', 'never calculates grades', 'aria-label="AI Tutor"', 'htmlFor="tutor-question"']) assert.ok(panel.includes(text), text);
    });

    it('7. the tutor is a labelled demonstration and never produces a grade', async () => {
        assert.equal(DEMO_TUTOR_CLIENT.demonstration, true);
        assert.match(TUTOR_DEMO_NOTICE, /Demonstration only\. No AI service is connected/);
        const plc = await DEMO_TUTOR_CLIENT.ask('What is a PLC?', CTX);
        assert.equal(plc.kind, 'demo-glossary');
        assert.ok(plc.text.startsWith('Programmable logic controller (PLC):'));
        assert.equal(plc.evidence, 'Verified');
        assert.ok(plc.sources && plc.sources.length > 0, 'the Glossary citation travels with the answer');
        assert.equal(demoTutorReply('explain the harmonic drive please', CTX).kind, 'demo-glossary');
        const none = demoTutorReply('How do I bake bread?', CTX);
        assert.equal(none.kind, 'demo-no-match');
        assert.match(none.text, /No Glossary entry matches/);
        assert.equal(none.evidence, undefined, 'nothing is presented as sourced when nothing was found');
        assert.deepEqual(demoTutorReply('What is a PLC?', CTX), demoTutorReply('What is a PLC?', CTX), 'deterministic');

        for (const q of ['What is my score on the exam?', 'Grade my answer', 'Did I pass the test?', 'Calculate my marks for this assessment', 'What percentage did I get in the quiz?']) {
            assert.equal(isGradingRequest(q), true, q);
            const reply = demoTutorReply(q, CTX);
            assert.equal(reply.kind, 'refusal');
            assert.equal(reply.text, TUTOR_GRADING_REFUSAL);
            assert.equal(/\d/.test(reply.text), false, 'a refusal contains no number');
        }
        assert.equal(isGradingRequest('What is a Performance Level?'), false);
        assert.equal(isGradingRequest('What is a factory acceptance test?'), false);

        assert.deepEqual(getSuggestedQuestions(CTX), ['What is a PLC?', 'What is SLAM?', 'What is a digital twin?']);
        assert.deepEqual(getSuggestedQuestions({ ...CTX, topic: 'Servo drive' })[0], 'What is Servo drive?');
        assert.equal(getSuggestedQuestions({ moduleId: 'capstone', moduleName: 'Capstone' }).length, 3);
        for (const m of DASHBOARD_MODULES) for (const q of getSuggestedQuestions({ moduleId: m.id, moduleName: m.name })) assert.equal(demoTutorReply(q, CTX).kind, 'demo-glossary', `"${q}" has an answer`);
    });

    it('8. evidence labels are one shared component with explanations', () => {
        const evidence = read('ui', 'evidence.tsx');
        for (const text of ['EVIDENCE_MEANING', 'PRACTICE_SIMULATION_MEANING', 'title={EVIDENCE_MEANING[label]}', 'Practice simulation', 'It is not a real industrial measurement', "Verified: 'Stated in the research", "Inferred: 'Derived from documented", "Generic: 'General engineering knowledge"]) assert.ok(evidence.includes(text), text);
        const users = sourceFiles(ROBOTICS).filter((f) => f.endsWith('.tsx') && readFileSync(f, 'utf8').includes('<EvidenceChip')).length;
        assert.ok(users >= 6, `${users} screens use the shared evidence label`);
    });

    it('9. the Dashboard shows the four groups, real statuses and no fabricated statistics', () => {
        const dash = read('dashboard', 'RoboticsDashboard.tsx');
        for (const text of ['NAV_GROUPS.map', 's.module.navGroup === cat', 'Continue learning', 'Progress summary', 'All modules', '<ProgressIndicator', '<LoadingState', '<ErrorState', 'useModuleShell', 'getModulesForMode', 's.module.category']) assert.ok(dash.includes(text), text);
        assert.equal(/\b\d{2,3}\s?%/.test(dash.replace(/\{[^}]*\}/g, '')), false, 'no hard-coded percentages');
        assert.ok(!dash.includes('GuestDashboardDataSource'), 'progress comes from the stored learner records');
    });

    it('10. shared UI uses theme tokens, responsive classes and no emoji (static check; the browser check is separate)', () => {
        for (const file of ['ModuleShell.tsx', 'ModeBar.tsx', 'AITutorPanel.tsx', 'states.tsx', 'evidence.tsx']) {
            const text = read('ui', file);
            assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(text), false, `${file}: no hard-coded colours`);
            assert.equal(/\b(bg|text|border)-(white|black|gray|slate|zinc|neutral|red|green|blue|yellow)-?\d*/.test(text), false, `${file}: theme tokens only`);
            assert.equal(/\p{Extended_Pictographic}/u.test(text), false, `${file}: no emoji`);
        }
        const shell = read('ui', 'ModuleShell.tsx');
        for (const cls of ['flex-wrap', 'min-w-0', 'sm:grid-cols-2', 'xl:grid-cols-3', 'xl:grid-cols-[minmax(0,1fr)_380px]']) assert.ok(shell.includes(cls), cls);
        assert.ok(read('ui', 'ModeBar.tsx').includes('overflow-x-auto'), 'the mode bar scrolls inside itself on narrow screens');
    });
});
