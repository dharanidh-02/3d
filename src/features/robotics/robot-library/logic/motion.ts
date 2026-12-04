/**
 * Robotics Model Library: motion. Joint limits, pose interpolation, sequence playback and the
 * automatic joint test used after assembly and repair. Pure functions: the UI owns the clock.
 */

import type { JointDef, MotionSequence, Pose, RobotModelDef } from '../types';

export function clampJoint(j: JointDef, v: number): number {
    return Math.min(j.max, Math.max(j.min, v));
}

/** Fraction of the range used, and whether the value sits within 5 % of a limit. */
export function limitStatus(j: JointDef, v: number): { fraction: number; nearLimit: boolean; atLimit: boolean } {
    const span = j.max - j.min || 1;
    const fraction = (v - j.min) / span;
    return { fraction, nearLimit: fraction < 0.05 || fraction > 0.95, atLimit: v <= j.min || v >= j.max };
}

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function interpolate(model: RobotModelDef, a: Pose, b: Pose, t: number): { joints: Record<string, number>; tool: number } {
    const e = ease(t);
    const joints: Record<string, number> = {};
    for (const j of model.joints) {
        const va = a.joints[j.id] ?? j.home;
        const vb = b.joints[j.id] ?? va;
        joints[j.id] = clampJoint(j, va + (vb - va) * e);
    }
    const ta = a.tool ?? 0;
    const tb = b.tool ?? ta;
    // The tool switches in the first third of a move, like a valve or gripper does.
    const tool = ta + (tb - ta) * ease(Math.min(1, t * 3));
    return { joints, tool };
}

/** Each pose keeps the joints its predecessor set when it leaves them out. */
export function resolvePoses(model: RobotModelDef, seq: MotionSequence): Pose[] {
    const out: Pose[] = [];
    let prev: Pose = { label: 'Home', joints: Object.fromEntries(model.joints.map((j) => [j.id, j.home])), tool: 0 };
    for (const p of seq.poses) {
        const next: Pose = { label: p.label, joints: { ...prev.joints, ...p.joints }, tool: p.tool ?? prev.tool };
        out.push(next);
        prev = next;
    }
    return out;
}

export function sequenceDuration(model: RobotModelDef, seq: MotionSequence): number {
    return Math.max(0, seq.poses.length - 1) * model.sim.moveSeconds;
}

/** Pose at time t (seconds) in a sequence; segment is the index of the move under way. */
export function poseAt(model: RobotModelDef, seq: MotionSequence, t: number): { joints: Record<string, number>; tool: number; segment: number; label: string; done: boolean } {
    const poses = resolvePoses(model, seq);
    if (poses.length === 0) return { joints: {}, tool: 0, segment: 0, label: '', done: true };
    const T = model.sim.moveSeconds;
    const total = sequenceDuration(model, seq);
    if (t >= total || poses.length === 1) {
        const last = poses[poses.length - 1];
        return { joints: last.joints, tool: last.tool ?? 0, segment: poses.length - 1, label: last.label, done: true };
    }
    const seg = Math.min(poses.length - 2, Math.floor(t / T));
    const r = interpolate(model, poses[seg], poses[seg + 1], (t - seg * T) / T);
    return { ...r, segment: seg + 1, label: poses[seg + 1].label, done: false };
}

/** Joint test: each joint in turn to 80 % of each limit and back home. */
export function jointTestSequence(model: RobotModelDef, jointIds?: string[]): MotionSequence {
    const home = Object.fromEntries(model.joints.map((j) => [j.id, j.home]));
    const poses: Pose[] = [{ label: 'Home', joints: { ...home }, tool: 0 }];
    for (const j of model.joints) {
        if (jointIds && !jointIds.includes(j.id)) continue;
        const lo = j.home + (j.min - j.home) * 0.8;
        const hi = j.home + (j.max - j.home) * 0.8;
        // Vehicle travel only needs a short move each way.
        const short = j.type === 'prismatic' && j.componentIds.length === 0;
        poses.push({ label: `${j.name}: towards minimum`, joints: { ...home, [j.id]: short ? j.home - 200 : lo }, tool: 0 });
        poses.push({ label: `${j.name}: towards maximum`, joints: { ...home, [j.id]: short ? j.home + 200 : hi }, tool: 0 });
        poses.push({ label: `${j.name}: home`, joints: { ...home }, tool: 0 });
    }
    if (model.toolAction && !jointIds) {
        poses.push({ label: model.toolAction.on, joints: { ...home }, tool: 1 });
        poses.push({ label: model.toolAction.off, joints: { ...home }, tool: 0 });
    }
    return { id: 'joint-test', name: 'Joint test', description: 'Moves every joint towards both limits and back, then cycles the tool.', poses };
}

/** Problems with a sequence: unknown joints and values outside the limits. */
export function validateSequence(model: RobotModelDef, seq: MotionSequence): string[] {
    const issues: string[] = [];
    for (const p of seq.poses) {
        for (const [id, v] of Object.entries(p.joints)) {
            const j = model.joints.find((x) => x.id === id);
            if (!j) issues.push(`${p.label}: unknown joint ${id}`);
            else if (v < j.min || v > j.max) issues.push(`${p.label}: ${j.name} ${v} is outside ${j.min} to ${j.max}`);
        }
    }
    return issues;
}

/** Display a joint value with its unit. */
export function formatJoint(j: JointDef, v: number): string {
    return j.type === 'prismatic' ? `${Math.round(v)} mm` : `${Math.round(v)}°`;
}
