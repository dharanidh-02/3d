/**
 * Robotics Model Library: six-axis collaborative robot (power- and force-limiting). Six compact joint
 * modules, each a frameless torque motor, strain-wave gear, brake, encoder and joint electronics in
 * one housing, joined by tubular links. A small control box and a tablet-style teach pendant
 * complete the system. The arm builder is exported so the mobile manipulator can carry the same arm.
 */

import type { SceneModel, Vec3 } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, TOOL_NAME, TOOL_PART_REF, block, cableRun, camera, connector, cyl, endEffector, ftSensor, lathe, rod, solidProfile, platformProvenance, box, type ToolKind } from '../geometry/kit';
import { jointIds, jointModule } from '../geometry/jointModule';
import { MAT, SRC, actuatorFault, assembly, cableFault, comp, compM, encoderFault, inferred, practice, steps, verified, type StepInput } from '../content';
import type { ComponentDef, CustomGroup, JointDef, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);

export interface CobotArmOptions {
    /** Component id prefix for joints and links ("" for the cobot, "arm-" on the mobile manipulator). */
    p: string;
    s: number;
    tool: ToolKind;
    sensors: string[];
    reach: 'standard' | 'long';
    /** Channel prefix ("q" gives q1..q6). */
    ch: string;
}

/** Draws the cobot arm on a parent frame (base at y = 0). */
export function drawCobotArm(b: RobotBuilder, parent: string, o: CobotArmOptions): void {
    const { p, s } = o;
    const L2 = (o.reach === 'long' ? 0.52 : 0.425) * s;
    const L3 = (o.reach === 'long' ? 0.47 : 0.39) * s;
    const id = (n: number) => jointIds(`${p}j${n}`);
    const q = (n: number) => `${o.ch}${n}`;
    // Base.
    b.part(parent, `${p}base`, 'Mounting plate', cyl(0.09 * s, 0.014 * s, 48), 'alu', { at: [0, 0.007 * s, 0] });
    b.part(parent, `${p}base`, 'Base housing', lathe(solidProfile([[0.078 * s, 0.014 * s], [0.074 * s, 0.05 * s], [0.066 * s, 0.075 * s]]), 48), 'cobot-shell', { labelled: true });
    connector(b, parent, `${p}base-cable`, 'Base cable connector', { at: [0.075 * s, 0.035 * s, 0], rot: ALONG['+x'], size: 0.014 * s });
    // J1 (vertical) sits on the base.
    jointModule(b, parent, id(1), { at: [0, 0.135 * s, 0], r: 0.062 * s, len: 0.12 * s, label: 'J1 base joint', ex: [0, 0.08, 0] });
    const j1 = b.group(`${p}j1`, parent, { at: [0, 0.2 * s, 0], ex: [0, 0.18, 0], motions: [{ kind: 'rotate', axis: 'y', channel: q(1) }], label: 'Joint 1' });
    // J2 (shoulder, horizontal axis Z).
    jointModule(b, j1, id(2), { at: [0, 0.055 * s, 0.01 * s], rot: ALONG['+z'], r: 0.062 * s, len: 0.12 * s, label: 'J2 shoulder joint', ex: [0, 0, -0.08] });
    const j2 = b.group(`${p}j2`, j1, { at: [0, 0.055 * s, 0], ex: [0, 0.12, 0.12], motions: [{ kind: 'rotate', axis: 'z', channel: q(2), scale: -1 }], label: 'Joint 2' });
    const zU = 0.115 * s;
    b.part(j2, `${p}upper-arm`, 'Upper arm lower knuckle', cyl(0.06 * s, 0.07 * s, 40), 'cobot-shell', { at: [0, 0, zU], rot: ALONG['+z'] });
    b.part(j2, `${p}upper-arm`, 'Upper arm tube', rod([0, 0, zU], [0, L2, zU], 0.045 * s), 'cobot-shell', { labelled: true });
    b.part(j2, `${p}upper-arm`, 'Upper arm upper knuckle', cyl(0.055 * s, 0.07 * s, 40), 'cobot-shell', { at: [0, L2, zU], rot: ALONG['+z'] });
    // J3 (elbow).
    jointModule(b, j2, id(3), { at: [0, L2, 0.035 * s], rot: ALONG['-z'], r: 0.055 * s, len: 0.1 * s, label: 'J3 elbow joint', ex: [0, 0, -0.06] });
    const j3 = b.group(`${p}j3`, j2, { at: [0, L2, 0], ex: [0.1, 0.12, 0], motions: [{ kind: 'rotate', axis: 'z', channel: q(3), scale: -1 }], label: 'Joint 3' });
    const zF = -0.045 * s;
    b.part(j3, `${p}forearm`, 'Forearm knuckle', cyl(0.05 * s, 0.06 * s, 40), 'cobot-shell', { at: [0, 0, zF], rot: ALONG['+z'] });
    b.part(j3, `${p}forearm`, 'Forearm tube', rod([0, 0, zF], [L3, 0, zF], 0.037 * s), 'cobot-shell', { labelled: true });
    b.part(j3, `${p}forearm`, 'Forearm wrist knuckle', cyl(0.045 * s, 0.06 * s, 40), 'cobot-shell', { at: [L3, 0, zF], rot: ALONG['+z'] });
    // Wrist 1 (axis Z), wrist 2 (axis X), wrist 3 (axis Y, tool down).
    jointModule(b, j3, id(4), { at: [L3, 0, -0.105 * s], rot: ALONG['-z'], r: 0.045 * s, len: 0.08 * s, label: 'J4 wrist 1 joint', ex: [0, 0, -0.06] });
    const j4 = b.group(`${p}j4`, j3, { at: [L3, 0, -0.105 * s], ex: [0.06, 0, -0.06], motions: [{ kind: 'rotate', axis: 'z', channel: q(4), scale: -1 }], label: 'Joint 4' });
    jointModule(b, j4, id(5), { at: [0, -0.085 * s, -0.005 * s], rot: ALONG['+x'], r: 0.045 * s, len: 0.08 * s, label: 'J5 wrist 2 joint', ex: [0, -0.06, 0] });
    b.part(j4, `${p}wrist-link`, 'Wrist link', cyl(0.043 * s, 0.05 * s, 32), 'cobot-shell', { at: [0, -0.04 * s, 0] });
    const j5 = b.group(`${p}j5`, j4, { at: [0, -0.085 * s, 0], ex: [0, -0.08, 0], motions: [{ kind: 'rotate', axis: 'x', channel: q(5) }], label: 'Joint 5' });
    jointModule(b, j5, id(6), { at: [0.08 * s, -0.005 * s, 0], rot: ALONG['-y'], r: 0.045 * s, len: 0.07 * s, label: 'J6 wrist 3 joint', ex: [0.06, 0, 0] });
    b.part(j5, `${p}wrist-link`, 'Wrist 2 to 3 link', cyl(0.042 * s, 0.05 * s, 32), 'cobot-shell', { at: [0.04 * s, 0, 0], rot: ALONG['+x'] });
    const j6 = b.group(`${p}j6`, j5, { at: [0.08 * s, -0.045 * s, 0], rot: [180, 0, 0], ex: [0, -0.06, 0], motions: [{ kind: 'rotate', axis: 'y', channel: q(6) }], label: 'Joint 6' });
    b.part(j6, `${p}flange`, 'Tool flange', cyl(0.032 * s, 0.01 * s, 40), 'alu', { at: [0, 0.005 * s, 0], labelled: true });
    b.part(j6, `${p}flange`, 'Tool I/O connector', cyl(0.006 * s, 0.014 * s, 12), 'connector', { at: [0.034 * s, -0.004 * s, 0], rot: ALONG['+x'] });
    if (o.sensors.includes('camera')) camera(b, j5, `${p}wrist-camera`, 'Wrist camera', { at: [0.08 * s, -0.01 * s, 0.06 * s], rot: [90, 0, 0], s: 0.03 * s });
    let tf = b.group(`${p}tool-frame`, j6, { at: [0, 0.01 * s, 0], label: 'Tool frame' });
    if (o.sensors.includes('ft')) {
        const t = ftSensor(b, tf, `${p}ft-sensor`, 0.8 * s);
        tf = b.group(`${p}tool-frame-2`, tf, { at: [0, t, 0], label: 'Tool frame after sensor' });
    }
    endEffector(b, tf, `${p}tool`, o.tool, 0.8 * s);
}

export function buildCobot(cfg: RobotConfig): SceneModel {
    const mounting = sel(cfg, 'mounting', 'table');
    const tool = sel(cfg, 'tool', 'parallel-gripper') as ToolKind;
    const b = new RobotBuilder('Collaborative robot');
    let armRoot = 'root';
    const H = mounting === 'stand' ? 0.75 : mounting === 'table' ? 0.8 : 0;
    if (mounting === 'table' || mounting === 'stand') {
        const h = H;
        if (mounting === 'table') {
            b.part('root', 'mount', 'Work table top', box(1.3, 0.04, 0.8), 'alu-anodised', { at: [0.25, h - 0.02, 0] });
            for (const [x, z] of [[-0.35, -0.35], [0.85, -0.35], [-0.35, 0.35], [0.85, 0.35]] as [number, number][]) b.part('root', 'mount', 'Table leg (aluminium profile)', box(0.045, h - 0.04, 0.045), 'alu', { at: [x, (h - 0.04) / 2, z] });
        } else {
            b.part('root', 'mount', 'Mobile stand column', box(0.22, h, 0.22), 'paint-dark', { at: [0, h / 2, 0] });
            b.part('root', 'mount', 'Stand foot', box(0.6, 0.04, 0.6), 'paint-dark', { at: [0, 0.02, 0] });
        }
        armRoot = b.group('arm-root', 'root', { at: [0, h, 0], label: 'Arm on mounting' });
    } else if (mounting === 'wall') {
        b.part('root', 'mount', 'Wall plate', box(0.04, 1.4, 0.6), 'paint-grey', { at: [-0.12, 0.7, 0] });
        armRoot = b.group('arm-root', 'root', { at: [-0.1, 0.9, 0], rot: [0, 0, -90], label: 'Arm on wall' });
    }
    drawCobotArm(b, armRoot, { p: '', s: 1, tool, sensors: multi(cfg, 'sensors'), reach: sel(cfg, 'reach', 'standard') as 'standard' | 'long', ch: 'q' });
    // Control box and pendant on the floor beside the table.
    const cb = b.group('cbox', 'root', { at: [-0.7, 0, -0.45], ex: [-0.3, 0, -0.2], label: 'Control box' });
    block(b, cb, 'control-box', 'Control box enclosure', 0.45, 0.4, 0.2, 'paint-grey', { at: [0, 0.2, 0], radius: 0.02 });
    b.part(cb, 'control-box', 'Control box handle', box(0.2, 0.02, 0.03), 'plastic-black', { at: [0, 0.42, 0] });
    b.part(cb, 'control-box', 'Status LED', box(0.04, 0.01, 0.005), 'led-green', { at: [0.15, 0.33, 0.105], behaviour: 'indicator' });
    const pg = b.group('pend', 'root', { at: [-0.7, 0.55, -0.3], rot: [-25, 20, 0], label: 'Teach pendant' });
    block(b, pg, 'teach-pendant', 'Tablet teach pendant', 0.3, 0.025, 0.2, 'plastic-light', { rot: [90, 0, 0], radius: 0.02 });
    b.part(pg, 'teach-pendant', 'Pendant touch screen', box(0.25, 0.15, 0.004), 'screen-blue', { at: [0, 0, 0.014], behaviour: 'indicator' });
    b.part(pg, 'pendant-estop', 'Emergency stop button', lathe(solidProfile([[0.018, 0], [0.018, 0.01], [0.01, 0.016]]), 20), 'estop-red', { at: [0.12, 0.08, 0.016], rot: [90, 0, 0] });
    b.part(pg, 'pendant-estop', 'Emergency stop collar', cyl(0.022, 0.008, 20), 'safety-yellow', { at: [0.12, 0.08, 0.012], rot: [90, 0, 0] });
    const top: Vec3 = mounting === 'wall' ? [-0.12, 0.98, 0] : [0.08, H + 0.035, 0];
    cableRun(b, 'root', 'base-cable', 'Base cable to the control box', [[-0.55, 0.25, -0.45], [-0.45, 0.05, -0.3], [-0.1, 0.02, -0.15], [top[0] - 0.05, Math.max(0.05, top[1] - 0.1), top[2] - 0.05], top], 0.012, 'cable-grey');
    return b.model({
        viewDistance: 2.6,
        target: [0.1, mounting === 'floor' ? 0.45 : 1.1, 0],
        provenance: platformProvenance('six-axis power- and force-limiting collaborative robot'),
        omissions: ['Internal cable routing through the hollow joints is not drawn.', 'Joint modules are drawn with representative internal layouts; the arrangement varies by design.'],
    });
}

/** The six-part component set of one joint module. */
export function jointModuleComponents(prefix: string, label: string, parent: string): ComponentDef[] {
    return [
        compM(`${prefix}-housing`, `${label} joint module`, 'actuator', parent, `Complete drive unit of the ${label.toLowerCase()}: motor, gear, brake, encoder and electronics in one housing.`, MAT.machinedLink, { maintenance: 'Usually replaced as a complete module.' }),
        compM(`${prefix}-motor`, `${label} frameless torque motor`, 'actuator', `${prefix}-housing`, 'Stator and rotor built straight into the joint housing to save length and weight.', MAT.motor, { partRef: 'frameless-torque-motor' }),
        compM(`${prefix}-gear`, `${label} strain-wave gear`, 'transmission', `${prefix}-housing`, 'Flexspline, circular spline and wave generator: high ratio, near-zero backlash.', MAT.gear, { partRef: 'harmonic-drive', specs: [practice('Ratio', '1:100')] }),
        compM(`${prefix}-brake`, `${label} brake`, 'brake', `${prefix}-housing`, 'Holds the joint when power is off or on a protective stop.', MAT.brake, { partRef: 'holding-brake' }),
        compM(`${prefix}-encoder`, `${label} encoder`, 'sensor', `${prefix}-housing`, 'Absolute position of the joint; collision detection compares commanded and measured motion.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM(`${prefix}-electronics`, `${label} electronics`, 'controller', `${prefix}-housing`, 'Drive power stage and joint controller inside the module, on the robot bus.', MAT.electronics, { partRef: 'joint-electronics' }),
    ];
}

export function cobotArmComponents(p: string, parent: string): ComponentDef[] {
    const labels = ['J1 base', 'J2 shoulder', 'J3 elbow', 'J4 wrist 1', 'J5 wrist 2', 'J6 wrist 3'];
    return [
        compM(`${p}base`, 'Base', 'structure', parent, 'Bolts the arm to the table, stand or vehicle.', MAT.machinedLink),
        ...labels.flatMap((l, i) => jointModuleComponents(`${p}j${i + 1}`, l, parent)),
        compM(`${p}upper-arm`, 'Upper arm tube', 'structure', parent, 'Hollow aluminium tube between shoulder and elbow; cables run inside.', MAT.machinedLink),
        compM(`${p}forearm`, 'Forearm tube', 'structure', parent, 'Hollow tube between elbow and wrist.', MAT.machinedLink),
        compM(`${p}wrist-link`, 'Wrist links', 'structure', parent, 'Short links that join the three wrist modules.', MAT.machinedLink),
        compM(`${p}flange`, 'Tool flange with tool I/O', 'structure', parent, 'Mounts the tool and gives it power and signals through a small connector.', { material: 'Anodised aluminium.', evidence: 'Generic' }),
        comp(`${p}tool`, 'End effector', 'end-effector', parent, 'The tool chosen for the task.', { material: MAT.fingers.material, evidence: 'Inferred', partRef: 'parallel-gripper' }),
        compM(`${p}ft-sensor`, 'Force/torque sensor', 'sensor', parent, 'Adds precise force control at the tool.', { material: 'Aluminium body with strain gauges.', evidence: 'Generic' }, { partRef: 'force-torque-sensor' }),
        compM(`${p}wrist-camera`, 'Wrist camera', 'sensor', parent, 'Finds parts and checks them before picking.', { material: 'Aluminium housing with glass lens.', evidence: 'Generic' }, { partRef: '2d-camera' }),
    ];
}

/** Assembly steps of the arm itself (base to tool). */
export function cobotArmSteps(p: string, baseOn: string | null, basePoint: string): StepInput[] {
    const mod = (n: number, on: string, point: string, label: string): StepInput => ({
        component: `${p}j${n}-housing`,
        with: [`${p}j${n}-motor`, `${p}j${n}-gear`, `${p}j${n}-brake`, `${p}j${n}-encoder`, `${p}j${n}-electronics`],
        on,
        point,
        orient: ['Output ring towards the next link', 'Output ring towards the previous link'],
        connect: [['mechanical', `Bolt the ${label} module to the link flange`], ['electrical', 'Connect the robot power and bus cable through the hollow joint']],
        explain: `The ${label} module is a complete drive: frameless motor, strain-wave gear, brake, encoder and electronics. Cobots are built from a few module sizes, which keeps them light and easy to service.`,
        hint: `The output ring must face the link that ${label} moves.`,
    });
    return [
        { component: `${p}base`, on: baseOn, point: basePoint, orient: ['Cable connector facing the control box', 'Connector facing the work area'], connect: [['mechanical', 'Bolt the base with the four screws and locating pins']], explain: 'The base must be bolted to a surface that is stiff enough for the arm forces; the cable leaves towards the control box.', hint: 'Start at the mounting surface.' },
        mod(1, `${p}base`, 'Top of the base', 'J1 base'),
        mod(2, `${p}j1-housing`, 'Shoulder flange of J1', 'J2 shoulder'),
        { component: `${p}upper-arm`, on: `${p}j2-housing`, point: 'J2 output ring', orient: ['Tube pointing up at home', 'Tube pointing down'], connect: [['mechanical', 'Bolt the knuckle to the J2 output'], ['electrical', 'Pull the internal cable through the tube']], explain: 'The upper arm tube is hollow so the cables stay inside the arm, which matters near people.', hint: 'It hangs on the shoulder output.' },
        mod(3, `${p}upper-arm`, 'Upper knuckle of the upper arm', 'J3 elbow'),
        { component: `${p}forearm`, on: `${p}j3-housing`, point: 'J3 output ring', orient: ['Tube pointing forward', 'Tube pointing back'], connect: [['mechanical', 'Bolt the forearm knuckle to the J3 output'], ['electrical', 'Pull the cable through the forearm']], explain: 'The forearm carries the three wrist modules.', hint: 'It mounts on the elbow output.' },
        mod(4, `${p}forearm`, 'Wrist knuckle of the forearm', 'J4 wrist 1'),
        mod(5, `${p}j4-housing`, 'J4 output', 'J5 wrist 2'),
        { component: `${p}wrist-link`, on: `${p}j5-housing`, point: 'Between J4, J5 and J6', orient: ['As drawn: J5 axis across the forearm', 'Rotated 90 degrees'], connect: [['mechanical', 'Bolt the wrist links']], explain: 'The short wrist links set the offsets between the three wrist axes.', hint: 'They join the wrist modules.' },
        mod(6, `${p}j5-housing`, 'J5 output', 'J6 wrist 3'),
        { component: `${p}flange`, on: `${p}j6-housing`, point: 'J6 output', orient: ['Tool connector beside the pin', 'Connector opposite the pin'], connect: [['mechanical', 'Bolt the tool flange'], ['electrical', 'Connect the tool I/O']], explain: 'The tool flange carries a small connector so the tool gets power and signals without an external cable.', hint: 'The last part of the arm.' },
        { component: `${p}tool`, on: `${p}flange`, point: 'Tool flange', orient: ['Aligned to the locating pin', 'Rotated off the pin'], connect: [['mechanical', 'Bolt the tool on the pin'], ['electrical', 'Plug the tool into the tool I/O connector']], explain: 'The tool mass and centre point must be set in the controller so force limiting and collision detection work correctly.', hint: 'On the flange.' },
        { component: `${p}ft-sensor`, on: `${p}flange`, point: 'Between the flange and the tool', orient: ['Cable exit to the side', 'Cable trapped under the tool'], connect: [['mechanical', 'Bolt the sensor on the pin'], ['data', 'Connect the sensor to the tool I/O']], explain: 'The sensor measures the contact forces at the tool.', hint: 'Before the tool.' },
        { component: `${p}wrist-camera`, on: `${p}j5-housing`, point: 'Camera bracket on the wrist', orient: ['Looking along the tool', 'Looking back'], connect: [['mechanical', 'Fit the camera bracket'], ['data', 'Connect the camera cable']], explain: 'The camera moves with the tool and sees the part before the pick.', hint: 'On the wrist.' },
    ];
}

export const COBOT_JOINTS = (p: string, ch: string, labelPrefix = ''): JointDef[] => [
    { id: `${p}j1`, name: `${labelPrefix}J1 base`, type: 'revolute', channel: `${ch}1`, min: -360, max: 360, home: 0, componentIds: [`${p}j1-housing`], description: 'Rotates the arm about the vertical axis.' },
    { id: `${p}j2`, name: `${labelPrefix}J2 shoulder`, type: 'revolute', channel: `${ch}2`, min: -120, max: 120, home: 0, componentIds: [`${p}j2-housing`, `${p}upper-arm`], description: 'Leans the upper arm.' },
    { id: `${p}j3`, name: `${labelPrefix}J3 elbow`, type: 'revolute', channel: `${ch}3`, min: -150, max: 150, home: 0, componentIds: [`${p}j3-housing`, `${p}forearm`], description: 'Bends the elbow.' },
    { id: `${p}j4`, name: `${labelPrefix}J4 wrist 1`, type: 'revolute', channel: `${ch}4`, min: -180, max: 180, home: 0, componentIds: [`${p}j4-housing`], description: 'First wrist axis, parallel to the elbow.' },
    { id: `${p}j5`, name: `${labelPrefix}J5 wrist 2`, type: 'revolute', channel: `${ch}5`, min: -180, max: 180, home: 0, componentIds: [`${p}j5-housing`], description: 'Second wrist axis.' },
    { id: `${p}j6`, name: `${labelPrefix}J6 wrist 3`, type: 'revolute', channel: `${ch}6`, min: -360, max: 360, home: 0, componentIds: [`${p}j6-housing`, `${p}flange`], description: 'Turns the tool.' },
];

export const COBOT_TOOLS: ToolKind[] = ['parallel-gripper', 'vacuum-gripper', 'screwdriver', 'magnetic-gripper'];
export const cobotToolOption = (t: ToolKind) => ({ id: t, label: TOOL_NAME[t], description: `${TOOL_NAME[t]} sized for a cobot.`, loadKg: { 'parallel-gripper': 1, 'vacuum-gripper': 0.8, screwdriver: 1.5, 'magnetic-gripper': 2, 'welding-torch': 1.5, 'layer-gripper': 0, none: 0 }[t] });
export const toolComponents = (comps: ComponentDef[], toolId: string, t: ToolKind) => comps.map((c) => (c.id === toolId && t !== 'none' ? { ...c, name: TOOL_NAME[t], partRef: TOOL_PART_REF[t] } : c));

export function makeCobot(): RobotModelSource {
    const comps: ComponentDef[] = [
        assembly('robot', 'Collaborative robot system', null, 'Arm, control box and teach pendant.'),
        assembly('arm', 'Arm', 'robot', 'Six joint modules joined by tubular links.'),
        ...cobotArmComponents('', 'arm'),
        assembly('control', 'Control and operator devices', 'robot', 'Control box, teach pendant and cable.'),
        compM('control-box', 'Control box', 'controller', 'control', 'Robot controller with safety system and power supply in one small enclosure.', MAT.electronics, { partRef: 'robot-controller' }),
        comp('teach-pendant', 'Tablet teach pendant', 'controller', 'control', 'Touch-screen pendant for programming by demonstration and graphical programs.', { material: 'Plastic housing with touch screen.', partRef: 'teach-pendant' }),
        comp('pendant-estop', 'Emergency stop button', 'safety', 'teach-pendant', 'Stops the robot and removes power to the joints.', { material: 'Plastic push button with positive-opening contacts.', partRef: 'emergency-stop' }),
        compM('base-cable', 'Base cable', 'cabling', 'control', 'Power and robot bus from the control box to the arm.', MAT.cable),
        comp('mount', 'Mounting surface', 'structure', 'robot', 'Table, stand or wall plate the robot is bolted to (selected in Customise).', { material: 'Aluminium profile table or steel stand.', fixture: true }),
    ];
    const groups: CustomGroup[] = [
        { id: 'mounting', label: 'Base and mounting', kind: 'mounting', options: [{ id: 'table', label: 'On a work table', description: 'Bolted to a stiff aluminium-profile table.' }, { id: 'stand', label: 'On a mobile stand', description: 'Stand that can be moved between stations.', note: 'A movable stand must be located on fixed pins so the taught points stay valid.' }, { id: 'floor', label: 'Floor mounted', description: 'Directly on the floor.' }, { id: 'wall', label: 'Wall mounted', description: 'Mounted on a vertical plate.', note: 'The controller must be told the mounting angle.' }] },
        { id: 'reach', label: 'Arm links', kind: 'links', options: [{ id: 'standard', label: 'Standard links', description: 'Standard reach.', capacityKg: 0 }, { id: 'long', label: 'Long links', description: 'More reach, less payload.', reachMm: 230, capacityKg: -2 }] },
        { id: 'drive', label: 'Joint module size', kind: 'drive', options: [{ id: 'standard', label: 'Standard modules', description: 'Base and shoulder modules of the standard size.', capacityKg: 5 }, { id: 'large', label: 'Larger base and shoulder modules', description: 'Larger J1 to J3 modules for more payload.', capacityKg: 10 }] },
        { id: 'sensors', label: 'Sensors', kind: 'sensors', multi: true, options: [{ id: 'ft', label: 'Force/torque sensor', description: 'Precise force control for insertion and polishing.', loadKg: 0.3 }, { id: 'camera', label: 'Wrist camera', description: 'Locates parts.', loadKg: 0.2 }] },
        { id: 'tool', label: 'End effector', kind: 'end-effector', options: COBOT_TOOLS.map(cobotToolOption) },
        { id: 'payload', label: 'Workpiece', kind: 'module', options: [{ id: 'p1', label: 'Small component, 1 kg', description: 'Practice simulation workpiece.', loadKg: 1 }, { id: 'p3', label: 'Housing, 3 kg', description: 'Practice simulation workpiece.', loadKg: 3 }, { id: 'p6', label: 'Sub-assembly, 6 kg', description: 'Practice simulation workpiece.', loadKg: 6 }] },
    ];
    const defaultConfig: RobotConfig = { mounting: 'table', reach: 'standard', drive: 'standard', sensors: [], tool: 'parallel-gripper', payload: 'p1' };
    return {
        id: 'cobot-6axis-pfl',
        familyId: 'fam-cobot',
        name: 'Six-Axis Collaborative Robot',
        genericLabel: 'Generic six-axis power- and force-limiting cobot',
        description: 'Lightweight arm of six identical-style joint modules that limits its power and force so it can work beside people after a risk assessment.',
        applications: ['Assembly and screwdriving', 'Machine tending', 'Lab and pharma automation', 'Packaging'],
        characteristics: ['6 axes, all joint modules', 'Frameless torque motors and strain-wave gears', 'Collision detection from joint sensing', 'Practice simulation payload 5 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['electronics-manufacturing', 'pharmaceuticals-and-laboratories', 'general-manufacturing', 'automotive-manufacturing'],
        applicationIds: ['app-assembly', 'app-machine-tending', 'app-packaging-picking-placing'],
        classificationId: 'power-and-force-limiting',
        components: comps,
        componentsFor: (cfg) => toolComponents(comps, 'tool', sel(cfg, 'tool', 'parallel-gripper') as ToolKind),
        joints: COBOT_JOINTS('', 'q'),
        sequences: [
            {
                id: 'pick-place',
                name: 'Pick and place on the table',
                description: 'Pick a part on one side of the table and place it on the other.',
                poses: [
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 90, j4: 0, j5: 0, j6: 0 }, tool: 0 },
                    { label: 'Above pick', joints: { j1: -40, j2: 20, j3: 110, j4: -40, j5: 0, j6: 0 }, tool: 0 },
                    { label: 'Pick', joints: { j1: -40, j2: 35, j3: 115, j4: -60, j5: 0, j6: 0 }, tool: 1 },
                    { label: 'Lift', joints: { j1: -40, j2: 15, j3: 100, j4: -25, j5: 0, j6: 0 }, tool: 1 },
                    { label: 'Above place', joints: { j1: 45, j2: 20, j3: 110, j4: -40, j5: 0, j6: 90 }, tool: 1 },
                    { label: 'Place', joints: { j1: 45, j2: 35, j3: 115, j4: -60, j5: 0, j6: 90 }, tool: 0 },
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 90, j4: 0, j5: 0, j6: 0 }, tool: 0 },
                ],
            },
            {
                id: 'hand-guide',
                name: 'Hand guiding demonstration',
                description: 'A slow free-drive style motion, as when an operator leads the arm by hand to teach points.',
                poses: [
                    { label: 'Start', joints: { j1: 0, j2: 10, j3: 80, j4: 0, j5: 0, j6: 0 } },
                    { label: 'Guided 1', joints: { j1: 30, j2: 25, j3: 95, j4: -20, j5: 20, j6: 0 } },
                    { label: 'Guided 2', joints: { j1: 60, j2: 5, j3: 70, j4: 10, j5: -15, j6: 45 } },
                    { label: 'Start', joints: { j1: 0, j2: 10, j3: 80, j4: 0, j5: 0, j6: 0 } },
                ],
            },
        ],
        toolAction: { on: 'Close / activate tool', off: 'Open / release tool' },
        sim: { payloadKg: 5, reachMm: 850, repeatabilityMm: 0.03, speedNote: 'Practice simulation: speed is limited near people by the safety configuration.', massKg: 20, moveSeconds: 1.6 },
        learn: {
            definition: verified('A collaborative robot is an arm designed to share space with people, using one of four collaboration modes: power and force limiting, hand guiding, speed and separation monitoring, or safety-rated monitored stop.', SRC.domains),
            purpose: inferred('Automates tasks next to people without full guarding where the risk assessment allows it, and is quick to reprogram and move.', SRC.domains, SRC.control),
            workingPrinciple: inferred('Each joint module runs its own current and position loops; the controller compares measured and expected joint torques and stops the arm when contact exceeds the configured limits (power and force limiting).', SRC.control, SRC.sensing),
            architecture: verified('Serial arm with BLDC or frameless torque motors and strain-wave gears in compact joint modules.', SRC.actuation, SRC.structure),
            dof: verified('Six rotary axes; seven-axis redundant cobots also exist.', SRC.structure),
            materials: verified('Machined aluminium links with plastic covers.', SRC.materials),
            actuation: verified('Frameless torque or BLDC motors with strain-wave gears in each joint.', SRC.actuation),
            sensors: verified('Joint encoders, motor current, often joint torque sensors and a force/torque sensor at the tool.', SRC.sensing),
            controller: verified('Compact controller with integrated safety functions, programmed by lead-through (hand guiding), graphical flow programs or a tablet pendant.', SRC.control),
            advantages: ['Can work beside people after a risk assessment', 'Light, easy to move and redeploy', 'Simple programming by demonstration'],
            limitations: ['Lower payload and speed than industrial arms of similar size', 'The application (tool, part, speed) decides whether it is safe, not the robot alone', 'Sharp tools or parts can make collaborative operation unsafe'],
            maintenance: ['Check the joint brakes and the safety configuration checksum', 'Inspect the base cable and tool connector', 'Verify the force limits after changing the tool or payload'],
            commonFaults: ['Protective stops from wrong payload settings', 'Joint module faults (encoder, brake)', 'Base cable damage'],
            industrialUsage: verified('Assembly, lab and pharma automation, machine tending.', SRC.applicationTable),
        },
        assembly: steps(comps, [
            ...cobotArmSteps('', null, 'Mounting surface (table, stand, floor or wall)'),
            { component: 'control-box', on: null, point: 'Beside the workstation', orient: ['Vents unobstructed', 'Against the wall, vents blocked'], connect: [['electrical', 'Connect the mains supply and protective earth'], ['electrical', 'Wire the external emergency stop to the safety inputs']], explain: 'The control box contains the controller, the safety system and the power supply.', hint: 'Next to the workstation.' },
            { component: 'base-cable', on: 'control-box', point: 'Control box to the base connector', orient: ['Routed along the floor in a cover', 'Hanging across the work area'], connect: [['electrical', 'Plug the base cable into the arm'], ['electrical', 'Plug the base cable into the control box']], explain: 'The base cable carries power and the robot bus to the joint modules.', hint: 'From the control box to the arm base.' },
            { component: 'teach-pendant', with: ['pendant-estop'], on: 'control-box', point: 'Pendant socket on the control box', orient: ['Hung on its holder', 'Left on the work table'], connect: [['data', 'Plug in the pendant cable'], ['electrical', 'Check that the pendant emergency stop stops the arm']], explain: 'The pendant is used to program and to set the safety configuration.', hint: 'It plugs into the control box.' },
        ]),
        repairs: [
            encoderFault({ id: 'r-j3-encoder', joint: 'J3 elbow', faulty: 'j3-encoder', motor: 'j3-motor', removeOrder: ['j3-housing'], testJointId: 'j3' }),
            actuatorFault({ id: 'r-j2-gear', joint: 'J2 shoulder', faulty: 'j2-gear', removeOrder: ['j2-housing'], testJointId: 'j2' }),
            cableFault({ id: 'r-base-cable', joint: 'All joints', faulty: 'base-cable', cable: 'base cable', testJointId: 'j1' }),
        ],
        customGroups: groups,
        defaultConfig,
        build: buildCobot,
        frontAzimuthDeg: 40,
    };
}
