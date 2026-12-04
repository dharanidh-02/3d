/**
 * Task 3 Product Teardowns: Collaborative Robot (Cobot), 3D model and operating simulation.
 *
 * A generic power-and-force-limiting cobot. Its six joints are identical drive modules, each with
 * the parts the product hierarchy lists for a cobot joint: frameless torque motor, strain-wave
 * gear (wave generator, flexspline, circular spline), holding brake, absolute encoder and joint
 * electronics (Sector Research §3.5.1, p. 22). The arm layout is a practice Denavit-Hartenberg
 * chain built for this teardown; its forward kinematics come from the System Simulation Lab
 * engine. Lengths, limits, speeds, zone distances, forces and stiffness are Practice simulation
 * values. The research did not read the full safety-limit table, so no real limit is shown.
 *
 * What the simulation shows: power and force limiting (contact force rises with penetration,
 * the robot stops at the configured limit after a reaction time), speed and separation
 * monitoring (reduced speed, then a safety-rated monitored stop as a person comes closer),
 * freedrive hand guiding with taught waypoints, and the wrong-payload protective stop.
 * It is an educational model: it does not perform or replace a risk assessment, does not
 * validate any safety function and does not certify collaborative operation.
 */

import type { SceneModel, ScenePart, Vec3 } from '../../module/scene';
import { SIM_TICK_MS, clamp, pushEvent, type ControlView, type FaultScenario, type ProductSimulation, type Readout, type SimEvent } from '../../module/simulation';
import type { RobotModel } from '../../../system-simulation/engine/robot';
import { forwardKinematics, offsetAlong, toolAxis } from '../../../system-simulation/engine/kinematics';
import { MATERIALS, R, dhChainParts, nodeOf, zUpToScene } from './shared';

const P = 'product-cobot';
const N = {
    root: nodeOf(P, 'M2'),
    structure: nodeOf(P, 'manipulator-and-mechanical-structure'),
    hd: nodeOf(P, 'harmonic-drive'),
    waveGen: nodeOf(P, 'hd-wave-generator'),
    flexspline: nodeOf(P, 'hd-flexspline'),
    circular: nodeOf(P, 'hd-circular-spline'),
    motor: nodeOf(P, 'frameless-torque-motor'),
    brake: nodeOf(P, 'holding-brake'),
    electronics: nodeOf(P, 'joint-electronics'),
    encoder: nodeOf(P, 'absolute-encoder'),
    codeDisc: nodeOf(P, 'enc-code-disc'),
    readHead: nodeOf(P, 'enc-read-head'),
    ft: nodeOf(P, 'force-torque-sensor'),
    controller: nodeOf(P, 'robot-controller'),
    pendant: nodeOf(P, 'teach-pendant'),
    gripper: nodeOf(P, 'adaptive-gripper'),
};

const DEG = Math.PI / 180;
const deg = (r: number) => r / DEG;

/** Practice kinematic layout of a six-joint cobot with an offset wrist. Not any manufacturer's dimensions. */
export const COBOT_MODEL_KIN: RobotModel = {
    id: 'practice-cobot',
    name: 'Practice cobot',
    practiceSimulation: true,
    description: 'Six identical joint modules with an offset wrist, dimensions chosen for teaching.',
    links: [
        { a: 0, alpha: Math.PI / 2, d: 0.16 },
        { a: -0.42, alpha: 0, d: 0 },
        { a: -0.38, alpha: 0, d: 0 },
        { a: 0, alpha: Math.PI / 2, d: 0.13 },
        { a: 0, alpha: -Math.PI / 2, d: 0.1 },
        { a: 0, alpha: 0, d: 0.1 },
    ],
    joints: ['Base', 'Shoulder', 'Elbow', 'Wrist 1', 'Wrist 2', 'Wrist 3'].map((n, k) => ({ id: `j${k + 1}`, name: `J${k + 1} ${n}`, role: `Joint module ${k + 1}.`, min: -180 * DEG, max: 180 * DEG })),
    nominalJointSpeed: 90 * DEG,
    home: [0, -100, 100, -90, -90, 0].map((d) => d * DEG),
};
const KIN = COBOT_MODEL_KIN;

export const COBOT_PRACTICE = {
    ratio: 100,
    /** Distances from the base, metres. */
    reducedZone: 1.6,
    stopZone: 0.9,
    reducedShare: 0.3,
    freedriveShare: 0.25,
    /** Practice contact stiffness of a hand, newtons per metre of penetration. */
    stiffness: 4000,
    contactRadius: 0.1,
    reactionMs: 50,
    gripperKg: 1.5,
    partKg: 3.5,
    defaultForceLimit: 100,
    encoderMismatchRad: 0.05,
};

/* ---------------- 3D model ---------------- */

/** One cobot joint module, coaxial with the joint axis (the parent frame's Z), with its internals visible. */
function jointModule(i: number, parentId: string, size: number, labelled: boolean): ScenePart[] {
    const id = (s: string) => `j${i}-${s}`;
    const r = size;
    const L = size * 2.2;
    return [
        { id: id('module'), parentId, label: `J${i} joint module`, nodeId: N.structure, behaviour: 'pivot', role: `Housing of joint ${i}: motor, gear, brake, encoders and electronics in one unit.`, shape: { kind: 'tube', outer: r, inner: r * 0.92, length: L }, material: 'housing-see-through', rotation: [90, 0, 0], labelled },
        { id: id('motor-stator'), parentId: id('module'), label: `J${i} frameless motor stator`, nodeId: N.motor, behaviour: 'actuator', role: 'Stator ring of the frameless torque motor, fixed in the housing.', shape: { kind: 'tube', outer: r * 0.85, inner: r * 0.62, length: L * 0.3 }, material: 'copper', position: [0, -L * 0.1, 0], glow: { channel: 'motorsOn', material: 'energised' }, explode: [0, -0.06, 0] },
        { id: id('rotor'), parentId: id('module'), label: `J${i} motor rotor`, nodeId: N.motor, behaviour: 'rotating', role: 'Rotor of the frameless motor; turns the wave generator.', position: [0, -L * 0.1, 0], motions: [{ kind: 'rotate', axis: 'y', channel: `m${i}` }], explode: [0, -0.06, 0] },
        { id: id('rotor-ring'), parentId: id('rotor'), label: `J${i} motor rotor`, nodeId: N.motor, behaviour: 'rotating', role: 'Rotor of the frameless motor; turns the wave generator.', shape: { kind: 'tube', outer: r * 0.6, inner: r * 0.4, length: L * 0.28 }, material: 'lamination' },
        { id: id('rotor-mark'), parentId: id('rotor'), label: `J${i} rotor marker`, nodeId: N.motor, behaviour: 'rotating', role: 'Shows the rotor turning.', shape: { kind: 'box', size: [r * 0.2, L * 0.3, r * 0.08] }, material: 'marker', position: [r * 0.5, 0, 0] },
        { id: id('wave-generator'), parentId: id('module'), label: `J${i} wave generator`, nodeId: N.waveGen, behaviour: 'rotating', role: 'Elliptical cam on the motor shaft; it flexes the flexspline as it turns at motor speed.', shape: { kind: 'box', size: [r * 0.9, L * 0.12, r * 0.6] }, material: 'steel', position: [0, L * 0.22, 0], motions: [{ kind: 'rotate', axis: 'y', channel: `m${i}` }], explode: [0, 0.05, 0] },
        { id: id('flexspline'), parentId: id('module'), label: `J${i} flexspline`, nodeId: N.flexspline, behaviour: 'rotating', role: 'Thin flexible cup; it turns slowly as the output of the gear.', shape: { kind: 'tube', outer: r * 0.62, inner: r * 0.55, length: L * 0.2 }, material: 'aluminium', position: [0, L * 0.25, 0], motions: [{ kind: 'rotate', axis: 'y', channel: `q${i}` }], explode: [0, 0.09, 0] },
        { id: id('flex-mark'), parentId: id('flexspline'), label: `J${i} output marker`, nodeId: N.flexspline, behaviour: 'rotating', role: 'Shows the slow gear output.', shape: { kind: 'box', size: [r * 0.12, L * 0.22, r * 0.12] }, material: 'marker', position: [r * 0.6, 0, 0] },
        { id: id('circular-spline'), parentId: id('module'), label: `J${i} circular spline`, nodeId: N.circular, behaviour: 'fixed', role: 'Rigid internal-toothed ring fixed to the housing.', shape: { kind: 'tube', outer: r * 0.8, inner: r * 0.66, length: L * 0.14 }, material: 'joint-cap', position: [0, L * 0.25, 0], explode: [0, 0.13, 0] },
        { id: id('brake'), parentId: id('module'), label: `J${i} holding brake`, nodeId: N.brake, behaviour: 'brake', role: 'Holds the joint while the arm is off; released at start-up.', shape: { kind: 'cylinder', radius: r * 0.55, length: L * 0.06 }, materialBy: { channel: `brake${i}`, materials: ['brake-engaged', 'brake-released'] }, position: [0, -L * 0.32, 0], explode: [0, -0.11, 0] },
        { id: id('code-disc'), parentId: id('module'), label: `J${i} encoder code disc`, nodeId: N.codeDisc, behaviour: 'sensor', role: 'Turns with the joint output; the read head reads its pattern.', shape: { kind: 'cylinder', radius: r * 0.45, length: L * 0.02 }, material: 'encoder-glass', position: [0, -L * 0.4, 0], motions: [{ kind: 'rotate', axis: 'y', channel: `q${i}` }], explode: [0, -0.15, 0] },
        { id: id('read-head'), parentId: id('module'), label: `J${i} encoder read head`, nodeId: N.readHead, behaviour: 'sensor', role: 'Reads the code disc; the two encoders of the joint are compared for safety.', shape: { kind: 'box', size: [r * 0.2, L * 0.05, r * 0.15] }, materialBy: { channel: `enc${i}`, materials: ['led-bad', 'led-good'] }, position: [r * 0.5, -L * 0.4, 0], explode: [0, -0.15, 0] },
        { id: id('electronics'), parentId: id('module'), label: `J${i} joint electronics`, nodeId: N.electronics, behaviour: 'controller', role: 'Drive and safety electronics of the joint: current control and encoder comparison.', shape: { kind: 'box', size: [r * 1.1, L * 0.04, r * 1.1] }, material: 'pcb', position: [0, -L * 0.47, 0], glow: { channel: 'powerOn', material: 'led-good' }, explode: [0, -0.19, 0] },
    ];
}

/** Visible link body of a DH link: along d, then along a, in the joint's frame. */
function linkBody(i: number, radius: number): ScenePart[] {
    const l = KIN.links[i - 1];
    const parts: ScenePart[] = [];
    if (Math.abs(l.d) > 1e-6) parts.push({ id: `link${i}-d`, parentId: `j${i}`, label: `Link ${i}`, nodeId: N.structure, behaviour: 'structure', role: `Link carried by joint ${i}.`, shape: { kind: 'rod', from: [0, 0, 0], to: [0, 0, l.d], radius }, material: 'cobot-paint' });
    if (Math.abs(l.a) > 1e-6) parts.push({ id: `link${i}-a`, parentId: `j${i}`, label: i === 2 ? 'Upper arm' : i === 3 ? 'Forearm' : `Link ${i}`, nodeId: N.structure, behaviour: 'structure', role: `Link carried by joint ${i}.`, shape: { kind: 'rod', from: [0, 0, l.d], to: [l.a, 0, l.d], radius }, material: 'cobot-paint', labelled: i === 2 });
    return parts;
}

/** Practice gripper length from the flange to the fingertip, metres. */
const TOOL_LENGTH = 0.1;

/** Gripper tip in the base frame (Z up), from the forward kinematics of the joint angles. */
export function cobotTip(q: number[]): [number, number, number] {
    const fk = forwardKinematics(KIN, q);
    const p = offsetAlong(fk.position, toolAxis(fk), TOOL_LENGTH);
    return [p[0], p[1], p[2]];
}

const SIZES = [0.07, 0.07, 0.055, 0.045, 0.045, 0.045];

/** Practice hand position: on the program path, halfway between the two approach points. */
export const HAND_POSITION: Vec3 = (() => {
    return cobotTip([0, -60, 90, -120, -90, 0].map((d) => d * DEG));
})();

export const COBOT_MODEL: SceneModel = {
    materials: MATERIALS,
    viewDistance: 3.8,
    target: [-0.6, 0.45, 0],
    provenance:
        'Platform-built 3D geometry on a practice Denavit-Hartenberg chain: each link turns with its joint exactly as the forward kinematics computes. Every joint module is drawn see-through with its motor, strain-wave gear, brake, encoder and electronics as separate parts. Shapes and dimensions are simplified Practice simulation values; this is not a manufacturer CAD model.',
    omissions: [
        'Cables, connectors and seals inside the joints are not drawn.',
        'The second (motor-side) encoder of each joint is not drawn separately; the read head stands for the encoder pair.',
        'The person, the hand and the floor zones are practice equipment. Speed and separation monitoring needs an external sensor such as a safety scanner, which is not part of this product.',
        'No collision geometry: contact is computed only between the tool and the practice hand.',
    ],
    parts: [
        { id: 'robot', parentId: null, label: 'Cobot system', nodeId: N.root, behaviour: 'structure', role: 'Carries the arm and its equipment.', rotation: [-90, 0, 0] },
        { id: 'base', parentId: 'robot', label: 'Base mount', nodeId: N.structure, behaviour: 'structure', role: 'Bolted to the table; carries joint 1.', shape: { kind: 'cylinder', radius: 0.08, length: 0.04 }, material: 'joint-cap', position: [0, 0, 0.02], rotation: [90, 0, 0] },
        ...dhChainParts(KIN, '', 'robot', [[0, 0, 0.12], [-0.1, 0, 0], [-0.1, 0, 0], [0, 0, 0.08], [0, 0, 0.06], [0, 0, 0.06]]),
        ...jointModule(1, 'robot', SIZES[0], false).map((p) => (p.id === 'j1-module' ? { ...p, position: [0, 0, 0.1] as Vec3 } : p)),
        ...[2, 3, 4, 5, 6].flatMap((i) => jointModule(i, `f${i - 1}`, SIZES[i - 1], i === 2)),
        ...[1, 2, 3, 4, 5].flatMap((i) => linkBody(i, i <= 3 ? 0.045 : 0.035)),
        { id: 'flange', parentId: 'j6', label: 'Tool flange', nodeId: N.structure, behaviour: 'rotating', role: 'Turned by joint 6.', shape: { kind: 'cylinder', radius: 0.04, length: 0.015 }, material: 'steel', position: [0, 0, KIN.links[5].d - 0.0075], rotation: [90, 0, 0] },
        { id: 'ft-sensor', parentId: 'f6', label: 'Force-torque sensor', nodeId: N.ft, behaviour: 'sensor', role: 'Measures the force at the tool; it glows with the contact force.', shape: { kind: 'cylinder', radius: 0.04, length: 0.025 }, material: 'aluminium', position: [0, 0, 0.0125], rotation: [90, 0, 0], glow: { channel: 'ftLoad', material: 'led-bad' }, explode: [0, 0, 0.06], labelled: true },
        { id: 'gripper-body', parentId: 'f6', label: 'Adaptive gripper', nodeId: N.gripper, behaviour: 'actuator', role: 'Closes its fingers on the part.', shape: { kind: 'box', size: [0.09, 0.05, 0.04] }, material: 'dark', position: [0, 0, 0.045], explode: [0, 0, 0.12], labelled: true },
        { id: 'finger-a', parentId: 'gripper-body', label: 'Gripper finger', nodeId: N.gripper, behaviour: 'translating', role: 'Closes on the part.', shape: { kind: 'box', size: [0.012, 0.035, 0.06] }, material: 'steel', position: [0.038, 0, 0.045], motions: [{ kind: 'translate', axis: 'x', channel: 'grip', scale: -0.02 }] },
        { id: 'finger-b', parentId: 'gripper-body', label: 'Gripper finger', nodeId: N.gripper, behaviour: 'translating', role: 'Closes on the part.', shape: { kind: 'box', size: [0.012, 0.035, 0.06] }, material: 'steel', position: [-0.038, 0, 0.045], motions: [{ kind: 'translate', axis: 'x', channel: 'grip', scale: 0.02 }] },
        { id: 'carried-part', parentId: 'gripper-body', label: 'Carried part', nodeId: null, behaviour: 'equipment', role: 'Practice workpiece.', shape: { kind: 'box', size: [0.05, 0.05, 0.05] }, material: 'carton', position: [0, 0, 0.065], visibleWhen: 'carrying' },
        { id: 'controller', parentId: 'robot', label: 'Control box', nodeId: N.controller, behaviour: 'controller', role: 'Runs the program and the safety functions; compares the joint encoders and the force estimate with the limits.', shape: { kind: 'box', size: [0.3, 0.2, 0.45] }, material: 'cobot-paint', position: [0.45, 0.55, 0.225], explode: [0.25, 0, 0], labelled: true },
        { id: 'controller-led', parentId: 'controller', label: 'Safety status light', nodeId: N.controller, behaviour: 'indicator', role: 'Green while running normally, red in a protective or emergency stop.', shape: { kind: 'box', size: [0.05, 0.01, 0.03] }, materialBy: { channel: 'statusLight', materials: ['led-off', 'led-good', 'led-warn', 'led-bad'] }, position: [0, -0.105, 0.15] },
        { id: 'teach-pendant', parentId: 'robot', label: 'Teach pendant', nodeId: N.pendant, behaviour: 'controller', role: 'Touch screen for programming, with the emergency stop and the freedrive button.', shape: { kind: 'box', size: [0.25, 0.03, 0.17] }, material: 'dark', position: [0.4, 0.42, 0.55], rotation: [-30, 0, 0], explode: [0, 0, 0.2], labelled: true },
        { id: 'pendant-screen', parentId: 'teach-pendant', label: 'Pendant screen', nodeId: N.pendant, behaviour: 'indicator', role: 'Shows the program.', shape: { kind: 'box', size: [0.18, 0.005, 0.12] }, material: 'screen-on', position: [-0.02, -0.017, 0], glow: { channel: 'powerOn' } },
        { id: 'pendant-estop', parentId: 'teach-pendant', label: 'Pendant emergency stop', nodeId: N.pendant, behaviour: 'controller', role: 'Stops the robot (stop category 1 in the research example).', shape: { kind: 'cylinder', radius: 0.018, length: 0.02 }, material: 'estop-red', position: [0.1, -0.025, 0.05], motions: [{ kind: 'translate', axis: 'y', channel: 'estopPressed', scale: 0.008 }] },
        { id: 'freedrive-button', parentId: 'teach-pendant', label: 'Freedrive button', nodeId: N.pendant, behaviour: 'controller', role: 'Held to guide the arm by hand.', shape: { kind: 'box', size: [0.03, 0.02, 0.04] }, materialBy: { channel: 'freedrive', materials: ['led-off', 'led-good'] }, position: [0.1, 0.02, -0.03] },
        // Practice equipment: a person whose distance is monitored and a hand on the path.
        { id: 'person', parentId: 'robot', label: 'Person (practice)', nodeId: null, behaviour: 'equipment', role: 'A person approaching the robot from the front.', motions: [{ kind: 'translate', axis: 'x', channel: 'personX' }] },
        { id: 'person-body', parentId: 'person', label: 'Person (practice)', nodeId: null, behaviour: 'equipment', role: 'Practice figure.', shape: { kind: 'cylinder', radius: 0.15, length: 1.0 }, material: 'person', position: [0, 0, 0.8], rotation: [90, 0, 0] },
        { id: 'person-head', parentId: 'person', label: 'Person (practice)', nodeId: null, behaviour: 'equipment', role: 'Practice figure.', shape: { kind: 'sphere', radius: 0.11 }, material: 'person', position: [0, 0, 1.42] },
        { id: 'hand', parentId: 'robot', label: 'Hand in the path (practice)', nodeId: null, behaviour: 'equipment', role: 'A hand placed on the robot path to show power and force limiting.', shape: { kind: 'box', size: [0.08, 0.1, 0.03] }, material: 'person', position: HAND_POSITION, visibleWhen: 'handIn' },
    ],
};

/* ---------------- Simulation ---------------- */

export const COBOT_PROGRAM: { name: string; joints: number[]; grip?: 'close' | 'open' }[] = [
    { name: 'Home', joints: [0, -100, 100, -90, -90, 0] },
    { name: 'Above pick', joints: [-40, -60, 90, -120, -90, 0] },
    { name: 'Pick', joints: [-40, -45, 100, -145, -90, 0], grip: 'close' },
    { name: 'Above pick', joints: [-40, -60, 90, -120, -90, 0] },
    { name: 'Above place', joints: [40, -60, 90, -120, -90, 0] },
    { name: 'Place', joints: [40, -45, 100, -145, -90, 0], grip: 'open' },
    { name: 'Above place', joints: [40, -60, 90, -120, -90, 0] },
];

type Zone = 'clear' | 'reduced' | 'stop';
export type CobotFault = 'wrong-payload' | 'encoder-mismatch';

export interface CobotState {
    t: number;
    power: boolean;
    /** Brakes released and joints energised (the arm is "on"). */
    motors: boolean;
    estop: boolean;
    /** Protective stop reason; null when none. */
    protective: string | null;
    /** Remaining reaction time before the arm stands still after a stop was triggered. */
    stoppingMs: number;
    q: number[];
    target: number[];
    /** Second encoder reading of each joint, compared with the first. */
    encoderB: number[];
    running: boolean;
    program: 'demo' | 'taught';
    programIndex: number;
    dwellMs: number;
    grip: number;
    carrying: boolean;
    speed: number;
    freedrive: boolean;
    taught: number[][];
    ssm: boolean;
    personDistance: number;
    zone: Zone;
    handIn: boolean;
    contactForce: number;
    peakForce: number;
    forceLimit: number;
    payloadSet: number;
    fault: CobotFault | null;
    cycles: number;
    cycleStartT: number | null;
    lastCycleMs: number | null;
    events: SimEvent[];
}

const ev = (s: CobotState, text: string, tone?: SimEvent['tone']): CobotState => ({ ...s, events: pushEvent(s.events, s.t, text, tone) });
const live = (s: CobotState) => s.power && s.motors && !s.estop;
const actualPayload = (s: CobotState) => COBOT_PRACTICE.gripperKg + (s.carrying ? COBOT_PRACTICE.partKg : 0);
/** Payload the controller assumes: the gripper, plus the declared part mass while a part is held. */
const assumedPayload = (s: CobotState) => COBOT_PRACTICE.gripperKg + (s.carrying ? s.payloadSet : 0);
const atTarget = (s: CobotState) => s.q.every((v, k) => Math.abs(v - s.target[k]) < 1e-4);
const programPoses = (s: CobotState): { name: string; joints: number[]; grip?: 'close' | 'open' }[] => (s.program === 'taught' && s.taught.length >= 2 ? s.taught.map((q, k) => ({ name: `Taught ${k + 1}`, joints: q.map(deg) })) : COBOT_PROGRAM);
const poseAt = (s: CobotState, k: number) => programPoses(s)[k].joints.map((d) => d * DEG);

function zoneOf(s: CobotState): Zone {
    if (!s.ssm) return 'clear';
    return s.personDistance < COBOT_PRACTICE.stopZone ? 'stop' : s.personDistance < COBOT_PRACTICE.reducedZone ? 'reduced' : 'clear';
}

/** Share of full joint speed allowed now. */
export function cobotSpeedShare(s: CobotState): number {
    if (s.freedrive) return COBOT_PRACTICE.freedriveShare;
    const z = zoneOf(s);
    return z === 'stop' ? 0 : (s.speed / 100) * (z === 'reduced' ? COBOT_PRACTICE.reducedShare : 1);
}

/** Force the controller wrongly attributes to a collision when the payload setting is wrong (Practice simulation model). */
export function falseContactForce(s: CobotState, moving: boolean): number {
    const mismatch = Math.abs(actualPayload(s) - assumedPayload(s));
    return moving ? mismatch * 9.81 * (1 + 2 * cobotSpeedShare(s)) : mismatch * 9.81;
}

function protect(s: CobotState, reason: string): CobotState {
    return ev({ ...s, protective: reason, stoppingMs: COBOT_PRACTICE.reactionMs }, `Protective stop: ${reason}`, 'bad');
}

function cobotStep(s0: CobotState, dt: number): CobotState {
    let s: CobotState = { ...s0, t: s0.t + dt };
    if (!live(s)) return s;
    const zone = zoneOf(s);
    if (zone !== s.zone) {
        const text = zone === 'stop' ? 'Person inside the stop distance: safety-rated monitored stop. The arm stands still, motors stay on.' : zone === 'reduced' ? 'Person inside the reduced-speed zone: speed reduced.' : 'Person clear: full programmed speed.';
        s = ev({ ...s, zone }, text, zone === 'clear' ? 'good' : 'warn');
    }
    const halted = s.protective !== null && s.stoppingMs <= 0;
    if (s.protective !== null && s.stoppingMs > 0) s = { ...s, stoppingMs: Math.max(0, s.stoppingMs - dt) };
    // Program sequencing.
    if (!halted && s.running && !s.freedrive && atTarget(s) && zone !== 'stop') {
        if (s.dwellMs > 0) s = { ...s, dwellMs: Math.max(0, s.dwellMs - dt) };
        else {
            const poses = programPoses(s);
            const wp = poses[s.programIndex];
            if (wp.grip === 'close' && !s.carrying) s = ev({ ...s, grip: 1, carrying: true }, 'Gripper closed on the part.');
            if (wp.grip === 'open' && s.carrying) s = ev({ ...s, grip: 0, carrying: false }, 'Part placed, gripper open.');
            const next = (s.programIndex + 1) % poses.length;
            if (next === 0) s = { ...s, cycles: s.cycles + 1, lastCycleMs: s.cycleStartT === null ? null : s.t - s.cycleStartT, cycleStartT: s.t };
            s = { ...s, programIndex: next, target: poseAt(s, next), dwellMs: 300 };
        }
    }
    if (halted) return s;
    // During the reaction time after a stop is triggered, the arm keeps its last speed.
    const share = s.protective !== null ? Math.max(cobotSpeedShare(s), 0.05) : cobotSpeedShare(s);
    const maxStep = KIN.nominalJointSpeed * share * (dt / 1000);
    const deltas = s.target.map((v, k) => v - s.q[k]);
    const largest = Math.max(...deltas.map(Math.abs));
    const f = largest <= maxStep ? 1 : maxStep / largest;
    const moving = largest > 1e-4 && share > 0;
    const q = s.q.map((v, k) => v + deltas[k] * f);
    const encoderB = q.map((v, k) => (s.fault === 'encoder-mismatch' && k === 2 ? s.encoderB[2] : v));
    s = { ...s, q, encoderB };
    // Power and force limiting: contact force from the penetration into the hand.
    if (s.handIn) {
        const before = cobotTip(s0.q);
        const p = cobotTip(s.q);
        const d = Math.hypot(p[0] - HAND_POSITION[0], p[1] - HAND_POSITION[1], p[2] - HAND_POSITION[2]);
        let force = Math.max(0, COBOT_PRACTICE.contactRadius - d) * COBOT_PRACTICE.stiffness;
        if (force >= s.forceLimit - 1e-9 && s.protective === null) {
            // The limit is detected the moment it is reached; during the reaction time the tool keeps its speed.
            const tipSpeed = Math.hypot(p[0] - before[0], p[1] - before[1], p[2] - before[2]) / (dt / 1000);
            force = s.forceLimit + COBOT_PRACTICE.stiffness * tipSpeed * (COBOT_PRACTICE.reactionMs / 1000);
            s = protect({ ...s, contactForce: force, peakForce: Math.max(s.peakForce, force) }, `contact force reached the ${s.forceLimit} N limit; peak ${force.toFixed(0)} N before the arm stood still`);
            return { ...s, stoppingMs: 0 };
        }
        s = { ...s, contactForce: force, peakForce: Math.max(s.peakForce, force) };
    }
    if (s.protective === null && moving && falseContactForce(s, true) >= s.forceLimit) s = protect(s, 'the estimated external force exceeded the limit, but nothing was touched (check the payload setting)');
    if (s.protective === null && Math.abs(s.q[2] - s.encoderB[2]) > COBOT_PRACTICE.encoderMismatchRad) s = protect(s, 'J3 position deviation between the two joint encoders');
    return s;
}

function cobotAct(s: CobotState, id: string, value?: boolean | number | string): CobotState {
    const jog = /^j([1-6])$/.exec(id);
    if (jog) {
        if (!s.freedrive || !live(s) || s.protective) return s;
        const k = Number(jog[1]) - 1;
        const target = [...s.target];
        target[k] = clamp(Number(value) * DEG, KIN.joints[k].min, KIN.joints[k].max);
        return { ...s, target };
    }
    switch (id) {
        case 'power': {
            const on = value === undefined ? !s.power : !!value;
            if (on === s.power) return s;
            return on ? ev({ ...s, power: true }, 'Power on. The arm is idle with its brakes engaged.') : ev({ ...s, power: false, motors: false, running: false, freedrive: false, target: [...s.q] }, 'Power off: brakes hold every joint.', 'warn');
        }
        case 'motors': {
            const on = value === undefined ? !s.motors : !!value;
            if (!on) return s.motors ? ev({ ...s, motors: false, running: false, freedrive: false, target: [...s.q] }, 'Arm off: brakes engaged.') : s;
            if (!s.power || s.estop || s.motors) return s;
            return ev({ ...s, motors: true, target: [...s.q] }, 'Brakes released: the joints are energised and hold their position.', 'good');
        }
        case 'run': {
            if (!live(s) || s.running || s.protective || s.freedrive) return s;
            return ev({ ...s, running: true, programIndex: 0, target: poseAt(s, 0), dwellMs: 0, cycleStartT: null }, `Program started (${s.program === 'taught' && s.taught.length >= 2 ? 'taught waypoints' : 'demonstration pick and place'}).`, 'good');
        }
        case 'pause':
            return s.running ? ev({ ...s, running: false, target: [...s.q] }, 'Program stopped; the arm holds its position.') : s;
        case 'program':
            return s.running ? s : { ...s, program: value === 'taught' ? 'taught' : 'demo' };
        case 'speed':
            return { ...s, speed: clamp(Math.round(Number(value) || 50), 5, 100) };
        case 'freedrive': {
            const on = value === undefined ? !s.freedrive : !!value;
            if (on === s.freedrive) return s;
            if (on && (!live(s) || s.running || s.protective)) return s;
            return ev({ ...s, freedrive: on, target: [...s.q] }, on ? 'Freedrive held: guide the arm by hand (here, with the joint sliders).' : 'Freedrive released: the arm holds its position.');
        }
        case 'record':
            if (!s.freedrive || s.taught.length >= 6) return s;
            return ev({ ...s, taught: [...s.taught, [...s.q]] }, `Waypoint ${s.taught.length + 1} recorded.`, 'good');
        case 'clear-taught':
            return s.taught.length ? ev({ ...s, taught: [], program: 'demo' }, 'Taught waypoints cleared.') : s;
        case 'ssm':
            return { ...s, ssm: value === undefined ? !s.ssm : !!value };
        case 'person':
            return { ...s, personDistance: clamp(Number(value) || 2.5, 0.5, 2.5) };
        case 'hand': {
            const on = value === undefined ? !s.handIn : !!value;
            return on === s.handIn ? s : ev({ ...s, handIn: on, contactForce: on ? s.contactForce : 0 }, on ? 'A hand was placed on the path between the pick and place points.' : 'Hand removed.');
        }
        case 'force-limit':
            return { ...s, forceLimit: clamp(Math.round(Number(value) || COBOT_PRACTICE.defaultForceLimit), 50, 200) };
        case 'payload':
            return { ...s, payloadSet: clamp(Math.round((Number(value) || 0) * 10) / 10, 0, 8) };
        case 'estop':
            return s.estop ? s : ev({ ...s, estop: true, motors: false, running: false, freedrive: false, target: [...s.q] }, 'Emergency stop: the arm stops and its brakes engage.', 'bad');
        case 'estop-release':
            return s.estop ? ev({ ...s, estop: false }, 'Emergency stop released. Release the brakes again to continue.') : s;
        case 'reset': {
            if (s.estop) return ev(s, 'Reset refused: release the emergency stop first.', 'warn');
            if (!s.protective) return s;
            if (s.handIn && s.contactForce > 0) return ev(s, 'Clear refused: the tool still presses on the hand. Remove the hand first.', 'warn');
            return ev({ ...s, protective: null, stoppingMs: 0, running: false, target: [...s.q], encoderB: [...s.q], peakForce: 0 }, 'Protective stop cleared. Start the program again.');
        }
        default:
            return s;
    }
}

const FAULTS: FaultScenario[] = [
    {
        id: 'wrong-payload',
        name: 'Wrong payload setting',
        symptoms: 'The cobot makes protective stops while carrying a part at higher speed, although nothing was touched.',
        causePartIds: ['gripper-body', 'controller'],
        diagnosis: ['Read the stop message: an external force was estimated, but no contact happened.', 'Note when it happens: only with the part, only at speed.', 'Weigh the gripper and the part and compare with the payload setting.', 'Enter the real payload, then run the program again.'],
        remedy: 'Set the part payload to the real part mass (here 3.5 kg), so the controller expects the right load while the part is held.',
        evidence: 'Verified',
        source: `${R('10', 76)}; ${R('3.5.3', 26)}`,
    },
    {
        id: 'encoder-mismatch',
        name: 'Joint encoders disagree',
        symptoms: 'The cobot stops with a position deviation on J3 as soon as the elbow moves.',
        causePartIds: ['j3-read-head', 'j3-code-disc'],
        diagnosis: ['Read which joint reports the deviation.', 'Compare the two encoder readings of that joint.', 'Inspect the read head and code disc of the joint.', 'Replace the joint module or encoder as the manufacturer prescribes.'],
        remedy: 'Repair the J3 encoder and clear the stop.',
        evidence: 'Inferred',
        source: `${R('3.5.1', 22)} (dual encoders in each joint)`,
    },
];

function controls(s: CobotState): ControlView[] {
    const runReason = !s.power ? 'Switch the power on first.' : !s.motors ? 'Release the brakes first.' : s.estop ? 'Release the emergency stop.' : s.protective ? 'Clear the protective stop first.' : s.freedrive ? 'Release freedrive first.' : s.running ? 'Running.' : null;
    const fdReason = !live(s) ? 'Release the brakes first.' : s.running ? 'Stop the program first.' : s.protective ? 'Clear the protective stop first.' : null;
    return [
        { id: 'power', label: 'Power', kind: 'toggle', group: 'Start-up', value: s.power, disabledReason: null },
        { id: 'motors', label: 'Brakes released (arm on)', kind: 'toggle', group: 'Start-up', value: s.motors, disabledReason: s.motors ? null : !s.power ? 'Switch the power on first.' : s.estop ? 'Release the emergency stop.' : null },
        { id: 'program', label: 'Program', kind: 'choice', group: 'Program', value: s.program, options: [{ id: 'demo', label: 'Demonstration' }, { id: 'taught', label: `Taught (${s.taught.length})` }], disabledReason: s.running ? 'Stop the program first.' : null },
        { id: 'run', label: 'Play', kind: 'button', group: 'Program', disabledReason: runReason },
        { id: 'pause', label: 'Stop program', kind: 'button', group: 'Program', disabledReason: s.running ? null : 'Not running.' },
        { id: 'speed', label: 'Program speed', kind: 'slider', group: 'Program', value: s.speed, min: 5, max: 100, step: 5, unit: '%', disabledReason: null, practice: true },
        { id: 'freedrive', label: 'Hold freedrive', kind: 'toggle', group: 'Hand guiding', value: s.freedrive, disabledReason: s.freedrive ? null : fdReason },
        ...KIN.joints.map((j, k): ControlView => ({ id: `j${k + 1}`, label: j.name, kind: 'slider', group: 'Hand guiding', value: Math.round(deg(s.target[k])), min: -180, max: 180, step: 1, unit: '°', disabledReason: s.freedrive ? null : 'Hold freedrive to guide the arm.', practice: true })),
        { id: 'record', label: 'Record waypoint', kind: 'button', group: 'Hand guiding', disabledReason: !s.freedrive ? 'Hold freedrive first.' : s.taught.length >= 6 ? 'Six waypoints recorded.' : null },
        { id: 'clear-taught', label: 'Clear taught waypoints', kind: 'button', group: 'Hand guiding', disabledReason: s.taught.length ? null : 'Nothing recorded.' },
        { id: 'ssm', label: 'Speed and separation monitoring', kind: 'toggle', group: 'Collaborative safety', value: s.ssm, disabledReason: null },
        { id: 'person', label: 'Person distance', kind: 'slider', group: 'Collaborative safety', value: s.personDistance, min: 0.5, max: 2.5, step: 0.1, unit: 'm', disabledReason: null, practice: true },
        { id: 'hand', label: 'Hand on the path', kind: 'toggle', group: 'Collaborative safety', value: s.handIn, disabledReason: null },
        { id: 'force-limit', label: 'Force limit', kind: 'slider', group: 'Collaborative safety', value: s.forceLimit, min: 50, max: 200, step: 10, unit: 'N', disabledReason: null, practice: true },
        { id: 'payload', label: 'Part payload setting', kind: 'slider', group: 'Collaborative safety', value: s.payloadSet, min: 0, max: 8, step: 0.5, unit: 'kg', disabledReason: null, practice: true },
        { id: 'estop', label: 'Emergency stop', kind: 'button', group: 'Stops', danger: true, disabledReason: s.estop ? 'Already pressed.' : null },
        { id: 'estop-release', label: 'Release emergency stop', kind: 'button', group: 'Stops', disabledReason: s.estop ? null : 'Not pressed.' },
        { id: 'reset', label: 'Clear protective stop', kind: 'button', group: 'Stops', disabledReason: s.protective || s.estop ? null : 'No stop to clear.' },
    ];
}

function stateName(s: CobotState): string {
    if (s.estop) return 'Emergency stop';
    if (!s.power) return 'Off';
    if (!s.motors) return 'Idle, brakes engaged';
    if (s.protective) return s.stoppingMs > 0 ? 'Stopping (protective stop)' : 'Protective stop';
    if (s.freedrive) return 'Freedrive (hand guiding)';
    if (s.running && zoneOf(s) === 'stop') return 'Safety-rated monitored stop';
    if (s.running) return zoneOf(s) === 'reduced' ? 'Running at reduced speed' : 'Running';
    return 'Ready, holding position';
}

function readouts(s: CobotState): Readout[] {
    const p = cobotTip(s.q).map((v) => v * 1000);
    const zone = zoneOf(s);
    const name = stateName(s);
    return [
        { label: 'Operating state', value: name, tone: s.estop || s.protective ? 'bad' : name.startsWith('Safety-rated') || name.includes('reduced') ? 'warn' : s.motors ? 'good' : undefined },
        { label: 'Allowed speed', value: `${Math.round(cobotSpeedShare(s) * 100)}% of full speed`, practice: true },
        { label: 'Separation zone', value: !s.ssm ? 'Monitoring off' : zone === 'stop' ? 'Stop distance' : zone === 'reduced' ? 'Reduced-speed zone' : 'Clear', tone: zone === 'stop' ? 'bad' : zone === 'reduced' ? 'warn' : undefined },
        { label: 'Person distance', value: `${s.personDistance.toFixed(1)} m`, practice: true },
        { label: 'Contact force (peak)', value: `${s.contactForce.toFixed(0)} N (${s.peakForce.toFixed(0)} N)`, tone: s.contactForce >= s.forceLimit ? 'bad' : s.contactForce > 0 ? 'warn' : undefined, practice: true },
        { label: 'Force limit', value: `${s.forceLimit} N`, practice: true },
        { label: 'Payload: assumed / actual', value: `${assumedPayload(s).toFixed(1)} / ${actualPayload(s).toFixed(1)} kg`, tone: Math.abs(assumedPayload(s) - actualPayload(s)) > 0.5 ? 'warn' : undefined, practice: true },
        { label: 'Gripper tip position (forward kinematics)', value: `X ${p[0].toFixed(0)}, Y ${p[1].toFixed(0)}, Z ${p[2].toFixed(0)} mm`, practice: true },
        { label: 'Joint angles', value: s.q.map((v, k) => `J${k + 1} ${deg(v).toFixed(0)}°`).join(', '), practice: true },
        { label: 'Cycles completed', value: `${s.cycles}${s.lastCycleMs !== null ? `, last ${(s.lastCycleMs / 1000).toFixed(1)} s` : ''}`, practice: true },
        { label: 'Stop', value: s.estop ? 'Emergency stop pressed' : (s.protective ?? 'None'), tone: s.estop || s.protective ? 'bad' : 'good' },
    ];
}

function channels(s: CobotState): Record<string, number> {
    const out: Record<string, number> = {
        powerOn: s.power ? 1 : 0,
        motorsOn: live(s) ? 0.5 : 0,
        freedrive: s.freedrive ? 1 : 0,
        estopPressed: s.estop ? -1 : 0,
        grip: s.grip,
        carrying: s.carrying ? 1 : 0,
        personX: -s.personDistance,
        handIn: s.handIn ? 1 : 0,
        ftLoad: clamp(s.contactForce / Math.max(1, s.forceLimit), 0, 1),
        statusLight: !s.power ? 0 : s.estop || s.protective ? 3 : zoneOf(s) !== 'clear' && s.running ? 2 : 1,
    };
    s.q.forEach((v, k) => {
        out[`q${k + 1}`] = v;
        out[`m${k + 1}`] = v * COBOT_PRACTICE.ratio;
        out[`brake${k + 1}`] = live(s) ? 1 : 0;
        out[`enc${k + 1}`] = s.fault === 'encoder-mismatch' && k === 2 ? 0 : 1;
    });
    return out;
}

const circle = (r: number): [number, number][] => Array.from({ length: 48 }, (_, k) => [Math.cos((k / 48) * 2 * Math.PI) * r, Math.sin((k / 48) * 2 * Math.PI) * r]);

function overlays(s: CobotState) {
    const tcp = zUpToScene(cobotTip(s.q));
    return [
        ...(s.ssm
            ? [
                  { kind: 'floor-polygon' as const, id: 'reduced-zone', points: circle(COBOT_PRACTICE.reducedZone), tone: 'warn' as const, opacity: 0.12 },
                  { kind: 'floor-polygon' as const, id: 'stop-zone', points: circle(COBOT_PRACTICE.stopZone), tone: 'bad' as const, opacity: 0.16, height: 0.004 },
              ]
            : []),
        { kind: 'points' as const, id: 'tcp', points: [tcp], tone: (s.contactForce > 0 ? 'bad' : 'accent') as 'bad' | 'accent', size: 0.03 },
    ];
}

function partStatus(s: CobotState): Record<string, string> {
    const out: Record<string, string> = {};
    s.q.forEach((v, k) => {
        const i = k + 1;
        out[`j${i}-wave-generator`] = `Turning with the motor: ${(deg(v * COBOT_PRACTICE.ratio) / 360).toFixed(1)} turns from zero.`;
        out[`j${i}-flexspline`] = `Output at ${deg(v).toFixed(1)}°: one turn per ${COBOT_PRACTICE.ratio} motor turns (Practice simulation ratio).`;
        out[`j${i}-brake`] = live(s) ? 'Released.' : 'Engaged: holding the joint.';
        out[`j${i}-read-head`] = s.fault === 'encoder-mismatch' && k === 2 ? `Second reading stuck at ${deg(s.encoderB[2]).toFixed(1)}°, first reads ${deg(v).toFixed(1)}°.` : `Both readings ${deg(v).toFixed(1)}°.`;
        out[`j${i}-motor-stator`] = live(s) ? 'Energised.' : 'Off.';
    });
    out['ft-sensor'] = `Measuring ${s.contactForce.toFixed(0)} N at the tool.`;
    out['gripper-body'] = s.carrying ? `Holding the part; tool plus part ${actualPayload(s).toFixed(1)} kg.` : `Open; gripper ${COBOT_PRACTICE.gripperKg} kg.`;
    out['controller'] = stateName(s);
    out['freedrive-button'] = s.freedrive ? 'Held.' : 'Released.';
    return out;
}

/** Peak contact force when the arm runs into the hand at a given program speed. Measured by running the simulation. */
export function measureContactPeak(speed: number): number {
    let s = COBOT_SIM.initial();
    for (const [id, v] of [['power', true], ['motors', true], ['ssm', false], ['speed', speed], ['hand', true], ['run']] as [string, boolean | number | string | undefined][]) s = COBOT_SIM.act(s, id, v);
    for (let t = 0; t < 120000 && !(s.protective && s.stoppingMs <= 0); t += SIM_TICK_MS) s = COBOT_SIM.step(s, SIM_TICK_MS);
    return s.peakForce;
}

/** Cycle time with a person standing at a distance, with monitoring on. */
export function measureCobotCycle(personDistance: number): number {
    let s = COBOT_SIM.initial();
    for (const [id, v] of [['power', true], ['motors', true], ['person', personDistance], ['speed', 100], ['run']] as [string, boolean | number | string | undefined][]) s = COBOT_SIM.act(s, id, v);
    for (let t = 0; t < 600000; t += SIM_TICK_MS) {
        s = COBOT_SIM.step(s, SIM_TICK_MS);
        if (s.cycles >= 2 && s.lastCycleMs !== null) return s.lastCycleMs;
    }
    return Infinity;
}

export const COBOT_SIM: ProductSimulation<CobotState> = {
    id: 'cobot',
    title: 'Collaborative robot operating simulation',
    disclaimer:
        'Educational simulation, not a safety tool. It shows how power and force limiting, speed and separation monitoring, the monitored stop and hand guiding behave, with Practice simulation distances, forces and speeds. It does not perform a risk assessment, validate a safety function or certify collaborative operation; real limits come from the application risk assessment and the manufacturer.',
    initial: () => ({
        t: 0,
        power: false,
        motors: false,
        estop: false,
        protective: null,
        stoppingMs: 0,
        q: [...KIN.home],
        target: [...KIN.home],
        encoderB: [...KIN.home],
        running: false,
        program: 'demo',
        programIndex: 0,
        dwellMs: 0,
        grip: 0,
        carrying: false,
        speed: 60,
        freedrive: false,
        taught: [],
        ssm: true,
        personDistance: 2.2,
        zone: 'clear',
        handIn: false,
        contactForce: 0,
        peakForce: 0,
        forceLimit: COBOT_PRACTICE.defaultForceLimit,
        payloadSet: COBOT_PRACTICE.partKg,
        fault: null,
        cycles: 0,
        cycleStartT: null,
        lastCycleMs: null,
        events: [],
    }),
    step: cobotStep,
    act: cobotAct,
    controls,
    readouts,
    channels,
    overlays,
    events: (s) => s.events,
    partStatus,
    faults: FAULTS,
    injectFault: (s, id) => {
        if (id === 'wrong-payload') return ev({ ...s, payloadSet: 0, speed: 100, fault: null }, 'A fault was introduced.', 'warn');
        if (id === 'encoder-mismatch') return ev({ ...s, fault: 'encoder-mismatch', encoderB: [...s.q] }, 'A fault was introduced.', 'warn');
        return ev({ ...s, fault: null, encoderB: [...s.q], payloadSet: COBOT_PRACTICE.partKg }, 'Fault repaired.', 'good');
    },
    activeFault: (s) => s.fault ?? (Math.abs(s.payloadSet - COBOT_PRACTICE.partKg) > 0.5 ? 'wrong-payload' : null),
    optimise: [
        {
            id: 'speed',
            title: 'Speed and contact force',
            question: 'How does the program speed change the peak force on a hand in the path?',
            controlId: 'speed',
            unit: '% speed',
            values: [20, 40, 60, 100],
            run: (v) => [{ label: 'Peak contact force', value: `${measureContactPeak(v).toFixed(0)} N` }],
        },
        {
            id: 'person',
            title: 'Separation and cycle time',
            question: 'How much cycle time does a person standing near the robot cost?',
            controlId: 'person',
            unit: 'm from the base',
            values: [2.5, 1.2],
            run: (v) => [{ label: 'Cycle time at 100% speed', value: `${(measureCobotCycle(v) / 1000).toFixed(1)} s` }],
        },
    ],
    relationships: [
        'Each joint module turns its strain-wave gear from the motor: the wave generator turns at motor speed, the flexspline output much more slowly.',
        'Two encoders per joint are compared; if they disagree the cobot stops.',
        'The tool position is the forward kinematics of the six joint angles.',
        'Power and force limiting: the contact force grows as the tool presses in; at the force limit the cobot stops, and the faster it moved the higher the peak force before it stands still.',
        'Speed and separation monitoring: as a person comes closer the speed is reduced, then the arm holds still in a safety-rated monitored stop and resumes when the person moves away.',
        'Freedrive lets the arm be guided by hand; recorded waypoints become a program.',
        'The controller estimates external force from the motor effort and the payload setting, so a wrong payload looks like a collision.',
    ],
};
