import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { getNode, getProductHierarchy } from '../explorer/hierarchy';
import { getAllProducts } from '../explorer/queries';
import { channelsUsed, motionValues, partOffset, validateScene, type SceneModel, type ScenePart } from '../module/scene';
import { SIM_TICK_MS, actAll, runFor, type ProductSimulation } from '../module/simulation';
import { SERVO_MODEL, SERVO_PRACTICE, SERVO_SIM, servoReferenceSequence } from '../sector/models/servo';
import { ARM_MODEL, ARM_SIM, armTcp, measureArmCycle } from '../sector/models/arm';
import { COBOT_MODEL, COBOT_MODEL_KIN, COBOT_SIM, cobotSpeedShare, measureContactPeak } from '../sector/models/cobot';
import { AMR_MODEL, AMR_SIM, fieldRanges } from '../sector/models/amr';
import { SCANNER_MODEL, SCANNER_PRACTICE, SCANNER_SIM, measureStopMargin, minimumDistanceMm } from '../sector/models/scanner';
import { CELL_PROJECT, PLC_MODEL, PLC_SIM } from '../sector/models/plc';

/**
 * These models and simulations now serve the Industry Map 3D factory only; Product Teardowns uses
 * the robot library. The table keeps the checks on what the factory still runs.
 */
const PRODUCT_MODELS: Record<string, { model: SceneModel; simulation: ProductSimulation<unknown>; tourActions: [string, (boolean | number | string)?][] }> = {
    'product-servo-motor': { model: SERVO_MODEL, simulation: SERVO_SIM as ProductSimulation<unknown>, tourActions: [['power', true], ['brake', true], ['enable', true], ['speed', 600], ['start']] },
    'product-robot-arm': { model: ARM_MODEL, simulation: ARM_SIM as ProductSimulation<unknown>, tourActions: [['power', true], ['mode', 'auto'], ['motors', true], ['cycle-start']] },
    'product-cobot': { model: COBOT_MODEL, simulation: COBOT_SIM as ProductSimulation<unknown>, tourActions: [['power', true], ['motors', true], ['run']] },
    'product-amr': { model: AMR_MODEL, simulation: AMR_SIM as ProductSimulation<unknown>, tourActions: [['power', true], ['resume'], ['mission', true]] },
    'product-safety-scanner': { model: SCANNER_MODEL, simulation: SCANNER_SIM as ProductSimulation<unknown>, tourActions: [['power', true], ['reset'], ['machine-run', true], ['object', true], ['walk']] },
    'product-plc-cell': { model: PLC_MODEL, simulation: PLC_SIM as ProductSimulation<unknown>, tourActions: [['power', true], ['cpu-mode', 'run'], ['start']] },
};
import { GENERIC_SIX_AXIS } from '../../system-simulation/engine/robot';
import { forwardKinematics } from '../../system-simulation/engine/kinematics';

type Sim = ProductSimulation<unknown>;
const DEG = Math.PI / 180;

/* A tiny scene-graph evaluator: the same transform order as the 3D view (position, static XYZ rotation, then the motions in order). */
type M = number[][];
const mul = (a: M, b: M): M => a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)));
const T = (x: number, y: number, z: number): M => [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z], [0, 0, 0, 1]];
const Rx = (a: number): M => [[1, 0, 0, 0], [0, Math.cos(a), -Math.sin(a), 0], [0, Math.sin(a), Math.cos(a), 0], [0, 0, 0, 1]];
const Ry = (a: number): M => [[Math.cos(a), 0, Math.sin(a), 0], [0, 1, 0, 0], [-Math.sin(a), 0, Math.cos(a), 0], [0, 0, 0, 1]];
const Rz = (a: number): M => [[Math.cos(a), -Math.sin(a), 0, 0], [Math.sin(a), Math.cos(a), 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
function local(p: ScenePart, channels: Record<string, number>): M {
    const [x, y, z] = partOffset(p, 0);
    const [a, b, c] = (p.rotation ?? [0, 0, 0]).map((d) => d * DEG);
    let m = mul(mul(mul(T(x, y, z), Rx(a)), Ry(b)), Rz(c));
    const values = motionValues(p, channels);
    (p.motions ?? []).forEach((mo, i) => {
        const v = values[i];
        if (mo.kind === 'rotate') m = mul(m, mo.axis === 'x' ? Rx(v) : mo.axis === 'y' ? Ry(v) : Rz(v));
        else m = mul(m, T(mo.axis === 'x' ? v : 0, mo.axis === 'y' ? v : 0, mo.axis === 'z' ? v : 0));
    });
    return m;
}
function worldOrigin(model: SceneModel, id: string, channels: Record<string, number>): number[] {
    const chain: ScenePart[] = [];
    for (let p = model.parts.find((x) => x.id === id); p; p = model.parts.find((x) => x.id === p!.parentId)) chain.unshift(p);
    const m = chain.reduce((acc, p) => mul(acc, local(p, channels)), T(0, 0, 0));
    return [m[0][3], m[1][3], m[2][3]];
}
/** A drawn part with no hierarchy node must say it is practice equipment, or sit inside practice equipment. */
function practiceOrInside(model: SceneModel, part: ScenePart): boolean {
    for (let p: ScenePart | undefined = part; p; p = model.parts.find((x) => x.id === p!.parentId)) if (/practice/i.test(`${p.label} ${p.role}`)) return true;
    return false;
}
const close = (a: number[], b: number[], tol = 1e-6) => a.every((v, k) => Math.abs(v - b[k]) < tol);

describe('Product Teardowns: 3D models and operating simulations', () => {
    it('1. all six products have a valid platform model and a simulation that supplies every channel', () => {
        const products = getAllProducts();
        assert.equal(products.length, 6);
        for (const p of products) {
            const entry = PRODUCT_MODELS[p.id];
            assert.ok(entry, `${p.id} has a model`);
            assert.deepEqual(validateScene(entry.model), [], p.id);
            const sim = entry.simulation as Sim;
            const supplied = Object.keys(sim.channels(sim.initial()));
            for (const c of channelsUsed(entry.model)) assert.ok(supplied.includes(c), `${p.id}: channel ${c} is supplied`);
        }
    });

    it('2. every part points at a real hierarchy node or is marked as practice equipment', () => {
        for (const p of getAllProducts()) {
            const { model } = PRODUCT_MODELS[p.id];
            const ids = new Set(getProductHierarchy(p.id).map((n) => n.nodeId));
            for (const part of model.parts) {
                if (part.nodeId === null) assert.ok(!part.shape || practiceOrInside(model, part), `${p.id}: ${part.id} without a node is practice equipment or a grouping frame`);
                else assert.ok(ids.has(part.nodeId) && getNode(p.id, part.nodeId), `${p.id}: ${part.id} -> ${part.nodeId}`);
            }
            // Every component of the product is drawn by at least one part.
            for (const n of getProductHierarchy(p.id).filter((x) => x.entityType === 'component')) assert.ok(model.parts.some((part) => part.nodeId === n.nodeId || (part.nodeId ?? '').startsWith(`${n.nodeId}::`)), `${p.id}: ${n.entityId} is drawn`);
        }
    });

    it('3. simulations are deterministic and every control id is accepted', () => {
        for (const p of getAllProducts()) {
            const { simulation, tourActions } = PRODUCT_MODELS[p.id];
            const sim = simulation as Sim;
            const run = () => runFor(sim, actAll(sim, sim.initial(), tourActions), 3000);
            assert.deepEqual(run(), run(), `${p.id} is deterministic`);
            const s = run();
            for (const c of sim.controls(s)) {
                const v = c.kind === 'toggle' ? !c.value : c.kind === 'slider' ? c.min : c.kind === 'choice' ? c.options![0].id : undefined;
                assert.doesNotThrow(() => runFor(sim, sim.act(s, c.id, v), 200), `${p.id}: ${c.id}`);
            }
            assert.ok(sim.readouts(s).length >= 5 && sim.events(s).length > 0, `${p.id}: readouts and events come from the state`);
            assert.match(sim.disclaimer, /Practice simulation/);
        }
    });

    it('4. fault scenarios name real parts, change the symptoms and are repaired', () => {
        for (const p of getAllProducts()) {
            const { model, simulation, tourActions } = PRODUCT_MODELS[p.id];
            const sim = simulation as Sim;
            const ids = new Set(model.parts.map((x) => x.id));
            assert.ok(sim.faults.length >= 2, p.id);
            const healthy = runFor(sim, actAll(sim, sim.initial(), tourActions), 8000);
            for (const f of sim.faults) {
                for (const c of f.causePartIds) assert.ok(ids.has(c), `${p.id} ${f.id}: cause part ${c}`);
                assert.ok(f.diagnosis.length >= 2 && f.remedy.length > 10);
                if (f.evidence === 'Verified') assert.ok(f.source && /Sector Research §/.test(f.source), `${f.id} cites research`);
                const faulty = runFor(sim, actAll(sim, sim.injectFault(sim.initial(), f.id), tourActions), 8000);
                assert.equal(sim.activeFault(faulty), f.id);
                assert.notDeepEqual(JSON.stringify(sim.readouts(faulty)), JSON.stringify(sim.readouts(healthy)), `${p.id} ${f.id} changes what the learner sees`);
                assert.equal(sim.activeFault(sim.injectFault(faulty, null)), null);
            }
            for (const key of Object.keys(sim.partStatus(healthy))) assert.ok(ids.has(key), `${p.id}: status for ${key}`);
        }
    });

    it('5. servo: rotor, shaft and encoder share one angle; the brake holds; encoder loss trips', () => {
        const seq = servoReferenceSequence();
        const running = seq.find((x) => x.step === 'start and run 2 s')!.state;
        assert.ok(running.speedRpm > SERVO_PRACTICE.defaultRpm * 0.95, 'reaches the commanded speed');
        const ch = SERVO_SIM.channels(running);
        assert.equal(ch.shaftAngle, running.angle);
        assert.equal(running.encoderAngle, running.angle, 'the encoder follows the shaft');
        assert.ok(Math.abs(seq.at(-1)!.state.speedRpm) < 1, 'stop brings it to standstill');
        let held = actAll(SERVO_SIM, SERVO_SIM.initial(), [['power', true], ['enable', true], ['start']]);
        held = runFor(SERVO_SIM, held, 1000);
        assert.equal(held.speedRpm, 0, 'the engaged brake holds the shaft');
        held = runFor(SERVO_SIM, held, 1000);
        assert.match(held.trip ?? '', /overload/);
        let lost = SERVO_SIM.injectFault(actAll(SERVO_SIM, SERVO_SIM.initial(), [['power', true], ['brake', true], ['enable', true]]), 'encoder-loss');
        assert.equal(lost.enabled, true);
        lost = runFor(SERVO_SIM, SERVO_SIM.act(SERVO_SIM.act(lost, 'enable', false), 'enable', true), 100);
        assert.equal(lost.enabled, false, 'enable is refused without an encoder signal');
    });

    it('6. robot arm: the 3D chain matches forward kinematics, and joint limits are respected', () => {
        let s = actAll(ARM_SIM, ARM_SIM.initial(), [['power', true], ['enabling', true], ['motors', true], ['j1', 40], ['j2', 90], ['j3', 10], ['j5', -30], ['j6', 200]]);
        s = runFor(ARM_SIM, s, 15000);
        const ch = ARM_SIM.channels(s);
        const fk = forwardKinematics(GENERIC_SIX_AXIS, s.q).position;
        const flange = worldOrigin(ARM_MODEL, 'f6', ch);
        assert.ok(close(flange, [fk[0], fk[2], -fk[1]]), `flange ${flange} vs FK ${fk}`);
        assert.ok(close(armTcp(s.q).map((v) => v / 1000), fk));
        assert.ok(Math.abs(s.q[5] - GENERIC_SIX_AXIS.joints[5].max) < 1e-9, 'J6 clamped to its limit');
        assert.ok(Math.abs(s.q[0] - 40 * DEG) < 1e-9);
        // Motors off: the brakes hold the joints.
        const held = runFor(ARM_SIM, ARM_SIM.act(ARM_SIM.act(s, 'motors', false), 'j1', 0), 2000);
        assert.deepEqual(held.q, s.q);
        // The gate opened in automatic stops the robot.
        let auto = runFor(ARM_SIM, actAll(ARM_SIM, ARM_SIM.initial(), [['power', true], ['mode', 'auto'], ['motors', true], ['cycle-start']]), 1000);
        auto = ARM_SIM.act(auto, 'gate', true);
        assert.equal(auto.motors, false);
        assert.ok(measureArmCycle(100) < measureArmCycle(50), 'a higher override gives a shorter cycle');
    });

    it('7. cobot: the 3D chain matches its kinematics; PFL, SSM and freedrive behave as described', () => {
        const s = runFor(COBOT_SIM, actAll(COBOT_SIM, COBOT_SIM.initial(), [['power', true], ['motors', true], ['freedrive', true], ['j2', -70], ['j4', -60]]), 4000);
        const fk = forwardKinematics(COBOT_MODEL_KIN, s.q).position;
        assert.ok(close(worldOrigin(COBOT_MODEL, 'f6', COBOT_SIM.channels(s)), [fk[0], fk[2], -fk[1]]));
        const peaks = [20, 60, 100].map(measureContactPeak);
        assert.ok(peaks[0] < peaks[1] && peaks[1] < peaks[2], `peak force grows with speed: ${peaks}`);
        assert.ok(peaks.every((p) => p >= COBOT_SIM.initial().forceLimit), 'the stop happens at the limit');
        const near = COBOT_SIM.act(COBOT_SIM.initial(), 'person', 1.2);
        const close2 = COBOT_SIM.act(COBOT_SIM.initial(), 'person', 0.6);
        assert.ok(cobotSpeedShare(near) < cobotSpeedShare(COBOT_SIM.initial()) && cobotSpeedShare(close2) === 0);
        const stopped = runFor(COBOT_SIM, actAll(COBOT_SIM, COBOT_SIM.initial(), [['power', true], ['motors', true], ['person', 0.6], ['run']]), 3000);
        assert.equal(stopped.motors, true, 'the monitored stop keeps the motors on');
        assert.deepEqual(stopped.q, COBOT_MODEL_KIN.home, 'and the arm stands still');
        assert.match(COBOT_SIM.disclaimer, /does not perform a risk assessment, validate a safety function or certify collaborative operation/);
    });

    it('8. AMR: wheels follow the drive kinematics, fields grow with speed, a blocked path makes it wait', () => {
        let s = runFor(AMR_SIM, actAll(AMR_SIM, AMR_SIM.initial(), [['power', true], ['resume'], ['mode', 'manual'], ['manual-v', 0.4]]), 2000);
        assert.ok(Math.abs(s.pose.x - (-2.5 + 0.4 * 2)) < 0.03 && Math.abs(s.wheelL - s.wheelR) < 1e-9, 'straight line, equal wheel turns');
        assert.ok(fieldRanges(1).protective > fieldRanges(0.2).protective);
        s = runFor(AMR_SIM, actAll(AMR_SIM, AMR_SIM.initial(), [['power', true], ['resume'], ['mission', true], ['pallet', true]]), 15000);
        assert.ok(s.blockedMs > 0 && s.v === 0, 'waits in front of the pallet');
        assert.match(AMR_SIM.disclaimer, /no SLAM, no path replanning and no obstacle avoidance/);
        const start = actAll(AMR_SIM, AMR_SIM.initial(), [['power', true]]);
        assert.ok(start.protective, 'power-on starts in a protective stop');
    });

    it('9. safety scanner: OSSDs drop within the response time, the interlock holds, and discrepancy locks out', () => {
        let s = runFor(SCANNER_SIM, actAll(SCANNER_SIM, SCANNER_SIM.initial(), [['power', true], ['reset'], ['machine-run', true]]), 1000);
        assert.ok(s.ossd1 && s.ossd2);
        s = actAll(SCANNER_SIM, s, [['object', true], ['distance', 1]]);
        const before = runFor(SCANNER_SIM, s, SCANNER_PRACTICE.responseMs - SIM_TICK_MS);
        assert.ok(before.ossd1, 'not before the response time');
        s = runFor(SCANNER_SIM, s, SCANNER_PRACTICE.responseMs + SIM_TICK_MS);
        assert.ok(!s.ossd1 && !s.ossd2);
        s = runFor(SCANNER_SIM, SCANNER_SIM.act(s, 'distance', 4), 500);
        assert.ok(!s.ossd1 && s.restartRequired, 'restart interlock keeps them off');
        assert.ok(minimumDistanceMm('fast') > minimumDistanceMm('slow'));
        assert.ok(measureStopMargin('fast', true) < measureStopMargin('fast', false), 'a short field lets the person get closer');
        assert.match(SCANNER_SIM.disclaimer, /not a safety validation tool/);
    });

    it('10. PLC cell: runs the Control Logic Lab program, so the jam alarm follows its 3 s timer', () => {
        assert.equal(CELL_PROJECT.id, 'conveyor-belt');
        let s = runFor(PLC_SIM, actAll(PLC_SIM, PLC_SIM.initial(), [['power', true], ['cpu-mode', 'run'], ['feed', false], ['start']]), 1000);
        assert.equal(s.plc.outputs.ConveyorMotor, true);
        s = runFor(PLC_SIM, PLC_SIM.injectFault(s, 'sensor-stuck'), 2900);
        assert.equal(s.plc.outputs.JamAlarm, false, 'not before 3 s');
        s = runFor(PLC_SIM, s, 300);
        assert.equal(s.plc.outputs.JamAlarm, true);
        assert.equal(s.plc.outputs.ConveyorMotor, false);
        const stop = runFor(PLC_SIM, PLC_SIM.act(PLC_SIM.act(runFor(PLC_SIM, actAll(PLC_SIM, PLC_SIM.initial(), [['power', true], ['cpu-mode', 'run'], ['start']]), 500), 'force-motor', 'on'), 'stop'), 1000);
        assert.equal(PLC_SIM.channels(stop).cpuMaint, 1, 'MAINT lit while forced');
        assert.equal(PLC_SIM.channels(stop).motorRunning > 0, true, 'a forced output ignores Stop');
    });
});
