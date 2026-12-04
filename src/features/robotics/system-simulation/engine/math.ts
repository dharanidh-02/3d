/**
 * Task 9 System Simulation Lab: small linear-algebra helpers. Pure functions, no dependencies.
 */

export type Vec3 = [number, number, number];
/** Row-major 4x4 homogeneous transformation. */
export type Mat4 = number[][];
export type Matrix = number[][];

export const DEG = Math.PI / 180;
export const toRad = (deg: number): number => deg * DEG;
export const toDeg = (rad: number): number => rad / DEG;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: Vec3): number => Math.sqrt(dot(a, a));
export const distance = (a: Vec3, b: Vec3): number => norm(sub(a, b));

export function identity4(): Mat4 {
    return [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, 0, 0, 1],
    ];
}

export function multiply(a: Matrix, b: Matrix): Matrix {
    const rows = a.length;
    const cols = b[0].length;
    const inner = b.length;
    const out: Matrix = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) for (let k = 0; k < inner; k++) out[i][j] += a[i][k] * b[k][j];
    return out;
}

export function transpose(a: Matrix): Matrix {
    return a[0].map((_, j) => a.map((row) => row[j]));
}

/**
 * Standard Denavit-Hartenberg link transformation:
 * Rot_z(theta) * Trans_z(d) * Trans_x(a) * Rot_x(alpha).
 */
export function dhTransform(a: number, alpha: number, d: number, theta: number): Mat4 {
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    const ca = Math.cos(alpha);
    const sa = Math.sin(alpha);
    return [
        [ct, -st * ca, st * sa, a * ct],
        [st, ct * ca, -ct * sa, a * st],
        [0, sa, ca, d],
        [0, 0, 0, 1],
    ];
}

export const origin = (t: Mat4): Vec3 => [t[0][3], t[1][3], t[2][3]];
export const axisX = (t: Mat4): Vec3 => [t[0][0], t[1][0], t[2][0]];
export const axisY = (t: Mat4): Vec3 => [t[0][1], t[1][1], t[2][1]];
export const axisZ = (t: Mat4): Vec3 => [t[0][2], t[1][2], t[2][2]];

/** Determinant by Gaussian elimination with partial pivoting. */
export function determinant(m: Matrix): number {
    const n = m.length;
    const a = m.map((row) => [...row]);
    let det = 1;
    for (let c = 0; c < n; c++) {
        let pivot = c;
        for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[pivot][c])) pivot = r;
        if (Math.abs(a[pivot][c]) < 1e-14) return 0;
        if (pivot !== c) {
            [a[pivot], a[c]] = [a[c], a[pivot]];
            det = -det;
        }
        det *= a[c][c];
        for (let r = c + 1; r < n; r++) {
            const f = a[r][c] / a[c][c];
            for (let k = c; k < n; k++) a[r][k] -= f * a[c][k];
        }
    }
    return det;
}

/** Solves A x = b for a square A (Gaussian elimination). Returns null when A is singular. */
export function solveLinear(A: Matrix, b: number[]): number[] | null {
    const n = A.length;
    const a = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < n; c++) {
        let pivot = c;
        for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[pivot][c])) pivot = r;
        if (Math.abs(a[pivot][c]) < 1e-14) return null;
        [a[pivot], a[c]] = [a[c], a[pivot]];
        for (let r = 0; r < n; r++) {
            if (r === c) continue;
            const f = a[r][c] / a[c][c];
            for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k];
        }
    }
    return a.map((row, i) => row[n] / row[i]);
}

/**
 * Roll, pitch and yaw (rotations about fixed X, Y, Z; R = Rz(yaw) Ry(pitch) Rx(roll)) of the
 * rotation part of a transformation, in radians. At pitch = ±90° roll is set to 0.
 */
export function rollPitchYaw(t: Mat4): { roll: number; pitch: number; yaw: number } {
    const pitch = Math.atan2(-t[2][0], Math.sqrt(t[0][0] * t[0][0] + t[1][0] * t[1][0]));
    if (Math.abs(Math.cos(pitch)) < 1e-9) return { roll: 0, pitch, yaw: Math.atan2(-t[0][1], t[1][1]) };
    return { roll: Math.atan2(t[2][1], t[2][2]), pitch, yaw: Math.atan2(t[1][0], t[0][0]) };
}

/** Quaternion [x, y, z, w] that turns the +Y axis onto the given direction (for drawing a link between two points). */
export function quaternionFromYTo(direction: Vec3): [number, number, number, number] {
    const n = norm(direction);
    if (n < 1e-12) return [0, 0, 0, 1];
    const d = scale(direction, 1 / n);
    const c = d[1];
    if (c < -1 + 1e-9) return [1, 0, 0, 0];
    const axis = cross([0, 1, 0], d);
    const w = 1 + c;
    const len = Math.sqrt(axis[0] * axis[0] + axis[1] * axis[1] + axis[2] * axis[2] + w * w);
    return [axis[0] / len, axis[1] / len, axis[2] / len, w / len];
}

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
