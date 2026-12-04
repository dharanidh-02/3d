import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { findNodeByEntity } from '../../product-teardowns/explorer/hierarchy';
import { validateScene } from '../../product-teardowns/module/scene';
import { SERVO_MODEL } from '../../product-teardowns/sector/models/servo';
import { locateInProduct } from '../catalogue/locate';
import { COMPONENT_MODEL_BUILDERS, getComponentModel } from '../catalogue/models';
import { DEDICATED_PROVENANCE_LABEL, FALLBACK_PROVENANCE_LABEL, getPartModel } from '../catalogue/partModels';
import { getCatalogueCards } from '../catalogue/search';

const UI = join(process.cwd(), 'src', 'features', 'robotics', 'parts-explorer', 'catalogue', 'ui');
const cards = getCatalogueCards();
const ids = (m: { parts: { id: string }[] }) => new Set(m.parts.map((p) => p.id));

describe('Parts Explorer: one 3D model per component', () => {
    it('1. every catalogue component has its own valid model, and no two components share one', () => {
        assert.equal(cards.length, 100);
        assert.deepEqual(cards.filter((c) => !COMPONENT_MODEL_BUILDERS[c.id]).map((c) => c.id), []);
        const signatures = new Map<string, string>();
        for (const c of cards) {
            const { model, sourceKind, provenanceLabel } = getPartModel(c.id, c.name, c.familyId);
            assert.equal(sourceKind, 'dedicated-procedural', c.id);
            assert.equal(provenanceLabel, DEDICATED_PROVENANCE_LABEL, c.id);
            assert.deepEqual(validateScene(model), [], c.id);
            assert.ok(model.parts.filter((p) => p.shape).length >= 6, `${c.id} is more than a few primitives`);
            for (const p of model.parts) if (p.material) assert.ok(model.materials[p.material], `${c.id}: material ${p.material}`);
            const sig = model.parts.map((p) => p.id).join(',');
            assert.ok(!signatures.has(sig), `${c.id} reuses the model of ${signatures.get(sig)}`);
            signatures.set(sig, c.id);
        }
    });

    it('2. models say what they are: platform-created, never manufacturer CAD, no invented sizes', () => {
        for (const c of cards) {
            const m = getComponentModel(c.id)!;
            assert.match(m.provenance, /platform-created|Product Teardowns servo model|platform-built/i, c.id);
            assert.doesNotMatch(m.provenance, /is a manufacturer CAD|manufacturer-accurate|drawn to scale|exact dimensions/i, c.id);
            assert.ok(m.omissions.some((o) => /not a manufacturer/i.test(o)) || c.id === 'servo-motor', `${c.id} states the proportions are not a manufacturer's`);
        }
    });

    it('3. the model matches the part: encoders show code discs, not motors; servo parts appear only where they belong', () => {
        const enc = getComponentModel('absolute-encoder')!;
        assert.ok(ids(enc).has('enc-disc') && ids(enc).has('enc-track-1') && ids(enc).has('enc-gear-1'));
        const servoIds = new Set(SERVO_MODEL.parts.map((p) => p.id));
        for (const id of ['absolute-encoder', 'incremental-encoder', 'resolver', 'linear-encoder', 'bldc-motor', 'stepper-motor']) {
            assert.ok(![...ids(getComponentModel(id)!)].some((p) => p !== 'root' && servoIds.has(p)), `${id} borrows no servo part`);
        }
        assert.equal(getComponentModel('servo-motor')!.parts, SERVO_MODEL.parts, 'the servo motor is the Product Teardowns model');
        const brake = ids(getComponentModel('holding-brake')!);
        assert.ok(['brake-coil', 'brake-armature', 'brake-disc', 'brk-spring-1'].every((p) => brake.has(p)));
        assert.ok(ids(getComponentModel('harmonic-drive')!).has('hd-flex') && ids(getComponentModel('harmonic-drive')!).has('hd-wave'));
        assert.ok(ids(getComponentModel('rolling-bearing')!).has('brg-ball-9'));
        assert.ok(ids(getComponentModel('light-curtain')!).has('lc-tx-profile') && ids(getComponentModel('light-curtain')!).has('lc-rx-profile'));
    });

    it('4. the card preview and the detail viewer draw the same model object', () => {
        const a = getPartModel('lidar', 'Lidar', 'perception-and-vision').model;
        const b = getPartModel('lidar', 'Lidar', 'perception-and-vision').model;
        assert.equal(a, b);
        const thumbs = readFileSync(join(UI, 'thumbnails.tsx'), 'utf8');
        const page = readFileSync(join(UI, 'PartsExplorer.tsx'), 'utf8');
        const viewer = readFileSync(join(UI, 'PartViewer.tsx'), 'utf8');
        assert.ok(thumbs.includes('getPartModel(head.id, head.name, head.family).model'), 'previews come from getPartModel');
        assert.ok(page.includes('getPartModel(d.component.id, d.component.name, d.component.familyId)'), 'the viewer gets its model from getPartModel');
        assert.ok(viewer.includes('withLabels(entry.model)') && !/getComponentModel|COMPONENT_MODEL_BUILDERS/.test(viewer + thumbs), 'neither side builds its own model');
        assert.ok(thumbs.includes("toDataURL('image/webp'"), 'previews are stills of the rendered model');
    });

    it('5. an unknown component gets a labelled placeholder, never another part’s model', () => {
        const e = getPartModel('unknown-custom-part', 'Custom Sensor', 'perception-and-vision');
        assert.equal(e.sourceKind, 'family-educational');
        assert.equal(e.provenanceLabel, FALLBACK_PROVENANCE_LABEL);
        assert.match(e.model.provenance, /Placeholder/);
        assert.ok(e.model.parts.every((p) => p.id === 'root' || p.id.startsWith('placeholder-')));
    });

    it('6. Locate in Product opens a real teardown node with drawn parts for every mapped component', () => {
        const mapped = cards.filter((c) => c.teardownProductIds.length);
        assert.ok(mapped.length >= 30);
        for (const c of mapped) {
            const loc = locateInProduct(c.id, c.teardownProductIds);
            assert.ok(loc, c.id);
            assert.equal(findNodeByEntity(loc!.productId, c.id)?.nodeId, loc!.nodeId, c.id);
            assert.ok(loc!.drawnParts > 0, `${c.id}: ${loc!.productName} draws it`);
            assert.ok(loc!.href.includes(`product=${encodeURIComponent(loc!.productId)}`) && loc!.href.includes(`node=${encodeURIComponent(loc!.nodeId)}`), c.id);
        }
        assert.equal(locateInProduct('calibration-target', []), null);
    });

    it('7. the CAD workspace selects, expands and frames a part that arrives by link', () => {
        const ws = readFileSync(join(process.cwd(), 'src', 'features', 'robotics', 'product-teardowns', 'module', 'CadWorkspace.tsx'), 'utf8');
        assert.match(ws, /const \[linkedPartId\] = useState/);
        assert.match(ws, /useState<string \| null>\(linkedPartId\)/);
        assert.match(ws, /assemblyPath\(spec\.assembly, linkedPartId\)/);
        assert.match(ws, /if \(pendingFocus\) \{\s*setPendingFocus\(false\);\s*setFocusCount/);
    });

    it('8. the viewer offers all six standard views plus isometric, isolate, explode and labels', () => {
        const viewer = readFileSync(join(UI, 'PartViewer.tsx'), 'utf8');
        for (const v of ["label: 'Front'", "label: 'Rear'", "label: 'Left'", "label: 'Right'", "label: 'Top'", "label: 'Bottom'", "label: 'Iso'"]) assert.ok(viewer.includes(v), v);
        for (const c of ['Isolate', 'Explode the model', 'Labels', 'Zoom in', 'Zoom out', 'Locate in Product']) assert.ok(viewer.includes(c), c);
    });
});
