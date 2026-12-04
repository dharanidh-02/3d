import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { validateScene } from '../../product-teardowns/module/scene';
import { ROBOT_MODELS, activeComponents, activeSteps, channelsFor, homeJoints, sceneFor } from '../catalogue';
import { SEATED, buildAssemblyRig, partBox, partFrames, quarterTurn, rigChannels, stagingPose, trayPoses, unitCentreAt, viewAxes, type UnitPose } from '../logic/assemblyRig';
import { checkDrop, checkStepConnections, componentMeta, dropMessage, missingUnits, snapRadius } from '../logic/assemblyEngine';

const close = (a: THREE.Box3, b: THREE.Box3) => a.min.distanceTo(b.min) < 1e-6 && a.max.distanceTo(b.max) < 1e-6;

describe('Assembly engine', () => {
    for (const m of ROBOT_MODELS) {
        it(`${m.id}: draws the robot from the unit poses`, () => {
            const cfg = m.defaultConfig;
            const scene = sceneFor(m, cfg);
            const steps = activeSteps(m, cfg);
            const home = channelsFor(m, cfg, homeJoints(m), 0);
            const rig = buildAssemblyRig(scene, steps, home);
            assert.deepEqual(validateScene(rig.scene), []);
            // Every assembly step is one unit with a measured place in the robot.
            assert.equal(rig.units.size, steps.length);
            for (const u of rig.units.values()) assert.ok(u.size.some((s) => s > 0), `${m.id}: ${u.id} has no drawn parts`);

            const ref = partFrames(scene, home);
            const boxesAt = (poses: Record<string, UnitPose>) => {
                const f = partFrames(rig.scene, { ...home, ...rigChannels(rig, poses) });
                return new Map(rig.scene.parts.filter((p) => p.shape).map((p) => [p.id, partBox(p, f(p.id))]));
            };
            // All seated: exactly the robot's own scene.
            const seated = boxesAt({});
            for (const p of scene.parts.filter((x) => x.shape)) assert.ok(close(seated.get(p.id)!, partBox(p, ref(p.id))), `${m.id}: ${p.id} moved while seated`);

            // One unit off its seat (turned and moved): only that unit's parts move, by exactly that pose.
            const mid = steps[Math.floor(steps.length / 2)].componentId;
            const u = rig.units.get(mid)!;
            const pose: UnitPose = { t: [0.3, 0.1, -0.2], q: quarterTurn(SEATED.q, 'z', 1) };
            const moved = boxesAt({ [mid]: pose });
            const nodes = new Set(u.nodeIds);
            const D = new THREE.Matrix4().makeTranslation(u.centre[0] + 0.3, u.centre[1] + 0.1, u.centre[2] - 0.2).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(-u.centre[0], -u.centre[1], -u.centre[2]));
            for (const p of scene.parts.filter((x) => x.shape)) {
                const want = nodes.has(p.nodeId ?? '') ? partBox(p, D.clone().multiply(ref(p.id))) : partBox(p, ref(p.id));
                assert.ok(close(moved.get(p.id)!, want), `${m.id}: ${p.id} is not where the poses put it`);
            }
        });
    }

    it('checks placement from where the part is in 3D and names each mistake', () => {
        const m = ROBOT_MODELS.find((x) => x.id === 'art-6axis-medium')!;
        const cfg = m.defaultConfig;
        const steps = activeSteps(m, cfg);
        const comps = activeComponents(m, cfg);
        const rig = buildAssemblyRig(sceneFor(m, cfg), steps, channelsFor(m, cfg, homeJoints(m), 0));
        const name = (id: string | null) => comps.find((c) => c.id === id)?.name ?? 'the floor';
        const open = steps.map((s) => s.componentId);
        const i = steps.findIndex((s) => s.mountOn !== null && steps.some((o) => o.componentId !== s.componentId && o.mountOn === s.mountOn));
        const s = steps[i];
        const before = new Set(steps.slice(0, i).flatMap((x) => [x.componentId, ...(x.alsoInstalls ?? [])]));
        const openNow = open.slice(i);

        // Seated: at its own point, turned the right way, carrier installed.
        assert.equal(checkDrop(rig, steps, comps, s.componentId, SEATED, before, openNow).kind, 'seated');
        // Staged beside the robot: not at any point.
        assert.equal(checkDrop(rig, steps, comps, s.componentId, stagingPose(rig, s.componentId, m.frontAzimuthDeg), before, openNow).kind, 'not-at-point');
        // Turned a quarter: wrong orientation.
        const turned = checkDrop(rig, steps, comps, s.componentId, { t: [0, 0, 0], q: quarterTurn(SEATED.q, 'x', 1) }, before, openNow);
        assert.equal(turned.kind, 'wrong-orientation');
        assert.match(dropMessage(turned, s, name).title, /Incorrect orientation/);
        // Carrier not installed: missing required component.
        assert.equal(checkDrop(rig, steps, comps, s.componentId, SEATED, new Set(), openNow).kind, 'missing-required');
        // At another component's point.
        const other = steps.slice(i + 1).find((o) => o.componentId !== s.componentId)!;
        const at = rig.units.get(other.componentId)!.centre;
        const u = rig.units.get(s.componentId)!;
        const r = checkDrop(rig, steps, comps, s.componentId, { t: [at[0] - u.centre[0], at[1] - u.centre[1], at[2] - u.centre[2]], q: SEATED.q }, before, openNow);
        assert.ok(r.kind === 'wrong-point' || r.kind === 'incompatible', r.kind);
        assert.ok(snapRadius(rig) > 0);
        assert.ok(Math.hypot(...unitCentreAt(u, SEATED).map((v, k) => v - u.centre[k])) < 1e-9);

        // Connections: each missing kind is named, wrong ones are flagged, a full set passes.
        const st = steps.find((x) => x.connections.some((c) => c.kind === 'electrical') && x.connections.some((c) => c.kind === 'mechanical'))!;
        const none = checkStepConnections(st, []);
        assert.equal(none.ok, false);
        assert.ok(none.messages.some((x) => x.title === 'Missing mechanical connection'));
        assert.ok(none.messages.some((x) => x.title === 'Missing electrical connection'));
        assert.ok(checkStepConnections(st, [...st.connections.map((c) => c.id), st.wrongConnections[0].id]).messages.some((x) => x.title === 'Incorrect connection'));
        assert.equal(checkStepConnections(st, st.connections.map((c) => c.id)).messages[0].title, 'Correct connection');
        assert.equal(missingUnits(steps, before).length, steps.length - i);
    });

    it('completes a guided assembly of every robot through the engine, and the result is the robot', () => {
        for (const m of ROBOT_MODELS) {
            for (const cfg of [m.defaultConfig, ...m.customGroups.flatMap((g) => g.options.map((o) => ({ ...m.defaultConfig, [g.id]: g.multi ? [o.id] : o.id })))]) {
                const steps = activeSteps(m, cfg);
                const comps = activeComponents(m, cfg);
                const rig = buildAssemblyRig(sceneFor(m, cfg), steps, channelsFor(m, cfg, homeJoints(m), 0));
                const fixtures = comps.filter((c) => c.fixture).map((c) => c.id);
                const view: [number, number, number] = [-0.5, -0.4, -0.76];
                steps.forEach((s, i) => {
                    const installed = new Set([...fixtures, ...steps.slice(0, i).flatMap((x) => [x.componentId, ...(x.alsoInstalls ?? [])])]);
                    const open = steps.slice(i).map((x) => x.componentId);
                    const staged = stagingPose(rig, s.componentId, m.frontAzimuthDeg);
                    assert.notEqual(checkDrop(rig, steps, comps, s.componentId, staged, installed, open).kind, 'seated', `${m.id}: ${s.componentId} starts seated`);
                    assert.equal(checkDrop(rig, steps, comps, s.componentId, SEATED, installed, open).kind, 'seated', `${m.id} ${JSON.stringify(cfg)}: ${s.componentId} does not seat at its own point`);
                    assert.equal(checkDrop(rig, steps, comps, s.componentId, SEATED, installed, open, view).kind, 'seated', `${m.id}: ${s.componentId} does not seat seen from the view`);
                    assert.ok(checkStepConnections(s, s.connections.map((c) => c.id)).ok);
                });
                assert.equal(missingUnits(steps, new Set(steps.flatMap((x) => [x.componentId, ...(x.alsoInstalls ?? [])]))).length, 0);
            }
        }
    });

    it('lays loose parts out on a tray beside the robot, clear of it and above the floor', () => {
        for (const m of ROBOT_MODELS) {
            const cfg = m.defaultConfig;
            const steps = activeSteps(m, cfg);
            const rig = buildAssemblyRig(sceneFor(m, cfg), steps, channelsFor(m, cfg, homeJoints(m), 0));
            const tray = trayPoses(rig, steps.map((s) => s.componentId), m.frontAzimuthDeg);
            for (const s of steps) {
                const c = unitCentreAt(rig.units.get(s.componentId)!, tray[s.componentId]);
                const { right } = viewAxes(m.frontAzimuthDeg);
                const reach = Math.max(...[rig.bounds.min[0], rig.bounds.max[0]].flatMap((x) => [rig.bounds.min[2], rig.bounds.max[2]].map((z) => x * right[0] + z * right[2])));
                assert.ok(c[0] * right[0] + c[2] * right[2] > reach, `${m.id}: ${s.componentId} on the tray overlaps the robot`);
                assert.ok(c[1] > 0, `${m.id}: ${s.componentId} is under the floor`);
            }
        }
    });

    it('derives component metadata: attachment points, joints, interfaces and compatibility', () => {
        for (const m of ROBOT_MODELS) {
            const cfg = m.defaultConfig;
            const comps = activeComponents(m, cfg);
            const steps = activeSteps(m, cfg);
            const meta = componentMeta(m, comps, steps);
            for (const s of steps) {
                const x = meta.get(s.componentId)!;
                assert.equal(x.attachesTo?.accepts, s.componentId);
                assert.ok(x.compatibility.length > 0);
                if (s.mountOn) assert.ok(meta.get(s.mountOn)!.attachmentPoints.some((p) => p.accepts === s.componentId), `${m.id}: ${s.mountOn} does not list the point for ${s.componentId}`);
            }
            for (const j of m.joints) for (const c of j.componentIds) if (meta.has(c)) assert.ok(meta.get(c)!.joints.some((k) => k.id === j.id));
        }
    });
});
