/**
 * Teardown module: measurement on the drawn model.
 *
 * Distances and angles are taken between points picked on the surfaces actually drawn. Radius,
 * diameter and size come from the part's own shape record, scaled by every scale on its parent
 * chain. All values are in the model's own length unit: a platform model is not drawn to a
 * manufacturer's dimensions, so the numbers compare parts with each other and nothing more.
 */

import type { SceneModel, Shape, Vec3 } from './scene';

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Straight-line distance between two points. */
export function distance(a: Vec3, b: Vec3): number {
    return len(sub(a, b));
}

/** Angle at the vertex between the rays to a and to b, in degrees. Null when a ray has no length. */
export function angleAt(vertex: Vec3, a: Vec3, b: Vec3): number | null {
    const u = sub(a, vertex);
    const v = sub(b, vertex);
    const lu = len(u);
    const lv = len(v);
    if (lu < 1e-9 || lv < 1e-9) return null;
    const c = Math.min(1, Math.max(-1, dot(u, v) / (lu * lv)));
    return (Math.acos(c) * 180) / Math.PI;
}

/** Product of the scales on a part and its parents. */
export function cumulativeScale(model: SceneModel, partId: string): number {
    let k = 1;
    let cur = model.parts.find((p) => p.id === partId);
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        k *= cur.scale ?? 1;
        cur = cur.parentId ? model.parts.find((p) => p.id === cur!.parentId) : undefined;
    }
    return k;
}

export interface ShapeDimension {
    label: string;
    value: number;
}

/** The dimensions a shape record defines, scaled. Round shapes report radius and diameter. */
export function shapeDimensions(shape: Shape, scale = 1): ShapeDimension[] {
    const d = (label: string, value: number): ShapeDimension => ({ label, value: value * scale });
    switch (shape.kind) {
        case 'box':
            return [d('Width (X)', shape.size[0]), d('Height (Y)', shape.size[1]), d('Depth (Z)', shape.size[2])];
        case 'cylinder': {
            const top = shape.radiusTop ?? shape.radius;
            return top === shape.radius ? [d('Radius', shape.radius), d('Diameter', shape.radius * 2), d('Length', shape.length)] : [d('Base radius', shape.radius), d('Top radius', top), d('Length', shape.length)];
        }
        case 'tube':
            return [d('Outer radius', shape.outer), d('Outer diameter', shape.outer * 2), d('Inner radius', shape.inner), d('Inner diameter', shape.inner * 2), d('Wall thickness', shape.outer - shape.inner), d('Length', shape.length)];
        case 'torus':
            return [d('Ring radius', shape.radius), d('Section radius', shape.tube), d('Outside diameter', (shape.radius + shape.tube) * 2)];
        case 'sphere':
            return [d('Radius', shape.radius), d('Diameter', shape.radius * 2)];
        case 'rod':
            return [d('Radius', shape.radius), d('Diameter', shape.radius * 2), d('Length', distance(shape.from, shape.to))];
        case 'lathe': {
            const rs = shape.profile.map((p) => p[0]);
            const ys = shape.profile.map((p) => p[1]);
            const rMax = Math.max(...rs);
            return [d('Largest radius', rMax), d('Largest diameter', rMax * 2), d('Length', Math.max(...ys) - Math.min(...ys))];
        }
        case 'extrude': {
            const xs = shape.outline.map((p) => p[0]);
            const zs = shape.outline.map((p) => p[1]);
            return [d('Width (X)', Math.max(...xs) - Math.min(...xs)), d('Depth (Z)', Math.max(...zs) - Math.min(...zs)), d('Length (Y)', shape.depth)];
        }
    }
}

/** A value in the model unit, rounded for display. */
export function formatLength(value: number, unit: string): string {
    return `${value.toFixed(value < 0.1 ? 3 : 2)} ${unit}`;
}
