/**
 * Robotics Model Library: six-axis industrial articulated arm (medium payload) and its heavy-payload
 * variant. One parametric builder draws both: cast base and turntable, shoulder and elbow drives
 * (reducer + servo motor with brake and encoder), cast upper arm, forearm housing with the three
 * wrist motors at the rear, hollow wrist, tool flange, cable dress pack, controller cabinet and
 * teach pendant. The heavy variant adds a gravity balancer whose angle and stroke follow joint 2.
 */

import type { SceneModel, Vec3 } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, TOOL_NAME, TOOL_PART_REF, block, cabinet, cableRun, camera, connector, endEffector, ftSensor, lathe, linkOutline, pendant, plateXY, platformProvenance, reducer, roundedRect, ext, servoMotor, solidProfile, box, cyl, type ToolKind } from '../geometry/kit';
import { MAT, SRC, assembly, brakeFault, cableFault, comp, compM, encoderFault, inferred, motorOverheat, practice, reducerWear, steps, verified } from '../content';
import type { ComponentDef, ConnectionKind, CustomGroup, JointDef, RobotConfig, RobotModelSource } from '../types';

export interface IndustrialArmVariant {
    id: string;
    familyId: string;
    name: string;
    heavy: boolean;
}

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);

/* ---------------- Geometry ---------------- */

function dims(heavy: boolean, reach: string) {
    const k = heavy ? 1.45 : 1;
    const long = reach === 'long';
    return { k, a1: 0.12 * k, d1: 0.38 * k, L2: (long ? 0.8 : 0.7) * k, L3: (long ? 0.72 : 0.55) * k, a3: 0.1 * k };
}

/** Balancer pivots: A on the turntable (j1 frame), B on the upper arm (j2 frame). */
function balancerGeometry(heavy: boolean, reach: string) {
    const { k, a1, d1 } = dims(heavy, reach);
    const A: [number, number] = [a1 - 0.34 * k, d1 - 0.02 * k];
    const B: [number, number] = [-0.15 * k, 0.42 * k];
    const S: [number, number] = [a1, d1];
    return { A, B, S, home: Math.hypot(S[0] + B[0] - A[0], S[1] + B[1] - A[1]), k };
}

export function buildIndustrialArm(cfg: RobotConfig, heavy: boolean): SceneModel {
    const mounting = sel(cfg, 'mounting', 'floor');
    const reach = sel(cfg, 'reach', 'standard');
    const tool = sel(cfg, 'tool', 'parallel-gripper') as ToolKind;
    const sensors = multi(cfg, 'sensors');
    const { k, a1, d1, L2, L3, a3 } = dims(heavy, reach);
    const paint = heavy ? 'paint-yellow' : 'paint-orange';
    const b = new RobotBuilder(heavy ? 'Heavy-payload six-axis robot' : 'Six-axis articulated robot');

    // Mounting: floor, riser pedestal or inverted from a ceiling frame.
    let robotRoot = 'root';
    if (mounting === 'riser') {
        b.part('root', 'mount', 'Riser pedestal column', ext(roundedRect(0.5 * k, 0.5 * k, 0.05 * k), 0.4 * k, [], 0.01), 'paint-dark', { at: [0, 0.2 * k, 0] });
        b.part('root', 'mount', 'Pedestal floor plate', box(0.7 * k, 0.03 * k, 0.7 * k), 'floor-plate', { at: [0, 0.015 * k, 0] });
        robotRoot = b.group('robot', 'root', { at: [0, 0.4 * k, 0], label: 'Robot on riser' });
    } else if (mounting === 'ceiling') {
        const H = 2.3 * k;
        for (const x of [-0.9, 0.9]) for (const z of [-0.6, 0.6]) b.part('root', 'mount', 'Ceiling frame column', box(0.12 * k, H, 0.12 * k), 'paint-dark', { at: [x * k, H / 2, z * k] });
        for (const z of [-0.6, 0.6]) b.part('root', 'mount', 'Ceiling frame beam', box(1.92 * k, 0.16 * k, 0.12 * k), 'paint-dark', { at: [0, H + 0.08 * k, z * k] });
        b.part('root', 'mount', 'Ceiling mounting plate', box(0.75 * k, 0.04 * k, 1.32 * k), 'floor-plate', { at: [0, H + 0.02 * k, 0] });
        robotRoot = b.group('robot', 'root', { at: [0, H, 0], rot: [180, 0, 0], label: 'Inverted robot' });
    }

    // Base: foot plate with anchor holes and a cast body; J1 reducer on top.
    const anchor = (x: number, z: number) => Array.from({ length: 16 }, (_, i) => [x + 0.025 * k * Math.cos((i / 16) * Math.PI * 2), z + 0.025 * k * Math.sin((i / 16) * Math.PI * 2)] as [number, number]);
    const ap = 0.24 * k;
    b.part(robotRoot, 'base', 'Base foot plate', ext(roundedRect(0.62 * k, 0.62 * k, 0.08 * k), 0.045 * k, [anchor(ap, ap), anchor(-ap, ap), anchor(ap, -ap), anchor(-ap, -ap)], 0.006), paint, { at: [0, 0.0225 * k, 0], ex: [0, -0.1, 0] });
    b.part(robotRoot, 'base', 'Cast base body', lathe(solidProfile([[0.27 * k, 0.045 * k], [0.25 * k, 0.09 * k], [0.215 * k, 0.16 * k], [0.205 * k, 0.24 * k]]), 56), paint, { ex: [0, -0.1, 0], labelled: true });
    for (const [x, z] of [[ap, ap], [-ap, ap], [ap, -ap], [-ap, -ap]] as [number, number][]) b.part(robotRoot, 'base', 'Anchor bolt', cyl(0.018 * k, 0.05 * k, 12), 'black-oxide', { at: [x, 0.06 * k, z], ex: [0, -0.1, 0] });
    const conn = b.group('base-conn', robotRoot, { at: [-0.25 * k, 0.12 * k, 0], ex: [-0.15, -0.1, 0], label: 'Base connector panel' });
    b.part(conn, 'base-connectors', 'Base connector panel', box(0.04 * k, 0.12 * k, 0.2 * k), 'paint-dark', {});
    connector(b, conn, 'base-connectors', 'Motor power connector', { at: [-0.02 * k, 0.02 * k, 0.05 * k], rot: ALONG['-x'], size: 0.022 * k });
    connector(b, conn, 'base-connectors', 'Signal connector', { at: [-0.02 * k, 0.02 * k, -0.05 * k], rot: ALONG['-x'], size: 0.018 * k });
    reducer(b, robotRoot, 'j1-reducer', 'J1 reducer', { at: [0, 0.27 * k, 0], r: 0.21 * k, h: 0.06 * k, bolts: 14, ex: [0, 0.05, 0] });

    // Axis 1: turntable and column.
    const j1 = b.group('j1', robotRoot, { at: [0, 0.3 * k, 0], ex: [0, 0.15, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q1' }], label: 'Joint 1' });
    b.part(j1, 'turntable', 'Turntable disc', cyl(0.22 * k, 0.06 * k, 56), paint, { at: [0, 0.03 * k, 0] });
    block(b, j1, 'turntable', 'Turntable column', 0.36 * k, 0.36 * k, 0.3 * k, paint, { at: [0.06 * k, 0.24 * k, 0], radius: 0.07 * k, labelled: true });
    servoMotor(b, j1, { motor: 'j1-motor', brake: 'j1-brake', encoder: 'j1-encoder' }, { at: [-0.16 * k, 0.07 * k, 0.1 * k], size: 0.12 * k, length: 0.24 * k, ex: [-0.15, 0.1, 0], labelPrefix: 'J1' });

    // Axis 2: shoulder reducer on +Z, motor on -Z.
    reducer(b, j1, 'j2-reducer', 'J2 reducer', { at: [a1, d1, 0.18 * k], rot: ALONG['+z'], r: 0.15 * k, h: 0.06 * k, bolts: 12, ex: [0, 0, 0.12] });
    servoMotor(b, j1, { motor: 'j2-motor', brake: 'j2-brake', encoder: 'j2-encoder' }, { at: [a1, d1, -0.15 * k], rot: ALONG['-z'], size: 0.13 * k, length: 0.27 * k, ex: [0, 0, -0.2], labelPrefix: 'J2' });

    if (heavy) {
        const g = balancerGeometry(heavy, reach);
        block(b, j1, 'turntable', 'Balancer bracket', 0.12 * k, 0.12 * k, 0.1 * k, paint, { at: [g.A[0], g.A[1], 0.36 * k] });
        const bal = b.group('balancer', j1, { at: [g.A[0], g.A[1], 0.42 * k], ex: [0, 0, 0.25], motions: [{ kind: 'rotate', axis: 'z', channel: 'balAng' }], label: 'Balancer' });
        b.part(bal, 'balancer', 'Balancer cylinder', cyl(0.06 * k, g.home * 0.62, 36), 'paint-dark', { at: [g.home * 0.31, 0, 0], rot: ALONG['+x'] });
        b.part(bal, 'balancer', 'Balancer end cap', cyl(0.065 * k, 0.03 * k, 36), 'steel-dark', { at: [g.home * 0.62, 0, 0], rot: ALONG['+x'] });
        b.part(bal, 'balancer', 'Balancer pivot eye', cyl(0.05 * k, 0.07 * k, 24), 'steel-dark', { rot: ALONG['+z'] });
        const rodG = b.group('balancer-rod', bal, { motions: [{ kind: 'translate', axis: 'x', channel: 'balExt' }], label: 'Balancer rod' });
        b.part(rodG, 'balancer', 'Balancer piston rod', cyl(0.025 * k, g.home * 0.55, 20), 'chrome', { at: [-g.home * 0.275, 0, 0], rot: ALONG['+x'] });
        b.part(rodG, 'balancer', 'Balancer rod eye', cyl(0.04 * k, 0.06 * k, 20), 'steel-dark', { rot: ALONG['+z'] });
    }

    const j2 = b.group('j2', j1, { at: [a1, d1, 0], ex: [0.15, 0.25, 0.05], motions: [{ kind: 'rotate', axis: 'z', channel: 'q2', scale: -1 }], label: 'Joint 2' });
    plateXY(b, j2, 'upper-arm', 'Cast upper arm', linkOutline([[0, 0, 0.15 * k], [0, L2, 0.11 * k]]), 0.13 * k, paint, { at: [0, 0, 0.275 * k], labelled: true });
    plateXY(b, j2, 'upper-arm', 'Upper arm side cover', linkOutline([[0, 0.15 * k, 0.07 * k], [0, L2 - 0.12 * k, 0.05 * k]]), 0.012 * k, 'paint-dark', { at: [0, 0, 0.345 * k] });
    if (heavy) {
        const g = balancerGeometry(heavy, reach);
        block(b, j2, 'upper-arm', 'Balancer arm bracket', 0.1 * k, 0.1 * k, 0.12 * k, paint, { at: [g.B[0], g.B[1], 0.38 * k] });
    }

    // Axis 3: elbow reducer on +Z, motor on -Z of the forearm housing.
    reducer(b, j2, 'j3-reducer', 'J3 reducer', { at: [0, L2, 0.18 * k], rot: ALONG['+z'], r: 0.12 * k, h: 0.05 * k, bolts: 10, ex: [0, 0, 0.12] });
    const j3 = b.group('j3', j2, { at: [0, L2, 0], ex: [0.2, 0.25, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'q3', scale: -1 }], label: 'Joint 3' });
    block(b, j3, 'forearm', 'Forearm housing', 0.38 * k, 0.26 * k, 0.24 * k, paint, { at: [-0.02 * k, a3, 0], radius: 0.06 * k, labelled: true });
    plateXY(b, j3, 'forearm', 'Elbow hub', linkOutline([[0, 0, 0.11 * k], [0, a3, 0.11 * k]]), 0.08 * k, paint, { at: [0, 0, 0.14 * k] });
    servoMotor(b, j3, { motor: 'j3-motor', brake: 'j3-brake', encoder: 'j3-encoder' }, { at: [0, 0, -0.12 * k], rot: ALONG['-z'], size: 0.11 * k, length: 0.22 * k, ex: [0, 0, -0.18], labelPrefix: 'J3' });
    // Wrist motors at the rear of the forearm housing, pointing back.
    const wm = (n: 4 | 5 | 6, at: Vec3) => servoMotor(b, j3, { motor: `j${n}-motor`, brake: `j${n}-brake`, encoder: `j${n}-encoder` }, { at, rot: ALONG['-x'], size: 0.075 * k, length: 0.16 * k, ex: [-0.15 - (n - 4) * 0.06, 0, 0], labelPrefix: `J${n}` });
    wm(4, [-0.21 * k, a3 + 0.06 * k, 0]);
    wm(5, [-0.21 * k, a3 - 0.04 * k, 0.065 * k]);
    wm(6, [-0.21 * k, a3 - 0.04 * k, -0.065 * k]);
    reducer(b, j3, 'j4-reducer', 'J4 reducer', { at: [0.19 * k, a3, 0], rot: ALONG['+x'], r: 0.09 * k, h: 0.04 * k, bolts: 8, ex: [0.08, 0, 0] });

    // Axis 4: forearm tube and wrist yoke.
    const j4 = b.group('j4', j3, { at: [0.21 * k, a3, 0], ex: [0.3, 0, 0], motions: [{ kind: 'rotate', axis: 'x', channel: 'q4' }], label: 'Joint 4' });
    b.part(j4, 'wrist-housing', 'Forearm tube', lathe(solidProfile([[0.085 * k, 0], [0.085 * k, 0.05 * k], [0.072 * k, L3 * 0.6], [0.068 * k, L3 - 0.08 * k]]), 48), paint, { rot: ALONG['+x'], labelled: true });
    for (const z of [0.068, -0.068]) plateXY(b, j4, 'wrist-housing', 'Wrist yoke cheek', linkOutline([[L3 - 0.1 * k, 0, 0.065 * k], [L3 + 0.02 * k, 0, 0.058 * k]]), 0.022 * k, paint, { at: [0, 0, z * k] });
    reducer(b, j4, 'j5-reducer', 'J5 strain-wave gear', { at: [L3 + 0.02 * k, 0, 0.088 * k], rot: ALONG['+z'], r: 0.05 * k, h: 0.02 * k, bolts: 8, ex: [0, 0, 0.08] });

    // Axis 5 and 6: wrist unit and flange.
    const j5 = b.group('j5', j4, { at: [L3 + 0.02 * k, 0, 0], ex: [0.1, 0, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'q5', scale: -1 }], label: 'Joint 5' });
    b.part(j5, 'wrist-unit', 'Wrist unit body', cyl(0.056 * k, 0.11 * k, 40), paint, { rot: ALONG['+z'] });
    b.part(j5, 'wrist-unit', 'Wrist nose', lathe(solidProfile([[0.052 * k, 0], [0.05 * k, 0.07 * k], [0.044 * k, 0.1 * k]]), 40), paint, { rot: ALONG['+x'] });
    reducer(b, j5, 'j6-reducer', 'J6 strain-wave gear', { at: [0.11 * k, 0, 0], rot: ALONG['+x'], r: 0.044 * k, h: 0.02 * k, bolts: 6, ex: [0.05, 0, 0] });
    if (sensors.includes('camera')) camera(b, j5, 'wrist-camera', 'Wrist camera', { at: [0.04 * k, 0.085 * k, 0], rot: [0, 90, 0], s: 0.04 * k });
    const j6 = b.group('j6', j5, { at: [0.12 * k, 0, 0], ex: [0.1, 0, 0], motions: [{ kind: 'rotate', axis: 'x', channel: 'q6' }], label: 'Joint 6' });
    b.part(j6, 'tool-flange', 'Tool flange (ISO 9409 pattern)', cyl(0.042 * k, 0.022 * k, 40), 'steel', { at: [0.011 * k, 0, 0], rot: ALONG['+x'], labelled: true });
    b.part(j6, 'tool-flange', 'Flange locating pin', cyl(0.004 * k, 0.012 * k, 10), 'black-oxide', { at: [0.025 * k, 0.025 * k, 0], rot: ALONG['+x'] });
    let tf = b.group('tool-frame', j6, { at: [0.022 * k, 0, 0], rot: ALONG['+x'], label: 'Tool frame' });
    if (sensors.includes('ft')) {
        const t = ftSensor(b, tf, 'ft-sensor', heavy ? 1.6 : 1);
        tf = b.group('tool-frame-2', tf, { at: [0, t, 0], label: 'Tool frame after sensor' });
    }
    endEffector(b, tf, 'tool', tool, heavy ? 2.2 : 1);

    // Dress pack: one run per link, clamped.
    cableRun(b, robotRoot, 'dress-pack', 'Base cable loop', [[-0.23 * k, 0.12 * k, 0], [-0.25 * k, 0.22 * k, 0], [-0.15 * k, 0.3 * k, 0]], 0.022 * k, 'conduit');
    cableRun(b, j1, 'dress-pack', 'Axis 1 dress pack', [[-0.17 * k, 0.05 * k, 0.05 * k], [-0.22 * k, 0.32 * k, 0.2 * k], [a1 - 0.12 * k, d1 + 0.02 * k, 0.37 * k]], 0.022 * k, 'conduit', true);
    cableRun(b, j2, 'dress-pack', 'Upper arm dress pack', [[-0.12 * k, 0.02 * k, 0.37 * k], [-0.14 * k, L2 * 0.5, 0.39 * k], [-0.08 * k, L2 - 0.05 * k, 0.37 * k]], 0.022 * k, 'conduit', true);
    cableRun(b, j3, 'dress-pack', 'Forearm dress pack', [[-0.06 * k, -0.02 * k, 0.3 * k], [-0.22 * k, 0.14 * k, 0.18 * k], [-0.3 * k, a3, 0.05 * k]], 0.02 * k, 'conduit', true);

    // Controller cabinet, teach pendant and robot cable set on the floor.
    const cab = mounting === 'ceiling' ? -1.6 * k : -1.25 * k;
    cabinet(b, 'root', { cabinet: 'controller', drives: 'servo-drives', cpu: 'controller', safety: 'safety-controller', power: 'cabinet-power' }, { at: [cab, 0, -0.8 * k], rot: [0, 30, 0], w: 0.6, h: 1.05, d: 0.5, ex: [-0.4, 0, -0.3] });
    pendant(b, 'root', { pendant: 'teach-pendant', estop: 'pendant-estop', enabling: 'enabling-switch' }, { at: [cab + 0.42, 0.92, -0.62 * k], rot: [-20, 30, 0] });
    const baseZ = mounting === 'riser' ? 0.52 * k : mounting === 'ceiling' ? 2.3 * k - 0.12 * k : 0.12 * k;
    cableRun(b, 'root', 'robot-cables', 'Robot cable set', [[cab + 0.2, 0.05, -0.6 * k], [cab * 0.55, 0.03, -0.45 * k], [-0.4 * k, 0.03, -0.1 * k], [-0.3 * k, Math.min(baseZ, 0.4), 0]], 0.02 * k, 'cable-grey');

    return b.model({
        viewDistance: heavy ? 5.2 : 3.6,
        target: [-0.2 * k, mounting === 'ceiling' ? 1.4 * k : 0.75 * k, 0],
        provenance: platformProvenance(heavy ? 'heavy-payload six-axis industrial robot with a gravity balancer' : 'medium-payload six-axis industrial robot'),
        omissions: [
            'Internal gear trains of the wrist (bevel gears and shafts from the rear motors to J5 and J6) are represented by the wrist reducers only.',
            'Cable cores, internal hoses and the cooling system of the controller are not drawn individually.',
            'Real robots route most of the dress pack inside hollow axes; here it is drawn outside so it can be seen.',
        ],
    });
}

/** Balancer angle and stroke that keep the cylinder between its two pivots as joint 2 moves. */
export function balancerChannels(heavy: boolean, reach: string, q2: number): Record<string, number> {
    const g = balancerGeometry(heavy, reach);
    const th = -q2;
    const bx = g.S[0] + g.B[0] * Math.cos(th) - g.B[1] * Math.sin(th);
    const by = g.S[1] + g.B[0] * Math.sin(th) + g.B[1] * Math.cos(th);
    const dx = bx - g.A[0];
    const dy = by - g.A[1];
    return { balAng: Math.atan2(dy, dx), balExt: Math.hypot(dx, dy) };
}

/* ---------------- Components ---------------- */

function components(heavy: boolean): ComponentDef[] {
    const k = heavy ? 'heavy' : 'medium';
    const motorSpec = (j: number) => [practice('Rated torque class', heavy ? (j <= 3 ? 'Large frame' : 'Medium frame') : j <= 3 ? 'Medium frame' : 'Small frame')];
    const drive = (j: number, parent: string, reducerName: string, reducerRef: string): ComponentDef[] => [
        compM(`j${j}-reducer`, `J${j} ${reducerName}`, 'transmission', parent, `Reduces motor speed and multiplies torque for joint ${j}.`, MAT.gear, { partRef: reducerRef, specs: [practice('Ratio', j <= 3 ? (heavy ? '1:180' : '1:120') : '1:80')], maintenance: 'Check backlash and grease condition at the service interval.' }),
        compM(`j${j}-motor`, `J${j} servo motor`, 'actuator', parent, `Drives joint ${j} through its reducer.`, MAT.motor, { partRef: 'servo-motor', specs: motorSpec(j), maintenance: 'Monitor temperature and current trends; inspect connectors.' }),
        compM(`j${j}-brake`, `J${j} holding brake`, 'brake', `j${j}-motor`, `Spring-applied brake that holds joint ${j} when power is off.`, MAT.brake, { partRef: 'holding-brake', maintenance: 'Run the brake test routine periodically.' }),
        compM(`j${j}-encoder`, `J${j} absolute encoder`, 'sensor', `j${j}-motor`, `Measures the motor angle so the controller knows joint ${j}'s position.`, MAT.encoder, { partRef: 'absolute-encoder', maintenance: 'Replace the backup battery on schedule to keep multi-turn position.' }),
    ];
    return [
        assembly('robot', heavy ? 'Heavy-payload robot system' : 'Six-axis robot system', null, 'The complete robot: manipulator, tooling and controller.'),
        assembly('manipulator', 'Manipulator (arm)', 'robot', 'The mechanical arm and its joint drives.'),
        assembly('axis1', 'Base and axis 1', 'manipulator', 'Base, turntable and the vertical rotation axis.'),
        compM('base', 'Base', 'structure', 'axis1', 'Cast base bolted to the floor; carries the whole arm and the J1 reducer.', MAT.castLink, { specs: [practice('Footprint', heavy ? '900 x 900 mm' : '620 x 620 mm')] }),
        comp('base-connectors', 'Base connector panel', 'cabling', 'axis1', 'Where the robot cable set from the controller plugs into the arm.', { material: MAT.cable.material, partRef: 'dress-pack' }),
        ...drive(1, 'axis1', 'cycloidal reducer', 'cycloidal-rv-reducer'),
        compM('turntable', 'Turntable and column', 'structure', 'axis1', 'Rotates on J1 and carries the shoulder drive.', MAT.castLink),
        ...(heavy ? [comp('balancer', 'Gravity balancer', 'actuator', 'axis1', 'Gas or spring cylinder that carries part of the arm weight on axis 2, so the J2 motor needs less holding torque.', { material: 'Steel cylinder with a chromed piston rod and pivot bearings.', evidence: 'Generic', maintenance: 'Check the pre-charge and the pivot bearings.' })] : []),
        assembly('axis2', 'Shoulder and axis 2', 'manipulator', 'Shoulder drive and the upper arm.'),
        ...drive(2, 'axis2', 'cycloidal reducer', 'cycloidal-rv-reducer'),
        compM('upper-arm', 'Upper arm', 'structure', 'axis2', 'Lifts and lowers the forearm; the main lever of the arm.', MAT.castLink, { specs: [practice('Length', heavy ? '1015 mm' : '700 mm')] }),
        assembly('axis3', 'Elbow and axis 3', 'manipulator', 'Elbow drive and forearm housing.'),
        ...drive(3, 'axis3', 'cycloidal reducer', 'cycloidal-rv-reducer'),
        compM('forearm', 'Forearm housing', 'structure', 'axis3', 'Carries the forearm tube and the three wrist motors at its rear (they balance the arm).', MAT.castLink),
        assembly('wrist', 'Wrist (axes 4 to 6)', 'manipulator', 'Three wrist axes that orient the tool.'),
        ...drive(4, 'wrist', 'reducer', 'harmonic-drive'),
        compM('wrist-housing', 'Forearm tube and wrist yoke', 'structure', 'wrist', 'Rolls on J4 and holds the J5 axis.', MAT.castLink),
        ...drive(5, 'wrist', 'strain-wave gear', 'harmonic-drive'),
        compM('wrist-unit', 'Wrist unit', 'structure', 'wrist', 'Bends on J5 and carries the J6 gear.', MAT.castLink),
        ...drive(6, 'wrist', 'strain-wave gear', 'harmonic-drive'),
        compM('tool-flange', 'Tool flange', 'structure', 'wrist', 'Standard bolt pattern and locating pin where the end effector mounts.', { material: 'Machined steel flange.', evidence: 'Generic' }),
        compM('dress-pack', 'Cable dress pack', 'cabling', 'manipulator', 'Carries motor power, encoder signals, air and tool signals along the arm.', MAT.cable, { partRef: 'dress-pack', maintenance: 'Inspect for wear at clamps and joint loops.' }),
        assembly('tooling', 'Tooling', 'robot', 'End effector and tool sensors.'),
        comp('tool', 'End effector', 'end-effector', 'tooling', 'The tool that does the work (selected in Customise).', { material: MAT.fingers.material, evidence: 'Inferred', partRef: 'parallel-gripper' }),
        compM('ft-sensor', 'Force/torque sensor', 'sensor', 'tooling', 'Measures forces and torques at the tool for force-controlled tasks.', { material: 'Aluminium or steel body with strain gauges.', evidence: 'Generic' }, { partRef: 'force-torque-sensor' }),
        compM('wrist-camera', 'Wrist camera', 'sensor', 'tooling', 'Locates parts so the robot can correct its pick position.', { material: 'Aluminium housing with glass lens.', evidence: 'Generic' }, { partRef: '2d-camera' }),
        assembly('control', 'Controller and operator devices', 'robot', 'Controller cabinet, drives, safety and the teach pendant.'),
        compM('controller', 'Robot controller', 'controller', 'control', 'Runs the robot program, plans the motion and sends position commands to the drives.', MAT.electronics, { partRef: 'robot-controller' }),
        compM('servo-drives', 'Servo drive modules', 'controller', 'control', 'Turn the position commands into motor currents for the six axes.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        compM('safety-controller', 'Safety controller', 'safety', 'control', 'Monitors emergency stops, enabling switch and guards; removes motor power safely.', MAT.electronics, { partRef: 'safety-plc' }),
        compM('cabinet-power', 'Power supply and contactors', 'power', 'control', 'Main switch, 24 V supply and motor contactors.', MAT.electronics, { partRef: 'power-supply-24v' }),
        compM('robot-cables', 'Robot cable set', 'cabling', 'control', 'Motor power and signal cables from the controller to the base.', MAT.cable),
        comp('teach-pendant', 'Teach pendant', 'controller', 'control', 'Hand-held unit for jogging, teaching points and selecting modes.', { material: 'Plastic housing with touch screen.', partRef: 'teach-pendant' }),
        comp('pendant-estop', 'Emergency stop button', 'safety', 'teach-pendant', 'Stops the robot and removes motor power.', { material: 'Plastic push button with positive-opening contacts.', partRef: 'emergency-stop' }),
        comp('enabling-switch', 'Enabling switch', 'safety', 'teach-pendant', 'Three-position switch: motion in manual mode only while held in the middle position.', { material: 'Plastic three-position switch.', partRef: 'enabling-switch' }),
        comp('mount', 'Mounting structure', 'structure', 'robot', 'Riser pedestal or ceiling frame (selected in Customise).', { material: 'Welded steel structure.', fixture: true }),
    ].map((c) => (c.id === 'base' ? { ...c, specs: [...(c.specs ?? []), practice('Variant', k)] } : c));
}

/* ---------------- Definition ---------------- */

export function makeIndustrialArm(v: IndustrialArmVariant): RobotModelSource {
    const heavy = v.heavy;
    const comps = components(heavy);
    const joints: JointDef[] = [
        { id: 'j1', name: 'J1 base rotation', type: 'revolute', channel: 'q1', min: -170, max: 170, home: 0, componentIds: ['j1-motor', 'j1-reducer', 'turntable'], description: 'Turns the whole arm about the vertical axis.' },
        { id: 'j2', name: 'J2 shoulder', type: 'revolute', channel: 'q2', min: -60, max: 85, home: 0, componentIds: ['j2-motor', 'j2-reducer', 'upper-arm'], description: 'Leans the upper arm forward and back.' },
        { id: 'j3', name: 'J3 elbow', type: 'revolute', channel: 'q3', min: -75, max: 110, home: 0, componentIds: ['j3-motor', 'j3-reducer', 'forearm'], description: 'Raises and lowers the forearm.' },
        { id: 'j4', name: 'J4 forearm roll', type: 'revolute', channel: 'q4', min: -180, max: 180, home: 0, componentIds: ['j4-motor', 'j4-reducer', 'wrist-housing'], description: 'Rolls the wrist about the forearm axis.' },
        { id: 'j5', name: 'J5 wrist bend', type: 'revolute', channel: 'q5', min: -120, max: 120, home: 0, componentIds: ['j5-motor', 'j5-reducer', 'wrist-unit'], description: 'Bends the wrist.' },
        { id: 'j6', name: 'J6 flange rotation', type: 'revolute', channel: 'q6', min: -350, max: 350, home: 0, componentIds: ['j6-motor', 'j6-reducer', 'tool-flange'], description: 'Turns the tool flange.' },
    ];
    const customGroups: CustomGroup[] = [
        {
            id: 'mounting',
            label: 'Base and mounting',
            kind: 'mounting',
            options: [
                { id: 'floor', label: 'Floor mounted', description: 'Base bolted directly to the floor.' },
                { id: 'riser', label: 'On a riser pedestal', description: 'Raises the arm 400 mm to reach higher machines.', reachMm: 0 },
                ...(heavy ? [] : [{ id: 'ceiling', label: 'Ceiling mounted (inverted)', description: 'Hangs from a frame to free floor space and reach down into the cell.', note: 'The controller must be told the mounting angle so gravity compensation and payload data are correct.' }]),
            ],
        },
        {
            id: 'reach',
            label: 'Arm links',
            kind: 'links',
            options: [
                { id: 'standard', label: 'Standard reach', description: 'Standard upper arm and forearm.' },
                { id: 'long', label: 'Long reach', description: 'Longer upper arm and forearm: more reach, less payload.', reachMm: heavy ? 450 : 270, capacityKg: heavy ? -40 : -3 },
            ],
        },
        {
            id: 'drive',
            label: 'Motors and gearboxes',
            kind: 'drive',
            options: [
                { id: 'standard', label: 'Standard drive set', description: 'Motor and reducer sizes of the standard model.', capacityKg: heavy ? 210 : 12 },
                { id: 'high-torque', label: 'High-torque drive set', description: 'Larger J2 and J3 motors with higher-ratio reducers: more payload, slower axes.', capacityKg: heavy ? 280 : 20, note: 'Higher reducer ratios lower the maximum joint speed.' },
            ],
        },
        {
            id: 'sensors',
            label: 'Sensors and encoders',
            kind: 'sensors',
            multi: true,
            options: [
                { id: 'ft', label: 'Force/torque sensor at the flange', description: 'Adds force control for assembly, polishing and lead-through teaching.', loadKg: heavy ? 6 : 1 },
                { id: 'camera', label: 'Wrist camera', description: 'Vision guidance to correct pick positions.', loadKg: 0.5 },
            ],
        },
        {
            id: 'tool',
            label: 'End effector',
            kind: 'end-effector',
            options: (['parallel-gripper', 'vacuum-gripper', 'welding-torch', 'magnetic-gripper', 'screwdriver'] as ToolKind[]).map((t) => ({
                id: t,
                label: TOOL_NAME[t],
                description: t === 'welding-torch' ? 'Arc welding torch with a collision sensor.' : t === 'screwdriver' ? 'Electric nutrunner for assembly.' : `${TOOL_NAME[t]} for handling parts.`,
                loadKg: heavy ? { 'parallel-gripper': 25, 'vacuum-gripper': 20, 'welding-torch': 15, 'magnetic-gripper': 40, screwdriver: 20, 'layer-gripper': 0, none: 0 }[t] : { 'parallel-gripper': 2, 'vacuum-gripper': 1.5, 'welding-torch': 3, 'magnetic-gripper': 4, screwdriver: 2.5, 'layer-gripper': 0, none: 0 }[t],
                conflicts: t === 'welding-torch' ? ['camera'] : undefined,
                note: t === 'welding-torch' ? 'A welding torch needs a weld power source and wire feeder in the cell (not drawn).' : undefined,
            })),
        },
        {
            id: 'payload',
            label: 'Workpiece',
            kind: 'module',
            options: heavy
                ? [
                      { id: 'p100', label: 'Casting, 100 kg', description: 'Practice simulation workpiece.', loadKg: 100 },
                      { id: 'p180', label: 'Engine block, 180 kg', description: 'Practice simulation workpiece.', loadKg: 180 },
                      { id: 'p250', label: 'Car body side, 250 kg', description: 'Practice simulation workpiece.', loadKg: 250 },
                  ]
                : [
                      { id: 'p3', label: 'Small part, 3 kg', description: 'Practice simulation workpiece.', loadKg: 3 },
                      { id: 'p8', label: 'Machined part, 8 kg', description: 'Practice simulation workpiece.', loadKg: 8 },
                      { id: 'p14', label: 'Casting, 14 kg', description: 'Practice simulation workpiece.', loadKg: 14 },
                  ],
        },
    ];
    const defaultConfig: RobotConfig = { mounting: 'floor', reach: 'standard', drive: 'standard', sensors: [], tool: heavy ? 'magnetic-gripper' : 'parallel-gripper', payload: heavy ? 'p100' : 'p3' };
    const motorUnit = (j: number, on: string, point: string, side: string): Parameters<typeof steps>[1][number] => ({
        component: `j${j}-motor`,
        with: [`j${j}-brake`, `j${j}-encoder`],
        on,
        point,
        orient: [`Flange to the J${j} reducer input, connectors facing ${side}`, 'Flange facing away from the reducer', 'Rotated so the connectors face the link'],
        connect: [['mechanical', `Engage the motor shaft in the J${j} reducer input and torque the flange bolts`], ['electrical', `Connect the J${j} motor power and brake connector`], ['feedback', `Connect the J${j} encoder feedback connector`]],
        explain: `The J${j} servo motor arrives with its holding brake and absolute encoder fitted. It drives the reducer input; the encoder on the motor tells the controller where joint ${j} is.`,
        hint: `Fit the motor to the input side of the J${j} reducer with the connectors where the dress pack can reach them.`,
    });
    const assemblySteps = steps(comps, [
        { component: 'base', on: null, point: 'Floor (anchor bolts)', orient: ['Connector panel facing the controller', 'Connector panel facing the work area', 'Rotated 45 degrees'], connect: [['mechanical', 'Level the base and torque the four anchor bolts']], explain: 'The base is anchored first: every later part relies on it being level and rigid, because base deflection shows up as error at the tool.', hint: 'Start from the part that touches the floor.' },
        { component: 'base-connectors', on: 'base', point: 'Rear opening of the base', orient: ['Connectors pointing out of the base', 'Connectors pointing inside'], connect: [['mechanical', 'Screw the connector panel to the base'], ['electrical', 'Connect the internal harness to the panel']], explain: 'The connector panel is where the robot cable set from the controller joins the arm.', hint: 'The panel closes the rear opening of the base.' },
        { component: 'j1-reducer', on: 'base', point: 'Top face of the base', orient: ['Output flange facing up', 'Output flange facing down'], connect: [['mechanical', 'Fit the reducer on its pilot and torque the bolt circle in a cross pattern']], explain: 'The J1 cycloidal reducer carries the turntable and all the arm load; it multiplies the J1 motor torque.', hint: 'The axis 1 gear sits between the base and the turntable.' },
        { component: 'turntable', on: 'j1-reducer', point: 'J1 reducer output flange', orient: ['Shoulder offset towards the front', 'Shoulder offset towards the connector panel'], connect: [['mechanical', 'Bolt the turntable to the reducer output']], explain: 'The turntable rotates on J1 and carries the shoulder.', hint: 'Mount it on the output side of the J1 gear.' },
        motorUnit(1, 'turntable', 'J1 motor seat on the turntable', 'the rear'),
        { component: 'j2-reducer', on: 'turntable', point: 'Shoulder bore, side of the upper arm', orient: ['Output flange facing the upper arm side', 'Output flange facing the column'], connect: [['mechanical', 'Fit and torque the J2 reducer in the shoulder bore']], explain: 'The J2 reducer carries the gravity load of the whole arm: it is one of the most loaded parts of the robot.', hint: 'It sits in the shoulder bore, on the side where the upper arm mounts.' },
        motorUnit(2, 'turntable', 'Shoulder, opposite side to the upper arm', 'down'),
        ...(heavy ? [{ component: 'balancer', on: 'turntable', point: 'Balancer bracket behind the column', orient: ['Rod end towards the upper arm', 'Rod end towards the base'] as [string, ...string[]], connect: [['mechanical', 'Fit the balancer pivot pins and secure them'], ['mechanical', 'Pre-charge the balancer to the specified pressure']] as [ConnectionKind, string][], explain: 'The balancer takes part of the arm weight off the J2 drive. It must be fitted before the arm is moved under power.', hint: 'It links the turntable bracket to the upper arm bracket.' }] : []),
        { component: 'upper-arm', on: 'j2-reducer', point: 'J2 reducer output flange', orient: ['Arm pointing up, cover facing out', 'Arm pointing down', 'Cover facing the column'], connect: [['mechanical', 'Bolt the upper arm to the J2 reducer output']], explain: 'The upper arm is the main lever. Support it with a crane until the bolts are torqued.', hint: 'It mounts on the output side of the shoulder gear.' },
        { component: 'j3-reducer', on: 'upper-arm', point: 'Elbow bore at the top of the upper arm', orient: ['Output flange facing the forearm', 'Output flange facing outwards'], connect: [['mechanical', 'Fit and torque the J3 reducer']], explain: 'The J3 reducer drives the forearm.', hint: 'It sits in the bore at the top of the upper arm.' },
        { component: 'forearm', on: 'j3-reducer', point: 'J3 reducer output flange', orient: ['Wrist end pointing forward, motor seats at the rear', 'Wrist end pointing back'], connect: [['mechanical', 'Bolt the forearm housing to the J3 reducer output']], explain: 'The forearm housing carries the wrist motors at its rear, which also counterbalance the wrist.', hint: 'Mount it on the elbow gear with the motor seats behind the elbow.' },
        motorUnit(3, 'forearm', 'Elbow, opposite side to the reducer', 'down'),
        { component: 'j4-reducer', on: 'forearm', point: 'Front bore of the forearm housing', orient: ['Output flange facing forward', 'Output flange facing the housing'], connect: [['mechanical', 'Fit the J4 reducer in the front bore']], explain: 'The J4 gear rolls the forearm tube and wrist.', hint: 'It sits at the front of the forearm housing.' },
        motorUnit(4, 'forearm', 'Rear motor seat (top)', 'up'),
        motorUnit(5, 'forearm', 'Rear motor seat (lower, left)', 'out'),
        motorUnit(6, 'forearm', 'Rear motor seat (lower, right)', 'out'),
        { component: 'wrist-housing', on: 'j4-reducer', point: 'J4 reducer output', orient: ['Yoke at the far end, cheeks vertical', 'Yoke cheeks horizontal'], connect: [['mechanical', 'Bolt the forearm tube to the J4 output'], ['mechanical', 'Couple the J5 and J6 drive shafts through the hollow tube']], explain: 'The forearm tube carries the drive shafts for J5 and J6 from the rear motors to the wrist.', hint: 'It mounts on the J4 output at the front of the forearm.' },
        { component: 'j5-reducer', on: 'wrist-housing', point: 'Wrist yoke cheek', orient: ['Axis across the yoke', 'Axis along the forearm'], connect: [['mechanical', 'Fit the J5 strain-wave gear in the yoke']], explain: 'Strain-wave gears give the wrist high ratios with near-zero backlash in a small space.', hint: 'It sits in the cheek of the wrist yoke.' },
        { component: 'wrist-unit', on: 'j5-reducer', point: 'J5 gear output', orient: ['Nose pointing forward', 'Nose pointing back'], connect: [['mechanical', 'Bolt the wrist unit to the J5 output']], explain: 'The wrist unit bends on J5 and carries the J6 gear.', hint: 'It hangs between the yoke cheeks.' },
        { component: 'j6-reducer', on: 'wrist-unit', point: 'Front of the wrist unit', orient: ['Output facing forward', 'Output facing the wrist'], connect: [['mechanical', 'Fit the J6 strain-wave gear']], explain: 'The J6 gear turns the tool flange.', hint: 'At the nose of the wrist unit.' },
        { component: 'tool-flange', on: 'j6-reducer', point: 'J6 gear output', orient: ['Locating pin at the top (zero position)', 'Locating pin at the bottom'], connect: [['mechanical', 'Bolt the flange and fit the locating pin']], explain: 'The flange follows a standard bolt pattern so tools can be exchanged; the pin fixes the tool orientation.', hint: 'The last mechanical part of the arm.' },
        { component: 'dress-pack', on: 'base-connectors', point: 'Base connector panel to the wrist motors', orient: ['Loops at each joint, clamped to each link', 'Pulled tight between the clamps'], connect: [['electrical', 'Connect motor power and brake leads to each motor'], ['feedback', 'Connect each encoder cable'], ['mechanical', 'Clamp the dress pack with bend loops at J1 to J4']], explain: 'The dress pack must flex through every joint: leaving loops at each joint stops it from being pulled tight at the end of travel.', hint: 'It runs from the base panel along each link to the motors.' },
        { component: 'tool', on: 'tool-flange', point: 'Tool flange', orient: ['Aligned to the locating pin', 'Rotated 90 degrees off the pin'], connect: [['mechanical', 'Bolt the tool to the flange on the locating pin'], ['pneumatic', 'Connect the tool air or vacuum line'], ['electrical', 'Connect the tool signal cable']], explain: 'The tool is set up in the controller with its centre point and mass, so the robot moves the tool tip correctly and knows its payload.', hint: 'Use the locating pin so the tool centre point matches the controller data.' },
        { component: 'controller', on: null, point: 'Floor beside the cell, outside the guarding', orient: ['Door facing the operator aisle', 'Door facing the wall'], connect: [['electrical', 'Connect the mains supply and protective earth'], ['data', 'Connect the controller network']], explain: 'The controller stands outside the safeguarded space so it can be reached without entering the cell.', hint: 'It stands outside the cell.' },
        { component: 'servo-drives', on: 'controller', point: 'Drive rack inside the cabinet', orient: ['Axis 1 to 6 from left to right', 'Any order'], connect: [['electrical', 'Connect the DC bus and the motor outputs'], ['data', 'Connect the drive bus from the controller']], explain: 'One drive channel per axis turns the controller command into motor current.', hint: 'They mount in the cabinet rack.' },
        { component: 'safety-controller', on: 'controller', point: 'Safety section of the cabinet', orient: ['Upright on the DIN rail', 'Sideways'], connect: [['electrical', 'Wire the emergency stops on two channels'], ['electrical', 'Wire the safe torque off to the drives']], explain: 'The safety controller removes motor power on an emergency stop or open guard, independently of the program.', hint: 'Next to the drives in the cabinet.' },
        { component: 'cabinet-power', on: 'controller', point: 'Power section of the cabinet', orient: ['Main switch handle on the door', 'Handle inside'], connect: [['electrical', 'Wire the main switch, 24 V supply and motor contactors']], explain: 'The main switch isolates the robot for maintenance and can be locked off.', hint: 'Where the mains enters the cabinet.' },
        { component: 'robot-cables', on: 'controller', point: 'Controller to the base connector panel', orient: ['Laid in a floor duct', 'Across the walkway'], connect: [['electrical', 'Connect the motor power cable at both ends'], ['feedback', 'Connect the signal cable at both ends']], explain: 'The robot cable set links the controller to the arm. It is protected in a duct where people walk.', hint: 'From the cabinet to the connector panel on the base.' },
        { component: 'teach-pendant', on: 'controller', point: 'Pendant connector on the cabinet', orient: ['Hung on its holder', 'Left on the floor'], connect: [['data', 'Plug in the pendant cable'], ['electrical', 'Confirm the pendant emergency stop is in the safety circuit']], explain: 'The pendant is used to jog and teach. Its emergency stop and enabling switch are part of the safety circuit.', hint: 'It plugs into the controller.', with: ['pendant-estop', 'enabling-switch'] },
    ]);
    // Optional parts (sensors) are added only when selected in Customise; their assembly steps are generated alongside.
    const optional = steps(comps, [
        { component: 'ft-sensor', on: 'tool-flange', point: 'Between the flange and the tool', orient: ['Cable exit away from the dress pack loop', 'Cable exit trapped under the tool'], connect: [['mechanical', 'Bolt the sensor to the flange on the locating pin'], ['data', 'Connect the sensor cable to the controller']], explain: 'The force/torque sensor sits between the flange and the tool, so every force on the tool passes through it.', hint: 'It goes on the flange before the tool.' },
        { component: 'wrist-camera', on: 'wrist-unit', point: 'Camera bracket on the wrist unit', orient: ['Looking along the tool axis', 'Looking back at the arm'], connect: [['mechanical', 'Fit the camera bracket'], ['data', 'Connect the camera Ethernet cable']], explain: 'A camera on the wrist moves with the tool, so it can check each part before the pick.', hint: 'On the wrist, looking where the tool works.' },
    ]);
    const name = heavy ? 'heavy-payload robot' : 'six-axis robot';
    return {
        id: v.id,
        familyId: v.familyId,
        name: v.name,
        genericLabel: heavy ? 'Generic heavy-payload six-axis robot' : 'Generic medium-payload six-axis robot',
        description: heavy
            ? 'Large six-axis arm with cast links, large cycloidal reducers and a gravity balancer on the shoulder, for heavy parts at long reach.'
            : 'The most common industrial robot: six rotary axes from a floor-mounted base to a tool flange, with a controller cabinet and teach pendant.',
        applications: heavy ? ['Heavy material handling', 'Machine tending of large parts', 'Spot welding of car bodies'] : ['Machine tending', 'Material handling', 'Arc welding', 'Assembly'],
        characteristics: heavy ? ['6 axes', 'Gravity balancer on axis 2', 'Cast links, large RV reducers', 'Practice simulation payload 210 kg'] : ['6 axes', 'Wrist motors at the forearm rear', 'RV reducers on axes 1 to 3, strain-wave on the wrist', 'Practice simulation payload 12 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: heavy ? ['automotive-manufacturing', 'metal-fabrication', 'aerospace'] : ['automotive-manufacturing', 'metal-fabrication', 'general-manufacturing', 'electronics-manufacturing'],
        applicationIds: heavy ? ['app-material-handling', 'app-spot-welding', 'app-machine-tending'] : ['app-machine-tending', 'app-material-handling', 'app-arc-welding', 'app-assembly'],
        classificationId: 'articulated-robots',
        components: comps,
        joints,
        sequences: [
            {
                id: 'pick-place',
                name: 'Pick and place',
                description: 'Move from home to a pick position, close the tool, carry the part and place it.',
                poses: [
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0, j5: 30, j6: 0 }, tool: 0 },
                    { label: 'Above pick', joints: { j1: -45, j2: 25, j3: 30, j4: 0, j5: 35, j6: 0 }, tool: 0 },
                    { label: 'Pick', joints: { j1: -45, j2: 35, j3: 40, j4: 0, j5: 15, j6: 0 }, tool: 1 },
                    { label: 'Lift', joints: { j1: -45, j2: 20, j3: 20, j4: 0, j5: 50, j6: 0 }, tool: 1 },
                    { label: 'Above place', joints: { j1: 50, j2: 25, j3: 30, j4: 0, j5: 35, j6: 90 }, tool: 1 },
                    { label: 'Place', joints: { j1: 50, j2: 35, j3: 40, j4: 0, j5: 15, j6: 90 }, tool: 0 },
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0, j5: 30, j6: 0 }, tool: 0 },
                ],
            },
            {
                id: 'wrist-demo',
                name: 'Wrist orientation',
                description: 'Holds the arm still and turns the three wrist axes to show how they orient the tool.',
                poses: [
                    { label: 'Ready', joints: { j1: 0, j2: 10, j3: 10, j4: 0, j5: 0, j6: 0 } },
                    { label: 'Roll J4', joints: { j1: 0, j2: 10, j3: 10, j4: 90, j5: 0, j6: 0 } },
                    { label: 'Bend J5', joints: { j1: 0, j2: 10, j3: 10, j4: 90, j5: 60, j6: 0 } },
                    { label: 'Turn J6', joints: { j1: 0, j2: 10, j3: 10, j4: 90, j5: 60, j6: 180 } },
                    { label: 'Ready', joints: { j1: 0, j2: 10, j3: 10, j4: 0, j5: 0, j6: 0 } },
                ],
            },
        ],
        toolAction: { on: 'Close / activate tool', off: 'Open / release tool' },
        sim: heavy
            ? { payloadKg: 210, reachMm: 2650, repeatabilityMm: 0.06, speedNote: 'Practice simulation: axis speeds reduced at full payload.', massKg: 1100, moveSeconds: 2.2 }
            : { payloadKg: 12, reachMm: 1450, repeatabilityMm: 0.03, speedNote: 'Practice simulation: full-speed moves take about one second.', massKg: 160, moveSeconds: 1.2 },
        learn: {
            definition: verified(`An articulated ${name} is a serial chain of six rotary joints from a fixed base to a tool flange: an automatically controlled, reprogrammable, multipurpose manipulator.`, SRC.structure, SRC.classes),
            purpose: inferred(heavy ? 'Moves heavy parts (castings, engine blocks, car body sections) with the reach and dexterity of an arm.' : 'Positions and orients a tool anywhere in a large workspace, so one machine can weld, handle, tend machines or assemble.', SRC.structure, SRC.applicationTable),
            workingPrinciple: verified('The controller interpolates the programmed path, computes joint angles (inverse kinematics) and sends position commands to a servo drive per axis; each drive closes current, speed and position loops using the motor encoder.', SRC.control),
            architecture: inferred('Axes 1 to 3 (base, shoulder, elbow) place the wrist; axes 4 to 6 (roll, bend, roll) orient the tool. Wrist motors sit at the rear of the forearm and drive the wrist through shafts and gears.', SRC.structure),
            dof: verified('Six rotary degrees of freedom: the minimum to reach any position with any orientation inside the workspace.', SRC.structure),
            materials: inferred('Cast iron or cast aluminium links, hardened alloy-steel gears, aluminium motor housings, painted finish.', SRC.materials),
            actuation: verified('AC permanent-magnet servo motors with cycloidal (RV) reducers on the main axes and strain-wave gears on the wrist; spring-applied holding brakes on each motor.', SRC.actuation),
            sensors: verified('Absolute multi-turn encoders on every motor, motor current sensing, optional force/torque sensor and vision at the tool.', SRC.sensing),
            controller: verified('Proprietary robot controller with servo drives in a cabinet, programmed with a teach pendant or offline programming, and linked to a PLC in the cell.', SRC.control),
            advantages: ['Large, dexterous workspace from a small footprint', 'One robot can do many tasks by changing the tool and program', 'High repeatability'],
            limitations: ['Needs guarding or a risk-assessed safety concept when people are near', 'Singular positions where two axes line up', heavy ? 'Large floor area and a strong foundation are needed' : 'Payload falls quickly with long reach'],
            maintenance: ['Grease or oil change of the reducers at the service interval', 'Encoder backup battery replacement', 'Dress pack and cable inspection', 'Brake test of every axis', heavy ? 'Balancer pre-charge and pivot check' : 'Check of the tool flange bolts and tool centre point'],
            commonFaults: ['Encoder position loss (dead backup battery, cable fault)', 'Reducer wear (backlash, vibration)', 'Dress pack damage at joint loops', 'Motor over-temperature from wrong payload data'],
            industrialUsage: verified('Welding, painting, handling and machine tending in automotive, metal fabrication and general manufacturing.', SRC.structure, SRC.applicationTable),
        },
        assembly: [...assemblySteps, ...optional],
        repairs: [
            encoderFault({ id: 'r-j2-encoder', joint: 'J2 shoulder', faulty: 'j2-encoder', motor: 'j2-motor', testJointId: 'j2' }),
            brakeFault({ id: 'r-j3-brake', joint: 'J3 elbow', faulty: 'j3-brake', testJointId: 'j3' }),
            reducerWear({ id: 'r-j1-reducer', joint: 'J1 base', faulty: 'j1-reducer', removeOrder: ['j1-motor'], testJointId: 'j1' }),
            cableFault({ id: 'r-dress', joint: 'Axes 1 to 4', faulty: 'dress-pack', cable: 'dress pack', testJointId: 'j1' }),
            motorOverheat({ id: 'r-j2-motor', joint: 'J2 shoulder', faulty: 'j2-motor', testJointId: 'j2' }),
        ],
        customGroups,
        defaultConfig,
        build: (cfg) => buildIndustrialArm(cfg, heavy),
        extraChannels: heavy ? (ch, cfg) => balancerChannels(true, sel(cfg, 'reach', 'standard'), ch.q2 ?? 0) : undefined,
        componentsFor: (cfg) => {
            const t = sel(cfg, 'tool', defaultConfig.tool as string) as Exclude<ToolKind, 'none'>;
            return comps.map((c) => (c.id === 'tool' ? { ...c, name: TOOL_NAME[t], partRef: TOOL_PART_REF[t] } : c));
        },
        frontAzimuthDeg: 60,
    };
}
