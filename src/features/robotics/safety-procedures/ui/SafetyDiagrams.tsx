'use client';

import type { MouseEvent, ReactNode } from 'react';
import { forwardKinematics } from '../../system-simulation/engine/kinematics';
import { origin } from '../../system-simulation/engine/math';
import { GENERIC_SIX_AXIS } from '../../system-simulation/engine/robot';
import { curtainEvaluation, estopChainHealthy, getCellStatus, isRobotEnabled, isRunning, resetRefusals, scannerZone, type SafetyCellState } from '../engine/cell';
import { ACCESS_OPENING, CELL, CURTAIN, ESTOP_DEVICES, FENCES, LOADING_OPENING, beamHeights, fieldPolygon, getMount, type CoverageResult } from '../engine/devices';
import type { Point } from '../engine/geometry';

/**
 * Drawings of the practice cell. They show the state the engine calculated; nothing here
 * decides a detection or a stop.
 */

const VIEW = CELL.view;
const W = VIEW.maxX - VIEW.minX;
const H = VIEW.maxY - VIEW.minY;
const X = (x: number) => x - VIEW.minX;
const Y = (y: number) => VIEW.maxY - y;
const points = (list: Point[]) => list.map((p) => `${X(p.x).toFixed(3)},${Y(p.y).toFixed(3)}`).join(' ');

/** Top view of the cell: fences, openings, scanner fields, robot, test object. Click to place the test object. */
export function FloorPlan({ cell, coverage, showCoverage, onPlace }: { cell: SafetyCellState; coverage: CoverageResult | null; showCoverage: boolean; onPlace: (p: Point) => void }) {
    const zone = scannerZone(cell);
    const mount = getMount(cell.scanner);
    const curtain = curtainEvaluation(cell);
    const stopped = cell.machine.estopLatched || cell.protectiveLatched;
    const base = CELL.robotBase;
    // The robot of the System Simulation Lab seen from above; its forward axis points to the access corridor.
    const arm = forwardKinematics(GENERIC_SIX_AXIS, cell.machine.robot.joints).frames.map((frame) => {
        const o = origin(frame);
        return { x: base.x + o[1], y: base.y - o[0] };
    });
    const place = (e: MouseEvent<SVGSVGElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        onPlace({ x: VIEW.minX + ((e.clientX - box.left) / box.width) * W, y: VIEW.maxY - ((e.clientY - box.top) / box.height) * H });
    };
    const curtainColour = curtain.status === 'clear' ? 'var(--good)' : 'var(--bad)';
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-md bg-sunk cursor-crosshair" style={{ aspectRatio: `${W} / ${H}`, maxHeight: 560 }} role="img" aria-label={`Floor plan of the practice cell. Scanner: ${zone === 'clear' ? 'fields clear' : `${zone} field entered`}. Light curtain: ${curtain.status}. Robot: ${isRunning(cell) ? 'moving' : 'stopped'}.`} onClick={place}>
            {/* Cell floor */}
            <rect x={X(0)} y={Y(CELL.depth)} width={CELL.width} height={CELL.depth} fill="var(--surface)" opacity={0.6} />
            {/* Scanner fields */}
            {cell.scanner.showWarning && <polygon points={points(fieldPolygon(cell.scanner, 'warning'))} fill="var(--warn)" fillOpacity={zone === 'warning' ? 0.4 : 0.16} stroke="var(--warn)" strokeWidth={0.02} strokeDasharray="0.08 0.06" />}
            {cell.scanner.showProtective && <polygon points={points(fieldPolygon(cell.scanner, 'protective'))} fill="var(--bad)" fillOpacity={zone === 'protective' ? 0.45 : 0.18} stroke="var(--bad)" strokeWidth={0.025} />}
            {/* Robot movement zone */}
            <circle cx={X(base.x)} cy={Y(base.y)} r={CELL.robotZoneRadius} fill="none" stroke="var(--muted)" strokeWidth={0.02} strokeDasharray="0.1 0.08" />
            {/* Undetected route found by the coverage check */}
            {showCoverage && coverage && !coverage.covered && <polyline points={points(coverage.path)} fill="none" stroke="var(--stamp)" strokeWidth={0.05} strokeDasharray="0.12 0.08" />}
            {/* Fences and openings */}
            {FENCES.map((f, i) => (
                <line key={i} x1={X(f.a.x)} y1={Y(f.a.y)} x2={X(f.b.x)} y2={Y(f.b.y)} stroke="var(--fg)" strokeWidth={0.07} strokeLinecap="round" />
            ))}
            <line x1={X(ACCESS_OPENING.a.x)} y1={Y(0)} x2={X(ACCESS_OPENING.b.x)} y2={Y(0)} stroke="var(--muted)" strokeWidth={0.02} strokeDasharray="0.06 0.06" />
            {/* Light curtain across the loading opening */}
            <line x1={X(0)} y1={Y(LOADING_OPENING.a.y)} x2={X(0)} y2={Y(LOADING_OPENING.b.y)} stroke={curtainColour} strokeWidth={0.06} strokeDasharray={cell.curtain.active ? undefined : '0.08 0.08'} />
            <rect x={X(0) - 0.09} y={Y(LOADING_OPENING.b.y) - 0.09} width={0.18} height={0.18} fill={curtainColour} />
            <rect x={X(0) - 0.09} y={Y(LOADING_OPENING.a.y) - 0.09} width={0.18} height={0.18} fill={curtainColour} />
            {cell.probe.inserted && <circle cx={X(0)} cy={Y((LOADING_OPENING.a.y + LOADING_OPENING.b.y) / 2)} r={0.12} fill="var(--stamp)" />}
            {/* Robot */}
            <polyline points={points(arm)} fill="none" stroke={stopped ? 'var(--bad)' : 'var(--accent)'} strokeWidth={0.12} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={X(base.x)} cy={Y(base.y)} r={0.2} fill={stopped ? 'var(--bad)' : 'var(--accent)'} />
            <circle cx={X(arm[arm.length - 1].x)} cy={Y(arm[arm.length - 1].y)} r={0.08} fill="var(--stamp)" />
            {/* Scanner */}
            <circle cx={X(mount.position.x)} cy={Y(mount.position.y)} r={0.12} fill="var(--warn)" stroke="var(--fg)" strokeWidth={0.02} />
            <line x1={X(mount.position.x)} y1={Y(mount.position.y)} x2={X(mount.position.x + 0.3 * Math.cos(mount.heading))} y2={Y(mount.position.y + 0.3 * Math.sin(mount.heading))} stroke="var(--fg)" strokeWidth={0.03} />
            {/* Emergency stops */}
            {ESTOP_DEVICES.map((d) => (
                <g key={d.id}>
                    <rect x={X(d.position.x) - 0.14} y={Y(d.position.y) - 0.14} width={0.28} height={0.28} rx={0.04} fill="var(--warn)" />
                    <circle cx={X(d.position.x)} cy={Y(d.position.y)} r={cell.estops[d.id] ? 0.07 : 0.1} fill="var(--bad)" stroke={cell.estops[d.id] ? 'var(--fg)' : 'none'} strokeWidth={0.03} />
                </g>
            ))}
            {/* Test object */}
            {cell.object.present && <circle cx={X(cell.object.position.x)} cy={Y(cell.object.position.y)} r={cell.object.radius} fill="var(--stamp)" fillOpacity={0.85} stroke="var(--fg)" strokeWidth={0.03} />}
            {/* Labels */}
            <g fontSize={0.2} fill="var(--muted)" fontWeight={600}>
                <text x={X(3)} y={Y(-0.25)} textAnchor="middle">
                    Access opening
                </text>
                <text x={X(0.15)} y={Y(3.0)}>Loading opening</text>
                <text x={X(3)} y={Y(4.75)} textAnchor="middle">
                    Robot movement zone
                </text>
                <text x={X(mount.position.x + 0.2)} y={Y(mount.position.y) - 0.12}>
                    Scanner
                </text>
            </g>
        </svg>
    );
}

/** Front view of the loading opening: transmitter, receiver, beams and the test object. */
export function CurtainView({ cell }: { cell: SafetyCellState }) {
    const evaluation = curtainEvaluation(cell);
    const beams = beamHeights(cell.curtain);
    const margin = 0.25;
    const w = CURTAIN.width + margin * 2;
    const h = CURTAIN.openingHeight + 0.15;
    const y = (z: number) => CURTAIN.openingHeight - z + 0.05;
    const interrupted = new Set(evaluation.interruptedBeams);
    const cx = margin + CURTAIN.width / 2;
    return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full rounded-md bg-sunk" style={{ aspectRatio: `${w} / ${h}`, maxHeight: 420 }} role="img" aria-label={`Front view of the light curtain. ${beams.length} beams, ${cell.curtain.active ? (evaluation.status === 'interrupted' ? `${evaluation.interruptedBeams.length} interrupted` : 'all clear') : 'switched off'}.${evaluation.undetectedIntrusion && cell.curtain.active ? ' The test object is in the opening but not detected.' : ''}`}>
            <line x1={0} y1={y(0)} x2={w} y2={y(0)} stroke="var(--muted)" strokeWidth={0.02} />
            {cell.curtain.active &&
                beams.map((z, i) =>
                    interrupted.has(i) ? (
                        <line key={i} x1={margin} y1={y(z)} x2={cx - Math.sqrt(Math.max(0, (cell.probe.diameter / 2) ** 2 - (z - cell.probe.height) ** 2))} y2={y(z)} stroke="var(--bad)" strokeWidth={0.008} />
                    ) : (
                        <line key={i} x1={margin} y1={y(z)} x2={margin + CURTAIN.width} y2={y(z)} stroke="var(--good)" strokeWidth={0.006} opacity={0.8} />
                    )
                )}
            {/* Transmitter and receiver */}
            <rect x={margin - 0.09} y={y(CURTAIN.protectedTop + 0.05)} width={0.09} height={CURTAIN.protectedTop - CURTAIN.lowestBeam + 0.1} fill={cell.curtain.active ? 'var(--accent)' : 'var(--muted)'} />
            <rect x={margin + CURTAIN.width} y={y(CURTAIN.protectedTop + 0.05)} width={0.09} height={CURTAIN.protectedTop - CURTAIN.lowestBeam + 0.1} fill={cell.curtain.active ? 'var(--accent)' : 'var(--muted)'} />
            {cell.probe.inserted && <circle cx={cx} cy={y(cell.probe.height)} r={cell.probe.diameter / 2} fill="var(--stamp)" stroke="var(--fg)" strokeWidth={0.006} />}
            {!cell.probe.inserted && <circle cx={cx} cy={y(cell.probe.height)} r={cell.probe.diameter / 2} fill="none" stroke="var(--stamp)" strokeWidth={0.008} strokeDasharray="0.02 0.02" />}
            <g fontSize={0.075} fill="var(--muted)" fontWeight={600}>
                <text x={0.01} y={0.1}>
                    Transmitter
                </text>
                <text x={w - 0.01} y={0.1} textAnchor="end">
                    Receiver
                </text>
            </g>
        </svg>
    );
}

function Block({ title, state, tone, children }: { title: string; state: string; tone: 'good' | 'bad' | 'warn' | 'muted'; children?: ReactNode }) {
    const colour = { good: 'bg-good-soft text-good', bad: 'bg-bad-soft text-bad', warn: 'bg-warn-soft text-warn', muted: 'bg-sunk text-muted' }[tone];
    return (
        <div className="rounded-md border border-line p-3 min-w-[150px] flex-1 space-y-1">
            <p className="text-[13px] font-bold">{title}</p>
            <p className={`chip ${colour}`}>{state}</p>
            {children}
        </div>
    );
}

const Arrow = () => (
    <span className="self-center text-muted font-bold px-1 hidden md:inline" aria-hidden="true">
        &rarr;
    </span>
);

/** The emergency-stop chain as blocks: inputs, chain, safety logic, cell PLC, machine, reset conditions. */
export function ChainDiagram({ cell }: { cell: SafetyCellState }) {
    const healthy = estopChainHealthy(cell);
    const latched = cell.machine.estopLatched;
    const enabled = isRobotEnabled(cell);
    const refusals = resetRefusals(cell);
    return (
        <div className="space-y-3" role="group" aria-label="Emergency-stop chain">
            <div className="flex flex-col md:flex-row gap-2">
                <Block title="1. Emergency-stop inputs" state={healthy ? 'All released' : 'Pressed'} tone={healthy ? 'good' : 'bad'}>
                    <ul className="text-[13px]">
                        {ESTOP_DEVICES.map((d) => (
                            <li key={d.id}>
                                {d.name}: <span className={`font-semibold ${cell.estops[d.id] ? 'text-bad' : 'text-good'}`}>{cell.estops[d.id] ? 'pressed' : 'released'}</span>
                            </li>
                        ))}
                    </ul>
                </Block>
                <Arrow />
                <Block title="2. Chain" state={healthy ? 'Closed' : 'Open'} tone={healthy ? 'good' : 'bad'}>
                    <p className="text-[13px] text-muted">The devices are in series: one pressed button opens the chain.</p>
                </Block>
                <Arrow />
                <Block title="3. Simulated safety logic" state={latched ? 'Stop latched' : 'No stop'} tone={latched ? 'bad' : 'good'}>
                    <p className="text-[13px] text-muted">An open chain latches the stop. The latch stays when the chain closes again.</p>
                </Block>
                <Arrow />
                <Block title="4. Safety-state evaluation" state={enabled ? 'Robot enable ON' : 'Robot enable OFF'} tone={enabled ? 'good' : 'muted'}>
                    <p className="text-[13px] text-muted">The cell PLC enables the robot only with every permissive present and a start.</p>
                </Block>
                <Arrow />
                <Block title="5. Machine response" state={isRunning(cell) ? 'Robot moving' : latched ? 'Motion inhibited' : 'Robot stopped'} tone={isRunning(cell) ? 'good' : latched ? 'bad' : 'muted'}>
                    <p className="text-[13px] text-muted">Cell status: {getCellStatus(cell)}.</p>
                </Block>
            </div>
            <div className="rounded-md bg-sunk p-3 text-[13px]">
                <p className="font-bold">6. Reset conditions</p>
                {refusals.length === 0 ? (
                    <p>{latched || cell.protectiveLatched ? 'Every device is healthy: Reset would be accepted. It clears the latch and starts nothing.' : 'Nothing is latched.'}</p>
                ) : (
                    <ul className="list-disc pl-5">
                        {refusals.map((r) => (
                            <li key={r}>{r}</li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
