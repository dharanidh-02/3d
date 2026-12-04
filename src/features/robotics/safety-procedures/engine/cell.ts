/**
 * Task 12 Safety & Procedures Lab: the safety-state layer of the practice cell. A pure,
 * deterministic reducer.
 *
 * It does NOT hold a second machine or safety state. The robot, the cell PLC, the
 * emergency-stop latch, the reset rule and the "nothing restarts by itself" rule are the
 * Machine Operation Lab engine (machineReducer). This layer only:
 *   - evaluates the safety devices (devices.ts) from where the learner put the test objects,
 *   - presents the result to that engine through its existing inputs,
 *   - keeps the restart interlock of the protective devices, and
 *   - records events with the previous and the new state.
 *
 * Mapping to the existing engine:
 *   any emergency stop pressed        -> press-estop / release-estop
 *   protective stop demanded/latched  -> its protective-device input (PLC input GuardDoorClosed = FALSE)
 *   object in the warning field       -> program speed override 25 %
 *
 * EDUCATIONAL MODEL, NOT A SAFETY SYSTEM. Every state here is a software variable. A real
 * cell uses safety-rated devices, wiring and a validated safety controller, and its reset
 * and restart requirements come from its risk assessment.
 */

import { getActiveAlarms, getEnableInterlock, machineReducer, createMachine, robotEnabled, startBlockers, type MachineAction, type MachineState } from '../../machine-operation/engine/machine';
import { GENERIC_SIX_AXIS } from '../../system-simulation/engine/robot';
import {
    CELL,
    CURTAIN,
    ESTOP_DEVICES,
    OBJECT_RADIUS,
    OBJECT_START,
    PROBE_LIMITS,
    RANGE_LIMITS,
    SCANNER_MOUNTS,
    createCurtain,
    createProbe,
    createScanner,
    evaluateCurtain,
    evaluateScanner,
    getActiveFieldSet,
    getMount,
    type CurtainProbe,
    type CurtainState,
    type CurtainStatus,
    type FieldKind,
    type FloorObject,
    type ScannerState,
    type ScannerZone,
} from './devices';
import type { Point } from './geometry';

export const SAFETY_LAB_NOTICE = 'Training simulation only. The scanner fields, light curtain, emergency-stop chain and reset logic here are software models with invented dimensions. They are not certified safety functions, they do not qualify or authorise anyone, and they do not replace a risk assessment, safety-rated hardware or a site procedure.';

/** Speed while something is in the warning field. Practice simulation value. */
export const WARNING_SPEED_PERCENT = 25;
const EVENT_LIMIT = 300;

export type CellStatus = 'Emergency stop' | 'Protective stop' | 'Returning to home' | 'Running' | 'Ready' | 'Stopped';
export type EventCategory = 'device' | 'safety-state' | 'machine' | 'learner-action' | 'refused' | 'scenario';

export interface SafetyEvent {
    id: string;
    /** Simulated time in milliseconds since the simulation started. */
    atMs: number;
    category: EventCategory;
    /** The device or component the event is about. */
    device: string;
    description: string;
    previous: string | null;
    current: string | null;
    /** The scenario that was running, or null in free exploration. */
    scenarioId: string | null;
}

export type FeedbackKind = 'info' | 'stop' | 'refused' | 'unsafe' | 'success';

export interface Feedback {
    kind: FeedbackKind;
    title: string;
    text: string;
}

export interface SafetyCellState {
    /** The existing machine engine: robot, cell PLC, emergency-stop latch, alarms. */
    machine: MachineState;
    scanner: ScannerState;
    object: FloorObject;
    curtain: CurtainState;
    probe: CurtainProbe;
    /** Which emergency-stop buttons are pressed. */
    estops: Record<string, boolean>;
    /** Restart interlock: set by a protective stop, cleared only by Reset when the devices are clear. */
    protectiveLatched: boolean;
    /** Which device demanded the latched protective stop. */
    protectiveCause: string | null;
    /** The learner asked for continuous production cycles. */
    cycleRequested: boolean;
    /** The robot is being returned to home at reduced speed. */
    recovering: boolean;
    events: SafetyEvent[];
    eventCounter: number;
    feedback: Feedback | null;
    scenarioId: string | null;
}

export type CellAction =
    | { type: 'set-scanner-mount'; mountId: string }
    | { type: 'set-field-set'; fieldSetId: string }
    | { type: 'set-field-range'; fieldSetId: string; kind: FieldKind; range: number }
    | { type: 'set-field-visible'; kind: FieldKind; visible: boolean }
    | { type: 'place-object'; position: Point }
    | { type: 'remove-object' }
    | { type: 'set-curtain-active'; active: boolean }
    | { type: 'set-curtain-pitch'; pitch: number }
    | { type: 'set-probe'; height?: number; diameter?: number }
    | { type: 'insert-probe' }
    | { type: 'remove-probe' }
    | { type: 'press-estop'; id: string }
    | { type: 'release-estop'; id: string }
    | { type: 'request-reset' }
    | { type: 'return-home' }
    | { type: 'start-cycle' }
    | { type: 'stop-cycle' }
    | { type: 'tick'; seconds: number };

/** Short description of an action, for the event history. */
export const ACTION_LABEL: Record<Exclude<CellAction['type'], 'tick'>, string> = {
    'set-scanner-mount': 'Change the scanner position',
    'set-field-set': 'Switch the field set',
    'set-field-range': 'Change a field range',
    'set-field-visible': 'Show or hide a field',
    'place-object': 'Place the test object on the floor',
    'remove-object': 'Remove the test object from the floor',
    'set-curtain-active': 'Switch the light curtain',
    'set-curtain-pitch': 'Change the beam spacing',
    'set-probe': 'Change the test object for the opening',
    'insert-probe': 'Put the test object into the opening',
    'remove-probe': 'Take the test object out of the opening',
    'press-estop': 'Press an emergency stop',
    'release-estop': 'Release an emergency stop',
    'request-reset': 'Request reset',
    'return-home': 'Return the robot to home',
    'start-cycle': 'Start the cycle',
    'stop-cycle': 'Stop the cycle',
};

/* ---------------- Derived state ---------------- */

export const scannerZone = (s: SafetyCellState): ScannerZone => evaluateScanner(s.scanner, s.object);
export const curtainEvaluation = (s: SafetyCellState) => evaluateCurtain(s.curtain, s.probe);
export const estopChainHealthy = (s: SafetyCellState): boolean => ESTOP_DEVICES.every((d) => !s.estops[d.id]);
const jointsAtHome = (machine: MachineState): boolean => machine.robot.joints.every((q, i) => Math.abs(q - GENERIC_SIX_AXIS.home[i]) < 1e-6);
/** The robot is exactly at its home joint position. */
export const robotAtHome = (s: SafetyCellState): boolean => jointsAtHome(s.machine);
export const isRunning = (s: SafetyCellState): boolean => s.machine.programState === 'running';

/** The protective devices that demand a stop right now. Empty when none does. */
export function protectiveDemands(s: SafetyCellState): string[] {
    const demands: string[] = [];
    if (scannerZone(s) === 'protective') demands.push('The test object is inside the scanner protective field.');
    const curtain = curtainEvaluation(s).status;
    if (curtain === 'interrupted') demands.push('A light-curtain beam is interrupted.');
    if (curtain === 'off') demands.push('The light curtain is switched off, so its outputs are off.');
    return demands;
}

export function getCellStatus(s: SafetyCellState): CellStatus {
    if (s.machine.estopLatched) return 'Emergency stop';
    if (s.protectiveLatched) return 'Protective stop';
    if (s.recovering) return 'Returning to home';
    if (isRunning(s)) return 'Running';
    return startRefusals(s).length === 0 ? 'Ready' : 'Stopped';
}

/** Why Reset would be refused now. Empty when it would be accepted. */
export function resetRefusals(s: SafetyCellState): string[] {
    const reasons: string[] = [];
    for (const d of ESTOP_DEVICES) if (s.estops[d.id]) reasons.push(`${d.name} is still pressed. Release it first.`);
    return [...reasons, ...protectiveDemands(s)];
}

/** Why the robot cannot be returned to home now. */
export function returnHomeRefusals(s: SafetyCellState): string[] {
    const reasons: string[] = [];
    if (s.machine.estopLatched) reasons.push(estopChainHealthy(s) ? 'The emergency stop has not been reset.' : 'An emergency stop is pressed.');
    if (s.protectiveLatched) reasons.push(protectiveDemands(s).length ? 'A protective device demands a stop.' : 'The protective stop has not been reset.');
    if (isRunning(s)) reasons.push('The cycle is running. Stop it first.');
    return reasons;
}

/** Why Start would be refused now. */
export function startRefusals(s: SafetyCellState): string[] {
    const reasons: string[] = [];
    if (s.machine.estopLatched) reasons.push(estopChainHealthy(s) ? 'The emergency stop has not been reset.' : 'An emergency stop is pressed.');
    if (s.protectiveLatched) reasons.push(protectiveDemands(s).length ? 'A protective device demands a stop.' : 'The protective stop has not been reset.');
    if (s.recovering) reasons.push('The robot is still returning to home.');
    if (!reasons.length && !robotAtHome(s) && !isRunning(s)) reasons.push('The robot is not at its home position. Return it to home first.');
    return reasons;
}

/** The machine alarms raised by the existing engine, for display. */
export const getMachineAlarms = (s: SafetyCellState) => getActiveAlarms(s.machine);
/** The cell PLC's robot-enable permissives, from the existing interlock engine. */
export const getPermissives = (s: SafetyCellState) => getEnableInterlock(s.machine);
export const isRobotEnabled = (s: SafetyCellState): boolean => robotEnabled(s.machine);

/* ---------------- Creation ---------------- */

export function createSafetyCell(): SafetyCellState {
    const machine = machineReducer(createMachine(), { type: 'set-mode', mode: 'auto' });
    return {
        machine,
        scanner: createScanner(),
        object: { present: false, position: { ...OBJECT_START }, radius: OBJECT_RADIUS },
        curtain: createCurtain(),
        probe: createProbe(),
        estops: Object.fromEntries(ESTOP_DEVICES.map((d) => [d.id, false])),
        protectiveLatched: false,
        protectiveCause: null,
        cycleRequested: false,
        recovering: false,
        events: [],
        eventCounter: 0,
        feedback: null,
        scenarioId: null,
    };
}

/* ---------------- Events ---------------- */

export function addEvent(s: SafetyCellState, event: Omit<SafetyEvent, 'id' | 'atMs' | 'scenarioId'>): SafetyCellState {
    const eventCounter = s.eventCounter + 1;
    const entry: SafetyEvent = { ...event, id: `E-${String(eventCounter).padStart(4, '0')}`, atMs: s.machine.clockMs, scenarioId: s.scenarioId };
    return { ...s, eventCounter, events: [...s.events, entry].slice(-EVENT_LIMIT) };
}

const ZONE_LABEL: Record<ScannerZone, string> = { clear: 'Fields clear', warning: 'Warning field entered', protective: 'Protective field entered' };
const CURTAIN_LABEL: Record<CurtainStatus, string> = { off: 'Switched off (outputs off)', clear: 'Beams clear (outputs on)', interrupted: 'Beam interrupted (outputs off)' };
export { ZONE_LABEL, CURTAIN_LABEL };

const machineAll = (machine: MachineState, ...actions: MachineAction[]): MachineState => actions.reduce(machineReducer, machine);

/**
 * After every action: present the device states to the machine engine, latch a protective
 * stop, and record what changed.
 */
function settle(before: SafetyCellState, changed: SafetyCellState): SafetyCellState {
    let s = changed;
    let machine = s.machine;

    // Emergency-stop chain: any pressed button opens it.
    const chainOpen = !estopChainHealthy(s);
    if (chainOpen && !machine.estopPressed) machine = machineReducer(machine, { type: 'press-estop' });
    if (!chainOpen && machine.estopPressed) machine = machineReducer(machine, { type: 'release-estop' });

    // Protective devices: a demand latches until Reset.
    const demands = protectiveDemands(s);
    if (demands.length && !s.protectiveLatched) s = { ...s, protectiveLatched: true, protectiveCause: demands[0] };
    if (machine.guardDoorClosed === s.protectiveLatched) machine = machineReducer(machine, { type: 'set-condition', name: 'guardDoorClosed', value: !s.protectiveLatched });

    // Any stop cancels the cycle request and a return to home.
    if (machine.estopLatched || s.protectiveLatched) {
        if (s.recovering) machine = machineAll(machine, { type: 'set-enabling', state: 'released' }, { type: 'set-mode', mode: 'auto' });
        s = { ...s, cycleRequested: false, recovering: false };
    }

    // Warning field: reduced speed while something is in it.
    const speed = scannerZone(s) === 'warning' ? WARNING_SPEED_PERCENT : 100;
    if (machine.speedPercent !== speed) machine = machineReducer(machine, { type: 'set-speed', percent: speed });

    s = { ...s, machine };
    return recordChanges(before, s);
}

function recordChanges(before: SafetyCellState, after: SafetyCellState): SafetyCellState {
    let s = after;
    const zoneBefore = scannerZone(before);
    const zoneAfter = scannerZone(after);
    if (zoneBefore !== zoneAfter) {
        s = addEvent(s, { category: 'device', device: 'Safety scanner', description: zoneAfter === 'protective' ? 'The test object is detected in the protective field.' : zoneAfter === 'warning' ? 'The test object is detected in the warning field.' : 'The scanner fields are clear.', previous: ZONE_LABEL[zoneBefore], current: ZONE_LABEL[zoneAfter] });
        if (zoneAfter === 'warning') s = { ...s, feedback: { kind: 'info', title: 'Warning field entered', text: `The scanner reports an object in its warning field. The warning field is not a safety function: here it only reduces the program speed to ${WARNING_SPEED_PERCENT} % and nothing stops.` } };
        if (zoneAfter === 'clear' && zoneBefore === 'warning' && !after.protectiveLatched) s = { ...s, feedback: { kind: 'info', title: 'Fields clear', text: 'The warning field is clear, so the program speed returns to 100 %. A warning-field speed reduction is not latched.' } };
    }
    const curtainBefore = curtainEvaluation(before);
    const curtainAfter = curtainEvaluation(after);
    if (curtainBefore.status !== curtainAfter.status) {
        s = addEvent(s, { category: 'device', device: 'Light curtain', description: curtainAfter.status === 'interrupted' ? `${curtainAfter.interruptedBeams.length} beam${curtainAfter.interruptedBeams.length === 1 ? ' is' : 's are'} interrupted by the test object.` : curtainAfter.status === 'off' ? 'The light curtain is switched off.' : 'All beams are clear.', previous: CURTAIN_LABEL[curtainBefore.status], current: CURTAIN_LABEL[curtainAfter.status] });
    }
    if (curtainAfter.undetectedIntrusion && after.curtain.active && !(curtainBefore.undetectedIntrusion && before.curtain.active)) {
        s = addEvent(s, { category: 'device', device: 'Light curtain', description: 'The test object is in the opening but no beam is interrupted: it is not detected.', previous: null, current: 'Undetected object in the opening' });
        s = { ...s, feedback: { kind: 'unsafe', title: 'Object in the opening is not detected', text: after.probe.height - after.probe.diameter / 2 > beamTop(after) || after.probe.height + after.probe.diameter / 2 < CURTAIN.lowestBeam ? 'The test object is outside the height covered by the beams, so no beam sees it. A light curtain protects only the area its beams cross.' : 'The test object fits between two beams. An object smaller than the beam spacing can pass undetected: this is what the resolution of a light curtain describes.' } };
    }
    const chainBefore = estopChainHealthy(before);
    const chainAfter = estopChainHealthy(after);
    if (chainBefore !== chainAfter) s = addEvent(s, { category: 'device', device: 'Emergency-stop chain', description: chainAfter ? 'Every emergency stop is released. The chain is closed, but the stop stays latched until Reset.' : 'An emergency stop is pressed. The chain is open.', previous: chainBefore ? 'Chain closed' : 'Chain open', current: chainAfter ? 'Chain closed' : 'Chain open' });
    if (before.machine.estopLatched !== after.machine.estopLatched) s = addEvent(s, { category: 'safety-state', device: 'Safety logic', description: after.machine.estopLatched ? 'Emergency stop latched: all motion is inhibited.' : 'Emergency stop latch cleared by Reset. Nothing has been restarted.', previous: before.machine.estopLatched ? 'Emergency stop latched' : 'No emergency stop', current: after.machine.estopLatched ? 'Emergency stop latched' : 'No emergency stop' });
    if (before.protectiveLatched !== after.protectiveLatched) s = addEvent(s, { category: 'safety-state', device: 'Safety logic', description: after.protectiveLatched ? `Protective stop latched. ${after.protectiveCause ?? ''}`.trim() : 'Protective stop latch cleared by Reset. Nothing has been restarted.', previous: before.protectiveLatched ? 'Protective stop latched' : 'No protective stop', current: after.protectiveLatched ? 'Protective stop latched' : 'No protective stop' });
    const enabledBefore = robotEnabled(before.machine);
    const enabledAfter = robotEnabled(after.machine);
    if (enabledBefore !== enabledAfter) s = addEvent(s, { category: 'machine', device: 'Cell PLC', description: enabledAfter ? 'The cell PLC enables the robot.' : 'The cell PLC removes the robot enable.', previous: enabledBefore ? 'Robot enable ON' : 'Robot enable OFF', current: enabledAfter ? 'Robot enable ON' : 'Robot enable OFF' });
    if (before.machine.speedPercent !== after.machine.speedPercent) s = addEvent(s, { category: 'machine', device: 'Robot', description: `Program speed set to ${after.machine.speedPercent} %.`, previous: `${before.machine.speedPercent} %`, current: `${after.machine.speedPercent} %` });
    const statusBefore = getCellStatus(before);
    const statusAfter = getCellStatus(s);
    if (statusBefore !== statusAfter) {
        s = addEvent(s, { category: 'machine', device: 'Robot cell', description: `Cell status: ${statusAfter}.`, previous: statusBefore, current: statusAfter });
        if (statusAfter === 'Emergency stop') s = { ...s, feedback: { kind: 'stop', title: 'Emergency stop', text: 'An emergency stop opened the chain. The safety logic latched the stop, the cell PLC removed the robot enable and the robot stopped. Releasing the button will not restart anything: a Reset and a new Start are needed.' } };
        else if (statusAfter === 'Protective stop') s = { ...s, feedback: { kind: 'stop', title: 'Protective stop', text: `${s.protectiveCause ?? 'A protective device demanded a stop.'} The safety logic latched a protective stop, the cell PLC removed the robot enable and motion is inhibited. When the device is clear again the cell stays stopped until Reset and a new Start.` } };
    }
    return s;
}

const beamTop = (s: SafetyCellState): number => CURTAIN.lowestBeam + Math.floor((CURTAIN.protectedTop - CURTAIN.lowestBeam) / s.curtain.pitch + 1e-9) * s.curtain.pitch;

function refuse(before: SafetyCellState, action: CellAction, title: string, reasons: string[]): SafetyCellState {
    const label = action.type === 'tick' ? 'Tick' : ACTION_LABEL[action.type];
    const s = addEvent(before, { category: 'refused', device: 'Safety logic', description: `${label} refused: ${reasons.join(' ')}`, previous: getCellStatus(before), current: getCellStatus(before) });
    return { ...s, feedback: { kind: 'refused', title, text: reasons.join(' ') } };
}

const clampNumber = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
const CONFIGURATION_LOCK = 'Stop the cycle before changing the configuration of a safety device.';

/* ---------------- Reducer ---------------- */

export function cellReducer(state: SafetyCellState, action: CellAction): SafetyCellState {
    if (action.type === 'tick') {
        if (!(action.seconds > 0)) return state;
        let machine = machineReducer(state.machine, { type: 'tick', seconds: action.seconds });
        let s: SafetyCellState = { ...state, machine };
        if (s.recovering) {
            machine = machineReducer(machine, { type: 'move-home', seconds: action.seconds });
            s = { ...s, machine };
            if (jointsAtHome(machine)) {
                s = { ...s, recovering: false, machine: machineAll(machine, { type: 'set-enabling', state: 'released' }, { type: 'set-mode', mode: 'auto' }) };
                s = addEvent(s, { category: 'machine', device: 'Robot', description: 'The robot is at its home position. Automatic mode is selected again; the cell waits for Start.', previous: 'Returning to home', current: 'At home' });
            }
        } else if (s.cycleRequested && machine.programState === 'completed') {
            // Continuous production: the next cycle starts while the enable is still present.
            s = { ...s, machine: machineReducer(machine, { type: 'start' }) };
        }
        return settle(state, s);
    }

    // Every learner action is recorded, accepted or not.
    const logged = addEvent(state, { category: 'learner-action', device: 'Learner', description: ACTION_LABEL[action.type] + describeTarget(action), previous: null, current: null });

    switch (action.type) {
        case 'set-scanner-mount': {
            if (!SCANNER_MOUNTS.some((m) => m.id === action.mountId) || action.mountId === state.scanner.mountId) return state;
            if (isRunning(state)) return refuse(logged, action, 'Configuration change refused', [CONFIGURATION_LOCK]);
            return settle(state, { ...logged, scanner: { ...state.scanner, mountId: action.mountId } });
        }
        case 'set-field-set': {
            if (!state.scanner.fieldSets.some((f) => f.id === action.fieldSetId) || action.fieldSetId === state.scanner.activeFieldSetId) return state;
            // Field sets are switched while the machine runs (that is their purpose).
            return settle(state, { ...logged, scanner: { ...state.scanner, activeFieldSetId: action.fieldSetId } });
        }
        case 'set-field-range': {
            const set = state.scanner.fieldSets.find((f) => f.id === action.fieldSetId);
            if (!set || !Number.isFinite(action.range)) return state;
            if (isRunning(state)) return refuse(logged, action, 'Configuration change refused', [CONFIGURATION_LOCK]);
            const limits = RANGE_LIMITS[action.kind];
            const range = Math.round(clampNumber(action.range, limits.min, limits.max) * 100) / 100;
            // The warning field is never smaller than the protective field.
            const next = action.kind === 'protective' ? { ...set, protectiveRange: range, warningRange: Math.max(set.warningRange, range) } : { ...set, warningRange: Math.max(range, set.protectiveRange) };
            return settle(state, { ...logged, scanner: { ...state.scanner, fieldSets: state.scanner.fieldSets.map((f) => (f === set ? next : f)) } });
        }
        case 'set-field-visible':
            // Display only: detection does not depend on it, so it is not an event.
            return { ...state, scanner: { ...state.scanner, [action.kind === 'protective' ? 'showProtective' : 'showWarning']: action.visible } };
        case 'place-object': {
            if (!Number.isFinite(action.position.x) || !Number.isFinite(action.position.y)) return state;
            const position = { x: clampNumber(action.position.x, CELL.view.minX + OBJECT_RADIUS, CELL.view.maxX - OBJECT_RADIUS), y: clampNumber(action.position.y, CELL.view.minY + OBJECT_RADIUS, CELL.view.maxY - OBJECT_RADIUS) };
            return settle(state, { ...logged, object: { ...state.object, present: true, position } });
        }
        case 'remove-object':
            if (!state.object.present) return state;
            return settle(state, { ...logged, object: { ...state.object, present: false, position: { ...OBJECT_START } } });
        case 'set-curtain-active':
            if (state.curtain.active === action.active) return state;
            return settle(state, { ...logged, curtain: { ...state.curtain, active: action.active } });
        case 'set-curtain-pitch': {
            if (!(CURTAIN.pitches as readonly number[]).includes(action.pitch) || action.pitch === state.curtain.pitch) return state;
            if (isRunning(state)) return refuse(logged, action, 'Configuration change refused', [CONFIGURATION_LOCK]);
            return settle(state, { ...logged, curtain: { ...state.curtain, pitch: action.pitch } });
        }
        case 'set-probe': {
            const height = action.height !== undefined && Number.isFinite(action.height) ? clampNumber(action.height, PROBE_LIMITS.height.min, PROBE_LIMITS.height.max) : state.probe.height;
            const diameter = action.diameter !== undefined && Number.isFinite(action.diameter) ? clampNumber(action.diameter, PROBE_LIMITS.diameter.min, PROBE_LIMITS.diameter.max) : state.probe.diameter;
            if (height === state.probe.height && diameter === state.probe.diameter) return state;
            // Moving the object is not logged on every slider step; device changes still are.
            return settle(state, { ...state, probe: { ...state.probe, height, diameter } });
        }
        case 'insert-probe':
            if (state.probe.inserted) return state;
            return settle(state, { ...logged, probe: { ...state.probe, inserted: true } });
        case 'remove-probe':
            if (!state.probe.inserted) return state;
            return settle(state, { ...logged, probe: { ...state.probe, inserted: false } });
        case 'press-estop':
            if (!(action.id in state.estops) || state.estops[action.id]) return state;
            return settle(state, { ...logged, estops: { ...state.estops, [action.id]: true } });
        case 'release-estop':
            if (!(action.id in state.estops) || !state.estops[action.id]) return state;
            return settle(state, { ...logged, estops: { ...state.estops, [action.id]: false } });
        case 'request-reset': {
            const reasons = resetRefusals(state);
            if (reasons.length) return refuse(logged, action, 'Reset refused', reasons);
            const hadLatch = state.machine.estopLatched || state.protectiveLatched;
            let s: SafetyCellState = { ...logged, protectiveLatched: false, protectiveCause: null };
            // Tell the machine engine first that the protective input is healthy, then reset it.
            s = { ...s, machine: machineAll(s.machine, { type: 'set-condition', name: 'guardDoorClosed', value: true }, { type: 'reset' }) };
            s = { ...s, feedback: hadLatch ? { kind: 'info', title: 'Reset accepted', text: 'The latched stop is cleared because every device is healthy. Reset only makes the cell ready: the robot stays stopped until it is returned to home and Start is pressed.' } : { kind: 'info', title: 'Nothing to reset', text: 'No stop was latched.' } };
            return settle(state, s);
        }
        case 'return-home': {
            const reasons = returnHomeRefusals(state);
            if (reasons.length) return refuse(logged, action, 'Return to home refused', reasons);
            if (robotAtHome(state) || state.recovering) return state;
            const machine = machineAll(state.machine, { type: 'stop' }, { type: 'reset' }, { type: 'set-mode', mode: 'manual' }, { type: 'set-enabling', state: 'enabled' });
            return settle(state, { ...logged, recovering: true, cycleRequested: false, machine, feedback: { kind: 'info', title: 'Returning to home', text: 'The robot moves to its home position at reduced speed. Any stop demand interrupts the move.' } });
        }
        case 'start-cycle': {
            if (isRunning(state)) return state;
            const reasons = startRefusals(state);
            if (reasons.length) return refuse(logged, action, 'Start refused', reasons);
            const machine = machineReducer(state.machine, { type: 'start' });
            if (machine.programState !== 'running') return refuse({ ...logged, machine }, action, 'Start refused', machine.refusal?.reasons ?? startBlockers(machine));
            return settle(state, { ...logged, machine, cycleRequested: true, feedback: { kind: 'info', title: 'Cycle started', text: 'Every permissive is present, so the cell PLC enabled the robot and the program runs.' } });
        }
        case 'stop-cycle': {
            if (!isRunning(state) && !state.cycleRequested && !state.recovering) return state;
            let machine = machineReducer(state.machine, { type: 'stop' });
            if (state.recovering) machine = machineAll(machine, { type: 'set-enabling', state: 'released' }, { type: 'set-mode', mode: 'auto' });
            return settle(state, { ...logged, machine, cycleRequested: false, recovering: false, feedback: { kind: 'info', title: 'Cycle stopped', text: 'A normal stop. The robot enable is removed; return the robot to home before the next start.' } });
        }
    }
}

function describeTarget(action: CellAction): string {
    switch (action.type) {
        case 'press-estop':
        case 'release-estop':
            return `: ${ESTOP_DEVICES.find((d) => d.id === action.id)?.name ?? action.id}.`;
        case 'place-object':
            return ` at X ${action.position.x.toFixed(2)} m, Y ${action.position.y.toFixed(2)} m.`;
        case 'set-scanner-mount':
            return `: ${SCANNER_MOUNTS.find((m) => m.id === action.mountId)?.name ?? action.mountId}.`;
        case 'set-field-set':
            return `: ${action.fieldSetId}.`;
        case 'set-field-range':
            return `: ${action.kind} field of ${action.fieldSetId} to ${action.range.toFixed(2)} m.`;
        case 'set-curtain-active':
            return action.active ? ' on.' : ' off.';
        case 'set-curtain-pitch':
            return ` to ${(action.pitch * 1000).toFixed(0)} mm.`;
        default:
            return '.';
    }
}

/** Facts about the scanner for the information panel. */
export function describeScanner(s: SafetyCellState): { mount: string; fieldSet: string; protectiveRange: number; warningRange: number; zone: ScannerZone } {
    const set = getActiveFieldSet(s.scanner);
    return { mount: getMount(s.scanner).name, fieldSet: set.name, protectiveRange: set.protectiveRange, warningRange: set.warningRange, zone: scannerZone(s) };
}
