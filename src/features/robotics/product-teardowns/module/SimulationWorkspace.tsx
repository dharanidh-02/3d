'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import type { ControlView, FaultScenario, ProductSimulation, Readout } from './simulation';
import { SIM_TICK_MS } from './simulation';
import type { NodeView, ProductView, TreeIndex, ViewerAction, ViewerState } from './types';
import { descendantIds } from './viewer';

const Model3D = dynamic(() => import('./Model3D'), { ssr: false, loading: () => <div className="h-[340px] sm:h-[420px] lg:h-[460px] bg-sunk rounded-sm grid place-items-center text-muted text-[14px]">Loading 3D model</div> });

/**
 * Teardown module: the 3D workspace. It owns the running simulation of one product, draws the
 * model from the simulation's channels and shows the panel for the current mode:
 *   operate        controls, live readouts and the event log
 *   fault-finding  hidden or named faults, symptoms, part check and repair
 *   optimise       settings experiments measured by running the simulation
 *   learn, explore live readouts and the cause-and-effect chain
 */

const VIEWS: { id: string; label: string; az: number; el: number }[] = [
    { id: 'front', label: 'Front', az: 0, el: 10 },
    { id: 'right', label: 'Right', az: 90, el: 10 },
    { id: 'rear', label: 'Rear', az: 180, el: 10 },
    { id: 'left', label: 'Left', az: 270, el: 10 },
    { id: 'top', label: 'Top', az: 0, el: 85 },
    { id: 'bottom', label: 'Bottom', az: 0, el: -85 },
];

const TONE: Record<NonNullable<Readout['tone']>, string> = { good: 'text-good', warn: 'text-warn', bad: 'text-bad', muted: 'text-muted' };

export function Practice() {
    return (
        <span className="chip bg-stamp-soft text-stamp" title="An invented value for practice. It is not a real industrial measurement.">
            Practice simulation
        </span>
    );
}

export function Readouts({ items }: { items: Readout[] }) {
    return (
        <dl className="grid gap-2 grid-cols-2 sm:grid-cols-3" aria-live="polite">
            {items.map((r) => (
                <div key={r.label} className="card p-2 min-w-0">
                    <dt className="text-muted text-[11px] font-semibold uppercase tracking-[0.04em]">{r.label}</dt>
                    <dd className={`text-[14px] font-bold ${r.tone ? TONE[r.tone] : ''}`}>
                        {r.value}
                        {r.practice && <span className="sr-only"> (Practice simulation)</span>}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function Control({ c, act }: { c: ControlView; act: (id: string, v?: boolean | number | string) => void }) {
    const off = c.disabledReason !== null;
    if (c.kind === 'button')
        return (
            <button type="button" className={`btn btn-sm whitespace-normal h-auto ${c.danger ? 'bg-bad-soft text-bad' : ''}`} disabled={off} title={c.disabledReason ?? undefined} onClick={() => act(c.id)}>
                {c.label}
            </button>
        );
    if (c.kind === 'toggle')
        return (
            <button type="button" aria-pressed={!!c.value} className={`btn btn-sm whitespace-normal h-auto ${c.value ? 'btn-primary' : ''}`} disabled={off} title={c.disabledReason ?? undefined} onClick={() => act(c.id, !c.value)}>
                {c.label}: {c.value ? 'On' : 'Off'}
            </button>
        );
    if (c.kind === 'choice')
        return (
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label={c.label}>
                <span className="text-[12px] text-muted mr-1">{c.label}</span>
                {c.options?.map((o) => (
                    <button key={o.id} type="button" aria-pressed={c.value === o.id} className={`btn btn-sm ${c.value === o.id ? 'btn-primary' : ''}`} disabled={off} onClick={() => act(c.id, o.id)}>
                        {o.label}
                    </button>
                ))}
            </div>
        );
    return (
        <label className="flex flex-wrap items-center gap-2 text-[13px] w-full">
            <span className="font-semibold">{c.label}</span>
            <input type="range" min={c.min} max={c.max} step={c.step} value={Number(c.value ?? 0)} disabled={off} title={c.disabledReason ?? undefined} onChange={(e) => act(c.id, Number(e.target.value))} className="w-[180px] max-w-full" />
            <span className="text-muted">
                {Number(c.value ?? 0)}
                {c.unit ? ` ${c.unit}` : ''}
            </span>
            {c.practice && <Practice />}
        </label>
    );
}

export function ControlPanel({ controls, act }: { controls: ControlView[]; act: (id: string, v?: boolean | number | string) => void }) {
    const groups = [...new Set(controls.map((c) => c.group))];
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            {groups.map((g) => (
                <fieldset key={g} className="card p-3 min-w-0">
                    <legend className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted px-1">{g}</legend>
                    <div className="flex flex-wrap gap-2">
                        {controls
                            .filter((c) => c.group === g)
                            .map((c) => (
                                <Control key={c.id} c={c} act={act} />
                            ))}
                    </div>
                </fieldset>
            ))}
        </div>
    );
}

export function FaultPanel({ sim, state, setState, selectedPartId, partName }: { sim: ProductSimulation<unknown>; state: unknown; setState: (s: unknown) => void; selectedPartId: string | null; partName: (id: string) => string }) {
    const [hidden, setHidden] = useState<{ id: string; revealed: boolean } | null>(null);
    const [check, setCheck] = useState<string | null>(null);
    const [repairedFault, setRepairedFault] = useState<string | null>(null);
    const [next, setNext] = useState(0);
    const active = sim.activeFault(state);
    const fault: FaultScenario | undefined = sim.faults.find((f) => f.id === active);
    const introduce = (id: string, secret: boolean) => {
        setState(sim.injectFault(state, id));
        setHidden({ id, revealed: !secret });
        setCheck(null);
        setRepairedFault(null);
    };
    const repair = () => {
        setState(sim.injectFault(state, null));
        setRepairedFault(fault?.id ?? null);
        setHidden(null);
        setCheck('The injected fault was cleared. Retest the running practice model before closing this repair.');
    };
    const verdict = () => {
        if (!fault) return;
        if (!selectedPartId) return setCheck('Select the part you suspect in the 3D model or the hierarchy first.');
        const right = fault.causePartIds.includes(selectedPartId);
        setCheck(right ? `Yes: the cause is at the ${partName(selectedPartId).toLowerCase()}.` : `Not this part. The ${partName(selectedPartId).toLowerCase()} is working. Look again at the symptoms.`);
    };
    if (!sim.faults.length) return <p className="text-[14px] text-muted">No fault scenarios are modelled for this product.</p>;
    return (
        <div className="space-y-3">
            {!active && repairedFault && (
                <div className="card bg-sunk p-3 space-y-2">
                    <p className="text-[14px]">Fault cleared: {sim.faults.find((f) => f.id === repairedFault)?.name}</p>
                    <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                            const retested = sim.step(state, SIM_TICK_MS);
                            setState(retested);
                            setCheck(sim.activeFault(retested) ? 'Retest did not pass; a fault remains active.' : 'Retest passed: no injected fault is active in the practice model.');
                            setRepairedFault(null);
                        }}
                    >
                        Retest after repair
                    </button>
                </div>
            )}
            {!active ? (
                <>
                    <p className="text-[14px]">Introduce a fault, run the product and observe what changes. Then find the part that causes it.</p>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => {
                                const f = sim.faults[next % sim.faults.length];
                                setNext(next + 1);
                                introduce(f.id, true);
                            }}
                        >
                            Introduce a hidden fault
                        </button>
                        {sim.faults.map((f) => (
                            <button key={f.id} type="button" className="btn btn-sm whitespace-normal h-auto" onClick={() => introduce(f.id, false)}>
                                Introduce: {f.name}
                            </button>
                        ))}
                    </div>
                </>
            ) : (
                fault && (
                    <div className="space-y-2">
                        <p className="text-[14px] font-semibold">{hidden && !hidden.revealed ? 'A hidden fault is active.' : `Active fault: ${fault.name}`}</p>
                        <p className="text-[14px]">
                            <span className="font-semibold">What you should observe:</span> {hidden && !hidden.revealed ? 'Run the product and compare the readouts with normal operation.' : fault.symptoms}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className="btn btn-sm" onClick={verdict}>
                                Check the selected part{selectedPartId ? `: ${partName(selectedPartId)}` : ''}
                            </button>
                            {hidden && !hidden.revealed && (
                                <button type="button" className="btn btn-sm" onClick={() => setHidden({ ...hidden, revealed: true })}>
                                    Reveal the fault
                                </button>
                            )}
                            <button type="button" className="btn btn-sm btn-primary" onClick={repair}>
                                Repair and clear
                            </button>
                        </div>
                        {check && (
                            <p className="card bg-sunk p-2 text-[14px]" role="status">
                                {check}
                            </p>
                        )}
                        {(!hidden || hidden.revealed) && (
                            <details className="card p-3" open={!!hidden?.revealed}>
                                <summary className="cursor-pointer font-semibold text-[14px]">Diagnosis steps</summary>
                                <ol className="list-decimal pl-5 text-[14px] space-y-1 mt-2">
                                    {fault.diagnosis.map((d) => (
                                        <li key={d}>{d}</li>
                                    ))}
                                </ol>
                                <p className="text-[14px] mt-2">
                                    <span className="font-semibold">Remedy:</span> {fault.remedy}
                                </p>
                                <p className="text-muted text-[12px] mt-1">
                                    Evidence: {fault.evidence}
                                    {fault.source ? `. Source: ${fault.source}` : ''}
                                </p>
                            </details>
                        )}
                    </div>
                )
            )}
            <p className="text-muted text-[12px]">Feedback here is not a score and is not recorded.</p>
        </div>
    );
}

export function OptimisePanel({ sim, act }: { sim: ProductSimulation<unknown>; act: (id: string, v?: boolean | number | string) => void }) {
    const experiments = sim.optimise ?? [];
    const [results, setResults] = useState<Record<string, { v: number; out: { label: string; value: string }[] }[]>>({});
    if (!experiments.length) return <p className="text-[14px] text-muted">No settings experiments are modelled for this product. Use Operate to run it.</p>;
    return (
        <div className="space-y-4">
            {experiments.map((x) => (
                <div key={x.id} className="card p-3 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-[15px]">{x.title}</h4>
                        <Practice />
                    </div>
                    <p className="text-[14px] mt-1">{x.question}</p>
                    <div className="flex flex-wrap gap-2 mt-2">
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => setResults({ ...results, [x.id]: x.values.map((v) => ({ v, out: x.run(v) })) })}>
                            Run the comparison
                        </button>
                        {x.values.map((v) => (
                            <button key={v} type="button" className="btn btn-sm" onClick={() => act(x.controlId, v)}>
                                Use {v} {x.unit}
                            </button>
                        ))}
                    </div>
                    {results[x.id] && (
                        <div className="overflow-x-auto mt-2">
                            <table className="text-[13px] min-w-[280px]">
                                <thead>
                                    <tr className="text-left text-muted">
                                        <th className="pr-4 font-semibold">Setting ({x.unit})</th>
                                        {results[x.id][0].out.map((o) => (
                                            <th key={o.label} className="pr-4 font-semibold">
                                                {o.label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {results[x.id].map((r) => (
                                        <tr key={r.v}>
                                            <td className="pr-4">{r.v}</td>
                                            {r.out.map((o) => (
                                                <td key={o.label} className="pr-4 font-semibold">
                                                    {o.value}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

export interface SimulationWorkspaceProps {
    product: ProductView;
    tree: TreeIndex;
    state: ViewerState;
    dispatch: (a: ViewerAction) => void;
    mode: string;
    /** A tour step's simulation actions; applied when seq changes. */
    simCommand: { seq: number; reset: boolean; actions: [string, (boolean | number | string)?][] } | null;
}

export function SimulationWorkspace({ product, tree, state, dispatch, mode, simCommand }: SimulationWorkspaceProps) {
    const model = product.model!;
    const sim = product.simulation!;
    const [simState, setSimState] = useState<unknown>(() => sim.initial());
    const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
    const [showNames, setShowNames] = useState(false);
    const [focusCount, setFocusCount] = useState(0);
    const [appliedSeq, setAppliedSeq] = useState<number | null>(null);
    const nodeById = useMemo(() => new Map(product.nodes.map((n) => [n.id, n])), [product]);
    const partById = useMemo(() => new Map(model.parts.map((p) => [p.id, p])), [model]);

    // Fixed-tick simulation clock.
    useEffect(() => {
        const id = window.setInterval(() => setSimState((s: unknown) => sim.step(s, SIM_TICK_MS)), SIM_TICK_MS);
        return () => window.clearInterval(id);
    }, [sim]);

    // A tour step can set the simulation up (for example, start the motor) when it opens.
    if (simCommand && simCommand.seq !== appliedSeq) {
        setAppliedSeq(simCommand.seq);
        setSimState((s: unknown) => simCommand.actions.reduce((x, [id, v]) => sim.act(x, id, v), simCommand.reset ? sim.initial() : s));
    }

    // The 3D part stays in step with the hierarchy: a part is shown as selected only while its node is selected.
    const selectedPart = selectedPartId ? partById.get(selectedPartId) : undefined;
    const partSelected = selectedPart && (selectedPart.nodeId === null ? true : selectedPart.nodeId === state.selectedNodeId) ? selectedPart : undefined;
    const highlighted = useMemo(() => {
        const out = new Set<string>();
        for (const id of state.highlightedNodeIds) {
            if (id === product.rootId) continue;
            out.add(id);
            descendantIds(tree, product.id, id).forEach((d) => out.add(d));
        }
        return out;
    }, [state.highlightedNodeIds, product, tree]);

    const act = (id: string, v?: boolean | number | string) => setSimState((s: unknown) => sim.act(s, id, v));
    const selectPart = (id: string | null) => {
        setSelectedPartId(id);
        const part = id ? partById.get(id) : undefined;
        if (part?.nodeId) dispatch({ type: 'select', nodeId: part.nodeId });
    };
    const setView = (az: number, el: number) => dispatch({ type: 'rotate', azimuthDeltaDeg: az - state.camera.azimuthDeg, elevationDeltaDeg: el - state.camera.elevationDeg });
    const status = sim.partStatus(simState);
    const partName = (id: string) => partById.get(id)?.label ?? id;
    const node: NodeView | undefined = partSelected?.nodeId ? nodeById.get(partSelected.nodeId) : undefined;
    const controls = sim.controls(simState);
    const readouts = sim.readouts(simState);
    const events = sim.events(simState);
    const showControls = mode === 'operate' || mode === 'fault-finding' || mode === 'optimise';

    return (
        <div className="space-y-3 min-w-0">
            <p className="card bg-sunk p-3 text-[13px]">{model.provenance}</p>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Model view">
                {VIEWS.map((v) => (
                    <button key={v.id} type="button" className="btn btn-sm" onClick={() => setView(v.az, v.el)}>
                        {v.label}
                    </button>
                ))}
                <button type="button" className="btn btn-sm" disabled={!partSelected} onClick={() => setFocusCount((n) => n + 1)} title={partSelected ? undefined : 'Select a part first.'}>
                    Focus on selected
                </button>
                <button type="button" aria-pressed={showNames} className={`btn btn-sm ${showNames ? 'btn-primary' : ''}`} onClick={() => setShowNames(!showNames)}>
                    Show names
                </button>
            </div>
            <Model3D
                model={model}
                channels={sim.channels(simState)}
                overlays={sim.overlays?.(simState) ?? []}
                explodeFactor={state.explodeFactor}
                hiddenNodeIds={state.hiddenNodeIds}
                highlightedNodeIds={highlighted}
                selectedPartId={partSelected?.id ?? null}
                onSelectPart={selectPart}
                showNames={showNames}
                camera={state.camera}
                cameraResetCount={state.cameraResetCount}
                focusCount={focusCount}
                label={`3D model of ${product.name}. ${model.parts.filter((p) => p.shape).length} separate parts. Select a part to inspect it.`}
            />
            <p className="text-muted text-[12px]">Drag to rotate, scroll or pinch to zoom, right-drag or two-finger drag to pan. Select a part in the model or in the hierarchy; both stay in step.</p>

            {partSelected ? (
                <div className="card p-4 min-w-0" aria-live="polite">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-[16px]">{partSelected.label}</h3>
                        <span className="chip bg-sunk text-muted">{partSelected.behaviour}</span>
                        {node && <span className="chip bg-accent-soft text-accent">{node.name}</span>}
                    </div>
                    <p className="text-[14px] mt-1">{partSelected.role}</p>
                    {status[partSelected.id] && (
                        <p className="text-[14px] mt-1">
                            <span className="font-semibold">Now:</span> {status[partSelected.id]}
                        </p>
                    )}
                    {!partSelected.nodeId && <p className="text-muted text-[12px] mt-1">Practice equipment shown with the product; it is not one of its parts.</p>}
                    <div className="flex flex-wrap gap-2 mt-2">
                        {partSelected.nodeId && (
                            <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'isolate', nodeId: partSelected.nodeId! })}>
                                Isolate
                            </button>
                        )}
                        <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                                dispatch({ type: 'show-all' });
                                selectPart(null);
                                dispatch({ type: 'clear-selection' });
                            }}
                        >
                            Back to the full assembly
                        </button>
                    </div>
                </div>
            ) : (
                <p className="text-muted text-[13px]">No part selected. The information card below follows the hierarchy.</p>
            )}

            <section aria-label="Simulation" className="card p-4 space-y-3 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-[16px]">{sim.title}</h3>
                    <Practice />
                </div>
                <p className="text-[13px] text-muted">{sim.disclaimer}</p>
                {showControls && <ControlPanel controls={controls} act={act} />}
                <Readouts items={readouts} />
                {mode === 'fault-finding' && <FaultPanel sim={sim} state={simState} setState={setSimState} selectedPartId={partSelected?.id ?? null} partName={partName} />}
                {mode === 'optimise' && <OptimisePanel sim={sim} act={act} />}
                {!showControls && (
                    <div>
                        <h4 className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted mb-1">How the parts act on each other</h4>
                        <ol className="list-decimal pl-5 text-[14px] space-y-1">
                            {sim.relationships.map((r) => (
                                <li key={r}>{r}</li>
                            ))}
                        </ol>
                        <p className="text-muted text-[12px] mt-2">Choose Operate in the mode bar to run it, Fault finding to diagnose a fault, or Optimise to compare settings.</p>
                    </div>
                )}
                <details className="card p-3" open={showControls}>
                    <summary className="cursor-pointer font-semibold text-[14px]">Event history ({events.length})</summary>
                    {events.length ? (
                        <ol className="text-[13px] space-y-0.5 mt-2 max-h-[180px] overflow-y-auto">
                            {[...events].reverse().map((e, i) => (
                                <li key={`${e.t}-${i}`} className={e.tone === 'bad' ? 'text-bad' : e.tone === 'warn' ? 'text-warn' : e.tone === 'good' ? 'text-good' : ''}>
                                    <span className="text-muted">{(e.t / 1000).toFixed(1)} s</span> {e.text}
                                </li>
                            ))}
                        </ol>
                    ) : (
                        <p className="text-muted text-[13px] mt-2">Nothing has happened yet.</p>
                    )}
                </details>
            </section>

            {model.omissions.length > 0 && (
                <details className="card p-3 text-[13px]">
                    <summary className="cursor-pointer font-semibold">Not represented in this model</summary>
                    <ul className="list-disc pl-5 mt-2 space-y-1">
                        {model.omissions.map((o) => (
                            <li key={o}>{o}</li>
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}

