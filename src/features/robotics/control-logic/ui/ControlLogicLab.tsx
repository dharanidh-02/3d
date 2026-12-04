'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../../learning-paths/tracks/data/tracks';
import { Link } from '@/features/sector-shell/nav';
import { Glyph } from '@/platform/ui/Glyph';
import { EvidenceChip, EvidenceLegend, PracticeSimulationChip } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { PLC_NOTES, RUNTIME_SIMPLIFICATIONS, STANDARDS_NOTICE, ST_NOT_SUPPORTED, ST_SUPPORTED } from '../data/content';
import { PLC_PROJECTS, type PlcProject } from '../data/projects';
import { SAFETY_NOTICE, evaluateInterlock } from '../engine/interlock';
import { LADDER_INSTRUCTIONS, traceRung, type LadderOutput, type RungTrace } from '../engine/ladder';
import { formatTime, formatValue, isBlockType, type DataType, type SymbolType } from '../engine/program';
import { BrowserProjectStore, LANGUAGE_LABEL, addWorkVariable, compileWork, robotPoseSignals, runScenario, starterWork, type Language, type ProjectWork, type ScenarioResult } from '../engine/project';
import { SCAN_TIME_MS, createPlc, evaluateOnState, getIoSnapshot, scanOnce, setInput, startPlc, stopPlc, type PlcState } from '../engine/runtime';
import { LadderEditor } from './LadderEditor';

const STATUS_TONE = { stopped: 'bg-sunk text-muted', running: 'bg-good-soft text-good', fault: 'bg-bad-soft text-bad' } as const;
const STATUS_LABEL = { stopped: 'STOP', running: 'RUN', fault: 'FAULT' } as const;
const GLOSSARY = DASHBOARD_MODULES.find((m) => m.id === 'glossary' && m.implementation === 'built' && m.href) ?? null;
const SIMULATION_LAB = DASHBOARD_MODULES.find((m) => m.id === 'system-simulation-lab' && m.implementation === 'built' && m.href) ?? null;
const termName = (id: string) => GLOSSARY_TERMS.find((t) => t.id === id)?.term ?? null;
const unitTitle = (id: string) => DEFAULT_LEARNING_TRACKS_DATASET.units.find((u) => u.id === id)?.title ?? null;

function Panel({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
    return (
        <section className="card p-4 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-extrabold text-[15px] flex-1 min-w-0">{title}</h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

function Lamp({ on }: { on: boolean }) {
    return <span aria-hidden className={`inline-block w-3 h-3 rounded-full border-2 shrink-0 ${on ? 'bg-good border-good' : 'border-line'}`} />;
}

/** Structured Text editor: a plain text area with a line-number gutter. No syntax highlighting. */
function StructuredTextEditor({ value, onChange, disabled, errorLines }: { value: string; onChange: (v: string) => void; disabled: boolean; errorLines: number[] }) {
    const gutter = useRef<HTMLDivElement>(null);
    const lines = value.split('\n').length;
    return (
        <div className="flex rounded-md border border-line bg-surface font-mono text-[13px] leading-5 overflow-hidden">
            <div ref={gutter} aria-hidden className="select-none text-right text-muted bg-sunk px-2 py-2 overflow-hidden h-[420px]">
                {Array.from({ length: lines }, (_, i) => (
                    <div key={i} className={errorLines.includes(i + 1) ? 'text-bad font-bold' : ''}>
                        {i + 1}
                    </div>
                ))}
            </div>
            <textarea
                aria-label="Structured Text program"
                value={value}
                disabled={disabled}
                spellCheck={false}
                wrap="off"
                onChange={(e) => onChange(e.target.value)}
                onScroll={(e) => {
                    if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
                }}
                className="flex-1 min-w-0 h-[420px] resize-none bg-transparent px-3 py-2 outline-none leading-5 whitespace-pre overflow-auto"
            />
        </div>
    );
}

interface PlcBox {
    signature: string;
    state: PlcState;
}

/** Control Logic Lab (Timeline Task 10): Ladder Logic and Structured Text on one PLC engine. */
export function ControlLogicLab() {
    const store = useMemo(() => new BrowserProjectStore(), []);
    const [projectId, setProjectId] = useState(PLC_PROJECTS[0].id);
    const project = PLC_PROJECTS.find((p) => p.id === projectId) as PlcProject;
    const [works, setWorks] = useState<Record<string, ProjectWork>>({});
    const [loaded, setLoaded] = useState(false);
    const [box, setBox] = useState<PlcBox | null>(null);
    const [continuous, setContinuous] = useState(false);
    const [scenario, setScenario] = useState<ScenarioResult | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [newVar, setNewVar] = useState<{ name: string; type: SymbolType }>({ name: '', type: 'BOOL' });
    const { mode, setTopic } = useModuleShell();

    // Saved work is read once, after mount (browser storage is not available on the server).
    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (cancelled) return;
            const saved: Record<string, ProjectWork> = {};
            for (const p of PLC_PROJECTS) {
                const w = store.load(p);
                if (w) saved[p.id] = w;
            }
            setWorks(saved);
            setLoaded(true);
        });
        return () => {
            cancelled = true;
        };
    }, [store]);

    const work = works[project.id] ?? starterWork(project);
    const compiled = useMemo(() => compileWork(project, work), [project, work]);
    const variables = compiled.variables;
    // The PLC is rebuilt whenever the project, the language or the set of variables changes.
    const signature = `${project.id}|${work.language}|${variables.map((v) => `${v.name}:${v.type}`).join(',')}`;
    const plc = box && box.signature === signature ? box.state : createPlc(variables);
    const setPlc = (next: (current: PlcState) => PlcState) => setBox((b) => ({ signature, state: next(b && b.signature === signature ? b.state : createPlc(variables)) }));
    const editable = plc.status !== 'running';

    const setWork = (next: ProjectWork) => {
        setWorks((w) => ({ ...w, [project.id]: next }));
        setScenario(null);
        setNotice(null);
    };

    // Continuous run: one engine scan per simulated scan time.
    const program = compiled.program;
    useEffect(() => {
        if (plc.status !== 'running' || !continuous || !program) return;
        const handle = setInterval(() => setBox((b) => ({ signature, state: scanOnce(program, variables, b && b.signature === signature ? b.state : createPlc(variables)) })), SCAN_TIME_MS);
        return () => clearInterval(handle);
    }, [plc.status, continuous, program, variables, signature]);

    const topic = work.language === 'ladder' ? 'Ladder logic' : 'Structured Text';
    useEffect(() => {
        setTopic(topic);
        return () => setTopic(null);
    }, [topic, setTopic]);

    const errors = compiled.diagnostics.filter((d) => d.severity === 'error');
    const run = () => {
        if (!program) return;
        setContinuous(true);
        setPlc((s) => startPlc(s.status === 'fault' ? createPlc(variables) : s));
    };
    const scanStep = () => {
        if (!program) return;
        setContinuous(false);
        setPlc((s) => scanOnce(program, variables, startPlc(s.status === 'fault' ? createPlc(variables) : s)));
    };
    const stop = () => {
        setContinuous(false);
        setPlc((s) => stopPlc(s, variables));
    };
    const reset = () => {
        setContinuous(false);
        setBox({ signature, state: createPlc(variables) });
    };
    const chooseProject = (id: string) => {
        setContinuous(false);
        setProjectId(id);
        setScenario(null);
        setNotice(null);
    };
    const save = () => {
        try {
            store.save(work);
            setNotice('Project saved in this browser.');
        } catch (e) {
            setNotice(e instanceof Error ? e.message : 'The project could not be saved.');
        }
    };
    const restore = () => {
        store.clear(project.id);
        setWorks((w) => {
            const next = { ...w };
            delete next[project.id];
            return next;
        });
        setScenario(null);
        setNotice('Starter program restored.');
    };

    const traces = useMemo(() => {
        if (work.language !== 'ladder' || plc.scan === 0) return null;
        const out: Record<string, RungTrace> = {};
        for (const rung of work.ladder.rungs) out[rung.id] = traceRung(rung, (expr) => evaluateOnState(expr, plc, variables) === true);
        return out;
    }, [work, plc, variables]);
    const energised = (o: LadderOutput) => ('variable' in o ? plc.memory[o.variable] === true : plc.blocks[o.instance]?.q === true);
    const io = getIoSnapshot(plc, variables);
    const interlocks = project.interlocks.map((d) => evaluateInterlock(d, plc, variables));
    const robotPoses = useMemo(() => (project.id === 'robot-cell-permissive' ? robotPoseSignals() : []), [project.id]);

    return (
        <div className="space-y-4">
            <header className="space-y-2">
                <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                        <h1 className="text-[28px] font-extrabold leading-tight">Control Logic Lab</h1>
                        <p className="text-[15px] max-w-3xl mt-1">Write PLC logic as a ladder diagram or as Structured Text, run it scan by scan on a simulated PLC, switch the inputs and watch the outputs, timers, counters and interlocks respond.</p>
                    </div>
                    <span className={`chip ${STATUS_TONE[plc.status]}`} role="status" aria-live="polite">
                        PLC: {STATUS_LABEL[plc.status]}
                        {plc.status === 'running' && !continuous ? ' (single scan)' : ''}
                    </span>
                </div>
                <p className="text-[13px] rounded-md bg-warn-soft text-warn px-3 py-2" role="note">
                    {SAFETY_NOTICE}
                </p>
                <div className="card p-3 flex flex-wrap items-end gap-3">
                    <div className="min-w-0">
                        <label htmlFor="plc-project" className="block text-muted text-[12px] font-semibold mb-1">
                            Project
                        </label>
                        <select id="plc-project" value={project.id} onChange={(e) => chooseProject(e.target.value)} className="rounded-md border border-line bg-surface px-3 py-2 text-[14px] max-w-full">
                            {PLC_PROJECTS.map((p, i) => (
                                <option key={p.id} value={p.id}>
                                    {i + 1}. {p.title}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div role="group" aria-label="Programming language" className="flex gap-1">
                        {(['ladder', 'structured-text'] as Language[]).map((l) => (
                            <button key={l} type="button" aria-pressed={work.language === l} disabled={!editable} className={`btn btn-sm ${work.language === l ? 'btn-primary' : ''}`} onClick={() => setWork({ ...work, language: l })}>
                                {LANGUAGE_LABEL[l]}
                            </button>
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-1">
                        <button type="button" className="btn btn-sm btn-primary" onClick={run} disabled={!program || (plc.status === 'running' && continuous)}>
                            Run
                        </button>
                        <button type="button" className="btn btn-sm" onClick={scanStep} disabled={!program}>
                            Scan once
                        </button>
                        <button type="button" className="btn btn-sm" onClick={stop} disabled={plc.status !== 'running'}>
                            Stop
                        </button>
                        <button type="button" className="btn btn-sm" onClick={reset}>
                            Reset
                        </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                        <button type="button" className="btn btn-sm" onClick={save} disabled={!loaded}>
                            Save project
                        </button>
                        <button type="button" className="btn btn-sm" onClick={restore} disabled={!editable}>
                            Restore starter
                        </button>
                    </div>
                    {notice && (
                        <span className="text-muted text-[13px]" role="status">
                            {notice}
                        </span>
                    )}
                </div>
                {!program && (
                    <p className="text-bad text-[14px] font-semibold" role="alert">
                        The program has {errors.length} error{errors.length === 1 ? '' : 's'} and cannot run. See the messages below the editor.
                    </p>
                )}
                {plc.fault && (
                    <p className="rounded-md bg-bad-soft text-bad px-3 py-2 text-[14px] font-semibold" role="alert">
                        {plc.fault} Correct the program or the inputs, then press Reset.
                    </p>
                )}
            </header>

            <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)_320px] items-start">
                {/* Left: project explorer */}
                <div className="space-y-4 min-w-0">
                    <Panel title="Project">
                        <p className="text-[14px] font-semibold">{project.title}</p>
                        <p className="text-[14px]">{project.problem}</p>
                        <p className="text-[14px]">
                            <span className="font-semibold">Objective: </span>
                            {project.objective}
                        </p>
                        <details open={mode === 'learn'}>
                            <summary className="text-[14px] font-semibold cursor-pointer">Control requirements</summary>
                            <ul className="list-disc pl-5 text-[13px] mt-1 space-y-0.5">
                                {project.requirements.map((r) => (
                                    <li key={r}>{r}</li>
                                ))}
                            </ul>
                        </details>
                        <details>
                            <summary className="text-[14px] font-semibold cursor-pointer">Expected behaviour</summary>
                            <ul className="list-disc pl-5 text-[13px] mt-1 space-y-0.5">
                                {project.expectedBehaviour.map((r) => (
                                    <li key={r}>{r}</li>
                                ))}
                            </ul>
                        </details>
                        <details>
                            <summary className="text-[14px] font-semibold cursor-pointer">How it works</summary>
                            <p className="text-[13px] mt-1">{project.explanation}</p>
                            <div className="mt-1">
                                <EvidenceChip label="Generic" />
                            </div>
                        </details>
                        <p className="text-muted text-[12px]">Glossary: {project.glossaryTermIds.map(termName).filter(Boolean).join(', ')}</p>
                        <p className="text-muted text-[12px]">Learning units: {project.unitIds.map(unitTitle).filter(Boolean).join(', ')}</p>
                    </Panel>

                    <Panel title="Variables and I/O">
                        <div className="overflow-x-auto relative">
                            <table className="w-full text-[12px]">
                                <caption className="text-muted text-left text-[12px] mb-1">Addresses are simulated identifiers, not real PLC addresses.</caption>
                                <thead>
                                    <tr className="text-left text-muted">
                                        <th className="pr-2 py-1 font-semibold">Name</th>
                                        <th className="pr-2 py-1 font-semibold">Address</th>
                                        <th className="pr-2 py-1 font-semibold">Type</th>
                                        <th className="py-1 font-semibold">Class</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {variables.map((v) => (
                                        <tr key={v.name} className="border-t border-line" title={v.description}>
                                            <td className="pr-2 py-1 font-mono">{v.name}</td>
                                            <td className="pr-2 py-1">{v.address}</td>
                                            <td className="pr-2 py-1">{v.type}</td>
                                            <td className="py-1">{v.kind}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {work.language === 'ladder' ? (
                            <form
                                className="flex flex-wrap items-end gap-1"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const next = addWorkVariable(project, work, newVar.name, newVar.type);
                                    if (typeof next === 'string') setNotice(next);
                                    else {
                                        setWork(next);
                                        setNewVar({ name: '', type: newVar.type });
                                    }
                                }}
                            >
                                <label className="text-[12px] flex-1 min-w-0">
                                    <span className="block text-muted font-semibold">New internal variable</span>
                                    <input value={newVar.name} disabled={!editable} onChange={(e) => setNewVar({ ...newVar, name: e.target.value })} placeholder="Name" className="w-full rounded border border-line bg-surface px-2 py-1 text-[13px]" />
                                </label>
                                <select aria-label="Type of the new variable" value={newVar.type} disabled={!editable} onChange={(e) => setNewVar({ ...newVar, type: e.target.value as SymbolType })} className="rounded border border-line bg-surface px-1 py-1 text-[13px]">
                                    {['BOOL', 'INT', 'TON', 'TOF', 'CTU'].map((t) => (
                                        <option key={t}>{t}</option>
                                    ))}
                                </select>
                                <button type="submit" className="btn btn-sm" disabled={!editable || !newVar.name.trim()}>
                                    Add
                                </button>
                            </form>
                        ) : (
                            <p className="text-muted text-[12px]">In Structured Text, declare internal variables, timers and counters in the VAR block.</p>
                        )}
                    </Panel>

                    <Panel title={work.language === 'ladder' ? 'Ladder instructions' : 'Structured Text subset'}>
                        {work.language === 'ladder' ? (
                            <ul className="space-y-1 text-[13px]">
                                {LADDER_INSTRUCTIONS.map((i) => (
                                    <li key={i.name}>
                                        <span className="font-mono font-bold">{i.symbol}</span> <span className="font-semibold">{i.name}.</span> {i.description}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <>
                                <p className="text-[13px] font-semibold">Supported</p>
                                <ul className="list-disc pl-5 text-[13px] space-y-0.5">
                                    {ST_SUPPORTED.map((s) => (
                                        <li key={s}>{s}</li>
                                    ))}
                                </ul>
                                <p className="text-[13px] font-semibold">Not supported</p>
                                <ul className="list-disc pl-5 text-[13px] space-y-0.5">
                                    {ST_NOT_SUPPORTED.map((s) => (
                                        <li key={s}>{s}</li>
                                    ))}
                                </ul>
                            </>
                        )}
                        <p className="text-muted text-[12px]">{STANDARDS_NOTICE}</p>
                    </Panel>
                </div>

                {/* Centre: editor */}
                <div className="space-y-4 min-w-0">
                    <Panel title={`${LANGUAGE_LABEL[work.language]} program`} aside={<span className={`chip ${program ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{program ? 'Compiles' : `${errors.length} error${errors.length === 1 ? '' : 's'}`}</span>}>
                        {work.language === 'ladder' ? (
                            <LadderEditor ladder={work.ladder} variables={variables} traces={traces} energised={energised} editable={editable} errorRungIds={errors.map((d) => d.rungId).filter((x): x is string => !!x)} onChange={(ladder) => setWork({ ...work, ladder })} />
                        ) : (
                            <>
                                <StructuredTextEditor value={work.structuredText} onChange={(structuredText) => setWork({ ...work, structuredText })} disabled={!editable} errorLines={errors.map((d) => d.line).filter((x): x is number => !!x)} />
                                {!editable && <p className="text-muted text-[13px]">Stop the PLC to edit the program.</p>}
                            </>
                        )}
                    </Panel>

                    <Panel title="Messages" aside={<span className="chip bg-sunk text-muted">{compiled.diagnostics.length}</span>}>
                        {compiled.diagnostics.length === 0 ? (
                            <p className="text-[14px] text-good">No errors or warnings.</p>
                        ) : (
                            <ul className="space-y-1 text-[13px]" aria-live="polite">
                                {compiled.diagnostics.map((d, i) => (
                                    <li key={i} className={d.severity === 'error' ? 'text-bad' : 'text-warn'}>
                                        <span className="font-bold">{d.severity === 'error' ? 'Error' : 'Warning'}</span>
                                        {d.line ? ` (line ${d.line}, column ${d.column})` : ''}: {d.message}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>

                    <Panel title="Check against the expected behaviour">
                        <p className="text-[13px]">Runs the project scenario on a fresh PLC: a fixed sequence of input changes, with the outputs compared after each step. It does not change the PLC above.</p>
                        <button type="button" className="btn btn-sm" disabled={!program} onClick={() => setScenario(runScenario(project, compiled))}>
                            Run the scenario
                        </button>
                        {scenario && (
                            <div role="status" className="space-y-1">
                                <p className={`font-bold text-[14px] ${scenario.passed ? 'text-good' : 'text-bad'}`}>
                                    {scenario.passed ? 'Every step behaved as expected.' : `${scenario.steps.filter((s) => !s.passed).length} of ${project.scenario.length} steps did not behave as expected.`}
                                </p>
                                <ol className="list-decimal pl-5 text-[13px] space-y-0.5">
                                    {scenario.steps.map((s, i) => (
                                        <li key={i} className={s.passed ? '' : 'text-bad'}>
                                            {s.step.description} {s.passed ? '' : `Expected ${s.differences.map((d) => `${d.name} = ${d.expected ? 'TRUE' : 'FALSE'}`).join(', ')}.`}
                                        </li>
                                    ))}
                                </ol>
                                {scenario.fault && <p className="text-bad text-[13px]">{scenario.fault}</p>}
                            </div>
                        )}
                    </Panel>

                    <Panel title="Runtime log" aside={<span className="chip bg-sunk text-muted">{plc.log.length}</span>}>
                        {plc.log.length === 0 ? (
                            <p className="text-muted text-[14px]">No events yet. Run the PLC or scan once.</p>
                        ) : (
                            <ul className="text-[12px] font-mono space-y-0.5 max-h-56 overflow-y-auto">
                                {[...plc.log].reverse().slice(0, 60).map((l, i) => (
                                    <li key={`${l.scan}-${i}`} className={l.kind === 'fault' ? 'text-bad' : ''}>
                                        [scan {l.scan}] {l.message}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>
                </div>

                {/* Right: PLC status and monitoring */}
                <div className="space-y-4 min-w-0">
                    <Panel title="Scan cycle" aside={<PracticeSimulationChip />}>
                        <div className="flex justify-between text-[14px]">
                            <span className="text-muted">Scan number</span>
                            <span className="font-bold tabular-nums">{plc.scan}</span>
                        </div>
                        <div className="flex justify-between text-[14px]">
                            <span className="text-muted">Simulated scan time</span>
                            <span className="font-bold tabular-nums">{SCAN_TIME_MS} ms</span>
                        </div>
                        <div className="flex justify-between text-[14px]">
                            <span className="text-muted">Simulated run time</span>
                            <span className="font-bold tabular-nums">{(plc.elapsedMs / 1000).toFixed(1)} s</span>
                        </div>
                        <ol className="text-[13px] space-y-1">
                            <li>
                                <span className="font-semibold">1. Read inputs.</span> {plc.lastScan ? `TRUE: ${Object.entries(plc.lastScan.inputs).filter(([, v]) => v === true).map(([n]) => n).join(', ') || 'none'}.` : 'Not scanned yet.'}
                            </li>
                            <li>
                                <span className="font-semibold">2. Execute the program.</span> {plc.lastScan ? `${plc.lastScan.statementsExecuted} statements executed.` : ''}
                            </li>
                            <li>
                                <span className="font-semibold">3. Write outputs.</span> {plc.lastScan ? `TRUE: ${Object.entries(plc.lastScan.outputs).filter(([, v]) => v === true).map(([n]) => n).join(', ') || 'none'}.` : ''}
                            </li>
                            <li>
                                <span className="font-semibold">4. Record and start the next scan.</span>
                            </li>
                        </ol>
                        <p className="text-muted text-[12px]">The scan time is a fixed teaching value. It does not represent the scan time of a real PLC.</p>
                    </Panel>

                    <Panel title="Inputs">
                        <div className="space-y-1">
                            {io.filter((p) => p.kind === 'input').map((p) => (
                                <button key={p.name} type="button" aria-pressed={p.value === true} title={p.description} onClick={() => setPlc((s) => setInput(s, variables, p.name, !(s.inputs[p.name] === true)))} className={`w-full flex items-center gap-2 rounded border px-2 py-1.5 text-left text-[13px] ${p.value === true ? 'border-good bg-good-soft' : 'border-line'}`}>
                                    <Lamp on={p.value === true} />
                                    <span className="font-mono flex-1 min-w-0 truncate">{p.name}</span>
                                    <span className="text-muted text-[12px]">{p.address}</span>
                                    <span className="font-bold w-12 text-right">{p.value === true ? 'TRUE' : 'FALSE'}</span>
                                </button>
                            ))}
                        </div>
                        <p className="text-muted text-[12px]">Select an input to switch it. The program sees the change at the start of the next scan.</p>
                        {robotPoses.length > 0 && (
                            <div className="rounded-md bg-sunk p-2 space-y-1">
                                <p className="text-[13px] font-semibold">Robot pose from the System Simulation Lab</p>
                                <p className="text-[12px]">Sets RobotAtHome from the kinematics engine: TRUE when the tool is within 5 mm of home.</p>
                                <div className="flex flex-wrap gap-1">
                                    {robotPoses.map((r) => (
                                        <button key={r.presetId} type="button" className="btn btn-sm" title={`At home: ${r.RobotAtHome ? 'yes' : 'no'}. Clear of singularity: ${r.RobotClearOfSingularity ? 'yes' : 'no'}.`} onClick={() => setPlc((s) => setInput(s, variables, 'RobotAtHome', r.RobotAtHome))}>
                                            {r.pose}
                                        </button>
                                    ))}
                                </div>
                                {SIMULATION_LAB?.href && (
                                    <Link href={SIMULATION_LAB.href} className="text-[12px] underline">
                                        Open the System Simulation Lab
                                    </Link>
                                )}
                            </div>
                        )}
                    </Panel>

                    <Panel title="Outputs">
                        <div className="space-y-1" role="status" aria-live="polite">
                            {io.filter((p) => p.kind === 'output').map((p) => (
                                <div key={p.name} title={p.description} className={`flex items-center gap-2 rounded border px-2 py-1.5 text-[13px] ${p.value === true ? 'border-good bg-good-soft' : 'border-line'}`}>
                                    <Lamp on={p.value === true} />
                                    <span className="font-mono flex-1 min-w-0 truncate">{p.name}</span>
                                    <span className="text-muted text-[12px]">{p.address}</span>
                                    <span className="font-bold w-12 text-right">{p.value === true ? 'TRUE' : 'FALSE'}</span>
                                </div>
                            ))}
                        </div>
                    </Panel>

                    {interlocks.length > 0 && (
                        <Panel title="Interlocks">
                            {interlocks.map((it) => (
                                <div key={it.id} className="space-y-1">
                                    <p className="text-[13px] font-semibold">{it.name}</p>
                                    <ul className="space-y-0.5">
                                        {it.conditions.map((c) => (
                                            <li key={c.label} className="flex items-center gap-2 text-[13px]">
                                                <span className={`chip ${c.satisfied ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{c.satisfied ? 'OK' : 'Missing'}</span>
                                                <span className="min-w-0">{c.label}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    <p className={`text-[13px] font-semibold ${it.outputOn ? 'text-good' : 'text-warn'}`} role="status">
                                        {it.reason}
                                    </p>
                                </div>
                            ))}
                        </Panel>
                    )}

                    <Panel title="Variable monitor">
                        <div className="overflow-x-auto relative">
                            <table className="w-full text-[12px]">
                                <tbody>
                                    {variables.map((v) => {
                                        const b = plc.blocks[v.name];
                                        return (
                                            <tr key={v.name} className="border-t border-line first:border-t-0">
                                                <td className="pr-2 py-1 font-mono">{v.name}</td>
                                                <td className="py-1 text-right tabular-nums">
                                                    {isBlockType(v.type) && b ? (v.type === 'CTU' ? `CV ${b.cv} of ${b.preset}, Q ${b.q ? 'TRUE' : 'FALSE'}` : `ET ${formatTime(b.et)} of ${formatTime(b.preset)}, Q ${b.q ? 'TRUE' : 'FALSE'}`) : formatValue(plc.memory[v.name], v.type as DataType)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </Panel>
                </div>
            </div>

            <details className="card p-4" open={mode === 'learn'}>
                <summary className="font-extrabold text-[16px] cursor-pointer">Concepts for this lab</summary>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 mt-3">
                    {PLC_NOTES.map((n) => (
                        <div key={n.id} className="rounded-md bg-sunk p-3 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[14px]">{n.title}</span>
                                <EvidenceChip label={n.evidence} />
                            </div>
                            <p className="text-[14px]">{n.text}</p>
                            <p className="text-[13px]">
                                <span className="font-semibold">Try it: </span>
                                {n.tryIt}
                            </p>
                            <p className="text-muted text-[13px]">Glossary: {n.glossaryTermIds.map(termName).filter(Boolean).join(', ')}</p>
                        </div>
                    ))}
                </div>
                <p className="text-[13px] font-semibold mt-3">How this simulation is simplified</p>
                <ul className="list-disc pl-5 text-[13px] space-y-0.5">
                    {RUNTIME_SIMPLIFICATIONS.map((s) => (
                        <li key={s}>{s}</li>
                    ))}
                </ul>
                {GLOSSARY?.href && (
                    <Link href={GLOSSARY.href} className="btn btn-sm mt-3">
                        <Glyph e={GLOSSARY.icon} size={16} /> Open the Glossary
                    </Link>
                )}
            </details>

            <EvidenceLegend />
        </div>
    );
}
