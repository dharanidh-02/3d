/**
 * Task 11 Machine Operation Lab: the machine state engine. A pure, deterministic reducer.
 *
 * It owns the operating mode, the simulated safety states, the program state, the alarms and
 * the event log. It does not re-implement the robot or the PLC:
 *   - robot motion and limits   : the System Simulation Lab engine (simulationReducer, FK, IK)
 *   - the cell controller       : the Control Logic Lab runtime, running that lab's
 *                                 "Robot Cell Start Permissive" ladder program
 * The machine feeds the PLC its inputs every scan and obeys its RobotEnable output: an
 * automatic program moves only while the PLC enables the robot.
 *
 * EDUCATIONAL MODEL, NOT A SAFETY SYSTEM. The enabling switch, emergency stop and interlock
 * here are software states for training. A real cell implements them with safety-rated
 * hardware and validated safety functions. A generic controller is modelled; no manufacturer's
 * pendant or controller is reproduced.
 *
 * Simplified controller assumptions:
 *   - two modes: Manual (reduced speed) and Automatic. Manual high speed is not modelled.
 *   - Manual: jogging needs the enabling switch held in its middle position. The guard door
 *     may be open.
 *   - Automatic: the enabling switch is not used; the guard door must be closed.
 *   - the mode can be changed only while no program is running or paused, and Automatic can
 *     be selected only with the enabling switch released.
 *   - an emergency stop or a fault never restarts anything: after Reset the operator must
 *     start again.
 *   - speeds and positions are Practice simulation values.
 */

import { compileWork, robotSignals, starterWork } from '../../control-logic/engine/project';
import { evaluateInterlock, type InterlockEvaluation } from '../../control-logic/engine/interlock';
import { createPlc, getIoSnapshot, scanOnce, setInput, startPlc, stopPlc, type IoPoint, type PlcState } from '../../control-logic/engine/runtime';
import { getPlcProject } from '../../control-logic/data/projects';
import { forwardKinematics, solveInverseKinematics } from '../../system-simulation/engine/kinematics';
import { toRad, type Vec3 } from '../../system-simulation/engine/math';
import { GENERIC_SIX_AXIS } from '../../system-simulation/engine/robot';
import { createSimulation, simulationReducer, type SimulationState } from '../../system-simulation/engine/simulation';
import { ROBOT_PROGRAMS } from './programs';

export const SAFETY_NOTICE = 'Training simulation only. The enabling switch, emergency stop and interlocks here are software states. They are not a certified safety circuit and do not represent or replace safety-rated hardware.';

export type OperatingMode = 'manual' | 'auto';
export type EnablingState = 'released' | 'enabled' | 'panic';
export type ProgramState = 'idle' | 'running' | 'paused' | 'stopped' | 'completed' | 'aborted';
export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type AlarmStatus = 'active' | 'acknowledged' | 'cleared' | 'historical';

export const MODE_LABEL: Record<OperatingMode, string> = { manual: 'Manual (reduced speed)', auto: 'Automatic' };
export const ENABLING_LABEL: Record<EnablingState, string> = { released: 'Released', enabled: 'Held in the middle position', panic: 'Fully pressed' };

/** Manual jog speeds. Practice simulation values. */
export const MANUAL_JOINT_SPEED = toRad(12);
export const MANUAL_LINEAR_SPEED = 0.1;
/** Speed factor of the robot model used for moves in manual mode. */
const MANUAL_SPEED_FACTOR = 0.25;
const PLC_SCAN_MS = 100;
const EVENT_LIMIT = 300;

export interface AlarmRecord {
    id: string;
    code: AlarmCode;
    title: string;
    description: string;
    severity: Severity;
    trigger: string;
    /** Simulated time, in milliseconds since the simulation started. */
    raisedAtMs: number;
    acknowledgedAtMs: number | null;
    /** null while the condition is still present. */
    clearedAtMs: number | null;
}

export interface EventEntry {
    atMs: number;
    kind: 'operation' | 'safety' | 'alarm' | 'plc';
    message: string;
}

export interface Refusal {
    command: 'jog' | 'start' | 'mode' | 'reset';
    reasons: string[];
}

export interface MachineState {
    clockMs: number;
    mode: OperatingMode;
    enabling: EnablingState;
    estopPressed: boolean;
    /** Stays set after the button is released, until Reset. */
    estopLatched: boolean;
    guardDoorClosed: boolean;
    airPressureOk: boolean;
    /** Injected fault: simulated motor overload. */
    overload: boolean;
    overloadLatched: boolean;
    robot: SimulationState;
    selectedJoint: number;
    programId: string;
    programStep: number;
    programState: ProgramState;
    /** Program speed override in percent (25 to 100). */
    speedPercent: number;
    plc: PlcState;
    plcAccumulatorMs: number;
    refusal: Refusal | null;
    alarms: AlarmRecord[];
    alarmCounter: number;
    events: EventEntry[];
    cyclesCompleted: number;
    /** Things the learner has done, for the guided workflow. */
    milestones: string[];
}

/* ---------------- The cell PLC (Control Logic Lab program) ---------------- */

const CELL_PROJECT = getPlcProject('robot-cell-permissive')!;
const CELL_COMPILED = compileWork(CELL_PROJECT, starterWork(CELL_PROJECT, 'ladder'));
export const CELL_PLC_VARIABLES = CELL_COMPILED.variables;
export const CELL_PLC_PROJECT_TITLE = CELL_PROJECT.title;
const model = GENERIC_SIX_AXIS;

function plcInputs(state: MachineState, pulse: { start?: boolean; stop?: boolean } = {}): Record<string, boolean> {
    return {
        CellStart: !!pulse.start,
        CellStop: !!pulse.stop,
        EStopHealthy: !state.estopLatched,
        GuardDoorClosed: state.guardDoorClosed,
        AirPressureOk: state.airPressureOk,
        // "Robot ready in automatic": automatic mode selected and no robot fault.
        RobotInAuto: state.mode === 'auto' && !state.overloadLatched,
        RobotAtHome: robotSignals(state.robot.joints).RobotAtHome,
    };
}

/** Presents the machine state to the PLC inputs and runs one PLC scan. */
function scanPlc(state: MachineState, pulse: { start?: boolean; stop?: boolean } = {}): MachineState {
    let plc = state.plc;
    for (const [name, value] of Object.entries(plcInputs(state, pulse))) plc = setInput(plc, CELL_PLC_VARIABLES, name, value);
    plc = scanOnce(CELL_COMPILED.program!, CELL_PLC_VARIABLES, plc);
    // The PLC's own log is not needed here: the machine keeps its own event log.
    return { ...state, plc: { ...plc, log: [] } };
}

export const robotEnabled = (state: MachineState): boolean => state.plc.status === 'running' && state.plc.outputs.RobotEnable === true;

/* ---------------- Creation ---------------- */

export function createMachine(): MachineState {
    const base: MachineState = {
        clockMs: 0,
        mode: 'manual',
        enabling: 'released',
        estopPressed: false,
        estopLatched: false,
        guardDoorClosed: true,
        airPressureOk: true,
        overload: false,
        overloadLatched: false,
        robot: createSimulation(model),
        selectedJoint: 0,
        programId: ROBOT_PROGRAMS[0].id,
        programStep: 0,
        programState: 'idle',
        speedPercent: 100,
        plc: startPlc(createPlc(CELL_PLC_VARIABLES)),
        plcAccumulatorMs: 0,
        refusal: null,
        alarms: [],
        alarmCounter: 0,
        events: [],
        cyclesCompleted: 0,
        milestones: [],
    };
    return scanPlc(base);
}

/* ---------------- Permissions ---------------- */

/** Why a manual movement is not allowed right now. Empty when it is allowed. */
export function jogBlockers(state: MachineState): string[] {
    const reasons: string[] = [];
    if (state.estopLatched) reasons.push(state.estopPressed ? 'The emergency stop is pressed.' : 'The emergency stop has not been reset.');
    if (state.overloadLatched) reasons.push(state.overload ? 'A motor overload fault is present.' : 'The motor overload fault has not been reset.');
    if (state.mode !== 'manual') reasons.push('Jogging is available only in Manual mode.');
    if (state.programState === 'running' || state.programState === 'paused') reasons.push('A program is running or paused. Stop it first.');
    if (state.enabling === 'released') reasons.push('The enabling switch is released. Hold it in its middle position.');
    if (state.enabling === 'panic') reasons.push('The enabling switch is fully pressed, which stops motion. Return it to the middle position.');
    return reasons;
}

/** Why an automatic start is not allowed right now. Empty when it is allowed. */
export function startBlockers(state: MachineState): string[] {
    const reasons: string[] = [];
    if (state.mode !== 'auto') reasons.push('A program runs only in Automatic mode.');
    if (state.plc.status !== 'running') reasons.push('The cell PLC is not running.');
    if (state.overloadLatched) reasons.push(state.overload ? 'A motor overload fault is present.' : 'The motor overload fault has not been reset.');
    if (state.estopLatched) reasons.push(state.estopPressed ? 'The emergency stop is pressed.' : 'The emergency stop has not been reset.');
    if (!state.guardDoorClosed) reasons.push('The guard door is open.');
    if (!state.airPressureOk) reasons.push('The air pressure is low.');
    // A paused program resumes where it is; a fresh start must begin at home (PLC start condition).
    if (state.programState !== 'paused' && !robotSignals(state.robot.joints).RobotAtHome) reasons.push('The robot is not at its home position. Move it home in Manual mode.');
    return reasons;
}

export function modeChangeBlockers(state: MachineState, to: OperatingMode): string[] {
    const reasons: string[] = [];
    if (state.programState === 'running' || state.programState === 'paused') reasons.push('A program is running or paused. Stop it before changing the mode.');
    if (to === 'auto' && state.enabling !== 'released') reasons.push('Release the enabling switch before selecting Automatic.');
    return reasons;
}

export function resetBlockers(state: MachineState): string[] {
    const reasons: string[] = [];
    if (state.estopPressed) reasons.push('The emergency stop is still pressed. Release it first.');
    if (state.overload) reasons.push('The motor overload fault is still present.');
    return reasons;
}

/* ---------------- Alarms ---------------- */

export type AlarmCode = 'ESTOP' | 'INTERLOCK' | 'OVERLOAD' | 'AIR_PRESSURE' | 'PLC_STOPPED' | 'PROGRAM_STOPPED' | 'MOTION_INHIBITED';

interface AlarmDefinition {
    code: AlarmCode;
    title: string;
    description: string;
    severity: Severity;
    trigger: string;
    condition: (state: MachineState) => boolean;
}

export const ALARM_DEFINITIONS: AlarmDefinition[] = [
    { code: 'ESTOP', title: 'Emergency stop activated', severity: 'critical', description: 'The emergency stop was pressed. All motion is inhibited. Release the button, then press Reset. Nothing restarts by itself.', trigger: 'Emergency stop pressed; stays until the button is released and Reset is pressed.', condition: (s) => s.estopLatched },
    { code: 'INTERLOCK', title: 'Safety interlock active', severity: 'high', description: 'The guard door is open while Automatic mode is selected. The PLC removes the robot enable. Close the door.', trigger: 'Guard door open in Automatic mode.', condition: (s) => s.mode === 'auto' && !s.guardDoorClosed },
    { code: 'OVERLOAD', title: 'Motor overload (simulated)', severity: 'high', description: 'A simulated motor overload has tripped the robot. Motion is inhibited until the fault is removed and Reset is pressed.', trigger: 'Injected overload fault; stays until the fault is removed and Reset is pressed.', condition: (s) => s.overloadLatched },
    { code: 'AIR_PRESSURE', title: 'Air pressure signal missing', severity: 'medium', description: 'The air pressure switch reports low pressure. The PLC will not enable the robot in Automatic mode.', trigger: 'Air pressure switch input FALSE.', condition: (s) => !s.airPressureOk },
    { code: 'PLC_STOPPED', title: 'Cell PLC not running', severity: 'high', description: 'The cell PLC is in STOP, so its outputs are off and the robot cannot be enabled. Set the PLC to RUN.', trigger: 'PLC status not RUN.', condition: (s) => s.plc.status !== 'running' },
    { code: 'PROGRAM_STOPPED', title: 'Program execution stopped', severity: 'medium', description: 'The running program was aborted because the robot lost its enable. It does not resume: start it again when the cause is cleared.', trigger: 'A running or paused program lost the robot enable.', condition: (s) => s.programState === 'aborted' },
    { code: 'MOTION_INHIBITED', title: 'Robot motion inhibited', severity: 'low', description: 'A movement command was refused. The refusal reasons are shown with the command.', trigger: 'A jog or start command was refused; stays until that command would be allowed.', condition: (s) => s.refusal !== null && (s.refusal.command === 'jog' || s.refusal.command === 'start') },
];

function updateAlarms(state: MachineState): MachineState {
    let alarms = state.alarms;
    let counter = state.alarmCounter;
    const events: EventEntry[] = [];
    for (const def of ALARM_DEFINITIONS) {
        const active = def.condition(state);
        const open = alarms.find((a) => a.code === def.code && a.clearedAtMs === null);
        if (active && !open) {
            counter++;
            alarms = [...alarms, { id: `A-${String(counter).padStart(3, '0')}`, code: def.code, title: def.title, description: def.description, severity: def.severity, trigger: def.trigger, raisedAtMs: state.clockMs, acknowledgedAtMs: null, clearedAtMs: null }];
            events.push({ atMs: state.clockMs, kind: 'alarm', message: `Alarm raised: ${def.title}.` });
        } else if (!active && open) {
            alarms = alarms.map((a) => (a === open ? { ...a, clearedAtMs: state.clockMs } : a));
            events.push({ atMs: state.clockMs, kind: 'alarm', message: `Alarm condition cleared: ${def.title}.` });
        }
    }
    return alarms === state.alarms ? state : { ...state, alarms, alarmCounter: counter, events: [...state.events, ...events].slice(-EVENT_LIMIT) };
}

export function alarmStatus(alarm: AlarmRecord): AlarmStatus {
    if (alarm.clearedAtMs === null) return alarm.acknowledgedAtMs === null ? 'active' : 'acknowledged';
    return alarm.acknowledgedAtMs === null ? 'cleared' : 'historical';
}

/** Alarms whose condition is still present. */
export function getActiveAlarms(state: MachineState): AlarmRecord[] {
    return state.alarms.filter((a) => a.clearedAtMs === null);
}

export function filterAlarms(state: MachineState, filters: { severity?: Severity | null; status?: AlarmStatus | null } = {}): AlarmRecord[] {
    return [...state.alarms].reverse().filter((a) => (!filters.severity || a.severity === filters.severity) && (!filters.status || alarmStatus(a) === filters.status));
}

/* ---------------- Reducer ---------------- */

export type MachineAction =
    | { type: 'set-mode'; mode: OperatingMode }
    | { type: 'set-enabling'; state: EnablingState }
    | { type: 'press-estop' }
    | { type: 'release-estop' }
    | { type: 'reset' }
    | { type: 'set-condition'; name: 'guardDoorClosed' | 'airPressureOk' | 'overload'; value: boolean }
    | { type: 'set-plc-running'; running: boolean }
    | { type: 'select-joint'; index: number }
    | { type: 'jog-joint'; index: number; direction: -1 | 1; seconds: number }
    | { type: 'jog-cartesian'; axis: 0 | 1 | 2; direction: -1 | 1; seconds: number }
    | { type: 'move-home'; seconds: number }
    | { type: 'select-program'; id: string }
    | { type: 'start' }
    | { type: 'pause' }
    | { type: 'stop' }
    | { type: 'set-speed'; percent: number }
    | { type: 'acknowledge'; id: string }
    | { type: 'acknowledge-all' }
    | { type: 'tick'; seconds: number }
    | { type: 'reset-simulation' };

const log = (state: MachineState, kind: EventEntry['kind'], message: string): MachineState => ({ ...state, events: [...state.events, { atMs: state.clockMs, kind, message }].slice(-EVENT_LIMIT) });
const mark = (state: MachineState, milestone: string): MachineState => (state.milestones.includes(milestone) ? state : { ...state, milestones: [...state.milestones, milestone] });
const haltRobot = (state: MachineState): MachineState => ({ ...state, robot: simulationReducer(state.robot, { type: 'set-joints', joints: state.robot.joints }) });

/** Records a refused command once (holding a jog button does not flood the log). */
function refuse(state: MachineState, command: Refusal['command'], reasons: string[], what: string): MachineState {
    const same = state.refusal && state.refusal.command === command && state.refusal.reasons.join('|') === reasons.join('|');
    const next: MachineState = { ...state, refusal: { command, reasons } };
    return same ? next : log(next, 'operation', `${what} refused: ${reasons.join(' ')}`);
}

/** Stops a running or paused program because the robot enable was lost. */
function abortProgram(state: MachineState, reason: string): MachineState {
    if (state.programState !== 'running' && state.programState !== 'paused') return state;
    return log(haltRobot({ ...state, programState: 'aborted' }), 'safety', `Program aborted: ${reason}`);
}

function whyNotEnabled(state: MachineState): string {
    const blockers = startBlockers({ ...state, programState: 'paused' });
    if (blockers.length) return blockers.join(' ');
    const interlock = evaluateInterlock(CELL_PROJECT.interlocks[0], state.plc, CELL_PLC_VARIABLES);
    return interlock.permitted ? 'The PLC removed the robot enable.' : interlock.reason;
}

/** A refusal is shown until the refused command would be accepted. */
function refusalStillApplies(state: MachineState): boolean {
    switch (state.refusal?.command) {
        case 'jog':
            return jogBlockers(state).length > 0;
        case 'start':
            return startBlockers(state).length > 0;
        case 'mode':
            return modeChangeBlockers(state, state.mode === 'auto' ? 'manual' : 'auto').length > 0;
        case 'reset':
            return resetBlockers(state).length > 0;
        default:
            return false;
    }
}

/** After every action: scan the PLC, enforce the robot enable, drop stale refusals, update alarms. */
function settle(state: MachineState, pulse: { start?: boolean; stop?: boolean } = {}): MachineState {
    let s = scanPlc(state, pulse);
    if ((s.programState === 'running' || s.programState === 'paused') && !robotEnabled(s)) s = abortProgram(s, whyNotEnabled(s));
    if (s.refusal) {
        if (!refusalStillApplies(s)) s = { ...s, refusal: null };
    }
    return updateAlarms(s);
}

function jog(state: MachineState, apply: (robot: SimulationState) => SimulationState | null, what: string): MachineState {
    const blockers = jogBlockers(state);
    if (blockers.length) return settle(refuse(state, 'jog', blockers, what));
    const robot = apply(state.robot);
    if (!robot) return settle(log({ ...state, refusal: null }, 'operation', `${what}: the tool cannot move further in that direction (joint limit or edge of the workspace).`));
    return settle(mark({ ...state, robot, refusal: null }, 'jogged'));
}

export function machineReducer(state: MachineState, action: MachineAction): MachineState {
    switch (action.type) {
        case 'reset-simulation':
            return createMachine();

        case 'set-mode': {
            if (action.mode === state.mode) return state;
            const blockers = modeChangeBlockers(state, action.mode);
            if (blockers.length) return settle(refuse(state, 'mode', blockers, `Change to ${MODE_LABEL[action.mode]}`));
            let s = log(haltRobot({ ...state, mode: action.mode, refusal: null, programState: state.programState === 'completed' ? 'idle' : state.programState }), 'operation', `Operating mode set to ${MODE_LABEL[action.mode]}.`);
            if (action.mode === 'auto' && robotSignals(s.robot.joints).RobotAtHome) s = mark(s, 'auto-selected-at-home');
            return settle(s);
        }

        case 'set-enabling': {
            if (action.state === state.enabling) return state;
            let s = log({ ...state, enabling: action.state }, 'safety', `Enabling switch: ${ENABLING_LABEL[action.state].toLowerCase()}.`);
            // Letting go, or squeezing fully, stops a manual move at once.
            if (action.state !== 'enabled' && s.mode === 'manual') s = haltRobot(s);
            if (action.state === 'enabled' && s.mode === 'manual') s = mark(s, 'enabling-held');
            return settle(s);
        }

        case 'press-estop': {
            if (state.estopPressed) return state;
            const wasRunning = state.programState === 'running' || state.programState === 'paused';
            let s = log(haltRobot({ ...state, estopPressed: true, estopLatched: true }), 'safety', 'Emergency stop pressed. All motion is inhibited.');
            if (wasRunning) s = mark(s, 'estop-during-run');
            return settle(s);
        }

        case 'release-estop':
            if (!state.estopPressed) return state;
            return settle(log({ ...state, estopPressed: false }, 'safety', 'Emergency stop button released. Reset is still required; nothing restarts.'));

        case 'reset': {
            const blockers = resetBlockers(state);
            const cleared = { ...state, estopLatched: state.estopPressed, overloadLatched: state.overload };
            if (blockers.length) return settle(refuse(cleared, 'reset', blockers, 'Reset'));
            const hadLatch = state.estopLatched || state.overloadLatched;
            let s = log({ ...cleared, refusal: null, programState: state.programState === 'aborted' || state.programState === 'stopped' ? 'idle' : state.programState, programStep: state.programState === 'aborted' || state.programState === 'stopped' ? 0 : state.programStep }, 'operation', hadLatch ? 'Reset accepted. The cell is ready to be started again; nothing has been restarted.' : 'Reset pressed. Nothing needed resetting.');
            if (hadLatch) s = mark(s, 'reset-after-stop');
            return settle(s);
        }

        case 'set-condition': {
            if (state[action.name] === action.value) return state;
            const label = { guardDoorClosed: action.value ? 'Guard door closed.' : 'Guard door opened.', airPressureOk: action.value ? 'Air pressure restored.' : 'Air pressure lost.', overload: action.value ? 'Motor overload fault injected.' : 'Motor overload fault removed. Reset is still required.' }[action.name];
            let s = log({ ...state, [action.name]: action.value }, action.name === 'guardDoorClosed' ? 'safety' : 'operation', label);
            if (action.name === 'overload' && action.value) s = haltRobot({ ...s, overloadLatched: true });
            return settle(s);
        }

        case 'set-plc-running': {
            const running = state.plc.status === 'running';
            if (running === action.running) return state;
            const plc = action.running ? startPlc(createPlc(CELL_PLC_VARIABLES)) : stopPlc(state.plc, CELL_PLC_VARIABLES);
            return settle(log({ ...state, plc: { ...plc, log: [] } }, 'plc', action.running ? 'Cell PLC set to RUN.' : 'Cell PLC set to STOP. Its outputs are off.'));
        }

        case 'select-joint':
            return action.index >= 0 && action.index < model.joints.length ? { ...state, selectedJoint: action.index } : state;

        case 'jog-joint': {
            if (!model.joints[action.index] || !(action.seconds > 0)) return state;
            const delta = action.direction * MANUAL_JOINT_SPEED * Math.min(action.seconds, 0.2);
            return jog({ ...state, selectedJoint: action.index }, (robot) => simulationReducer(robot, { type: 'set-joint', index: action.index, value: robot.joints[action.index] + delta }), `Jog ${model.joints[action.index].name}`);
        }

        case 'jog-cartesian': {
            if (!(action.seconds > 0)) return state;
            const step = action.direction * MANUAL_LINEAR_SPEED * Math.min(action.seconds, 0.2);
            return jog(
                state,
                (robot) => {
                    const target = [...forwardKinematics(model, robot.joints).position] as Vec3;
                    target[action.axis] += step;
                    const solution = solveInverseKinematics(model, target, robot.joints);
                    return solution.reachable ? simulationReducer(robot, { type: 'set-joints', joints: solution.joints }) : null;
                },
                `Jog the tool along ${'XYZ'[action.axis]}`
            );
        }

        case 'move-home': {
            if (!(action.seconds > 0)) return state;
            return jog(
                state,
                (robot) => {
                    let r = simulationReducer(simulationReducer(robot, { type: 'set-speed', speed: MANUAL_SPEED_FACTOR }), { type: 'move-to-joints', joints: model.home });
                    r = simulationReducer(r, { type: 'tick', seconds: Math.min(action.seconds, 0.2) });
                    return simulationReducer(r, { type: 'set-joints', joints: r.joints });
                },
                'Move to home'
            );
        }

        case 'select-program': {
            if (!ROBOT_PROGRAMS.some((p) => p.id === action.id) || state.programState === 'running' || state.programState === 'paused') return state;
            return log({ ...state, programId: action.id, programStep: 0, programState: 'idle' }, 'operation', `Program selected: ${ROBOT_PROGRAMS.find((p) => p.id === action.id)!.name}.`);
        }

        case 'start': {
            if (state.programState === 'running') return state;
            const blockers = startBlockers(state);
            if (blockers.length) return settle(refuse(state, 'start', blockers, 'Start'));
            const resuming = state.programState === 'paused';
            // The start command goes to the PLC, which decides whether to enable the robot.
            let s = scanPlc(state, { start: true });
            if (!robotEnabled(s)) return settle(refuse(s, 'start', [whyNotEnabled(s)], 'Start'));
            const program = ROBOT_PROGRAMS.find((p) => p.id === s.programId)!;
            s = { ...s, refusal: null, programState: 'running', programStep: resuming ? s.programStep : 0 };
            s = log(s, 'operation', resuming ? `Program resumed: ${program.name}.` : `Program started: ${program.name}.`);
            s = mark(s, 'program-started');
            if (state.milestones.includes('reset-after-stop')) s = mark(s, 'restarted-after-reset');
            return settle(s);
        }

        case 'pause':
            if (state.programState !== 'running') return state;
            return settle(log(haltRobot({ ...state, programState: 'paused' }), 'operation', 'Program paused. The robot holds its position.'));

        case 'stop': {
            const active = state.programState === 'running' || state.programState === 'paused';
            let s = haltRobot({ ...state, programState: active ? 'stopped' : state.programState });
            s = log(s, 'operation', active ? 'Stop pressed. The program is stopped and the robot enable is removed.' : 'Stop pressed. The robot enable is removed.');
            return settle(s, { stop: true });
        }

        case 'set-speed':
            return Number.isFinite(action.percent) ? { ...state, speedPercent: Math.min(100, Math.max(25, Math.round(action.percent))) } : state;

        case 'acknowledge': {
            const alarm = state.alarms.find((a) => a.id === action.id);
            if (!alarm || alarm.acknowledgedAtMs !== null) return state;
            const s = { ...state, alarms: state.alarms.map((a) => (a === alarm ? { ...a, acknowledgedAtMs: state.clockMs } : a)) };
            // Acknowledging records that the operator has seen the alarm. It changes nothing else.
            return mark(log(s, 'alarm', `Alarm acknowledged: ${alarm.title}.`), 'alarm-acknowledged');
        }

        case 'acknowledge-all': {
            const pending = state.alarms.filter((a) => a.acknowledgedAtMs === null);
            if (!pending.length) return state;
            const s = { ...state, alarms: state.alarms.map((a) => (a.acknowledgedAtMs === null ? { ...a, acknowledgedAtMs: state.clockMs } : a)) };
            return mark(log(s, 'alarm', `${pending.length} alarm${pending.length === 1 ? '' : 's'} acknowledged.`), 'alarm-acknowledged');
        }

        case 'tick': {
            if (!(action.seconds > 0)) return state;
            const seconds = Math.min(action.seconds, 0.2);
            let s: MachineState = { ...state, clockMs: state.clockMs + Math.round(seconds * 1000), plcAccumulatorMs: state.plcAccumulatorMs + seconds * 1000 };
            // The PLC scans on its own period.
            while (s.plcAccumulatorMs >= PLC_SCAN_MS) s = scanPlc({ ...s, plcAccumulatorMs: s.plcAccumulatorMs - PLC_SCAN_MS });
            if ((s.programState === 'running' || s.programState === 'paused') && !robotEnabled(s)) s = abortProgram(s, whyNotEnabled(s));
            if (s.programState === 'running') {
                const program = ROBOT_PROGRAMS.find((p) => p.id === s.programId)!;
                let robot = simulationReducer(s.robot, { type: 'set-speed', speed: s.speedPercent / 100 });
                if (!robot.motionTarget) robot = simulationReducer(robot, { type: 'move-to-joints', joints: program.steps[s.programStep].joints });
                robot = simulationReducer(robot, { type: 'tick', seconds });
                s = { ...s, robot };
                if (robot.status === 'completed') {
                    if (s.programStep + 1 < program.steps.length) s = { ...s, programStep: s.programStep + 1 };
                    else {
                        s = log({ ...s, programState: 'completed', cyclesCompleted: s.cyclesCompleted + 1 }, 'operation', `Program completed: ${program.name}. Cycles completed: ${s.cyclesCompleted + 1}.`);
                        s = mark(s, 'program-completed');
                        if (s.milestones.includes('restarted-after-reset')) s = mark(s, 'completed-after-recovery');
                    }
                }
            }
            return updateAlarms(s.refusal && !refusalStillApplies(s) ? { ...s, refusal: null } : s);
        }
    }
}

/* ---------------- Status for the pendant and the HMI ---------------- */

export type CellStatus = 'Emergency stop' | 'Fault' | 'Running' | 'Paused' | 'Ready' | 'Not ready';

export function getCellStatus(state: MachineState): CellStatus {
    if (state.estopLatched) return 'Emergency stop';
    if (state.overloadLatched || state.plc.status !== 'running') return 'Fault';
    if (state.programState === 'running') return 'Running';
    if (state.programState === 'paused') return 'Paused';
    const ready = state.mode === 'auto' ? startBlockers(state).length === 0 : true;
    return ready ? 'Ready' : 'Not ready';
}

export function getRobotStatus(state: MachineState): string {
    if (state.estopLatched) return 'Stopped by emergency stop';
    if (state.overloadLatched) return 'Tripped: motor overload';
    if (state.programState === 'running') return 'Running a program';
    if (state.programState === 'paused') return 'Paused, holding position';
    if (state.mode === 'manual') return jogBlockers(state).length ? 'Manual: motion not enabled' : 'Manual: ready to jog';
    return robotEnabled(state) ? 'Automatic: enabled' : 'Automatic: waiting for start';
}

export interface WorkflowStep {
    id: string;
    title: string;
    detail: string;
    done: boolean;
}

/** The guided workflow, judged from what has actually happened in the simulation. */
export function getWorkflow(state: MachineState): WorkflowStep[] {
    const did = (m: string) => state.milestones.includes(m);
    const steps: Omit<WorkflowStep, 'done'>[] = [
        { id: 'inspect', title: 'Inspect the cell status', detail: 'Read the HMI overview: cell, robot and PLC status, and the cell conditions.' },
        { id: 'enabling-held', title: 'Hold the enabling switch', detail: 'In Manual mode, set the enabling switch to its middle position.' },
        { id: 'jogged', title: 'Jog a joint', detail: 'On the pendant Joint Jog page, hold a jog button and watch the joint angle and the robot move.' },
        { id: 'auto-selected-at-home', title: 'Return home and select Automatic', detail: 'Use Move to home, release the enabling switch, then select Automatic.' },
        { id: 'program-started', title: 'Start a program', detail: 'Choose a program and press Start on the HMI.' },
        { id: 'estop-during-run', title: 'Trigger an emergency stop', detail: 'While the program runs, press the emergency stop and read why the robot stopped.' },
        { id: 'alarm-acknowledged', title: 'Acknowledge the alarm', detail: 'Acknowledge the alarm and notice that its condition is still present.' },
        { id: 'reset-after-stop', title: 'Release and reset', detail: 'Release the emergency stop, then press Reset. Nothing restarts.' },
        { id: 'restarted-after-reset', title: 'Recover and restart', detail: 'Move the robot home in Manual mode, select Automatic and press Start.' },
        { id: 'completed-after-recovery', title: 'Complete the cycle and review', detail: 'Let the program finish, then read the event log and the alarm history.' },
    ];
    return steps.map((s) => ({ ...s, done: s.id === 'inspect' ? state.milestones.length > 0 : did(s.id) }));
}

export const formatClock = (ms: number): string => `T+${(ms / 1000).toFixed(1)} s`;

/* ---------------- Views of the PLC for the pendant and the HMI ---------------- */

/** The PLC's robot-enable interlock, evaluated by the Control Logic Lab's interlock engine. */
export function getEnableInterlock(state: MachineState): InterlockEvaluation {
    return evaluateInterlock(CELL_PROJECT.interlocks[0], state.plc, CELL_PLC_VARIABLES);
}

/** The PLC's inputs and outputs as the I/O monitor shows them. */
export function getCellIo(state: MachineState): IoPoint[] {
    return getIoSnapshot(state.plc, CELL_PLC_VARIABLES);
}
