/**
 * Teardown module: block schematic.
 *
 * Where no 3D asset exists, the parts of a node are laid out as labelled blocks and projected
 * to 2D, so rotate, zoom, isolate and explode are real operations on a drawn model. It is a
 * schematic: block sizes and positions are a layout, not the size or position of real parts,
 * and no dimension is shown to the learner. Also used by the Industry Map object viewer.
 */

export interface Block {
    id: string;
    label: string;
    /** Centre of the block in model units. Y is up. */
    centre: [number, number, number];
    size: [number, number, number];
}

export interface BlockCamera {
    azimuthDeg: number;
    elevationDeg: number;
    distance: number;
}

export interface ProjectedFace {
    blockId: string;
    /** 0 = top, 1 = side facing left/right, 2 = side facing front/back. Used for shading only. */
    kind: 0 | 1 | 2;
    points: [number, number][];
}

export interface ProjectedBlock {
    blockId: string;
    label: string;
    /** Screen position of the block centre. */
    x: number;
    y: number;
    depth: number;
    faces: ProjectedFace[];
}

export interface Projection {
    width: number;
    height: number;
    /** Back-to-front, ready to draw in order. */
    blocks: ProjectedBlock[];
}

const GAP = 0.35;
const SIZE: [number, number, number] = [1, 0.7, 1];

export const blockId = (index: number) => `part-${index + 1}`;

/** Lays the parts out on a square grid, in the order given, centred on the origin. */
export function layoutBlocks(labels: string[]): Block[] {
    const n = labels.length;
    if (!n) return [];
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    const stepX = SIZE[0] + GAP;
    const stepZ = SIZE[2] + GAP;
    return labels.map((label, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        return {
            id: blockId(i),
            label,
            centre: [(col - (cols - 1) / 2) * stepX, 0, (row - (rows - 1) / 2) * stepZ],
            size: SIZE,
        };
    });
}

/** Explode needs at least two parts to separate. */
export function canExplode(blocks: Block[]): boolean {
    return blocks.length > 1;
}

/**
 * Centre of a block at an explode factor of 0 (assembled) to 1 (fully apart). Each block moves
 * away from the model centre along the line through its own centre, and alternate blocks lift.
 */
export function explodedCentre(block: Block, index: number, factor: number): [number, number, number] {
    const f = Math.min(1, Math.max(0, factor));
    const [x, y, z] = block.centre;
    return [x * (1 + 0.9 * f), y + (index % 2 === 0 ? 0.55 : -0.15) * f, z * (1 + 0.9 * f)];
}

function rotate(p: [number, number, number], camera: BlockCamera): [number, number, number] {
    const az = (camera.azimuthDeg * Math.PI) / 180;
    const el = (camera.elevationDeg * Math.PI) / 180;
    const x1 = p[0] * Math.cos(az) - p[2] * Math.sin(az);
    const z1 = p[0] * Math.sin(az) + p[2] * Math.cos(az);
    const y2 = p[1] * Math.cos(el) - z1 * Math.sin(el);
    const z2 = p[1] * Math.sin(el) + z1 * Math.cos(el);
    return [x1, y2, z2];
}

/** Each face: four corner signs and the outward normal. */
const FACES: { kind: 0 | 1 | 2; normal: [number, number, number]; corners: [number, number, number][] }[] = [
    { kind: 0, normal: [0, 1, 0], corners: [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]] },
    { kind: 0, normal: [0, -1, 0], corners: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
    { kind: 1, normal: [1, 0, 0], corners: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] },
    { kind: 1, normal: [-1, 0, 0], corners: [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1]] },
    { kind: 2, normal: [0, 0, 1], corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
    { kind: 2, normal: [0, 0, -1], corners: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]] },
];

export const REFERENCE_DISTANCE = 3;

/**
 * Orthographic projection of the visible blocks. The camera looks at the origin; a smaller
 * distance gives a larger picture. Faces that point away from the camera are dropped and blocks
 * are returned back-to-front.
 */
export function projectBlocks(blocks: Block[], camera: BlockCamera, explodeFactor: number, hiddenIds: string[], viewport: { width: number; height: number }): Projection {
    const extent = Math.max(2.4, ...blocks.map((b) => Math.hypot(b.centre[0], b.centre[2]) + 1));
    const scale = (Math.min(viewport.width, viewport.height) / (extent * 1.8)) * (REFERENCE_DISTANCE / camera.distance);
    const cx = viewport.width / 2;
    const cy = viewport.height / 2;
    const out: ProjectedBlock[] = [];
    blocks.forEach((block, index) => {
        if (hiddenIds.includes(block.id)) return;
        const c = explodedCentre(block, index, explodeFactor);
        const rc = rotate(c, camera);
        const faces: ProjectedFace[] = [];
        for (const face of FACES) {
            if (rotate(face.normal, camera)[2] <= 0.0001) continue;
            const points = face.corners.map((s): [number, number] => {
                const p = rotate([c[0] + (s[0] * block.size[0]) / 2, c[1] + (s[1] * block.size[1]) / 2, c[2] + (s[2] * block.size[2]) / 2], camera);
                return [cx + p[0] * scale, cy - p[1] * scale];
            });
            faces.push({ blockId: block.id, kind: face.kind, points });
        }
        out.push({ blockId: block.id, label: block.label, x: cx + rc[0] * scale, y: cy - rc[1] * scale, depth: rc[2], faces });
    });
    out.sort((a, b) => a.depth - b.depth);
    return { width: viewport.width, height: viewport.height, blocks: out };
}
