/**
 * Industry Map 3D factory: composition of the Product Teardowns models into one factory scene.
 *
 * The factory does not redraw the robot arm, cobot, AMR, safety scanner, PLC cell or servo motor.
 * It embeds the same scene parts the Product Teardowns tab uses, under a mount that places the
 * product on the factory floor. Every embedded part, channel and hierarchy node gets a prefix,
 * so two products can never collide and a part's motion still reads its own product's
 * simulation. Overlays (scanner fields, LiDAR rays) are moved by the same mount transform.
 *
 * The matrix helpers evaluate where a part is in the world for given channel values. The scene
 * uses them to place equipment from the kinematics (for example the conveyor exit under the
 * robot gripper at its pick pose) instead of by eye, and the tests use them to check it.
 */

import type { MaterialSpec, Overlay, SceneModel, ScenePart, Vec3 } from '../../product-teardowns/module/scene';

/* ---------------- Prefixing ---------------- */

/** Channel name of an embedded product channel. */
export const ch = (prefix: string, channel: string) => `${prefix}.${channel}`;
/** Part id of an embedded product part. */
export const pid = (prefix: string, partId: string) => `${prefix}/${partId}`;
/** Factory hierarchy node id of an embedded product hierarchy node. */
export const nid = (prefix: string, nodeId: string) => `${prefix}:${nodeId}`;

export interface Mount {
    position: Vec3;
    /** Turn about the vertical axis, degrees. */
    yawDeg?: number;
    scale?: number;
}

export interface EmbedOptions {
    prefix: string;
    /** Factory part that carries the embedded product. */
    mountPartId: string;
    /** Factory node given to product parts that are practice equipment (nodeId null in the product). */
    practiceNodeId: string;
    /** Product parts left out of the factory (with everything they carry). */
    dropPartIds?: string[];
    /** Keep the product's own name labels. Default false: the factory labels its equipment instead. */
    keepLabels?: boolean;
}

/** The product's parts, prefixed and re-rooted under the mount. */
export function embedParts(model: SceneModel, o: EmbedOptions): ScenePart[] {
    const drop = new Set(o.dropPartIds ?? []);
    let grew = true;
    while (grew) {
        grew = false;
        for (const p of model.parts)
            if (p.parentId && drop.has(p.parentId) && !drop.has(p.id)) {
                drop.add(p.id);
                grew = true;
            }
    }
    const c = (name: string) => ch(o.prefix, name);
    return model.parts
        .filter((p) => !drop.has(p.id))
        .map((p) => ({
            ...p,
            id: pid(o.prefix, p.id),
            parentId: p.parentId === null ? o.mountPartId : pid(o.prefix, p.parentId),
            nodeId: p.nodeId === null ? o.practiceNodeId : nid(o.prefix, p.nodeId),
            labelled: o.keepLabels ? p.labelled : false,
            motions: p.motions?.map((m) => ({ ...m, channel: c(m.channel) })),
            glow: p.glow ? { ...p.glow, channel: c(p.glow.channel) } : undefined,
            visibleWhen: p.visibleWhen ? c(p.visibleWhen) : undefined,
            materialBy: p.materialBy ? { ...p.materialBy, channel: c(p.materialBy.channel) } : undefined,
        }));
}

/** Channels of an embedded product, prefixed. */
export function prefixChannels(prefix: string, channels: Record<string, number>): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(channels)) out[ch(prefix, k)] = v;
    return out;
}

/** Merges material tables. A name used twice with different values is an error, so one product can never repaint another. */
export function mergeMaterials(...tables: Record<string, MaterialSpec>[]): Record<string, MaterialSpec> {
    const out: Record<string, MaterialSpec> = {};
    for (const t of tables)
        for (const [k, v] of Object.entries(t)) {
            if (out[k] && JSON.stringify(out[k]) !== JSON.stringify(v)) throw new Error(`Material ${k} is defined twice with different values`);
            out[k] = v;
        }
    return out;
}

/* ---------------- Mount transform (overlays) ---------------- */

export function mountPoint(m: Mount, p: Vec3): Vec3 {
    const t = ((m.yawDeg ?? 0) * Math.PI) / 180;
    const s = m.scale ?? 1;
    const x = (p[0] * Math.cos(t) + p[2] * Math.sin(t)) * s;
    const z = (-p[0] * Math.sin(t) + p[2] * Math.cos(t)) * s;
    return [x + m.position[0], p[1] * s + m.position[1], z + m.position[2]];
}

/** Moves a product overlay into factory coordinates and prefixes its id. */
export function mountOverlay(prefix: string, m: Mount, o: Overlay): Overlay {
    const id = `${prefix}/${o.id}`;
    if (o.kind === 'floor-polygon') {
        const points = o.points.map(([x, z]) => {
            const w = mountPoint(m, [x, 0, z]);
            return [w[0], w[2]] as [number, number];
        });
        return { ...o, id, points, height: (o.height ?? 0.005) * (m.scale ?? 1) + m.position[1] };
    }
    if (o.kind === 'lines') return { ...o, id, segments: o.segments.map(([a, b]) => [mountPoint(m, a), mountPoint(m, b)] as [Vec3, Vec3]) };
    return { ...o, id, points: o.points.map((p) => mountPoint(m, p)) };
}

/* ---------------- World transforms (pure, no renderer) ---------------- */

/** 4x4 matrix, column-major like three.js: element (row r, column c) at index c * 4 + r. */
export type Mat4 = number[];

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function multiply(a: Mat4, b: Mat4): Mat4 {
    const out = new Array(16).fill(0);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return out;
}

const translation = (x: number, y: number, z: number): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const scaling = (s: number): Mat4 => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1];
function rotation(axis: 'x' | 'y' | 'z', a: number): Mat4 {
    const c = Math.cos(a);
    const s = Math.sin(a);
    if (axis === 'x') return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
    if (axis === 'y') return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

/** Local transform of a part as the renderer builds it: position, Euler XYZ rotation, scale, then its motions outermost first. */
export function localMatrix(part: ScenePart, channels: Record<string, number>): Mat4 {
    const p = part.position ?? [0, 0, 0];
    const r = (part.rotation ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180);
    let m = multiply(translation(p[0], p[1], p[2]), multiply(rotation('x', r[0]), multiply(rotation('y', r[1]), rotation('z', r[2]))));
    if (part.scale !== undefined) m = multiply(m, scaling(part.scale));
    for (const mo of part.motions ?? []) {
        const v = (channels[mo.channel] ?? 0) * (mo.scale ?? 1) + (mo.kind === 'rotate' ? (mo.offset ?? 0) : 0);
        m = multiply(m, mo.kind === 'rotate' ? rotation(mo.axis, v) : translation(mo.axis === 'x' ? v : 0, mo.axis === 'y' ? v : 0, mo.axis === 'z' ? v : 0));
    }
    return m;
}

/** World matrix of a part (assembled, explode 0). */
export function worldMatrix(parts: ScenePart[], partId: string, channels: Record<string, number>): Mat4 {
    const byId = new Map(parts.map((p) => [p.id, p]));
    let part = byId.get(partId);
    if (!part) throw new Error(`Unknown part ${partId}`);
    let m: Mat4 = IDENTITY;
    while (part) {
        m = multiply(localMatrix(part, channels), m);
        part = part.parentId ? byId.get(part.parentId) : undefined;
    }
    return m;
}

/** World position of a point given in a part's own frame. */
export function worldPoint(parts: ScenePart[], partId: string, channels: Record<string, number>, local: Vec3 = [0, 0, 0]): Vec3 {
    const m = worldMatrix(parts, partId, channels);
    return [0, 1, 2].map((r) => m[r] * local[0] + m[4 + r] * local[1] + m[8 + r] * local[2] + m[12 + r]) as Vec3;
}
