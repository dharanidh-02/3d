/**
 * Task 17 AI & Vision Lab: inspection methods and the experiment workflow. Pure functions.
 *
 * NO TRAINED MODEL IS USED ANYWHERE IN THIS LAB. The "detection" here is classical blob
 * analysis: threshold, connected regions, and a rule that names a region from its shape. Its
 * score says how well the shape fits the rule; it is not the confidence of a neural network.
 * The defect check compares an image with a reference image pixel by pixel. Both really run
 * on the pixels shown, and both can be wrong, which is part of what the lab teaches.
 */

import { absDifference, applyPipeline, findBlobs, getOperation, intersectionOverUnion, newStep, otsuLevel, sobelEdges, threshold, toGrayscale, type Blob, type Box, type OperationId, type PipelineStep, type Raster } from './image';
import { DEFECT_LABEL, REFERENCE_IMAGE_ID, getSyntheticImage, renderImage, type DefectType, type TruthObject } from './synthetic';

export const METHOD_NOTICE = 'Classical image processing, not a trained AI model. No neural network runs in this lab: regions are found by thresholding and named by a shape rule, and the score is a shape-match score.';

/* ---------------- Object detection by blob analysis ---------------- */

export interface Detection {
    label: string;
    /** How well the shape fits the rule for that label, 0 to 1. */
    score: number;
    box: Box;
    area: number;
}

interface ShapeRule {
    label: string;
    /** Share of the bounding box a perfect shape fills. */
    extent: number;
    /** Long side divided by short side. */
    aspect: number;
}

/** The parts the rule knows. Parts must lie square to the image: a turned part fills its box differently. */
export const SHAPE_RULES: ShapeRule[] = [
    { label: 'Washer', extent: Math.PI / 4, aspect: 1 },
    { label: 'Nut', extent: 1, aspect: 1 },
    { label: 'Bracket', extent: 1, aspect: 30 / 14 },
    { label: 'Wedge', extent: 0.5, aspect: 1 },
];
export const MIN_SCORE = 0.6;
export const MIN_OBJECT_AREA = 30;

export function classifyBlob(blob: Blob): { label: string; score: number } {
    const aspect = Math.max(blob.box.width, blob.box.height) / Math.min(blob.box.width, blob.box.height);
    let best = { label: 'Unknown', score: 0 };
    for (const rule of SHAPE_RULES) {
        const distance = Math.abs(blob.extent - rule.extent) / 0.25 + Math.abs(Math.log(aspect / rule.aspect)) / 0.5;
        const score = Math.max(0, Math.round((1 - distance) * 100) / 100);
        if (score > best.score) best = { label: rule.label, score };
    }
    return best.score >= MIN_SCORE ? best : { label: 'Unknown', score: best.score };
}

export interface DetectionResult {
    level: number;
    binary: Raster;
    detections: Detection[];
}

/** Finds bright regions on the dark background and names each by its shape. */
export function detectObjects(image: Raster): DetectionResult {
    const gray = toGrayscale(image);
    const level = otsuLevel(gray);
    // An image of one single grey value has no regions: there is nothing to separate.
    if (gray.data.every((v) => v === gray.data[0])) return { level, binary: threshold(gray, 256), detections: [] };
    const binary = threshold(gray, level);
    const detections = findBlobs(binary, MIN_OBJECT_AREA)
        .map((blob) => ({ ...classifyBlob(blob), box: blob.box, area: blob.area }))
        .sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
    return { level, binary, detections };
}

export interface DetectionCheck {
    truthCount: number;
    detectedCount: number;
    /** Detections with the right label on the right place. */
    correct: number;
    missed: string[];
    /** Detections that match nothing in the scene, or carry the wrong label. */
    wrong: number;
}

/** Compares detections with what the scene really contains (known, because the scene is drawn by code). */
export function checkDetections(detections: Detection[], truth: TruthObject[]): DetectionCheck {
    const used = new Set<number>();
    const missed: string[] = [];
    let correct = 0;
    for (const object of truth) {
        const i = detections.findIndex((d, index) => !used.has(index) && d.label === object.label && intersectionOverUnion(d.box, object.box) >= 0.5);
        if (i >= 0) {
            used.add(i);
            correct++;
        } else missed.push(object.label);
    }
    return { truthCount: truth.length, detectedCount: detections.length, correct, missed, wrong: detections.length - correct };
}

/* ---------------- Defect check by comparison with a reference ---------------- */

export const DIFFERENCE_LEVEL = 40;
export const MIN_DEFECT_AREA = 8;

export interface ComparisonResult {
    difference: Raster;
    regions: Blob[];
}

/** Differences between an image and the reference, after the same preprocessing of both. */
export function compareToReference(image: Raster, reference: Raster, pipeline: PipelineStep[] = [], level = DIFFERENCE_LEVEL, minArea = MIN_DEFECT_AREA): ComparisonResult {
    const difference = absDifference(applyPipeline(image, pipeline), applyPipeline(reference, pipeline));
    return { difference, regions: findBlobs(threshold(difference, level), minArea) };
}

/* ---------------- The experiment ---------------- */

export type MethodId = 'blob-analysis' | 'reference-comparison' | 'edge-view';

export const METHODS: { id: MethodId; name: string; use: string }[] = [
    { id: 'blob-analysis', name: 'Blob analysis', use: 'Finds separate bright regions, counts them and names each by its shape. For locating and counting parts.' },
    { id: 'reference-comparison', name: 'Comparison with the reference', use: 'Subtracts the image of a known good part and marks what differs. For finding defects on a part that always sits in the same place.' },
    { id: 'edge-view', name: 'Edge view', use: 'Shows the outlines in the image. For looking at fine marks such as a scratch.' },
];

export interface ExperimentResult {
    imageId: string;
    correct: boolean;
    answerText: string;
    expectedText: string;
    feedback: string;
    stepsApplied: string[];
    method: string;
    methodFinding: string;
    observation: string;
    at: string;
}

export interface VisionState {
    imageId: string;
    /** A second image shown beside the first. */
    compareId: string | null;
    pipeline: PipelineStep[];
    method: MethodId | null;
    /** The method has been run on the present image and pipeline. */
    methodRun: boolean;
    answer: string;
    observation: string;
    result: ExperimentResult | null;
    /** Why the last action was refused. */
    notice: string | null;
}

export type VisionAction =
    | { type: 'select-image'; imageId: string }
    | { type: 'set-compare'; imageId: string | null }
    | { type: 'add-step'; operationId: OperationId }
    | { type: 'set-param'; index: number; paramId: string; value: number }
    | { type: 'remove-step'; index: number }
    | { type: 'clear-pipeline' }
    | { type: 'select-method'; method: MethodId }
    | { type: 'run-method' }
    | { type: 'set-answer'; answer: string }
    | { type: 'set-observation'; text: string }
    | { type: 'submit'; at: string };

export const MAX_PIPELINE_STEPS = 6;

export const createVision = (imageId = REFERENCE_IMAGE_ID): VisionState => ({ imageId, compareId: null, pipeline: [], method: null, methodRun: false, answer: '', observation: '', result: null, notice: null });

/** A change to the image or the preprocessing makes an earlier method run and result out of date. */
const stale = (state: VisionState): VisionState => ({ ...state, methodRun: false, result: null, notice: null });

export function visionReducer(state: VisionState, action: VisionAction): VisionState {
    switch (action.type) {
        case 'select-image':
            if (!getSyntheticImage(action.imageId) || action.imageId === state.imageId) return state;
            return { ...stale(state), imageId: action.imageId, compareId: state.compareId === action.imageId ? null : state.compareId, answer: '', observation: '' };
        case 'set-compare':
            if (action.imageId !== null && (!getSyntheticImage(action.imageId) || action.imageId === state.imageId)) return state;
            return { ...state, compareId: action.imageId };
        case 'add-step':
            if (!getOperation(action.operationId)) return state;
            if (state.pipeline.length >= MAX_PIPELINE_STEPS) return { ...state, notice: `At most ${MAX_PIPELINE_STEPS} preprocessing steps.` };
            return { ...stale(state), pipeline: [...state.pipeline, newStep(action.operationId)] };
        case 'set-param': {
            const step = state.pipeline[action.index];
            const param = step && getOperation(step.operationId)!.params.find((p) => p.id === action.paramId);
            if (!step || !param || !Number.isFinite(action.value)) return state;
            const value = Math.min(param.max, Math.max(param.min, action.value));
            if (step.params[param.id] === value) return state;
            return { ...stale(state), pipeline: state.pipeline.map((s, i) => (i === action.index ? { ...s, params: { ...s.params, [param.id]: value } } : s)) };
        }
        case 'remove-step':
            return state.pipeline[action.index] ? { ...stale(state), pipeline: state.pipeline.filter((_, i) => i !== action.index) } : state;
        case 'clear-pipeline':
            return state.pipeline.length ? { ...stale(state), pipeline: [] } : state;
        case 'select-method':
            if (!METHODS.some((m) => m.id === action.method) || action.method === state.method) return state;
            return { ...stale(state), method: action.method };
        case 'run-method':
            if (!state.method) return { ...state, notice: 'Select an inspection method first.' };
            return { ...state, methodRun: true, notice: null };
        case 'set-answer':
            return state.result ? state : { ...state, answer: action.answer };
        case 'set-observation':
            return state.result ? state : { ...state, observation: action.text.slice(0, 500) };
        case 'submit': {
            if (state.result) return state;
            if (!state.methodRun) return { ...state, notice: 'Run an inspection method and review its output before you submit.' };
            const evaluation = evaluateAnswer(state.imageId, state.answer);
            if (!evaluation) return { ...state, notice: 'Give your answer before you submit.' };
            const output = getMethodOutput(state)!;
            return { ...state, notice: null, result: { imageId: state.imageId, ...evaluation, stepsApplied: state.pipeline.map((s) => getOperation(s.operationId)!.name), method: METHODS.find((m) => m.id === state.method)!.name, methodFinding: output.finding, observation: state.observation.trim(), at: action.at } };
        }
    }
}

/** The question the learner answers for an image, by its category. */
export function getQuestion(imageId: string): { kind: 'choice'; label: string; options: { id: string; label: string }[] } | { kind: 'number'; label: string } | null {
    const meta = getSyntheticImage(imageId);
    if (!meta) return null;
    if (meta.category === 'Bracket inspection') return { kind: 'choice', label: 'What is your finding for this part?', options: (Object.keys(DEFECT_LABEL) as DefectType[]).map((id) => ({ id, label: DEFECT_LABEL[id] })) };
    return { kind: 'number', label: 'How many separate parts are on the belt?' };
}

const EXPLANATION: Record<DefectType, string> = {
    none: 'Nothing on the part differs from a good part. Specks, or a darker image, belong to the picture and not to the part: an inspection has to tell the two apart.',
    scratch: 'A thin bright line crosses the plate. It is narrow, so it shows best in the comparison with the reference or in the edge view, and it can disappear when the image is made smaller.',
    'missing-component': 'The blue component is not on the plate. The comparison marks its whole area as different.',
    'misplaced-component': 'The component is present but shifted. The comparison marks both where it should be and where it is.',
    'surface-stain': 'A dark patch lies on the plate where a good part is clean.',
};

function evaluateAnswer(imageId: string, answer: string): { correct: boolean; answerText: string; expectedText: string; feedback: string } | null {
    const meta = getSyntheticImage(imageId);
    const text = answer.trim();
    if (!meta || !text) return null;
    if (meta.category === 'Bracket inspection') {
        if (!(text in DEFECT_LABEL)) return null;
        const correct = text === meta.truth.defect;
        return { correct, answerText: DEFECT_LABEL[text as DefectType], expectedText: DEFECT_LABEL[meta.truth.defect], feedback: EXPLANATION[meta.truth.defect] };
    }
    if (!Number.isFinite(Number(text))) return null;
    const expected = meta.truth.objects.length;
    const correct = Number(text) === expected;
    return { correct, answerText: `${Number(text)} parts`, expectedText: `${expected} parts`, feedback: `The scene was drawn with ${expected} parts: ${meta.truth.objects.map((o) => o.label).join(', ')}. Parts that touch form one region for blob analysis, so the count of regions can be lower than the count of parts.` };
}

export interface MethodOutput {
    method: MethodId;
    /** The picture the method produces. */
    image: Raster;
    /** Boxes to draw over the processed image. */
    boxes: { box: Box; label: string }[];
    /** One sentence saying what the method found. */
    finding: string;
    detections: Detection[];
    check: DetectionCheck | null;
    regionCount: number;
}

/** Runs the selected method on the preprocessed image. null until a method has been run. */
export function getMethodOutput(state: VisionState): MethodOutput | null {
    const original = renderImage(state.imageId);
    const meta = getSyntheticImage(state.imageId);
    if (!state.method || !state.methodRun || !original || !meta) return null;
    const processed = applyPipeline(original, state.pipeline);
    if (state.method === 'blob-analysis') {
        const r = detectObjects(processed);
        // Truth boxes are in original pixels; they compare only when the image was not resized.
        const check = processed.width === original.width && meta.category === 'Parts on a conveyor' ? checkDetections(r.detections, meta.truth.objects) : null;
        return { method: state.method, image: r.binary, boxes: r.detections.map((d) => ({ box: d.box, label: `${d.label} ${d.score.toFixed(2)}` })), finding: `${r.detections.length} region${r.detections.length === 1 ? '' : 's'} found at threshold ${r.level}: ${r.detections.map((d) => d.label).join(', ') || 'none'}.`, detections: r.detections, check, regionCount: r.detections.length };
    }
    if (state.method === 'reference-comparison') {
        const r = compareToReference(original, renderImage(REFERENCE_IMAGE_ID)!, state.pipeline);
        return { method: state.method, image: r.difference, boxes: r.regions.map((b, i) => ({ box: b.box, label: `Difference ${i + 1}` })), finding: r.regions.length ? `${r.regions.length} region${r.regions.length === 1 ? '' : 's'} differ from the reference; the largest covers ${r.regions[0].area} pixels.` : 'No region differs from the reference.', detections: [], check: null, regionCount: r.regions.length };
    }
    return { method: state.method, image: sobelEdges(processed), boxes: [], finding: 'Edge strength of the preprocessed image. Read it by eye: this view marks nothing.', detections: [], check: null, regionCount: 0 };
}

export interface WorkflowStep {
    id: string;
    title: string;
    done: boolean;
}

/** The eight steps of an experiment, each judged from the state. */
export function getWorkflow(state: VisionState, inspected: boolean): WorkflowStep[] {
    return [
        { id: 'select', title: 'Select an inspection image', done: true },
        { id: 'inspect', title: 'Inspect the original image and its details', done: inspected },
        { id: 'preprocess', title: 'Apply preprocessing', done: state.pipeline.length > 0 },
        { id: 'method', title: 'Select an inspection method', done: state.method !== null },
        { id: 'review', title: 'Run the method and review its output', done: state.methodRun },
        { id: 'identify', title: 'Identify the defect or count the objects', done: state.answer.trim() !== '' },
        { id: 'submit', title: 'Submit your observations', done: state.result !== null },
        { id: 'feedback', title: 'Read the feedback and the summary', done: state.result !== null },
    ];
}
