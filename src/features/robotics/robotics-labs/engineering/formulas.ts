/**
 * Feature 6, Module 5: deterministic engineering formulas.
 *
 * Pure functions only. No randomness, no I/O, no LLM. Every function validates its
 * domain and throws FormulaDomainError for physically meaningless input so that the
 * calculation engine can report a precise error instead of producing NaN/Infinity.
 */

import type { FormulaKey } from '../schemas/types';

export class FormulaDomainError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'FormulaDomainError';
    }
}

const TWO_PI = 2 * Math.PI;
const DEG_TO_RAD = Math.PI / 180;

function requireFinite(name: string, v: number): void {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
        throw new FormulaDomainError(`${name} must be a finite number.`);
    }
}

function requirePositive(name: string, v: number): void {
    requireFinite(name, v);
    if (v <= 0) throw new FormulaDomainError(`${name} must be greater than zero.`);
}

function requireNonNegative(name: string, v: number): void {
    requireFinite(name, v);
    if (v < 0) throw new FormulaDomainError(`${name} must not be negative.`);
}

function requirePercent(name: string, v: number): void {
    requireFinite(name, v);
    if (v < 0 || v > 100) throw new FormulaDomainError(`${name} must be between 0 and 100 %.`);
}

/** ω [rad/s] = 2π·n / 60, n in rpm. */
export function rpmToRadPerSecond(rpm: number): number {
    requireNonNegative('Rotational speed', rpm);
    return (TWO_PI * rpm) / 60;
}

/** P [W] = T [N·m] · ω [rad/s]. */
export function mechanicalPower(torqueNm: number, omegaRadS: number): number {
    requireFinite('Torque', torqueNm);
    requireNonNegative('Angular velocity', omegaRadS);
    return torqueNm * omegaRadS;
}

/** n_out = n_in / i (speed-reducing ratio i = n_in / n_out). */
export function gearOutputSpeed(inputRpm: number, ratio: number): number {
    requireNonNegative('Input speed', inputRpm);
    requirePositive('Gear ratio', ratio);
    return inputRpm / ratio;
}

/** T_out = T_in · i · η, η given in %. */
export function gearOutputTorque(inputTorqueNm: number, ratio: number, efficiencyPercent: number): number {
    requireFinite('Input torque', inputTorqueNm);
    requirePositive('Gear ratio', ratio);
    requirePercent('Efficiency', efficiencyPercent);
    if (efficiencyPercent === 0) throw new FormulaDomainError('Efficiency must be greater than 0 %.');
    return inputTorqueNm * ratio * (efficiencyPercent / 100);
}

/** Planar 2R forward kinematics: x = L1·cos θ1 + L2·cos(θ1 + θ2). Angles in degrees. */
export function planar2RForwardX(l1: number, l2: number, theta1Deg: number, theta2Deg: number): number {
    requirePositive('Link 1 length', l1);
    requirePositive('Link 2 length', l2);
    requireFinite('Joint 1 angle', theta1Deg);
    requireFinite('Joint 2 angle', theta2Deg);
    const t1 = theta1Deg * DEG_TO_RAD;
    const t2 = theta2Deg * DEG_TO_RAD;
    return l1 * Math.cos(t1) + l2 * Math.cos(t1 + t2);
}

/** Planar 2R forward kinematics: y = L1·sin θ1 + L2·sin(θ1 + θ2). Angles in degrees. */
export function planar2RForwardY(l1: number, l2: number, theta1Deg: number, theta2Deg: number): number {
    requirePositive('Link 1 length', l1);
    requirePositive('Link 2 length', l2);
    requireFinite('Joint 1 angle', theta1Deg);
    requireFinite('Joint 2 angle', theta2Deg);
    const t1 = theta1Deg * DEG_TO_RAD;
    const t2 = theta2Deg * DEG_TO_RAD;
    return l1 * Math.sin(t1) + l2 * Math.sin(t1 + t2);
}

export interface Planar2RInverseSolution {
    reachable: boolean;
    elbowUp?: { theta1Deg: number; theta2Deg: number };
    elbowDown?: { theta1Deg: number; theta2Deg: number };
    reason: string;
}

/**
 * Planar 2R inverse kinematics (both elbow solutions). Used for reach checks and
 * singularity awareness; not registered as a scalar calculation because it returns two branches.
 */
export function planar2RInverse(l1: number, l2: number, x: number, y: number): Planar2RInverseSolution {
    requirePositive('Link 1 length', l1);
    requirePositive('Link 2 length', l2);
    requireFinite('Target x', x);
    requireFinite('Target y', y);
    const r2 = x * x + y * y;
    const r = Math.sqrt(r2);
    const maxReach = l1 + l2;
    const minReach = Math.abs(l1 - l2);
    const eps = 1e-9;
    if (r > maxReach + eps) {
        return { reachable: false, reason: `Target is outside the workspace (r = ${r.toFixed(4)} > L1 + L2 = ${maxReach.toFixed(4)}).` };
    }
    if (r < minReach - eps) {
        return { reachable: false, reason: `Target is inside the inner workspace hole (r < |L1 - L2|).` };
    }
    let c2 = (r2 - l1 * l1 - l2 * l2) / (2 * l1 * l2);
    c2 = Math.min(1, Math.max(-1, c2));
    const solve = (sign: 1 | -1) => {
        const t2 = sign * Math.acos(c2);
        const t1 = Math.atan2(y, x) - Math.atan2(l2 * Math.sin(t2), l1 + l2 * Math.cos(t2));
        return { theta1Deg: t1 / DEG_TO_RAD, theta2Deg: t2 / DEG_TO_RAD };
    };
    const boundary = Math.abs(Math.abs(c2) - 1) < 1e-9;
    return {
        reachable: true,
        elbowDown: solve(1),
        elbowUp: solve(-1),
        reason: boundary
            ? 'Target lies on the workspace boundary: the arm is fully stretched or folded (singular configuration).'
            : 'Target is reachable with two elbow configurations.',
    };
}

export function sum(a: number, b: number): number {
    requireFinite('First operand', a);
    requireFinite('Second operand', b);
    return a + b;
}

/** a − b (used for margins: capacity − demand). */
export function difference(a: number, b: number): number {
    requireFinite('First operand', a);
    requireFinite('Second operand', b);
    return a - b;
}

/** Static gravity torque about a horizontal joint axis: T = m · g · d. */
export function staticGravityTorque(massKg: number, gravity: number, leverArmM: number): number {
    requireNonNegative('Mass', massKg);
    requirePositive('Gravitational acceleration', gravity);
    requireNonNegative('Lever arm', leverArmM);
    return massKg * gravity * leverArmM;
}

/** Percent overshoot = (peak − final setpoint) / |setpoint| · 100, step from zero. Never negative. */
export function percentOvershoot(setpoint: number, peak: number): number {
    requireFinite('Setpoint', setpoint);
    requireFinite('Peak', peak);
    if (setpoint === 0) throw new FormulaDomainError('Setpoint must not be zero for overshoot calculation.');
    const over = ((peak - setpoint) / Math.abs(setpoint)) * 100 * Math.sign(setpoint);
    return Math.max(0, over);
}

/** √(dx² + dy² + dz²). */
export function euclidean3d(dx: number, dy: number, dz: number): number {
    requireFinite('dx', dx);
    requireFinite('dy', dy);
    requireFinite('dz', dz);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** (baseline − new) / baseline · 100. */
export function percentReduction(baseline: number, next: number): number {
    requirePositive('Baseline', baseline);
    requireNonNegative('New value', next);
    return ((baseline - next) / baseline) * 100;
}

/** (measured − baseline) / baseline · 100. */
export function relativeChangePercent(baseline: number, measured: number): number {
    requirePositive('Baseline', baseline);
    requireFinite('Measured', measured);
    return ((measured - baseline) / baseline) * 100;
}

/** t = d / v. */
export function travelTime(distance: number, speed: number): number {
    requireNonNegative('Distance', distance);
    requirePositive('Speed', speed);
    return distance / speed;
}

/** OEE % = A% · P% · Q% / 10 000. */
export function oeePercent(availability: number, performance: number, quality: number): number {
    requirePercent('Availability', availability);
    requirePercent('Performance', performance);
    requirePercent('Quality', quality);
    return (availability * performance * quality) / 10000;
}

/** part / whole · 100. */
export function ratioPercent(part: number, whole: number): number {
    requireNonNegative('Count', part);
    requirePositive('Total', whole);
    if (part > whole) throw new FormulaDomainError('Count cannot exceed total.');
    return (part / whole) * 100;
}

/** TP / (TP + FP) · 100. */
export function precisionPercent(tp: number, fp: number): number {
    requireNonNegative('True positives', tp);
    requireNonNegative('False positives', fp);
    if (tp + fp === 0) throw new FormulaDomainError('Precision is undefined with no positive detections.');
    return (tp / (tp + fp)) * 100;
}

/** TP / (TP + FN) · 100. */
export function recallPercent(tp: number, fn: number): number {
    requireNonNegative('True positives', tp);
    requireNonNegative('False negatives', fn);
    if (tp + fn === 0) throw new FormulaDomainError('Recall is undefined with no actual positives.');
    return (tp / (tp + fn)) * 100;
}

/**
 * Generic minimum safety distance structure S = K · T + C.
 * K and C are standard- and device-specific and must be configured from a licensed standard
 * text; they are never embedded here (see robotics-brief open point on ISO 13855 licensing).
 */
export function safetyDistance(approachSpeedMmS: number, stoppingTimeS: number, intrusionAllowanceMm: number): number {
    requirePositive('Approach speed K', approachSpeedMmS);
    requireNonNegative('Overall stopping time T', stoppingTimeS);
    requireNonNegative('Intrusion allowance C', intrusionAllowanceMm);
    return approachSpeedMmS * stoppingTimeS + intrusionAllowanceMm;
}

/** v [mm/s] = n [rpm] · lead [mm/rev] / 60. */
export function screwLinearVelocity(rpm: number, leadMm: number): number {
    requireNonNegative('Screw speed', rpm);
    requirePositive('Screw lead', leadMm);
    return (rpm * leadMm) / 60;
}

/** v = ω · r. */
export function tangentialVelocity(omegaRadS: number, radiusM: number): number {
    requireFinite('Angular velocity', omegaRadS);
    requirePositive('Radius', radiusM);
    return omegaRadS * radiusM;
}

/** d = ticks / CPR · π · D. */
export function wheelOdometryDistance(ticks: number, countsPerRev: number, wheelDiameterM: number): number {
    requireFinite('Encoder ticks', ticks);
    requirePositive('Counts per revolution', countsPerRev);
    requirePositive('Wheel diameter', wheelDiameterM);
    return (ticks / countsPerRev) * Math.PI * wheelDiameterM;
}

/** CPR = 2^bits for a single-turn absolute encoder. */
export function encoderCountsPerRev(bits: number): number {
    requireFinite('Resolution bits', bits);
    if (!Number.isInteger(bits) || bits < 1 || bits > 32) {
        throw new FormulaDomainError('Resolution bits must be an integer between 1 and 32.');
    }
    return 2 ** bits;
}

/** θ [deg] = counts / CPR · 360. */
export function countsToAngleDeg(counts: number, countsPerRev: number): number {
    requireFinite('Counts', counts);
    requirePositive('Counts per revolution', countsPerRev);
    return (counts / countsPerRev) * 360;
}

/** Δθ [deg] = 360 / CPR. */
export function angularResolutionDeg(countsPerRev: number): number {
    requirePositive('Counts per revolution', countsPerRev);
    return 360 / countsPerRev;
}

/**
 * Theoretical vacuum holding force F = Δp · A · n.
 * Δp in kPa (gauge vacuum), cup diameter in mm. Ignores cup deformation and leakage.
 */
export function vacuumHoldForce(vacuumKPa: number, cupDiameterMm: number, cupCount: number): number {
    requireNonNegative('Vacuum level', vacuumKPa);
    requirePositive('Cup diameter', cupDiameterMm);
    requirePositive('Cup count', cupCount);
    const radiusM = cupDiameterMm / 2000;
    return vacuumKPa * 1000 * Math.PI * radiusM * radiusM * cupCount;
}

/** Required lifting force F = m · (g + a) · S (vertical lift, cup face horizontal). */
export function requiredLiftForce(massKg: number, gravity: number, accelerationMs2: number, safetyFactor: number): number {
    requireNonNegative('Mass', massKg);
    requirePositive('Gravitational acceleration', gravity);
    requireNonNegative('Acceleration', accelerationMs2);
    requireFinite('Safety factor', safetyFactor);
    if (safetyFactor < 1) throw new FormulaDomainError('Safety factor must be at least 1.');
    return massKg * (gravity + accelerationMs2) * safetyFactor;
}

/** F = p · A, p in bar, bore in mm. Extend stroke, friction and rod side ignored. */
export function pneumaticCylinderForce(pressureBar: number, boreMm: number): number {
    requireNonNegative('Supply pressure', pressureBar);
    requirePositive('Bore diameter', boreMm);
    const radiusM = boreMm / 2000;
    return pressureBar * 1e5 * Math.PI * radiusM * radiusM;
}

/** Per-finger normal force for a friction grip: F = m · (g + a) · S / (μ · n). */
export function frictionGripRequiredForce(
    massKg: number,
    gravity: number,
    accelerationMs2: number,
    safetyFactor: number,
    frictionCoefficient: number,
    fingerCount: number
): number {
    requirePositive('Friction coefficient', frictionCoefficient);
    requirePositive('Finger count', fingerCount);
    return requiredLiftForce(massKg, gravity, accelerationMs2, safetyFactor) / (frictionCoefficient * fingerCount);
}

type FormulaFn = (...args: number[]) => number;

interface FormulaSpec {
    arity: number;
    fn: FormulaFn;
}

/** Registry of formula implementations keyed by FormulaKey. */
export const FORMULAS: Record<FormulaKey, FormulaSpec> = {
    'rpm-to-rad-per-s': { arity: 1, fn: (n) => rpmToRadPerSecond(n) },
    'mechanical-power': { arity: 2, fn: (t, w) => mechanicalPower(t, w) },
    'gear-output-speed': { arity: 2, fn: (n, i) => gearOutputSpeed(n, i) },
    'gear-output-torque': { arity: 3, fn: (t, i, e) => gearOutputTorque(t, i, e) },
    'planar-2r-fk-x': { arity: 4, fn: (a, b, c, d) => planar2RForwardX(a, b, c, d) },
    'planar-2r-fk-y': { arity: 4, fn: (a, b, c, d) => planar2RForwardY(a, b, c, d) },
    sum: { arity: 2, fn: (a, b) => sum(a, b) },
    difference: { arity: 2, fn: (a, b) => difference(a, b) },
    'static-gravity-torque': { arity: 3, fn: (m, g, d) => staticGravityTorque(m, g, d) },
    'percent-overshoot': { arity: 2, fn: (s, p) => percentOvershoot(s, p) },
    'euclidean-3d': { arity: 3, fn: (x, y, z) => euclidean3d(x, y, z) },
    'percent-reduction': { arity: 2, fn: (b, n) => percentReduction(b, n) },
    'relative-change-percent': { arity: 2, fn: (b, m) => relativeChangePercent(b, m) },
    'travel-time': { arity: 2, fn: (d, v) => travelTime(d, v) },
    'oee-percent': { arity: 3, fn: (a, p, q) => oeePercent(a, p, q) },
    'ratio-percent': { arity: 2, fn: (p, w) => ratioPercent(p, w) },
    'precision-percent': { arity: 2, fn: (tp, fp) => precisionPercent(tp, fp) },
    'recall-percent': { arity: 2, fn: (tp, fn) => recallPercent(tp, fn) },
    'safety-distance': { arity: 3, fn: (k, t, c) => safetyDistance(k, t, c) },
    'screw-linear-velocity': { arity: 2, fn: (n, l) => screwLinearVelocity(n, l) },
    'tangential-velocity': { arity: 2, fn: (w, r) => tangentialVelocity(w, r) },
    'wheel-odometry-distance': { arity: 3, fn: (t, c, d) => wheelOdometryDistance(t, c, d) },
    'encoder-counts-per-rev': { arity: 1, fn: (b) => encoderCountsPerRev(b) },
    'counts-to-angle-deg': { arity: 2, fn: (c, cpr) => countsToAngleDeg(c, cpr) },
    'angular-resolution-deg': { arity: 1, fn: (cpr) => angularResolutionDeg(cpr) },
    'vacuum-hold-force': { arity: 3, fn: (p, d, n) => vacuumHoldForce(p, d, n) },
    'required-lift-force': { arity: 4, fn: (m, g, a, s) => requiredLiftForce(m, g, a, s) },
    'pneumatic-cylinder-force': { arity: 2, fn: (p, b) => pneumaticCylinderForce(p, b) },
    'friction-grip-required-force': {
        arity: 6,
        fn: (m, g, a, s, mu, n) => frictionGripRequiredForce(m, g, a, s, mu, n),
    },
};
