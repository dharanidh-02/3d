/**
 * Teardown module: a practice programme for Program mode, run through the simulation's controls.
 *
 * A programme is an ordered list of steps; each step is a list of control actions. Running a step
 * goes through the same controls the learner sees, so a step is refused for the same reason the
 * control panel would refuse it (power off, drive not enabled, guard open). Nothing here bypasses
 * an interlock. A toggle or choice already at the requested value is left as it is.
 */

import type { ProductSimulation } from './simulation';

export type ProgrammeAction = [controlId: string, value?: boolean | number | string];

export interface ProgrammeStep {
    id: string;
    label: string;
    detail: string;
    actions: ProgrammeAction[];
}

export interface Programme {
    title: string;
    /** What kind of programme this is, in plain words. */
    style: string;
    steps: ProgrammeStep[];
}

export interface ProgrammeRefusal {
    controlId: string;
    label: string;
    reason: string;
}

export interface ProgrammeResult<S> {
    state: S;
    applied: number;
    refused: ProgrammeRefusal | null;
}

/** Applies actions in order through the controls; stops at the first one the simulation refuses. */
export function runProgrammeActions<S>(sim: ProductSimulation<S>, state: S, actions: ProgrammeAction[]): ProgrammeResult<S> {
    let s = state;
    let applied = 0;
    for (const [id, value] of actions) {
        const control = sim.controls(s).find((c) => c.id === id);
        if (!control) return { state: s, applied, refused: { controlId: id, label: id, reason: 'This simulation has no such control.' } };
        const settable = control.kind === 'toggle' || control.kind === 'choice' || control.kind === 'slider';
        if (settable && value !== undefined && control.value === value) continue;
        if (control.disabledReason) return { state: s, applied, refused: { controlId: id, label: control.label, reason: control.disabledReason } };
        s = sim.act(s, id, value);
        applied += 1;
    }
    return { state: s, applied, refused: null };
}

/** Every control id a programme uses, for checking it against a simulation. */
export function programmeControlIds(programme: Programme): string[] {
    return [...new Set(programme.steps.flatMap((step) => step.actions.map(([id]) => id)))];
}
