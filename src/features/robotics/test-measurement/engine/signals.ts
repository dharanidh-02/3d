/**
 * Task 13 Test & Measurement Lab: signal recording and waveforms. Pure functions.
 *
 * A recorder stores, for every signal, the timestamped points at which its value changed.
 * Traces, the signal monitor, the event list and the oscilloscope all read from it, so what
 * is drawn is what the simulation did. The same structure is meant to be reused by the
 * Monitoring & Data Lab.
 */

export type SignalType = 'digital' | 'analog';

export interface SignalSample {
    id: string;
    name: string;
    group: string;
    type: SignalType;
    /** Digital: 0 or 1. Analog: the value in `unit`. */
    value: number;
    unit: string;
    /** Plain-language state for a digital signal. */
    labels?: [string, string];
}

export interface SignalPoint {
    /** Simulated time in milliseconds. */
    t: number;
    v: number;
}

export interface SignalTransition {
    id: string;
    name: string;
    t: number;
    from: number;
    to: number;
}

export interface Recorder {
    /** Change points per signal id, oldest first. */
    history: Record<string, SignalPoint[]>;
    meta: Record<string, Omit<SignalSample, 'value'>>;
    transitions: SignalTransition[];
    transitionCount: number;
}

const HISTORY_LIMIT = 400;
const TRANSITION_LIMIT = 300;
/** An analog signal is stored again when it has moved by this much. */
const ANALOG_STEP = 0.02;

export const createRecorder = (): Recorder => ({ history: {}, meta: {}, transitions: [], transitionCount: 0 });

/** Stores the samples taken at simulated time t. Only changes are stored. */
export function record(recorder: Recorder, t: number, samples: SignalSample[]): Recorder {
    let history = recorder.history;
    let meta = recorder.meta;
    let transitions = recorder.transitions;
    let transitionCount = recorder.transitionCount;
    for (const s of samples) {
        const points = history[s.id];
        const last = points?.[points.length - 1];
        if (last && (s.type === 'digital' ? last.v === s.value : Math.abs(last.v - s.value) < ANALOG_STEP)) continue;
        if (history === recorder.history) {
            history = { ...history };
            meta = { ...meta };
        }
        history[s.id] = [...(points ?? []), { t, v: s.value }].slice(-HISTORY_LIMIT);
        if (!meta[s.id]) meta[s.id] = { id: s.id, name: s.name, group: s.group, type: s.type, unit: s.unit, labels: s.labels };
        // The first sample of a signal is its starting value, not a transition.
        if (last && s.type === 'digital') {
            if (transitions === recorder.transitions) transitions = [...transitions];
            transitions.push({ id: s.id, name: s.name, t, from: last.v, to: s.value });
            transitionCount++;
        }
    }
    if (history === recorder.history) return recorder;
    return { history, meta, transitions: transitions.slice(-TRANSITION_LIMIT), transitionCount };
}

export interface SignalView {
    id: string;
    name: string;
    group: string;
    type: SignalType;
    unit: string;
    current: number;
    previous: number | null;
    /** Time of the last change, or null when the signal has not changed since recording began. */
    lastChangeMs: number | null;
    changes: number;
    text: string;
}

export function formatSignal(meta: { type: SignalType; unit: string; labels?: [string, string] }, value: number): string {
    if (meta.type === 'digital') return meta.labels ? meta.labels[value ? 1 : 0] : value ? 'HIGH' : 'LOW';
    return `${value.toFixed(2)}${meta.unit ? ` ${meta.unit}` : ''}`;
}

export function getSignalViews(recorder: Recorder): SignalView[] {
    return Object.values(recorder.meta).map((m) => {
        const points = recorder.history[m.id];
        const last = points[points.length - 1];
        const before = points.length > 1 ? points[points.length - 2] : null;
        return { id: m.id, name: m.name, group: m.group, type: m.type, unit: m.unit, current: last.v, previous: before ? before.v : null, lastChangeMs: before ? last.t : null, changes: points.length - 1, text: formatSignal(m, last.v) };
    });
}

/** The value a signal had at time t (the last change at or before t). */
export function valueAt(points: SignalPoint[], t: number): number | null {
    let value: number | null = null;
    for (const p of points) {
        if (p.t > t) break;
        value = p.v;
    }
    return value;
}

/** The part of a signal's history inside [fromMs, toMs], as steps: the first point carries the value at fromMs. */
export function traceWindow(recorder: Recorder, id: string, fromMs: number, toMs: number): SignalPoint[] {
    const points = recorder.history[id] ?? [];
    const start = valueAt(points, fromMs);
    const inside = points.filter((p) => p.t > fromMs && p.t <= toMs);
    return start === null ? inside : [{ t: fromMs, v: start }, ...inside];
}

/** Transitions of one signal at or after a time. */
export const transitionsSince = (recorder: Recorder, id: string, sinceMs: number): SignalTransition[] => recorder.transitions.filter((t) => t.id === id && t.t >= sinceMs);

/* ---------------- Oscilloscope ---------------- */

/** A signal the oscilloscope can show: a voltage as a function of simulated time. */
export interface WaveformSource {
    id: string;
    name: string;
    /** Voltage at simulated time t (milliseconds). */
    voltageAt: (t: number) => number;
}

export interface ScopeSettings {
    /** Milliseconds per horizontal division; the screen has 10 divisions. */
    timePerDivisionMs: number;
    /** Rising-edge trigger level in volts. */
    triggerLevel: number;
}

export const SCOPE_DIVISIONS = 10;
export const SCOPE_SAMPLES = 400;
export const TIME_BASES = [20, 50, 100, 200, 500];

export interface ScopeCapture {
    /** Sample times relative to the left edge of the screen, in milliseconds. */
    samples: { t: number; v: number }[];
    triggered: boolean;
    /** Simulated time of the left edge of the screen. */
    startMs: number;
    /** Hz, from the rising edges on the screen. null when fewer than two edges are visible. */
    frequency: number | null;
    periodMs: number | null;
    min: number;
    max: number;
    /** Share of the time the signal is above the trigger level, in percent. */
    dutyPercent: number | null;
}

/**
 * Captures one screen of a waveform ending at time `nowMs`. With a rising edge through the
 * trigger level inside the capture window, the screen starts one division before the latest
 * edge that still leaves a full screen; otherwise it free-runs.
 */
export function captureWaveform(source: WaveformSource, nowMs: number, settings: ScopeSettings): ScopeCapture {
    const span = settings.timePerDivisionMs * SCOPE_DIVISIONS;
    const dt = span / SCOPE_SAMPLES;
    const above = (t: number) => source.voltageAt(t) >= settings.triggerLevel;
    // Look for the latest rising edge that leaves nine divisions after it.
    let triggerAt: number | null = null;
    const latest = nowMs - span * 0.9;
    for (let t = latest; t > latest - span * 2; t -= dt) {
        if (above(t) && !above(t - dt)) {
            triggerAt = t;
            break;
        }
    }
    const startMs = triggerAt === null ? nowMs - span : triggerAt - settings.timePerDivisionMs;
    const samples = Array.from({ length: SCOPE_SAMPLES + 1 }, (_, i) => ({ t: i * dt, v: source.voltageAt(startMs + i * dt) }));
    const edges: number[] = [];
    let high = 0;
    for (let i = 1; i < samples.length; i++) {
        if (samples[i].v >= settings.triggerLevel) high++;
        if (samples[i].v >= settings.triggerLevel && samples[i - 1].v < settings.triggerLevel) edges.push(samples[i].t);
    }
    const periodMs = edges.length >= 2 ? (edges[edges.length - 1] - edges[0]) / (edges.length - 1) : null;
    const values = samples.map((s) => s.v);
    return { samples, triggered: triggerAt !== null, startMs, frequency: periodMs ? Math.round((1000 / periodMs) * 100) / 100 : null, periodMs: periodMs ? Math.round(periodMs * 10) / 10 : null, min: Math.min(...values), max: Math.max(...values), dutyPercent: periodMs ? Math.round((high / (samples.length - 1)) * 100) : null };
}
