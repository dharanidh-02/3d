/**
 * Task 13 Test & Measurement Lab: the electrical model and the virtual multimeter.
 * Pure functions. Every circuit on the bench is a series loop driven by one DC source, so
 * node voltages follow from Ohm's law and the voltage-divider rule.
 *
 * EDUCATIONAL VIRTUAL INSTRUMENT. Readings are calculated from this model with invented
 * component values (Practice simulation). They are not measurements, and no accuracy,
 * tolerance or calibration of a real instrument is represented.
 */

/** Practice simulation values. */
export const SUPPLY_VOLTAGE = 24;
/** A digital input reads HIGH at or above this terminal voltage. */
export const INPUT_ON_THRESHOLD = 15;
/** Resistance of a PLC digital input to 0 V. */
export const INPUT_RESISTANCE = 4700;
/** A load is energised at or above this voltage across it. */
export const LOAD_ON_THRESHOLD = 18;
/** The continuity test sounds below this resistance. */
export const CONTINUITY_LIMIT = 30;
/** Shunt resistor of the analog current loop. */
export const SHUNT_RESISTANCE = 250;
export const CLOSED_CONTACT_RESISTANCE = 0.1;
export const WIRE_RESISTANCE = 0.2;
export const OPEN = Number.POSITIVE_INFINITY;

export interface SeriesElement {
    id: string;
    name: string;
    /** Ohms. OPEN (infinity) for an open contact or a broken wire. */
    resistance: number;
}

/**
 * A series loop: source + -> elements[0] -> ... -> elements[n-1] -> source -.
 * nodes[i] is the point before elements[i]; the last node is the return (0 V).
 */
export interface SeriesCircuit {
    id: string;
    name: string;
    sourceVoltage: number;
    nodes: string[];
    elements: SeriesElement[];
}

export function loopCurrent(circuit: SeriesCircuit): number {
    const total = circuit.elements.reduce((sum, e) => sum + e.resistance, 0);
    return Number.isFinite(total) && total > 0 ? circuit.sourceVoltage / total : 0;
}

/**
 * Voltage of every node against the return. With an open element no current flows: every
 * node before the first open is at the source voltage and every node after it is at 0 V.
 */
export function nodeVoltages(circuit: SeriesCircuit): number[] {
    const firstOpen = circuit.elements.findIndex((e) => !Number.isFinite(e.resistance));
    if (firstOpen >= 0) return circuit.nodes.map((_, i) => (i <= firstOpen ? circuit.sourceVoltage : 0));
    const current = loopCurrent(circuit);
    let voltage = circuit.sourceVoltage;
    return circuit.nodes.map((_, i) => {
        if (i > 0) voltage -= current * circuit.elements[i - 1].resistance;
        return i === circuit.nodes.length - 1 ? 0 : voltage;
    });
}

/** Resistance of the elements between two nodes. OPEN when one of them is open. */
export function resistanceBetween(circuit: SeriesCircuit, a: number, b: number): number {
    const [from, to] = a < b ? [a, b] : [b, a];
    return circuit.elements.slice(from, to).reduce((sum, e) => sum + e.resistance, 0);
}

/* ---------------- Virtual digital multimeter ---------------- */

export type MeterMode = 'dc-voltage' | 'resistance' | 'continuity';

export const METER_MODES: { id: MeterMode; label: string; unit: string; use: string }[] = [
    { id: 'dc-voltage', label: 'DC voltage', unit: 'V', use: 'Is the signal voltage present at this point? Measured with the circuit powered.' },
    { id: 'resistance', label: 'Resistance', unit: 'Ω', use: 'What is the resistance of this wire, contact or coil? Measured with the circuit switched off.' },
    { id: 'continuity', label: 'Continuity', unit: 'Ω', use: 'Is there an unbroken path between these two points? Measured with the circuit switched off.' },
];
/** The bench has no AC circuit, so AC voltage is not offered. */
export const UNSUPPORTED_METER_MODES = ['AC voltage'];

export type ReadingStatus = 'ok' | 'overload' | 'invalid' | 'not-connected';

export interface MeterReading {
    mode: MeterMode;
    /** null when there is no number to show (overload, invalid or not connected). */
    value: number | null;
    unit: string;
    /** What the display shows. */
    display: string;
    status: ReadingStatus;
    message: string;
    /** Continuity mode only: the tone sounds. */
    tone: boolean;
}

const round = (v: number, digits: number): number => {
    const k = 10 ** digits;
    const r = Math.round(v * k) / k;
    return Object.is(r, -0) ? 0 : r;
};

/**
 * One reading of the virtual multimeter with the red lead on node `red` and the black lead
 * on node `black` of a circuit. `powered` says whether the bench supply is switched on.
 */
export function measure(mode: MeterMode, circuit: SeriesCircuit | null, red: number | null, black: number | null, powered: boolean): MeterReading {
    const unit = mode === 'dc-voltage' ? 'V' : 'Ω';
    const none = (status: ReadingStatus, display: string, message: string): MeterReading => ({ mode, value: null, unit, display, status, message, tone: false });
    if (!circuit || red === null || black === null || !circuit.nodes[red] || !circuit.nodes[black]) return none('not-connected', '----', 'Connect both test leads to test points.');
    if (mode === 'dc-voltage') {
        const voltages = nodeVoltages(circuit);
        const value = round(voltages[red] - voltages[black], 2);
        return { mode, value, unit, display: `${value.toFixed(2)} V`, status: 'ok', message: red === black ? 'Both leads are on the same point: there is no voltage between a point and itself.' : powered ? 'Voltage of the red lead relative to the black lead.' : 'The bench supply is off, so there is no voltage to measure.', tone: false };
    }
    if (powered) return none('invalid', 'Err', 'The circuit is powered. Resistance and continuity are measured only with the supply switched off: the meter applies its own small test voltage.');
    if (red === black) return { mode, value: 0, unit, display: '0.0 Ω', status: 'ok', message: 'Both leads are on the same point.', tone: mode === 'continuity' };
    const resistance = resistanceBetween(circuit, red, black);
    if (!Number.isFinite(resistance)) return { mode, value: null, unit, display: 'OL', status: 'overload', message: mode === 'continuity' ? 'No continuity: the path between the leads is open.' : 'Over limit: the path between the leads is open.', tone: false };
    const value = round(resistance, 1);
    const tone = mode === 'continuity' && resistance < CONTINUITY_LIMIT;
    return { mode, value, unit, display: `${value.toFixed(1)} Ω`, status: 'ok', message: mode === 'continuity' ? (tone ? 'Continuity: the tone sounds.' : `A path exists but its resistance is above ${CONTINUITY_LIMIT} Ω, so the tone does not sound.`) : 'Resistance of the path between the leads.', tone };
}

/* ---------------- Analog current loop ---------------- */

/** Loop current in mA of a 4 to 20 mA transmitter for a value inside its range. */
export function transmitterCurrent(value: number, rangeMin: number, rangeMax: number): number {
    const fraction = Math.min(1, Math.max(0, (value - rangeMin) / (rangeMax - rangeMin)));
    return 4 + 16 * fraction;
}

/** Voltage across the shunt for a loop current in mA. */
export const shuntVoltage = (currentMilliamps: number, shunt = SHUNT_RESISTANCE): number => (currentMilliamps / 1000) * shunt;

/** The engineering value the controller calculates from the shunt voltage. Below the live-zero band it reports a wire break. */
export function scaleAnalogInput(voltage: number, rangeMin: number, rangeMax: number, shunt = SHUNT_RESISTANCE): { value: number; wireBreak: boolean } {
    const milliamps = (voltage / shunt) * 1000;
    if (milliamps < 3.6) return { value: rangeMin, wireBreak: true };
    return { value: round(rangeMin + ((Math.min(20, milliamps) - 4) / 16) * (rangeMax - rangeMin), 3), wireBreak: false };
}
