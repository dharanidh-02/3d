import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { channelsUsed, validateScene } from '../../product-teardowns/module/scene';
import { SIM_TICK_MS } from '../../product-teardowns/module/simulation';
import { fieldInputs } from '../../product-teardowns/sector/models/plc';
import { getRobotCellLifecycle, getSceneNodes } from '../index';
import { FACTORY_NODES, FACTORY_SCENE, LINKED_NODES } from '../factory3d/scene';
import { F, PRODUCT_ROOTS, SCENE_GRAPH_TO_FACTORY } from '../factory3d/nodes';
import { ARM_PICK_POINT, PLC_MOUNT, ZONE_RECTS, insideRect } from '../factory3d/layout';
import { NODE_BY_ID, ROOT_ID, ancestorsOf, drawnParts, isDrawn, nodeCentre, searchNodes, subtreeIds } from '../factory3d/hierarchy';
import { FACTORY_PRACTICE, actFactory, activeAlarms, factoryChannels, initialFactory, runFactory, stepFactory } from '../factory3d/simulation';
import { buildScreen } from '../factory3d/screens';
import { DISCONNECTIONS, FACTORY_LINKS, FACTORY_TESTS, INTERACTION_CODES, availability, faultsFor, injectFault, replaceableFaults } from '../factory3d/interactions';

const started = (ms: number) => runFactory(actFactory(initialFactory(), 'fac', 'start-all'), ms);

describe('Industry Map: 3D digital factory', () => {
    it('1. the factory scene is valid and every channel it reads is supplied by the simulation', () => {
        assert.deepEqual(validateScene(FACTORY_SCENE), []);
        const ch = factoryChannels(initialFactory());
        const missing = channelsUsed(FACTORY_SCENE).filter((c) => !(c in ch));
        assert.deepEqual(missing, []);
        assert.ok(FACTORY_SCENE.parts.filter((p) => p.shape).length > 700, 'a full factory, not a sketch');
        assert.match(FACTORY_SCENE.provenance, /not manufacturer CAD/);
        assert.match(FACTORY_SCENE.provenance, /not a digital twin/);
    });

    it('2. the hierarchy is one tree, every part belongs to a node, and the four zones sit under the factory', () => {
        const ids = new Set(FACTORY_NODES.map((n) => n.id));
        assert.equal(ids.size, FACTORY_NODES.length, 'no duplicate node ids');
        for (const n of FACTORY_NODES) if (n.parentId) assert.ok(ids.has(n.parentId), `${n.id}: parent ${n.parentId}`);
        for (const p of FACTORY_SCENE.parts) if (p.nodeId) assert.ok(ids.has(p.nodeId), `part ${p.id}: node ${p.nodeId}`);
        assert.equal(subtreeIds(ROOT_ID).length, FACTORY_NODES.length, 'every node is reachable from the factory');
        const zones = FACTORY_NODES.filter((n) => n.kind === 'zone').map((n) => n.id).sort();
        assert.deepEqual(zones, Object.keys(ZONE_RECTS).sort());
        for (const z of zones) assert.equal(NODE_BY_ID.get(z)!.parentId, ROOT_ID);
        // The four named engineering bay areas (§7).
        assert.deepEqual(
            FACTORY_NODES.filter((n) => n.kind === 'area' && n.parentId === F.engineering)
                .map((n) => n.id)
                .sort(),
            ['area-cabinet-room', 'area-test-cell', 'area-workbench', 'area-workstations'],
        );
    });

    it('3. nodes never claim geometry they do not have', () => {
        for (const n of FACTORY_NODES) {
            if (n.geometry === 'none') assert.equal(drawnParts(n.id).filter((p) => FACTORY_SCENE.parts.find((x) => x.id === p)?.nodeId === n.id).length, 0, `${n.id} says not drawn but has parts`);
            if (n.kind === 'component' && n.geometry !== 'none' && !n.productNodeId) assert.ok(isDrawn(n.id), `${n.id} claims geometry but nothing is drawn`);
        }
    });

    it('4. the research scene graph maps onto drawn 3D items, with location and parent', () => {
        for (const sg of getSceneNodes()) {
            const fid = SCENE_GRAPH_TO_FACTORY[sg.id];
            if (!fid) continue;
            const n = NODE_BY_ID.get(fid);
            assert.ok(n, `${sg.id} -> ${fid}`);
            assert.ok(isDrawn(fid), `${fid} is drawn`);
        }
        // Factory > Production line > Robot cell > Robot arm > Joint 2 > its four parts.
        assert.deepEqual(ancestorsOf(F.j2Brake).map((a) => a.id), [ROOT_ID, F.line, F.robotCell, 'arm:M1', F.joint2]);
        for (const id of [F.j2Motor, F.j2Gear, F.j2Encoder, F.j2Brake]) assert.equal(NODE_BY_ID.get(id)!.parentId, F.joint2);
        // Selecting the arm's part type also lights the J2 instance.
        assert.ok(Object.values(LINKED_NODES).flat().includes(F.j2Motor));
        assert.equal(PRODUCT_ROOTS.length, 7);
    });

    it('5. every item is placed inside its zone', () => {
        const ch = factoryChannels(initialFactory());
        for (const n of FACTORY_NODES) {
            if (!n.zoneId || n.id === 'fac-logistics-paths') continue; // the flow paths cross into the line on purpose
            const c = nodeCentre(n.id, ch);
            if (!c) continue;
            assert.ok(insideRect(ZONE_RECTS[n.zoneId], c[0], c[2]), `${n.id} at ${c.map((v) => v.toFixed(1))} outside ${n.zoneId}`);
        }
    });

    it('6. the conveyor exit is under the gripper at the pick pose (layout from kinematics)', () => {
        assert.ok(Math.abs(PLC_MOUNT.position[2] - ARM_PICK_POINT[2]) < 1e-9);
        assert.ok(ARM_PICK_POINT[1] > 0.75 && ARM_PICK_POINT[1] < 0.95, 'pick height is at conveyor height');
    });

    it('7. the robot and conveyor handshake runs without jams or empty picks', () => {
        const s = started(120000);
        assert.ok(s.picked >= 5, `picked ${s.picked}`);
        assert.equal(s.emptyPicks, 0);
        assert.equal(s.plc.plc.outputs.JamAlarm, false);
        assert.ok(s.placed === s.picked || s.placed === s.picked - 1);
        assert.ok(s.images >= s.picked, 'every part was imaged before the pick');
        assert.deepEqual(activeAlarms(s), []);
        // Disconnecting the handshake lets the robot pick an empty exit.
        const loose = runFactory(DISCONNECTIONS.find((d) => d.id === 'handshake')!.disconnect(started(5000)), 60000);
        assert.ok(loose.emptyPicks > 0, 'without the handshake the robot picks before the part arrives');
    });

    it('8. the simulation is deterministic and moves in fixed ticks', () => {
        const a = started(30000);
        const b = started(30000);
        assert.deepEqual(factoryChannels(a), factoryChannels(b));
        assert.equal(stepFactory(initialFactory()).t, SIM_TICK_MS);
    });

    it('9. the light curtain and the gate stop the robot; the cabinet door is interlocked', () => {
        const s = started(20000);
        assert.ok(s.arm.running);
        const broken = runFactory(actFactory(s, 'fac', 'curtain', true), 1000);
        assert.equal(broken.arm.motors, false);
        assert.ok(activeAlarms(broken).some((a) => a.source === 'Robot cell'));
        const live = actFactory(initialFactory(), 'fac', 'main-switch', true);
        assert.equal(actFactory(live, 'fac', 'cabinet-door', true).cabinet.doorOpen, false);
    });

    it('10. the AGV stops before an obstacle and the bench gear turns at its ratio', () => {
        let s = actFactory(actFactory(initialFactory(), 'fac', 'agv-run', true), 'fac', 'agv-obstacle', true);
        s = runFactory(s, 60000);
        assert.ok(s.agv.blocked);
        assert.ok(FACTORY_PRACTICE.agvObstacleAt - s.agv.s >= FACTORY_PRACTICE.agvStopDistance - 0.05);
        const g = runFactory(actFactory(initialFactory(), 'fac', 'bench-turn', true), 2000);
        const ch = factoryChannels(g);
        assert.ok(Math.abs(ch['fac.benchIn'] / ch['fac.benchOut'] + FACTORY_PRACTICE.benchRatio) < 1e-6);
    });

    it('11. every factory test runs on a copy and passes against the initial factory', () => {
        const live = initialFactory();
        const before = JSON.stringify(live);
        for (const t of FACTORY_TESTS) {
            const r = t.run(live);
            assert.ok(r.checks.length > 0);
            for (const c of r.checks) assert.ok(c.pass, `${t.id}: ${c.label} expected ${c.expected}, observed ${c.observed}`);
            for (const id of t.nodeIds) assert.ok(NODE_BY_ID.has(id), `${t.id}: node ${id}`);
        }
        assert.equal(JSON.stringify(live), before, 'tests never change the live factory');
    });

    it('12. every interaction is either enabled or carries a reason; links point at real items', () => {
        const s = started(5000);
        for (const n of FACTORY_NODES) {
            const a = availability(n, s);
            assert.deepEqual(Object.keys(a).sort(), [...INTERACTION_CODES].sort());
            assert.equal(a.In.enabled, true, 'inspect is always possible');
            for (const c of INTERACTION_CODES) assert.ok(a[c].note.length > 10, `${n.id} ${c}: no explanation`);
            if (n.geometry === 'none' && !isDrawn(n.id)) assert.equal(a.V.enabled, false, `${n.id} is not drawn, so it cannot be viewed`);
        }
        for (const l of FACTORY_LINKS) assert.ok(NODE_BY_ID.has(l.from) && NODE_BY_ID.has(l.to), l.id);
    });

    it('13. troubleshoot and replace: a fault is repaired only where its cause is', () => {
        const arm = NODE_BY_ID.get('arm:M1')!;
        const faults = faultsFor(arm);
        assert.ok(faults.length > 0);
        const f = faults[0];
        const s = injectFault(started(5000), f.target, f.id);
        assert.ok(replaceableFaults(arm, s).some((x) => x.id === f.id), 'the machine itself can replace it');
        assert.equal(replaceableFaults(NODE_BY_ID.get(F.agv)!, s).length, 0, 'a different machine cannot');
        const curtain = injectFault(s, 'fac', 'curtain-misaligned');
        assert.ok(replaceableFaults(NODE_BY_ID.get(F.lightCurtain)!, curtain).some((x) => x.id === 'curtain-misaligned'));
    });

    it('14. screens show only simulated values and label practice numbers', () => {
        const s = started(60000);
        const ids = FACTORY_NODES.filter((n) => n.screenId).map((n) => n.screenId!);
        assert.ok(ids.length >= 14);
        for (const id of new Set(ids)) {
            const v = buildScreen(id, s);
            assert.ok(v.sections.length > 0, id);
            assert.ok(v.practice || /Control Logic Lab/.test(v.note), `${id}: practice label or source`);
            for (const sec of v.sections) for (const r of sec.rows) if (r.nodeId) assert.ok(NODE_BY_ID.has(r.nodeId), `${id}: ${r.nodeId}`);
        }
        const mes = buildScreen('mes', s);
        assert.ok(mes.sections.flatMap((x) => x.rows).some((r) => r.label === 'Completed' && r.value === String(Math.min(FACTORY_PRACTICE.orderQty, s.placed))));
        assert.ok(mes.sections.flatMap((x) => x.rows).some((r) => /Not modelled/.test(r.value)), 'quality grading is not invented');
        const plc = buildScreen('plc-monitor', s);
        assert.ok(plc.sections.some((x) => x.rows.some((r) => r.label === 'PartAtExit' && r.value === (fieldInputs(s.plc).PartAtExit ? '1' : '0'))));
    });

    it('15. search finds equipment, parts and screens', () => {
        assert.equal(searchNodes('light curtain')[0].id, F.lightCurtain);
        assert.ok(searchNodes('MES').some((n) => n.id === F.scrMes));
        assert.ok(searchNodes('encoder').length > 2);
        assert.deepEqual(searchNodes('x'), []);
    });

    it('16. every cell lifecycle stage points at existing 3D items', () => {
        for (const s of getRobotCellLifecycle()) for (const id of s.factoryNodeIds ?? []) assert.ok(NODE_BY_ID.has(id), `${s.id}: ${id}`);
    });
});
