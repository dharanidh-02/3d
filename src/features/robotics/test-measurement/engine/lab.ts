/**
 * Task 13 Test & Measurement Lab: the test execution engine. A pure reducer that joins the
 * bench, the robot cell of the other labs, the recorders, the instruments, the I/O checkout,
 * the guided exercises and the test records.
 *
 * A result is never set by the learner. A checkout passes or fails from what the simulation
 * showed while the point was being operated, and an exercise passes or fails from recorded
 * evidence and the learner's answer.
 */

import { cellReducer, createSafetyCell, type CellAction, type SafetyCellState } from '../../safety-procedures/engine/cell';
import { BENCH_NAME, DIGITAL_INPUTS, FAULTS, IO_POINTS, PULSE_FREQUENCY, PULSE_SOURCE_ID, benchReducer, benchSignals, circuitFor, createBench, getFault, getPoint, getPointView, waveformSources, type BenchAction, type BenchState, type FaultId } from './bench';
import { ROBOT_CELL_NAME, robotCellSignals } from './cellSignals';
import { measure, type MeterMode, type MeterReading } from './circuit';
import { captureWaveform, createRecorder, record, transitionsSince, type Recorder, type ScopeCapture, type ScopeSettings } from './signals';

export type Environment = 'bench' | 'robot-cell';
export const ENVIRONMENTS: { id: Environment; name: string; note: string }[] = [
    { id: 'bench', name: BENCH_NAME, note: 'I/O checkout, the instruments, the fault scenarios and the exercises run here.' },
    { id: 'robot-cell', name: ROBOT_CELL_NAME, note: 'Signal monitoring of the robot cell used by the Machine Operation and Safety labs. It has no wiring model, so the instruments are not available here.' },
];

export type TestStatus = 'Pass' | 'Fail' | 'Not Tested' | 'In Progress';

/** How long a device and its PLC image may differ before it counts as a mismatch. Practice simulation value. */
export const SETTLE_MS = 300;

/* ---------------- Records ---------------- */

export interface MeasurementRecord {
    id: string;
    /** Simulated time. */
    atMs: number;
    /** Wall-clock time, supplied by the caller. */
    at: string;
    instrument: 'Multimeter' | 'Oscilloscope';
    mode: string;
    pointId: string;
    /** Where the leads were, or which signal was shown. */
    connection: string;
    /** null: no number (OL, invalid, not triggered). */
    value: number | null;
    unit: string;
    display: string;
    status: string;
    /** For the wire/contact checks: indexes of the two nodes. */
    nodes: [number, number] | null;
}

export interface TestRecord {
    id: string;
    exercise: string;
    pointId: string | null;
    instrument: string;
    result: string;
    unit: string;
    expected: string;
    actual: string;
    status: 'Pass' | 'Fail';
    atMs: number;
    at: string;
    observations: string;
}

export interface CheckoutSession {
    pointId: string;
    startedAtMs: number;
    /** Digital: the two states seen with expected and actual in agreement. */
    seenLow: boolean;
    seenHigh: boolean;
    /** Analog: values at which the PLC agreed with the transmitter. */
    analogSeen: number[];
    /** The first lasting disagreement, in words. */
    mismatch: string | null;
    mismatchSinceMs: number | null;
}

export interface MeterState {
    mode: MeterMode;
    pointId: string;
    red: number | null;
    black: number | null;
}

export interface ScopeState extends ScopeSettings {
    sourceId: string;
}

export interface ExerciseRun {
    exerciseId: string;
    /** Exercise 7: which fault scenario. */
    scenario: FaultId | null;
    status: 'in-progress' | 'passed' | 'failed';
    startedAtMs: number;
    /** Counters when the exercise started: evidence must be newer. */
    measurementsBefore: number;
    recordsBefore: number;
    feedback: string | null;
}

export interface Message {
    kind: 'info' | 'refused' | 'pass' | 'fail';
    text: string;
}

export interface LabState {
    env: Environment;
    bench: BenchState;
    cell: SafetyCellState;
    recorders: Record<Environment, Recorder>;
    checkout: CheckoutSession | null;
    pointStatus: Record<string, TestStatus>;
    meter: MeterState;
    scope: ScopeState;
    measurements: MeasurementRecord[];
    measurementCounter: number;
    records: TestRecord[];
    recordCounter: number;
    exercise: ExerciseRun | null;
    message: Message | null;
}

export type LabAction =
    | { type: 'set-environment'; env: Environment }
    | { type: 'bench'; action: BenchAction }
    | { type: 'cell'; action: CellAction }
    | { type: 'tick'; seconds: number }
    | { type: 'begin-checkout'; pointId: string }
    | { type: 'cancel-checkout' }
    | { type: 'record-checkout'; at: string; observations: string }
    | { type: 'set-meter'; meter: Partial<MeterState> }
    | { type: 'record-measurement'; at: string }
    | { type: 'set-scope'; scope: Partial<ScopeState> }
    | { type: 'record-scope'; at: string }
    | { type: 'start-exercise'; exerciseId: string; scenario?: FaultId }
    | { type: 'submit-exercise'; answer: string; at: string; observations: string }
    | { type: 'leave-exercise' }
    | { type: 'reset' }
    | { type: 'clear-history' }
    | { type: 'load-history'; history: StoredHistory };

/* ---------------- Exercises ---------------- */

export interface ExerciseCriterion {
    label: string;
    met: boolean;
}

export interface AnswerOption {
    id: string;
    label: string;
}

export interface ExerciseDefinition {
    id: string;
    number: number;
    title: string;
    objective: string;
    initialConditions: string;
    instrument: string;
    whyInstrument: string;
    procedure: string[];
    expectedObservation: string;
    /** The point the exercise is about. */
    pointId: string | null;
    /** The category of the workspace the exercise is done in. */
    category: 'checkout' | 'instruments' | 'signals';
    answer: { kind: 'choice'; question: string; options: AnswerOption[] } | { kind: 'number'; question: string; unit: string } | null;
}

const CAUSE_OPTIONS: AnswerOption[] = [...FAULTS.map((f) => ({ id: f.id, label: f.cause })), { id: 'no-fault', label: 'There is no fault: everything works as designed.' }];

export const EXERCISES: ExerciseDefinition[] = [
    { id: 'ex-di-checkout', number: 1, title: 'Digital input checkout', objective: 'Verify that the proximity sensor drives its own PLC input in both states.', initialConditions: 'Bench supply on, no target at the sensor, no fault.', instrument: 'I/O checkout', whyInstrument: 'A checkout compares the device with its PLC address directly; no meter is needed while the two agree.', procedure: ['Select DI-3 and begin its checkout.', 'Put the target in front of the sensor, then take it away.', 'Record the checkout result.'], expectedObservation: 'PLC input DI-3 goes HIGH with the target and LOW without it.', pointId: 'DI-3', category: 'checkout', answer: null },
    { id: 'ex-do-checkout', number: 2, title: 'Digital output checkout', objective: 'Switch the motor command on and off and verify that its load follows.', initialConditions: 'Bench supply on, safety input healthy, motor command off.', instrument: 'I/O checkout', whyInstrument: 'The checkout compares what the PLC commands with whether the load is energised.', procedure: ['Select DQ-1 and begin its checkout.', 'Press and release Start: the motor command seals in.', 'Press and release Stop.', 'Record the checkout result.'], expectedObservation: 'The contactor coil is energised while the PLC output is ON, and not energised while it is OFF.', pointId: 'DQ-1', category: 'checkout', answer: null },
    { id: 'ex-voltage', number: 3, title: 'Voltage measurement', objective: 'Measure the signal voltage of a digital input in both states.', initialConditions: 'Bench supply on, no fault.', instrument: 'Multimeter, DC voltage', whyInstrument: 'A digital input is a DC level that holds still, so a multimeter shows it directly.', procedure: ['Choose the multimeter, DC voltage, on the DI-3 loop.', 'Red lead on PLC terminal DI-3, black lead on 0 V.', 'Record one reading without the target and one with the target.'], expectedObservation: 'About 0 V without the target and close to 24 V with it.', pointId: 'DI-3', category: 'instruments', answer: { kind: 'choice', question: 'Why is the reading with the target slightly below 24 V?', options: [{ id: 'drop', label: 'A little voltage drops across the contact and the wire, which are in series with the input.' }, { id: 'ac', label: 'The supply is AC, so a DC meter reads low.' }, { id: 'meter', label: 'The meter is out of calibration.' }] } },
    { id: 'ex-continuity', number: 4, title: 'Continuity testing', objective: 'Find an open circuit with the supply switched off.', initialConditions: 'Bench supply off. The target is at the proximity sensor. PLC input DI-3 stayed LOW before the supply was switched off.', instrument: 'Multimeter, continuity', whyInstrument: 'Continuity is tested without power: the meter supplies its own test voltage, so a broken path shows as OL.', procedure: ['Choose the multimeter, continuity, on the DI-3 loop. Keep the supply off.', 'Test the contact: +24 V supply to device output.', 'Test the wire: device output to PLC terminal.', 'Record what you find and choose the cause.'], expectedObservation: 'One part of the loop gives a tone and one shows OL.', pointId: 'DI-3', category: 'instruments', answer: { kind: 'choice', question: 'Where is the open circuit?', options: [{ id: 'contact', label: 'The sensor contact is open.' }, { id: 'wire', label: 'The wire between the sensor and the PLC terminal is open.' }, { id: 'none', label: 'Nowhere: both parts have continuity.' }] } },
    { id: 'ex-sensor-signal', number: 5, title: 'Sensor signal inspection', objective: 'Watch a sensor transition travel through the PLC to an output.', initialConditions: 'Bench supply on, motor command off, no part at the conveyor end.', instrument: 'Signal monitor and traces', whyInstrument: 'A transition is an event in time. Traces of the device, the input and the output show their order.', procedure: ['Press and release Start so that the conveyor runs.', 'Put a part at the conveyor end, then take it away.', 'Read the traces of the part sensor, PLC input DI-5 and conveyor command DQ-2.'], expectedObservation: 'DI-5 follows the sensor, and the conveyor command changes on the next PLC scan.', pointId: 'DI-5', category: 'signals', answer: { kind: 'choice', question: 'What did the conveyor command do when the part was detected?', options: [{ id: 'on', label: 'It switched on.' }, { id: 'off', label: 'It switched off.' }, { id: 'same', label: 'It did not change.' }] } },
    { id: 'ex-scope', number: 6, title: 'Oscilloscope signal analysis', objective: 'Read the frequency of a pulse signal from its waveform.', initialConditions: 'Bench supply on, conveyor running. The pulse sensor on the conveyor drive gives a 24 V square wave.', instrument: 'Oscilloscope', whyInstrument: 'The pulse signal changes many times a second. A multimeter would show only an average; an oscilloscope shows the shape and the period.', procedure: ['Choose the oscilloscope and the conveyor pulse sensor.', 'Set the time base so that a few periods fit on the screen.', 'Record the capture, then enter the frequency.'], expectedObservation: 'A triggered square wave between 0 V and 24 V.', pointId: null, category: 'instruments', answer: { kind: 'number', question: 'What is the frequency of the pulse signal?', unit: 'Hz' } },
    { id: 'ex-fault', number: 7, title: 'Signal fault diagnosis', objective: 'Investigate an abnormal signal and determine its cause.', initialConditions: 'Bench supply on. One fault is present; it is not shown.', instrument: 'Your choice', whyInstrument: 'Start with the symptoms and the I/O checkout to find the point, then pick the instrument that can tell the possible causes apart.', procedure: ['Read the symptoms.', 'Investigate with the checkout, the multimeter or the traces, and record at least one test or measurement.', 'Choose the cause.'], expectedObservation: 'Your recorded evidence points to one cause.', pointId: null, category: 'signals', answer: { kind: 'choice', question: 'What is the cause?', options: CAUSE_OPTIONS } },
];

export const getExercise = (id: string): ExerciseDefinition | undefined => EXERCISES.find((e) => e.id === id);

/** Applies the starting conditions of an exercise to a fresh bench. */
function setupBench(exerciseId: string, scenario: FaultId | null): BenchState {
    const apply = (bench: BenchState, ...actions: BenchAction[]) => actions.reduce(benchReducer, bench);
    const settle = (bench: BenchState) => apply(bench, { type: 'tick', seconds: 0.2 }, { type: 'tick', seconds: 0.2 });
    const fresh = createBench();
    switch (exerciseId) {
        case 'ex-continuity':
            return apply(settle(apply(fresh, { type: 'inject-fault', fault: 'missing-sensor-signal' }, { type: 'operate-device', name: 'ProxSensor', actuated: true })), { type: 'set-power', on: false });
        case 'ex-scope':
            return settle(apply(settle(apply(fresh, { type: 'set-conveyor-speed', speed: 'fast' }, { type: 'operate-device', name: 'StartPB', actuated: true })), { type: 'operate-device', name: 'StartPB', actuated: false }));
        case 'ex-fault': {
            const bench = apply(fresh, { type: 'inject-fault', fault: scenario });
            // Put the bench into the state in which the symptom shows.
            if (scenario === 'missing-sensor-signal' || scenario === 'output-open-load' || scenario === 'wrong-mapping') return settle(apply(settle(apply(bench, { type: 'operate-device', name: 'StartPB', actuated: true })), { type: 'operate-device', name: 'StartPB', actuated: false }, { type: 'operate-device', name: 'ProxSensor', actuated: true }));
            return settle(bench);
        }
        default:
            return fresh;
    }
}

const newMeasurements = (lab: LabState, run: ExerciseRun): MeasurementRecord[] => lab.measurements.filter((m) => Number(m.id.slice(2)) > run.measurementsBefore);
const newRecords = (lab: LabState, run: ExerciseRun): TestRecord[] => lab.records.filter((r) => Number(r.id.slice(2)) > run.recordsBefore);

/** The evidence an exercise needs before it can be submitted, judged from recorded data. */
export function getExerciseCriteria(lab: LabState): ExerciseCriterion[] {
    const run = lab.exercise;
    if (!run) return [];
    const measurements = newMeasurements(lab, run);
    const records = newRecords(lab, run);
    const bench = lab.recorders.bench;
    const voltageAtTerminal = measurements.filter((m) => m.mode === 'DC voltage' && m.pointId === 'DI-3' && m.nodes?.[0] === 2 && m.nodes[1] === 3 && m.value !== null);
    switch (run.exerciseId) {
        case 'ex-di-checkout':
            return [{ label: 'A checkout result is recorded for DI-3', met: records.some((r) => r.pointId === 'DI-3' && r.exercise === 'I/O checkout') }];
        case 'ex-do-checkout':
            return [{ label: 'A checkout result is recorded for DQ-1', met: records.some((r) => r.pointId === 'DQ-1' && r.exercise === 'I/O checkout') }];
        case 'ex-voltage':
            return [
                { label: 'A DC voltage reading at PLC terminal DI-3 against 0 V with the target present is recorded', met: voltageAtTerminal.some((m) => m.value! >= 15) },
                { label: 'A DC voltage reading at the same points without the target is recorded', met: voltageAtTerminal.some((m) => m.value! < 5) },
            ];
        case 'ex-continuity': {
            const tests = measurements.filter((m) => (m.mode === 'Continuity' || m.mode === 'Resistance') && m.pointId === 'DI-3' && m.status !== 'invalid');
            const across = (a: number, b: number) => tests.some((m) => m.nodes !== null && Math.min(...m.nodes) === a && Math.max(...m.nodes) === b);
            return [
                { label: 'The contact is tested (supply to device output), supply off', met: across(0, 1) },
                { label: 'The wire is tested (device output to PLC terminal), supply off', met: across(1, 2) },
            ];
        }
        case 'ex-sensor-signal': {
            const input = transitionsSince(bench, 'DI-5', run.startedAtMs);
            const output = transitionsSince(bench, 'DQ-2', run.startedAtMs);
            return [
                { label: 'PLC input DI-5 went from LOW to HIGH', met: input.some((t) => t.to === 1) },
                { label: 'PLC input DI-5 went back from HIGH to LOW', met: input.some((t) => t.to === 0) },
                { label: 'The conveyor command DQ-2 was on and changed when the part was detected', met: output.some((t) => t.from === 1 && t.to === 0) },
            ];
        }
        case 'ex-scope':
            return [{ label: 'A triggered capture of the conveyor pulse sensor is recorded', met: measurements.some((m) => m.instrument === 'Oscilloscope' && m.pointId === PULSE_SOURCE_ID && m.value !== null) }];
        case 'ex-fault':
            return [{ label: 'At least one checkout result or measurement is recorded', met: measurements.length + records.length > 0 }];
        default:
            return [];
    }
}

/** The right answer of the running exercise. Never sent to the screen while the exercise is open. */
function correctAnswer(lab: LabState, run: ExerciseRun): { matches: (answer: string) => boolean; text: string } | null {
    switch (run.exerciseId) {
        case 'ex-voltage':
            return { matches: (a) => a === 'drop', text: 'The contact, the wire and the PLC input are in series, so a small part of the 24 V drops across the contact and the wire.' };
        case 'ex-continuity':
            return { matches: (a) => a === 'wire', text: getFault('missing-sensor-signal').explanation };
        case 'ex-sensor-signal':
            return { matches: (a) => a === 'off', text: 'The program holds the conveyor command on only while no part is detected, so the rising edge of DI-5 switches DQ-2 off on the next scan.' };
        case 'ex-scope': {
            const frequency = PULSE_FREQUENCY[lab.bench.conveyorSpeed];
            return { matches: (a) => a.trim() !== '' && Number.isFinite(Number(a)) && Math.abs(Number(a) - frequency) <= frequency * 0.1, text: `The signal model produces ${frequency} Hz at this conveyor speed: one period is ${1000 / frequency} ms.` };
        }
        case 'ex-fault':
            return run.scenario ? { matches: (a) => a === run.scenario, text: `${getFault(run.scenario).cause} ${getFault(run.scenario).explanation}` } : null;
        default:
            return null;
    }
}

/* ---------------- Creation and views ---------------- */

export function createLab(): LabState {
    const bench = createBench();
    const cell = createSafetyCell();
    return {
        env: 'bench',
        bench,
        cell,
        recorders: { bench: record(createRecorder(), 0, benchSignals(bench)), 'robot-cell': record(createRecorder(), 0, robotCellSignals(cell)) },
        checkout: null,
        pointStatus: Object.fromEntries(IO_POINTS.map((p) => [p.id, 'Not Tested' as TestStatus])),
        meter: { mode: 'dc-voltage', pointId: 'DI-3', red: null, black: null },
        scope: { sourceId: PULSE_SOURCE_ID, timePerDivisionMs: 50, triggerLevel: 12 },
        measurements: [],
        measurementCounter: 0,
        records: [],
        recordCounter: 0,
        exercise: null,
        message: null,
    };
}

export const getMeterCircuit = (lab: LabState) => circuitFor(lab.bench, lab.meter.pointId);

/** The live reading of the virtual multimeter. Calculated from the bench circuit; never random. */
export function getMeterReading(lab: LabState): MeterReading {
    return measure(lab.meter.mode, lab.env === 'bench' ? getMeterCircuit(lab) : null, lab.meter.red, lab.meter.black, lab.bench.powered);
}

export function getScopeCapture(lab: LabState): ScopeCapture | null {
    if (lab.env !== 'bench') return null;
    const source = waveformSources(lab.bench).find((s) => s.id === lab.scope.sourceId);
    return source ? captureWaveform(source, lab.bench.clockMs, lab.scope) : null;
}

export const activeClockMs = (lab: LabState): number => (lab.env === 'bench' ? lab.bench.clockMs : lab.cell.machine.clockMs);

export interface ReportSummary {
    total: number;
    passed: number;
    failed: number;
    /** I/O points that have no recorded checkout result. */
    notTested: number;
    pointsTotal: number;
    /** Whole percent of the I/O points with a recorded result. */
    checkoutCompletion: number;
    complete: boolean;
}

export function getReportSummary(lab: LabState): ReportSummary {
    const statuses = IO_POINTS.map((p) => lab.pointStatus[p.id]);
    const tested = statuses.filter((s) => s === 'Pass' || s === 'Fail').length;
    return { total: lab.records.length, passed: lab.records.filter((r) => r.status === 'Pass').length, failed: lab.records.filter((r) => r.status === 'Fail').length, notTested: statuses.length - tested, pointsTotal: statuses.length, checkoutCompletion: Math.floor((tested / statuses.length) * 100), complete: tested === statuses.length };
}

export type SignalHealth = 'Normal' | 'Mismatch' | 'Outside limits' | 'No change yet';

/* ---------------- Reducer ---------------- */

const say = (lab: LabState, kind: Message['kind'], text: string): LabState => ({ ...lab, message: { kind, text } });

/** After anything that changes the simulation: record the signals and update a running checkout. */
function observe(lab: LabState): LabState {
    const recorders = { bench: record(lab.recorders.bench, lab.bench.clockMs, benchSignals(lab.bench)), 'robot-cell': record(lab.recorders['robot-cell'], lab.cell.machine.clockMs, robotCellSignals(lab.cell)) };
    let next: LabState = recorders.bench === lab.recorders.bench && recorders['robot-cell'] === lab.recorders['robot-cell'] ? lab : { ...lab, recorders };
    const session = next.checkout;
    if (!session) return next;
    const view = getPointView(next.bench, session.pointId);
    if (!view) return next;
    const now = next.bench.clockMs;
    let updated = session;
    if (view.matches) {
        if (view.point.pointClass === 'Analog input') {
            const value = view.expected as number;
            if (!session.analogSeen.some((v) => Math.abs(v - value) < 0.05)) updated = { ...session, analogSeen: [...session.analogSeen, value] };
        } else if (view.expected === true && !session.seenHigh) updated = { ...session, seenHigh: true };
        else if (view.expected === false && !session.seenLow) updated = { ...session, seenLow: true };
        if (updated.mismatchSinceMs !== null) updated = { ...updated, mismatchSinceMs: null };
    } else if (session.mismatchSinceMs === null) updated = { ...session, mismatchSinceMs: now };
    else if (now - session.mismatchSinceMs >= SETTLE_MS && !session.mismatch) updated = { ...session, mismatch: `Expected ${view.expectedText}; found ${view.actualText}.` };
    if (updated !== session) next = { ...next, checkout: updated };
    return next;
}

/** True when the checkout has seen enough to be judged. */
export function checkoutReady(session: CheckoutSession): boolean {
    if (session.mismatch) return true;
    const point = getPoint(session.pointId);
    if (point?.pointClass === 'Analog input') return session.analogSeen.length >= 2 && Math.max(...session.analogSeen) - Math.min(...session.analogSeen) >= 1;
    return session.seenLow && session.seenHigh;
}

export function labReducer(lab: LabState, action: LabAction): LabState {
    switch (action.type) {
        case 'set-environment':
            if (action.env === lab.env) return lab;
            if (lab.exercise?.status === 'in-progress') return say(lab, 'refused', 'An exercise is running on the bench. Finish or leave it before changing the test environment.');
            return { ...lab, env: action.env, checkout: null, message: null };
        case 'tick': {
            if (!(action.seconds > 0)) return lab;
            return observe(lab.env === 'bench' ? { ...lab, bench: benchReducer(lab.bench, { type: 'tick', seconds: action.seconds }) } : { ...lab, cell: cellReducer(lab.cell, { type: 'tick', seconds: action.seconds }) });
        }
        case 'bench': {
            if (action.action.type === 'tick') return labReducer(lab, { type: 'tick', seconds: action.action.seconds });
            // During an exercise the fault and the bench reset are not the learner's to change.
            if (lab.exercise?.status === 'in-progress' && (action.action.type === 'inject-fault' || action.action.type === 'reset')) return say(lab, 'refused', 'The fault condition and the bench reset are locked while an exercise is running.');
            const bench = benchReducer(lab.bench, action.action);
            return bench === lab.bench ? lab : observe({ ...lab, bench });
        }
        case 'cell': {
            const cell = cellReducer(lab.cell, action.action);
            return cell === lab.cell ? lab : observe({ ...lab, cell });
        }
        case 'begin-checkout': {
            if (lab.env !== 'bench') return say(lab, 'refused', 'I/O checkout runs on the test bench.');
            if (!getPoint(action.pointId)) return lab;
            const session: CheckoutSession = { pointId: action.pointId, startedAtMs: lab.bench.clockMs, seenLow: false, seenHigh: false, analogSeen: [], mismatch: null, mismatchSinceMs: null };
            const previous = lab.checkout && lab.pointStatus[lab.checkout.pointId] === 'In Progress' ? { [lab.checkout.pointId]: 'Not Tested' as TestStatus } : {};
            return observe({ ...lab, checkout: session, pointStatus: { ...lab.pointStatus, ...previous, [action.pointId]: 'In Progress' }, message: { kind: 'info', text: `Checkout of ${action.pointId} started. Operate the point through both of its states, then record the result.` } });
        }
        case 'cancel-checkout':
            if (!lab.checkout) return lab;
            return { ...lab, checkout: null, pointStatus: { ...lab.pointStatus, [lab.checkout.pointId]: lab.pointStatus[lab.checkout.pointId] === 'In Progress' ? 'Not Tested' : lab.pointStatus[lab.checkout.pointId] }, message: null };
        case 'record-checkout': {
            const session = lab.checkout;
            if (!session) return say(lab, 'refused', 'No checkout is in progress. Select a point and begin its checkout.');
            const view = getPointView(lab.bench, session.pointId)!;
            if (!checkoutReady(session)) {
                const need = view.point.pointClass === 'Analog input' ? 'Change the pressure by at least 1 bar and let the reading follow' : `Still to be seen: ${[!session.seenLow && (view.point.pointClass === 'Digital input' ? 'the LOW state' : 'the OFF state'), !session.seenHigh && (view.point.pointClass === 'Digital input' ? 'the HIGH state' : 'the ON state')].filter(Boolean).join(' and ')}`;
                return say(lab, 'refused', `The result cannot be recorded yet. A point passes only after it has been operated and observed. ${need}.`);
            }
            const status = session.mismatch ? 'Fail' : 'Pass';
            const recordCounter = lab.recordCounter + 1;
            const entry: TestRecord = { id: `T-${String(recordCounter).padStart(3, '0')}`, exercise: 'I/O checkout', pointId: session.pointId, instrument: 'I/O checkout', result: view.valueText, unit: view.point.dataType === 'REAL' ? 'bar' : '', expected: view.point.pointClass === 'Digital output' ? 'The load follows the PLC output in both states' : view.point.pointClass === 'Analog input' ? 'The PLC value follows the transmitter' : 'The PLC input follows the device in both states', actual: session.mismatch ?? 'Followed in both states', status, atMs: lab.bench.clockMs, at: action.at, observations: action.observations.trim() };
            return { ...lab, checkout: null, records: [...lab.records, entry], recordCounter, pointStatus: { ...lab.pointStatus, [session.pointId]: status }, message: { kind: status === 'Pass' ? 'pass' : 'fail', text: status === 'Pass' ? `${session.pointId} passed: expected and actual agreed in every state that was operated.` : `${session.pointId} failed. ${session.mismatch}` } };
        }
        case 'set-meter': {
            const meter = { ...lab.meter, ...action.meter };
            // Changing the circuit takes the leads off.
            if (action.meter.pointId && action.meter.pointId !== lab.meter.pointId) {
                if (!getPoint(action.meter.pointId)) return lab;
                meter.red = action.meter.red ?? null;
                meter.black = action.meter.black ?? null;
            }
            return { ...lab, meter };
        }
        case 'record-measurement': {
            if (lab.env !== 'bench') return say(lab, 'refused', 'The instruments work on the test bench.');
            const reading = getMeterReading(lab);
            const circuit = getMeterCircuit(lab);
            if (reading.status === 'not-connected' || !circuit) return say(lab, 'refused', 'Connect both test leads before recording a measurement.');
            const measurementCounter = lab.measurementCounter + 1;
            const modeLabel = { 'dc-voltage': 'DC voltage', resistance: 'Resistance', continuity: 'Continuity' }[reading.mode];
            const entry: MeasurementRecord = { id: `M-${String(measurementCounter).padStart(3, '0')}`, atMs: lab.bench.clockMs, at: action.at, instrument: 'Multimeter', mode: modeLabel, pointId: lab.meter.pointId, connection: `Red: ${circuit.nodes[lab.meter.red!]}. Black: ${circuit.nodes[lab.meter.black!]}.`, value: reading.value, unit: reading.unit, display: reading.display, status: reading.status, nodes: [lab.meter.red!, lab.meter.black!] };
            return { ...lab, measurements: [...lab.measurements, entry], measurementCounter, message: { kind: 'info', text: `Measurement ${entry.id} recorded: ${entry.display}.` } };
        }
        case 'set-scope': {
            const scope = { ...lab.scope, ...action.scope };
            if (!(scope.timePerDivisionMs > 0) || !Number.isFinite(scope.triggerLevel)) return lab;
            return { ...lab, scope };
        }
        case 'record-scope': {
            const capture = getScopeCapture(lab);
            const source = waveformSources(lab.bench).find((s) => s.id === lab.scope.sourceId);
            if (!capture || !source) return say(lab, 'refused', 'The oscilloscope works on the test bench.');
            const measurementCounter = lab.measurementCounter + 1;
            const entry: MeasurementRecord = { id: `M-${String(measurementCounter).padStart(3, '0')}`, atMs: lab.bench.clockMs, at: action.at, instrument: 'Oscilloscope', mode: `${lab.scope.timePerDivisionMs} ms/div, trigger ${lab.scope.triggerLevel} V rising`, pointId: source.id, connection: source.name, value: capture.frequency, unit: 'Hz', display: capture.frequency === null ? `No period on screen (${capture.min.toFixed(1)} to ${capture.max.toFixed(1)} V)` : `${capture.frequency} Hz, ${capture.min.toFixed(1)} to ${capture.max.toFixed(1)} V`, status: capture.triggered ? 'triggered' : 'not triggered', nodes: null };
            return { ...lab, measurements: [...lab.measurements, entry], measurementCounter, message: { kind: 'info', text: `Capture ${entry.id} recorded: ${entry.display}.` } };
        }
        case 'start-exercise': {
            const exercise = getExercise(action.exerciseId);
            if (!exercise) return lab;
            const scenario = exercise.id === 'ex-fault' ? (action.scenario ?? null) : null;
            if (exercise.id === 'ex-fault' && (!scenario || !FAULTS.some((f) => f.id === scenario))) return say(lab, 'refused', 'Choose a fault scenario first.');
            const bench = setupBench(exercise.id, scenario);
            const run: ExerciseRun = { exerciseId: exercise.id, scenario, status: 'in-progress', startedAtMs: bench.clockMs, measurementsBefore: lab.measurementCounter, recordsBefore: lab.recordCounter, feedback: null };
            const pointStatus = lab.checkout && lab.pointStatus[lab.checkout.pointId] === 'In Progress' ? { ...lab.pointStatus, [lab.checkout.pointId]: 'Not Tested' as TestStatus } : lab.pointStatus;
            return { ...lab, env: 'bench', bench, recorders: { ...lab.recorders, bench: record(createRecorder(), bench.clockMs, benchSignals(bench)) }, checkout: null, pointStatus, exercise: run, meter: { ...lab.meter, pointId: exercise.pointId ?? lab.meter.pointId, red: null, black: null }, message: { kind: 'info', text: `Exercise ${exercise.number} started: ${exercise.title}.` } };
        }
        case 'leave-exercise':
            return lab.exercise ? { ...lab, exercise: null, bench: createBench(), recorders: { ...lab.recorders, bench: record(createRecorder(), 0, benchSignals(createBench())) }, checkout: null, message: null } : lab;
        case 'submit-exercise': {
            const run = lab.exercise;
            const exercise = run && getExercise(run.exerciseId);
            if (!run || !exercise || run.status !== 'in-progress') return say(lab, 'refused', 'No exercise is in progress.');
            const missing = getExerciseCriteria(lab).filter((c) => !c.met);
            if (missing.length) return say(lab, 'refused', `The exercise cannot be evaluated yet. Still missing: ${missing.map((c) => c.label).join('; ')}.`);
            const answer = correctAnswer(lab, run);
            if (exercise.answer && action.answer.trim() === '') return say(lab, 'refused', 'Answer the question before submitting.');
            const checkoutRecord = newRecords(lab, run).filter((r) => r.exercise === 'I/O checkout' && r.pointId === exercise.pointId).pop();
            // Checkout exercises take the result of the recorded checkout; the others are judged on the answer.
            const passed = exercise.answer ? answer!.matches(action.answer) : checkoutRecord ? checkoutRecord.status === 'Pass' : true;
            const lastMeasurement = newMeasurements(lab, run).pop();
            const chosen = exercise.answer?.kind === 'choice' ? (exercise.answer.options.find((o) => o.id === action.answer)?.label ?? action.answer) : exercise.answer ? `${action.answer} ${exercise.answer.unit}` : (checkoutRecord?.actual ?? 'Completed');
            const feedback = `${passed ? 'Passed.' : 'Not passed.'} ${answer ? answer.text : (checkoutRecord?.status === 'Fail' ? `The checkout failed: ${checkoutRecord.actual}` : exercise.expectedObservation)} Demonstrated in simulation. Not a licence or authorisation.`;
            const recordCounter = lab.recordCounter + 1;
            const entry: TestRecord = { id: `T-${String(recordCounter).padStart(3, '0')}`, exercise: `Exercise ${exercise.number}: ${exercise.title}`, pointId: exercise.pointId ?? (run.scenario ? getFault(run.scenario).pointId : null), instrument: lastMeasurement ? lastMeasurement.instrument : exercise.instrument, result: lastMeasurement ? lastMeasurement.display : (checkoutRecord?.result ?? ''), unit: lastMeasurement?.unit ?? '', expected: exercise.expectedObservation, actual: chosen, status: passed ? 'Pass' : 'Fail', atMs: lab.bench.clockMs, at: action.at, observations: action.observations.trim() };
            return { ...lab, exercise: { ...run, status: passed ? 'passed' : 'failed', feedback }, records: [...lab.records, entry], recordCounter, message: { kind: passed ? 'pass' : 'fail', text: feedback } };
        }
        case 'reset': {
            // The simulation starts again; the recorded tests and measurements are kept.
            const fresh = createLab();
            return { ...fresh, env: lab.env, pointStatus: Object.fromEntries(Object.entries(lab.pointStatus).map(([id, s]) => [id, s === 'In Progress' ? 'Not Tested' : s])), measurements: lab.measurements, measurementCounter: lab.measurementCounter, records: lab.records, recordCounter: lab.recordCounter };
        }
        case 'clear-history':
            return { ...lab, measurements: [], measurementCounter: 0, records: [], recordCounter: 0, pointStatus: Object.fromEntries(IO_POINTS.map((p) => [p.id, lab.checkout?.pointId === p.id ? 'In Progress' : 'Not Tested'])), exercise: lab.exercise ? { ...lab.exercise, measurementsBefore: 0, recordsBefore: 0 } : null };
        case 'load-history':
            return { ...lab, measurements: action.history.measurements, measurementCounter: action.history.measurementCounter, records: action.history.records, recordCounter: action.history.recordCounter, pointStatus: { ...lab.pointStatus, ...action.history.pointStatus } };
    }
}

/* ---------------- Signal health (bench) ---------------- */

/** Devices whose PLC image has disagreed with them for longer than the settling time. */
export function getMismatches(lab: LabState): string[] {
    if (lab.env !== 'bench') return [];
    const out: string[] = [];
    for (const p of [...DIGITAL_INPUTS, ...IO_POINTS.filter((x) => x.pointClass !== 'Digital input')]) {
        const view = getPointView(lab.bench, p.id)!;
        if (view.matches) continue;
        const companion = p.pointClass === 'Digital input' ? `DEV.${p.id}` : p.pointClass === 'Digital output' ? `ACT.${p.id}` : p.id;
        const lastChange = Math.max(...[p.id, companion].map((id) => lab.recorders.bench.history[id]?.slice(-1)[0]?.t ?? 0));
        if (lab.bench.clockMs - lastChange >= SETTLE_MS) out.push(p.id);
    }
    return out;
}

/* ---------------- Persistence of the history (this browser only) ---------------- */

export interface StoredHistory {
    measurements: MeasurementRecord[];
    measurementCounter: number;
    records: TestRecord[];
    recordCounter: number;
    pointStatus: Record<string, TestStatus>;
}

interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

const STORAGE_KEY = 'robotics.test-measurement.v1.history';
export const HISTORY_STORAGE_NOTE = 'Test records and measurements are kept in this browser only. They are simulated results, not a test certificate, a grade or an authorisation.';

export const toStoredHistory = (lab: LabState): StoredHistory => ({ measurements: lab.measurements, measurementCounter: lab.measurementCounter, records: lab.records, recordCounter: lab.recordCounter, pointStatus: Object.fromEntries(Object.entries(lab.pointStatus).filter(([, s]) => s === 'Pass' || s === 'Fail')) });

const isText = (v: unknown): v is string => typeof v === 'string';
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Reads a stored history. Anything malformed is dropped; a point status must be backed by a stored checkout record. */
export function parseStoredHistory(raw: string | null): StoredHistory | null {
    if (!raw) return null;
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!data || typeof data !== 'object') return null;
    const d = data as Record<string, unknown>;
    if (!Array.isArray(d.records) || !Array.isArray(d.measurements) || !isCount(d.recordCounter) || !isCount(d.measurementCounter)) return null;
    const records = (d.records as Record<string, unknown>[]).filter((r) => r && isText(r.id) && /^T-\d{3,}$/.test(r.id) && isText(r.exercise) && (r.pointId === null || isText(r.pointId)) && isText(r.instrument) && isText(r.result) && isText(r.unit) && isText(r.expected) && isText(r.actual) && (r.status === 'Pass' || r.status === 'Fail') && typeof r.atMs === 'number' && isText(r.at) && isText(r.observations)) as unknown as TestRecord[];
    const measurements = (d.measurements as Record<string, unknown>[]).filter((m) => m && isText(m.id) && /^M-\d{3,}$/.test(m.id) && typeof m.atMs === 'number' && isText(m.at) && (m.instrument === 'Multimeter' || m.instrument === 'Oscilloscope') && isText(m.mode) && isText(m.pointId) && isText(m.connection) && (m.value === null || typeof m.value === 'number') && isText(m.unit) && isText(m.display) && isText(m.status)) as unknown as MeasurementRecord[];
    const pointStatus: Record<string, TestStatus> = {};
    for (const p of IO_POINTS) {
        // The status of a point is the result of its latest stored checkout, nothing else.
        const latest = records.filter((r) => r.exercise === 'I/O checkout' && r.pointId === p.id).pop();
        if (latest) pointStatus[p.id] = latest.status;
    }
    const maxId = (list: { id: string }[]) => list.reduce((max, x) => Math.max(max, Number(x.id.slice(2))), 0);
    return { records, measurements, recordCounter: Math.max(d.recordCounter, maxId(records)), measurementCounter: Math.max(d.measurementCounter, maxId(measurements)), pointStatus };
}

export class BrowserHistoryStore {
    constructor(private readonly storage: KeyValueStorage | null = typeof window === 'undefined' ? null : window.localStorage) {}
    load(): StoredHistory | null {
        return this.storage ? parseStoredHistory(this.storage.getItem(STORAGE_KEY)) : null;
    }
    save(history: StoredHistory): void {
        this.storage?.setItem(STORAGE_KEY, JSON.stringify(history));
    }
    clear(): void {
        this.storage?.removeItem(STORAGE_KEY);
    }
}
