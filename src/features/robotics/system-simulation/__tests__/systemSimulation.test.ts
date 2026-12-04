import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { getModuleModes } from '../../ui/modes';
import { demoTutorReply, getSuggestedQuestions } from '../../ui/tutor';
import {
    ANGLE_NEAR,
    ANGLE_SINGULAR,
    CONCEPT_NOTES,
    DEFAULT_SERVO,
    GENERIC_SIX_AXIS as M,
    IK_TOLERANCE,
    POSE_PRESETS,
    SERVO_LIMITS,
    SPEED_MAX,
    SPEED_MIN,
    analyseSingularity,
    axisX,
    axisY,
    axisZ,
    bode,
    bodeCharacteristics,
    checkReachability,
    clampToLimits,
    closedLoopPolynomials,
    createSimulation,
    cross,
    determinant,
    dhTransform,
    distance,
    dot,
    forwardKinematics,
    getRobotModel,
    isStable,
    jacobian,
    multiply,
    norm,
    openLoopResponse,
    origin,
    quaternionFromYTo,
    rollPitchYaw,
    sampleWorkspace,
    simulateStep,
    simulationReducer,
    solveInverseKinematics,
    solveLinear,
    stepMetrics,
    toDeg,
    toRad,
    validServo,
    withinLimits,
    type ServoParameters,
    type SimulationState,
    type Vec3,
} from '../index';

const ROOT = process.cwd();
const read = (...p: string[]) => readFileSync(join(ROOT, 'src', 'features', 'robotics', 'system-simulation', ...p), 'utf8');
const [D1, A2, D4, D6] = [0.4, 0.45, 0.42, 0.1];
const close = (a: number, b: number, tol = 1e-9, message?: string) => assert.ok(Math.abs(a - b) <= tol, `${message ?? ''} expected ${b}, got ${a}`);
const closeVec = (a: Vec3, b: Vec3, tol = 1e-9, message?: string) => a.forEach((v, i) => close(v, b[i], tol, message));
const deg = (...v: number[]) => v.map(toRad);

/** A fixed, repeatable set of joint configurations inside the limits. */
const CONFIGS: number[][] = [];
for (let k = 0; k < 40; k++) CONFIGS.push(M.joints.map((j, i) => j.min + (j.max - j.min) * (((k * (i + 3) * 37 + i * 11) % 97) / 96)));

const run = (state: SimulationState, seconds: number, step = 0.02): SimulationState => {
    let s = state;
    for (let t = 0; t < seconds && s.status === 'playing'; t += step) s = simulationReducer(s, { type: 'tick', seconds: step });
    return s;
};

describe('Task 9 System Simulation Lab: Phase 1 kinematics', () => {
    it('1. loads the robot configuration', () => {
        assert.equal(getRobotModel(), M);
        assert.equal(getRobotModel('nope'), undefined);
        assert.equal(M.practiceSimulation, true, 'a generic model: its numbers are Practice simulation values');
        assert.equal(M.links.length, 6);
        assert.deepEqual(M.joints.map((j) => j.id), ['j1', 'j2', 'j3', 'j4', 'j5', 'j6']);
        assert.deepEqual(M.joints.map((j) => j.name), ['J1 Base', 'J2 Shoulder', 'J3 Elbow', 'J4 Wrist roll', 'J5 Wrist bend', 'J6 Flange roll']);
        for (const j of M.joints) assert.ok(j.min < j.max && j.role.length > 5);
        assert.ok(withinLimits(M, M.home));
        assert.deepEqual(POSE_PRESETS.map((p) => p.id), ['home', 'reach-forward', 'wrist-singular', 'elbow-singular', 'shoulder-singular']);
        for (const p of POSE_PRESETS) assert.ok(withinLimits(M, p.joints), p.id);
        assert.deepEqual([M.links[0].d, M.links[1].a, M.links[3].d, M.links[5].d], [D1, A2, D4, D6]);
    });

    it('2-3. joint updates respect the joint limits', () => {
        let s = createSimulation();
        assert.deepEqual(s.joints, M.home);
        s = simulationReducer(s, { type: 'set-joint', index: 1, value: toRad(100) });
        close(s.joints[1], toRad(100));
        assert.deepEqual(s.joints.filter((_, i) => i !== 1), M.home.filter((_, i) => i !== 1), 'only that joint changes');
        s = simulationReducer(s, { type: 'set-joint', index: 1, value: toRad(999) });
        close(s.joints[1], M.joints[1].max, 0, 'clamped at the upper limit');
        s = simulationReducer(s, { type: 'set-joint', index: 1, value: toRad(-999) });
        close(s.joints[1], M.joints[1].min, 0, 'clamped at the lower limit');
        assert.equal(simulationReducer(s, { type: 'set-joint', index: 9, value: 0 }), s, 'unknown joint ignored');
        assert.equal(simulationReducer(s, { type: 'set-joint', index: 0, value: NaN }), s, 'invalid value ignored');
        s = simulationReducer(s, { type: 'reset-joint', index: 1 });
        close(s.joints[1], M.home[1]);

        assert.equal(withinLimits(M, deg(0, 0, 0, 0, 0, 0)), true);
        assert.equal(withinLimits(M, deg(0, 151, 0, 0, 0, 0)), false);
        assert.equal(withinLimits(M, deg(0, 0, 0)), false, 'wrong number of joints');
        assert.equal(withinLimits(M, [0, 0, 0, 0, NaN, 0]), false);
        assert.deepEqual(clampToLimits(M, deg(999, -999, 0, 0, 0, 0)).slice(0, 2), [M.joints[0].max, M.joints[1].min]);
        for (const q of CONFIGS) assert.ok(withinLimits(M, q));
    });

    it('4-5. forward kinematics matches the closed-form solution and preserves link lengths', () => {
        // Zero pose, worked by hand: upper arm along X, forearm and tool pointing down.
        closeVec(forwardKinematics(M, [0, 0, 0, 0, 0, 0]).position, [A2, 0, D1 - D4 - D6]);
        // Shoulder at 90°: upper arm straight up, forearm and tool along +X.
        closeVec(forwardKinematics(M, deg(0, 90, 0, 0, 0, 0)).position, [D4 + D6, 0, D1 + A2]);
        // Base at 90° turns the zero pose onto +Y.
        closeVec(forwardKinematics(M, deg(90, 0, 0, 0, 0, 0)).position, [0, A2, D1 - D4 - D6]);

        for (const q of CONFIGS) {
            const fk = forwardKinematics(M, q);
            const [c1, s1, c2, s2, s23, c23] = [Math.cos(q[0]), Math.sin(q[0]), Math.cos(q[1]), Math.sin(q[1]), Math.sin(q[1] + q[2]), Math.cos(q[1] + q[2])];
            const radial = A2 * c2 + D4 * s23;
            // Textbook wrist-centre position of the anthropomorphic arm.
            closeVec(fk.wristCentre, [c1 * radial, s1 * radial, D1 + A2 * s2 - D4 * c23], 1e-12, 'wrist centre');
            const o = fk.frames.map(origin);
            assert.equal(fk.frames.length, 7);
            closeVec(o[1], [0, 0, D1], 1e-12, 'shoulder');
            close(distance(o[1], o[2]), A2, 1e-12, 'upper arm length');
            close(distance(o[2], o[4]), D4, 1e-12, 'forearm length');
            close(distance(o[4], o[6]), D6, 1e-12, 'tool length');
            closeVec(fk.position, o[6], 0);
        }
        // A single DH transformation, by hand: a = 1, alpha = 90°, d = 2, theta = 90°.
        const t = dhTransform(1, Math.PI / 2, 2, Math.PI / 2);
        closeVec(origin(t), [0, 1, 2], 1e-12);
        closeVec(axisZ(t), [1, 0, 0], 1e-12);
    });

    it('6. the tool orientation is a proper rotation and responds to the wrist as expected', () => {
        for (const q of CONFIGS) {
            const tool = forwardKinematics(M, q).frames[6];
            const [x, y, z] = [axisX(tool), axisY(tool), axisZ(tool)];
            for (const a of [x, y, z]) close(norm(a), 1, 1e-12, 'unit axis');
            close(dot(x, y), 0, 1e-12);
            close(dot(y, z), 0, 1e-12);
            closeVec(cross(x, y), z, 1e-12, 'right-handed');
            // Roll, pitch, yaw rebuild the same rotation matrix.
            const { roll, pitch, yaw } = rollPitchYaw(tool);
            const [cr, sr, cp, sp, cy, sy] = [Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)];
            closeVec(x, [cy * cp, sy * cp, -sp], 1e-9, 'x axis from rpy');
            closeVec(z, [cy * sp * cr + sy * sr, sy * sp * cr - cy * sr, cp * cr], 1e-9, 'z axis from rpy');
        }
        // At the zero pose the tool points straight down.
        closeVec(axisZ(forwardKinematics(M, [0, 0, 0, 0, 0, 0]).frames[6]), [0, 0, -1], 1e-12);
        // Turning the flange joint changes the orientation but not the position.
        const a = forwardKinematics(M, M.home);
        const b = forwardKinematics(M, M.home.map((v, i) => (i === 5 ? v + 0.5 : v)));
        closeVec(a.position, b.position, 1e-12);
        assert.ok(Math.abs(a.orientation.roll - b.orientation.roll) + Math.abs(a.orientation.yaw - b.orientation.yaw) > 0.1);
        // Turning the base by an angle turns the yaw by the same angle.
        const c = forwardKinematics(M, M.home.map((v, i) => (i === 0 ? v + 0.3 : v)));
        const turned = c.orientation.yaw - a.orientation.yaw;
        close(Math.atan2(Math.sin(turned), Math.cos(turned)), 0.3, 1e-9, 'yaw change (angles compared on the circle)');
        close(c.orientation.pitch, a.orientation.pitch, 1e-9);
        // Drawing helper: the quaternion turns +Y onto the wanted direction.
        const [qx, qy, qz, qw] = quaternionFromYTo([1, 0, 0]);
        close(qx * qx + qy * qy + qz * qz + qw * qw, 1, 1e-12);
        closeVec([2 * (qx * qy - qw * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qw * qx)], [1, 0, 0], 1e-12);
    });

    it('7. inverse kinematics finds valid solutions and never returns an invalid one', () => {
        let solved = 0;
        for (const q of CONFIGS.slice(0, 20)) {
            const target = forwardKinematics(M, q).position;
            const result = checkReachability(M, target, M.home);
            assert.equal(result.reachable, true, `target ${target.map((v) => v.toFixed(3))}`);
            assert.ok(withinLimits(M, result.joints), 'the solution is inside the joint limits');
            assert.ok(distance(forwardKinematics(M, result.joints).position, target) < IK_TOLERANCE, 'the solution really reaches the target');
            assert.ok(result.error < IK_TOLERANCE);
            solved++;
        }
        assert.equal(solved, 20);
        const target: Vec3 = [0.4, 0.3, 0.6];
        assert.deepEqual(checkReachability(M, target, M.home), checkReachability(M, target, M.home), 'deterministic');
        // A single-start solve reports failure honestly.
        const far = solveInverseKinematics(M, [3, 0, 0.5], M.home);
        assert.equal(far.reachable, false);
        assert.ok(withinLimits(M, far.joints) && far.error > 1.9);
        assert.match(far.message, /closest the tool gets is/);
        const invalid = checkReachability(M, [NaN, 0, 0], M.home);
        assert.deepEqual([invalid.reachable, invalid.message], [false, 'The target position is not a valid set of numbers.']);
        assert.deepEqual(solveLinear([[2, 0], [0, 4]], [2, 8]), [1, 2]);
        assert.equal(solveLinear([[1, 2], [2, 4]], [1, 1]), null, 'a singular system has no solution');
    });

    it('8. reachability uses the real geometry and limits, not a sphere of the arm length', () => {
        const shoulder: Vec3 = [0, 0, D1];
        const stretched = A2 + D4 + D6;
        // Outside the stretched length: unreachable.
        const outside = checkReachability(M, [stretched + 0.1, 0, D1]);
        assert.equal(outside.reachable, false);
        assert.match(outside.message, /^Unreachable/);
        // Well inside that distance, but the arm cannot fold onto its own shoulder.
        const inner: Vec3 = [0.03, 0, D1 + 0.03];
        assert.ok(distance(inner, shoulder) < stretched);
        assert.equal(checkReachability(M, inner).reachable, false, 'inside the sphere and still unreachable');
        // A normal working point.
        assert.equal(checkReachability(M, [0.5, 0.2, 0.7]).reachable, true);

        // An unreachable target never moves the arm.
        let s = createSimulation();
        s = simulationReducer(s, { type: 'set-target', target: [3, 0, 0.5] });
        s = simulationReducer(s, { type: 'move-to-target' });
        assert.deepEqual([s.reach?.reachable, s.motionTarget, s.status], [false, null, 'idle']);
        assert.deepEqual(s.joints, M.home);
        // A reachable one does, and the arm arrives at the target.
        s = simulationReducer(s, { type: 'set-target', target: [0.5, 0.2, 0.7] });
        assert.equal(s.reach, null, 'a new target clears the old result');
        s = simulationReducer(s, { type: 'check-target' });
        assert.deepEqual([s.reach?.reachable, s.status], [true, 'idle'], 'checking does not move the arm');
        s = run(simulationReducer(s, { type: 'move-to-target' }), 20);
        assert.equal(s.status, 'completed');
        assert.ok(distance(forwardKinematics(M, s.joints).position, [0.5, 0.2, 0.7]) < IK_TOLERANCE);
        assert.equal(simulationReducer(createSimulation(), { type: 'move-to-target' }).status, 'idle', 'no target, no motion');
    });

    it('9. samples the workspace from joint values inside the limits', () => {
        const w = sampleWorkspace(M);
        assert.equal(w.points.length, 16 * 13 * 13 * 3);
        close(w.stretchedLength, A2 + D4 + D6, 1e-12);
        const shoulder: Vec3 = [0, 0, D1];
        for (const p of w.points) assert.ok(distance(p, shoulder) <= w.stretchedLength + 1e-9);
        close(w.maxReachFromShoulder, Math.max(...w.points.map((p) => distance(p, shoulder))), 1e-12);
        close(w.maxHorizontalReach, Math.max(...w.points.map((p) => Math.hypot(p[0], p[1]))), 1e-12);
        assert.ok(w.maxReachFromShoulder > 0.95 * w.stretchedLength && w.maxReachFromShoulder <= w.stretchedLength + 1e-9);
        assert.ok(w.minHeight < D1 && w.maxHeight > D1 + A2);
        assert.ok(w.maxHeight <= D1 + w.stretchedLength + 1e-9);
        // The sample has an empty region around the shoulder: no sampled point is closer than this.
        assert.ok(Math.min(...w.points.map((p) => distance(p, shoulder))) > 0.05);
        assert.equal(sampleWorkspace(M, { j1: 2, j2: 3, j3: 3, j5: 1 }).points.length, 18);
        assert.deepEqual(sampleWorkspace(M, { j1: 2, j2: 3, j3: 3, j5: 1 }), sampleWorkspace(M, { j1: 2, j2: 3, j3: 3, j5: 1 }), 'deterministic');
    });

    it('10. the Jacobian agrees with numerical differentiation of the forward kinematics', () => {
        const h = 1e-6;
        for (const q of CONFIGS.slice(0, 12)) {
            const J = jacobian(M, q);
            assert.deepEqual([J.length, J[0].length], [6, 6]);
            const fk = forwardKinematics(M, q);
            for (let i = 0; i < 6; i++) {
                const plus = forwardKinematics(M, q.map((v, k) => (k === i ? v + h : v))).position;
                const minus = forwardKinematics(M, q.map((v, k) => (k === i ? v - h : v))).position;
                for (let r = 0; r < 3; r++) close(J[r][i], (plus[r] - minus[r]) / (2 * h), 1e-6, `dp${r}/dq${i + 1}`);
                // Angular part: the rotation axis of the joint, a unit vector.
                const axis: Vec3 = [J[3][i], J[4][i], J[5][i]];
                closeVec(axis, axisZ(fk.frames[i]), 1e-12);
                close(norm(axis), 1, 1e-12);
            }
        }
        // The base joint is vertical, so it never changes the tool height.
        close(jacobian(M, M.home)[2][0], 0, 0);
        close(determinant([[2, 0, 0], [0, 3, 0], [0, 0, 4]]), 24);
        close(determinant([[1, 2], [2, 4]]), 0);
        close(determinant(multiply([[0, 1], [1, 0]], [[1, 2], [3, 4]])), 2, 1e-12);
    });

    it('11. singularities are detected from the geometry and agree with det(J) = 0', () => {
        const kindsOf = (q: number[]) => analyseSingularity(M, q).conditions.filter((c) => c.level === 'singular').map((c) => c.kind);
        const home = analyseSingularity(M, M.home);
        assert.equal(home.level, 'clear');
        assert.ok(home.manipulability > 1e-2 && home.conditions.every((c) => c.level === 'clear'));
        close(home.manipulability, Math.abs(home.determinant), 0);

        for (const [id, kind] of [['wrist-singular', 'wrist'], ['elbow-singular', 'elbow'], ['shoulder-singular', 'shoulder']] as const) {
            const q = POSE_PRESETS.find((p) => p.id === id)!.joints;
            const a = analyseSingularity(M, q);
            assert.equal(a.level, 'singular', id);
            assert.deepEqual(kindsOf(q), [kind], `${id}: only this condition`);
            close(a.determinant, 0, 1e-12, `${id}: det(J)`);
            const c = a.conditions.find((x) => x.kind === kind)!;
            close(c.measure, 0, 1e-9);
            assert.ok(c.explanation.length > 40 && c.guidance.length > 10 && c.jointIds.length > 0);
        }
        // Known geometry: wrist singular exactly when J5 = 0; elbow when J3 = 90°; shoulder when the wrist centre is on the base axis.
        const wrist = (j5: number) => analyseSingularity(M, deg(0, 60, 30, 0, j5, 0)).conditions.find((c) => c.kind === 'wrist')!;
        close(wrist(10).measure, Math.sin(toRad(10)), 1e-12, 'the wrist measure is |sin J5|');
        assert.deepEqual([wrist(0).level, wrist(2).level, wrist(-2).level, wrist(10).level, wrist(-14).level, wrist(20).level, wrist(90).level], ['singular', 'singular', 'singular', 'near', 'near', 'clear', 'clear']);
        const elbow = (j3: number) => analyseSingularity(M, deg(0, 45, j3, 0, 45, 0)).conditions.find((c) => c.kind === 'elbow')!;
        close(elbow(60).measure, Math.abs(Math.cos(toRad(60))), 1e-12, 'the elbow measure is |cos J3|');
        assert.deepEqual([elbow(90).level, elbow(88).level, elbow(80).level, elbow(30).level], ['singular', 'singular', 'near', 'clear']);
        assert.ok(ANGLE_SINGULAR < ANGLE_NEAR);
        const sh = POSE_PRESETS.find((p) => p.id === 'shoulder-singular')!.joints;
        const wc = forwardKinematics(M, sh).wristCentre;
        close(Math.hypot(wc[0], wc[1]), 0, 1e-12, 'wrist centre on the base axis');

        // The determinant shrinks toward the singularity and is non-zero away from it.
        const dets = [40, 20, 10, 5, 1, 0].map((j5) => Math.abs(analyseSingularity(M, deg(0, 60, 30, 0, j5, 0)).determinant));
        for (let i = 1; i < dets.length; i++) assert.ok(dets[i] < dets[i - 1], 'monotonic toward zero');
        // No arbitrary warnings: across the fixed configurations a warning always has a small measure behind it.
        for (const q of CONFIGS) {
            const a = analyseSingularity(M, q);
            for (const c of a.conditions) assert.equal(c.level === 'clear', c.measure > (c.kind === 'shoulder' ? 0.1 : ANGLE_NEAR), `${c.kind} ${c.measure}`);
            if (a.level === 'clear') assert.ok(Math.abs(a.determinant) > 1e-6);
        }
    });

    it('12. reset returns the simulation to its starting state', () => {
        let s = createSimulation();
        s = simulationReducer(s, { type: 'set-speed', speed: 2 });
        s = simulationReducer(s, { type: 'set-joint', index: 2, value: 1 });
        s = simulationReducer(s, { type: 'set-target', target: [0.5, 0.2, 0.7] });
        s = simulationReducer(s, { type: 'move-to-target' });
        s = simulationReducer(s, { type: 'tick', seconds: 0.05 });
        s = simulationReducer(s, { type: 'reset' });
        assert.deepEqual(s, { ...createSimulation(), speed: 2 }, 'everything but the chosen speed is reset');
        assert.deepEqual(s.joints, M.home);
    });

    it('13. motion follows the state machine, the speed limit and the joint limits', () => {
        let s = createSimulation();
        assert.equal(s.status, 'idle');
        assert.equal(simulationReducer(s, { type: 'play' }), s, 'nothing to play yet');
        assert.equal(simulationReducer(s, { type: 'tick', seconds: 0.02 }), s, 'no motion while idle');
        s = simulationReducer(s, { type: 'go-to-preset', presetId: 'elbow-singular' });
        assert.deepEqual([s.status, s.presetId], ['playing', 'elbow-singular']);
        const target = POSE_PRESETS.find((p) => p.id === 'elbow-singular')!.joints;

        const before = s.joints;
        s = simulationReducer(s, { type: 'tick', seconds: 0.02 });
        const maxStep = M.nominalJointSpeed * 1 * 0.02;
        s.joints.forEach((q, i) => assert.ok(Math.abs(q - before[i]) <= maxStep + 1e-12, 'no joint moves faster than the speed limit'));
        assert.ok(s.joints.some((q, i) => q !== before[i]));
        // A stalled frame cannot cause a jump.
        const jump = simulationReducer(s, { type: 'tick', seconds: 30 });
        jump.joints.forEach((q, i) => assert.ok(Math.abs(q - s.joints[i]) <= M.nominalJointSpeed * 0.1 + 1e-12));

        s = simulationReducer(s, { type: 'pause' });
        assert.equal(s.status, 'paused');
        assert.equal(simulationReducer(s, { type: 'tick', seconds: 0.02 }), s, 'paused: no motion');
        assert.equal(simulationReducer(s, { type: 'pause' }), s);
        s = simulationReducer(s, { type: 'play' });
        assert.equal(s.status, 'playing');

        let steps = 0;
        while (s.status === 'playing' && steps++ < 5000) {
            s = simulationReducer(s, { type: 'tick', seconds: 0.02 });
            assert.ok(withinLimits(M, s.joints), 'inside the limits at every step');
        }
        assert.deepEqual([s.status, s.motionTarget], ['completed', null]);
        assert.deepEqual(s.joints, target, 'the arm arrives exactly at the target pose');
        assert.equal(analyseSingularity(M, s.joints).level, 'singular');
        assert.equal(simulationReducer(s, { type: 'go-to-preset', presetId: 'elbow-singular' }).status, 'completed', 'already there');
        assert.equal(simulationReducer(s, { type: 'go-to-preset', presetId: 'nope' }), s);

        // Double the speed, half the time.
        const time = (speed: number) => {
            let x = simulationReducer(simulationReducer(createSimulation(), { type: 'set-speed', speed }), { type: 'go-to-preset', presetId: 'reach-forward' });
            let n = 0;
            while (x.status === 'playing') {
                x = simulationReducer(x, { type: 'tick', seconds: 0.01 });
                n++;
            }
            return n;
        };
        assert.ok(Math.abs(time(1) - 2 * time(2)) <= 2);
        assert.equal(simulationReducer(createSimulation(), { type: 'set-speed', speed: 99 }).speed, SPEED_MAX);
        assert.equal(simulationReducer(createSimulation(), { type: 'set-speed', speed: 0 }).speed, SPEED_MIN);
        // Moving a joint by hand cancels the motion.
        const moving = simulationReducer(createSimulation(), { type: 'go-to-preset', presetId: 'reach-forward' });
        const cancelled = simulationReducer(moving, { type: 'set-joint', index: 0, value: 0.2 });
        assert.deepEqual([cancelled.status, cancelled.motionTarget, cancelled.presetId], ['idle', null, null]);
    });
});

describe('Task 9 System Simulation Lab: Phase 2 servo loop', () => {
    const P: ServoParameters = { kp: 20, ki: 0, kd: 0, plantGain: 1, timeConstant: 0.1 };

    it('14. the step response matches the analytic second-order result', () => {
        assert.deepEqual(closedLoopPolynomials(P), { numerator: [0, 20], denominator: [0.1, 1, 20] });
        // T(s) = 200 / (s^2 + 10 s + 200): wn = sqrt(200), zeta = 5 / wn.
        const wn = Math.sqrt(200);
        const zeta = 5 / wn;
        const wd = wn * Math.sqrt(1 - zeta * zeta);
        const samples = simulateStep(P, 2);
        for (const s of samples.filter((_, i) => i % 40 === 0)) {
            const exact = 1 - Math.exp(-zeta * wn * s.t) * (Math.cos(wd * s.t) + ((zeta * wn) / wd) * Math.sin(wd * s.t));
            close(s.y, exact, 1e-6, `y(${s.t})`);
        }
        const m = stepMetrics(samples, isStable(P));
        close(m.overshootPercent, 100 * Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta)), 0.1, 'overshoot');
        close(m.finalValue, 1, 1e-3);
        close(m.steadyStateError, 0, 1e-3, 'an integrating plant has no steady-state error to a step');
        // 2 % settling time: within the envelope bound ln(50) / (zeta wn).
        assert.ok(m.settlingTime !== null && m.settlingTime > 0.3 && m.settlingTime <= Math.log(50) / (zeta * wn) + 0.05, `settling ${m.settlingTime}`);
        assert.ok(m.riseTime !== null && m.riseTime > 0.05 && m.riseTime < 0.15, `rise ${m.riseTime}`);
        close(m.peak, 1 + m.overshootPercent / 100, 1e-9);

        // Overdamped (low gain): no overshoot. Derivative gain reduces the overshoot.
        close(stepMetrics(simulateStep({ ...P, kp: 2 }, 6), true).overshootPercent, 0, 1e-9);
        const damped = stepMetrics(simulateStep({ ...P, kd: 0.5 }, 2), true);
        assert.ok(damped.overshootPercent < m.overshootPercent / 2);
        // Higher proportional gain: faster rise, more overshoot.
        const stiff = stepMetrics(simulateStep({ ...P, kp: 80 }, 2), true);
        assert.ok(stiff.riseTime! < m.riseTime! && stiff.overshootPercent > m.overshootPercent);

        // With integral action: third order, Routh-Hurwitz limit Ki < Kp (1 + K Kd) / tau = 200.
        assert.equal(closedLoopPolynomials({ ...P, ki: 50 }).denominator.length, 4);
        assert.equal(isStable({ ...P, ki: 150 }), true);
        assert.equal(isStable({ ...P, ki: 250 }), false);
        close(stepMetrics(simulateStep({ ...P, ki: 50 }, 6), true).finalValue, 1, 5e-3);
        const unstable = stepMetrics(simulateStep({ ...P, ki: 400 }, 3), isStable({ ...P, ki: 400 }));
        assert.deepEqual([unstable.stable, unstable.settlingTime], [false, null]);
        assert.ok(unstable.peak > 2, 'the unstable response grows');

        assert.equal(validServo(DEFAULT_SERVO) && isStable(DEFAULT_SERVO), true);
        assert.equal(validServo({ ...P, kp: 0 }), false);
        assert.equal(validServo({ ...P, timeConstant: NaN }), false);
        assert.equal(isStable({ ...P, kp: -1 }), false);
        for (const key of Object.keys(SERVO_LIMITS) as (keyof ServoParameters)[]) assert.ok(DEFAULT_SERVO[key] >= SERVO_LIMITS[key].min && DEFAULT_SERVO[key] <= SERVO_LIMITS[key].max);
    });

    it('15. the Bode response matches the analytic open-loop transfer function', () => {
        // L(jw) = 20 / ( jw (0.1 jw + 1) ). At w = 10: |L| = 20 / (10 sqrt(2)), phase = -135°.
        const at10 = openLoopResponse(P, 10);
        close(at10.magnitudeDb, 20 * Math.log10(Math.SQRT2), 1e-9);
        close(at10.phaseDeg, -135, 1e-9);
        for (const w of [0.1, 1, 5, 50, 500]) {
            const r = openLoopResponse(P, w);
            close(r.magnitudeDb, 20 * Math.log10(20 / (w * Math.hypot(1, 0.1 * w))), 1e-9);
            close(r.phaseDeg, -90 - toDeg(Math.atan(0.1 * w)), 1e-9);
        }
        // Gain crossover: w^2 (1 + 0.01 w^2) = 400.
        const wc = Math.sqrt((-1 + Math.sqrt(17)) / 0.02);
        const c = bodeCharacteristics(P);
        close(c.gainCrossover!, wc, 1e-6);
        close(c.phaseMarginDeg!, 90 - toDeg(Math.atan(0.1 * wc)), 1e-6);
        // Slopes: -20 dB/decade at low frequency, -40 dB/decade above the plant corner.
        close(openLoopResponse(P, 0.1).magnitudeDb - openLoopResponse(P, 1).magnitudeDb, 20, 0.1);
        close(openLoopResponse(P, 1000).magnitudeDb - openLoopResponse(P, 10000).magnitudeDb, 40, 0.01);
        // Derivative action adds phase lead; integral action adds lag at low frequency.
        assert.ok(bodeCharacteristics({ ...P, kd: 0.5 }).phaseMarginDeg! > c.phaseMarginDeg! + 15);
        assert.ok(openLoopResponse({ ...P, ki: 50 }, 0.1).phaseDeg < -170);
        close(openLoopResponse({ ...P, kd: 0.5 }, 40).phaseDeg, toDeg(Math.atan(0.5 * 40 / 20)) - 90 - toDeg(Math.atan(4)), 1e-9);
        // A smaller phase margin goes with a larger overshoot: the two views describe one model.
        const margin = (kp: number) => bodeCharacteristics({ ...P, kp }).phaseMarginDeg!;
        const overshoot = (kp: number) => stepMetrics(simulateStep({ ...P, kp }, 3), true).overshootPercent;
        assert.ok(margin(80) < margin(20) && margin(20) < margin(5));
        assert.ok(overshoot(80) > overshoot(20) && overshoot(20) > overshoot(5));

        const points = bode(P);
        assert.equal(points.length, 200);
        close(points[0].omega, 0.1, 1e-12);
        close(points[199].omega, 1000, 1e-9);
        for (let i = 1; i < points.length; i++) assert.ok(points[i].omega > points[i - 1].omega && points[i].magnitudeDb < points[i - 1].magnitudeDb);
    });
});

describe('Task 9 System Simulation Lab: integration', () => {
    it('16. the screen is driven by the engine and labelled honestly (static check; the browser check is separate)', () => {
        const lab = read('ui', 'SystemSimulationLab.tsx');
        const viewport = read('ui', 'RobotViewport.tsx');
        const servo = read('ui', 'ServoPanel.tsx');
        for (const call of ['forwardKinematics(model, sim.joints)', 'analyseSingularity(model, sim.joints)', 'jacobian(model, sim.joints)', 'sampleWorkspace(model)', "dispatch({ type: 'set-joint'", "dispatch({ type: 'tick'", 'frames={fk.frames}']) assert.ok(lab.includes(call), call);
        // The rendering layer draws the engine's frames and computes no kinematics of its own.
        assert.ok(viewport.includes("from '../engine/math'") && !viewport.includes('../engine/kinematics') && !viewport.includes('dhTransform'));
        assert.ok(viewport.includes('OrbitControls') && viewport.includes('controls.current?.reset()'));
        for (const call of ['simulateStep(p, duration)', 'stepMetrics(samples, stable)', 'bode(p)', 'bodeCharacteristics(p)']) assert.ok(servo.includes(call), call);
        for (const text of ['<PracticeSimulationChip', 'Practice simulation values', 'Play', 'Pause', 'Reset simulation', 'Reset camera', 'Motion speed', 'Check reach', 'Move to target', 'Limits of this solver', 'How this is detected, and its limits', 'role="alert"', 'aria-live="polite"', 'htmlFor={`joint-${j.id}`}']) assert.ok(lab.includes(text), text);
        for (const file of [lab, servo]) {
            assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(file), false, 'no hard-coded colours');
            assert.equal(/\p{Extended_Pictographic}/u.test(file), false, 'no emoji');
        }
        assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(viewport), false);
        for (const cls of ['xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]', 'flex-wrap', 'min-w-0', 'sm:grid-cols-2']) assert.ok(lab.includes(cls), cls);

        const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'labs', 'simulation', 'page.tsx'), 'utf8');
        assert.ok(page.includes('<ModuleShell moduleId="system-simulation-lab">') && !page.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'system-simulation-lab')!.implementation, 'built');
        // Only the modes this lab implements are offered; the rest stay planned.
        assert.deepEqual(getModuleModes('system-simulation-lab').map((m) => m.availability), ['available', 'available', 'available', 'planned', 'planned', 'planned', 'planned']);
        assert.deepEqual(getModuleModes('digital-twin').map((m) => m.availability), Array(7).fill('planned'));
    });

    it('17. concept notes cover the required topics and link to real glossary terms', () => {
        assert.deepEqual(CONCEPT_NOTES.map((n) => n.title), ['Joint coordinates', 'Forward kinematics', 'End-effector pose', 'Inverse kinematics', 'Workspace and reachability', 'Jacobian', 'Singularity', 'Servo control', 'Step response', 'Bode plot']);
        const terms = new Set(GLOSSARY_TERMS.map((t) => t.id));
        for (const n of CONCEPT_NOTES) {
            assert.ok(n.text.length > 60 && n.tryIt.length > 10 && n.glossaryTermIds.length > 0, n.id);
            assert.equal(n.evidence, 'Generic');
            for (const id of n.glossaryTermIds) assert.ok(terms.has(id), `${n.id}: ${id}`);
        }
        const ctx = { moduleId: 'system-simulation-lab', moduleName: 'System Simulation Lab' };
        assert.deepEqual(getSuggestedQuestions(ctx), ['What is forward kinematics?', 'What is a singularity?', 'What is PID control?']);
        for (const q of getSuggestedQuestions(ctx)) assert.equal(demoTutorReply(q, ctx).kind, 'demo-glossary');
        assert.equal(demoTutorReply('Grade my simulation result', ctx).kind, 'refusal');
    });
});
