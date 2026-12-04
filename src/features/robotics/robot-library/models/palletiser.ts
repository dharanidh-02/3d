/**
 * Robotics Model Library: four-axis palletising robot. J2 and J3 motors sit on the turntable; a
 * parallelogram (crank, tie rod and forearm) drives the forearm from the base, and a second
 * levelling link keeps the wrist flange horizontal, so the layer gripper always hangs level. Only
 * J1 (base), J2 (upper arm), J3 (forearm) and J6 (tool rotation) are driven.
 */

import type { SceneModel } from '../../product-teardowns/module/scene';
import { ALONG, D2R, RobotBuilder, TOOL_NAME, TOOL_PART_REF, block, box, cabinet, cableRun, cyl, endEffector, ext, lathe, linkOutline, pendant, plateXY, reducer, rod, roundedRect, servoMotor, solidProfile, platformProvenance, type ToolKind } from '../geometry/kit';
import { MAT, SRC, assembly, brakeFault, cableFault, comp, compM, encoderFault, inferred, reducerWear, steps, vacuumLeak, verified } from '../content';
import type { ComponentDef, ConnectionKind, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const conn = (a: [ConnectionKind, string][]) => a;

/** Geometry: shoulder height and offset, link lengths, crank length, levelling offset. */
const PAL = { h0: 0.82, x0: 0.22, L2: 1.2, L3: 1.45, c: 0.34, d: 0.22, drop: 0.28 };

/** Linkage channels from the joint channels (radians): forearm and wrist are kept by the parallelograms. */
export function palletiserChannels(ch: Record<string, number>): Record<string, number> {
    const q2 = ch.q2 ?? 0;
    const q3 = ch.q3 ?? 0;
    return {
        pal_f: q2 - q3,
        pal_w: q3,
        pal_c: q3,
        pal_cx: -PAL.c * Math.cos(q3),
        pal_cy: PAL.c * Math.sin(q3),
        pal_e: q2,
        pal_lx: -PAL.d * Math.sin(q3),
        pal_ly: PAL.d * Math.cos(q3) - PAL.d,
    };
}

export function buildPalletiser(cfg: RobotConfig): SceneModel {
    const tool = sel(cfg, 'tool', 'layer-gripper') as ToolKind;
    const big = sel(cfg, 'drive', 'standard') === 'heavy';
    const k = big ? 1.12 : 1;
    const { h0, x0, c, d, drop } = PAL;
    const L2 = PAL.L2;
    const L3 = PAL.L3;
    const b = new RobotBuilder('Palletising robot');
    // Base and J1.
    const baseG = b.group('base-g', 'root', { label: 'Base' });
    b.part(baseG, 'base', 'Base plate', ext(roundedRect(0.9 * k, 0.9 * k, 0.08), 0.05, [], 0.006), 'cast-grey', { at: [0, 0.025, 0] });
    b.part(baseG, 'base', 'Base housing', lathe(solidProfile([[0.38 * k, 0.05], [0.36 * k, 0.22], [0.3 * k, 0.3]]), 56), 'paint-yellow', { labelled: true });
    for (let i = 0; i < 4; i += 1) { const a = Math.PI / 4 + (i * Math.PI) / 2; b.part(baseG, 'base', 'Anchor bolt', cyl(0.018, 0.04, 10), 'black-oxide', { at: [Math.cos(a) * 0.4 * k, 0.07, Math.sin(a) * 0.4 * k] }); }
    reducer(b, baseG, 'j1-reducer', 'J1 cycloidal reducer', { at: [0, 0.34, 0], r: 0.26 * k, h: 0.09, bolts: 16, ex: [0, 0.25, 0] });
    servoMotor(b, baseG, { motor: 'j1-motor', encoder: 'j1-encoder', brake: 'j1-brake' }, { at: [-0.22 * k, 0.35, 0.18], rot: ALONG['-y'], size: 0.14, length: 0.3, ex: [-0.3, 0, 0.2], labelPrefix: 'J1' });
    // Turntable (rotates with q1).
    const tt = b.group('turntable-g', 'root', { at: [0, 0.39, 0], ex: [0, 0.35, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q1' }], label: 'Turntable' });
    b.part(tt, 'turntable', 'Turntable casting', lathe(solidProfile([[0.3 * k, 0], [0.3 * k, 0.08], [0.24 * k, 0.12]]), 56), 'paint-yellow', {});
    for (const z of [-0.2, 0.2]) plateXY(b, tt, 'turntable', 'Shoulder side frame', linkOutline([[-0.12, 0.05, 0.12], [x0, h0 - 0.39, 0.16], [-0.25, h0 - 0.39, 0.14]]), 0.05, 'paint-yellow', { at: [0, 0, z * k] });
    // J2 and J3 drives sit side by side on the turntable.
    for (const [side, id] of [[1, 'j2'], [-1, 'j3']] as [number, string][]) {
        reducer(b, tt, `${id}-reducer`, `${id.toUpperCase()} reducer`, { at: [id === 'j2' ? x0 : -0.25, h0 - 0.39, side * 0.28 * k], rot: side > 0 ? ALONG['+z'] : ALONG['-z'], r: 0.15 * k, h: 0.1, bolts: 12, ex: [0, 0, side * 0.25] });
        servoMotor(b, tt, { motor: `${id}-motor`, encoder: `${id}-encoder`, brake: `${id}-brake` }, { at: [id === 'j2' ? x0 : -0.25, h0 - 0.39, side * 0.34 * k], rot: side > 0 ? ALONG['+z'] : ALONG['-z'], size: 0.15, length: 0.32, ex: [0, 0, side * 0.45], labelPrefix: id.toUpperCase() });
    }
    // Upper arm (J2), leaning forward with positive q2.
    const ua = b.group('upper-arm-g', tt, { at: [x0, h0 - 0.39, 0], ex: [0, 0.25, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'q2', scale: -1 }], label: 'Upper arm' });
    for (const z of [-0.12, 0.12]) plateXY(b, ua, 'upper-arm', 'Upper arm side plate', linkOutline([[0, 0, 0.13], [0, L2, 0.11]]), 0.04, 'paint-yellow', { at: [0, 0, z * k], labelled: z < 0 });
    b.part(ua, 'upper-arm', 'Upper arm web', box(0.12, L2 * 0.75, 0.2 * k), 'paint-yellow', { at: [0, L2 / 2, 0] });
    // Elbow triangle plate (keeps world orientation), on the upper arm top.
    const ep = b.group('elbow-plate-g', ua, { at: [0, L2, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'pal_e' }], label: 'Elbow plate' });
    plateXY(b, ep, 'elbow-plate', 'Elbow triangle plate', linkOutline([[0, 0, 0.07], [0, d, 0.05], [-0.12, d * 0.4, 0.05]]), 0.03, 'paint-dark', { at: [0, 0, 0.19 * k] });
    // Forearm (J3 through the parallelogram).
    const fa = b.group('forearm-g', ua, { at: [0, L2, 0], ex: [0.25, 0.2, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'pal_f' }], label: 'Forearm' });
    for (const z of [-0.1, 0.1]) plateXY(b, fa, 'forearm', 'Forearm side plate', linkOutline([[-c, 0, 0.09], [0, 0, 0.12], [L3, 0, 0.07]]), 0.035, 'paint-yellow', { at: [0, 0, z * k], labelled: z < 0 });
    b.part(fa, 'forearm', 'Forearm tube', rod([0, 0, 0], [L3 - 0.05, 0, 0], 0.07 * k), 'paint-yellow', {});
    b.part(fa, 'forearm', 'Elbow pivot shaft', cyl(0.05, 0.3 * k, 28), 'steel', { rot: ALONG['+z'] });
    b.part(fa, 'forearm', 'Tie-rod pivot', cyl(0.035, 0.44 * k, 20), 'steel', { at: [-c, 0, 0], rot: ALONG['+z'] });
    // Levelling link, parallel to the forearm, offset by d in world (moves in the forearm frame).
    const ll = b.group('level-g', fa, { at: [0, d, 0], label: 'Levelling link', motions: [{ kind: 'translate', axis: 'x', channel: 'pal_lx' }, { kind: 'translate', axis: 'y', channel: 'pal_ly' }] });
    b.part(ll, 'levelling-link', 'Levelling link rod', rod([0, 0, 0], [L3, 0, 0], 0.025), 'steel-dark', { at: [0, 0, 0.19 * k] });
    // Crank (rotates with q3 on the J3 axis) and tie rod (parallel to the upper arm).
    const cr = b.group('crank-g', tt, { at: [x0, h0 - 0.39, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'pal_c', scale: -1 }], label: 'J3 crank' });
    plateXY(b, cr, 'crank', 'J3 crank lever', linkOutline([[0, 0, 0.08], [-c, 0, 0.06]]), 0.04, 'paint-dark', { at: [0, 0, -0.2 * k] });
    const tr = b.group('tie-g', tt, { at: [x0, h0 - 0.39, 0], label: 'Tie rod', motions: [{ kind: 'translate', axis: 'x', channel: 'pal_cx' }, { kind: 'translate', axis: 'y', channel: 'pal_cy' }, { kind: 'rotate', axis: 'z', channel: 'q2', scale: -1 }] });
    b.part(tr, 'tie-rod', 'Parallelogram tie rod', rod([0, 0, 0], [0, L2, 0], 0.035), 'steel-dark', { at: [0, 0, -0.2 * k], labelled: true });
    for (const y of [0, L2]) b.part(tr, 'tie-rod', 'Tie rod eye', cyl(0.05, 0.05, 24), 'steel', { at: [0, y, -0.2 * k], rot: ALONG['+z'] });
    // Wrist (kept level) with J6 tool rotation.
    const wr = b.group('wrist-g', fa, { at: [L3, 0, 0], ex: [0.2, 0, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'pal_w' }], label: 'Wrist' });
    block(b, wr, 'wrist', 'Wrist housing', 0.18, 0.2, 0.2 * k, 'paint-yellow', { at: [0.04, -0.04, 0], radius: 0.03 });
    servoMotor(b, wr, { motor: 'j6-motor', encoder: 'j6-motor', brake: 'j6-motor' }, { at: [0.04, 0.06, 0], size: 0.09, length: 0.18, ex: [0, 0.15, 0], labelPrefix: 'J6' });
    reducer(b, wr, 'j6-reducer', 'J6 reducer', { at: [0.04, -0.18, 0], rot: ALONG['-y'], r: 0.08, h: 0.06, bolts: 8, ex: [0, -0.1, 0] });
    const j6 = b.group('j6-g', wr, { at: [0.04, -drop + 0.06, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q6' }], label: 'Joint 6' });
    b.part(j6, 'flange', 'Tool flange', cyl(0.09, 0.025, 40), 'steel', { at: [0, 0.0125, 0], labelled: true });
    const tf = b.group('tool-frame', j6, { rot: [180, 0, 0], label: 'Tool frame' });
    endEffector(b, tf, 'tool', tool, tool === 'layer-gripper' ? 2.4 : 3.2);
    // Dress pack along the arm.
    cableRun(b, tt, 'dress-pack', 'Dress pack (upper arm)', [[-0.1, 0.25, 0.25], [x0 - 0.05, h0 - 0.2, 0.3], [x0 + 0.1, h0 + 0.4, 0.26]], 0.03, 'conduit', true);
    cableRun(b, fa, 'dress-pack', 'Dress pack (forearm)', [[0, 0.12, 0.16], [L3 * 0.5, 0.14, 0.16], [L3 - 0.05, 0.1, 0.12]], 0.025, 'conduit', true);
    // Cell: in-feed conveyor, pallet station with light curtain, fence, cabinet, pendant.
    const conv = b.group('conv', 'root', { at: [0, 0, 1.9], label: 'In-feed conveyor' });
    b.part(conv, 'cell', 'Conveyor frame', box(0.6, 0.7, 2.2), 'paint-grey', { at: [0, 0.35, 0] });
    b.part(conv, 'cell', 'Conveyor rollers', box(0.56, 0.04, 2.2), 'chrome', { at: [0, 0.72, 0] });
    for (let i = 0; i < 2; i += 1) for (let j = 0; j < 2; j += 1) b.part(conv, 'cell', 'Case on conveyor', box(0.28, 0.25, 0.38), 'carton', { at: [-0.14 + i * 0.29, 0.865, -0.6 + j * 0.39] });
    const pal = b.group('pal', 'root', { at: [1.9, 0, 0], label: 'Pallet station' });
    for (const z of [-0.5, 0, 0.5]) b.part(pal, 'cell', 'Pallet block', box(1.2, 0.1, 0.1), 'pallet', { at: [0, 0.05, z] });
    b.part(pal, 'cell', 'Pallet deck', box(1.2, 0.03, 1.0), 'pallet', { at: [0, 0.115, 0] });
    for (let layer = 0; layer < 2; layer += 1) for (let i = 0; i < 4; i += 1) for (let j = 0; j < 2; j += 1) b.part(pal, 'cell', 'Case on pallet', box(0.28, 0.25, 0.38), 'carton', { at: [-0.44 + i * 0.29, 0.255 + layer * 0.255, -0.2 + j * 0.4] });
    for (const z of [-0.75, 0.75]) b.part(pal, 'light-curtain', 'Light curtain column', box(0.05, 1.6, 0.05), 'safety-yellow', { at: [0.75, 0.8, z], behaviour: 'sensor' });
    b.part(pal, 'light-curtain', 'Light curtain optics', box(0.012, 1.4, 0.03), 'glass-dark', { at: [0.75, 0.85, -0.72], behaviour: 'sensor' });
    for (const [x, z, w, rot] of [[-1.3, 0, 3.6, 90], [0.5, -1.4, 3.4, 0]] as [number, number, number, number][]) b.part('root', 'cell', 'Safety fence panel', box(w, 2.0, 0.03), 'safety-yellow', { at: [x, 1.0, z], rot: [0, rot, 0] });
    cabinet(b, 'root', { cabinet: 'controller', drives: 'servo-drives', cpu: 'controller', safety: 'safety-controller', power: 'controller' }, { at: [-1.0, 0, -1.0], w: 0.7, h: 1.6, d: 0.5, ex: [-0.4, 0, 0], rot: [0, 45, 0] });
    pendant(b, 'root', { pendant: 'teach-pendant', estop: 'teach-pendant', enabling: 'teach-pendant' }, { at: [-0.55, 1.1, -1.05], rot: [-30, 45, 0], s: 1 });
    cableRun(b, 'root', 'robot-cables', 'Motor and feedback cables', [[-0.8, 0.05, -0.8], [-0.4, 0.03, -0.4], [-0.3, 0.12, -0.1]], 0.025, 'cable-black');
    void D2R;
    return b.model({ viewDistance: 6, target: [0.7, 1.0, 0.3], provenance: platformProvenance('four-axis parallelogram palletising robot'), omissions: ['Fence panels shown on two sides only.', 'Gravity balancer spring omitted.'] });
}

export function makePalletiser(): RobotModelSource {
    const motorSet = (j: string, label: string, parent: string): ComponentDef[] => [
        compM(`${j}-motor`, `${label} servo motor`, 'actuator', parent, `Drives ${label}.`, MAT.motor, { partRef: 'servo-motor' }),
        compM(`${j}-brake`, `${label} holding brake`, 'brake', `${j}-motor`, 'Holds the arm and load when power is off.', MAT.brake, { partRef: 'holding-brake' }),
        compM(`${j}-encoder`, `${label} absolute encoder`, 'sensor', `${j}-motor`, 'Measures the motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM(`${j}-reducer`, `${label} reducer`, 'transmission', parent, 'High-torque cycloidal reducer.', MAT.gear, { partRef: 'cycloidal-rv-reducer' }),
    ];
    const all: ComponentDef[] = [
        assembly('robot', 'Palletising robot cell', null, 'Robot, tooling, controls and the cell.'),
        assembly('manipulator', 'Manipulator', 'robot', 'Base, arm and the parallelogram linkage.'),
        compM('base', 'Base', 'structure', 'manipulator', 'Anchored to the floor; carries the J1 drive.', MAT.castLink),
        ...motorSet('j1', 'J1 base rotation', 'manipulator'),
        compM('turntable', 'Turntable with shoulder frames', 'structure', 'manipulator', 'Rotates on J1; carries the J2 and J3 drives side by side.', MAT.castLink),
        ...motorSet('j2', 'J2 upper arm', 'manipulator'),
        ...motorSet('j3', 'J3 forearm', 'manipulator'),
        compM('upper-arm', 'Upper arm', 'structure', 'manipulator', 'Driven by J2; leans forward and back.', MAT.castLink),
        compM('crank', 'J3 crank', 'transmission', 'manipulator', 'Turned by J3 at the base; drives the forearm through the tie rod.', { material: 'Cast steel lever.', evidence: 'Generic' }),
        compM('tie-rod', 'Parallelogram tie rod', 'transmission', 'manipulator', 'Parallel to the upper arm; links the crank to the rear of the forearm.', { material: 'Steel rod with bearing eyes.', evidence: 'Generic' }),
        compM('forearm', 'Forearm', 'structure', 'manipulator', 'Long horizontal arm that carries the wrist over the pallet.', MAT.castLink),
        compM('elbow-plate', 'Elbow triangle plate', 'transmission', 'manipulator', 'Stays level and carries the levelling link.', { material: 'Steel plate.', evidence: 'Generic' }),
        compM('levelling-link', 'Levelling link', 'transmission', 'manipulator', 'Second parallelogram: keeps the wrist flange horizontal without a motor.', { material: 'Steel rod.', evidence: 'Generic' }),
        compM('wrist', 'Wrist housing', 'structure', 'manipulator', 'Always level; carries J6.', MAT.castLink),
        compM('j6-motor', 'J6 tool rotation motor', 'actuator', 'wrist', 'Rotates the tool to orient cases.', MAT.motor, { partRef: 'servo-motor' }),
        compM('j6-reducer', 'J6 reducer', 'transmission', 'wrist', 'Reduces the J6 motor speed.', MAT.gear, { partRef: 'gearbox' }),
        compM('flange', 'Tool flange', 'structure', 'wrist', 'Mounts the gripper.', { material: 'Steel.', evidence: 'Generic' }),
        compM('dress-pack', 'Dress pack', 'cabling', 'manipulator', 'Vacuum and signal lines for the gripper.', MAT.cable, { partRef: 'dress-pack' }),
        comp('tool', 'Layer gripper', 'end-effector', 'robot', 'Picks cases or whole layers.', { material: 'Steel frame, vacuum foam pad, pneumatic clamps.', evidence: 'Inferred', partRef: 'vacuum-gripper' }),
        assembly('control', 'Controls', 'robot', 'Controller, drives, safety and pendant.'),
        compM('controller', 'Robot controller', 'controller', 'control', 'Plans the pallet pattern and the moves.', MAT.electronics, { partRef: 'robot-controller' }),
        compM('servo-drives', 'Servo drives', 'controller', 'control', 'One per axis.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        compM('safety-controller', 'Safety controller', 'safety', 'control', 'Fence doors, light curtain muting and emergency stops.', MAT.electronics, { partRef: 'safety-plc' }),
        compM('teach-pendant', 'Teach pendant', 'controller', 'control', 'Jogging, pattern set-up; emergency stop and enabling switch.', MAT.electronics, { partRef: 'teach-pendant' }),
        compM('robot-cables', 'Robot cables', 'cabling', 'control', 'Motor power and feedback between cabinet and robot.', MAT.cable),
        compM('light-curtain', 'Pallet station light curtain', 'safety', 'control', 'Lets the forklift remove full pallets: muted for the pallet, trips for a person.', { material: 'Aluminium columns with optics.', evidence: 'Generic' }, { partRef: 'light-curtain' }),
        comp('cell', 'Cell: conveyor, pallet, fence', 'structure', 'robot', 'In-feed conveyor, pallet station and fence.', { material: 'Steel, wooden pallet, cartons.', fixture: true }),
    ];
    const comps = (cfg: RobotConfig) => {
        const t = sel(cfg, 'tool', 'layer-gripper') as Exclude<ToolKind, 'none'>;
        return all.map((c) => (c.id === 'tool' ? { ...c, name: TOOL_NAME[t], partRef: TOOL_PART_REF[t] } : c));
    };
    return {
        id: 'palletiser-4axis',
        familyId: 'fam-palletising',
        name: 'Four-Axis Palletising Robot',
        genericLabel: 'Generic four-axis parallelogram palletising robot with layer gripper',
        description: 'A four-axis arm whose parallelogram linkage keeps the gripper level: built to stack cases and layers onto pallets quickly with a heavy payload.',
        applications: ['End-of-line case palletising', 'Bag and sack palletising', 'Depalletising for line feeding'],
        characteristics: ['4 axes: base, upper arm, forearm, tool rotation', 'Parallelogram linkage keeps the tool level', 'Drives at the base: low arm inertia', 'Practice simulation payload 180 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['food-and-beverage', 'warehousing-and-logistics', 'pharmaceuticals-and-laboratories', 'general-manufacturing'],
        applicationIds: ['app-palletising', 'app-material-handling', 'app-packaging-picking-placing'],
        classificationId: 'articulated-robots',
        components: comps({}),
        componentsFor: comps,
        joints: [
            { id: 'j1', name: 'J1 base', type: 'revolute', channel: 'q1', min: -180, max: 180, home: 0, componentIds: ['j1-motor', 'j1-reducer', 'turntable'], description: 'Swings the arm between conveyor and pallet.' },
            { id: 'j2', name: 'J2 upper arm', type: 'revolute', channel: 'q2', min: -40, max: 60, home: 0, componentIds: ['j2-motor', 'j2-reducer', 'upper-arm'], description: 'Leans the upper arm forward (reach).' },
            { id: 'j3', name: 'J3 forearm', type: 'revolute', channel: 'q3', min: -30, max: 65, home: 0, componentIds: ['j3-motor', 'j3-reducer', 'crank', 'tie-rod', 'forearm'], description: 'Tilts the forearm down (height) through the parallelogram.' },
            { id: 'j6', name: 'J6 tool rotation', type: 'revolute', channel: 'q6', min: -360, max: 360, home: 0, componentIds: ['j6-motor', 'j6-reducer', 'flange'], description: 'Turns the case to the pattern orientation.' },
        ],
        sequences: [
            {
                id: 'case',
                name: 'Case from conveyor to pallet',
                description: 'Picks a case on the conveyor, swings to the pallet, turns it and places it on the layer.',
                poses: [
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j6: 0 }, tool: 0 },
                    { label: 'Over conveyor', joints: { j1: -90, j2: 5, j3: 15, j6: 0 }, tool: 0 },
                    { label: 'Pick', joints: { j1: -90, j2: 12, j3: 32, j6: 0 }, tool: 1 },
                    { label: 'Lift', joints: { j1: -90, j2: 5, j3: 10, j6: 0 }, tool: 1 },
                    { label: 'Swing and turn', joints: { j1: 0, j2: 12, j3: 10, j6: 90 }, tool: 1 },
                    { label: 'Place on layer', joints: { j1: 0, j2: 16, j3: 30, j6: 90 }, tool: 0 },
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j6: 0 }, tool: 0 },
                ],
            },
        ],
        toolAction: { on: 'Vacuum on and clamp', off: 'Release' },
        sim: { payloadKg: 180, reachMm: 2400, repeatabilityMm: 0.5, speedNote: 'Practice simulation: about 1000 cycles per hour with single cases.', massKg: 1100, moveSeconds: 1.6 },
        extraChannels: (ch) => palletiserChannels(ch),
        learn: {
            definition: verified('A palletising robot stacks cases, bags or layers onto pallets; the research lists it as a key machine (M14 palletising cell) and an articulated-robot application.', SRC.machines, SRC.domains),
            purpose: verified('Fast, heavy, repetitive palletising at the end of the line.', SRC.applications),
            workingPrinciple: inferred('J1 swings the arm, J2 and J3 set reach and height. Because J3 is driven at the base through a crank and tie rod (a parallelogram), and a second levelling link holds the wrist, the tool stays horizontal with no wrist pitch motor; J6 only rotates the case. Keeping the heavy motors at the base lowers the moving mass, so the arm is fast for its payload.', SRC.structure, SRC.applications),
            architecture: verified('Articulated arm with a parallelogram linkage; 4 axes.', SRC.structure),
            dof: verified('4 axes: the parallelogram replaces two wrist axes.', SRC.structure),
            materials: inferred('Cast and welded steel links, cycloidal reducers, steel tie rods.', SRC.materials),
            actuation: verified('AC servo motors with high-ratio reducers.', SRC.actuation),
            sensors: verified('Absolute encoders, vacuum switches on the gripper, light curtains and fence switches.', SRC.sensing),
            controller: verified('Industrial robot controller with palletising pattern software.', SRC.control),
            advantages: ['High payload and speed for the cost', 'Simple tool orientation (always level)', 'Large working envelope'],
            limitations: ['Cannot tilt the tool', 'Limited to palletising-type tasks', 'Needs a guarded cell'],
            maintenance: ['Grease the parallelogram pivots', 'Check reducer oil and wear', 'Check gripper pads and vacuum'],
            commonFaults: ['Pivot bearing wear in the linkage', 'Gripper pad wear dropping cases', 'Light curtain muting faults'],
            industrialUsage: verified('Food and beverage, logistics and pharmaceutical end-of-line palletising.', SRC.applications, SRC.applicationTable),
        },
        assembly: steps(all, [
            { component: 'base', on: null, point: 'Floor anchors', orient: ['Cable entry towards the cabinet', 'Away from the cabinet'], connect: conn([['mechanical', 'Anchor the base and level it']]), explain: 'The base takes the large reaction forces of a heavy fast arm.', hint: 'Start at the floor.' },
            { component: 'j1-reducer', on: 'base', point: 'Top of the base', orient: ['Output ring up', 'Output ring down'], connect: conn([['mechanical', 'Bolt the reducer housing to the base']]), explain: 'The J1 reducer carries the whole turning arm.', hint: 'On top of the base.' },
            { component: 'j1-motor', with: ['j1-brake', 'j1-encoder'], on: 'base', point: 'J1 motor flange', orient: ['Pinion into the reducer', 'Away'], connect: conn([['mechanical', 'Fit the motor'], ['electrical', 'Connect power and brake'], ['feedback', 'Connect the encoder']]), explain: 'Turns the arm.', hint: 'Beside the reducer.' },
            { component: 'turntable', on: 'j1-reducer', point: 'J1 output', orient: ['Shoulder frames up', 'Down'], connect: conn([['mechanical', 'Bolt the turntable to the reducer output']]), explain: 'Carries the J2 and J3 drives.', hint: 'On the J1 output.' },
            { component: 'j2-reducer', on: 'turntable', point: 'Right shoulder frame', orient: ['Output inward', 'Outward'], connect: conn([['mechanical', 'Bolt to the shoulder frame']]), explain: 'Drives the upper arm.', hint: 'Shoulder, right.' },
            { component: 'j2-motor', with: ['j2-brake', 'j2-encoder'], on: 'j2-reducer', point: 'J2 motor flange', orient: ['Shaft into the reducer', 'Reversed'], connect: conn([['mechanical', 'Fit the motor'], ['electrical', 'Connect power and brake'], ['feedback', 'Connect the encoder']]), explain: 'The brake holds the arm against gravity.', hint: 'On the J2 reducer.' },
            { component: 'j3-reducer', on: 'turntable', point: 'Left shoulder frame (rear)', orient: ['Output inward', 'Outward'], connect: conn([['mechanical', 'Bolt to the frame']]), explain: 'Drives the crank, not the forearm directly.', hint: 'Shoulder, left.' },
            { component: 'j3-motor', with: ['j3-brake', 'j3-encoder'], on: 'j3-reducer', point: 'J3 motor flange', orient: ['Shaft into the reducer', 'Reversed'], connect: conn([['mechanical', 'Fit the motor'], ['electrical', 'Connect power and brake'], ['feedback', 'Connect the encoder']]), explain: 'The J3 motor sits on the turntable: low moving mass.', hint: 'On the J3 reducer.' },
            { component: 'upper-arm', on: 'j2-reducer', point: 'J2 output', orient: ['Arm up at home', 'Down'], connect: conn([['mechanical', 'Bolt the upper arm (support it with a crane)']]), explain: 'The upper arm is heavy: support it until the brake is working.', hint: 'On the J2 output.' },
            { component: 'crank', on: 'j3-reducer', point: 'J3 output', orient: ['Lever towards the rear', 'Forward'], connect: conn([['mechanical', 'Bolt the crank to the J3 output']]), explain: 'The crank is the bottom link of the parallelogram.', hint: 'On the J3 output.' },
            { component: 'forearm', on: 'upper-arm', point: 'Elbow pivot', orient: ['Long end forward', 'Long end back'], connect: conn([['mechanical', 'Fit the elbow shaft and bearings']]), explain: 'The forearm pivots on the upper arm top.', hint: 'At the elbow.' },
            { component: 'tie-rod', on: 'crank', point: 'Crank end to forearm rear', orient: ['Parallel to the upper arm', 'Crossed'], connect: conn([['mechanical', 'Pin both rod eyes']]), explain: 'Crank, tie rod, forearm and upper arm form the parallelogram.', hint: 'Between the crank and the forearm rear.' },
            { component: 'elbow-plate', on: 'upper-arm', point: 'Elbow pivot, outside', orient: ['Long edge vertical', 'Horizontal'], connect: conn([['mechanical', 'Fit the plate on the elbow shaft bearing']]), explain: 'The plate stays level and anchors the levelling link.', hint: 'Outside the elbow.' },
            { component: 'levelling-link', on: 'elbow-plate', point: 'Plate top to wrist top', orient: ['Parallel to the forearm', 'Crossed'], connect: conn([['mechanical', 'Pin both ends']]), explain: 'Keeps the wrist flange horizontal at every pose.', hint: 'Above the forearm.' },
            { component: 'wrist', on: 'forearm', point: 'Forearm tip pivot', orient: ['Flange down', 'Flange up'], connect: conn([['mechanical', 'Fit the wrist on its pivot']]), explain: 'The wrist hangs level from the forearm tip.', hint: 'At the forearm tip.' },
            { component: 'j6-reducer', on: 'wrist', point: 'Bottom of the wrist', orient: ['Output down', 'Up'], connect: conn([['mechanical', 'Bolt the reducer']]), explain: 'Rotates the tool.', hint: 'Under the wrist.' },
            { component: 'j6-motor', on: 'wrist', point: 'Top of the wrist', orient: ['Shaft down into the reducer', 'Up'], connect: conn([['mechanical', 'Fit the motor'], ['electrical', 'Connect power'], ['feedback', 'Connect the encoder']]), explain: 'The only motor on the moving arm.', hint: 'On top of the wrist.' },
            { component: 'flange', on: 'j6-reducer', point: 'J6 output', orient: ['Pin hole aligned', 'Off the pin'], connect: conn([['mechanical', 'Bolt the flange']]), explain: 'Mounts the gripper.', hint: 'On J6.' },
            { component: 'tool', on: 'flange', point: 'Tool flange', orient: ['Pad down, clamps to the sides', 'Pad up'], connect: conn([['mechanical', 'Bolt the gripper'], ['pneumatic', 'Connect vacuum and clamp air'], ['electrical', 'Connect the vacuum switch']]), explain: 'Set the tool mass and centre of gravity in the controller.', hint: 'Under the flange.' },
            { component: 'dress-pack', on: 'upper-arm', point: 'Along the arm', orient: ['Slack at the joints', 'Tight'], connect: conn([['pneumatic', 'Run the vacuum and air lines'], ['electrical', 'Run the signal cable']]), explain: 'Slack at each joint for the full motion range.', hint: 'Along the arm.' },
            { component: 'controller', on: null, point: 'Outside the fence', orient: ['Door to the aisle', 'Inside the fence'], connect: conn([['electrical', 'Connect mains and earth']]), explain: 'Outside the guarded area.', hint: 'Outside the cell.' },
            { component: 'servo-drives', on: 'controller', point: 'Drive rail', orient: ['J1 to J6 in order', 'Any order'], connect: conn([['electrical', 'Connect the motor outputs'], ['data', 'Connect the drive bus']]), explain: 'One drive per axis.', hint: 'In the cabinet.' },
            { component: 'safety-controller', on: 'controller', point: 'Safety rail', orient: ['Upright', 'Sideways'], connect: conn([['electrical', 'Wire doors, light curtain and stops on two channels']]), explain: 'Handles light curtain muting for pallet exchange.', hint: 'In the cabinet.' },
            { component: 'robot-cables', on: 'controller', point: 'Cabinet to robot base', orient: ['In the floor duct', 'Across the walkway'], connect: conn([['electrical', 'Connect motor power at both ends'], ['feedback', 'Connect encoder cables']]), explain: 'In a floor duct, protected from forklifts.', hint: 'Between cabinet and base.' },
            { component: 'teach-pendant', on: 'controller', point: 'Pendant socket', orient: ['Hung on its hook', 'On the floor'], connect: conn([['data', 'Plug in the pendant cable']]), explain: 'For jogging and setting up the pallet pattern.', hint: 'On the cabinet.' },
            { component: 'light-curtain', on: null, point: 'Pallet station entrance', orient: ['Columns aligned, optics facing', 'Misaligned'], connect: conn([['electrical', 'Connect to the safety controller'], ['data', 'Connect muting sensors']]), explain: 'Muted for a pallet on forks, trips for a person.', hint: 'At the pallet exit.' },
        ]),
        repairs: [
            reducerWear({ id: 'r-j2', joint: 'J2 upper arm', faulty: 'j2-reducer', removeOrder: ['j2-motor'], testJointId: 'j2' }),
            brakeFault({ id: 'r-j3brake', joint: 'J3 forearm', faulty: 'j3-brake', testJointId: 'j3' }),
            encoderFault({ id: 'r-j1enc', joint: 'J1 base', faulty: 'j1-encoder', motor: 'j1-motor', testJointId: 'j1' }),
            vacuumLeak({ id: 'r-tool', joint: 'Gripper', faulty: 'tool' }),
            cableFault({ id: 'r-dress', joint: 'Gripper lines', faulty: 'dress-pack', cable: 'dress pack', testJointId: 'j6' }),
        ],
        customGroups: [
            { id: 'drive', label: 'Arm size', kind: 'drive', options: [{ id: 'standard', label: 'Standard arm', description: 'Practice simulation payload 180 kg.', capacityKg: 180 }, { id: 'heavy', label: 'Heavy arm (larger frames and drives)', description: 'Practice simulation payload 320 kg.', capacityKg: 320, reachMm: 300 }] },
            { id: 'tool', label: 'Gripper', kind: 'end-effector', options: (['layer-gripper', 'vacuum-gripper', 'parallel-gripper'] as ToolKind[]).map((t) => ({ id: t, label: TOOL_NAME[t], description: t === 'layer-gripper' ? 'Picks whole layers or rows.' : t === 'vacuum-gripper' ? 'Single cases.' : 'Bags and sacks (clamp).', loadKg: t === 'layer-gripper' ? 65 : t === 'vacuum-gripper' ? 25 : 40 })) },
            { id: 'payload', label: 'Load per pick', kind: 'module', options: [{ id: 'case', label: 'One case, 12 kg', description: 'Practice simulation load.', loadKg: 12 }, { id: 'row', label: 'Row of cases, 48 kg', description: 'Practice simulation load.', loadKg: 48 }, { id: 'layer', label: 'Full layer, 150 kg', description: 'Practice simulation load.', loadKg: 150 }, { id: 'heavy', label: 'Heavy layer, 240 kg', description: 'Practice simulation load.', loadKg: 240 }] },
        ],
        defaultConfig: { drive: 'standard', tool: 'layer-gripper', payload: 'row' },
        build: buildPalletiser,
        frontAzimuthDeg: 35,
    };
}
