/**
 * Robotics Model Library: the assembly engine. Component metadata (attachment points, joints,
 * interfaces, compatibility) is derived from each robot's own records: its components, joints and
 * assembly steps. Placement is checked from where the learner actually put the part in 3D: which
 * attachment point it is at, how it is turned, whether what carries it is installed, and which
 * mechanical, electrical and signal connections were made.
 */

import type { Vec3 } from '../../product-teardowns/module/scene';
import type { AssemblyConnection, AssemblyStep, ComponentDef, ConnectionKind, JointDef, RobotModelDef } from '../types';
import { rotationError, describeRotation, unitCentreAt, type AssemblyRig, type UnitPose } from './assemblyRig';

/* ---------------- Component metadata ---------------- */

export interface AttachmentPoint {
    id: string;
    /** Component that carries the point; null for the floor or stand. */
    on: string | null;
    label: string;
    /** The only component this point accepts. */
    accepts: string;
}

export interface ComponentMeta {
    id: string;
    name: string;
    type: ComponentDef['category'];
    /** Product-tree parent and children. */
    parent: string | null;
    children: string[];
    /** Where this component attaches (from its assembly step). */
    attachesTo: AttachmentPoint | null;
    /** Points on this component where others attach. */
    attachmentPoints: AttachmentPoint[];
    /** Unit it is installed with (a brake installed with its motor). */
    installedWith: string | null;
    joints: { id: string; name: string; type: JointDef['type']; dof: number }[];
    mechanical: string[];
    electrical: string[];
    signal: string[];
    other: string[];
    allowedConnectionKinds: ConnectionKind[];
    /** Compatibility rules in words. */
    compatibility: string[];
}

const SIGNAL: ConnectionKind[] = ['feedback', 'data'];

/** Metadata for every component of a robot in a configuration. */
export function componentMeta(model: RobotModelDef, components: ComponentDef[], steps: AssemblyStep[]): Map<string, ComponentMeta> {
    const byId = new Map(components.map((c) => [c.id, c]));
    const name = (id: string | null) => (id ? (byId.get(id)?.name ?? id) : 'the floor or assembly stand');
    const stepOf = new Map<string, AssemblyStep>();
    const withUnit = new Map<string, string>();
    for (const s of steps) {
        stepOf.set(s.componentId, s);
        for (const a of s.alsoInstalls ?? []) {
            stepOf.set(a, s);
            withUnit.set(a, s.componentId);
        }
    }
    const out = new Map<string, ComponentMeta>();
    for (const c of components) {
        const s = stepOf.get(c.id);
        const own = s && s.componentId === c.id ? s : undefined;
        const conns = own?.connections ?? [];
        const pick = (k: ConnectionKind[]) => conns.filter((x) => k.includes(x.kind)).map((x) => x.label);
        const point = (st: AssemblyStep): AttachmentPoint => ({ id: `ap-${st.componentId}`, on: st.mountOn, label: st.mountPoint, accepts: st.componentId });
        const joints = model.joints.filter((j) => j.componentIds.includes(c.id)).map((j) => ({ id: j.id, name: j.name, type: j.type, dof: 1 }));
        const carried = steps.filter((x) => x.mountOn === c.id);
        const compat: string[] = [];
        if (own) {
            compat.push(`Attaches only at "${own.mountPoint}" on ${name(own.mountOn)}.`);
            compat.push(`Required orientation: ${own.orientation.correct}.`);
            if (own.mountOn) compat.push(`Needs ${name(own.mountOn)} installed first.`);
            if (own.wrongConnections.length) compat.push(`Not connected here: ${own.wrongConnections.map((w) => w.label.toLowerCase()).join('; ')}.`);
        } else if (s) {
            compat.push(`Arrives fitted to ${name(s.componentId)} and is installed with it.`);
        }
        out.set(c.id, {
            id: c.id,
            name: c.name,
            type: c.category,
            parent: c.parentId,
            children: components.filter((k) => k.parentId === c.id).map((k) => k.id),
            attachesTo: own ? point(own) : null,
            attachmentPoints: carried.map(point),
            installedWith: withUnit.get(c.id) ?? null,
            joints,
            mechanical: pick(['mechanical']),
            electrical: pick(['electrical']),
            signal: pick(SIGNAL),
            other: pick(['pneumatic']),
            allowedConnectionKinds: [...new Set(conns.map((x) => x.kind))],
            compatibility: compat,
        });
    }
    return out;
}

/* ---------------- Placement check ---------------- */

export type DropResult =
    | { kind: 'seated' }
    | { kind: 'not-at-point' }
    | { kind: 'missing-required'; requiredId: string }
    | { kind: 'wrong-point'; otherUnitId: string }
    | { kind: 'incompatible'; otherUnitId: string }
    | { kind: 'wrong-orientation'; degrees: number; description: string };

/** Distance within which a part counts as being at an attachment point. */
export function snapRadius(rig: AssemblyRig): number {
    return Math.max(0.03, 0.07 * rig.span);
}

/**
 * Distance between two points. With a viewing direction, only the offset across the view counts:
 * a part dragged in the view cannot be placed in depth, so it is judged by where it appears.
 */
export function viewDistance(a: Vec3, b: Vec3, view?: Vec3): number {
    const d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    if (!view) return Math.hypot(d[0], d[1], d[2]);
    const n = Math.hypot(view[0], view[1], view[2]) || 1;
    const k = (d[0] * view[0] + d[1] * view[1] + d[2] * view[2]) / (n * n);
    return Math.hypot(d[0] - k * view[0], d[1] - k * view[1], d[2] - k * view[2]);
}

/**
 * Checks a unit dropped at a pose. "open" lists the units whose attachment points are still free
 * (normally every unit not yet installed, including this one). The nearest free point within the
 * snap radius decides: this unit's own point (then the orientation must match), another point on
 * the same carrier (wrong point), or another component's point (incompatible).
 */
export function checkDrop(rig: AssemblyRig, steps: AssemblyStep[], components: ComponentDef[], unitId: string, pose: UnitPose, installed: Set<string>, open: string[], view?: Vec3): DropResult {
    const step = steps.find((s) => s.componentId === unitId)!;
    const u = rig.units.get(unitId)!;
    const here = unitCentreAt(u, pose);
    let best: string | null = null;
    let bestD = Infinity;
    for (const id of open) {
        const d = viewDistance(here, rig.units.get(id)!.centre, view);
        if (d < bestD) {
            bestD = d;
            best = id;
        }
    }
    if (!best || bestD > snapRadius(rig)) return { kind: 'not-at-point' };
    if (best !== unitId) {
        const other = steps.find((s) => s.componentId === best)!;
        // Same carrier and the same kind of part: the right place, the wrong point on it.
        const cat = (id: string) => components.find((c) => c.id === id)?.category;
        if (other.mountOn === step.mountOn || cat(best) === cat(unitId)) return { kind: 'wrong-point', otherUnitId: best };
        return { kind: 'incompatible', otherUnitId: best };
    }
    if (step.mountOn && !installed.has(step.mountOn)) return { kind: 'missing-required', requiredId: step.mountOn };
    const err = rotationError(pose.q);
    if (err > 3) return { kind: 'wrong-orientation', degrees: Math.round(err), description: describeRotation(pose.q) };
    return { kind: 'seated' };
}

/** Feedback for a drop, in the engine's message categories. */
export function dropMessage(r: DropResult, step: AssemblyStep, name: (id: string | null) => string): { tone: 'good' | 'bad' | 'info'; title: string; text: string } {
    switch (r.kind) {
        case 'seated':
            return { tone: 'good', title: 'Correct attachment point and orientation', text: `${name(step.componentId)} is seated at ${step.mountPoint} on ${name(step.mountOn)}. Now make its connections.` };
        case 'not-at-point':
            return { tone: 'info', title: 'Not at an attachment point yet', text: 'Move the part until it sits on an attachment point of the robot, then release it.' };
        case 'missing-required':
            return { tone: 'bad', title: 'Missing required component', text: `${name(step.componentId)} attaches to ${name(r.requiredId)}, which is not installed. Install ${name(r.requiredId)} first.` };
        case 'wrong-point':
            return { tone: 'bad', title: 'Incorrect attachment point', text: `That point is where ${name(r.otherUnitId)} goes. ${name(step.componentId)} attaches at ${step.mountPoint}.` };
        case 'incompatible':
            return { tone: 'bad', title: 'Incompatible component', text: `That attachment point takes ${name(r.otherUnitId)}. The interfaces of ${name(step.componentId)} do not match it.` };
        case 'wrong-orientation':
            return { tone: 'bad', title: 'Incorrect orientation', text: `The part is ${r.description} from the orientation it needs. It must be ${step.orientation.correct.toLowerCase()}.` };
    }
}

/* ---------------- Connections ---------------- */

export interface ConnectionCheck {
    ok: boolean;
    messages: { tone: 'good' | 'bad'; title: string; text: string }[];
}

const KIND_TITLE: Record<ConnectionKind, string> = {
    mechanical: 'Missing mechanical connection',
    electrical: 'Missing electrical connection',
    feedback: 'Missing signal connection',
    data: 'Missing signal connection',
    pneumatic: 'Missing pneumatic connection',
};

/** Checks the chosen connections of a step, one message per missing kind and one for wrong ones. */
export function checkStepConnections(step: AssemblyStep, chosen: string[]): ConnectionCheck {
    const set = new Set(chosen);
    const missing = step.connections.filter((c) => !set.has(c.id));
    const wrong = step.wrongConnections.filter((c) => set.has(c.id));
    const messages: ConnectionCheck['messages'] = [];
    const byTitle = new Map<string, AssemblyConnection[]>();
    for (const m of missing) {
        const t = KIND_TITLE[m.kind];
        if (!byTitle.has(t)) byTitle.set(t, []);
        byTitle.get(t)!.push(m);
    }
    for (const [title, list] of byTitle) messages.push({ tone: 'bad', title, text: list.map((x) => x.label).join('; ') + '.' });
    if (wrong.length) messages.push({ tone: 'bad', title: 'Incorrect connection', text: `Not made in this step: ${wrong.map((x) => x.label.toLowerCase()).join('; ')}.` });
    if (!missing.length && !wrong.length) messages.push({ tone: 'good', title: 'Correct connection', text: step.connections.map((c) => c.label).join('; ') + '.' });
    return { ok: !missing.length && !wrong.length, messages };
}

/** Connection kinds of a step in display order, for grouping the choices. */
export const CONNECTION_GROUPS: { title: string; kinds: ConnectionKind[] }[] = [
    { title: 'Mechanical', kinds: ['mechanical'] },
    { title: 'Electrical', kinds: ['electrical'] },
    { title: 'Signal', kinds: ['feedback', 'data'] },
    { title: 'Pneumatic', kinds: ['pneumatic'] },
];

/* ---------------- Completion ---------------- */

/** Steps not yet installed: the "missing required component" list of a completion check. */
export function missingUnits(steps: AssemblyStep[], installed: Set<string>): AssemblyStep[] {
    return steps.filter((s) => !installed.has(s.componentId));
}

/** How a pose is turned, in words ("in the required orientation" or "turned 90 degrees about ..."). */
export function describeRotationOf(pose: UnitPose): string {
    return describeRotation(pose.q);
}
