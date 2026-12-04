/**
 * Teardown module: the simulation contract every product implements.
 *
 * A simulation is a deterministic state machine: the same actions and the same number of fixed
 * time steps always give the same state. Nothing is random. The screen calls step() with a
 * fixed tick, act() for every control, and draws only what channels(), readouts(), overlays()
 * and events report. Values shown to the learner come from the state, never from the screen.
 */

import type { Evidence } from './types';
import type { Overlay } from './scene';

/** Fixed simulation tick, in milliseconds. */
export const SIM_TICK_MS = 50;

export type ControlKind = 'button' | 'toggle' | 'slider' | 'choice';

export interface ControlView {
    id: string;
    label: string;
    kind: ControlKind;
    group: string;
    /** Why the control is unavailable now; null when it can be used. */
    disabledReason: string | null;
    /** Toggle: on or off. Slider: current value. Choice: chosen option id. */
    value?: boolean | number | string;
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    options?: { id: string; label: string }[];
    /** A button that stops or interrupts, drawn in the warning colour. */
    danger?: boolean;
    /** The value is an invented teaching number. */
    practice?: boolean;
}

export interface Readout {
    label: string;
    value: string;
    tone?: 'good' | 'warn' | 'bad' | 'muted';
    practice?: boolean;
}

export interface SimEvent {
    /** Simulated time in milliseconds. */
    t: number;
    text: string;
    tone?: 'good' | 'warn' | 'bad';
}

export interface FaultScenario {
    id: string;
    name: string;
    /** What the learner will observe. */
    symptoms: string;
    /** The scene part ids where the cause is. */
    causePartIds: string[];
    /** What to check, in order, to find it. */
    diagnosis: string[];
    /** How the fault is cleared. */
    remedy: string;
    evidence: Evidence;
    source?: string;
}

/** A setting the learner can vary in Optimise mode, and the outcome measured by the simulation. */
export interface OptimiseExperiment {
    id: string;
    title: string;
    question: string;
    controlId: string;
    /** Runs the simulation with the setting and returns what was measured. */
    run: (value: number) => { label: string; value: string }[];
    values: number[];
    unit: string;
}

export interface ProductSimulation<S = unknown> {
    id: string;
    title: string;
    /** What the simulation is and is not. Shown above the controls. */
    disclaimer: string;
    initial(): S;
    step(state: S, dtMs: number): S;
    act(state: S, controlId: string, value?: boolean | number | string): S;
    /** Applies a supported configuration to the simulation, or explains why it was refused. */
    configure?(state: S, configuration: Record<string, string>): { state: S; accepted: boolean; message: string };
    controls(state: S): ControlView[];
    readouts(state: S): Readout[];
    channels(state: S): Record<string, number>;
    overlays?(state: S): Overlay[];
    events(state: S): SimEvent[];
    /** The live state of each scene part in words, for the information card. */
    partStatus(state: S): Record<string, string>;
    faults: FaultScenario[];
    injectFault(state: S, faultId: string | null): S;
    activeFault(state: S): string | null;
    optimise?: OptimiseExperiment[];
    /** Chain of cause and effect the simulation implements, in words. */
    relationships: string[];
}

/** Runs a simulation for a duration in fixed ticks. Deterministic. */
export function runFor<S>(sim: ProductSimulation<S>, state: S, ms: number): S {
    let s = state;
    for (let t = 0; t < ms; t += SIM_TICK_MS) s = sim.step(s, SIM_TICK_MS);
    return s;
}

/** Applies a list of actions in order. */
export function actAll<S>(sim: ProductSimulation<S>, state: S, actions: [string, (boolean | number | string)?][]): S {
    return actions.reduce((s, [id, v]) => sim.act(s, id, v), state);
}

/** Keeps an event log short: newest last. */
export function pushEvent(events: SimEvent[], t: number, text: string, tone?: SimEvent['tone'], limit = 40): SimEvent[] {
    const next = [...events, { t, text, tone }];
    return next.length > limit ? next.slice(next.length - limit) : next;
}

/** First-order approach of value to target with time constant tau (ms). Exact for a fixed step. */
export function approach(value: number, target: number, dtMs: number, tauMs: number): number {
    if (tauMs <= 0) return target;
    const next = target + (value - target) * Math.exp(-dtMs / tauMs);
    return Math.abs(next - target) < 1e-6 ? target : next;
}

/** Moves value towards target by at most maxStep. */
export function rateLimit(value: number, target: number, maxStep: number): number {
    const d = target - value;
    return Math.abs(d) <= maxStep ? target : value + Math.sign(d) * maxStep;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
