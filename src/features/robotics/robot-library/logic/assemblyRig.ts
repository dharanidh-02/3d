/**
 * Robotics Model Library: the assembly rig. Assembly, disassembly and reconstruction move real
 * components in 3D, so the robot on screen is drawn from the assembly state itself:
 *
 *   - A unit is what one assembly step installs: its component and the sub-components that
 *     arrive fitted to it (a motor with its brake and encoder).
 *   - Every unit has a pose: a world translation and a rotation about its own centre, relative
 *     to where the component sits in the finished robot. An accepted (seated) unit has the
 *     identity pose; a unit on the tray or in the learner's hand has some other pose.
 *   - The rig wraps the top-level parts of each unit in two placement groups whose motions read
 *     per-unit channels. rigChannels turns the unit poses into those channels, so moving a part
 *     is a channel change: the scene structure is built once per robot and configuration.
 *
 * Nothing here draws a separate "assembled" model: with every pose at identity the rig draws
 * exactly the robot's own scene, and with any pose off identity it draws the part where it is.
 */

import * as THREE from 'three';
import type { SceneModel, ScenePart, Vec3 } from '../../product-teardowns/module/scene';
import { geometryFor } from '../../product-teardowns/module/geometry';
import type { AssemblyStep } from '../types';

export type Quat = [number, number, number, number];

export interface UnitPose {
    /** World translation from the seated position. */
    t: Vec3;
    /** Rotation about the unit's own centre, world axes (x, y, z, w). */
    q: Quat;
}

export const SEATED: UnitPose = { t: [0, 0, 0], q: [0, 0, 0, 1] };

export interface RigUnit {
    /** The step's component id. */
    id: string;
    nodeIds: string[];
    mountOn: string | null;
    /** Centre of the unit's parts in the finished robot (world, joints at home). */
    centre: Vec3;
    size: Vec3;
}

interface RigWrapper {
    id: string;
    unitId: string;
    /** Unit whose pose moves the wrapper's parent, or null. */
    parentUnitId: string | null;
    /** World matrix of the parent part's frame at home (identity for a root part). */
    parentFrame: THREE.Matrix4;
    /** The unit centre in the parent's frame. */
    pivotLocal: THREE.Vector3;
}

export interface AssemblyRig {
    scene: SceneModel;
    units: Map<string, RigUnit>;
    order: string[];
    nodeToUnit: Map<string, string>;
    wrappers: RigWrapper[];
    /** Size of the whole robot: sets snap radius, tray spacing and nudge steps. */
    span: number;
    bounds: { min: Vec3; max: Vec3 };
}

const D2R = Math.PI / 180;

/** World matrix of every part's inner frame (where its mesh and children sit), same order as the renderer. */
export function partFrames(scene: SceneModel, channels: Record<string, number>): (id: string) => THREE.Matrix4 {
    const byId = new Map(scene.parts.map((p) => [p.id, p]));
    const cache = new Map<string, THREE.Matrix4>();
    const at = (id: string): THREE.Matrix4 => {
        const hit = cache.get(id);
        if (hit) return hit;
        const p = byId.get(id)!;
        const r = p.rotation ?? [0, 0, 0];
        const s = p.scale ?? 1;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(...(p.position ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D2R, r[1] * D2R, r[2] * D2R)), new THREE.Vector3(s, s, s));
        for (const mo of p.motions ?? []) {
            const v = (channels[mo.channel] ?? 0) * (mo.scale ?? 1) + (mo.kind === 'rotate' ? (mo.offset ?? 0) : 0);
            const e: [number, number, number] = [mo.axis === 'x' ? v : 0, mo.axis === 'y' ? v : 0, mo.axis === 'z' ? v : 0];
            m.multiply(mo.kind === 'rotate' ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...e)) : new THREE.Matrix4().makeTranslation(...e));
        }
        const out = p.parentId && byId.has(p.parentId) ? at(p.parentId).clone().multiply(m) : m;
        cache.set(id, out);
        return out;
    };
    return at;
}

/** World box of one drawn part. */
export function partBox(p: ScenePart, frame: THREE.Matrix4): THREE.Box3 {
    const s = p.shape!;
    if (s.kind === 'rod') {
        const b = new THREE.Box3().setFromPoints([new THREE.Vector3(...s.from), new THREE.Vector3(...s.to)]).expandByScalar(s.radius);
        return b.applyMatrix4(frame);
    }
    const g = geometryFor(s);
    if (!g.boundingBox) g.computeBoundingBox();
    return g.boundingBox!.clone().applyMatrix4(frame);
}

const v3 = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];

/** Builds the rig for one scene and its assembly steps, with the joints at home (the channels given). */
export function buildAssemblyRig(scene: SceneModel, steps: AssemblyStep[], homeChannels: Record<string, number>): AssemblyRig {
    const frame = partFrames(scene, homeChannels);
    const units = new Map<string, RigUnit>();
    const nodeToUnit = new Map<string, string>();
    for (const s of steps) {
        const nodeIds = [s.componentId, ...(s.alsoInstalls ?? [])];
        for (const n of nodeIds) nodeToUnit.set(n, s.componentId);
        units.set(s.componentId, { id: s.componentId, nodeIds, mountOn: s.mountOn, centre: [0, 0, 0], size: [0, 0, 0] });
    }
    // Unit boxes and the whole-robot box.
    const all = new THREE.Box3();
    const boxes = new Map<string, THREE.Box3>();
    for (const p of scene.parts) {
        if (!p.shape) continue;
        const b = partBox(p, frame(p.id));
        if (p.nodeId !== null) all.union(b);
        const u = p.nodeId ? nodeToUnit.get(p.nodeId) : undefined;
        if (!u) continue;
        if (!boxes.has(u)) boxes.set(u, new THREE.Box3());
        boxes.get(u)!.union(b);
    }
    for (const [id, u] of units) {
        const b = boxes.get(id);
        if (!b || b.isEmpty()) continue;
        u.centre = v3(b.getCenter(new THREE.Vector3()));
        u.size = v3(b.getSize(new THREE.Vector3()));
    }

    // Which unit moves each part: the nearest unit part at or above it in the scene tree.
    const byId = new Map(scene.parts.map((p) => [p.id, p]));
    const unitOfPart = new Map<string, string | null>();
    const movedBy = (id: string | null): string | null => {
        if (!id) return null;
        if (unitOfPart.has(id)) return unitOfPart.get(id)!;
        const p = byId.get(id);
        const own = p?.nodeId ? nodeToUnit.get(p.nodeId) : undefined;
        const out = own ?? movedBy(p?.parentId ?? null);
        unitOfPart.set(id, out);
        return out;
    };

    const wrappers: RigWrapper[] = [];
    const parts: ScenePart[] = [];
    for (const p of scene.parts) {
        const own = p.nodeId ? nodeToUnit.get(p.nodeId) : undefined;
        const parentUnit = movedBy(p.parentId);
        if (!own || own === parentUnit) {
            parts.push(p);
            continue;
        }
        // The top of a unit inside its parent: wrap it in a pivot group and a back-offset group.
        const u = units.get(own)!;
        const parentFrame = p.parentId ? frame(p.parentId).clone() : new THREE.Matrix4();
        const pivotLocal = new THREE.Vector3(...u.centre).applyMatrix4(parentFrame.clone().invert());
        const outer = `asm-${p.id}`;
        const inner = `asm-${p.id}-in`;
        wrappers.push({ id: outer, unitId: own, parentUnitId: parentUnit, parentFrame, pivotLocal });
        const ch = (k: string) => `asm:${outer}:${k}`;
        parts.push(
            { id: outer, parentId: p.parentId, label: 'Assembly placement', nodeId: null, behaviour: 'fixed', role: 'Places the component where the learner put it.', position: v3(pivotLocal), motions: [{ kind: 'translate', axis: 'x', channel: ch('tx') }, { kind: 'translate', axis: 'y', channel: ch('ty') }, { kind: 'translate', axis: 'z', channel: ch('tz') }, { kind: 'rotate', axis: 'x', channel: ch('rx') }, { kind: 'rotate', axis: 'y', channel: ch('ry') }, { kind: 'rotate', axis: 'z', channel: ch('rz') }] },
            { id: inner, parentId: outer, label: 'Assembly placement', nodeId: null, behaviour: 'fixed', role: 'Places the component where the learner put it.', position: v3(pivotLocal.clone().negate()) },
            { ...p, parentId: inner },
        );
    }

    const min = all.isEmpty() ? new THREE.Vector3(-0.5, 0, -0.5) : all.min;
    const max = all.isEmpty() ? new THREE.Vector3(0.5, 1, 0.5) : all.max;
    const span = Math.max(0.2, max.clone().sub(min).length());
    return {
        scene: { ...scene, parts },
        units,
        order: steps.map((s) => s.componentId),
        nodeToUnit,
        wrappers,
        span,
        bounds: { min: v3(min), max: v3(max) },
    };
}

/** World displacement of a unit pose: rotate about the unit centre, then translate. */
export function poseMatrix(u: RigUnit, pose: UnitPose): THREE.Matrix4 {
    const c = new THREE.Vector3(...u.centre);
    const q = new THREE.Quaternion(...pose.q);
    return new THREE.Matrix4()
        .makeTranslation(c.x + pose.t[0], c.y + pose.t[1], c.z + pose.t[2])
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
        .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
}

/** Channels for the rig's placement groups from the unit poses (missing poses count as seated). */
export function rigChannels(rig: AssemblyRig, poses: Record<string, UnitPose>): Record<string, number> {
    const out: Record<string, number> = {};
    const D = new Map<string, THREE.Matrix4>();
    const disp = (id: string | null) => {
        if (!id) return new THREE.Matrix4();
        let m = D.get(id);
        if (!m) {
            m = poseMatrix(rig.units.get(id)!, poses[id] ?? SEATED);
            D.set(id, m);
        }
        return m;
    };
    const pos = new THREE.Vector3();
    const rot = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    for (const w of rig.wrappers) {
        // local = inv(Dparent * Mparent) * Dunit * Mparent
        const L = disp(w.parentUnitId).clone().multiply(w.parentFrame).invert().multiply(disp(w.unitId)).multiply(w.parentFrame);
        L.decompose(pos, rot, scl);
        const e = new THREE.Euler().setFromQuaternion(rot, 'XYZ');
        const t = pos.clone().sub(w.pivotLocal).add(w.pivotLocal.clone().applyQuaternion(rot));
        const ch = (k: string) => `asm:${w.id}:${k}`;
        out[ch('tx')] = t.x;
        out[ch('ty')] = t.y;
        out[ch('tz')] = t.z;
        out[ch('rx')] = e.x;
        out[ch('ry')] = e.y;
        out[ch('rz')] = e.z;
    }
    return out;
}

/* ---------------- Pose helpers ---------------- */

export function quarterTurn(q: Quat, axis: 'x' | 'y' | 'z', dir: 1 | -1): Quat {
    const a = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
    const r = new THREE.Quaternion().setFromAxisAngle(a, (dir * Math.PI) / 2).multiply(new THREE.Quaternion(...q)).normalize();
    // Snap tiny float noise so repeated turns return exactly to identity.
    const s = (v: number) => (Math.abs(v) < 1e-9 ? 0 : Math.round(v * 1e9) / 1e9);
    return [s(r.x), s(r.y), s(r.z), s(r.w)];
}

/** Angle in degrees between a pose's rotation and the seated rotation. */
export function rotationError(q: Quat): number {
    return (2 * Math.acos(Math.min(1, Math.abs(q[3]))) * 180) / Math.PI;
}

/** Axis and angle of a rotation, in words, for feedback. */
export function describeRotation(q: Quat): string {
    const deg = Math.round(rotationError(q));
    if (deg < 2) return 'in the required orientation';
    const s = Math.sqrt(Math.max(0, 1 - q[3] * q[3])) || 1;
    const ax = [q[0] / s, q[1] / s, q[2] / s].map(Math.abs);
    const i = ax.indexOf(Math.max(...ax));
    return `turned ${deg} degrees about the ${['X (left-right)', 'Y (vertical)', 'Z (front-back)'][i]} axis`;
}

/** The quarter turn about the axis that changes the unit's outline most, so a wrong start orientation is visible. */
export function startRotation(u: RigUnit): Quat {
    const [x, y, z] = u.size;
    const diff = [Math.abs(y - z), Math.abs(x - z), Math.abs(x - y)];
    const i = diff.indexOf(Math.max(...diff));
    return quarterTurn([0, 0, 0, 1], (['x', 'y', 'z'] as const)[i], 1);
}

/** Centre of a unit at a pose. */
export function unitCentreAt(u: RigUnit, pose: UnitPose): Vec3 {
    return [u.centre[0] + pose.t[0], u.centre[1] + pose.t[1], u.centre[2] + pose.t[2]];
}

/** Translation that puts the unit's centre at a world point. */
export function translationTo(u: RigUnit, point: Vec3): Vec3 {
    return [point[0] - u.centre[0], point[1] - u.centre[1], point[2] - u.centre[2]];
}

/** Directions on the floor seen from the robot's front view: to the viewer's right, and away from the viewer. */
export function viewAxes(frontAzimuthDeg: number): { right: Vec3; back: Vec3 } {
    const a = frontAzimuthDeg * D2R;
    return { right: [Math.cos(a), 0, -Math.sin(a)], back: [-Math.sin(a), 0, -Math.cos(a)] };
}

/** Extent of the robot along a floor direction: [min, max] of its box corners projected on it. */
function extent(rig: AssemblyRig, dir: Vec3): [number, number] {
    const { min, max } = rig.bounds;
    let lo = Infinity;
    let hi = -Infinity;
    for (const x of [min[0], max[0]]) for (const z of [min[2], max[2]]) {
        const d = x * dir[0] + z * dir[2];
        lo = Math.min(lo, d);
        hi = Math.max(hi, d);
    }
    return [lo, hi];
}

/** Width of a box along a floor direction. */
const widthAlong = (size: THREE.Vector3, dir: Vec3) => Math.abs(size.x * dir[0]) + Math.abs(size.z * dir[2]);

/** Where a loose part waits beside the robot during guided assembly: to the viewer's right, above the floor. */
export function stagingPose(rig: AssemblyRig, unitId: string, frontAzimuthDeg: number, rotate = true): UnitPose {
    const u = rig.units.get(unitId)!;
    const { right, back } = viewAxes(frontAzimuthDeg);
    const q: Quat = rotate ? startRotation(u) : [0, 0, 0, 1];
    const rs = new THREE.Vector3(...u.size).applyQuaternion(new THREE.Quaternion(...q));
    const along = extent(rig, right)[1] + 0.15 * rig.span + widthAlong(new THREE.Vector3(Math.abs(rs.x), Math.abs(rs.y), Math.abs(rs.z)), right) / 2;
    const [b0, b1] = extent(rig, back);
    const mid = (b0 + b1) / 2;
    const y = Math.max(Math.abs(rs.y) / 2 + 0.02, Math.min(u.centre[1], rig.bounds.max[1] * 0.5));
    return { t: translationTo(u, [right[0] * along + back[0] * mid, y, right[2] * along + back[2] * mid]), q };
}

/** Tray layout for independent work: every loose unit on the floor in rows to the viewer's right of the robot. */
export function trayPoses(rig: AssemblyRig, unitIds: string[], frontAzimuthDeg: number, rotate = true): Record<string, UnitPose> {
    const out: Record<string, UnitPose> = {};
    const { right, back } = viewAxes(frontAzimuthDeg);
    const gap = 0.04 * rig.span;
    const rowMax = 1.4 * rig.span;
    const u0 = extent(rig, right)[1] + 0.25 * rig.span;
    let u = u0;
    let v = extent(rig, back)[0];
    let rowDepth = 0;
    // Biggest first, so the rows stay tidy; the order says nothing about the assembly order.
    const sorted = [...unitIds].sort((a, b) => {
        const A = rig.units.get(a)!.size;
        const B = rig.units.get(b)!.size;
        return B[0] * B[2] - A[0] * A[2] || a.localeCompare(b);
    });
    for (const id of sorted) {
        const unit = rig.units.get(id)!;
        const q: Quat = rotate ? startRotation(unit) : [0, 0, 0, 1];
        const r = new THREE.Vector3(...unit.size).applyQuaternion(new THREE.Quaternion(...q));
        const rs = new THREE.Vector3(Math.abs(r.x), Math.abs(r.y), Math.abs(r.z));
        const w = widthAlong(rs, right);
        const d = widthAlong(rs, back);
        if (u > u0 && u + w - u0 > rowMax) {
            u = u0;
            v += rowDepth + gap;
            rowDepth = 0;
        }
        const cu = u + w / 2;
        const cv = v + d / 2;
        out[id] = { t: translationTo(unit, [right[0] * cu + back[0] * cv, rs.y / 2 + 0.005, right[2] * cu + back[2] * cv]), q };
        u += w + gap;
        rowDepth = Math.max(rowDepth, d);
    }
    return out;
}

export interface ViewFrame {
    target: Vec3;
    distance: number;
}

/** Camera target and distance that show the robot and every unit at the given poses. */
export function frameFor(rig: AssemblyRig, poses: Record<string, UnitPose>): ViewFrame {
    const box = new THREE.Box3(new THREE.Vector3(...rig.bounds.min), new THREE.Vector3(...rig.bounds.max));
    const robotDiag = box.getSize(new THREE.Vector3()).length() || 1;
    for (const [id, p] of Object.entries(poses)) {
        const u = rig.units.get(id);
        if (!u) continue;
        const c = new THREE.Vector3(...unitCentreAt(u, p));
        const r = Math.max(...u.size) / 2;
        box.expandByPoint(c.clone().addScalar(r)).expandByPoint(c.clone().subScalar(r));
    }
    const diag = box.getSize(new THREE.Vector3()).length();
    return { target: v3(box.getCenter(new THREE.Vector3())), distance: rig.scene.viewDistance * Math.max(1, diag / robotDiag) * 1.05 };
}
