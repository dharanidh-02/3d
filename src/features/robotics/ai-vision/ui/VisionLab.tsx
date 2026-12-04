'use client';

import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { PracticeSimulationChip } from '../../ui/evidence';
import { OPERATIONS, applyPipeline, getOperation, stats, type Box, type OperationId, type Raster } from '../engine/image';
import type { ProgressAction } from '../engine/progress';
import { IMAGE_CATEGORIES, SYNTHETIC_IMAGES, getSyntheticImage, renderImage } from '../engine/synthetic';
import { MAX_PIPELINE_STEPS, METHODS, METHOD_NOTICE, createVision, getMethodOutput, getQuestion, getWorkflow, visionReducer, type MethodId } from '../engine/vision';

/** Draws a pixel array on a canvas, enlarged without smoothing, with optional boxes over it. */
export function RasterView({ image, label, boxes = [], onPick }: { image: Raster; label: string; boxes?: { box: Box; label: string }[]; onPick?: (x: number, y: number) => void }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const canvas = ref.current;
        const context = canvas?.getContext('2d');
        if (!canvas || !context) return;
        canvas.width = image.width;
        canvas.height = image.height;
        const pixels = context.createImageData(image.width, image.height);
        for (let i = 0, p = 0; i < image.width * image.height; i++, p += 4) {
            const q = i * image.channels;
            pixels.data[p] = image.data[q];
            pixels.data[p + 1] = image.data[image.channels === 3 ? q + 1 : q];
            pixels.data[p + 2] = image.data[image.channels === 3 ? q + 2 : q];
            pixels.data[p + 3] = 255;
        }
        context.putImageData(pixels, 0, 0);
    }, [image]);
    return (
        <div className="relative w-full rounded-md overflow-hidden bg-sunk" style={{ aspectRatio: `${image.width} / ${image.height}` }}>
            <canvas
                ref={ref}
                role="img"
                aria-label={label}
                className="absolute inset-0 w-full h-full"
                style={{ imageRendering: 'pixelated', cursor: onPick ? 'crosshair' : undefined }}
                onClick={(e) => {
                    if (!onPick) return;
                    const box = e.currentTarget.getBoundingClientRect();
                    onPick(Math.min(image.width - 1, Math.floor(((e.clientX - box.left) / box.width) * image.width)), Math.min(image.height - 1, Math.floor(((e.clientY - box.top) / box.height) * image.height)));
                }}
            />
            {boxes.length > 0 && (
                <svg viewBox={`0 0 ${image.width} ${image.height}`} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
                    {boxes.map((b, i) => (
                        <g key={i}>
                            <rect x={b.box.x - 0.5} y={b.box.y - 0.5} width={b.box.width + 1} height={b.box.height + 1} fill="none" stroke="#ffd400" strokeWidth={1} />
                            <text x={b.box.x} y={Math.max(5, b.box.y - 2)} fontSize={5} fill="#ffd400" stroke="#000" strokeWidth={0.4} paintOrder="stroke" fontWeight={700}>
                                {b.label}
                            </text>
                        </g>
                    ))}
                </svg>
            )}
        </div>
    );
}

function Panel({ title, children, aside, id }: { title: string; children: ReactNode; aside?: ReactNode; id: string }) {
    return (
        <section className="card p-4 space-y-3 min-w-0" aria-labelledby={id}>
            <div className="flex flex-wrap items-center gap-2">
                <h2 id={id} className="font-extrabold text-[16px] flex-1 min-w-0">
                    {title}
                </h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex justify-between gap-3 text-[14px]">
            <span className="text-muted">{label}</span>
            <span className="font-semibold tabular-nums text-right min-w-0 break-words">{children}</span>
        </div>
    );
}

const SyntheticChip = () => <span className="chip bg-stamp-soft text-stamp">Synthetic image</span>;

/** Machine Vision Lab: dataset explorer, preprocessing, inspection methods and the experiment workflow. */
export function VisionLab({ record, attempts }: { record: (action: ProgressAction) => void; attempts: Record<string, { attempts: number; correct: number }> }) {
    const [state, dispatch] = useReducer(visionReducer, undefined, () => createVision());
    const [category, setCategory] = useState<string>('all');
    const [picked, setPicked] = useState<{ imageId: string; x: number; y: number } | null>(null);
    const [operation, setOperation] = useState<OperationId>('grayscale');
    const recorded = useRef<string | null>(null);

    const meta = getSyntheticImage(state.imageId)!;
    const original = renderImage(state.imageId)!;
    const processed = useMemo(() => applyPipeline(original, state.pipeline), [original, state.pipeline]);
    const output = useMemo(() => getMethodOutput(state), [state]);
    const compare = state.compareId ? renderImage(state.compareId) : null;
    const inspected = picked?.imageId === state.imageId;
    const workflow = getWorkflow(state, inspected);
    const question = getQuestion(state.imageId)!;
    const images = SYNTHETIC_IMAGES.filter((i) => category === 'all' || i.category === category);
    const pixel = inspected ? Array.from(original.data.slice((picked!.y * original.width + picked!.x) * 3, (picked!.y * original.width + picked!.x) * 3 + 3)) : null;
    const before = stats(original);
    const after = stats(processed);

    // A submitted experiment is recorded once.
    useEffect(() => {
        if (state.result && recorded.current !== state.result.at) {
            recorded.current = state.result.at;
            record({ type: 'experiment', imageId: state.result.imageId, correct: state.result.correct, observation: state.result.observation });
        }
    }, [state.result, record]);

    return (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,290px)_minmax(0,1fr)_minmax(0,320px)] items-start">
            {/* Left: dataset and workflow */}
            <div className="space-y-4 min-w-0">
                <Panel title="Synthetic image dataset" id="dataset-title" aside={<span className="chip bg-sunk text-muted">{images.length} images</span>}>
                    <label className="text-[13px] font-semibold flex flex-wrap items-center gap-1">
                        Inspection task
                        <select className="rounded-md border border-line bg-surface p-1 text-[13px] max-w-full" value={category} onChange={(e) => setCategory(e.target.value)}>
                            <option value="all">All</option>
                            {IMAGE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </label>
                    <ul className="grid grid-cols-2 gap-2">
                        {images.map((i) => (
                            <li key={i.id}>
                                <button type="button" aria-pressed={state.imageId === i.id} aria-label={`Select ${i.name}`} onClick={() => dispatch({ type: 'select-image', imageId: i.id })} className={`w-full text-left rounded-md p-1 bg-sunk space-y-1 ${state.imageId === i.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                    <RasterView image={renderImage(i.id)!} label={`${i.name}, thumbnail`} />
                                    <span className="block text-[12px] font-semibold leading-tight">{i.name}</span>
                                    <span className="block text-[12px] text-muted">{attempts[i.id] ? `Submitted ${attempts[i.id].attempts}x` : 'Not submitted'}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                    <p className="text-muted text-[13px]">Every image is drawn by code from a fixed seed. None is a photograph.</p>
                </Panel>
                <Panel title="Experiment workflow" id="workflow-title" aside={<span className="chip bg-sunk text-muted">{workflow.filter((w) => w.done).length} of {workflow.length}</span>}>
                    <ol className="text-[13px] space-y-0.5">
                        {workflow.map((w, i) => (
                            <li key={w.id}>
                                <span className={w.done ? 'text-good font-semibold' : 'text-muted'}>{w.done ? 'Done' : 'To do'}</span> {i + 1}. {w.title}
                            </li>
                        ))}
                    </ol>
                </Panel>
            </div>

            {/* Centre: images, preprocessing, method */}
            <div className="space-y-4 min-w-0 md:col-span-2 xl:col-span-1 md:order-last xl:order-none">
                <Panel title={`Image: ${meta.name}`} id="image-title" aside={<SyntheticChip />}>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <figure className="space-y-1 min-w-0">
                            <RasterView image={original} label={`Original image: ${meta.name}. Click a pixel to read its value.`} onPick={(x, y) => setPicked({ imageId: state.imageId, x, y })} />
                            <figcaption className="text-[13px]">
                                <span className="font-semibold">Before: </span>original, {original.width} x {original.height}, grey {before.min} to {before.max}
                            </figcaption>
                        </figure>
                        <figure className="space-y-1 min-w-0">
                            <RasterView image={processed} label={`After preprocessing: ${state.pipeline.length} step${state.pipeline.length === 1 ? '' : 's'} applied.`} />
                            <figcaption className="text-[13px]">
                                <span className="font-semibold">After: </span>
                                {state.pipeline.length ? `${state.pipeline.length} step${state.pipeline.length === 1 ? '' : 's'}, ${processed.width} x ${processed.height}, grey ${after.min} to ${after.max}` : 'no preprocessing yet'}
                            </figcaption>
                        </figure>
                    </div>
                    <p className="text-[13px]" role="status" aria-label="Pixel readout">
                        {pixel ? `Pixel at x ${picked!.x}, y ${picked!.y}: red ${pixel[0]}, green ${pixel[1]}, blue ${pixel[2]}.` : 'Click the original image to read a pixel. This counts as inspecting it.'}
                    </p>
                    <label className="text-[13px] font-semibold flex flex-wrap items-center gap-1">
                        Compare with
                        <select className="rounded-md border border-line bg-surface p-1 text-[13px] max-w-full" value={state.compareId ?? ''} onChange={(e) => dispatch({ type: 'set-compare', imageId: e.target.value || null })}>
                            <option value="">No second image</option>
                            {SYNTHETIC_IMAGES.filter((i) => i.id !== state.imageId).map((i) => (
                                <option key={i.id} value={i.id}>
                                    {i.name}
                                </option>
                            ))}
                        </select>
                    </label>
                    {compare && (
                        <figure className="space-y-1 sm:w-1/2">
                            <RasterView image={applyPipeline(compare, state.pipeline)} label={`Comparison image: ${getSyntheticImage(state.compareId!)!.name}, with the same preprocessing.`} />
                            <figcaption className="text-[13px]">{getSyntheticImage(state.compareId!)!.name}, with the same preprocessing</figcaption>
                        </figure>
                    )}
                </Panel>

                <Panel title="Preprocessing" id="pre-title" aside={<span className="chip bg-sunk text-muted">{state.pipeline.length} of {MAX_PIPELINE_STEPS} steps</span>}>
                    <div className="flex flex-wrap items-end gap-2">
                        <label className="text-[13px] font-semibold flex-1 min-w-[180px]">
                            Operation
                            <select className="block w-full rounded-md border border-line bg-surface p-2 text-[13px] font-normal" value={operation} onChange={(e) => setOperation(e.target.value as OperationId)}>
                                {OPERATIONS.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => dispatch({ type: 'add-step', operationId: operation })}>
                            Add this step
                        </button>
                        <button type="button" className="btn btn-sm" disabled={!state.pipeline.length} onClick={() => dispatch({ type: 'clear-pipeline' })}>
                            Clear all
                        </button>
                    </div>
                    <p className="text-[13px]">
                        <span className="font-semibold">Purpose: </span>
                        {getOperation(operation)!.purpose}
                    </p>
                    {state.pipeline.length === 0 ? (
                        <p className="text-muted text-[14px]">No step yet. Steps are applied in order to the original image, and the result is shown under &quot;After&quot;.</p>
                    ) : (
                        <ol className="space-y-2">
                            {state.pipeline.map((step, index) => {
                                const op = getOperation(step.operationId)!;
                                return (
                                    <li key={index} className="rounded-md bg-sunk p-2 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-bold text-[14px] flex-1 min-w-[120px]">
                                                {index + 1}. {op.name}
                                            </span>
                                            <button type="button" className="btn btn-sm" aria-label={`Remove step ${index + 1}: ${op.name}`} onClick={() => dispatch({ type: 'remove-step', index })}>
                                                Remove
                                            </button>
                                        </div>
                                        {op.params.map((p) => (
                                            <div key={p.id}>
                                                <label htmlFor={`param-${index}-${p.id}`} className="flex justify-between text-[13px] font-semibold">
                                                    <span>{p.label}</span>
                                                    <span className="tabular-nums">
                                                        {step.params[p.id]} {p.unit}
                                                    </span>
                                                </label>
                                                <input id={`param-${index}-${p.id}`} type="range" className="w-full" min={p.min} max={p.max} step={p.step} value={step.params[p.id]} onChange={(e) => dispatch({ type: 'set-param', index, paramId: p.id, value: Number(e.target.value) })} />
                                            </div>
                                        ))}
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </Panel>

                <Panel title="Inspection method" id="method-title" aside={<span className="chip bg-warn-soft text-warn">Not an AI model</span>}>
                    <p className="text-[13px] rounded-md bg-sunk p-2">{METHOD_NOTICE}</p>
                    <div role="group" aria-label="Inspection method" className="flex flex-wrap gap-1">
                        {METHODS.map((m) => (
                            <button key={m.id} type="button" aria-pressed={state.method === m.id} className={`btn btn-sm ${state.method === m.id ? 'btn-primary' : ''}`} onClick={() => dispatch({ type: 'select-method', method: m.id as MethodId })}>
                                {m.name}
                            </button>
                        ))}
                    </div>
                    {state.method && <p className="text-[13px] text-muted">{METHODS.find((m) => m.id === state.method)!.use}</p>}
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => dispatch({ type: 'run-method' })}>
                        Run the method on the preprocessed image
                    </button>
                    {output ? (
                        <div className="space-y-2">
                            <div className="sm:w-2/3">
                                <RasterView image={output.image} boxes={output.boxes} label={`Output of the method. ${output.finding}`} />
                            </div>
                            <p className="text-[14px]" role="status" aria-label="Method finding">
                                {output.finding}
                            </p>
                            {output.detections.length > 0 && (
                                <div className="overflow-x-auto relative max-w-full" role="region" aria-label="Detection results" tabIndex={0}>
                                    <table className="w-full text-[13px] min-w-[420px]">
                                        <caption className="sr-only">Regions found, with label, shape-match score and box</caption>
                                        <thead>
                                            <tr className="text-left text-muted">
                                                <th scope="col">Label</th>
                                                <th scope="col">Shape-match score</th>
                                                <th scope="col">Box (x, y, width, height)</th>
                                                <th scope="col">Area</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {output.detections.map((d, i) => (
                                                <tr key={i}>
                                                    <td className="font-semibold">{d.label}</td>
                                                    <td className="tabular-nums">{d.score.toFixed(2)}</td>
                                                    <td className="tabular-nums">
                                                        {d.box.x}, {d.box.y}, {d.box.width}, {d.box.height}
                                                    </td>
                                                    <td className="tabular-nums">{d.area} px</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                            {output.check && state.result && (
                                <p className="text-[13px] rounded-md bg-sunk p-2">
                                    Against the scene as it was drawn: {output.check.correct} of {output.check.truthCount} parts found with the right label{output.check.missed.length ? `; not found: ${output.check.missed.join(', ')}` : ''}; {output.check.wrong} region{output.check.wrong === 1 ? '' : 's'} wrong or unknown.
                                </p>
                            )}
                        </div>
                    ) : (
                        <p className="text-muted text-[14px]">{state.method ? 'Not run yet, or the image or the preprocessing has changed since the last run.' : 'Select a method.'}</p>
                    )}
                </Panel>
            </div>

            {/* Right: details and answer */}
            <div className="space-y-4 min-w-0">
                <Panel title="Image details" id="details-title">
                    <p className="text-[14px]">{meta.description}</p>
                    <Row label="Inspection task">{meta.category}</Row>
                    <Row label="Dimensions">{`${meta.width} x ${meta.height} pixels`}</Row>
                    <Row label="Format">{meta.format}</Row>
                    <Row label="Lighting">{meta.lighting}</Row>
                    <Row label="Seed">{String(meta.seed)}</Row>
                    <Row label="Grey values">{`${before.min} to ${before.max}, mean ${before.mean}`}</Row>
                </Panel>
                <Panel title="Your observations" id="answer-title">
                    {question.kind === 'choice' ? (
                        <fieldset className="space-y-1" disabled={state.result !== null}>
                            <legend className="text-[14px] font-bold">{question.label}</legend>
                            {question.options.map((o) => (
                                <label key={o.id} className="flex items-start gap-2 text-[14px]">
                                    <input type="radio" name="finding" className="mt-1" checked={state.answer === o.id} onChange={() => dispatch({ type: 'set-answer', answer: o.id })} /> {o.label}
                                </label>
                            ))}
                        </fieldset>
                    ) : (
                        <label className="block text-[14px] font-bold">
                            {question.label}
                            <input type="number" inputMode="numeric" min={0} className="block rounded-md border border-line bg-surface p-2 w-[120px] font-normal mt-1" disabled={state.result !== null} value={state.answer} onChange={(e) => dispatch({ type: 'set-answer', answer: e.target.value })} />
                        </label>
                    )}
                    <label htmlFor="observation" className="block text-[13px] font-semibold">
                        Notes on what you saw (optional)
                    </label>
                    <textarea id="observation" rows={3} maxLength={500} className="w-full rounded-md border border-line bg-surface p-2 text-[14px]" disabled={state.result !== null} value={state.observation} onChange={(e) => dispatch({ type: 'set-observation', text: e.target.value })} />
                    {!state.result && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => dispatch({ type: 'submit', at: new Date().toISOString() })}>
                            Submit observations
                        </button>
                    )}
                    {state.notice && (
                        <p className="rounded-md bg-warn-soft text-warn p-2 text-[13px]" role="status" aria-label="Notice">
                            {state.notice}
                        </p>
                    )}
                </Panel>
                {state.result && (
                    <Panel title="Feedback and summary" id="result-title" aside={<span className={`chip ${state.result.correct ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{state.result.correct ? 'Correct' : 'Not correct'}</span>}>
                        <Row label="Your answer">{state.result.answerText}</Row>
                        <Row label="Expected">{state.result.expectedText}</Row>
                        <p className="text-[14px]">{state.result.feedback}</p>
                        <Row label="Preprocessing">{state.result.stepsApplied.join(', ') || 'None'}</Row>
                        <Row label="Method">{state.result.method}</Row>
                        <p className="text-[13px] text-muted">{state.result.methodFinding}</p>
                        {state.result.observation && <p className="text-[13px]">Your notes: {state.result.observation}</p>}
                        <p className="text-[13px] font-semibold">Demonstrated in simulation. Not a licence or authorisation.</p>
                        <PracticeSimulationChip />
                        <p className="text-muted text-[13px]">The expected answer is known because the scene was drawn by code. Select another image, or change the preprocessing, to start a new experiment.</p>
                    </Panel>
                )}
            </div>
        </div>
    );
}
