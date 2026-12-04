import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { flattenAssembly, validateCadSpec, withEnvironment } from '../module/cadAssembly';
import { programmeControlIds, runProgrammeActions } from '../module/programme';
import { channelsUsed, validateScene } from '../module/scene';
import { PRODUCT_MODELS } from '../sector/models';
import { PRODUCT_CARDS, PRODUCT_PROGRAMMES } from '../sector/productExtras';
import { ROBOTICS_TEARDOWNS } from '../sector/teardownConfig';

const MODULE = join(process.cwd(), 'src', 'features', 'robotics', 'product-teardowns', 'module');
const IDS = Object.keys(PRODUCT_MODELS);

describe('Product Teardowns: CAD workspace for all six products', () => {
    it('1. every product has a valid CAD spec whose tree lists only drawn parts', () => {
        assert.equal(IDS.length, 6);
        for (const id of IDS) {
            const { model, cad } = PRODUCT_MODELS[id];
            assert.ok(cad, id);
            assert.deepEqual(validateCadSpec(model, cad!), [], id);
        }
    });

    it('2. every environment is real geometry, valid with the product, and moves only on channels the simulation supplies', () => {
        for (const id of IDS) {
            const { model, cad, simulation } = PRODUCT_MODELS[id];
            const env = cad!.environment;
            assert.ok(env.parts.filter((p) => p.shape).length >= 12, `${id}: ${env.label} has drawn equipment`);
            const scene = withEnvironment(model, env);
            assert.deepEqual(validateScene(scene), [], id);
            const supplied = new Set(Object.keys(simulation.channels(simulation.initial())));
            for (const c of channelsUsed(scene)) assert.ok(supplied.has(c), `${id}: channel ${c}`);
            assert.match(env.description, /not simulated/, `${id}: says what is drawn only`);
            for (const p of env.parts) assert.equal(p.nodeId, null, `${id}: ${p.id} is equipment, not a product part`);
        }
    });

    it('3. motion markers are teaching aids, not tree entries', () => {
        for (const id of IDS) {
            const { model, cad } = PRODUCT_MODELS[id];
            const markers = model.parts.filter((p) => p.shape && /marker/i.test(p.label)).map((p) => p.id);
            const listed = new Set(flattenAssembly(cad!.assembly).flatMap((n) => n.partIds ?? []));
            for (const m of markers) {
                assert.ok(cad!.teachingAids.includes(m), `${id}: ${m} is a teaching aid`);
                assert.ok(!listed.has(m), `${id}: ${m} is not listed as a product part`);
            }
        }
        assert.ok(PRODUCT_MODELS['product-robot-arm'].cad!.teachingAids.includes('wrist-centre'));
    });

    it('4. units and provenance make no size claims', () => {
        for (const id of IDS) {
            const cad = PRODUCT_MODELS[id].cad!;
            assert.doesNotMatch(cad.unitNote, /approximately metres|~\s*\d/, id);
            assert.match(cad.unitNote, /not real sizes/, id);
            assert.notEqual(cad.provenanceLabel, 'Manufacturer CAD', id);
        }
    });

    it('5. every programme names real controls and runs from start-up without bypassing an interlock', () => {
        for (const id of IDS) {
            const programme = PRODUCT_PROGRAMMES[id];
            assert.ok(programme, id);
            const sim = PRODUCT_MODELS[id].simulation;
            let s = sim.initial();
            const known = new Set(sim.controls(s).map((c) => c.id));
            for (const c of programmeControlIds(programme)) assert.ok(known.has(c), `${id}: control ${c}`);
            for (const step of programme.steps) {
                const r = runProgrammeActions(sim, s, step.actions);
                assert.equal(r.refused, null, `${id} ${step.label}: ${r.refused?.reason}`);
                s = r.state;
            }
        }
    });

    it('6. an interlock refuses a programme step with the control panel reason', () => {
        const sim = PRODUCT_MODELS['product-servo-motor'].simulation;
        const r = runProgrammeActions(sim, sim.initial(), [['start']]);
        assert.ok(r.refused && r.refused.label === 'Start' && /Enable the drive/.test(r.refused.reason));
        assert.equal(r.applied, 0);
        const unknown = runProgrammeActions(sim, sim.initial(), [['warp-drive']]);
        assert.match(unknown.refused!.reason, /no such control/);
    });

    it('7. catalogue cards come from the sector and say the pictures are illustrations', () => {
        for (const id of IDS) {
            const card = PRODUCT_CARDS[id];
            assert.ok(card && card.image && /Illustration/.test(card.imageNote ?? ''), id);
            const view = ROBOTICS_TEARDOWNS.products.find((p) => p.id === id)!;
            assert.equal(view.card, card);
            assert.equal(view.programme, PRODUCT_PROGRAMMES[id]);
        }
    });

    it('8. the module panels hold no product data and no vendor product names', () => {
        for (const file of ['ModePanels.tsx', 'programme.ts', 'TeardownScreen.tsx', 'CadWorkspace.tsx']) {
            const src = readFileSync(join(MODULE, file), 'utf8');
            assert.ok(!/product-(servo|robot-arm|cobot|amr|safety-scanner|plc-cell)/.test(src), `${file} names a product id`);
            assert.ok(!/PolyScope/i.test(src), file);
        }
        const ws = readFileSync(join(MODULE, 'CadWorkspace.tsx'), 'utf8');
        assert.ok(ws.includes('spec.environment.parts.length > 0'), 'no Scene switch without environment geometry');
        // Arriving by a ?product= link and then using the workspace must not drop back to the catalogue.
        const screen = readFileSync(join(MODULE, 'TeardownScreen.tsx'), 'utf8');
        assert.match(screen, /if \(linkedState\) \{[^}]*setLinkUsed\(true\);\s*setWorkspaceOpen\(true\);/);
    });
});
