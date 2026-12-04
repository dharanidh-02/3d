/**
 * Teardown module: geometry for scene shapes. One geometry per shape record, shared by every mesh
 * (and every renderer) that draws it. Shapes are static records, so the cache is keyed by object.
 */

import * as THREE from 'three';
import type { Shape } from './scene';

export function buildGeometry(shape: Shape): THREE.BufferGeometry {
    switch (shape.kind) {
        case 'box':
            return new THREE.BoxGeometry(...shape.size);
        case 'cylinder':
            return new THREE.CylinderGeometry(shape.radiusTop ?? shape.radius, shape.radius, shape.length, shape.segments ?? 40);
        case 'tube': {
            const h = shape.length / 2;
            const pts = [new THREE.Vector2(shape.inner, -h), new THREE.Vector2(shape.outer, -h), new THREE.Vector2(shape.outer, h), new THREE.Vector2(shape.inner, h), new THREE.Vector2(shape.inner, -h)];
            return new THREE.LatheGeometry(pts, shape.segments ?? 48);
        }
        case 'torus':
            return new THREE.TorusGeometry(shape.radius, shape.tube, 16, 48);
        case 'sphere':
            return new THREE.SphereGeometry(shape.radius, 24, 16);
        case 'rod': {
            const len = new THREE.Vector3(...shape.to).sub(new THREE.Vector3(...shape.from)).length();
            return new THREE.CylinderGeometry(shape.radius, shape.radius, Math.max(len, 1e-4), 24);
        }
        case 'lathe': {
            const g = new THREE.LatheGeometry(
                shape.profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)),
                shape.segments ?? 64,
            );
            g.computeVertexNormals();
            return g;
        }
        case 'sweep': {
            const curve = new THREE.CatmullRomCurve3(shape.points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
            return new THREE.TubeGeometry(curve, shape.segments ?? Math.max(16, shape.points.length * 10), shape.radius, shape.radialSegments ?? 12, false);
        }
        case 'extrude': {
            // The outline is drawn in X-Z; the 2D shape uses (x, -z) so that, after turning the
            // extrusion from +Z onto +Y, the outline lands back on (x, z).
            const toShape = (pts: [number, number][]) => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
            const s = toShape(shape.outline);
            for (const h of shape.holes ?? []) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
            const bevel = Math.min(shape.bevel ?? 0, shape.depth / 2.5);
            const g = new THREE.ExtrudeGeometry(s, {
                depth: Math.max(shape.depth - 2 * bevel, 1e-4),
                bevelEnabled: bevel > 0,
                bevelThickness: bevel,
                bevelSize: bevel,
                bevelSegments: 2,
                curveSegments: shape.curveSegments ?? 12,
            });
            g.rotateX(-Math.PI / 2);
            g.translate(0, -(shape.depth - 2 * bevel) / 2, 0);
            g.computeVertexNormals();
            return g;
        }
    }
}

/** One geometry per shape record, shared by every mesh that draws it. Scene shapes are static. */
const GEOMETRY = new WeakMap<Shape, THREE.BufferGeometry>();
export function geometryFor(shape: Shape): THREE.BufferGeometry {
    let g = GEOMETRY.get(shape);
    if (!g) {
        g = buildGeometry(shape);
        GEOMETRY.set(shape, g);
    }
    return g;
}


/**
 * Frees the GPU buffers of the geometry built for these shapes. Safe while other viewers still use
 * a shape: three.js uploads a disposed geometry again the next time it is drawn.
 */
export function releaseGeometry(shapes: Iterable<Shape>): number {
    let n = 0;
    for (const s of shapes) {
        const g = GEOMETRY.get(s);
        if (g) {
            g.dispose();
            n += 1;
        }
    }
    return n;
}
