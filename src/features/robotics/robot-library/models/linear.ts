/**
 * Robotics Model Library: linear robots. A three-axis Cartesian robot built from linear modules
 * (ball-screw X and Z, belt-driven Y) on a work table, and an overhead portal gantry with rack-and-
 * pinion X and Y axes, a vertical Z ram and a rotary C axis. Both share one linear-module builder:
 * aluminium profile, guide rails, carriage, drive element and motor.
 */

import type { SceneModel, Vec3 } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, TOOL_NAME, TOOL_PART_REF, block, box, cabinet, cableRun, cyl, endEffector, ext, roundedRect, servoMotor, platformProvenance, type ToolKind } from '../geometry/kit';
import { MAT, SRC, assembly, cableFault, comp, compM, encoderFault, inferred, linearAxisWear, practice, steps, vacuumLeak, verified, brakeFault } from '../content';
import type { ComponentDef, ConnectionKind, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);

interface ModuleIds {
    body: string;
    drive: string;
    motor?: string;
    encoder?: string;
    brake?: string;
}

/**
 * Linear module along +X from x = 0 to length L, profile height h (Y) and width w (Z), top face at y = h/2.
 * Returns the carriage group, which moves along X by the channel (scene units).
 */
function linearModule(b: RobotBuilder, parent: string, ids: ModuleIds, o: { at?: Vec3; rot?: Vec3; L: number; h: number; w: number; channel?: string; drive: 'screw' | 'belt' | 'rack'; label: string; ex?: Vec3; carriageLen?: number; motorAtEnd?: boolean }): string {
    const g = b.group(b.uid('lin'), parent, { at: o.at, rot: o.rot, ex: o.ex, label: o.label });
    const { L, h, w } = o;
    b.part(g, ids.body, `${o.label} aluminium profile`, ext(roundedRect(h, w, Math.min(h, w) * 0.12), L, [], 0.004), 'alu-anodised', { at: [L / 2, 0, 0], rot: ALONG['+x'], labelled: true });
    for (const z of [-w * 0.3, w * 0.3]) b.part(g, ids.body, `${o.label} guide rail`, box(L * 0.98, h * 0.12, w * 0.12), 'rail-steel', { at: [L / 2, h * 0.56, z] });
    for (const x of [0, L]) b.part(g, ids.body, `${o.label} end cap`, box(h * 0.12, h * 1.05, w * 1.05), 'plastic-black', { at: [x, 0, 0] });
    if (o.drive === 'screw') b.part(g, ids.drive, `${o.label} ball screw`, cyl(h * 0.09, L * 0.96, 16), 'chrome', { at: [L / 2, h * 0.3, 0], rot: ALONG['+x'] });
    if (o.drive === 'belt') b.part(g, ids.drive, `${o.label} toothed belt`, box(L * 0.97, h * 0.04, w * 0.35), 'belt-black', { at: [L / 2, h * 0.52, 0] });
    if (o.drive === 'rack') b.part(g, ids.drive, `${o.label} gear rack`, box(L * 0.98, h * 0.08, w * 0.1), 'steel-dark', { at: [L / 2, h * 0.2, w * 0.56] });
    if (ids.motor) servoMotor(b, g, { motor: ids.motor, encoder: ids.encoder, brake: ids.brake }, { at: [o.motorAtEnd === false ? L * 0.2 : -h * 0.06, 0, 0], rot: ALONG['-x'], size: Math.max(h, w) * 0.55, length: Math.max(h, w) * 1.2, ex: [-0.15, 0, 0], labelPrefix: o.label });
    const car = b.group(b.uid('car'), g, { label: `${o.label} carriage`, motions: o.channel ? [{ kind: 'translate', axis: 'x', channel: o.channel }] : undefined });
    const cl = o.carriageLen ?? Math.max(w * 1.3, h * 1.5);
    block(b, car, ids.body, `${o.label} carriage`, cl, h * 0.25, w * 1.12, 'alu', { at: [cl / 2 + h * 0.2, h * 0.72, 0], radius: 0.01 });
    return car;
}

/* ---------------- Cartesian robot ---------------- */

export function buildCartesian(cfg: RobotConfig): SceneModel {
    const tool = sel(cfg, 'tool', 'parallel-gripper') as ToolKind;
    const big = sel(cfg, 'stroke', 'standard') === 'large';
    const LX = big ? 1.5 : 1.1;
    const LY = big ? 0.95 : 0.75;
    const b = new RobotBuilder('Cartesian robot');
    const T = 0.76;
    b.part('root', 'table', 'Machine table top', box(LX + 0.4, 0.04, LY + 0.3), 'alu-anodised', { at: [LX / 2, T - 0.02, 0] });
    for (const x of [-0.15, LX + 0.15]) for (const z of [-(LY + 0.2) / 2, (LY + 0.2) / 2]) b.part('root', 'table', 'Table leg', box(0.06, T - 0.04, 0.06), 'alu', { at: [x, (T - 0.04) / 2, z] });
    for (let i = 0; i < 4; i += 1) b.part('root', 'table', 'Workpiece', box(0.1, 0.06, 0.1), 'steel-dark', { at: [0.3 + i * 0.18, T + 0.03, 0.05] });
    // Supports and X axes (driven X1 with motor, X2 follower).
    for (const z of [-LY / 2, LY / 2]) for (const x of [0.02, LX - 0.02]) b.part('root', 'supports', 'X axis support', box(0.06, 0.3, 0.1), 'paint-dark', { at: [x, T + 0.15, z] });
    const X1 = linearModule(b, 'root', { body: 'x-axis', drive: 'x-screw', motor: 'x-motor', encoder: 'x-encoder' }, { at: [0, T + 0.35, -LY / 2], L: LX, h: 0.09, w: 0.1, channel: 'cx', drive: 'screw', label: 'X axis' });
    const X2 = linearModule(b, 'root', { body: 'x-guide', drive: 'x-guide' }, { at: [0, T + 0.35, LY / 2], L: LX, h: 0.09, w: 0.1, channel: 'cx', drive: 'screw', label: 'X follower axis' });
    void X2;
    // Y axis bridging the X carriages (along +Z).
    const Y = linearModule(b, X1, { body: 'y-axis', drive: 'y-belt', motor: 'y-motor', encoder: 'y-encoder' }, { at: [0.12, 0.1, 0], rot: [0, -90, 0], L: LY, h: 0.08, w: 0.09, channel: 'cy', drive: 'belt', label: 'Y axis', ex: [0, 0.15, 0] });
    // Z axis hanging from the Y carriage, moving down.
    const zFrame = b.group('z-frame', Y, { at: [0.1, 0.06, 0.08], rot: [0, 90, 0], ex: [0, 0, 0.15], label: 'Z axis mounting' });
    const Z = linearModule(b, zFrame, { body: 'z-axis', drive: 'z-screw', motor: 'z-motor', encoder: 'z-encoder', brake: 'z-brake' }, { at: [0, 0.32, 0], rot: [0, 0, -90], L: 0.5, h: 0.07, w: 0.08, drive: 'screw', label: 'Z axis', carriageLen: 0.12 });
    void Z;
    const zSlide = b.group('z-slide', zFrame, { label: 'Z slide', motions: [{ kind: 'translate', axis: 'y', channel: 'cz' }] });
    b.part(zSlide, 'z-axis', 'Z slide bar', box(0.05, 0.42, 0.05), 'alu', { at: [0.07, 0.05, 0] });
    b.part(zSlide, 'z-axis', 'Tool plate', box(0.09, 0.015, 0.09), 'alu', { at: [0.07, -0.17, 0] });
    const tf = b.group('tool-frame', zSlide, { at: [0.07, -0.18, 0], rot: [180, 0, 0], label: 'Tool frame' });
    endEffector(b, tf, 'tool', tool, 0.8);
    // Energy chains and controller.
    cableRun(b, X1, 'cable-chain', 'Y axis energy chain', [[0.05, 0.1, -0.06], [0.05, 0.22, 0.2], [0.05, 0.12, LY * 0.45]], 0.02, 'conduit');
    cableRun(b, 'root', 'cable-chain', 'X axis energy chain', [[-0.1, T + 0.05, -LY / 2 - 0.12], [LX * 0.3, T + 0.2, -LY / 2 - 0.12], [LX * 0.45, T + 0.38, -LY / 2 - 0.08]], 0.022, 'conduit');
    const cab = b.group('cab', 'root', { at: [-0.75, 0, -0.3], ex: [-0.3, 0, 0], label: 'Control cabinet' });
    block(b, cab, 'controller', 'Motion controller cabinet', 0.5, 1.2, 0.35, 'paint-grey', { at: [0, 0.6, 0], radius: 0.01 });
    for (let i = 0; i < 3; i += 1) b.part(cab, 'drives', 'Servo drive', box(0.09, 0.25, 0.22), 'plastic-black', { at: [-0.13 + i * 0.13, 0.75, 0.02] });
    b.part(cab, 'controller', 'Operator panel', box(0.3, 0.2, 0.02), 'screen-blue', { at: [0, 1.0, 0.18] });
    return b.model({ viewDistance: 3.0, target: [LX / 2, T + 0.3, 0], provenance: platformProvenance('three-axis Cartesian (linear) robot'), omissions: ['Energy chain links are drawn as one conduit.', 'The cabinet door is left off to show the drives.'] });
}

export function makeCartesian(): RobotModelSource {
    const comps: ComponentDef[] = [
        assembly('robot', 'Cartesian robot system', null, 'Linear axes, tooling and controls.'),
        assembly('axes', 'Linear axes', 'robot', 'X, Y and Z linear modules.'),
        compM('supports', 'Axis supports', 'structure', 'axes', 'Raise the X axes above the table.', { material: 'Steel or aluminium brackets.', evidence: 'Generic' }),
        compM('x-axis', 'X axis module (driven)', 'structure', 'axes', 'Linear module with profile, rails and carriage; carries the Y axis.', MAT.profile, { partRef: 'linear-actuator', specs: [practice('Stroke', '1000 mm')] }),
        compM('x-screw', 'X ball screw', 'transmission', 'x-axis', 'Turns motor rotation into carriage travel.', { material: 'Hardened steel screw and ball nut.', evidence: 'Generic' }, { partRef: 'ball-screw', specs: [practice('Lead', '20 mm per revolution')] }),
        compM('x-motor', 'X servo motor', 'actuator', 'x-axis', 'Drives the X ball screw.', MAT.motor, { partRef: 'servo-motor' }),
        compM('x-encoder', 'X encoder', 'sensor', 'x-motor', 'Measures the X motor angle (and so the position).', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('x-guide', 'X follower module', 'structure', 'axes', 'Undriven second rail that supports the far end of the Y axis.', MAT.profile, { partRef: 'linear-actuator' }),
        compM('y-axis', 'Y axis module', 'structure', 'axes', 'Bridges the two X carriages; carries the Z axis.', MAT.profile, { partRef: 'linear-actuator' }),
        compM('y-belt', 'Y toothed belt', 'transmission', 'y-axis', 'Belt drive: fast and light over the Y stroke.', { material: 'Steel-reinforced polyurethane belt.', evidence: 'Generic' }, { partRef: 'timing-belt-drive' }),
        compM('y-motor', 'Y servo motor', 'actuator', 'y-axis', 'Drives the Y belt.', MAT.motor, { partRef: 'servo-motor' }),
        compM('y-encoder', 'Y encoder', 'sensor', 'y-motor', 'Measures the Y motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('z-axis', 'Z axis module', 'structure', 'axes', 'Vertical axis that lowers the tool.', MAT.profile, { partRef: 'linear-actuator' }),
        compM('z-screw', 'Z ball screw', 'transmission', 'z-axis', 'Raises and lowers the Z slide.', { material: 'Hardened steel screw and ball nut.', evidence: 'Generic' }, { partRef: 'ball-screw' }),
        compM('z-motor', 'Z servo motor', 'actuator', 'z-axis', 'Drives the Z ball screw.', MAT.motor, { partRef: 'servo-motor' }),
        compM('z-brake', 'Z holding brake', 'brake', 'z-motor', 'Stops the Z slide falling when power is off.', MAT.brake, { partRef: 'holding-brake' }),
        compM('z-encoder', 'Z encoder', 'sensor', 'z-motor', 'Measures the Z motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        comp('tool', 'End effector', 'end-effector', 'robot', 'Tool chosen for the task.', { material: MAT.fingers.material, evidence: 'Inferred', partRef: 'parallel-gripper' }),
        compM('cable-chain', 'Energy chains', 'cabling', 'robot', 'Guide the moving cables and hoses of the axes.', MAT.cable, { partRef: 'dress-pack' }),
        assembly('control', 'Controls', 'robot', 'Motion controller and drives.'),
        compM('controller', 'Motion controller', 'controller', 'control', 'Interpolates the three axes; often a PLC with motion control.', MAT.electronics, { partRef: 'plc' }),
        compM('drives', 'Servo drives', 'controller', 'control', 'One drive per axis.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        comp('table', 'Machine table', 'structure', 'robot', 'Table and workpieces.', { material: 'Aluminium profile.', fixture: true }),
    ];
    const conn = (a: [ConnectionKind, string][]) => a;
    return {
        id: 'cartesian-3axis',
        familyId: 'fam-cartesian',
        name: 'Three-Axis Cartesian Robot',
        genericLabel: 'Generic three-axis linear-module Cartesian robot',
        description: 'Three linear modules at right angles: ball-screw X and Z, belt-driven Y. Simple kinematics over a rectangular working area.',
        applications: ['Dispensing and gluing', 'CNC machine loading', 'Pick-and-place on a table', 'Laboratory sample handling'],
        characteristics: ['3 prismatic axes (X, Y, Z)', 'Ball screw and belt drives', 'Rectangular workspace', 'Practice simulation payload 8 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['electronics-manufacturing', 'general-manufacturing', 'pharmaceuticals-and-laboratories'],
        applicationIds: ['app-adhesive-sealing', 'app-machine-tending', 'app-packaging-picking-placing'],
        classificationId: 'cartesian-robots',
        components: comps,
        componentsFor: (cfg) => {
            const t = sel(cfg, 'tool', 'parallel-gripper') as Exclude<ToolKind, 'none'>;
            return comps.map((c) => (c.id === 'tool' ? { ...c, name: TOOL_NAME[t], partRef: TOOL_PART_REF[t] } : c));
        },
        joints: [
            { id: 'x', name: 'X axis', type: 'prismatic', channel: 'cx', min: 0, max: 800, home: 100, componentIds: ['x-motor', 'x-screw', 'x-axis'], description: 'Moves the Y axis along the table.' },
            { id: 'y', name: 'Y axis', type: 'prismatic', channel: 'cy', min: 0, max: 550, home: 270, componentIds: ['y-motor', 'y-belt', 'y-axis'], description: 'Moves the Z axis across the table.' },
            { id: 'z', name: 'Z axis', type: 'prismatic', channel: 'cz', min: -250, max: 0, home: 0, componentIds: ['z-motor', 'z-screw', 'z-axis'], description: 'Lowers and raises the tool.' },
        ],
        sequences: [
            {
                id: 'pick-place',
                name: 'Workpiece transfer',
                description: 'Picks a workpiece and moves it across the table.',
                poses: [
                    { label: 'Home', joints: { x: 100, y: 270, z: 0 }, tool: 0 },
                    { label: 'Above part', joints: { x: 300, y: 320, z: 0 }, tool: 0 },
                    { label: 'Down', joints: { x: 300, y: 320, z: -200 }, tool: 1 },
                    { label: 'Up', joints: { x: 300, y: 320, z: 0 }, tool: 1 },
                    { label: 'Across', joints: { x: 700, y: 80, z: 0 }, tool: 1 },
                    { label: 'Place', joints: { x: 700, y: 80, z: -200 }, tool: 0 },
                    { label: 'Home', joints: { x: 100, y: 270, z: 0 }, tool: 0 },
                ],
            },
        ],
        toolAction: { on: 'Close / activate tool', off: 'Open / release tool' },
        sim: { payloadKg: 8, reachMm: 1000, repeatabilityMm: 0.02, speedNote: 'Practice simulation.', massKg: 90, moveSeconds: 1.0 },
        learn: {
            definition: verified('A Cartesian (linear) robot has three prismatic joints on X, Y and Z.', SRC.structure),
            purpose: verified('A large rectangular workspace with simple kinematics, for palletising, CNC loading and dispensing.', SRC.structure),
            workingPrinciple: inferred('Each axis is a linear module: a servo motor turns a ball screw or belt that moves a carriage on guide rails. The controller interpolates the three axes; each axis position is simply the commanded coordinate.', SRC.actuation),
            architecture: verified('Three linear axes at right angles.', SRC.structure),
            dof: verified('3 to 6 axes; this model has 3.', SRC.structure),
            materials: inferred('Extruded aluminium profiles with hardened steel rails.', SRC.materials),
            actuation: verified('Electric linear actuation: ball screw, belt or linear motor.', SRC.actuation),
            sensors: verified('Motor encoders; often limit and home switches.', SRC.sensing),
            controller: verified('Often PLC-driven motion (robot-as-axis) rather than a robot controller.', SRC.control),
            advantages: ['Simple to program and understand', 'Stiff and accurate', 'Workspace scales with the axis lengths'],
            limitations: ['Large footprint for the working area', 'Cannot reach round or into objects', 'Tool orientation needs extra axes'],
            maintenance: ['Lubricate ball screws and rails', 'Check belt tension', 'Inspect energy chains'],
            commonFaults: ['Ball screw wear', 'Belt tooth jump', 'Energy chain cable breaks'],
            industrialUsage: verified('Palletising, CNC loading and dispensing.', SRC.structure),
        },
        assembly: steps(comps, [
            { component: 'supports', on: 'table', point: 'Table top, at the four corners', orient: ['Square to the table edges', 'Rotated'], connect: conn([['mechanical', 'Bolt the supports and check they are at the same height']]), explain: 'The supports must be level and parallel: misalignment makes the Y axis bind.', hint: 'They raise the X axes.' },
            { component: 'x-axis', with: ['x-screw'], on: 'supports', point: 'Front supports', orient: ['Motor end at the left', 'Motor end at the right'], connect: conn([['mechanical', 'Bolt the module to the supports and align it with a straight edge']]), explain: 'The driven X module carries the motor and the ball screw.', hint: 'On the front pair of supports.' },
            { component: 'x-guide', on: 'supports', point: 'Rear supports', orient: ['Parallel to the X axis', 'Skewed'], connect: conn([['mechanical', 'Bolt the follower module parallel to the X axis']]), explain: 'The follower supports the far end of the Y axis; it must be exactly parallel.', hint: 'On the rear pair of supports.' },
            { component: 'x-motor', with: ['x-encoder'], on: 'x-axis', point: 'X axis motor end', orient: ['Motor in line with the screw', 'Offset'], connect: conn([['mechanical', 'Fit the coupling between the motor and the screw'], ['electrical', 'Connect motor power'], ['feedback', 'Connect the encoder']]), explain: 'A flexible coupling joins the motor shaft to the screw.', hint: 'At the end of the X module.' },
            { component: 'y-axis', with: ['y-belt'], on: 'x-axis', point: 'Across the two X carriages', orient: ['Motor end over the driven X axis', 'Motor end over the follower'], connect: conn([['mechanical', 'Bolt the Y module to both X carriages']]), explain: 'The Y axis bridges the two X carriages.', hint: 'Across both X carriages.' },
            { component: 'y-motor', with: ['y-encoder'], on: 'y-axis', point: 'Y axis motor end', orient: ['Motor on the drive pulley', 'On the idler end'], connect: conn([['mechanical', 'Fit the motor to the belt drive pulley'], ['electrical', 'Connect motor power'], ['feedback', 'Connect the encoder']]), explain: 'The Y motor drives the belt pulley.', hint: 'At the drive end of the Y module.' },
            { component: 'z-axis', with: ['z-screw'], on: 'y-axis', point: 'Y carriage', orient: ['Vertical, slide moving down', 'Horizontal'], connect: conn([['mechanical', 'Bolt the Z module to the Y carriage']]), explain: 'The Z axis hangs from the Y carriage.', hint: 'On the Y carriage.' },
            { component: 'z-motor', with: ['z-brake', 'z-encoder'], on: 'z-axis', point: 'Top of the Z module', orient: ['Motor at the top', 'At the bottom'], connect: conn([['mechanical', 'Fit the motor and coupling'], ['electrical', 'Connect power and brake'], ['feedback', 'Connect the encoder']]), explain: 'The Z motor has a holding brake because gravity pulls the slide down.', hint: 'Top of the Z axis.' },
            { component: 'tool', on: 'z-axis', point: 'Z slide tool plate', orient: ['Pointing down', 'Pointing up'], connect: conn([['mechanical', 'Fit the tool'], ['pneumatic', 'Connect the air supply']]), explain: 'The tool works on the table below.', hint: 'Bottom of the Z slide.' },
            { component: 'cable-chain', on: 'x-axis', point: 'Along the X and Y axes', orient: ['Chain bends in the direction of travel', 'Bends sideways'], connect: conn([['electrical', 'Lay the motor and encoder cables in the chains'], ['pneumatic', 'Lay the air hose in the chains']]), explain: 'Energy chains keep moving cables at a safe bend radius.', hint: 'Along the moving axes.' },
            { component: 'controller', on: null, point: 'Beside the table', orient: ['Door facing the operator', 'Door to the wall'], connect: conn([['electrical', 'Connect mains and protective earth']]), explain: 'The controller interpolates the three axes.', hint: 'Beside the machine.' },
            { component: 'drives', on: 'controller', point: 'Drive rail in the cabinet', orient: ['X, Y, Z from left to right', 'Any order'], connect: conn([['electrical', 'Connect each drive to its motor'], ['data', 'Connect the drive bus']]), explain: 'One servo drive per axis.', hint: 'In the cabinet.' },
        ]),
        repairs: [
            linearAxisWear({ id: 'r-xscrew', joint: 'X axis', faulty: 'x-screw', drive: 'ball screw', removeOrder: ['x-motor'], testJointId: 'x' }),
            linearAxisWear({ id: 'r-ybelt', joint: 'Y axis', faulty: 'y-belt', drive: 'toothed belt', testJointId: 'y' }),
            brakeFault({ id: 'r-zbrake', joint: 'Z axis', faulty: 'z-brake', testJointId: 'z' }),
            cableFault({ id: 'r-chain', joint: 'X and Y axes', faulty: 'cable-chain', cable: 'energy chain cables', testJointId: 'x' }),
        ],
        customGroups: [
            { id: 'stroke', label: 'Axis lengths', kind: 'links', options: [{ id: 'standard', label: 'Standard strokes (X 1000, Y 750 mm)', description: 'Standard module lengths.' }, { id: 'large', label: 'Long strokes (X 1400, Y 950 mm)', description: 'Longer modules: bigger working area.', reachMm: 400, capacityKg: -2 }] },
            { id: 'drive', label: 'Drives', kind: 'drive', options: [{ id: 'standard', label: 'Standard motors and screws', description: 'Standard drive set.', capacityKg: 8 }, { id: 'heavy', label: 'Larger screws and motors', description: 'For heavier tools and parts.', capacityKg: 20 }] },
            { id: 'tool', label: 'End effector', kind: 'end-effector', options: (['parallel-gripper', 'vacuum-gripper', 'screwdriver', 'magnetic-gripper'] as ToolKind[]).map((t) => ({ id: t, label: TOOL_NAME[t], description: `${TOOL_NAME[t]} on the Z slide.`, loadKg: { 'parallel-gripper': 1.5, 'vacuum-gripper': 1, screwdriver: 2, 'magnetic-gripper': 3, 'welding-torch': 2, 'layer-gripper': 0, none: 0 }[t] })) },
            { id: 'payload', label: 'Workpiece', kind: 'module', options: [{ id: 'p2', label: 'Part, 2 kg', description: 'Practice simulation workpiece.', loadKg: 2 }, { id: 'p6', label: 'Part, 6 kg', description: 'Practice simulation workpiece.', loadKg: 6 }, { id: 'p12', label: 'Part, 12 kg', description: 'Practice simulation workpiece.', loadKg: 12 }] },
        ],
        defaultConfig: { stroke: 'standard', drive: 'standard', tool: 'parallel-gripper', payload: 'p2' },
        build: buildCartesian,
        frontAzimuthDeg: 25,
    };
}

/* ---------------- Gantry robot ---------------- */

export function buildGantry(cfg: RobotConfig): SceneModel {
    const tool = sel(cfg, 'tool', 'parallel-gripper') as ToolKind;
    const big = sel(cfg, 'stroke', 'standard') === 'large';
    const LX = big ? 5 : 3.8;
    const LY = 2.0;
    const H = 2.5;
    const b = new RobotBuilder('Gantry robot');
    // Columns and X beams.
    for (const x of [0, LX]) for (const z of [-LY / 2, LY / 2]) {
        b.part('root', 'columns', 'Column', box(0.2, H, 0.2), 'paint-blue', { at: [x, H / 2, z], labelled: x === 0 && z < 0 });
        b.part('root', 'columns', 'Column foot plate', box(0.4, 0.03, 0.4), 'floor-plate', { at: [x, 0.015, z] });
    }
    // X axes on top of each side (rack and pinion), with a bridge between them.
    const xs = [-LY / 2, LY / 2].map((z, i) =>
        linearModule(b, 'root', { body: 'x-beams', drive: 'x-racks', motor: i === 0 ? 'x-motor' : 'x-motor-2', encoder: i === 0 ? 'x-encoder' : 'x-encoder-2' }, { at: [-0.1, H + 0.12, z], L: LX + 0.2, h: 0.24, w: 0.2, channel: 'gx', drive: 'rack', label: i === 0 ? 'X beam (left)' : 'X beam (right)', carriageLen: 0.45 }),
    );
    // Bridge (Y beam) between the two X carriages.
    const bridge = b.group('bridge', xs[0], { at: [0.3, 0.22, 0], ex: [0, 0.3, 0], label: 'Bridge' });
    const Y = linearModule(b, bridge, { body: 'y-beam', drive: 'y-rack', motor: 'y-motor', encoder: 'y-encoder' }, { at: [0, 0.05, -0.1], rot: [0, -90, 0], L: LY + 0.2, h: 0.22, w: 0.18, channel: 'gy', drive: 'rack', label: 'Y beam (bridge)', carriageLen: 0.35 });
    // Z ram through the Y carriage.
    const zc = b.group('z-carriage', Y, { at: [0.2, 0.1, 0.2], ex: [0, 0, 0.3], label: 'Z carriage' });
    block(b, zc, 'z-ram', 'Z carriage housing', 0.3, 0.35, 0.3, 'paint-blue', { at: [0, 0, 0], radius: 0.03 });
    servoMotor(b, zc, { motor: 'z-motor', brake: 'z-brake', encoder: 'z-encoder' }, { at: [0.15, 0.1, 0], rot: ALONG['+x'], size: 0.14, length: 0.3, ex: [0.2, 0, 0], labelPrefix: 'Z' });
    const ram = b.group('ram', zc, { label: 'Z ram', motions: [{ kind: 'translate', axis: 'y', channel: 'gz' }] });
    b.part(ram, 'z-ram', 'Z ram (square tube)', ext(roundedRect(0.16, 0.16, 0.015), 1.6, [roundedRect(0.12, 0.12, 0.01)], 0.004), 'alu-anodised', { at: [0, -0.3, 0], labelled: true });
    b.part(ram, 'z-rack', 'Z gear rack', box(0.03, 1.55, 0.04), 'steel-dark', { at: [0.095, -0.3, 0] });
    // C axis and tool.
    const cax = b.group('c-axis', ram, { at: [0, -1.12, 0], label: 'C axis' });
    b.part(cax, 'c-axis', 'C axis rotary drive housing', cyl(0.12, 0.12, 40), 'paint-blue', {});
    servoMotor(b, cax, { motor: 'c-axis' }, { at: [0.15, 0, 0], size: 0.08, length: 0.16, labelPrefix: 'C' });
    const crot = b.group('c-rot', cax, { at: [0, -0.07, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'gc' }], label: 'C rotation' });
    b.part(crot, 'c-axis', 'Tool flange', cyl(0.1, 0.02, 40), 'steel', {});
    const tf = b.group('tool-frame', crot, { at: [0, -0.01, 0], rot: [180, 0, 0], label: 'Tool frame' });
    endEffector(b, tf, 'tool', tool, 2.2);
    // Energy chains, cabinet, workpieces.
    cableRun(b, 'root', 'energy-chain', 'X energy chain', [[0, H + 0.3, -LY / 2 - 0.25], [LX * 0.3, H + 0.45, -LY / 2 - 0.25], [LX * 0.35, H + 0.38, -LY / 2 - 0.12]], 0.035, 'conduit');
    cableRun(b, bridge, 'energy-chain', 'Y energy chain', [[0.1, 0.18, 0.05], [0.1, 0.4, LY * 0.35], [0.2, 0.22, LY * 0.5]], 0.03, 'conduit');
    cabinet(b, 'root', { cabinet: 'controller', drives: 'drives', cpu: 'controller', safety: 'safety', power: 'controller' }, { at: [-0.9, 0, -LY / 2 - 0.4], w: 0.8, h: 1.9, d: 0.5, paint: 'paint-grey', ex: [-0.4, 0, 0] });
    for (let i = 0; i < 3; i += 1) {
        b.part('root', 'work-area', 'Pallet', box(1.0, 0.14, 0.8), 'pallet', { at: [0.8 + i * 1.2, 0.07, 0] });
        b.part('root', 'work-area', 'Workpiece', box(0.5, 0.3, 0.4), 'steel-dark', { at: [0.8 + i * 1.2, 0.29, 0] });
    }
    for (const x of [-0.4, LX + 0.4]) b.part('root', 'work-area', 'Safety fence panel', box(0.04, 2.0, LY + 0.6), 'safety-yellow', { at: [x, 1.0, 0] });
    return b.model({ viewDistance: 7.5, target: [LX / 2, 1.4, 0], provenance: platformProvenance('overhead portal gantry robot'), omissions: ['The second X drive is synchronised electronically (gantry axis pair); the sync shaft option is not drawn.', 'Fence panels shown on two sides only.'] });
}

export function makeGantry(): RobotModelSource {
    const comps: ComponentDef[] = [
        assembly('robot', 'Gantry robot system', null, 'Portal frame, axes, tooling and controls.'),
        compM('columns', 'Columns', 'structure', 'robot', 'Four steel columns carry the X beams above the work area.', { material: 'Welded steel sections, painted.', evidence: 'Generic' }),
        assembly('x', 'X axis (gantry pair)', 'robot', 'Two X beams driven together.'),
        compM('x-beams', 'X beams with rails', 'structure', 'x', 'Long beams with guide rails; carry the bridge.', MAT.profile, { partRef: 'linear-actuator', specs: [practice('Stroke', '3600 mm')] }),
        compM('x-racks', 'X gear racks', 'transmission', 'x', 'Rack and pinion: suits long strokes where screws would whip.', MAT.gear, { partRef: 'gearbox' }),
        compM('x-motor', 'X motor (left)', 'actuator', 'x', 'Drives the left X pinion through a gearbox.', MAT.motor, { partRef: 'servo-motor' }),
        compM('x-encoder', 'X encoder (left)', 'sensor', 'x-motor', 'Position of the left X drive.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('x-motor-2', 'X motor (right)', 'actuator', 'x', 'Drives the right X pinion, synchronised with the left.', MAT.motor, { partRef: 'servo-motor' }),
        compM('x-encoder-2', 'X encoder (right)', 'sensor', 'x-motor-2', 'Position of the right X drive.', MAT.encoder, { partRef: 'absolute-encoder' }),
        assembly('y', 'Y axis (bridge)', 'robot', 'Bridge beam and its drive.'),
        compM('y-beam', 'Bridge (Y beam)', 'structure', 'y', 'Spans the two X carriages; carries the Z carriage.', MAT.profile, { partRef: 'linear-actuator' }),
        compM('y-rack', 'Y gear rack', 'transmission', 'y', 'Drives the Z carriage along the bridge.', MAT.gear, { partRef: 'gearbox' }),
        compM('y-motor', 'Y motor', 'actuator', 'y', 'Drives the Y pinion.', MAT.motor, { partRef: 'servo-motor' }),
        compM('y-encoder', 'Y encoder', 'sensor', 'y-motor', 'Y position.', MAT.encoder, { partRef: 'absolute-encoder' }),
        assembly('z', 'Z axis and C axis', 'robot', 'Vertical ram and tool rotation.'),
        compM('z-ram', 'Z carriage and ram', 'structure', 'z', 'Vertical square tube that lowers the tool.', MAT.profile, { partRef: 'linear-actuator' }),
        compM('z-rack', 'Z gear rack', 'transmission', 'z', 'Drives the ram up and down.', MAT.gear, { partRef: 'gearbox' }),
        compM('z-motor', 'Z motor', 'actuator', 'z', 'Lifts the ram and the load.', MAT.motor, { partRef: 'servo-motor' }),
        compM('z-brake', 'Z holding brake', 'brake', 'z-motor', 'Holds the ram and load when power is off.', MAT.brake, { partRef: 'holding-brake' }),
        compM('z-encoder', 'Z encoder', 'sensor', 'z-motor', 'Z position.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('c-axis', 'C axis rotary drive', 'actuator', 'z', 'Rotates the tool about the vertical axis.', MAT.motor, { partRef: 'servo-motor' }),
        comp('tool', 'End effector', 'end-effector', 'robot', 'Tool chosen for the task.', { material: MAT.fingers.material, evidence: 'Inferred', partRef: 'parallel-gripper' }),
        compM('energy-chain', 'Energy chains', 'cabling', 'robot', 'Carry cables to the moving bridge and carriage.', MAT.cable, { partRef: 'dress-pack' }),
        assembly('control', 'Controls', 'robot', 'Cabinet, drives and safety.'),
        compM('controller', 'Motion controller', 'controller', 'control', 'Coordinates the gantry axes; often PLC motion control.', MAT.electronics, { partRef: 'plc' }),
        compM('drives', 'Servo drives', 'controller', 'control', 'One per motor; the two X drives are synchronised.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        compM('safety', 'Safety controller', 'safety', 'control', 'Monitors the fence doors and emergency stops.', MAT.electronics, { partRef: 'safety-plc' }),
        comp('work-area', 'Work area: pallets and fence', 'structure', 'robot', 'Pallets, workpieces and safety fence.', { material: 'Wooden pallets, steel parts, steel mesh fence.', fixture: true }),
    ];
    const conn = (a: [ConnectionKind, string][]) => a;
    return {
        id: 'gantry-portal',
        familyId: 'fam-gantry',
        name: 'Overhead Portal Gantry Robot',
        genericLabel: 'Generic four-axis portal gantry (X, Y, Z, C)',
        description: 'A portal frame over the work area: synchronised X beams, a bridge, a vertical Z ram and a rotary C axis, for large, heavy pick-and-place.',
        applications: ['Machine loading over several machines', 'Palletising and depalletising', 'Heavy part transfer'],
        characteristics: ['X, Y, Z linear axes plus C rotation', 'Rack-and-pinion drives', 'Very large rectangular workspace', 'Practice simulation payload 100 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['automotive-manufacturing', 'metal-fabrication', 'general-manufacturing', 'warehousing-and-logistics'],
        applicationIds: ['app-machine-tending', 'app-palletising', 'app-material-handling'],
        classificationId: 'gantry-robots',
        components: comps,
        componentsFor: (cfg) => {
            const t = sel(cfg, 'tool', 'parallel-gripper') as Exclude<ToolKind, 'none'>;
            return comps.map((c) => (c.id === 'tool' ? { ...c, name: TOOL_NAME[t], partRef: TOOL_PART_REF[t] } : c));
        },
        joints: [
            { id: 'x', name: 'X travel', type: 'prismatic', channel: 'gx', min: 0, max: 3000, home: 300, componentIds: ['x-motor', 'x-motor-2', 'x-racks'], description: 'Moves the bridge along the X beams.' },
            { id: 'y', name: 'Y travel', type: 'prismatic', channel: 'gy', min: 0, max: 1700, home: 900, componentIds: ['y-motor', 'y-rack', 'y-beam'], description: 'Moves the Z carriage across the bridge.' },
            { id: 'z', name: 'Z stroke', type: 'prismatic', channel: 'gz', min: -900, max: 0, home: 0, componentIds: ['z-motor', 'z-rack', 'z-ram'], description: 'Lowers the ram.' },
            { id: 'c', name: 'C rotation', type: 'revolute', channel: 'gc', min: -180, max: 180, home: 0, componentIds: ['c-axis'], description: 'Rotates the tool.' },
        ],
        sequences: [
            {
                id: 'transfer',
                name: 'Pallet-to-pallet transfer',
                description: 'Picks a workpiece from the first pallet and sets it down on the third.',
                poses: [
                    { label: 'Home', joints: { x: 300, y: 900, z: 0, c: 0 }, tool: 0 },
                    { label: 'Above pallet 1', joints: { x: 600, y: 1000, z: 0, c: 0 }, tool: 0 },
                    { label: 'Pick', joints: { x: 600, y: 1000, z: -800, c: 0 }, tool: 1 },
                    { label: 'Lift', joints: { x: 600, y: 1000, z: 0, c: 0 }, tool: 1 },
                    { label: 'Above pallet 3', joints: { x: 3000, y: 1000, z: 0, c: 90 }, tool: 1 },
                    { label: 'Place', joints: { x: 3000, y: 1000, z: -800, c: 90 }, tool: 0 },
                    { label: 'Home', joints: { x: 300, y: 900, z: 0, c: 0 }, tool: 0 },
                ],
            },
        ],
        toolAction: { on: 'Close / activate tool', off: 'Open / release tool' },
        sim: { payloadKg: 100, reachMm: 3600, repeatabilityMm: 0.1, speedNote: 'Practice simulation.', massKg: 2500, moveSeconds: 2.4 },
        learn: {
            definition: verified('A gantry robot is a Cartesian robot built as a portal: prismatic X, Y and Z axes on a frame over the work area.', SRC.structure),
            purpose: verified('A large rectangular workspace with simple kinematics: palletising, CNC loading and dispensing.', SRC.structure),
            workingPrinciple: inferred('Two synchronised X drives move the bridge; the Y drive moves the carriage along the bridge; the Z ram lowers the tool; C rotates it. Each axis position is the commanded coordinate.', SRC.structure, SRC.actuation),
            architecture: verified('Portal frame with linear axes (Cartesian / linear / gantry).', SRC.structure),
            dof: verified('3 to 6 axes; this model has X, Y, Z and C.', SRC.structure),
            materials: inferred('Steel columns, aluminium or steel beams with hardened rails and racks.', SRC.materials),
            actuation: verified('Electric linear actuation; rack and pinion suits long axes.', SRC.actuation),
            sensors: verified('Motor encoders, limit and home switches; safety devices on the fence.', SRC.sensing),
            controller: verified('PLC-driven motion or a CNC/robot controller.', SRC.control),
            advantages: ['Covers a very large area', 'Leaves the floor under it free', 'High payload'],
            limitations: ['Large structure and installation', 'Cannot reach under obstacles', 'Two X drives must stay synchronised'],
            maintenance: ['Lubricate racks, pinions and rails', 'Check X drive synchronisation', 'Inspect energy chains'],
            commonFaults: ['Racking (skew) of the bridge if the X drives lose sync', 'Rack and pinion wear', 'Z brake wear'],
            industrialUsage: verified('Palletising, CNC loading and dispensing.', SRC.structure),
        },
        assembly: steps(comps, [
            { component: 'columns', on: null, point: 'Floor anchors', orient: ['Plumb (vertical)', 'Leaning'], connect: conn([['mechanical', 'Anchor the columns and check they are plumb and at the same height']]), explain: 'Column alignment sets the straightness of the whole portal.', hint: 'They stand on the floor.' },
            { component: 'x-beams', on: 'columns', point: 'Tops of the columns', orient: ['Rails facing up, parallel', 'Not parallel'], connect: conn([['mechanical', 'Bolt the beams and align the rails parallel']]), explain: 'The two X rails must be parallel and level or the bridge will bind.', hint: 'On top of the columns.' },
            { component: 'x-racks', on: 'x-beams', point: 'Side of each X beam', orient: ['Teeth facing the pinion', 'Teeth facing away'], connect: conn([['mechanical', 'Bolt the rack sections and set the joints with a gauge']]), explain: 'Rack joints are set with a gauge so the pinion runs smoothly over them.', hint: 'Along each X beam.' },
            { component: 'y-beam', with: ['y-rack'], on: 'x-beams', point: 'Across the two X carriages', orient: ['Square to the X beams', 'Skewed'], connect: conn([['mechanical', 'Bolt the bridge to both X carriages and square it']]), explain: 'The bridge must be square to the X axis: the two X drives keep it square while moving.', hint: 'Across both X carriages.' },
            { component: 'x-motor', with: ['x-encoder'], on: 'x-beams', point: 'Left X carriage', orient: ['Pinion meshed with the rack', 'Pinion clear of the rack'], connect: conn([['mechanical', 'Set the pinion backlash against the rack'], ['electrical', 'Connect motor power'], ['feedback', 'Connect the encoder']]), explain: 'Pinion backlash is set so the drive is smooth without play.', hint: 'On the left X carriage.' },
            { component: 'x-motor-2', with: ['x-encoder-2'], on: 'x-beams', point: 'Right X carriage', orient: ['Pinion meshed with the rack', 'Pinion clear'], connect: conn([['mechanical', 'Set the pinion backlash'], ['electrical', 'Connect motor power'], ['feedback', 'Connect the encoder']]), explain: 'The second X drive is synchronised with the first (gantry axis pair).', hint: 'On the right X carriage.' },
            { component: 'z-ram', with: ['z-rack'], on: 'y-beam', point: 'Y carriage', orient: ['Ram vertical', 'Ram horizontal'], connect: conn([['mechanical', 'Fit the Z carriage to the Y carriage and insert the ram']]), explain: 'The Z ram slides through its carriage on rollers or rails.', hint: 'On the bridge carriage.' },
            { component: 'y-motor', with: ['y-encoder'], on: 'y-beam', point: 'Y carriage', orient: ['Pinion meshed with the rack', 'Clear'], connect: conn([['mechanical', 'Set the pinion backlash'], ['electrical', 'Connect power'], ['feedback', 'Connect the encoder']]), explain: 'The Y drive moves the carriage along the bridge.', hint: 'On the Y carriage.' },
            { component: 'z-motor', with: ['z-brake', 'z-encoder'], on: 'z-ram', point: 'Z carriage', orient: ['Pinion meshed with the Z rack', 'Clear'], connect: conn([['mechanical', 'Fit the motor and set the pinion'], ['electrical', 'Connect power and brake'], ['feedback', 'Connect the encoder']]), explain: 'The Z drive has a brake: the ram and load would fall without it.', hint: 'On the Z carriage.' },
            { component: 'c-axis', on: 'z-ram', point: 'Bottom of the ram', orient: ['Flange facing down', 'Facing up'], connect: conn([['mechanical', 'Bolt the C axis to the ram'], ['electrical', 'Connect power and feedback']]), explain: 'The C axis rotates the tool.', hint: 'Bottom of the ram.' },
            { component: 'tool', on: 'c-axis', point: 'C axis flange', orient: ['Pointing down', 'Pointing up'], connect: conn([['mechanical', 'Fit the tool'], ['pneumatic', 'Connect the air supply']]), explain: 'The tool handles the workpieces.', hint: 'On the C axis.' },
            { component: 'energy-chain', on: 'x-beams', point: 'Along X and the bridge', orient: ['Bends in the direction of travel', 'Bends sideways'], connect: conn([['electrical', 'Lay power and signal cables'], ['pneumatic', 'Lay the air hose']]), explain: 'Energy chains protect the moving cables.', hint: 'Along the moving axes.' },
            { component: 'controller', on: null, point: 'Outside the fence', orient: ['Door facing the aisle', 'Inside the fence'], connect: conn([['electrical', 'Connect mains and protective earth']]), explain: 'The cabinet stands outside the guarded area.', hint: 'Outside the fence.' },
            { component: 'drives', on: 'controller', point: 'Cabinet drive rail', orient: ['Grouped by axis', 'Any order'], connect: conn([['electrical', 'Connect the motor outputs'], ['data', 'Connect the drive bus']]), explain: 'The two X drives are configured as a synchronised pair.', hint: 'In the cabinet.' },
            { component: 'safety', on: 'controller', point: 'Cabinet safety rail', orient: ['Upright', 'Sideways'], connect: conn([['electrical', 'Wire the door switches and emergency stops on two channels']]), explain: 'Opening the fence stops the gantry safely.', hint: 'In the cabinet.' },
        ]),
        repairs: [
            linearAxisWear({ id: 'r-xrack', joint: 'X axis', faulty: 'x-racks', drive: 'rack and pinion', removeOrder: ['x-motor'], testJointId: 'x' }),
            brakeFault({ id: 'r-zbrake', joint: 'Z ram', faulty: 'z-brake', testJointId: 'z' }),
            encoderFault({ id: 'r-xenc', joint: 'X axis (right drive)', faulty: 'x-encoder-2', motor: 'x-motor-2', testJointId: 'x' }),
            vacuumLeak({ id: 'r-tool', joint: 'Tool', faulty: 'tool' }),
        ],
        customGroups: [
            { id: 'stroke', label: 'Axis lengths', kind: 'links', options: [{ id: 'standard', label: 'X 3.6 m', description: 'Standard portal length.' }, { id: 'large', label: 'X 4.8 m', description: 'Longer portal over more stations.', reachMm: 1200 }] },
            { id: 'drive', label: 'Drives', kind: 'drive', options: [{ id: 'standard', label: 'Standard drives', description: 'Standard motors and racks.', capacityKg: 100 }, { id: 'heavy', label: 'Heavy-duty Z axis', description: 'Larger Z motor and rack.', capacityKg: 250 }] },
            { id: 'tool', label: 'End effector', kind: 'end-effector', options: (['parallel-gripper', 'vacuum-gripper', 'layer-gripper', 'magnetic-gripper'] as ToolKind[]).map((t) => ({ id: t, label: TOOL_NAME[t], description: `${TOOL_NAME[t]} on the C axis.`, loadKg: { 'parallel-gripper': 25, 'vacuum-gripper': 20, 'layer-gripper': 60, 'magnetic-gripper': 40, screwdriver: 0, 'welding-torch': 0, none: 0 }[t] })) },
            { id: 'payload', label: 'Workpiece', kind: 'module', options: [{ id: 'p40', label: 'Casting, 40 kg', description: 'Practice simulation workpiece.', loadKg: 40 }, { id: 'p70', label: 'Machined block, 70 kg', description: 'Practice simulation workpiece.', loadKg: 70 }, { id: 'p150', label: 'Layer of cases, 150 kg', description: 'Practice simulation workpiece.', loadKg: 150 }] },
        ],
        defaultConfig: { stroke: 'standard', drive: 'standard', tool: 'parallel-gripper', payload: 'p40' },
        build: buildGantry,
        frontAzimuthDeg: 20,
    };
}
