'use client';

import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { BrowserBenchStore, benchReducer, createBench, currentStep, fitIssues, getComponent, getEquipment, getRunSummary, getTool, getWorkflow, identifyOptions, requirementMet, runProgress, type BenchAction, type BenchState, type RunAction } from './engine';
import type { BenchConfig, BenchSource, ComponentDef, Evidence, StepDef, WorkflowDef } from './types';

/**
 * Build & Repair Bench: the screen. Sector-neutral: every name, instruction, component and
 * rule it shows comes from the BenchConfig it is given. It holds no logic of its own; each
 * action goes to the engine, which accepts or refuses it.
 *
 * The work area is a component diagram (places and what is fitted in them), not a 3D model.
 */

export interface BenchLink {
    label: string;
    /** null: the page is not built yet. */
    href: string | null;
    detail: string;
}

const EVIDENCE_TONE: Record<Evidence, string> = { Verified: 'bg-good-soft text-good', Inferred: 'bg-accent-soft text-accent', Generic: 'bg-sunk text-muted' };
const EVIDENCE_MEANING: Record<Evidence, string> = { Verified: 'Stated in the cited source.', Inferred: 'Derived from documented information.', Generic: 'General knowledge; not established by the project research.' };

function EvidenceTag({ evidence }: { evidence: Evidence }) {
    return (
        <span className={`chip cursor-help ${EVIDENCE_TONE[evidence]}`} title={EVIDENCE_MEANING[evidence]} aria-label={`${evidence}: ${EVIDENCE_MEANING[evidence]}`}>
            {evidence}
        </span>
    );
}

const PracticeTag = () => (
    <span className="chip cursor-help bg-stamp-soft text-stamp" title="An invented value for practice. It is not a real measurement or specification.">
        Practice simulation
    </span>
);

function SourceLine({ sources }: { sources: BenchSource[] }) {
    if (!sources.length) return null;
    return <p className="text-muted text-[12px]">Source: {[...new Set(sources.map((s) => `${s.document} ${s.section}, p. ${s.page}`))].join('; ')}</p>;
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

function ComponentCard({ component }: { component: ComponentDef }) {
    return (
        <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[14px]">{component.name}</span>
                <EvidenceTag evidence={component.evidence} />
            </div>
            <p className="text-muted text-[13px]">{component.kind}</p>
            <p className="text-[14px]">{component.description}</p>
            <p className="text-[13px]">
                <span className="font-semibold">Function: </span>
                {component.function}
            </p>
            {component.specs.map((spec) => (
                <Row key={spec.label} label={spec.label}>
                    {spec.value}
                </Row>
            ))}
            {component.specs.some((x) => x.practiceSimulation) && <PracticeTag />}
            <SourceLine sources={component.sources} />
            {component.link && (
                <Link href={component.link.href} className="btn btn-sm">
                    Open {component.link.label}
                </Link>
            )}
        </div>
    );
}

/** The controls of the step the learner is on. */
function StepAction({ config, workflow, state, step, send, selectedComponent }: { config: BenchConfig; workflow: WorkflowDef; state: BenchState; step: StepDef; send: (action: RunAction) => void; selectedComponent: string | null }) {
    const [answer, setAnswer] = useState('');
    const run = state.run!;
    const tools = (step.toolIds ?? []).map((id) => getTool(config, id)?.name ?? id);
    const options = step.type === 'choice' ? step.options : step.type === 'identify' ? identifyOptions(config, run) : [];
    return (
        <div className="space-y-2">
            <p className="text-[14px]">{step.instruction}</p>
            {tools.length > 0 && <p className="text-muted text-[13px]">Needs on the bench: {tools.join(', ')}.</p>}
            {(step.type === 'choice' || step.type === 'identify') && (
                <fieldset className="space-y-1">
                    <legend className="sr-only">{step.title}</legend>
                    {options.map((o) => (
                        <label key={o.id} className="flex items-start gap-2 text-[14px]">
                            <input type="radio" name={`answer-${step.id}`} className="mt-1" checked={answer === o.id} onChange={() => setAnswer(o.id)} /> {o.label}
                        </label>
                    ))}
                </fieldset>
            )}
            {step.type === 'adjust' && (
                <div className="grid gap-2 sm:grid-cols-2">
                    {step.items.map((item) => {
                        const value = run.adjust[item.id];
                        const inside = Math.abs(value - item.target) <= item.tolerance + 1e-9;
                        return (
                            <div key={item.id}>
                                <label htmlFor={`adjust-${item.id}`} className="flex justify-between text-[13px] font-semibold">
                                    <span>{item.label}</span>
                                    <span className={`tabular-nums ${inside ? 'text-good' : 'text-bad'}`}>
                                        {value.toFixed(1)} {item.unit} {inside ? '(in tolerance)' : '(out)'}
                                    </span>
                                </label>
                                <input id={`adjust-${item.id}`} type="range" className="w-full" min={item.min} max={item.max} step={item.step} value={value} onChange={(e) => send({ type: 'set-adjust', itemId: item.id, value: Number(e.target.value) })} />
                            </div>
                        );
                    })}
                    <p className="sm:col-span-2">
                        <PracticeTag />
                    </p>
                </div>
            )}
            {step.type === 'fit' && <p className="text-[13px]">Selected on the bench: <span className="font-semibold">{getComponent(config, selectedComponent)?.name ?? 'nothing yet'}</span></p>}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => send({ type: 'step', stepId: step.id, componentId: step.type === 'fit' ? (selectedComponent ?? undefined) : undefined, answer: answer || undefined })}>
                {step.type === 'confirm' ? 'Confirm this check' : step.type === 'remove' ? 'Remove it' : step.type === 'fit' ? 'Fit the selected component' : step.type === 'adjust' ? 'Check the alignment' : 'Submit the answer'}
            </button>
            {workflow.mode === 'guided' && <p className="text-muted text-[13px]">Each action is checked against the sequence, the tools on the bench and the compatibility rules.</p>}
        </div>
    );
}

export function BuildRepairBench({ config, storageKey, openNotes, links }: { config: BenchConfig; storageKey: string; openNotes: boolean; links: BenchLink[] }) {
    const [state, dispatch] = useReducer((s: BenchState, a: BenchAction) => benchReducer(config, s, a), undefined, () => createBench());
    const [slotId, setSlotId] = useState<string | null>(null);
    const [componentId, setComponentId] = useState<string | null>(null);
    const store = useRef<BrowserBenchStore | null>(null);
    const loaded = useRef(false);

    // Progress of this browser.
    useEffect(() => {
        store.current = new BrowserBenchStore(config, storageKey);
        dispatch({ type: 'load-progress', progress: store.current.load() });
        loaded.current = true;
    }, [config, storageKey]);
    useEffect(() => {
        if (loaded.current) store.current?.save(state.progress);
    }, [state.progress]);

    const run = state.run;
    const workflow = run ? getWorkflow(config, run.workflowId)! : null;
    const equipment = workflow ? getEquipment(config, workflow.equipmentId)! : null;
    const step = run ? currentStep(config, run) : null;
    const send = (action: RunAction) => dispatch({ type: 'run', action, at: new Date().toISOString() });
    const start = (id: string) => {
        dispatch({ type: 'start', workflowId: id });
        setSlotId(null);
        setComponentId(null);
    };
    const completedCount = config.workflows.filter((w) => (state.progress[w.id]?.completions ?? 0) > 0).length;
    const summary = useMemo(() => (run ? getRunSummary(config, run) : null), [config, run]);
    const selected = getComponent(config, componentId) ?? (run && slotId ? getComponent(config, run.config[slotId]) : undefined);
    const fitted = run ? new Set(Object.values(run.config).filter(Boolean) as string[]) : new Set<string>();
    const activeSlot = step && (step.type === 'remove' || step.type === 'fit' || step.type === 'identify') ? step.slotId : slotId;

    return (
        <div className="space-y-4">
            <header className="card p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-extrabold text-[22px] flex-1 min-w-[200px]">{config.title}</h1>
                    <PracticeTag />
                    {run && (
                        <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'leave' })}>
                            Back to the activities
                        </button>
                    )}
                </div>
                <p className="text-[14px]">{config.description}</p>
                <div className="flex flex-wrap items-center gap-2" role="status" aria-label="Bench state">
                    <span className="chip bg-sunk text-muted">Activity: {workflow ? workflow.activity : 'none selected'}</span>
                    {run && <span className={`chip ${run.status === 'completed' ? 'bg-good-soft text-good' : 'bg-accent-soft text-accent'}`}>{run.status === 'completed' ? 'Completed' : `In progress: ${runProgress(config, run)} %`}</span>}
                    <span className="chip bg-sunk text-muted">
                        {completedCount} of {config.workflows.length} activities completed
                    </span>
                </div>
                {run && (
                    <div className="h-2 rounded-full bg-sunk overflow-hidden" role="progressbar" aria-label="Task progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={runProgress(config, run)}>
                        <div className="h-full bg-[var(--accent)]" style={{ width: `${runProgress(config, run)}%` }} />
                    </div>
                )}
                <p className="rounded-md bg-warn-soft text-warn p-3 text-[13px] font-semibold">{config.notice}</p>
            </header>

            <details className="card p-4" open={openNotes}>
                <summary className="font-extrabold text-[16px] cursor-pointer">Background and limits of this bench</summary>
                <div className="grid gap-3 md:grid-cols-2 mt-3">
                    {config.notes.map((n) => (
                        <div key={n.id} className="rounded-md bg-sunk p-3 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[14px]">{n.title}</span>
                                <EvidenceTag evidence={n.evidence} />
                            </div>
                            <p className="text-[14px]">{n.text}</p>
                            <SourceLine sources={n.sources} />
                        </div>
                    ))}
                </div>
                <ul className="list-disc pl-5 text-[13px] space-y-0.5 mt-3">
                    {config.boundaries.map((b) => (
                        <li key={b}>{b}</li>
                    ))}
                </ul>
                {links.length > 0 && (
                    <ul className="grid gap-1 md:grid-cols-2 text-[13px] mt-3">
                        {links.map((l) => (
                            <li key={l.label} className="flex flex-wrap items-center gap-2">
                                {l.href ? (
                                    <Link href={l.href} className="btn btn-sm">
                                        {l.label}
                                    </Link>
                                ) : (
                                    <span className="chip bg-sunk text-muted">{l.label}: not built yet</span>
                                )}
                                <span className="text-muted">{l.detail}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </details>

            {!run || !workflow || !equipment || !summary ? (
                <Panel title="Activities" id="activities-title" aside={<span className="chip bg-sunk text-muted">{config.workflows.length}</span>}>
                    {config.workflows.length === 0 ? (
                        <p className="text-muted text-[14px]">No activity is configured for this sector.</p>
                    ) : (
                        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                            {config.workflows.map((w) => {
                                const p = state.progress[w.id];
                                return (
                                    <li key={w.id} className="rounded-md bg-sunk p-3 space-y-2 flex flex-col">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="chip bg-accent-soft text-accent">{w.activity}</span>
                                            <EvidenceTag evidence={w.evidence} />
                                            <span className={`chip ${w.review.status === 'approved' ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn'}`}>{w.review.status === 'approved' ? 'Reviewed' : 'Pending review'}</span>
                                        </div>
                                        <p className="font-bold text-[15px]">{w.title}</p>
                                        <p className="text-[14px] flex-1">{w.summary}</p>
                                        <p className="text-muted text-[13px]">{p && p.completions > 0 ? `Completed ${p.completions} time${p.completions === 1 ? '' : 's'}; fewest refused actions ${p.fewestMistakes}.` : p && p.attempts > 0 ? `Started ${p.attempts} time${p.attempts === 1 ? '' : 's'}, not completed.` : 'Not started.'}</p>
                                        <button type="button" className="btn btn-primary btn-sm self-start" onClick={() => start(w.id)}>
                                            Start: {w.activity}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    <p className="text-muted text-[13px]">Progress is kept in this browser only. It is not a record of training, a grade or an authorisation.</p>
                </Panel>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)_minmax(0,320px)] items-start">
                    {/* Left: the task */}
                    <div className="space-y-4 min-w-0">
                        <Panel title={workflow.title} id="task-title" aside={<span className={`chip ${workflow.review.status === 'approved' ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn'}`}>{workflow.review.status === 'approved' ? 'Reviewed' : 'Pending review'}</span>}>
                            <p className="text-[14px]">{workflow.summary}</p>
                            <p className="text-[14px]">
                                <span className="font-bold">Objective: </span>
                                {workflow.objective}
                            </p>
                            <p className="text-muted text-[13px]">{workflow.review.note}</p>
                            <SourceLine sources={workflow.sources} />
                        </Panel>
                        <Panel title="Equipment" id="equipment-title">
                            <p className="font-bold text-[14px]">{equipment.name}</p>
                            <p className="text-[14px]">{equipment.description}</p>
                            {equipment.specs.map((spec) => (
                                <Row key={spec.label} label={spec.label}>
                                    {spec.value}
                                </Row>
                            ))}
                            {equipment.specs.length > 0 && <PracticeTag />}
                        </Panel>
                        <Panel title="Tools and materials" id="tools-title" aside={<span className="chip bg-sunk text-muted">{run.tools.length} on the bench</span>}>
                            <p className="text-muted text-[13px]">Put what the job needs on the bench. A step is refused while something it needs is missing.</p>
                            <ul className="space-y-1">
                                {config.tools.map((t) => (
                                    <li key={t.id}>
                                        <label className="flex items-start gap-2 text-[14px]">
                                            <input type="checkbox" className="mt-1" checked={run.tools.includes(t.id)} disabled={run.status === 'completed'} onChange={() => send({ type: 'toggle-tool', toolId: t.id })} />
                                            <span>
                                                <span className="font-semibold">{t.name}</span> <span className="text-muted">({t.kind})</span>
                                                <span className="block text-muted text-[13px]">{t.description}</span>
                                            </span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        </Panel>
                    </div>

                    {/* Centre: the work */}
                    <div className="space-y-4 min-w-0 md:col-span-2 xl:col-span-1 md:order-last xl:order-none">
                        <Panel title="Work area" id="work-title" aside={<span className="chip bg-sunk text-muted">Component diagram, not a 3D model</span>}>
                            {equipment.slots.length === 0 ? (
                                <p className="text-muted text-[14px]">This activity changes no components. Follow the steps below.</p>
                            ) : (
                                <ol className="space-y-2" aria-label="Places on the equipment, in assembly order">
                                    {equipment.slots.map((slot, i) => {
                                        const component = getComponent(config, run.config[slot.id]);
                                        const active = activeSlot === slot.id;
                                        return (
                                            <li key={slot.id} className={`rounded-md bg-sunk p-3 space-y-1 ${active ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                                <button type="button" className="w-full text-left" aria-pressed={slotId === slot.id} onClick={() => { setSlotId(slot.id); setComponentId(null); }}>
                                                    <span className="flex flex-wrap items-center gap-2">
                                                        <span className="font-mono text-muted text-[13px]">{i + 1}</span>
                                                        <span className="font-bold text-[14px] flex-1 min-w-[120px]">{slot.name}</span>
                                                        <span className={`chip ${component ? 'bg-good-soft text-good' : slot.required ? 'bg-warn-soft text-warn' : 'bg-surface text-muted'}`}>{component ? component.name : slot.required ? 'Empty' : 'Empty (optional)'}</span>
                                                    </span>
                                                    <span className="block text-muted text-[13px]">
                                                        {slot.description} Takes: {slot.accepts}.
                                                        {slot.connections.map((c) => ` It is ${c.by} the ${equipment.slots.find((x) => x.id === c.slotId)?.name.toLowerCase()}.`).join('')}
                                                    </span>
                                                </button>
                                                {workflow.mode === 'free' && run.status !== 'completed' && (
                                                    <div className="flex flex-wrap gap-1">
                                                        {component ? (
                                                            <button type="button" className="btn btn-sm" aria-label={`Remove ${component.name} from ${slot.name}`} onClick={() => send({ type: 'remove', slotId: slot.id })}>
                                                                Remove
                                                            </button>
                                                        ) : (
                                                            <button type="button" className="btn btn-sm" aria-label={`Fit the selected component to ${slot.name}`} disabled={!componentId} onClick={() => componentId && send({ type: 'fit', slotId: slot.id, componentId })}>
                                                                Fit the selected component here
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ol>
                            )}
                            {run.feedback && (
                                <div className={`rounded-md p-3 text-[14px] ${run.feedback.kind === 'error' ? 'bg-bad-soft text-bad' : 'bg-good-soft text-good'}`} role="status" aria-label="Feedback">
                                    <p className="font-bold">{run.feedback.title}</p>
                                    {run.feedback.messages.map((m) => (
                                        <p key={m}>{m}</p>
                                    ))}
                                </div>
                            )}
                        </Panel>

                        {run.status === 'completed' ? (
                            <Panel title="Completion summary" id="summary-title" aside={<span className="chip bg-good-soft text-good">Completed</span>}>
                                <p className="text-[14px] font-semibold">Demonstrated in simulation. Not a licence or authorisation.</p>
                                {workflow.mode === 'guided' && <Row label="Steps carried out">{`${summary.stepsDone} of ${summary.stepsTotal}`}</Row>}
                                <Row label="Refused actions">{String(summary.mistakes)}</Row>
                                {summary.configuration.map((c) => (
                                    <Row key={c.slot} label={c.slot}>
                                        {c.component}
                                    </Row>
                                ))}
                                {summary.derived.map((d) => (
                                    <Row key={d.id} label={d.label}>
                                        {d.value} {d.unit}
                                    </Row>
                                ))}
                                <div className="flex flex-wrap gap-1">
                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => start(workflow.id)}>
                                        Do it again
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'leave' })}>
                                        Choose another activity
                                    </button>
                                </div>
                            </Panel>
                        ) : workflow.mode === 'guided' && step ? (
                            <Panel title={`Step ${run.done.length + 1} of ${workflow.steps.length}: ${step.title}`} id="step-title">
                                <StepAction key={step.id} config={config} workflow={workflow} state={state} step={step} send={send} selectedComponent={componentId} />
                            </Panel>
                        ) : (
                            <Panel title="Build and check" id="step-title">
                                <p className="text-[14px]">Select a component on the bench, then fit it to a place. A place can be filled only when what it sits on is already fitted, and emptied only when nothing sits on it.</p>
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => send({ type: 'finish' })}>
                                    Check the configuration
                                </button>
                            </Panel>
                        )}

                        {workflow.candidateIds.length > 0 && run.status !== 'completed' && (
                            <Panel title="Components on the bench" id="bench-title" aside={<span className="chip bg-sunk text-muted">{workflow.candidateIds.filter((id) => !fitted.has(id)).length} available</span>}>
                                <ul className="grid gap-1 sm:grid-cols-2">
                                    {workflow.candidateIds.map((id) => {
                                        const c = getComponent(config, id)!;
                                        const used = fitted.has(id);
                                        return (
                                            <li key={id}>
                                                <button type="button" disabled={used} aria-pressed={componentId === id} onClick={() => setComponentId(id)} className={`w-full text-left rounded-md p-2 bg-sunk text-[13px] disabled:opacity-50 ${componentId === id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                                    <span className="font-bold block">{c.name}</span>
                                                    <span className="text-muted">{used ? 'Fitted' : c.kind}</span>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                                {componentId && activeSlot && !run.config[activeSlot] && workflow.mode === 'free' && fitIssues(config, workflow, run.config, activeSlot, componentId).length === 0 && <p className="text-muted text-[13px]">The selected component can be fitted to the selected place.</p>}
                            </Panel>
                        )}
                    </div>

                    {/* Right: details and checks */}
                    <div className="space-y-4 min-w-0">
                        <Panel title="Selected component" id="component-title">
                            {selected ? <ComponentCard component={selected} /> : <p className="text-muted text-[14px]">Select a place in the work area or a component on the bench.</p>}
                        </Panel>
                        {(summary.derived.length > 0 || workflow.requirements.length > 0) && (
                            <Panel title="Resulting configuration" id="result-title" aside={summary.derived.some((d) => d.practiceSimulation) ? <PracticeTag /> : null}>
                                {summary.derived.map((d) => (
                                    <Row key={d.id} label={d.label}>
                                        {d.value} {d.unit}
                                    </Row>
                                ))}
                                {workflow.requirements.length > 0 && (
                                    <ul className="text-[13px] space-y-0.5" aria-label="Requirements of the job">
                                        {workflow.requirements.map((r) => {
                                            const met = requirementMet(config, workflow, run.config, r);
                                            return (
                                                <li key={r.id} className="flex gap-2">
                                                    <span className={`font-semibold shrink-0 ${met ? 'text-good' : 'text-muted'}`}>{met ? 'Met' : 'Not yet'}</span>
                                                    <span>{r.description}</span>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </Panel>
                        )}
                        {workflow.mode === 'guided' && (
                            <Panel title="Steps" id="steps-title" aside={<span className="chip bg-sunk text-muted">{run.done.length} of {workflow.steps.length}</span>}>
                                <ol className="text-[13px] space-y-0.5">
                                    {workflow.steps.map((x, i) => {
                                        const done = run.done.includes(x.id);
                                        const now = step?.id === x.id;
                                        return (
                                            <li key={x.id} className={`rounded px-2 py-0.5 ${now ? 'bg-accent-soft' : ''}`} aria-current={now ? 'step' : undefined}>
                                                <span className={done ? 'text-good font-semibold' : 'text-muted'}>{done ? 'Done' : now ? 'Now' : 'To do'}</span> {i + 1}. {x.title}
                                            </li>
                                        );
                                    })}
                                </ol>
                            </Panel>
                        )}
                        <Panel title="Work log" id="log-title" aside={<span className="chip bg-sunk text-muted">{run.mistakes} refused</span>}>
                            {run.log.length === 0 ? (
                                <p className="text-muted text-[14px]">Nothing done yet.</p>
                            ) : (
                                <ol className="text-[13px] space-y-0.5 max-h-[240px] overflow-y-auto" aria-label="Work log">
                                    {[...run.log].reverse().map((entry, i) => (
                                        <li key={run.log.length - i} className={entry.ok ? '' : 'text-bad'}>
                                            {entry.ok ? 'Accepted: ' : 'Refused: '}
                                            {entry.text}
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </Panel>
                    </div>
                </div>
            )}
        </div>
    );
}
