'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { forwardKinematics } from '../../system-simulation/engine/kinematics';
import { toDeg } from '../../system-simulation/engine/math';
import { GENERIC_SIX_AXIS } from '../../system-simulation/engine/robot';
import { EvidenceChip, PracticeSimulationChip } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { LoadingState } from '../../ui/states';
import { GENERIC_INTERFACE_NOTE, OPERATION_NOTES, SIMULATION_DIFFERENCES } from '../content';
import {
    CELL_PLC_PROJECT_TITLE,
    ENABLING_LABEL,
    MANUAL_JOINT_SPEED,
    MANUAL_LINEAR_SPEED,
    MODE_LABEL,
    SAFETY_NOTICE,
    alarmStatus,
    createMachine,
    filterAlarms,
    formatClock,
    getActiveAlarms,
    getCellIo,
    getCellStatus,
    getEnableInterlock,
    getRobotStatus,
    getWorkflow,
    jogBlockers,
    machineReducer,
    robotEnabled,
    startBlockers,
    type AlarmRecord,
    type AlarmStatus,
    type CellStatus,
    type EnablingState,
    type MachineAction,
    type MachineState,
    type OperatingMode,
    type ProgramState,
    type Severity,
} from '../engine/machine';
import { ROBOT_PROGRAMS } from '../engine/programs';

// The robot is drawn by the System Simulation Lab's viewport: one robot model, one renderer.
const RobotViewport = dynamic(() => import('../../system-simulation/ui/RobotViewport'), { ssr: false, loading: () => <LoadingState label="Loading the 3D view" /> });

const model = GENERIC_SIX_AXIS;
const ALL_JOINT_IDS = model.joints.map((j) => j.id);
const NO_JOINTS: string[] = [];
const moduleLink = (id: string) => DASHBOARD_MODULES.find((m) => m.id === id && m.implementation === 'built' && m.href) ?? null;
const GLOSSARY = moduleLink('glossary');
const SIMULATION_LAB = moduleLink('system-simulation-lab');
const PLC_LAB = moduleLink('control-logic-lab');
const termName = (id: string) => GLOSSARY_TERMS.find((t) => t.id === id)?.term ?? null;

const CELL_TONE: Record<CellStatus, string> = { 'Emergency stop': 'bg-bad-soft text-bad', Fault: 'bg-bad-soft text-bad', Running: 'bg-good-soft text-good', Paused: 'bg-warn-soft text-warn', Ready: 'bg-accent-soft text-accent', 'Not ready': 'bg-warn-soft text-warn' };
const PROGRAM_LABEL: Record<ProgramState, string> = { idle: 'Idle', running: 'Running', paused: 'Paused', stopped: 'Stopped', completed: 'Completed', aborted: 'Aborted' };
const PROGRAM_TONE: Record<ProgramState, string> = { idle: 'bg-sunk text-muted', running: 'bg-good-soft text-good', paused: 'bg-warn-soft text-warn', stopped: 'bg-sunk text-muted', completed: 'bg-accent-soft text-accent', aborted: 'bg-bad-soft text-bad' };
const SEVERITY_LABEL: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
const SEVERITY_TONE: Record<Severity, string> = { critical: 'bg-bad-soft text-bad', high: 'bg-warn-soft text-warn', medium: 'bg-stamp-soft text-stamp', low: 'bg-sunk text-muted' };
const ALARM_STATUS_LABEL: Record<AlarmStatus, string> = { active: 'Active', acknowledged: 'Acknowledged', cleared: 'Cleared, not acknowledged', historical: 'Historical' };
const ALARM_STATUS_TONE: Record<AlarmStatus, string> = { active: 'bg-bad-soft text-bad', acknowledged: 'bg-warn-soft text-warn', cleared: 'bg-accent-soft text-accent', historical: 'bg-sunk text-muted' };
const EVENT_TONE: Record<string, string> = { operation: 'text-muted', safety: 'text-bad', alarm: 'text-warn', plc: 'text-accent' };

type PendantPage = 'overview' | 'joint' | 'cartesian' | 'program' | 'io' | 'alarms';
const PENDANT_PAGES: { id: PendantPage; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'joint', label: 'Joint jog' },
    { id: 'cartesian', label: 'Cartesian jog' },
    { id: 'program', label: 'Program' },
    { id: 'io', label: 'I/O' },
    { id: 'alarms', label: 'Alarms' },
];

type HoldAction = (seconds: number) => MachineAction;
/** One keyboard press of a jog button moves for this long. */
const KEY_STEP_SECONDS = 0.2;

const metres = (v: number) => `${v.toFixed(3)} m`;
const degrees = (rad: number) => `${toDeg(rad).toFixed(1)}°`;

function Panel({ title, children, aside, id }: { title: string; children: ReactNode; aside?: ReactNode; id?: string }) {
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
            <span className="font-semibold tabular-nums text-right min-w-0">{children}</span>
        </div>
    );
}

function Lamp({ on, label, tone = 'good' }: { on: boolean; label: string; tone?: 'good' | 'bad' | 'warn' }) {
    const colour = { good: 'bg-good-soft text-good', bad: 'bg-bad-soft text-bad', warn: 'bg-warn-soft text-warn' }[tone];
    return (
        <span className={`chip ${on ? colour : 'bg-sunk text-muted'}`}>
            {label}: {on ? 'ON' : 'OFF'}
        </span>
    );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (id: T) => void }) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-1">
            {options.map((o) => (
                <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={`btn btn-sm ${value === o.id ? 'btn-primary' : ''}`}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

function Reasons({ title, reasons }: { title: string; reasons: string[] }) {
    if (!reasons.length) return null;
    return (
        <div className="rounded-md bg-warn-soft text-warn p-3 text-[13px]" role="status">
            <p className="font-bold">{title}</p>
            <ul className="list-disc pl-5">
                {reasons.map((r) => (
                    <li key={r}>{r}</li>
                ))}
            </ul>
        </div>
    );
}

/** A jog button: moves while it is held with the pointer; one short step per keyboard press. */
function JogButton({ label, ariaLabel, make, hold, dispatch }: { label: string; ariaLabel: string; make: HoldAction; hold: (action: HoldAction | null) => void; dispatch: Dispatch<MachineAction> }) {
    return (
        <button
            type="button"
            className="btn btn-sm min-w-[44px] min-h-[40px] justify-center select-none touch-none"
            aria-label={ariaLabel}
            onPointerDown={(e) => {
                try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                    // Capture is a convenience; the release handlers below still end the jog.
                }
                hold(make);
            }}
            onPointerUp={() => hold(null)}
            onPointerLeave={() => hold(null)}
            onPointerCancel={() => hold(null)}
            onLostPointerCapture={() => hold(null)}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => {
                // A keyboard press (no pointer) gives one short step.
                if (e.detail === 0) dispatch(make(KEY_STEP_SECONDS));
            }}
        >
            {label}
        </button>
    );
}

function AlarmList({ alarms, selectedId, onSelect }: { alarms: AlarmRecord[]; selectedId: string | null; onSelect: (id: string) => void }) {
    if (!alarms.length) return <p className="text-muted text-[14px]">No alarms match.</p>;
    return (
        <ul className="space-y-1 max-h-[260px] overflow-y-auto">
            {alarms.map((a) => {
                const status = alarmStatus(a);
                return (
                    <li key={a.id}>
                        <button type="button" onClick={() => onSelect(a.id)} aria-pressed={selectedId === a.id} className={`w-full text-left rounded-md bg-sunk p-2 text-[13px] flex flex-wrap items-center gap-2 ${selectedId === a.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                            <span className="font-mono text-muted">{a.id}</span>
                            <span className="font-semibold flex-1 min-w-[140px]">{a.title}</span>
                            <span className={`chip ${SEVERITY_TONE[a.severity]}`}>{SEVERITY_LABEL[a.severity]}</span>
                            <span className={`chip ${ALARM_STATUS_TONE[status]}`}>{ALARM_STATUS_LABEL[status]}</span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}

/* ---------------- Teach pendant ---------------- */

function Pendant({ machine, dispatch, hold, tool }: { machine: MachineState; dispatch: Dispatch<MachineAction>; hold: (action: HoldAction | null) => void; tool: [number, number, number] }) {
    const [page, setPage] = useState<PendantPage>('overview');
    const blockers = jogBlockers(machine);
    const program = ROBOT_PROGRAMS.find((p) => p.id === machine.programId)!;
    const active = getActiveAlarms(machine);
    const io = getCellIo(machine);
    const programBusy = machine.programState === 'running' || machine.programState === 'paused';

    return (
        <Panel title="Teach pendant" id="pendant-title" aside={<span className="chip bg-sunk text-muted">Generic</span>}>
            <div className="rounded-md border border-line p-3 space-y-3">
                <div className="space-y-1">
                    <p className="text-[13px] font-bold">Operating mode</p>
                    <Choice<OperatingMode> label="Operating mode" value={machine.mode} options={[{ id: 'manual', label: 'Manual' }, { id: 'auto', label: 'Automatic' }]} onChange={(m) => dispatch({ type: 'set-mode', mode: m })} />
                    <p className="text-muted text-[13px]">{MODE_LABEL[machine.mode]}</p>
                </div>
                <div className="space-y-1">
                    <p className="text-[13px] font-bold">Enabling switch (three positions)</p>
                    <Choice<EnablingState>
                        label="Enabling switch"
                        value={machine.enabling}
                        options={[{ id: 'released', label: 'Released' }, { id: 'enabled', label: 'Middle' }, { id: 'panic', label: 'Fully pressed' }]}
                        onChange={(s) => dispatch({ type: 'set-enabling', state: s })}
                    />
                    <p className="text-muted text-[13px]">
                        {ENABLING_LABEL[machine.enabling]}. Motion is permitted only in the middle position.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <button
                        type="button"
                        aria-pressed={machine.estopPressed}
                        onClick={() => dispatch({ type: machine.estopPressed ? 'release-estop' : 'press-estop' })}
                        className={`rounded-full w-[84px] h-[84px] shrink-0 border-4 font-extrabold text-[12px] leading-tight ${machine.estopPressed ? 'bg-bad-soft text-bad border-[var(--bad)]' : 'bg-surface text-bad border-[var(--bad)]'}`}
                    >
                        {machine.estopPressed ? 'Release E-stop' : 'Emergency stop'}
                    </button>
                    <p className="text-[13px] flex-1 min-w-[140px]" role="status">
                        {machine.estopPressed ? 'Pressed. Press again to release (twist to release on a real button).' : machine.estopLatched ? 'Released, but still in effect. Press Reset on the HMI.' : 'Not pressed.'}
                    </p>
                </div>
            </div>

            <div role="tablist" aria-label="Pendant pages" className="flex flex-wrap gap-1">
                {PENDANT_PAGES.map((p) => (
                    <button key={p.id} type="button" role="tab" aria-selected={page === p.id} onClick={() => setPage(p.id)} className={`btn btn-sm ${page === p.id ? 'btn-primary' : ''}`}>
                        {p.label}
                        {p.id === 'alarms' && active.length > 0 ? ` (${active.length})` : ''}
                    </button>
                ))}
            </div>

            <div role="tabpanel" aria-label={PENDANT_PAGES.find((p) => p.id === page)!.label} className="rounded-md bg-sunk p-3 space-y-2 min-h-[220px]">
                {page === 'overview' && (
                    <>
                        <Row label="Mode">{MODE_LABEL[machine.mode]}</Row>
                        <Row label="Robot">{getRobotStatus(machine)}</Row>
                        <Row label="Enabling switch">{ENABLING_LABEL[machine.enabling]}</Row>
                        <Row label="Program">{program.name}</Row>
                        <Row label="Program state">{PROGRAM_LABEL[machine.programState]}</Row>
                        <Row label="Tool X / Y / Z">{tool.map((v) => v.toFixed(3)).join(' / ')} m</Row>
                        <Row label="Active alarms">{String(active.length)}</Row>
                        <Row label="Simulated time">{formatClock(machine.clockMs)}</Row>
                    </>
                )}
                {page === 'joint' && (
                    <>
                        <p className="text-[13px] text-muted">
                            Hold a button to move one joint at {toDeg(MANUAL_JOINT_SPEED).toFixed(0)}°/s. <PracticeSimulationChip />
                        </p>
                        {model.joints.map((j, i) => (
                            <div key={j.id} className={`flex items-center gap-2 rounded-md p-1 ${machine.selectedJoint === i ? 'bg-surface' : ''}`}>
                                <button type="button" className="text-left flex-1 min-w-0 text-[13px]" onClick={() => dispatch({ type: 'select-joint', index: i })} aria-pressed={machine.selectedJoint === i}>
                                    <span className="font-semibold block truncate">{j.name}</span>
                                    <span className="text-muted tabular-nums">
                                        {degrees(machine.robot.joints[i])} ({toDeg(j.min).toFixed(0)} to {toDeg(j.max).toFixed(0)})
                                    </span>
                                </button>
                                <JogButton label="-" ariaLabel={`Jog ${j.name} negative`} make={(seconds) => ({ type: 'jog-joint', index: i, direction: -1, seconds })} hold={hold} dispatch={dispatch} />
                                <JogButton label="+" ariaLabel={`Jog ${j.name} positive`} make={(seconds) => ({ type: 'jog-joint', index: i, direction: 1, seconds })} hold={hold} dispatch={dispatch} />
                            </div>
                        ))}
                        <JogButton label="Move to home (hold)" ariaLabel="Move to home, hold to move" make={(seconds) => ({ type: 'move-home', seconds })} hold={hold} dispatch={dispatch} />
                    </>
                )}
                {page === 'cartesian' && (
                    <>
                        <p className="text-[13px] text-muted">
                            Hold a button to move the tool in the base frame at {(MANUAL_LINEAR_SPEED * 1000).toFixed(0)} mm/s. Tool orientation is not held. <PracticeSimulationChip />
                        </p>
                        {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                            <div key={axis} className="flex items-center gap-2">
                                <span className="flex-1 text-[13px]">
                                    <span className="font-semibold">{axis}</span> <span className="text-muted tabular-nums">{metres(tool[i])}</span>
                                </span>
                                <JogButton label={`${axis}-`} ariaLabel={`Jog the tool along ${axis} negative`} make={(seconds) => ({ type: 'jog-cartesian', axis: i as 0 | 1 | 2, direction: -1, seconds })} hold={hold} dispatch={dispatch} />
                                <JogButton label={`${axis}+`} ariaLabel={`Jog the tool along ${axis} positive`} make={(seconds) => ({ type: 'jog-cartesian', axis: i as 0 | 1 | 2, direction: 1, seconds })} hold={hold} dispatch={dispatch} />
                            </div>
                        ))}
                        <JogButton label="Move to home (hold)" ariaLabel="Move to home, hold to move" make={(seconds) => ({ type: 'move-home', seconds })} hold={hold} dispatch={dispatch} />
                    </>
                )}
                {page === 'program' && (
                    <>
                        <label className="block text-[13px] font-bold" htmlFor="pendant-program">
                            Program
                        </label>
                        <select id="pendant-program" className="w-full rounded-md border border-line bg-surface p-2 text-[14px]" value={machine.programId} disabled={programBusy} onChange={(e) => dispatch({ type: 'select-program', id: e.target.value })}>
                            {ROBOT_PROGRAMS.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </select>
                        <p className="text-[13px] text-muted">{program.description}</p>
                        <ol className="text-[13px] space-y-0.5">
                            {program.steps.map((s, i) => {
                                const current = programBusy && machine.programStep === i;
                                return (
                                    <li key={i} className={`rounded px-2 py-0.5 ${current ? 'bg-accent-soft text-accent font-semibold' : ''}`} aria-current={current ? 'step' : undefined}>
                                        {i + 1}. {s.label}
                                    </li>
                                );
                            })}
                        </ol>
                        <label className="block text-[13px] font-bold" htmlFor="pendant-speed">
                            Speed override: {machine.speedPercent} %
                        </label>
                        <input id="pendant-speed" type="range" min={25} max={100} step={5} value={machine.speedPercent} onChange={(e) => dispatch({ type: 'set-speed', percent: Number(e.target.value) })} className="w-full" />
                        <Row label="Cycles completed">{String(machine.cyclesCompleted)}</Row>
                    </>
                )}
                {page === 'io' && (
                    <>
                        <p className="text-[13px] text-muted">Signals of the cell PLC program &quot;{CELL_PLC_PROJECT_TITLE}&quot;.</p>
                        <table className="w-full text-[13px]">
                            <caption className="sr-only">PLC inputs and outputs</caption>
                            <thead>
                                <tr className="text-left text-muted">
                                    <th scope="col" className="font-semibold">Signal</th>
                                    <th scope="col" className="font-semibold">Kind</th>
                                    <th scope="col" className="font-semibold text-right">State</th>
                                </tr>
                            </thead>
                            <tbody>
                                {io.map((p) => (
                                    <tr key={p.name} title={p.description}>
                                        <td className="font-mono break-all">{p.name}</td>
                                        <td className="text-muted">{p.kind === 'input' ? 'Input' : 'Output'}</td>
                                        <td className={`text-right font-semibold ${p.value === true ? 'text-good' : 'text-muted'}`}>{p.value === true ? 'TRUE' : 'FALSE'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </>
                )}
                {page === 'alarms' && (
                    <>
                        <p className="text-[13px] text-muted">Newest first. Acknowledge alarms on the HMI or in the alarm panel below.</p>
                        <ul className="space-y-1 text-[13px] max-h-[260px] overflow-y-auto">
                            {filterAlarms(machine).map((a) => (
                                <li key={a.id} className="flex flex-wrap gap-2 items-center">
                                    <span className="font-mono text-muted">{formatClock(a.raisedAtMs)}</span>
                                    <span className="flex-1 min-w-[120px]">{a.title}</span>
                                    <span className={`chip ${ALARM_STATUS_TONE[alarmStatus(a)]}`}>{ALARM_STATUS_LABEL[alarmStatus(a)]}</span>
                                </li>
                            ))}
                            {machine.alarms.length === 0 && <li className="text-muted">No alarms have been raised.</li>}
                        </ul>
                    </>
                )}
            </div>
            {(page === 'joint' || page === 'cartesian') && <Reasons title="Jogging is not possible now" reasons={blockers} />}
        </Panel>
    );
}

/* ---------------- Cell HMI ---------------- */

function Hmi({ machine, dispatch }: { machine: MachineState; dispatch: Dispatch<MachineAction> }) {
    const cell = getCellStatus(machine);
    const interlock = getEnableInterlock(machine);
    const active = getActiveAlarms(machine);
    const unacknowledged = machine.alarms.filter((a) => a.acknowledgedAtMs === null).length;
    const blockers = startBlockers(machine);
    const canPause = machine.programState === 'running';

    return (
        <Panel title="Cell HMI" id="hmi-title" aside={<span className={`chip ${CELL_TONE[cell]}`}>{cell}</span>}>
            <div className="space-y-1" role="status" aria-label="Cell status">
                <Row label="Cell">{cell}</Row>
                <Row label="Robot">{getRobotStatus(machine)}</Row>
                <Row label="Mode">{MODE_LABEL[machine.mode]}</Row>
                <Row label="Program">{PROGRAM_LABEL[machine.programState]}</Row>
                <Row label="Cell PLC">{machine.plc.status === 'running' ? `RUN, scan ${machine.plc.scan}` : 'STOP'}</Row>
                <Row label="Active alarms">{String(active.length)}</Row>
            </div>
            <div className="flex flex-wrap gap-1">
                <Lamp on={robotEnabled(machine)} label="Robot enable" />
                <Lamp on={machine.plc.outputs.CellRunningLamp === true} label="Running lamp" />
                <Lamp on={machine.plc.outputs.FaultLamp === true} label="Fault lamp" tone="bad" />
            </div>

            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Cell commands">
                <button type="button" className="btn btn-primary justify-center" onClick={() => dispatch({ type: 'start' })}>
                    {machine.programState === 'paused' ? 'Resume' : 'Start'}
                </button>
                <button type="button" className="btn justify-center" onClick={() => dispatch({ type: 'pause' })} disabled={!canPause}>
                    Pause
                </button>
                <button type="button" className="btn justify-center" onClick={() => dispatch({ type: 'stop' })}>
                    Stop
                </button>
                <button type="button" className="btn justify-center" onClick={() => dispatch({ type: 'reset' })}>
                    Reset
                </button>
                <button type="button" className="btn justify-center col-span-2" onClick={() => dispatch({ type: 'acknowledge-all' })} disabled={unacknowledged === 0}>
                    Acknowledge alarms ({unacknowledged})
                </button>
            </div>
            <p className="text-muted text-[13px]">Reset clears a released emergency stop or a removed fault. It never starts motion. Acknowledge records that you have seen an alarm; it does not remove the cause.</p>

            {machine.refusal && <Reasons title={`${{ jog: 'Movement', start: 'Start', mode: 'Mode change', reset: 'Reset' }[machine.refusal.command]} refused`} reasons={machine.refusal.reasons} />}
            {!machine.refusal && machine.mode === 'auto' && machine.programState !== 'running' && blockers.length > 0 && <Reasons title="Start is not possible now" reasons={blockers} />}

            <div className="space-y-1">
                <p className="text-[13px] font-bold">Robot enable permissives (cell PLC)</p>
                <ul className="text-[13px] space-y-0.5">
                    {interlock.conditions.map((c) => (
                        <li key={c.label} className="flex justify-between gap-2">
                            <span>{c.label}</span>
                            <span className={`font-semibold ${c.satisfied ? 'text-good' : 'text-bad'}`}>{c.satisfied ? 'OK' : 'Missing'}</span>
                        </li>
                    ))}
                </ul>
                <p className="text-[13px] text-muted" role="status">
                    {interlock.reason}
                </p>
            </div>

            <div className="space-y-2 rounded-md border border-line p-3">
                <p className="text-[13px] font-bold">Simulated cell conditions</p>
                <p className="text-muted text-[13px]">These switches stand in for the real devices of a cell, so that you can cause each condition.</p>
                <div className="grid gap-1">
                    <button type="button" className="btn btn-sm justify-between" aria-pressed={!machine.guardDoorClosed} onClick={() => dispatch({ type: 'set-condition', name: 'guardDoorClosed', value: !machine.guardDoorClosed })}>
                        <span>Guard door</span>
                        <span className={machine.guardDoorClosed ? 'text-good' : 'text-bad'}>{machine.guardDoorClosed ? 'Closed' : 'Open'}</span>
                    </button>
                    <button type="button" className="btn btn-sm justify-between" aria-pressed={!machine.airPressureOk} onClick={() => dispatch({ type: 'set-condition', name: 'airPressureOk', value: !machine.airPressureOk })}>
                        <span>Air pressure</span>
                        <span className={machine.airPressureOk ? 'text-good' : 'text-bad'}>{machine.airPressureOk ? 'Present' : 'Low'}</span>
                    </button>
                    <button type="button" className="btn btn-sm justify-between" aria-pressed={machine.overload} onClick={() => dispatch({ type: 'set-condition', name: 'overload', value: !machine.overload })}>
                        <span>Motor overload fault</span>
                        <span className={machine.overload ? 'text-bad' : 'text-good'}>{machine.overload ? 'Present' : machine.overloadLatched ? 'Removed, not reset' : 'None'}</span>
                    </button>
                    <button type="button" className="btn btn-sm justify-between" aria-pressed={machine.plc.status !== 'running'} onClick={() => dispatch({ type: 'set-plc-running', running: machine.plc.status !== 'running' })}>
                        <span>Cell PLC</span>
                        <span className={machine.plc.status === 'running' ? 'text-good' : 'text-bad'}>{machine.plc.status === 'running' ? 'RUN' : 'STOP'}</span>
                    </button>
                </div>
            </div>
        </Panel>
    );
}

/* ---------------- Alarms and events ---------------- */

function AlarmPanel({ machine, dispatch }: { machine: MachineState; dispatch: Dispatch<MachineAction> }) {
    const [severity, setSeverity] = useState<Severity | 'all'>('all');
    const [status, setStatus] = useState<AlarmStatus | 'all'>('all');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const alarms = filterAlarms(machine, { severity: severity === 'all' ? null : severity, status: status === 'all' ? null : status });
    const selected = machine.alarms.find((a) => a.id === selectedId) ?? null;

    return (
        <Panel title="Alarms" id="alarms-title" aside={<span className="chip bg-sunk text-muted">{machine.alarms.length} recorded</span>}>
            <div className="flex flex-wrap gap-3">
                <label className="text-[13px] font-semibold flex items-center gap-1">
                    Severity
                    <select className="rounded-md border border-line bg-surface p-1 text-[13px]" value={severity} onChange={(e) => setSeverity(e.target.value as Severity | 'all')}>
                        <option value="all">All</option>
                        {(Object.keys(SEVERITY_LABEL) as Severity[]).map((s) => (
                            <option key={s} value={s}>
                                {SEVERITY_LABEL[s]}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="text-[13px] font-semibold flex items-center gap-1">
                    Status
                    <select className="rounded-md border border-line bg-surface p-1 text-[13px]" value={status} onChange={(e) => setStatus(e.target.value as AlarmStatus | 'all')}>
                        <option value="all">All</option>
                        {(Object.keys(ALARM_STATUS_LABEL) as AlarmStatus[]).map((s) => (
                            <option key={s} value={s}>
                                {ALARM_STATUS_LABEL[s]}
                            </option>
                        ))}
                    </select>
                </label>
            </div>
            {machine.alarms.length === 0 ? <p className="text-muted text-[14px]">No alarms have been raised.</p> : <AlarmList alarms={alarms} selectedId={selectedId} onSelect={setSelectedId} />}
            {selected && (
                <div className="rounded-md border border-line p-3 space-y-1 text-[13px]" role="region" aria-label="Alarm detail">
                    <p className="font-bold text-[14px]">
                        {selected.id} {selected.title}
                    </p>
                    <p>{selected.description}</p>
                    <Row label="Severity">{SEVERITY_LABEL[selected.severity]}</Row>
                    <Row label="Status">{ALARM_STATUS_LABEL[alarmStatus(selected)]}</Row>
                    <Row label="Trigger">{selected.trigger}</Row>
                    <Row label="Raised">{formatClock(selected.raisedAtMs)}</Row>
                    <Row label="Acknowledged">{selected.acknowledgedAtMs === null ? 'Not yet' : formatClock(selected.acknowledgedAtMs)}</Row>
                    <Row label="Condition cleared">{selected.clearedAtMs === null ? 'Still present' : formatClock(selected.clearedAtMs)}</Row>
                    <button type="button" className="btn btn-sm" disabled={selected.acknowledgedAtMs !== null} onClick={() => dispatch({ type: 'acknowledge', id: selected.id })}>
                        Acknowledge this alarm
                    </button>
                </div>
            )}
        </Panel>
    );
}

function EventLog({ machine }: { machine: MachineState }) {
    const events = [...machine.events].reverse();
    return (
        <Panel title="Event log" id="events-title" aside={<span className="chip bg-sunk text-muted">{formatClock(machine.clockMs)}</span>}>
            <p className="text-muted text-[13px]">Newest first. Times are simulated seconds since the simulation started or was reset.</p>
            {events.length === 0 ? (
                <p className="text-muted text-[14px]">Nothing has happened yet.</p>
            ) : (
                <ol className="space-y-0.5 text-[13px] max-h-[320px] overflow-y-auto" aria-label="Events">
                    {events.map((e, i) => (
                        <li key={events.length - i} className="flex gap-2">
                            <span className="font-mono text-muted shrink-0">{formatClock(e.atMs)}</span>
                            <span className={`shrink-0 font-semibold capitalize ${EVENT_TONE[e.kind]}`}>{e.kind}</span>
                            <span className="min-w-0">{e.message}</span>
                        </li>
                    ))}
                </ol>
            )}
        </Panel>
    );
}

/* ---------------- The lab ---------------- */

/** Machine Operation Lab (Timeline Task 11): teach pendant, operating modes, simulated safety states, cell HMI and alarms. */
export function MachineOperationLab() {
    const [machine, dispatch] = useReducer(machineReducer, undefined, createMachine);
    const [cameraKey, setCameraKey] = useState(0);
    const [holding, setHolding] = useState(false);
    const holdRef = useRef<HoldAction | null>(null);
    const { mode, setTopic } = useModuleShell();

    const hold = (action: HoldAction | null) => {
        holdRef.current = action;
        setHolding(action !== null);
    };

    // Simulated time. Smooth frames while something moves; a slow clock otherwise, so that
    // the PLC keeps scanning and the event times keep advancing.
    const smooth = machine.programState === 'running' || holding;
    useEffect(() => {
        if (!smooth) {
            const timer = setInterval(() => dispatch({ type: 'tick', seconds: 0.2 }), 200);
            return () => clearInterval(timer);
        }
        let frame = 0;
        let last = performance.now();
        const loop = (now: number) => {
            const seconds = (now - last) / 1000;
            last = now;
            if (seconds > 0) {
                dispatch({ type: 'tick', seconds });
                if (holdRef.current) dispatch(holdRef.current(seconds));
            }
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frame);
    }, [smooth]);

    // A jog never continues when the window loses focus.
    useEffect(() => {
        const release = () => {
            holdRef.current = null;
            setHolding(false);
        };
        window.addEventListener('blur', release);
        return () => window.removeEventListener('blur', release);
    }, []);

    const fk = useMemo(() => forwardKinematics(model, machine.robot.joints), [machine.robot.joints]);
    const cell = getCellStatus(machine);
    const stopped = machine.estopLatched || machine.overloadLatched;
    const workflow = getWorkflow(machine);
    const nextStep = workflow.find((w) => !w.done) ?? null;

    const topic = machine.estopLatched ? 'Emergency stop' : machine.mode === 'auto' && !machine.guardDoorClosed ? 'Interlock' : machine.mode === 'manual' ? 'Enabling switch' : 'Robot cell';
    useEffect(() => {
        setTopic(topic);
        return () => setTopic(null);
    }, [topic, setTopic]);

    return (
        <div className="space-y-4">
            <header className="card p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-extrabold text-[22px] flex-1 min-w-[200px]">Machine Operation Lab</h1>
                    <PracticeSimulationChip />
                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'reset-simulation' })}>
                        Reset simulation
                    </button>
                </div>
                <div className="flex flex-wrap items-center gap-2" role="status" aria-label="Machine state">
                    <span className="text-[14px] font-semibold">Robot cell 1</span>
                    <span className={`chip ${CELL_TONE[cell]}`}>{cell}</span>
                    <span className="chip bg-sunk text-muted">{MODE_LABEL[machine.mode]}</span>
                    <span className={`chip ${PROGRAM_TONE[machine.programState]}`}>Program: {PROGRAM_LABEL[machine.programState]}</span>
                    <span className="text-[14px] text-muted">{getRobotStatus(machine)}</span>
                </div>
                <p className="rounded-md bg-warn-soft text-warn p-3 text-[13px] font-semibold">{SAFETY_NOTICE}</p>
                <p className="text-muted text-[13px]">
                    {GENERIC_INTERFACE_NOTE} The robot is the model of the System Simulation Lab and the cell controller runs the &quot;{CELL_PLC_PROJECT_TITLE}&quot; program of the Control Logic Lab.
                </p>
            </header>

            <details className="card p-4" open={mode === 'learn'}>
                <summary className="font-extrabold text-[16px] cursor-pointer">Concepts for this lab</summary>
                <div className="grid gap-3 md:grid-cols-2 mt-3">
                    {OPERATION_NOTES.map((n) => {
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
                <div className="mt-3 space-y-1">
                    <p className="font-bold text-[14px]">How this simulation differs from a real robot cell</p>
                    <ul className="list-disc pl-5 text-[13px] space-y-0.5">
                        {SIMULATION_DIFFERENCES.map((d) => (
                            <li key={d}>{d}</li>
                        ))}
                    </ul>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                    {[GLOSSARY, SIMULATION_LAB, PLC_LAB].map(
                        (m) =>
                            m?.href && (
                                <Link key={m.id} href={m.href} className="btn btn-sm">
                                    <Glyph e={m.icon} size={16} /> Open {m.name}
                                </Link>
                            )
                    )}
                </div>
            </details>

            <Panel title="Guided workflow" id="workflow-title" aside={<span className="chip bg-sunk text-muted">{workflow.filter((w) => w.done).length} of {workflow.length} done</span>}>
                {nextStep ? (
                    <p className="text-[14px]" role="status">
                        <span className="font-bold">Next: {nextStep.title}. </span>
                        {nextStep.detail}
                    </p>
                ) : (
                    <p className="text-[14px]" role="status">
                        <span className="font-bold">Workflow complete. </span>Demonstrated in simulation. Not a licence or authorisation.
                    </p>
                )}
                <details open={mode === 'learn'}>
                    <summary className="text-[13px] font-semibold cursor-pointer">All steps</summary>
                    <ol className="mt-2 grid gap-1 md:grid-cols-2 text-[13px]">
                        {workflow.map((w, i) => (
                            <li key={w.id} className={`rounded-md p-2 ${w.done ? 'bg-good-soft' : w === nextStep ? 'bg-accent-soft' : 'bg-sunk'}`}>
                                <span className="font-semibold">
                                    {i + 1}. {w.title}
                                </span>{' '}
                                <span className={w.done ? 'text-good font-semibold' : 'text-muted'}>{w.done ? 'Done' : w === nextStep ? 'Next' : 'To do'}</span>
                                <span className="block text-muted">{w.detail}</span>
                            </li>
                        ))}
                    </ol>
                </details>
                <p className="text-muted text-[13px]">Progress is kept only while this page is open. It is not saved and is not a result or a grade.</p>
            </Panel>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)_minmax(0,340px)] items-start">
                <Pendant machine={machine} dispatch={dispatch} hold={hold} tool={fk.position} />
                <div className="space-y-4 min-w-0 md:col-span-2 xl:col-span-1 md:order-last xl:order-none">
                    <Panel title="Robot cell" id="cell-title" aside={<span className={`chip ${CELL_TONE[cell]}`}>{cell}</span>}>
                        <RobotViewport frames={fk.frames} warningJointIds={stopped ? ALL_JOINT_IDS : NO_JOINTS} target={null} targetReachable={null} workspace={null} cameraResetKey={cameraKey} />
                        <div className="flex flex-wrap items-center gap-2">
                            <Lamp on={machine.estopLatched} label="Emergency stop" tone="bad" />
                            <Lamp on={!machine.guardDoorClosed} label="Guard door open" tone="warn" />
                            <Lamp on={robotEnabled(machine)} label="Robot enable" />
                            <button type="button" className="btn btn-sm ml-auto" onClick={() => setCameraKey((k) => k + 1)}>
                                Reset view
                            </button>
                        </div>
                        <p className="text-muted text-[13px]">Drag to rotate, scroll or pinch to zoom. Joints are drawn in the warning colour while the robot is stopped by an emergency stop or a fault.</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1">
                            {model.joints.map((j, i) => (
                                <Row key={j.id} label={j.name.split(' ')[0]}>
                                    {degrees(machine.robot.joints[i])}
                                </Row>
                            ))}
                        </div>
                        <Row label="Tool position X / Y / Z">{fk.position.map(metres).join(' / ')}</Row>
                    </Panel>
                </div>
                <Hmi machine={machine} dispatch={dispatch} />
            </div>

            <div className="grid gap-4 lg:grid-cols-2 items-start">
                <AlarmPanel machine={machine} dispatch={dispatch} />
                <EventLog machine={machine} />
            </div>
        </div>
    );
}
