/**
 * Parts Explorer 3D models: the kit every component model is built with.
 *
 * Models are platform-created procedural geometry: turned parts (lathe profiles), extruded
 * outlines with holes, gears, threads, fasteners and connectors, each part separately
 * selectable. They show how a component of that kind is built; they are not drawn to any
 * manufacturer's dimensions. The card preview and the detail viewer draw the same model.
 */

import type { BehaviourKind, MaterialSpec, SceneModel, ScenePart, Shape, Vec3 } from '../../../product-teardowns/module/scene';
import { ENGINEERING_MATERIALS, MATERIALS, circlePts, roundedRect } from '../../../product-teardowns/sector/models/shared';

export type P2 = [number, number];

export const PART_MATERIALS: Record<string, MaterialSpec> = {
    ...MATERIALS,
    ...ENGINEERING_MATERIALS,
    alu: { color: '#b9bfc6', metalness: 0.8, roughness: 0.32 },
    'alu-dark': { color: '#4f545b', metalness: 0.7, roughness: 0.4 },
    steel: { color: '#c9ced3', metalness: 0.9, roughness: 0.22 },
    'steel-dark': { color: '#6c7178', metalness: 0.85, roughness: 0.35 },
    'black-plastic': { color: '#26282b', metalness: 0.1, roughness: 0.6 },
    'grey-plastic': { color: '#8d939a', metalness: 0.05, roughness: 0.55 },
    'light-plastic': { color: '#d9dde0', metalness: 0.05, roughness: 0.5 },
    'yellow-plastic': { color: '#e2b100', metalness: 0.1, roughness: 0.5 },
    'red-plastic': { color: '#c0261f', metalness: 0.1, roughness: 0.45 },
    'blue-plastic': { color: '#2b5fa8', metalness: 0.1, roughness: 0.45 },
    'green-plastic': { color: '#3c8a4f', metalness: 0.1, roughness: 0.5 },
    'orange-paint': { color: '#e06a1b', metalness: 0.3, roughness: 0.5 },
    'blue-paint': { color: '#2f5b8a', metalness: 0.45, roughness: 0.45 },
    'grey-paint': { color: '#9aa1a8', metalness: 0.35, roughness: 0.5 },
    rubber: { color: '#1d1e20', metalness: 0, roughness: 0.92 },
    foam: { color: '#30343a', metalness: 0, roughness: 0.95 },
    'glass-dark': { color: '#1b2a36', metalness: 0.1, roughness: 0.08, opacity: 0.88 },
    'glass-clear': { color: '#a9c7da', metalness: 0.1, roughness: 0.05, opacity: 0.35 },
    brass: { color: '#c9a043', metalness: 0.9, roughness: 0.3 },
    terminal: { color: '#9aa0a6', metalness: 0.2, roughness: 0.5 },
    'led-green': { color: '#39d353', metalness: 0, roughness: 0.3 },
    'led-red': { color: '#ff4b3e', metalness: 0, roughness: 0.3 },
    'led-amber': { color: '#ffb02e', metalness: 0, roughness: 0.3 },
    'led-blue': { color: '#4aa3ff', metalness: 0, roughness: 0.3 },
    'checker-white': { color: '#f2f2f0', metalness: 0, roughness: 0.7 },
    'checker-black': { color: '#151515', metalness: 0, roughness: 0.7 },
    'mesh-dark': { color: '#2b2f33', metalness: 0.6, roughness: 0.5, opacity: 0.45 },
    ceramic: { color: '#ece7dc', metalness: 0, roughness: 0.6 },
    'cell-wrap': { color: '#2a6fb0', metalness: 0.2, roughness: 0.45 },
};

export interface PartOpts {
    at?: Vec3;
    rot?: Vec3;
    ex?: Vec3;
    parent?: string;
    behaviour?: BehaviourKind;
    labelled?: boolean;
}

/** Collects the parts of one component model. Every part is its own selectable node. */
export class Builder {
    readonly parts: ScenePart[] = [];
    /** rootRotation turns the whole model, so turned parts can be built round Y and laid horizontal. */
    constructor(readonly rootLabel: string, rootRotation?: Vec3) {
        this.parts.push({ id: 'root', parentId: null, label: rootLabel, nodeId: 'root', behaviour: 'structure', role: rootLabel, rotation: rootRotation });
    }
    add(id: string, label: string, role: string, shape: Shape, material: string, o: PartOpts = {}): string {
        this.parts.push({ id, parentId: o.parent ?? 'root', label, nodeId: id, behaviour: o.behaviour ?? 'structure', role, shape, material, position: o.at, rotation: o.rot, explode: o.ex, labelled: o.labelled });
        return id;
    }
    /** A group without its own geometry: its children move with it and explode with it. */
    group(id: string, label: string, role: string, o: PartOpts = {}): string {
        this.parts.push({ id, parentId: o.parent ?? 'root', label, nodeId: id, behaviour: o.behaviour ?? 'structure', role, position: o.at, rotation: o.rot, explode: o.ex });
        return id;
    }
    model(provenance: string, omissions: string[] = []): SceneModel {
        return {
            materials: PART_MATERIALS,
            viewDistance: 3,
            target: [0, 0, 0],
            provenance,
            omissions: ['Platform-created procedural geometry: proportions are typical of the kind, not a manufacturer’s dimensions.', ...omissions],
            parts: this.parts,
        };
    }
}

/* ---------------- Shapes ---------------- */

export const box = (x: number, y: number, z: number): Shape => ({ kind: 'box', size: [x, y, z] });
export const cyl = (r: number, l: number, segments = 48, rTop?: number): Shape => ({ kind: 'cylinder', radius: r, length: l, segments, radiusTop: rTop });
export const tube = (outer: number, inner: number, l: number, segments = 56): Shape => ({ kind: 'tube', outer, inner, length: l, segments });
export const lathe = (profile: P2[], segments = 64): Shape => ({ kind: 'lathe', profile, segments });
export const ext = (outline: P2[], depth: number, holes: P2[][] = [], bevel = 0): Shape => ({ kind: 'extrude', outline, holes, depth, bevel, curveSegments: 16 });
export const sphere = (r: number): Shape => ({ kind: 'sphere', radius: r });
export const torus = (r: number, t: number): Shape => ({ kind: 'torus', radius: r, tube: t });
export const rod = (from: Vec3, to: Vec3, r: number): Shape => ({ kind: 'rod', from, to, radius: r });
export const rr = (w: number, d: number, r: number): P2[] => roundedRect(w, d, Math.min(r, w / 2 - 1e-3, d / 2 - 1e-3));
export const circ = (r: number, n = 48, cx = 0, cz = 0): P2[] => circlePts(r, n, cx, cz);
/** Hex outline (for nuts and bolt heads drawn as prisms). */
export const hex = (r: number, cx = 0, cz = 0): P2[] => circlePts(r, 6, cx, cz);

/** A turned thread: a zig-zag profile between the minor and major radius. */
export function threadProfile(minor: number, major: number, length: number, pitch: number): P2[] {
    const pts: P2[] = [[0, -length / 2], [minor, -length / 2]];
    const n = Math.max(2, Math.round(length / pitch));
    for (let i = 0; i < n; i += 1) {
        const y = -length / 2 + (i / n) * length;
        pts.push([major, y + length / n / 2], [minor, y + length / n]);
    }
    pts.push([0, length / 2]);
    return pts;
}

/** Gear outline with trapezoid teeth. Internal gears return the tooth line of the bore. */
export function gearOutline(teeth: number, root: number, tip: number): P2[] {
    const pts: P2[] = [];
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i += 1) {
        const a = i * step;
        const at = (r: number, f: number): P2 => [r * Math.cos(a + f * step), r * Math.sin(a + f * step)];
        pts.push(at(root, 0), at(root, 0.18), at(tip, 0.34), at(tip, 0.66), at(root, 0.82));
    }
    return pts;
}

/** Ellipse outline. */
export const ellipse = (a: number, b: number, n = 64): P2[] => [...Array(n)].map((_, i) => [a * Math.cos((i / n) * Math.PI * 2), b * Math.sin((i / n) * Math.PI * 2)] as P2);

/** Cycloid disc outline with lobes, for cycloidal reducers. */
export function cycloidOutline(lobes: number, r: number, e: number, n = 240): P2[] {
    return [...Array(n)].map((_, i) => {
        const t = (i / n) * Math.PI * 2;
        const rr2 = r + e * Math.cos(lobes * t);
        return [rr2 * Math.cos(t), rr2 * Math.sin(t)] as P2;
    });
}

/* ---------------- Assemblies used by many models ---------------- */

const ROT_FOR: Record<'x' | 'y' | 'z', Vec3> = { x: [0, 0, 90], y: [0, 0, 0], z: [90, 0, 0] };

/** Socket-head screws on a circle round the Y axis at height y (or round X/Z when turned). */
export function boltCircle(b: Builder, prefix: string, n: number, radius: number, y: number, head: number, o: { parent?: string; axis?: 'x' | 'y' | 'z'; start?: number; ex?: Vec3; material?: string } = {}) {
    const axis = o.axis ?? 'y';
    for (let i = 0; i < n; i += 1) {
        const a = (o.start ?? 0) + (i / n) * Math.PI * 2;
        const u = radius * Math.cos(a);
        const v = radius * Math.sin(a);
        const at: Vec3 = axis === 'y' ? [u, y, v] : axis === 'x' ? [y, u, v] : [u, v, y];
        b.add(`${prefix}-${i + 1}`, 'Socket head screw', 'Fastens the parts together; removed to take the assembly apart.', cyl(head, head * 0.9, 18), o.material ?? 'black-oxide', { at, rot: ROT_FOR[axis], parent: o.parent, ex: o.ex });
    }
}

/** M8 or M12 style round connector: housing, knurled coupling nut and contact insert. */
export function roundConnector(b: Builder, prefix: string, at: Vec3, rot: Vec3, size = 1, o: { parent?: string; label?: string; ex?: Vec3 } = {}) {
    const g = b.group(prefix, o.label ?? 'Round connector', 'Plug-in connection for power and signals; the coupling nut screws on and seals it.', { at, rot, parent: o.parent, ex: o.ex });
    b.add(`${prefix}-body`, 'Connector body', 'Moulded body that carries the contacts.', lathe([[0, 0], [0.09 * size, 0], [0.09 * size, 0.06 * size], [0.075 * size, 0.08 * size], [0.075 * size, 0.16 * size], [0, 0.16 * size]], 32), 'connector-body', { parent: g });
    b.add(`${prefix}-nut`, 'Knurled coupling nut', 'Screws onto the mating plug and holds it sealed.', cyl(0.085 * size, 0.07 * size, 24), 'connector-metal', { parent: g, at: [0, 0.14 * size, 0] });
    b.add(`${prefix}-pins`, 'Contact insert', 'Pins that carry the individual signals.', cyl(0.045 * size, 0.02 * size, 16), 'brass', { parent: g, at: [0, 0.185 * size, 0] });
}

/** Cable leaving a gland, drawn as a straight run. */
export function cable(b: Builder, prefix: string, from: Vec3, to: Vec3, r = 0.035, o: { parent?: string; material?: string; label?: string } = {}) {
    b.add(prefix, o.label ?? 'Connection cable', 'Carries power and signals to the machine.', rod(from, to, r), o.material ?? 'rubber', { parent: o.parent });
}

/** A row of screw terminals on the face z = zFace, centred at x = 0. */
export function terminalRow(b: Builder, prefix: string, n: number, pitch: number, at: Vec3, o: { parent?: string; material?: string; ex?: Vec3 } = {}) {
    const g = b.group(prefix, 'Terminal block', 'Screw or spring terminals where the field wires are clamped.', { at, parent: o.parent, ex: o.ex });
    b.add(`${prefix}-body`, 'Terminal block body', 'Insulating block holding the clamps.', box(n * pitch, 0.1, 0.09), o.material ?? 'terminal', { parent: g });
    for (let i = 0; i < n; i += 1) b.add(`${prefix}-s${i + 1}`, 'Terminal screw', 'Clamps one wire.', cyl(pitch * 0.32, 0.02, 12), 'steel', { parent: g, at: [(i - (n - 1) / 2) * pitch, 0.02, 0.05], rot: [90, 0, 0] });
}

/** Status LEDs on a front face, in a column from `at` downwards. */
export function ledColumn(b: Builder, prefix: string, materials: string[], at: Vec3, step: number, o: { parent?: string; across?: boolean } = {}) {
    materials.forEach((m, i) => b.add(`${prefix}-${i + 1}`, 'Status LED', 'Shows the state of a channel or of the device.', cyl(0.018, 0.012, 12), m, { parent: o.parent, at: o.across ? [at[0] + i * step, at[1], at[2]] : [at[0], at[1] - i * step, at[2]], rot: [90, 0, 0], behaviour: 'indicator' }));
}

export interface DinModuleOpts {
    width: number;
    height?: number;
    depth?: number;
    body?: string;
    front?: string;
    terminalsTop?: number;
    terminalsBottom?: number;
    leds?: string[];
    label?: string;
}

/**
 * A DIN-rail device: housing, raised front, top and bottom terminal rows, status LEDs and the
 * rail clip. Returns the front face z so callers can add their own front features.
 */
export function dinModule(b: Builder, prefix: string, o: DinModuleOpts, at: Vec3 = [0, 0, 0], parent?: string): { front: number; g: string } {
    const h = o.height ?? 1.0;
    const d = o.depth ?? 0.75;
    const g = b.group(prefix, o.label ?? 'DIN-rail module', 'Device that clips onto the 35 mm mounting rail.', { at, parent });
    b.add(`${prefix}-housing`, 'Housing', 'Moulded housing that carries the electronics and clips onto the rail.', ext(rr(o.width, d, 0.03), h, [], 0.015), o.body ?? 'grey-plastic', { parent: g });
    b.add(`${prefix}-front`, 'Front cover', 'Raised front with the labels and indicators.', ext(rr(o.width * 0.94, 0.12, 0.02), h * 0.56, [], 0.01), o.front ?? o.body ?? 'grey-plastic', { parent: g, at: [0, 0, d / 2 + 0.04], ex: [0, 0, 0.25] });
    b.add(`${prefix}-clip`, 'DIN rail clip', 'Spring latch that holds the device on the rail.', box(o.width * 0.6, 0.12, 0.06), 'black-plastic', { parent: g, at: [0, -h * 0.42, -d / 2 - 0.02] });
    const pitch = Math.min(0.11, (o.width * 0.9) / Math.max(o.terminalsTop ?? 1, o.terminalsBottom ?? 1, 1));
    if (o.terminalsTop) terminalRow(b, `${prefix}-tt`, o.terminalsTop, pitch, [0, h * 0.38, d / 2 - 0.02], { parent: g, ex: [0, 0.3, 0] });
    if (o.terminalsBottom) terminalRow(b, `${prefix}-tb`, o.terminalsBottom, pitch, [0, -h * 0.38, d / 2 - 0.02], { parent: g, ex: [0, -0.3, 0] });
    if (o.leds?.length) ledColumn(b, `${prefix}-led`, o.leds, [-o.width * 0.32, h * 0.2, d / 2 + 0.105], 0.065, { parent: g });
    return { front: d / 2 + 0.1, g };
}

/** Heat sink fins along X on the back of a box (fins stand out in -Z). */
export function finBank(b: Builder, prefix: string, n: number, w: number, h: number, depth: number, at: Vec3, o: { parent?: string; material?: string; axis?: 'x' | 'z' } = {}) {
    for (let i = 0; i < n; i += 1) {
        const off = (i - (n - 1) / 2) * (w / n);
        b.add(`${prefix}-${i + 1}`, 'Heat sink fin', 'Spreads the heat of the power electronics into the surrounding air.', o.axis === 'z' ? box(depth, h, 0.018) : box(0.018, h, depth), o.material ?? 'alu', { parent: o.parent, at: o.axis === 'z' ? [at[0], at[1], at[2] + off] : [at[0] + off, at[1], at[2]] });
    }
}
