/**
 * Task 14 Monitoring & Data Lab: data collection from the practice robot cell. A pure reducer.
 *
 * Nothing is simulated here. The cell is the engine of the other labs:
 *   - robot, cell PLC, machine alarms and their life cycle : Machine Operation engine
 *   - production cycles, stops, reset and return to home   : Safety & Procedures cell
 *   - timestamped signal history                           : Test & Measurement recorder
 * This file watches that cell while it runs and writes down what a monitoring system would:
 * when production ran and when it did not, each production cycle, and the state changes.
 * The alarm log is NOT copied: it is read from the machine engine's own alarm records.
 *
 * Two things the cell has no model for are added as explicit, simulated conditions:
 *   - a quality fault: while it is on, every completed unit is counted as rejected;
 *   - a planned stop: time in it is not planned production time.
 * All times are simulated milliseconds. Everything is a Practice simulation.
 */

import { getActiveAlarms, machineReducer, createMachine, type AlarmRecord } from '../../machine-operation/engine/machine';
import { ROBOT_PROGRAMS } from '../../machine-operation/engine/programs';
import { cellReducer, createSafetyCell, getCellStatus, isRunning, type CellAction, type SafetyCellState } from '../../safety-procedures/engine/cell';
import { robotCellSignals } from '../../test-measurement/engine/cellSignals';
import { createRecorder, record, type Recorder } from '../../test-measurement/engine/signals';

export const CELL_ID = 'cell-1';
export const CELL_NAME = 'Practice robot cell 1';
export const MONITORING_NOTICE = 'Practice simulation. Every figure on this page is calculated from a simulated robot cell running in your browser. None of it is production data from a real plant.';

export type IntervalState = 'running' | 'down' | 'planned-stop';

export interface StateInterval {
    fromMs: number;
    /** null while the interval is still open. */
    toMs: number | null;
    state: IntervalState;
    /** Cell status when the interval began (for downtime: why it is down). */
    reason: string;
}

export type CycleStatus = 'completed' | 'aborted' | 'stopped';

export interface CycleRecord {
    id: string;
    cellId: string;
    program: string;
    startMs: number;
    endMs: number;
    durationMs: number;
    status: CycleStatus;
    /** Only a completed cycle produces a unit. */
    unit: 'good' | 'rejected' | null;
    /** Lowest program speed during the cycle, in percent. */
    minSpeedPercent: number;
    /** What ended the cycle. */
    endEvent: string;
}

export type EventType = 'machine-start' | 'machine-stop' | 'cycle-complete' | 'cycle-ended' | 'alarm-raised' | 'alarm-acknowledged' | 'alarm-cleared' | 'downtime' | 'planned-stop' | 'state-change' | 'condition';

export interface MonitoringEvent {
    id: string;
    atMs: number;
    type: EventType;
    source: string;
    message: string;
    /** Machine or simulation context at that moment. */
    context: string;
    /** The alarm or cycle the event belongs to. */
    relatedId: string | null;
}

export interface ProductionState {
    cell: SafetyCellState;
    /** Simulated condition: completed units are rejected while this is on. */
    qualityFault: boolean;
    /** The operator declared the present stop as planned. */
    plannedStop: boolean;
    /** Time of the first accepted start; nothing is planned production time before it. */
    startedAtMs: number | null;
    intervals: StateInterval[];
    cycles: CycleRecord[];
    cycleCounter: number;
    openCycle: { startMs: number; minSpeedPercent: number } | null;
    /** Events written by the collector (alarm events are read from the alarm records). */
    events: MonitoringEvent[];
    eventCounter: number;
    recorder: Recorder;
    /** Monitoring is paused: time does not advance. */
    paused: boolean;
}

export type ProductionAction =
    | { type: 'cell'; action: CellAction }
    | { type: 'set-air-pressure'; ok: boolean }
    | { type: 'set-quality-fault'; on: boolean }
    | { type: 'planned-stop' }
    | { type: 'acknowledge'; id: string }
    | { type: 'acknowledge-all' }
    | { type: 'set-paused'; paused: boolean }
    | { type: 'tick'; seconds: number }
    /** Runs the simulation forward in 0.1 s steps. */
    | { type: 'advance'; seconds: number }
    | { type: 'reset' };

const EVENT_LIMIT = 2000;
const STEP_SECONDS = 0.1;

export const clockOf = (state: ProductionState): number => state.cell.machine.clockMs;
export const getAlarmRecords = (state: ProductionState): AlarmRecord[] => state.cell.machine.alarms;
export const getActiveAlarmCount = (state: ProductionState): number => getActiveAlarms(state.cell.machine).length;

/** The cell is producing: a cycle is running, or it is handing over between two cycles. */
export function isProducing(cell: SafetyCellState): boolean {
    if (isRunning(cell)) return true;
    return cell.cycleRequested && cell.machine.programState === 'completed' && !cell.machine.estopLatched && !cell.protectiveLatched;
}

/**
 * The configured ideal cycle time: how long the selected robot program takes at 100 % speed
 * with no stop. Measured once by running the machine engine, so it always matches the model.
 */
function measureIdealCycle(): number {
    let machine = machineReducer(machineReducer(createMachine(), { type: 'set-mode', mode: 'auto' }), { type: 'start' });
    const start = machine.clockMs;
    for (let i = 0; i < 2000 && machine.programState === 'running'; i++) machine = machineReducer(machine, { type: 'tick', seconds: STEP_SECONDS });
    return machine.clockMs - start;
}

export const IDEAL_CYCLE_MS = measureIdealCycle();
export const PROGRAM_NAME = ROBOT_PROGRAMS[0].name;

export function createProduction(): ProductionState {
    const cell = createSafetyCell();
    return { cell, qualityFault: false, plannedStop: false, startedAtMs: null, intervals: [], cycles: [], cycleCounter: 0, openCycle: null, events: [], eventCounter: 0, recorder: record(createRecorder(), 0, robotCellSignals(cell)), paused: false };
}

function addEvent(state: ProductionState, event: Omit<MonitoringEvent, 'id' | 'atMs'>): ProductionState {
    const eventCounter = state.eventCounter + 1;
    return { ...state, eventCounter, events: [...state.events, { ...event, id: `EV-${String(eventCounter).padStart(4, '0')}`, atMs: clockOf(state) }].slice(-EVENT_LIMIT) };
}

const intervalState = (state: ProductionState): IntervalState | null => (state.startedAtMs === null ? null : isProducing(state.cell) ? 'running' : state.plannedStop ? 'planned-stop' : 'down');
const contextOf = (cell: SafetyCellState): string => `Cell status ${getCellStatus(cell)}; robot program ${cell.machine.programState}; speed ${cell.machine.speedPercent} %; active alarms ${getActiveAlarms(cell.machine).length}`;

/** Compares the cell before and after a step and writes down what a monitoring system would. */
function collect(before: ProductionState, changed: ProductionState): ProductionState {
    let s = changed;
    const now = clockOf(s);
    const cell = s.cell;
    const wasRunning = isRunning(before.cell);
    const running = isRunning(cell);

    // The first accepted start begins the planned production time.
    if (s.startedAtMs === null && running) s = { ...s, startedAtMs: now };
    // A planned stop ends when production runs again.
    if (s.plannedStop && running) s = { ...s, plannedStop: false };

    // Production cycles.
    const completedNow = cell.machine.cyclesCompleted > before.cell.machine.cyclesCompleted;
    if (s.openCycle && (completedNow || (!running && wasRunning))) {
        const status: CycleStatus = completedNow ? 'completed' : cell.machine.programState === 'stopped' ? 'stopped' : 'aborted';
        const cycleCounter = s.cycleCounter + 1;
        const id = `C-${String(cycleCounter).padStart(4, '0')}`;
        const unit = status === 'completed' ? (s.qualityFault ? 'rejected' : 'good') : null;
        const endEvent = status === 'completed' ? 'Program completed' : status === 'stopped' ? 'Stopped by the operator' : `Aborted: cell status ${getCellStatus(cell)}`;
        const entry: CycleRecord = { id, cellId: CELL_ID, program: PROGRAM_NAME, startMs: s.openCycle.startMs, endMs: now, durationMs: now - s.openCycle.startMs, status, unit, minSpeedPercent: s.openCycle.minSpeedPercent, endEvent };
        s = { ...s, cycles: [...s.cycles, entry], cycleCounter, openCycle: null };
        s = addEvent(s, { type: status === 'completed' ? 'cycle-complete' : 'cycle-ended', source: 'Production', message: status === 'completed' ? `Cycle ${id} completed in ${(entry.durationMs / 1000).toFixed(1)} s: 1 unit, ${unit}.` : `Cycle ${id} ended without a unit after ${(entry.durationMs / 1000).toFixed(1)} s. ${endEvent}.`, context: contextOf(cell), relatedId: id });
    }
    if (running && !s.openCycle) s = { ...s, openCycle: { startMs: now, minSpeedPercent: cell.machine.speedPercent } };
    else if (running && s.openCycle && cell.machine.speedPercent < s.openCycle.minSpeedPercent) s = { ...s, openCycle: { ...s.openCycle, minSpeedPercent: cell.machine.speedPercent } };

    // Running, down or planned stop.
    const state = intervalState(s);
    const open = s.intervals[s.intervals.length - 1];
    if (state && (!open || open.toMs !== null || open.state !== state)) {
        const intervals = open && open.toMs === null ? [...s.intervals.slice(0, -1), { ...open, toMs: now }] : [...s.intervals];
        const reason = getCellStatus(cell);
        intervals.push({ fromMs: now, toMs: null, state, reason });
        s = { ...s, intervals };
        if (state === 'running') s = addEvent(s, { type: 'machine-start', source: 'Machine', message: open ? 'Production running again.' : 'Production started.', context: contextOf(cell), relatedId: null });
        else if (state === 'planned-stop') s = addEvent(s, { type: 'planned-stop', source: 'Production', message: 'Planned stop: this time is not counted as planned production time.', context: contextOf(cell), relatedId: null });
        else {
            s = addEvent(s, { type: 'machine-stop', source: 'Machine', message: `Production stopped. Cell status: ${reason}.`, context: contextOf(cell), relatedId: null });
            s = addEvent(s, { type: 'downtime', source: 'Production', message: `Downtime began (${reason}).`, context: contextOf(cell), relatedId: null });
        }
    }

    // State changes reported by the cell itself (devices, latches, refusals).
    if (cell.eventCounter > before.cell.eventCounter) {
        for (const e of cell.events.filter((x) => Number(x.id.slice(2)) > before.cell.eventCounter && (x.category === 'device' || x.category === 'safety-state' || x.category === 'refused'))) {
            s = addEvent(s, { type: 'state-change', source: e.device, message: e.description, context: e.previous || e.current ? `${e.previous ?? 'none'} to ${e.current ?? 'none'}` : contextOf(cell), relatedId: null });
        }
    }
    const recorder = record(s.recorder, now, robotCellSignals(cell));
    return recorder === s.recorder ? s : { ...s, recorder };
}

function step(state: ProductionState, action: ProductionAction): ProductionState {
    switch (action.type) {
        case 'cell': {
            const cell = cellReducer(state.cell, action.action);
            return cell === state.cell ? state : { ...state, cell };
        }
        case 'tick':
            return action.seconds > 0 ? { ...state, cell: cellReducer(state.cell, { type: 'tick', seconds: action.seconds }) } : state;
        case 'set-air-pressure': {
            if (state.cell.machine.airPressureOk === action.ok) return state;
            // The air supply is a condition of the machine engine; its alarm and the PLC permissive follow from it.
            const machine = machineReducer(state.cell.machine, { type: 'set-condition', name: 'airPressureOk', value: action.ok });
            const cell = { ...state.cell, machine, cycleRequested: action.ok ? state.cell.cycleRequested : false };
            return addEvent({ ...state, cell }, { type: 'condition', source: 'Pneumatic supply', message: action.ok ? 'Air pressure restored.' : 'Air pressure lost.', context: contextOf(cell), relatedId: null });
        }
        case 'set-quality-fault':
            if (state.qualityFault === action.on) return state;
            return addEvent({ ...state, qualityFault: action.on }, { type: 'condition', source: 'Quality', message: action.on ? 'Quality fault present: completed units are counted as rejected.' : 'Quality fault removed: completed units are counted as good.', context: contextOf(state.cell), relatedId: null });
        case 'planned-stop': {
            if (state.startedAtMs === null || state.plannedStop) return state;
            return { ...state, plannedStop: true, cell: cellReducer(state.cell, { type: 'stop-cycle' }) };
        }
        case 'acknowledge':
        case 'acknowledge-all': {
            const machine = machineReducer(state.cell.machine, action.type === 'acknowledge' ? { type: 'acknowledge', id: action.id } : { type: 'acknowledge-all' });
            return machine === state.cell.machine ? state : { ...state, cell: { ...state.cell, machine } };
        }
        default:
            return state;
    }
}

export function productionReducer(state: ProductionState, action: ProductionAction): ProductionState {
    switch (action.type) {
        case 'reset':
            return createProduction();
        case 'set-paused':
            return state.paused === action.paused ? state : { ...state, paused: action.paused };
        case 'tick':
            if (state.paused) return state;
            break;
        case 'advance': {
            if (!(action.seconds > 0)) return state;
            let s = state;
            for (let i = 0; i < Math.round(Math.min(action.seconds, 600) / STEP_SECONDS); i++) s = productionReducer(s, { type: 'tick', seconds: STEP_SECONDS });
            return s;
        }
    }
    const next = step(state, action);
    return next === state ? state : collect(state, next);
}

/* ---------------- Scripted runs: datasets generated by the engine ---------------- */

export interface ScriptStep {
    /** Simulated time in seconds. */
    at: number;
    action: ProductionAction;
}

/** Runs a script of operator actions and conditions through the cell. Deterministic. */
export function runScript(script: ScriptStep[], durationSeconds: number): ProductionState {
    let state = createProduction();
    const steps = [...script].sort((a, b) => a.at - b.at);
    let next = 0;
    for (let i = 0; i < Math.round(durationSeconds / STEP_SECONDS); i++) {
        while (next < steps.length && steps[next].at * 1000 <= clockOf(state)) state = productionReducer(state, steps[next++].action);
        state = productionReducer(state, { type: 'tick', seconds: STEP_SECONDS });
    }
    return state;
}

const cell = (at: number, action: CellAction): ScriptStep => ({ at, action: { type: 'cell', action } });
/** Reset, return to home and start again: the recovery an operator carries out after a stop. */
const recover = (at: number): ScriptStep[] => [cell(at, { type: 'request-reset' }), cell(at + 1, { type: 'return-home' }), cell(at + 9, { type: 'start-cycle' })];

/**
 * The practice production run used by the guided exercises: about seven simulated minutes
 * with a slow period, two emergency stops, three protective stops, a loss of air pressure, a
 * period of rejects and one planned stop. Every record in it is produced by the cell engine.
 */
export const PRACTICE_SCRIPT: ScriptStep[] = [
    cell(2, { type: 'start-cycle' }),
    cell(40, { type: 'place-object', position: { x: 3, y: -0.6 } }),
    cell(72, { type: 'remove-object' }),
    cell(95, { type: 'press-estop', id: 'panel' }),
    { at: 100, action: { type: 'acknowledge-all' } },
    cell(108, { type: 'release-estop', id: 'panel' }),
    ...recover(110),
    { at: 150, action: { type: 'set-quality-fault', on: true } },
    { at: 185, action: { type: 'set-quality-fault', on: false } },
    cell(205, { type: 'place-object', position: { x: 3, y: 0.8 } }),
    cell(211, { type: 'remove-object' }),
    ...recover(212),
    { at: 245, action: { type: 'set-air-pressure', ok: false } },
    { at: 256, action: { type: 'set-air-pressure', ok: true } },
    { at: 257, action: { type: 'acknowledge-all' } },
    ...recover(258),
    cell(290, { type: 'place-object', position: { x: 3, y: 0.8 } }),
    cell(294, { type: 'remove-object' }),
    ...recover(295),
    { at: 320, action: { type: 'planned-stop' } },
    cell(340, { type: 'return-home' }),
    cell(350, { type: 'start-cycle' }),
    cell(372, { type: 'press-estop', id: 'loading' }),
    cell(378, { type: 'release-estop', id: 'loading' }),
    ...recover(379),
    cell(405, { type: 'place-object', position: { x: 3, y: 0.8 } }),
    cell(408, { type: 'remove-object' }),
    ...recover(409),
];
export const PRACTICE_DURATION_SECONDS = 440;

let practiceRun: ProductionState | null = null;
/** The practice run, generated on first use. */
export function getPracticeRun(): ProductionState {
    practiceRun ??= runScript(PRACTICE_SCRIPT, PRACTICE_DURATION_SECONDS);
    return practiceRun;
}
