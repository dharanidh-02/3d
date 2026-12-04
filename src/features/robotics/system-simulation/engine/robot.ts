/**
 * Task 9 System Simulation Lab: the robot model.
 *
 * A GENERIC six-axis articulated arm with a spherical wrist. It is not a real product: every
 * dimension and joint limit below is a Practice simulation value chosen for teaching. No
 * manufacturer data is represented.
 *
 * Kinematic structure (standard Denavit-Hartenberg, the anthropomorphic arm with spherical
 * wrist found in robotics textbooks):
 *
 *   joint   a      alpha    d
 *     1     0      +90°     d1
 *     2     a2      0       0
 *     3     0      +90°     0
 *     4     0      -90°     d4
 *     5     0      +90°     0
 *     6     0       0       d6
 */

import { toRad } from './math';

export interface DhLink {
    a: number;
    alpha: number;
    d: number;
}

export interface JointDefinition {
    id: string;
    name: string;
    /** What the joint moves, in plain words. */
    role: string;
    /** Limits in radians. */
    min: number;
    max: number;
}

export interface RobotModel {
    id: string;
    name: string;
    /** True: the model is a generic demonstration, so its numbers are Practice simulation values. */
    practiceSimulation: boolean;
    description: string;
    links: DhLink[];
    joints: JointDefinition[];
    /** Joint speed at speed factor 1, in radians per second. */
    nominalJointSpeed: number;
    home: number[];
}

const D1 = 0.4;
const A2 = 0.45;
const D4 = 0.42;
const D6 = 0.1;

const joint = (id: string, name: string, role: string, minDeg: number, maxDeg: number): JointDefinition => ({ id, name, role, min: toRad(minDeg), max: toRad(maxDeg) });

export const GENERIC_SIX_AXIS: RobotModel = {
    id: 'generic-six-axis',
    name: 'Generic six-axis articulated arm',
    practiceSimulation: true,
    description: 'A teaching model of an articulated industrial robot: base, shoulder, upper arm, elbow, forearm and a three-axis wrist with a tool flange.',
    links: [
        { a: 0, alpha: Math.PI / 2, d: D1 },
        { a: A2, alpha: 0, d: 0 },
        { a: 0, alpha: Math.PI / 2, d: 0 },
        { a: 0, alpha: -Math.PI / 2, d: D4 },
        { a: 0, alpha: Math.PI / 2, d: 0 },
        { a: 0, alpha: 0, d: D6 },
    ],
    joints: [
        joint('j1', 'J1 Base', 'Turns the whole arm about the vertical axis.', -170, 170),
        joint('j2', 'J2 Shoulder', 'Raises and lowers the upper arm.', -30, 150),
        joint('j3', 'J3 Elbow', 'Bends the forearm relative to the upper arm.', -60, 150),
        joint('j4', 'J4 Wrist roll', 'Rolls the forearm about its own axis.', -180, 180),
        joint('j5', 'J5 Wrist bend', 'Bends the wrist.', -120, 120),
        joint('j6', 'J6 Flange roll', 'Turns the tool flange.', -180, 180),
    ],
    nominalJointSpeed: toRad(60),
    home: [0, 60, 30, 0, 45, 0].map(toRad),
};

export interface PosePreset {
    id: string;
    name: string;
    description: string;
    joints: number[];
}

/** Elbow angle that puts the wrist centre on the base axis for a given shoulder angle. */
function shoulderSingularElbow(q2: number): number {
    return Math.PI - Math.asin((-A2 * Math.cos(q2)) / D4) - q2;
}

export const POSE_PRESETS: PosePreset[] = [
    { id: 'home', name: 'Home', description: 'A working pose away from every singularity.', joints: GENERIC_SIX_AXIS.home },
    { id: 'reach-forward', name: 'Reach forward', description: 'The arm extended forward and down, still bent at the elbow.', joints: [0, 30, 40, 0, 60, 0].map(toRad) },
    { id: 'wrist-singular', name: 'Wrist singularity', description: 'Wrist bend at zero: the wrist roll and flange roll axes line up.', joints: [0, 60, 30, 0, 0, 0].map(toRad) },
    { id: 'elbow-singular', name: 'Elbow singularity', description: 'The forearm in line with the upper arm: the arm is fully stretched.', joints: [0, 45, 90, 0, 45, 0].map(toRad) },
    { id: 'shoulder-singular', name: 'Shoulder singularity', description: 'The wrist centre directly above the base axis.', joints: [0, toRad(120), shoulderSingularElbow(toRad(120)), 0, toRad(45), 0] },
];

export function getRobotModel(id: string = GENERIC_SIX_AXIS.id): RobotModel | undefined {
    return id === GENERIC_SIX_AXIS.id ? GENERIC_SIX_AXIS : undefined;
}
