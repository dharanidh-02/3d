/**
 * Robotics Model Library: legged robots (an overview-level family in the research). A twelve-joint
 * quadruped with three quasi-direct-drive actuators per leg, and a bipedal humanoid with actuated
 * hips, knees, ankles, shoulders and elbows. Body height follows from the leg joint angles (forward
 * kinematics in extraChannels), so the feet stay on the floor while the legs bend.
 */

import type { SceneModel, Vec3 } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, block, box, cableRun, camera, cyl, ext, lathe, lidar, rod, roundedRect, solidProfile, sphere, tube, platformProvenance } from '../geometry/kit';
import { MAT, SRC, actuatorFault, assembly, batteryFault, cableFault, comp, compM, inferred, practice, sensorContamination, steps, verified, type StepInput } from '../content';
import type { ComponentDef, ConnectionKind, JointDef, MotionSequence, RobotConfig, RobotModelSource } from '../types';

const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);
const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const conn = (a: [ConnectionKind, string][]) => a;

/**
 * Quasi-direct-drive actuator built along +Y and centred on its origin: housing, stator with
 * windings, rotor, single-stage planetary gear, output flange and encoder board.
 */
function qddActuator(b: RobotBuilder, parent: string, component: string, label: string, o: { at?: Vec3; rot?: Vec3; r: number; len: number; shell?: string; ex?: Vec3; labelled?: boolean }): string {
    const { r, len } = o;
    const g = b.group(b.uid('act'), parent, { at: o.at, rot: o.rot, ex: o.ex, label });
    b.part(g, component, `${label} housing`, tube(r, r * 0.9, len * 0.8, 40), o.shell ?? 'alu-dark', { at: [0, -len * 0.05, 0], behaviour: 'actuator', labelled: o.labelled });
    b.part(g, component, `${label} rear cover`, cyl(r, len * 0.08, 40), o.shell ?? 'alu-dark', { at: [0, -len * 0.47, 0] });
    b.part(g, component, `${label} stator`, tube(r * 0.88, r * 0.66, len * 0.32, 36), 'electrical-steel', { at: [0, -len * 0.18, 0], behaviour: 'actuator' });
    b.part(g, component, `${label} windings`, torus(r * 0.77, r * 0.06), 'copper', { at: [0, -len * 0.02, 0], rot: [90, 0, 0] });
    b.part(g, component, `${label} rotor with magnets`, tube(r * 0.64, r * 0.5, len * 0.3, 36), 'steel-dark', { at: [0, -len * 0.18, 0], behaviour: 'rotating' });
    b.part(g, component, `${label} planetary ring gear`, tube(r * 0.62, r * 0.5, len * 0.16, 36), 'steel', { at: [0, len * 0.12, 0] });
    for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        b.part(g, component, `${label} planet gear`, cyl(r * 0.18, len * 0.12, 18), 'steel', { at: [Math.cos(a) * r * 0.32, len * 0.12, Math.sin(a) * r * 0.32], behaviour: 'rotating' });
    }
    b.part(g, component, `${label} sun gear`, cyl(r * 0.13, len * 0.14, 16), 'steel', { at: [0, len * 0.12, 0] });
    b.part(g, component, `${label} output flange`, cyl(r * 0.8, len * 0.1, 36), 'alu', { at: [0, len * 0.44, 0], behaviour: 'rotating' });
    b.part(g, component, `${label} encoder board`, cyl(r * 0.7, len * 0.03, 28), 'pcb', { at: [0, -len * 0.38, 0], behaviour: 'sensor' });
    return g;
}

function torus(r: number, t: number) {
    return { kind: 'torus' as const, radius: r, tube: t };
}

/* ---------------- Quadruped ---------------- */

const QL = { L1: 0.22, L2: 0.23, foot: 0.022, hipX: 0.29, hipZ: 0.095, out: 0.075 };
const LEGS = [
    { id: 'fl', name: 'Front left', x: 1, z: 1 },
    { id: 'fr', name: 'Front right', x: 1, z: -1 },
    { id: 'rl', name: 'Rear left', x: -1, z: 1 },
    { id: 'rr', name: 'Rear right', x: -1, z: -1 },
];

function quadBodyHeight(ch: Record<string, number>): number {
    let h = 0;
    for (const l of LEGS) {
        const hp = ch[`${l.id}h`] ?? 0;
        const kn = ch[`${l.id}k`] ?? 0;
        const ab = ch[`${l.id}a`] ?? 0;
        h = Math.max(h, (QL.L1 * Math.cos(hp) + QL.L2 * Math.cos(hp + kn)) * Math.cos(ab));
    }
    return h + QL.foot + 0.02;
}

export function buildQuadruped(cfg: RobotConfig): SceneModel {
    const sensors = multi(cfg, 'sensors');
    const b = new RobotBuilder('Quadruped robot');
    const body = b.group('body', 'root', { label: 'Body', motions: [{ kind: 'translate', axis: 'x', channel: 'vx' }, { kind: 'translate', axis: 'y', channel: 'bodyY' }] });
    // Body frame and shell.
    b.part(body, 'body-frame', 'Body frame rails', box(0.68, 0.03, 0.03), 'alu-anodised', { at: [0, -0.03, 0.06] });
    b.part(body, 'body-frame', 'Body frame rails', box(0.68, 0.03, 0.03), 'alu-anodised', { at: [0, -0.03, -0.06] });
    for (const x of [-QL.hipX, 0, QL.hipX]) b.part(body, 'body-frame', 'Frame bulkhead', box(0.025, 0.1, 0.17), 'alu', { at: [x, 0, 0] });
    const shell = b.group('shell', body, { ex: [0, 0.3, 0], label: 'Body shell' });
    b.part(shell, 'body-shell', 'Upper body shell', ext(roundedRect(0.82, 0.24, 0.06), 0.12, [], 0.02), 'paint-yellow', { at: [0, 0, 0], labelled: true });
    b.part(shell, 'body-shell', 'Lower body pan', ext(roundedRect(0.78, 0.2, 0.05), 0.05, [], 0.01), 'paint-dark', { at: [0, -0.085, 0] });
    b.part(shell, 'body-shell', 'Carry handle', rod([-0.12, 0.09, 0], [0.12, 0.09, 0], 0.012), 'plastic-black', {});
    for (const x of [-0.12, 0.12]) b.part(shell, 'body-shell', 'Handle post', box(0.02, 0.03, 0.02), 'plastic-black', { at: [x, 0.075, 0] });
    // Internals.
    block(b, body, 'battery', 'Battery pack', 0.36, 0.06, 0.12, 'battery-pack', { at: [-0.04, -0.035, 0], radius: 0.008, ex: [0, -0.4, 0], labelled: true });
    block(b, body, 'compute', 'Locomotion and perception computer', 0.16, 0.035, 0.12, 'alu-dark', { at: [0.18, 0.025, 0], ex: [0, 0.45, 0], behaviour: 'controller' });
    b.part(body, 'imu', 'Inertial measurement unit', box(0.035, 0.015, 0.035), 'pcb', { at: [0, 0.02, 0], ex: [0, 0.5, 0], behaviour: 'sensor' });
    b.part(body, 'power-board', 'Power distribution board', box(0.12, 0.012, 0.1), 'pcb', { at: [-0.2, 0.02, 0], ex: [0, 0.48, 0], behaviour: 'controller' });
    b.part(body, 'estops', 'Emergency stop button', lathe(solidProfile([[0.018, 0], [0.018, 0.01], [0.011, 0.018]]), 20), 'estop-red', { at: [-0.32, 0.06, 0], behaviour: 'controller' });
    // Perception: stereo cameras front and rear, optional lidar on top.
    camera(b, body, 'cameras', 'Front stereo depth camera', { at: [0.42, 0.0, 0], rot: [0, 90, 0], s: 0.035, stereo: true });
    camera(b, body, 'cameras', 'Rear stereo depth camera', { at: [-0.42, 0.0, 0], rot: [0, -90, 0], s: 0.03, stereo: true });
    if (sensors.includes('lidar')) lidar(b, body, 'lidar', 'Top-mounted 3D lidar', { at: [0.1, 0.105, 0], r: 0.045 });
    if (sensors.includes('arm')) {
        const ag = b.group('arm-mount', body, { at: [0.22, 0.1, 0], ex: [0, 0.3, 0], label: 'Arm mount' });
        b.part(ag, 'arm-payload', 'Arm base', cyl(0.05, 0.04, 28), 'alu-dark', { at: [0, 0.02, 0] });
        b.part(ag, 'arm-payload', 'Arm upper link', rod([0, 0.04, 0], [-0.05, 0.3, 0], 0.025), 'paint-yellow', {});
        b.part(ag, 'arm-payload', 'Arm forearm link', rod([-0.05, 0.3, 0], [0.22, 0.32, 0], 0.02), 'paint-yellow', {});
        b.part(ag, 'arm-payload', 'Arm gripper', box(0.06, 0.03, 0.05), 'plastic-black', { at: [0.25, 0.32, 0] });
    }
    // Legs.
    for (const l of LEGS) {
        const hip = b.group(`${l.id}-hip-g`, body, { at: [l.x * QL.hipX, -0.02, l.z * QL.hipZ], ex: [l.x * 0.15, 0, l.z * 0.2], label: `${l.name} leg` });
        qddActuator(b, hip, `${l.id}-abd`, `${l.name} abduction actuator`, { at: [-l.x * 0.03, 0, 0], rot: l.x > 0 ? ALONG['+x'] : ALONG['-x'], r: 0.045, len: 0.07, ex: [-l.x * 0.08, 0, 0] });
        const ab = b.group(`${l.id}-ab`, hip, { label: `${l.name} abduction`, motions: [{ kind: 'rotate', axis: 'x', channel: `${l.id}a`, scale: l.z }] });
        b.part(ab, `${l.id}-abd`, `${l.name} hip bracket`, box(0.06, 0.05, 0.07), 'alu-dark', { at: [l.x * 0.03, 0, l.z * 0.03] });
        qddActuator(b, ab, `${l.id}-hip`, `${l.name} hip actuator`, { at: [0, 0, l.z * QL.out], rot: l.z > 0 ? ALONG['+z'] : ALONG['-z'], r: 0.045, len: 0.065, ex: [0, 0, l.z * 0.08], labelled: l.id === 'fl' });
        qddActuator(b, ab, `${l.id}-knee`, `${l.name} knee actuator`, { at: [0, 0, l.z * (QL.out - 0.06)], rot: l.z > 0 ? ALONG['+z'] : ALONG['-z'], r: 0.042, len: 0.05, ex: [0, 0, l.z * 0.02] });
        const th = b.group(`${l.id}-thigh-g`, ab, { at: [0, 0, l.z * (QL.out + 0.045)], ex: [0, -0.05, l.z * 0.12], label: `${l.name} thigh`, motions: [{ kind: 'rotate', axis: 'z', channel: `${l.id}h` }] });
        b.part(th, `${l.id}-thigh`, `${l.name} thigh shell`, ext(roundedRect(0.05, 0.035, 0.012), QL.L1, [], 0.004), 'paint-dark', { at: [0, -QL.L1 / 2, 0], labelled: l.id === 'fl' });
        b.part(th, `${l.id}-thigh`, `${l.name} knee linkage rod`, rod([0.015, -0.02, -l.z * 0.02], [0.015, -QL.L1 + 0.03, -l.z * 0.02], 0.006), 'steel', {});
        const kn = b.group(`${l.id}-shin-g`, th, { at: [0, -QL.L1, 0], ex: [0, -0.08, 0], label: `${l.name} shin`, motions: [{ kind: 'rotate', axis: 'z', channel: `${l.id}k` }] });
        b.part(kn, `${l.id}-thigh`, `${l.name} knee joint`, cyl(0.025, 0.05, 24), 'alu', { rot: ALONG['+z'] });
        b.part(kn, `${l.id}-shin`, `${l.name} shin tube`, rod([0, 0, 0], [0, -QL.L2 + 0.02, 0], 0.014), 'carbon', { labelled: l.id === 'fl' });
        b.part(kn, `${l.id}-foot`, `${l.name} rubber foot`, sphere(QL.foot), 'rubber', { at: [0, -QL.L2, 0] });
        b.part(kn, `${l.id}-foot`, `${l.name} foot contact sensor`, cyl(0.012, 0.01, 12), 'pcb', { at: [0, -QL.L2 + 0.022, 0], behaviour: 'sensor' });
        cableRun(b, ab, 'harness', `${l.name} actuator cable`, [[0, 0.04, 0], [-l.x * 0.04, 0.05, -l.z * 0.04], [-l.x * 0.06, 0.02, -l.z * 0.08]], 0.006, 'cable-black');
    }
    b.part('root', 'site', 'Floor step', box(0.4, 0.08, 0.8), 'floor-plate', { at: [1.0, 0.04, 0] });
    return b.model({ viewDistance: 2.2, target: [0, 0.3, 0], provenance: platformProvenance('twelve-joint quadruped (legged) robot'), omissions: ['Leg cables are drawn only at the hip.', 'Body height is solved from the leg joints so the stance legs stay on the floor; body pitch and roll are not simulated.'] });
}

function legComponents(): ComponentDef[] {
    return LEGS.flatMap((l) => [
        assembly(`${l.id}-leg`, `${l.name} leg`, 'legs', 'Three actuators, thigh, shin and foot.'),
        compM(`${l.id}-abd`, `${l.name} abduction actuator`, 'actuator', `${l.id}-leg`, 'Swings the leg sideways (hip roll).', MAT.motor, { partRef: 'bldc-motor', specs: [practice('Gear ratio', '6:1 planetary')] }),
        compM(`${l.id}-hip`, `${l.name} hip actuator`, 'actuator', `${l.id}-leg`, 'Swings the thigh forward and back.', MAT.motor, { partRef: 'bldc-motor' }),
        compM(`${l.id}-knee`, `${l.name} knee actuator`, 'actuator', `${l.id}-leg`, 'Mounted at the hip to keep the leg light; drives the knee through a linkage rod.', MAT.motor, { partRef: 'bldc-motor' }),
        compM(`${l.id}-thigh`, `${l.name} thigh`, 'structure', `${l.id}-leg`, 'Hollow link that carries the knee linkage.', MAT.machinedLink),
        compM(`${l.id}-shin`, `${l.name} shin`, 'structure', `${l.id}-leg`, 'Light lower leg.', MAT.carbon),
        compM(`${l.id}-foot`, `${l.name} foot`, 'mobility', `${l.id}-leg`, 'Rubber foot with a contact sensor.', { material: 'Rubber over an aluminium cup; contact sensor inside.', evidence: 'Generic' }, { partRef: 'tactile-sensor' }),
    ]);
}

const QJ = (l: (typeof LEGS)[number]): JointDef[] => [
    { id: `${l.id}a`, name: `${l.name} abduction`, type: 'revolute', channel: `${l.id}a`, min: -30, max: 30, home: 0, componentIds: [`${l.id}-abd`], description: 'Swings the leg sideways.' },
    { id: `${l.id}h`, name: `${l.name} hip`, type: 'revolute', channel: `${l.id}h`, min: -90, max: 60, home: -40, componentIds: [`${l.id}-hip`, `${l.id}-thigh`], description: 'Swings the thigh.' },
    { id: `${l.id}k`, name: `${l.name} knee`, type: 'revolute', channel: `${l.id}k`, min: 20, max: 160, home: 80, componentIds: [`${l.id}-knee`, `${l.id}-shin`], description: 'Bends the knee.' },
];

function quadPose(label: string, travel: number, legs: Record<string, [number, number, number]>): { label: string; joints: Record<string, number> } {
    const j: Record<string, number> = { drive: travel };
    for (const l of LEGS) {
        const [a, h, k] = legs[l.id] ?? [0, -40, 80];
        j[`${l.id}a`] = a;
        j[`${l.id}h`] = h;
        j[`${l.id}k`] = k;
    }
    return { label, joints: j };
}

export function makeQuadruped(): RobotModelSource {
    const stand: [number, number, number] = [0, -40, 80];
    const lift: [number, number, number] = [0, -15, 105];
    const back: [number, number, number] = [0, -55, 85];
    const all: ComponentDef[] = [
        assembly('robot', 'Quadruped robot', null, 'Body, four legs, sensing and power.'),
        assembly('torso', 'Body', 'robot', 'Frame, shell, power and computing.'),
        compM('body-frame', 'Body frame', 'structure', 'torso', 'Carries the legs, battery and electronics.', MAT.machinedLink),
        compM('body-shell', 'Body shell and handle', 'structure', 'torso', 'Protective shell; handle for carrying.', { material: 'Moulded composite or plastic.', evidence: 'Generic' }),
        compM('battery', 'Battery pack', 'power', 'torso', 'Powers the 12 actuators and the computers.', MAT.battery, { partRef: 'battery-and-bms', specs: [practice('Runtime', '90 min')] }),
        compM('power-board', 'Power distribution board', 'power', 'torso', 'Distributes battery power to the actuators and the computer.', MAT.electronics, { partRef: 'dc-dc-converter' }),
        compM('compute', 'Locomotion and perception computer', 'controller', 'torso', 'Runs balance and gait control at high rate, plus mapping and planning.', MAT.electronics, { partRef: 'mobile-robot-controller' }),
        compM('imu', 'Inertial measurement unit', 'sensor', 'torso', 'Measures body orientation and acceleration for balance.', MAT.electronics, { partRef: 'imu' }),
        compM('cameras', 'Stereo depth cameras', 'sensor', 'torso', 'See the terrain ahead and behind for footstep planning.', { material: 'Aluminium housings, glass lenses.', evidence: 'Generic' }, { partRef: '3d-camera' }),
        compM('lidar', '3D lidar', 'sensor', 'torso', 'Maps the site for autonomous missions.', { material: 'Rotating laser head.', evidence: 'Generic' }, { partRef: 'lidar' }),
        compM('arm-payload', 'Manipulator arm payload', 'end-effector', 'torso', 'Small arm for opening doors and picking objects.', MAT.machinedLink),
        compM('estops', 'Emergency stop', 'safety', 'torso', 'Cuts actuator power; the robot sits down.', { material: 'Push button with safety contacts.', evidence: 'Generic' }, { partRef: 'emergency-stop' }),
        compM('harness', 'Leg harness', 'cabling', 'torso', 'Power and bus cables to the leg actuators.', MAT.cable),
        assembly('legs', 'Legs', 'robot', 'Four legs with three actuators each.'),
        ...legComponents(),
        comp('site', 'Floor step', 'structure', 'robot', 'Obstacle to step onto.', { material: 'Steel plate.', fixture: true }),
    ];
    const comps = (cfg: RobotConfig) => {
        const s = multi(cfg, 'sensors');
        return all.filter((c) => !(c.id === 'lidar' && !s.includes('lidar')) && !(c.id === 'arm-payload' && !s.includes('arm')));
    };
    const legSteps: StepInput[] = LEGS.flatMap((l): StepInput[] => [
        { component: `${l.id}-abd`, on: 'body-frame', point: `${l.name} hip bulkhead`, orient: ['Axis along the body', 'Across the body'], connect: conn([['mechanical', 'Bolt the actuator to the bulkhead'], ['electrical', 'Connect power and bus']]), explain: 'The abduction actuator swings the whole leg sideways for balance and turning.', hint: `${l.name} corner of the body.` },
        { component: `${l.id}-hip`, on: `${l.id}-abd`, point: 'Hip bracket, outer side', orient: ['Axis across the body, output outward', 'Output inward'], connect: conn([['mechanical', 'Bolt to the hip bracket'], ['electrical', 'Connect power and bus']]), explain: 'The hip actuator swings the thigh.', hint: 'On the hip bracket.' },
        { component: `${l.id}-knee`, on: `${l.id}-abd`, point: 'Hip bracket, inner side', orient: ['Coaxial with the hip actuator', 'Offset'], connect: conn([['mechanical', 'Bolt beside the hip actuator'], ['electrical', 'Connect power and bus']]), explain: 'Placing the knee motor at the hip keeps the leg light, so it can swing fast.', hint: 'Beside the hip actuator.' },
        { component: `${l.id}-thigh`, on: `${l.id}-hip`, point: 'Hip actuator output', orient: ['Linkage rod on the knee actuator side', 'Reversed'], connect: conn([['mechanical', 'Bolt the thigh and connect the knee linkage rod to the knee actuator crank']]), explain: 'The rod in the thigh transfers knee torque from the hip-mounted motor.', hint: 'On the hip output.' },
        { component: `${l.id}-shin`, on: `${l.id}-thigh`, point: 'Knee joint', orient: ['Knee bending backwards', 'Bending forwards'], connect: conn([['mechanical', 'Fit the knee shaft and the linkage rod end']]), explain: 'The shin pivots at the knee.', hint: 'At the knee.' },
        { component: `${l.id}-foot`, on: `${l.id}-shin`, point: 'Shin tip', orient: ['Contact sensor inside the cup', 'Missing'], connect: conn([['mechanical', 'Press on the foot'], ['data', 'Connect the contact sensor']]), explain: 'The contact sensor tells the controller when the foot touches down.', hint: 'Bottom of the shin.' },
    ]);
    const poses = [
        quadPose('Stand', 0, {}),
        quadPose('Crouch', 0, { fl: [0, -60, 120], fr: [0, -60, 120], rl: [0, -60, 120], rr: [0, -60, 120] }),
        quadPose('Stand', 0, {}),
        quadPose('Lift FL + RR', 60, { fl: lift, rr: lift, fr: back, rl: back }),
        quadPose('Plant', 120, { fl: stand, rr: stand, fr: stand, rl: stand }),
        quadPose('Lift FR + RL', 180, { fr: lift, rl: lift, fl: back, rr: back }),
        quadPose('Plant', 240, {}),
        quadPose('Lift FL + RR', 300, { fl: lift, rr: lift, fr: back, rl: back }),
        quadPose('Stand', 360, {}),
    ];
    return {
        id: 'quadruped-12dof',
        familyId: 'fam-humanoid-legged',
        name: 'Quadruped Legged Robot',
        genericLabel: 'Generic twelve-joint quadruped with quasi-direct-drive actuators',
        description: 'A four-legged robot with three actuators per leg. It balances dynamically and walks over steps and rough ground, carrying cameras or a small arm.',
        applications: ['Autonomous inspection rounds in plants', 'Site data capture in construction and mining', 'Research in locomotion and control'],
        characteristics: ['12 actuated joints (3 per leg)', 'Dynamic balance from IMU and foot contact', 'Stereo depth cameras front and rear', 'Practice simulation payload 12 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values. The research covers legged robots at overview level.',
        industryIds: ['mining-and-inspection', 'research-and-development'],
        applicationIds: ['app-inspection-testing'],
        classificationId: 'quadruped-robots',
        components: comps({ sensors: ['lidar', 'arm'] }),
        componentsFor: comps,
        joints: [{ id: 'drive', name: 'Walk forward', type: 'prismatic', channel: 'vx', min: -1000, max: 1000, home: 0, componentIds: [], description: 'Distance walked (Practice simulation).' }, ...LEGS.flatMap(QJ)],
        sequences: [{ id: 'trot', name: 'Crouch and trot', description: 'Crouches, stands, then trots forward lifting diagonal leg pairs together.', poses } as MotionSequence],
        sim: { payloadKg: 12, reachMm: 0, speedNote: 'Practice simulation: 1.5 m/s walking.', massKg: 32, moveSeconds: 0.6 },
        learn: {
            definition: verified('Legged robots (quadrupeds and bipeds) walk instead of rolling; the research covers them at overview level within humanoids and legged robots.', SRC.domains, SRC.mobility),
            purpose: inferred('Reach places wheels cannot: stairs, steps, gravel and cluttered sites, mainly for inspection and data capture.', SRC.mobility),
            workingPrinciple: inferred('A balance controller reads the IMU and joint sensors hundreds of times a second and computes the leg forces that keep the body stable. In a trot, diagonal leg pairs swing and land together while the others push; foot contact sensors tell the controller which feet are on the ground.', SRC.mobility, SRC.control),
            architecture: verified('Legged mobility: four legs with three joints each.', SRC.mobility),
            dof: inferred('12 actuated joints (hip abduction, hip and knee on each leg) plus the 6 free body degrees of freedom.', SRC.structure),
            materials: inferred('Aluminium frame and actuator housings, carbon-fibre lower legs, composite shell, rubber feet.', SRC.materials),
            actuation: inferred('High-torque electric motors with low gear ratios (quasi-direct drive) so the legs are back-drivable and absorb impacts.', SRC.actuation),
            sensors: verified('IMU, joint encoders, foot contact, depth cameras and lidar.', SRC.sensing),
            controller: verified('On-board computers for balance and gait control, and for perception and navigation.', SRC.control),
            advantages: ['Crosses steps, stairs and rough ground', 'Small footprint for its mobility', 'Can carry sensors or a small arm'],
            limitations: ['Short battery life', 'Complex control and many actuators', 'Limited payload'],
            maintenance: ['Check feet for wear', 'Check actuator temperatures and backlash', 'Battery health'],
            commonFaults: ['Worn feet slipping', 'Actuator overheating on long missions', 'Camera windows dirty, poor terrain perception'],
            industrialUsage: inferred('Inspection rounds in plants and mines, construction site capture, research.', SRC.applications),
        },
        assembly: steps(all, [
            { component: 'body-frame', on: null, point: 'Assembly stand', orient: ['Front bulkhead forward', 'Reversed'], connect: conn([['mechanical', 'Set the frame on the stand']]), explain: 'Everything mounts to the body frame.', hint: 'Start with the frame.' },
            { component: 'battery', on: 'body-frame', point: 'Battery bay, underneath', orient: ['Connector to the power board', 'Reversed'], connect: conn([['mechanical', 'Latch the battery'], ['electrical', 'Connect the main connector']]), explain: 'Low and central for balance.', hint: 'Underneath the frame.' },
            { component: 'power-board', on: 'body-frame', point: 'Rear electronics bay', orient: ['Outputs to the legs', 'Reversed'], connect: conn([['electrical', 'Connect battery input and the four leg power outputs']]), explain: 'Feeds the actuators and computer.', hint: 'Rear bay.' },
            { component: 'compute', on: 'body-frame', point: 'Front electronics bay', orient: ['Heat sink up', 'Down'], connect: conn([['electrical', 'Connect power'], ['data', 'Connect the actuator bus and cameras']]), explain: 'Runs balance control at high rate.', hint: 'Front bay.' },
            { component: 'imu', on: 'body-frame', point: 'Centre of the frame', orient: ['Axes aligned with the body', 'Rotated'], connect: conn([['data', 'Connect to the computer']]), explain: 'Mounted near the centre and aligned with the body axes.', hint: 'Body centre.' },
            ...legSteps,
            { component: 'harness', on: 'body-frame', point: 'Bulkheads to each leg', orient: ['Slack for leg motion', 'Tight'], connect: conn([['electrical', 'Connect power and bus to each actuator']]), explain: 'Enough slack for the abduction range.', hint: 'From the body to each leg.' },
            { component: 'cameras', on: 'body-frame', point: 'Front and rear of the body', orient: ['Looking outward and slightly down', 'Looking up'], connect: conn([['data', 'Connect to the computer']]), explain: 'See the ground for footstep planning.', hint: 'Body ends.' },
            { component: 'body-shell', on: 'body-frame', point: 'Over the frame', orient: ['Handle on top', 'Upside down'], connect: conn([['mechanical', 'Fit the shell and pan']]), explain: 'Protects the electronics from knocks and water.', hint: 'Over everything.' },
            { component: 'estops', on: 'body-shell', point: 'Rear of the shell', orient: ['Button up', 'Hidden'], connect: conn([['electrical', 'Wire to the actuator power cut-off']]), explain: 'The robot sits down when stopped.', hint: 'Rear top.' },
            { component: 'lidar', on: 'body-shell', point: 'Top rail', orient: ['Level', 'Tilted'], connect: conn([['data', 'Connect to the computer']]), explain: 'Maps the site.', hint: 'On top.' },
            { component: 'arm-payload', on: 'body-shell', point: 'Front payload rail', orient: ['Arm folding backward', 'Forward'], connect: conn([['mechanical', 'Bolt to the rail'], ['electrical', 'Connect payload power and data']]), explain: 'A payload changes the centre of mass: the controller must know its mass.', hint: 'Front of the top rail.' },
        ]),
        repairs: [
            actuatorFault({ id: 'r-knee', joint: 'Front left knee', faulty: 'fl-knee', testJointId: 'flk' }),
            sensorContamination({ id: 'r-cam', joint: 'Front camera', faulty: 'cameras', sensor: 'stereo camera', testJointId: 'drive' }),
            batteryFault({ id: 'r-battery', joint: 'Battery', faulty: 'battery' }),
            cableFault({ id: 'r-harness', joint: 'Rear right leg', faulty: 'harness', cable: 'leg harness', testJointId: 'rra' }),
        ],
        customGroups: [
            { id: 'sensors', label: 'Payloads', kind: 'sensors', multi: true, options: [{ id: 'lidar', label: '3D lidar', description: 'Mapping and autonomy.', loadKg: 1 }, { id: 'arm', label: 'Manipulator arm', description: 'Doors, valves and small objects.', loadKg: 8 }] },
            { id: 'drive', label: 'Actuators', kind: 'drive', options: [{ id: 'standard', label: 'Standard actuators', description: 'Practice simulation payload 12 kg.', capacityKg: 12 }, { id: 'strong', label: 'High-torque actuators', description: 'Practice simulation payload 18 kg; heavier legs.', capacityKg: 18 }] },
            { id: 'payload', label: 'Extra load', kind: 'module', options: [{ id: 'none', label: 'None', description: 'Sensors only.', loadKg: 0 }, { id: 'kit', label: 'Inspection kit, 3 kg', description: 'Practice simulation load.', loadKg: 3 }, { id: 'heavy', label: 'Tool box, 10 kg', description: 'Practice simulation load.', loadKg: 10 }] },
        ],
        defaultConfig: { sensors: ['lidar'], drive: 'standard', payload: 'none' },
        build: buildQuadruped,
        extraChannels: (ch) => ({ bodyY: quadBodyHeight(ch) }),
        frontAzimuthDeg: 55,
    };
}

/* ---------------- Humanoid ---------------- */

const HL = { L1: 0.4, L2: 0.4, ankle: 0.075, hipZ: 0.1, shoulderY: 0.5, shoulderZ: 0.2, U: 0.28, F: 0.26 };
const SIDES = [
    { id: 'l', name: 'Left', z: 1 },
    { id: 'r', name: 'Right', z: -1 },
];

function humanoidPelvisHeight(ch: Record<string, number>): number {
    let h = 0;
    for (const s of SIDES) {
        const hp = ch[`${s.id}hp`] ?? 0;
        const kn = ch[`${s.id}kn`] ?? 0;
        h = Math.max(h, HL.L1 * Math.cos(hp) + HL.L2 * Math.cos(hp - kn));
    }
    return h + HL.ankle + 0.008 + 0.1;
}

export function buildHumanoid(cfg: RobotConfig): SceneModel {
    const hand = sel(cfg, 'hands', 'gripper');
    const b = new RobotBuilder('Humanoid robot');
    const pelvis = b.group('pelvis', 'root', { label: 'Pelvis', motions: [{ kind: 'translate', axis: 'x', channel: 'vx' }, { kind: 'translate', axis: 'y', channel: 'bodyY' }] });
    block(b, pelvis, 'pelvis', 'Pelvis housing', 0.18, 0.12, 0.3, 'paint-white', { at: [0, 0, 0], radius: 0.04, labelled: true });
    // Waist and torso.
    qddActuator(b, pelvis, 'waist', 'Waist yaw actuator', { at: [0, 0.1, 0], r: 0.06, len: 0.06, ex: [0, 0.1, 0] });
    const torso = b.group('torso-g', pelvis, { at: [0, 0.13, 0], ex: [0, 0.25, 0], label: 'Torso', motions: [{ kind: 'rotate', axis: 'y', channel: 'wy' }] });
    b.part(torso, 'torso', 'Torso spine frame', box(0.04, 0.42, 0.04), 'alu-anodised', { at: [-0.06, 0.24, 0] });
    for (const y of [0.1, 0.38]) b.part(torso, 'torso', 'Torso rib frame', box(0.16, 0.025, 0.36), 'alu', { at: [0, y, 0] });
    const shell = b.group('torso-shell', torso, { ex: [0.35, 0, 0], label: 'Chest shell' });
    b.part(shell, 'torso-shell', 'Chest shell', ext(roundedRect(0.24, 0.38, 0.07), 0.38, [], 0.015), 'paint-white', { at: [0.0, 0.24, 0] });
    b.part(shell, 'torso-shell', 'Chest status light', box(0.004, 0.02, 0.12), 'led-blue', { at: [0.121, 0.4, 0], behaviour: 'indicator' });
    block(b, torso, 'battery', 'Battery pack', 0.1, 0.22, 0.26, 'battery-pack', { at: [-0.02, 0.2, 0], radius: 0.01, ex: [-0.4, 0, 0], labelled: true });
    block(b, torso, 'compute', 'Whole-body control computer', 0.06, 0.1, 0.18, 'alu-dark', { at: [0.06, 0.32, 0], ex: [-0.35, 0.1, 0], behaviour: 'controller' });
    b.part(torso, 'imu', 'Inertial measurement unit', box(0.03, 0.012, 0.03), 'pcb', { at: [0.02, 0.04, 0], ex: [-0.3, -0.1, 0], behaviour: 'sensor' });
    b.part(torso, 'estops', 'Emergency stop button', lathe(solidProfile([[0.016, 0], [0.016, 0.01], [0.01, 0.016]]), 20), 'estop-red', { at: [-0.12, 0.38, 0.1], rot: [0, 0, 90], behaviour: 'controller' });
    // Neck and head.
    qddActuator(b, torso, 'neck', 'Neck yaw actuator', { at: [0, 0.47, 0], r: 0.035, len: 0.04, ex: [0, 0.05, 0] });
    const head = b.group('head-g', torso, { at: [0, 0.52, 0], ex: [0, 0.2, 0], label: 'Head', motions: [{ kind: 'rotate', axis: 'y', channel: 'ny' }] });
    b.part(head, 'head', 'Head shell', lathe(solidProfile([[0.08, 0], [0.1, 0.06], [0.1, 0.14], [0.07, 0.2], [0.02, 0.21]]), 40), 'paint-white', {});
    b.part(head, 'head', 'Face visor', box(0.02, 0.07, 0.16), 'glass-dark', { at: [0.09, 0.1, 0] });
    camera(b, head, 'head-cameras', 'Head stereo cameras', { at: [0.085, 0.1, 0], rot: [0, 90, 0], s: 0.03, stereo: true });
    // Arms.
    for (const s of SIDES) {
        const sh = b.group(`${s.id}-sh-g`, torso, { at: [0, HL.shoulderY - 0.13 + 0.13, s.z * HL.shoulderZ], ex: [0, 0, s.z * 0.2], label: `${s.name} shoulder` });
        qddActuator(b, sh, `${s.id}-shoulder`, `${s.name} shoulder pitch actuator`, { at: [0, 0, -s.z * 0.02], rot: s.z > 0 ? ALONG['+z'] : ALONG['-z'], r: 0.05, len: 0.06 });
        const sp = b.group(`${s.id}-sp`, sh, { label: `${s.name} shoulder pitch`, motions: [{ kind: 'rotate', axis: 'z', channel: `${s.id}sp` }] });
        qddActuator(b, sp, `${s.id}-shoulder`, `${s.name} shoulder roll actuator`, { at: [0, -0.02, s.z * 0.05], rot: ALONG['+x'], r: 0.04, len: 0.06 });
        const sr = b.group(`${s.id}-sr`, sp, { at: [0, -0.02, s.z * 0.06], label: `${s.name} shoulder roll`, motions: [{ kind: 'rotate', axis: 'x', channel: `${s.id}sr`, scale: -s.z }] });
        b.part(sr, `${s.id}-upper-arm`, `${s.name} upper arm`, rod([0, -0.03, 0], [0, -HL.U, 0], 0.035), 'paint-white', { labelled: s.id === 'l' });
        qddActuator(b, sr, `${s.id}-elbow`, `${s.name} elbow actuator`, { at: [0, -HL.U, 0], rot: ALONG['+z'], r: 0.035, len: 0.06 });
        const el = b.group(`${s.id}-el`, sr, { at: [0, -HL.U, 0], ex: [0, -0.06, 0], label: `${s.name} elbow`, motions: [{ kind: 'rotate', axis: 'z', channel: `${s.id}el` }] });
        b.part(el, `${s.id}-forearm`, `${s.name} forearm`, rod([0, -0.03, 0], [0, -HL.F, 0], 0.03), 'paint-white', {});
        b.part(el, `${s.id}-forearm`, `${s.name} wrist actuator`, cyl(0.028, 0.04, 24), 'alu-dark', { at: [0, -HL.F + 0.01, 0] });
        const hg = b.group(`${s.id}-hand-g`, el, { at: [0, -HL.F - 0.02, 0], ex: [0, -0.06, 0], label: `${s.name} hand` });
        if (hand === 'dexterous') {
            b.part(hg, `${s.id}-hand`, `${s.name} palm`, box(0.03, 0.08, 0.07), 'paint-dark', { at: [0, -0.04, 0] });
            for (let i = 0; i < 4; i += 1) {
                const fg = b.group(b.uid('fing'), hg, { at: [0, -0.08, -0.027 + i * 0.018], label: 'Finger', motions: [{ kind: 'rotate', axis: 'z', channel: 'tool', scale: 1.1 }] });
                b.part(fg, `${s.id}-hand`, `${s.name} finger`, box(0.014, 0.06, 0.014), 'plastic-black', { at: [0, -0.03, 0] });
            }
            const tg = b.group(b.uid('thumb'), hg, { at: [0.015, -0.03, s.z * 0.035], label: 'Thumb', motions: [{ kind: 'rotate', axis: 'x', channel: 'tool', scale: -s.z * 0.8 }] });
            b.part(tg, `${s.id}-hand`, `${s.name} thumb`, box(0.014, 0.05, 0.014), 'plastic-black', { at: [0, -0.025, 0] });
        } else {
            b.part(hg, `${s.id}-hand`, `${s.name} gripper body`, box(0.05, 0.06, 0.07), 'paint-dark', { at: [0, -0.03, 0] });
            for (const side of [1, -1]) {
                const fg = b.group(b.uid('jaw'), hg, { at: [0, -0.06, side * 0.02], label: 'Jaw', motions: [{ kind: 'translate', axis: 'z', channel: 'tool', scale: -side * 0.015 }] });
                b.part(fg, `${s.id}-hand`, `${s.name} gripper finger`, box(0.03, 0.06, 0.01), 'plastic-black', { at: [0, -0.03, 0] });
            }
        }
    }
    // Legs.
    for (const s of SIDES) {
        const hip = b.group(`${s.id}-hip-g`, pelvis, { at: [0, -0.04, s.z * HL.hipZ], ex: [0, -0.05, s.z * 0.2], label: `${s.name} hip` });
        qddActuator(b, hip, `${s.id}-hip`, `${s.name} hip yaw actuator`, { at: [0, 0.0, 0], r: 0.045, len: 0.05 });
        qddActuator(b, hip, `${s.id}-hip`, `${s.name} hip roll actuator`, { at: [-0.04, -0.06, 0], rot: ALONG['+x'], r: 0.05, len: 0.07 });
        const hp = b.group(`${s.id}-hp`, hip, { at: [0, -0.06, 0], label: `${s.name} hip pitch`, motions: [{ kind: 'rotate', axis: 'z', channel: `${s.id}hp` }] });
        qddActuator(b, hp, `${s.id}-hip`, `${s.name} hip pitch actuator`, { at: [0, 0, s.z * 0.04], rot: s.z > 0 ? ALONG['+z'] : ALONG['-z'], r: 0.06, len: 0.07, labelled: s.id === 'l' });
        b.part(hp, `${s.id}-thigh`, `${s.name} thigh`, ext(roundedRect(0.08, 0.07, 0.025), HL.L1 - 0.06, [], 0.006), 'paint-white', { at: [0, -HL.L1 / 2, 0], labelled: s.id === 'l' });
        qddActuator(b, hp, `${s.id}-knee`, `${s.name} knee actuator`, { at: [0, -HL.L1, s.z * 0.0], rot: ALONG['+z'], r: 0.055, len: 0.08 });
        const kn = b.group(`${s.id}-kn`, hp, { at: [0, -HL.L1, 0], ex: [0, -0.08, 0], label: `${s.name} knee`, motions: [{ kind: 'rotate', axis: 'z', channel: `${s.id}kn`, scale: -1 }] });
        b.part(kn, `${s.id}-shin`, `${s.name} shin`, ext(roundedRect(0.07, 0.06, 0.022), HL.L2 - 0.08, [], 0.006), 'paint-white', { at: [0, -HL.L2 / 2, 0] });
        b.part(kn, `${s.id}-ankle`, `${s.name} ankle actuator push rods`, rod([0.03, -0.06, 0.02], [0.03, -HL.L2 + 0.03, 0.02], 0.007), 'steel', {});
        b.part(kn, `${s.id}-ankle`, `${s.name} ankle actuator push rods`, rod([0.03, -0.06, -0.02], [0.03, -HL.L2 + 0.03, -0.02], 0.007), 'steel', {});
        qddActuator(b, kn, `${s.id}-ankle`, `${s.name} ankle actuator`, { at: [-0.02, -0.08, 0], r: 0.04, len: 0.06 });
        const an = b.group(`${s.id}-an`, kn, { at: [0, -HL.L2, 0], ex: [0, -0.06, 0], label: `${s.name} ankle`, motions: [{ kind: 'rotate', axis: 'z', channel: `${s.id}an` }] });
        b.part(an, `${s.id}-shin`, `${s.name} ankle joint`, cyl(0.025, 0.07, 20), 'alu', { rot: ALONG['+z'] });
        b.part(an, `${s.id}-foot`, `${s.name} foot`, ext(roundedRect(0.24, 0.1, 0.03), 0.035, [], 0.008), 'paint-dark', { at: [0.03, -HL.ankle + 0.0175, 0] });
        b.part(an, `${s.id}-foot`, `${s.name} sole`, box(0.23, 0.008, 0.095), 'rubber', { at: [0.03, -HL.ankle - 0.004, 0] });
        b.part(an, `${s.id}-foot`, `${s.name} foot force/torque sensor`, cyl(0.03, 0.02, 24), 'alu', { at: [0, -HL.ankle + 0.045, 0], behaviour: 'sensor' });
    }
    // Totes on a shelf for context.
    b.part('root', 'site', 'Shelf', box(0.4, 0.8, 0.9), 'paint-grey', { at: [0.75, 0.4, -0.75] });
    b.part('root', 'site', 'Tote', box(0.3, 0.15, 0.4), 'paint-blue', { at: [0.72, 0.875, -0.75] });
    void tube;
    return b.model({ viewDistance: 3, target: [0, 0.9, 0], provenance: platformProvenance('bipedal humanoid robot'), omissions: ['Only hip pitch, knee and ankle pitch move in the simulation; hip yaw and roll actuators are drawn but held.', 'Body height is solved from the leg joints so the stance foot stays on the floor; balance dynamics are not simulated.'] });
}

export function makeHumanoid(): RobotModelSource {
    const side = (s: (typeof SIDES)[number]): ComponentDef[] => [
        assembly(`${s.id}-arm`, `${s.name} arm`, 'arms', 'Shoulder, elbow and hand.'),
        compM(`${s.id}-shoulder`, `${s.name} shoulder actuators (pitch, roll)`, 'actuator', `${s.id}-arm`, 'Raise and swing the arm.', MAT.motor, { partRef: 'frameless-torque-motor' }),
        compM(`${s.id}-upper-arm`, `${s.name} upper arm`, 'structure', `${s.id}-arm`, 'Link between shoulder and elbow.', MAT.machinedLink),
        compM(`${s.id}-elbow`, `${s.name} elbow actuator`, 'actuator', `${s.id}-arm`, 'Bends the elbow.', MAT.motor, { partRef: 'frameless-torque-motor' }),
        compM(`${s.id}-forearm`, `${s.name} forearm and wrist`, 'structure', `${s.id}-arm`, 'Carries the wrist actuator and hand.', MAT.machinedLink),
        comp(`${s.id}-hand`, `${s.name} hand`, 'end-effector', `${s.id}-arm`, 'Grips totes and objects.', { material: MAT.fingers.material, evidence: 'Inferred', partRef: 'adaptive-gripper' }),
        assembly(`${s.id}-leg`, `${s.name} leg`, 'legs', 'Hip, knee, ankle and foot.'),
        compM(`${s.id}-hip`, `${s.name} hip actuators (yaw, roll, pitch)`, 'actuator', `${s.id}-leg`, 'Three actuators give the hip its ball-joint-like motion.', MAT.motor, { partRef: 'frameless-torque-motor', specs: [practice('Peak torque (pitch)', '250 Nm')] }),
        compM(`${s.id}-thigh`, `${s.name} thigh`, 'structure', `${s.id}-leg`, 'Upper leg link.', MAT.machinedLink),
        compM(`${s.id}-knee`, `${s.name} knee actuator`, 'actuator', `${s.id}-leg`, 'The most heavily loaded joint when crouching and lifting.', MAT.motor, { partRef: 'frameless-torque-motor' }),
        compM(`${s.id}-shin`, `${s.name} shin`, 'structure', `${s.id}-leg`, 'Lower leg link.', MAT.machinedLink),
        compM(`${s.id}-ankle`, `${s.name} ankle actuator and push rods`, 'actuator', `${s.id}-leg`, 'Mounted high on the shin; push rods move the ankle to keep the foot light.', MAT.motor, { partRef: 'linear-actuator' }),
        compM(`${s.id}-foot`, `${s.name} foot with force/torque sensor`, 'sensor', `${s.id}-leg`, 'Measures the ground reaction force for balance.', { material: 'Aluminium foot plate, rubber sole, strain-gauge sensor.', evidence: 'Generic' }, { partRef: 'force-torque-sensor' }),
    ];
    const all: ComponentDef[] = [
        assembly('robot', 'Humanoid robot', null, 'Torso, head, arms and legs.'),
        assembly('trunk', 'Torso and head', 'robot', 'Pelvis, torso, power, computing and head.'),
        compM('pelvis', 'Pelvis', 'structure', 'trunk', 'Carries the legs and the waist actuator.', MAT.machinedLink),
        compM('waist', 'Waist yaw actuator', 'actuator', 'trunk', 'Turns the torso.', MAT.motor, { partRef: 'frameless-torque-motor' }),
        compM('torso', 'Torso frame', 'structure', 'trunk', 'Spine and ribs that carry the arms and battery.', MAT.machinedLink),
        compM('torso-shell', 'Chest shell', 'structure', 'trunk', 'Protective cover with status light.', { material: 'Moulded plastic or composite.', evidence: 'Generic' }),
        compM('battery', 'Battery pack', 'power', 'trunk', 'In the torso, near the centre of mass.', MAT.battery, { partRef: 'battery-and-bms', specs: [practice('Runtime', '2 h')] }),
        compM('compute', 'Whole-body control computer', 'controller', 'trunk', 'Balance, walking and manipulation control; AI perception.', MAT.electronics, { partRef: 'mobile-robot-controller' }),
        compM('imu', 'Inertial measurement unit', 'sensor', 'trunk', 'Senses torso orientation for balance.', MAT.electronics, { partRef: 'imu' }),
        compM('estops', 'Emergency stop', 'safety', 'trunk', 'Stops the robot in a safe posture.', { material: 'Push button with safety contacts.', evidence: 'Generic' }, { partRef: 'emergency-stop' }),
        compM('neck', 'Neck actuator', 'actuator', 'trunk', 'Turns the head.', MAT.motor, { partRef: 'bldc-motor' }),
        compM('head', 'Head', 'structure', 'trunk', 'Houses the cameras.', { material: 'Moulded plastic with glass visor.', evidence: 'Generic' }),
        compM('head-cameras', 'Head stereo cameras', 'sensor', 'head', 'Depth perception for walking and grasping.', { material: 'Glass lenses, aluminium body.', evidence: 'Generic' }, { partRef: '3d-camera' }),
        assembly('arms', 'Arms', 'robot', 'Two arms with hands.'),
        assembly('legs', 'Legs', 'robot', 'Two legs.'),
        ...SIDES.flatMap(side),
        comp('site', 'Shelf and tote', 'structure', 'robot', 'Workstation context.', { material: 'Steel shelf, plastic tote.', fixture: true }),
    ];
    const comps = (cfg: RobotConfig) => all.map((c) => (c.id.endsWith('-hand') && sel(cfg, 'hands', 'gripper') === 'dexterous' ? { ...c, name: c.name.replace('hand', 'dexterous hand'), partRef: 'adaptive-gripper' } : c));
    const J = (id: string, name: string, ch: string, min: number, max: number, home: number, comps2: string[], d: string): JointDef => ({ id, name, type: 'revolute', channel: ch, min, max, home, componentIds: comps2, description: d });
    const joints: JointDef[] = [
        { id: 'drive', name: 'Walk forward', type: 'prismatic', channel: 'vx', min: -600, max: 600, home: 0, componentIds: [], description: 'Distance walked (Practice simulation).' },
        J('wy', 'Waist yaw', 'wy', -90, 90, 0, ['waist'], 'Turns the torso.'),
        J('ny', 'Neck yaw', 'ny', -70, 70, 0, ['neck'], 'Turns the head.'),
        ...SIDES.flatMap((s) => [
            J(`${s.id}hp`, `${s.name} hip pitch`, `${s.id}hp`, -60, 90, 10, [`${s.id}-hip`, `${s.id}-thigh`], 'Swings the leg forward and back.'),
            J(`${s.id}kn`, `${s.name} knee`, `${s.id}kn`, 0, 130, 20, [`${s.id}-knee`, `${s.id}-shin`], 'Bends the knee.'),
            J(`${s.id}an`, `${s.name} ankle pitch`, `${s.id}an`, -50, 50, 10, [`${s.id}-ankle`, `${s.id}-foot`], 'Tilts the foot (flat when ankle = knee - hip).'),
            J(`${s.id}sp`, `${s.name} shoulder pitch`, `${s.id}sp`, -60, 180, 0, [`${s.id}-shoulder`, `${s.id}-upper-arm`], 'Raises the arm forward.'),
            J(`${s.id}sr`, `${s.name} shoulder roll`, `${s.id}sr`, -10, 100, 8, [`${s.id}-shoulder`], 'Raises the arm sideways.'),
            J(`${s.id}el`, `${s.name} elbow`, `${s.id}el`, 0, 140, 15, [`${s.id}-elbow`, `${s.id}-forearm`], 'Bends the elbow.'),
        ]),
    ];
    const pose = (label: string, j: Record<string, number>, tool = 0) => {
        const base: Record<string, number> = { drive: 0, wy: 0, ny: 0 };
        for (const s of SIDES) Object.assign(base, { [`${s.id}hp`]: 10, [`${s.id}kn`]: 20, [`${s.id}an`]: 10, [`${s.id}sp`]: 0, [`${s.id}sr`]: 8, [`${s.id}el`]: 15 });
        return { label, joints: { ...base, ...j }, tool };
    };
    const legSteps = (s: (typeof SIDES)[number]): StepInput[] => [
        { component: `${s.id}-hip`, on: 'pelvis', point: `${s.name} side of the pelvis`, orient: ['Yaw axis vertical, pitch axis across', 'Rotated'], connect: conn([['mechanical', 'Bolt the hip actuator stack'], ['electrical', 'Connect power and bus']]), explain: 'Yaw, roll and pitch actuators stack to make the hip.', hint: `${s.name} hip.` },
        { component: `${s.id}-thigh`, on: `${s.id}-hip`, point: 'Hip pitch output', orient: ['Knee end down', 'Up'], connect: conn([['mechanical', 'Bolt the thigh to the hip pitch output']]), explain: 'Upper leg link.', hint: 'Below the hip.' },
        { component: `${s.id}-knee`, on: `${s.id}-thigh`, point: 'Bottom of the thigh', orient: ['Axis across the leg', 'Along the leg'], connect: conn([['mechanical', 'Bolt the knee actuator'], ['electrical', 'Connect power and bus']]), explain: 'The knee carries the most torque when crouching.', hint: 'At the knee.' },
        { component: `${s.id}-shin`, on: `${s.id}-knee`, point: 'Knee output', orient: ['Ankle end down', 'Up'], connect: conn([['mechanical', 'Bolt the shin']]), explain: 'Lower leg link.', hint: 'Below the knee.' },
        { component: `${s.id}-ankle`, on: `${s.id}-shin`, point: 'Top of the shin with rods to the ankle', orient: ['Rods to the ankle crank', 'Rods loose'], connect: conn([['mechanical', 'Fit the actuator and push rods'], ['electrical', 'Connect power and bus']]), explain: 'Mounting the ankle motor high keeps the foot light, so the leg swings fast.', hint: 'Upper shin.' },
        { component: `${s.id}-foot`, on: `${s.id}-shin`, point: 'Ankle joint', orient: ['Toe forward, sole down', 'Toe back'], connect: conn([['mechanical', 'Fit the foot on the ankle shaft'], ['data', 'Connect the force/torque sensor']]), explain: 'The foot sensor measures where the weight is: the basis of balance.', hint: 'Bottom of the leg.' },
    ];
    const armSteps = (s: (typeof SIDES)[number]): StepInput[] => [
        { component: `${s.id}-shoulder`, on: 'torso', point: `${s.name} shoulder of the torso frame`, orient: ['Pitch axis across the body', 'Along the body'], connect: conn([['mechanical', 'Bolt the shoulder actuators'], ['electrical', 'Connect power and bus']]), explain: 'Two actuators: pitch and roll.', hint: `${s.name} top of the torso.` },
        { component: `${s.id}-upper-arm`, on: `${s.id}-shoulder`, point: 'Shoulder roll output', orient: ['Elbow end down', 'Up'], connect: conn([['mechanical', 'Bolt the upper arm']]), explain: 'Upper arm link.', hint: 'Below the shoulder.' },
        { component: `${s.id}-elbow`, on: `${s.id}-upper-arm`, point: 'Bottom of the upper arm', orient: ['Axis across the arm', 'Along'], connect: conn([['mechanical', 'Bolt the elbow actuator'], ['electrical', 'Connect power and bus']]), explain: 'Bends the arm.', hint: 'At the elbow.' },
        { component: `${s.id}-forearm`, on: `${s.id}-elbow`, point: 'Elbow output', orient: ['Wrist end down', 'Up'], connect: conn([['mechanical', 'Bolt the forearm'], ['electrical', 'Connect the wrist actuator']]), explain: 'Carries the wrist and hand.', hint: 'Below the elbow.' },
        { component: `${s.id}-hand`, on: `${s.id}-forearm`, point: 'Wrist flange', orient: ['Palm facing inward', 'Outward'], connect: conn([['mechanical', 'Fit the hand'], ['electrical', 'Connect the hand power and signals']]), explain: 'Grips totes and objects.', hint: 'End of the arm.' },
    ];
    return {
        id: 'humanoid-biped',
        familyId: 'fam-humanoid-legged',
        name: 'Bipedal Humanoid Robot',
        genericLabel: 'Generic bipedal humanoid with electric actuators and two-finger or dexterous hands',
        description: 'A human-shaped robot with actuated legs, arms and hands, designed to work in spaces built for people, for example moving totes between shelves.',
        applications: ['Tote handling in warehouses (pilot deployments)', 'Machine tending in human workspaces', 'Research in balance, walking and manipulation'],
        characteristics: ['Bipedal walking with whole-body balance', 'Hips with 3 actuators, knees, ankles with push rods', 'Stereo head cameras, foot force sensors, IMU', 'Practice simulation payload 15 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values. The research covers humanoids at overview level.',
        industryIds: ['warehousing-and-logistics', 'automotive-manufacturing', 'research-and-development'],
        applicationIds: ['app-material-handling', 'app-machine-tending'],
        classificationId: 'bipedal-robots',
        components: comps({}),
        componentsFor: comps,
        joints,
        sequences: [
            {
                id: 'tote',
                name: 'Crouch, grip and lift a tote',
                description: 'Steps up to the shelf, crouches, reaches out, grips and stands up.',
                poses: [
                    pose('Stand', {}),
                    pose('Step forward (left)', { drive: 120, lhp: 30, lkn: 50, lan: 20 }),
                    pose('Step forward (right)', { drive: 240, rhp: 30, rkn: 50, ran: 20 }),
                    pose('Stand', { drive: 300 }),
                    pose('Crouch', { drive: 300, lhp: 45, lkn: 80, lan: 35, rhp: 45, rkn: 80, ran: 35 }),
                    pose('Reach', { drive: 300, lhp: 45, lkn: 80, lan: 35, rhp: 45, rkn: 80, ran: 35, lsp: 80, rsp: 80, lel: 20, rel: 20 }),
                    pose('Grip', { drive: 300, lhp: 45, lkn: 80, lan: 35, rhp: 45, rkn: 80, ran: 35, lsp: 80, rsp: 80, lel: 20, rel: 20 }, 1),
                    pose('Stand with tote', { drive: 300, lsp: 70, rsp: 70, lel: 60, rel: 60 }, 1),
                    pose('Turn torso', { drive: 300, wy: 60, ny: 40, lsp: 70, rsp: 70, lel: 60, rel: 60 }, 1),
                ],
            },
        ],
        toolAction: { on: 'Close hands', off: 'Open hands' },
        sim: { payloadKg: 15, reachMm: 700, speedNote: 'Practice simulation: walking 1 m/s.', massKg: 65, moveSeconds: 1.2 },
        learn: {
            definition: verified('A humanoid robot has a human-like body: legs, torso, arms and head. The research covers humanoids and legged robots as an overview-level domain.', SRC.domains),
            purpose: inferred('Work in places designed for people (stairs, shelves, doors) without changing the workplace; early industrial use is tote handling and simple tending.', SRC.domains, SRC.applications),
            workingPrinciple: inferred('A whole-body controller keeps the centre of mass over the support foot or feet, using the IMU and the foot force sensors. Walking shifts the weight to one foot, swings the other forward and lands it. Arms and hands are controlled together with balance, because reaching moves the centre of mass.', SRC.mobility, SRC.control),
            architecture: verified('Legged humanoid: two legs, torso, two arms, head.', SRC.mobility, SRC.structure),
            dof: inferred('Typically 20 to 40 or more actuated joints; this model shows 14 moving joints and draws the others.', SRC.structure),
            materials: inferred('Aluminium and composite structure, plastic covers, compact high-torque electric actuators.', SRC.materials),
            actuation: inferred('Electric rotary actuators (frameless motors with planetary or strain-wave gears), some driving joints through push rods.', SRC.actuation),
            sensors: verified('Cameras, IMU, joint encoders and foot force/torque sensors.', SRC.sensing),
            controller: verified('On-board whole-body control computer with AI perception.', SRC.control),
            advantages: ['Fits workplaces designed for people', 'One platform for many tasks', 'Arms and legs together extend reach'],
            limitations: ['Early-stage technology, few deployments', 'Short battery life', 'Balance and safety are hard to guarantee'],
            maintenance: ['Actuator health and temperatures', 'Foot sole wear', 'Battery health'],
            commonFaults: ['Actuator overheating in the knees', 'Foot sensor drift', 'Battery capacity loss'],
            industrialUsage: inferred('Pilot deployments in logistics and automotive; mainly research.', SRC.domains),
        },
        assembly: steps(all, [
            { component: 'pelvis', on: null, point: 'Assembly gantry (robot hangs)', orient: ['Leg mounts down', 'Up'], connect: conn([['mechanical', 'Hang the pelvis from the assembly gantry']]), explain: 'Humanoids are assembled hanging, so the legs can be fitted.', hint: 'Start at the pelvis.' },
            { component: 'waist', on: 'pelvis', point: 'Top of the pelvis', orient: ['Axis vertical', 'Horizontal'], connect: conn([['mechanical', 'Bolt the waist actuator'], ['electrical', 'Connect power and bus']]), explain: 'Turns the torso.', hint: 'On the pelvis.' },
            { component: 'torso', on: 'waist', point: 'Waist output', orient: ['Shoulders up', 'Down'], connect: conn([['mechanical', 'Bolt the torso frame']]), explain: 'Carries the arms and battery.', hint: 'On the waist.' },
            { component: 'battery', on: 'torso', point: 'Torso bay', orient: ['Connector up', 'Down'], connect: conn([['mechanical', 'Latch the battery'], ['electrical', 'Connect the main connector']]), explain: 'Near the centre of mass.', hint: 'In the torso.' },
            { component: 'compute', on: 'torso', point: 'Upper torso', orient: ['Vents to the shell openings', 'Blocked'], connect: conn([['electrical', 'Connect power'], ['data', 'Connect the actuator buses and cameras']]), explain: 'Whole-body control.', hint: 'Upper torso.' },
            { component: 'imu', on: 'torso', point: 'Torso base, near the centre of mass', orient: ['Axes aligned with the torso', 'Rotated'], connect: conn([['data', 'Connect to the computer']]), explain: 'Balance depends on accurate orientation.', hint: 'Low in the torso.' },
            ...SIDES.flatMap(legSteps),
            ...SIDES.flatMap(armSteps),
            { component: 'neck', on: 'torso', point: 'Top of the torso', orient: ['Axis vertical', 'Horizontal'], connect: conn([['mechanical', 'Bolt the neck actuator'], ['electrical', 'Connect power and bus']]), explain: 'Turns the head.', hint: 'Top of the torso.' },
            { component: 'head', on: 'neck', point: 'Neck output', orient: ['Visor forward', 'Back'], connect: conn([['mechanical', 'Fit the head']]), explain: 'Houses the cameras.', hint: 'On the neck.' },
            { component: 'head-cameras', on: 'head', point: 'Behind the visor', orient: ['Looking forward', 'Up'], connect: conn([['data', 'Connect to the computer']]), explain: 'Depth perception.', hint: 'Behind the visor.' },
            { component: 'torso-shell', on: 'torso', point: 'Over the torso', orient: ['Status light forward', 'Back'], connect: conn([['mechanical', 'Fit the shell']]), explain: 'Protects the electronics.', hint: 'Over the torso.' },
            { component: 'estops', on: 'torso-shell', point: 'Back of the torso', orient: ['Button reachable', 'Hidden'], connect: conn([['electrical', 'Wire to the actuator power cut-off']]), explain: 'Stops the robot in a safe posture.', hint: 'On the back.' },
        ]),
        repairs: [
            actuatorFault({ id: 'r-knee', joint: 'Left knee', faulty: 'l-knee', testJointId: 'lkn' }),
            actuatorFault({ id: 'r-hip', joint: 'Right hip', faulty: 'r-hip', testJointId: 'rhp' }),
            sensorContamination({ id: 'r-cam', joint: 'Head cameras', faulty: 'head-cameras', sensor: 'stereo camera', testJointId: 'ny' }),
            batteryFault({ id: 'r-battery', joint: 'Battery', faulty: 'battery' }),
        ],
        customGroups: [
            { id: 'hands', label: 'Hands', kind: 'end-effector', options: [{ id: 'gripper', label: 'Two-finger grippers', description: 'Robust, for totes.', loadKg: 0.8 }, { id: 'dexterous', label: 'Dexterous five-finger hands', description: 'For varied objects; less grip force.', loadKg: 1.2, capacityKg: -5 }] },
            { id: 'drive', label: 'Actuators', kind: 'drive', options: [{ id: 'standard', label: 'Standard actuators', description: 'Practice simulation payload 15 kg.', capacityKg: 15 }, { id: 'strong', label: 'High-torque knees and hips', description: 'Practice simulation payload 25 kg.', capacityKg: 25 }] },
            { id: 'payload', label: 'Load carried', kind: 'module', options: [{ id: 'tote', label: 'Tote, 8 kg', description: 'Practice simulation load.', loadKg: 8 }, { id: 'box', label: 'Box, 14 kg', description: 'Practice simulation load.', loadKg: 14 }, { id: 'heavy', label: 'Parts bin, 22 kg', description: 'Practice simulation load.', loadKg: 22 }] },
        ],
        defaultConfig: { hands: 'gripper', drive: 'standard', payload: 'tote' },
        build: buildHumanoid,
        extraChannels: (ch) => ({ bodyY: humanoidPelvisHeight(ch) }),
        frontAzimuthDeg: 70,
    };
}
