'use client';

import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { PracticeSimulationChip } from '../../ui/evidence';
import { CHANGES, GRASP_CANDIDATES, GRASP_NOTICE, GRASP_POINT_SCENARIO_ID, GRASP_SCENARIOS, OUTCOMES, SPEEDS, STAGES, checkFix, checkGraspPoint, checkPrediction, createPlayback, getGraspRun, getGraspScenario, playbackReducer, type ActivityFeedback, type GraspFrame, type GraspScenario } from '../engine/grasp';
import type { LabProgress, ProgressAction } from '../engine/progress';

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

/** Side view of the scene, drawn from one precomputed frame. 1 unit is 1 mm. */
function SceneView({ scenario, frame }: { scenario: GraspScenario; frame: GraspFrame }) {
    const { object, gripper, environment } = scenario;
    const W = 420;
    const H = 280;
    const ground = 250;
    const cx = W / 2;
    const y = (z: number) => ground - z;
    const half = frame.opening / 2;
    const t = gripper.fingerThicknessMm;
    const fingerTop = y(frame.gripperZ + 70);
    const neighbourX = cx + object.widthMm / 2 + environment.clearanceMm + frame.neighbourX;
    const outlined = frame.stage >= 2 && frame.stage <= 4;
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-md bg-sunk" style={{ aspectRatio: `${W} / ${H}`, maxHeight: 420 }} role="img" aria-label={`Side view, stage ${frame.stage}: ${STAGES[frame.stage - 1].name}. ${frame.caption}`}>
            <line x1={0} y1={ground} x2={W} y2={ground} stroke="var(--fg)" strokeWidth={2} />
            {/* Camera, for the observation stages */}
            {frame.stage <= 4 && (
                <g>
                    <rect x={cx - 14} y={6} width={28} height={16} rx={3} fill="var(--muted)" />
                    <polygon points={`${cx},22 ${cx - 150},${ground} ${cx + 150},${ground}`} fill="var(--accent)" fillOpacity={0.08} stroke="var(--accent)" strokeWidth={1} strokeDasharray="5 4" />
                </g>
            )}
            {/* Neighbouring object */}
            {environment.clearanceMm < 20 && <rect x={neighbourX} y={y(40)} width={50} height={40} fill="var(--muted)" stroke={outlined ? 'var(--warn)' : 'none'} strokeWidth={2} strokeDasharray="5 3" />}
            {/* Target object */}
            <g transform={`translate(${cx + frame.objectX} ${y(frame.objectZ)}) rotate(${frame.objectTilt})`}>
                <rect x={-object.widthMm / 2} y={-object.heightMm} width={object.widthMm} height={object.heightMm} fill="var(--stamp)" fillOpacity={0.75} stroke={frame.stage >= 3 && frame.stage <= 4 ? 'var(--accent)' : outlined ? 'var(--warn)' : 'var(--fg)'} strokeWidth={frame.stage >= 2 && frame.stage <= 4 ? 3 : 1} strokeDasharray={frame.stage === 2 ? '5 3' : undefined} />
                {frame.stage === 4 && (
                    <g stroke="var(--accent)" strokeWidth={2}>
                        <line x1={-object.widthMm / 2 - 22} y1={-object.heightMm / 2} x2={-object.widthMm / 2 - 4} y2={-object.heightMm / 2} />
                        <line x1={object.widthMm / 2 + 22} y1={-object.heightMm / 2} x2={object.widthMm / 2 + 4} y2={-object.heightMm / 2} />
                    </g>
                )}
            </g>
            {/* Gripper: palm and two fingers */}
            {frame.stage >= 5 && (
                <g fill="var(--accent)">
                    <rect x={cx - half - t - 6} y={fingerTop - 14} width={frame.opening + 2 * t + 12} height={14} rx={3} />
                    <rect x={cx - half - t} y={fingerTop} width={t} height={70} />
                    <rect x={cx + half} y={fingerTop} width={t} height={70} />
                    <rect x={cx - 5} y={0} width={10} height={Math.max(0, fingerTop - 14)} fill="var(--muted)" />
                </g>
            )}
            <text x={8} y={H - 8} fontSize={12} fill="var(--muted)">
                Side view. 1 unit is 1 mm.
            </text>
        </svg>
    );
}

/** Top view of the object with the grasp line: where along it, and how square. */
function GraspPointView({ scenario }: { scenario: GraspScenario }) {
    const { object, grasp } = scenario;
    const scale = Math.min(1, 300 / object.lengthMm);
    const L = object.lengthMm * scale;
    const Wd = object.widthMm * scale;
    const gx = 180 + grasp.offsetMm * scale;
    return (
        <svg viewBox="0 0 360 120" className="w-full rounded-md bg-sunk" style={{ aspectRatio: '360 / 120', maxHeight: 160 }} role="img" aria-label={`Top view of the ${object.name}. Grasp ${Math.abs(grasp.offsetMm)} millimetres from the centre of mass, jaws ${Math.abs(grasp.angleDeg)} degrees off square.`}>
            <rect x={180 - L / 2} y={60 - Wd / 2} width={L} height={Wd} fill="var(--stamp)" fillOpacity={0.75} stroke="var(--fg)" strokeWidth={1} />
            <circle cx={180} cy={60} r={4} fill="var(--fg)" />
            <g transform={`rotate(${grasp.angleDeg} ${gx} 60)`} stroke="var(--accent)" strokeWidth={4} strokeLinecap="round">
                <line x1={gx} y1={60 - Wd / 2 - 18} x2={gx} y2={60 - Wd / 2 - 3} />
                <line x1={gx} y1={60 + Wd / 2 + 3} x2={gx} y2={60 + Wd / 2 + 18} />
            </g>
            <text x={8} y={112} fontSize={11} fill="var(--muted)">
                Top view. Dot: centre of mass. Blue: the two fingers.
            </text>
        </svg>
    );
}

function Feedback({ feedback }: { feedback: ActivityFeedback }) {
    return (
        <p className={`rounded-md p-2 text-[14px] ${feedback.correct ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`} role="status" aria-label="Activity feedback">
            {feedback.text}
        </p>
    );
}

/** Physical AI Lab: grasping scenarios, playback of their precomputed sequences and the learning activities. */
export function GraspLab({ progress, record }: { progress: LabProgress; record: (action: ProgressAction) => void }) {
    const [playback, dispatch] = useReducer(playbackReducer, undefined, () => createPlayback());
    const [prediction, setPrediction] = useState<Record<string, ActivityFeedback>>({});
    const [fix, setFix] = useState<Record<string, ActivityFeedback>>({});
    const [candidate, setCandidate] = useState<ActivityFeedback | null>(null);
    const scenario = getGraspScenario(playback.scenarioId)!;
    const run = getGraspRun(playback.scenarioId)!;
    const frame = run.frames[playback.frame];
    const last = run.frames.length - 1;
    const predicted = playback.scenarioId in progress.predictions || playback.scenarioId in prediction;
    const revealed = playback.finished;

    useEffect(() => {
        if (!playback.playing) return;
        const timer = setInterval(() => dispatch({ type: 'tick', seconds: 0.1 }), 100);
        return () => clearInterval(timer);
    }, [playback.playing]);
    useEffect(() => {
        if (playback.finished) record({ type: 'watched', scenarioId: playback.scenarioId });
    }, [playback.finished, playback.scenarioId, record]);

    const answerPrediction = (id: string) => {
        const feedback = checkPrediction(scenario.id, id);
        if (!feedback || predicted) return;
        setPrediction((p) => ({ ...p, [scenario.id]: feedback }));
        record({ type: 'prediction', scenarioId: scenario.id, correct: feedback.correct });
    };
    const answerFix = (id: string) => {
        const feedback = checkFix(scenario.id, id);
        if (!feedback) return;
        setFix((f) => ({ ...f, [scenario.id]: feedback }));
        record({ type: 'fix', scenarioId: scenario.id, correct: feedback.correct });
    };
    const answerCandidate = (id: string) => {
        const feedback = checkGraspPoint(id);
        if (!feedback) return;
        setCandidate(feedback);
        record({ type: 'grasp-point', correct: feedback.correct });
    };

    return (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,290px)_minmax(0,1fr)_minmax(0,320px)] items-start">
            {/* Left: scenarios and stages */}
            <div className="space-y-4 min-w-0">
                <Panel title="Grasping scenarios" id="scenarios-title" aside={<span className="chip bg-sunk text-muted">{progress.watched.length} of {GRASP_SCENARIOS.length} watched</span>}>
                    <ul className="space-y-1">
                        {GRASP_SCENARIOS.map((s) => (
                            <li key={s.id}>
                                <button type="button" aria-pressed={playback.scenarioId === s.id} onClick={() => dispatch({ type: 'select', scenarioId: s.id })} className={`w-full text-left rounded-md p-2 bg-sunk ${playback.scenarioId === s.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                    <span className="font-bold text-[14px] block">{s.title}</span>
                                    <span className="text-muted text-[13px] block">{progress.watched.includes(s.id) ? 'Watched' : 'Not watched yet'}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </Panel>
                <Panel title="Stages" id="stages-title">
                    <ol className="text-[13px] space-y-1">
                        {STAGES.map((st) => {
                            const shown = run.stagesShown.includes(st.number);
                            const now = frame.stage === st.number;
                            return (
                                <li key={st.number} className={`rounded px-2 py-1 ${now ? 'bg-accent-soft' : ''}`} aria-current={now ? 'step' : undefined}>
                                    <span className="font-semibold">
                                        {st.number}. {st.name}
                                    </span>{' '}
                                    <span className="chip bg-surface text-muted">{st.kind === 'scripted' ? 'Illustrative' : 'From the model'}</span>
                                    <span className="block text-muted">{shown || !revealed ? st.description : 'Not reached in this sequence.'}</span>
                                </li>
                            );
                        })}
                    </ol>
                    <p className="text-muted text-[13px]">Illustrative stages are scripted from the scenario description: no perception runs.</p>
                </Panel>
            </div>

            {/* Centre: the scene */}
            <div className="space-y-4 min-w-0 md:col-span-2 xl:col-span-1 md:order-last xl:order-none">
                <Panel title={scenario.title} id="scene-title" aside={<PracticeSimulationChip />}>
                    <p className="text-[13px] rounded-md bg-warn-soft text-warn p-2 font-semibold">{GRASP_NOTICE}</p>
                    <p className="text-[14px]">
                        <span className="font-bold">Objective: </span>
                        {scenario.objective}
                    </p>
                    <SceneView scenario={scenario} frame={frame} />
                    <p className="text-[14px]" role="status" aria-label="Sequence caption">
                        <span className="font-bold">
                            Stage {frame.stage}: {STAGES[frame.stage - 1].name}.{' '}
                        </span>
                        {frame.caption}
                    </p>
                    <div>
                        <label htmlFor="timeline" className="flex justify-between text-[13px] font-semibold">
                            <span>Timeline</span>
                            <span className="tabular-nums">
                                Frame {playback.frame + 1} of {run.frames.length}
                            </span>
                        </label>
                        <input id="timeline" type="range" className="w-full" min={0} max={last} step={1} value={playback.frame} disabled={!predicted} onChange={(e) => dispatch({ type: 'seek', frame: Number(e.target.value) })} />
                    </div>
                    <div className="flex flex-wrap gap-1" role="group" aria-label="Playback controls">
                        <button type="button" className="btn btn-sm btn-primary" disabled={!predicted} onClick={() => dispatch({ type: playback.playing ? 'pause' : 'play' })}>
                            {playback.playing ? 'Pause' : 'Play'}
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'step', by: -1 })} disabled={playback.frame === 0}>
                            Step back
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'step', by: 1 })} disabled={playback.frame === last || !predicted}>
                            Step forward
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'reset' })}>
                            Reset
                        </button>
                        <label className="text-[13px] font-semibold flex items-center gap-1">
                            Speed
                            <select className="rounded-md border border-line bg-surface p-1 text-[13px]" value={playback.speed} onChange={(e) => dispatch({ type: 'set-speed', speed: Number(e.target.value) })}>
                                {SPEEDS.map((s) => (
                                    <option key={s} value={s}>
                                        {s}x
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                    {!predicted && <p className="text-muted text-[13px]">Predict the outcome on the right first. Then the sequence can be played.</p>}
                    <GraspPointView scenario={scenario} />
                </Panel>

                <Panel title="Outcome analysis" id="outcome-title" aside={revealed ? <span className={`chip ${run.outcome.success ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{run.outcome.success ? 'Successful grasp' : 'Failed grasp'}</span> : null}>
                    {!revealed ? (
                        <p className="text-muted text-[14px]">Watch the sequence to its last frame to see the outcome and the figures behind it.</p>
                    ) : (
                        <>
                            <Row label="Completion status">{OUTCOMES.find((o) => o.id === run.outcome.id)!.label}</Row>
                            <Row label="Decided at">{`Stage ${run.outcome.decidedAtStage}: ${STAGES[run.outcome.decidedAtStage - 1].name}`}</Row>
                            <Row label="Grasp stability">{run.outcome.stability}</Row>
                            <Row label="Object displacement">{`${run.outcome.metrics.displacementMm} mm, tilt ${run.outcome.metrics.tiltDeg} degrees`}</Row>
                            <Row label="Weight of the object">{`${run.outcome.metrics.weightN} N`}</Row>
                            <Row label="Friction at the two pads">{`${run.outcome.metrics.frictionForceN} N (margin ${run.outcome.metrics.holdingMargin})`}</Row>
                            <Row label="Friction cone">{`${run.outcome.metrics.frictionConeDeg} degrees`}</Row>
                            <Row label="Tipping torque / capacity">{`${run.outcome.metrics.tippingTorqueNmm} / ${run.outcome.metrics.torqueCapacityNmm} N mm`}</Row>
                            <p className="text-[14px]">{run.outcome.explanation}</p>
                            <PracticeSimulationChip />
                        </>
                    )}
                </Panel>
            </div>

            {/* Right: properties and activities */}
            <div className="space-y-4 min-w-0">
                <Panel title="Target object and gripper" id="object-title" aside={<PracticeSimulationChip />}>
                    <Row label="Object">{scenario.object.name}</Row>
                    <Row label="Size across the jaws">{`${scenario.object.widthMm} mm`}</Row>
                    <Row label="Length / height">{`${scenario.object.lengthMm} / ${scenario.object.heightMm} mm`}</Row>
                    <Row label="Mass">{`${scenario.object.massKg} kg`}</Row>
                    <Row label="Surface">{`${scenario.object.surface}, friction ${scenario.object.friction}`}</Row>
                    <Row label="Jaw opening">{`${scenario.gripper.maxOpeningMm} mm`}</Row>
                    <Row label="Grip force">{`${scenario.gripper.forceN} N`}</Row>
                    <Row label="Finger thickness">{`${scenario.gripper.fingerThicknessMm} mm`}</Row>
                    <Row label="Surroundings">{scenario.environment.description}</Row>
                </Panel>
                <Panel title="Activity 1: predict the outcome" id="predict-title">
                    <p className="text-[14px]">From the properties above, what will happen?</p>
                    <div className="grid gap-1" role="group" aria-label="Predicted outcome">
                        {OUTCOMES.map((o) => (
                            <button key={o.id} type="button" className="btn btn-sm justify-start text-left whitespace-normal h-auto w-full min-w-0" disabled={predicted} onClick={() => answerPrediction(o.id)}>
                                {o.label}
                            </button>
                        ))}
                    </div>
                    {prediction[scenario.id] && revealed && <Feedback feedback={prediction[scenario.id]} />}
                    {predicted && !revealed && <p className="text-[13px] text-muted">Prediction recorded. Play the sequence to see whether it was right.</p>}
                    {predicted && revealed && !prediction[scenario.id] && <p className="text-[13px] text-muted">Your first prediction for this scenario was {progress.predictions[scenario.id] ? 'correct' : 'not correct'}.</p>}
                </Panel>
                {revealed && !run.outcome.success && (
                    <Panel title="Activity 2: make it succeed" id="fix-title">
                        <p className="text-[14px]">Which single change makes this grasp succeed?</p>
                        <div className="grid gap-1" role="group" aria-label="Change to try">
                            {CHANGES.map((c) => (
                                <button key={c.id} type="button" className="btn btn-sm justify-start text-left whitespace-normal h-auto w-full min-w-0" onClick={() => answerFix(c.id)}>
                                    {c.label}
                                </button>
                            ))}
                        </div>
                        {fix[scenario.id] && <Feedback feedback={fix[scenario.id]} />}
                        <p className="text-muted text-[13px]">Each change is evaluated by the same model. Only your first answer is recorded.</p>
                    </Panel>
                )}
                {scenario.id === GRASP_POINT_SCENARIO_ID && revealed && (
                    <Panel title="Activity 3: choose the grasp point" id="point-title">
                        <p className="text-[14px]">Where should the gripper take hold of the bar?</p>
                        <div className="grid gap-1" role="group" aria-label="Grasp point">
                            {GRASP_CANDIDATES.map((c) => (
                                <button key={c.id} type="button" className="btn btn-sm justify-start text-left whitespace-normal h-auto w-full min-w-0" onClick={() => answerCandidate(c.id)}>
                                    {c.label}
                                </button>
                            ))}
                        </div>
                        {candidate && <Feedback feedback={candidate} />}
                    </Panel>
                )}
            </div>
        </div>
    );
}
