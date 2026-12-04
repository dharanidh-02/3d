'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { EvidenceChip, EvidenceLegend, PracticeSimulationChip } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { LoadingState } from '../../ui/states';
import { CONCEPT_NOTES } from '../content';
import { IK_LIMITATIONS, SINGULARITY_LIMITATIONS, analyseSingularity, forwardKinematics, jacobian, sampleWorkspace, type SingularityLevel } from '../engine/kinematics';
import { toDeg, toRad, type Vec3 } from '../engine/math';
import { GENERIC_SIX_AXIS, POSE_PRESETS } from '../engine/robot';
import { SPEED_MAX, SPEED_MIN, STATUS_LABEL, createSimulation, simulationReducer } from '../engine/simulation';
import { ServoPanel } from './ServoPanel';

const RobotViewport = dynamic(() => import('./RobotViewport'), { ssr: false, loading: () => <LoadingState label="Loading the 3D view" /> });

const model = GENERIC_SIX_AXIS;
const GLOSSARY = DASHBOARD_MODULES.find((m) => m.id === 'glossary' && m.implementation === 'built' && m.href) ?? null;
const termName = (id: string) => GLOSSARY_TERMS.find((t) => t.id === id)?.term ?? null;

const LEVEL_LABEL: Record<SingularityLevel, string> = { clear: 'Clear', near: 'Near a singularity', singular: 'Singular' };
const LEVEL_TONE: Record<SingularityLevel, string> = { clear: 'bg-good-soft text-good', near: 'bg-warn-soft text-warn', singular: 'bg-bad-soft text-bad' };

const metres = (v: number) => `${v.toFixed(3)} m`;
const degrees = (rad: number) => `${toDeg(rad).toFixed(1)}°`;

function Panel({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
    return (
        <section className="card p-4 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-extrabold text-[16px] flex-1 min-w-0">{title}</h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex justify-between gap-3 text-[14px]">
            <span className="text-muted">{label}</span>
            <span className="font-semibold tabular-nums text-right">{value}</span>
        </div>
    );
}

function Concepts({ tab, open }: { tab: 'kinematics' | 'servo'; open: boolean }) {
    return (
        <details className="card p-4" open={open}>
            <summary className="font-extrabold text-[16px] cursor-pointer">Concepts for this lab</summary>
            <div className="grid gap-3 md:grid-cols-2 mt-3">
                {CONCEPT_NOTES.filter((n) => n.tab === tab).map((n) => {
                    const terms = n.glossaryTermIds.map(termName).filter((t): t is string => !!t);
                    return (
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
                            {terms.length > 0 && <p className="text-muted text-[13px]">Glossary: {terms.join(', ')}</p>}
                        </div>
                    );
                })}
            </div>
            {GLOSSARY?.href && (
                <Link href={GLOSSARY.href} className="btn btn-sm mt-3">
                    <Glyph e={GLOSSARY.icon} size={16} /> Open the Glossary
                </Link>
            )}
        </details>
    );
}

/** System Simulation Lab (Timeline Task 9): robot kinematics, workspace, singularities and the servo loop. */
export function SystemSimulationLab() {
    const [tab, setTab] = useState<'kinematics' | 'servo'>('kinematics');
    const [sim, dispatch] = useReducer(simulationReducer, undefined, () => createSimulation(model));
    const [cameraKey, setCameraKey] = useState(0);
    const [workspaceChoice, setWorkspaceChoice] = useState<boolean | null>(null);
    const [targetText, setTargetText] = useState<[string, string, string]>(['0.400', '0.300', '0.600']);
    const { mode, setTopic } = useModuleShell();

    // Explore mode opens with the workspace shown; the learner's own choice then takes over.
    const showWorkspace = workspaceChoice ?? mode === 'explore';

    const fk = useMemo(() => forwardKinematics(model, sim.joints), [sim.joints]);
    const singularity = useMemo(() => analyseSingularity(model, sim.joints), [sim.joints]);
    const J = useMemo(() => jacobian(model, sim.joints), [sim.joints]);
    const workspace = useMemo(() => sampleWorkspace(model), []);
    const warningJoints = useMemo(() => [...new Set(singularity.conditions.filter((c) => c.level !== 'clear').flatMap((c) => c.jointIds))], [singularity]);

    // Motion: one engine tick per animation frame while the simulation is playing.
    useEffect(() => {
        if (sim.status !== 'playing') return;
        let frame = 0;
        let last = performance.now();
        const loop = (now: number) => {
            dispatch({ type: 'tick', seconds: (now - last) / 1000 });
            last = now;
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frame);
    }, [sim.status]);

    const topic = tab === 'servo' ? 'PID control' : singularity.level !== 'clear' ? 'Singularity' : 'Forward kinematics';
    useEffect(() => {
        setTopic(topic);
        return () => setTopic(null);
    }, [topic, setTopic]);

    const parsedTarget = targetText.map((t) => Number(t)) as Vec3;
    const targetValid = targetText.every((t) => t.trim() !== '') && parsedTarget.every(Number.isFinite);
    const applyTarget = (action: 'check-target' | 'move-to-target') => {
        if (!targetValid) return;
        dispatch({ type: 'set-target', target: parsedTarget });
        dispatch({ type: action });
    };

    return (
        <div className="space-y-5">
            <header className="space-y-2">
                <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                        <h1 className="text-[28px] font-extrabold leading-tight">System Simulation Lab</h1>
                        <p className="text-[15px] max-w-3xl mt-1">Move a six-axis robot joint by joint, see where the tool ends up, test what it can reach and find the poses where it loses freedom of motion. A second tab simulates the servo loop behind each joint.</p>
                    </div>
                    <button
                        type="button"
                        className="btn"
                        onClick={() => {
                            dispatch({ type: 'reset' });
                            setCameraKey((k) => k + 1);
                            setWorkspaceChoice(null);
                        }}
                    >
                        Reset simulation
                    </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="chip bg-accent-soft text-accent">Simulation: {tab === 'kinematics' ? 'Robot kinematics' : 'Servo loop'}</span>
                    <span className="chip bg-sunk text-muted">Model: {model.name}</span>
                    <PracticeSimulationChip />
                </div>
                <p className="text-muted text-[13px]">The robot is a generic teaching model, not a real product. Its dimensions, joint limits and speeds are Practice simulation values.</p>
            </header>

            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Simulation">
                <button type="button" role="tab" aria-selected={tab === 'kinematics'} className={`btn ${tab === 'kinematics' ? 'btn-primary' : ''}`} onClick={() => setTab('kinematics')}>
                    Robot kinematics
                </button>
                <button type="button" role="tab" aria-selected={tab === 'servo'} className={`btn ${tab === 'servo' ? 'btn-primary' : ''}`} onClick={() => setTab('servo')}>
                    Servo loop
                </button>
            </div>

            {tab === 'servo' ? (
                <>
                    <Concepts tab="servo" open={mode === 'learn'} />
                    <ServoPanel />
                </>
            ) : (
                <>
                    <Concepts tab="kinematics" open={mode === 'learn'} />
                    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
                        <div className="space-y-4 min-w-0">
                            <Panel title="Robot" aside={<span className={`chip ${LEVEL_TONE[singularity.level]}`}>{LEVEL_LABEL[singularity.level]}</span>}>
                                <RobotViewport frames={fk.frames} warningJointIds={warningJoints} target={sim.target} targetReachable={sim.reach ? sim.reach.reachable : null} workspace={showWorkspace ? workspace.points : null} cameraResetKey={cameraKey} />
                                <p className="text-muted text-[13px]">Drag to rotate, scroll or pinch to zoom, right-drag or two-finger drag to pan. Joints shown in the warning colour are involved in a singularity. Tool axes: red X, green Y, blue Z.</p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => dispatch({ type: 'play' })} disabled={!sim.motionTarget || sim.status === 'playing'}>
                                        Play
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'pause' })} disabled={sim.status !== 'playing'}>
                                        Pause
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'reset' })}>
                                        Reset pose
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => setCameraKey((k) => k + 1)}>
                                        Reset camera
                                    </button>
                                    <button type="button" className="btn btn-sm" aria-pressed={showWorkspace} onClick={() => setWorkspaceChoice(!showWorkspace)}>
                                        {showWorkspace ? 'Hide workspace' : 'Show workspace'}
                                    </button>
                                    <span className="chip bg-sunk text-muted" role="status" aria-live="polite">
                                        Status: {STATUS_LABEL[sim.status]}
                                    </span>
                                </div>
                                <div>
                                    <label htmlFor="sim-speed" className="flex justify-between gap-2 text-[14px]">
                                        <span className="font-semibold">Motion speed</span>
                                        <span className="tabular-nums">
                                            {sim.speed.toFixed(2)} × ({toDeg(model.nominalJointSpeed * sim.speed).toFixed(0)}°/s per joint)
                                        </span>
                                    </label>
                                    <input id="sim-speed" type="range" min={SPEED_MIN} max={SPEED_MAX} step={0.25} value={sim.speed} onChange={(e) => dispatch({ type: 'set-speed', speed: Number(e.target.value) })} className="w-full" />
                                </div>
                            </Panel>

                            <Panel title="Tool position and orientation (forward kinematics)">
                                <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2" role="status" aria-live="polite">
                                    <Row label="X" value={metres(fk.position[0])} />
                                    <Row label="Roll" value={degrees(fk.orientation.roll)} />
                                    <Row label="Y" value={metres(fk.position[1])} />
                                    <Row label="Pitch" value={degrees(fk.orientation.pitch)} />
                                    <Row label="Z" value={metres(fk.position[2])} />
                                    <Row label="Yaw" value={degrees(fk.orientation.yaw)} />
                                </div>
                                <p className="text-muted text-[13px]">Calculated from the six joint angles by multiplying the Denavit-Hartenberg transformation of each joint. Position is in the base frame (Z up); orientation is roll, pitch and yaw about the fixed X, Y and Z axes.</p>
                            </Panel>

                            <Panel title="Singularity analysis" aside={<span className={`chip ${LEVEL_TONE[singularity.level]}`}>{LEVEL_LABEL[singularity.level]}</span>}>
                                {singularity.level !== 'clear' && (
                                    <div className={`rounded-md p-3 text-[14px] ${LEVEL_TONE[singularity.level]}`} role="alert">
                                        {singularity.conditions
                                            .filter((c) => c.level !== 'clear')
                                            .map((c) => (
                                                <p key={c.kind}>
                                                    <span className="font-bold">
                                                        {c.name} ({LEVEL_LABEL[c.level].toLowerCase()}).
                                                    </span>{' '}
                                                    {c.explanation} <span className="font-semibold">What to do: {c.guidance}</span>
                                                </p>
                                            ))}
                                    </div>
                                )}
                                <div className="space-y-1">
                                    {singularity.conditions.map((c) => (
                                        <div key={c.kind} className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
                                            <span>{c.name}</span>
                                            <span className="flex items-center gap-2">
                                                <span className="tabular-nums text-muted">measure {c.measure.toFixed(3)}</span>
                                                <span className={`chip ${LEVEL_TONE[c.level]}`}>{LEVEL_LABEL[c.level]}</span>
                                            </span>
                                        </div>
                                    ))}
                                </div>
                                <Row label="Jacobian determinant det(J)" value={singularity.determinant.toExponential(3)} />
                                <Row label="Manipulability |det(J)|" value={singularity.manipulability.toExponential(3)} />
                                <details>
                                    <summary className="text-[14px] font-semibold cursor-pointer">Jacobian matrix (6 × 6)</summary>
                                    <div className="overflow-x-auto relative mt-2">
                                        <table className="text-[12px] tabular-nums">
                                            <caption className="text-muted text-left text-[12px] mb-1">Rows 1 to 3: linear velocity of the tool (m/s per rad/s). Rows 4 to 6: angular velocity. One column per joint.</caption>
                                            <tbody>
                                                {J.map((row, r) => (
                                                    <tr key={r}>
                                                        {row.map((v, c2) => (
                                                            <td key={c2} className="px-2 py-0.5 text-right">
                                                                {v.toFixed(3)}
                                                            </td>
                                                        ))}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </details>
                                <details>
                                    <summary className="text-[14px] font-semibold cursor-pointer">How this is detected, and its limits</summary>
                                    <p className="text-[14px] mt-2">Each measure is 0 at its singularity: the sine of the angle between the wrist roll and flange axes, the sine of the angle between upper arm and forearm, and the distance of the wrist centre from the base axis as a share of the arm length. At all three, det(J) is zero.</p>
                                    <ul className="list-disc pl-5 text-[14px] mt-2 space-y-0.5">
                                        {SINGULARITY_LIMITATIONS.map((l) => (
                                            <li key={l}>{l}</li>
                                        ))}
                                    </ul>
                                </details>
                            </Panel>
                        </div>

                        <div className="space-y-4 min-w-0">
                            <Panel title="Poses">
                                <div className="flex flex-wrap gap-2">
                                    {POSE_PRESETS.map((p) => (
                                        <button key={p.id} type="button" className={`btn btn-sm ${sim.presetId === p.id ? 'btn-primary' : ''}`} aria-pressed={sim.presetId === p.id} title={p.description} onClick={() => dispatch({ type: 'go-to-preset', presetId: p.id })}>
                                            {p.name}
                                        </button>
                                    ))}
                                </div>
                                <p className="text-muted text-[13px]">The arm moves to the pose at the motion speed. Three poses are singular on purpose.</p>
                            </Panel>

                            <Panel title="Joint controls" aside={<PracticeSimulationChip />}>
                                {model.joints.map((j, i) => (
                                    <div key={j.id}>
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
                                            <label htmlFor={`joint-${j.id}`} className={`font-semibold ${warningJoints.includes(j.id) ? 'text-bad' : ''}`} title={j.role}>
                                                {j.name}
                                            </label>
                                            <span className="flex items-center gap-2">
                                                <span className="tabular-nums">{degrees(sim.joints[i])}</span>
                                                <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'reset-joint', index: i })} aria-label={`Reset ${j.name}`}>
                                                    Reset
                                                </button>
                                            </span>
                                        </div>
                                        <input id={`joint-${j.id}`} type="range" min={Math.round(toDeg(j.min))} max={Math.round(toDeg(j.max))} step={1} value={Math.round(toDeg(sim.joints[i]))} onChange={(e) => dispatch({ type: 'set-joint', index: i, value: toRad(Number(e.target.value)) })} className="w-full" />
                                        <div className="flex justify-between text-muted text-[12px] tabular-nums">
                                            <span>min {toDeg(j.min).toFixed(0)}°</span>
                                            <span>{j.role}</span>
                                            <span>max {toDeg(j.max).toFixed(0)}°</span>
                                        </div>
                                    </div>
                                ))}
                            </Panel>

                            <Panel title="Target and reach (inverse kinematics)">
                                <div className="grid grid-cols-3 gap-2">
                                    {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                                        <div key={axis}>
                                            <label htmlFor={`target-${axis}`} className="block text-muted text-[13px] font-semibold mb-1">
                                                {axis} (m)
                                            </label>
                                            <input id={`target-${axis}`} type="number" step={0.05} value={targetText[i]} onChange={(e) => setTargetText((prev) => prev.map((v, k) => (k === i ? e.target.value : v)) as [string, string, string])} className="w-full rounded-md border border-line bg-surface px-2 py-2 text-[14px]" />
                                        </div>
                                    ))}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" className="btn btn-sm" onClick={() => applyTarget('check-target')} disabled={!targetValid}>
                                        Check reach
                                    </button>
                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => applyTarget('move-to-target')} disabled={!targetValid}>
                                        Move to target
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => setTargetText(fk.position.map((v) => v.toFixed(3)) as [string, string, string])}>
                                        Use current tool position
                                    </button>
                                </div>
                                {!targetValid && <p className="text-warn text-[13px]">Enter a number for X, Y and Z.</p>}
                                {sim.reach && (
                                    <div className={`rounded-md p-3 text-[14px] ${sim.reach.reachable ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`} role="status">
                                        <p className="font-bold">{sim.reach.reachable ? 'Reachable' : 'Not reachable'}</p>
                                        <p>{sim.reach.message}</p>
                                        {sim.reach.reachable && <p className="tabular-nums">Solution: {sim.reach.joints.map((q, i) => `J${i + 1} ${toDeg(q).toFixed(1)}°`).join(', ')}</p>}
                                    </div>
                                )}
                                <details>
                                    <summary className="text-[14px] font-semibold cursor-pointer">Limits of this solver</summary>
                                    <ul className="list-disc pl-5 text-[14px] mt-2 space-y-0.5">
                                        {IK_LIMITATIONS.map((l) => (
                                            <li key={l}>{l}</li>
                                        ))}
                                    </ul>
                                </details>
                            </Panel>

                            <Panel title="Workspace" aside={<PracticeSimulationChip />}>
                                <Row label="Largest reach from the shoulder" value={metres(workspace.maxReachFromShoulder)} />
                                <Row label="Largest horizontal reach" value={metres(workspace.maxHorizontalReach)} />
                                <Row label="Tool height range" value={`${workspace.minHeight.toFixed(3)} to ${workspace.maxHeight.toFixed(3)} m`} />
                                <Row label="Stretched arm length" value={metres(workspace.stretchedLength)} />
                                <Row label="Sampled tool positions" value={String(workspace.points.length)} />
                                <p className="text-muted text-[13px]">The figures come from {workspace.points.length} tool positions calculated over a grid of joint values inside the limits. The stretched length is only an upper bound: not every point inside that distance can be reached. Use the Check reach button to test a point.</p>
                            </Panel>
                        </div>
                    </div>
                </>
            )}

            <EvidenceLegend />
        </div>
    );
}
