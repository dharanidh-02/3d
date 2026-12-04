import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { assertValidProductTeardowns } from '../index';
import {
    TEARDOWN_PRODUCTS,
    getAllProducts,
    getProductById,
    getProductDetail,
    getProductHierarchy,
    getAssemblySequence,
    getRootNode,
    getNode,
    getChildren,
    getAncestors,
    findNodeByEntity,
    getNodeInfo,
    getNodeConnections,
    getProductModes,
    getProductsByComponent,
    createViewerState,
    viewerReducer,
    ViewerActionError,
    isVisible,
    isHighlighted,
    isExploded,
    computeExplodeSteps,
    cameraPosition,
    CAMERA_LIMITS,
    DEFAULT_CAMERA,
    buildProductTour,
    startTour,
    nextStep,
    previousStep,
    exitTour,
    restartTour,
    currentStep,
    tourProgress,
    getProductAsset,
    getMissingAssetReport,
    getRequiredMeshNames,
    validateAssetRecord,
    mapMeshesToNodes,
    isBrowserLoadable,
    REGISTERED_ASSETS,
    meshNameFor,
    validateTeardownExplorer,
    assertValidTeardownExplorer,
    type ProductAssetRecord,
    type ViewerState,
} from '../explorer/index';

const ROOT = process.cwd();
const SERVO = 'product-servo-motor';
const pe = DEFAULT_PARTS_EXPLORER_DATASET;
const node = (productId: string, entityId: string) => findNodeByEntity(productId, entityId)!;
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

/** Test fixture only: a well-formed record used to exercise validation. No such file exists. */
function fixtureAsset(overrides: Partial<ProductAssetRecord> = {}): ProductAssetRecord {
    const mapping = Object.fromEntries(getRequiredMeshNames(SERVO).map((m) => [m.meshName, m.entityId]));
    return {
        assetId: 'fixture', productId: SERVO, format: 'GLB', location: '/models/fixture.glb', source: 'Test fixture', licence: 'CC0 (fixture)', units: 'metres', scale: '1:1',
        coordinateFrame: 'Y-up', componentMapping: mapping, hierarchyReference: 'fixture', availability: 'available', validation: 'pending', requirements: [], ...overrides,
    };
}

describe('Task 3: Product Teardowns', () => {
    it('1. all six products exist in Timeline order and are backed by existing entities', () => {
        assert.deepEqual(getAllProducts().map((p) => p.name), ['Servo Motor', 'Robot Arm', 'Collaborative Robot (Cobot)', 'Autonomous Mobile Robot (AMR)', 'Safety Scanner', 'PLC Cell']);
        assert.deepEqual(getAllProducts().map((p) => p.machineId), [null, 'M1', 'M2', 'M4', 'M7', 'M6']);
        assert.equal(getProductById(SERVO)!.rootComponentId, 'servo-motor');
        assert.equal(getProductById('product-plc-cell')!.kind, 'system');
        assert.equal(getProductById('nope'), undefined);
        for (const p of getAllProducts()) {
            const d = getProductDetail(p.id)!;
            assert.ok(d.description.value.length > 0 && d.operatingPrinciple.value.length > 0, p.id);
            assert.ok(d.industries.length > 0 && d.componentIds.length > 0 && d.modes.length === 7, p.id);
            assert.equal(d.description.evidence, 'Verified');
            assert.ok(d.description.sources.length > 0);
        }
        assert.equal(getProductById(SERVO)!.researchExampleModel.value, null, 'no model is claimed for the servo motor');
        assert.ok(getProductDetail('product-robot-arm')!.architecture);
        assert.equal(getProductDetail(SERVO)!.architecture, null);
    });

    it('2. servo motor assembly hierarchy: parts, nesting, order and model variability', () => {
        const nodes = getProductHierarchy(SERVO);
        const parts = nodes.filter((n) => n.entityType === 'internal-part');
        assert.equal(parts.length, 9);
        for (const id of ['servo-stator', 'servo-rotor', 'servo-windings', 'servo-magnets', 'servo-shaft', 'servo-bearings', 'servo-encoder-unit', 'servo-brake-assembly', 'servo-housing']) assert.ok(node(SERVO, id), id);
        assert.equal(getNode(SERVO, node(SERVO, 'servo-windings').parentNodeId!)!.entityId, 'servo-stator');
        assert.equal(getNode(SERVO, node(SERVO, 'servo-magnets').parentNodeId!)!.entityId, 'servo-rotor');
        assert.equal(node(SERVO, 'servo-windings').placementEvidence, 'Inferred');
        assert.equal(node(SERVO, 'servo-brake-assembly').partStatus, 'varies-by-model');
        assert.equal(node(SERVO, 'servo-stator').partStatus, 'common');
        assert.ok(nodes.every((n) => n.partStatus !== 'confirmed-for-model'), 'nothing is confirmed for a model that was never selected');
        assert.deepEqual(getAssemblySequence(SERVO).filter((n) => n.depth === 3).map((n) => n.entityId), ['servo-housing', 'servo-encoder-unit', 'servo-brake-assembly', 'servo-bearings', 'servo-shaft', 'servo-rotor', 'servo-stator']);
        assert.deepEqual(getAssemblySequence(SERVO).slice(0, 3).map((n) => n.entityType), ['product', 'subsystem', 'component']);
    });

    it('3. components and parts resolve to Parts Explorer records without duplication', () => {
        const compIds = new Set(pe.components.map((c) => c.id));
        const partIds = new Set(pe.internalParts.map((p) => p.id));
        for (const p of TEARDOWN_PRODUCTS) {
            for (const n of getProductHierarchy(p.id)) {
                if (n.entityType === 'component') assert.ok(compIds.has(n.entityId), `${p.id}: ${n.entityId}`);
                if (n.entityType === 'internal-part') assert.ok(partIds.has(n.entityId), `${p.id}: ${n.entityId}`);
            }
        }
        const stator = pe.internalParts.find((x) => x.id === 'servo-stator')!;
        const info = getNodeInfo(SERVO, node(SERVO, 'servo-stator').nodeId)!;
        assert.equal(info.function, stator.function, 'text comes from Parts Explorer');
        assert.equal(info.workingPrinciple, stator.workingPrinciple);
        assert.equal(info.partsExplorerHref, '/parts');
        const motor = getNodeInfo(SERVO, node(SERVO, 'servo-motor').nodeId)!;
        assert.ok(motor.parameters.length > 0 && motor.componentFailures.length > 0);
        assert.ok(motor.specifications.some((s) => !s.verified), 'unverified specifications are carried through, not filled in');
        assert.deepEqual(getProductsByComponent('servo-motor').map((p) => p.id), [SERVO, 'product-robot-arm']);
        assert.equal(getNodeInfo(SERVO, 'missing'), undefined);
    });

    it('4. parent-child relationships are two-way in every product; connections resolve', () => {
        for (const p of TEARDOWN_PRODUCTS) {
            const nodes = getProductHierarchy(p.id);
            assert.equal(nodes.filter((n) => n.parentNodeId === null).length, 1);
            for (const n of nodes) {
                for (const c of getChildren(p.id, n.nodeId)) assert.equal(c.parentNodeId, n.nodeId);
                if (n.parentNodeId) assert.ok(getNode(p.id, n.parentNodeId)!.childNodeIds.includes(n.nodeId));
            }
        }
        assert.deepEqual(getAncestors(SERVO, node(SERVO, 'servo-magnets').nodeId).map((n) => n.entityType), ['product', 'subsystem', 'component', 'internal-part']);
        const shaft = getNodeConnections(SERVO, node(SERVO, 'servo-shaft').nodeId);
        assert.deepEqual(shaft.map((c) => getNode(SERVO, c.toNodeId!)!.entityId).sort(), ['servo-bearings', 'servo-encoder-unit', 'servo-rotor']);
        const kinds = new Set(getNodeConnections(SERVO, node(SERVO, 'servo-motor').nodeId).map((c) => c.kind));
        assert.ok(kinds.has('mechanical') && kinds.has('electrical'));
        const plc = getProductHierarchy('product-plc-cell');
        assert.equal(plc.filter((n) => n.entityType === 'internal-part').length, 0, 'no invented internal assembly for the PLC cell');
    });

    it('5. 3D assets: none exist, none are invented, and registration rules are enforced', () => {
        assert.equal(REGISTERED_ASSETS.length, 0);
        const publicDir = join(ROOT, 'public');
        const files = existsSync(publicDir) ? readdirSync(publicDir, { recursive: true }).map(String) : [];
        assert.equal(files.filter((f) => /\.(glb|gltf|stl|step|stp|obj|urdf|usd[acz]?)$/i.test(f)).length, 0, 'no model files in public/');
        for (const p of TEARDOWN_PRODUCTS) {
            const a = getProductAsset(p.id)!;
            assert.equal(a.availability, 'missing');
            assert.equal(a.location, null);
            assert.equal(a.componentMapping, null);
            assert.deepEqual(validateAssetRecord(a), []);
        }
        assert.deepEqual(validateAssetRecord(fixtureAsset()), []);
        assert.ok(validateAssetRecord(fixtureAsset({ format: 'STEP', location: '/models/fixture.step' })).some((m) => m.includes('not browser-loadable')));
        assert.ok(validateAssetRecord(fixtureAsset({ location: 'https://example.com/x.glb' })).length > 0);
        assert.ok(validateAssetRecord(fixtureAsset({ licence: '' })).some((m) => m.includes('Licence')));
        assert.ok(validateAssetRecord(fixtureAsset({ componentMapping: { 'node:servo-stator': 'servo-stator' } })).some((m) => m.includes('Parts without a mesh')));
        assert.ok(validateAssetRecord(fixtureAsset({ componentMapping: { x: 'ghost' } })).some((m) => m.includes('unknown entity')));
        assert.ok(validateAssetRecord({ ...getProductAsset(SERVO)!, location: '/models/fake.glb' }).length > 0, 'a missing asset may not carry a path');
        assert.ok(isBrowserLoadable('GLB') && isBrowserLoadable('glTF') && !isBrowserLoadable('STEP') && !isBrowserLoadable('URDF'));
        const mapped = mapMeshesToNodes(SERVO, [meshNameFor('servo-rotor'), 'stray-mesh'], fixtureAsset().componentMapping!);
        assert.equal(mapped.byMesh[meshNameFor('servo-rotor')], node(SERVO, 'servo-rotor').nodeId);
        assert.deepEqual(mapped.unmappedMeshes, ['stray-mesh']);
    });

    it('6. missing assets are reported with what is required', () => {
        const report = getMissingAssetReport();
        assert.equal(report.length, 6);
        for (const r of report) {
            assert.equal(r.requiredFormat, 'GLB');
            assert.ok(r.requirements.length >= 5 && r.requiredMeshCount > 0);
        }
        assert.equal(report.find((r) => r.productId === SERVO)!.requiredMeshCount, 10);
        assert.equal(getMissingAssetReport([fixtureAsset()]).length, 5);
        assert.equal(getProductAsset(SERVO, [fixtureAsset()])!.availability, 'available');
        assert.equal(validateTeardownExplorer().totals.assetsMissing, 6);
    });

    it('7–8. component selection and highlighting', () => {
        let s = createViewerState(SERVO);
        assert.equal(s.selectedNodeId, null);
        const rotor = node(SERVO, 'servo-rotor').nodeId;
        s = viewerReducer(s, { type: 'select', nodeId: rotor });
        assert.equal(s.selectedNodeId, rotor);
        assert.ok(isHighlighted(s, rotor));
        const stator = node(SERVO, 'servo-stator').nodeId;
        s = viewerReducer(s, { type: 'highlight', nodeIds: [rotor, stator, stator] });
        assert.deepEqual(s.highlightedNodeIds, [rotor, stator]);
        s = viewerReducer(s, { type: 'clear-selection' });
        assert.equal(s.selectedNodeId, null);
        assert.deepEqual(s.highlightedNodeIds, []);
    });

    it('9. exploded and assembled states', () => {
        let s = createViewerState(SERVO);
        assert.equal(isExploded(s), false);
        assert.ok(Object.values(computeExplodeSteps(SERVO, s.explodeFactor)).every((v) => v === 0), 'assembled: no separation');
        s = viewerReducer(s, { type: 'explode' });
        assert.equal(s.explodeFactor, 1);
        const steps = computeExplodeSteps(SERVO, 1);
        assert.ok(steps[node(SERVO, 'servo-stator').nodeId] > steps[node(SERVO, 'servo-housing').nodeId], 'inner parts move further than outer parts');
        assert.ok(steps[node(SERVO, 'servo-windings').nodeId] > steps[node(SERVO, 'servo-stator').nodeId], 'children move with and beyond their parent');
        s = viewerReducer(s, { type: 'set-explode-factor', factor: 0.4 });
        close(computeExplodeSteps(SERVO, 0.4)[node(SERVO, 'servo-housing').nodeId], computeExplodeSteps(SERVO, 1)[node(SERVO, 'servo-housing').nodeId] * 0.4);
        assert.equal(viewerReducer(s, { type: 'set-explode-factor', factor: 7 }).explodeFactor, 1);
        assert.equal(viewerReducer(s, { type: 'set-explode-factor', factor: -2 }).explodeFactor, 0);
        assert.throws(() => viewerReducer(s, { type: 'set-explode-factor', factor: Number.NaN }), ViewerActionError);
        s = viewerReducer(s, { type: 'assemble' });
        assert.equal(isExploded(s), false);
    });

    it('10. component visibility: hide, cascade, isolate, show all, reset', () => {
        let s = createViewerState(SERVO);
        const rotor = node(SERVO, 'servo-rotor').nodeId;
        const magnets = node(SERVO, 'servo-magnets').nodeId;
        const stator = node(SERVO, 'servo-stator').nodeId;
        s = viewerReducer(s, { type: 'select', nodeId: magnets });
        s = viewerReducer(s, { type: 'toggle-visibility', nodeId: rotor });
        assert.ok(!isVisible(s, rotor) && !isVisible(s, magnets), 'hiding a part hides its children');
        assert.equal(s.selectedNodeId, null, 'a hidden part cannot stay selected');
        assert.ok(isVisible(s, stator));
        s = viewerReducer(s, { type: 'select', nodeId: magnets });
        assert.ok(isVisible(s, magnets) && isVisible(s, rotor), 'selecting reveals the part and its ancestors');
        s = viewerReducer(s, { type: 'isolate', nodeId: stator });
        assert.ok(isVisible(s, stator) && isVisible(s, node(SERVO, 'servo-windings').nodeId) && isVisible(s, getRootNode(SERVO)!.nodeId));
        assert.ok(!isVisible(s, rotor) && !isVisible(s, node(SERVO, 'servo-housing').nodeId));
        s = viewerReducer(s, { type: 'show-all' });
        assert.deepEqual(s.hiddenNodeIds, []);
        s = viewerReducer(viewerReducer(viewerReducer(s, { type: 'explode' }), { type: 'toggle-visibility', nodeId: rotor }), { type: 'reset-assembly' });
        assert.deepEqual([s.explodeFactor, s.hiddenNodeIds.length, s.selectedNodeId], [0, 0, null]);
    });

    it('11. camera controls: rotate, zoom, pan, limits and reset', () => {
        let s = createViewerState(SERVO);
        s = viewerReducer(s, { type: 'rotate', azimuthDeltaDeg: 350, elevationDeltaDeg: 200 });
        assert.equal(s.camera.azimuthDeg, (DEFAULT_CAMERA.azimuthDeg + 350) % 360);
        assert.equal(s.camera.elevationDeg, CAMERA_LIMITS.maxElevationDeg);
        s = viewerReducer(s, { type: 'zoom', factor: 1000 });
        assert.equal(s.camera.distance, CAMERA_LIMITS.minDistance);
        s = viewerReducer(s, { type: 'zoom', factor: 0.0001 });
        assert.equal(s.camera.distance, CAMERA_LIMITS.maxDistance);
        assert.throws(() => viewerReducer(s, { type: 'zoom', factor: 0 }), ViewerActionError);
        s = viewerReducer(s, { type: 'pan', dx: 0.5, dy: -0.25 });
        assert.deepEqual(s.camera.target, [0.5, -0.25, 0]);
        const before = s.cameraResetCount;
        s = viewerReducer(s, { type: 'reset-camera' });
        assert.deepEqual(s.camera, DEFAULT_CAMERA);
        assert.equal(s.cameraResetCount, before + 1);
        const [x, y, z] = cameraPosition({ azimuthDeg: 0, elevationDeg: 0, distance: 2, target: [1, 1, 1] });
        close(x, 1);
        close(y, 1);
        close(z, 3);
        const rotor = node(SERVO, 'servo-rotor').nodeId;
        assert.equal(viewerReducer(viewerReducer(s, { type: 'select', nodeId: rotor }), { type: 'reset-camera' }).selectedNodeId, rotor, 'camera reset keeps the selection');
    });

    it('12. guided-tour navigation: start, next, previous, finish, exit, restart', () => {
        const tour = buildProductTour(SERVO)!;
        let t = startTour(tour);
        assert.deepEqual([t.active, t.index, t.completed], [true, 0, false]);
        assert.equal(previousStep(tour, t).index, 0, 'cannot go before the first step');
        t = nextStep(tour, t);
        assert.equal(t.index, 1);
        t = previousStep(tour, t);
        assert.equal(t.index, 0);
        for (let i = 0; i < tour.steps.length - 1; i++) t = nextStep(tour, t);
        assert.deepEqual(tourProgress(tour, t), { step: tour.steps.length, total: tour.steps.length, isFirst: false, isLast: true });
        assert.equal(t.completed, false);
        t = nextStep(tour, t);
        assert.deepEqual([t.index, t.completed], [tour.steps.length - 1, true], 'finishing stays on the last step');
        const exited = exitTour(t);
        assert.equal(exited.active, false);
        assert.equal(currentStep(tour, exited), null);
        assert.equal(nextStep(tour, exited).index, exited.index, 'an exited tour does not advance');
        t = restartTour(tour);
        assert.deepEqual([t.active, t.index, t.completed], [true, 0, false]);
    });

    it('13. guided-tour steps map to real parts, for every product, from one engine', () => {
        const servo = buildProductTour(SERVO)!;
        assert.deepEqual(servo.steps.map((s) => s.entityId), TEARDOWN_PRODUCTS[0].tourEntityOrder);
        assert.deepEqual(servo.steps.map((s) => s.sequence), servo.steps.map((_, i) => i + 1));
        for (const p of TEARDOWN_PRODUCTS) {
            const tour = buildProductTour(p.id)!;
            assert.ok(tour.steps.length > 0, p.id);
            let state = createViewerState(p.id);
            for (const s of tour.steps) {
                const target = getNode(p.id, s.highlightNodeId)!;
                assert.equal(target.entityId, s.entityId);
                assert.ok(s.explanation.length > 20 && s.learningObjective.length > 10 && s.sources.length > 0);
                assert.equal(s.viewpoint, null, 'no camera viewpoint is invented without an asset');
                state = viewerReducer(state, { type: 'select', nodeId: s.highlightNodeId });
                assert.ok(isHighlighted(state, s.highlightNodeId));
            }
        }
        assert.ok(servo.steps[1].explanation.includes(pe.internalParts.find((x) => x.id === 'servo-stator')!.function), 'explanation text is the Parts Explorer text');
        assert.equal(buildProductTour('nope'), undefined);
    });

    it('14. product switching resets the view', () => {
        let s: ViewerState = createViewerState(SERVO);
        s = viewerReducer(viewerReducer(viewerReducer(s, { type: 'select', nodeId: node(SERVO, 'servo-rotor').nodeId }), { type: 'explode' }), { type: 'toggle-visibility', nodeId: node(SERVO, 'servo-housing').nodeId });
        s = viewerReducer(s, { type: 'load-product', productId: 'product-amr' });
        assert.deepEqual([s.productId, s.selectedNodeId, s.explodeFactor, s.hiddenNodeIds.length], ['product-amr', null, 0, 0]);
        s = viewerReducer(s, { type: 'select', nodeId: node('product-amr', 'lidar').nodeId });
        assert.equal(getNode('product-amr', s.selectedNodeId!)!.entityId, 'lidar');
        assert.throws(() => viewerReducer(s, { type: 'load-product', productId: 'product-ghost' }), ViewerActionError);
    });

    it('15. invalid component references are rejected', () => {
        const s = createViewerState(SERVO);
        assert.throws(() => viewerReducer(s, { type: 'select', nodeId: 'ghost' }), ViewerActionError);
        assert.throws(() => viewerReducer(s, { type: 'select', nodeId: node('product-amr', 'lidar').nodeId }), ViewerActionError, 'a part of another product cannot be selected');
        assert.throws(() => viewerReducer(s, { type: 'toggle-visibility', nodeId: 'ghost' }), ViewerActionError);
        assert.throws(() => viewerReducer(s, { type: 'highlight', nodeIds: ['ghost'] }), ViewerActionError);
        assert.deepEqual(validateTeardownExplorer().errors, []);
        const broken = validateTeardownExplorer([
            ...TEARDOWN_PRODUCTS,
            { ...TEARDOWN_PRODUCTS[0], id: 'product-bad', order: 7, rootComponentId: 'ghost-component', relatedLabIds: ['lab-ghost'], robotFamilyId: 'family-ghost' },
        ]);
        const codes = new Set(broken.errors.map((e) => e.code));
        assert.ok(codes.has('MISSING_REFERENCE') && codes.has('EMPTY_HIERARCHY'));
        assert.ok(validateTeardownExplorer(TEARDOWN_PRODUCTS, [fixtureAsset({ productId: 'product-ghost' })]).errors.some((e) => e.entityType === 'asset'));
        assert.doesNotThrow(() => assertValidTeardownExplorer());
        assert.doesNotThrow(() => assertValidProductTeardowns(), 'Feature 4 still valid');
    });

    it('16. navigation: /products renders the module and every related link is a real route', () => {
        const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'products', 'page.tsx'), 'utf8');
        assert.ok(page.includes('ProductTeardowns') && !page.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'product-teardowns')!.implementation, 'built');
        const ui = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'product-teardowns', 'sector', 'teardownConfig.ts'), 'utf8');
        const ids = [...ui.match(/RELATED_MODULE_IDS = \[([^\]]+)\]/)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
        assert.deepEqual(ids, ['parts-explorer', 'industry-map', 'learning-paths', 'reference-library', 'industry-scenarios']);
        const routeFile = (href: string) => join(ROOT, 'src', 'app', 'robotics', '(app)', ...href.split('/').filter(Boolean), 'page.tsx');
        for (const id of ids) {
            const m = DASHBOARD_MODULES.find((x) => x.id === id)!;
            if (m.href) assert.ok(existsSync(routeFile(m.href)), m.href);
        }
        for (const p of TEARDOWN_PRODUCTS) {
            const labModules = DASHBOARD_MODULES.filter((m) => m.progressSource.kind === 'labs' && m.progressSource.labIds.some((l) => p.relatedLabIds.includes(l)));
            assert.ok(labModules.length > 0, `${p.id} has no lab link`);
            for (const m of labModules) if (m.href) assert.ok(existsSync(routeFile(m.href)), m.href);
        }
        assert.equal(getNodeInfo(SERVO, getRootNode(SERVO)!.nodeId)!.partsExplorerHref, null);
        assert.ok(existsSync(routeFile('/parts')));
    });

    it('modes: the simulation modes are available; programming and commissioning stay unavailable', () => {
        for (const p of TEARDOWN_PRODUCTS) {
            const modes = getProductModes(p.id);
            assert.deepEqual(modes.map((m) => m.modeId), ['learn', 'explore', 'operate', 'program', 'commission', 'fault-finding', 'optimise']);
            const cap = Object.fromEntries(modes.map((m) => [m.modeId, m.capability]));
            assert.deepEqual([cap.learn, cap.explore, cap.operate, cap['fault-finding'], cap.optimise], ['available', 'available', 'available', 'available', 'available']);
            assert.deepEqual([cap.program, cap.commission], ['unavailable', 'unavailable']);
            assert.ok(modes.find((m) => m.modeId === 'fault-finding')!.content.length > 0, `${p.id} has failure information`);
        }
    });

    it('17–18. responsive and theme markers (static source check, not a browser render)', () => {
        const ui = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'product-teardowns', 'module', 'TeardownScreen.tsx'), 'utf8');
        for (const marker of ['sm:grid-cols-2', 'lg:grid-cols-[', 'overflow-x-auto', 'min-w-0', 'sm:flex-row']) assert.ok(ui.includes(marker), marker);
        assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(ui), 'no hard-coded colours: theme tokens only');
        assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(ui), 'no emoji');
        const viewer = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'product-teardowns', 'explorer', 'ui', 'ModelViewer.tsx'), 'utf8');
        assert.ok(viewer.includes("getPropertyValue('--accent')"), '3D highlight follows the theme accent');
        assert.ok(viewer.includes('touchAction') && viewer.includes('OrbitControls'), 'touch rotate/zoom/pan');
        // Without an asset the view controls act on the platform schematic, and say so; they are never shown as 3D controls.
        assert.ok(ui.includes('These act on the schematic drawing.') && ui.includes('These act on the 3D model.'), 'view controls name what they act on');
        assert.ok(!ui.includes('disabled={!hasAsset}'), 'view controls are real on the schematic');
    });
});
