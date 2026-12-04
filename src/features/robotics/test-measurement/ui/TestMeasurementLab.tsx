'use client';

import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { EvidenceChip, PracticeSimulationChip, Sources } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { INSTRUMENT_DIFFERENCES, TUTOR_LIMITS, getModuleLinks, getNotes, termName, type NoteTopic } from '../content';
import { ANALOG_LIMITS, BENCH_NOTICE, BENCH_PROGRAM, FAULTS, IO_POINTS, OPERABLE_DEVICES, PRESSURE_RANGE, PULSE_FREQUENCY, deviceActuated, getFault, getPoint, getPointView, waveformSources, type BenchAction, type ConveyorSpeed, type FaultId } from '../engine/bench';
import { METER_MODES, UNSUPPORTED_METER_MODES, type MeterMode } from '../engine/circuit';
import { BrowserHistoryStore, ENVIRONMENTS, EXERCISES, HISTORY_STORAGE_NOTE, activeClockMs, checkoutReady, createLab, getExercise, getExerciseCriteria, getMeterCircuit, getMeterReading, getMismatches, getReportSummary, getScopeCapture, labReducer, toStoredHistory, type Environment, type LabAction, type LabState, type TestStatus } from '../engine/lab';
import { TIME_BASES, getSignalViews } from '../engine/signals';
import { estopChainHealthy, getCellStatus } from '../../safety-procedures/engine/cell';
import { LoopDiagram, ScopeScreen, TraceChart } from './TestDiagrams';

type Category = 'checkout' | 'instruments' | 'signals';
type Instrument = 'multimeter' | 'oscilloscope';
type BottomTab = 'log' | 'measurements' | 'events' | 'report' | 'diagnostics';

const CATEGORIES: { id: Category; label: string; summary: string }[] = [
    { id: 'checkout', label: 'I/O checkout', summary: 'Operate each point and verify its address.' },
    { id: 'instruments', label: 'Instruments', summary: 'Multimeter and oscilloscope.' },
    { id: 'signals', label: 'Signal checks', summary: 'Monitor, traces and fault scenarios.' },
];
const INSTRUMENTS: { id: Instrument; label: string; why: string }[] = [
    { id: 'multimeter', label: 'Digital multimeter', why: 'For a level that holds still: is the voltage there, is the path unbroken, what is the resistance of this part?' },
    { id: 'oscilloscope', label: 'Oscilloscope', why: 'For a signal that changes quickly: it draws voltage against time, so the shape, the period and the frequency can be read.' },
];
const BOTTOM_TABS: { id: BottomTab; label: string }[] = [
    { id: 'log', label: 'Test log' },
    { id: 'measurements', label: 'Measurement history' },
    { id: 'events', label: 'Signal events' },
    { id: 'diagnostics', label: 'Diagnostic messages' },
    { id: 'report', label: 'Test report' },
];
const STATUS_TONE: Record<TestStatus, string> = { Pass: 'bg-good-soft text-good', Fail: 'bg-bad-soft text-bad', 'Not Tested': 'bg-sunk text-muted', 'In Progress': 'bg-accent-soft text-accent' };
const MESSAGE_TONE = { info: 'bg-accent-soft text-accent', refused: 'bg-warn-soft text-warn', pass: 'bg-good-soft text-good', fail: 'bg-bad-soft text-bad' };
const TRACE_WINDOW_MS = 20000;
/** Signals worth watching together with a point. */
const COMPANIONS: Record<string, string[]> = { 'DI-1': ['DQ-1'], 'DI-2': ['DQ-1'], 'DI-3': ['DQ-4', 'CYL'], 'DI-4': ['DQ-3', 'CYL'], 'DI-5': ['DQ-2'], 'DI-6': ['DQ-1', 'DQ-5'], 'AI-1': ['AI-1.V', 'DQ-6'] };

const clock = (ms: number) => `T+${(ms / 1000).toFixed(1)} s`;
const now = () => new Date().toISOString();
const shortTime = (iso: string) => iso.replace('T', ' ').slice(0, 19);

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

/** A table that scrolls inside its own box on a small screen. */
function TableBox({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="overflow-x-auto relative max-w-full" role="region" aria-label={label} tabIndex={0}>
            {children}
        </div>
    );
}

type Send = Dispatch<LabAction>;

/* ---------------- Bench controls ---------------- */

function BenchControls({ lab, send }: { lab: LabState; send: Send }) {
    const bench = lab.bench;
    const act = (action: BenchAction) => send({ type: 'bench', action });
    return (
        <Panel title="Test bench" id="bench-title" aside={<PracticeSimulationChip />}>
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-semibold">24 V supply</span>
                <Choice label="Bench supply" value={bench.powered ? 'on' : 'off'} options={[{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }]} onChange={(id) => act({ type: 'set-power', on: id === 'on' })} />
            </div>
            <div className="grid gap-1 sm:grid-cols-2">
                {OPERABLE_DEVICES.map((p) => {
                    const on = bench.devices[p.name];
                    return (
                        <button key={p.id} type="button" className="btn btn-sm justify-between" aria-pressed={on} aria-label={`${p.label}: ${p.states[on ? 1 : 0]}. Change.`} onClick={() => act({ type: 'operate-device', name: p.name, actuated: !on })}>
                            <span>{p.label}</span>
                            <span className={on ? 'text-good' : 'text-muted'}>{p.states[on ? 1 : 0]}</span>
                        </button>
                    );
                })}
                <button type="button" className="btn btn-sm justify-between" aria-pressed={bench.limitByHand} aria-label={`Limit switch lever by hand: ${bench.limitByHand ? 'pushed' : 'free'}. Change.`} onClick={() => act({ type: 'set-limit-by-hand', actuated: !bench.limitByHand })}>
                    <span>Limit switch lever (by hand)</span>
                    <span className={bench.limitByHand ? 'text-good' : 'text-muted'}>{bench.limitByHand ? 'Pushed' : 'Free'}</span>
                </button>
            </div>
            <div>
                <label htmlFor="bench-pressure" className="flex justify-between text-[13px] font-semibold">
                    <span>Air pressure regulator</span>
                    <span className="tabular-nums">{bench.pressureSetpoint.toFixed(1)} bar</span>
                </label>
                <input id="bench-pressure" type="range" className="w-full" min={PRESSURE_RANGE.min} max={PRESSURE_RANGE.max} step={0.5} value={bench.pressureSetpoint} onChange={(e) => act({ type: 'set-pressure', bar: Number(e.target.value) })} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-semibold">Conveyor speed</span>
                <Choice<ConveyorSpeed> label="Conveyor speed" value={bench.conveyorSpeed} options={(Object.keys(PULSE_FREQUENCY) as ConveyorSpeed[]).map((s) => ({ id: s, label: s[0].toUpperCase() + s.slice(1) }))} onChange={(speed) => act({ type: 'set-conveyor-speed', speed })} />
            </div>
            <div className="flex flex-wrap gap-1 text-[13px]" role="status" aria-label="Station state">
                <span className="chip bg-sunk text-muted">Clamp cylinder {Math.round(bench.cylinder * 100)} %</span>
                <span className="chip bg-sunk text-muted">Limit switch {deviceActuated(bench, 'LimitSwitch') ? 'actuated' : 'not actuated'}</span>
                <span className="chip bg-sunk text-muted">Conveyor {bench.pulseFrequency > 0 ? 'running' : 'stopped'}</span>
            </div>
            <details>
                <summary className="text-[13px] font-semibold cursor-pointer">Bench PLC program (run by the Control Logic Lab engine)</summary>
                <pre className="text-[12px] bg-sunk rounded-md p-2 overflow-x-auto mt-1">{BENCH_PROGRAM}</pre>
            </details>
        </Panel>
    );
}

function CellControls({ lab, send }: { lab: LabState; send: Send }) {
    const cell = lab.cell;
    const act = (action: Extract<LabAction, { type: 'cell' }>['action']) => send({ type: 'cell', action });
    const inField = cell.object.present;
    return (
        <Panel title="Robot cell" id="cell-title" aside={<span className="chip bg-sunk text-muted">{getCellStatus(cell)}</span>}>
            <p className="text-[13px] text-muted">The same cell engine as the Machine Operation and Safety labs, with its own state on this page. Operate it and watch its signals.</p>
            <div className="grid gap-1 grid-cols-2">
                <button type="button" className="btn btn-sm justify-center btn-primary" onClick={() => act({ type: 'start-cycle' })}>
                    Start cycle
                </button>
                <button type="button" className="btn btn-sm justify-center" onClick={() => act({ type: 'stop-cycle' })}>
                    Stop cycle
                </button>
                <button type="button" className="btn btn-sm justify-center" onClick={() => act({ type: cell.estops.panel ? 'release-estop' : 'press-estop', id: 'panel' })}>
                    {cell.estops.panel ? 'Release emergency stop' : 'Press emergency stop'}
                </button>
                <button type="button" className="btn btn-sm justify-center" onClick={() => act(inField ? { type: 'remove-object' } : { type: 'place-object', position: { x: 3, y: 0.8 } })}>
                    {inField ? 'Remove object from the field' : 'Object into the protective field'}
                </button>
                <button type="button" className="btn btn-sm justify-center" onClick={() => act({ type: 'request-reset' })}>
                    Request reset
                </button>
                <button type="button" className="btn btn-sm justify-center" onClick={() => act({ type: 'return-home' })}>
                    Return home
                </button>
            </div>
            {cell.feedback && (
                <p className="rounded-md bg-sunk p-2 text-[13px]" role="status">
                    <span className="font-bold">{cell.feedback.title}. </span>
                    {cell.feedback.text}
                </p>
            )}
            <Row label="Emergency-stop chain">{estopChainHealthy(cell) ? 'Closed' : 'Open'}</Row>
        </Panel>
    );
}

/* ---------------- Exercise ---------------- */

function ExerciseCard({ lab, send, observations }: { lab: LabState; send: Send; observations: string }) {
    const run = lab.exercise!;
    const exercise = getExercise(run.exerciseId)!;
    const criteria = getExerciseCriteria(lab);
    const [answer, setAnswer] = useState('');
    const fault = run.scenario ? getFault(run.scenario) : null;
    const open = run.status === 'in-progress';
    return (
        <Panel title={`Exercise ${exercise.number}: ${exercise.title}`} id="exercise-title" aside={<span className={`chip ${open ? 'bg-accent-soft text-accent' : run.status === 'passed' ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{open ? 'In progress' : run.status === 'passed' ? 'Passed' : 'Not passed'}</span>}>
            <p className="text-[14px]">
                <span className="font-bold">Objective: </span>
                {exercise.objective}
            </p>
            <Row label="Initial conditions">{exercise.initialConditions}</Row>
            <Row label="Instrument">{exercise.instrument}</Row>
            <p className="text-[13px] text-muted">{exercise.whyInstrument}</p>
            {fault && (
                <div className="rounded-md bg-warn-soft text-warn p-3 text-[14px]">
                    <p className="font-bold">Symptoms</p>
                    <p>{fault.symptoms}</p>
                    <p className="font-bold mt-1">What you can check</p>
                    <ul className="list-disc pl-5">
                        {fault.investigate.map((i) => (
                            <li key={i}>{i}</li>
                        ))}
                    </ul>
                </div>
            )}
            <div>
                <p className="text-[13px] font-bold">Procedure</p>
                <ol className="list-decimal pl-5 text-[14px]">
                    {exercise.procedure.map((p) => (
                        <li key={p}>{p}</li>
                    ))}
                </ol>
            </div>
            <Row label="Expected observation">{exercise.expectedObservation}</Row>
            <div>
                <p className="text-[13px] font-bold">Evaluation criteria (from recorded data)</p>
                <ul className="text-[13px] space-y-0.5" aria-label="Evaluation criteria">
                    {criteria.map((c) => (
                        <li key={c.label} className="flex gap-2">
                            <span className={`font-semibold shrink-0 ${c.met ? 'text-good' : 'text-muted'}`}>{c.met ? 'Done' : 'To do'}</span>
                            <span>{c.label}</span>
                        </li>
                    ))}
                    {exercise.answer && (
                        <li className="flex gap-2">
                            <span className="font-semibold shrink-0 text-muted">Then</span>
                            <span>Your answer to the question is correct</span>
                        </li>
                    )}
                </ul>
            </div>
            {open && exercise.answer?.kind === 'choice' && (
                <fieldset className="space-y-1">
                    <legend className="text-[14px] font-bold">{exercise.answer.question}</legend>
                    {exercise.answer.options.map((o) => (
                        <label key={o.id} className="flex items-start gap-2 text-[14px]">
                            <input type="radio" name="exercise-answer" className="mt-1" checked={answer === o.id} onChange={() => setAnswer(o.id)} /> {o.label}
                        </label>
                    ))}
                </fieldset>
            )}
            {open && exercise.answer?.kind === 'number' && (
                <label className="block text-[14px] font-bold">
                    {exercise.answer.question}
                    <span className="flex items-center gap-2 mt-1 font-normal">
                        <input type="number" inputMode="decimal" className="rounded-md border border-line bg-surface p-2 w-[120px]" value={answer} onChange={(e) => setAnswer(e.target.value)} /> {exercise.answer.unit}
                    </span>
                </label>
            )}
            {run.feedback && (
                <p className={`rounded-md p-3 text-[14px] ${run.status === 'passed' ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`} role="status">
                    {run.feedback}
                </p>
            )}
            <div className="flex flex-wrap gap-1">
                {open && (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => send({ type: 'submit-exercise', answer, at: now(), observations })}>
                        Submit for evaluation
                    </button>
                )}
                <button type="button" className="btn btn-sm" onClick={() => send({ type: 'start-exercise', exerciseId: exercise.id, scenario: run.scenario ?? undefined })}>
                    Restart exercise
                </button>
                <button type="button" className="btn btn-sm" onClick={() => send({ type: 'leave-exercise' })}>
                    Leave exercise
                </button>
            </div>
        </Panel>
    );
}

/* ---------------- Notes ---------------- */

function Notes({ topic, open }: { topic: NoteTopic; open: boolean }) {
    return (
        <details className="card p-4" open={open}>
            <summary className="font-extrabold text-[16px] cursor-pointer">Concepts for this section</summary>
            <div className="grid gap-3 md:grid-cols-2 mt-3">
                {getNotes(topic).map((n) => {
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
                <p className="font-bold text-[14px]">How the virtual instruments differ from real ones</p>
                <ul className="list-disc pl-5 text-[13px] space-y-0.5">
                    {INSTRUMENT_DIFFERENCES.map((d) => (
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

/** Test & Measurement Lab (Timeline Task 13): I/O checkout, virtual instruments and signal checks. */
export function TestMeasurementLab() {
    const [lab, send] = useReducer(labReducer, undefined, createLab);
    const [categoryChoice, setCategory] = useState<Category | null>(null);
    const [instrument, setInstrument] = useState<Instrument>('multimeter');
    const [pointId, setPointId] = useState('DI-3');
    const [bottom, setBottom] = useState<BottomTab>('log');
    const [observations, setObservations] = useState('');
    const [scenario, setScenario] = useState<FaultId>(FAULTS[0].id);
    const [cellGroup, setCellGroup] = useState('Robot joints');
    const { mode, setTopic } = useModuleShell();
    const store = useRef<BrowserHistoryStore | null>(null);
    const loaded = useRef(false);

    // Recorded tests and measurements of this browser.
    useEffect(() => {
        store.current = new BrowserHistoryStore();
        const history = store.current.load();
        if (history) send({ type: 'load-history', history });
        loaded.current = true;
    }, []);
    useEffect(() => {
        if (loaded.current) store.current?.save(toStoredHistory(lab));
        // Only the recorded history is stored.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lab.records, lab.measurements, lab.pointStatus]);

    // Simulated time: the PLC scans, the plant moves and the recorder samples.
    useEffect(() => {
        const timer = setInterval(() => send({ type: 'tick', seconds: 0.1 }), 100);
        return () => clearInterval(timer);
    }, []);

    // Fault finding mode opens on the signal checks; the learner's own choice then takes over.
    const category: Category = categoryChoice ?? (mode === 'fault-finding' ? 'signals' : 'checkout');
    const tutorTopic = category === 'checkout' ? 'Input/output' : instrument === 'oscilloscope' && category === 'instruments' ? 'Encoder' : 'Programmable logic controller';
    useEffect(() => {
        setTopic(tutorTopic);
        return () => setTopic(null);
    }, [tutorTopic, setTopic]);

    const bench = lab.bench;
    const onBench = lab.env === 'bench';
    const recorder = lab.recorders[lab.env];
    const clockMs = activeClockMs(lab);
    const point = getPoint(pointId)!;
    const view = getPointView(bench, pointId)!;
    const exercise = lab.exercise ? getExercise(lab.exercise.exerciseId)! : null;
    const exerciseOpen = lab.exercise?.status === 'in-progress';
    const hiddenFault = exerciseOpen && (lab.exercise!.exerciseId === 'ex-fault' || lab.exercise!.exerciseId === 'ex-continuity');
    const summary = getReportSummary(lab);
    const mismatches = getMismatches(lab);
    const signals = useMemo(() => getSignalViews(recorder), [recorder]);
    const reading = getMeterReading(lab);
    const circuit = getMeterCircuit(lab);
    const capture = getScopeCapture(lab);
    const sources = waveformSources(bench);
    const session = lab.checkout;
    const traceIds = onBench ? (point.pointClass === 'Digital input' ? [`DEV.${pointId}`, pointId, ...(COMPANIONS[pointId] ?? [])] : point.pointClass === 'Digital output' ? [pointId, `ACT.${pointId}`] : [pointId, ...(COMPANIONS[pointId] ?? [])]) : signals.filter((s) => s.group === cellGroup).map((s) => s.id).slice(0, 8);
    const cellGroups = [...new Set(signals.map((s) => s.group))];
    const testStatus: string = exercise ? (exerciseOpen ? 'Exercise in progress' : lab.exercise!.status === 'passed' ? 'Exercise passed' : 'Exercise not passed') : session ? `Checkout of ${session.pointId} in progress` : 'Idle';

    const startExercise = (id: string) => {
        const definition = getExercise(id)!;
        send({ type: 'start-exercise', exerciseId: id, scenario: id === 'ex-fault' ? scenario : undefined });
        setCategory(definition.category);
        if (definition.pointId) setPointId(definition.pointId);
        if (id === 'ex-fault') setPointId(getFault(scenario).pointId);
        if (id === 'ex-scope') setInstrument('oscilloscope');
        if (id === 'ex-voltage' || id === 'ex-continuity') setInstrument('multimeter');
        setObservations('');
    };
    const selectPoint = (id: string) => {
        setPointId(id);
        send({ type: 'set-meter', meter: { pointId: id } });
    };
    const setEnvironment = (env: Environment) => {
        send({ type: 'set-environment', env });
        if (env === 'robot-cell') setCategory('signals');
    };

    return (
        <div className="space-y-4">
            <header className="card p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-extrabold text-[22px] flex-1 min-w-[200px]">Test &amp; Measurement Lab</h1>
                    <PracticeSimulationChip />
                    <button type="button" className="btn btn-sm" onClick={() => send({ type: 'reset' })}>
                        Reset simulation
                    </button>
                </div>
                <div className="flex flex-wrap items-center gap-2" role="status" aria-label="Lab state">
                    <span className="chip bg-sunk text-muted">Environment: {ENVIRONMENTS.find((e) => e.id === lab.env)!.name}</span>
                    <span className="chip bg-sunk text-muted">Exercise: {exercise ? `${exercise.number}. ${exercise.title}` : 'none'}</span>
                    <span className={`chip ${onBench && !bench.powered ? 'bg-warn-soft text-warn' : 'bg-good-soft text-good'}`}>Connection: simulated{onBench ? (bench.powered ? ', supply on' : ', supply off') : ''}</span>
                    <span className={`chip ${exercise && !exerciseOpen ? (lab.exercise!.status === 'passed' ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad') : 'bg-accent-soft text-accent'}`}>Test status: {testStatus}</span>
                    <span className="chip bg-sunk text-muted">{clock(clockMs)}</span>
                </div>
                <p className="rounded-md bg-warn-soft text-warn p-3 text-[13px] font-semibold">{BENCH_NOTICE}</p>
                {lab.message && (
                    <p className={`rounded-md p-3 text-[14px] ${MESSAGE_TONE[lab.message.kind]}`} role="status" aria-label="Message">
                        {lab.message.text}
                    </p>
                )}
            </header>

            <Notes topic={category} open={mode === 'learn'} />

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)_minmax(0,320px)] items-start">
                {/* Left */}
                <div className="space-y-4 min-w-0">
                    <Panel title="Test environment" id="env-title">
                        <label htmlFor="environment" className="sr-only">
                            Test environment
                        </label>
                        <select id="environment" className="w-full rounded-md border border-line bg-surface p-2 text-[13px]" value={lab.env} onChange={(e) => setEnvironment(e.target.value as Environment)}>
                            {ENVIRONMENTS.map((e) => (
                                <option key={e.id} value={e.id}>
                                    {e.name}
                                </option>
                            ))}
                        </select>
                        <p className="text-muted text-[13px]">{ENVIRONMENTS.find((e) => e.id === lab.env)!.note}</p>
                    </Panel>
                    <Panel title="Testing categories" id="category-title">
                        <ul className="space-y-1">
                            {CATEGORIES.map((c) => {
                                const available = onBench || c.id === 'signals';
                                return (
                                    <li key={c.id}>
                                        <button type="button" disabled={!available} aria-pressed={category === c.id} onClick={() => setCategory(c.id)} className={`w-full text-left rounded-md p-2 bg-sunk disabled:opacity-50 ${category === c.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                            <span className="font-bold text-[14px] block">{c.label}</span>
                                            <span className="text-muted text-[13px] block">{available ? c.summary : 'Available on the test bench.'}</span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        {category === 'instruments' && onBench && (
                            <div className="space-y-1">
                                <p className="text-[13px] font-bold">Instrument</p>
                                <Choice<Instrument> label="Instrument" value={instrument} options={INSTRUMENTS.map((i) => ({ id: i.id, label: i.label }))} onChange={setInstrument} />
                                <p className="text-[13px] text-muted">{INSTRUMENTS.find((i) => i.id === instrument)!.why}</p>
                            </div>
                        )}
                    </Panel>
                    <Panel title="Test exercises" id="exercises-title">
                        <ol className="space-y-1">
                            {EXERCISES.map((e) => {
                                const results = lab.records.filter((r) => r.exercise.startsWith(`Exercise ${e.number}:`));
                                const last = results[results.length - 1];
                                return (
                                    <li key={e.id} className="rounded-md bg-sunk p-2 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-bold text-[14px] flex-1 min-w-[120px]">
                                                {e.number}. {e.title}
                                            </span>
                                            <span className={`chip ${STATUS_TONE[last ? last.status : 'Not Tested']}`}>{last ? last.status : 'Not Tested'}</span>
                                        </div>
                                        <p className="text-[13px] text-muted">{e.objective}</p>
                                        {e.id === 'ex-fault' && (
                                            <label className="text-[13px] font-semibold flex items-center gap-1">
                                                Scenario
                                                <select className="rounded-md border border-line bg-surface p-1 text-[13px]" value={scenario} onChange={(ev) => setScenario(ev.target.value as FaultId)}>
                                                    {FAULTS.map((f, i) => (
                                                        <option key={f.id} value={f.id}>
                                                            Scenario {i + 1}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                        )}
                                        <button type="button" className="btn btn-sm btn-primary" onClick={() => startExercise(e.id)}>
                                            Start exercise {e.number}
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    </Panel>
                    {onBench && (
                        <Panel title="I/O points" id="points-title" aside={<span className="chip bg-sunk text-muted">{summary.pointsTotal - summary.notTested} of {summary.pointsTotal} tested</span>}>
                            <ul className="space-y-1">
                                {IO_POINTS.map((p) => (
                                    <li key={p.id}>
                                        <button type="button" aria-pressed={pointId === p.id} onClick={() => selectPoint(p.id)} className={`w-full text-left rounded-md p-2 bg-sunk flex flex-wrap items-center gap-2 text-[13px] ${pointId === p.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                            <span className="font-mono font-bold">{p.id}</span>
                                            <span className="flex-1 min-w-[100px]">{p.label}</span>
                                            <span className={`chip ${STATUS_TONE[lab.pointStatus[p.id]]}`}>{lab.pointStatus[p.id]}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </Panel>
                    )}
                </div>

                {/* Centre */}
                <div className="space-y-4 min-w-0 md:col-span-2 xl:col-span-1 md:order-last xl:order-none">
                    {lab.exercise && <ExerciseCard key={`${lab.exercise.exerciseId}-${lab.exercise.startedAtMs}-${lab.exercise.recordsBefore}`} lab={lab} send={send} observations={observations} />}
                    {onBench ? <BenchControls lab={lab} send={send} /> : <CellControls lab={lab} send={send} />}

                    {onBench && category === 'checkout' && (
                        <Panel title="I/O checkout" id="checkout-title" aside={<span className={`chip ${STATUS_TONE[lab.pointStatus[pointId]]}`}>{pointId}: {lab.pointStatus[pointId]}</span>}>
                            <TableBox label="I/O list">
                                <table className="w-full text-[13px] min-w-[620px]">
                                    <caption className="sr-only">Simulated I/O points of the bench</caption>
                                    <thead>
                                        <tr className="text-left text-muted">
                                            <th scope="col">Address</th>
                                            <th scope="col">Signal</th>
                                            <th scope="col">Class</th>
                                            <th scope="col">Type</th>
                                            <th scope="col">Value</th>
                                            <th scope="col">Expected</th>
                                            <th scope="col">Result</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {IO_POINTS.map((p) => {
                                            const v = getPointView(bench, p.id)!;
                                            return (
                                                <tr key={p.id} className={`cursor-pointer ${pointId === p.id ? 'bg-accent-soft' : ''}`} onClick={() => selectPoint(p.id)}>
                                                    <td className="font-mono font-bold py-1">{p.id}</td>
                                                    <td>{p.label}</td>
                                                    <td>{p.pointClass}</td>
                                                    <td>{p.dataType}</td>
                                                    <td className="font-semibold tabular-nums">{v.valueText}</td>
                                                    <td>{v.expectedText}</td>
                                                    <td>
                                                        <span className={`chip ${STATUS_TONE[lab.pointStatus[p.id]]}`}>{lab.pointStatus[p.id]}</span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </TableBox>
                            <p className="text-muted text-[13px]">Addresses are simulated identifiers, not addresses of real PLC hardware. Select a point here or in the list on the left.</p>
                            <div className="rounded-md border border-line p-3 space-y-2">
                                <p className="font-bold text-[14px]">
                                    Checkout of {pointId}: {point.label}
                                </p>
                                {session?.pointId === pointId ? (
                                    <>
                                        <ul className="text-[13px] space-y-0.5" aria-label="Checkout observations">
                                            {point.pointClass === 'Analog input' ? (
                                                <li>
                                                    <span className={`font-semibold ${checkoutReady(session) ? 'text-good' : 'text-muted'}`}>{checkoutReady(session) ? 'Seen' : 'To do'}</span> The PLC value followed the transmitter at pressures at least 1 bar apart ({session.analogSeen.length} value{session.analogSeen.length === 1 ? '' : 's'} seen)
                                                </li>
                                            ) : (
                                                <>
                                                    <li>
                                                        <span className={`font-semibold ${session.seenHigh ? 'text-good' : 'text-muted'}`}>{session.seenHigh ? 'Seen' : 'To do'}</span> {point.pointClass === 'Digital input' ? `Device ${point.states[1].toLowerCase()} and PLC input HIGH` : 'PLC output ON and load energised'}
                                                    </li>
                                                    <li>
                                                        <span className={`font-semibold ${session.seenLow ? 'text-good' : 'text-muted'}`}>{session.seenLow ? 'Seen' : 'To do'}</span> {point.pointClass === 'Digital input' ? `Device ${point.states[0].toLowerCase()} and PLC input LOW` : 'PLC output OFF and load not energised'}
                                                    </li>
                                                </>
                                            )}
                                            {session.mismatch && <li className="text-bad font-semibold">Disagreement seen: {session.mismatch}</li>}
                                        </ul>
                                        <div className="flex flex-wrap gap-1">
                                            <button type="button" className="btn btn-sm btn-primary" onClick={() => send({ type: 'record-checkout', at: now(), observations })}>
                                                Record checkout result
                                            </button>
                                            <button type="button" className="btn btn-sm" onClick={() => send({ type: 'cancel-checkout' })}>
                                                Cancel checkout
                                            </button>
                                        </div>
                                        <p className="text-muted text-[13px]">The result is decided by what was observed, not by you: a point passes only when expected and actual agreed in both states.</p>
                                    </>
                                ) : (
                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => send({ type: 'begin-checkout', pointId })}>
                                        Begin checkout of {pointId}
                                    </button>
                                )}
                            </div>
                            <TraceChart recorder={recorder} ids={traceIds} nowMs={clockMs} windowMs={TRACE_WINDOW_MS} />
                        </Panel>
                    )}

                    {onBench && category === 'instruments' && instrument === 'multimeter' && circuit && (
                        <Panel title="Digital multimeter" id="meter-title" aside={<span className="chip bg-sunk text-muted">Virtual instrument</span>}>
                            <div className="rounded-md border-2 border-line p-4 text-center space-y-1" role="status" aria-label="Multimeter display">
                                <p className="text-[13px] text-muted">{METER_MODES.find((m) => m.id === lab.meter.mode)!.label}</p>
                                <p className={`font-mono font-extrabold text-[40px] leading-none tabular-nums ${reading.status === 'invalid' ? 'text-bad' : ''}`}>{reading.display}</p>
                                <p className="text-[13px]">{reading.message}</p>
                                {lab.meter.mode === 'continuity' && <p className={`chip ${reading.tone ? 'bg-good-soft text-good' : 'bg-sunk text-muted'}`}>Tone: {reading.tone ? 'sounding' : 'silent'}</p>}
                            </div>
                            <div className="space-y-1">
                                <p className="text-[13px] font-bold">Measurement mode</p>
                                <Choice<MeterMode> label="Measurement mode" value={lab.meter.mode} options={METER_MODES.map((m) => ({ id: m.id, label: m.label }))} onChange={(m) => send({ type: 'set-meter', meter: { mode: m } })} />
                                <p className="text-[13px] text-muted">
                                    {METER_MODES.find((m) => m.id === lab.meter.mode)!.use} Not offered: {UNSUPPORTED_METER_MODES.join(', ')} (the bench has no AC circuit).
                                </p>
                            </div>
                            <div>
                                <label htmlFor="meter-circuit" className="block text-[13px] font-bold">
                                    Circuit under test
                                </label>
                                <select id="meter-circuit" className="w-full rounded-md border border-line bg-surface p-2 text-[13px]" value={lab.meter.pointId} onChange={(e) => selectPoint(e.target.value)}>
                                    {IO_POINTS.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.id} {p.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <LoopDiagram circuit={circuit} red={lab.meter.red} black={lab.meter.black} onLead={(lead, node) => send({ type: 'set-meter', meter: lead === 'red' ? { red: node } : { black: node } })} />
                            <Row label="Connection">{lab.meter.red === null || lab.meter.black === null ? 'Leads not connected' : `Red on test point ${lab.meter.red + 1}, black on test point ${lab.meter.black + 1}`}</Row>
                            <Row label="Bench supply">{bench.powered ? 'On' : 'Off'}</Row>
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => send({ type: 'record-measurement', at: now() })}>
                                Record this measurement
                            </button>
                        </Panel>
                    )}

                    {onBench && category === 'instruments' && instrument === 'oscilloscope' && capture && (
                        <Panel title="Oscilloscope" id="scope-title" aside={<span className={`chip ${capture.triggered ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn'}`}>{capture.triggered ? 'Triggered' : 'Not triggered'}</span>}>
                            <div>
                                <label htmlFor="scope-source" className="block text-[13px] font-bold">
                                    Signal
                                </label>
                                <select id="scope-source" className="w-full rounded-md border border-line bg-surface p-2 text-[13px]" value={lab.scope.sourceId} onChange={(e) => send({ type: 'set-scope', scope: { sourceId: e.target.value } })}>
                                    {sources.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <ScopeScreen capture={capture} settings={lab.scope} name={sources.find((s) => s.id === lab.scope.sourceId)!.name} />
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] font-bold">Time base</span>
                                <Choice label="Time per division" value={lab.scope.timePerDivisionMs} options={TIME_BASES.map((t) => ({ id: t, label: `${t} ms/div` }))} onChange={(t) => send({ type: 'set-scope', scope: { timePerDivisionMs: t } })} />
                            </div>
                            <div>
                                <label htmlFor="scope-trigger" className="flex justify-between text-[13px] font-bold">
                                    <span>Trigger level (rising edge)</span>
                                    <span className="tabular-nums">{lab.scope.triggerLevel} V</span>
                                </label>
                                <input id="scope-trigger" type="range" className="w-full" min={0} max={26} step={1} value={lab.scope.triggerLevel} onChange={(e) => send({ type: 'set-scope', scope: { triggerLevel: Number(e.target.value) } })} />
                            </div>
                            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                                <Row label="Minimum">{capture.min.toFixed(1)} V</Row>
                                <Row label="Maximum">{capture.max.toFixed(1)} V</Row>
                                <Row label="Period">{capture.periodMs === null ? 'Not on screen' : `${capture.periodMs} ms`}</Row>
                                <Row label="Edges on screen">{capture.periodMs === null ? 'Fewer than 2' : '2 or more'}</Row>
                            </div>
                            <p className="text-muted text-[13px]">The screen is 10 divisions wide. Count the divisions of one period, multiply by the time base, and the frequency is 1 divided by the period. Recording a capture stores the frequency the instrument calculated from the same waveform.</p>
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => send({ type: 'record-scope', at: now() })}>
                                Record this capture
                            </button>
                        </Panel>
                    )}

                    {category === 'signals' && (
                        <Panel title="Signal monitor" id="signals-title" aside={<span className="chip bg-sunk text-muted">{signals.length} signals</span>}>
                            {!onBench && (
                                <label className="text-[13px] font-semibold flex items-center gap-1">
                                    Traces of
                                    <select className="rounded-md border border-line bg-surface p-1 text-[13px]" value={cellGroup} onChange={(e) => setCellGroup(e.target.value)}>
                                        {cellGroups.map((g) => (
                                            <option key={g} value={g}>
                                                {g}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}
                            <TraceChart recorder={recorder} ids={traceIds} nowMs={clockMs} windowMs={TRACE_WINDOW_MS} />
                            <TableBox label="Signal monitor table">
                                <table className="w-full text-[13px] min-w-[640px]">
                                    <caption className="sr-only">Signals with their present and previous values</caption>
                                    <thead>
                                        <tr className="text-left text-muted">
                                            <th scope="col">Identifier</th>
                                            <th scope="col">Signal</th>
                                            <th scope="col">Type</th>
                                            <th scope="col">Current</th>
                                            <th scope="col">Previous</th>
                                            <th scope="col">Status</th>
                                            <th scope="col">Last change</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {signals.map((s) => {
                                            const base = s.id.replace(/^(DEV|ACT)\./, '');
                                            const limits = ANALOG_LIMITS[s.id];
                                            const status = onBench && mismatches.includes(base) && s.type === 'digital' ? 'Mismatch' : onBench && limits && (s.current < limits.low || s.current > limits.high) ? 'Outside limits' : s.changes === 0 ? 'No change yet' : 'Normal';
                                            const meta = recorder.meta[s.id];
                                            return (
                                                <tr key={s.id}>
                                                    <td className="font-mono py-0.5">{s.id}</td>
                                                    <td>{s.name}</td>
                                                    <td>{s.type === 'digital' ? 'Digital' : 'Analog'}</td>
                                                    <td className="font-semibold tabular-nums">{s.text}</td>
                                                    <td className="tabular-nums text-muted">{s.previous === null ? 'none' : s.type === 'digital' ? (meta.labels ? meta.labels[s.previous ? 1 : 0] : s.previous ? 'HIGH' : 'LOW') : s.previous.toFixed(2)}</td>
                                                    <td className={status === 'Mismatch' || status === 'Outside limits' ? 'text-bad font-semibold' : 'text-muted'}>{status}</td>
                                                    <td className="tabular-nums text-muted">{s.lastChangeMs === null ? 'none' : clock(s.lastChangeMs)}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </TableBox>
                            {onBench && (
                                <div className="rounded-md border border-line p-3 space-y-2">
                                    <p className="font-bold text-[14px]">Fault scenarios (free practice)</p>
                                    {hiddenFault ? (
                                        <p className="text-[13px] text-muted">A fault is set by the running exercise. It is not shown here.</p>
                                    ) : (
                                        <>
                                            <label className="text-[13px] font-semibold flex flex-wrap items-center gap-1">
                                                Fault on the bench
                                                <select className="rounded-md border border-line bg-surface p-1 text-[13px] max-w-full" value={bench.fault ?? ''} disabled={exerciseOpen} onChange={(e) => send({ type: 'bench', action: { type: 'inject-fault', fault: (e.target.value || null) as FaultId | null } })}>
                                                    <option value="">None</option>
                                                    {FAULTS.map((f) => (
                                                        <option key={f.id} value={f.id}>
                                                            {f.title}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                            {bench.fault && (
                                                <div className="text-[13px] space-y-1">
                                                    <p>
                                                        <span className="font-bold">Affected point: </span>
                                                        {getFault(bench.fault).pointId}. <span className="font-bold">Symptoms: </span>
                                                        {getFault(bench.fault).symptoms}
                                                    </p>
                                                    <ul className="list-disc pl-5">
                                                        {getFault(bench.fault).investigate.map((i) => (
                                                            <li key={i}>{i}</li>
                                                        ))}
                                                    </ul>
                                                    <details>
                                                        <summary className="font-semibold cursor-pointer">Show the cause and the explanation</summary>
                                                        <p>
                                                            {getFault(bench.fault).cause} {getFault(bench.fault).explanation}
                                                        </p>
                                                    </details>
                                                </div>
                                            )}
                                            <p className="text-muted text-[13px]">Setting or removing a fault puts the bench back into its starting state. To have a diagnosis evaluated, use exercise 7.</p>
                                        </>
                                    )}
                                </div>
                            )}
                        </Panel>
                    )}
                </div>

                {/* Right */}
                <div className="space-y-4 min-w-0">
                    {onBench && (
                        <Panel title="Signal information" id="info-title">
                            <Row label="Address (simulated)">{point.id}</Row>
                            <Row label="Signal name">{point.name}</Row>
                            <Row label="Classification">{point.pointClass}</Row>
                            <Row label="Data type">{point.dataType}</Row>
                            <Row label="Device">{point.device}</Row>
                            <Row label="Connection">{view.connection}</Row>
                            <p className="text-[13px]">{point.description}</p>
                        </Panel>
                    )}
                    {onBench && (
                        <Panel title="Expected and actual" id="compare-title" aside={hiddenFault ? null : <span className={`chip ${view.matches ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{view.matches ? 'Agree' : 'Differ'}</span>}>
                            <Row label="Current value">{view.valueText}</Row>
                            <Row label="Expected">{view.expectedText}</Row>
                            <Row label="Actual">{view.actualText}</Row>
                            <p className="text-muted text-[13px]">Expected comes from the device (inputs) or from the PLC command (outputs). Actual is what the simulation shows at the other end. Both are simulated.</p>
                        </Panel>
                    )}
                    {onBench && category === 'instruments' && (
                        <Panel title="Measurement settings" id="settings-title">
                            {instrument === 'multimeter' ? (
                                <>
                                    <Row label="Mode">{METER_MODES.find((m) => m.id === lab.meter.mode)!.label}</Row>
                                    <Row label="Unit">{reading.unit}</Row>
                                    <Row label="Reading">{reading.display}</Row>
                                    <Row label="Status">{{ ok: 'Valid reading', overload: 'Over limit', invalid: 'Not valid', 'not-connected': 'Not connected' }[reading.status]}</Row>
                                </>
                            ) : (
                                <>
                                    <Row label="Time base">{lab.scope.timePerDivisionMs} ms/div</Row>
                                    <Row label="Vertical">4 V/div</Row>
                                    <Row label="Trigger">Rising edge, {lab.scope.triggerLevel} V</Row>
                                    <Row label="Trigger state">{capture?.triggered ? 'Triggered' : 'Not triggered'}</Row>
                                </>
                            )}
                            <p className="text-muted text-[13px]">A virtual instrument: readings are calculated from the bench model.</p>
                        </Panel>
                    )}
                    <Panel title="Test observations" id="observations-title">
                        <label htmlFor="observations" className="block text-[13px] text-muted">
                            Your notes. They are stored with the next checkout result or exercise you record.
                        </label>
                        <textarea id="observations" className="w-full rounded-md border border-line bg-surface p-2 text-[14px]" rows={4} maxLength={500} value={observations} onChange={(e) => setObservations(e.target.value)} />
                    </Panel>
                </div>
            </div>

            <Panel title="Results and history" id="history-title" aside={<span className="chip bg-sunk text-muted">{summary.total} test records</span>}>
                <div role="tablist" aria-label="History views" className="flex flex-wrap gap-1">
                    {BOTTOM_TABS.map((t) => (
                        <button key={t.id} type="button" role="tab" aria-selected={bottom === t.id} onClick={() => setBottom(t.id)} className={`btn btn-sm ${bottom === t.id ? 'btn-primary' : ''}`}>
                            {t.label}
                        </button>
                    ))}
                </div>
                <div role="tabpanel" aria-label={BOTTOM_TABS.find((t) => t.id === bottom)!.label} className="space-y-2">
                    {bottom === 'log' &&
                        (bench.log.length === 0 ? (
                            <p className="text-muted text-[14px]">Nothing has been done on the bench yet.</p>
                        ) : (
                            <ol className="space-y-0.5 text-[13px] max-h-[300px] overflow-y-auto" aria-label="Test log">
                                {[...bench.log].reverse().map((e, i) => (
                                    <li key={bench.log.length - i} className="flex gap-2">
                                        <span className="font-mono text-muted shrink-0">{clock(e.atMs)}</span>
                                        <span className="shrink-0 font-semibold capitalize text-muted">{e.kind}</span>
                                        <span>{e.message}</span>
                                    </li>
                                ))}
                            </ol>
                        ))}
                    {bottom === 'measurements' &&
                        (lab.measurements.length === 0 ? (
                            <p className="text-muted text-[14px]">No measurement has been recorded.</p>
                        ) : (
                            <TableBox label="Measurement history">
                                <table className="w-full text-[13px] min-w-[640px]">
                                    <caption className="sr-only">Recorded measurements, newest first</caption>
                                    <thead>
                                        <tr className="text-left text-muted">
                                            <th scope="col">ID</th>
                                            <th scope="col">Time</th>
                                            <th scope="col">Instrument</th>
                                            <th scope="col">Mode</th>
                                            <th scope="col">Point</th>
                                            <th scope="col">Connection</th>
                                            <th scope="col">Reading</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {[...lab.measurements].reverse().map((m) => (
                                            <tr key={m.id}>
                                                <td className="font-mono py-0.5">{m.id}</td>
                                                <td className="text-muted">{shortTime(m.at)}</td>
                                                <td>{m.instrument}</td>
                                                <td>{m.mode}</td>
                                                <td className="font-mono">{m.pointId}</td>
                                                <td>{m.connection}</td>
                                                <td className="font-semibold tabular-nums">{m.display}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </TableBox>
                        ))}
                    {bottom === 'events' &&
                        (recorder.transitions.length === 0 ? (
                            <p className="text-muted text-[14px]">No signal has changed yet.</p>
                        ) : (
                            <ol className="space-y-0.5 text-[13px] max-h-[300px] overflow-y-auto" aria-label="Signal events">
                                {[...recorder.transitions].reverse().slice(0, 120).map((t, i) => {
                                    const meta = recorder.meta[t.id];
                                    const text = (v: number) => (meta.labels ? meta.labels[v ? 1 : 0] : v ? 'HIGH' : 'LOW');
                                    return (
                                        <li key={`${t.id}-${t.t}-${i}`} className="flex flex-wrap gap-2">
                                            <span className="font-mono text-muted">{clock(t.t)}</span>
                                            <span className="font-mono">{t.id}</span>
                                            <span className="flex-1 min-w-[140px]">{t.name}</span>
                                            <span className="font-semibold">
                                                {text(t.from)} &rarr; {text(t.to)}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ol>
                        ))}
                    {bottom === 'diagnostics' && (
                        <ul className="space-y-1 text-[13px]" aria-label="Diagnostic messages">
                            {!onBench && <li className="text-muted">Diagnostics compare devices with their PLC image on the test bench. In the robot cell, read the signal monitor.</li>}
                            {onBench && hiddenFault && <li className="text-muted">Diagnostics are hidden while a fault-finding exercise is running: finding the disagreement is the exercise.</li>}
                            {onBench && !hiddenFault && mismatches.length === 0 && <li className="text-muted">No device disagrees with its PLC image.</li>}
                            {onBench &&
                                !hiddenFault &&
                                mismatches.map((id) => {
                                    const v = getPointView(bench, id)!;
                                    return (
                                        <li key={id} className="rounded-md bg-bad-soft text-bad p-2">
                                            <span className="font-bold">{id}: </span>expected {v.expectedText}; found {v.actualText}.
                                        </li>
                                    );
                                })}
                            {onBench && !hiddenFault && (bench.plc.inputs.LinePressure as number) < PRESSURE_RANGE.low && <li className="rounded-md bg-warn-soft text-warn p-2">AI-1: the line pressure is below its lower limit of {PRESSURE_RANGE.low.toFixed(1)} bar.</li>}
                            {onBench && !hiddenFault && (bench.plc.inputs.LinePressure as number) > PRESSURE_RANGE.high && <li className="rounded-md bg-warn-soft text-warn p-2">AI-1: the line pressure is above its upper limit of {PRESSURE_RANGE.high.toFixed(1)} bar.</li>}
                        </ul>
                    )}
                    {bottom === 'report' && (
                        <>
                            <div className="grid grid-cols-2 md:grid-cols-5 gap-2" role="group" aria-label="Report summary">
                                {[
                                    ['Total tests', String(summary.total)],
                                    ['Passed', String(summary.passed)],
                                    ['Failed', String(summary.failed)],
                                    ['I/O points not tested', `${summary.notTested} of ${summary.pointsTotal}`],
                                    ['I/O checkout', summary.complete ? 'Complete' : `${summary.checkoutCompletion} % of points`],
                                ].map(([label, value]) => (
                                    <div key={label} className="rounded-md bg-sunk p-2">
                                        <p className="text-muted text-[12px]">{label}</p>
                                        <p className="font-extrabold text-[16px] tabular-nums">{value}</p>
                                    </div>
                                ))}
                            </div>
                            {lab.records.length === 0 ? (
                                <p className="text-muted text-[14px]">No test has been recorded.</p>
                            ) : (
                                <TableBox label="Test records">
                                    <table className="w-full text-[13px] min-w-[760px]">
                                        <caption className="sr-only">Recorded tests, newest first</caption>
                                        <thead>
                                            <tr className="text-left text-muted">
                                                <th scope="col">ID</th>
                                                <th scope="col">Time</th>
                                                <th scope="col">Test</th>
                                                <th scope="col">Point</th>
                                                <th scope="col">Instrument</th>
                                                <th scope="col">Result</th>
                                                <th scope="col">Expected</th>
                                                <th scope="col">Actual</th>
                                                <th scope="col">Status</th>
                                                <th scope="col">Observations</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {[...lab.records].reverse().map((r) => (
                                                <tr key={r.id} className="align-top">
                                                    <td className="font-mono py-0.5">{r.id}</td>
                                                    <td className="text-muted">{shortTime(r.at)}</td>
                                                    <td>{r.exercise}</td>
                                                    <td className="font-mono">{r.pointId ?? 'none'}</td>
                                                    <td>{r.instrument}</td>
                                                    <td className="tabular-nums">{r.result || 'none'}</td>
                                                    <td>{r.expected}</td>
                                                    <td>{r.actual}</td>
                                                    <td>
                                                        <span className={`chip ${STATUS_TONE[r.status]}`}>{r.status}</span>
                                                    </td>
                                                    <td>{r.observations || 'none'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </TableBox>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                                <button type="button" className="btn btn-sm" onClick={() => send({ type: 'clear-history' })} disabled={lab.records.length + lab.measurements.length === 0}>
                                    Clear recorded history
                                </button>
                                <span className="text-muted text-[13px]">{HISTORY_STORAGE_NOTE}</span>
                            </div>
                        </>
                    )}
                </div>
            </Panel>
        </div>
    );
}
