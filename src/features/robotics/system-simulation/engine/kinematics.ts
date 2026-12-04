/**
 * Task 9 System Simulation Lab: kinematics. Pure functions; the screen and the 3D view only
 * display what these return.
 *
 *   forwardKinematics  : homogeneous transformations from the DH parameters.
 *   jacobian           : the 6x6 geometric Jacobian of the tool point.
 *   analyseSingularity : geometric singularity measures plus det(J).
 *   solveInverseKinematics / checkReachability : numerical position IK with joint limits.
 *   sampleWorkspace    : tool positions over a grid of joint values inside the limits.
 */

import { type Mat4, type Matrix, type Vec3, add, axisZ, clamp, cross, determinant, dhTransform, distance, identity4, multiply, norm, origin, rollPitchYaw, scale, solveLinear, sub, transpose } from './math';
import type { RobotModel } from './robot';

export interface ForwardKinematicsResult {
    /** frames[0] is the base; frames[i] is the frame after joint i. frames[6] is the tool flange. */
    frames: Mat4[];
    position: Vec3;
    /** Roll, pitch, yaw of the tool frame in radians. */
    orientation: { roll: number; pitch: number; yaw: number };
    /** The point where the three wrist axes meet. */
    wristCentre: Vec3;
}

export function clampToLimits(model: RobotModel, joints: number[]): number[] {
    return model.joints.map((j, i) => clamp(joints[i] ?? 0, j.min, j.max));
}

export function withinLimits(model: RobotModel, joints: number[], tolerance = 1e-9): boolean {
    return joints.length === model.joints.length && model.joints.every((j, i) => Number.isFinite(joints[i]) && joints[i] >= j.min - tolerance && joints[i] <= j.max + tolerance);
}

export function forwardKinematics(model: RobotModel, joints: number[]): ForwardKinematicsResult {
    const frames: Mat4[] = [identity4()];
    model.links.forEach((link, i) => frames.push(multiply(frames[i], dhTransform(link.a, link.alpha, link.d, joints[i] ?? 0))));
    const tool = frames[frames.length - 1];
    return { frames, position: origin(tool), orientation: rollPitchYaw(tool), wristCentre: origin(frames[4]) };
}

/**
 * Geometric Jacobian of the tool point. Column i is [ z(i-1) x (p - p(i-1)) ; z(i-1) ]:
 * rows 0-2 give linear velocity (m/s per rad/s), rows 3-5 angular velocity.
 */
export function jacobian(model: RobotModel, joints: number[]): Matrix {
    const { frames, position } = forwardKinematics(model, joints);
    const J: Matrix = Array.from({ length: 6 }, () => new Array<number>(model.joints.length).fill(0));
    for (let i = 0; i < model.joints.length; i++) {
        const z = axisZ(frames[i]);
        const linear = cross(z, sub(position, origin(frames[i])));
        for (let r = 0; r < 3; r++) {
            J[r][i] = linear[r];
            J[r + 3][i] = z[r];
        }
    }
    return J;
}

/* ---------------- Singularity ---------------- */

export type SingularityLevel = 'clear' | 'near' | 'singular';
export type SingularityKind = 'wrist' | 'elbow' | 'shoulder';

export interface SingularityCondition {
    kind: SingularityKind;
    name: string;
    level: SingularityLevel;
    /** 0 at the singularity, growing with distance from it (dimensionless). */
    measure: number;
    /** Joints whose axes or links are involved. */
    jointIds: string[];
    explanation: string;
    guidance: string;
}

export interface SingularityAnalysis {
    level: SingularityLevel;
    determinant: number;
    /** |det J|: Yoshikawa's manipulability measure for a six-joint arm. */
    manipulability: number;
    conditions: SingularityCondition[];
}

/** sin(3°) and sin(15°): at or inside 3° is treated as singular, inside 15° as near. */
export const ANGLE_SINGULAR = Math.sin((3 * Math.PI) / 180);
export const ANGLE_NEAR = Math.sin((15 * Math.PI) / 180);
/** Wrist-centre distance from the base axis as a share of the arm length. */
export const SHOULDER_SINGULAR = 0.02;
export const SHOULDER_NEAR = 0.1;

export const SINGULARITY_LIMITATIONS = [
    'The three checks are the known singularities of a six-axis arm with a spherical wrist. They do not apply to other robot structures.',
    'The "near" and "singular" bands are fixed teaching thresholds (3° and 15°, or 2 % and 10 % of the arm length), not limits from a robot controller.',
    'det(J) mixes metres and radians, so its size has no physical unit; it is shown because it is exactly zero at a singularity.',
    'Joint limits and collisions are separate from singularities and are not part of this check.',
];

const level = (measure: number, singular: number, near: number): SingularityLevel => (measure <= singular ? 'singular' : measure <= near ? 'near' : 'clear');
const WORST: Record<SingularityLevel, number> = { clear: 0, near: 1, singular: 2 };

export function analyseSingularity(model: RobotModel, joints: number[]): SingularityAnalysis {
    const fk = forwardKinematics(model, joints);
    const { frames, wristCentre } = fk;

    // Wrist: the roll axis of the forearm (joint 4) and the flange axis (joint 6) line up.
    const wrist = norm(cross(axisZ(frames[3]), axisZ(frames[5])));
    // Elbow: the upper arm and the forearm are in one line.
    const upper = sub(origin(frames[2]), origin(frames[1]));
    const fore = sub(wristCentre, origin(frames[2]));
    const elbow = norm(cross(upper, fore)) / (norm(upper) * norm(fore));
    // Shoulder: the wrist centre is on the axis of joint 1.
    const shoulder = Math.hypot(wristCentre[0], wristCentre[1]) / (norm(upper) + norm(fore));

    const conditions: SingularityCondition[] = [
        {
            kind: 'wrist',
            name: 'Wrist singularity',
            level: level(wrist, ANGLE_SINGULAR, ANGLE_NEAR),
            measure: wrist,
            jointIds: ['j4', 'j5', 'j6'],
            explanation: 'The wrist bend is close to zero, so the wrist roll axis and the flange roll axis point the same way. The two joints then do the same job and one direction of tool rotation is lost.',
            guidance: 'Bend the wrist (J5) away from zero.',
        },
        {
            kind: 'elbow',
            name: 'Elbow singularity',
            level: level(elbow, ANGLE_SINGULAR, ANGLE_NEAR),
            measure: elbow,
            jointIds: ['j2', 'j3'],
            explanation: 'The forearm is in line with the upper arm, so the arm is fully stretched or fully folded. The tool cannot move further along the line of the arm.',
            guidance: 'Bend the elbow (J3) so that the forearm is no longer in line with the upper arm.',
        },
        {
            kind: 'shoulder',
            name: 'Shoulder singularity',
            level: level(shoulder, SHOULDER_SINGULAR, SHOULDER_NEAR),
            measure: shoulder,
            jointIds: ['j1'],
            explanation: 'The wrist centre is on the axis of the base joint. Turning the base no longer moves the wrist centre, so a sideways tool motion would need a very fast base rotation.',
            guidance: 'Move the shoulder (J2) or elbow (J3) so that the wrist is no longer above the base axis.',
        },
    ];
    const det = determinant(jacobian(model, joints));
    const worst = conditions.reduce<SingularityLevel>((w, c) => (WORST[c.level] > WORST[w] ? c.level : w), 'clear');
    return { level: worst, determinant: det, manipulability: Math.abs(det), conditions };
}

/* ---------------- Inverse kinematics ---------------- */

export interface InverseKinematicsResult {
    reachable: boolean;
    /** The solution when reachable; otherwise the closest configuration found. */
    joints: number[];
    /** Remaining distance between the tool and the target, in metres. */
    error: number;
    iterations: number;
    message: string;
}

export const IK_TOLERANCE = 1e-4;
const IK_MAX_ITERATIONS = 300;
const IK_DAMPING = 0.05;
const IK_MAX_STEP = 0.2;

export const IK_LIMITATIONS = [
    'The solver controls the tool position only. The tool orientation is whatever the solution gives.',
    'It is a numerical (damped least-squares) solver that starts from a given pose and returns one solution; an arm usually has several.',
    'A target is reported unreachable when no start pose tried reaches it within 0.1 mm inside the joint limits. A target the solver misses could still be reachable.',
    'Collisions with the floor or the arm itself are not checked.',
];

/**
 * Numerical position inverse kinematics from a start pose (damped least squares). Joint limits
 * are enforced at every step, so the result is always inside the limits. Deterministic.
 */
export function solveInverseKinematics(model: RobotModel, target: Vec3, start: number[]): InverseKinematicsResult {
    let q = clampToLimits(model, start);
    let best = q;
    let bestError = Infinity;
    for (let iteration = 0; iteration <= IK_MAX_ITERATIONS; iteration++) {
        const position = forwardKinematics(model, q).position;
        const e = sub(target, position);
        const error = norm(e);
        if (error < bestError) {
            bestError = error;
            best = q;
        }
        if (error < IK_TOLERANCE) return { reachable: true, joints: q, error, iterations: iteration, message: 'Target reached inside the joint limits.' };
        if (iteration === IK_MAX_ITERATIONS) break;
        const Jv = jacobian(model, q).slice(0, 3);
        const JJt = multiply(Jv, transpose(Jv)).map((row, i) => row.map((v, j) => (i === j ? v + IK_DAMPING * IK_DAMPING : v)));
        const y = solveLinear(JJt, e);
        if (!y) break;
        let dq = transpose(Jv).map((row) => row[0] * y[0] + row[1] * y[1] + row[2] * y[2]);
        const largest = Math.max(...dq.map(Math.abs));
        if (largest > IK_MAX_STEP) dq = dq.map((v) => (v * IK_MAX_STEP) / largest);
        q = clampToLimits(model, q.map((v, i) => v + dq[i]));
    }
    return { reachable: false, joints: best, error: bestError, iterations: IK_MAX_ITERATIONS, message: `Not reached from this start pose: the closest the tool gets is ${(bestError * 1000).toFixed(1)} mm from the target.` };
}

/** Start poses tried for a reachability check: the current pose first, then fixed alternatives turned toward the target. */
function startPoses(model: RobotModel, target: Vec3, current: number[]): number[][] {
    const toward = clamp(Math.atan2(target[1], target[0]), model.joints[0].min, model.joints[0].max);
    const shapes = [
        [60, 30, 0, 45, 0],
        [30, 40, 0, 60, 0],
        [100, 60, 0, 30, 0],
        [20, 120, 0, -60, 0],
        [130, -20, 0, 60, 0],
    ].map((s) => [toward, ...s.map((d) => (d * Math.PI) / 180)]);
    return [current, model.home, ...shapes];
}

/**
 * Whether a target point can be reached, using the real geometry and joint limits: the solver
 * is run from several fixed start poses and the first solution is returned. When none
 * succeeds, the closest attempt is returned with reachable = false.
 */
export function checkReachability(model: RobotModel, target: Vec3, current: number[] = model.home): InverseKinematicsResult {
    if (!target.every(Number.isFinite)) return { reachable: false, joints: clampToLimits(model, current), error: Infinity, iterations: 0, message: 'The target position is not a valid set of numbers.' };
    let closest: InverseKinematicsResult | null = null;
    for (const start of startPoses(model, target, current)) {
        const result = solveInverseKinematics(model, target, start);
        if (result.reachable) return result;
        if (!closest || result.error < closest.error) closest = result;
    }
    return { ...closest!, message: `Unreachable: no joint configuration inside the limits was found. The closest the tool gets is ${(closest!.error * 1000).toFixed(1)} mm from the target.` };
}

/* ---------------- Workspace ---------------- */

export interface WorkspaceSample {
    points: Vec3[];
    /** Largest distance from the shoulder (the point where joints 1 and 2 meet) to the tool. */
    maxReachFromShoulder: number;
    /** Largest horizontal distance from the base axis to the tool. */
    maxHorizontalReach: number;
    minHeight: number;
    maxHeight: number;
    /** Sum of the link lengths from the shoulder: an upper bound, not the workspace. */
    stretchedLength: number;
}

const grid = (min: number, max: number, steps: number): number[] => Array.from({ length: steps }, (_, i) => (steps === 1 ? (min + max) / 2 : min + ((max - min) * i) / (steps - 1)));

/**
 * Tool positions over a grid of joint values inside the limits (joints 1, 2, 3 and 5; the
 * roll joints 4 and 6 are held at zero). The result is a sample of the reachable workspace,
 * not its exact boundary.
 */
export function sampleWorkspace(model: RobotModel, steps: { j1: number; j2: number; j3: number; j5: number } = { j1: 16, j2: 13, j3: 13, j5: 3 }): WorkspaceSample {
    const [j1, j2, j3, , j5] = model.joints;
    const shoulder = origin(forwardKinematics(model, model.home).frames[1]);
    const points: Vec3[] = [];
    let maxReach = 0;
    let maxHorizontal = 0;
    let minHeight = Infinity;
    let maxHeight = -Infinity;
    for (const q1 of grid(j1.min, j1.max, steps.j1)) {
        for (const q2 of grid(j2.min, j2.max, steps.j2)) {
            for (const q3 of grid(j3.min, j3.max, steps.j3)) {
                for (const q5 of grid(j5.min, j5.max, steps.j5)) {
                    const p = forwardKinematics(model, [q1, q2, q3, 0, q5, 0]).position;
                    points.push(p);
                    maxReach = Math.max(maxReach, distance(p, shoulder));
                    maxHorizontal = Math.max(maxHorizontal, Math.hypot(p[0], p[1]));
                    minHeight = Math.min(minHeight, p[2]);
                    maxHeight = Math.max(maxHeight, p[2]);
                }
            }
        }
    }
    const stretchedLength = model.links[1].a + model.links[3].d + model.links[5].d;
    return { points, maxReachFromShoulder: maxReach, maxHorizontalReach: maxHorizontal, minHeight, maxHeight, stretchedLength };
}

/** The tool axis (unit vector along which the flange points), for drawing. */
export function toolAxis(fk: ForwardKinematicsResult): Vec3 {
    return axisZ(fk.frames[fk.frames.length - 1]);
}

export const offsetAlong = (point: Vec3, direction: Vec3, length: number): Vec3 => add(point, scale(direction, length));
