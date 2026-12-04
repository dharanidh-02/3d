/**
 * Task 3 Product Teardowns: Industrial Robot Arm, 3D model and operating simulation.
 *
 * The arm reuses the System Simulation Lab robot (GENERIC_SIX_AXIS) and its forward kinematics:
 * the scene is built from the same Denavit-Hartenberg links, so each joint group turns exactly
 * as the kinematics says and the tool position on the panel is forwardKinematics() of the
 * simulated joint angles. Dimensions, joint limits, speeds and gear ratios are Practice
 * simulation values of a generic arm, not any manufacturer's data.
 *
 * Each joint carries its drive train (reducer, motor, holding brake, absolute encoder) because
 * the product hierarchy lists those components. Which reducer type sits on which axis varies by
 * model; RV (cycloidal) reducers on the main axes and strain-wave gears on the wrist is a common
 * arrangement and is labelled Inferred. Motion is joint-interpolated point to point. There is no
 * collision checking and no path planning.
 */

import type { SceneModel, ScenePart } from '../../module/scene';
import { SIM_TICK_MS, clamp, pushEvent, type ControlView, type FaultScenario, type ProductSimulation, type Readout, type SimEvent } from '../../module/simulation';
import { getComponentModel } from '../../../parts-explorer/catalogue/models';
import { GENERIC_SIX_AXIS, POSE_PRESETS } from '../../../system-simulation/engine/robot';
import { forwardKinematics } from '../../../system-simulation/engine/kinematics';
import { MATERIALS, R, dhChainParts, jointDrive, nodeOf, zUpToScene } from './shared';

const P = 'product-robot-arm';
const N = {
    root: nodeOf(P, 'M1'),
    structure: nodeOf(P, 'manipulator-and-mechanical-structure'),
    rv: nodeOf(P, 'cycloidal-rv-reducer'),
    hd: nodeOf(P, 'harmonic-drive'),
    gearbox: nodeOf(P, 'gearbox'),
    coupling: nodeOf(P, 'mechanical-couplings'),
    motor: nodeOf(P, 'servo-motor'),
    brake: nodeOf(P, 'holding-brake'),
    amplifier: nodeOf(P, 'servo-drive-amplifier'),
    dcBus: nodeOf(P, 'drive-dc-bus'),
    inverter: nodeOf(P, 'drive-pwm-inverter'),
    driveBoard: nodeOf(P, 'drive-control-board'),
    encoder: nodeOf(P, 'absolute-encoder'),
    encBattery: nodeOf(P, 'enc-backup-battery'),
    controller: nodeOf(P, 'robot-controller'),
    pendant: nodeOf(P, 'teach-pendant'),
    estop: nodeOf(P, 'emergency-stop'),
    interlock: nodeOf(P, 'safety-interlock'),
};

const MODEL = GENERIC_SIX_AXIS;
const DEG = Math.PI / 180;
const deg = (r: number) => r / DEG;

/* ---------------- 3D model ---------------- */

const drive = (i: number, parentId: string, position: [number, number, number], size: number): ScenePart[] =>
    jointDrive({
        prefix: '',
        i,
        parentId,
        position,
        size,
        reducerLabel: i <= 3 ? 'RV (cycloidal) reducer' : 'strain-wave gear',
        nodes: { reducer: i <= 3 ? N.rv : N.hd, motor: N.motor, brake: N.brake, encoder: N.encoder, coupling: i <= 3 ? N.coupling : undefined },
        labelled: i === 2,
    });

const link = (id: string, parentId: string, label: string, role: string, shape: ScenePart['shape'], extra: Partial<ScenePart> = {}): ScenePart => ({
    id,
    parentId,
    label,
    nodeId: N.structure,
    behaviour: 'structure',
    role,
    shape,
    material: 'robot-paint',
    ...extra,
});

export const ARM_MODEL: SceneModel = {
    materials: MATERIALS,
    viewDistance: 2.6,
    target: [-0.15, 0.45, 0.1],
    provenance:
        'Platform-built 3D geometry on the Denavit-Hartenberg chain of the System Simulation Lab generic six-axis arm: each link turns with its joint exactly as the forward kinematics computes. Each joint shows its drive train as separate parts. Shapes are simplified; this is not a manufacturer CAD model, and dimensions are Practice simulation values.',
    omissions: [
        'Cables, dress packs, counterbalance springs and covers are not drawn.',
        'Real arms often place the wrist motors in the forearm and drive J5 and J6 through a gear train; here each wrist drive sits on its own axis for clarity, with the gear train shown as a separate block.',
        'The gripper and the carried part are practice equipment, not part of the product hierarchy.',
        'No collision geometry: the simulation does not check the arm against itself or the cell.',
    ],
    parts: [
        { id: 'robot', parentId: null, label: 'Robot arm system', nodeId: N.root, behaviour: 'structure', role: 'Carries the arm and its cell equipment.', rotation: [-90, 0, 0] },
        link('base-plinth', 'robot', 'Base', 'Bolted to the floor; carries joint 1.', { kind: 'cylinder', radius: 0.17, length: 0.12 }, { position: [0, 0, 0.06], rotation: [90, 0, 0], material: 'housing-see-through', labelled: true }),
        ...dhChainParts(MODEL, '', 'robot', [
            [0, 0, 0.15],
            [0.12, 0, 0],
            [0, 0, 0],
            [0, 0, 0.12],
            [0, 0, 0],
            [0, 0, 0.08],
        ]),
        // Joint 1 drive under the turntable; the rest sit on the previous link at their joint.
        ...drive(1, 'robot', [0, 0, 0.16], 1),
        link('turntable', 'j1', 'Turntable and column', 'Turns with joint 1 and carries the shoulder.', { kind: 'cylinder', radius: 0.1, length: 0.22 }, { position: [0, 0, 0.29], rotation: [90, 0, 0], labelled: true }),
        link('shoulder-hub', 'f1', 'Shoulder housing', 'Holds joint 2; moves with joint 1 only.', { kind: 'cylinder', radius: 0.11, length: 0.12 }, { rotation: [90, 0, 0] }),
        ...drive(2, 'f1', [0, 0, -0.1], 1),
        link('upper-arm', 'j2', 'Upper arm', 'Raised and lowered by joint 2.', { kind: 'rod', from: [0, 0, 0], to: [MODEL.links[1].a, 0, 0], radius: 0.06 }, { labelled: true }),
        link('elbow-hub', 'f2', 'Elbow housing', 'Holds joint 3; moves with the upper arm.', { kind: 'cylinder', radius: 0.085, length: 0.12 }, { rotation: [90, 0, 0] }),
        ...drive(3, 'f2', [0, 0, -0.09], 0.85),
        link('forearm', 'f3', 'Forearm', 'Bent by joint 3; carries the wrist.', { kind: 'rod', from: [0, 0, -0.04], to: [0, 0, 0.28], radius: 0.05 }, { labelled: true }),
        ...drive(4, 'f3', [0, 0, -0.1], 0.6),
        {
            id: 'wrist-gear-train',
            parentId: 'f3',
            label: 'Wrist gear train',
            nodeId: N.gearbox,
            behaviour: 'rotating',
            role: 'Gears that pass drive to the wrist axes; it works while J5 or J6 moves.',
            shape: { kind: 'box', size: [0.06, 0.06, 0.1] },
            material: 'joint-cap',
            position: [0, 0.06, 0.16],
            glow: { channel: 'wristGear', material: 'energised' },
            explode: [0, 0.12, 0],
        },
        link('wrist-housing', 'j4', 'Wrist housing', 'Rolls with joint 4 about the forearm axis.', { kind: 'rod', from: [0, 0, 0.28], to: [0, 0, MODEL.links[3].d - 0.03], radius: 0.045 }),
        link('wrist-roll-mark', 'j4', 'Wrist roll marker', 'Shows joint 4 rolling.', { kind: 'box', size: [0.012, 0.03, 0.1] }, { position: [0, 0.046, 0.34], material: 'marker' }),
        link('wrist-centre', 'f4', 'Wrist centre', 'Where the three wrist axes meet.', { kind: 'sphere', radius: 0.045 }),
        ...drive(5, 'f4', [0, 0, -0.06], 0.45),
        link('wrist-stem', 'f5', 'Wrist stem', 'Bent by joint 5.', { kind: 'cylinder', radius: 0.032, length: 0.07 }, { position: [0, 0, 0.035], rotation: [90, 0, 0] }),
        ...drive(6, 'f5', [0, 0, 0.0], 0.35),
        link('flange', 'j6', 'Tool flange', 'Turned by joint 6; the tool bolts here.', { kind: 'cylinder', radius: 0.045, length: 0.02 }, { position: [0, 0, MODEL.links[5].d - 0.01], rotation: [90, 0, 0], material: 'steel', labelled: true }),
        link('flange-mark', 'j6', 'Flange marker', 'Shows joint 6 turning.', { kind: 'box', size: [0.035, 0.012, 0.012] }, { position: [0.025, 0, MODEL.links[5].d], material: 'marker' }),
        // Practice gripper on the flange (frame f6).
        { id: 'gripper', parentId: 'f6', label: 'Practice gripper', nodeId: null, behaviour: 'equipment', role: 'Practice tool used by the demonstration program; not part of the product hierarchy.', shape: { kind: 'box', size: [0.08, 0.04, 0.03] }, material: 'dark', position: [0, 0, 0.015] },
        { id: 'finger-a', parentId: 'f6', label: 'Practice gripper finger', nodeId: null, behaviour: 'translating', role: 'Closes on the part.', shape: { kind: 'box', size: [0.012, 0.03, 0.06] }, material: 'steel', position: [0.035, 0, 0.055], motions: [{ kind: 'translate', axis: 'x', channel: 'grip', scale: -0.018 }] },
        { id: 'finger-b', parentId: 'f6', label: 'Practice gripper finger', nodeId: null, behaviour: 'translating', role: 'Closes on the part.', shape: { kind: 'box', size: [0.012, 0.03, 0.06] }, material: 'steel', position: [-0.035, 0, 0.055], motions: [{ kind: 'translate', axis: 'x', channel: 'grip', scale: 0.018 }] },
        { id: 'carried-part', parentId: 'f6', label: 'Carried part', nodeId: null, behaviour: 'equipment', role: 'Practice workpiece held by the gripper.', shape: { kind: 'box', size: [0.04, 0.04, 0.04] }, material: 'carton', position: [0, 0, 0.07], visibleWhen: 'carrying' },
        // Controller cabinet with the drive amplifiers.
        { id: 'controller-cabinet', parentId: 'robot', label: 'Robot controller cabinet', nodeId: N.controller, behaviour: 'controller', role: 'Runs the program, plans joint motion and sends position commands to the drives.', shape: { kind: 'box', size: [0.3, 0.26, 0.7] }, material: 'cover-see-through', position: [-0.75, 0.45, 0.35], explode: [-0.25, 0, 0], labelled: true },
        { id: 'controller-cpu', parentId: 'controller-cabinet', label: 'Controller computer', nodeId: N.controller, behaviour: 'controller', role: 'Interpolates the motion and runs the program.', shape: { kind: 'box', size: [0.2, 0.04, 0.14] }, material: 'pcb', position: [0, 0, 0.22], glow: { channel: 'powerOn', material: 'led-good' } },
        { id: 'drive-amplifier', parentId: 'controller-cabinet', label: 'Servo drive amplifiers', nodeId: N.amplifier, behaviour: 'controller', role: 'Turn the position commands into motor currents for the six axes.', shape: { kind: 'box', size: [0.24, 0.05, 0.18] }, material: 'module', position: [0, 0, 0.02], explode: [0, -0.2, 0], labelled: true },
        { id: 'drive-dc-bus', parentId: 'drive-amplifier', label: 'DC bus', nodeId: N.dcBus, behaviour: 'controller', role: 'Stores the rectified supply for the inverters.', shape: { kind: 'box', size: [0.06, 0.03, 0.12] }, material: 'copper', position: [-0.08, -0.04, 0], glow: { channel: 'powerOn', material: 'energised' } },
        { id: 'drive-inverter', parentId: 'drive-amplifier', label: 'PWM inverter', nodeId: N.inverter, behaviour: 'controller', role: 'Switches the DC bus into motor phase currents while the motors are on.', shape: { kind: 'box', size: [0.06, 0.03, 0.12] }, material: 'dark', position: [0, -0.04, 0], glow: { channel: 'motorsOn', material: 'energised' } },
        { id: 'drive-board', parentId: 'drive-amplifier', label: 'Drive control board', nodeId: N.driveBoard, behaviour: 'controller', role: 'Closes the current and position loops using the encoder feedback.', shape: { kind: 'box', size: [0.06, 0.03, 0.12] }, material: 'pcb', position: [0.08, -0.04, 0], glow: { channel: 'powerOn', material: 'led-good' } },
        { id: 'encoder-battery', parentId: 'controller-cabinet', label: 'Encoder backup battery', nodeId: N.encBattery, behaviour: 'indicator', role: 'Keeps the absolute encoders counting while the power is off.', shape: { kind: 'box', size: [0.05, 0.03, 0.03] }, materialBy: { channel: 'battery', materials: ['led-bad', 'battery'] }, position: [0.09, -0.1, -0.25] },
        // Teach pendant with its emergency stop and enabling device.
        { id: 'teach-pendant', parentId: 'robot', label: 'Teach pendant', nodeId: N.pendant, behaviour: 'controller', role: 'Hand-held unit for jogging, teaching and mode selection.', shape: { kind: 'box', size: [0.2, 0.03, 0.13] }, material: 'dark', position: [-0.52, 0.55, 0.62], rotation: [-30, 0, 0], explode: [0, 0, 0.2], labelled: true },
        { id: 'pendant-screen', parentId: 'teach-pendant', label: 'Pendant screen', nodeId: N.pendant, behaviour: 'indicator', role: 'Shows the program and the jog values.', shape: { kind: 'box', size: [0.12, 0.005, 0.08] }, material: 'screen-on', position: [-0.02, -0.017, 0], glow: { channel: 'powerOn' } },
        { id: 'enabling-device', parentId: 'teach-pendant', label: 'Enabling device', nodeId: N.pendant, behaviour: 'controller', role: 'Three-position switch on the pendant: motion in manual mode only while it is held.', shape: { kind: 'box', size: [0.025, 0.035, 0.05] }, materialBy: { channel: 'enabling', materials: ['led-off', 'led-good'] }, position: [0.11, 0, 0] },
        { id: 'pendant-estop', parentId: 'teach-pendant', label: 'Emergency stop button', nodeId: N.estop, behaviour: 'controller', role: 'Stops the robot and removes motor power.', shape: { kind: 'cylinder', radius: 0.018, length: 0.02 }, material: 'estop-red', position: [0.07, -0.025, 0.035], motions: [{ kind: 'translate', axis: 'y', channel: 'estopPressed', scale: 0.008 }] },
        // Cell guard with its interlocked gate (practice equipment) and the interlock switch (product).
        { id: 'fence-post', parentId: 'robot', label: 'Guard fence post', nodeId: null, behaviour: 'equipment', role: 'Practice cell guarding.', shape: { kind: 'box', size: [0.04, 0.04, 0.9] }, material: 'safety-yellow', position: [0.62, 0.8, 0.45] },
        { id: 'gate-hinge', parentId: 'robot', label: 'Gate hinge', nodeId: null, behaviour: 'equipment', role: 'Practice gate.', position: [0.02, 0.8, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'gateOpen', scale: 1.2 }] },
        { id: 'gate', parentId: 'gate-hinge', label: 'Guard gate', nodeId: null, behaviour: 'equipment', role: 'Opening it stops automatic operation.', shape: { kind: 'box', size: [0.58, 0.02, 0.86] }, material: 'fence', position: [0.3, 0, 0.45] },
        { id: 'interlock-switch', parentId: 'robot', label: 'Gate interlock switch', nodeId: N.interlock, behaviour: 'sensor', role: 'Tells the controller whether the gate is closed; open in automatic stops the robot.', shape: { kind: 'box', size: [0.05, 0.05, 0.08] }, materialBy: { channel: 'gateClosed', materials: ['led-bad', 'led-good'] }, position: [0.62, 0.76, 0.5], labelled: true },
    ],
};

export type ArmPracticeTool = 'parallel-gripper' | 'angular-gripper';

export function armModelForTool(toolId: ArmPracticeTool): SceneModel {
    const toolModel = getComponentModel(toolId);
    if (!toolModel) throw new Error(`Missing 3D model for supported practice tool "${toolId}"`);

    const prefix = `practice-tool-${toolId}`;
    const mountId = `${prefix}-mount`;
    const idFor = (id: string) => `${prefix}-${id}`;
    const jawPivot = toolModel.parts.find((part) => part.id === 'ag-pivot');
    const sourceJaws = toolId === 'angular-gripper'
        ? toolModel.parts.filter((part) => part.id === 'ag-jaw-l' || part.id === 'ag-jaw-r')
        : [];
    const jawGroups: ScenePart[] = sourceJaws.map((part) => {
        const x = part.position?.[0] ?? 0;
        const pivotY = jawPivot?.position?.[1] ?? -0.3;
        const pivotZ = jawPivot?.position?.[2] ?? 0;
        return {
            id: idFor(`${part.id}-pivot`),
            parentId: mountId,
            label: `${part.label} hinge`,
            nodeId: null,
            behaviour: 'rotating',
            role: 'Practice pivot for the angular jaw.',
            position: [x, pivotY, pivotZ],
            motions: [{ kind: 'rotate', axis: 'z', channel: 'grip', scale: -Math.sign(x) * 0.45 }],
        };
    });
    const toolParts = toolModel.parts
        .filter((part) => part.id !== 'pg-part' && part.id !== 'tf-part')
        .map((part): ScenePart => {
            const x = part.position?.[0] ?? 0;
            const parallelJaw = toolId === 'parallel-gripper' && (/^pg-jaw-/.test(part.id) || /^pg-finger-/.test(part.id));
            const angularJaw = toolId === 'angular-gripper' && /^ag-jaw-/.test(part.id);
            return {
                ...part,
                id: idFor(part.id),
                parentId: angularJaw ? idFor(`${part.id}-pivot`) : part.parentId ? idFor(part.parentId) : mountId,
                nodeId: null,
                ...(angularJaw ? {
                    position: [0, (part.position?.[1] ?? 0) - (jawPivot?.position?.[1] ?? -0.3), (part.position?.[2] ?? 0) - (jawPivot?.position?.[2] ?? 0)],
                } : {}),
                ...(parallelJaw ? {
                    motions: [{ kind: 'translate' as const, axis: 'x' as const, channel: 'grip', scale: -Math.sign(x) * 0.6 }],
                } : {}),
                behaviour: parallelJaw ? 'translating' : angularJaw ? 'rotating' : part.behaviour,
            };
        });

    return {
        ...ARM_MODEL,
        materials: { ...ARM_MODEL.materials, ...toolModel.materials },
        provenance: `${ARM_MODEL.provenance} The selected ${toolId === 'parallel-gripper' ? 'parallel' : 'angular'} gripper uses the same platform-created component model as Parts Explorer; its flange fit and dimensions are not verified.`,
        omissions: [...ARM_MODEL.omissions, 'Practice end-effector geometry is scaled and positioned for learning; flange fit, tool centre point and physical clearances are not validated.'],
        parts: [
            ...ARM_MODEL.parts
                .filter((part) => !['gripper', 'finger-a', 'finger-b'].includes(part.id))
                .map((part) => part.id === 'carried-part' ? { ...part, position: [0, 0, -0.1] as [number, number, number] } : part),
            {
                id: mountId,
                parentId: 'f6',
                label: 'Practice end-effector mount',
                nodeId: null,
                behaviour: 'equipment',
                role: 'Positions a platform-created practice component model on the tool flange; fit is not verified.',
                position: [0, 0, -0.04],
                rotation: [90, 0, 0],
                scale: 0.08,
            },
            ...jawGroups,
            ...toolParts,
        ],
    };
}

export function configureArmModel(configuration: Record<string, string>): SceneModel {
    const toolId = configuration['practice-end-effector'];
    if (toolId !== 'parallel-gripper' && toolId !== 'angular-gripper') {
        throw new Error(`Unsupported industrial arm practice end effector "${toolId ?? ''}"`);
    }
    return armModelForTool(toolId);
}

/* ---------------- Simulation ---------------- */

export type ArmFault = 'j3-encoder' | 'j2-brake' | 'encoder-battery';

/** Practice simulation values for the generic arm. */
export const ARM_PRACTICE = {
    /** Motor revolutions per joint revolution. */
    ratio: [100, 100, 80, 60, 60, 50],
    /** Speed limit in manual (teach) mode, as a share of full speed. */
    manualSpeedShare: 0.25,
    holdTripMs: 1500,
    followingTripRad: 0.1,
    dwellMs: 300,
};

/** The demonstration program: practice waypoints, joint angles in degrees. */
export const ARM_PROGRAM: { name: string; joints: number[]; grip?: 'close' | 'open' }[] = [
    { name: 'Home', joints: [0, 60, 30, 0, 45, 0] },
    { name: 'Above pick', joints: [-50, 50, 40, 0, 60, 0] },
    { name: 'Pick', joints: [-50, 35, 60, 0, 55, 0], grip: 'close' },
    { name: 'Above pick', joints: [-50, 50, 40, 0, 60, 0] },
    { name: 'Above place', joints: [55, 50, 40, 0, 60, 90] },
    { name: 'Place', joints: [55, 35, 60, 0, 55, 90], grip: 'open' },
    { name: 'Above place', joints: [55, 50, 40, 0, 60, 90] },
];
const programJoints = (k: number) => ARM_PROGRAM[k].joints.map((d) => d * DEG);

export interface ArmState {
    t: number;
    power: boolean;
    motors: boolean;
    mode: 'manual' | 'auto';
    enabling: boolean;
    gateOpen: boolean;
    estop: boolean;
    trip: string | null;
    fault: ArmFault | null;
    /** Actual joint angles (rad). */
    q: number[];
    /** Commanded joint angles (rad). */
    target: number[];
    /** Joint angles reported by the encoders (rad). */
    encoderQ: number[];
    running: boolean;
    programIndex: number;
    dwellMs: number;
    grip: number;
    toolId: ArmPracticeTool;
    carrying: boolean;
    /** Speed override in percent. */
    override: number;
    cycles: number;
    cycleStartT: number | null;
    lastCycleMs: number | null;
    heldMs: number;
    /** Encoder positions lost (battery failed while power was off): mastering needed. */
    positionLost: boolean;
    events: SimEvent[];
}

const ev = (s: ArmState, text: string, tone?: SimEvent['tone']): ArmState => ({ ...s, events: pushEvent(s.events, s.t, text, tone) });
const live = (s: ArmState) => s.power && s.motors && !s.estop && !s.trip;
const brakeReleased = (s: ArmState, k: number) => live(s) && !(s.fault === 'j2-brake' && k === 1);
const effectiveShare = (s: ArmState) => Math.min(s.override / 100, s.mode === 'manual' ? ARM_PRACTICE.manualSpeedShare : 1);
const atTarget = (s: ArmState) => s.q.every((v, k) => Math.abs(v - s.target[k]) < 1e-4);

function motorsOff(s: ArmState, text: string, tone: SimEvent['tone'] = 'warn'): ArmState {
    return s.motors ? ev({ ...s, motors: false, running: false, target: [...s.q], heldMs: 0 }, text, tone) : { ...s, running: false, target: [...s.q] };
}

function trip(s: ArmState, reason: string): ArmState {
    return ev({ ...s, trip: reason, motors: false, running: false, target: [...s.q], heldMs: 0 }, `Controller stopped the robot: ${reason}`, 'bad');
}

function armStep(s0: ArmState, dt: number): ArmState {
    let s: ArmState = { ...s0, t: s0.t + dt };
    if (!live(s)) return s;
    // Automatic program: next waypoint when the current one is reached and the dwell is over.
    if (s.mode === 'auto' && s.running && atTarget(s)) {
        if (s.dwellMs > 0) s = { ...s, dwellMs: Math.max(0, s.dwellMs - dt) };
        else {
            const wp = ARM_PROGRAM[s.programIndex];
            if (wp.grip === 'close' && !s.carrying) s = ev({ ...s, grip: 1, carrying: true }, 'Gripper closed on the part.');
            if (wp.grip === 'open' && s.carrying) s = ev({ ...s, grip: 0, carrying: false }, 'Part placed, gripper open.');
            const next = (s.programIndex + 1) % ARM_PROGRAM.length;
            if (next === 0) {
                const ms = s.cycleStartT === null ? null : s.t - s.cycleStartT;
                s = { ...s, cycles: s.cycles + 1, lastCycleMs: ms, cycleStartT: s.t };
            }
            s = { ...s, programIndex: next, target: programJoints(next), dwellMs: ARM_PRACTICE.dwellMs };
        }
    }
    // Synchronous joint-interpolated motion: every joint arrives at the same time.
    const maxStep = MODEL.nominalJointSpeed * effectiveShare(s) * (dt / 1000);
    const deltas = s.target.map((v, k) => v - s.q[k]);
    const largest = Math.max(...deltas.map(Math.abs));
    const f = largest <= maxStep ? 1 : maxStep / largest;
    const q = s.q.map((v, k) => (brakeReleased(s, k) ? (f === 1 ? s.target[k] : v + deltas[k] * f) : v));
    const encoderQ = q.map((v, k) => (s.fault === 'j3-encoder' && k === 2 ? s.encoderQ[2] : v));
    s = { ...s, q, encoderQ };
    // A joint that is commanded but does not move: the motor pushes against the closed brake.
    if (!brakeReleased(s, 1) && Math.abs(s.target[1] - s.q[1]) > 0.01) {
        s = { ...s, heldMs: s.heldMs + dt };
        if (s.heldMs >= ARM_PRACTICE.holdTripMs) s = trip(s, 'J2 overload, the joint does not move although the motor is driving');
    } else s = { ...s, heldMs: 0 };
    if (live(s) && s.q.some((v, k) => Math.abs(v - s.encoderQ[k]) > ARM_PRACTICE.followingTripRad)) s = trip(s, 'J3 feedback error, the encoder reading does not follow the motion');
    return s;
}

function armAct(s: ArmState, id: string, value?: boolean | number | string): ArmState {
    const jog = /^j([1-6])$/.exec(id);
    if (jog) {
        const k = Number(jog[1]) - 1;
        if (s.mode !== 'manual' || !live(s) || !s.enabling || s.positionLost) return s;
        const j = MODEL.joints[k];
        const target = [...s.target];
        target[k] = clamp(Number(value) * DEG, j.min, j.max);
        return { ...s, target };
    }
    switch (id) {
        case 'power': {
            const on = value === undefined ? !s.power : !!value;
            if (on === s.power) return s;
            if (!on) return ev({ ...motorsOff(s, ''), power: false, events: s.events }, 'Controller power off: brakes hold every joint.', 'warn');
            const lost = s.fault === 'encoder-battery';
            return ev({ ...s, power: true, positionLost: lost }, lost ? 'Power on. Encoder battery alarm: joint positions were lost while the power was off. Mastering needed.' : 'Controller power on. Joint positions read from the absolute encoders.', lost ? 'bad' : undefined);
        }
        case 'mode': {
            const m = value === 'auto' ? 'auto' : 'manual';
            if (m === s.mode) return s;
            return ev({ ...motorsOff(s, 'Mode change: motors switched off.'), mode: m, enabling: false }, `Mode: ${m === 'auto' ? 'automatic' : 'manual (teach), reduced speed'}.`);
        }
        case 'enabling': {
            const on = value === undefined ? !s.enabling : !!value;
            if (on === s.enabling) return s;
            if (!on && s.mode === 'manual') return motorsOff({ ...s, enabling: false }, 'Enabling device released: motors off, brakes engage.');
            return { ...s, enabling: on };
        }
        case 'motors': {
            const on = value === undefined ? !s.motors : !!value;
            if (!on) return motorsOff(s, 'Motors off: brakes engage on every joint.');
            if (s.motors || !s.power || s.estop || s.trip) return s;
            if (s.mode === 'manual' && !s.enabling) return ev(s, 'Motors on refused: hold the enabling device in manual mode.', 'warn');
            if (s.mode === 'auto' && s.gateOpen) return ev(s, 'Motors on refused: the guard gate is open.', 'warn');
            return ev({ ...s, motors: true, target: [...s.q] }, 'Motors on: drives energised, brakes released.', 'good');
        }
        case 'pose': {
            if (s.mode !== 'manual' || !live(s) || !s.enabling || s.positionLost) return s;
            const p = POSE_PRESETS.find((x) => x.id === value);
            return p ? ev({ ...s, target: [...p.joints] }, `Moving to ${p.name}.`) : s;
        }
        case 'cycle-start': {
            if (s.mode !== 'auto' || !live(s) || s.running) return s;
            if (s.positionLost) return ev(s, 'Cycle start refused: master the axes first.', 'bad');
            return ev({ ...s, running: true, programIndex: 0, target: programJoints(0), dwellMs: 0, cycleStartT: null }, 'Program started: moving to Home, then the pick-and-place loop.', 'good');
        }
        case 'cycle-stop':
            return s.running ? ev({ ...s, running: false, target: [...s.q] }, 'Program stopped; the robot holds its position.') : s;
        case 'override':
            return { ...s, override: clamp(Math.round(Number(value) || 50), 5, 100) };
        case 'grip': {
            if (s.mode !== 'manual' || !s.enabling || !live(s) || s.running) return ev(s, 'Practice tool refused: select manual mode, hold the enabling device and stop the program.', 'warn');
            const grip = clamp(Number(value) / 100, 0, 1);
            return ev({ ...s, grip, carrying: grip >= 0.9 }, grip >= 0.9 ? 'Practice tool closed.' : 'Practice tool opened.');
        }
        case 'gate': {
            const open = value === undefined ? !s.gateOpen : !!value;
            if (open === s.gateOpen) return s;
            if (open && s.mode === 'auto' && s.motors) return ev(motorsOff({ ...s, gateOpen: true }, 'Guard gate opened in automatic: protective stop, motors off.', 'bad'), 'Close the gate and switch the motors on again.');
            return ev({ ...s, gateOpen: open }, open ? 'Guard gate opened.' : 'Guard gate closed.');
        }
        case 'estop':
            return s.estop ? s : ev({ ...s, estop: true, motors: false, running: false, target: [...s.q] }, 'Emergency stop: motor power removed, brakes engaged.', 'bad');
        case 'estop-release':
            return s.estop ? ev({ ...s, estop: false }, 'Emergency stop released. Reset, then switch the motors on.') : s;
        case 'reset':
            if (s.estop) return ev(s, 'Reset refused: release the emergency stop first.', 'warn');
            return s.trip ? ev({ ...s, trip: null, heldMs: 0, encoderQ: [...s.q] }, 'Fault reset.') : s;
        case 'master':
            return s.positionLost && s.power ? ev({ ...s, positionLost: false }, 'Axes mastered: each joint was moved to its reference mark and its encoder position re-set.', 'good') : s;
        default:
            return s;
    }
}

const FAULTS: FaultScenario[] = [
    {
        id: 'j3-encoder',
        name: 'J3 encoder feedback lost',
        symptoms: 'The robot stops with a feedback error as soon as joint 3 moves. The J3 encoder reading stops changing while the elbow turns.',
        causePartIds: ['j3-encoder'],
        diagnosis: ['Read the alarm: which joint reports the error?', 'Compare the J3 reading with the movement of the elbow.', 'Check the J3 encoder cable and connector.', 'Replace the encoder, then master J3 again.'],
        remedy: 'Repair or replace the J3 encoder, reset and re-master the axis.',
        evidence: 'Verified',
        source: `${R('3.6.1', 30)} (pulse-coder fault among common failures)`,
    },
    {
        id: 'j2-brake',
        name: 'J2 brake does not release',
        symptoms: 'With the motors on, every joint moves except joint 2. The controller then stops on an overload of J2.',
        causePartIds: ['j2-brake'],
        diagnosis: ['Watch which joint does not follow the command.', 'Check the brake release voltage at J2.', 'Inspect the J2 brake for sticking or wear.', 'Support the arm before working on a brake: it holds the arm against gravity.'],
        remedy: 'Restore the J2 brake supply or replace the brake, then reset.',
        evidence: 'Inferred',
        source: 'Parts Explorer: holding brake working principle',
    },
    {
        id: 'encoder-battery',
        name: 'Encoder backup battery flat',
        symptoms: 'After the controller is switched off and on, it reports that the joint positions were lost and refuses to run the program.',
        causePartIds: ['encoder-battery'],
        diagnosis: ['Switch the controller off and on and read the alarm.', 'Check the encoder backup battery.', 'Replace the battery with the power on, so no position is lost.', 'Master the axes, then test the program at low speed.'],
        remedy: 'Replace the battery and master the axes.',
        evidence: 'Inferred',
        source: 'Parts Explorer: absolute encoder backup battery',
    },
];

function controls(s: ArmState): ControlView[] {
    const jogReason = s.mode !== 'manual' ? 'Jogging is done in manual mode.' : !s.power ? 'Switch the power on first.' : !s.enabling ? 'Hold the enabling device.' : !live(s) ? 'Switch the motors on.' : s.positionLost ? 'Master the axes first.' : null;
    const motorsReason = !s.power ? 'Switch the power on first.' : s.estop ? 'Release the emergency stop and reset.' : s.trip ? 'Reset the fault first.' : s.mode === 'manual' && !s.enabling ? 'Hold the enabling device.' : s.mode === 'auto' && s.gateOpen ? 'Close the guard gate.' : null;
    const toolReason = s.mode !== 'manual' ? 'Select manual (teach) mode.' : !s.enabling ? 'Hold the enabling device.' : !live(s) ? 'Switch the motors on.' : s.running ? 'Stop the program first.' : null;
    return [
        { id: 'power', label: 'Controller power', kind: 'toggle', group: 'Controller', value: s.power, disabledReason: null },
        { id: 'mode', label: 'Operating mode', kind: 'choice', group: 'Controller', value: s.mode, options: [{ id: 'manual', label: 'Manual (teach)' }, { id: 'auto', label: 'Automatic' }], disabledReason: null },
        { id: 'motors', label: 'Motors on', kind: 'toggle', group: 'Controller', value: s.motors, disabledReason: s.motors ? null : motorsReason },
        { id: 'master', label: 'Master the axes', kind: 'button', group: 'Controller', disabledReason: s.positionLost ? (s.power ? null : 'Switch the power on first.') : 'Positions are valid.' },
        { id: 'enabling', label: 'Hold enabling device', kind: 'toggle', group: 'Teach pendant', value: s.enabling, disabledReason: s.mode === 'manual' ? null : 'Used in manual mode.' },
        ...MODEL.joints.map(
            (j, k): ControlView => ({ id: `j${k + 1}`, label: j.name, kind: 'slider', group: 'Teach pendant', value: Math.round(deg(s.target[k])), min: Math.round(deg(j.min)), max: Math.round(deg(j.max)), step: 1, unit: '°', disabledReason: jogReason, practice: true }),
        ),
        { id: 'grip', label: s.toolId === 'angular-gripper' ? 'Jaw position' : 'Jaw opening', kind: 'slider', group: 'Practice tool', value: Math.round(s.grip * 100), min: 0, max: 100, step: 5, unit: '%', disabledReason: toolReason, practice: true },
        { id: 'pose', label: 'Move to pose', kind: 'choice', group: 'Teach pendant', value: '', options: POSE_PRESETS.map((p) => ({ id: p.id, label: p.name })), disabledReason: jogReason },
        { id: 'cycle-start', label: 'Cycle start', kind: 'button', group: 'Program', disabledReason: s.mode !== 'auto' ? 'Select automatic mode.' : !live(s) ? 'Switch the motors on.' : s.running ? 'Running.' : null },
        { id: 'cycle-stop', label: 'Cycle stop', kind: 'button', group: 'Program', disabledReason: s.running ? null : 'Not running.' },
        { id: 'override', label: 'Speed override', kind: 'slider', group: 'Program', value: s.override, min: 5, max: 100, step: 5, unit: '%', disabledReason: null, practice: true },
        { id: 'gate', label: 'Guard gate open', kind: 'toggle', group: 'Safety', value: s.gateOpen, disabledReason: null },
        { id: 'estop', label: 'Emergency stop', kind: 'button', group: 'Safety', danger: true, disabledReason: s.estop ? 'Already pressed.' : null },
        { id: 'estop-release', label: 'Release emergency stop', kind: 'button', group: 'Safety', disabledReason: s.estop ? null : 'Not pressed.' },
        { id: 'reset', label: 'Reset fault', kind: 'button', group: 'Safety', disabledReason: s.trip || s.estop ? null : 'No fault to reset.' },
    ];
}

function stateName(s: ArmState): string {
    if (s.estop) return 'Emergency stop';
    if (s.trip) return 'Stopped on a fault';
    if (!s.power) return 'Off';
    if (!s.motors) return 'Motors off (brakes holding)';
    if (s.mode === 'auto') return s.running ? 'Running program' : 'Automatic, waiting for cycle start';
    return atTarget(s) ? 'Manual, holding position' : 'Manual, jogging';
}

/** Tool flange position from the forward kinematics, in millimetres in the base frame. */
export function armTcp(q: number[]): [number, number, number] {
    const p = forwardKinematics(MODEL, q).position;
    return [p[0] * 1000, p[1] * 1000, p[2] * 1000];
}

function readouts(s: ArmState): Readout[] {
    const [x, y, z] = armTcp(s.encoderQ);
    const name = stateName(s);
    const released = MODEL.joints.filter((_, k) => brakeReleased(s, k)).length;
    return [
        { label: 'Operating state', value: name, tone: s.trip || s.estop ? 'bad' : s.motors ? 'good' : undefined },
        { label: 'Joint angles (encoders)', value: s.encoderQ.map((v, k) => `J${k + 1} ${deg(v).toFixed(0)}°`).join(', '), tone: s.fault === 'j3-encoder' ? 'warn' : undefined, practice: true },
        { label: 'Tool flange position (forward kinematics)', value: `X ${x.toFixed(0)}, Y ${y.toFixed(0)}, Z ${z.toFixed(0)} mm`, practice: true },
        { label: 'Brakes released', value: `${released} of 6`, tone: released === 6 ? 'good' : released > 0 ? 'warn' : undefined },
        { label: 'Speed', value: `${Math.round(effectiveShare(s) * 100)}% of full speed${s.mode === 'manual' ? ' (manual limit)' : ''}`, practice: true },
        { label: 'Program step', value: s.mode === 'auto' && s.running ? `${s.programIndex + 1} of ${ARM_PROGRAM.length}: ${ARM_PROGRAM[s.programIndex].name}` : 'Not running' },
        { label: 'Practice end effector', value: s.toolId === 'angular-gripper' ? 'Angular gripper' : 'Parallel gripper' },
        { label: 'Cycles completed', value: `${s.cycles}${s.lastCycleMs !== null ? `, last ${(s.lastCycleMs / 1000).toFixed(1)} s` : ''}`, practice: true },
        { label: 'Guard gate', value: s.gateOpen ? 'Open' : 'Closed', tone: s.gateOpen ? 'warn' : 'good' },
        { label: 'Encoder positions', value: s.positionLost ? 'Lost: master the axes' : s.fault === 'encoder-battery' ? 'Valid, backup battery low' : 'Valid', tone: s.positionLost ? 'bad' : s.fault === 'encoder-battery' ? 'warn' : 'good' },
        { label: 'Fault', value: s.estop ? 'Emergency stop pressed' : (s.trip ?? 'None'), tone: s.trip || s.estop ? 'bad' : 'good' },
    ];
}

function channels(s: ArmState): Record<string, number> {
    const out: Record<string, number> = {
        powerOn: s.power ? 1 : 0,
        motorsOn: live(s) ? 0.5 : 0,
        enabling: s.enabling ? 1 : 0,
        gateOpen: s.gateOpen ? 1 : 0,
        gateClosed: s.gateOpen ? 0 : 1,
        estopPressed: s.estop ? -1 : 0,
        grip: s.grip,
        carrying: s.carrying ? 1 : 0,
        battery: s.fault === 'encoder-battery' ? 0 : 1,
        wristGear: live(s) && (Math.abs(s.target[4] - s.q[4]) > 1e-3 || Math.abs(s.target[5] - s.q[5]) > 1e-3) ? 0.7 : 0,
    };
    s.q.forEach((v, k) => {
        out[`q${k + 1}`] = v;
        out[`m${k + 1}`] = v * ARM_PRACTICE.ratio[k];
        out[`brake${k + 1}`] = brakeReleased(s, k) ? 1 : 0;
        out[`enc${k + 1}`] = s.fault === 'j3-encoder' && k === 2 ? 0 : 1;
    });
    return out;
}

function overlays(s: ArmState) {
    const tcp = zUpToScene(forwardKinematics(MODEL, s.q).position);
    const path = ARM_PROGRAM.map((_, k) => zUpToScene(forwardKinematics(MODEL, programJoints(k)).position));
    return [
        { kind: 'points' as const, id: 'tcp', points: [tcp], tone: 'accent' as const, size: 0.03 },
        ...(s.mode === 'auto' ? [{ kind: 'lines' as const, id: 'program', segments: path.map((p, k): [typeof p, typeof p] => [p, path[(k + 1) % path.length]]), tone: 'muted' as const }] : []),
    ];
}

function partStatus(s: ArmState): Record<string, string> {
    const out: Record<string, string> = {};
    s.q.forEach((v, k) => {
        const i = k + 1;
        const moving = live(s) && Math.abs(s.target[k] - v) > 1e-4;
        const rel = brakeReleased(s, k);
        out[`j${i}-motor`] = `${live(s) ? 'Energised' : 'Off'}; ${moving ? 'turning' : 'still'}. Rotor angle ${(deg(v * ARM_PRACTICE.ratio[k]) / 360).toFixed(1)} turns from zero (ratio ${ARM_PRACTICE.ratio[k]}:1, Practice simulation).`;
        out[`j${i}-reducer`] = `Output at ${deg(v).toFixed(1)}°: ${ARM_PRACTICE.ratio[k]} motor turns give one joint turn (Practice simulation ratio).`;
        out[`j${i}-brake`] = rel ? 'Released: 24 V applied while the motors are on.' : s.fault === 'j2-brake' && k === 1 && live(s) ? 'Not releasing: the joint is held although the motor drives.' : 'Engaged: holding the joint.';
        out[`j${i}-encoder`] = s.fault === 'j3-encoder' && k === 2 ? `No valid signal: reading frozen at ${deg(s.encoderQ[k]).toFixed(1)}°.` : `Reading ${deg(s.encoderQ[k]).toFixed(1)}°.`;
    });
    const [x, y, z] = armTcp(s.q);
    out['flange'] = `At X ${x.toFixed(0)}, Y ${y.toFixed(0)}, Z ${z.toFixed(0)} mm (forward kinematics).`;
    out['controller-cabinet'] = stateName(s);
    out['drive-inverter'] = live(s) ? 'Switching: motor currents flowing.' : 'Not switching.';
    out['enabling-device'] = s.enabling ? 'Held in the middle position.' : 'Released.';
    out['interlock-switch'] = s.gateOpen ? 'Gate open: signal to the controller removed.' : 'Gate closed: signal present.';
    out['encoder-battery'] = s.fault === 'encoder-battery' ? 'Flat: positions will be lost at the next power-off.' : 'Charged.';
    return out;
}

/** Time for one full program cycle at a speed override, measured by running the simulation. */
export function measureArmCycle(override: number): number {
    let s = ARM_SIM.initial();
    for (const [id, v] of [['power', true], ['mode', 'auto'], ['motors', true], ['override', override], ['cycle-start']] as [string, boolean | number | string | undefined][]) s = ARM_SIM.act(s, id, v);
    for (let t = 0; t < 600000; t += SIM_TICK_MS) {
        s = ARM_SIM.step(s, SIM_TICK_MS);
        if (s.lastCycleMs !== null && s.cycles >= 2) return s.lastCycleMs;
    }
    return Infinity;
}

export const ARM_SIM: ProductSimulation<ArmState> = {
    id: 'robot-arm',
    title: 'Industrial robot arm operating simulation',
    disclaimer:
        'Simplified educational simulation of a generic six-axis arm. Joints move point to point, all arriving together; the tool position is computed by forward kinematics. There is no dynamics, no collision checking and no path planning, and every number is a Practice simulation value, not manufacturer data.',
    initial: () => ({
        t: 0,
        power: false,
        motors: false,
        mode: 'manual',
        enabling: false,
        gateOpen: false,
        estop: false,
        trip: null,
        fault: null,
        q: [...MODEL.home],
        target: [...MODEL.home],
        encoderQ: [...MODEL.home],
        running: false,
        programIndex: 0,
        dwellMs: 0,
        grip: 0,
        toolId: 'parallel-gripper',
        carrying: false,
        override: 50,
        cycles: 0,
        cycleStartT: null,
        lastCycleMs: null,
        heldMs: 0,
        positionLost: false,
        events: [],
    }),
    step: armStep,
    act: armAct,
    configure: (s, configuration) => {
        const toolId = configuration['practice-end-effector'];
        if (toolId !== 'parallel-gripper' && toolId !== 'angular-gripper') {
            return { state: s, accepted: false, message: 'Choose a supported practice gripper from the component library.' };
        }
        if (s.motors || s.running) {
            return { state: s, accepted: false, message: 'Stop the program and switch the motors off before changing the practice end effector.' };
        }
        if (s.toolId === toolId) return { state: s, accepted: true, message: 'This practice end effector is already applied.' };
        const name = toolId === 'angular-gripper' ? 'Angular gripper' : 'Parallel gripper';
        return {
            state: ev({ ...s, toolId, grip: 0, carrying: false }, `Practice end effector changed to ${name}; tool state reset.`, 'good'),
            accepted: true,
            message: `${name} applied to the practice model. Gripper motion uses the shared grip channel.`,
        };
    },
    controls,
    readouts,
    channels,
    overlays,
    events: (s) => s.events,
    partStatus,
    faults: FAULTS,
    injectFault: (s, id) => {
        const f = (FAULTS.find((x) => x.id === id)?.id ?? null) as ArmFault | null;
        return ev({ ...s, fault: f, encoderQ: [...s.q] }, f ? 'A fault was introduced.' : 'Fault repaired.', f ? 'warn' : 'good');
    },
    activeFault: (s) => s.fault,
    optimise: [
        {
            id: 'override',
            title: 'Speed override and cycle time',
            question: 'How much does the speed override shorten the pick-and-place cycle?',
            controlId: 'override',
            unit: '% override',
            values: [25, 50, 75, 100],
            run: (v) => [{ label: 'Cycle time', value: `${(measureArmCycle(v) / 1000).toFixed(1)} s` }],
        },
    ],
    relationships: [
        'Controller power lets the absolute encoders report every joint angle; motors on energises the drives and releases all six brakes.',
        'Each motor turns its reducer, which turns its joint far more slowly: the joint angle sets the motor rotor angle through the gear ratio.',
        'Each joint carries every link after it, so turning J1 swings the whole arm and J6 turns only the flange.',
        'The tool position is the forward kinematics of the six encoder angles.',
        'In manual mode motion needs the enabling device held, at reduced speed; releasing it switches the motors off and the brakes hold.',
        'In automatic mode the gate interlock must be closed; opening it stops the robot.',
        'If an encoder stops following its joint or a brake does not release, the controller stops the robot.',
    ],
};
