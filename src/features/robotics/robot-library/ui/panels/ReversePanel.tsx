'use client';

/**
 * Reverse Engineering mode: work out how the robot is built from the robot itself.
 *
 *   Disassemble: take the complete robot apart. A part comes off only when nothing still mounted
 *     on it is in place; each removal lists the connections it breaks and reveals what was inside.
 *   Identify: an unknown component is shown on its own, without its name. Say what it is, what it
 *     does and where it sits, with feedback on each answer.
 *   Reconstruct: rebuild the robot from loose parts with the assembly tree and names hidden. Nothing
 *     is checked until you submit; then each part is marked and you can compare your build with the
 *     reference robot.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkConnections, seededShuffle } from '../../logic/assembly';
import { componentMeta, snapRadius, viewDistance } from '../../logic/assemblyEngine';
import { SEATED, frameFor, rotationError, translationTo, trayPoses, unitCentreAt, type AssemblyRig, type UnitPose } from '../../logic/assemblyRig';
import { NO_HELP, practiceScore, recordActivity, type ActivityRecord, type HelpUsage } from '../../logic/progress';
import type { Vec3 } from '../../../product-teardowns/module/scene';
import type { AssemblyStep } from '../../types';
import type { WsApi } from '../api';
import { CAD_ACCENT, CAD_GOOD, Message, PBtn, Seg, SectionTitle, muted } from '../cad';
import { ConnectionPicker, FeedbackList, PoseControls, ProgressSummary, usePoseDrag, type Feedback } from './assemblyKit';

type Sub = 'disassemble' | 'identify' | 'reconstruct';

export function ReversePanel({ api }: { api: WsApi }) {
    const [sub, setSub] = useState<Sub>('disassemble');
    const key = `${api.model.id}-${JSON.stringify(api.cfg)}`;
    return (
        <div className="space-y-3">
            <Seg
                label="Reverse engineering"
                value={sub}
                onChange={(s) => {
                    api.setAssemblyView(null);
                    api.setOverlay(null);
                    api.selectComponent(null);
                    setSub(s);
                }}
                options={[
                    { id: 'disassemble', label: 'Disassemble' },
                    { id: 'identify', label: 'Identify' },
                    { id: 'reconstruct', label: 'Reconstruct' },
                ]}
            />
            <ProgressSummary robotId={api.model.id} activities={['disassemble', 'identify', 'reconstruct']} />
            {!api.rig && <p className="text-[13px]">Preparing the workspace.</p>}
            {sub === 'disassemble' && api.rig && <Disassemble key={`d-${key}`} api={api} rig={api.rig} />}
            {sub === 'identify' && api.rig && <Identify key={`id-${key}`} api={api} rig={api.rig} />}
            {sub === 'reconstruct' && api.rig && <Reconstruct key={`r-${key}`} api={api} rig={api.rig} />}
        </div>
    );
}

function useBasics(api: WsApi) {
    const name = useCallback((id: string | null) => (id ? (api.byId.get(id)?.name ?? id) : 'the floor or assembly stand'), [api.byId]);
    const { goHome, setAssemblyView, setOverlay } = api;
    useEffect(() => {
        goHome();
        return () => {
            setAssemblyView(null);
            setOverlay(null);
        };
    }, [goHome, setAssemblyView, setOverlay]);
    return { name };
}

const KIND_WORD: Record<string, string> = { mechanical: 'Mechanical', electrical: 'Electrical', feedback: 'Signal', data: 'Signal', pneumatic: 'Pneumatic' };

/* ---------------- Disassemble ---------------- */

function Disassemble({ api, rig }: { api: WsApi; rig: AssemblyRig }) {
    const { steps } = api;
    const { name } = useBasics(api);
    const meta = useMemo(() => componentMeta(api.model, api.components, steps), [api.model, api.components, steps]);
    const [removed, setRemoved] = useState<string[]>([]);
    const [mistakes, setMistakes] = useState(0);
    const [usage, setUsage] = useState<HelpUsage>(NO_HELP);
    const [feedback, setFeedback] = useState<Feedback[]>([]);
    const [record, setRecord] = useState<ActivityRecord | null>(null);
    const unitOfNode = rig.nodeToUnit;
    const selected = api.selectedComponentId;
    const selUnit = selected ? (unitOfNode.get(selected) ?? null) : null;
    /** Units still in place that are mounted on this unit. */
    const dependents = useCallback(
        (u: string) => {
            const nodes = new Set(rig.units.get(u)?.nodeIds ?? []);
            return steps.filter((s) => s.mountOn && nodes.has(s.mountOn) && s.componentId !== u && !removed.includes(s.componentId)).map((s) => s.componentId);
        },
        [rig, steps, removed],
    );
    const done = removed.length === steps.length;
    const az = api.model.frontAzimuthDeg;
    const trayFrame = useMemo(() => frameFor(rig, trayPoses(rig, steps.map((s) => s.componentId), az, false)), [rig, steps, az]);

    const { setAssemblyView, setOverlay } = api;
    useEffect(() => {
        const tray = trayPoses(rig, removed, az, false);
        setAssemblyView({ poses: tray, draggable: [], markers: [], onDrag: () => {}, frame: removed.length ? trayFrame : null });
        setOverlay(null);
    }, [removed, rig, setAssemblyView, setOverlay, az, trayFrame]);

    const remove = () => {
        if (!selUnit) return;
        if (removed.includes(selUnit)) {
            setFeedback([{ tone: 'info', title: 'Already removed', text: `${name(selUnit)} is on the tray.` }]);
            return;
        }
        const dep = dependents(selUnit);
        if (dep.length) {
            setMistakes((m) => m + 1);
            setFeedback([{ tone: 'bad', title: 'Cannot remove it yet', text: `${dep.map((d) => name(d)).join(', ')} ${dep.length === 1 ? 'is' : 'are'} still mounted on ${name(selUnit)}. Remove ${dep.length === 1 ? 'it' : 'them'} first.` }]);
            return;
        }
        const step = steps.find((s) => s.componentId === selUnit)!;
        const now = [...removed, selUnit];
        setRemoved(now);
        api.log(`Removed ${name(selUnit)}`);
        const broken = step.connections.map((c) => `${KIND_WORD[c.kind] ?? c.kind}: ${c.label.toLowerCase()}`);
        setFeedback([{ tone: 'good', title: `Removed ${name(selUnit)}`, text: `It came off ${name(step.mountOn)} (${step.mountPoint}). Connections broken: ${broken.join('; ')}.` }]);
        if (now.length === steps.length) setRecord(recordActivity(api.model.id, { activity: 'disassemble', ...usage, mistakes, score: practiceScore(mistakes, usage), detail: `${steps.length} components removed` }));
    };
    const hint = () => {
        const can = steps.filter((s) => !removed.includes(s.componentId) && dependents(s.componentId).length === 0);
        const pick = can[can.length - 1];
        setUsage((u) => ({ ...u, hints: u.hints + 1 }));
        setFeedback([{ tone: 'info', title: 'Hint', text: pick ? `Nothing is mounted on ${name(pick.componentId)}: it can come off now.` : 'Everything is off.' }]);
    };
    const m = selected ? meta.get(selected) : undefined;
    return (
        <div className="space-y-3">
            <p className="text-[12.5px]">Take the complete robot apart. Click a part in the view or the tree, read how it is attached, then remove it. A part comes off only when nothing mounted on it is still in place. Use Section and Explode to see inside.</p>
            <div className="text-[11.5px]" style={muted}>
                {removed.length} of {steps.length} removed · {mistakes} blocked removals · {usage.hints} hints
            </div>
            {done ? (
                <div className="space-y-2">
                    <Message tone="good">The robot is fully disassembled. The removal order you used is the reverse of a working build order.</Message>
                    {record && <p className="text-[12px]">{record.assisted ? 'Assisted' : 'Independent'} completion · practice score {record.score} / 100</p>}
                </div>
            ) : m ? (
                <div className="space-y-1.5 rounded-sm p-2" style={{ border: '1px solid var(--cad-line)' }}>
                    <h3 className="text-[14px] font-bold">{m.name}</h3>
                    {!selUnit ? (
                        <p className="text-[12px]">This is a group in the assembly tree. Select one of its physical parts to remove it.</p>
                    ) : (
                        <>
                            {selUnit !== selected && <p className="text-[12px]">Installed together with {name(selUnit)}: it comes off with it.</p>}
                            <MetaRows meta={meta.get(selUnit)!} name={name} />
                            {dependents(selUnit).length > 0 && !removed.includes(selUnit) && (
                                <p className="text-[12px]" style={muted}>
                                    Still carries: {dependents(selUnit).map((d) => name(d)).join(', ')}
                                </p>
                            )}
                            <PBtn primary disabled={removed.includes(selUnit)} onClick={remove}>
                                {removed.includes(selUnit) ? 'Removed' : `Remove ${name(selUnit)}`}
                            </PBtn>
                        </>
                    )}
                </div>
            ) : (
                <p className="text-[12.5px]" style={muted}>
                    Select a part to inspect it.
                </p>
            )}
            <FeedbackList items={feedback} />
            <div className="flex flex-wrap gap-1.5">
                <PBtn onClick={hint} disabled={done}>
                    Hint
                </PBtn>
                <PBtn
                    onClick={() => {
                        setRemoved([]);
                        setMistakes(0);
                        setUsage(NO_HELP);
                        setFeedback([]);
                        setRecord(null);
                    }}
                >
                    Put everything back
                </PBtn>
            </div>
            {removed.length > 0 && (
                <div>
                    <SectionTitle>Removal order</SectionTitle>
                    <ol className="text-[12px] list-decimal pl-5 space-y-0.5">
                        {removed.map((r) => (
                            <li key={r}>{name(r)}</li>
                        ))}
                    </ol>
                </div>
            )}
        </div>
    );
}

function MetaRows({ meta, name }: { meta: ReturnType<typeof componentMeta> extends Map<string, infer V> ? V : never; name: (id: string | null) => string }) {
    const row = (k: string, v: string) => (
        <div className="grid grid-cols-[7.5rem_1fr] gap-2 text-[12px]">
            <span style={muted}>{k}</span>
            <span>{v}</span>
        </div>
    );
    return (
        <div className="space-y-0.5">
            {meta.attachesTo && row('Attached to', `${name(meta.attachesTo.on)}, ${meta.attachesTo.label}`)}
            {meta.attachmentPoints.length > 0 && row('Carries', meta.attachmentPoints.map((p) => name(p.accepts)).join(', '))}
            {meta.joints.length > 0 && row('Joint', meta.joints.map((j) => `${j.name} (${j.type}, ${j.dof} DOF)`).join('; '))}
            {meta.mechanical.length > 0 && row('Mechanical', meta.mechanical.join('; '))}
            {meta.electrical.length > 0 && row('Electrical', meta.electrical.join('; '))}
            {meta.signal.length > 0 && row('Signal', meta.signal.join('; '))}
            {meta.other.length > 0 && row('Pneumatic', meta.other.join('; '))}
        </div>
    );
}

/* ---------------- Identify ---------------- */

type Q = 'name' | 'purpose' | 'location';

function Identify({ api, rig }: { api: WsApi; rig: AssemblyRig }) {
    const { steps } = api;
    const { name } = useBasics(api);
    const queue = useMemo(() => seededShuffle(steps.map((s) => s.componentId), `${api.model.id}-identify`).slice(0, Math.min(8, steps.length)), [steps, api.model.id]);
    const [i, setI] = useState(0);
    const [answers, setAnswers] = useState<Partial<Record<Q, string>>>({});
    const [tries, setTries] = useState<Partial<Record<Q, string[]>>>({});
    const [mistakes, setMistakes] = useState(0);
    const [usage, setUsage] = useState<HelpUsage>(NO_HELP);
    const [feedback, setFeedback] = useState<Feedback[]>([]);
    const [record, setRecord] = useState<ActivityRecord | null>(null);
    const done = i >= queue.length;
    const unit = queue[i] as string | undefined;
    const step = steps.find((s) => s.componentId === unit) as AssemblyStep | undefined;

    const { setAssemblyView, setOverlay } = api;
    // Selecting re-renders the workspace with a new selector: read the latest one, select once per component.
    const selectRef = useRef(api.selectComponent);
    useEffect(() => {
        selectRef.current = api.selectComponent;
    });
    useEffect(() => {
        if (!unit) {
            setAssemblyView(null);
            setOverlay(null);
            return;
        }
        const keep = new Set(rig.units.get(unit)?.nodeIds ?? []);
        setAssemblyView({ poses: {}, draggable: [], markers: [], onDrag: () => {}, conceal: true });
        setOverlay({ hidden: api.components.filter((c) => c.category !== 'assembly' && !keep.has(c.id)).map((c) => c.id), highlight: [] });
        selectRef.current(unit, true);
    }, [unit, rig, api.components, setAssemblyView, setOverlay]);

    const options = useMemo(() => {
        if (!step) return null;
        const others = steps.filter((s) => s.componentId !== step.componentId);
        const cat = api.byId.get(step.componentId)?.category;
        const similar = [...others.filter((s) => api.byId.get(s.componentId)?.category === cat), ...others.filter((s) => api.byId.get(s.componentId)?.category !== cat)];
        const pick = (f: (s: AssemblyStep) => string) => {
            const right = f(step);
            const wrong = [...new Set(seededShuffle(similar.slice(0, 8), step.componentId).map(f))].filter((x) => x !== right).slice(0, 3);
            return seededShuffle([right, ...wrong], `${step.componentId}-${right.length}`);
        };
        return {
            name: { right: name(step.componentId), list: pick((s) => name(s.componentId)) },
            purpose: { right: api.byId.get(step.componentId)?.role ?? '', list: pick((s) => api.byId.get(s.componentId)?.role ?? '') },
            location: { right: `On ${name(step.mountOn)}, ${step.mountPoint}`, list: pick((s) => `On ${name(s.mountOn)}, ${s.mountPoint}`) },
        };
    }, [step, steps, api.byId, name]);

    if (done || !step || !options) {
        return (
            <div className="space-y-2">
                <h2 className="text-[15px] font-bold">Identification complete</h2>
                {record && (
                    <Message tone={record.assisted ? 'info' : 'good'}>
                        {queue.length} components · {record.mistakes} wrong answers · {record.hints} hints · practice score {record.score} / 100
                    </Message>
                )}
                <PBtn
                    onClick={() => {
                        setI(0);
                        setAnswers({});
                        setTries({});
                        setMistakes(0);
                        setUsage(NO_HELP);
                        setRecord(null);
                    }}
                >
                    Start again
                </PBtn>
            </div>
        );
    }

    const answer = (q: Q, v: string) => {
        if (answers[q]) return;
        const right = options[q].right;
        if (v === right) {
            setAnswers({ ...answers, [q]: v });
            setFeedback([{ tone: 'good', title: 'Correct', text: q === 'name' ? `It is the ${v.toLowerCase()}.` : q === 'purpose' ? 'That is what it does in this robot.' : 'That is where it is installed.' }]);
        } else {
            setMistakes((m) => m + 1);
            setTries({ ...tries, [q]: [...(tries[q] ?? []), v] });
            const whose = steps.find((s) => (q === 'name' ? name(s.componentId) : q === 'purpose' ? api.byId.get(s.componentId)?.role : `On ${name(s.mountOn)}, ${s.mountPoint}`) === v);
            setFeedback([{ tone: 'bad', title: 'Not this one', text: whose ? `That ${q === 'name' ? 'is another part of the robot' : q === 'purpose' ? `describes the ${name(whose.componentId).toLowerCase()}` : `is where the ${name(whose.componentId).toLowerCase()} goes`}. Look at the shape, the connectors and how big it is.` : 'Look again at the part.' }]);
        }
    };
    const allRight = (['name', 'purpose', 'location'] as Q[]).every((q) => answers[q]);
    const next = () => {
        const n = i + 1;
        setI(n);
        setAnswers({});
        setTries({});
        setFeedback([]);
        if (n >= queue.length) setRecord(recordActivity(api.model.id, { activity: 'identify', ...usage, mistakes, score: practiceScore(mistakes, usage), detail: `${queue.length} components` }));
    };
    const comp = api.byId.get(step.componentId);
    return (
        <div className="space-y-3">
            <div className="text-[11px] font-semibold" style={muted}>
                Unknown component {i + 1} of {queue.length} · {mistakes} wrong answers
            </div>
            <p className="text-[12.5px]">The component is shown on its own, without its name. Rotate and zoom to inspect it, then answer.</p>
            {(['name', 'purpose', 'location'] as Q[]).map((q) => (
                <fieldset key={q} className="space-y-1">
                    <legend className="text-[11px] font-bold uppercase tracking-[0.06em]" style={muted}>
                        {q === 'name' ? 'What is it?' : q === 'purpose' ? 'What does it do?' : 'Where is it installed?'}
                    </legend>
                    {options[q].list.map((o) => {
                        const right = answers[q] === o;
                        const wrong = tries[q]?.includes(o);
                        return (
                            <button key={o} type="button" disabled={!!answers[q] || wrong} onClick={() => answer(q, o)} className="block w-full text-left text-[12.5px] px-2 py-1 rounded-sm disabled:opacity-60" style={{ border: `1px solid ${right ? CAD_GOOD : wrong ? CAD_ACCENT : 'var(--cad-line)'}` }}>
                                {o}
                                {right ? ' (correct)' : wrong ? ' (not this)' : ''}
                            </button>
                        );
                    })}
                </fieldset>
            ))}
            <FeedbackList items={feedback} />
            <div className="flex flex-wrap gap-1.5">
                <PBtn
                    onClick={() => {
                        setUsage((u) => ({ ...u, hints: u.hints + 1 }));
                        setFeedback([{ tone: 'info', title: 'Hint', text: `It is a ${comp?.category} component made of ${comp?.material.toLowerCase()}.` }]);
                    }}
                >
                    Hint
                </PBtn>
                <PBtn primary disabled={!allRight} onClick={next}>
                    {i + 1 < queue.length ? 'Next component' : 'Finish'}
                </PBtn>
            </div>
        </div>
    );
}

/* ---------------- Reconstruct ---------------- */

interface Result {
    unitId: string;
    placedAt: string | null;
    point: boolean;
    orientation: boolean;
    connections: boolean;
}

function Reconstruct({ api, rig }: { api: WsApi; rig: AssemblyRig }) {
    const { steps } = api;
    const { name } = useBasics(api);
    const all = useMemo(() => steps.map((s) => s.componentId), [steps]);
    const trayFrame = useMemo(() => frameFor(rig, trayPoses(rig, all, api.model.frontAzimuthDeg)), [rig, all, api.model.frontAzimuthDeg]);
    const labelOf = useMemo(() => new Map(seededShuffle(all, `${api.model.id}-rc`).map((u, k) => [u, `Part ${k + 1}`])), [all, api.model.id]);
    const [poses, setPosesState] = useState<Record<string, UnitPose>>(() => trayPoses(rig, all, api.model.frontAzimuthDeg));
    const posesRef = useRef(poses);
    const setPoses = useCallback((p: Record<string, UnitPose>) => {
        posesRef.current = p;
        setPosesState(p);
    }, []);
    /** unit -> attachment point (the unit whose seat it occupies). */
    const [placed, setPlaced] = useState<Record<string, string>>({});
    const placedRef = useRef(placed);
    useEffect(() => {
        placedRef.current = placed;
    }, [placed]);
    const [chosen, setChosen] = useState<Record<string, string[]>>({});
    const [held, setHeld] = useState<string | null>(null);
    const heldRef = useRef(held);
    useEffect(() => {
        heldRef.current = held;
    }, [held]);
    const [results, setResults] = useState<Result[] | null>(null);
    const [compare, setCompare] = useState<'mine' | 'reference'>('mine');
    const [record, setRecord] = useState<ActivityRecord | null>(null);

    /** Drop: snap to the nearest free attachment point within reach, whatever it is; nothing is judged yet. */
    const drop = useCallback(
        (unitId: string, p: UnitPose, view?: Vec3) => {
            const u = rig.units.get(unitId)!;
            const here = unitCentreAt(u, p);
            const taken = new Set(Object.entries(placedRef.current).filter(([k]) => k !== unitId).map(([, v]) => v));
            let best: string | null = null;
            let bestD = Infinity;
            for (const id of all) {
                if (taken.has(id)) continue;
                const c = rig.units.get(id)!.centre;
                const d = viewDistance(here, c, view);
                if (d < bestD) {
                    bestD = d;
                    best = id;
                }
            }
            const next = { ...placedRef.current };
            if (best && bestD <= snapRadius(rig)) {
                next[unitId] = best;
                setPoses({ ...posesRef.current, [unitId]: { t: translationTo(u, rig.units.get(best)!.centre), q: p.q } });
            } else delete next[unitId];
            placedRef.current = next;
            setPlaced(next);
        },
        [rig, all, setPoses],
    );
    const dragCtl = usePoseDrag(
        () => (heldRef.current && !results ? posesRef.current[heldRef.current] : undefined),
        (p) => heldRef.current && setPoses({ ...posesRef.current, [heldRef.current]: p }),
        (p, v) => heldRef.current && drop(heldRef.current, p, v),
    );

    const { setAssemblyView, setOverlay } = api;
    useEffect(() => {
        setAssemblyView({
            poses: results && compare === 'reference' ? {} : poses,
            draggable: results ? [] : all,
            markers: [],
            onDrag: (u, ph, d, v) => {
                if (ph === 'start') {
                    heldRef.current = u;
                    setHeld(u);
                }
                dragCtl.onDrag(ph, d, v);
            },
            conceal: !results,
            frame: results && compare === 'reference' ? null : trayFrame,
        });
        const wrong = results ? results.filter((r) => !(r.point && r.orientation && r.connections)).map((r) => r.unitId) : [];
        setOverlay({ hidden: [], highlight: results && compare === 'mine' ? wrong : held ? [held] : [] });
    }, [poses, results, compare, held, all, dragCtl, trayFrame, setAssemblyView, setOverlay]);

    const submit = () => {
        const res: Result[] = steps.map((s) => {
            const at = placed[s.componentId] ?? null;
            return {
                unitId: s.componentId,
                placedAt: at,
                point: at === s.componentId,
                orientation: at !== null && rotationError(poses[s.componentId]?.q ?? SEATED.q) < 3,
                connections: checkConnections(s, chosen[s.componentId] ?? []).ok,
            };
        });
        setResults(res);
        setCompare('mine');
        const wrongParts = res.filter((r) => !(r.point && r.orientation && r.connections)).length;
        const score = Math.round(((res.length - wrongParts) / res.length) * 100);
        setRecord(recordActivity(api.model.id, { activity: 'reconstruct', ...NO_HELP, mistakes: wrongParts, score, detail: `${res.length - wrongParts} of ${res.length} parts fully correct` }));
    };

    if (results) {
        const ok = (r: Result) => r.point && r.orientation && r.connections;
        return (
            <div className="space-y-3">
                <h2 className="text-[15px] font-bold">Reconstruction checked</h2>
                {record && <Message tone={record.score === 100 ? 'good' : 'info'}>{record.detail} · practice score {record.score} / 100</Message>}
                <Seg
                    label="Compare"
                    value={compare}
                    onChange={setCompare}
                    options={[
                        { id: 'mine', label: 'My reconstruction' },
                        { id: 'reference', label: 'Reference robot' },
                    ]}
                />
                <p className="text-[12px]" style={muted}>
                    {compare === 'mine' ? 'Parts with a mistake are highlighted.' : 'The reference shows every part at its attachment point.'}
                </p>
                <ul className="space-y-1">
                    {results.map((r) => (
                        <li key={r.unitId} className="text-[12px] rounded-sm px-2 py-1" style={{ borderLeft: `3px solid ${ok(r) ? CAD_GOOD : CAD_ACCENT}`, background: 'var(--cad-hover)' }}>
                            <span className="font-semibold">{name(r.unitId)}</span>
                            {ok(r) ? (
                                ': correct'
                            ) : (
                                <>
                                    {': '}
                                    {[!r.placedAt ? 'not placed (missing required component)' : !r.point ? `incorrect attachment point (that is where ${name(r.placedAt).toLowerCase()} goes)` : '', r.placedAt && !r.orientation ? 'incorrect orientation' : '', !r.connections ? 'connections incomplete or wrong' : ''].filter(Boolean).join('; ')}
                                </>
                            )}
                        </li>
                    ))}
                </ul>
                <PBtn
                    onClick={() => {
                        setResults(null);
                        setPlaced({});
                        setChosen({});
                        setHeld(null);
                        setPoses(trayPoses(rig, all, api.model.frontAzimuthDeg));
                        setRecord(null);
                    }}
                >
                    Start again
                </PBtn>
            </div>
        );
    }

    const heldStep = held ? steps.find((s) => s.componentId === held) : undefined;
    const placedCount = Object.keys(placed).length;
    return (
        <div className="space-y-3">
            <p className="text-[12.5px]">Rebuild the robot from the loose parts. The assembly tree, names and guidance are hidden. Drag each part onto the robot; it settles on the nearest attachment point. Turn it with the buttons and choose its connections. Nothing is checked until you submit.</p>
            <div className="text-[11.5px]" style={muted}>
                {placedCount} of {all.length} parts placed
            </div>
            {heldStep && held ? (
                <div className="space-y-2 rounded-sm p-2" style={{ border: '1px solid var(--cad-line)' }}>
                    <h3 className="text-[14px] font-bold">{labelOf.get(held)}</h3>
                    <p className="text-[12px]" style={muted}>
                        {placed[held] ? 'Placed on the robot.' : 'Not on an attachment point yet.'}
                    </p>
                    <PoseControls
                        pose={poses[held] ?? SEATED}
                        step={0.02 * rig.span}
                        onChange={(p) => {
                            setPoses({ ...posesRef.current, [held]: p });
                            drop(held, p, dragCtl.lastView());
                        }}
                    />
                    <SectionTitle>Connections for this part</SectionTitle>
                    <ConnectionPicker step={heldStep} chosen={chosen[held] ?? []} setChosen={(c) => setChosen({ ...chosen, [held]: c })} />
                    <PBtn onClick={() => setHeld(null)}>Done with this part</PBtn>
                </div>
            ) : (
                <p className="text-[12.5px]" style={muted}>
                    Grab a part in the view to work on it.
                </p>
            )}
            <PBtn primary onClick={submit}>
                Submit the reconstruction
            </PBtn>
        </div>
    );
}
