'use client';

import { Fragment } from 'react';
import type { SeriesCircuit } from '../engine/circuit';
import { SCOPE_DIVISIONS, formatSignal, traceWindow, type Recorder, type ScopeCapture, type ScopeSettings } from '../engine/signals';

/**
 * Drawings of the test bench. They show what the engines calculated; nothing here produces
 * a reading or a signal.
 */

/** One loop of the bench as test points and parts in series. The leads are placed with the buttons under each test point. */
export function LoopDiagram({ circuit, red, black, onLead }: { circuit: SeriesCircuit; red: number | null; black: number | null; onLead: (lead: 'red' | 'black', node: number) => void }) {
    return (
        <div className="rounded-md bg-sunk p-3 space-y-2" role="group" aria-label={`Circuit: ${circuit.name}`}>
            <p className="text-[13px] font-bold">{circuit.name}</p>
            <div className="flex flex-col md:flex-row md:items-stretch gap-1">
                {circuit.nodes.map((node, i) => (
                    <Fragment key={node}>
                        <div className="rounded-md border border-line bg-surface p-2 flex-1 min-w-0 space-y-1">
                            <p className="text-[12px] text-muted font-semibold">Test point {i + 1}</p>
                            <p className="text-[13px] font-semibold break-words">{node}</p>
                            <div className="flex gap-1">
                                <button type="button" className={`btn btn-sm ${red === i ? 'bg-bad-soft text-bad' : ''}`} aria-pressed={red === i} aria-label={`Red lead on ${node}`} onClick={() => onLead('red', i)}>
                                    Red
                                </button>
                                <button type="button" className={`btn btn-sm ${black === i ? 'btn-primary' : ''}`} aria-pressed={black === i} aria-label={`Black lead on ${node}`} onClick={() => onLead('black', i)}>
                                    Black
                                </button>
                            </div>
                        </div>
                        {i < circuit.elements.length && (
                            <div className="rounded-md border border-dashed border-line p-2 text-[12px] text-muted md:max-w-[130px] md:self-center text-center">
                                <span aria-hidden="true">&darr; </span>
                                {circuit.elements[i].name}
                            </div>
                        )}
                    </Fragment>
                ))}
            </div>
            <p className="text-muted text-[13px]">Parts are in series from left to right (top to bottom on a small screen). The diagram shows no voltages: measure them.</p>
        </div>
    );
}

const SCOPE_W = 500;
const SCOPE_H = 300;
const V_MIN = -4;
const V_MAX = 28;

/** The oscilloscope screen: 10 time divisions, 4 V per vertical division. */
export function ScopeScreen({ capture, settings, name }: { capture: ScopeCapture; settings: ScopeSettings; name: string }) {
    const span = settings.timePerDivisionMs * SCOPE_DIVISIONS;
    const x = (t: number) => (t / span) * SCOPE_W;
    const y = (v: number) => SCOPE_H - ((v - V_MIN) / (V_MAX - V_MIN)) * SCOPE_H;
    // Square edges are drawn as vertical steps.
    const path = capture.samples.map((s, i) => (i === 0 ? `M${x(s.t).toFixed(1)},${y(s.v).toFixed(1)}` : `H${x(s.t).toFixed(1)}V${y(s.v).toFixed(1)}`)).join('');
    return (
        <svg viewBox={`0 0 ${SCOPE_W} ${SCOPE_H}`} className="w-full rounded-md bg-sunk" style={{ aspectRatio: `${SCOPE_W} / ${SCOPE_H}` }} role="img" aria-label={`Oscilloscope screen: ${name}. ${capture.triggered ? 'Triggered' : 'Not triggered'}. ${capture.frequency === null ? 'No full period on the screen' : `Frequency ${capture.frequency} hertz`}. From ${capture.min.toFixed(1)} to ${capture.max.toFixed(1)} volts.`}>
            {Array.from({ length: SCOPE_DIVISIONS + 1 }, (_, i) => (
                <line key={`v${i}`} x1={(i / SCOPE_DIVISIONS) * SCOPE_W} y1={0} x2={(i / SCOPE_DIVISIONS) * SCOPE_W} y2={SCOPE_H} stroke="var(--line)" strokeWidth={1} />
            ))}
            {Array.from({ length: 9 }, (_, i) => (
                <line key={`h${i}`} x1={0} y1={(i / 8) * SCOPE_H} x2={SCOPE_W} y2={(i / 8) * SCOPE_H} stroke="var(--line)" strokeWidth={1} />
            ))}
            <line x1={0} y1={y(0)} x2={SCOPE_W} y2={y(0)} stroke="var(--muted)" strokeWidth={1.5} />
            <line x1={0} y1={y(settings.triggerLevel)} x2={SCOPE_W} y2={y(settings.triggerLevel)} stroke="var(--warn)" strokeWidth={1} strokeDasharray="6 4" />
            <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
            <g fontSize={11} fill="var(--muted)" fontWeight={600}>
                <text x={4} y={y(0) - 4}>
                    0 V
                </text>
                <text x={4} y={y(24) - 4}>
                    24 V
                </text>
                <text x={SCOPE_W - 4} y={y(settings.triggerLevel) - 4} textAnchor="end">
                    Trigger {settings.triggerLevel} V
                </text>
                <text x={SCOPE_W - 4} y={SCOPE_H - 6} textAnchor="end">
                    {settings.timePerDivisionMs} ms/div, 4 V/div
                </text>
            </g>
        </svg>
    );
}

const ROW_H = 46;
const LABEL_W = 0;
const CHART_W = 600;

/** Time-based traces of recorded signals: steps for digital signals, a line for analog ones. */
export function TraceChart({ recorder, ids, nowMs, windowMs }: { recorder: Recorder; ids: string[]; nowMs: number; windowMs: number }) {
    const shown = ids.filter((id) => recorder.meta[id]);
    if (!shown.length) return <p className="text-muted text-[14px]">No signal is selected.</p>;
    const from = Math.max(0, nowMs - windowMs);
    const to = Math.max(nowMs, from + 1000);
    const x = (t: number) => LABEL_W + ((t - from) / (to - from)) * (CHART_W - LABEL_W);
    const height = shown.length * ROW_H + 22;
    const ticks = Array.from({ length: 5 }, (_, i) => from + ((to - from) * i) / 4);
    return (
        <div className="space-y-1">
            <svg viewBox={`0 0 ${CHART_W} ${height}`} className="w-full rounded-md bg-sunk" role="img" aria-label={`Signal traces of the last ${Math.round((to - from) / 1000)} seconds: ${shown.map((id) => `${recorder.meta[id].name}, now ${formatSignal(recorder.meta[id], recorder.history[id].slice(-1)[0].v)}`).join('; ')}.`}>
                {ticks.map((t) => (
                    <g key={t}>
                        <line x1={x(t)} y1={0} x2={x(t)} y2={height - 18} stroke="var(--line)" strokeWidth={1} />
                        <text x={Math.min(CHART_W - 2, Math.max(2, x(t)))} y={height - 5} fontSize={11} fill="var(--muted)" textAnchor={t === from ? 'start' : t === to ? 'end' : 'middle'}>
                            {(t / 1000).toFixed(1)} s
                        </text>
                    </g>
                ))}
                {shown.map((id, row) => {
                    const meta = recorder.meta[id];
                    const points = traceWindow(recorder, id, from, to);
                    const top = row * ROW_H + 6;
                    const bottom = top + ROW_H - 14;
                    let lo = 0;
                    let hi = 1;
                    if (meta.type === 'analog') {
                        const values = points.map((p) => p.v);
                        lo = Math.min(...values, 0);
                        hi = Math.max(...values, lo + 1);
                    }
                    const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
                    const path = points.map((p, i) => (i === 0 ? `M${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}` : meta.type === 'digital' ? `H${x(p.t).toFixed(1)}V${y(p.v).toFixed(1)}` : `L${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`)).join('') + (points.length ? `H${x(to).toFixed(1)}` : '');
                    return (
                        <g key={id}>
                            <line x1={0} y1={bottom} x2={CHART_W} y2={bottom} stroke="var(--line)" strokeWidth={1} />
                            <path d={path} fill="none" stroke={row % 2 ? 'var(--stamp)' : 'var(--accent)'} strokeWidth={2} />
                        </g>
                    );
                })}
            </svg>
            <ol className="text-[13px] space-y-0.5">
                {shown.map((id, row) => {
                    const meta = recorder.meta[id];
                    return (
                        <li key={id} className="flex flex-wrap gap-2">
                            <span className={`font-bold ${row % 2 ? 'text-stamp' : 'text-accent'}`}>Trace {row + 1}</span>
                            <span className="flex-1 min-w-[140px]">{meta.name}</span>
                            <span className="font-semibold tabular-nums">{formatSignal(meta, recorder.history[id].slice(-1)[0].v)}</span>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}
