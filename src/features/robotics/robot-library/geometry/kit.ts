/**
 * Robotics Model Library: the geometry kit every robot model is built with.
 *
 * Platform-created procedural engineering geometry: cast links from tangent-circle outlines,
 * turned housings from lathe profiles, ribbed servo motors with brake and encoder sections,
 * reducers with bolt circles, cable runs swept along curves, wheels, sensors and end effectors.
 * Every drawn part names the component it belongs to, so the assembly tree, selection,
 * isolation, assembly practice and repair all act on the same geometry.
 *
 * Units are metres, Y is up. Proportions are typical of each robot kind; they are not any
 * manufacturer's dimensions.
 */

import type { BehaviourKind, MaterialSpec, Motion, SceneModel, ScenePart, Shape, Vec3 } from '../../product-teardowns/module/scene';

export type P2 = [number, number];

/* ---------------- Materials ---------------- */

/** Finishes are a rendering choice, not a manufacturer's paint or alloy specification. */
export const LIB_MATERIALS: Record<string, MaterialSpec> = {
    'paint-orange': { color: '#e3691f', metalness: 0.25, roughness: 0.36 },
    'paint-yellow': { color: '#eeb10c', metalness: 0.25, roughness: 0.38 },
    'paint-white': { color: '#e8ebee', metalness: 0.15, roughness: 0.34 },
    'paint-grey': { color: '#8f98a1', metalness: 0.3, roughness: 0.42 },
    'paint-blue': { color: '#2b5d8e', metalness: 0.35, roughness: 0.4 },
    'paint-teal': { color: '#2f7f86', metalness: 0.3, roughness: 0.4 },
    'paint-dark': { color: '#2a2e34', metalness: 0.35, roughness: 0.45 },
    'paint-red': { color: '#b8322a', metalness: 0.25, roughness: 0.4 },
    'cobot-shell': { color: '#eef0f2', metalness: 0.12, roughness: 0.28 },
    'cobot-ring': { color: '#566270', metalness: 0.55, roughness: 0.35 },
    'cobot-accent': { color: '#3e8ed0', metalness: 0.2, roughness: 0.35 },
    'cast-grey': { color: '#6c747c', metalness: 0.55, roughness: 0.5 },
    alu: { color: '#c2c8ce', metalness: 0.85, roughness: 0.28 },
    'alu-anodised': { color: '#9da5ad', metalness: 0.75, roughness: 0.35 },
    'alu-dark': { color: '#4b5158', metalness: 0.7, roughness: 0.38 },
    steel: { color: '#cdd2d7', metalness: 0.92, roughness: 0.18 },
    'steel-dark': { color: '#6a7077', metalness: 0.85, roughness: 0.32 },
    'black-oxide': { color: '#2c3035', metalness: 0.8, roughness: 0.35 },
    chrome: { color: '#e4e8ec', metalness: 1, roughness: 0.08 },
    'electrical-steel': { color: '#5b6169', metalness: 0.7, roughness: 0.45 },
    'motor-black': { color: '#1f2226', metalness: 0.45, roughness: 0.42 },
    'encoder-cap': { color: '#3b4148', metalness: 0.4, roughness: 0.4 },
    'brake-band': { color: '#4a4f56', metalness: 0.55, roughness: 0.4 },
    reducer: { color: '#7d858d', metalness: 0.8, roughness: 0.3 },
    rubber: { color: '#1b1c1e', metalness: 0.02, roughness: 0.92 },
    'tyre-pu': { color: '#d8a417', metalness: 0.05, roughness: 0.7 },
    'cable-black': { color: '#1e2023', metalness: 0.1, roughness: 0.75 },
    'cable-grey': { color: '#5a6068', metalness: 0.1, roughness: 0.7 },
    'cable-orange': { color: '#d36a1c', metalness: 0.1, roughness: 0.6 },
    conduit: { color: '#2a2c2f', metalness: 0.15, roughness: 0.8 },
    'plastic-black': { color: '#25272a', metalness: 0.08, roughness: 0.55 },
    'plastic-grey': { color: '#7f868d', metalness: 0.05, roughness: 0.5 },
    'plastic-light': { color: '#d4d8dc', metalness: 0.05, roughness: 0.45 },
    'glass-dark': { color: '#16222c', metalness: 0.2, roughness: 0.06, opacity: 0.9 },
    'glass-clear': { color: '#9fc0d4', metalness: 0.1, roughness: 0.05, opacity: 0.35 },
    'screen-blue': { color: '#1f5d99', metalness: 0.1, roughness: 0.25 },
    carbon: { color: '#26282b', metalness: 0.35, roughness: 0.3 },
    copper: { color: '#b8733a', metalness: 0.85, roughness: 0.3 },
    brass: { color: '#c79f45', metalness: 0.9, roughness: 0.3 },
    pcb: { color: '#21573a', metalness: 0.2, roughness: 0.55 },
    'battery-pack': { color: '#2e5f8a', metalness: 0.25, roughness: 0.45 },
    'safety-yellow': { color: '#f2c200', metalness: 0.2, roughness: 0.5 },
    'hazard-black': { color: '#1d1d1d', metalness: 0.2, roughness: 0.6 },
    'estop-red': { color: '#d1281f', metalness: 0.15, roughness: 0.45 },
    'led-green': { color: '#3fcf62', metalness: 0, roughness: 0.3 },
    'led-amber': { color: '#ffb02e', metalness: 0, roughness: 0.3 },
    'led-blue': { color: '#4aa3ff', metalness: 0, roughness: 0.3 },
    'led-red': { color: '#ff4b3e', metalness: 0, roughness: 0.3 },
    'suction-cup': { color: '#3a3d42', metalness: 0.05, roughness: 0.8 },
    'pad-urethane': { color: '#c58a2a', metalness: 0.05, roughness: 0.7 },
    'rail-steel': { color: '#b5bcc3', metalness: 0.95, roughness: 0.15 },
    'belt-black': { color: '#202124', metalness: 0.05, roughness: 0.85 },
    carton: { color: '#b88a56', metalness: 0.02, roughness: 0.85 },
    pallet: { color: '#b48b5c', metalness: 0.02, roughness: 0.9 },
    'floor-plate': { color: '#5d646b', metalness: 0.6, roughness: 0.55 },
    'lens-dark': { color: '#0f1418', metalness: 0.4, roughness: 0.1 },
    connector: { color: '#23272c', metalness: 0.4, roughness: 0.5 },
    fault: { color: '#d33a2c', metalness: 0.2, roughness: 0.5 },
};

/* ---------------- Shapes (cached, so repeated parts share one geometry) ---------------- */

const CACHE = new Map<string, Shape>();
function cached(key: string, make: () => Shape): Shape {
    let s = CACHE.get(key);
    if (!s) {
        s = make();
        CACHE.set(key, s);
    }
    return s;
}
const r4 = (n: number) => Math.round(n * 10000) / 10000;

export const box = (x: number, y: number, z: number): Shape => cached(`b${r4(x)},${r4(y)},${r4(z)}`, () => ({ kind: 'box', size: [x, y, z] }));
export const cyl = (r: number, l: number, segments = 40, rTop?: number): Shape => cached(`c${r4(r)},${r4(l)},${segments},${rTop ?? ''}`, () => ({ kind: 'cylinder', radius: r, length: l, segments, radiusTop: rTop }));
export const tube = (outer: number, inner: number, l: number, segments = 48): Shape => cached(`t${r4(outer)},${r4(inner)},${r4(l)},${segments}`, () => ({ kind: 'tube', outer, inner, length: l, segments }));
export const sphere = (r: number): Shape => cached(`s${r4(r)}`, () => ({ kind: 'sphere', radius: r }));
export const torus = (r: number, t: number): Shape => cached(`o${r4(r)},${r4(t)}`, () => ({ kind: 'torus', radius: r, tube: t }));
export const rod = (from: Vec3, to: Vec3, r: number): Shape => ({ kind: 'rod', from, to, radius: r });
export const lathe = (profile: P2[], segments = 56): Shape => ({ kind: 'lathe', profile, segments });
export const ext = (outline: P2[], depth: number, holes: P2[][] = [], bevel = 0): Shape => ({ kind: 'extrude', outline, holes, depth, bevel, curveSegments: 10 });
export const sweep = (points: Vec3[], r: number, radialSegments = 10): Shape => ({ kind: 'sweep', points, radius: r, radialSegments });

/* ---------------- Outlines ---------------- */

export function circlePts(r: number, n = 40, cx = 0, cz = 0): P2[] {
    return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return [cx + r * Math.cos(a), cz + r * Math.sin(a)] as P2;
    });
}

export function roundedRect(w: number, d: number, r: number, seg = 5): P2[] {
    const rr = Math.max(1e-4, Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4));
    const hx = w / 2 - rr;
    const hz = d / 2 - rr;
    const out: P2[] = [];
    for (const [cx, cz, a0] of [[hx, hz, 0], [-hx, hz, 90], [-hx, -hz, 180], [hx, -hz, 270]] as [number, number, number][])
        for (let i = 0; i <= seg; i += 1) {
            const a = ((a0 + (90 * i) / seg) * Math.PI) / 180;
            out.push([cx + rr * Math.cos(a), cz + rr * Math.sin(a)]);
        }
    return out;
}

/** Convex hull (monotone chain) of a point set, counter-clockwise. */
export function hull(points: P2[]): P2[] {
    const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower: P2[] = [];
    for (const p of pts) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
        lower.push(p);
    }
    const upper: P2[] = [];
    for (let i = pts.length - 1; i >= 0; i -= 1) {
        const p = pts[i];
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
        upper.push(p);
    }
    upper.pop();
    lower.pop();
    return [...lower, ...upper];
}

/** Outline of a cast link: the hull of circles (x, y, r). Used in the XY plane with plateXY. */
export function linkOutline(circles: [number, number, number][], n = 36): P2[] {
    return hull(circles.flatMap(([x, y, r]) => circlePts(r, n, x, y)));
}

/** A square with rounded corners whose four faces carry raised cooling ribs (servo motor body). */
export function ribbedSquare(size: number, r: number, ribs: number, ribDepth: number, ribWidth: number): P2[] {
    const base = roundedRect(size, size, r);
    const seg = (base.length / 4) | 0;
    const out: P2[] = [];
    for (let k = 0; k < 4; k += 1) {
        const arc = base.slice(k * seg, (k + 1) * seg);
        out.push(...arc);
        const a = arc[arc.length - 1];
        const b = base[((k + 1) * seg) % base.length];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const nrm: P2 = Math.abs(mid[0]) > Math.abs(mid[1]) ? [Math.sign(mid[0]), 0] : [0, Math.sign(mid[1])];
        const at = (t: number, off: number): P2 => [a[0] + (b[0] - a[0]) * t + nrm[0] * off, a[1] + (b[1] - a[1]) * t + nrm[1] * off];
        for (let j = 1; j <= ribs; j += 1) {
            const t = j / (ribs + 1);
            const h = ribWidth / 2 / L;
            out.push(at(t - h, 0), at(t - h, ribDepth), at(t + h, ribDepth), at(t + h, 0));
        }
    }
    return out;
}

/** Closed lathe profile from an open outer line (radius, y) back down the axis. */
export function solidProfile(outer: P2[]): P2[] {
    const first = outer[0];
    const last = outer[outer.length - 1];
    return [[0, first[1]], ...outer, [0, last[1]]];
}

/* ---------------- Builder ---------------- */

export interface PartOpts {
    at?: Vec3;
    rot?: Vec3;
    ex?: Vec3;
    behaviour?: BehaviourKind;
    labelled?: boolean;
    motions?: Motion[];
    glow?: ScenePart['glow'];
    materialBy?: ScenePart['materialBy'];
    visibleWhen?: string;
    scale?: number;
}

/** Collects the parts of one robot model. Groups carry motion; parts carry geometry and their component. */
export class RobotBuilder {
    readonly parts: ScenePart[] = [];
    private n = 0;
    constructor(readonly rootLabel: string, rootOpts: PartOpts = {}) {
        this.parts.push({ id: 'root', parentId: null, label: rootLabel, nodeId: null, behaviour: 'structure', role: rootLabel, position: rootOpts.at, rotation: rootOpts.rot, motions: rootOpts.motions });
    }
    /** Unique id with a readable prefix. */
    uid(prefix: string): string {
        this.n += 1;
        return `${prefix}-${this.n}`;
    }
    /** A frame without geometry: joints, sub-assembly origins. */
    group(id: string, parent: string, o: PartOpts & { label?: string } = {}): string {
        this.parts.push({ id, parentId: parent, label: o.label ?? id, nodeId: null, behaviour: o.behaviour ?? 'structure', role: o.label ?? id, position: o.at, rotation: o.rot, explode: o.ex, motions: o.motions, scale: o.scale, visibleWhen: o.visibleWhen });
        return id;
    }
    /** A drawn part of a component. */
    part(parent: string, component: string, label: string, shape: Shape, material: string, o: PartOpts & { id?: string } = {}): string {
        const id = o.id ?? this.uid(component);
        this.parts.push({
            id,
            parentId: parent,
            label,
            nodeId: component,
            behaviour: o.behaviour ?? 'structure',
            role: label,
            shape,
            material,
            position: o.at,
            rotation: o.rot,
            explode: o.ex,
            motions: o.motions,
            glow: o.glow,
            materialBy: o.materialBy,
            visibleWhen: o.visibleWhen,
            labelled: o.labelled,
            scale: o.scale,
        });
        return id;
    }
    model(o: { viewDistance: number; target: Vec3; provenance: string; omissions: string[] }): SceneModel {
        return { parts: this.parts, materials: LIB_MATERIALS, viewDistance: o.viewDistance, target: o.target, provenance: o.provenance, omissions: o.omissions };
    }
}

/* ---------------- Rotations that lay a +Y-built part along another axis ---------------- */

export const ALONG: Record<'+x' | '-x' | '+y' | '-y' | '+z' | '-z', Vec3> = {
    '+x': [0, 0, -90],
    '-x': [0, 0, 90],
    '+y': [0, 0, 0],
    '-y': [180, 0, 0],
    '+z': [90, 0, 0],
    '-z': [-90, 0, 0],
};

/** Plate whose outline is drawn in the XY plane, thickness along Z (centred). */
export function plateXY(b: RobotBuilder, parent: string, component: string, label: string, outline: P2[], thickness: number, material: string, o: PartOpts = {}): string {
    return b.part(parent, component, label, ext(outline, thickness, [], Math.min(thickness * 0.18, 0.03)), material, { ...o, rot: o.rot ?? [-90, 0, 0] });
}

/** A rounded block (cast housing) centred on its origin: w (X) by h (Y) by d (Z). */
export function block(b: RobotBuilder, parent: string, component: string, label: string, w: number, h: number, d: number, material: string, o: PartOpts & { radius?: number } = {}): string {
    const r = o.radius ?? Math.min(w, d) * 0.18;
    return b.part(parent, component, label, ext(roundedRect(w, d, r), h, [], Math.min(h, w, d) * 0.06), material, o);
}

/* ---------------- Engineering sub-assemblies ---------------- */

export interface ServoParts {
    motor: string;
    encoder?: string;
    brake?: string;
    /** Component that owns the power and feedback connectors (defaults to the motor). */
    connector?: string;
}

/**
 * AC servo motor built along +Y from its mounting flange at y = 0: square flange, ribbed body,
 * holding-brake section, encoder cap and two angled connectors. Returns the group id.
 */
export function servoMotor(b: RobotBuilder, parent: string, c: ServoParts, o: { at?: Vec3; rot?: Vec3; size: number; length: number; ex?: Vec3; labelPrefix?: string; spin?: string }): string {
    const s = o.size;
    const L = o.length;
    const lp = o.labelPrefix ? `${o.labelPrefix} ` : '';
    const g = b.group(b.uid('servo'), parent, { at: o.at, rot: o.rot, ex: o.ex, label: `${lp}servo motor` });
    const hole = (x: number, z: number) => circlePts(s * 0.045, 12, x, z);
    const hp = s * 0.36;
    b.part(g, c.motor, `${lp}servo motor flange`, ext(roundedRect(s, s, s * 0.14), s * 0.12, [hole(hp, hp), hole(-hp, hp), hole(hp, -hp), hole(-hp, -hp)], s * 0.012), 'alu-dark', { at: [0, s * 0.06, 0], behaviour: 'actuator' });
    const bodyL = L * 0.58;
    b.part(g, c.motor, `${lp}servo motor stator housing`, ext(ribbedSquare(s * 0.86, s * 0.12, 4, s * 0.035, s * 0.035), bodyL, [], s * 0.01), 'motor-black', { at: [0, s * 0.12 + bodyL / 2, 0], behaviour: 'actuator', labelled: !!o.labelPrefix });
    if (o.spin) b.part(g, c.motor, `${lp}servo motor shaft`, cyl(s * 0.08, s * 0.16, 20), 'steel', { at: [0, -s * 0.06, 0], behaviour: 'rotating', motions: [{ kind: 'rotate', axis: 'y', channel: o.spin }] });
    let y = s * 0.12 + bodyL;
    const brakeL = L * 0.16;
    b.part(g, c.brake ?? c.motor, `${lp}holding brake`, ext(roundedRect(s * 0.8, s * 0.8, s * 0.16), brakeL, [], s * 0.01), 'brake-band', { at: [0, y + brakeL / 2, 0], behaviour: 'brake' });
    y += brakeL;
    const encL = L - (y - 0);
    b.part(g, c.encoder ?? c.motor, `${lp}encoder`, lathe(solidProfile([[s * 0.36, 0], [s * 0.36, encL * 0.7], [s * 0.3, encL], [s * 0.05, encL]]), 32), 'encoder-cap', { at: [0, y, 0], behaviour: 'sensor' });
    const conn = c.connector ?? c.motor;
    b.part(g, conn, `${lp}power connector`, cyl(s * 0.1, s * 0.22, 20), 'connector', { at: [s * 0.5, s * 0.12 + bodyL * 0.75, 0], rot: [0, 0, -60] });
    b.part(g, c.encoder ?? conn, `${lp}feedback connector`, cyl(s * 0.075, s * 0.2, 20), 'connector', { at: [s * 0.46, s * 0.12 + bodyL * 0.4, s * 0.12], rot: [0, 0, -60] });
    return g;
}

/** Precision reducer housing (strain-wave or cycloidal) centred on its axis (+Y), with an output bolt circle. */
export function reducer(b: RobotBuilder, parent: string, component: string, label: string, o: { at?: Vec3; rot?: Vec3; r: number; h: number; bolts?: number; ex?: Vec3; material?: string }): string {
    const { r, h } = o;
    const g = b.group(b.uid('reducer'), parent, { at: o.at, rot: o.rot, ex: o.ex, label });
    b.part(
        g,
        component,
        label,
        lathe([[r * 0.42, -h / 2], [r, -h / 2], [r, h * 0.15], [r * 0.9, h * 0.25], [r * 0.9, h / 2], [r * 0.42, h / 2], [r * 0.42, -h / 2]], 48),
        o.material ?? 'reducer',
        { behaviour: 'rotating' },
    );
    const n = o.bolts ?? 10;
    const bolt = cyl(r * 0.05, h * 0.12, 10);
    for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        b.part(g, component, `${label} bolt`, bolt, 'black-oxide', { at: [r * 0.66 * Math.cos(a), h / 2 + h * 0.05, r * 0.66 * Math.sin(a)] });
    }
    return g;
}

/** Ring of socket-head bolts round +Y at height y. */
export function boltRing(b: RobotBuilder, parent: string, component: string, n: number, radius: number, y: number, head: number, material = 'black-oxide'): void {
    const s = cyl(head, head * 0.9, 10);
    for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + Math.PI / n;
        b.part(parent, component, 'Fixing bolt', s, material, { at: [radius * Math.cos(a), y, radius * Math.sin(a)] });
    }
}

/** A cable or hose along a smooth path, with optional clamps at the inner points. */
export function cableRun(b: RobotBuilder, parent: string, component: string, label: string, points: Vec3[], r: number, material = 'cable-black', clamps = false): void {
    b.part(parent, component, label, sweep(points, r), material, { behaviour: 'equipment' });
    if (clamps)
        for (const p of points.slice(1, -1)) b.part(parent, component, `${label} clamp`, sphere(r * 1.6), 'plastic-black', { at: p });
}

/** Round industrial connector (M12/M23 style) built along +Y. */
export function connector(b: RobotBuilder, parent: string, component: string, label: string, o: { at: Vec3; rot?: Vec3; size?: number }): void {
    const s = o.size ?? 0.03;
    const g = b.group(b.uid('conn'), parent, { at: o.at, rot: o.rot, label });
    b.part(g, component, `${label} housing`, lathe(solidProfile([[s, 0], [s, s * 0.8], [s * 0.82, s * 1.0], [s * 0.82, s * 2]]), 24), 'connector', {});
    b.part(g, component, `${label} coupling nut`, cyl(s * 0.95, s * 0.6, 18), 'steel-dark', { at: [0, s * 1.6, 0] });
}

/** Industrial wheel built round the X axis: tyre, hub, hub cap. Spins on the given channel. */
export function wheel(b: RobotBuilder, parent: string, component: string, label: string, o: { at: Vec3; r: number; w: number; channel?: string; tyre?: string; ex?: Vec3 }): string {
    const g = b.group(b.uid('wheel'), parent, { at: o.at, ex: o.ex, label, motions: o.channel ? [{ kind: 'rotate', axis: 'x', channel: o.channel }] : undefined });
    const { r, w } = o;
    b.part(g, component, `${label} tyre`, lathe([[r * 0.7, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.32], [r, w * 0.32], [r * 0.93, w / 2], [r * 0.7, w / 2], [r * 0.7, -w / 2]], 40), o.tyre ?? 'rubber', { rot: ALONG['+x'], behaviour: 'rotating' });
    b.part(g, component, `${label} hub`, cyl(r * 0.7, w * 0.9, 28), 'alu-anodised', { rot: ALONG['+x'], behaviour: 'rotating' });
    for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        b.part(g, component, `${label} wheel nut`, cyl(r * 0.07, w * 0.12, 8), 'steel', { at: [w * 0.47, r * 0.38 * Math.cos(a), r * 0.38 * Math.sin(a)], rot: ALONG['+x'] });
    }
    return g;
}

/** Swivel castor: fork, small wheel and top plate. */
export function castor(b: RobotBuilder, parent: string, component: string, o: { at: Vec3; r: number }): void {
    const g = b.group(b.uid('castor'), parent, { at: o.at, label: 'Castor' });
    const { r } = o;
    b.part(g, component, 'Castor top plate', box(r * 2.2, r * 0.15, r * 2.2), 'steel-dark', { at: [0, r * 2.05, 0] });
    b.part(g, component, 'Castor swivel fork', box(r * 1.4, r * 1.2, r * 0.15), 'steel-dark', { at: [0, r * 1.4, r * 0.65] });
    b.part(g, component, 'Castor swivel fork', box(r * 1.4, r * 1.2, r * 0.15), 'steel-dark', { at: [0, r * 1.4, -r * 0.65] });
    b.part(g, component, 'Castor wheel', cyl(r, r * 0.9, 24), 'plastic-grey', { at: [0, r, 0], rot: [90, 0, 0] });
}

/** 2D safety laser scanner or navigation lidar: base, window band and cap. Built on +Y. */
export function lidar(b: RobotBuilder, parent: string, component: string, label: string, o: { at: Vec3; rot?: Vec3; r: number; safety?: boolean }): void {
    const g = b.group(b.uid('lidar'), parent, { at: o.at, rot: o.rot, label });
    const { r } = o;
    b.part(g, component, `${label} housing`, lathe(solidProfile([[r * 1.05, 0], [r * 1.05, r * 0.7], [r, r * 0.75]]), 36), o.safety ? 'safety-yellow' : 'plastic-black', { behaviour: 'sensor' });
    b.part(g, component, `${label} optical window`, cyl(r * 0.92, r * 0.7, 36), 'glass-dark', { at: [0, r * 1.1, 0], behaviour: 'sensor' });
    b.part(g, component, `${label} cap`, lathe(solidProfile([[r, 0], [r, r * 0.3], [r * 0.7, r * 0.45]]), 36), 'plastic-black', { at: [0, r * 1.45, 0] });
    b.part(g, component, `${label} status LED`, box(r * 0.3, r * 0.08, r * 0.05), 'led-green', { at: [0, r * 0.4, r * 1.06], behaviour: 'indicator' });
}

/** Industrial camera with lens, built looking along +Z. */
export function camera(b: RobotBuilder, parent: string, component: string, label: string, o: { at: Vec3; rot?: Vec3; s: number; stereo?: boolean }): void {
    const g = b.group(b.uid('cam'), parent, { at: o.at, rot: o.rot, label });
    const { s } = o;
    block(b, g, component, `${label} body`, s * (o.stereo ? 2.6 : 1), s, s * 1.2, 'alu-dark', { radius: s * 0.12, behaviour: 'sensor' });
    const lens = (x: number) => b.part(g, component, `${label} lens`, cyl(s * 0.3, s * 0.4, 24), 'lens-dark', { at: [x, 0, s * 0.75], rot: [90, 0, 0], behaviour: 'sensor' });
    if (o.stereo) {
        lens(-s * 0.85);
        lens(s * 0.85);
        b.part(g, component, `${label} projector`, cyl(s * 0.16, s * 0.2, 16), 'glass-dark', { at: [0, 0, s * 0.65], rot: [90, 0, 0] });
    } else lens(0);
}

/** Electrical cabinet (controller) with door, handle, vents, feet and an internal drive rack. */
export function cabinet(b: RobotBuilder, parent: string, c: { cabinet: string; drives?: string; cpu?: string; safety?: string; power?: string }, o: { at: Vec3; rot?: Vec3; w: number; h: number; d: number; ex?: Vec3; paint?: string }): string {
    const g = b.group(b.uid('cabinet'), parent, { at: o.at, rot: o.rot, ex: o.ex, label: 'Controller cabinet' });
    const { w, h, d } = o;
    const paint = o.paint ?? 'paint-grey';
    b.part(g, c.cabinet, 'Cabinet side panel', box(0.012, h, d), paint, { at: [-w / 2, h / 2 + 0.05, 0] });
    b.part(g, c.cabinet, 'Cabinet side panel', box(0.012, h, d), paint, { at: [w / 2, h / 2 + 0.05, 0] });
    b.part(g, c.cabinet, 'Cabinet back panel', box(w, h, 0.012), paint, { at: [0, h / 2 + 0.05, -d / 2] });
    b.part(g, c.cabinet, 'Cabinet roof', box(w + 0.02, 0.02, d + 0.02), paint, { at: [0, h + 0.06, 0] });
    b.part(g, c.cabinet, 'Cabinet plinth', box(w, 0.05, d), 'paint-dark', { at: [0, 0.025, 0] });
    b.part(g, c.cabinet, 'Cabinet door', box(w, h, 0.016), paint, { at: [0, h / 2 + 0.05, d / 2], ex: [0, 0, 0.25] });
    b.part(g, c.cabinet, 'Door handle', box(0.02, 0.12, 0.03), 'plastic-black', { at: [w * 0.38, h * 0.55, d / 2 + 0.02], ex: [0, 0, 0.25] });
    for (let i = 0; i < 5; i += 1) b.part(g, c.cabinet, 'Ventilation louvre', box(w * 0.5, 0.008, 0.01), 'paint-dark', { at: [0, h * 0.18 + i * 0.025, d / 2 + 0.012], ex: [0, 0, 0.25] });
    b.part(g, c.cabinet, 'Main switch', cyl(0.035, 0.03, 20), 'estop-red', { at: [-w * 0.3, h * 0.75, d / 2 + 0.02], rot: [90, 0, 0], ex: [0, 0, 0.25] });
    b.part(g, c.cabinet, 'Main switch plate', box(0.09, 0.09, 0.006), 'safety-yellow', { at: [-w * 0.3, h * 0.75, d / 2 + 0.01], ex: [0, 0, 0.25] });
    b.part(g, c.cabinet, 'Mounting plate', box(w * 0.9, h * 0.9, 0.01), 'steel', { at: [0, h / 2 + 0.05, -d / 2 + 0.02] });
    if (c.drives) {
        for (let i = 0; i < 6; i += 1) {
            b.part(g, c.drives, 'Servo drive module', box(w * 0.11, h * 0.3, d * 0.6), 'plastic-black', { at: [-w * 0.32 + i * w * 0.128, h * 0.42, -d * 0.12], behaviour: 'controller', ex: [0, 0, 0.12] });
            b.part(g, c.drives, 'Drive status LED', box(w * 0.03, 0.01, 0.005), 'led-green', { at: [-w * 0.32 + i * w * 0.128, h * 0.52, d * 0.18 + 0.003], behaviour: 'indicator', ex: [0, 0, 0.12] });
        }
    }
    if (c.cpu) block(b, g, c.cpu, 'Controller computer', w * 0.6, h * 0.14, d * 0.5, 'alu-dark', { at: [0, h * 0.78, -d * 0.15], behaviour: 'controller', ex: [0, 0, 0.18] });
    if (c.safety) b.part(g, c.safety, 'Safety controller', box(w * 0.22, h * 0.12, d * 0.45), 'safety-yellow', { at: [w * 0.25, h * 0.2, -d * 0.12], behaviour: 'controller', ex: [0, 0, 0.15] });
    if (c.power) b.part(g, c.power, 'Power supply and contactors', box(w * 0.35, h * 0.12, d * 0.45), 'plastic-grey', { at: [-w * 0.2, h * 0.2, -d * 0.12], behaviour: 'controller', ex: [0, 0, 0.15] });
    return g;
}

/** Hand-held teach pendant with screen, jog keys, emergency stop and enabling switch. */
export function pendant(b: RobotBuilder, parent: string, c: { pendant: string; estop?: string; enabling?: string }, o: { at: Vec3; rot?: Vec3; s?: number }): void {
    const s = o.s ?? 1;
    const g = b.group(b.uid('pendant'), parent, { at: o.at, rot: o.rot, label: 'Teach pendant' });
    block(b, g, c.pendant, 'Teach pendant housing', 0.3 * s, 0.05 * s, 0.2 * s, 'plastic-black', { rot: [90, 0, 0], radius: 0.03 * s });
    b.part(g, c.pendant, 'Pendant touch screen', box(0.19 * s, 0.13 * s, 0.006 * s), 'screen-blue', { at: [-0.03 * s, 0.01 * s, 0.027 * s], behaviour: 'indicator' });
    for (let i = 0; i < 6; i += 1) b.part(g, c.pendant, 'Jog key', box(0.022 * s, 0.018 * s, 0.008 * s), 'plastic-grey', { at: [0.1 * s, 0.06 * s - i * 0.024 * s, 0.027 * s] });
    if (c.estop) {
        b.part(g, c.estop, 'Emergency stop collar', cyl(0.024 * s, 0.012 * s, 20), 'safety-yellow', { at: [0.11 * s, 0.075 * s, 0.03 * s], rot: [90, 0, 0] });
        b.part(g, c.estop, 'Emergency stop button', lathe(solidProfile([[0.02 * s, 0], [0.02 * s, 0.012 * s], [0.012 * s, 0.02 * s]]), 20), 'estop-red', { at: [0.11 * s, 0.075 * s, 0.036 * s], rot: [90, 0, 0], behaviour: 'controller' });
    }
    if (c.enabling) b.part(g, c.enabling, 'Three-position enabling switch', box(0.02 * s, 0.08 * s, 0.03 * s), 'plastic-grey', { at: [-0.16 * s, 0, -0.01 * s], behaviour: 'controller' });
}

/* ---------------- End effectors (built along +Y from the flange face) ---------------- */

export type ToolKind = 'parallel-gripper' | 'vacuum-gripper' | 'welding-torch' | 'magnetic-gripper' | 'screwdriver' | 'layer-gripper' | 'none';

/** Builds a tool on a flange frame (+Y out of the flange). The 'tool' channel closes fingers or switches vacuum. Returns the tool length. */
export function endEffector(b: RobotBuilder, parent: string, component: string, kind: ToolKind, s = 1, coupling?: string): number {
    if (kind === 'none') return 0;
    const g = b.group(b.uid('tool'), parent, { label: 'End effector', ex: [0, 0.12 * s, 0] });
    const plate = coupling ?? component;
    b.part(g, plate, 'Tool adapter plate', cyl(0.05 * s, 0.014 * s, 32), 'alu', { at: [0, 0.007 * s, 0] });
    switch (kind) {
        case 'parallel-gripper': {
            block(b, g, component, 'Gripper body', 0.1 * s, 0.07 * s, 0.06 * s, 'alu-anodised', { at: [0, 0.05 * s, 0], radius: 0.008 * s });
            b.part(g, component, 'Gripper guide rail', box(0.11 * s, 0.012 * s, 0.03 * s), 'steel', { at: [0, 0.09 * s, 0] });
            for (const side of [1, -1]) {
                const fg = b.group(b.uid('finger'), g, { at: [side * 0.03 * s, 0.1 * s, 0], label: 'Gripper jaw', motions: [{ kind: 'translate', axis: 'x', channel: 'tool', scale: -side * 0.02 * s }] });
                b.part(fg, component, 'Gripper jaw', box(0.016 * s, 0.07 * s, 0.026 * s), 'alu', { at: [0, 0.03 * s, 0], behaviour: 'translating' });
                b.part(fg, component, 'Jaw pad', box(0.004 * s, 0.035 * s, 0.024 * s), 'pad-urethane', { at: [-side * 0.01 * s, 0.045 * s, 0] });
            }
            b.part(g, component, 'Pneumatic fitting', cyl(0.006 * s, 0.02 * s, 10), 'brass', { at: [0.05 * s, 0.05 * s, 0.02 * s], rot: [0, 0, -90] });
            return 0.18 * s;
        }
        case 'vacuum-gripper': {
            b.part(g, component, 'Vacuum manifold', box(0.16 * s, 0.03 * s, 0.1 * s), 'alu-anodised', { at: [0, 0.03 * s, 0] });
            b.part(g, component, 'Vacuum ejector', box(0.05 * s, 0.04 * s, 0.03 * s), 'plastic-black', { at: [0, 0.03 * s, 0.07 * s] });
            for (const [x, z] of [[0.055, 0.03], [-0.055, 0.03], [0.055, -0.03], [-0.055, -0.03]] as P2[]) {
                b.part(g, component, 'Suction cup stem', cyl(0.006 * s, 0.03 * s, 10), 'steel', { at: [x * s, 0.06 * s, z * s] });
                b.part(g, component, 'Suction cup', lathe([[0.004 * s, 0], [0.008 * s, 0], [0.022 * s, 0.016 * s], [0.02 * s, 0.018 * s], [0.004 * s, 0.004 * s]], 24), 'suction-cup', { at: [x * s, 0.075 * s, z * s], behaviour: 'equipment', glow: { channel: 'tool', material: 'led-blue' } });
            }
            return 0.1 * s;
        }
        case 'layer-gripper': {
            b.part(g, component, 'Gripper frame', box(0.5 * s, 0.05 * s, 0.36 * s), 'paint-dark', { at: [0, 0.05 * s, 0] });
            b.part(g, component, 'Vacuum foam pad', box(0.48 * s, 0.03 * s, 0.34 * s), 'suction-cup', { at: [0, 0.09 * s, 0], glow: { channel: 'tool', material: 'led-blue' } });
            for (const x of [-0.18, 0.18]) b.part(g, component, 'Vacuum valve block', box(0.06 * s, 0.05 * s, 0.05 * s), 'alu-anodised', { at: [x * s, 0, 0.12 * s] });
            for (const side of [1, -1]) {
                const fg = b.group(b.uid('fork'), g, { at: [side * 0.24 * s, 0.05 * s, 0], label: 'Side clamp', motions: [{ kind: 'translate', axis: 'x', channel: 'tool', scale: -side * 0.02 * s }] });
                b.part(fg, component, 'Side clamp plate', box(0.012 * s, 0.14 * s, 0.32 * s), 'steel-dark', { at: [0, 0.08 * s, 0], behaviour: 'translating' });
            }
            return 0.2 * s;
        }
        case 'welding-torch': {
            b.part(g, component, 'Torch collision sensor', cyl(0.035 * s, 0.05 * s, 24), 'plastic-black', { at: [0, 0.035 * s, 0] });
            b.part(g, component, 'Torch neck', sweep([[0, 0.06 * s, 0], [0, 0.14 * s, 0], [0.03 * s, 0.2 * s, 0], [0.08 * s, 0.24 * s, 0]], 0.014 * s), 'chrome', {});
            b.part(g, component, 'Gas nozzle', cyl(0.012 * s, 0.05 * s, 18, 0.009 * s), 'copper', { at: [0.1 * s, 0.255 * s, 0], rot: [0, 0, -55] });
            b.part(g, component, 'Contact tip', cyl(0.003 * s, 0.02 * s, 8), 'brass', { at: [0.125 * s, 0.27 * s, 0], rot: [0, 0, -55], glow: { channel: 'tool', material: 'led-amber' } });
            return 0.28 * s;
        }
        case 'magnetic-gripper': {
            b.part(g, component, 'Magnet housing', cyl(0.06 * s, 0.06 * s, 36), 'paint-red', { at: [0, 0.045 * s, 0] });
            b.part(g, component, 'Pole face', cyl(0.058 * s, 0.01 * s, 36), 'steel', { at: [0, 0.08 * s, 0], glow: { channel: 'tool', material: 'led-amber' } });
            return 0.09 * s;
        }
        case 'screwdriver': {
            b.part(g, component, 'Nutrunner motor', cyl(0.03 * s, 0.12 * s, 28), 'alu-anodised', { at: [0, 0.07 * s, 0] });
            b.part(g, component, 'Spindle', cyl(0.008 * s, 0.06 * s, 12), 'steel', { at: [0, 0.16 * s, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'toolSpin' }] });
            return 0.19 * s;
        }
    }
}

/** Parts Explorer component for a tool kind. */
export const TOOL_PART_REF: Record<Exclude<ToolKind, 'none'>, string> = {
    'parallel-gripper': 'parallel-gripper',
    'vacuum-gripper': 'vacuum-gripper',
    'layer-gripper': 'vacuum-gripper',
    'welding-torch': 'welding-torch',
    'magnetic-gripper': 'magnetic-gripper',
    screwdriver: 'screwdriver-tool',
};

export const TOOL_NAME: Record<ToolKind, string> = {
    'parallel-gripper': 'Parallel gripper',
    'vacuum-gripper': 'Vacuum gripper',
    'layer-gripper': 'Layer gripper (vacuum pad with side clamps)',
    'welding-torch': 'Arc welding torch',
    'magnetic-gripper': 'Electro-permanent magnetic gripper',
    screwdriver: 'Screwdriving spindle',
    none: 'No end effector',
};

/** Six-axis force/torque sensor disc between flange and tool, built on +Y. Returns its thickness. */
export function ftSensor(b: RobotBuilder, parent: string, component: string, s = 1): number {
    const g = b.group(b.uid('ft'), parent, { label: 'Force/torque sensor', ex: [0, 0.06 * s, 0] });
    b.part(g, component, 'Force/torque sensor body', cyl(0.045 * s, 0.035 * s, 36), 'alu', { at: [0, 0.0175 * s, 0], behaviour: 'sensor' });
    b.part(g, component, 'Force/torque sensor connector', cyl(0.007 * s, 0.02 * s, 10), 'connector', { at: [0.05 * s, 0.0175 * s, 0], rot: [0, 0, -90] });
    return 0.035 * s;
}

/** A frame (rotation) helper: degrees to radians. */
export const D2R = Math.PI / 180;

/** Model provenance text shared by every platform-created robot. */
export function platformProvenance(what: string): string {
    return `Platform-created procedural engineering model of a generic ${what}. Mechanical architecture, joint layout and the main internal components follow the robot kind described in the research; dimensions and finishes are typical of the kind, not a manufacturer's CAD data.`;
}
