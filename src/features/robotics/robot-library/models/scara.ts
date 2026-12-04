/**
 * Robotics Model Library: four-axis SCARA robot. Base column with the J1 drive, two horizontal arms
 * (J1, J2), and a ball-screw spline quill at the end of arm 2 that gives Z travel (J3) and tool
 * rotation (J4) from two belt-driven motors in the arm 2 housing.
 */

import type { SceneModel } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, TOOL_NAME, TOOL_PART_REF, block, box, cableRun, cyl, endEffector, ext, linkOutline, reducer, servoMotor, platformProvenance, camera, type ToolKind } from '../geometry/kit';
import { MAT, SRC, assembly, cableFault, comp, compM, encoderFault, inferred, linearAxisWear, practice, steps, vacuumLeak, verified } from '../content';
import type { ComponentDef, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);

export function buildScara(cfg: RobotConfig): SceneModel {
    const tool = sel(cfg, 'tool', 'vacuum-gripper') as ToolKind;
    const long = sel(cfg, 'reach', 'standard') === 'long';
    const A1 = long ? 0.4 : 0.325;
    const A2 = long ? 0.3 : 0.275;
    const riser = sel(cfg, 'mounting', 'table') === 'riser';
    const b = new RobotBuilder('SCARA robot');
    // Work table (fixture).
    b.part('root', 'work-table', 'Work table top', box(1.2, 0.04, 0.9), 'alu-anodised', { at: [0.3, 0.68, 0] });
    for (const [x, z] of [[-0.25, -0.4], [0.85, -0.4], [-0.25, 0.4], [0.85, 0.4]] as [number, number][]) b.part('root', 'work-table', 'Table leg', box(0.045, 0.66, 0.045), 'alu', { at: [x, 0.33, z] });
    b.part('root', 'work-table', 'Parts tray', box(0.2, 0.02, 0.15), 'plastic-black', { at: [0.45, 0.71, 0.25] });
    for (let i = 0; i < 6; i += 1) b.part('root', 'work-table', 'Part in tray', cyl(0.015, 0.012, 16), 'brass', { at: [0.39 + (i % 3) * 0.06, 0.726, 0.22 + Math.floor(i / 3) * 0.06] });
    if (riser) b.part('root', 'work-table', 'Riser block', box(0.34, 0.15, 0.34), 'paint-dark', { at: [-0.02, 0.775, 0] });
    const R = b.group('robot', 'root', { at: [0, riser ? 0.85 : 0.7, 0], label: 'SCARA on table' });
    // Base column with J1 drive inside.
    block(b, R, 'base', 'Base plate', 0.32, 0.025, 0.32, 'paint-white', { at: [-0.02, 0.0125, 0], radius: 0.03 });
    block(b, R, 'base', 'Base column', 0.24, 0.4, 0.26, 'paint-white', { at: [-0.03, 0.225, 0], radius: 0.05, labelled: true });
    b.part(R, 'base', 'Base connector plate', box(0.012, 0.12, 0.14), 'paint-dark', { at: [-0.156, 0.12, 0] });
    servoMotor(b, R, { motor: 'j1-motor', encoder: 'j1-encoder' }, { at: [0, 0.4, 0], rot: ALONG['-y'], size: 0.09, length: 0.2, ex: [-0.15, 0, 0], labelPrefix: 'J1' });
    reducer(b, R, 'j1-reducer', 'J1 strain-wave gear', { at: [0, 0.43, 0], r: 0.07, h: 0.03, bolts: 8, ex: [0, 0.06, 0] });
    const j1 = b.group('j1', R, { at: [0, 0.445, 0], ex: [0, 0.15, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q1' }], label: 'Joint 1' });
    b.part(j1, 'arm1', 'Arm 1 casting', ext(linkOutline([[0, 0, 0.1], [A1, 0, 0.08]]), 0.075, [], 0.012), 'paint-white', { at: [0, 0.0375, 0], labelled: true });
    b.part(j1, 'arm1', 'Arm 1 top cover', ext(linkOutline([[0.05, 0, 0.06], [A1 - 0.05, 0, 0.05]]), 0.008, [], 0.002), 'paint-dark', { at: [0, 0.078, 0] });
    servoMotor(b, j1, { motor: 'j2-motor', encoder: 'j2-encoder' }, { at: [A1, 0, 0], rot: ALONG['-y'], size: 0.075, length: 0.15, ex: [0, -0.12, 0], labelPrefix: 'J2' });
    reducer(b, j1, 'j2-reducer', 'J2 strain-wave gear', { at: [A1, 0.08, 0], r: 0.06, h: 0.025, bolts: 8, ex: [0, 0.05, 0] });
    const j2 = b.group('j2', j1, { at: [A1, 0.095, 0], ex: [0.1, 0.15, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q2' }], label: 'Joint 2' });
    b.part(j2, 'arm2', 'Arm 2 casting', ext(linkOutline([[0, 0, 0.075], [A2, 0, 0.06]]), 0.06, [], 0.01), 'paint-white', { at: [0, 0.03, 0], labelled: true });
    block(b, j2, 'arm2-cover', 'Arm 2 drive housing', 0.25, 0.14, 0.15, 'paint-white', { at: [A2 * 0.5, 0.13, 0], radius: 0.035, ex: [0, 0.2, 0] });
    servoMotor(b, j2, { motor: 'j3-motor', brake: 'j3-brake', encoder: 'j3-encoder' }, { at: [A2 * 0.42, 0.065, 0.035], size: 0.05, length: 0.11, ex: [0, 0.12, 0.05], labelPrefix: 'J3' });
    servoMotor(b, j2, { motor: 'j4-motor', encoder: 'j4-encoder' }, { at: [A2 * 0.42, 0.065, -0.035], size: 0.05, length: 0.1, ex: [0, 0.12, -0.05], labelPrefix: 'J4' });
    const belt = (c: string, z: number, y: number) => b.part(j2, c, 'Timing belt', ext(linkOutline([[A2 * 0.42, z, 0.022], [A2, 0, 0.03]]), 0.012, [linkOutline([[A2 * 0.42, z, 0.016], [A2, 0, 0.024]])]), 'belt-black', { at: [0, y, 0], ex: [0, 0.14, 0] });
    belt('j3-belt', 0.035, 0.08);
    belt('j4-belt', -0.035, 0.1);
    b.part(j2, 'quill', 'Ball-screw spline nut housing', cyl(0.03, 0.08, 32), 'alu-dark', { at: [A2, 0.1, 0] });
    // Quill: ball screw spline (Z = J3, rotation = J4).
    const qz = b.group('quill-z', j2, { at: [A2, 0, 0], ex: [0.06, 0, 0], motions: [{ kind: 'translate', axis: 'y', channel: 'z3' }, { kind: 'rotate', axis: 'y', channel: 'q4' }], label: 'Quill' });
    b.part(qz, 'quill', 'Ball-screw spline shaft', cyl(0.012, 0.42, 24), 'chrome', { at: [0, 0.06, 0], labelled: true, behaviour: 'translating' });
    b.part(qz, 'quill', 'Shaft stop collar', cyl(0.018, 0.015, 24), 'steel-dark', { at: [0, 0.27, 0] });
    b.part(qz, 'tool-flange', 'Tool flange', cyl(0.028, 0.012, 32), 'alu', { at: [0, -0.155, 0] });
    const tf = b.group('tool-frame', qz, { at: [0, -0.161, 0], rot: [180, 0, 0], label: 'Tool frame' });
    endEffector(b, tf, 'tool', tool, 0.6);
    if (multi(cfg, 'sensors').includes('camera')) camera(b, j2, 'camera', 'Arm-mounted camera', { at: [A2 + 0.06, -0.01, 0], rot: [90, 0, 0], s: 0.03 });
    // Umbilical cable from the base to arm 2.
    cableRun(b, j1, 'umbilical', 'Umbilical cable', [[-0.06, 0.08, 0.02], [0.05, 0.28, 0.0], [A1 * 0.7, 0.32, 0.0], [A1 + 0.05, 0.22, 0.0]], 0.014, 'cable-grey');
    // Controller below the table.
    block(b, 'root', 'controller', 'Controller', 0.4, 0.12, 0.3, 'paint-grey', { at: [-0.6, 0.06, -0.3], ex: [-0.2, 0, 0] });
    b.part('root', 'controller', 'Controller status LED', cyl(0.008, 0.004, 12), 'led-green', { at: [-0.45, 0.09, -0.149], rot: [90, 0, 0], behaviour: 'indicator' });
    cableRun(b, 'root', 'robot-cables', 'Robot cable', [[-0.45, 0.06, -0.2], [-0.3, 0.3, -0.15], [-0.2, 0.75, -0.05]], 0.012, 'cable-grey');
    return b.model({
        viewDistance: 2.2,
        target: [0.15, 0.85, 0],
        provenance: platformProvenance('four-axis SCARA robot'),
        omissions: ['Ball-screw and ball-spline nuts are drawn as one housing.', 'The base column cable duct is simplified.'],
    });
}

export function makeScara(): RobotModelSource {
    const comps: ComponentDef[] = [
        assembly('robot', 'SCARA robot system', null, 'Arm, controller and cabling.'),
        assembly('arm', 'Manipulator', 'robot', 'Base, two arms and the quill.'),
        compM('base', 'Base column', 'structure', 'arm', 'Carries the arm and houses the J1 drive.', MAT.castLink),
        compM('j1-motor', 'J1 servo motor', 'actuator', 'arm', 'Turns arm 1.', MAT.motor, { partRef: 'servo-motor' }),
        compM('j1-encoder', 'J1 encoder', 'sensor', 'j1-motor', 'Measures the J1 motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('j1-reducer', 'J1 strain-wave gear', 'transmission', 'arm', 'Low-backlash gear for J1.', MAT.gear, { partRef: 'harmonic-drive' }),
        compM('arm1', 'Arm 1', 'structure', 'arm', 'Inner horizontal arm, turned by J1.', MAT.castLink, { specs: [practice('Length', '325 mm')] }),
        compM('j2-motor', 'J2 servo motor', 'actuator', 'arm', 'Turns arm 2.', MAT.motor, { partRef: 'servo-motor' }),
        compM('j2-encoder', 'J2 encoder', 'sensor', 'j2-motor', 'Measures the J2 motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('j2-reducer', 'J2 strain-wave gear', 'transmission', 'arm', 'Low-backlash gear for J2.', MAT.gear, { partRef: 'harmonic-drive' }),
        compM('arm2', 'Arm 2', 'structure', 'arm', 'Outer horizontal arm, turned by J2; carries the quill.', MAT.castLink, { specs: [practice('Length', '275 mm')] }),
        compM('arm2-cover', 'Arm 2 drive housing', 'structure', 'arm', 'Covers the J3 and J4 motors and belts.', { material: 'Plastic or sheet-metal cover.', evidence: 'Generic' }),
        compM('j3-motor', 'J3 (Z) servo motor', 'actuator', 'arm', 'Drives the ball-screw nut to move the quill up and down.', MAT.motor, { partRef: 'servo-motor' }),
        compM('j3-brake', 'J3 holding brake', 'brake', 'j3-motor', 'Stops the quill falling when power is off: Z is the only axis loaded by gravity.', MAT.brake, { partRef: 'holding-brake' }),
        compM('j3-encoder', 'J3 encoder', 'sensor', 'j3-motor', 'Measures the Z motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('j3-belt', 'J3 timing belt', 'transmission', 'arm', 'Connects the Z motor to the ball-screw nut.', { material: 'Reinforced polyurethane or rubber toothed belt.', evidence: 'Generic' }, { partRef: 'timing-belt-drive' }),
        compM('j4-motor', 'J4 (rotation) servo motor', 'actuator', 'arm', 'Drives the spline nut to rotate the tool.', MAT.motor, { partRef: 'servo-motor' }),
        compM('j4-encoder', 'J4 encoder', 'sensor', 'j4-motor', 'Measures the rotation motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('j4-belt', 'J4 timing belt', 'transmission', 'arm', 'Connects the rotation motor to the spline nut.', { material: 'Reinforced polyurethane or rubber toothed belt.', evidence: 'Generic' }, { partRef: 'timing-belt-drive' }),
        compM('quill', 'Ball-screw spline quill', 'transmission', 'arm', 'One shaft that is both a ball screw (Z travel) and a spline (rotation).', { material: 'Hardened, ground steel shaft with ball nuts.', evidence: 'Generic' }, { partRef: 'ball-screw', specs: [practice('Z stroke', '200 mm')] }),
        compM('tool-flange', 'Tool flange', 'structure', 'arm', 'Bottom of the quill where the tool mounts.', { material: 'Aluminium.', evidence: 'Generic' }),
        comp('tool', 'End effector', 'end-effector', 'arm', 'Tool chosen for the task.', { material: MAT.cups.material, evidence: 'Inferred', partRef: 'vacuum-gripper' }),
        compM('camera', 'Arm-mounted camera', 'sensor', 'arm', 'Looks down beside the tool to locate parts.', { material: 'Aluminium housing.', evidence: 'Generic' }, { partRef: '2d-camera' }),
        compM('umbilical', 'Umbilical cable', 'cabling', 'arm', 'Carries power, signals and air from the base to arm 2.', MAT.cable, { partRef: 'dress-pack' }),
        assembly('control', 'Control', 'robot', 'Controller and robot cable.'),
        compM('controller', 'Robot controller', 'controller', 'control', 'Runs the program and the four servo axes.', MAT.electronics, { partRef: 'robot-controller' }),
        compM('robot-cables', 'Robot cable', 'cabling', 'control', 'From the controller to the base.', MAT.cable),
        comp('work-table', 'Work table and parts tray', 'structure', 'robot', 'Cell equipment the robot works on.', { material: 'Aluminium profile table.', fixture: true }),
    ];
    return {
        id: 'scara-4axis',
        familyId: 'fam-scara',
        name: 'Four-Axis SCARA Robot',
        genericLabel: 'Generic four-axis table-mounted SCARA',
        description: 'Two horizontal arms and a vertical quill: very fast and stiff in Z for pick-and-place and small-part assembly.',
        applications: ['Electronics assembly', 'Small parts pick-and-place', 'Screwdriving and insertion'],
        characteristics: ['4 axes: J1, J2 rotary, J3 Z, J4 rotation', 'Ball-screw spline quill', 'Belt-driven Z and rotation', 'Practice simulation payload 3 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['electronics-manufacturing', 'pharmaceuticals-and-laboratories', 'general-manufacturing'],
        applicationIds: ['app-assembly', 'app-packaging-picking-placing'],
        classificationId: 'scara-robots',
        components: comps,
        componentsFor: (cfg) => {
            const t = sel(cfg, 'tool', 'vacuum-gripper') as Exclude<ToolKind, 'none'>;
            return comps.map((c) => (c.id === 'tool' ? { ...c, name: TOOL_NAME[t], partRef: TOOL_PART_REF[t] } : c));
        },
        joints: [
            { id: 'j1', name: 'J1 arm 1 rotation', type: 'revolute', channel: 'q1', min: -132, max: 132, home: 0, componentIds: ['j1-motor', 'j1-reducer', 'arm1'], description: 'Swings arm 1 in the horizontal plane.' },
            { id: 'j2', name: 'J2 arm 2 rotation', type: 'revolute', channel: 'q2', min: -145, max: 145, home: 0, componentIds: ['j2-motor', 'j2-reducer', 'arm2'], description: 'Swings arm 2 in the horizontal plane.' },
            { id: 'j3', name: 'J3 Z travel', type: 'prismatic', channel: 'z3', min: -200, max: 0, home: 0, componentIds: ['j3-motor', 'j3-belt', 'quill'], description: 'Moves the quill down and up.' },
            { id: 'j4', name: 'J4 tool rotation', type: 'revolute', channel: 'q4', min: -360, max: 360, home: 0, componentIds: ['j4-motor', 'j4-belt', 'quill'], description: 'Rotates the tool.' },
        ],
        sequences: [
            {
                id: 'pick-place',
                name: 'Tray pick-and-place',
                description: 'Picks parts from the tray and places them in a row.',
                poses: [
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0 }, tool: 0 },
                    { label: 'Above tray', joints: { j1: 35, j2: -60, j3: 0, j4: 0 }, tool: 0 },
                    { label: 'Pick', joints: { j1: 35, j2: -60, j3: -60, j4: 0 }, tool: 1 },
                    { label: 'Up', joints: { j1: 35, j2: -60, j3: 0, j4: 0 }, tool: 1 },
                    { label: 'Above place', joints: { j1: -40, j2: 55, j3: 0, j4: 90 }, tool: 1 },
                    { label: 'Place', joints: { j1: -40, j2: 55, j3: -60, j4: 90 }, tool: 0 },
                    { label: 'Up', joints: { j1: -40, j2: 55, j3: 0, j4: 90 }, tool: 0 },
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0 }, tool: 0 },
                ],
            },
        ],
        toolAction: { on: 'Vacuum on / close', off: 'Vacuum off / open' },
        sim: { payloadKg: 3, reachMm: 600, repeatabilityMm: 0.01, speedNote: 'Practice simulation: a standard pick-and-place cycle takes well under a second.', massKg: 25, moveSeconds: 0.7 },
        learn: {
            definition: verified('SCARA (Selective Compliance Assembly Robot Arm): two parallel rotary joints, compliant in a plane and stiff in Z, typically 4 axes.', SRC.structure),
            purpose: verified('Fast planar pick-and-place for electronics assembly and small parts.', SRC.structure),
            workingPrinciple: inferred('J1 and J2 position the quill in the horizontal plane; a ball-screw spline shaft gives vertical travel and tool rotation from two motors through belts.', SRC.structure, SRC.actuation),
            architecture: verified('Two horizontal rotary links with a vertical quill.', SRC.structure),
            dof: verified('4 axes: X-Y (from J1 and J2), Z and rotation.', SRC.structure),
            materials: inferred('Cast aluminium arms, hardened steel ball-screw spline, plastic covers.', SRC.materials),
            actuation: verified('AC servo motors with strain-wave gears on J1 and J2; belts and a ball-screw spline on J3 and J4.', SRC.actuation),
            sensors: verified('Absolute encoders on every motor; optional camera.', SRC.sensing),
            controller: verified('Robot controller with teach pendant or PC programming, often linked to vision.', SRC.control),
            advantages: ['Very fast in the horizontal plane', 'Stiff vertically: good for pressing and insertion', 'Compact footprint'],
            limitations: ['Tool always points down: no tilting', 'Limited Z stroke', 'Cannot reach over obstacles like a 6-axis arm'],
            maintenance: ['Grease the ball-screw spline', 'Check belt tension and wear', 'Replace encoder backup batteries'],
            commonFaults: ['Ball-screw spline wear', 'Belt wear or tension loss', 'Z axis drops if the brake fails'],
            industrialUsage: verified('Electronics, automotive and medical-device assembly.', SRC.applicationTable),
        },
        assembly: steps(comps, [
            { component: 'base', on: null, point: 'Work table top', orient: ['Connector plate at the back', 'Connector plate towards the work area'], connect: [['mechanical', 'Bolt the base to the table']], explain: 'A SCARA is usually bolted to a stiff table; any wobble at the base appears at the tool at high speed.', hint: 'Start at the table.' },
            { component: 'j1-motor', with: ['j1-encoder'], on: 'base', point: 'Inside the column, shaft up', orient: ['Shaft up into the J1 gear', 'Shaft down'], connect: [['mechanical', 'Fit the motor to the column'], ['electrical', 'Connect motor power'], ['feedback', 'Connect the encoder']], explain: 'The J1 motor sits in the column, under the J1 gear.', hint: 'It drives J1 from below.' },
            { component: 'j1-reducer', on: 'base', point: 'Top of the column', orient: ['Output up', 'Output down'], connect: [['mechanical', 'Fit the J1 gear on the motor shaft and bolt the circular spline']], explain: 'Strain-wave gears keep J1 backlash very low.', hint: 'Top of the column.' },
            { component: 'arm1', on: 'j1-reducer', point: 'J1 gear output', orient: ['Arm pointing forward', 'Arm pointing back'], connect: [['mechanical', 'Bolt arm 1 to the J1 output']], explain: 'Arm 1 swings with J1.', hint: 'On the J1 output.' },
            { component: 'j2-motor', with: ['j2-encoder'], on: 'arm1', point: 'Under the far end of arm 1', orient: ['Shaft up into the J2 gear', 'Shaft down'], connect: [['mechanical', 'Fit the J2 motor'], ['electrical', 'Connect motor power'], ['feedback', 'Connect the encoder']], explain: 'The J2 motor sits at the elbow.', hint: 'At the end of arm 1.' },
            { component: 'j2-reducer', on: 'arm1', point: 'Elbow bore of arm 1', orient: ['Output up', 'Output down'], connect: [['mechanical', 'Fit the J2 gear']], explain: 'The J2 gear carries arm 2.', hint: 'Above the J2 motor.' },
            { component: 'arm2', on: 'j2-reducer', point: 'J2 gear output', orient: ['Quill end pointing out', 'Quill end back over arm 1'], connect: [['mechanical', 'Bolt arm 2 to the J2 output']], explain: 'Arm 2 carries the quill and its motors.', hint: 'On the J2 output.' },
            { component: 'quill', on: 'arm2', point: 'Nut housing at the end of arm 2', orient: ['Vertical, flange at the bottom', 'Upside down'], connect: [['mechanical', 'Fit the ball-screw and spline nuts in the housing'], ['mechanical', 'Fit the stop collar']], explain: 'The ball screw turns rotation into Z travel; the spline lets the same shaft rotate the tool.', hint: 'Through the end of arm 2.' },
            { component: 'j3-motor', with: ['j3-brake', 'j3-encoder'], on: 'arm2', point: 'Arm 2 motor seat (outer)', orient: ['Shaft down to the belt pulley', 'Shaft up'], connect: [['mechanical', 'Fit the motor and pulley'], ['electrical', 'Connect power and brake'], ['feedback', 'Connect the encoder']], explain: 'The Z motor has a brake: it is the axis gravity pulls on.', hint: 'In arm 2, beside the J4 motor.' },
            { component: 'j3-belt', on: 'j3-motor', point: 'Z motor pulley to the ball-screw nut', orient: ['Teeth inwards on the pulleys', 'Twisted'], connect: [['mechanical', 'Fit and tension the belt to the specified frequency']], explain: 'Correct belt tension stops tooth jumping and position loss.', hint: 'Between the Z motor and the screw nut.' },
            { component: 'j4-motor', with: ['j4-encoder'], on: 'arm2', point: 'Arm 2 motor seat (inner)', orient: ['Shaft down to the belt pulley', 'Shaft up'], connect: [['mechanical', 'Fit the motor and pulley'], ['electrical', 'Connect power'], ['feedback', 'Connect the encoder']], explain: 'The rotation motor drives the spline nut.', hint: 'In arm 2, beside the Z motor.' },
            { component: 'j4-belt', on: 'j4-motor', point: 'Rotation motor pulley to the spline nut', orient: ['Teeth inwards on the pulleys', 'Twisted'], connect: [['mechanical', 'Fit and tension the belt']], explain: 'This belt turns the spline nut and so the tool.', hint: 'Between the rotation motor and the spline nut.' },
            { component: 'arm2-cover', on: 'arm2', point: 'Over the arm 2 drives', orient: ['Cover over the motors', 'Cover left off'], connect: [['mechanical', 'Screw on the cover']], explain: 'The cover keeps fingers and dirt out of the belts.', hint: 'Last on arm 2.' },
            { component: 'tool-flange', on: 'quill', point: 'Bottom of the quill', orient: ['Flange at the bottom', 'At the top'], connect: [['mechanical', 'Clamp the flange to the shaft']], explain: 'The tool mounts here.', hint: 'Bottom of the shaft.' },
            { component: 'tool', on: 'tool-flange', point: 'Tool flange', orient: ['Tool pointing down', 'Tool pointing up'], connect: [['mechanical', 'Fit the tool'], ['pneumatic', 'Connect the vacuum or air line through the umbilical']], explain: 'SCARA tools always point down.', hint: 'On the flange.' },
            { component: 'camera', on: 'arm2', point: 'Bracket beside the quill', orient: ['Looking down', 'Looking up'], connect: [['mechanical', 'Fit the bracket'], ['data', 'Connect the camera']], explain: 'The camera looks down to find parts.', hint: 'Beside the quill.' },
            { component: 'umbilical', on: 'base', point: 'Base column to arm 2', orient: ['Arched over arm 1 with slack', 'Pulled tight'], connect: [['electrical', 'Connect motor and encoder cables in arm 2'], ['pneumatic', 'Connect the air line']], explain: 'The umbilical must have slack for the full rotation of J1 and J2.', hint: 'From the column to arm 2.' },
            { component: 'controller', on: null, point: 'Under the table', orient: ['Vents clear', 'Vents blocked'], connect: [['electrical', 'Connect mains and protective earth']], explain: 'The controller runs the four axes.', hint: 'Under the table.' },
            { component: 'robot-cables', on: 'controller', point: 'Controller to the base connector plate', orient: ['Along the table leg', 'Across the floor loose'], connect: [['electrical', 'Connect power and signal cables at both ends']], explain: 'Links the controller to the robot.', hint: 'Controller to base.' },
        ]),
        repairs: [
            linearAxisWear({ id: 'r-quill', joint: 'J3 Z axis', faulty: 'quill', drive: 'ball-screw spline', removeOrder: ['tool', 'arm2-cover', 'j3-belt'], testJointId: 'j3' }),
            encoderFault({ id: 'r-j2-encoder', joint: 'J2', faulty: 'j2-encoder', motor: 'j2-motor', testJointId: 'j2' }),
            vacuumLeak({ id: 'r-vacuum', joint: 'Tool', faulty: 'tool' }),
            cableFault({ id: 'r-umbilical', joint: 'J1 and J2', faulty: 'umbilical', cable: 'umbilical cable', testJointId: 'j1' }),
        ],
        customGroups: [
            { id: 'mounting', label: 'Mounting', kind: 'mounting', options: [{ id: 'table', label: 'Table mounted', description: 'Base bolted to the work table.' }, { id: 'riser', label: 'On a 150 mm riser', description: 'Raises the arm to clear fixtures on the table.', note: 'Z stroke and tool length must still reach the parts at table height.' }] },
            { id: 'reach', label: 'Arm lengths', kind: 'links', options: [{ id: 'standard', label: '600 mm reach', description: 'Standard arms.' }, { id: 'long', label: '700 mm reach', description: 'Longer arms: more reach, slower cycle.', reachMm: 100, capacityKg: -0.5 }] },
            { id: 'drive', label: 'Motors', kind: 'drive', options: [{ id: 'standard', label: 'Standard motors', description: 'Standard axis motors.', capacityKg: 3 }, { id: 'high', label: 'High-torque Z and rotation', description: 'Larger J3 and J4 motors.', capacityKg: 6 }] },
            { id: 'sensors', label: 'Sensors', kind: 'sensors', multi: true, options: [{ id: 'camera', label: 'Arm-mounted camera', description: 'Finds parts before the pick.', loadKg: 0 }] },
            { id: 'tool', label: 'End effector', kind: 'end-effector', options: [{ id: 'vacuum-gripper', label: TOOL_NAME['vacuum-gripper'], description: 'Picks flat parts.', loadKg: 0.3 }, { id: 'parallel-gripper', label: TOOL_NAME['parallel-gripper'], description: 'Grips parts by their sides.', loadKg: 0.5 }, { id: 'screwdriver', label: TOOL_NAME.screwdriver, description: 'Drives screws.', loadKg: 0.8 }] },
            { id: 'payload', label: 'Workpiece', kind: 'module', options: [{ id: 'p05', label: 'Component, 0.5 kg', description: 'Practice simulation workpiece.', loadKg: 0.5 }, { id: 'p2', label: 'Sub-assembly, 2 kg', description: 'Practice simulation workpiece.', loadKg: 2 }, { id: 'p4', label: 'Housing, 4 kg', description: 'Practice simulation workpiece.', loadKg: 4 }] },
        ],
        defaultConfig: { mounting: 'table', reach: 'standard', drive: 'standard', sensors: [], tool: 'vacuum-gripper', payload: 'p05' },
        build: buildScara,
        frontAzimuthDeg: 50,
    };
}
