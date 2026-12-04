/**
 * Task 3 Product Teardowns: Servo Motor (proof of concept), 3D model and operating simulation.
 *
 * Configuration modelled: a permanent-magnet AC servo motor with surface magnets, a rear
 * absolute encoder and the optional spring-applied holding brake ("braked motor variant").
 * Every part and its location come from the Parts Explorer servo-motor internal parts:
 * housing and endbells, laminated stator, 3-phase windings, rotor core, magnets, shaft, front
 * and rear bearings, holding brake between the rear bearing and the encoder, and the encoder on
 * the rear shaft extension. Not modelled: a cooling fan (no record says this motor has one),
 * thermal sensor internals, and the drive electronics (they are a separate component).
 *
 * The simulation is a simplified educational model: a first-order speed response to the drive
 * command, mechanical braking by the spring-applied brake, and an encoder that reads the shaft
 * angle. It does not compute electromagnetic fields, torque from currents, or temperature.
 * Speeds, time constants and encoder counts are Practice simulation values.
 */

import type { SceneModel, ScenePart } from '../../module/scene';
import { SIM_TICK_MS, approach, clamp, pushEvent, runFor, type ControlView, type FaultScenario, type ProductSimulation, type Readout, type SimEvent } from '../../module/simulation';
import { ENGINEERING_MATERIALS, MATERIALS, R, arcSegment, circlePts, nodeOf, ribbedRoundedSquare, roundedRect, slottedBore } from './shared';

const P = 'product-servo-motor';
const N = {
    motor: nodeOf(P, 'servo-motor'),
    housing: nodeOf(P, 'servo-housing'),
    stator: nodeOf(P, 'servo-stator'),
    windings: nodeOf(P, 'servo-windings'),
    rotor: nodeOf(P, 'servo-rotor'),
    magnets: nodeOf(P, 'servo-magnets'),
    shaft: nodeOf(P, 'servo-shaft'),
    bearings: nodeOf(P, 'servo-bearings'),
    brake: nodeOf(P, 'servo-brake-assembly'),
    encoder: nodeOf(P, 'servo-encoder-unit'),
};

/* ---------------- 3D model ---------------- */

// The motor frame is turned so its local Y axis is the motor axis, pointing to the output (+X in the scene).
// Local -X is up, local Z is towards the viewer's side of the motor.
//
// Exploded view: the housing lifts straight up with its connectors, the front flange slides forward
// along the axis, the rotor is withdrawn sideways with its shaft, bearings, brake disc and code disc,
// and the stationary rear parts (endbell, brake coil, armature, encoder read head and board, rear
// cover) slide off the back along the axis in their assembly order.
const ROTOR_OUT: [number, number, number] = [0, 0, 1.35];
const HOUSING_UP = -1.25;

const XRAY = (opaque: string, clear: string) => ({ channel: 'xray', materials: [opaque, clear] });

const magnet = (i: number): ScenePart => {
    const c = i * 90;
    const a = (c * Math.PI) / 180;
    return {
        id: `magnet-${i + 1}`,
        parentId: 'rotating-assembly',
        label: `Permanent magnet ${i + 1} (${i % 2 ? 'S' : 'N'} pole)`,
        nodeId: N.magnets,
        behaviour: 'rotating',
        role: 'Arc-shaped surface magnet bonded to the rotor; turns with the rotor and provides its constant field.',
        shape: { kind: 'extrude', outline: arcSegment(0.281, 0.315, c, 70), depth: 0.84, bevel: 0.004 },
        material: i % 2 ? 'magnet-s' : 'magnet-n',
        explode: [Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14],
        labelled: i === 0,
    };
};

// Six coil sides in six stator slots, at 30° + 60° k.
const SLOTS = [30, 90, 150, 210, 270, 330];
const slot = (i: number): ScenePart => {
    const a = (SLOTS[i] * Math.PI) / 180;
    return {
        id: `winding-coil-${i + 1}`,
        parentId: 'windings',
        label: `Winding coil side ${i + 1} (phase ${'UVW'[i % 3]})`,
        nodeId: N.windings,
        behaviour: 'actuator',
        role: 'Copper coil side in a stator slot; carries phase current when the drive energises the stator.',
        shape: { kind: 'cylinder', radius: 0.042, length: 0.98, segments: 20 },
        material: 'winding-copper',
        position: [Math.cos(a) * 0.395, 0, Math.sin(a) * 0.395],
        glow: { channel: `phase${'UVW'[i % 3]}`, material: 'energised' },
    };
};

/** A ball bearing: outer race (fixed in the endbell), ball ring, and inner race (on the shaft, turning with it). */
const bearing = (o: { id: string; label: string; y: number; outer: number; labelled?: boolean }): ScenePart[] => {
    const k = o.outer / 0.15;
    return [
        { id: o.id, parentId: 'motor-frame', label: `${o.label} (outer race)`, nodeId: N.bearings, behaviour: 'fixed', role: `Outer ring of the ${o.label.toLowerCase()}, pressed into the endbell; the balls roll inside it and keep the air gap even.`, shape: { kind: 'lathe', profile: [[0.125 * k, -0.035 * k], [0.15 * k, -0.035 * k], [0.15 * k, 0.035 * k], [0.125 * k, 0.035 * k], [0.118 * k, 0], [0.125 * k, -0.035 * k]], segments: 48 }, material: 'bearing-steel', position: [0, o.y, 0], explode: ROTOR_OUT, labelled: o.labelled },
        { id: `${o.id}-balls`, parentId: 'motor-frame', label: `${o.label} (rolling elements)`, nodeId: N.bearings, behaviour: 'fixed', role: 'The balls between the races. Drawn as one ring, not as separate balls.', shape: { kind: 'torus', radius: 0.112 * k, tube: 0.017 * k }, material: 'bearing-steel', rotation: [90, 0, 0], position: [0, o.y, 0], explode: ROTOR_OUT },
        { id: `${o.id}-inner`, parentId: 'rotating-assembly', label: `${o.label} (inner race)`, nodeId: N.bearings, behaviour: 'rotating', role: 'Inner ring, a press fit on the shaft seat; it turns with the shaft.', shape: { kind: 'lathe', profile: [[0.084 * k, -0.035 * k], [0.1 * k, -0.035 * k], [0.106 * k, 0], [0.1 * k, 0.035 * k], [0.084 * k, 0.035 * k], [0.084 * k, -0.035 * k]], segments: 48 }, material: 'bearing-steel', position: [0, o.y, 0] },
    ];
};

/** A round angled-style connector on top of the housing: socket flange, shell and knurled coupling ring. */
const connector = (o: { id: string; label: string; role: string; y: number; scale: number; labelled?: boolean }): ScenePart[] => [
    { id: o.id, parentId: 'motor-frame', label: o.label, nodeId: N.motor, behaviour: 'fixed', role: o.role, shape: { kind: 'lathe', profile: [[0, 0.03], [0.095, 0.03], [0.095, 0.2], [0.085, 0.235], [0, 0.235]], segments: 40 }, material: 'connector-body', position: [-0.585, o.y, 0], rotation: [0, 0, 90], scale: o.scale, explode: [HOUSING_UP - 0.3, 0, 0], labelled: o.labelled },
    { id: `${o.id}-flange`, parentId: o.id, label: `${o.label}: socket flange`, nodeId: N.motor, behaviour: 'fixed', role: 'Square socket flange screwed to the housing; the cable plug mates with the socket inside.', shape: { kind: 'extrude', outline: roundedRect(0.26, 0.26, 0.03), depth: 0.03, bevel: 0.006 }, material: 'connector-metal', position: [0, 0.015, 0] },
    { id: `${o.id}-ring`, parentId: o.id, label: `${o.label}: coupling ring`, nodeId: N.motor, behaviour: 'fixed', role: 'Knurled threaded ring that locks the cable plug on the socket.', shape: { kind: 'cylinder', radius: 0.108, length: 0.075, segments: 18 }, material: 'connector-metal', position: [0, 0.15, 0] },
];

const COVER_SCREWS: [number, number][] = [
    [0.34, 0.34],
    [-0.34, 0.34],
    [-0.34, -0.34],
    [0.34, -0.34],
];

export const SERVO_MODEL: SceneModel = {
    materials: { ...MATERIALS, ...ENGINEERING_MATERIALS },
    viewDistance: 4.4,
    target: [0.1, 0, 0],
    provenance:
        'Platform-built 3D geometry: each documented internal part is a separate mesh with its own position, parent and motion, drawn from turned profiles, extruded outlines and simple solids. The configuration follows the Parts Explorer record of a permanent-magnet AC servo motor; the proportions are a generic educational design. It is not a manufacturer CAD model and carries no manufacturer dimensions. Use X-ray or the section tool to see inside.',
    omissions: [
        'No cooling fan: no record for this motor includes one.',
        'Thermal sensor leads are shown only as part of the feedback connector; the sensor itself is not drawn.',
        'Bearing balls are drawn as one ring, and stator laminations, slot insulation and winding wire are not drawn individually.',
        'Brake springs and the encoder optics are inside the parts shown and are not drawn separately.',
        'The servo drive (amplifier) is a separate component: it appears only as test-bench equipment in the industrial environment and as the control panel.',
        'The rating plate is blank: no manufacturer, type or rating data is shown, because none is recorded.',
    ],
    parts: [
        { id: 'motor-frame', parentId: null, label: 'Motor assembly', nodeId: N.motor, behaviour: 'structure', role: 'Carries every part of the motor.', rotation: [0, 0, -90] },
        // Housing, endbells and covers
        { id: 'housing', parentId: 'motor-frame', label: 'Finned housing', nodeId: N.housing, behaviour: 'fixed', role: 'Encloses the motor, conducts stator heat to ambient through its ribs and provides sealing.', shape: { kind: 'extrude', outline: ribbedRoundedSquare(1.12, 0.17, 3, 0.028, 0.07), holes: [circlePts(0.5, 64)], depth: 1.44, bevel: 0.012 }, materialBy: XRAY('body-paint', 'housing-see-through'), explode: [HOUSING_UP, 0, 0], labelled: true },
        { id: 'rating-plate', parentId: 'housing', label: 'Rating plate (blank)', nodeId: N.housing, behaviour: 'fixed', role: 'Where the type and ratings are marked. Blank here: the platform shows no manufacturer data.', shape: { kind: 'box', size: [0.34, 0.56, 0.008] }, material: 'rating-plate', position: [0.02, 0.05, 0.594], visibleWhen: 'opaque' },
        { id: 'front-endbell', parentId: 'motor-frame', label: 'Front endbell and mounting flange', nodeId: N.housing, behaviour: 'fixed', role: 'Holds the front bearing and bolts the motor to the machine through its four holes.', shape: { kind: 'extrude', outline: roundedRect(1.3, 1.3, 0.1), holes: [circlePts(0.152, 40), ...COVER_SCREWS.map(([x, z]) => circlePts(0.055, 20, x * 1.47, z * 1.47))], depth: 0.14, bevel: 0.01 }, material: 'flange-alloy', position: [0, 0.79, 0], explode: [0, 0.95, 0], labelled: true },
        { id: 'flange-pilot', parentId: 'front-endbell', label: 'Flange centring spigot', nodeId: N.housing, behaviour: 'fixed', role: 'Machined ring that centres the motor in the machine bore, so the shaft lines up with what it drives.', shape: { kind: 'tube', outer: 0.42, inner: 0.152, length: 0.05, segments: 64 }, material: 'machined', position: [0, 0.095, 0] },
        { id: 'shaft-seal', parentId: 'front-endbell', label: 'Shaft seal', nodeId: N.housing, behaviour: 'fixed', role: 'Rubber lip seal round the shaft that keeps dust and liquids out of the front bearing.', shape: { kind: 'tube', outer: 0.15, inner: 0.077, length: 0.04, segments: 40 }, material: 'seal-rubber', position: [0, 0.1, 0] },
        { id: 'rear-endbell', parentId: 'motor-frame', label: 'Rear endbell', nodeId: N.housing, behaviour: 'fixed', role: 'Closes the rear of the housing and holds the rear bearing.', shape: { kind: 'extrude', outline: roundedRect(1.12, 1.12, 0.17), holes: [circlePts(0.132, 40)], depth: 0.08, bevel: 0.008 }, materialBy: XRAY('body-paint', 'housing-see-through'), position: [0, -0.76, 0], explode: [0, -0.7, 0] },
        { id: 'rear-cover', parentId: 'motor-frame', label: 'Rear cover', nodeId: N.housing, behaviour: 'fixed', role: 'Covers the brake and encoder on the rear shaft extension.', shape: { kind: 'extrude', outline: roundedRect(0.9, 0.9, 0.13), holes: [circlePts(0.37, 56)], depth: 0.36, bevel: 0.01 }, materialBy: XRAY('body-paint', 'cover-see-through'), position: [0, -0.98, 0], explode: [0, -1.75, 0] },
        { id: 'rear-cover-cap', parentId: 'rear-cover', label: 'Rear cover end plate', nodeId: N.housing, behaviour: 'fixed', role: 'Closes the rear cover; removed to reach the encoder.', shape: { kind: 'extrude', outline: roundedRect(0.9, 0.9, 0.13), depth: 0.035, bevel: 0.008 }, materialBy: XRAY('body-paint', 'cover-see-through'), position: [0, -0.1975, 0] },
        ...COVER_SCREWS.map(([x, z], i): ScenePart => ({ id: `rear-cover-screw-${i + 1}`, parentId: 'rear-cover', label: `Rear cover screw ${i + 1}`, nodeId: N.housing, behaviour: 'fixed', role: 'Cap screw that holds the rear cover and its end plate to the rear endbell.', shape: { kind: 'cylinder', radius: 0.032, length: 0.03, segments: 6 }, material: 'black-oxide', position: [x, -0.23, z] })),
        ...connector({ id: 'power-connector', label: 'Power connector (3-phase)', role: 'Brings the 3-phase PWM currents from the servo drive to the windings.', y: 0.33, scale: 1, labelled: true }),
        ...connector({ id: 'feedback-connector', label: 'Feedback and thermal sensor connector', role: 'Carries the encoder signal and the thermal sensor leads to the drive.', y: -0.33, scale: 0.8 }),
        // Stator
        { id: 'stator-core', parentId: 'motor-frame', label: 'Laminated stator core', nodeId: N.stator, behaviour: 'fixed', role: 'Stationary magnetic path with six slots that hold the winding coils. It never turns.', shape: { kind: 'extrude', outline: circlePts(0.49, 72), holes: [slottedBore(0.33, 0.448, SLOTS, 9)], depth: 0.96, bevel: 0.006 }, material: 'electrical-steel', labelled: true },
        { id: 'windings', parentId: 'motor-frame', label: '3-phase windings', nodeId: N.windings, behaviour: 'actuator', role: 'Carry the phase currents that make the rotating magnetic field.' },
        { id: 'end-turns-front', parentId: 'windings', label: 'Winding end turns (front)', nodeId: N.windings, behaviour: 'actuator', role: 'Where the coils turn round at the front of the stator.', shape: { kind: 'torus', radius: 0.395, tube: 0.058 }, material: 'winding-copper', rotation: [90, 0, 0], position: [0, 0.52, 0], glow: { channel: 'statorEnergy', material: 'energised' }, labelled: true },
        { id: 'end-turns-rear', parentId: 'windings', label: 'Winding end turns (rear)', nodeId: N.windings, behaviour: 'actuator', role: 'Where the coils turn round at the rear of the stator.', shape: { kind: 'torus', radius: 0.395, tube: 0.058 }, material: 'winding-copper', rotation: [90, 0, 0], position: [0, -0.52, 0], glow: { channel: 'statorEnergy', material: 'energised' } },
        ...SLOTS.map((_, i) => slot(i)),
        // Bearings
        ...bearing({ id: 'front-bearing', label: 'Front bearing', y: 0.79, outer: 0.15, labelled: true }),
        ...bearing({ id: 'rear-bearing', label: 'Rear bearing', y: -0.76, outer: 0.13 }),
        // Brake (stationary coil and armature)
        { id: 'brake-coil', parentId: 'motor-frame', label: 'Brake coil body', nodeId: N.brake, behaviour: 'brake', role: 'Electromagnet: with 24 V applied it pulls the armature away and releases the shaft.', shape: { kind: 'lathe', profile: [[0.1, -0.03], [0.3, -0.03], [0.3, 0.03], [0.24, 0.03], [0.24, 0.012], [0.16, 0.012], [0.16, 0.03], [0.1, 0.03], [0.1, -0.03]], segments: 56 }, materialBy: { channel: 'brakeReleased', materials: ['brake-engaged', 'brake-released'] }, position: [0, -0.84, 0], explode: [0, -0.95, 0], labelled: true },
        { id: 'brake-armature', parentId: 'motor-frame', label: 'Brake armature plate', nodeId: N.brake, behaviour: 'brake', role: 'Springs press it onto the friction disc when unpowered; the coil pulls it back when powered.', shape: { kind: 'tube', outer: 0.27, inner: 0.1, length: 0.025, segments: 56 }, material: 'machined', position: [0, -0.895, 0], explode: [0, -1.05, 0], motions: [{ kind: 'translate', axis: 'y', channel: 'brakeReleased', scale: 0.025 }] },
        // Encoder (stationary read head and board)
        { id: 'encoder-read-head', parentId: 'motor-frame', label: 'Encoder read head', nodeId: N.encoder, behaviour: 'sensor', role: 'Reads the code disc and reports the shaft angle to the drive.', shape: { kind: 'box', size: [0.1, 0.07, 0.12] }, material: 'dark', position: [-0.2, -1.075, 0], explode: [0, -1.25, 0], labelled: true },
        { id: 'encoder-led', parentId: 'encoder-read-head', label: 'Encoder signal indicator', nodeId: N.encoder, behaviour: 'indicator', role: 'Lit while the encoder signal is valid (a teaching indicator, not a real LED).', shape: { kind: 'sphere', radius: 0.022 }, materialBy: { channel: 'encoderSignal', materials: ['led-bad', 'led-good'] }, position: [-0.055, 0, 0] },
        { id: 'encoder-board', parentId: 'motor-frame', label: 'Encoder electronics board', nodeId: N.encoder, behaviour: 'sensor', role: 'Carries the read head and turns its signal into the position data sent to the drive.', shape: { kind: 'extrude', outline: circlePts(0.3, 48), holes: [circlePts(0.07, 24)], depth: 0.016 }, material: 'pcb-green', position: [0, -1.13, 0], explode: [0, -1.3, 0] },
        // Rotating assembly: everything fixed to the shaft turns with the simulated shaft angle
        { id: 'rotating-assembly', parentId: 'motor-frame', label: 'Rotating assembly', nodeId: N.shaft, behaviour: 'rotating', role: 'Rotor, magnets, shaft, bearing inner races, brake disc and encoder disc, all on one shaft.', motions: [{ kind: 'rotate', axis: 'y', channel: 'shaftAngle' }, { kind: 'translate', axis: 'x', channel: 'wobble' }], explode: ROTOR_OUT },
        { id: 'rotor-core', parentId: 'rotating-assembly', label: 'Rotor core and hub', nodeId: N.rotor, behaviour: 'rotating', role: 'Laminated core that carries the magnets and passes their torque to the shaft.', shape: { kind: 'lathe', profile: [[0.1, -0.45], [0.27, -0.45], [0.281, -0.44], [0.281, 0.44], [0.27, 0.45], [0.1, 0.45], [0.1, -0.45]], segments: 64 }, material: 'electrical-steel', labelled: true },
        ...[0, 1, 2, 3].map(magnet),
        { id: 'shaft', parentId: 'rotating-assembly', label: 'Output shaft', nodeId: N.shaft, behaviour: 'rotating', role: 'Turns with the rotor and carries the torque out through the front endbell. Stepped for the bearing seats, the rotor and the brake and encoder hubs.', shape: { kind: 'lathe', profile: [[0, -1.15], [0.05, -1.15], [0.055, -1.14], [0.055, -0.98], [0.07, -0.98], [0.07, -0.8], [0.085, -0.8], [0.085, -0.45], [0.1, -0.45], [0.1, 0.45], [0.085, 0.45], [0.085, 0.86], [0.075, 0.86], [0.075, 1.385], [0.068, 1.4], [0, 1.4]], segments: 48 }, material: 'shaft-steel', labelled: true },
        { id: 'shaft-key', parentId: 'shaft', label: 'Shaft key', nodeId: N.shaft, behaviour: 'rotating', role: 'Locks the coupling to the shaft; it also makes the rotation easy to see.', shape: { kind: 'box', size: [0.03, 0.3, 0.05] }, material: 'machined', position: [0.078, 1.18, 0] },
        { id: 'brake-disc', parentId: 'rotating-assembly', label: 'Brake friction disc', nodeId: N.brake, behaviour: 'brake', role: 'Turns with the shaft; clamped by the armature when the brake is engaged.', shape: { kind: 'tube', outer: 0.24, inner: 0.07, length: 0.03, segments: 56 }, material: 'friction-lining', position: [0, -0.93, 0] },
        { id: 'encoder-disc', parentId: 'rotating-assembly', label: 'Encoder code disc', nodeId: N.encoder, behaviour: 'sensor', role: 'Turns with the shaft; its pattern is read by the read head.', shape: { kind: 'tube', outer: 0.17, inner: 0.055, length: 0.012, segments: 56 }, material: 'encoder-glass', position: [0, -1.075, 0] },
        { id: 'encoder-track', parentId: 'encoder-disc', label: 'Code disc index mark', nodeId: N.encoder, behaviour: 'sensor', role: 'One mark on the disc, so its rotation can be followed.', shape: { kind: 'box', size: [0.06, 0.016, 0.025] }, material: 'dark', position: [0.12, 0, 0] },
        { id: 'output-marker', parentId: 'shaft', label: 'Output pointer (practice marker, not a motor part)', nodeId: null, behaviour: 'equipment', role: 'A pointer clamped to the shaft end to show the output rotation.', shape: { kind: 'box', size: [0.45, 0.05, 0.07] }, material: 'marker', position: [0.2, 1.33, 0] },
    ],
};

/* ---------------- Simulation ---------------- */

export type ServoFault = 'encoder-loss' | 'brake-stuck' | 'bearing-wear';

export interface ServoState {
    t: number;
    power: boolean;
    enabled: boolean;
    running: boolean;
    direction: 1 | -1;
    commandRpm: number;
    speedRpm: number;
    /** Mechanical shaft angle in radians, not wrapped. */
    angle: number;
    /** Angle reported by the encoder, in radians. */
    encoderAngle: number;
    brakeCommand: 'engaged' | 'released';
    estop: boolean;
    trip: string | null;
    fault: ServoFault | null;
    /** Time the drive has pushed against an engaged brake. */
    heldMs: number;
    rampMs: number;
    countsPerRev: number;
    events: SimEvent[];
}

export const SERVO_PRACTICE = { maxRpm: 3000, defaultRpm: 1200, coastMs: 1500, brakeStopMs: 80, overloadMs: 1500, followingTripRad: 0.6, bearingFactor: 0.85 };

const brakeReleased = (s: ServoState) => s.power && !s.estop && s.brakeCommand === 'released' && s.fault !== 'brake-stuck';
const energised = (s: ServoState) => s.power && s.enabled && !s.estop && !s.trip;
const wrapDeg = (rad: number) => ((((rad * 180) / Math.PI) % 360) + 360) % 360;
const ev = (s: ServoState, text: string, tone?: SimEvent['tone']): ServoState => ({ ...s, events: pushEvent(s.events, s.t, text, tone) });

function stateName(s: ServoState): string {
    if (s.estop) return 'Emergency stop';
    if (s.trip) return 'Tripped';
    if (!s.power) return 'Off';
    if (!s.enabled) return Math.abs(s.speedRpm) > 1 ? 'Coasting (disabled)' : 'Powered, disabled';
    if (s.running) return brakeReleased(s) ? 'Running' : 'Held by brake';
    return Math.abs(s.speedRpm) > 1 ? 'Stopping' : 'Enabled, standstill';
}

function trip(s: ServoState, reason: string): ServoState {
    return ev({ ...s, trip: reason, enabled: false, running: false }, `Drive tripped: ${reason}`, 'bad');
}

function servoStep(s0: ServoState, dt: number): ServoState {
    let s: ServoState = { ...s0, t: s0.t + dt };
    const released = brakeReleased(s);
    const on = energised(s);
    const target = on && s.running ? s.commandRpm * s.direction * (s.fault === 'bearing-wear' ? SERVO_PRACTICE.bearingFactor : 1) : 0;
    let speed = s.speedRpm;
    if (!released) {
        // The spring-applied brake clamps the disc: the shaft stops quickly and cannot be driven.
        if (Math.abs(speed) > 0) {
            speed = approach(speed, 0, dt, SERVO_PRACTICE.brakeStopMs);
        }
        if (on && s.running && s.commandRpm > 0) {
            s = { ...s, heldMs: s.heldMs + dt };
            if (s.heldMs >= SERVO_PRACTICE.overloadMs) s = trip({ ...s, heldMs: 0 }, 'overload, motor driven against the engaged brake');
        }
    } else {
        s = { ...s, heldMs: 0 };
        speed = on ? approach(speed, target, dt, s.rampMs) : approach(speed, 0, dt, SERVO_PRACTICE.coastMs);
    }
    const angle = s.angle + (((speed * 2 * Math.PI) / 60) * dt) / 1000;
    // The encoder follows the shaft unless its signal is lost.
    const encoderAngle = s.fault === 'encoder-loss' ? s.encoderAngle : angle;
    s = { ...s, speedRpm: speed, angle, encoderAngle };
    if (energised(s) && Math.abs(angle - encoderAngle) > SERVO_PRACTICE.followingTripRad) s = trip(s, 'feedback loss, encoder position does not follow the shaft');
    return s;
}

const WEAR_WARNING = 'The brake clamped a turning shaft. A holding brake is meant to hold a stopped shaft; stopping a moving one wears the friction disc.';

/** Adds the wear warning when an action engages the brake while the shaft is turning fast. */
function servoAct(s: ServoState, id: string, value?: boolean | number | string): ServoState {
    const next = servoActInner(s, id, value);
    return brakeReleased(s) && !brakeReleased(next) && Math.abs(s.speedRpm) > 300 ? ev(next, WEAR_WARNING, 'warn') : next;
}

function servoActInner(s: ServoState, id: string, value?: boolean | number | string): ServoState {
    switch (id) {
        case 'power': {
            const on = value === undefined ? !s.power : !!value;
            if (on === s.power) return s;
            if (on) return ev({ ...s, power: true }, 'Power on. Brake still engaged until released.');
            return ev({ ...s, power: false, enabled: false, running: false }, 'Power off: stator de-energised, brake springs engage.', 'warn');
        }
        case 'enable': {
            const on = value === undefined ? !s.enabled : !!value;
            if (!on) return s.enabled ? ev({ ...s, enabled: false, running: false }, 'Disabled: the stator is de-energised; a turning shaft coasts.') : s;
            if (!s.power || s.estop || s.trip) return s;
            if (s.fault === 'encoder-loss') return ev(s, 'Enable refused: no valid encoder signal, so the drive cannot commutate.', 'bad');
            return ev({ ...s, enabled: true }, `Enabled: stator energised. Brake ${brakeReleased(s) ? 'released' : 'engaged'}.`, 'good');
        }
        case 'start':
            if (!energised(s) || s.running) return s;
            return ev({ ...s, running: true }, brakeReleased(s) ? `Start: ${s.commandRpm} rpm ${s.direction > 0 ? 'forward' : 'reverse'} commanded.` : 'Start with the brake engaged: the rotor is held.', brakeReleased(s) ? 'good' : 'warn');
        case 'stop':
            return s.running ? ev({ ...s, running: false }, 'Stop: speed command set to zero; the drive decelerates the rotor.') : s;
        case 'direction': {
            const d = value === 'reverse' ? -1 : 1;
            return d === s.direction ? s : ev({ ...s, direction: d }, `Direction set to ${d > 0 ? 'forward' : 'reverse'}.`);
        }
        case 'speed':
            return { ...s, commandRpm: clamp(Math.round(Number(value) || 0), 0, SERVO_PRACTICE.maxRpm) };
        case 'brake': {
            const release = value === undefined ? s.brakeCommand === 'engaged' : !!value;
            if (release && (!s.power || s.estop)) return s;
            const next = { ...s, brakeCommand: release ? ('released' as const) : ('engaged' as const) };
            if (release && s.fault === 'brake-stuck') return ev(next, '24 V brake release applied, but the shaft is still locked.', 'warn');
            return ev(next, release ? 'Brake released: 24 V on the coil pulls the armature back.' : 'Brake engaged: springs clamp the friction disc.', release ? undefined : 'warn');
        }
        case 'estop':
            return s.estop ? s : ev({ ...s, estop: true, enabled: false, running: false, brakeCommand: 'engaged' }, 'Emergency stop: drive disabled, brake engaged.', 'bad');
        case 'estop-release':
            return s.estop ? ev({ ...s, estop: false }, 'Emergency stop released. Reset, then enable again.') : s;
        case 'reset':
            if (s.estop) return ev(s, 'Reset refused: release the emergency stop first.', 'warn');
            return s.trip ? ev({ ...s, trip: null, heldMs: 0, encoderAngle: s.angle }, 'Fault reset. The drive is disabled until enabled again.') : s;
        case 'ramp':
            return { ...s, rampMs: clamp(Math.round(Number(value) || 250), 50, 1500) };
        case 'resolution':
            return { ...s, countsPerRev: [1024, 4096, 16384].includes(Number(value)) ? Number(value) : s.countsPerRev };
        default:
            return s;
    }
}

const FAULTS: FaultScenario[] = [
    {
        id: 'encoder-loss',
        name: 'Encoder signal lost',
        symptoms: 'The drive will not enable, or trips with a feedback-loss message as soon as the shaft turns. The encoder reading stops changing while the shaft turns.',
        causePartIds: ['encoder-read-head', 'encoder-disc', 'feedback-connector'],
        diagnosis: ['Compare the shaft position with the encoder reading on the panel.', 'Inspect the encoder read head and the code disc.', 'Check the feedback connector and cable.', 'Replace or reconnect, reset the drive, then test at low speed.'],
        remedy: 'Repair the encoder connection, reset the trip and test at low speed.',
        evidence: 'Verified',
        source: `${R('3.6.1', 30)} (pulse-coder fault among common failures)`,
    },
    {
        id: 'brake-stuck',
        name: 'Holding brake does not release',
        symptoms: 'With the brake release commanded the shaft still does not turn. Torque demand is at its maximum and the drive trips on overload.',
        causePartIds: ['brake-coil', 'brake-armature', 'brake-disc'],
        diagnosis: ['Confirm the brake release command is on.', 'Check that 24 V reaches the brake coil.', 'Inspect the armature and friction disc for sticking or wear.', 'Never release a brake on a load that could fall without supporting it first.'],
        remedy: 'Restore the brake supply or replace the brake, then reset the overload trip.',
        evidence: 'Inferred',
        source: 'Parts Explorer: holding brake working principle',
    },
    {
        id: 'bearing-wear',
        name: 'Worn bearing',
        symptoms: 'The motor runs below its commanded speed and the shaft visibly wobbles (abnormal vibration).',
        causePartIds: ['front-bearing', 'rear-bearing'],
        diagnosis: ['Compare commanded and actual speed.', 'Look and listen for vibration and noise.', 'Inspect the bearings for play.', 'Replace the bearings and check the air gap.'],
        remedy: 'Replace the worn bearing.',
        evidence: 'Inferred',
        source: `${R('3.6.1', 30)} (daily inspection: abnormal noise or vibration)`,
    },
];

function controls(s: ServoState): ControlView[] {
    const needPower = s.power ? null : 'Switch the power on first.';
    const enableReason = !s.power ? 'Switch the power on first.' : s.estop ? 'Release the emergency stop and reset.' : s.trip ? 'Reset the trip first.' : null;
    return [
        { id: 'power', label: 'Power', kind: 'toggle', group: 'Supply', value: s.power, disabledReason: null },
        { id: 'enable', label: 'Drive enable', kind: 'toggle', group: 'Supply', value: s.enabled, disabledReason: s.enabled ? null : enableReason },
        { id: 'brake', label: 'Brake release (24 V)', kind: 'toggle', group: 'Brake', value: s.brakeCommand === 'released', disabledReason: s.brakeCommand === 'released' ? null : (needPower ?? (s.estop ? 'Release the emergency stop first.' : null)) },
        { id: 'start', label: 'Start', kind: 'button', group: 'Motion', disabledReason: !energised(s) ? 'Enable the drive first.' : s.running ? 'Already running.' : null },
        { id: 'stop', label: 'Stop', kind: 'button', group: 'Motion', disabledReason: s.running ? null : 'Not running.' },
        { id: 'direction', label: 'Direction', kind: 'choice', group: 'Motion', value: s.direction > 0 ? 'forward' : 'reverse', options: [{ id: 'forward', label: 'Forward' }, { id: 'reverse', label: 'Reverse' }], disabledReason: null },
        { id: 'speed', label: 'Speed command', kind: 'slider', group: 'Motion', value: s.commandRpm, min: 0, max: SERVO_PRACTICE.maxRpm, step: 50, unit: 'rpm', disabledReason: null, practice: true },
        { id: 'estop', label: 'Emergency stop', kind: 'button', group: 'Safety', danger: true, disabledReason: s.estop ? 'Already pressed.' : null },
        { id: 'estop-release', label: 'Release emergency stop', kind: 'button', group: 'Safety', disabledReason: s.estop ? null : 'Not pressed.' },
        { id: 'reset', label: 'Reset fault', kind: 'button', group: 'Safety', disabledReason: s.trip || s.estop ? null : 'No fault to reset.' },
    ];
}

function readouts(s: ServoState): Readout[] {
    const counts = Math.floor((wrapDeg(s.encoderAngle) / 360) * s.countsPerRev);
    const revs = Math.floor(s.angle / (2 * Math.PI));
    const torque = !energised(s) || !s.running ? 0 : !brakeReleased(s) ? 100 : Math.min(100, Math.round(8 + (Math.abs(s.commandRpm * s.direction - s.speedRpm) / SERVO_PRACTICE.maxRpm) * 300));
    const name = stateName(s);
    return [
        { label: 'Operating state', value: name, tone: s.trip || s.estop ? 'bad' : name === 'Running' ? 'good' : name === 'Held by brake' ? 'warn' : undefined },
        { label: 'Commanded speed', value: `${s.running ? s.commandRpm * s.direction : 0} rpm`, practice: true },
        { label: 'Actual speed', value: `${Math.round(s.speedRpm)} rpm`, practice: true },
        { label: 'Direction', value: Math.abs(s.speedRpm) < 1 ? 'Standstill' : s.speedRpm > 0 ? 'Forward' : 'Reverse' },
        { label: 'Shaft position', value: `${wrapDeg(s.angle).toFixed(1)}°, ${revs} turns` },
        { label: 'Encoder feedback', value: s.fault === 'encoder-loss' ? `${counts} of ${s.countsPerRev} (frozen)` : `${counts} of ${s.countsPerRev} counts`, tone: s.fault === 'encoder-loss' ? 'bad' : undefined, practice: true },
        { label: 'Brake', value: brakeReleased(s) ? 'Released' : 'Engaged (holding)', tone: brakeReleased(s) ? 'good' : 'warn' },
        { label: 'Torque demand', value: `${torque}%`, tone: torque >= 100 ? 'bad' : undefined, practice: true },
        { label: 'Fault', value: s.estop ? 'Emergency stop pressed' : (s.trip ?? 'None'), tone: s.trip || s.estop ? 'bad' : 'good' },
    ];
}

function channels(s: ServoState): Record<string, number> {
    const on = energised(s) ? 1 : 0;
    // The three phases light in turn with the electrical angle (4 poles: twice the mechanical angle).
    const elec = s.angle * 2;
    const phase = (k: number) => (on ? 0.35 + 0.65 * Math.max(0, Math.cos(elec - (k * 2 * Math.PI) / 3)) : 0);
    return {
        shaftAngle: s.angle,
        statorEnergy: on ? 0.6 : 0,
        phaseU: phase(0),
        phaseV: phase(1),
        phaseW: phase(2),
        brakeReleased: brakeReleased(s) ? 1 : 0,
        encoderSignal: s.fault === 'encoder-loss' ? 0 : 1,
        // Housing and covers drawn see-through (1) or solid (0); the CAD view sets this, the simulation never does.
        xray: 0,
        opaque: 1,
        wobble: s.fault === 'bearing-wear' && Math.abs(s.speedRpm) > 1 ? 0.025 * Math.sin(s.angle * 3) : 0,
    };
}

function partStatus(s: ServoState): Record<string, string> {
    const released = brakeReleased(s);
    const turning = Math.abs(s.speedRpm) > 1 ? `turning at ${Math.round(Math.abs(s.speedRpm))} rpm` : 'at standstill';
    return {
        'stator-core': `Stationary. ${energised(s) ? 'Magnetised by the energised windings.' : 'Not magnetised: windings off.'}`,
        windings: energised(s) ? 'Energised: phase currents form a rotating field (glow shows the phases in turn).' : 'De-energised.',
        'rotor-core': `Rotor ${turning}.`,
        'rotating-assembly': `Shaft ${turning}, ${wrapDeg(s.angle).toFixed(1)}°.`,
        shaft: `Shaft ${turning}; it turns with the rotor.`,
        'brake-coil': released ? '24 V applied: armature pulled back, shaft free.' : 'No release voltage: springs clamp the disc.',
        'brake-armature': released ? 'Pulled back by the coil.' : 'Pressed on the friction disc.',
        'brake-disc': released ? 'Free to turn with the shaft.' : 'Clamped.',
        'encoder-read-head': s.fault === 'encoder-loss' ? 'No valid signal: the reading is frozen.' : `Reading ${Math.floor((wrapDeg(s.encoderAngle) / 360) * s.countsPerRev)} of ${s.countsPerRev} counts.`,
        'encoder-disc': `Turns with the shaft, ${wrapDeg(s.angle).toFixed(1)}°.`,
        'front-bearing': s.fault === 'bearing-wear' ? 'Worn: play lets the shaft wobble.' : 'Supporting the shaft.',
        'rear-bearing': s.fault === 'bearing-wear' ? 'Worn: play lets the shaft wobble.' : 'Supporting the shaft.',
    };
}

/** Time for the speed to reach 95% of a 1500 rpm command from standstill, with a given ramp setting. */
export function measureSettling(rampMs: number): number {
    let s = SERVO_SIM.act(SERVO_SIM.act(SERVO_SIM.act(SERVO_SIM.act(SERVO_SIM.initial(), 'power', true), 'brake', true), 'enable', true), 'speed', 1500);
    s = SERVO_SIM.act(SERVO_SIM.act(s, 'ramp', rampMs), 'start');
    for (let t = 0; t <= 10000; t += SIM_TICK_MS) {
        if (s.speedRpm >= 1500 * 0.95) return t;
        s = SERVO_SIM.step(s, SIM_TICK_MS);
    }
    return Infinity;
}

export const SERVO_SIM: ProductSimulation<ServoState> = {
    id: 'servo',
    title: 'Servo motor operating simulation',
    disclaimer:
        'Simplified educational simulation. Speed follows the drive command with a first-order response; the spring-applied brake stops and holds the shaft; the encoder reads the shaft angle. It does not calculate magnetic fields, currents, torque or temperature, and its numbers are Practice simulation values.',
    initial: () => ({
        t: 0,
        power: false,
        enabled: false,
        running: false,
        direction: 1,
        commandRpm: SERVO_PRACTICE.defaultRpm,
        speedRpm: 0,
        angle: 0,
        encoderAngle: 0,
        brakeCommand: 'engaged',
        estop: false,
        trip: null,
        fault: null,
        heldMs: 0,
        rampMs: 250,
        countsPerRev: 4096,
        events: [],
    }),
    step: servoStep,
    act: servoAct,
    controls,
    readouts,
    channels,
    events: (s) => s.events,
    partStatus,
    faults: FAULTS,
    injectFault: (s, id) => {
        const f = (FAULTS.find((x) => x.id === id)?.id ?? null) as ServoFault | null;
        return ev({ ...s, fault: f, encoderAngle: f === 'encoder-loss' ? s.encoderAngle : s.angle }, f ? 'A fault was introduced.' : 'Fault repaired.', f ? 'warn' : 'good');
    },
    activeFault: (s) => s.fault,
    optimise: [
        {
            id: 'ramp',
            title: 'Acceleration ramp',
            question: 'How does the drive ramp setting change the time to reach speed?',
            controlId: 'ramp',
            unit: 'ms time constant',
            values: [100, 250, 500, 1000],
            run: (v) => [{ label: 'Time to 95% of 1500 rpm', value: `${measureSettling(v)} ms` }],
        },
        {
            id: 'resolution',
            title: 'Encoder resolution',
            question: 'How finely can the drive see the shaft position?',
            controlId: 'resolution',
            unit: 'counts per turn',
            values: [1024, 4096, 16384],
            run: (v) => [{ label: 'Smallest position step', value: `${(360 / v).toFixed(4)}°` }],
        },
    ],
    relationships: [
        'Power and drive enable energise the stator windings; the stator itself never moves.',
        'Start sets a speed command; the rotor speed follows it through the ramp.',
        'Rotor, magnets, shaft, brake disc and encoder disc are on one shaft, so they share one angle.',
        'The encoder reads that angle; if its reading stops following the shaft, the drive trips.',
        'Without 24 V on its coil the brake clamps the disc: the shaft stops and cannot be driven, and pushing against it trips on overload.',
        'Emergency stop disables the drive and engages the brake.',
    ],
};

/** Runs the reference operating sequence of the brief and returns the states after each step. */
export function servoReferenceSequence(): { step: string; state: ServoState }[] {
    const out: { step: string; state: ServoState }[] = [];
    let s = SERVO_SIM.initial();
    const go = (step: string, f: (x: ServoState) => ServoState) => {
        s = f(s);
        out.push({ step, state: s });
    };
    go('power on', (x) => SERVO_SIM.act(x, 'power', true));
    go('enable', (x) => SERVO_SIM.act(x, 'enable', true));
    go('release brake', (x) => SERVO_SIM.act(x, 'brake', true));
    go('start and run 2 s', (x) => runFor(SERVO_SIM, SERVO_SIM.act(x, 'start'), 2000));
    go('speed 2400 and run 2 s', (x) => runFor(SERVO_SIM, SERVO_SIM.act(x, 'speed', 2400), 2000));
    go('stop and run 2 s', (x) => runFor(SERVO_SIM, SERVO_SIM.act(x, 'stop'), 2000));
    return out;
}
