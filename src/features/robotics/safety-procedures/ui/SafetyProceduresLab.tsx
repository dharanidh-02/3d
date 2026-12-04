'use client';

import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { EvidenceChip, PracticeSimulationChip, Sources } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { LOCKOUT_TERMS, LOCKOUT_TERMS_NOTE, SIMULATION_DIFFERENCES, TUTOR_LIMITS, getModuleLinks, getNotesForTopic, termName } from '../content';
import { GATED_PROCEDURES, SAFETY_SCENARIOS, TOPICS, getScenarioReview, type TopicId } from '../data/scenarios';
import {
    CURTAIN_LABEL,
    SAFETY_LAB_NOTICE,
    WARNING_SPEED_PERCENT,
    ZONE_LABEL,
    curtainEvaluation,
    describeScanner,
    estopChainHealthy,
    getCellStatus,
    getMachineAlarms,
    getPermissives,
    isRobotEnabled,
    isRunning,
    protectiveDemands,
    resetRefusals,
    robotAtHome,
    startRefusals,
    type CellAction,
    type CellStatus,
    type EventCategory,
    type FeedbackKind,
    type SafetyCellState,
} from '../engine/cell';
import { CELL, CURTAIN, ESTOP_DEVICES, OBJECT_START, PROBE_LIMITS, RANGE_LIMITS, SCANNER_MOUNTS, beamHeights, checkCoverage, getActiveFieldSet } from '../engine/devices';
import { BrowserOutcomeStore, OUTCOME_STORAGE_NOTE, createLab, getScenarioView, labReducer, type LabAction, type LabState } from '../engine/lab';
import { confirmProcedureStep, getLearnerView, startProcedure, type GatedContent, type ProcedureSession } from '../engine/procedure';
import { REVIEW_STATUS_LABEL, isVisibleToLearners, requiresExpertReview, type ReviewStatus } from '../engine/review';
import { runProgress } from '../engine/scenario';
import { ChainDiagram, CurtainView, FloorPlan } from './SafetyDiagrams';

const STATUS_TONE: Record<CellStatus, string> = { 'Emergency stop': 'bg-bad-soft text-bad', 'Protective stop': 'bg-bad-soft text-bad', 'Returning to home': 'bg-warn-soft text-warn', Running: 'bg-good-soft text-good', Ready: 'bg-accent-soft text-accent', Stopped: 'bg-sunk text-muted' };
const FEEDBACK_TONE: Record<FeedbackKind, string> = { info: 'bg-accent-soft text-accent', stop: 'bg-bad-soft text-bad', refused: 'bg-warn-soft text-warn', unsafe: 'bg-bad-soft text-bad', success: 'bg-good-soft text-good' };
const CATEGORY_LABEL: Record<EventCategory, string> = { device: 'Device', 'safety-state': 'Safety state', machine: 'Machine', 'learner-action': 'Learner action', refused: 'Refused', scenario: 'Scenario' };
const CATEGORY_TONE: Record<EventCategory, string> = { device: 'text-warn', 'safety-state': 'text-bad', machine: 'text-accent', 'learner-action': 'text-muted', refused: 'text-warn', scenario: 'text-stamp' };
const REVIEW_TONE: Record<ReviewStatus, string> = { draft: 'bg-sunk text-muted', 'pending-expert-review': 'bg-warn-soft text-warn', approved: 'bg-good-soft text-good', rejected: 'bg-bad-soft text-bad', 'revision-required': 'bg-warn-soft text-warn' };
const TUTOR_TOPIC: Record<TopicId, string> = { scanner: 'Safety laser scanner', 'light-curtain': 'Light curtain', estop: 'Emergency stop', 'cell-entry': 'Robot cell', lockout: 'Lockout/tagout' };
/** The PLC program names its protective input after a guard door; here it carries the state of the protective devices. */
const PERMISSIVE_LABEL: Record<string, string> = { 'Guard door closed': 'Protective devices clear and reset' };

const clock = (ms: number) => `T+${(ms / 1000).toFixed(1)} s`;
const mm = (m: number) => `${Math.round(m * 1000)} mm`;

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
            <span className="font-semibold tabular-nums text-right min-w-0">{children}</span>
        </div>
    );
}

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (id: T) => void }) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-1">
            {options.map((o) => (
                <button key={String(o.id)} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={`btn btn-sm ${value === o.id ? 'btn-primary' : ''}`}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

function Slider({ id, label, value, min, max, step, format, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void }) {
    return (
        <div>
            <label htmlFor={id} className="flex justify-between text-[13px] font-semibold">
                <span>{label}</span>
                <span className="tabular-nums">{format(value)}</span>
            </label>
            <input id={id} type="range" className="w-full" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
        </div>
    );
}

type Act = (action: CellAction) => void;

/* ---------------- Device controls (left panel) ---------------- */

function ScannerControls({ cell, act }: { cell: SafetyCellState; act: Act }) {
    const set = getActiveFieldSet(cell.scanner);
    const p = cell.object.present ? cell.object.position : OBJECT_START;
    const nudge = (dx: number, dy: number) => act({ type: 'place-object', position: { x: p.x + dx, y: p.y + dy } });
    return (
        <div className="space-y-3">
            <div>
                <label htmlFor="scanner-mount" className="block text-[13px] font-semibold">
                    Scanner position
                </label>
                <select id="scanner-mount" className="w-full rounded-md border border-line bg-surface p-2 text-[13px]" value={cell.scanner.mountId} onChange={(e) => act({ type: 'set-scanner-mount', mountId: e.target.value })}>
                    {SCANNER_MOUNTS.map((m) => (
                        <option key={m.id} value={m.id}>
                            {m.name}
                        </option>
                    ))}
                </select>
            </div>
            <div className="space-y-1">
                <p className="text-[13px] font-semibold">Active field set</p>
                <Choice label="Active field set" value={cell.scanner.activeFieldSetId} options={cell.scanner.fieldSets.map((f) => ({ id: f.id, label: f.name.split(':')[0] }))} onChange={(id) => act({ type: 'set-field-set', fieldSetId: id })} />
                <p className="text-muted text-[13px]">{set.name}</p>
            </div>
            <Slider id="range-protective" label="Protective field range" value={set.protectiveRange} min={RANGE_LIMITS.protective.min} max={RANGE_LIMITS.protective.max} step={0.1} format={(v) => `${v.toFixed(1)} m`} onChange={(v) => act({ type: 'set-field-range', fieldSetId: set.id, kind: 'protective', range: v })} />
            <Slider id="range-warning" label="Warning field range" value={set.warningRange} min={RANGE_LIMITS.warning.min} max={RANGE_LIMITS.warning.max} step={0.1} format={(v) => `${v.toFixed(1)} m`} onChange={(v) => act({ type: 'set-field-range', fieldSetId: set.id, kind: 'warning', range: v })} />
            <div className="flex flex-wrap gap-3 text-[13px]">
                <label className="flex items-center gap-1">
                    <input type="checkbox" checked={cell.scanner.showProtective} onChange={(e) => act({ type: 'set-field-visible', kind: 'protective', visible: e.target.checked })} /> Show protective field
                </label>
                <label className="flex items-center gap-1">
                    <input type="checkbox" checked={cell.scanner.showWarning} onChange={(e) => act({ type: 'set-field-visible', kind: 'warning', visible: e.target.checked })} /> Show warning field
                </label>
            </div>
            <p className="text-muted text-[13px]">Hiding a field changes the drawing only. Detection continues.</p>
            <div className="space-y-1 rounded-md border border-line p-3">
                <p className="text-[13px] font-semibold">Test object on the floor</p>
                <p className="text-muted text-[13px]">Click the floor plan to place it, or use the buttons (0.2 m steps).</p>
                <div className="flex flex-wrap gap-1">
                    <button type="button" className="btn btn-sm" onClick={() => nudge(-0.2, 0)} aria-label="Move the test object left">
                        Left
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => nudge(0.2, 0)} aria-label="Move the test object right">
                        Right
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => nudge(0, 0.2)} aria-label="Move the test object into the cell">
                        Inward
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => nudge(0, -0.2)} aria-label="Move the test object out of the cell">
                        Outward
                    </button>
                </div>
                <div className="flex flex-wrap gap-1">
                    <button type="button" className="btn btn-sm" onClick={() => act({ type: 'place-object', position: OBJECT_START })}>
                        Place outside the cell
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => act({ type: 'remove-object' })} disabled={!cell.object.present}>
                        Remove object
                    </button>
                </div>
                <p className="text-[13px] tabular-nums">{cell.object.present ? `Object at X ${cell.object.position.x.toFixed(2)} m, Y ${cell.object.position.y.toFixed(2)} m` : 'No object on the floor'}</p>
            </div>
        </div>
    );
}

function CurtainControls({ cell, act }: { cell: SafetyCellState; act: Act }) {
    return (
        <div className="space-y-3">
            <div className="space-y-1">
                <p className="text-[13px] font-semibold">Light curtain</p>
                <Choice label="Light curtain power" value={cell.curtain.active ? 'on' : 'off'} options={[{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }]} onChange={(id) => act({ type: 'set-curtain-active', active: id === 'on' })} />
            </div>
            <div className="space-y-1">
                <p className="text-[13px] font-semibold">Beam spacing</p>
                <Choice label="Beam spacing" value={cell.curtain.pitch} options={CURTAIN.pitches.map((p) => ({ id: p as number, label: mm(p) }))} onChange={(p) => act({ type: 'set-curtain-pitch', pitch: p })} />
                <p className="text-muted text-[13px]">
                    {beamHeights(cell.curtain).length} beams from {mm(CURTAIN.lowestBeam)} to {mm(beamHeights(cell.curtain).slice(-1)[0])} above the floor.
                </p>
            </div>
            <div className="space-y-2 rounded-md border border-line p-3">
                <p className="text-[13px] font-semibold">Test object for the opening</p>
                <Slider id="probe-height" label="Height of its centre" value={cell.probe.height} min={PROBE_LIMITS.height.min} max={PROBE_LIMITS.height.max} step={0.005} format={mm} onChange={(v) => act({ type: 'set-probe', height: v })} />
                <Slider id="probe-diameter" label="Diameter" value={cell.probe.diameter} min={PROBE_LIMITS.diameter.min} max={PROBE_LIMITS.diameter.max} step={0.005} format={mm} onChange={(v) => act({ type: 'set-probe', diameter: v })} />
                <div className="flex flex-wrap gap-1">
                    <button type="button" className="btn btn-sm" onClick={() => act({ type: 'insert-probe' })} disabled={cell.probe.inserted}>
                        Put into the opening
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => act({ type: 'remove-probe' })} disabled={!cell.probe.inserted}>
                        Take out
                    </button>
                </div>
                <p className="text-[13px]">{cell.probe.inserted ? 'The test object is in the opening.' : 'The opening is empty.'}</p>
            </div>
        </div>
    );
}

function EstopControls({ cell, act }: { cell: SafetyCellState; act: Act }) {
    return (
        <div className="space-y-2">
            {ESTOP_DEVICES.map((d) => (
                <div key={d.id} className="flex items-center gap-3">
                    <button type="button" aria-pressed={cell.estops[d.id]} aria-label={`${cell.estops[d.id] ? 'Release' : 'Press'} ${d.name}`} onClick={() => act({ type: cell.estops[d.id] ? 'release-estop' : 'press-estop', id: d.id })} className={`rounded-full w-[64px] h-[64px] shrink-0 border-4 border-[var(--bad)] font-extrabold text-[11px] leading-tight text-bad ${cell.estops[d.id] ? 'bg-bad-soft' : 'bg-surface'}`}>
                        {cell.estops[d.id] ? 'Release' : 'Press'}
                    </button>
                    <p className="text-[13px]">
                        <span className="font-semibold block">{d.name}</span>
                        <span className={cell.estops[d.id] ? 'text-bad' : 'text-muted'}>{cell.estops[d.id] ? 'Pressed' : 'Released'}</span>
                    </p>
                </div>
            ))}
            <p className="text-muted text-[13px]">Press a button to open the chain. Press it again to release it.</p>
        </div>
    );
}

/* ---------------- Scenario panel ---------------- */

function ScenarioPanel({ lab, topic, dispatch }: { lab: LabState; topic: TopicId; dispatch: Dispatch<LabAction> }) {
    const view = getScenarioView(lab);
    if (view) {
        const { scenario, run } = view;
        return (
            <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-[14px] flex-1 min-w-[140px]">{scenario.title}</p>
                    <span className={`chip ${run.status === 'completed' ? 'bg-good-soft text-good' : run.status === 'failed' ? 'bg-bad-soft text-bad' : 'bg-accent-soft text-accent'}`}>{run.status === 'completed' ? 'Completed' : run.status === 'failed' ? 'Failed' : 'In progress'}</span>
                </div>
                <p className="text-[13px] text-muted">Starts with: {scenario.initialState}</p>
                <div role="status" className="rounded-md bg-sunk p-3 text-[14px]">
                    {run.status === 'failed' && run.failure && (
                        <>
                            <p className="font-bold text-bad">Failed: {run.failure.description}</p>
                            <p>{run.failure.explanation}</p>
                        </>
                    )}
                    {run.status === 'completed' && <p className="font-bold text-good">Completed. Demonstrated in simulation. Not a licence or authorisation.</p>}
                    {run.status === 'in-progress' && view.instruction && (
                        <p>
                            <span className="font-bold">
                                Step {run.stepIndex + 1} of {scenario.steps.length}:{' '}
                            </span>
                            {view.instruction}
                        </p>
                    )}
                    {view.missing.length > 0 && (
                        <>
                            <p className="font-bold">Every step is done, but the scenario is not complete. Still missing:</p>
                            <ul className="list-disc pl-5">
                                {view.missing.map((m) => (
                                    <li key={m}>{m}</li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>
                <ol className="text-[13px] space-y-0.5">
                    {scenario.steps.map((s, i) => {
                        const done = run.completedStepIds.includes(s.id);
                        const current = run.status === 'in-progress' && run.stepIndex === i;
                        return (
                            <li key={s.id} className={`rounded px-2 py-0.5 ${current ? 'bg-accent-soft' : ''}`} aria-current={current ? 'step' : undefined}>
                                <span className={done ? 'text-good font-semibold' : 'text-muted'}>{done ? 'Done' : current ? 'Now' : 'To do'}</span> {i + 1}. {s.instruction}
                            </li>
                        );
                    })}
                </ol>
                <details>
                    <summary className="text-[13px] font-semibold cursor-pointer">Objectives and unsafe actions</summary>
                    <ul className="list-disc pl-5 text-[13px] mt-1">
                        {scenario.objectives.map((o) => (
                            <li key={o}>{o}</li>
                        ))}
                    </ul>
                    <p className="text-[13px] font-semibold mt-2">These actions fail the scenario:</p>
                    <ul className="list-disc pl-5 text-[13px]">
                        {scenario.unsafeRules.map((r) => (
                            <li key={r.id}>{r.description}</li>
                        ))}
                    </ul>
                </details>
                <div className="flex flex-wrap gap-1">
                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'restart-scenario' })}>
                        Restart scenario
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'leave-scenario' })}>
                        Leave scenario
                    </button>
                </div>
            </div>
        );
    }
    const scenarios = SAFETY_SCENARIOS.filter((s) => s.topicId === topic);
    if (!scenarios.length) return <p className="text-muted text-[14px]">No scenario is available for this topic. See the review status in the centre panel.</p>;
    return (
        <ul className="space-y-2">
            {scenarios.map((s) => {
                const outcome = lab.outcomes[s.id];
                const review = getScenarioReview(s);
                const visible = !!review && isVisibleToLearners(review);
                return (
                    <li key={s.id} className="rounded-md bg-sunk p-3 space-y-1">
                        <p className="font-bold text-[14px]">{s.title}</p>
                        <p className="text-[13px]">{s.description}</p>
                        <p className="text-muted text-[13px]">{outcome ? `Attempts ${outcome.attempts}, completed ${outcome.completions}, failed ${outcome.failures}` : 'Not attempted yet'}</p>
                        <button type="button" className="btn btn-sm btn-primary" disabled={!visible} onClick={() => dispatch({ type: 'start-scenario', scenarioId: s.id })}>
                            Start scenario
                        </button>
                    </li>
                );
            })}
            <li className="text-muted text-[13px]">Without a scenario you can explore freely: the cell logic still refuses anything it can detect as unsafe.</li>
        </ul>
    );
}

/* ---------------- Gated sections (cell entry, lockout) ---------------- */

function ProcedureRunner({ item, cell }: { item: GatedContent; cell: SafetyCellState }) {
    const view = getLearnerView(item);
    const [session, setSession] = useState<ProcedureSession | null>(null);
    const [answers, setAnswers] = useState<Record<string, number>>({});
    const [message, setMessage] = useState<string | null>(null);
    if (!view.visible || !view.body) return null;
    const body = view.body;
    const confirm = (stepId: string) => {
        if (!session) return;
        const result = confirmProcedureStep(item, session, stepId, cell);
        setSession(result.session);
        setMessage(result.verdict?.unsafe ? `${result.verdict.unsafe.description} ${result.verdict.unsafe.explanation}` : (result.verdict?.stepCompleted?.explanation ?? null));
    };
    return (
        <div className="space-y-3">
            <p className="text-[14px]">{body.overview}</p>
            <p className="text-muted text-[13px]">Source: {body.sourceNote}</p>
            <div>
                <p className="font-bold text-[14px]">Hazards</p>
                <ul className="list-disc pl-5 text-[14px]">
                    {body.hazards.map((h) => (
                        <li key={h}>{h}</li>
                    ))}
                </ul>
            </div>
            <div>
                <p className="font-bold text-[14px]">Training instructions</p>
                <ul className="list-disc pl-5 text-[14px]">
                    {body.instructions.map((h) => (
                        <li key={h}>{h}</li>
                    ))}
                </ul>
            </div>
            <div className="space-y-1">
                <p className="font-bold text-[14px]">Walkthrough</p>
                {!session ? (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => setSession(startProcedure(item))}>
                        Start walkthrough
                    </button>
                ) : (
                    <>
                        <p className="text-[13px]" role="status">
                            {session.run.status === 'failed' ? 'Failed. An unsafe step fails the walkthrough.' : session.run.status === 'completed' ? 'Completed. Demonstrated in simulation. Not a licence or authorisation.' : 'Confirm each step in order. A step out of order, or with a required condition missing, fails the walkthrough.'}
                        </p>
                        <ol className="space-y-1">
                            {body.steps.map((s, i) => (
                                <li key={s.id} className="flex flex-wrap items-center gap-2 text-[14px]">
                                    <span className="flex-1 min-w-[160px]">
                                        {i + 1}. {s.instruction}
                                    </span>
                                    {session.confirmedStepIds.includes(s.id) ? (
                                        <span className="chip bg-good-soft text-good">Confirmed</span>
                                    ) : (
                                        <button type="button" className="btn btn-sm" disabled={session.run.status !== 'in-progress'} onClick={() => confirm(s.id)}>
                                            Confirm
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ol>
                        {message && <p className="rounded-md bg-sunk p-2 text-[13px]">{message}</p>}
                        <button type="button" className="btn btn-sm" onClick={() => { setSession(startProcedure(item)); setMessage(null); }}>
                            Restart walkthrough
                        </button>
                    </>
                )}
            </div>
            {body.checkpoints.length > 0 && (
                <div className="space-y-2">
                    <p className="font-bold text-[14px]">Checkpoints</p>
                    {body.checkpoints.map((c) => (
                        <fieldset key={c.id} className="rounded-md bg-sunk p-3 space-y-1">
                            <legend className="text-[14px] font-semibold">{c.question}</legend>
                            {c.options.map((o, i) => (
                                <label key={o} className="flex items-center gap-2 text-[14px]">
                                    <input type="radio" name={c.id} checked={answers[c.id] === i} onChange={() => setAnswers((a) => ({ ...a, [c.id]: i }))} /> {o}
                                </label>
                            ))}
                            {answers[c.id] !== undefined && <p className={`text-[13px] ${answers[c.id] === c.correctIndex ? 'text-good' : 'text-bad'}`}>{answers[c.id] === c.correctIndex ? 'Correct. ' : 'Not correct. '}{c.explanation}</p>}
                        </fieldset>
                    ))}
                </div>
            )}
        </div>
    );
}

function GatedSection({ topic, cell }: { topic: 'cell-entry' | 'lockout'; cell: SafetyCellState }) {
    const item = GATED_PROCEDURES.find((p) => p.sectionId === topic)!;
    const view = getLearnerView(item);
    return (
        <div className="space-y-3">
            <div className="rounded-md border border-line p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-[14px] flex-1 min-w-[160px]">{item.title}</p>
                    <span className={`chip ${REVIEW_TONE[item.review.status]}`}>Review status: {REVIEW_STATUS_LABEL[item.review.status]}</span>
                </div>
                <p className="text-[13px] text-muted">
                    Review states: {Object.values(REVIEW_STATUS_LABEL).join(', ')}. {requiresExpertReview(item.review) ? 'Only content marked Approved by the authorised safety reviewer is shown to learners.' : ''}
                </p>
                {view.visible ? (
                    <p className="text-[13px]">
                        Approved by {item.review.approvedBy?.name} ({item.review.approvedBy?.qualification}) on {item.review.approvedAt}.
                    </p>
                ) : (
                    <div className="rounded-md bg-warn-soft text-warn p-3 text-[14px]" role="status">
                        <p className="font-bold">Content unavailable</p>
                        <p>{view.notice}</p>
                        <p>{item.review.note}</p>
                    </div>
                )}
            </div>
            {view.visible ? (
                <ProcedureRunner item={item} cell={cell} />
            ) : (
                <p className="text-[14px]">
                    {topic === 'cell-entry'
                        ? 'What you can do now: read the general notes on access hazards below, and use the scanner, light-curtain and emergency-stop topics to see how the safeguards of this practice cell behave. No entry sequence, checklist or entry scenario is offered until one has been approved.'
                        : 'What you can do now: read the general, non-operational notes and the word meanings below. No lockout steps, walkthrough, checkpoints or assessment are offered until reviewed material has been approved.'}
                </p>
            )}
            {topic === 'cell-entry' && (
                <div className="rounded-md bg-sunk p-3 space-y-1">
                    <p className="font-bold text-[14px]">Present state of the practice cell</p>
                    <Row label="Cell status">{getCellStatus(cell)}</Row>
                    <Row label="Robot enable">{isRobotEnabled(cell) ? 'ON' : 'OFF'}</Row>
                    <Row label="Scanner">{ZONE_LABEL[describeScanner(cell).zone]}</Row>
                    <Row label="Light curtain">{CURTAIN_LABEL[curtainEvaluation(cell).status]}</Row>
                    <Row label="Emergency-stop chain">{estopChainHealthy(cell) ? 'Closed' : 'Open'}</Row>
                    <p className="text-muted text-[13px]">This shows the simulation state only. It is not an entry checklist.</p>
                </div>
            )}
            {topic === 'lockout' && (
                <div className="space-y-1">
                    <p className="font-bold text-[14px]">Word meanings</p>
                    <dl className="grid gap-2 md:grid-cols-2">
                        {LOCKOUT_TERMS.map((t) => (
                            <div key={t.term} className="rounded-md bg-sunk p-3">
                                <dt className="font-bold text-[14px] flex flex-wrap items-center gap-2">
                                    {t.term} <EvidenceChip label={t.evidence} />
                                </dt>
                                <dd className="text-[14px]">{t.meaning}</dd>
                            </div>
                        ))}
                    </dl>
                    <p className="text-muted text-[13px]">{LOCKOUT_TERMS_NOTE}</p>
                </div>
            )}
        </div>
    );
}

/* ---------------- Notes ---------------- */

function Notes({ topic, open }: { topic: TopicId; open: boolean }) {
    const notes = getNotesForTopic(topic);
    return (
        <details className="card p-4" open={open}>
            <summary className="font-extrabold text-[16px] cursor-pointer">Concepts for this topic</summary>
            <div className="grid gap-3 md:grid-cols-2 mt-3">
                {notes.map((n) => {
                    const terms = n.glossaryTermIds.map(termName).filter((t): t is string => !!t);
                    return (
                        <div key={n.id} className="rounded-md bg-sunk p-3 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[14px]">{n.title}</span>
                                <EvidenceChip label={n.evidence} />
                            </div>
                            <p className="text-[14px]">{n.text}</p>
                            {n.sources.length > 0 && <Sources sources={n.sources} />}
                            {terms.length > 0 && <p className="text-muted text-[13px]">Glossary: {terms.join(', ')}</p>}
                        </div>
                    );
                })}
            </div>
            <div className="mt-3 space-y-1">
                <p className="font-bold text-[14px]">How this simulation differs from a real safety system</p>
                <ul className="list-disc pl-5 text-[13px] space-y-0.5">
                    {SIMULATION_DIFFERENCES.map((d) => (
                        <li key={d}>{d}</li>
                    ))}
                </ul>
            </div>
            <div className="mt-3 space-y-1">
                <p className="font-bold text-[14px]">Related modules</p>
                <ul className="grid gap-1 md:grid-cols-2 text-[13px]">
                    {getModuleLinks().map((m) => (
                        <li key={m.id} className="flex flex-wrap items-center gap-2">
                            {m.href ? (
                                <Link href={m.href} className="btn btn-sm">
                                    <Glyph e={m.icon} size={16} /> {m.name}
                                </Link>
                            ) : (
                                <span className="chip bg-sunk text-muted">{m.name}: not built yet</span>
                            )}
                            <span className="text-muted">{m.detail}</span>
                        </li>
                    ))}
                </ul>
                <p className="text-muted text-[13px]">{TUTOR_LIMITS}</p>
            </div>
        </details>
    );
}

/* ---------------- The lab ---------------- */

/** Safety & Procedures Lab (Timeline Task 12): scanner fields, light curtain, emergency-stop chain, and the gated cell-entry and lockout sections. */
export function SafetyProceduresLab() {
    const [lab, dispatch] = useReducer(labReducer, undefined, () => createLab());
    const [topic, setTopic] = useState<TopicId>('scanner');
    const [category, setCategory] = useState<EventCategory | 'all'>('all');
    const { mode, setTopic: setTutorTopic } = useModuleShell();
    const store = useRef<BrowserOutcomeStore | null>(null);
    const loaded = useRef(false);
    const cell = lab.cell;
    const act: Act = (action) => dispatch({ type: 'cell', action });

    // Scenario results of this browser.
    useEffect(() => {
        store.current = new BrowserOutcomeStore();
        dispatch({ type: 'load-outcomes', outcomes: store.current.load() });
        loaded.current = true;
    }, []);
    useEffect(() => {
        if (loaded.current) store.current?.save(lab.outcomes);
    }, [lab.outcomes]);

    // Simulated time: smooth while the robot moves, a slow clock otherwise.
    const moving = isRunning(cell) || cell.recovering;
    useEffect(() => {
        if (!moving) {
            const timer = setInterval(() => dispatch({ type: 'cell', action: { type: 'tick', seconds: 0.2 } }), 200);
            return () => clearInterval(timer);
        }
        let frame = 0;
        let last = performance.now();
        const loop = (now: number) => {
            const seconds = (now - last) / 1000;
            last = now;
            if (seconds > 0) dispatch({ type: 'cell', action: { type: 'tick', seconds } });
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frame);
    }, [moving]);

    useEffect(() => {
        setTutorTopic(TUTOR_TOPIC[topic]);
        return () => setTutorTopic(null);
    }, [topic, setTutorTopic]);

    const view = getScenarioView(lab);
    const status = getCellStatus(cell);
    const scanner = describeScanner(cell);
    const curtain = curtainEvaluation(cell);
    const coverage = useMemo(() => checkCoverage(cell.scanner), [cell.scanner]);
    const permissives = getPermissives(cell);
    const alarms = getMachineAlarms(cell);
    const demands = protectiveDemands(cell);
    const events = useMemo(() => [...cell.events].reverse().filter((e) => category === 'all' || e.category === category), [cell.events, category]);
    const gated = topic === 'cell-entry' || topic === 'lockout';
    const topicInfo = TOPICS.find((t) => t.id === topic)!;
    const selectTopic = (id: TopicId) => {
        // A running scenario belongs to its topic; choosing another topic leaves it.
        if (view && view.scenario.topicId !== id) dispatch({ type: 'leave-scenario' });
        setTopic(id);
    };

    return (
        <div className="space-y-4">
            <header className="card p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-extrabold text-[22px] flex-1 min-w-[200px]">Safety &amp; Procedures Lab</h1>
                    <PracticeSimulationChip />
                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'reset-simulation' })}>
                        Reset simulation
                    </button>
                </div>
                <div className="flex flex-wrap items-center gap-2" role="status" aria-label="Lab state">
                    <span className="text-[14px] font-semibold">{CELL.name}</span>
                    <span className={`chip ${STATUS_TONE[status]}`}>Safety status: {status}</span>
                    <span className="chip bg-sunk text-muted">Scenario: {view ? view.scenario.title : 'none (free exploration)'}</span>
                    {view && (
                        <span className={`chip ${view.run.status === 'failed' ? 'bg-bad-soft text-bad' : view.run.status === 'completed' ? 'bg-good-soft text-good' : 'bg-accent-soft text-accent'}`}>
                            Progress: {view.run.status === 'failed' ? 'failed' : `${runProgress(view.scenario, view.run)} %`}
                        </span>
                    )}
                </div>
                {view && (
                    <div className="h-2 rounded-full bg-sunk overflow-hidden" role="progressbar" aria-label="Scenario progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={runProgress(view.scenario, view.run)}>
                        <div className={`h-full ${view.run.status === 'failed' ? 'bg-[var(--bad)]' : 'bg-[var(--accent)]'}`} style={{ width: `${runProgress(view.scenario, view.run)}%` }} />
                    </div>
                )}
                <p className="rounded-md bg-warn-soft text-warn p-3 text-[13px] font-semibold">{SAFETY_LAB_NOTICE}</p>
            </header>

            <Notes topic={topic} open={mode === 'learn'} />

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,330px)_minmax(0,1fr)_minmax(0,330px)] items-start">
                {/* Left: topics, scenarios, devices */}
                <div className="space-y-4 min-w-0">
                    <Panel title="Safety topics" id="topics-title">
                        <ul className="space-y-1">
                            {TOPICS.map((t) => (
                                <li key={t.id}>
                                    <button type="button" aria-pressed={topic === t.id} onClick={() => selectTopic(t.id)} className={`w-full text-left rounded-md p-2 bg-sunk ${topic === t.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                        <span className="font-bold text-[14px] flex flex-wrap items-center gap-2">
                                            {t.name}
                                            {t.gated && <span className="chip bg-warn-soft text-warn">Needs approval</span>}
                                        </span>
                                        <span className="text-muted text-[13px] block">{t.summary}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </Panel>
                    <Panel title="Training scenarios" id="scenarios-title">
                        <ScenarioPanel lab={lab} topic={topic} dispatch={dispatch} />
                        <p className="text-muted text-[13px]">{OUTCOME_STORAGE_NOTE}</p>
                    </Panel>
                    {!gated && (
                        <Panel title="Device" id="device-title" aside={<PracticeSimulationChip />}>
                            {topic === 'scanner' && <ScannerControls cell={cell} act={act} />}
                            {topic === 'light-curtain' && <CurtainControls cell={cell} act={act} />}
                            {topic === 'estop' && <EstopControls cell={cell} act={act} />}
                        </Panel>
                    )}
                </div>

                {/* Centre: the cell */}
                <div className="space-y-4 min-w-0 md:col-span-2 xl:col-span-1 md:order-last xl:order-none">
                    <Panel title={topicInfo.name} id="cell-title" aside={<span className={`chip ${STATUS_TONE[status]}`}>{status}</span>}>
                        {gated && <GatedSection topic={topic as 'cell-entry' | 'lockout'} cell={cell} />}
                        {topic === 'light-curtain' && (
                            <>
                                <CurtainView cell={cell} />
                                <p className="text-muted text-[13px]">Front view of the loading opening. Green beams are clear, red beams are interrupted. The dashed circle shows where the test object will go in.</p>
                            </>
                        )}
                        {topic === 'estop' && <ChainDiagram cell={cell} />}
                        {topic !== 'lockout' && (
                            <>
                                <FloorPlan cell={cell} coverage={coverage} showCoverage={topic === 'scanner'} onPlace={(p) => act({ type: 'place-object', position: p })} />
                                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted" aria-label="Legend">
                                    <li><span className="text-bad font-bold">Red area</span> protective field</li>
                                    <li><span className="text-warn font-bold">Amber area</span> warning field</li>
                                    <li><span className="text-stamp font-bold">Round marker</span> test object</li>
                                    <li>Dashed circle: robot movement zone</li>
                                    <li>Line on the left wall: light curtain</li>
                                    <li>Squares outside the fence: emergency stops</li>
                                </ul>
                                <p className="text-muted text-[13px]">Top view, {CELL.width} m by {CELL.depth} m. Click the floor to place the test object. All dimensions are Practice simulation values.</p>
                            </>
                        )}
                    </Panel>
                </div>

                {/* Right: controls, conditions, explanations */}
                <div className="space-y-4 min-w-0">
                    <Panel title="Cell controls" id="controls-title" aside={<span className={`chip ${isRobotEnabled(cell) ? 'bg-good-soft text-good' : 'bg-sunk text-muted'}`}>Robot enable: {isRobotEnabled(cell) ? 'ON' : 'OFF'}</span>}>
                        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Cell commands">
                            <button type="button" className="btn btn-primary justify-center" onClick={() => act({ type: 'start-cycle' })}>
                                Start
                            </button>
                            <button type="button" className="btn justify-center" onClick={() => act({ type: 'stop-cycle' })}>
                                Stop
                            </button>
                            <button type="button" className="btn justify-center" onClick={() => act({ type: 'request-reset' })}>
                                Request reset
                            </button>
                            <button type="button" className="btn justify-center" onClick={() => act({ type: 'return-home' })}>
                                Return home
                            </button>
                        </div>
                        <p className="text-muted text-[13px]">The buttons are never disabled: an action that is not allowed is refused by the simulation logic, with the reason.</p>
                        {cell.feedback && (
                            <div className={`rounded-md p-3 text-[14px] ${FEEDBACK_TONE[cell.feedback.kind]}`} role="status" aria-label="Explanation">
                                <p className="font-bold">{cell.feedback.title}</p>
                                <p>{cell.feedback.text}</p>
                            </div>
                        )}
                    </Panel>
                    <Panel title="Current conditions" id="conditions-title">
                        <Row label="Cell status">{status}</Row>
                        <Row label="Robot">{isRunning(cell) ? `Moving at ${cell.machine.speedPercent} %` : cell.recovering ? 'Returning to home' : robotAtHome(cell) ? 'Stopped at home' : 'Stopped away from home'}</Row>
                        <Row label="Scanner">{ZONE_LABEL[scanner.zone]}</Row>
                        <Row label="Light curtain">{CURTAIN_LABEL[curtain.status]}</Row>
                        <Row label="Emergency-stop chain">{estopChainHealthy(cell) ? 'Closed' : 'Open'}</Row>
                        <Row label="Emergency stop latch">{cell.machine.estopLatched ? 'Latched' : 'Not latched'}</Row>
                        <Row label="Protective stop latch">{cell.protectiveLatched ? 'Latched' : 'Not latched'}</Row>
                        {curtain.undetectedIntrusion && cell.curtain.active && <p className="rounded-md bg-bad-soft text-bad p-2 text-[13px] font-semibold">An object is in the loading opening and the light curtain does not detect it.</p>}
                    </Panel>
                    {!gated && (
                        <Panel title="Device information" id="device-info-title">
                            {topic === 'scanner' && (
                                <>
                                    <Row label="Position">{scanner.mount}</Row>
                                    <Row label="Field set">{scanner.fieldSet}</Row>
                                    <Row label="Protective range">{scanner.protectiveRange.toFixed(1)} m</Row>
                                    <Row label="Warning range">{scanner.warningRange.toFixed(1)} m</Row>
                                    <Row label="Detection">{ZONE_LABEL[scanner.zone]}</Row>
                                    <Row label="Warning-field response">Speed {WARNING_SPEED_PERCENT} %</Row>
                                    <Row label="Protective-field response">Protective stop, latched</Row>
                                    <div className={`rounded-md p-2 text-[13px] ${coverage.covered ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`} role="status" aria-label="Coverage check">
                                        <p className="font-bold">Coverage check: {coverage.covered ? 'no undetected route' : 'undetected route found'}</p>
                                        <p>{coverage.covered ? 'The test object cannot reach the robot movement zone from the access opening without touching the protective field.' : 'The dashed line on the floor plan shows a route to the robot movement zone that never touches the protective field.'}</p>
                                    </div>
                                    <p className="text-muted text-[13px]">A grid search on this floor plan. It is a teaching check, not a validation of a protective field, and these ranges are not safety distances.</p>
                                </>
                            )}
                            {topic === 'light-curtain' && (
                                <>
                                    <Row label="Power">{cell.curtain.active ? 'On' : 'Off'}</Row>
                                    <Row label="Beam spacing">{mm(cell.curtain.pitch)}</Row>
                                    <Row label="Beams">{String(beamHeights(cell.curtain).length)}</Row>
                                    <Row label="Outputs">{curtain.status === 'clear' ? 'ON' : 'OFF'}</Row>
                                    <Row label="Interrupted beams">{String(curtain.interruptedBeams.length)}</Row>
                                    <Row label="Response">Protective stop, latched</Row>
                                    <p className="text-muted text-[13px]">Switched off, a light curtain gives no enable signal, so the cell cannot run.</p>
                                </>
                            )}
                            {topic === 'estop' && (
                                <>
                                    {ESTOP_DEVICES.map((d) => (
                                        <Row key={d.id} label={d.name}>
                                            {cell.estops[d.id] ? 'Pressed' : 'Released'}
                                        </Row>
                                    ))}
                                    <Row label="Chain">{estopChainHealthy(cell) ? 'Closed' : 'Open'}</Row>
                                    <Row label="Response">Emergency stop, latched</Row>
                                    <p className="text-muted text-[13px]">Affected: robot motion, the running program and the robot enable from the cell PLC.</p>
                                </>
                            )}
                        </Panel>
                    )}
                    <Panel title="Interlock status" id="interlock-title">
                        <ul className="text-[13px] space-y-0.5">
                            {permissives.conditions.map((c) => (
                                <li key={c.label} className="flex justify-between gap-2">
                                    <span>{PERMISSIVE_LABEL[c.label] ?? c.label}</span>
                                    <span className={`font-semibold ${c.satisfied ? 'text-good' : 'text-bad'}`}>{c.satisfied ? 'OK' : 'Missing'}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="text-muted text-[13px]">Robot-enable permissives of the cell PLC program (Control Logic Lab), run by the Machine Operation engine.</p>
                        {demands.length > 0 && (
                            <div className="rounded-md bg-bad-soft text-bad p-2 text-[13px]">
                                <p className="font-bold">Stop demanded now</p>
                                <ul className="list-disc pl-5">
                                    {demands.map((d) => (
                                        <li key={d}>{d}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {status !== 'Running' && startRefusals(cell).length > 0 && (
                            <div className="rounded-md bg-sunk p-2 text-[13px]">
                                <p className="font-bold">Start is not possible now</p>
                                <ul className="list-disc pl-5">
                                    {startRefusals(cell).map((d) => (
                                        <li key={d}>{d}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {(cell.machine.estopLatched || cell.protectiveLatched) && resetRefusals(cell).length === 0 && <p className="rounded-md bg-accent-soft text-accent p-2 text-[13px]">Every device is healthy. Reset would be accepted.</p>}
                        {alarms.length > 0 && (
                            <div className="text-[13px]">
                                <p className="font-bold">Machine alarms</p>
                                <ul className="list-disc pl-5">
                                    {alarms.map((a) => (
                                        <li key={a.id}>{a.title}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </Panel>
                </div>
            </div>

            <Panel title="Event history" id="events-title" aside={<span className="chip bg-sunk text-muted">{clock(cell.machine.clockMs)}</span>}>
                <div className="flex flex-wrap items-center gap-3">
                    <label className="text-[13px] font-semibold flex items-center gap-1">
                        Category
                        <select className="rounded-md border border-line bg-surface p-1 text-[13px]" value={category} onChange={(e) => setCategory(e.target.value as EventCategory | 'all')}>
                            <option value="all">All</option>
                            {(Object.keys(CATEGORY_LABEL) as EventCategory[]).map((c) => (
                                <option key={c} value={c}>
                                    {CATEGORY_LABEL[c]}
                                </option>
                            ))}
                        </select>
                    </label>
                    <span className="text-muted text-[13px]">Newest first. Times are simulated seconds since the simulation or scenario started.</span>
                </div>
                {events.length === 0 ? (
                    <p className="text-muted text-[14px]">No events yet.</p>
                ) : (
                    <ol className="space-y-1 max-h-[360px] overflow-y-auto" aria-label="Events">
                        {events.map((e) => (
                            <li key={e.id} className="rounded-md bg-sunk p-2 text-[13px]">
                                <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                                    <span className="font-mono text-muted">{e.id}</span>
                                    <span className="font-mono text-muted">{clock(e.atMs)}</span>
                                    <span className={`font-semibold ${CATEGORY_TONE[e.category]}`}>{CATEGORY_LABEL[e.category]}</span>
                                    <span className="font-semibold">{e.device}</span>
                                    {e.scenarioId && <span className="text-muted">Scenario: {e.scenarioId}</span>}
                                </div>
                                <p>{e.description}</p>
                                {(e.previous || e.current) && (
                                    <p className="text-muted">
                                        {e.previous ?? 'none'} &rarr; {e.current ?? 'none'}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ol>
                )}
            </Panel>
        </div>
    );
}
