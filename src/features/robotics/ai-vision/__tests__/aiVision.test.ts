import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { getModuleModes } from '../../ui/modes';
import {
    BrowserProgressStore,
    CHANGES,
    DEFECT_LABEL,
    FAILING_SCENARIO_IDS,
    FRAME_MS,
    GRASP_CANDIDATES,
    GRASP_NOTICE,
    GRASP_SCENARIOS,
    IMAGE_HEIGHT,
    IMAGE_WIDTH,
    LAB_LIMITS,
    LAB_NOTES,
    METHOD_NOTICE,
    OPERATIONS,
    OUTCOMES,
    REFERENCE_IMAGE_ID,
    STAGES,
    SYNTHETIC_IMAGES,
    absDifference,
    adjustContrast,
    applyPipeline,
    boxBlur,
    checkDetections,
    checkFix,
    checkGraspPoint,
    checkPrediction,
    classifyBlob,
    compareToReference,
    computeGraspRun,
    createPlayback,
    createRaster,
    createVision,
    detectObjects,
    emptyProgress,
    evaluateGrasp,
    findBlobs,
    getGraspRun,
    getGraspScenario,
    getMethodOutput,
    getModuleLinks,
    getQuestion,
    getSyntheticImage,
    getWorkflow,
    histogram,
    intersectionOverUnion,
    medianFilter,
    newStep,
    otsuLevel,
    parseStoredProgress,
    playbackReducer,
    progressReducer,
    renderImage,
    resize,
    sharpen,
    sobelEdges,
    stats,
    summarise,
    threshold,
    toGrayscale,
    tryChanges,
    visionReducer,
    type PlaybackAction,
    type PlaybackState,
    type Raster,
    type VisionAction,
    type VisionState,
} from '../index';

const ROOT = process.cwd();
const FEATURE = join(ROOT, 'src', 'features', 'robotics', 'ai-vision');
const AT = '2026-12-02T10:00:00.000Z';

const gray = (width: number, height: number, values: number[]): Raster => ({ width, height, channels: 1, data: Uint8Array.from(values) });
const img = (id: string): Raster => renderImage(id)!;
const vision = (state: VisionState, ...actions: VisionAction[]): VisionState => actions.reduce(visionReducer, state);
const play = (state: PlaybackState, ...actions: PlaybackAction[]): PlaybackState => actions.reduce(playbackReducer, state);

function researchPages(): Map<number, string> {
    const file = join(ROOT, 'docs', 'research', 'Sector Research — Robotics, Physical AI & Industrial Automation.txt');
    const pages = new Map<number, string>();
    let buffer: string[] = [];
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        buffer.push(line);
        const m = line.match(/Page (\d+) of 105/);
        if (m) {
            pages.set(Number(m[1]), buffer.join('\n'));
            buffer = [];
        }
    }
    return pages;
}

describe('Task 17 AI & Vision Lab', () => {
    it('1. the synthetic dataset is generated, described and reproducible', () => {
        assert.equal(SYNTHETIC_IMAGES.length, 11);
        assert.deepEqual([...new Set(SYNTHETIC_IMAGES.map((i) => i.category))], ['Bracket inspection', 'Parts on a conveyor']);
        assert.equal(new Set(SYNTHETIC_IMAGES.map((i) => i.id)).size, 11);
        for (const meta of SYNTHETIC_IMAGES) {
            const image = img(meta.id);
            assert.deepEqual([image.width, image.height, image.channels, image.data.length], [IMAGE_WIDTH, IMAGE_HEIGHT, 3, IMAGE_WIDTH * IMAGE_HEIGHT * 3], meta.id);
            assert.deepEqual([meta.width, meta.height], [160, 120]);
            assert.match(meta.format, /^Synthetic/);
            assert.ok(meta.name && meta.description && meta.lighting && meta.seed > 0);
            // Drawn again from its seed, an image is identical; the cached copy is the same object.
            assert.deepEqual(meta.draw().data, image.data, `${meta.id} is reproducible`);
            assert.equal(renderImage(meta.id), image);
            assert.ok(meta.truth.defect in DEFECT_LABEL);
            assert.equal(meta.truth.defect === 'none', meta.truth.defectBox === null, meta.id);
        }
        assert.deepEqual(SYNTHETIC_IMAGES.filter((i) => i.truth.defect !== 'none').map((i) => i.truth.defect), ['scratch', 'missing-component', 'misplaced-component', 'surface-stain']);
        // The names do not give the answer away.
        for (const meta of SYNTHETIC_IMAGES.filter((i) => i.truth.defect !== 'none')) assert.ok(!/scratch|missing|misplaced|stain|defect/i.test(`${meta.name} ${meta.description}`), meta.id);
        assert.notDeepEqual(img('bracket-good').data, img('bracket-good-2').data, 'two good parts differ in their noise');
        assert.equal(renderImage('nope'), null);
        assert.equal(getSyntheticImage('nope'), undefined);
    });

    it('2. grayscale, resize and threshold on known pixels', () => {
        const rgb: Raster = { width: 2, height: 1, channels: 3, data: Uint8Array.from([255, 0, 0, 0, 255, 0]) };
        assert.deepEqual(Array.from(toGrayscale(rgb).data), [76, 150], 'luminance weights 0.299, 0.587, 0.114');
        assert.equal(toGrayscale(toGrayscale(rgb)).channels, 1);
        const four = gray(4, 2, [0, 100, 200, 40, 20, 80, 240, 0]);
        assert.deepEqual(Array.from(resize(four, 0.5).data), [50, 120], 'each output pixel is the mean of a 2 by 2 block');
        assert.deepEqual([resize(img('bracket-good'), 0.25).width, resize(img('bracket-good'), 0.25).height], [40, 30]);
        assert.equal(resize(four, 5).width, 4, 'the factor is limited to 1');
        assert.deepEqual(Array.from(threshold(four, 100).data), [0, 255, 255, 0, 0, 0, 255, 0], 'at or above the level is white');
        assert.deepEqual(Array.from(threshold(four, 100, true).data), [255, 0, 0, 255, 255, 255, 0, 255]);
        assert.equal(histogram(four).reduce((a, b) => a + b, 0), 8);
        assert.equal(histogram(four)[0], 2);
        // Otsu separates two groups of values.
        const two = gray(4, 1, [10, 12, 200, 205]);
        const level = otsuLevel(two);
        assert.ok(level > 12 && level <= 200, `level ${level}`);
        assert.deepEqual(Array.from(threshold(two, level).data), [0, 0, 255, 255]);
        assert.deepEqual(stats(four), { min: 0, max: 240, mean: 85 });
    });

    it('3. noise reduction, edges, contrast and sharpening on known pixels', () => {
        // One white speck on black disappears under the median, and is only spread out by the mean.
        const speck = gray(3, 3, [0, 0, 0, 0, 255, 0, 0, 0, 0]);
        assert.deepEqual(Array.from(medianFilter(speck).data), [0, 0, 0, 0, 0, 0, 0, 0, 0]);
        assert.equal(boxBlur(speck).data[4], 28);
        // A step edge survives the median.
        const edge = gray(4, 3, [0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255]);
        assert.deepEqual(Array.from(medianFilter(edge).data), Array.from(edge.data));
        // Sobel: strong at the step, zero in flat areas.
        const e = sobelEdges(edge);
        assert.deepEqual(Array.from(e.data.slice(4, 8)), [0, 255, 255, 0]);
        assert.equal(sobelEdges(gray(3, 3, new Array(9).fill(90))).data.every((v) => v === 0), true);
        // Contrast about mid-grey, limited to 0..255.
        assert.deepEqual(Array.from(adjustContrast(gray(4, 1, [128, 100, 156, 10]), 2).data), [128, 72, 184, 0]);
        assert.deepEqual(Array.from(adjustContrast(gray(2, 1, [100, 250]), 1, 20).data), [120, 255]);
        // Sharpening leaves a flat image alone and raises the speck's surroundings contrast.
        assert.deepEqual(Array.from(sharpen(gray(3, 3, new Array(9).fill(90)), 2).data), new Array(9).fill(90));
        assert.equal(sharpen(gray(3, 3, [100, 100, 100, 100, 160, 100, 100, 100, 100]), 1).data[4] > 160, true);
        assert.deepEqual(Array.from(absDifference(gray(2, 1, [10, 200]), gray(2, 1, [50, 180])).data), [40, 20]);
        assert.throws(() => absDifference(gray(2, 1, [0, 0]), gray(1, 1, [0])));
        // On the dataset: the specks of the noisy image are gone after the median.
        const noisy = img('bracket-noisy');
        assert.deepEqual([stats(noisy).min, stats(noisy).max], [0, 255]);
        const cleaned = medianFilter(noisy);
        assert.ok(stats(cleaned).max < 200 && stats(cleaned).min > 20, JSON.stringify(stats(cleaned)));
    });

    it('4. the preprocessing operations and the pipeline really transform the image', () => {
        assert.deepEqual(OPERATIONS.map((o) => o.name), ['Grayscale conversion', 'Image resizing', 'Thresholding', 'Noise reduction', 'Edge detection', 'Contrast adjustment', 'Image enhancement (sharpening)']);
        const original = img('bracket-scratch');
        for (const op of OPERATIONS) {
            assert.ok(op.purpose.length > 40, op.id);
            const out = applyPipeline(original, [newStep(op.id)]);
            assert.notDeepEqual(Array.from(out.data.slice(0, 4000)), Array.from(original.data.slice(0, 4000)), `${op.id} changes the pixels`);
            assert.notEqual(out, original);
        }
        assert.equal(applyPipeline(original, []), original, 'no step, no change');
        // Order matters.
        const a = applyPipeline(original, [newStep('threshold'), newStep('edges')]);
        const b = applyPipeline(original, [newStep('edges'), newStep('threshold')]);
        assert.notDeepEqual(a.data, b.data);
        // Parameters change the output, and are limited to their range.
        const low = applyPipeline(original, [{ operationId: 'threshold', params: { level: 60 } }]);
        const high = applyPipeline(original, [{ operationId: 'threshold', params: { level: 200 } }]);
        assert.ok(stats(low).mean > stats(high).mean);
        assert.deepEqual(applyPipeline(original, [{ operationId: 'threshold', params: { level: 9999 } }]).data, applyPipeline(original, [{ operationId: 'threshold', params: { level: 255 } }]).data);
        assert.deepEqual(applyPipeline(original, [{ operationId: 'contrast', params: { gain: Number.NaN, brightness: 0 } }]).data, applyPipeline(original, [newStep('contrast')]).data);
        assert.deepEqual(newStep('contrast').params, { gain: 1.5, brightness: 0 });
        // The input is never modified.
        const copy = Uint8Array.from(original.data);
        applyPipeline(original, OPERATIONS.map((o) => newStep(o.id)));
        assert.deepEqual(original.data, copy);
    });

    it('5. connected regions and the shape rule', () => {
        const binary = gray(6, 4, [255, 255, 0, 0, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0].map((v) => v));
        const blobs = findBlobs(binary);
        assert.deepEqual(blobs.map((b) => [b.area, b.box.x, b.box.y, b.box.width, b.box.height, b.extent]), [[4, 0, 0, 2, 2, 1], [2, 4, 1, 1, 2, 1]]);
        assert.deepEqual([blobs[0].cx, blobs[0].cy], [0.5, 0.5]);
        assert.equal(findBlobs(binary, 3).length, 1, 'small regions are dropped');
        assert.deepEqual(findBlobs(gray(2, 2, [255, 0, 0, 255])).length, 2, 'diagonal pixels are not joined');
        assert.equal(intersectionOverUnion({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 0, width: 10, height: 10 }), 1 / 3);
        assert.equal(intersectionOverUnion({ x: 0, y: 0, width: 4, height: 4 }, { x: 10, y: 10, width: 4, height: 4 }), 0);
        const blob = (width: number, height: number, extent: number) => ({ box: { x: 0, y: 0, width, height }, area: 0, cx: 0, cy: 0, extent });
        assert.deepEqual(classifyBlob(blob(16, 16, 1)), { label: 'Nut', score: 1 });
        assert.deepEqual(classifyBlob(blob(30, 14, 1)), { label: 'Bracket', score: 1 });
        assert.equal(classifyBlob(blob(14, 30, 1)).label, 'Bracket', 'the long side may be either way');
        assert.equal(classifyBlob(blob(20, 20, 0.5)).label, 'Wedge');
        assert.equal(classifyBlob(blob(19, 19, 0.785)).label, 'Washer');
        assert.equal(classifyBlob(blob(100, 70, 0.9)).label, 'Unknown', 'a shape the rule does not know is not forced into a class');
    });

    it('6. object detection: computed on the pixels, right on clean scenes and wrong on touching parts', () => {
        const one = detectObjects(img('conveyor-1'));
        assert.deepEqual(one.detections.map((d) => d.label), ['Washer', 'Bracket', 'Nut', 'Wedge']);
        assert.deepEqual(one.detections.map((d) => d.box), getSyntheticImage('conveyor-1')!.truth.objects.map((o) => o.box).sort((a, b) => a.y - b.y || a.x - b.x), 'the boxes are those of the drawn parts');
        for (const d of one.detections) assert.ok(d.score >= 0.6 && d.score <= 1 && d.area > 100);
        assert.deepEqual(checkDetections(one.detections, getSyntheticImage('conveyor-1')!.truth.objects), { truthCount: 4, detectedCount: 4, correct: 4, missed: [], wrong: 0 });
        const two = detectObjects(img('conveyor-2'));
        assert.equal(checkDetections(two.detections, getSyntheticImage('conveyor-2')!.truth.objects).correct, 5);
        // Two touching parts become one region that the rule cannot name.
        const three = detectObjects(img('conveyor-3'));
        assert.deepEqual(three.detections.map((d) => d.label), ['Washer', 'Unknown']);
        assert.deepEqual(checkDetections(three.detections, getSyntheticImage('conveyor-3')!.truth.objects), { truthCount: 3, detectedCount: 2, correct: 1, missed: ['Nut', 'Bracket'], wrong: 1 });
        // Preprocessing changes the result: a wrong threshold beforehand finds nothing.
        assert.equal(detectObjects(applyPipeline(img('conveyor-1'), [{ operationId: 'threshold', params: { level: 255 } }])).detections.length, 0);
        // A changed image changes the detections: nothing is stored per image.
        const moved = createRaster(IMAGE_WIDTH, IMAGE_HEIGHT, 1, 40);
        for (let y = 50; y < 66; y++) for (let x = 90; x < 106; x++) moved.data[y * IMAGE_WIDTH + x] = 200;
        assert.deepEqual(detectObjects(moved).detections.map((d) => [d.label, d.box.x, d.box.y]), [['Nut', 90, 50]]);
        assert.match(METHOD_NOTICE, /not a trained AI model/);
        assert.match(METHOD_NOTICE, /No neural network/);
    });

    it('7. defect inspection by comparison with the reference', () => {
        const reference = img(REFERENCE_IMAGE_ID);
        const regions = (id: string, pipeline = [] as ReturnType<typeof newStep>[]) => compareToReference(img(id), reference, pipeline).regions;
        assert.equal(regions('bracket-good').length, 0, 'the reference against itself');
        assert.equal(regions('bracket-good-2').length, 0, 'another good part: only noise differs');
        for (const meta of SYNTHETIC_IMAGES.filter((i) => i.truth.defect !== 'none')) {
            const found = regions(meta.id);
            assert.ok(found.length >= 1, `${meta.id}: the defect is found`);
            for (const r of found) assert.ok(intersectionOverUnion(r.box, meta.truth.defectBox!) > 0, `${meta.id}: the region lies on the defect`);
        }
        assert.equal(regions('bracket-misplaced').length, 2, 'where the component should be, and where it is');
        assert.deepEqual(regions('bracket-missing')[0].box, { x: 68, y: 48, width: 24, height: 24 });
        // Specks are too small to count, and the median removes them.
        assert.equal(regions('bracket-noisy').length, 0);
        // A fine scratch is lost when the image is made smaller: preprocessing can hide a defect.
        assert.equal(regions('bracket-scratch', [{ operationId: 'resize', params: { factor: 0.5 } }]).length, 0);
        assert.equal(regions('bracket-scratch', [newStep('noise-reduction')]).length, 1);
        // A dim image of a good part is reported as different: the method depends on constant lighting.
        const dim = regions('bracket-dim');
        assert.equal(getSyntheticImage('bracket-dim')!.truth.defect, 'none');
        assert.ok(dim.length >= 1 && dim[0].area > 5000, 'a false alarm over the whole plate');
    });

    it('8. the experiment workflow: steps, refusals and evaluation', () => {
        let s = createVision();
        assert.deepEqual(getWorkflow(s, false).map((w) => w.done), [true, false, false, false, false, false, false, false]);
        s = vision(s, { type: 'select-image', imageId: 'bracket-missing' });
        // Nothing can be submitted before a method has been run and an answer given.
        s = vision(s, { type: 'submit', at: AT });
        assert.match(s.notice!, /Run an inspection method/);
        assert.equal(s.result, null);
        s = vision(s, { type: 'run-method' });
        assert.match(s.notice!, /Select an inspection method first/);
        s = vision(s, { type: 'add-step', operationId: 'noise-reduction' }, { type: 'select-method', method: 'reference-comparison' });
        assert.equal(getMethodOutput(s), null, 'selecting a method does not run it');
        s = vision(s, { type: 'run-method' });
        const output = getMethodOutput(s)!;
        assert.equal(output.regionCount, 1);
        assert.match(output.finding, /1 region differ from the reference; the largest covers \d+ pixels\./);
        assert.equal(output.boxes.length, 1);
        s = vision(s, { type: 'submit', at: AT });
        assert.match(s.notice!, /Give your answer/);
        s = vision(s, { type: 'set-answer', answer: 'not-an-option' }, { type: 'submit', at: AT });
        assert.equal(s.result, null);
        s = vision(s, { type: 'set-answer', answer: 'missing-component' }, { type: 'set-observation', text: '  The blue part is gone.  ' });
        assert.deepEqual(getWorkflow(s, true).map((w) => w.done), [true, true, true, true, true, true, false, false]);
        s = vision(s, { type: 'submit', at: AT });
        assert.deepEqual([s.result!.correct, s.result!.answerText, s.result!.expectedText, s.result!.method, s.result!.stepsApplied, s.result!.observation, s.result!.at], [true, 'Missing component', 'Missing component', 'Comparison with the reference', ['Noise reduction'], 'The blue part is gone.', AT]);
        assert.ok(getWorkflow(s, true).every((w) => w.done));
        // After submission the answer is fixed.
        assert.equal(vision(s, { type: 'set-answer', answer: 'none' }).answer, 'missing-component');
        assert.equal(vision(s, { type: 'submit', at: 'later' }).result!.at, AT);
        // Changing the preprocessing starts a new experiment: the old run and result no longer apply.
        const changed = vision(s, { type: 'add-step', operationId: 'grayscale' });
        assert.deepEqual([changed.methodRun, changed.result], [false, null]);
        // A wrong answer is marked wrong, with the expected one.
        const wrong = vision(createVision('bracket-stain'), { type: 'select-method', method: 'edge-view' }, { type: 'run-method' }, { type: 'set-answer', answer: 'scratch' }, { type: 'submit', at: AT });
        assert.deepEqual([wrong.result!.correct, wrong.result!.expectedText], [false, 'Stain on the surface']);
        // The dim, good part: the comparison raises a false alarm, and the right answer is still "no defect".
        const dim = vision(createVision('bracket-dim'), { type: 'select-method', method: 'reference-comparison' }, { type: 'run-method' });
        assert.ok(getMethodOutput(dim)!.regionCount >= 1);
        assert.equal(vision(dim, { type: 'set-answer', answer: 'none' }, { type: 'submit', at: AT }).result!.correct, true);
        // Counting parts.
        assert.deepEqual(getQuestion('conveyor-3'), { kind: 'number', label: 'How many separate parts are on the belt?' });
        assert.equal(getQuestion('bracket-good')!.kind, 'choice');
        const count = vision(createVision('conveyor-3'), { type: 'select-method', method: 'blob-analysis' }, { type: 'run-method' });
        assert.equal(getMethodOutput(count)!.detections.length, 2, 'the tool sees two regions');
        assert.equal(vision(count, { type: 'set-answer', answer: '2' }, { type: 'submit', at: AT }).result!.correct, false);
        assert.equal(vision(count, { type: 'set-answer', answer: '3' }, { type: 'submit', at: AT }).result!.correct, true);
        assert.equal(vision(count, { type: 'set-answer', answer: 'three' }, { type: 'submit', at: AT }).result, null);
    });

    it('9. image selection, comparison and pipeline editing', () => {
        let s = createVision();
        assert.equal(s.imageId, REFERENCE_IMAGE_ID);
        assert.equal(vision(s, { type: 'select-image', imageId: 'nope' }), s);
        assert.equal(vision(s, { type: 'set-compare', imageId: REFERENCE_IMAGE_ID }), s, 'an image is not compared with itself');
        s = vision(s, { type: 'set-compare', imageId: 'bracket-scratch' });
        assert.equal(s.compareId, 'bracket-scratch');
        assert.equal(vision(s, { type: 'select-image', imageId: 'bracket-scratch' }).compareId, null);
        assert.equal(vision(s, { type: 'set-compare', imageId: null }).compareId, null);
        // Pipeline: add, change a parameter within its range, remove, clear, and a limit of six steps.
        s = vision(s, { type: 'add-step', operationId: 'threshold' }, { type: 'set-param', index: 0, paramId: 'level', value: 300 });
        assert.equal(s.pipeline[0].params.level, 255);
        assert.equal(vision(s, { type: 'set-param', index: 0, paramId: 'nope', value: 1 }), s);
        assert.equal(vision(s, { type: 'set-param', index: 5, paramId: 'level', value: 1 }), s);
        assert.equal(vision(s, { type: 'set-param', index: 0, paramId: 'level', value: Number.NaN }), s);
        for (let i = 0; i < 8; i++) s = vision(s, { type: 'add-step', operationId: 'edges' });
        assert.equal(s.pipeline.length, 6);
        assert.match(s.notice!, /At most 6/);
        s = vision(s, { type: 'remove-step', index: 0 });
        assert.deepEqual(s.pipeline.map((p) => p.operationId), ['edges', 'edges', 'edges', 'edges', 'edges']);
        assert.equal(vision(s, { type: 'remove-step', index: 9 }), s);
        assert.deepEqual(vision(s, { type: 'clear-pipeline' }).pipeline, []);
        // A selected image keeps the pipeline, so the same preprocessing can be tried on another part.
        assert.equal(vision(s, { type: 'select-image', imageId: 'bracket-stain' }).pipeline.length, 5);
        assert.equal(vision(s, { type: 'set-observation', text: 'x'.repeat(900) }).observation.length, 500);
    });

    it('10. the grasp model: each rule decides its scenario', () => {
        const outcome = (id: string) => getGraspRun(id)!.outcome;
        assert.deepEqual(GRASP_SCENARIOS.map((s) => [s.id, outcome(s.id).id]), [['box-centred', 'success'], ['smooth-heavy', 'slip-on-lift'], ['too-wide', 'too-wide'], ['cluttered', 'collision'], ['bar-off-centre', 'rotates'], ['misaligned', 'squeezed-out']]);
        assert.deepEqual(GRASP_SCENARIOS.map((s) => outcome(s.id).decidedAtStage), [8, 7, 5, 5, 7, 6]);
        assert.deepEqual(GRASP_SCENARIOS.map((s) => outcome(s.id).stability), ['Stable', 'Lost', 'Not grasped', 'Not grasped', 'Lost', 'Lost']);
        // Known values: 0.4 kg at friction 0.6 and 40 N grip.
        const m = outcome('box-centred').metrics;
        assert.deepEqual([m.weightN, m.frictionForceN, m.holdingMargin, m.frictionConeDeg, m.torqueCapacityNmm], [3.9, 48, 12.23, 31, 720]);
        // 2.0 kg weighs 19.6 N; friction 2 x 0.15 x 40 = 12 N: it slips.
        assert.deepEqual([outcome('smooth-heavy').metrics.weightN, outcome('smooth-heavy').metrics.frictionForceN, outcome('smooth-heavy').metrics.holdingMargin], [19.6, 12, 0.61]);
        // 0.8 kg at 110 mm: 863 N mm against 0.5 x 40 x 30 = 600 N mm.
        assert.deepEqual([outcome('bar-off-centre').metrics.tippingTorqueNmm, outcome('bar-off-centre').metrics.torqueCapacityNmm], [863, 600]);
        // The rules respond to the numbers, at their thresholds.
        const box = getGraspScenario('box-centred')!;
        assert.equal(evaluateGrasp({ ...box, object: { ...box.object, widthMm: 80 } }).id, 'success', 'exactly the jaw opening still fits');
        assert.equal(evaluateGrasp({ ...box, object: { ...box.object, widthMm: 81 } }).id, 'too-wide');
        assert.equal(evaluateGrasp({ ...box, environment: { ...box.environment, clearanceMm: 12 } }).id, 'success');
        assert.equal(evaluateGrasp({ ...box, environment: { ...box.environment, clearanceMm: 11 } }).id, 'collision');
        assert.equal(evaluateGrasp(box, { offsetMm: 0, angleDeg: 30 }).id, 'success', 'inside the 31 degree friction cone');
        assert.equal(evaluateGrasp(box, { offsetMm: 0, angleDeg: -32 }).id, 'squeezed-out');
        assert.equal(evaluateGrasp({ ...box, object: { ...box.object, massKg: 4.8 } }).stability, 'Marginal');
        assert.equal(evaluateGrasp({ ...box, object: { ...box.object, massKg: 5 } }).id, 'slip-on-lift');
        for (const o of GRASP_SCENARIOS.map((s) => outcome(s.id))) assert.ok(o.explanation.length > 40);
        assert.match(GRASP_NOTICE, /No robot, no physics simulator and no learned policy/);
    });

    it('11. the precomputed sequences load, are fixed and show only the stages that happen', () => {
        assert.deepEqual(STAGES.map((s) => s.name), ['Scene observation', 'Object identification', 'Target selection', 'Grasp-point estimation', 'Approach movement', 'Gripper closure', 'Object lifting', 'Grasp verification']);
        assert.deepEqual(STAGES.map((s) => s.kind), ['scripted', 'scripted', 'scripted', 'scripted', 'computed', 'computed', 'computed', 'computed']);
        assert.deepEqual(GRASP_SCENARIOS.map((s) => getGraspRun(s.id)!.frames.length), [22, 22, 11, 11, 22, 16]);
        assert.deepEqual(getGraspRun('too-wide')!.stagesShown, [1, 2, 3, 4, 5, 8], 'a blocked approach goes straight to verification');
        assert.deepEqual(getGraspRun('misaligned')!.stagesShown, [1, 2, 3, 4, 5, 6, 8]);
        for (const s of GRASP_SCENARIOS) {
            const run = getGraspRun(s.id)!;
            assert.equal(getGraspRun(s.id), run, 'computed once');
            assert.deepEqual(computeGraspRun(s), run, 'the same scenario always gives the same frames');
            assert.deepEqual(run.frames.map((f) => f.index), run.frames.map((_, i) => i));
            for (let i = 1; i < run.frames.length; i++) assert.ok(run.frames[i].stage >= run.frames[i - 1].stage, 'stages never go back');
            assert.equal(run.frames[run.frames.length - 1].stage, 8);
            assert.match(run.frames[run.frames.length - 1].caption, run.outcome.success ? /^Verified/ : /^Verification failed/);
        }
        // What the frames show agrees with the outcome.
        const end = (id: string) => getGraspRun(id)!.frames.slice(-1)[0];
        assert.deepEqual([end('box-centred').objectZ, end('box-centred').opening], [90, 50], 'lifted 90 mm, jaws at the width of the box');
        assert.equal(end('smooth-heavy').objectZ, 0, 'the object is back on the table');
        assert.ok(getGraspRun('smooth-heavy')!.frames.some((f) => f.objectZ > 0), 'after rising a little');
        assert.equal(end('bar-off-centre').objectTilt, 30);
        assert.deepEqual([end('misaligned').objectX, end('misaligned').opening], [15, 0]);
        assert.equal(end('cluttered').neighbourX, 10);
        assert.equal(end('too-wide').gripperZ, 60, 'the fingers rest on top of the 60 mm crate');
        assert.equal(getGraspRun('nope'), null);
    });

    it('12. playback controls', () => {
        let p = createPlayback();
        assert.deepEqual([p.scenarioId, p.frame, p.playing, p.speed, p.finished], ['box-centred', 0, false, 1, false]);
        assert.equal(play(p, { type: 'tick', seconds: 1 }), p, 'paused: time does nothing');
        p = play(p, { type: 'play' });
        assert.equal(play(p, { type: 'tick', seconds: 0.4 }).frame, 0, 'not yet one frame');
        p = play(p, { type: 'tick', seconds: 0.4 }, { type: 'tick', seconds: 0.1 });
        assert.equal(p.frame, 1, `one frame every ${FRAME_MS} ms`);
        p = play(p, { type: 'tick', seconds: 1 });
        assert.equal(p.frame, 3);
        // Speed.
        assert.equal(play(p, { type: 'set-speed', speed: 2 }, { type: 'tick', seconds: 1 }).frame, 7);
        assert.equal(play(p, { type: 'set-speed', speed: 0.5 }, { type: 'tick', seconds: 1 }).frame, 4);
        assert.equal(play(p, { type: 'set-speed', speed: 7 }), p);
        // Pause, step, seek, reset.
        p = play(p, { type: 'pause' });
        assert.equal(p.playing, false);
        assert.equal(play(p, { type: 'step', by: 1 }).frame, 4);
        assert.equal(play(p, { type: 'step', by: -1 }).frame, 2);
        assert.equal(play(createPlayback(), { type: 'step', by: -1 }).frame, 0);
        assert.equal(play(p, { type: 'seek', frame: 10 }).frame, 10);
        assert.equal(play(p, { type: 'seek', frame: 999 }).frame, 21);
        assert.equal(play(p, { type: 'seek', frame: Number.NaN }), p);
        assert.deepEqual([play(p, { type: 'reset' }).frame, play(p, { type: 'reset' }).playing], [0, false]);
        // Playing to the end stops there and marks the sequence as finished; play again starts over.
        let end = play(createPlayback(), { type: 'play' });
        for (let i = 0; i < 40 && end.playing; i++) end = play(end, { type: 'tick', seconds: 0.5 });
        assert.deepEqual([end.frame, end.playing, end.finished], [21, false, true]);
        assert.deepEqual([play(end, { type: 'play' }).frame, play(end, { type: 'play' }).playing], [0, true]);
        assert.equal(play(end, { type: 'reset' }).finished, true, 'reset rewinds; it does not forget that the sequence was watched');
        // Selecting another scenario starts it from the beginning and keeps the speed.
        const other = play(play(end, { type: 'set-speed', speed: 2 }), { type: 'select', scenarioId: 'too-wide' });
        assert.deepEqual([other.scenarioId, other.frame, other.finished, other.speed], ['too-wide', 0, false, 2]);
        assert.equal(play(other, { type: 'select', scenarioId: 'nope' }), other);
        assert.equal(play(other, { type: 'seek', frame: 99 }).frame, 10);
    });

    it('13. learning activities are checked by the model', () => {
        assert.equal(OUTCOMES.length, 6);
        for (const s of GRASP_SCENARIOS) {
            const actual = getGraspRun(s.id)!.outcome.id;
            assert.equal(checkPrediction(s.id, actual)!.correct, true, s.id);
            assert.match(checkPrediction(s.id, actual)!.text, /^Correct\./);
            const wrong = OUTCOMES.find((o) => o.id !== actual)!.id;
            assert.equal(checkPrediction(s.id, wrong)!.correct, false);
            assert.match(checkPrediction(s.id, wrong)!.text, /^Not what happens\. Outcome: /);
        }
        assert.equal(checkPrediction('nope', 'success'), null);
        assert.equal(checkPrediction('box-centred', 'explodes'), null);
        // Fixes: computed by applying each change to the scenario.
        assert.deepEqual(FAILING_SCENARIO_IDS, ['smooth-heavy', 'too-wide', 'cluttered', 'bar-off-centre', 'misaligned']);
        const working = (id: string) => tryChanges(getGraspScenario(id)!).filter((t) => t.outcome.success).map((t) => t.change.id);
        assert.deepEqual(working('smooth-heavy'), ['more-force', 'rubber-pads']);
        assert.deepEqual(working('too-wide'), ['wider-gripper']);
        assert.deepEqual(working('cluttered'), ['clear-space']);
        assert.deepEqual(working('bar-off-centre'), ['more-force', 'rubber-pads', 'centre']);
        assert.deepEqual(working('misaligned'), ['rubber-pads', 'square']);
        for (const id of FAILING_SCENARIO_IDS) for (const c of CHANGES) assert.equal(checkFix(id, c.id)!.correct, working(id).includes(c.id), `${id}/${c.id}`);
        assert.match(checkFix('too-wide', 'more-force')!.text, /still fails/);
        assert.equal(checkFix('box-centred', 'more-force'), null, 'a grasp that works has nothing to fix');
        assert.equal(checkFix('too-wide', 'nope'), null);
        // Grasp point on the bar.
        assert.deepEqual(GRASP_CANDIDATES.map((c) => checkGraspPoint(c.id)!.correct), [false, true, false, true]);
        assert.match(checkGraspPoint('middle')!.text, /2 of the 4 candidates hold the bar/);
        assert.equal(checkGraspPoint('nope'), null);
    });

    it('14. progress is recorded from what was done, and stored', () => {
        let p = emptyProgress();
        assert.deepEqual(summarise(p), { experimentsDone: 0, experimentsTotal: 11, experimentsCorrect: 0, scenariosWatched: 0, scenariosTotal: 6, activitiesDone: 0, activitiesTotal: 12, activitiesCorrect: 0, status: 'Not started' });
        p = progressReducer(p, { type: 'experiment', imageId: 'bracket-stain', correct: false, observation: 'dark patch' });
        p = progressReducer(p, { type: 'experiment', imageId: 'bracket-stain', correct: true, observation: 'stain' });
        assert.deepEqual(p.experiments['bracket-stain'], { attempts: 2, correct: 1, lastObservation: 'stain' });
        p = progressReducer(progressReducer(p, { type: 'watched', scenarioId: 'too-wide' }), { type: 'watched', scenarioId: 'too-wide' });
        assert.deepEqual(p.watched, ['too-wide']);
        // Only the first answer of an activity counts.
        p = progressReducer(progressReducer(p, { type: 'prediction', scenarioId: 'too-wide', correct: false }), { type: 'prediction', scenarioId: 'too-wide', correct: true });
        assert.equal(p.predictions['too-wide'], false);
        p = progressReducer(progressReducer(p, { type: 'fix', scenarioId: 'too-wide', correct: true }), { type: 'grasp-point', correct: true });
        assert.equal(progressReducer(p, { type: 'grasp-point', correct: false }), p);
        assert.equal(progressReducer(p, { type: 'experiment', imageId: 'nope', correct: true, observation: '' }), p);
        assert.equal(progressReducer(p, { type: 'watched', scenarioId: 'nope' }), p);
        assert.deepEqual([summarise(p).experimentsDone, summarise(p).experimentsCorrect, summarise(p).scenariosWatched, summarise(p).activitiesDone, summarise(p).activitiesCorrect, summarise(p).status], [1, 1, 1, 3, 2, 'In progress']);
        // Storage round trip, then tampering.
        const memory = new Map<string, string>();
        const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
        const store = new BrowserProgressStore(storage);
        assert.deepEqual(store.load(), emptyProgress());
        store.save(p);
        assert.deepEqual(new BrowserProgressStore(storage).load(), p);
        assert.deepEqual(parseStoredProgress('not json'), emptyProgress());
        assert.deepEqual(parseStoredProgress('[]'), emptyProgress());
        const forged = parseStoredProgress(JSON.stringify({ experiments: { 'bracket-stain': { attempts: 1, correct: 9 }, ghost: { attempts: 1, correct: 1 }, 'bracket-good': { attempts: 0, correct: 0 } }, watched: ['too-wide', 'too-wide', 'ghost', 5], predictions: { ghost: true, 'too-wide': 'yes' }, fixes: { 'box-centred': true }, graspPoint: 'yes' }));
        assert.deepEqual(forged, { ...emptyProgress(), watched: ['too-wide'] });
        assert.deepEqual(progressReducer(p, { type: 'clear' }), emptyProgress());
        store.clear();
        assert.deepEqual(store.load(), emptyProgress());
        assert.deepEqual(new BrowserProgressStore(null).load(), emptyProgress());
    });

    it('15. content, honesty and wiring', () => {
        const pages = researchPages();
        const terms = new Set(GLOSSARY_TERMS.map((t) => t.id));
        assert.equal(LAB_NOTES.length, 8);
        for (const n of LAB_NOTES) {
            assert.equal(n.sources.length > 0, n.evidence !== 'Generic', n.id);
            for (const src of n.sources) assert.ok(pages.get(src.page!)?.includes(src.match), `${n.id}: "${src.match}" is not on page ${src.page}`);
            for (const id of n.glossaryTermIds) assert.ok(terms.has(id), `${n.id}: unknown glossary term ${id}`);
        }
        assert.ok(LAB_LIMITS.some((x) => /No trained model runs/.test(x)) && LAB_LIMITS.some((x) => /No physics simulator, learned policy or robot/.test(x)));
        const links = getModuleLinks();
        for (const l of links) assert.equal(l.href !== null, DASHBOARD_MODULES.find((m) => m.id === l.id)!.implementation === 'built', l.id);
        assert.deepEqual(links.filter((l) => !l.built).map((l) => l.id), ['my-progress']);
        const files = ['content.ts', 'index.ts', ...['engine', 'ui'].flatMap((d) => readdirSync(join(FEATURE, d)).map((f) => join(d, f)))];
        for (const f of files) {
            const text = readFileSync(join(FEATURE, f), 'utf8');
            assert.ok(!/\p{Extended_Pictographic}/u.test(text), `${f} contains an emoji`);
            assert.ok(!/Math\.random|fetch\(|XMLHttpRequest|tensorflow|onnx/i.test(text), `${f}: deterministic, local and without a model runtime`);
            assert.ok(!/\b(Cognex|Keyence|Basler|OpenCV|YOLO|NVIDIA|Isaac|MuJoCo)\b/.test(text.replace(/s\('[^']*'/g, '')) || f === 'content.ts', `${f} names a product`);
            if (!f.startsWith('ui')) assert.ok(!text.includes('@/') && !/from 'react'/.test(text), `${f}: engine files are plain TypeScript`);
        }
        // No image or model files were added: the dataset is code.
        assert.deepEqual(readdirSync(FEATURE).sort(), ['__tests__', 'content.ts', 'engine', 'index.ts', 'ui']);
        for (const route of ['vision', 'physical-ai']) {
            const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'labs', route, 'page.tsx'), 'utf8');
            assert.ok(page.includes('<ModuleShell moduleId="ai-vision-lab">') && !page.includes('ModulePlaceholder'), route);
        }
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'ai-vision-lab')!.implementation, 'built');
        assert.deepEqual(getModuleModes('ai-vision-lab').map((m) => m.availability), ['available', 'available', 'available', 'planned', 'planned', 'planned', 'planned']);
        const screen = readFileSync(join(FEATURE, 'ui', 'VisionLab.tsx'), 'utf8');
        assert.ok(screen.includes('visionReducer') && screen.includes('applyPipeline') && screen.includes('Not an AI model'));
        for (const f of ['tutor.ts', 'AITutorPanel.tsx']) {
            const text = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'ui', f), 'utf8');
            assert.ok(!text.includes('ai-vision/') && !text.includes('detectObjects') && !text.includes('evaluateGrasp'), `${f} cannot produce results`);
        }
    });
});
