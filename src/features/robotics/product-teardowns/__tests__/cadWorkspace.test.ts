import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { assemblyPath, connectionsOf, flattenAssembly, isolateParts, partsUnder, setVisibility, validateCadSpec, visibilityOf, withEnvironment } from '../module/cadAssembly';
import { angleAt, cumulativeScale, distance, formatLength, shapeDimensions } from '../module/cadMeasure';
import { logAction } from '../module/cadSession';
import { channelsUsed, validateScene } from '../module/scene';
import { PRODUCT_MODELS } from '../sector/models';
import { SERVO_MODEL, SERVO_SIM } from '../sector/models/servo';
import { SERVO_CAD } from '../sector/models/servoCad';
import { ROBOTICS_TEARDOWNS } from '../sector/teardownConfig';

const ROOT = process.cwd();
const MODULE = join(ROOT, 'src', 'features', 'robotics', 'product-teardowns', 'module');

describe('Product Teardowns: CAD workspace (Servo Motor reference product)', () => {
    it('1. the detailed servo model is a valid scene and the simulation supplies every channel it reads', () => {
        assert.deepEqual(validateScene(SERVO_MODEL), []);
        const supplied = new Set(Object.keys(SERVO_SIM.channels(SERVO_SIM.initial())));
        for (const c of channelsUsed(SERVO_MODEL)) assert.ok(supplied.has(c), `channel ${c}`);
        // The simulation never turns X-ray on: the housing is drawn solid unless the viewer asks.
        const ch = SERVO_SIM.channels(SERVO_SIM.initial());
        assert.equal(ch.xray, 0);
        assert.equal(ch.opaque, 1);
        // Engineering shapes, not only primitives.
        const kinds = new Set(SERVO_MODEL.parts.filter((p) => p.shape).map((p) => p.shape!.kind));
        assert.ok(kinds.has('lathe') && kinds.has('extrude'), 'turned and extruded parts');
        assert.ok(SERVO_MODEL.parts.filter((p) => p.shape).length >= 45, 'component-level detail');
    });

    it('2. functional part ids used by the simulation, faults and Industry Map are kept', () => {
        const ids = new Set(SERVO_MODEL.parts.map((p) => p.id));
        for (const id of Object.keys(SERVO_SIM.partStatus(SERVO_SIM.initial()))) assert.ok(ids.has(id), `status for ${id}`);
        for (const f of SERVO_SIM.faults) for (const p of f.causePartIds) assert.ok(ids.has(p), `${f.id} cause ${p}`);
    });

    it('3. the assembly tree lists only drawn parts, each once, and every product part is in it', () => {
        assert.deepEqual(validateCadSpec(SERVO_MODEL, SERVO_CAD), []);
        const top = SERVO_CAD.assembly.children!.map((c) => c.label);
        assert.deepEqual(top, ['Motor housing', 'Stator assembly', 'Rotor assembly', 'Bearing assembly', 'Encoder assembly', 'Brake assembly', 'Electrical connections']);
        // The brake springs are not drawn, so there is no tree entry for them.
        assert.ok(!flattenAssembly(SERVO_CAD.assembly).some((n) => /spring/i.test(n.label)));
        assert.ok(SERVO_MODEL.omissions.some((o) => /springs/.test(o)), 'the missing springs are stated');
    });

    it('4. validation catches a tree entry for a part that is not drawn', () => {
        const bad = { ...SERVO_CAD, assembly: { ...SERVO_CAD.assembly, children: [...SERVO_CAD.assembly.children!, { id: 'x', label: 'Cooling fan', partIds: ['cooling-fan'] }] } };
        assert.ok(validateCadSpec(SERVO_MODEL, bad).some((e) => e.includes('cooling-fan')));
        const dup = { ...SERVO_CAD, assembly: { ...SERVO_CAD.assembly, children: [...SERVO_CAD.assembly.children!, { id: 'y', label: 'Again', partIds: ['shaft'] }] } };
        assert.ok(validateCadSpec(SERVO_MODEL, dup).some((e) => e.includes('shaft is listed under')));
    });

    it('5. visibility, isolation and paths in the tree', () => {
        const brake = flattenAssembly(SERVO_CAD.assembly).find((n) => n.id === 'cad-brake')!;
        assert.deepEqual(partsUnder(brake), ['brake-coil', 'brake-armature', 'brake-disc']);
        let hidden = setVisibility(new Set(), brake, false);
        assert.equal(visibilityOf(brake, hidden), 'hidden');
        assert.equal(visibilityOf(SERVO_CAD.assembly, hidden), 'mixed');
        hidden = setVisibility(hidden, flattenAssembly(SERVO_CAD.assembly).find((n) => n.id === 'cad-part-brake-coil')!, true);
        assert.equal(visibilityOf(brake, hidden), 'mixed');
        const iso = isolateParts(SERVO_CAD.assembly, ['shaft']);
        assert.ok(!iso.has('shaft') && iso.has('housing') && iso.size === partsUnder(SERVO_CAD.assembly).length - 1);
        assert.deepEqual(
            assemblyPath(SERVO_CAD.assembly, 'magnet-2').map((n) => n.label),
            ['Servo motor', 'Rotor assembly', 'Permanent magnets', 'Permanent magnet 2 (S pole)'],
        );
        assert.deepEqual(assemblyPath(SERVO_CAD.assembly, 'not-a-part'), []);
    });

    it('6. connections name drawn parts and run both ways', () => {
        const fromShaft = connectionsOf(SERVO_CAD.connections, 'shaft').map((c) => c.partId);
        for (const p of ['rotor-core', 'front-bearing-inner', 'rear-bearing-inner', 'brake-disc', 'encoder-disc', 'shaft-key', 'shaft-seal']) assert.ok(fromShaft.includes(p), p);
        assert.ok(connectionsOf(SERVO_CAD.connections, 'rotor-core').some((c) => c.partId === 'shaft'));
    });

    it('7. measurement: distance, angle, scales and shape dimensions', () => {
        assert.equal(distance([0, 0, 0], [3, 4, 0]), 5);
        assert.equal(Math.round(angleAt([0, 0, 0], [1, 0, 0], [0, 1, 0])!), 90);
        assert.equal(angleAt([0, 0, 0], [0, 0, 0], [1, 0, 0]), null);
        assert.deepEqual(
            shapeDimensions({ kind: 'tube', outer: 0.5, inner: 0.4, length: 1 }).map((d) => d.label),
            ['Outer radius', 'Outer diameter', 'Inner radius', 'Inner diameter', 'Wall thickness', 'Length'],
        );
        const shaft = SERVO_MODEL.parts.find((p) => p.id === 'shaft')!;
        const dims = Object.fromEntries(shapeDimensions(shaft.shape!).map((d) => [d.label, d.value]));
        assert.equal(dims['Largest radius'], 0.1);
        assert.ok(Math.abs(dims.Length - 2.55) < 1e-9);
        const flange = SERVO_MODEL.parts.find((p) => p.id === 'front-endbell')!;
        assert.ok(Math.abs(shapeDimensions(flange.shape!).find((d) => d.label === 'Width (X)')!.value - 1.3) < 1e-9);
        // The smaller connector is drawn at 0.8 scale; its parts are measured at that scale.
        assert.equal(cumulativeScale(SERVO_MODEL, 'feedback-connector-ring'), 0.8);
        assert.equal(formatLength(1.23456, 'model units'), '1.23 model units');
        assert.match(SERVO_CAD.unitNote, /not real sizes in millimetres/);
    });

    it('8. the industrial environment adds equipment only, and its coupling follows the shaft', () => {
        const env = withEnvironment(SERVO_MODEL, SERVO_CAD.environment);
        assert.deepEqual(validateScene(env), []);
        assert.equal(env.parts.length, SERVO_MODEL.parts.length + SERVO_CAD.environment.parts.length);
        assert.ok(SERVO_CAD.environment.parts.every((p) => p.nodeId === null && p.behaviour !== undefined));
        const coupling = SERVO_CAD.environment.parts.find((p) => p.id === 'env-coupling')!;
        assert.deepEqual(coupling.motions, [{ kind: 'rotate', axis: 'x', channel: 'shaftAngle' }]);
        // Drawn test equipment says it is not simulated.
        for (const id of ['env-torque-sensor', 'env-load-unit']) assert.match(SERVO_CAD.environment.parts.find((p) => p.id === id)!.role, /Drawn only/);
        assert.match(SERVO_CAD.environment.description, /not simulated/);
    });

    it('9. provenance is honest and the config carries the CAD spec to the screen', () => {
        assert.equal(SERVO_CAD.provenanceLabel, 'Platform-created model');
        assert.match(SERVO_MODEL.provenance, /not a manufacturer CAD model/);
        assert.match(SERVO_MODEL.provenance, /no manufacturer dimensions/);
        assert.ok(SERVO_MODEL.omissions.some((o) => /rating plate is blank/.test(o)));
        assert.equal(PRODUCT_MODELS['product-servo-motor'].cad, SERVO_CAD);
        assert.equal(ROBOTICS_TEARDOWNS.products.find((p) => p.id === 'product-servo-motor')!.cad, SERVO_CAD);
        for (const note of Object.values(SERVO_CAD.notes)) assert.equal(note.materialEvidence, 'Generic', 'material notes are general practice, not product data');
    });

    it('10. the workspace UI: tools, tree, navigation pad, views, inspector and Explore/Operate', () => {
        const ui = readFileSync(join(MODULE, 'CadWorkspace.tsx'), 'utf8');
        for (const label of ['Assembly Tree', 'Section', 'Explode', 'Measure', 'Select', 'Inspect', 'Reset', 'Full screen', 'X-ray', 'VIEWS', 'Rotate left', 'Rotate right', 'Tilt up', 'Tilt down', 'Zoom in', 'Zoom out', 'Reset view', 'Isometric', 'Connected components', 'Parent assembly', 'Operating principle', 'Maintenance', 'Explore', 'Operate', 'CAD workspace'])
            assert.ok(ui.includes(label), label);
        assert.ok(ui.includes('requestFullscreen') && ui.includes('fullscreenchange'), 'real full screen');
        assert.ok(ui.includes('indeterminate'), 'tri-state visibility checkboxes');
        assert.ok(ui.includes('no separate cap surface is computed'), 'section limitation is stated');
        assert.ok(ui.includes('not a validated physical simulation'), 'operate limitation is stated');
        assert.ok(!ui.includes('role="tablist"'), 'Explore and Operate switch the shell mode, no second mode bar');
        assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(ui));
        const r3d = readFileSync(join(MODULE, 'Model3D.tsx'), 'utf8');
        assert.ok(r3d.includes('localClippingEnabled') && r3d.includes('clippingPlanes') && r3d.includes('THREE.BackSide'), 'section by clipping planes with coloured cut faces');
        assert.ok(!r3d.includes('<Html'), 'no per-label React roots');
        assert.equal(logAction([], 'a', 1).length, 1);
        assert.equal(Array.from({ length: 40 }).reduce<{ t: number; text: string }[]>((a, _, i) => logAction(a, String(i), i), []).length, 30);
    });
});
