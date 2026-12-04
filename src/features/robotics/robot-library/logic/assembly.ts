/**
 * Robotics Model Library: assembly practice. Guided assembly walks the steps in order and checks
 * placement, orientation and connections; independent assembly lets the learner choose the order
 * and checks that the part it attaches to is already in place. Both end with a completion test.
 */

import type { AssemblyConnection, AssemblyStep, ComponentDef } from '../types';

/** Deterministic shuffle so options stay put between renders. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        const j = Math.abs(h) % (i + 1);
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

export interface MountChoice {
    mountOn: string | null;
    point: string;
}

/** The correct mount and two others drawn from the rest of the robot's steps. */
export function placementOptions(steps: AssemblyStep[], index: number): MountChoice[] {
    const s = steps[index];
    const correct: MountChoice = { mountOn: s.mountOn, point: s.mountPoint };
    const others = seededShuffle(
        steps.filter((x, i) => i !== index && x.mountPoint !== s.mountPoint).map((x) => ({ mountOn: x.mountOn, point: x.mountPoint })),
        s.componentId,
    );
    const seen = new Set([s.mountPoint]);
    const pick: MountChoice[] = [];
    for (const o of others) {
        if (seen.has(o.point)) continue;
        seen.add(o.point);
        pick.push(o);
        if (pick.length === 2) break;
    }
    return seededShuffle([correct, ...pick], `${s.componentId}-p`);
}

export function orientationOptions(step: AssemblyStep): string[] {
    return seededShuffle(step.orientation.options, `${step.componentId}-o`);
}

export function connectionOptions(step: AssemblyStep): AssemblyConnection[] {
    return seededShuffle([...step.connections, ...step.wrongConnections], `${step.componentId}-c`);
}

export function checkPlacement(step: AssemblyStep, choice: MountChoice): boolean {
    return choice.point === step.mountPoint;
}

export function checkOrientation(step: AssemblyStep, choice: string): boolean {
    return choice === step.orientation.correct;
}

/** Missing required connections and wrongly chosen ones. */
export function checkConnections(step: AssemblyStep, chosen: string[]): { ok: boolean; missing: AssemblyConnection[]; wrong: AssemblyConnection[] } {
    const set = new Set(chosen);
    const missing = step.connections.filter((c) => !set.has(c.id));
    const wrong = step.wrongConnections.filter((c) => set.has(c.id));
    return { ok: missing.length === 0 && wrong.length === 0, missing, wrong };
}

/** Components installed by the first n steps (with their sub-components), plus fixtures. */
export function installedAfter(steps: AssemblyStep[], n: number, fixtures: string[]): Set<string> {
    const out = new Set(fixtures);
    for (const s of steps.slice(0, n)) {
        out.add(s.componentId);
        for (const a of s.alsoInstalls ?? []) out.add(a);
    }
    return out;
}

/** Component ids hidden in the 3D view: everything not installed yet, except assemblies. */
export function hiddenForAssembly(components: ComponentDef[], installed: Set<string>): string[] {
    return components.filter((c) => c.category !== 'assembly' && !installed.has(c.id)).map((c) => c.id);
}

/** Independent mode: can this step be done now? */
export function canInstall(step: AssemblyStep, installed: Set<string>): { ok: boolean; reason?: string } {
    if (installed.has(step.componentId)) return { ok: false, reason: 'Already installed.' };
    if (step.mountOn && !installed.has(step.mountOn)) return { ok: false, reason: 'The part it attaches to is not installed yet.' };
    return { ok: true };
}

/** Independent mode hint: a step that can be done next. */
export function nextPossible(steps: AssemblyStep[], installed: Set<string>): AssemblyStep | undefined {
    return steps.find((s) => canInstall(s, installed).ok);
}

export interface AssemblyScore {
    steps: number;
    mistakes: number;
    hints: number;
    /** 0-100: every mistake costs 4, every hint 2. Practice score, not an assessment. */
    score: number;
}

export function scoreAssembly(steps: number, mistakes: number, hints: number): AssemblyScore {
    return { steps, mistakes, hints, score: Math.max(0, Math.min(100, 100 - mistakes * 4 - hints * 2)) };
}
