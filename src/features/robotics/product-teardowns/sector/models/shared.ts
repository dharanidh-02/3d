/**
 * Task 3 Product Teardowns: helpers shared by the robotics 3D models and simulations.
 */

import { findNodeByEntity } from '../../explorer/hierarchy';
import type { MaterialSpec, ScenePart, Vec3 } from '../../module/scene';
import type { RobotModel } from '../../../system-simulation/engine/robot';

/** Node id of an entity in a product hierarchy. Throws if the entity is not in the product, so a model can never point at a part that does not exist. */
export function nodeOf(productId: string, entityId: string): string {
    const n = findNodeByEntity(productId, entityId);
    if (!n) throw new Error(`${entityId} is not in ${productId}`);
    return n.nodeId;
}

export const R = (section: string, page: number) => `Sector Research §${section}, p. ${page}`;

/** Materials used across the robotics models. Colours are a rendering choice, not real finishes. */
export const MATERIALS: Record<string, MaterialSpec> = {
    'housing-see-through': { color: '#9aa4ae', metalness: 0.5, roughness: 0.4, opacity: 0.22 },
    'cover-see-through': { color: '#7c8792', metalness: 0.4, roughness: 0.5, opacity: 0.3 },
    aluminium: { color: '#b8c0c8', metalness: 0.7, roughness: 0.35 },
    steel: { color: '#8a9199', metalness: 0.85, roughness: 0.3 },
    lamination: { color: '#5d6670', metalness: 0.6, roughness: 0.5 },
    copper: { color: '#b87333', metalness: 0.8, roughness: 0.35 },
    'magnet-n': { color: '#b03a3a', metalness: 0.3, roughness: 0.5 },
    'magnet-s': { color: '#3a5fb0', metalness: 0.3, roughness: 0.5 },
    'brake-engaged': { color: '#d08a2c', metalness: 0.4, roughness: 0.5 },
    'brake-released': { color: '#3f9b62', metalness: 0.4, roughness: 0.5 },
    'encoder-glass': { color: '#7fb6d6', metalness: 0.2, roughness: 0.2, opacity: 0.75 },
    dark: { color: '#2c3036', metalness: 0.3, roughness: 0.6 },
    connector: { color: '#1f2a33', metalness: 0.3, roughness: 0.6 },
    marker: { color: '#e0b03c', metalness: 0.2, roughness: 0.5 },
    energised: { color: '#ff7a2f' },
    'led-good': { color: '#3fbf5f' },
    'led-bad': { color: '#e0443a' },
    'led-warn': { color: '#f0b400' },
    'led-off': { color: '#3a3f45', metalness: 0.1, roughness: 0.8 },
    'robot-paint': { color: '#e8a33a', metalness: 0.3, roughness: 0.45 },
    'cobot-paint': { color: '#dfe4ea', metalness: 0.25, roughness: 0.4 },
    'joint-cap': { color: '#4b5563', metalness: 0.5, roughness: 0.45 },
    rubber: { color: '#25282c', metalness: 0.05, roughness: 0.9 },
    'chassis-paint': { color: '#5b6b7c', metalness: 0.35, roughness: 0.5 },
    battery: { color: '#3d7a5a', metalness: 0.3, roughness: 0.5 },
    pcb: { color: '#2f6b47', metalness: 0.2, roughness: 0.6 },
    'cabinet-paint': { color: '#c9ced4', metalness: 0.4, roughness: 0.5 },
    'din-rail': { color: '#a0a7ae', metalness: 0.8, roughness: 0.3 },
    module: { color: '#39424c', metalness: 0.3, roughness: 0.55 },
    'screen-on': { color: '#2b6cb0', metalness: 0.1, roughness: 0.3 },
    belt: { color: '#30343a', metalness: 0.1, roughness: 0.85 },
    'belt-mark': { color: '#c7ccd2', metalness: 0.1, roughness: 0.6 },
    carton: { color: '#b98b55', metalness: 0.05, roughness: 0.8 },
    'safety-yellow': { color: '#f2c200', metalness: 0.2, roughness: 0.5 },
    'estop-red': { color: '#d22f27', metalness: 0.2, roughness: 0.5 },
    'person': { color: '#6f86a8', metalness: 0.1, roughness: 0.8 },
    fence: { color: '#f2c200', metalness: 0.2, roughness: 0.6, opacity: 0.35 },
    'zone-protective': { color: '#e0443a', opacity: 0.35 },
    floor: { color: '#9aa3ad', metalness: 0.0, roughness: 0.95, opacity: 0.25 },
};

/* ---------------- Serial arm helpers ---------------- */

/**
 * Scene groups for a serial arm from its Denavit-Hartenberg links: for each joint i a group
 * `${prefix}j${i}` turning about its local Z by channel q${i}, then a group `${prefix}f${i}`
 * placed by the link's d, a and alpha. So the scene follows exactly the same transforms as
 * forwardKinematics: frame i of the model is group f${i}. Part i of the arm hangs on j${i}
 * (it turns with joint i) or on f${i-1} (it stays with the previous link).
 */
export function dhChainParts(model: RobotModel, prefix: string, rootId: string, explode: Vec3[] = []): ScenePart[] {
    const out: ScenePart[] = [];
    model.links.forEach((l, k) => {
        const i = k + 1;
        out.push({ id: `${prefix}j${i}`, parentId: i === 1 ? rootId : `${prefix}f${i - 1}`, label: `${model.joints[k].name} rotation`, nodeId: null, behaviour: 'pivot', role: model.joints[k].role, motions: [{ kind: 'rotate', axis: 'z', channel: `q${i}` }] });
        out.push({ id: `${prefix}f${i}`, parentId: `${prefix}j${i}`, label: `Link frame ${i}`, nodeId: null, behaviour: 'structure', role: `Frame after joint ${i}, placed by the link dimensions.`, position: [l.a, 0, l.d], rotation: [(l.alpha * 180) / Math.PI, 0, 0], explode: explode[k] });
    });
    return out;
}

export interface DriveNodes {
    reducer: string;
    motor: string;
    brake: string;
    encoder: string;
    coupling?: string;
}

/**
 * One joint drive train, coaxial with the joint axis (the parent frame's Z): reducer at the
 * joint, then coupling, motor, brake and encoder going away from it along -Z. The motor rotor
 * marker turns by channel m${i}, the brake colour follows brake${i} and the encoder light enc${i}.
 */
export function jointDrive(o: { prefix: string; i: number; parentId: string; position: Vec3; size: number; nodes: DriveNodes; reducerLabel: string; labelled?: boolean }): ScenePart[] {
    const { prefix, i, size: k, nodes } = o;
    const id = (s: string) => `${prefix}j${i}-${s}`;
    const R = 0.1 * k, L = 0.06 * k, mr = 0.055 * k, ml = 0.15 * k;
    const yMotor = -(L / 2 + 0.03 * k + ml / 2);
    const yBrake = yMotor - ml / 2 - 0.012 * k;
    const yEnc = yBrake - 0.03 * k;
    return [
        { id: id('drive'), parentId: o.parentId, label: `J${i} drive train`, nodeId: null, behaviour: 'structure', role: `Reducer, motor, brake and encoder of joint ${i}, on the joint axis.`, position: o.position, rotation: [90, 0, 0] },
        { id: id('reducer'), parentId: id('drive'), label: `J${i} ${o.reducerLabel}`, nodeId: nodes.reducer, behaviour: 'rotating', role: `Turns many motor revolutions into a small, strong rotation of joint ${i}.`, shape: { kind: 'cylinder', radius: R, length: L, segments: 28 }, material: 'joint-cap', labelled: o.labelled },
        ...(nodes.coupling ? [{ id: id('coupling'), parentId: id('drive'), label: `J${i} motor coupling`, nodeId: nodes.coupling, behaviour: 'rotating' as const, role: 'Connects the motor shaft to the reducer input.', shape: { kind: 'cylinder' as const, radius: 0.022 * k, length: 0.03 * k }, material: 'steel', position: [0, -(L / 2 + 0.015 * k), 0] as Vec3, explode: [0, -0.04, 0] as Vec3 }] : []),
        { id: id('motor'), parentId: id('drive'), label: `J${i} servo motor`, nodeId: nodes.motor, behaviour: 'actuator', role: `Drives joint ${i} through the reducer.`, shape: { kind: 'cylinder', radius: mr, length: ml }, material: 'housing-see-through', position: [0, yMotor, 0], explode: [0, -0.09, 0], labelled: o.labelled, glow: { channel: 'motorsOn', material: 'energised' } },
        { id: id('rotor'), parentId: id('motor'), label: `J${i} motor rotor`, nodeId: nodes.motor, behaviour: 'rotating', role: 'Turns at the motor speed, many times faster than the joint.', motions: [{ kind: 'rotate', axis: 'y', channel: `m${i}` }] },
        { id: id('rotor-core'), parentId: id('rotor'), label: `J${i} motor rotor`, nodeId: nodes.motor, behaviour: 'rotating', role: 'Turns at the motor speed, many times faster than the joint.', shape: { kind: 'cylinder', radius: mr * 0.6, length: ml * 0.8 }, material: 'lamination' },
        { id: id('rotor-mark'), parentId: id('rotor'), label: `J${i} rotor marker`, nodeId: nodes.motor, behaviour: 'rotating', role: 'Shows the rotor turning.', shape: { kind: 'box', size: [mr * 0.4, ml * 0.82, mr * 0.15] }, material: 'marker', position: [mr * 0.5, 0, 0] },
        { id: id('brake'), parentId: id('drive'), label: `J${i} holding brake`, nodeId: nodes.brake, behaviour: 'brake', role: `Holds joint ${i} when the motors are off; released by 24 V when they are on.`, shape: { kind: 'cylinder', radius: mr * 1.02, length: 0.02 * k }, materialBy: { channel: `brake${i}`, materials: ['brake-engaged', 'brake-released'] }, position: [0, yBrake, 0], explode: [0, -0.15, 0] },
        { id: id('encoder'), parentId: id('drive'), label: `J${i} absolute encoder`, nodeId: nodes.encoder, behaviour: 'sensor', role: `Measures the motor angle, from which the controller knows the angle of joint ${i}.`, shape: { kind: 'cylinder', radius: mr * 0.8, length: 0.025 * k }, materialBy: { channel: `enc${i}`, materials: ['led-bad', 'encoder-glass'] }, position: [0, yEnc, 0], explode: [0, -0.21, 0] },
    ];
}

/** Converts a point of a Z-up robot frame to the Y-up scene (the robot root is turned -90° about X). */
export const zUpToScene = (p: readonly number[]): Vec3 => [p[0], p[2], -p[1]];

/* ---------------- Engineering outline helpers (X-Z plane, for extrude shapes) ---------------- */

type P2 = [number, number];

/** A circle of n points. */
export function circlePts(r: number, n = 48, cx = 0, cz = 0): P2[] {
    return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return [cx + r * Math.cos(a), cz + r * Math.sin(a)] as P2;
    });
}

/** A rectangle w by d with rounded corners of radius r, centred on the origin. */
export function roundedRect(w: number, d: number, r: number, seg = 6): P2[] {
    const hx = w / 2 - r;
    const hz = d / 2 - r;
    const out: P2[] = [];
    const corners: [number, number, number][] = [
        [hx, hz, 0],
        [-hx, hz, 90],
        [-hx, -hz, 180],
        [hx, -hz, 270],
    ];
    for (const [cx, cz, a0] of corners)
        for (let i = 0; i <= seg; i++) {
            const a = ((a0 + (90 * i) / seg) * Math.PI) / 180;
            out.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
        }
    return out;
}

/** A rounded square whose four flat faces carry `ribs` raised cooling ribs each. */
export function ribbedRoundedSquare(size: number, r: number, ribs: number, ribDepth: number, ribWidth: number): P2[] {
    const base = roundedRect(size, size, r);
    const seg = (base.length / 4) | 0;
    const out: P2[] = [];
    for (let k = 0; k < 4; k++) {
        const arc = base.slice(k * seg, (k + 1) * seg);
        out.push(...arc);
        const a = arc[arc.length - 1];
        const b = base[((k + 1) * seg) % base.length];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const n: P2 = Math.abs(mid[0]) > Math.abs(mid[1]) ? [Math.sign(mid[0]), 0] : [0, Math.sign(mid[1])];
        const at = (t: number, off: number): P2 => [a[0] + (b[0] - a[0]) * t + n[0] * off, a[1] + (b[1] - a[1]) * t + n[1] * off];
        for (let j = 1; j <= ribs; j++) {
            const t = j / (ribs + 1);
            const h = ribWidth / 2 / L;
            out.push(at(t - h, 0), at(t - h, ribDepth), at(t + h, ribDepth), at(t + h, 0));
        }
    }
    return out;
}

/** An annular sector (an arc segment) between two radii, centred on angle c (degrees) with the given span. */
export function arcSegment(inner: number, outer: number, cDeg: number, spanDeg: number, n = 12): P2[] {
    const a0 = ((cDeg - spanDeg / 2) * Math.PI) / 180;
    const a1 = ((cDeg + spanDeg / 2) * Math.PI) / 180;
    const outerPts = Array.from({ length: n + 1 }, (_, i) => {
        const a = a0 + ((a1 - a0) * i) / n;
        return [outer * Math.cos(a), outer * Math.sin(a)] as P2;
    });
    const innerPts = Array.from({ length: n + 1 }, (_, i) => {
        const a = a1 - ((a1 - a0) * i) / n;
        return [inner * Math.cos(a), inner * Math.sin(a)] as P2;
    });
    return [...outerPts, ...innerPts];
}

/** A toothed bore: radius `tip` between slots, opening out to `slotDepth` in each slot (slot centres in degrees). */
export function slottedBore(tip: number, slotDepth: number, slotCentresDeg: number[], slotHalfDeg: number, arcPts = 6): P2[] {
    const pt = (r: number, d: number): P2 => [r * Math.cos((d * Math.PI) / 180), r * Math.sin((d * Math.PI) / 180)];
    const cs = [...slotCentresDeg].sort((x, y) => x - y);
    const out: P2[] = [];
    cs.forEach((c, i) => {
        const next = i + 1 < cs.length ? cs[i + 1] : cs[0] + 360;
        out.push(pt(tip, c - slotHalfDeg), pt(slotDepth, c - slotHalfDeg), pt(slotDepth, c + slotHalfDeg), pt(tip, c + slotHalfDeg));
        const from = c + slotHalfDeg;
        const to = next - slotHalfDeg;
        for (let j = 1; j < arcPts; j++) out.push(pt(tip, from + ((to - from) * j) / arcPts));
    });
    return out;
}

/** Materials for the detailed engineering models. Colours and finishes are a rendering choice, not a manufacturer's finish. */
export const ENGINEERING_MATERIALS: Record<string, MaterialSpec> = {
    'body-paint': { color: '#2a2d33', metalness: 0.45, roughness: 0.42 },
    'flange-alloy': { color: '#a7afb7', metalness: 0.85, roughness: 0.3 },
    machined: { color: '#cfd5db', metalness: 0.95, roughness: 0.18 },
    'shaft-steel': { color: '#c3c9cf', metalness: 0.95, roughness: 0.16 },
    'bearing-steel': { color: '#b4bbc2', metalness: 0.95, roughness: 0.14 },
    'black-oxide': { color: '#33373d', metalness: 0.8, roughness: 0.35 },
    'connector-metal': { color: '#9299a1', metalness: 0.9, roughness: 0.28 },
    'connector-body': { color: '#22262b', metalness: 0.35, roughness: 0.5 },
    'rating-plate': { color: '#c9ced3', metalness: 0.75, roughness: 0.32 },
    'seal-rubber': { color: '#1b1d20', metalness: 0.05, roughness: 0.85 },
    'friction-lining': { color: '#5a4636', metalness: 0.1, roughness: 0.9 },
    'electrical-steel': { color: '#6b737c', metalness: 0.7, roughness: 0.42 },
    'winding-copper': { color: '#c27a3e', metalness: 0.85, roughness: 0.32 },
    'pcb-green': { color: '#245c3c', metalness: 0.2, roughness: 0.55 },
};
