'use client';

import { useMemo, useState } from 'react';
import { PracticeSimulationChip } from '../../ui/evidence';
import { DEFAULT_SERVO, SERVO_ASSUMPTIONS, SERVO_LIMITS, bode, bodeCharacteristics, isStable, simulateStep, stepMetrics, suggestedDuration, type ServoParameters } from '../engine/servo';

/**
 * Phase 2 of the System Simulation Lab: the servo loop. Every number and curve here is
 * calculated by engine/servo.ts from the parameters the learner sets.
 */

interface Series {
    points: [number, number][];
    /** Tailwind text colour class; the line uses currentColor. */
    tone: string;
    dashed?: boolean;
    label: string;
}

const W = 600;
const H = 240;
const PAD = { left: 52, right: 14, top: 12, bottom: 36 };

function niceTicks(min: number, max: number, count: number): number[] {
    const span = max - min || 1;
    const raw = span / count;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => span / s <= count) ?? raw;
    const ticks: number[] = [];
    for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return ticks;
}

function LineChart({ title, series, xLabel, yLabel, logX = false, yMin, yMax }: { title: string; series: Series[]; xLabel: string; yLabel: string; logX?: boolean; yMin?: number; yMax?: number }) {
    const all = series.flatMap((s) => s.points);
    const tx = (x: number) => (logX ? Math.log10(x) : x);
    const xs = all.map((p) => tx(p[0]));
    const ys = all.map((p) => p[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const lo = yMin ?? Math.min(...ys);
    const hi = yMax ?? Math.max(...ys);
    const pad = (hi - lo || 1) * 0.08;
    const y0 = yMin ?? lo - pad;
    const y1 = yMax ?? hi + pad;
    const px = (x: number) => PAD.left + ((tx(x) - x0) / (x1 - x0 || 1)) * (W - PAD.left - PAD.right);
    const py = (y: number) => H - PAD.bottom - ((Math.min(y1, Math.max(y0, y)) - y0) / (y1 - y0 || 1)) * (H - PAD.top - PAD.bottom);
    const xTicks = logX ? Array.from({ length: Math.floor(x1) - Math.ceil(x0) + 1 }, (_, i) => 10 ** (Math.ceil(x0) + i)) : niceTicks(x0, x1, 6);
    const yTicks = niceTicks(y0, y1, 5);
    const format = (v: number) => (Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v)) : String(Number(v.toPrecision(2))));
    return (
        <figure className="card p-3">
            <figcaption className="font-semibold text-[14px] mb-1">{title}</figcaption>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${title}. ${yLabel} against ${xLabel}.`}>
                <g className="text-muted" stroke="currentColor" strokeWidth="1" strokeOpacity="0.25">
                    {xTicks.map((t) => (
                        <line key={`x${t}`} x1={px(t)} x2={px(t)} y1={PAD.top} y2={H - PAD.bottom} />
                    ))}
                    {yTicks.map((t) => (
                        <line key={`y${t}`} x1={PAD.left} x2={W - PAD.right} y1={py(t)} y2={py(t)} />
                    ))}
                </g>
                <g className="text-muted" fill="currentColor" fontSize="11">
                    {xTicks.map((t) => (
                        <text key={`xt${t}`} x={px(t)} y={H - PAD.bottom + 14} textAnchor="middle">
                            {format(t)}
                        </text>
                    ))}
                    {yTicks.map((t) => (
                        <text key={`yt${t}`} x={PAD.left - 6} y={py(t) + 4} textAnchor="end">
                            {format(t)}
                        </text>
                    ))}
                    <text x={(PAD.left + W - PAD.right) / 2} y={H - 4} textAnchor="middle">
                        {xLabel}
                    </text>
                    <text x={12} y={(PAD.top + H - PAD.bottom) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(PAD.top + H - PAD.bottom) / 2})`}>
                        {yLabel}
                    </text>
                </g>
                {series.map((s) => (
                    <polyline key={s.label} className={s.tone} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={s.dashed ? '6 5' : undefined} points={s.points.map((p) => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(' ')} />
                ))}
            </svg>
            <div className="flex flex-wrap gap-3 text-[12px] text-muted mt-1">
                {series.map((s) => (
                    <span key={s.label} className="flex items-center gap-1">
                        <span className={`inline-block w-5 border-t-2 ${s.dashed ? 'border-dashed' : ''} ${s.tone} border-current`} />
                        {s.label}
                    </span>
                ))}
            </div>
        </figure>
    );
}

function Metric({ label, value }: { label: string; value: string }) {
    return (
        <div className="card p-3">
            <div className="text-muted text-[12px] font-semibold">{label}</div>
            <div className="text-[20px] font-extrabold leading-tight mt-1">{value}</div>
        </div>
    );
}

const seconds = (v: number | null) => (v === null ? 'None' : `${v < 0.1 ? (v * 1000).toFixed(0) + ' ms' : v.toFixed(2) + ' s'}`);

export function ServoPanel() {
    const [p, setP] = useState<ServoParameters>(DEFAULT_SERVO);
    const result = useMemo(() => {
        const stable = isStable(p);
        const duration = suggestedDuration(p);
        const samples = simulateStep(p, duration);
        return { stable, duration, samples, metrics: stepMetrics(samples, stable), bodePoints: bode(p), margins: bodeCharacteristics(p) };
    }, [p]);
    const { stable, samples, metrics, bodePoints, margins } = result;

    return (
        <div className="space-y-4">
            <div className="card p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-extrabold text-[18px] flex-1 min-w-0">Servo loop</h2>
                    <PracticeSimulationChip />
                    <button type="button" className="btn btn-sm" onClick={() => setP(DEFAULT_SERVO)}>
                        Reset parameters
                    </button>
                </div>
                <p className="text-[14px]">
                    Reference, then the PID controller, then the plant (motor and load), with the measured position fed back and subtracted from the reference. Controller: Kp + Ki/s + Kd·s. Plant: K / (s (τ s + 1)).
                </p>
                <div className="grid gap-x-6 gap-y-3 md:grid-cols-2">
                    {(Object.keys(SERVO_LIMITS) as (keyof ServoParameters)[]).map((key) => {
                        const lim = SERVO_LIMITS[key];
                        return (
                            <div key={key}>
                                <label htmlFor={`servo-${key}`} className="flex justify-between gap-2 text-[14px]">
                                    <span className="font-semibold">{lim.label}</span>
                                    <span className="tabular-nums">
                                        {p[key]} {lim.unit}
                                    </span>
                                </label>
                                <input id={`servo-${key}`} type="range" min={lim.min} max={lim.max} step={lim.step} value={p[key]} onChange={(e) => setP((prev) => ({ ...prev, [key]: Number(e.target.value) }))} className="w-full" />
                            </div>
                        );
                    })}
                </div>
            </div>

            {!stable && (
                <p className="card p-4 text-warn text-[14px] font-semibold" role="alert">
                    The loop is unstable with these gains: the output does not settle. Lower the integral gain or add derivative gain.
                </p>
            )}

            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4" role="status" aria-live="polite">
                <Metric label="Rise time (10 to 90 %)" value={stable ? seconds(metrics.riseTime) : 'None'} />
                <Metric label="Settling time (2 %)" value={stable ? seconds(metrics.settlingTime) : 'None'} />
                <Metric label="Overshoot" value={stable ? `${metrics.overshootPercent.toFixed(1)} %` : 'None'} />
                <Metric label="Steady-state error" value={stable ? `${(metrics.steadyStateError * 100).toFixed(2)} %` : 'None'} />
                <Metric label="Gain crossover" value={margins.gainCrossover === null ? 'None' : `${margins.gainCrossover.toFixed(1)} rad/s`} />
                <Metric label="Phase margin" value={margins.phaseMarginDeg === null ? 'None' : `${margins.phaseMarginDeg.toFixed(1)}°`} />
                <Metric label="Peak output" value={stable ? metrics.peak.toFixed(3) : 'None'} />
                <Metric label="Final value" value={stable ? metrics.finalValue.toFixed(3) : 'None'} />
            </div>

            <LineChart
                title="Step response"
                xLabel="Time (s)"
                yLabel="Position"
                yMin={stable ? undefined : -1}
                yMax={stable ? undefined : 3}
                series={[
                    { label: 'Reference', tone: 'text-muted', dashed: true, points: [[0, 1], [samples[samples.length - 1].t, 1]] },
                    { label: 'Output', tone: 'text-accent', points: samples.map((s) => [s.t, s.y]) },
                ]}
            />
            <div className="grid gap-4 lg:grid-cols-2">
                <LineChart title="Bode plot: open-loop magnitude" xLabel="Frequency (rad/s, log scale)" yLabel="Magnitude (dB)" logX series={[{ label: 'Magnitude', tone: 'text-accent', points: bodePoints.map((b) => [b.omega, b.magnitudeDb]) }, { label: '0 dB', tone: 'text-muted', dashed: true, points: [[bodePoints[0].omega, 0], [bodePoints[bodePoints.length - 1].omega, 0]] }]} />
                <LineChart title="Bode plot: open-loop phase" xLabel="Frequency (rad/s, log scale)" yLabel="Phase (degrees)" logX series={[{ label: 'Phase', tone: 'text-accent', points: bodePoints.map((b) => [b.omega, b.phaseDeg]) }, { label: '-180°', tone: 'text-muted', dashed: true, points: [[bodePoints[0].omega, -180], [bodePoints[bodePoints.length - 1].omega, -180]] }]} />
            </div>

            <div className="card p-4">
                <h3 className="font-bold text-[15px] mb-2">Assumptions of this model</h3>
                <ul className="list-disc pl-5 text-[14px] space-y-0.5">
                    {SERVO_ASSUMPTIONS.map((a) => (
                        <li key={a}>{a}</li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
