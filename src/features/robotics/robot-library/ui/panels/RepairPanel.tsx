'use client';

/**
 * Repair mode: one fault at a time, from symptoms to a passed functional test. The 3D view lights
 * the suspect part once it is diagnosed and hides the parts as they are removed.
 */

import { useEffect, useReducer, useState } from 'react';
import { jointTestSequence } from '../../logic/motion';
import { REPAIR_STAGES, removalChoices, repairMistakes, repairReducer, startRepair, type RepairAction, type RepairState } from '../../logic/repair';
import type { RepairScenario } from '../../types';
import type { WsApi } from '../api';
import { CAD_ACCENT, CAD_GOOD, Message, PBtn, SectionTitle, muted } from '../cad';

export function RepairPanel({ api }: { api: WsApi }) {
    const [scenarioId, setScenarioId] = useState<string | null>(null);
    const scenario = api.repairs.find((r) => r.id === scenarioId) ?? null;
    const clearOverlay = api.setOverlay;
    useEffect(() => () => clearOverlay(null), [clearOverlay]);
    if (!scenario) {
        return (
            <div className="space-y-3">
                <h2 className="text-[15px] font-bold">Repair practice</h2>
                <p className="text-[13px]">Choose a fault. You will read the symptoms, inspect, diagnose, remove the faulty part, choose a compatible replacement, reconnect it and test the robot.</p>
                <ul className="space-y-2">
                    {api.repairs.map((r) => (
                        <li key={r.id} className="rounded-sm p-2" style={{ border: '1px solid var(--cad-line)' }}>
                            <div className="text-[11px] font-semibold" style={muted}>
                                {r.difficulty}
                            </div>
                            <div className="text-[13.5px] font-semibold">{r.title}</div>
                            <p className="text-[12.5px] mt-0.5">{r.symptoms[0]}</p>
                            <div className="mt-1.5">
                                <PBtn primary onClick={() => setScenarioId(r.id)}>
                                    Start this repair
                                </PBtn>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }
    return <RepairRun key={scenario.id} api={api} s={scenario} onExit={() => setScenarioId(null)} />;
}

function RepairRun({ api, s, onExit }: { api: WsApi; s: RepairScenario; onExit: () => void }) {
    const [st, dispatch] = useReducer((state: RepairState, a: RepairAction) => repairReducer(s, state, a), s, startRepair);
    const name = (id: string) => api.byId.get(id)?.name ?? id;
    const diagnosed = ['remove', 'replace', 'reconnect', 'test', 'done'].includes(st.stage);
    const hiddenNow = st.stage === 'remove' || st.stage === 'replace' ? st.removed : [];

    useEffect(() => {
        api.setOverlay({ hidden: hiddenNow.flatMap((id) => [id, ...api.components.filter((c) => c.parentId === id).map((c) => c.id)]), highlight: diagnosed ? [s.faultyComponentId] : [] });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [st.stage, st.removed.length, diagnosed]);

    useEffect(() => {
        if (diagnosed) api.selectComponent(s.faultyComponentId, true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [diagnosed]);

    const stageIndex = REPAIR_STAGES.findIndex((x) => x.id === st.stage);
    const comps = api.components.filter((c) => c.category !== 'assembly' && !c.fixture).map((c) => c.id);
    const runTest = () => {
        api.setOverlay({ hidden: [], highlight: [s.faultyComponentId] });
        if (s.testJointId) api.play(jointTestSequence(api.model, [s.testJointId]), () => dispatch({ type: 'test-complete' }));
        else if (api.model.toolAction) api.play({ id: 'tool-test', name: 'Tool test', description: '', poses: [{ label: 'Tool on', joints: {}, tool: 1 }, { label: 'Tool off', joints: {}, tool: 0 }, { label: 'Tool on', joints: {}, tool: 1 }, { label: 'Tool off', joints: {}, tool: 0 }] }, () => dispatch({ type: 'test-complete' }));
        else api.play(api.model.sequences[0], () => dispatch({ type: 'test-complete' }));
    };

    return (
        <div className="space-y-3">
            <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-semibold" style={muted}>
                        {s.difficulty} repair
                    </div>
                    <h2 className="text-[14.5px] font-bold leading-tight">{s.title}</h2>
                </div>
                <PBtn onClick={onExit}>All faults</PBtn>
            </div>
            <ol className="flex flex-wrap gap-1 text-[10.5px] font-semibold">
                {REPAIR_STAGES.map((x, i) => (
                    <li key={x.id} className="px-1.5 py-0.5 rounded-sm" style={i === stageIndex ? { background: CAD_ACCENT, color: 'white' } : i < stageIndex ? { color: CAD_GOOD } : muted}>
                        {x.label}
                    </li>
                ))}
            </ol>
            <p className="text-[12px] rounded-sm px-2 py-1" style={{ background: 'var(--cad-hover)' }}>
                Safety: {s.safetyNote}
            </p>

            {st.stage === 'symptoms' && (
                <div className="space-y-2">
                    <SectionTitle>Reported symptoms</SectionTitle>
                    <ul className="list-disc pl-4 text-[13px]">
                        {s.symptoms.map((x) => (
                            <li key={x}>{x}</li>
                        ))}
                    </ul>
                    <PBtn primary onClick={() => dispatch({ type: 'begin-inspection' })}>
                        Begin inspection
                    </PBtn>
                </div>
            )}

            {(st.stage === 'inspect' || st.stage === 'diagnose') && (
                <div className="space-y-2">
                    <SectionTitle>Inspections</SectionTitle>
                    <ul className="space-y-1.5">
                        {s.inspections.map((i) => {
                            const done = st.inspected.includes(i.id);
                            return (
                                <li key={i.id} className="text-[12.5px]">
                                    <PBtn disabled={done || st.stage !== 'inspect'} onClick={() => dispatch({ type: 'inspect', id: i.id })}>
                                        {i.label}
                                    </PBtn>
                                    {done && <p className="mt-0.5 pl-2" style={{ borderLeft: `2px solid ${i.relevant ? CAD_GOOD : 'var(--cad-line)'}` }}>{i.finding}</p>}
                                </li>
                            );
                        })}
                    </ul>
                    {st.stage === 'inspect' && (
                        <PBtn primary onClick={() => dispatch({ type: 'to-diagnosis' })}>
                            Diagnose
                        </PBtn>
                    )}
                </div>
            )}

            {st.stage === 'diagnose' && (
                <div className="space-y-1.5">
                    <SectionTitle>What is the cause?</SectionTitle>
                    {s.causes.map((c) => (
                        <div key={c.id}>
                            <PBtn disabled={st.diagnosisAttempts.includes(c.id)} onClick={() => dispatch({ type: 'diagnose', id: c.id })}>
                                {c.text}
                            </PBtn>
                        </div>
                    ))}
                </div>
            )}

            {st.stage === 'remove' && (
                <div className="space-y-1.5">
                    <SectionTitle>Remove the faulty part</SectionTitle>
                    <p className="text-[12.5px]">Remove parts in a workable order. The faulty part is lit in the 3D view.</p>
                    {st.removed.length > 0 && (
                        <p className="text-[12px]" style={muted}>
                            Removed: {st.removed.map(name).join(', ')}
                        </p>
                    )}
                    <div className="flex flex-col gap-1">
                        {removalChoices(s, comps)
                            .filter((id) => !st.removed.includes(id))
                            .map((id) => (
                                <PBtn key={id} onClick={() => dispatch({ type: 'remove', componentId: id })}>
                                    Remove {name(id)}
                                </PBtn>
                            ))}
                    </div>
                </div>
            )}

            {st.stage === 'replace' && (
                <div className="space-y-1.5">
                    <SectionTitle>Choose the replacement for {name(s.faultyComponentId)}</SectionTitle>
                    {s.replacements.map((r) => (
                        <div key={r.id}>
                            <PBtn disabled={st.replacementAttempts.includes(r.id)} onClick={() => dispatch({ type: 'replace', id: r.id })}>
                                {r.label}
                            </PBtn>
                        </div>
                    ))}
                </div>
            )}

            {st.stage === 'reconnect' && (
                <div className="space-y-1.5">
                    <SectionTitle>Refit and reconnect, in order</SectionTitle>
                    <ul className="space-y-1">
                        {s.reconnect.map((r, i) => {
                            const done = i < st.reconnected.length;
                            return (
                                <li key={r}>
                                    <PBtn disabled={done} onClick={() => dispatch({ type: 'reconnect', index: i })}>
                                        {done ? 'Done: ' : ''}
                                        {r}
                                    </PBtn>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}

            {st.stage === 'test' && (
                <div className="space-y-1.5">
                    <SectionTitle>Functional test</SectionTitle>
                    <p className="text-[13px]">{s.testDescription}</p>
                    <PBtn primary disabled={!!api.playing} onClick={runTest}>
                        {api.playing ? 'Testing' : 'Run the test'}
                    </PBtn>
                </div>
            )}

            {st.stage === 'done' && (
                <div className="space-y-1.5">
                    <SectionTitle>Repair complete</SectionTitle>
                    <p className="text-[13px]">
                        Mistakes: {repairMistakes(s, st)}. {s.testDescription}
                    </p>
                    <PBtn onClick={onExit}>Choose another fault</PBtn>
                </div>
            )}

            {st.message && <Message tone={st.message.tone}>{st.message.text}</Message>}
        </div>
    );
}
