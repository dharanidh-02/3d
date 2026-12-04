/**
 * Task 17 AI & Vision Lab: image processing. Pure functions on pixel arrays, no canvas and no
 * library, so the same code runs in the browser and in the tests.
 *
 * These are the classical operations of a machine-vision tool, written plainly for teaching.
 * They really transform the pixels they are given; nothing here is a stored result.
 */

export interface Raster {
    width: number;
    height: number;
    /** 3: red, green, blue per pixel. 1: one grey value per pixel. Values 0 to 255. */
    channels: 1 | 3;
    data: Uint8Array;
}

export const createRaster = (width: number, height: number, channels: 1 | 3, fill = 0): Raster => ({ width, height, channels, data: new Uint8Array(width * height * channels).fill(fill) });
const clamp8 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** Grey value from colour by the usual luminance weights. A grey image is returned unchanged. */
export function toGrayscale(image: Raster): Raster {
    if (image.channels === 1) return image;
    const out = createRaster(image.width, image.height, 1);
    for (let i = 0, p = 0; i < out.data.length; i++, p += 3) out.data[i] = clamp8(0.299 * image.data[p] + 0.587 * image.data[p + 1] + 0.114 * image.data[p + 2]);
    return out;
}

/** Applies a function to every channel of every pixel, using its neighbourhood. */
function mapChannels(image: Raster, fn: (get: (x: number, y: number) => number, x: number, y: number) => number): Raster {
    const { width, height, channels } = image;
    const out = createRaster(width, height, channels);
    for (let c = 0; c < channels; c++) {
        // Coordinates outside the image take the nearest edge pixel.
        const get = (x: number, y: number) => image.data[(Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * channels + c];
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out.data[(y * width + x) * channels + c] = clamp8(fn(get, x, y));
    }
    return out;
}

/** Scales the image by averaging blocks of pixels (factor below 1 makes it smaller). */
export function resize(image: Raster, factor: number): Raster {
    const f = Math.min(1, Math.max(0.1, factor));
    const width = Math.max(1, Math.round(image.width * f));
    const height = Math.max(1, Math.round(image.height * f));
    const out = createRaster(width, height, image.channels);
    for (let y = 0; y < height; y++) {
        const y0 = Math.floor((y * image.height) / height);
        const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * image.height) / height));
        for (let x = 0; x < width; x++) {
            const x0 = Math.floor((x * image.width) / width);
            const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * image.width) / width));
            for (let c = 0; c < image.channels; c++) {
                let sum = 0;
                for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) sum += image.data[(yy * image.width + xx) * image.channels + c];
                out.data[(y * width + x) * image.channels + c] = clamp8(sum / ((y1 - y0) * (x1 - x0)));
            }
        }
    }
    return out;
}

/** Grey image with every pixel at or above the level white and the rest black. */
export function threshold(image: Raster, level: number, invert = false): Raster {
    const gray = toGrayscale(image);
    const out = createRaster(gray.width, gray.height, 1);
    for (let i = 0; i < out.data.length; i++) out.data[i] = gray.data[i] >= level !== invert ? 255 : 0;
    return out;
}

export function histogram(image: Raster): number[] {
    const counts = new Array<number>(256).fill(0);
    const gray = toGrayscale(image);
    for (let i = 0; i < gray.data.length; i++) counts[gray.data[i]]++;
    return counts;
}

/** The threshold that best separates the grey values into two groups (Otsu's method). */
export function otsuLevel(image: Raster): number {
    const counts = histogram(image);
    const total = counts.reduce((a, b) => a + b, 0);
    const sumAll = counts.reduce((sum, n, v) => sum + n * v, 0);
    let below = 0;
    let sumBelow = 0;
    let best = 0;
    let bestVariance = -1;
    for (let level = 0; level < 256; level++) {
        below += counts[level];
        if (below === 0 || below === total) continue;
        sumBelow += level * counts[level];
        const meanBelow = sumBelow / below;
        const meanAbove = (sumAll - sumBelow) / (total - below);
        const variance = below * (total - below) * (meanBelow - meanAbove) ** 2;
        if (variance > bestVariance) {
            bestVariance = variance;
            best = level + 1;
        }
    }
    return best;
}

/** Median filter: each pixel becomes the middle value of its neighbourhood. Removes isolated specks. */
export function medianFilter(image: Raster, size: 3 | 5 = 3): Raster {
    const r = (size - 1) / 2;
    const window = new Array<number>(size * size);
    return mapChannels(image, (get, x, y) => {
        let n = 0;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) window[n++] = get(x + dx, y + dy);
        window.sort((a, b) => a - b);
        return window[(window.length - 1) / 2];
    });
}

/** Mean filter: each pixel becomes the average of its neighbourhood. */
export function boxBlur(image: Raster, size: 3 | 5 = 3): Raster {
    const r = (size - 1) / 2;
    return mapChannels(image, (get, x, y) => {
        let sum = 0;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) sum += get(x + dx, y + dy);
        return sum / (size * size);
    });
}

/** Sobel edge strength of the grey image: bright where the grey value changes quickly. */
export function sobelEdges(image: Raster): Raster {
    return mapChannels(toGrayscale(image), (get, x, y) => {
        const gx = get(x + 1, y - 1) + 2 * get(x + 1, y) + get(x + 1, y + 1) - get(x - 1, y - 1) - 2 * get(x - 1, y) - get(x - 1, y + 1);
        const gy = get(x - 1, y + 1) + 2 * get(x, y + 1) + get(x + 1, y + 1) - get(x - 1, y - 1) - 2 * get(x, y - 1) - get(x + 1, y - 1);
        return Math.hypot(gx, gy) / 4;
    });
}

/** Multiplies the distance of every value from mid-grey by the gain, then adds the brightness. */
export function adjustContrast(image: Raster, gain: number, brightness = 0): Raster {
    const out = createRaster(image.width, image.height, image.channels);
    for (let i = 0; i < out.data.length; i++) out.data[i] = clamp8((image.data[i] - 128) * gain + 128 + brightness);
    return out;
}

/** Sharpening: adds back the difference between the image and its blurred copy. */
export function sharpen(image: Raster, amount: number): Raster {
    const blurred = boxBlur(image, 3);
    const out = createRaster(image.width, image.height, image.channels);
    for (let i = 0; i < out.data.length; i++) out.data[i] = clamp8(image.data[i] + amount * (image.data[i] - blurred.data[i]));
    return out;
}

/** Absolute difference of two grey images of the same size. */
export function absDifference(a: Raster, b: Raster): Raster {
    const ga = toGrayscale(a);
    const gb = toGrayscale(b);
    if (ga.width !== gb.width || ga.height !== gb.height) throw new Error('The two images differ in size.');
    const out = createRaster(ga.width, ga.height, 1);
    for (let i = 0; i < out.data.length; i++) out.data[i] = Math.abs(ga.data[i] - gb.data[i]);
    return out;
}

export interface ImageStats {
    min: number;
    max: number;
    mean: number;
}

export function stats(image: Raster): ImageStats {
    const gray = toGrayscale(image);
    let min = 255;
    let max = 0;
    let sum = 0;
    for (let i = 0; i < gray.data.length; i++) {
        const v = gray.data[i];
        if (v < min) min = v;
        if (v > max) max = v;
        sum += v;
    }
    return { min, max, mean: Math.round((sum / gray.data.length) * 10) / 10 };
}

/* ---------------- Connected regions ---------------- */

export interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Blob {
    box: Box;
    /** Number of pixels. */
    area: number;
    /** Centre of mass. */
    cx: number;
    cy: number;
    /** Share of its bounding box that the region fills. */
    extent: number;
}

/** The connected white regions of a black-and-white image (4-neighbour), largest first. */
export function findBlobs(binary: Raster, minArea = 1): Blob[] {
    const { width, height } = binary;
    const seen = new Uint8Array(width * height);
    const blobs: Blob[] = [];
    const stack: number[] = [];
    for (let start = 0; start < seen.length; start++) {
        if (seen[start] || binary.data[start] === 0) continue;
        let minX = width;
        let maxX = 0;
        let minY = height;
        let maxY = 0;
        let area = 0;
        let sx = 0;
        let sy = 0;
        seen[start] = 1;
        stack.push(start);
        while (stack.length) {
            const i = stack.pop()!;
            const x = i % width;
            const y = (i - x) / width;
            area++;
            sx += x;
            sy += y;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            const visit = (j: number) => {
                if (!seen[j] && binary.data[j] !== 0) {
                    seen[j] = 1;
                    stack.push(j);
                }
            };
            if (x > 0) visit(i - 1);
            if (x < width - 1) visit(i + 1);
            if (y > 0) visit(i - width);
            if (y < height - 1) visit(i + width);
        }
        if (area < minArea) continue;
        const box = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
        blobs.push({ box, area, cx: Math.round((sx / area) * 10) / 10, cy: Math.round((sy / area) * 10) / 10, extent: Math.round((area / (box.width * box.height)) * 1000) / 1000 });
    }
    return blobs.sort((a, b) => b.area - a.area || a.box.y - b.box.y || a.box.x - b.box.x);
}

/** Overlap of two boxes as a share of their union (0 to 1). */
export function intersectionOverUnion(a: Box, b: Box): number {
    const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    if (w <= 0 || h <= 0) return 0;
    const inter = w * h;
    return inter / (a.width * a.height + b.width * b.height - inter);
}

/* ---------------- The preprocessing operations offered to the learner ---------------- */

export type OperationId = 'grayscale' | 'resize' | 'threshold' | 'noise-reduction' | 'edges' | 'contrast' | 'enhance';

export interface OperationParam {
    id: string;
    label: string;
    min: number;
    max: number;
    step: number;
    initial: number;
    unit: string;
}

export interface OperationDef {
    id: OperationId;
    name: string;
    purpose: string;
    params: OperationParam[];
    apply: (image: Raster, params: Record<string, number>) => Raster;
}

export const OPERATIONS: OperationDef[] = [
    { id: 'grayscale', name: 'Grayscale conversion', purpose: 'Reduces colour to brightness. Most inspection tools work on one grey value per pixel, which is faster and enough when colour carries no information.', params: [], apply: (image) => toGrayscale(image) },
    { id: 'resize', name: 'Image resizing', purpose: 'Makes the image smaller by averaging pixels. Processing is faster, but details smaller than the new pixel size are lost.', params: [{ id: 'factor', label: 'Scale', min: 0.25, max: 1, step: 0.25, initial: 0.5, unit: 'x' }], apply: (image, p) => resize(image, p.factor) },
    { id: 'threshold', name: 'Thresholding', purpose: 'Turns the image into black and white at one grey level, so that parts and background become separate regions that can be counted and measured.', params: [{ id: 'level', label: 'Level', min: 0, max: 255, step: 1, initial: 128, unit: '' }], apply: (image, p) => threshold(image, p.level) },
    { id: 'noise-reduction', name: 'Noise reduction', purpose: 'A median filter replaces each pixel by the middle value of its neighbourhood. Isolated specks disappear while edges stay sharp.', params: [{ id: 'size', label: 'Neighbourhood', min: 3, max: 5, step: 2, initial: 3, unit: 'px' }], apply: (image, p) => medianFilter(image, p.size === 5 ? 5 : 3) },
    { id: 'edges', name: 'Edge detection', purpose: 'Shows where brightness changes quickly: the outlines of parts and of defects. Edge tools are used to locate and measure.', params: [], apply: (image) => sobelEdges(image) },
    { id: 'contrast', name: 'Contrast adjustment', purpose: 'Spreads the grey values apart (or together) around mid-grey, so that a dim, flat image uses the full range before it is thresholded.', params: [{ id: 'gain', label: 'Gain', min: 0.5, max: 3, step: 0.1, initial: 1.5, unit: 'x' }, { id: 'brightness', label: 'Brightness', min: -100, max: 100, step: 5, initial: 0, unit: '' }], apply: (image, p) => adjustContrast(image, p.gain, p.brightness) },
    { id: 'enhance', name: 'Image enhancement (sharpening)', purpose: 'Strengthens fine detail by adding back the difference between the image and a blurred copy. It also strengthens noise.', params: [{ id: 'amount', label: 'Amount', min: 0, max: 3, step: 0.25, initial: 1, unit: 'x' }], apply: (image, p) => sharpen(image, p.amount) },
];

export const getOperation = (id: string): OperationDef | undefined => OPERATIONS.find((o) => o.id === id);

export interface PipelineStep {
    operationId: OperationId;
    params: Record<string, number>;
}

/** A new step with the starting parameters of its operation. */
export function newStep(operationId: OperationId): PipelineStep {
    return { operationId, params: Object.fromEntries(getOperation(operationId)!.params.map((p) => [p.id, p.initial])) };
}

/** Applies the steps in order. Parameters outside their range are brought back into it. */
export function applyPipeline(image: Raster, steps: PipelineStep[]): Raster {
    return steps.reduce((current, step) => {
        const op = getOperation(step.operationId);
        if (!op) return current;
        const params = Object.fromEntries(op.params.map((p) => [p.id, Math.min(p.max, Math.max(p.min, Number.isFinite(step.params[p.id]) ? step.params[p.id] : p.initial))]));
        return op.apply(current, params);
    }, image);
}
