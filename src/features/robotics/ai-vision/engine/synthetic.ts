/**
 * Task 17 AI & Vision Lab: the synthetic image dataset. Every image is drawn by this code,
 * pixel by pixel, from a fixed seed, so the dataset is identical on every run and needs no
 * image files. Because the scenes are drawn here, what is in each image (its ground truth)
 * is known exactly.
 *
 * SYNTHETIC DATA. These are simple drawings of parts, not photographs and not renders of a
 * real camera, lens or light. Sizes are in pixels and mean nothing in millimetres.
 */

import { createRaster, type Box, type Raster } from './image';

export const IMAGE_WIDTH = 160;
export const IMAGE_HEIGHT = 120;
export const IMAGE_FORMAT = 'Synthetic RGB, 8 bits per channel, drawn in the browser';

type Rgb = [number, number, number];

/** A small deterministic random generator (mulberry32). */
function random(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const put = (image: Raster, x: number, y: number, c: Rgb) => {
    if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
    const p = (y * image.width + x) * 3;
    image.data[p] = c[0];
    image.data[p + 1] = c[1];
    image.data[p + 2] = c[2];
};
const rect = (image: Raster, b: Box, c: Rgb) => {
    for (let y = b.y; y < b.y + b.height; y++) for (let x = b.x; x < b.x + b.width; x++) put(image, x, y, c);
};
const circle = (image: Raster, cx: number, cy: number, r: number, c: Rgb) => {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(image, x, y, c);
};
/** A right-angled triangle filling the lower-left half of a box. */
const triangle = (image: Raster, b: Box, c: Rgb) => {
    for (let y = 0; y < b.height; y++) for (let x = 0; x <= Math.floor((y * (b.width - 1)) / (b.height - 1)); x++) put(image, b.x + x, b.y + y, c);
};
const line = (image: Raster, x0: number, y0: number, x1: number, y1: number, c: Rgb) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / steps);
        const y = Math.round(y0 + ((y1 - y0) * i) / steps);
        put(image, x, y, c);
        put(image, x + 1, y, c);
    }
};

const BELT: Rgb = [40, 44, 52];
const PLATE: Rgb = [170, 174, 180];
const HOLE: Rgb = [35, 35, 40];
const CHIP: Rgb = [40, 90, 200];

function background(seed: number): { image: Raster; rand: () => number } {
    const image = createRaster(IMAGE_WIDTH, IMAGE_HEIGHT, 3);
    rect(image, { x: 0, y: 0, width: IMAGE_WIDTH, height: IMAGE_HEIGHT }, BELT);
    return { image, rand: random(seed) };
}

/** Sensor noise: every value moves by up to the amplitude. */
function addNoise(image: Raster, rand: () => number, amplitude: number): void {
    for (let i = 0; i < image.data.length; i++) image.data[i] = Math.min(255, Math.max(0, image.data[i] + Math.round((rand() * 2 - 1) * amplitude)));
}

export type DefectType = 'none' | 'scratch' | 'missing-component' | 'misplaced-component' | 'surface-stain';

export const DEFECT_LABEL: Record<DefectType, string> = { none: 'No defect: the part is good', scratch: 'Surface scratch', 'missing-component': 'Missing component', 'misplaced-component': 'Component in the wrong place', 'surface-stain': 'Stain on the surface' };

export interface TruthObject {
    label: string;
    box: Box;
}

export interface SyntheticImage {
    id: string;
    name: string;
    category: 'Bracket inspection' | 'Parts on a conveyor';
    description: string;
    width: number;
    height: number;
    format: string;
    seed: number;
    lighting: string;
    /** What the scene really contains, known because the scene was drawn by code. */
    truth: { objects: TruthObject[]; defect: DefectType; defectBox: Box | null };
    draw: () => Raster;
}

const PLATE_BOX: Box = { x: 30, y: 25, width: 100, height: 70 };
const CHIP_BOX: Box = { x: 68, y: 48, width: 24, height: 24 };
const CHIP_MOVED: Box = { x: 80, y: 56, width: 24, height: 24 };
const HOLES: [number, number][] = [[42, 37], [118, 37], [42, 83], [118, 83]];

interface BracketOptions {
    defect: DefectType;
    /** Share of pixels turned to black or white specks. */
    specks?: number;
    dim?: boolean;
}

function drawBracket(seed: number, options: BracketOptions): Raster {
    const { image, rand } = background(seed);
    rect(image, PLATE_BOX, PLATE);
    for (const [x, y] of HOLES) circle(image, x, y, 5, HOLE);
    if (options.defect !== 'missing-component') rect(image, options.defect === 'misplaced-component' ? CHIP_MOVED : CHIP_BOX, CHIP);
    if (options.defect === 'scratch') line(image, 98, 45, 112, 72, [235, 235, 240]);
    if (options.defect === 'surface-stain') circle(image, 52, 60, 7, [105, 98, 90]);
    addNoise(image, rand, 3);
    if (options.specks) {
        for (let i = 0; i < image.width * image.height; i++) {
            if (rand() >= options.specks) continue;
            const v = rand() < 0.5 ? 0 : 255;
            put(image, i % image.width, Math.floor(i / image.width), [v, v, v]);
        }
    }
    // Under-exposure: every value is pulled toward dark.
    if (options.dim) for (let i = 0; i < image.data.length; i++) image.data[i] = Math.round(image.data[i] * 0.4 + 12);
    return image;
}

const BRACKET_OBJECTS: TruthObject[] = [{ label: 'Bracket plate', box: PLATE_BOX }];
const bracket = (id: string, name: string, description: string, seed: number, options: BracketOptions, defectBox: Box | null = null): SyntheticImage => ({ id, name, category: 'Bracket inspection', description, width: IMAGE_WIDTH, height: IMAGE_HEIGHT, format: IMAGE_FORMAT, seed, lighting: options.dim ? 'Under-exposed' : 'Even', truth: { objects: BRACKET_OBJECTS, defect: options.defect, defectBox }, draw: () => drawBracket(seed, options) });

type PartKind = 'Washer' | 'Nut' | 'Bracket' | 'Wedge';
const PART_COLOUR: Record<PartKind, Rgb> = { Washer: [200, 200, 205], Nut: [190, 160, 70], Bracket: [150, 170, 190], Wedge: [200, 90, 80] };
const PART_SIZE: Record<PartKind, [number, number]> = { Washer: [19, 19], Nut: [16, 16], Bracket: [30, 14], Wedge: [20, 20] };

function conveyor(id: string, name: string, description: string, seed: number, parts: [PartKind, number, number][]): SyntheticImage {
    const objects: TruthObject[] = parts.map(([kind, x, y]) => ({ label: kind, box: { x, y, width: PART_SIZE[kind][0], height: PART_SIZE[kind][1] } }));
    return {
        id, name, category: 'Parts on a conveyor', description, width: IMAGE_WIDTH, height: IMAGE_HEIGHT, format: IMAGE_FORMAT, seed, lighting: 'Even', truth: { objects, defect: 'none', defectBox: null },
        draw: () => {
            const { image, rand } = background(seed);
            for (const o of objects) {
                const c = PART_COLOUR[o.label as PartKind];
                if (o.label === 'Washer') circle(image, o.box.x + 9, o.box.y + 9, 9, c);
                else if (o.label === 'Wedge') triangle(image, o.box, c);
                else rect(image, o.box, c);
            }
            addNoise(image, rand, 3);
            return image;
        },
    };
}

export const REFERENCE_IMAGE_ID = 'bracket-good';

export const SYNTHETIC_IMAGES: SyntheticImage[] = [
    bracket('bracket-good', 'Bracket A: reference', 'A good bracket: plate, four holes and the blue component in its place. Used as the reference for comparison.', 101, { defect: 'none' }),
    bracket('bracket-good-2', 'Bracket B', 'Another bracket from the same fixture.', 102, { defect: 'none' }),
    bracket('bracket-scratch', 'Bracket C', 'A bracket from the same fixture.', 103, { defect: 'scratch' }, { x: 98, y: 45, width: 16, height: 28 }),
    bracket('bracket-missing', 'Bracket D', 'A bracket from the same fixture.', 104, { defect: 'missing-component' }, CHIP_BOX),
    bracket('bracket-misplaced', 'Bracket E', 'A bracket from the same fixture.', 105, { defect: 'misplaced-component' }, { x: 68, y: 48, width: 36, height: 32 }),
    bracket('bracket-stain', 'Bracket F', 'A bracket from the same fixture.', 106, { defect: 'surface-stain' }, { x: 45, y: 53, width: 15, height: 15 }),
    bracket('bracket-noisy', 'Bracket G: noisy image', 'The image has isolated black and white specks, as from a faulty sensor or cable.', 107, { defect: 'none', specks: 0.02 }),
    bracket('bracket-dim', 'Bracket H: dim image', 'The light was too weak when this image was taken.', 108, { defect: 'none', dim: true }),
    conveyor('conveyor-1', 'Conveyor scene 1', 'Four different parts, well separated.', 201, [['Washer', 20, 20], ['Nut', 70, 24], ['Bracket', 110, 22], ['Wedge', 40, 76]]),
    conveyor('conveyor-2', 'Conveyor scene 2', 'Five parts: two washers, two nuts and a bracket.', 202, [['Washer', 14, 16], ['Washer', 120, 84], ['Nut', 60, 20], ['Nut', 30, 80], ['Bracket', 80, 56]]),
    conveyor('conveyor-3', 'Conveyor scene 3', 'Three parts. Two of them touch each other.', 203, [['Washer', 20, 30], ['Nut', 80, 50], ['Bracket', 96, 51]]),
];

export const IMAGE_CATEGORIES = ['Bracket inspection', 'Parts on a conveyor'] as const;
export const getSyntheticImage = (id: string): SyntheticImage | undefined => SYNTHETIC_IMAGES.find((i) => i.id === id);

const cache = new Map<string, Raster>();
/** The pixels of an image, drawn on first use. null for an unknown id. */
export function renderImage(id: string): Raster | null {
    const meta = getSyntheticImage(id);
    if (!meta) return null;
    let image = cache.get(id);
    if (!image) {
        image = meta.draw();
        cache.set(id, image);
    }
    return image;
}
