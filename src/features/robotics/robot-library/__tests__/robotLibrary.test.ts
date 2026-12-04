import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { validateScene, type SceneModel } from '../../product-teardowns/module/scene';
import { buildGeometry } from '../../product-teardowns/module/geometry';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { ROBOT_MODELS, activeComponents, homeJoints, activeRepairs, activeSteps, allPartRefs, channelsFor, configWithDefaults, getFamilies, modelsByFamily, modelsForIndustry, modelsUsingPart, sceneFor, teardownHref } from '../catalogue';
import { canInstall, checkConnections, checkOrientation, checkPlacement, installedAfter, placementOptions } from '../logic/assembly';
import { evaluateDesign, chooseOption } from '../logic/customise';
import { jointTestSequence, poseAt, validateSequence } from '../logic/motion';
import { repairReducer, startRepair } from '../logic/repair';
import { deltaIK, DELTA } from '../models/delta';
import type { RobotConfig, RobotModelDef } from '../types';

/** Every configuration reachable by taking each option of each group once. */
function configs(m: RobotModelDef): RobotConfig[] {
    const out: RobotConfig[] = [m.defaultConfig];
    for (const g of m.customGroups) for (const o of g.options) out.push(chooseOption(m, m.defaultConfig, g.id, o.id));
    return out;
}

describe('Robotics Model Library', () => {
    it('has the twelve research families, each with at least one model', () => {
        const fams = getFamilies();
        assert.equal(fams.length, 12);
        assert.deepEqual(fams.map((f) => f.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
        for (const f of fams) assert.ok(modelsByFamily(f.id).length > 0, `${f.id} has no models`);
        assert.deepEqual(fams.filter((f) => f.coverage === 'overview-only').map((f) => f.id), ['fam-professional-service', 'fam-medical', 'fam-aerospace-defence', 'fam-agri-forestry', 'fam-service-domestic', 'fam-humanoid-legged', 'fam-underwater-marine', 'fam-educational-research']);
    });

    it('has unique ids, generic names and a provenance label on every model', () => {
        assert.equal(new Set(ROBOT_MODELS.map((m) => m.id)).size, ROBOT_MODELS.length);
        for (const m of ROBOT_MODELS) {
            assert.ok(['Manufacturer CAD', 'Licensed engineering model', 'Platform-created model', 'Simplified educational model'].includes(m.provenance));
            assert.match(m.genericLabel, /^Generic/);
            assert.ok(m.provenanceNote.includes('Practice simulation'));
        }
    });

    it('builds a valid, distinct 3D assembly for every configuration of every model', () => {
        const signatures = new Set<string>();
        for (const m of ROBOT_MODELS) {
            for (const cfg of configs(m)) {
                const scene = sceneFor(m, cfg);
                assert.deepEqual(validateScene(scene), [], `${m.id} ${JSON.stringify(cfg)}`);
                const comps = m.componentsFor ? m.componentsFor(cfg) : m.components;
                const ids = new Set(comps.map((c) => c.id));
                for (const p of scene.parts) if (p.shape) assert.ok(p.nodeId && ids.has(p.nodeId), `${m.id}: part ${p.id} has no known component`);
                assert.ok(scene.parts.length >= (m.detail === 'detailed' ? 80 : 45), `${m.id} has only ${scene.parts.length} parts`);
            }
            const sc = sceneFor(m, m.defaultConfig);
            signatures.add(sc.parts.filter((p) => p.shape).map((p) => p.label).join('|'));
        }
        assert.equal(signatures.size, ROBOT_MODELS.length, 'two models share the same geometry');
    });

    it('gives every present component an assembly step that mounts on a present part', () => {
        for (const m of ROBOT_MODELS) {
            for (const cfg of configs(m)) {
                const comps = activeComponents(m, cfg);
                const steps = activeSteps(m, cfg);
                const stepIds = new Set(steps.flatMap((s) => [s.componentId, ...(s.alsoInstalls ?? [])]));
                const missing = comps.filter((c) => c.category !== 'assembly' && !c.fixture && !stepIds.has(c.id)).map((c) => c.id);
                assert.deepEqual(missing, [], `${m.id} ${JSON.stringify(cfg)}`);
                const ids = new Set(comps.map((c) => c.id));
                for (const s of steps) if (s.mountOn) assert.ok(ids.has(s.mountOn), `${m.id}: ${s.componentId} mounts on missing ${s.mountOn}`);
                // The guided order is buildable: every mount is installed before the part that needs it.
                const fixtures = comps.filter((c) => c.fixture).map((c) => c.id);
                steps.forEach((s, i) => assert.ok(canInstall(s, installedAfter(steps, i, fixtures)).ok, `${m.id}: step ${i} ${s.componentId} before ${s.mountOn}`));
            }
        }
    });

    it('links components to parts that exist in Parts Explorer', () => {
        const parts = new Set(DEFAULT_PARTS_EXPLORER_DATASET.components.map((c) => c.id));
        for (const ref of allPartRefs()) assert.ok(parts.has(ref), `unknown Parts Explorer part ${ref}`);
        assert.ok(modelsUsingPart('servo-motor').length >= 5);
        assert.ok(modelsUsingPart('safety-laser-scanner').some((m) => m.familyId === 'fam-industrial-mobile'));
    });

    it('keeps every sequence and repair within the model', () => {
        for (const m of ROBOT_MODELS) {
            for (const seq of m.sequences) assert.deepEqual(validateSequence(m, seq), [], `${m.id} ${seq.id}`);
            assert.deepEqual(validateSequence(m, jointTestSequence(m)), []);
            assert.ok(m.repairs.length >= 3, `${m.id} needs repairs`);
            const ids = new Set(m.components.map((c) => c.id));
            for (const r of activeRepairs(m, m.defaultConfig)) {
                assert.ok(ids.has(r.faultyComponentId) || (m.componentsFor?.(m.defaultConfig) ?? []).some((c) => c.id === r.faultyComponentId));
                assert.equal(r.removeOrder[r.removeOrder.length - 1], r.faultyComponentId);
                assert.ok(r.causes.filter((c) => c.correct).length === 1);
                assert.ok(r.replacements.some((x) => x.compatible));
                if (r.testJointId) assert.ok(m.joints.some((j) => j.id === r.testJointId));
            }
            const ch = channelsFor(m, m.defaultConfig, {}, 0);
            for (const v of Object.values(ch)) assert.ok(Number.isFinite(v));
        }
    });

    it('evaluates the default design of every model as valid and flags overloads', () => {
        for (const m of ROBOT_MODELS) {
            const e = evaluateDesign(m, configWithDefaults(m, null));
            assert.ok(e.ok, `${m.id}: ${e.issues.map((i) => i.text).join('; ')}`);
        }
        const arm = ROBOT_MODELS.find((m) => m.id === 'art-6axis-medium')!;
        const payload = arm.customGroups.find((g) => g.id === 'payload')!;
        const heaviest = payload.options.reduce((a, b) => ((a.loadKg ?? 0) > (b.loadKg ?? 0) ? a : b));
        assert.equal(evaluateDesign(arm, { ...arm.defaultConfig, payload: heaviest.id }).ok, false);
    });

    it('runs guided assembly checks and a repair from symptoms to test', () => {
        const m = ROBOT_MODELS.find((x) => x.id === 'scara-4axis')!;
        const steps = activeSteps(m, m.defaultConfig);
        const opts = placementOptions(steps, 1);
        assert.ok(opts.some((o) => checkPlacement(steps[1], o)));
        assert.ok(checkOrientation(steps[1], steps[1].orientation.correct));
        assert.equal(checkConnections(steps[1], steps[1].connections.map((c) => c.id)).ok, true);
        assert.equal(checkConnections(steps[1], [...steps[1].connections.map((c) => c.id), steps[1].wrongConnections[0].id]).ok, false);

        const r = m.repairs[0];
        let st = startRepair(r);
        st = repairReducer(r, st, { type: 'begin-inspection' });
        for (const i of r.inspections) st = repairReducer(r, st, { type: 'inspect', id: i.id });
        st = repairReducer(r, st, { type: 'to-diagnosis' });
        st = repairReducer(r, st, { type: 'diagnose', id: r.causes.find((c) => !c.correct)!.id });
        assert.equal(st.stage, 'diagnose');
        st = repairReducer(r, st, { type: 'diagnose', id: r.causes.find((c) => c.correct)!.id });
        for (const id of r.removeOrder) st = repairReducer(r, st, { type: 'remove', componentId: id });
        st = repairReducer(r, st, { type: 'replace', id: r.replacements.find((x) => x.compatible)!.id });
        r.reconnect.forEach((_, i) => (st = repairReducer(r, st, { type: 'reconnect', index: i })));
        st = repairReducer(r, st, { type: 'test-complete' });
        assert.equal(st.stage, 'done');
    });

    it('plays sequences and keeps the delta rods at their length', () => {
        const m = ROBOT_MODELS[0];
        const seq = m.sequences[0];
        const end = poseAt(m, seq, 999);
        assert.equal(end.done, true);
        const ik = deltaIK([0.1, -0.85, -0.1]);
        assert.ok(ik.ok);
        ik.elbows.forEach((e, i) => assert.ok(Math.abs(Math.hypot(e[0] - ik.joints[i][0], e[1] - ik.joints[i][1], e[2] - ik.joints[i][2]) - DELTA.Lr) < 1e-6));
    });

    it('serves Industry Map links by industry and family', () => {
        assert.ok(modelsForIndustry('warehousing-and-logistics').some((m) => m.id === 'agv-pallet-stacker'));
        assert.ok(modelsForIndustry('food-and-beverage', { industryMapFamilyId: 'family-industrial-manufacturing' }).some((m) => m.id === 'palletiser-4axis'));
        assert.equal(teardownHref({ robotId: 'amr-lift', industryId: 'warehousing-and-logistics' }), '/products?family=fam-industrial-mobile&robot=amr-lift&industry=warehousing-and-logistics');
    });

    it('draws every model as one connected assembly that stands on the floor (home pose)', () => {
        // Same transform order as Model3D: position, static rotation, then each motion in order.
        const world = (scene: SceneModel, ch: Record<string, number>) => {
            const byId = new Map(scene.parts.map((p) => [p.id, p]));
            const cache = new Map<string, THREE.Matrix4>();
            const at = (id: string): THREE.Matrix4 => {
                const hit = cache.get(id);
                if (hit) return hit;
                const p = byId.get(id)!;
                const r = p.rotation ?? [0, 0, 0];
                const m = new THREE.Matrix4().compose(new THREE.Vector3(...(p.position ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r.map((d) => (d * Math.PI) / 180) as [number, number, number]))), new THREE.Vector3(1, 1, 1));
                for (const mo of p.motions ?? []) {
                    const v = (ch[mo.channel] ?? 0) * (mo.scale ?? 1);
                    const e = [mo.axis === 'x' ? v : 0, mo.axis === 'y' ? v : 0, mo.axis === 'z' ? v : 0] as const;
                    m.multiply(mo.kind === 'rotate' ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...e)) : new THREE.Matrix4().makeTranslation(...e));
                }
                const out = p.parentId && byId.has(p.parentId) ? at(p.parentId).clone().multiply(m) : m;
                cache.set(id, out);
                return out;
            };
            return at;
        };
        for (const m of ROBOT_MODELS) {
            const cfg = m.defaultConfig;
            const scene = sceneFor(m, cfg);
            const at = world(scene, channelsFor(m, cfg, homeJoints(m), 0) as Record<string, number>);
            const boxes = scene.parts.filter((p) => p.shape).map((p) => {
                const g = buildGeometry(p.shape!);
                g.computeBoundingBox();
                return { name: p.label ?? p.id, bb: g.boundingBox!.clone().applyMatrix4(at(p.id)) };
            });
            for (const a of boxes) {
                assert.ok(a.bb.min.y > -0.03, `${m.id}: ${a.name} sinks ${(-a.bb.min.y).toFixed(3)} m below the floor`);
                if (a.bb.min.y < 0.03) continue;
                const grown = a.bb.clone().expandByScalar(0.03);
                assert.ok(boxes.some((b) => b !== a && grown.intersectsBox(b.bb)), `${m.id}: ${a.name} floats free of the assembly`);
            }
        }
    });
});
