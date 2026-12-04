'use client';

/**
 * Shared pieces of the 3D assembly activities (Operate & Assemble, Reverse Engineering): the Show
 * Answer demonstration, move and rotate controls, the connection picker, feedback, markers and the
 * practice progress summary.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import type { Overlay, Vec3 } from '../../../product-teardowns/module/scene';
import { connectionOptions } from '../../logic/assembly';
import { CONNECTION_GROUPS } from '../../logic/assemblyEngine';
import { SEATED, quarterTurn, unitCentreAt, type AssemblyRig, type UnitPose } from '../../logic/assemblyRig';
import { ACTIVITY_LABEL, loadProgress, subscribeProgress, summariseProgress, type ActivityRecord } from '../../logic/progress';
import type { AssemblyStep } from '../../types';
import { CAD_ACCENT, CAD_GOOD, Message, PBtn, SectionTitle, muted } from '../cad';

export interface Feedback {
    tone: 'good' | 'bad' | 'info';
    title: string;
    text: string;
}

export function FeedbackList({ items }: { items: Feedback[] }) {
    if (!items.length) return null;
    return (
        <div className="space-y-1.5" aria-live="polite">
            {items.map((f, i) => (
                <Message key={`${f.title}-${i}`} tone={f.tone}>
                    <span className="font-bold">{f.title}.</span> {f.text}
                </Message>
            ))}
        </div>
    );
}

/* ---------------- Show Answer demonstration ---------------- */

const IN_MS = 1400;
const HOLD_MS = 3600;
const OUT_MS = 1300;
const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

export function lerpPose(a: UnitPose, b: UnitPose, k: number): UnitPose {
    const q = new THREE.Quaternion(...a.q).slerp(new THREE.Quaternion(...b.q), k);
    return { t: [a.t[0] + (b.t[0] - a.t[0]) * k, a.t[1] + (b.t[1] - a.t[1]) * k, a.t[2] + (b.t[2] - a.t[2]) * k], q: [q.x, q.y, q.z, q.w] };
}

export interface DemoState {
    unitId: string;
    /** Pose shown now. */
    pose: UnitPose;
    stage: 'moving' | 'connecting' | 'returning';
    /** Connections revealed so far during the hold. */
    revealed: number;
}

/**
 * Show Answer: moves the part from where the learner left it to its seat, holds it there while the
 * connections are shown one by one, then returns it to where it was and hands control back.
 */
export function useDemo(connectionsOf: (unitId: string) => number) {
    const countRef = useRef(connectionsOf);
    useEffect(() => {
        countRef.current = connectionsOf;
    });
    const [run, setRun] = useState<{ unitId: string; from: UnitPose; t0: number; n: number; onEnd?: () => void } | null>(null);
    const [now, setNow] = useState(0);
    useEffect(() => {
        if (!run) return;
        let raf = 0;
        const tick = () => {
            const t = performance.now();
            if (t - run.t0 > IN_MS + HOLD_MS + OUT_MS) {
                setRun(null);
                run.onEnd?.();
                return;
            }
            setNow(t);
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [run]);
    const start = useCallback((unitId: string, from: UnitPose, onEnd?: () => void) => setRun({ unitId, from, t0: performance.now(), n: countRef.current(unitId), onEnd }), []);
    // One object per animation frame: re-renders between frames must not look like a change.
    const demo = useMemo<DemoState | null>(() => {
        if (!run) return null;
        const e = Math.max(0, now - run.t0);
        const n = run.n;
        if (e < IN_MS) return { unitId: run.unitId, pose: lerpPose(run.from, SEATED, ease(e / IN_MS)), stage: 'moving', revealed: 0 };
        if (e < IN_MS + HOLD_MS) return { unitId: run.unitId, pose: SEATED, stage: 'connecting', revealed: Math.min(n, 1 + Math.floor(((e - IN_MS) / HOLD_MS) * (n + 1))) };
        return { unitId: run.unitId, pose: lerpPose(SEATED, run.from, ease((e - IN_MS - HOLD_MS) / OUT_MS)), stage: 'returning', revealed: n };
    }, [run, now]);
    return { demo, start, playing: !!run };
}

export function DemoPanel({ demo, step, name }: { demo: DemoState; step: AssemblyStep; name: (id: string | null) => string }) {
    return (
        <div className="rounded-sm p-2 space-y-1.5" style={{ border: `1px solid ${CAD_ACCENT}` }} role="status">
            <SectionTitle>Show Answer: demonstration</SectionTitle>
            <p className="text-[12.5px]">
                <span className="font-semibold">{name(step.componentId)}</span> goes on {name(step.mountOn)} at {step.mountPoint}, {step.orientation.correct.toLowerCase()}.
            </p>
            <ul className="text-[12px] space-y-0.5">
                {step.connections.map((c, i) => (
                    <li key={c.id} style={i < demo.revealed ? undefined : { opacity: 0.25 }}>
                        <span className="text-[10.5px] font-bold uppercase mr-1" style={muted}>
                            {c.kind}
                        </span>
                        {c.label}
                    </li>
                ))}
            </ul>
            <p className="text-[12px]" style={muted}>
                Why: {step.explanation}
            </p>
            <p className="text-[11.5px] font-semibold">{demo.stage === 'returning' ? 'Returning the part to you: now place it yourself.' : demo.stage === 'moving' ? 'Moving the part to its attachment point.' : 'Making the connections.'}</p>
        </div>
    );
}

/* ---------------- Move and rotate ---------------- */

/**
 * A stable drag handler: the latest getters and callbacks are read at call time. It remembers the
 * last viewing direction, so the buttons judge a placement the way the last drag did.
 */
export function usePoseDrag(getPose: () => UnitPose | undefined, setPose: (p: UnitPose) => void, onDrop: (p: UnitPose, view: Vec3 | undefined) => void) {
    const start = useRef<Vec3>([0, 0, 0]);
    const viewRef = useRef<Vec3 | undefined>(undefined);
    const fns = useRef({ getPose, setPose, onDrop });
    useEffect(() => {
        fns.current = { getPose, setPose, onDrop };
    });
    const onDrag = useCallback((phase: 'start' | 'move' | 'end', d: Vec3, view?: Vec3) => {
        const { getPose: get, setPose: set, onDrop: drop } = fns.current;
        if (view) viewRef.current = view;
        const p = get();
        if (!p) return;
        if (phase === 'start') {
            start.current = p.t;
            return;
        }
        const next: UnitPose = { t: [start.current[0] + d[0], start.current[1] + d[1], start.current[2] + d[2]], q: p.q };
        set(next);
        if (phase === 'end') drop(next, viewRef.current);
    }, []);
    const lastView = useCallback(() => viewRef.current, []);
    return useMemo(() => ({ onDrag, lastView }), [onDrag, lastView]);
}

export function PoseControls({ pose, onChange, step, disabled }: { pose: UnitPose; onChange: (p: UnitPose) => void; step: number; disabled?: boolean }) {
    const turn = (axis: 'x' | 'y' | 'z', dir: 1 | -1) => onChange({ ...pose, q: quarterTurn(pose.q, axis, dir) });
    const move = (i: 0 | 1 | 2, dir: 1 | -1) => {
        const t: Vec3 = [...pose.t];
        t[i] += dir * step;
        onChange({ ...pose, t });
    };
    const AX = [
        ['x', 'X'],
        ['y', 'Y'],
        ['z', 'Z'],
    ] as const;
    return (
        <div className="space-y-1.5">
            <p className="text-[11.5px]" style={muted}>
                Drag the part in the 3D view to move it. Rotate it a quarter turn at a time here; the arrows move it in small steps.
            </p>
            <div className="grid grid-cols-[auto_1fr_1fr] gap-1 items-center text-[11.5px]">
                {AX.map(([a, L], i) => (
                    <div key={a} className="contents">
                        <span className="font-semibold w-14" style={muted}>
                            Axis {L}
                        </span>
                        <span className="flex gap-1">
                            <PBtn disabled={disabled} onClick={() => turn(a, 1)} title={`Rotate 90 degrees about ${L}`}>
                                Turn +90
                            </PBtn>
                            <PBtn disabled={disabled} onClick={() => turn(a, -1)} title={`Rotate -90 degrees about ${L}`}>
                                -90
                            </PBtn>
                        </span>
                        <span className="flex gap-1">
                            <PBtn disabled={disabled} onClick={() => move(i as 0 | 1 | 2, -1)} title={`Move along -${L}`}>
                                Move -
                            </PBtn>
                            <PBtn disabled={disabled} onClick={() => move(i as 0 | 1 | 2, 1)} title={`Move along +${L}`}>
                                +
                            </PBtn>
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}

/* ---------------- Connections ---------------- */

export function ConnectionPicker({ step, chosen, setChosen, onCheck, label = 'Check connections', disabled }: { step: AssemblyStep; chosen: string[]; setChosen: (c: string[]) => void; onCheck?: () => void; label?: string; disabled?: boolean }) {
    const opts = connectionOptions(step);
    return (
        <div className="space-y-2">
            {CONNECTION_GROUPS.map((g) => {
                const list = opts.filter((c) => g.kinds.includes(c.kind));
                if (!list.length) return null;
                return (
                    <fieldset key={g.title} className="space-y-1">
                        <legend className="text-[10.5px] font-bold uppercase tracking-[0.06em]" style={muted}>
                            {g.title}
                        </legend>
                        {list.map((c) => (
                            <label key={c.id} className="flex items-start gap-2 text-[12.5px] cursor-pointer">
                                <input type="checkbox" className="mt-0.5" disabled={disabled} style={{ accentColor: CAD_ACCENT }} checked={chosen.includes(c.id)} onChange={() => setChosen(chosen.includes(c.id) ? chosen.filter((y) => y !== c.id) : [...chosen, c.id])} />
                                <span>{c.label}</span>
                            </label>
                        ))}
                    </fieldset>
                );
            })}
            {onCheck && (
                <PBtn primary disabled={disabled} onClick={onCheck}>
                    {label}
                </PBtn>
            )}
        </div>
    );
}

/* ---------------- Markers ---------------- */

/** The attachment point of a unit, and a guide line from where the part is now. */
export function attachMarkers(rig: AssemblyRig, unitId: string, pose: UnitPose | null, strong: boolean): Overlay[] {
    const u = rig.units.get(unitId);
    if (!u) return [];
    const out: Overlay[] = [{ kind: 'points', id: `ap-${unitId}`, points: [u.centre], tone: 'accent', size: (strong ? 0.05 : 0.03) * rig.span }];
    if (strong && pose) out.push({ kind: 'lines', id: `guide-${unitId}`, segments: [[unitCentreAt(u, pose), u.centre]], tone: 'warn' });
    return out;
}

/* ---------------- Help ladder ---------------- */

export const HELP_LABELS = ['Hint', 'Show where it goes', 'Explain orientation and connections'];

export function HelpBar({ level, onHelp, onAnswer, answerDisabled, help, usageText }: { level: number; onHelp: () => void; onAnswer: () => void; answerDisabled?: boolean; help?: boolean; usageText: string }) {
    return (
        <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
                <PBtn disabled={help === false || level >= HELP_LABELS.length} onClick={onHelp} title="Each request gives a little more help">
                    {level < HELP_LABELS.length ? HELP_LABELS[level] : 'All help shown'}
                </PBtn>
                <PBtn disabled={answerDisabled || level < HELP_LABELS.length} onClick={onAnswer} title={level < HELP_LABELS.length ? 'Available after the three help steps' : 'Play a demonstration, then do it yourself'}>
                    Show Answer
                </PBtn>
            </div>
            <p className="text-[11px]" style={muted}>
                {usageText}
            </p>
        </div>
    );
}

/* ---------------- Progress ---------------- */

const NO_RECORDS: ActivityRecord[] = [];

export function useProgress(robotId: string): ActivityRecord[] {
    return useSyncExternalStore(
        subscribeProgress,
        () => loadProgress(robotId),
        () => NO_RECORDS,
    );
}

export function ProgressSummary({ robotId, activities }: { robotId: string; activities: (keyof typeof ACTIVITY_LABEL)[] }) {
    const list = useProgress(robotId);
    const rows = summariseProgress(list).filter((r) => activities.includes(r.activity));
    return (
        <details className="rounded-sm px-2 py-1" style={{ border: '1px solid var(--cad-line)' }}>
            <summary className="text-[11.5px] font-semibold cursor-pointer">Your progress on this robot</summary>
            <ul className="text-[11.5px] mt-1 space-y-0.5">
                {rows.map((r) => (
                    <li key={r.activity} className="flex justify-between gap-2">
                        <span>{ACTIVITY_LABEL[r.activity]}</span>
                        <span style={r.independent ? { color: CAD_GOOD } : muted}>
                            {r.independent} independent · {r.assisted} assisted{r.best ? ` · best ${r.best.score}` : ''}
                        </span>
                    </li>
                ))}
            </ul>
            <p className="text-[10.5px] mt-1" style={muted}>
                A completion is assisted when a hint, extra help or Show Answer was used. Saved in this browser only.
            </p>
        </details>
    );
}
