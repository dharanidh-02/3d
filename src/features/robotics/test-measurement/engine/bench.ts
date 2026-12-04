/**
 * Task 13 Test & Measurement Lab: the I/O test bench. A pure, deterministic reducer.
 *
 * The bench is a small machine section wired to a PLC:
 *   field device -> wire -> PLC input terminal -> PLC program -> PLC output terminal -> wire -> load
 *
 * The PLC is NOT re-implemented. The bench program below is Structured Text compiled by the
 * Control Logic Lab compiler and scanned by the Control Logic Lab runtime; inputs are written
 * with its setInput and the I/O image is read with its getIoSnapshot. This file adds only what
 * that lab does not have: the wiring between the devices and the terminals (circuit.ts), a
 * small plant (a cylinder and a conveyor), and fault injection.
 *
 * Addresses such as DI-3 are simulated identifiers, not addresses of real PLC hardware.
 * Component values, thresholds, delays and frequencies are Practice simulation values.
 */

import type { VariableDeclaration } from '../../control-logic/engine/program';
import { createPlc, getIoSnapshot, scanOnce, setInput, startPlc, type PlcState } from '../../control-logic/engine/runtime';
import { compileStructuredText } from '../../control-logic/engine/structuredText';
import { CLOSED_CONTACT_RESISTANCE, INPUT_ON_THRESHOLD, INPUT_RESISTANCE, LOAD_ON_THRESHOLD, OPEN, SHUNT_RESISTANCE, SUPPLY_VOLTAGE, WIRE_RESISTANCE, nodeVoltages, scaleAnalogInput, shuntVoltage, transmitterCurrent, type SeriesCircuit } from './circuit';
import type { SignalSample, WaveformSource } from './signals';

export const BENCH_NAME = 'I/O test bench: clamp and conveyor station';
export const BENCH_NOTICE = 'Educational simulation. The bench, its wiring and its instruments are software models with invented values. Readings are calculated, not measured, and nothing here connects to real PLC hardware.';

/* ---------------- I/O list ---------------- */

export type PointClass = 'Digital input' | 'Digital output' | 'Analog input';

export interface IoPoint {
    /** Simulated address. */
    id: string;
    /** PLC variable name. */
    name: string;
    label: string;
    pointClass: PointClass;
    dataType: 'BOOL' | 'REAL';
    device: string;
    description: string;
    /** Wording of the two states of the device. */
    states: [string, string];
    /** Load resistance in ohms (outputs only). */
    loadResistance?: number;
}

export const IO_POINTS: IoPoint[] = [
    { id: 'DI-1', name: 'StartPB', label: 'Start push button', pointClass: 'Digital input', dataType: 'BOOL', device: 'Push button, normally open contact', description: 'Starts the station. The motor command seals itself in.', states: ['Released', 'Pressed'] },
    { id: 'DI-2', name: 'StopPB', label: 'Stop push button', pointClass: 'Digital input', dataType: 'BOOL', device: 'Push button, normally open contact', description: 'Stops the station while pressed.', states: ['Released', 'Pressed'] },
    { id: 'DI-3', name: 'ProxSensor', label: 'Proximity sensor', pointClass: 'Digital input', dataType: 'BOOL', device: 'Inductive proximity sensor at the clamp', description: 'Detects the metal target at the clamp position. Opens the solenoid valve while the motor command is on.', states: ['No target', 'Target detected'] },
    { id: 'DI-4', name: 'LimitSwitch', label: 'Limit switch', pointClass: 'Digital input', dataType: 'BOOL', device: 'Limit switch at the end of the clamp cylinder stroke', description: 'Closes when the clamp cylinder is fully extended.', states: ['Not actuated', 'Actuated'] },
    { id: 'DI-5', name: 'PartSensor', label: 'Part detection sensor', pointClass: 'Digital input', dataType: 'BOOL', device: 'Photoelectric sensor at the conveyor end', description: 'Detects a part at the end of the conveyor. Stops the conveyor command.', states: ['No part', 'Part detected'] },
    { id: 'DI-6', name: 'SafetyOk', label: 'Simulated safety input', pointClass: 'Digital input', dataType: 'BOOL', device: 'Status contact that mirrors the safety system', description: 'HIGH when the simulated safety system is healthy. A status signal only: it is not a safety function.', states: ['Not healthy', 'Healthy'] },
    { id: 'AI-1', name: 'LinePressure', label: 'Air line pressure', pointClass: 'Analog input', dataType: 'REAL', device: 'Pressure transmitter, 0 to 10 bar, 4 to 20 mA loop with a 250 ohm shunt', description: 'Air pressure in bar. The alarm output switches on outside 4.0 to 8.0 bar.', states: ['', ''] },
    { id: 'DQ-1', name: 'MotorCmd', label: 'Motor command', pointClass: 'Digital output', dataType: 'BOOL', device: 'Motor contactor coil', description: 'On after Start, until Stop is pressed or the safety input drops.', states: ['Off', 'On'], loadResistance: 120 },
    { id: 'DQ-2', name: 'ConveyorCmd', label: 'Conveyor command', pointClass: 'Digital output', dataType: 'BOOL', device: 'Conveyor contactor coil', description: 'On while the motor command is on and no part is at the conveyor end.', states: ['Off', 'On'], loadResistance: 120 },
    { id: 'DQ-3', name: 'IndicatorLamp', label: 'Indicator lamp', pointClass: 'Digital output', dataType: 'BOOL', device: 'Panel lamp "clamped"', description: 'On while the limit switch reports the clamp extended.', states: ['Off', 'On'], loadResistance: 240 },
    { id: 'DQ-4', name: 'SolenoidValve', label: 'Solenoid valve', pointClass: 'Digital output', dataType: 'BOOL', device: 'Solenoid coil of the clamp valve', description: 'Extends the clamp cylinder while the motor command is on and the proximity sensor sees the target.', states: ['Off', 'On'], loadResistance: 48 },
    { id: 'DQ-5', name: 'RobotEnable', label: 'Robot enable command', pointClass: 'Digital output', dataType: 'BOOL', device: 'Interface relay coil to the robot controller', description: 'On when the safety input is healthy, the motor command is on, the clamp is extended and the pressure is inside its limits.', states: ['Off', 'On'], loadResistance: 480 },
    { id: 'DQ-6', name: 'PressureAlarm', label: 'Pressure alarm lamp', pointClass: 'Digital output', dataType: 'BOOL', device: 'Panel lamp "air pressure"', description: 'On when the line pressure is below 4.0 bar or above 8.0 bar.', states: ['Off', 'On'], loadResistance: 240 },
];

export const PRESSURE_RANGE = { min: 0, max: 10, low: 4, high: 8, normal: 6 } as const;

export const getPoint = (id: string): IoPoint | undefined => IO_POINTS.find((p) => p.id === id);
const byName = (name: string): IoPoint => IO_POINTS.find((p) => p.name === name)!;
export const DIGITAL_INPUTS = IO_POINTS.filter((p) => p.pointClass === 'Digital input');
export const DIGITAL_OUTPUTS = IO_POINTS.filter((p) => p.pointClass === 'Digital output');

/* ---------------- The bench program (run by the Control Logic Lab engine) ---------------- */

export const BENCH_PROGRAM = `MotorCmd := (StartPB OR MotorCmd) AND NOT StopPB AND SafetyOk;
ConveyorCmd := MotorCmd AND NOT PartSensor;
SolenoidValve := MotorCmd AND ProxSensor;
IndicatorLamp := LimitSwitch;
PressureAlarm := (LinePressure < 4.0) OR (LinePressure > 8.0);
RobotEnable := SafetyOk AND MotorCmd AND LimitSwitch AND NOT PressureAlarm;
`;

const DECLARATIONS: VariableDeclaration[] = IO_POINTS.map((p) => ({
    name: p.name,
    type: p.dataType,
    kind: p.pointClass === 'Digital output' ? 'output' : 'input',
    address: p.id,
    description: p.label,
    initial: p.dataType === 'REAL' ? PRESSURE_RANGE.normal : p.name === 'SafetyOk',
}));

const COMPILED = compileStructuredText(BENCH_PROGRAM, DECLARATIONS);
if (!COMPILED.ok || !COMPILED.program) throw new Error(`The bench program does not compile: ${COMPILED.diagnostics.map((d) => d.message).join(' ')}`);
const PROGRAM = COMPILED.program;
export const BENCH_VARIABLES = COMPILED.variables;
const PLC_SCAN_MS = 100;

/* ---------------- Faults ---------------- */

export type FaultId = 'missing-sensor-signal' | 'stuck-input' | 'output-open-load' | 'transition-delay' | 'wrong-mapping' | 'analog-out-of-limits';

export interface FaultDefinition {
    id: FaultId;
    title: string;
    /** The point the learner is sent to. */
    pointId: string;
    symptoms: string;
    /** What the learner can measure or watch. */
    investigate: string[];
    cause: string;
    explanation: string;
}

/** Signal delay of the delayed-transition fault. */
export const FAULT_DELAY_MS = 800;
/** Pressure the transmitter reports in the out-of-limits fault. */
export const FAULT_PRESSURE = 2.5;

export const FAULTS: FaultDefinition[] = [
    { id: 'missing-sensor-signal', title: 'Missing sensor signal', pointId: 'DI-3', symptoms: 'The target is in front of the proximity sensor, but the PLC input stays LOW and the solenoid valve never switches on.', investigate: ['DC voltage at the sensor output and at the PLC terminal, with the target present.', 'With the supply off: continuity of the wire between the sensor and the PLC terminal.'], cause: 'The wire between the proximity sensor and PLC terminal DI-3 is broken.', explanation: 'The sensor switches: 24 V is present at its output. The same voltage is missing at the PLC terminal, so the break is between the two. With the supply off, the continuity test of that wire shows an open path.' },
    { id: 'stuck-input', title: 'Stuck digital input', pointId: 'DI-4', symptoms: 'The indicator lamp "clamped" is on although the clamp cylinder is retracted, and the PLC input of the limit switch never goes LOW.', investigate: ['The traces of the limit switch device and of PLC input DI-4.', 'With the supply off: resistance of the limit switch contact while the switch is not actuated.'], cause: 'The limit switch contact is stuck closed.', explanation: 'The switch lever is not actuated, yet its contact measures closed (about 0.1 ohm) and 24 V reaches the PLC terminal. The input is correct for the voltage it gets: the device is at fault.' },
    { id: 'output-open-load', title: 'Unexpected output state at the device', pointId: 'DQ-4', symptoms: 'The PLC switches the solenoid valve output on, but the clamp cylinder does not move and the limit switch is never reached.', investigate: ['DC voltage at the PLC output terminal and at the coil with the output on.', 'With the supply off: resistance of the solenoid coil.'], cause: 'The solenoid coil is open circuit.', explanation: 'The output terminal and the coil both show 24 V, so the PLC and the wire are good, but no current flows: the coil measures open (OL) where about 48 ohms is expected.' },
    { id: 'transition-delay', title: 'Signal transition delay', pointId: 'DI-5', symptoms: 'When a part reaches the conveyor end, the conveyor keeps running for a moment before it stops.', investigate: ['The traces of the part sensor device and of PLC input DI-5, side by side.', 'The I/O checkout of DI-5.'], cause: 'The signal of the part sensor reaches the PLC input late.', explanation: `The device changes at once, and the PLC input follows about ${FAULT_DELAY_MS} ms later in both directions. The level is right, the timing is not: for example an input filter time set far too long.` },
    { id: 'wrong-mapping', title: 'Incorrect I/O mapping', pointId: 'DI-3', symptoms: 'Putting the target in front of the proximity sensor switches the lamp "clamped" on, and the solenoid valve does not react.', investigate: ['The I/O checkout of DI-3 and DI-4: operate one device and watch which PLC input changes.', 'DC voltage at both PLC terminals while one device is operated.'], cause: 'The wires of the proximity sensor and the limit switch are swapped at the PLC terminals DI-3 and DI-4.', explanation: 'Each device works and each input works, but the proximity sensor drives DI-4 and the limit switch drives DI-3. This is what an I/O checkout is for: operate each device and verify that its own address changes.' },
    { id: 'analog-out-of-limits', title: 'Analog value outside its limits', pointId: 'AI-1', symptoms: 'The pressure alarm lamp is on and the robot enable command is refused.', investigate: ['DC voltage across the 250 ohm shunt of the pressure loop.', 'The trend of the line pressure in the signal monitor.'], cause: 'The line pressure is below its lower limit of 4.0 bar.', explanation: `The shunt shows about 2.0 V, which is 8 mA: the loop and the transmitter work, and 8 mA on a 0 to 10 bar range is ${FAULT_PRESSURE} bar. The signal is valid; the process value is outside its limits.` },
];

export const getFault = (id: FaultId): FaultDefinition => FAULTS.find((f) => f.id === id)!;

/* ---------------- State ---------------- */

export type ConveyorSpeed = 'slow' | 'medium' | 'fast';
/** Frequency of the conveyor pulse sensor at each speed, in Hz. */
export const PULSE_FREQUENCY: Record<ConveyorSpeed, number> = { slow: 2, medium: 5, fast: 10 };

export interface LogEntry {
    atMs: number;
    kind: 'action' | 'signal' | 'diagnostic';
    message: string;
}

export interface BenchState {
    clockMs: number;
    powered: boolean;
    /** Physical state of each learner-operated device, by PLC variable name. */
    devices: Record<string, boolean>;
    /** The limit switch lever pushed by hand. */
    limitByHand: boolean;
    /** Pressure set at the regulator, in bar. */
    pressureSetpoint: number;
    conveyorSpeed: ConveyorSpeed;
    fault: FaultId | null;
    /** Clamp cylinder position, 0 retracted to 1 extended. */
    cylinder: number;
    /** Phase of the conveyor pulse wheel, in pulses. */
    pulsePhase: number;
    /** Simulated time at which the pulse phase was last updated, and its frequency then. */
    pulseFrequency: number;
    /** Level each PLC input terminal presents to the PLC, after any delay. */
    inputLevels: Record<string, boolean>;
    /** A level change that is waiting for the delay to pass. */
    pendingLevels: Record<string, { level: boolean; sinceMs: number }>;
    plc: PlcState;
    plcAccumulatorMs: number;
    log: LogEntry[];
}

export type BenchAction =
    | { type: 'set-power'; on: boolean }
    | { type: 'operate-device'; name: string; actuated: boolean }
    | { type: 'set-limit-by-hand'; actuated: boolean }
    | { type: 'set-pressure'; bar: number }
    | { type: 'set-conveyor-speed'; speed: ConveyorSpeed }
    | { type: 'inject-fault'; fault: FaultId | null }
    | { type: 'tick'; seconds: number }
    | { type: 'reset' };

const LOG_LIMIT = 300;
const CYLINDER_STROKE_SECONDS = 0.8;
const OPERABLE = ['StartPB', 'StopPB', 'ProxSensor', 'PartSensor', 'SafetyOk'];

/* ---------------- Electrical view of the bench ---------------- */

/** Is the contact of a field device closed? */
export function deviceActuated(state: BenchState, name: string): boolean {
    if (name === 'LimitSwitch') return state.cylinder >= 1 || state.limitByHand;
    return state.devices[name] === true;
}

const contactClosed = (state: BenchState, name: string): boolean => deviceActuated(state, name) || (name === 'LimitSwitch' && state.fault === 'stuck-input');

/** Which field device is wired to the terminal of this PLC input. */
export function wiredDevice(state: BenchState, inputName: string): string {
    if (state.fault !== 'wrong-mapping') return inputName;
    return inputName === 'ProxSensor' ? 'LimitSwitch' : inputName === 'LimitSwitch' ? 'ProxSensor' : inputName;
}

/** The loop of one digital input: +24 V, device contact, wire, PLC input, 0 V. Named by the FIELD DEVICE. */
export function inputCircuit(state: BenchState, deviceName: string): SeriesCircuit {
    const point = byName(deviceName);
    // With swapped wires the device's wire ends at the other terminal.
    const terminal = byName(wiredDevice(state, deviceName)).id;
    return {
        id: point.id,
        name: `${point.label} loop`,
        sourceVoltage: state.powered ? SUPPLY_VOLTAGE : 0,
        nodes: ['+24 V supply', `${point.label}: device output`, `PLC terminal ${terminal}`, '0 V'],
        elements: [
            { id: 'contact', name: `${point.label} contact`, resistance: contactClosed(state, deviceName) ? CLOSED_CONTACT_RESISTANCE : OPEN },
            { id: 'wire', name: 'Wire from the device to the PLC terminal', resistance: deviceName === 'ProxSensor' && state.fault === 'missing-sensor-signal' ? OPEN : WIRE_RESISTANCE },
            { id: 'input', name: 'PLC input', resistance: INPUT_RESISTANCE },
        ],
    };
}

/** The loop of one digital output: PLC output terminal, wire, load, 0 V. */
export function outputCircuit(state: BenchState, name: string): SeriesCircuit {
    const point = byName(name);
    return {
        id: point.id,
        name: `${point.label} loop`,
        sourceVoltage: state.powered && state.plc.outputs[name] === true ? SUPPLY_VOLTAGE : 0,
        nodes: [`PLC terminal ${point.id}`, `${point.label}: load terminal`, '0 V'],
        elements: [
            { id: 'wire', name: 'Wire from the PLC terminal to the load', resistance: WIRE_RESISTANCE },
            { id: 'load', name: point.device, resistance: name === 'SolenoidValve' && state.fault === 'output-open-load' ? OPEN : point.loadResistance! },
        ],
    };
}

/** Pressure at the transmitter, in bar. */
export const actualPressure = (state: BenchState): number => (state.fault === 'analog-out-of-limits' ? FAULT_PRESSURE : state.pressureSetpoint);
export const loopMilliamps = (state: BenchState): number => (state.powered ? transmitterCurrent(actualPressure(state), PRESSURE_RANGE.min, PRESSURE_RANGE.max) : 0);

/**
 * The pressure loop as a series circuit for the meter. The transmitter regulates the current,
 * so it is shown as the resistance that gives that current: only voltages are meaningful here.
 */
export function analogCircuit(state: BenchState): SeriesCircuit {
    const milliamps = loopMilliamps(state);
    const transmitter = milliamps > 0 ? SUPPLY_VOLTAGE / (milliamps / 1000) - SHUNT_RESISTANCE : OPEN;
    return {
        id: 'AI-1',
        name: 'Air line pressure loop',
        sourceVoltage: state.powered ? SUPPLY_VOLTAGE : 0,
        nodes: ['+24 V supply', 'Shunt, signal side (AI-1)', '0 V'],
        elements: [
            { id: 'transmitter', name: 'Pressure transmitter (regulates 4 to 20 mA)', resistance: transmitter },
            { id: 'shunt', name: '250 ohm shunt', resistance: SHUNT_RESISTANCE },
        ],
    };
}

export function circuitFor(state: BenchState, pointId: string): SeriesCircuit | null {
    const point = getPoint(pointId);
    if (!point) return null;
    if (point.pointClass === 'Digital input') return inputCircuit(state, point.name);
    if (point.pointClass === 'Digital output') return outputCircuit(state, point.name);
    return analogCircuit(state);
}

/** Voltage at the PLC terminal of an input, whichever device is wired to it. */
export function terminalVoltage(state: BenchState, inputName: string): number {
    return nodeVoltages(inputCircuit(state, wiredDevice(state, inputName)))[2];
}

/** A load is energised when enough voltage is across it and current can flow through it. */
export function loadEnergised(state: BenchState, name: string): boolean {
    const circuit = outputCircuit(state, name);
    return Number.isFinite(circuit.elements[1].resistance) && nodeVoltages(circuit)[1] >= LOAD_ON_THRESHOLD;
}

/* ---------------- Views ---------------- */

export interface PointView {
    point: IoPoint;
    /** Value in the PLC image. */
    value: boolean | number;
    valueText: string;
    /** What the value should be, from the state of the device (inputs) or the PLC command (outputs). */
    expected: boolean | number;
    expectedText: string;
    /** What is actually there: the PLC input bit, or whether the load is energised. */
    actual: boolean | number;
    actualText: string;
    matches: boolean;
    connection: string;
}

export function getPointView(state: BenchState, pointId: string): PointView | null {
    const point = getPoint(pointId);
    if (!point) return null;
    const io = getIoSnapshot(state.plc, BENCH_VARIABLES).find((p) => p.name === point.name)!;
    const connection = state.powered ? 'Simulated, supply on' : 'Simulated, supply off';
    if (point.pointClass === 'Analog input') {
        const value = io.value as number;
        const expected = actualPressure(state);
        const matches = state.powered && Math.abs(value - expected) < 0.05;
        return { point, value, valueText: `${value.toFixed(2)} bar`, expected, expectedText: `${expected.toFixed(2)} bar at the transmitter`, actual: value, actualText: `${value.toFixed(2)} bar in the PLC`, matches, connection };
    }
    const value = io.value === true;
    if (point.pointClass === 'Digital input') {
        const expected = deviceActuated(state, point.name);
        return { point, value, valueText: value ? 'HIGH' : 'LOW', expected, expectedText: `${expected ? 'HIGH' : 'LOW'} (device: ${point.states[expected ? 1 : 0].toLowerCase()})`, actual: value, actualText: `${value ? 'HIGH' : 'LOW'} in the PLC`, matches: expected === value, connection };
    }
    const energised = loadEnergised(state, point.name);
    return { point, value, valueText: value ? 'ON' : 'OFF', expected: value, expectedText: `Load ${value ? 'energised' : 'not energised'} (PLC commands ${value ? 'ON' : 'OFF'})`, actual: energised, actualText: `Load ${energised ? 'energised' : 'not energised'}`, matches: energised === value, connection };
}

/** Every signal of the bench at this instant, for the recorder. */
export function benchSignals(state: BenchState): SignalSample[] {
    const samples: SignalSample[] = [];
    for (const p of DIGITAL_INPUTS) {
        samples.push({ id: `DEV.${p.id}`, name: `${p.label} (device)`, group: 'Field devices', type: 'digital', value: deviceActuated(state, p.name) ? 1 : 0, unit: '', labels: p.states });
        samples.push({ id: p.id, name: `${p.label} (PLC input ${p.id})`, group: 'PLC inputs', type: 'digital', value: state.plc.inputs[p.name] === true ? 1 : 0, unit: '' });
    }
    for (const p of DIGITAL_OUTPUTS) {
        samples.push({ id: p.id, name: `${p.label} (PLC output ${p.id})`, group: 'PLC outputs', type: 'digital', value: state.plc.outputs[p.name] === true ? 1 : 0, unit: '', labels: ['OFF', 'ON'] });
        samples.push({ id: `ACT.${p.id}`, name: `${p.label} (load)`, group: 'Loads', type: 'digital', value: loadEnergised(state, p.name) ? 1 : 0, unit: '', labels: ['Not energised', 'Energised'] });
    }
    samples.push({ id: 'AI-1', name: 'Air line pressure (PLC input AI-1)', group: 'Analog', type: 'analog', value: state.plc.inputs.LinePressure as number, unit: 'bar' });
    samples.push({ id: 'AI-1.V', name: 'Pressure loop: shunt voltage', group: 'Analog', type: 'analog', value: shuntVoltage(loopMilliamps(state)), unit: 'V' });
    samples.push({ id: 'CYL', name: 'Clamp cylinder position', group: 'Analog', type: 'analog', value: state.cylinder * 100, unit: '%' });
    return samples;
}

/** Limits of the analog signals, for the signal monitor. */
export const ANALOG_LIMITS: Record<string, { low: number; high: number }> = { 'AI-1': { low: PRESSURE_RANGE.low, high: PRESSURE_RANGE.high } };

/** The periodic signal for the oscilloscope: the pulse sensor on the conveyor drive, a 24 V square wave. */
export const PULSE_SOURCE_ID = 'conveyor-pulse';

export function waveformSources(state: BenchState): WaveformSource[] {
    const now = state.clockMs;
    const pulse: WaveformSource = {
        id: PULSE_SOURCE_ID,
        name: 'Conveyor pulse sensor output',
        // The phase at an earlier time, taking the present frequency as constant over the screen.
        voltageAt: (t) => {
            if (!state.powered) return 0;
            const phase = state.pulsePhase - (state.pulseFrequency * (now - t)) / 1000;
            return phase - Math.floor(phase) < 0.5 ? SUPPLY_VOLTAGE : 0;
        },
    };
    const steady = (id: string, name: string, voltage: number): WaveformSource => ({ id, name, voltageAt: () => voltage });
    return [pulse, steady('DI-3', 'PLC terminal DI-3 (proximity sensor)', terminalVoltage(state, 'ProxSensor')), steady('AI-1', 'Pressure loop: shunt voltage', shuntVoltage(loopMilliamps(state)))];
}

/* ---------------- Reducer ---------------- */

const log = (state: BenchState, kind: LogEntry['kind'], message: string): BenchState => ({ ...state, log: [...state.log, { atMs: state.clockMs, kind, message }].slice(-LOG_LIMIT) });

/** Reads the terminals into the PLC inputs (with the delay of the delay fault) and scans once. */
function scan(state: BenchState): BenchState {
    let inputLevels = state.inputLevels;
    let pendingLevels = state.pendingLevels;
    for (const p of DIGITAL_INPUTS) {
        const level = terminalVoltage(state, p.name) >= INPUT_ON_THRESHOLD;
        const delay = p.name === 'PartSensor' && state.fault === 'transition-delay' ? FAULT_DELAY_MS : 0;
        if (level === inputLevels[p.name]) {
            if (pendingLevels[p.name]) {
                pendingLevels = { ...pendingLevels };
                delete pendingLevels[p.name];
            }
            continue;
        }
        const pending = pendingLevels[p.name];
        if (delay > 0 && (!pending || pending.level !== level)) {
            pendingLevels = { ...pendingLevels, [p.name]: { level, sinceMs: state.clockMs } };
            continue;
        }
        if (delay > 0 && pending && state.clockMs - pending.sinceMs < delay) continue;
        inputLevels = { ...inputLevels, [p.name]: level };
        if (pendingLevels[p.name]) {
            pendingLevels = { ...pendingLevels };
            delete pendingLevels[p.name];
        }
    }
    let plc = state.plc;
    for (const p of DIGITAL_INPUTS) plc = setInput(plc, BENCH_VARIABLES, p.name, inputLevels[p.name]);
    const analog = scaleAnalogInput(shuntVoltage(loopMilliamps(state)), PRESSURE_RANGE.min, PRESSURE_RANGE.max);
    plc = setInput(plc, BENCH_VARIABLES, 'LinePressure', analog.value);
    plc = scanOnce(PROGRAM, BENCH_VARIABLES, plc);
    return { ...state, inputLevels, pendingLevels, plc: { ...plc, log: [] } };
}

export function createBench(): BenchState {
    const devices = Object.fromEntries(OPERABLE.map((name) => [name, name === 'SafetyOk']));
    const base: BenchState = {
        clockMs: 0,
        powered: true,
        devices,
        limitByHand: false,
        pressureSetpoint: PRESSURE_RANGE.normal,
        conveyorSpeed: 'medium',
        fault: null,
        cylinder: 0,
        pulsePhase: 0,
        pulseFrequency: 0,
        inputLevels: Object.fromEntries(DIGITAL_INPUTS.map((p) => [p.name, p.name === 'SafetyOk'])),
        pendingLevels: {},
        plc: startPlc(createPlc(BENCH_VARIABLES)),
        plcAccumulatorMs: 0,
        log: [],
    };
    return scan(base);
}

export function benchReducer(state: BenchState, action: BenchAction): BenchState {
    switch (action.type) {
        case 'reset':
            return createBench();
        case 'set-power':
            if (state.powered === action.on) return state;
            return scan(log({ ...state, powered: action.on }, 'action', action.on ? 'Bench supply switched on.' : 'Bench supply switched off. Resistance and continuity can now be measured.'));
        case 'operate-device': {
            const point = IO_POINTS.find((p) => p.name === action.name);
            if (!point || !OPERABLE.includes(action.name) || state.devices[action.name] === action.actuated) return state;
            return scan(log({ ...state, devices: { ...state.devices, [action.name]: action.actuated } }, 'action', `${point.label}: ${point.states[action.actuated ? 1 : 0].toLowerCase()}.`));
        }
        case 'set-limit-by-hand':
            if (state.limitByHand === action.actuated) return state;
            return scan(log({ ...state, limitByHand: action.actuated }, 'action', action.actuated ? 'Limit switch lever pushed by hand.' : 'Limit switch lever let go.'));
        case 'set-pressure': {
            if (!Number.isFinite(action.bar)) return state;
            const bar = Math.round(Math.min(PRESSURE_RANGE.max, Math.max(PRESSURE_RANGE.min, action.bar)) * 10) / 10;
            return bar === state.pressureSetpoint ? state : scan({ ...state, pressureSetpoint: bar });
        }
        case 'set-conveyor-speed':
            return action.speed in PULSE_FREQUENCY && action.speed !== state.conveyorSpeed ? log({ ...state, conveyorSpeed: action.speed }, 'action', `Conveyor speed: ${action.speed}.`) : state;
        case 'inject-fault': {
            if (action.fault !== null && !FAULTS.some((f) => f.id === action.fault)) return state;
            if (action.fault === state.fault) return state;
            // A fault scenario starts from a known bench with only that fault changed.
            const fresh = { ...createBench(), clockMs: state.clockMs, log: state.log };
            return scan(log({ ...fresh, fault: action.fault }, 'diagnostic', action.fault ? 'A fault condition has been set on the bench.' : 'The fault condition has been removed. The bench is back in its starting state.'));
        }
        case 'tick': {
            if (!(action.seconds > 0)) return state;
            const seconds = Math.min(action.seconds, 0.2);
            let s: BenchState = { ...state, clockMs: state.clockMs + Math.round(seconds * 1000), plcAccumulatorMs: state.plcAccumulatorMs + seconds * 1000 };
            // Plant: the clamp cylinder follows the solenoid, the pulse wheel follows the conveyor.
            const direction = loadEnergised(s, 'SolenoidValve') ? 1 : -1;
            const cylinder = Math.min(1, Math.max(0, s.cylinder + (direction * seconds) / CYLINDER_STROKE_SECONDS));
            const pulseFrequency = loadEnergised(s, 'ConveyorCmd') ? PULSE_FREQUENCY[s.conveyorSpeed] : 0;
            s = { ...s, cylinder, pulseFrequency, pulsePhase: s.pulsePhase + pulseFrequency * seconds };
            while (s.plcAccumulatorMs >= PLC_SCAN_MS) s = scan({ ...s, plcAccumulatorMs: s.plcAccumulatorMs - PLC_SCAN_MS });
            return s;
        }
    }
}

/** The devices the learner operates directly. */
export const OPERABLE_DEVICES = OPERABLE.map(byName);
