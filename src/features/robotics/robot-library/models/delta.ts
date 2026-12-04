/**
 * Robotics Model Library: four-axis delta (parallel) picker. Three base motors with planetary
 * gearboxes swing three upper arms; pairs of parallel rods with ball joints carry a light platform
 * that stays level. A telescopic shaft from a fourth motor turns the tool. The learner commands the
 * platform position (X, Y, Z) and rotation; the arm angles and rod directions are solved with the
 * delta inverse kinematics, so every rod always meets its ball joints.
 */

import type { SceneModel, Vec3 } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, block, box, cableRun, camera, circlePts, cyl, endEffector, ext, linkOutline, plateXY, servoMotor, sphere, platformProvenance, rod, type ToolKind } from '../geometry/kit';
import { MAT, SRC, assembly, comp, compM, encoderFault, inferred, practice, reducerWear, steps, vacuumLeak, verified, generic } from '../content';
import type { ComponentDef, ConnectionKind, RobotConfig, RobotModelSource, RepairScenario } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);

export const DELTA = { H: 1.35, Rb: 0.16, La: 0.32, Lr: 0.78, Rp: 0.055, w: 0.035, thetas: [90, 210, 330].map((d) => (d * Math.PI) / 180) };
const geo = (long: boolean) => ({ ...DELTA, La: long ? 0.38 : DELTA.La, Lr: long ? 0.9 : DELTA.Lr });

/** Inverse kinematics: upper-arm angles (radians below horizontal) and elbow and platform joint points for a platform position (base frame). */
export function deltaIK(P: Vec3, long = false): { alpha: number[]; elbows: Vec3[]; joints: Vec3[]; ok: boolean } {
    const g = geo(long);
    const alpha: number[] = [];
    const elbows: Vec3[] = [];
    const joints: Vec3[] = [];
    let ok = true;
    for (const th of g.thetas) {
        const u: Vec3 = [Math.cos(th), 0, Math.sin(th)];
        const t: Vec3 = [-Math.sin(th), 0, Math.cos(th)];
        const S: Vec3 = [g.Rb * u[0], 0, g.Rb * u[2]];
        const Pi: Vec3 = [P[0] + g.Rp * u[0], P[1], P[2] + g.Rp * u[2]];
        const D: Vec3 = [Pi[0] - S[0], Pi[1] - S[1], Pi[2] - S[2]];
        const r = D[0] * u[0] + D[2] * u[2];
        const v = D[1];
        const wl = D[0] * t[0] + D[2] * t[2];
        const K = (r * r + v * v + wl * wl + g.La * g.La - g.Lr * g.Lr) / (2 * g.La);
        const rho = Math.hypot(r, v);
        let c = K / rho;
        if (c > 1 || c < -1) ok = false;
        c = Math.max(-1, Math.min(1, c));
        const a = -Math.acos(c) - Math.atan2(v, r);
        alpha.push(a);
        elbows.push([S[0] + g.La * Math.cos(a) * u[0], -g.La * Math.sin(a), S[2] + g.La * Math.cos(a) * u[2]]);
        joints.push(Pi);
    }
    return { alpha, elbows, joints, ok };
}

const aim = (from: Vec3, to: Vec3) => {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    return { yaw: Math.atan2(-d[2], d[0]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])), len: Math.hypot(d[0], d[1], d[2]) };
};

export function deltaChannels(ch: Record<string, number>, cfg: RobotConfig): Record<string, number> {
    const long = sel(cfg, 'reach', 'standard') === 'long';
    const g = geo(long);
    const P: Vec3 = [ch.dx ?? 0, ch.dy ?? -0.8, ch.dz ?? 0];
    const ik = deltaIK(P, long);
    const out: Record<string, number> = {};
    ik.alpha.forEach((a, i) => {
        const th = g.thetas[i];
        const t: Vec3 = [-Math.sin(th), 0, Math.cos(th)];
        out[`da${i}`] = -a;
        const { yaw, pitch } = aim(ik.elbows[i], ik.joints[i]);
        out[`dyaw${i}`] = yaw;
        out[`dpitch${i}`] = pitch;
        for (const [k, s] of [['a', 1], ['b', -1]] as [string, number][]) {
            out[`dr${i}${k}x`] = ik.elbows[i][0] + s * g.w * t[0];
            out[`dr${i}${k}y`] = ik.elbows[i][1];
            out[`dr${i}${k}z`] = ik.elbows[i][2] + s * g.w * t[2];
        }
    });
    const top: Vec3 = [0, -0.06, 0];
    const o = aim(top, P);
    const inner = aim(P, top);
    Object.assign(out, { tsyaw: o.yaw, tspitch: o.pitch, tiyaw: inner.yaw, tipitch: inner.pitch });
    return out;
}

export function buildDelta(cfg: RobotConfig): SceneModel {
    const long = sel(cfg, 'reach', 'standard') === 'long';
    const g = geo(long);
    const tool = sel(cfg, 'tool', 'vacuum-gripper') as ToolKind;
    const b = new RobotBuilder('Delta robot');
    // Support frame and conveyor (cell equipment).
    const H = g.H + (long ? 0.15 : 0);
    for (const x of [-0.65, 0.65]) for (const z of [-0.55, 0.55]) b.part('root', 'frame', 'Frame post', box(0.08, H + 0.1, 0.08), 'paint-grey', { at: [x, (H + 0.1) / 2, z] });
    for (const z of [-0.55, 0.55]) b.part('root', 'frame', 'Frame top beam', box(1.38, 0.1, 0.08), 'paint-grey', { at: [0, H + 0.1, z] });
    for (const x of [-0.25, 0.25]) b.part('root', 'frame', 'Robot mounting beam', box(0.08, 0.08, 1.18), 'paint-grey', { at: [x, H + 0.11, 0] });
    b.part('root', 'conveyor', 'Conveyor frame', box(1.8, 0.08, 0.5), 'alu-anodised', { at: [0, 0.38, 0] });
    b.part('root', 'conveyor', 'Conveyor belt', box(1.8, 0.012, 0.44), 'belt-black', { at: [0, 0.426, 0] });
    for (const x of [-0.7, 0.7]) for (const z of [-0.2, 0.2]) b.part('root', 'conveyor', 'Conveyor leg', box(0.04, 0.34, 0.04), 'alu', { at: [x, 0.17, z] });
    for (let i = 0; i < 5; i += 1) b.part('root', 'conveyor', 'Product', box(0.07, 0.04, 0.05), 'carton', { at: [-0.6 + i * 0.28, 0.452, (i % 2 ? 1 : -1) * 0.08] });
    // Base housing.
    const base = b.group('base-frame', 'root', { at: [0, H, 0], label: 'Robot base frame' });
    const tri = linkOutline(g.thetas.map((th) => [g.Rb * 1.25 * Math.cos(th), g.Rb * 1.25 * Math.sin(th), 0.11] as [number, number, number]));
    b.part(base, 'base-housing', 'Base housing casting', ext(tri, 0.08, [], 0.015), 'paint-white', { at: [0, 0.02, 0], labelled: true });
    b.part(base, 'base-housing', 'Base housing cover', ext(circlePts(0.12, 40), 0.06, [], 0.01), 'paint-white', { at: [0, 0.09, 0] });
    servoMotor(b, base, { motor: 'c-motor', encoder: 'c-encoder' }, { at: [0, 0.12, 0], size: 0.06, length: 0.14, ex: [0, 0.2, 0], labelPrefix: 'Rotation axis' });
    g.thetas.forEach((th, i) => {
        const fr = b.group(`arm-frame-${i}`, base, { rot: [0, (-th * 180) / Math.PI, 0], label: `Arm ${i + 1} mounting` });
        const S = b.group(`shoulder-${i}`, fr, { at: [g.Rb, 0, 0], label: `Arm ${i + 1} shoulder` });
        b.part(S, `gearbox-${i}`, `Arm ${i + 1} planetary gearbox`, cyl(0.05, 0.08, 36), 'alu-dark', { at: [0, 0, 0.07], rot: ALONG['+z'] });
        servoMotor(b, S, { motor: `motor-${i}`, encoder: `encoder-${i}`, brake: `motor-${i}` }, { at: [0, 0, 0.11], rot: ALONG['+z'], size: 0.075, length: 0.17, ex: [0, 0, 0.12], labelPrefix: `Arm ${i + 1}` });
        const arm = b.group(`arm-${i}`, S, { ex: [0.06, 0, 0], motions: [{ kind: 'rotate', axis: 'z', channel: `da${i}` }], label: `Upper arm ${i + 1}` });
        plateXY(b, arm, `upper-arm-${i}`, `Upper arm ${i + 1} hub`, linkOutline([[0, 0, 0.045], [0.07, 0, 0.03]]), 0.04, 'alu', { at: [0, 0, 0.01] });
        b.part(arm, `upper-arm-${i}`, `Upper arm ${i + 1} carbon tube`, rod([0.05, 0, 0.01], [g.La - 0.02, 0, 0.01], 0.022), 'carbon', { labelled: i === 0 });
        b.part(arm, `upper-arm-${i}`, `Upper arm ${i + 1} elbow fitting`, box(0.04, 0.035, 2 * g.w + 0.03), 'alu', { at: [g.La, 0, 0] });
        for (const s of [1, -1]) b.part(arm, `rods-${i}`, 'Elbow ball stud', sphere(0.014), 'chrome', { at: [g.La, 0, s * g.w] });
        // Parallel rods, placed by the IK channels in the base frame.
        for (const k of ['a', 'b']) {
            const rg = b.group(`rod-${i}${k}`, base, { label: `Rod ${i + 1}${k}`, motions: [{ kind: 'translate', axis: 'x', channel: `dr${i}${k}x` }, { kind: 'translate', axis: 'y', channel: `dr${i}${k}y` }, { kind: 'translate', axis: 'z', channel: `dr${i}${k}z` }, { kind: 'rotate', axis: 'y', channel: `dyaw${i}` }, { kind: 'rotate', axis: 'z', channel: `dpitch${i}` }] });
            b.part(rg, `rods-${i}`, 'Parallel rod (carbon)', rod([0.02, 0, 0], [g.Lr - 0.02, 0, 0], 0.009), 'carbon', { behaviour: 'pivot' });
            b.part(rg, `rods-${i}`, 'Ball socket cup', cyl(0.016, 0.02, 16), 'plastic-black', { at: [0.015, 0, 0], rot: ALONG['+x'] });
            b.part(rg, `rods-${i}`, 'Ball socket cup', cyl(0.016, 0.02, 16), 'plastic-black', { at: [g.Lr - 0.015, 0, 0], rot: ALONG['+x'] });
        }
    });
    // Travelling platform.
    const plat = b.group('platform-pos', base, { label: 'Platform', motions: [{ kind: 'translate', axis: 'x', channel: 'dx' }, { kind: 'translate', axis: 'y', channel: 'dy' }, { kind: 'translate', axis: 'z', channel: 'dz' }] });
    b.part(plat, 'platform', 'Travelling platform', ext(linkOutline(g.thetas.map((th) => [g.Rp * Math.cos(th), g.Rp * Math.sin(th), 0.035] as [number, number, number])), 0.025, [circlePts(0.018, 20)], 0.005), 'alu', { labelled: true });
    g.thetas.forEach((th) => {
        const t: Vec3 = [-Math.sin(th), 0, Math.cos(th)];
        for (const s of [1, -1]) b.part(plat, 'platform', 'Platform ball stud', sphere(0.012), 'chrome', { at: [g.Rp * Math.cos(th) + s * g.w * t[0], 0, g.Rp * Math.sin(th) + s * g.w * t[2]] });
    });
    const rot = b.group('tool-rot', plat, { at: [0, -0.02, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'dc' }], label: 'Tool rotation' });
    b.part(rot, 'platform', 'Tool flange', cyl(0.025, 0.01, 24), 'steel', {});
    const tf = b.group('tool-frame', rot, { at: [0, -0.005, 0], rot: [180, 0, 0], label: 'Tool frame' });
    endEffector(b, tf, 'tool', tool, 0.55);
    // Telescopic shaft for the rotation axis.
    const to = b.group('tele-outer', base, { at: [0, -0.06, 0], label: 'Telescopic shaft (outer)', motions: [{ kind: 'rotate', axis: 'y', channel: 'tsyaw' }, { kind: 'rotate', axis: 'z', channel: 'tspitch' }] });
    b.part(to, 'tele-shaft', 'Telescopic shaft outer tube', rod([0, 0, 0], [0.34, 0, 0], 0.014), 'steel-dark', {});
    b.part(to, 'tele-shaft', 'Universal joint', sphere(0.02), 'steel', {});
    const ti = b.group('tele-inner', base, { label: 'Telescopic shaft (inner)', motions: [{ kind: 'translate', axis: 'x', channel: 'dx' }, { kind: 'translate', axis: 'y', channel: 'dy' }, { kind: 'translate', axis: 'z', channel: 'dz' }, { kind: 'rotate', axis: 'y', channel: 'tiyaw' }, { kind: 'rotate', axis: 'z', channel: 'tipitch' }] });
    b.part(ti, 'tele-shaft', 'Telescopic shaft inner rod', rod([0, 0, 0], [0.55, 0, 0], 0.009), 'chrome', {});
    b.part(ti, 'tele-shaft', 'Universal joint', sphere(0.016), 'steel', {});
    if (multi(cfg, 'sensors').includes('camera')) camera(b, 'root', 'vision-camera', 'Conveyor tracking camera', { at: [-0.75, 0.9, 0], rot: [90, 0, 0], s: 0.05 });
    // Controller.
    block(b, 'root', 'controller', 'Controller', 0.5, 0.6, 0.3, 'paint-grey', { at: [1.05, 0.3, -0.4], ex: [0.3, 0, 0] });
    cableRun(b, 'root', 'robot-cables', 'Robot cables', [[1.0, 0.6, -0.4], [0.7, H + 0.05, -0.45], [0.2, H + 0.18, -0.1], [0.05, H + 0.2, 0]], 0.014, 'cable-grey');
    return b.model({ viewDistance: 3.2, target: [0, H * 0.6, 0], provenance: platformProvenance('four-axis delta picker'), omissions: ['Rod springs that keep the ball joints closed are not drawn.', 'The 4th-axis telescopic shaft is drawn with universal joints only.'] });
}

export function makeDelta(): RobotModelSource {
    const arms = [0, 1, 2];
    const comps: ComponentDef[] = [
        assembly('robot', 'Delta robot system', null, 'Robot, controller and cell.'),
        assembly('manip', 'Parallel manipulator', 'robot', 'Base, three arm drives, rods and platform.'),
        compM('base-housing', 'Base housing', 'structure', 'manip', 'Stiff casting that carries the three arm drives; hangs from the frame.', MAT.castLink),
        ...arms.flatMap((i) => [
            assembly(`arm-${i}-drive`, `Arm ${i + 1} drive`, 'manip', `Motor, gearbox, upper arm and rods of arm ${i + 1}.`),
            compM(`motor-${i}`, `Arm ${i + 1} servo motor`, 'actuator', `arm-${i}-drive`, 'Swings the upper arm; three motors together set the platform position.', MAT.motor, { partRef: 'servo-motor' }),
            compM(`encoder-${i}`, `Arm ${i + 1} encoder`, 'sensor', `motor-${i}`, 'Measures the arm motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
            compM(`gearbox-${i}`, `Arm ${i + 1} planetary gearbox`, 'transmission', `arm-${i}-drive`, 'Low-backlash gearbox between motor and upper arm.', MAT.gear, { partRef: 'planetary-gearbox', specs: [practice('Ratio', '1:25')] }),
            compM(`upper-arm-${i}`, `Upper arm ${i + 1}`, 'structure', `arm-${i}-drive`, 'Light, stiff arm swung by the gearbox.', MAT.carbon),
            compM(`rods-${i}`, `Rod pair ${i + 1} (parallelogram)`, 'structure', `arm-${i}-drive`, 'Two parallel rods with ball joints: they keep the platform level.', MAT.carbon, { maintenance: 'Check ball sockets for wear and spring tension.' }),
        ]),
        compM('platform', 'Travelling platform', 'structure', 'manip', 'Light plate that carries the tool; always stays parallel to the base.', { material: 'Machined aluminium.', evidence: 'Generic' }),
        compM('c-motor', 'Rotation axis motor', 'actuator', 'manip', 'Turns the tool through the telescopic shaft.', MAT.motor, { partRef: 'servo-motor' }),
        compM('c-encoder', 'Rotation axis encoder', 'sensor', 'c-motor', 'Measures the rotation motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('tele-shaft', 'Telescopic shaft', 'transmission', 'manip', 'Shaft with universal joints that slides in and out as the platform moves, passing rotation to the tool.', { material: 'Steel shaft with universal joints.', evidence: 'Generic' }, { partRef: 'mechanical-couplings' }),
        comp('tool', 'Vacuum gripper', 'end-effector', 'manip', 'Picks products from the moving conveyor.', { material: MAT.cups.material, evidence: 'Inferred', partRef: 'vacuum-gripper' }),
        assembly('control', 'Control and vision', 'robot', 'Controller, cables and tracking camera.'),
        compM('controller', 'Robot controller', 'controller', 'control', 'Runs the delta kinematics and conveyor tracking.', MAT.electronics, { partRef: 'robot-controller' }),
        compM('robot-cables', 'Robot cables', 'cabling', 'control', 'Motor power and feedback to the base housing.', MAT.cable),
        compM('vision-camera', 'Conveyor tracking camera', 'sensor', 'control', 'Finds products on the belt before they reach the robot.', { material: 'Aluminium housing.', evidence: 'Generic' }, { partRef: '2d-camera' }),
        comp('frame', 'Support frame', 'structure', 'robot', 'Steel frame the robot hangs from.', { material: 'Welded steel.', fixture: true }),
        comp('conveyor', 'Product conveyor', 'structure', 'robot', 'Belt conveyor carrying products under the robot.', { material: 'Aluminium frame with belt.', fixture: true, partRef: 'conveyor' }),
    ];
    const rodsLoose: RepairScenario = {
        id: 'r-rods',
        title: 'Platform rattles and picks are missed',
        difficulty: 'Guided',
        faultyComponentId: 'rods-1',
        symptoms: ['A knocking noise at each direction change.', 'Picks miss products by a few millimetres.', 'Platform tilts slightly at high acceleration.'],
        inspections: [
            { id: 'i1', label: 'Check each ball joint for play', finding: 'Arm 2 ball sockets have visible play; one spring is stretched.', relevant: true },
            { id: 'i2', label: 'Check the motor encoders', finding: 'All three encoders healthy.', relevant: false },
            { id: 'i3', label: 'Check the gearbox backlash', finding: 'Within limits.', relevant: false },
            { id: 'i4', label: 'Inspect rod surfaces', finding: 'Wear marks inside the arm 2 sockets.', relevant: true },
        ],
        causes: [
            { id: 'c1', text: 'Worn ball sockets on rod pair 2', correct: true, feedback: 'Correct: play in the sockets lets the platform move without the motors moving.' },
            { id: 'c2', text: 'Gearbox backlash', correct: false, feedback: 'The gearboxes are within limits.' },
            { id: 'c3', text: 'Encoder fault', correct: false, feedback: 'The encoders are healthy.' },
        ],
        removeOrder: ['tool', 'rods-1'],
        replacements: [
            { id: 'r1', label: 'Rod pair of the same length with new sockets and springs', compatible: true, reason: 'Same length keeps the kinematics calibration valid.' },
            { id: 'r2', label: 'Rods 10 mm longer', compatible: false, reason: 'The kinematic model would no longer match; every position would be wrong.' },
            { id: 'r3', label: 'Rods without retaining springs', compatible: false, reason: 'The ball joints could separate at high acceleration.' },
        ],
        reconnect: ['Fit both rods on the ball studs', 'Fit the retaining springs', 'Check the platform is level', 'Run the calibration check'],
        testJointId: 'x',
        testDescription: 'Run the pick cycle at full speed: no knocking, and pick accuracy back within limits.',
        safetyNote: 'Lock out the robot and keep clear of the platform: the arms can fall when power is removed if the motors have no brakes.',
    };
    return {
        id: 'delta-4axis',
        familyId: 'fam-delta',
        name: 'Four-Axis Delta Picker',
        genericLabel: 'Generic four-axis delta (parallel) robot',
        description: 'Three arms in closed chains move a light platform at very high speed over a conveyor; a fourth axis rotates the product.',
        applications: ['High-speed picking from conveyors', 'Food and pharma packaging', 'Sorting'],
        characteristics: ['Parallel kinematics, 3 + 1 axes', 'Motors fixed in the base: very low moving mass', 'Carbon-fibre arms and rods', 'Practice simulation payload 1 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['food-and-beverage', 'pharmaceuticals-and-laboratories', 'electronics-manufacturing'],
        applicationIds: ['app-packaging-picking-placing'],
        classificationId: 'delta-parallel-robots',
        components: comps,
        joints: [
            { id: 'x', name: 'Platform X', type: 'prismatic', channel: 'dx', min: -300, max: 300, home: 0, componentIds: ['motor-0', 'motor-1', 'motor-2', 'platform'], description: 'All three motors move together to shift the platform along X.' },
            { id: 'z', name: 'Platform Y (across the belt)', type: 'prismatic', channel: 'dz', min: -300, max: 300, home: 0, componentIds: ['motor-0', 'motor-1', 'motor-2', 'platform'], description: 'Shifts the platform across the conveyor.' },
            { id: 'y', name: 'Platform height', type: 'prismatic', channel: 'dy', min: -950, max: -650, home: -800, componentIds: ['motor-0', 'motor-1', 'motor-2', 'platform'], description: 'Raises and lowers the platform (distance below the base).' },
            { id: 'c', name: 'Tool rotation', type: 'revolute', channel: 'dc', min: -360, max: 360, home: 0, componentIds: ['c-motor', 'tele-shaft'], description: 'Rotates the tool through the telescopic shaft.' },
        ],
        sequences: [
            {
                id: 'pick',
                name: 'Conveyor pick cycle',
                description: 'Pick a product, rotate it and place it: the classic delta "pick" move.',
                poses: [
                    { label: 'Wait', joints: { x: 0, z: 0, y: -800, c: 0 }, tool: 0 },
                    { label: 'Above product', joints: { x: -250, z: -80, y: -820, c: 0 }, tool: 0 },
                    { label: 'Pick', joints: { x: -250, z: -80, y: -900, c: 0 }, tool: 1 },
                    { label: 'Up', joints: { x: -150, z: 0, y: -800, c: 45 }, tool: 1 },
                    { label: 'Above place', joints: { x: 250, z: 150, y: -820, c: 90 }, tool: 1 },
                    { label: 'Place', joints: { x: 250, z: 150, y: -900, c: 90 }, tool: 0 },
                    { label: 'Wait', joints: { x: 0, z: 0, y: -800, c: 0 }, tool: 0 },
                ],
            },
        ],
        toolAction: { on: 'Vacuum on', off: 'Vacuum off' },
        sim: { payloadKg: 1, reachMm: 600, repeatabilityMm: 0.1, speedNote: 'Practice simulation: delta robots reach well over 100 picks per minute on light products.', massKg: 120, moveSeconds: 0.45 },
        learn: {
            definition: verified('A parallel (delta) robot uses closed kinematic chains from a fixed base to one moving platform, typically 3 to 6 axes.', SRC.structure),
            purpose: verified('Very high-speed picking and packaging, especially in food and pharma.', SRC.structure, SRC.applicationTable),
            workingPrinciple: inferred('Three motors in the base swing three arms; parallelogram rods keep the platform level, so the three arm angles fix its X, Y, Z position. A fourth motor turns the tool through a telescopic shaft.', SRC.structure),
            architecture: verified('Closed chains to one platform.', SRC.structure),
            dof: inferred('3 translational axes plus 1 rotation (4 axes).', SRC.structure),
            materials: inferred('Cast or machined aluminium base, carbon-fibre arms and rods for low moving mass.', SRC.materials),
            actuation: inferred('AC servo motors with low-backlash planetary gearboxes in the base.', SRC.actuation),
            sensors: verified('Motor encoders, and vision for conveyor tracking.', SRC.sensing),
            controller: verified('Robot controller with conveyor tracking.', SRC.control),
            advantages: ['Very high speed and acceleration', 'High stiffness for its mass', 'Motors do not move with the arm'],
            limitations: ['Small payload', 'Dome-shaped, limited workspace', 'Hanging design needs a support frame'],
            maintenance: ['Check rod ball joints and springs', 'Gearbox lubrication', 'Hygienic cleaning in food applications'],
            commonFaults: ['Ball-joint wear', 'Vacuum cup wear', 'Gearbox backlash'],
            industrialUsage: generic('Usually installed in packaging lines over a belt, with a vision system that tells the robot where each product is.'),
        },
        assembly: steps(comps, [
            { component: 'base-housing', on: null, point: 'Mounting beams of the support frame', orient: ['Motors pointing down, arms at 120 degrees', 'Upside down'], connect: [['mechanical', 'Bolt the base housing to the frame beams']], explain: 'The base housing hangs from a stiff frame: any frame vibration shows at the tool at high speed.', hint: 'It hangs from the top of the frame.' },
            ...arms.flatMap((i) => [
                { component: `gearbox-${i}`, on: 'base-housing', point: `Arm ${i + 1} drive seat`, orient: ['Output shaft towards the arm', 'Output away from the arm'] as [string, string], connect: [['mechanical', 'Bolt the gearbox to the base housing']] as [ConnectionKind, string][], explain: 'Planetary gearboxes give the torque and stiffness the arms need with very little backlash.', hint: `Arm ${i + 1} seat in the base.` },
                { component: `motor-${i}`, with: [`encoder-${i}`], on: `gearbox-${i}`, point: `Arm ${i + 1} gearbox input`, orient: ['Flange to the gearbox input', 'Reversed'] as [string, string], connect: [['mechanical', 'Couple the motor shaft to the gearbox input'], ['electrical', 'Connect motor power'], ['feedback', 'Connect the encoder']] as [ConnectionKind, string][], explain: 'The three arm motors are identical; together they set the platform position.', hint: 'Behind the gearbox.' },
                { component: `upper-arm-${i}`, on: `gearbox-${i}`, point: `Arm ${i + 1} gearbox output`, orient: ['Elbow end pointing outwards', 'Elbow end pointing inwards'] as [string, string], connect: [['mechanical', 'Clamp the arm hub on the gearbox output']] as [ConnectionKind, string][], explain: 'Light carbon arms keep the moving mass low.', hint: 'On the gearbox output.' },
            ]),
            { component: 'platform', on: null, point: 'Held on the assembly fixture below the base', orient: ['Tool flange pointing down', 'Tool flange pointing up'], connect: [['mechanical', 'Fit the tool flange bearing']], explain: 'The platform is set on a fixture until the rods hold it.', hint: 'Under the base, on a fixture.' },
            ...arms.map((i) => ({ component: `rods-${i}`, on: `upper-arm-${i}`, point: `Elbow of arm ${i + 1} to the platform`, orient: ['Both rods parallel, same length', 'Crossed'] as [string, string], connect: [['mechanical', 'Snap the rod sockets onto the elbow and platform ball studs'], ['mechanical', 'Fit the retaining springs']] as [ConnectionKind, string][], explain: 'The two rods must be parallel and equal: that parallelogram keeps the platform level.', hint: `Between arm ${i + 1} and the platform.` })),
            { component: 'c-motor', with: ['c-encoder'], on: 'base-housing', point: 'Centre of the base housing', orient: ['Shaft down through the base', 'Shaft up'], connect: [['mechanical', 'Fit the motor'], ['electrical', 'Connect power'], ['feedback', 'Connect the encoder']], explain: 'The rotation motor sits in the middle of the base.', hint: 'Centre of the base.' },
            { component: 'tele-shaft', on: 'c-motor', point: 'Rotation motor to the platform tool flange', orient: ['Universal joints at both ends', 'Fixed at one end'], connect: [['mechanical', 'Fit the universal joints at the base and the platform']], explain: 'The shaft slides in and out as the platform moves.', hint: 'From the base centre to the platform.' },
            { component: 'tool', on: 'platform', point: 'Platform tool flange', orient: ['Cups pointing down', 'Cups up'], connect: [['mechanical', 'Fit the gripper'], ['pneumatic', 'Connect the vacuum hose']], explain: 'The vacuum gripper picks products from the belt.', hint: 'Under the platform.' },
            { component: 'controller', on: null, point: 'Beside the frame', orient: ['Door facing the aisle', 'Door to the wall'], connect: [['electrical', 'Connect mains and protective earth'], ['data', 'Connect the conveyor encoder and the line network']], explain: 'The controller follows the conveyor encoder to pick moving products.', hint: 'Beside the frame.' },
            { component: 'robot-cables', on: 'controller', point: 'Controller to the base housing', orient: ['Along the frame', 'Hanging in the work area'], connect: [['electrical', 'Connect the motor cables'], ['feedback', 'Connect the encoder cables']], explain: 'Cables run up the frame to the base.', hint: 'Up the frame.' },
            { component: 'vision-camera', on: 'frame', point: 'Upstream of the robot, over the belt', orient: ['Looking down at the belt', 'Looking along the belt'], connect: [['mechanical', 'Fit the camera bracket'], ['data', 'Connect the camera to the controller']], explain: 'The camera finds each product before it reaches the robot.', hint: 'Upstream over the belt.' },
        ]),
        repairs: [
            rodsLoose,
            encoderFault({ id: 'r-enc', joint: 'Arm 1 drive', faulty: 'encoder-0', motor: 'motor-0', testJointId: 'y' }),
            reducerWear({ id: 'r-gearbox', joint: 'Arm 3 drive', faulty: 'gearbox-2', removeOrder: ['rods-2', 'upper-arm-2'], testJointId: 'x' }),
            vacuumLeak({ id: 'r-vac', joint: 'Tool', faulty: 'tool' }),
        ],
        customGroups: [
            { id: 'reach', label: 'Arm and rod lengths', kind: 'links', options: [{ id: 'standard', label: 'Standard (1100 mm working diameter)', description: 'Standard arms and rods.', capacityKg: 0 }, { id: 'long', label: 'Long (1300 mm working diameter)', description: 'Longer arms and rods: wider workspace, lower speed.', reachMm: 200, capacityKg: -0.3 }] },
            { id: 'drive', label: 'Motors and gearboxes', kind: 'drive', options: [{ id: 'standard', label: 'Standard drives', description: 'Standard arm motors.', capacityKg: 1 }, { id: 'heavy', label: 'High-torque drives', description: 'Larger motors and gearboxes.', capacityKg: 3 }] },
            { id: 'sensors', label: 'Vision', kind: 'sensors', multi: true, options: [{ id: 'camera', label: 'Conveyor tracking camera', description: 'Locates products on the belt.', loadKg: 0 }] },
            { id: 'tool', label: 'End effector', kind: 'end-effector', options: [{ id: 'vacuum-gripper', label: TOOL_LABEL.vac, description: 'Four suction cups.', loadKg: 0.2 }, { id: 'parallel-gripper', label: TOOL_LABEL.par, description: 'Small parallel gripper.', loadKg: 0.35 }] },
            { id: 'payload', label: 'Product', kind: 'module', options: [{ id: 'p01', label: 'Biscuit pack, 0.1 kg', description: 'Practice simulation product.', loadKg: 0.1 }, { id: 'p05', label: 'Pouch, 0.5 kg', description: 'Practice simulation product.', loadKg: 0.5 }, { id: 'p15', label: 'Bottle pack, 1.5 kg', description: 'Practice simulation product.', loadKg: 1.5 }] },
        ],
        defaultConfig: { reach: 'standard', drive: 'standard', sensors: [], tool: 'vacuum-gripper', payload: 'p01' },
        build: buildDelta,
        extraChannels: deltaChannels,
        frontAzimuthDeg: 30,
    };
}

const TOOL_LABEL = { vac: 'Vacuum gripper', par: 'Parallel gripper' };
