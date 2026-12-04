'use client';

/**
 * Operate & Assemble mode. Assembly happens in the 3D view: the learner drags each component to
 * its attachment point, turns it to the right orientation and makes its mechanical, electrical
 * and signal connections. The assembly engine checks each placement from where the part actually
 * is, and the robot on screen is drawn from the accepted placements.
 *
 *   Guided: the robot's own assembly sequence. The next step unlocks only after the current part
 *     is seated and connected. Help comes in steps (hint, attachment location, orientation and
 *     connections), then Show Answer plays a demonstration and hands the part back.
 *   Independent: every part starts on a tray; build the robot in any order that works.
 *   Robot test: jog the joints and run the robot's sequences.
 * Progress records hints and Show Answer use, so assisted and independent completions stay apart.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hiddenForAssembly, installedAfter, nextPossible } from '../../logic/assembly';
import { checkDrop, checkStepConnections, describeRotationOf, dropMessage, missingUnits } from '../../logic/assemblyEngine';
import { SEATED, frameFor, stagingPose, trayPoses, type AssemblyRig, type UnitPose } from '../../logic/assemblyRig';
import { formatJoint, jointTestSequence, limitStatus } from '../../logic/motion';
import { NO_HELP, practiceScore, recordActivity, type ActivityRecord, type HelpUsage } from '../../logic/progress';
import type { Vec3 } from '../../../product-teardowns/module/scene';
import type { AssemblyStep } from '../../types';
import type { WsApi } from '../api';
import { CAD_ACCENT, CAD_GOOD, CAD_WARN, Message, PBtn, Seg, SectionTitle, muted } from '../cad';
import { ConnectionPicker, DemoPanel, FeedbackList, HelpBar, PoseControls, ProgressSummary, attachMarkers, usePoseDrag, useDemo, type Feedback } from './assemblyKit';

type Sub = 'guided' | 'independent' | 'test';

export function AssemblePanel({ api }: { api: WsApi }) {
    const [sub, setSub] = useState<Sub>('guided');
    const key = `${api.model.id}-${JSON.stringify(api.cfg)}`;
    return (
        <div className="space-y-3">
            <Seg
                label="Operate and assemble"
                value={sub}
                onChange={(s) => {
                    api.stop();
                    api.setAssemblyView(null);
                    api.setOverlay(null);
                    setSub(s);
                }}
                options={[
                    { id: 'guided', label: 'Guided assembly' },
                    { id: 'independent', label: 'Independent' },
                    { id: 'test', label: 'Robot test' },
                ]}
            />
            {sub !== 'test' && <ProgressSummary robotId={api.model.id} activities={['guided', 'independent']} />}
            {sub !== 'test' && !api.rig && <p className="text-[13px]">Preparing the assembly workspace.</p>}
            {sub === 'guided' && api.rig && <Guided key={`g-${key}`} api={api} rig={api.rig} />}
            {sub === 'independent' && api.rig && <Independent key={`i-${key}`} api={api} rig={api.rig} />}
            {sub === 'test' && <TestPanel api={api} />}
        </div>
    );
}

/** Shared helpers of both assembly activities. */
function useAssemblyBasics(api: WsApi) {
    const name = useCallback((id: string | null) => (id ? (api.byId.get(id)?.name ?? id) : 'the floor or assembly stand'), [api.byId]);
    const stepOf = useCallback((unitId: string) => api.steps.find((s) => s.componentId === unitId)!, [api.steps]);
    // The joints go home: placements are measured on the robot in its home pose.
    const { goHome, setAssemblyView, setOverlay } = api;
    useEffect(() => {
        goHome();
        return () => {
            setAssemblyView(null);
            setOverlay(null);
        };
    }, [goHome, setAssemblyView, setOverlay]);
    return { name, stepOf };
}

function usageText(h: HelpUsage, mistakes: number): string {
    return `${mistakes} mistakes · ${h.hints} hints · ${h.extraHelp} extra help · ${h.answers} answers shown`;
}

/** The help ladder for one part: hint, attachment location, orientation and connections. */
function helpFeedback(level: number, step: AssemblyStep, pose: UnitPose, name: (id: string | null) => string): Feedback {
    if (level === 0) return { tone: 'info', title: 'Hint', text: step.hint };
    if (level === 1) return { tone: 'info', title: 'Attachment location', text: `${name(step.componentId)} attaches at ${step.mountPoint} on ${name(step.mountOn)}. The point is marked in the view and ${name(step.mountOn)} is highlighted.` };
    const kinds = (k: string[]) => step.connections.filter((c) => k.includes(c.kind)).map((c) => c.label.toLowerCase());
    const parts = [
        kinds(['mechanical']).length ? `mechanical: ${kinds(['mechanical']).join('; ')}` : '',
        kinds(['electrical']).length ? `electrical: ${kinds(['electrical']).join('; ')}` : '',
        kinds(['feedback', 'data']).length ? `signal: ${kinds(['feedback', 'data']).join('; ')}` : '',
        kinds(['pneumatic']).length ? `pneumatic: ${kinds(['pneumatic']).join('; ')}` : '',
    ].filter(Boolean);
    return { tone: 'info', title: 'Orientation and connections', text: `It must be ${step.orientation.correct.toLowerCase()}; at the moment it is ${describeRotationOf(pose)}. Connections to make: ${parts.join('. ')}.` };
}

/* ---------------- Guided ---------------- */

type Phase = 'position' | 'connect' | 'explain';

function Guided({ api, rig }: { api: WsApi; rig: AssemblyRig }) {
    const { steps } = api;
    const { name } = useAssemblyBasics(api);
    const [index, setIndex] = useState(0);
    const [phase, setPhase] = useState<Phase>('position');
    const [pose, setPoseState] = useState<UnitPose>(() => (steps[0] ? stagingPose(rig, steps[0].componentId, api.model.frontAzimuthDeg) : SEATED));
    const poseRef = useRef(pose);
    const setPose = useCallback((p: UnitPose) => {
        poseRef.current = p;
        setPoseState(p);
    }, []);
    const [level, setLevel] = useState(0);
    const [answered, setAnswered] = useState(false);
    const [usage, setUsage] = useState<HelpUsage>(NO_HELP);
    const [mistakes, setMistakes] = useState(0);
    const [assistedSteps, setAssistedSteps] = useState(0);
    const [feedback, setFeedback] = useState<Feedback[]>([]);
    const [chosen, setChosen] = useState<string[]>([]);
    const [record, setRecord] = useState<ActivityRecord | null>(null);
    const [testState, setTestState] = useState<'idle' | 'running' | 'passed'>('idle');
    const demoCtl = useDemo((u) => steps.find((s) => s.componentId === u)?.connections.length ?? 0);
    const { demo } = demoCtl;
    const done = index >= steps.length;
    const step = steps[index] as AssemblyStep | undefined;
    const unitId = step?.componentId ?? null;
    const installed = useMemo(() => installedAfter(steps, phase === 'position' ? index : index + 1, api.fixtures), [steps, index, phase, api.fixtures]);
    const open = useMemo(() => steps.slice(index).map((s) => s.componentId), [steps, index]);

    const evaluate = useCallback(
        (p: UnitPose, counted: boolean, view?: Vec3) => {
            if (!step) return;
            const r = checkDrop(rig, steps, api.components, step.componentId, p, installedAfter(steps, index, api.fixtures), open, view);
            const m = dropMessage(r, step, name);
            if (r.kind === 'seated') {
                setPose(SEATED);
                setPhase('connect');
                setChosen([]);
                setFeedback([m]);
                api.log(`Seated ${name(step.componentId)}`);
            } else if (counted) {
                if (r.kind !== 'not-at-point') setMistakes((x) => x + 1);
                setFeedback([m]);
            }
        },
        [rig, steps, api, index, open, step, name, setPose],
    );

    const dragCtl = usePoseDrag(
        () => (phase === 'position' && !demo ? poseRef.current : undefined),
        setPose,
        (p, v) => evaluate(p, true, v),
    );

    const az = api.model.frontAzimuthDeg;
    const stagingFrame = useMemo(() => (unitId ? frameFor(rig, { [unitId]: stagingPose(rig, unitId, az) }) : null), [rig, unitId, az]);
    // The viewport: installed parts seated, the current part where the learner has it.
    const shownPose = demo ? demo.pose : pose;
    const { setAssemblyView, setOverlay } = api;
    useEffect(() => {
        if (done || !unitId || !step) {
            setAssemblyView({ poses: {}, draggable: [], markers: [], onDrag: () => {} });
            setOverlay(null);
            return;
        }
        const show = new Set(installed);
        [step.componentId, ...(step.alsoInstalls ?? [])].forEach((x) => show.add(x));
        const strong = level >= 2 || !!demo;
        setAssemblyView({
            poses: { [unitId]: shownPose },
            draggable: phase === 'position' && !demo ? [unitId] : [],
            markers: phase === 'position' ? attachMarkers(rig, unitId, shownPose, strong) : [],
            onDrag: (_u, ph, d, v) => dragCtl.onDrag(ph, d, v),
            frame: phase === 'position' ? stagingFrame : null,
        });
        setOverlay({ hidden: hiddenForAssembly(api.components, show), highlight: strong && step.mountOn ? [unitId, step.mountOn] : [unitId] });
    }, [done, unitId, step, installed, level, demo, shownPose, phase, rig, dragCtl, stagingFrame, setAssemblyView, setOverlay, api.components]);

    if (steps.length === 0) return <p className="text-[13px]">No assembly steps are recorded for this configuration.</p>;

    const restart = () => {
        setIndex(0);
        setPhase('position');
        setPose(stagingPose(rig, steps[0].componentId, api.model.frontAzimuthDeg));
        setLevel(0);
        setAnswered(false);
        setUsage(NO_HELP);
        setMistakes(0);
        setAssistedSteps(0);
        setFeedback([]);
        setRecord(null);
        setTestState('idle');
    };

    if (done) {
        return (
            <div className="space-y-3">
                <h2 className="text-[15px] font-bold">Assembly complete</h2>
                <p className="text-[12.5px]">The robot in the view is built from your accepted placements and connections.</p>
                {record && (
                    <Message tone={record.assisted ? 'info' : 'good'}>
                        {record.assisted ? 'Assisted completion' : 'Independent completion'}: {steps.length} steps, {steps.length - assistedSteps} without help · {record.mistakes} mistakes · {usageText(record, record.mistakes).split(' · ').slice(1).join(' · ')} · practice score {record.score} / 100
                    </Message>
                )}
                <CompletionTest api={api} state={testState} setState={setTestState} />
                <PBtn onClick={restart}>Start again</PBtn>
            </div>
        );
    }

    const s = step!;
    const comp = api.byId.get(s.componentId);
    const finishStep = () => {
        const r = checkStepConnections(s, chosen);
        setFeedback(r.messages);
        if (!r.ok) {
            setMistakes((x) => x + 1);
            return;
        }
        if (level > 0 || answered) setAssistedSteps((x) => x + 1);
        setPhase('explain');
        api.log(`Installed ${name(s.componentId)}`);
    };
    const next = () => {
        const n = index + 1;
        if (n >= steps.length) {
            const rec = recordActivity(api.model.id, { activity: 'guided', ...usage, mistakes, score: practiceScore(mistakes, usage), detail: `${steps.length - assistedSteps} of ${steps.length} steps without help` });
            setRecord(rec);
            setIndex(n);
            return;
        }
        setIndex(n);
        setPhase('position');
        setPose(stagingPose(rig, steps[n].componentId, api.model.frontAzimuthDeg));
        setLevel(0);
        setAnswered(false);
        setFeedback([]);
        setChosen([]);
    };
    const askHelp = () => {
        setFeedback([helpFeedback(level, s, poseRef.current, name)]);
        setUsage((u) => (level === 0 ? { ...u, hints: u.hints + 1 } : { ...u, extraHelp: u.extraHelp + 1 }));
        setLevel(level + 1);
    };
    const showAnswer = () => {
        setUsage((u) => ({ ...u, answers: u.answers + 1 }));
        setAnswered(true);
        setFeedback([]);
        const from = poseRef.current;
        demoCtl.start(s.componentId, from, () => setFeedback([{ tone: 'info', title: 'Your turn', text: phase === 'position' ? 'The part is back where you left it. Move it to the marked point and turn it as the demonstration showed.' : 'Now tick the connections the demonstration made and check them.' }]));
    };

    return (
        <div className="space-y-3">
            <div>
                <div className="flex items-center gap-2 text-[11px] font-semibold" style={muted}>
                    <span>
                        Step {index + 1} of {steps.length}
                    </span>
                    <span className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--cad-hover)' }}>
                        <span className="block h-full" style={{ width: `${(index / steps.length) * 100}%`, background: CAD_ACCENT }} />
                    </span>
                </div>
                <h2 className="text-[15px] font-bold mt-1">Install: {comp?.name ?? s.componentId}</h2>
                {s.alsoInstalls && s.alsoInstalls.length > 0 && (
                    <p className="text-[12px]" style={muted}>
                        Arrives fitted with: {s.alsoInstalls.map((a) => name(a)).join(', ')}
                    </p>
                )}
                <p className="text-[12.5px] mt-1">{comp?.role}</p>
                <p className="text-[12.5px] mt-1">
                    Attach it to <span className="font-semibold">{name(s.mountOn)}</span>. The attachment point is marked in the view.
                </p>
            </div>
            <ol className="flex gap-1 text-[11px] font-semibold">
                {(['position', 'connect', 'explain'] as Phase[]).map((p, i) => (
                    <li key={p} className="px-1.5 py-0.5 rounded-sm" style={phase === p ? { background: CAD_ACCENT, color: 'white' } : i < ['position', 'connect', 'explain'].indexOf(phase) ? { color: CAD_GOOD } : muted}>
                        {i + 1}. {p === 'position' ? 'Position and orient' : p === 'connect' ? 'Connect' : 'Why'}
                    </li>
                ))}
            </ol>
            {demo && <DemoPanel demo={demo} step={s} name={name} />}
            {phase === 'position' && (
                <div className="space-y-2">
                    <SectionTitle>Move it to its attachment point</SectionTitle>
                    <p className="text-[12px]">
                        Now {describeRotationOf(pose)}. Drop it on the marked point the right way round; it seats when position and orientation are both right.
                    </p>
                    <PoseControls
                        pose={pose}
                        step={0.02 * rig.span}
                        disabled={!!demo}
                        onChange={(p) => {
                            setPose(p);
                            evaluate(p, false, dragCtl.lastView());
                        }}
                    />
                    <PBtn primary disabled={!!demo} onClick={() => evaluate(poseRef.current, true, dragCtl.lastView())}>
                        Check placement
                    </PBtn>
                </div>
            )}
            {phase === 'connect' && (
                <div className="space-y-1.5">
                    <SectionTitle>Make the connections this part needs</SectionTitle>
                    <ConnectionPicker step={s} chosen={chosen} setChosen={setChosen} onCheck={finishStep} disabled={!!demo} />
                </div>
            )}
            {phase === 'explain' && (
                <div className="space-y-2">
                    <SectionTitle>Why it is done this way</SectionTitle>
                    <p className="text-[13.5px]">{s.explanation}</p>
                    <PBtn primary onClick={next}>
                        {index + 1 < steps.length ? 'Next step' : 'Finish assembly'}
                    </PBtn>
                </div>
            )}
            <FeedbackList items={feedback} />
            {phase !== 'explain' && <HelpBar level={level} onHelp={askHelp} onAnswer={showAnswer} answerDisabled={!!demo} usageText={usageText(usage, mistakes)} />}
        </div>
    );
}

/* ---------------- Independent ---------------- */

function Independent({ api, rig }: { api: WsApi; rig: AssemblyRig }) {
    const { steps } = api;
    const { name, stepOf } = useAssemblyBasics(api);
    const allUnits = useMemo(() => steps.map((s) => s.componentId), [steps]);
    const az = api.model.frontAzimuthDeg;
    const trayFrame = useMemo(() => frameFor(rig, trayPoses(rig, allUnits, az)), [rig, allUnits, az]);
    const [installed, setInstalled] = useState<string[]>([]);
    const [poses, setPosesState] = useState<Record<string, UnitPose>>(() => trayPoses(rig, allUnits, api.model.frontAzimuthDeg));
    const posesRef = useRef(poses);
    const setPoses = useCallback((p: Record<string, UnitPose>) => {
        posesRef.current = p;
        setPosesState(p);
    }, []);
    const [held, setHeld] = useState<string | null>(null);
    const heldRef = useRef(held);
    useEffect(() => {
        heldRef.current = held;
    }, [held]);
    const [pending, setPending] = useState<string | null>(null);
    const [levels, setLevels] = useState<Record<string, number>>({});
    const [usage, setUsage] = useState<HelpUsage>(NO_HELP);
    const [mistakes, setMistakes] = useState(0);
    const [feedback, setFeedback] = useState<Feedback[]>([]);
    const [chosen, setChosen] = useState<string[]>([]);
    const [record, setRecord] = useState<ActivityRecord | null>(null);
    const [testState, setTestState] = useState<'idle' | 'running' | 'passed'>('idle');
    const demoCtl = useDemo((u) => steps.find((s) => s.componentId === u)?.connections.length ?? 0);
    const { demo } = demoCtl;

    const installedSet = useMemo(() => {
        const s = new Set(api.fixtures);
        for (const id of installed) [id, ...(stepOf(id).alsoInstalls ?? [])].forEach((x) => s.add(x));
        return s;
    }, [installed, api.fixtures, stepOf]);
    const loose = useMemo(() => allUnits.filter((u) => !installed.includes(u) && u !== pending), [allUnits, installed, pending]);
    const complete = installed.length === allUnits.length;

    const evaluate = useCallback(
        (unitId: string, p: UnitPose, counted: boolean, view?: Vec3) => {
            const step = stepOf(unitId);
            const r = checkDrop(rig, steps, api.components, unitId, p, installedSet, loose, view);
            const m = dropMessage(r, step, name);
            if (r.kind === 'seated') {
                setPoses({ ...posesRef.current, [unitId]: SEATED });
                setPending(unitId);
                setChosen([]);
                setFeedback([m]);
            } else if (counted) {
                if (r.kind !== 'not-at-point') setMistakes((x) => x + 1);
                setFeedback([m]);
            }
        },
        [rig, steps, api.components, installedSet, loose, name, stepOf, setPoses],
    );

    const dragCtl = usePoseDrag(
        () => (heldRef.current && !demo ? posesRef.current[heldRef.current] : undefined),
        (p) => heldRef.current && setPoses({ ...posesRef.current, [heldRef.current]: p }),
        (p, v) => heldRef.current && evaluate(heldRef.current, p, true, v),
    );

    const { setAssemblyView, setOverlay } = api;
    useEffect(() => {
        const shown: Record<string, UnitPose> = {};
        for (const u of allUnits) if (!installed.includes(u)) shown[u] = posesRef.current[u] ?? poses[u];
        if (demo) shown[demo.unitId] = demo.pose;
        const lvl = held ? (levels[held] ?? 0) : 0;
        setAssemblyView({
            poses: complete ? {} : shown,
            draggable: complete || pending || demo ? [] : loose,
            markers: held && !complete && (lvl >= 2 || demo) ? attachMarkers(rig, held, shown[held] ?? SEATED, true) : [],
            onDrag: (u, ph, d, v) => {
                if (ph === 'start') {
                    heldRef.current = u;
                    setHeld(u);
                }
                dragCtl.onDrag(ph, d, v);
            },
            frame: complete ? null : trayFrame,
        });
        const step = held ? stepOf(held) : null;
        setOverlay({ hidden: [], highlight: held && !complete ? (lvl >= 2 && step?.mountOn ? [held, step.mountOn] : [held]) : pending ? [pending] : [] });
    }, [poses, installed, demo, held, levels, complete, pending, loose, allUnits, rig, dragCtl, trayFrame, stepOf, setAssemblyView, setOverlay]);

    const restart = () => {
        setInstalled([]);
        setPoses(trayPoses(rig, allUnits, api.model.frontAzimuthDeg));
        setHeld(null);
        setPending(null);
        setLevels({});
        setUsage(NO_HELP);
        setMistakes(0);
        setFeedback([]);
        setRecord(null);
        setTestState('idle');
    };

    if (complete) {
        return (
            <div className="space-y-3">
                <h2 className="text-[15px] font-bold">Independent assembly complete</h2>
                <p className="text-[12.5px]">Every component is seated, oriented and connected. The robot in the view is built from your placements.</p>
                {record && (
                    <Message tone={record.assisted ? 'info' : 'good'}>
                        {record.assisted ? 'Assisted completion' : 'Independent completion'}: {usageText(record, record.mistakes)} · practice score {record.score} / 100
                    </Message>
                )}
                <CompletionTest api={api} state={testState} setState={setTestState} />
                <PBtn onClick={restart}>Start again</PBtn>
            </div>
        );
    }

    const pendingStep = pending ? stepOf(pending) : null;
    const heldStep = held && !installed.includes(held) ? stepOf(held) : null;
    const lvl = held ? (levels[held] ?? 0) : 0;
    const connect = () => {
        if (!pendingStep) return;
        const r = checkStepConnections(pendingStep, chosen);
        setFeedback(r.messages);
        if (!r.ok) {
            setMistakes((x) => x + 1);
            return;
        }
        const now = [...installed, pendingStep.componentId];
        setInstalled(now);
        setPending(null);
        setHeld(null);
        setFeedback([...r.messages, { tone: 'info', title: 'Why', text: pendingStep.explanation }]);
        api.log(`Installed ${name(pendingStep.componentId)}`);
        if (now.length === allUnits.length) setRecord(recordActivity(api.model.id, { activity: 'independent', ...usage, mistakes, score: practiceScore(mistakes, usage), detail: `${allUnits.length} components` }));
    };
    const checkAssembly = () => {
        const missing = missingUnits(steps, installedSet);
        setFeedback([{ tone: 'bad', title: 'Missing required component', text: `${missing.length} still to install, for example ${missing.slice(0, 4).map((m) => name(m.componentId)).join(', ')}.` }]);
    };
    const askHelp = () => {
        if (!heldStep || !held) {
            const n = nextPossible(steps, installedSet);
            setUsage((u) => ({ ...u, hints: u.hints + 1 }));
            setFeedback([{ tone: 'info', title: 'Hint', text: n ? `${name(n.componentId)} can go on now: ${n.hint}` : 'Everything that can go on is installed.' }]);
            return;
        }
        setFeedback([helpFeedback(lvl, heldStep, posesRef.current[held] ?? SEATED, name)]);
        setUsage((u) => (lvl === 0 ? { ...u, hints: u.hints + 1 } : { ...u, extraHelp: u.extraHelp + 1 }));
        setLevels({ ...levels, [held]: lvl + 1 });
    };
    const showAnswer = () => {
        if (!held || !heldStep) return;
        setUsage((u) => ({ ...u, answers: u.answers + 1 }));
        setFeedback([]);
        demoCtl.start(held, posesRef.current[held] ?? SEATED, () => setFeedback([{ tone: 'info', title: 'Your turn', text: 'The part is back where you left it. Place it as the demonstration showed.' }]));
    };

    return (
        <div className="space-y-3">
            <p className="text-[12.5px]">Every component starts on the tray beside the robot. Build the robot in any order that works: drag a part to its attachment point, turn it the right way, then make its connections.</p>
            <div className="text-[11.5px]" style={muted}>
                {installed.length} of {allUnits.length} installed
            </div>
            {demo && heldStep && <DemoPanel demo={demo} step={heldStep} name={name} />}
            {pendingStep ? (
                <div className="space-y-2 rounded-sm p-2" style={{ border: '1px solid var(--cad-line)' }}>
                    <h3 className="text-[14px] font-bold">Connect: {name(pendingStep.componentId)}</h3>
                    <ConnectionPicker step={pendingStep} chosen={chosen} setChosen={setChosen} onCheck={connect} />
                    <PBtn
                        onClick={() => {
                            setPoses({ ...posesRef.current, [pendingStep.componentId]: trayPoses(rig, [pendingStep.componentId], api.model.frontAzimuthDeg)[pendingStep.componentId] });
                            setPending(null);
                            setFeedback([]);
                        }}
                    >
                        Take it off again
                    </PBtn>
                </div>
            ) : heldStep && held ? (
                <div className="space-y-2 rounded-sm p-2" style={{ border: '1px solid var(--cad-line)' }}>
                    <h3 className="text-[14px] font-bold">Holding: {name(held)}</h3>
                    <p className="text-[12px]">{api.byId.get(held)?.role}</p>
                    <p className="text-[12px]" style={muted}>
                        Now {describeRotationOf(poses[held] ?? SEATED)}.
                    </p>
                    <PoseControls
                        pose={poses[held] ?? SEATED}
                        step={0.02 * rig.span}
                        disabled={!!demo}
                        onChange={(p) => {
                            setPoses({ ...posesRef.current, [held]: p });
                            evaluate(held, p, false, dragCtl.lastView());
                        }}
                    />
                    <div className="flex flex-wrap gap-1.5">
                        <PBtn primary disabled={!!demo} onClick={() => evaluate(held, posesRef.current[held], true, dragCtl.lastView())}>
                            Check placement
                        </PBtn>
                        <PBtn onClick={() => setHeld(null)}>Put it down</PBtn>
                    </div>
                </div>
            ) : (
                <div>
                    <SectionTitle>Parts on the tray</SectionTitle>
                    <p className="text-[11.5px] mb-1" style={muted}>
                        Drag a part in the view, or pick it here to turn and move it with the buttons.
                    </p>
                    <ul className="flex flex-wrap gap-1">
                        {[...loose]
                            .sort((a, b) => name(a).localeCompare(name(b)))
                            .map((u) => (
                                <li key={u}>
                                    <PBtn onClick={() => setHeld(u)}>{name(u)}</PBtn>
                                </li>
                            ))}
                    </ul>
                </div>
            )}
            <FeedbackList items={feedback} />
            <HelpBar level={lvl} onHelp={askHelp} onAnswer={showAnswer} answerDisabled={!held || !!demo || !!pending} usageText={usageText(usage, mistakes)} />
            <PBtn onClick={checkAssembly}>Check the assembly</PBtn>
        </div>
    );
}

/* ---------------- Completion test ---------------- */

function CompletionTest({ api, state, setState }: { api: WsApi; state: 'idle' | 'running' | 'passed'; setState: (s: 'idle' | 'running' | 'passed') => void }) {
    return (
        <div className="rounded-sm p-2 space-y-2" style={{ border: '1px solid var(--cad-line)' }}>
            <SectionTitle>Completion test</SectionTitle>
            <p className="text-[12.5px]">Runs every joint towards both limits and cycles the tool on the assembled robot.</p>
            {state === 'passed' ? (
                <Message tone="good">Completion test passed: every joint moved through its range and returned home (Practice simulation).</Message>
            ) : (
                <PBtn
                    primary
                    disabled={state === 'running'}
                    onClick={() => {
                        api.setOverlay(null);
                        setState('running');
                        api.play(jointTestSequence(api.model), () => {
                            setState('passed');
                            api.log('Completion test passed');
                        });
                    }}
                >
                    {state === 'running' ? 'Testing' : 'Run the completion test'}
                </PBtn>
            )}
        </div>
    );
}

/* ---------------- Robot test (operate) ---------------- */

export function TestPanel({ api }: { api: WsApi }) {
    const { model } = api;
    const warnings = model.joints.filter((j) => limitStatus(j, api.joints[j.id] ?? j.home).nearLimit);
    return (
        <div className="space-y-4">
            <section>
                <SectionTitle>Joints</SectionTitle>
                <ul className="space-y-2">
                    {model.joints.map((j) => {
                        const v = api.joints[j.id] ?? j.home;
                        const st = limitStatus(j, v);
                        return (
                            <li key={j.id}>
                                <div className="flex items-center justify-between text-[12.5px]">
                                    <span className="font-semibold">{j.name}</span>
                                    <span style={{ color: st.atLimit ? CAD_ACCENT : st.nearLimit ? CAD_WARN : undefined }}>{formatJoint(j, v)}</span>
                                </div>
                                <input aria-label={`${j.name} position`} type="range" className="w-full" style={{ accentColor: CAD_ACCENT }} min={j.min} max={j.max} step={j.type === 'prismatic' ? 5 : 1} value={v} onChange={(e) => api.setJoint(j.id, Number(e.target.value))} />
                                <div className="flex justify-between text-[10.5px]" style={muted}>
                                    <span>{formatJoint(j, j.min)}</span>
                                    <span>{formatJoint(j, j.max)}</span>
                                </div>
                            </li>
                        );
                    })}
                </ul>
                {warnings.length > 0 && <Message tone="bad">Near a limit: {warnings.map((j) => j.name).join(', ')}. The controller slows and stops a joint at its software limit.</Message>}
                <div className="flex flex-wrap gap-2 mt-2">
                    <PBtn onClick={api.goHome}>Home position</PBtn>
                    {model.toolAction && (
                        <PBtn pressed={api.tool > 0.5} onClick={() => api.setTool(api.tool > 0.5 ? 0 : 1)}>
                            {api.tool > 0.5 ? model.toolAction.off : model.toolAction.on}
                        </PBtn>
                    )}
                </div>
            </section>
            <section>
                <SectionTitle>Sequences</SectionTitle>
                <ul className="space-y-2">
                    {[...model.sequences, jointTestSequence(model)].map((s) => (
                        <li key={s.id} className="text-[12.5px]">
                            <div className="flex items-start gap-2">
                                <div className="flex-1">
                                    <div className="font-semibold">{s.name}</div>
                                    <div style={muted}>{s.description}</div>
                                </div>
                                {api.playing?.id === s.id ? <PBtn onClick={api.stop}>Stop</PBtn> : <PBtn onClick={() => api.play(s, () => api.log(`${s.name} finished`))}>Run</PBtn>}
                            </div>
                        </li>
                    ))}
                </ul>
            </section>
            <section>
                <SectionTitle>Practice simulation</SectionTitle>
                <p className="text-[12px]" style={muted}>
                    Moves take {model.sim.moveSeconds} s each. Rated payload {model.sim.payloadKg} kg. {model.sim.speedNote} Motion here is kinematic: it shows the geometry and limits, not forces.
                </p>
            </section>
        </div>
    );
}
