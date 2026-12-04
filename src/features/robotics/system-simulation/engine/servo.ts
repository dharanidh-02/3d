/**
 * Task 9 System Simulation Lab, Phase 2: a simplified position servo loop. Pure functions.
 *
 * Model (all values are Practice simulation; no real drive or motor is represented):
 *
 *   reference r --(+)--> PID controller C(s) --> plant G(s) --+--> position y
 *                (-)                                          |
 *                 +---------------- unity feedback -----------+
 *
 *   C(s) = Kp + Ki/s + Kd s                      ideal PID
 *   G(s) = K / ( s (tau s + 1) )                 motor and load: an integrator and one lag
 *   L(s) = C(s) G(s)                             open loop (used for the Bode plot)
 *   T(s) = L / (1 + L)
 *        = K (Kd s^2 + Kp s + Ki) / ( tau s^3 + (1 + K Kd) s^2 + K Kp s + K Ki )
 *
 * Assumptions: linear, continuous time, no saturation, no friction, no sensor noise, no
 * current loop, ideal derivative. A real servo drive differs in all of these.
 */

export interface ServoParameters {
    kp: number;
    ki: number;
    kd: number;
    /** Plant gain K. */
    plantGain: number;
    /** Plant time constant tau, in seconds. */
    timeConstant: number;
}

export const DEFAULT_SERVO: ServoParameters = { kp: 20, ki: 0, kd: 0.5, plantGain: 1, timeConstant: 0.1 };

export const SERVO_LIMITS: Record<keyof ServoParameters, { min: number; max: number; step: number; label: string; unit: string }> = {
    kp: { min: 1, max: 200, step: 1, label: 'Proportional gain Kp', unit: '' },
    ki: { min: 0, max: 400, step: 5, label: 'Integral gain Ki', unit: '1/s' },
    kd: { min: 0, max: 5, step: 0.05, label: 'Derivative gain Kd', unit: 's' },
    plantGain: { min: 0.2, max: 5, step: 0.1, label: 'Plant gain K', unit: '' },
    timeConstant: { min: 0.02, max: 0.5, step: 0.01, label: 'Plant time constant', unit: 's' },
};

export const SERVO_ASSUMPTIONS = [
    'The loop is linear and continuous: there is no torque or speed limit, friction, backlash or sensor noise.',
    'The plant is an integrator with one lag. A real axis also has a current loop, resonances and a sampled controller.',
    'The PID controller is ideal, including an unfiltered derivative.',
    'All values are Practice simulation values chosen for teaching.',
];

export function validServo(p: ServoParameters): boolean {
    return [p.kp, p.ki, p.kd, p.plantGain, p.timeConstant].every(Number.isFinite) && p.kp > 0 && p.ki >= 0 && p.kd >= 0 && p.plantGain > 0 && p.timeConstant > 0;
}

/** Closed-loop numerator and denominator, highest power first. With Ki = 0 the common factor s is removed. */
export function closedLoopPolynomials(p: ServoParameters): { numerator: number[]; denominator: number[] } {
    const K = p.plantGain;
    if (p.ki === 0) return { numerator: [K * p.kd, K * p.kp], denominator: [p.timeConstant, 1 + K * p.kd, K * p.kp] };
    return { numerator: [K * p.kd, K * p.kp, K * p.ki], denominator: [p.timeConstant, 1 + K * p.kd, K * p.kp, K * p.ki] };
}

/** Routh-Hurwitz test for the closed-loop denominator (second or third order). */
export function isStable(p: ServoParameters): boolean {
    if (!validServo(p)) return false;
    const d = closedLoopPolynomials(p).denominator;
    if (d.some((c) => c <= 0)) return false;
    return d.length === 3 ? true : d[1] * d[2] > d[0] * d[3];
}

export interface StepSample {
    t: number;
    y: number;
}

/**
 * Unit-step response of the closed loop, by fourth-order Runge-Kutta integration of the
 * controllable canonical form of T(s).
 */
export function simulateStep(p: ServoParameters, duration = 2, dt = 0.0005): StepSample[] {
    const { numerator, denominator } = closedLoopPolynomials(p);
    const n = denominator.length - 1;
    const a = denominator.map((c) => c / denominator[0]);
    // Numerator padded to n coefficients (strictly proper), highest power first.
    const b = [...new Array<number>(n - numerator.length).fill(0), ...numerator].map((c) => c / denominator[0]);
    // x[0] is the lowest state: x' = [x1, x2, ..., -a_n x0 - ... - a_1 x_{n-1} + u].
    const derivative = (x: number[], u: number): number[] => {
        const dx = new Array<number>(n).fill(0);
        for (let i = 0; i < n - 1; i++) dx[i] = x[i + 1];
        let last = u;
        for (let i = 0; i < n; i++) last -= a[n - i] * x[i];
        dx[n - 1] = last;
        return dx;
    };
    const output = (x: number[]): number => x.reduce((sum, xi, i) => sum + b[n - 1 - i] * xi, 0);
    const steps = Math.round(duration / dt);
    const stride = Math.max(1, Math.round(steps / 800));
    const samples: StepSample[] = [{ t: 0, y: 0 }];
    let x = new Array<number>(n).fill(0);
    for (let k = 1; k <= steps; k++) {
        const k1 = derivative(x, 1);
        const k2 = derivative(x.map((v, i) => v + (dt / 2) * k1[i]), 1);
        const k3 = derivative(x.map((v, i) => v + (dt / 2) * k2[i]), 1);
        const k4 = derivative(x.map((v, i) => v + dt * k3[i]), 1);
        x = x.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
        const y = output(x);
        if (!Number.isFinite(y) || Math.abs(y) > 1e6) break;
        if (k % stride === 0 || k === steps) samples.push({ t: k * dt, y });
    }
    return samples;
}

export interface StepMetrics {
    stable: boolean;
    /** Time from 10 % to 90 % of the reference, in seconds. null when never reached. */
    riseTime: number | null;
    /** Time after which the output stays within 2 % of the reference. null when it does not settle in the simulated time. */
    settlingTime: number | null;
    overshootPercent: number;
    peak: number;
    finalValue: number;
    /** Reference minus the final value. */
    steadyStateError: number;
}

export function stepMetrics(samples: StepSample[], stable: boolean, reference = 1): StepMetrics {
    const last = samples[samples.length - 1];
    const tail = samples.filter((s) => s.t >= last.t * 0.95);
    const finalValue = tail.reduce((sum, s) => sum + s.y, 0) / tail.length;
    const peak = Math.max(...samples.map((s) => s.y));
    const cross = (level: number): number | null => {
        for (let i = 1; i < samples.length; i++) {
            const [p0, p1] = [samples[i - 1], samples[i]];
            if (p0.y < level && p1.y >= level) return p0.t + ((level - p0.y) / (p1.y - p0.y)) * (p1.t - p0.t);
        }
        return null;
    };
    const t10 = cross(0.1 * reference);
    const t90 = cross(0.9 * reference);
    let settlingTime: number | null = 0;
    for (let i = samples.length - 1; i >= 0; i--) {
        if (Math.abs(samples[i].y - reference) > 0.02 * Math.abs(reference)) {
            settlingTime = i === samples.length - 1 ? null : samples[i + 1].t;
            break;
        }
    }
    return {
        stable,
        riseTime: t10 !== null && t90 !== null ? t90 - t10 : null,
        settlingTime: stable ? settlingTime : null,
        overshootPercent: Math.max(0, ((peak - reference) / reference) * 100),
        peak,
        finalValue,
        steadyStateError: reference - finalValue,
    };
}

export interface BodePoint {
    /** Angular frequency in rad/s. */
    omega: number;
    magnitudeDb: number;
    phaseDeg: number;
}

export function logspace(min: number, max: number, count: number): number[] {
    const a = Math.log10(min);
    const b = Math.log10(max);
    return Array.from({ length: count }, (_, i) => 10 ** (a + ((b - a) * i) / (count - 1)));
}

/** Open-loop frequency response L(jw) = C(jw) G(jw) at one frequency. The phase is continuous (not wrapped). */
export function openLoopResponse(p: ServoParameters, omega: number): BodePoint {
    const cRe = p.kp;
    const cIm = p.kd * omega - p.ki / omega;
    const magnitude = (Math.hypot(cRe, cIm) * p.plantGain) / (omega * Math.hypot(1, omega * p.timeConstant));
    const phase = Math.atan2(cIm, cRe) - Math.PI / 2 - Math.atan(omega * p.timeConstant);
    return { omega, magnitudeDb: 20 * Math.log10(magnitude), phaseDeg: (phase * 180) / Math.PI };
}

export function bode(p: ServoParameters, omegas: number[] = logspace(0.1, 1000, 200)): BodePoint[] {
    return omegas.map((w) => openLoopResponse(p, w));
}

export interface BodeCharacteristics {
    /** Frequency where the open-loop gain is 0 dB, in rad/s. null when it never crosses in the range. */
    gainCrossover: number | null;
    /** 180° plus the open-loop phase at the gain crossover. */
    phaseMarginDeg: number | null;
}

/** Gain crossover (by bisection on the last downward 0 dB crossing) and phase margin. */
export function bodeCharacteristics(p: ServoParameters, min = 0.01, max = 10000): BodeCharacteristics {
    const grid = logspace(min, max, 400);
    let lo: number | null = null;
    let hi: number | null = null;
    for (let i = 1; i < grid.length; i++) {
        if (openLoopResponse(p, grid[i - 1]).magnitudeDb >= 0 && openLoopResponse(p, grid[i]).magnitudeDb < 0) {
            lo = grid[i - 1];
            hi = grid[i];
        }
    }
    if (lo === null || hi === null) return { gainCrossover: null, phaseMarginDeg: null };
    for (let i = 0; i < 60; i++) {
        const mid = Math.sqrt(lo * hi);
        if (openLoopResponse(p, mid).magnitudeDb >= 0) lo = mid;
        else hi = mid;
    }
    const gainCrossover = Math.sqrt(lo * hi);
    return { gainCrossover, phaseMarginDeg: 180 + openLoopResponse(p, gainCrossover).phaseDeg };
}

/** A simulated time long enough to show the response settle: about twelve closed-loop time constants, within 0.5 to 10 s. */
export function suggestedDuration(p: ServoParameters): number {
    const wc = bodeCharacteristics(p).gainCrossover ?? 10;
    return Math.min(10, Math.max(0.5, 12 / wc + 6 * p.timeConstant));
}
