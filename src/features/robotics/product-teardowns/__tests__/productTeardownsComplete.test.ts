import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { getModuleModes } from '../../ui/modes';
import { getSuggestedQuestions } from '../../ui/tutor';
import * as industryBlocks from '../../industry-map/engine/blockModel';
import { REGISTERED_ASSETS } from '../explorer/assets';
import { HIERARCHY_INDEX, viewerReducer } from '../explorer/engine';
import { getAssemblySequence, getNode } from '../explorer/hierarchy';
import { buildProductTour } from '../explorer/tour';
import {
    applyStepView,
    createViewerState,
    focusNodeId,
    layoutBlocks,
    nextStep,
    parseProgress,
    productProgress,
    projectBlocks,
    recordInspected,
    recordTour,
    reduceViewer,
    startTour,
    tourProgress,
    EMPTY_PROGRESS,
    ViewerActionError,
    type TreeIndex,
} from '../module';
import { PRODUCT_CONCEPTS, PRODUCT_NOTICES } from '../sector/concepts';
import { ROBOTICS_TEARDOWNS as C, RELATED_MODULE_IDS, buildGuidedTour, partsExplorerHref, teardownReturnHref } from '../sector/teardownConfig';

const ROOT = process.cwd();
const FEATURE = join(ROOT, 'src', 'features', 'robotics', 'product-teardowns');
const APP = join(ROOT, 'src', 'app', 'robotics', '(app)');
const pe = DEFAULT_PARTS_EXPLORER_DATASET;
const routeFile = (href: string) => join(APP, ...href.split('?')[0].split('/').filter(Boolean), 'page.tsx');
const ORDER = ['product-servo-motor', 'product-robot-arm', 'product-cobot', 'product-amr', 'product-safety-scanner', 'product-plc-cell'];

describe('Task 3 Product Teardowns: completion', () => {
    it('1. all six products are in the catalogue, servo first, with no duplicate nodes or cards', () => {
        assert.deepEqual(
            C.products.map((p) => p.id),
            ORDER,
        );
        assert.equal(C.products[0].badge, 'Proof of concept');
        for (const p of C.products) {
            const ids = p.nodes.map((n) => n.id);
            assert.equal(new Set(ids).size, ids.length, `${p.id}: duplicate node`);
            assert.deepEqual(Object.keys(p.cards).sort(), [...ids].sort(), `${p.id}: one card per node`);
            assert.equal(ids.length, getAssemblySequence(p.id).length, `${p.id}: config matches the hierarchy`);
            assert.ok(p.nodes.find((n) => n.id === p.rootId)!.parentId === null);
            for (const n of p.nodes) for (const c of n.childIds) assert.equal(p.nodes.find((x) => x.id === c)!.parentId, n.id);
        }
    });

    it('2. guided tours follow intro, construction, components, relationships, operation, failures, assembled, summary', () => {
        for (const p of C.products) {
            const stages = p.tour.steps.map((s) => s.stage);
            assert.ok(p.tour.steps.length >= 7, `${p.id}: ${p.tour.steps.length} steps`);
            assert.deepEqual(stages.slice(0, 2), ['Introduction', 'Construction'], p.id);
            assert.deepEqual(stages.slice(-5), ['Relationships', 'Operating sequence', 'Failure concepts', 'Assembled structure', 'Working principle'], p.id);
            const operating = p.tour.steps.find((s) => s.stage === 'Operating sequence')!;
            assert.ok(operating.simReset && operating.simActions!.length > 0, `${p.id}: the operating step runs the simulation`);
            const middle = stages.slice(2, -5);
            assert.ok(middle.length >= 2 && middle.every((s) => s === 'Component' || s === 'Internal part'), `${p.id}: component steps`);
            // The component steps are the shared component tour, so their text is the Parts Explorer text.
            assert.deepEqual(
                p.tour.steps.slice(2, -5).map((s) => s.title),
                buildProductTour(p.id)!.steps.map((s) => s.title),
            );
            for (const s of p.tour.steps) {
                assert.ok(s.explanation.length > 20 && s.objective.length > 10, `${p.id} ${s.title}`);
                assert.ok(getNode(p.id, s.view.focusNodeId), `${p.id}: focus node exists`);
                for (const h of s.view.highlightNodeIds) assert.ok(getNode(p.id, h), `${p.id}: highlight ${h} exists`);
                assert.ok(s.view.explodeFactor >= 0 && s.view.explodeFactor <= 1);
            }
            assert.equal(p.tour.steps[p.tour.steps.length - 2].view.explodeFactor, 0, 'the assembled step is assembled');
        }
        assert.equal(buildGuidedTour('product-ghost'), undefined);
    });

    it('3. each tour step sets the view: selection, highlight, explode and side', () => {
        for (const p of C.products) {
            let s = createViewerState(p.id);
            for (const step of p.tour.steps) {
                s = applyStepView(HIERARCHY_INDEX, s, step.view);
                assert.equal(s.selectedNodeId, step.view.focusNodeId);
                assert.equal(s.explodeFactor, step.view.explodeFactor);
                assert.equal(s.camera.azimuthDeg, ((step.view.azimuthDeg % 360) + 360) % 360);
                assert.deepEqual(s.hiddenNodeIds, [], 'a tour step shows every part');
                if (step.view.highlightNodeIds.length) assert.deepEqual(s.highlightedNodeIds, [...new Set(step.view.highlightNodeIds)]);
            }
        }
        const tour = C.products[0].tour;
        let t = startTour(tour);
        for (let i = 0; i < tour.steps.length; i++) t = nextStep(tour, t);
        assert.deepEqual([t.completed, tourProgress(tour, t).isLast], [true, true]);
    });

    it('4. the interaction engine is one reducer, also over a hierarchy from another sector', () => {
        // A tiny non-robotics product.
        const nodes: Record<string, { id: string; parentId: string | null; childIds: string[] }> = {
            kettle: { id: 'kettle', parentId: null, childIds: ['lid', 'base'] },
            lid: { id: 'lid', parentId: 'kettle', childIds: [] },
            base: { id: 'base', parentId: 'kettle', childIds: ['element'] },
            element: { id: 'element', parentId: 'base', childIds: [] },
        };
        const tree: TreeIndex = { hasProduct: (p) => p === 'kettle', node: (_p, id) => nodes[id], allIds: () => Object.keys(nodes) };
        let s = createViewerState('kettle');
        s = reduceViewer(tree, s, { type: 'isolate', nodeId: 'element' });
        assert.deepEqual(s.hiddenNodeIds, ['lid']);
        s = reduceViewer(tree, s, { type: 'set-visibility', nodeId: 'base', visible: false });
        assert.deepEqual(s.hiddenNodeIds.sort(), ['base', 'element', 'lid']);
        assert.equal(s.selectedNodeId, null, 'hiding the selection clears it');
        s = reduceViewer(tree, s, { type: 'select', nodeId: 'element' });
        assert.ok(!s.hiddenNodeIds.includes('element') && !s.hiddenNodeIds.includes('base'), 'selecting reveals the node and its ancestors');
        assert.equal(focusNodeId(tree, s, 'kettle'), 'base', 'a leaf is drawn among its neighbours');
        s = reduceViewer(tree, s, { type: 'select', nodeId: 'base' });
        assert.equal(focusNodeId(tree, s, 'kettle'), 'base', 'a node with parts opens its level');
        // A wrapper level with one part is skipped so the drawing never shows a lone block.
        const wrap: TreeIndex = {
            hasProduct: () => true,
            node: (_p, id) => ({ top: { id: 'top', parentId: null, childIds: ['body'] }, body: { id: 'body', parentId: 'top', childIds: ['x', 'y'] }, x: { id: 'x', parentId: 'body', childIds: [] }, y: { id: 'y', parentId: 'body', childIds: [] } })[id],
            allIds: () => ['top', 'body', 'x', 'y'],
        };
        assert.equal(focusNodeId(wrap, createViewerState('w'), 'top'), 'body');
        s = reduceViewer(tree, reduceViewer(tree, s, { type: 'rotate', azimuthDeltaDeg: -50, elevationDeltaDeg: 200 }), { type: 'zoom', factor: 100 });
        assert.deepEqual([s.camera.azimuthDeg, s.camera.elevationDeg, s.camera.distance], [345, 85, 0.5]);
        s = reduceViewer(tree, s, { type: 'reset-camera' });
        assert.equal(s.cameraResetCount, 1);
        assert.throws(() => reduceViewer(tree, s, { type: 'select', nodeId: 'ghost' }), ViewerActionError);
        assert.throws(() => reduceViewer(tree, s, { type: 'load-product', productId: 'toaster' }), ViewerActionError);
        // The robotics reducer is the same engine.
        const r = viewerReducer(createViewerState('product-amr'), { type: 'explode' });
        assert.equal(r.explodeFactor, 1);
    });

    it('5. the schematic is a real projection: explode separates, zoom scales, hidden parts are not drawn', () => {
        const blocks = layoutBlocks(['a', 'b', 'c', 'd']);
        const cam = { azimuthDeg: 35, elevationDeg: 20, distance: 3 };
        const view = { width: 560, height: 340 };
        const spread = (pr: ReturnType<typeof projectBlocks>) => Math.max(...pr.blocks.map((b) => b.x)) - Math.min(...pr.blocks.map((b) => b.x));
        const assembled = projectBlocks(blocks, cam, 0, [], view);
        const exploded = projectBlocks(blocks, cam, 1, [], view);
        const zoomed = projectBlocks(blocks, { ...cam, distance: 1.5 }, 0, [], view);
        assert.ok(spread(exploded) > spread(assembled));
        assert.ok(Math.abs(spread(zoomed) - 2 * spread(assembled)) < 1e-6);
        assert.equal(projectBlocks(blocks, cam, 0, [blocks[1].id], view).blocks.length, 3);
        assert.notDeepEqual(projectBlocks(blocks, { ...cam, azimuthDeg: 125 }, 0, [], view).blocks.map((b) => b.x), assembled.blocks.map((b) => b.x), 'rotation moves the drawing');
        // The Industry Map viewer uses the same engine.
        assert.equal(industryBlocks.projectBlocks, projectBlocks);
    });

    it('6. part cards: real text, Parts Explorer links with a return route, no invented values', () => {
        for (const p of C.products) {
            for (const n of getAssemblySequence(p.id)) {
                const card = p.cards[n.nodeId];
                assert.ok(card.sections[0].title === 'Function' && (card.sections[0].text ?? '').length > 5, `${p.id} ${n.nodeId}`);
                const href = partsExplorerHref(p.id, n);
                if (n.entityType === 'component' || n.entityType === 'internal-part') {
                    assert.ok(href, `${n.nodeId} links to Parts Explorer`);
                    const q = new URLSearchParams(href!.split('?')[1]);
                    const comp = q.get('part')!;
                    assert.ok(pe.components.some((c) => c.id === comp));
                    if (n.entityType === 'component') assert.equal(comp, n.entityId);
                    else assert.equal(comp, pe.internalParts.find((x) => x.id === n.entityId)!.componentId, 'an internal part opens its owner component');
                    assert.deepEqual([q.get('product'), q.get('node')], [p.id, n.nodeId]);
                    assert.deepEqual(card.links, [{ label: 'Open in Parts Explorer', href }]);
                } else {
                    assert.equal(href, null);
                }
                for (const s of card.sections) for (const it of s.items ?? []) if (it.nodeId) assert.ok(getNode(p.id, it.nodeId), 'card links stay in the product');
            }
        }
        assert.equal(teardownReturnHref('product-amr', 'x y'), '/products?product=product-amr&node=x%20y');
        assert.ok(existsSync(routeFile('/parts')) && existsSync(routeFile('/products')));
        const parts = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'parts-explorer', 'catalogue', 'ui', 'PartsExplorer.tsx'), 'utf8');
        assert.ok(parts.includes("useQueryParam('product')") && parts.includes("useQueryParam('node')") && parts.includes('teardownReturnHref('), 'Parts Explorer shows the way back');
    });

    it('7. key concepts are cited from research 3.5/3.6, and safety notices never claim validation', () => {
        for (const id of ['product-robot-arm', 'product-cobot', 'product-amr', 'product-safety-scanner', 'product-plc-cell']) {
            assert.ok(PRODUCT_CONCEPTS[id].length >= 4, id);
            for (const c of PRODUCT_CONCEPTS[id]) {
                assert.ok(c.sources.length && c.sources.every((s) => /^Sector Research §3\.(5|6)\.\d, p\. \d+$/.test(s)), `${c.id}: ${c.sources.join('; ')}`);
                assert.ok(!/\b(ABB|FANUC|Universal Robots|UR5e|MiR|Siemens|SICK|nanoScan|PolyScope|TIA)\b/.test(c.body), `${c.id}: vendor examples are described generically`);
            }
        }
        // The servo motor's concepts come from its Parts Explorer record.
        const servo = C.products[0];
        assert.ok(servo.concepts.length >= 2 && servo.concepts.every((c) => c.evidence === 'Verified'));
        const cobot = PRODUCT_NOTICES['product-cobot'].map((n) => n.text).join(' ');
        assert.match(cobot, /does not show that any robot or application is collaborative, certified or safe/);
        const scanner = PRODUCT_NOTICES['product-safety-scanner'].map((n) => n.text).join(' ');
        assert.match(scanner, /not a safety validation tool/);
        const allText = JSON.stringify(C.products.map((p) => [p.concepts, p.notices]));
        assert.ok(!/\b(is|are) certified\b|\bsafety[- ]rated operation is (shown|demonstrated)\b/i.test(allText));
    });

    it('8. no CAD asset is claimed: every product has a platform-built model and says what a real model needs', () => {
        assert.equal(REGISTERED_ASSETS.length, 0, 'the repository has no 3D files');
        for (const p of C.products) {
            assert.equal(p.asset.available, false);
            assert.ok(p.model && p.simulation, `${p.id} has a platform-built model and simulation`);
            assert.match(p.model!.provenance, /Platform-built/);
            assert.match(p.model!.provenance, /not a manufacturer CAD model|Not a manufacturer CAD model/);
            assert.match(p.asset.missingTitle, /built by the platform/);
            assert.ok(p.asset.requirements.some((r) => r.includes('GLB')), p.id);
            assert.ok(p.asset.requirements.some((r) => /STEP, STL, OBJ, URDF and USD/.test(r)));
        }
        assert.match(C.labels.schematicNotice, /No 3D model exists yet/);
        const screen = readFileSync(join(FEATURE, 'module', 'TeardownScreen.tsx'), 'utf8');
        assert.ok(screen.includes('hasModel ?') && screen.includes('has3D ?') && screen.includes('<Schematic'), 'asset viewer, platform 3D view, or the schematic as the fallback');
        const page = readFileSync(join(FEATURE, 'explorer', 'ui', 'ProductTeardowns.tsx'), 'utf8');
        assert.ok(page.includes('getDerivedStateFromError') && page.includes('could not be loaded'), 'a failing model shows an error, not a blank panel');
    });

    it('9. progress records only real actions, in this browser, with no invented totals', () => {
        assert.deepEqual(parseProgress('not json'), EMPTY_PROGRESS);
        assert.deepEqual(parseProgress('{"toursCompleted":[1,"a","a"],"inspected":"x"}'), { toursCompleted: ['a'], inspected: [] });
        let p = recordTour(EMPTY_PROGRESS, 'product-amr');
        assert.equal(recordTour(p, 'product-amr'), p, 'recording twice changes nothing');
        p = recordInspected(recordInspected(p, 'product-amr', 'n1'), 'product-amr', 'gone');
        assert.deepEqual(productProgress(p, 'product-amr', ['n1', 'n2']), { inspected: 1, total: 2, tourCompleted: true }, 'nodes no longer in the product are not counted');
        assert.equal(C.progressKey, 'robotics.product-teardowns.v1');
        assert.match(C.labels.progressNote, /this browser only/);
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'product-teardowns')!.progressSource.kind, 'none', 'no completion statistic is reported to My Progress');
    });

    it('10. the reusable module is sector-neutral', () => {
        // "axis" is left out: in the 3D engine it is the geometric rotation axis of a part, not a robot axis.
        const words = /\b(robot\w*|cobot|AMR|servo|motor|gripper|encoder|reducer|PLC|scanner|lidar|pendant|arm|joint|robotics)\b/i;
        for (const f of readdirSync(join(FEATURE, 'module'))) {
            const text = readFileSync(join(FEATURE, 'module', f), 'utf8');
            const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
            assert.ok(!words.test(code), `module/${f} names the sector: ${code.match(words)?.[0]}`);
            const imports = [...text.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
            const allowed = ['react', '@/features/sector-shell/nav', 'next/dynamic', 'three', '@react-three/fiber', '@react-three/drei'];
            for (const i of imports) assert.ok(i.startsWith('./') || allowed.includes(i), `module/${f} imports ${i}`);
        }
        const page = readFileSync(join(FEATURE, 'explorer', 'ui', 'ProductTeardowns.tsx'), 'utf8');
        assert.ok(page.includes('<TeardownScreen') && page.includes('ROBOTICS_TEARDOWNS'), 'the robotics page is the neutral screen with the robotics config');
        assert.ok(!existsSync(join(ROOT, 'src', 'platform', 'product-teardowns')), 'nothing added to src/platform');
    });

    it('11. integration: shell modes, tutor topic, deep links, related modules', () => {
        assert.deepEqual(
            getModuleModes('product-teardowns')
                .filter((m) => m.availability === 'available')
                .map((m) => m.id),
            ['learn', 'explore', 'operate', 'fault-finding', 'optimise'],
        );
        const page = readFileSync(join(FEATURE, 'explorer', 'ui', 'ProductTeardowns.tsx'), 'utf8');
        assert.ok(page.includes('useModuleShell()') && page.includes('onTopic={setTopic}') && page.includes('mode={mode}'), 'uses the shell mode bar and tutor topic');
        assert.ok(page.includes("useQueryParam('product')") && page.includes("useQueryParam('node')"));
        const screen = readFileSync(join(FEATURE, 'module', 'TeardownScreen.tsx'), 'utf8');
        assert.ok(!screen.includes('role="tablist"'), 'no second mode bar inside the page');
        const route = readFileSync(routeFile('/products'), 'utf8');
        assert.ok(route.includes('ModuleShell') && route.includes('product-teardowns'));
        const q = getSuggestedQuestions({ moduleId: 'product-teardowns', moduleName: 'Product Teardowns', topic: 'Flexspline' });
        assert.equal(q[0], 'What is Flexspline?');
        for (const p of C.products) {
            assert.deepEqual(
                p.related.slice(0, RELATED_MODULE_IDS.length).map((m) => m.id),
                RELATED_MODULE_IDS,
            );
            assert.ok(p.related.length > RELATED_MODULE_IDS.length, `${p.id} links to at least one lab`);
            for (const m of p.related) if (m.available) assert.ok(m.href && existsSync(routeFile(m.href)), `${m.id} ${m.href}`);
        }
    });

    it('12. responsive, theme and wording rules in the screen', () => {
        const screen = readFileSync(join(FEATURE, 'module', 'TeardownScreen.tsx'), 'utf8');
        for (const marker of ['sm:grid-cols-2', 'lg:grid-cols-[', 'overflow-x-auto', 'min-w-0', 'sm:flex-row', 'touch-none']) assert.ok(screen.includes(marker), marker);
        assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(screen), 'theme tokens only');
        const all = [screen, readFileSync(join(FEATURE, 'sector', 'teardownConfig.ts'), 'utf8'), readFileSync(join(FEATURE, 'sector', 'concepts.ts'), 'utf8')].join('\n');
        assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(all), 'no emoji');
        assert.ok(screen.includes('Practice simulation'), 'invented values carry the Practice simulation label');
    });
});
