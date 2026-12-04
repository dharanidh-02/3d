/**
 * Robotics Model Library: seven-axis redundant articulated arm. Alternating roll and pitch joint
 * modules (S-R-S layout: shoulder 1-2-3, elbow 4, wrist 5-6-7) give one more axis than needed,
 * so the elbow can swing round obstacles while the tool stays still (null-space motion).
 */

import type { SceneModel } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, block, cableRun, cyl, endEffector, ftSensor, lathe, solidProfile, rod, platformProvenance, type ToolKind } from '../geometry/kit';
import { jointIds, jointModule } from '../geometry/jointModule';
import { MAT, SRC, actuatorFault, assembly, cableFault, comp, compM, encoderFault, inferred, steps, verified, type StepInput } from '../content';
import { cobotToolOption, jointModuleComponents, toolComponents } from './cobot';
import type { ComponentDef, JointDef, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);

const SHELL = 'paint-white';
const RING = 'paint-dark';

export function buildArm7(cfg: RobotConfig): SceneModel {
    const tool = sel(cfg, 'tool', 'parallel-gripper') as ToolKind;
    const sensors = multi(cfg, 'sensors');
    const long = sel(cfg, 'reach', 'standard') === 'long';
    const U = long ? 0.38 : 0.3;
    const F = long ? 0.34 : 0.28;
    const b = new RobotBuilder('Seven-axis redundant arm');
    const m = (n: number, parent: string, at: [number, number, number], axis: 'y' | 'z', r: number, len: number, ex: [number, number, number]) =>
        jointModule(b, parent, jointIds(`j${n}`), { at, rot: axis === 'y' ? undefined : ALONG['+z'], r, len, shell: SHELL, ring: RING, label: `J${n}`, ex });
    // Pedestal and base.
    b.part('root', 'base', 'Base flange', cyl(0.1, 0.02, 48), 'alu', { at: [0, 0.01, 0] });
    b.part('root', 'base', 'Base housing', lathe(solidProfile([[0.09, 0.02], [0.085, 0.07], [0.075, 0.1]]), 48), SHELL, { labelled: true });
    m(1, 'root', [0, 0.16, 0], 'y', 0.075, 0.13, [0, 0.06, 0]);
    const j1 = b.group('j1', 'root', { at: [0, 0.23, 0], ex: [0, 0.14, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q1' }], label: 'Joint 1' });
    m(2, j1, [0, 0.07, 0], 'z', 0.075, 0.15, [0, 0, 0.1]);
    const j2 = b.group('j2', j1, { at: [0, 0.07, 0], ex: [0, 0.14, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'q2', scale: -1 }], label: 'Joint 2' });
    b.part(j2, 'upper-link', 'Shoulder link', rod([0, 0.06, 0], [0, U, 0], 0.06), SHELL, { labelled: true });
    m(3, j2, [0, U + 0.05, 0], 'y', 0.065, 0.11, [0, 0.06, 0]);
    const j3 = b.group('j3', j2, { at: [0, U + 0.1, 0], ex: [0, 0.12, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q3' }], label: 'Joint 3' });
    m(4, j3, [0, 0.07, 0], 'z', 0.065, 0.13, [0, 0, 0.1]);
    const j4 = b.group('j4', j3, { at: [0, 0.07, 0], ex: [0, 0.12, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'q4', scale: -1 }], label: 'Joint 4' });
    b.part(j4, 'fore-link', 'Elbow link', rod([0, 0.05, 0], [0, F, 0], 0.05), SHELL, { labelled: true });
    m(5, j4, [0, F + 0.045, 0], 'y', 0.055, 0.09, [0, 0.06, 0]);
    const j5 = b.group('j5', j4, { at: [0, F + 0.09, 0], ex: [0, 0.1, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q5' }], label: 'Joint 5' });
    m(6, j5, [0, 0.055, 0], 'z', 0.05, 0.1, [0, 0, 0.08]);
    const j6 = b.group('j6', j5, { at: [0, 0.055, 0], ex: [0, 0.08, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'q6', scale: -1 }], label: 'Joint 6' });
    b.part(j6, 'wrist-link', 'Wrist link', rod([0, 0.04, 0], [0, 0.07, 0], 0.042), SHELL);
    m(7, j6, [0, 0.105, 0], 'y', 0.045, 0.07, [0, 0.05, 0]);
    const j7 = b.group('j7', j6, { at: [0, 0.14, 0], ex: [0, 0.08, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q7' }], label: 'Joint 7' });
    b.part(j7, 'flange', 'Tool flange', cyl(0.035, 0.012, 40), 'alu', { at: [0, 0.006, 0], labelled: true });
    let tf = b.group('tool-frame', j7, { at: [0, 0.012, 0], label: 'Tool frame' });
    if (sensors.includes('ft')) {
        const t = ftSensor(b, tf, 'ft-sensor', 0.8);
        tf = b.group('tool-frame-2', tf, { at: [0, t, 0], label: 'Tool frame after sensor' });
    }
    endEffector(b, tf, 'tool', tool, 0.8);
    // Controller on the floor with its cable.
    block(b, 'root', 'controller', 'Arm controller', 0.45, 0.18, 0.35, 'paint-grey', { at: [-0.6, 0.09, -0.35], ex: [-0.3, 0, -0.2] });
    b.part('root', 'controller', 'Controller status LED', cyl(0.01, 0.005, 12), 'led-green', { at: [-0.45, 0.13, -0.17], rot: [90, 0, 0], behaviour: 'indicator' });
    cableRun(b, 'root', 'base-cable', 'Arm cable', [[-0.4, 0.06, -0.3], [-0.2, 0.03, -0.15], [-0.06, 0.04, -0.06]], 0.012, 'cable-grey');
    return b.model({ viewDistance: 2.8, target: [0, 0.6, 0], provenance: platformProvenance('seven-axis redundant articulated arm'), omissions: ['Cables run inside the hollow joints and are not drawn.'] });
}

export function makeArm7(): RobotModelSource {
    const labels = ['J1 shoulder roll', 'J2 shoulder pitch', 'J3 upper-arm roll', 'J4 elbow', 'J5 forearm roll', 'J6 wrist pitch', 'J7 flange roll'];
    const comps: ComponentDef[] = [
        assembly('robot', 'Seven-axis arm system', null, 'Arm and controller.'),
        assembly('arm', 'Arm', 'robot', 'Seven joint modules and their links.'),
        compM('base', 'Base', 'structure', 'arm', 'Bolts the arm to its pedestal.', MAT.machinedLink),
        ...labels.flatMap((l, i) => jointModuleComponents(`j${i + 1}`, l, 'arm')),
        compM('upper-link', 'Shoulder link', 'structure', 'arm', 'Link between the shoulder and the upper-arm roll joint.', MAT.machinedLink),
        compM('fore-link', 'Elbow link', 'structure', 'arm', 'Link between the elbow and the forearm roll joint.', MAT.machinedLink),
        compM('wrist-link', 'Wrist link', 'structure', 'arm', 'Short link between the wrist pitch and flange roll.', MAT.machinedLink),
        compM('flange', 'Tool flange', 'structure', 'arm', 'Mounts the tool.', { material: 'Anodised aluminium.', evidence: 'Generic' }),
        comp('tool', 'End effector', 'end-effector', 'arm', 'Tool chosen for the task.', { material: MAT.fingers.material, evidence: 'Inferred', partRef: 'parallel-gripper' }),
        compM('ft-sensor', 'Force/torque sensor', 'sensor', 'arm', 'Force control at the tool.', { material: 'Aluminium body with strain gauges.', evidence: 'Generic' }, { partRef: 'force-torque-sensor' }),
        assembly('control', 'Control', 'robot', 'Controller and cable.'),
        compM('controller', 'Arm controller', 'controller', 'control', 'Solves the redundant inverse kinematics and runs the joint control loops.', MAT.electronics, { partRef: 'robot-controller' }),
        compM('base-cable', 'Arm cable', 'cabling', 'control', 'Power and bus from the controller to the arm.', MAT.cable),
    ];
    const mod = (n: number, on: string, point: string): StepInput => ({
        component: `j${n}-housing`,
        with: [`j${n}-motor`, `j${n}-gear`, `j${n}-brake`, `j${n}-encoder`, `j${n}-electronics`],
        on,
        point,
        orient: [n % 2 === 1 ? 'Axis along the arm (roll)' : 'Axis across the arm (pitch)', n % 2 === 1 ? 'Axis across the arm' : 'Axis along the arm'],
        connect: [['mechanical', `Bolt the J${n} module`], ['electrical', 'Connect power and bus through the hollow joint']],
        explain: `J${n} is a ${n % 2 === 1 ? 'roll' : 'pitch'} joint. Alternating roll and pitch joints give the S-R-S layout of a seven-axis arm.`,
        hint: `Odd joints roll about the arm, even joints pitch across it.`,
    });
    const joints: JointDef[] = labels.map((l, i) => ({ id: `j${i + 1}`, name: l, type: 'revolute', channel: `q${i + 1}`, min: i % 2 === 0 ? -170 : -120, max: i % 2 === 0 ? 170 : 120, home: 0, componentIds: [`j${i + 1}-housing`], description: i % 2 === 0 ? 'Roll joint about the arm axis.' : 'Pitch joint across the arm.' }));
    return {
        id: 'art-7axis-redundant',
        familyId: 'fam-articulated',
        name: 'Seven-Axis Redundant Arm',
        genericLabel: 'Generic seven-axis redundant articulated arm',
        description: 'Articulated arm with one more joint than needed: the elbow can move while the tool holds its pose, to reach round obstacles or avoid joint limits.',
        applications: ['Assembly in tight spaces', 'Research and lab automation', 'Inspection round obstacles'],
        characteristics: ['7 axes, S-R-S layout', 'Null-space motion', 'Joint modules with strain-wave gears', 'Practice simulation payload 7 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['research-and-development', 'pharmaceuticals-and-laboratories', 'electronics-manufacturing'],
        applicationIds: ['app-assembly', 'app-inspection-testing'],
        classificationId: 'redundant-7-dof-robots',
        components: comps,
        componentsFor: (cfg) => toolComponents(comps, 'tool', sel(cfg, 'tool', 'parallel-gripper') as ToolKind),
        joints,
        sequences: [
            {
                id: 'null-space',
                name: 'Null-space elbow swing',
                description: 'The tool stays close to the same pose while the elbow swings: the redundant axis in action (approximate, Practice simulation).',
                poses: [
                    { label: 'Ready', joints: { j1: 0, j2: 30, j3: 0, j4: 70, j5: 0, j6: 40, j7: 0 } },
                    { label: 'Elbow left', joints: { j1: -25, j2: 32, j3: 45, j4: 70, j5: -30, j6: 38, j7: 0 } },
                    { label: 'Elbow right', joints: { j1: 25, j2: 32, j3: -45, j4: 70, j5: 30, j6: 38, j7: 0 } },
                    { label: 'Ready', joints: { j1: 0, j2: 30, j3: 0, j4: 70, j5: 0, j6: 40, j7: 0 } },
                ],
            },
            {
                id: 'reach',
                name: 'Reach and grasp',
                description: 'Reach forward, close the gripper, and return.',
                poses: [
                    { label: 'Upright', joints: { j1: 0, j2: 0, j3: 0, j4: 0, j5: 0, j6: 0, j7: 0 }, tool: 0 },
                    { label: 'Reach', joints: { j1: 30, j2: 45, j3: 0, j4: 60, j5: 0, j6: 60, j7: 0 }, tool: 0 },
                    { label: 'Grasp', joints: { j1: 30, j2: 50, j3: 0, j4: 65, j5: 0, j6: 60, j7: 0 }, tool: 1 },
                    { label: 'Lift', joints: { j1: 30, j2: 30, j3: 0, j4: 60, j5: 0, j6: 70, j7: 0 }, tool: 1 },
                    { label: 'Upright', joints: { j1: 0, j2: 0, j3: 0, j4: 0, j5: 0, j6: 0, j7: 0 }, tool: 1 },
                ],
            },
        ],
        toolAction: { on: 'Close gripper', off: 'Open gripper' },
        sim: { payloadKg: 7, reachMm: 900, repeatabilityMm: 0.05, speedNote: 'Practice simulation.', massKg: 25, moveSeconds: 1.6 },
        learn: {
            definition: verified('A redundant articulated arm has seven rotary joints: one more than needed to place and orient the tool.', SRC.structure),
            purpose: verified('The extra joint gives null-space motion around obstacles.', SRC.structure),
            workingPrinciple: inferred('The controller solves the inverse kinematics with an extra freedom: among the many joint solutions for one tool pose it picks the one that keeps away from obstacles, limits and singularities.', SRC.structure, SRC.control),
            architecture: inferred('S-R-S layout: a spherical shoulder (J1-J3), an elbow (J4) and a spherical wrist (J5-J7) built from joint modules.', SRC.structure),
            dof: verified('Seven rotary degrees of freedom.', SRC.structure),
            materials: inferred('Machined aluminium links and housings.', SRC.materials),
            actuation: verified('BLDC or frameless torque motors with strain-wave gears.', SRC.actuation),
            sensors: verified('Joint encoders, motor current and often joint torque sensors.', SRC.sensing),
            controller: inferred('Controller that resolves redundancy in real time; often a PC/ROS 2 controller with a real-time drive bus.', SRC.control),
            advantages: ['Reaches round obstacles', 'Avoids joint limits and singular poses', 'Human-like dexterity'],
            limitations: ['More complex control and programming', 'More joints mean more cost and more parts to maintain'],
            maintenance: ['Joint module diagnostics', 'Brake tests', 'Cable inspection at the base'],
            commonFaults: ['Joint module faults', 'Cable fatigue at the base'],
            industrialUsage: verified('Cobots, surgery and research.', SRC.structure),
        },
        assembly: steps(comps, [
            { component: 'base', on: null, point: 'Pedestal', orient: ['Cable exit towards the controller', 'Cable exit towards the work area'], connect: [['mechanical', 'Bolt the base to the pedestal']], explain: 'The base fixes the arm.', hint: 'Start at the pedestal.' },
            mod(1, 'base', 'Top of the base'),
            mod(2, 'j1-housing', 'J1 output'),
            { component: 'upper-link', on: 'j2-housing', point: 'J2 output', orient: ['Pointing up', 'Pointing down'], connect: [['mechanical', 'Bolt the shoulder link'], ['electrical', 'Pull the cable through']], explain: 'The shoulder link sets the upper-arm length.', hint: 'On J2.' },
            mod(3, 'upper-link', 'Top of the shoulder link'),
            mod(4, 'j3-housing', 'J3 output'),
            { component: 'fore-link', on: 'j4-housing', point: 'J4 output', orient: ['Pointing up at home', 'Pointing down'], connect: [['mechanical', 'Bolt the elbow link'], ['electrical', 'Pull the cable through']], explain: 'The elbow link sets the forearm length.', hint: 'On J4.' },
            mod(5, 'fore-link', 'Top of the elbow link'),
            mod(6, 'j5-housing', 'J5 output'),
            { component: 'wrist-link', on: 'j6-housing', point: 'J6 output', orient: ['As drawn', 'Rotated 90 degrees'], connect: [['mechanical', 'Bolt the wrist link']], explain: 'The short wrist link joins J6 and J7.', hint: 'On J6.' },
            mod(7, 'wrist-link', 'Top of the wrist link'),
            { component: 'flange', on: 'j7-housing', point: 'J7 output', orient: ['Pin at the zero mark', 'Pin off the mark'], connect: [['mechanical', 'Bolt the flange']], explain: 'The flange takes the tool.', hint: 'Last part of the arm.' },
            { component: 'tool', on: 'flange', point: 'Flange', orient: ['On the locating pin', 'Off the pin'], connect: [['mechanical', 'Bolt the tool'], ['electrical', 'Connect the tool signals']], explain: 'Set the tool data in the controller.', hint: 'On the flange.' },
            { component: 'ft-sensor', on: 'flange', point: 'Between flange and tool', orient: ['Cable to the side', 'Cable trapped'], connect: [['mechanical', 'Bolt the sensor'], ['data', 'Connect the sensor']], explain: 'Measures contact forces at the tool.', hint: 'Before the tool.' },
            { component: 'controller', on: null, point: 'Beside the pedestal', orient: ['Vents clear', 'Vents blocked'], connect: [['electrical', 'Connect the mains and protective earth']], explain: 'The controller runs the redundant kinematics.', hint: 'Beside the arm.' },
            { component: 'base-cable', on: 'controller', point: 'Controller to the arm base', orient: ['Protected along the floor', 'Across the walkway'], connect: [['electrical', 'Connect both ends of the arm cable']], explain: 'Power and bus to the joints.', hint: 'From controller to base.' },
        ]),
        repairs: [
            encoderFault({ id: 'r-j4-encoder', joint: 'J4 elbow', faulty: 'j4-encoder', motor: 'j4-motor', removeOrder: ['j4-housing'], testJointId: 'j4' }),
            actuatorFault({ id: 'r-j2-gear', joint: 'J2 shoulder pitch', faulty: 'j2-gear', removeOrder: ['j2-housing'], testJointId: 'j2' }),
            cableFault({ id: 'r-cable', joint: 'All joints', faulty: 'base-cable', cable: 'arm cable', testJointId: 'j1' }),
        ],
        customGroups: [
            { id: 'reach', label: 'Arm links', kind: 'links', options: [{ id: 'standard', label: 'Standard links', description: 'Standard reach.' }, { id: 'long', label: 'Long links', description: 'Longer shoulder and elbow links.', reachMm: 140, capacityKg: -2 }] },
            { id: 'drive', label: 'Joint module size', kind: 'drive', options: [{ id: 'standard', label: 'Standard modules', description: 'Standard size.', capacityKg: 7 }, { id: 'large', label: 'Larger shoulder modules', description: 'More torque at J1 to J4.', capacityKg: 12 }] },
            { id: 'sensors', label: 'Sensors', kind: 'sensors', multi: true, options: [{ id: 'ft', label: 'Force/torque sensor', description: 'Force control at the tool.', loadKg: 0.4 }] },
            { id: 'tool', label: 'End effector', kind: 'end-effector', options: (['parallel-gripper', 'vacuum-gripper', 'screwdriver'] as ToolKind[]).map(cobotToolOption) },
            { id: 'payload', label: 'Workpiece', kind: 'module', options: [{ id: 'p2', label: 'Part, 2 kg', description: 'Practice simulation workpiece.', loadKg: 2 }, { id: 'p5', label: 'Part, 5 kg', description: 'Practice simulation workpiece.', loadKg: 5 }, { id: 'p9', label: 'Part, 9 kg', description: 'Practice simulation workpiece.', loadKg: 9 }] },
        ],
        defaultConfig: { reach: 'standard', drive: 'standard', sensors: [], tool: 'parallel-gripper', payload: 'p2' },
        build: buildArm7,
        frontAzimuthDeg: 35,
    };
}
