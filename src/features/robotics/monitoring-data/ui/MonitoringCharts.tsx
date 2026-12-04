'use client';

import { useState, type PointerEvent, type ReactNode } from 'react';
import { useDarkMode } from '@/platform/theme/useTheme';

/**
 * Charts of the Monitoring & Data Lab. They draw the series they are given; no value is
 * produced here.
 *
 * Series colours are a fixed, ordered categorical set (blue, orange, aqua, yellow), stepped
 * separately for the light and the dark chart surface and checked for colour-vision
 * separation. Three of the light steps are below 3:1 against the light surface, so every
 * multi-series chart has a legend with the values written out and a table view. Text always
 * uses the text colours, never a series colour. Status colours are not used for series.
 */
const SERIES_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600'];
const SERIES_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05'];

export function useSeriesColours(): string[] {
    const [dark] = useDarkMode();
    return dark ? SERIES_DARK : SERIES_LIGHT;
}

const W = 600;
const H = 220;
const PAD = { left: 40, right: 12, top: 12, bottom: 26 };

function TableView({ caption, header, rows }: { caption: string; header: string[]; rows: (string | number)[][] }) {
    return (
        <details>
            <summary className="text-[13px] font-semibold cursor-pointer">Table view</summary>
            <div className="overflow-x-auto relative max-w-full mt-1" role="region" aria-label={caption} tabIndex={0}>
                <table className="text-[13px] w-full">
                    <caption className="sr-only">{caption}</caption>
                    <thead>
                        <tr className="text-left text-muted">
                            {header.map((h) => (
                                <th key={h} scope="col" className="pr-3 font-semibold">
                                    {h}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r, i) => (
                            <tr key={i}>
                                {r.map((c, j) => (
                                    <td key={j} className="pr-3 tabular-nums">
                                        {c}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </details>
    );
}

function Tooltip({ x, children }: { x: number; children: ReactNode }) {
    // Kept inside the chart: left half shows it to the right of the pointer, right half to the left.
    const left = x < 0.5;
    return (
        <div className="absolute top-1 z-10 rounded-md border border-line bg-surface px-2 py-1 text-[12px] shadow pointer-events-none max-w-[60%]" style={left ? { left: `${x * 100 + 2}%` } : { right: `${(1 - x) * 100 + 2}%` }}>
            {children}
        </div>
    );
}

export interface LineSeries {
    id: string;
    label: string;
    /** One value per x position; null leaves a gap. */
    values: (number | null)[];
    /** Position in the fixed colour order. A series keeps its colour when others are hidden. */
    slot: number;
}

/** A line chart on one shared axis. Missing values are gaps, never joined or drawn as zero. */
export function LineChart({ name, series, xLabels, yMax, unit, format }: { name: string; series: LineSeries[]; xLabels: string[]; yMax: number; unit: string; format: (v: number) => string }) {
    const colours = useSeriesColours();
    const [hover, setHover] = useState<number | null>(null);
    const n = xLabels.length;
    if (n === 0 || series.every((s) => s.values.every((v) => v === null))) return <p className="text-muted text-[14px]">No data for this chart in the selected range.</p>;
    const x = (i: number) => PAD.left + (n === 1 ? (W - PAD.left - PAD.right) / 2 : (i / (n - 1)) * (W - PAD.left - PAD.right));
    const y = (v: number) => H - PAD.bottom - (Math.min(v, yMax) / yMax) * (H - PAD.top - PAD.bottom);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
    const move = (e: PointerEvent<SVGSVGElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        const px = ((e.clientX - box.left) / box.width) * W;
        setHover(Math.max(0, Math.min(n - 1, Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (n - 1)))));
    };
    const last = (s: LineSeries) => [...s.values].reverse().find((v) => v !== null) ?? null;
    return (
        <div className="space-y-2">
            <div className="relative">
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-md bg-sunk touch-pan-y" role="img" aria-label={`${name}. ${series.map((s) => `${s.label}: latest ${last(s) === null ? 'no data' : format(last(s)!)}`).join('; ')}.`} onPointerMove={move} onPointerLeave={() => setHover(null)}>
                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={PAD.left} y1={y(t)} x2={W - PAD.right} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
                            <text x={PAD.left - 6} y={y(t) + 4} fontSize={11} fill="var(--muted)" textAnchor="end">
                                {format(t)}
                            </text>
                        </g>
                    ))}
                    {xLabels.map((label, i) => (n <= 8 || i % Math.ceil(n / 8) === 0 ? (
                        <text key={i} x={x(i)} y={H - 8} fontSize={11} fill="var(--muted)" textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>
                            {label}
                        </text>
                    ) : null))}
                    {hover !== null && <line x1={x(hover)} y1={PAD.top} x2={x(hover)} y2={H - PAD.bottom} stroke="var(--muted)" strokeWidth={1} strokeDasharray="4 3" />}
                    {series.map((s) => {
                        // Each run of consecutive values is its own path, so a gap stays a gap.
                        const runs: string[] = [];
                        let current = '';
                        s.values.forEach((v, i) => {
                            if (v === null) {
                                if (current) runs.push(current);
                                current = '';
                            } else current += `${current ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
                        });
                        if (current) runs.push(current);
                        return (
                            <g key={s.id}>
                                {runs.map((d, i) => (
                                    <path key={i} d={d} fill="none" stroke={colours[s.slot]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                                ))}
                                {s.values.map((v, i) => (v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : n <= 12 ? 4 : 0} fill={colours[s.slot]} stroke="var(--sunk)" strokeWidth={2} />))}
                            </g>
                        );
                    })}
                </svg>
                {hover !== null && (
                    <Tooltip x={x(hover) / W}>
                        <p className="font-semibold">{xLabels[hover]}</p>
                        {series.map((s) => (
                            <p key={s.id} className="flex items-center gap-1 whitespace-nowrap">
                                <span className="inline-block w-3 h-[3px] rounded" style={{ background: colours[s.slot] }} /> {s.label}: <span className="font-semibold tabular-nums">{s.values[hover] === null ? 'no data' : format(s.values[hover]!)}</span>
                            </p>
                        ))}
                    </Tooltip>
                )}
            </div>
            {series.length > 1 && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]" aria-label="Legend">
                    {series.map((s) => (
                        <li key={s.id} className="flex items-center gap-1">
                            <span className="inline-block w-4 h-[3px] rounded" style={{ background: colours[s.slot] }} /> {s.label} <span className="font-semibold tabular-nums">{last(s) === null ? 'no data' : format(last(s)!)}</span>
                        </li>
                    ))}
                </ul>
            )}
            <TableView caption={`${name}: values`} header={['Period', ...series.map((s) => `${s.label} (${unit})`)]} rows={xLabels.map((label, i) => [label, ...series.map((s) => (s.values[i] === null ? 'no data' : format(s.values[i]!)))])} />
        </div>
    );
}

export interface Bar {
    label: string;
    value: number;
    /** Shown in the tooltip and the table. */
    detail?: string;
    /** Drawn in the second colour and named in the legend. */
    flagged?: boolean;
}

/** A bar chart of one measure. Bars grow from the baseline; a configured limit can be drawn across. */
export function BarChart({ name, bars, unit, format, limit, flaggedLabel, selected, onSelect }: { name: string; bars: Bar[]; unit: string; format: (v: number) => string; limit?: { value: number; label: string }; flaggedLabel?: string; selected?: number | null; onSelect?: (index: number) => void }) {
    const colours = useSeriesColours();
    const [hover, setHover] = useState<number | null>(null);
    if (!bars.length) return <p className="text-muted text-[14px]">No data for this chart in the selected range.</p>;
    const max = Math.max(...bars.map((b) => b.value), limit?.value ?? 0, 1);
    const yMax = max * 1.1;
    const plotW = W - PAD.left - PAD.right;
    const band = plotW / bars.length;
    // A 2 px gap between neighbours; bars never wider than 40.
    const barW = Math.max(1, Math.min(40, band - 2));
    const y = (v: number) => H - PAD.bottom - (v / yMax) * (H - PAD.top - PAD.bottom);
    const cx = (i: number) => PAD.left + band * i + band / 2;
    const anyFlagged = bars.some((b) => b.flagged);
    const everyLabel = bars.length <= 10;
    const active = hover ?? null;
    return (
        <div className="space-y-2">
            <div className="relative">
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-md bg-sunk" role="img" aria-label={`${name}. ${bars.length} bars, from ${format(Math.min(...bars.map((b) => b.value)))} to ${format(Math.max(...bars.map((b) => b.value)))}.${limit ? ` ${limit.label}: ${format(limit.value)}.` : ''}`} onPointerLeave={() => setHover(null)}>
                    {[0, 0.5, 1].map((f) => (
                        <g key={f}>
                            <line x1={PAD.left} y1={y(f * max)} x2={W - PAD.right} y2={y(f * max)} stroke="var(--line)" strokeWidth={1} />
                            <text x={PAD.left - 6} y={y(f * max) + 4} fontSize={11} fill="var(--muted)" textAnchor="end">
                                {format(f * max)}
                            </text>
                        </g>
                    ))}
                    {bars.map((b, i) => {
                        const top = y(b.value);
                        const h = Math.max(0, H - PAD.bottom - top);
                        const r = Math.min(4, barW / 2, h);
                        const left = cx(i) - barW / 2;
                        // Rounded at the data end only; square on the baseline.
                        const d = `M${left},${H - PAD.bottom}V${top + r}Q${left},${top} ${left + r},${top}H${left + barW - r}Q${left + barW},${top} ${left + barW},${top + r}V${H - PAD.bottom}Z`;
                        return (
                            <g key={i}>
                                <path d={d} fill={colours[b.flagged ? 1 : 0]} opacity={active !== null && active !== i ? 0.55 : 1} stroke={selected === i ? 'var(--fg)' : 'none'} strokeWidth={2} />
                                {/* The hit target is the whole band, taller and wider than the bar. */}
                                <rect x={PAD.left + band * i} y={PAD.top} width={band} height={H - PAD.top - PAD.bottom} fill="transparent" onPointerEnter={() => setHover(i)} onClick={onSelect ? () => onSelect(i) : undefined} style={onSelect ? { cursor: 'pointer' } : undefined} />
                                {everyLabel && (
                                    <text x={cx(i)} y={H - 8} fontSize={11} fill="var(--muted)" textAnchor="middle">
                                        {b.label.length > 12 ? `${b.label.slice(0, 11)}.` : b.label}
                                    </text>
                                )}
                                {everyLabel && (
                                    <text x={cx(i)} y={top - 4} fontSize={11} fill="var(--fg)" textAnchor="middle" fontWeight={600}>
                                        {format(b.value)}
                                    </text>
                                )}
                            </g>
                        );
                    })}
                    {!everyLabel && (
                        <>
                            <text x={PAD.left} y={H - 8} fontSize={11} fill="var(--muted)">
                                {bars[0].label}
                            </text>
                            <text x={W - PAD.right} y={H - 8} fontSize={11} fill="var(--muted)" textAnchor="end">
                                {bars[bars.length - 1].label}
                            </text>
                        </>
                    )}
                    {limit && (
                        <>
                            <line x1={PAD.left} y1={y(limit.value)} x2={W - PAD.right} y2={y(limit.value)} stroke="var(--fg)" strokeWidth={1.5} strokeDasharray="6 4" />
                            <text x={W - PAD.right - 2} y={y(limit.value) - 4} fontSize={11} fill="var(--fg)" textAnchor="end">
                                {limit.label} {format(limit.value)}
                            </text>
                        </>
                    )}
                </svg>
                {active !== null && (
                    <Tooltip x={cx(active) / W}>
                        <p className="font-semibold">{bars[active].label}</p>
                        <p className="tabular-nums">{format(bars[active].value)}</p>
                        {bars[active].detail && <p>{bars[active].detail}</p>}
                    </Tooltip>
                )}
            </div>
            {anyFlagged && flaggedLabel && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]" aria-label="Legend">
                    <li className="flex items-center gap-1">
                        <span className="inline-block w-3 h-3 rounded-sm" style={{ background: colours[0] }} /> Within the limit
                    </li>
                    <li className="flex items-center gap-1">
                        <span className="inline-block w-3 h-3 rounded-sm" style={{ background: colours[1] }} /> {flaggedLabel}
                    </li>
                </ul>
            )}
            <TableView caption={`${name}: values`} header={['Item', `Value (${unit})`, 'Note']} rows={bars.map((b) => [b.label, format(b.value), `${b.flagged && flaggedLabel ? `${flaggedLabel}. ` : ''}${b.detail ?? ''}`])} />
        </div>
    );
}
