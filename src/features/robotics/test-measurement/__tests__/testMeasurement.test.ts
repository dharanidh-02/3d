import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { getIoSnapshot } from '../../control-logic/engine/runtime';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { getModuleModes } from '../../ui/modes';
import {
    BENCH_NOTICE,
    BENCH_PROGRAM,
    BENCH_VARIABLES,
    BrowserHistoryStore,
    CONTINUITY_LIMIT,
    DIGITAL_INPUTS,
    DIGITAL_OUTPUTS,
    EXERCISES,
    FAULTS,
    FAULT_DELAY_MS,
    INPUT_ON_THRESHOLD,
    INPUT_RESISTANCE,
    INSTRUMENT_DIFFERENCES,
    IO_POINTS,
    MEASUREMENT_NOTES,
    METER_MODES,
    OPEN,
    PULSE_SOURCE_ID,
    UNSUPPORTED_METER_MODES,
    benchReducer,
    benchSignals,
    captureWaveform,
    circuitFor,
    createBench,
    createLab,
    createRecorder,
    getExerciseCriteria,
    getMeterReading,
    getMismatches,
    getModuleLinks,
    getPointView,
    getReportSummary,
    getScopeCapture,
    getSignalViews,
    inputCircuit,
    labReducer,
    loadEnergised,
    loopCurrent,
    measure,
    nodeVoltages,
    parseStoredHistory,
    record,
    resistanceBetween,
    robotCellSignals,
    scaleAnalogInput,
    shuntVoltage,
    terminalVoltage,
    toStoredHistory,
    traceWindow,
    transitionsSince,
    transmitterCurrent,
    valueAt,
    waveformSources,
    type BenchAction,
    type FaultId,
    type LabAction,
    type LabState,
    type SeriesCircuit,
    type SignalSample,
    type WaveformSource,
} from '../index';

const ROOT = process.cwd();
const FEATURE = join(ROOT, 'src', 'features', 'robotics', 'test-measurement');
const AT = '2026-12-02T10:00:00.000Z';

/* ---------------- helpers ---------------- */

const send = (lab: LabState, ...actions: LabAction[]): LabState => actions.reduce(labReducer, lab);
const bench = (lab: LabState, ...actions: BenchAction[]): LabState => actions.reduce((s, action) => labReducer(s, { type: 'bench', action }), lab);
const run = (lab: LabState, seconds: number): LabState => {
    let s = lab;
    for (let i = 0; i < Math.round(seconds * 10); i++) s = labReducer(s, { type: 'tick', seconds: 0.1 });
    return s;
};
const device = (name: string, actuated: boolean): BenchAction => ({ type: 'operate-device', name, actuated });
/** Applies bench actions one at a time, letting the bench settle after each. */
const operate = (lab: LabState, ...actions: BenchAction[]): LabState => actions.reduce((s, a) => run(bench(s, a), 0.5), lab);
const pressStart = (lab: LabState): LabState => operate(lab, device('StartPB', true), device('StartPB', false));
const value = (lab: LabState, id: string) => getPointView(lab.bench, id)!.value;
/** Places the leads on a loop and returns the reading. */
const meter = (lab: LabState, mode: 'dc-voltage' | 'resistance' | 'continuity', pointId: string, red: number, black: number) => getMeterReading(send(lab, { type: 'set-meter', meter: { mode, pointId, red, black } }));
const recordMeter = (lab: LabState, mode: 'dc-voltage' | 'resistance' | 'continuity', pointId: string, red: number, black: number): LabState => send(lab, { type: 'set-meter', meter: { mode, pointId, red, black } }, { type: 'record-measurement', at: AT });
/** A full checkout of one point: begin, operate, record. */
const checkout = (lab: LabState, pointId: string, ...actions: BenchAction[]): LabState => send(operate(run(send(lab, { type: 'begin-checkout', pointId }), 0.5), ...actions), { type: 'record-checkout', at: AT, observations: '' });
const exercise = (id: string, scenario?: FaultId): LabState => send(createLab(), { type: 'start-exercise', exerciseId: id, scenario });
const submit = (lab: LabState, answer: string): LabState => send(lab, { type: 'submit-exercise', answer, at: AT, observations: 'note' });
const withFault = (fault: FaultId): LabState => run(bench(createLab(), { type: 'inject-fault', fault }), 0.5);

const DIVIDER: SeriesCircuit = { id: 't', name: 'Known divider', sourceVoltage: 24, nodes: ['A', 'B', 'C', 'D'], elements: [{ id: 'r1', name: 'R1', resistance: 1000 }, { id: 'r2', name: 'R2', resistance: 2000 }, { id: 'r3', name: 'R3', resistance: 3000 }] };

function researchPages(): Map<number, string> {
    const file = join(ROOT, 'docs', 'research', 'Sector Research — Robotics, Physical AI & Industrial Automation.txt');
    const pages = new Map<number, string>();
    let buffer: string[] = [];
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        buffer.push(line);
        const m = line.match(/Page (\d+) of 105/);
        if (m) {
            pages.set(Number(m[1]), buffer.join('\n'));
            buffer = [];
        }
    }
    return pages;
}

describe('Task 13 Test & Measurement Lab', () => {
    it('1. I/O configuration loading', () => {
        assert.deepEqual(IO_POINTS.map((p) => p.id), ['DI-1', 'DI-2', 'DI-3', 'DI-4', 'DI-5', 'DI-6', 'AI-1', 'DQ-1', 'DQ-2', 'DQ-3', 'DQ-4', 'DQ-5', 'DQ-6']);
        assert.deepEqual(DIGITAL_INPUTS.map((p) => p.label), ['Start push button', 'Stop push button', 'Proximity sensor', 'Limit switch', 'Part detection sensor', 'Simulated safety input']);
        assert.deepEqual(DIGITAL_OUTPUTS.slice(0, 5).map((p) => p.label), ['Motor command', 'Conveyor command', 'Indicator lamp', 'Solenoid valve', 'Robot enable command']);
        assert.equal(new Set(IO_POINTS.map((p) => p.name)).size, IO_POINTS.length);
        for (const p of IO_POINTS) {
            assert.ok(p.label && p.device && p.description, p.id);
            assert.equal(p.pointClass === 'Digital output', p.loadResistance !== undefined, `${p.id}: only outputs have a load`);
            const view = getPointView(createBench(), p.id)!;
            assert.ok(view.valueText && view.expectedText && view.actualText && view.connection.startsWith('Simulated'), p.id);
            assert.equal(view.matches, true, `${p.id}: a fresh bench has no disagreement`);
        }
        const lab = createLab();
        assert.equal(lab.env, 'bench');
        assert.ok(Object.values(lab.pointStatus).every((s) => s === 'Not Tested'));
        assert.deepEqual(getReportSummary(lab), { total: 0, passed: 0, failed: 0, notTested: 13, pointsTotal: 13, checkoutCompletion: 0, complete: false });
        assert.equal(value(lab, 'DI-6'), true, 'the safety input starts healthy');
        assert.equal(value(lab, 'AI-1'), 6);
        assert.equal(getPointView(lab.bench, 'XX-9'), null);
        assert.match(BENCH_NOTICE, /Readings are calculated, not measured/);
    });

    it('2. digital input-state changes follow the device through the wiring', () => {
        let lab = createLab();
        for (const p of DIGITAL_INPUTS.filter((x) => x.name !== 'LimitSwitch')) {
            const before = value(lab, p.id) as boolean;
            lab = operate(lab, device(p.name, !before));
            assert.equal(value(lab, p.id), !before, `${p.id} follows its device`);
            assert.equal(terminalVoltage(lab.bench, p.name) >= INPUT_ON_THRESHOLD, !before, `${p.id}: the PLC bit comes from the terminal voltage`);
            lab = operate(lab, device(p.name, before));
            assert.equal(value(lab, p.id), before);
        }
        // The limit switch is driven by hand or by the cylinder.
        lab = operate(lab, { type: 'set-limit-by-hand', actuated: true });
        assert.equal(value(lab, 'DI-4'), true);
        lab = operate(lab, { type: 'set-limit-by-hand', actuated: false });
        assert.equal(value(lab, 'DI-4'), false);
        // Supply off: every terminal is at 0 V, so every input reads LOW.
        lab = operate(lab, device('ProxSensor', true), { type: 'set-power', on: false });
        assert.ok(DIGITAL_INPUTS.every((p) => value(lab, p.id) === false));
        // Invalid operations change nothing.
        const b = lab.bench;
        assert.equal(benchReducer(b, device('LimitSwitch', true)), b, 'the limit switch is not a learner-operated device');
        assert.equal(benchReducer(b, device('Nope', true)), b);
        assert.equal(benchReducer(b, { type: 'tick', seconds: -1 }), b);
        assert.equal(benchReducer(b, { type: 'set-pressure', bar: Number.NaN }), b);
    });

    it('3. digital output-state changes come from the PLC program and reach the loads', () => {
        let lab = pressStart(createLab());
        assert.equal(value(lab, 'DQ-1'), true, 'Start seals the motor command in');
        assert.equal(value(lab, 'DQ-2'), true, 'conveyor runs while no part is detected');
        assert.equal(loadEnergised(lab.bench, 'MotorCmd'), true);
        assert.ok(lab.bench.pulseFrequency > 0, 'the conveyor pulse wheel turns');
        lab = operate(lab, device('PartSensor', true));
        assert.equal(value(lab, 'DQ-2'), false);
        assert.equal(lab.bench.pulseFrequency, 0);
        // Sensor -> input -> logic -> output -> actuator -> plant -> next sensor.
        lab = run(bench(lab, device('ProxSensor', true)), 0.3);
        assert.equal(value(lab, 'DQ-4'), true);
        assert.equal(value(lab, 'DI-4'), false, 'the cylinder is still moving');
        assert.equal(value(lab, 'DQ-5'), false);
        lab = run(lab, 1.2);
        assert.equal(lab.bench.cylinder, 1);
        assert.equal(value(lab, 'DI-4'), true, 'the extended cylinder actuates the limit switch');
        assert.equal(value(lab, 'DQ-3'), true);
        assert.equal(value(lab, 'DQ-5'), true, 'robot enable: safety healthy, motor on, clamped, pressure inside limits');
        // Losing the safety input drops the motor command and everything behind it.
        lab = operate(lab, device('SafetyOk', false));
        assert.deepEqual(['DQ-1', 'DQ-2', 'DQ-4', 'DQ-5'].map((id) => value(lab, id)), [false, false, false, false]);
        lab = operate(lab, device('SafetyOk', true));
        assert.equal(value(lab, 'DQ-1'), false, 'no restart when the safety input returns');
        // Stop.
        lab = operate(pressStart(lab), device('StopPB', true));
        assert.equal(value(lab, 'DQ-1'), false);
        // Supply off: the PLC image may be on, but no load is energised.
        lab = bench(pressStart(operate(lab, device('StopPB', false))), { type: 'set-power', on: false });
        assert.ok(DIGITAL_OUTPUTS.every((p) => !loadEnergised(lab.bench, p.name)));
    });

    it('4. analog input: the 4 to 20 mA loop, scaling and limits', () => {
        // Known values of the loop.
        assert.equal(transmitterCurrent(0, 0, 10), 4);
        assert.equal(transmitterCurrent(10, 0, 10), 20);
        assert.ok(Math.abs(transmitterCurrent(6, 0, 10) - 13.6) < 1e-12);
        assert.equal(transmitterCurrent(99, 0, 10), 20, 'the transmitter saturates');
        assert.ok(Math.abs(shuntVoltage(13.6) - 3.4) < 1e-12);
        assert.equal(shuntVoltage(4), 1);
        assert.equal(shuntVoltage(20), 5);
        assert.deepEqual(scaleAnalogInput(3.4, 0, 10), { value: 6, wireBreak: false });
        assert.deepEqual(scaleAnalogInput(1, 0, 10), { value: 0, wireBreak: false });
        assert.deepEqual(scaleAnalogInput(5, 0, 10), { value: 10, wireBreak: false });
        assert.deepEqual(scaleAnalogInput(0, 0, 10), { value: 0, wireBreak: true }, 'no current is a broken loop, not a low value');
        // On the bench.
        let lab = createLab();
        assert.equal(meter(lab, 'dc-voltage', 'AI-1', 1, 2).display, '3.40 V');
        assert.equal(value(lab, 'DQ-6'), false);
        lab = operate(lab, { type: 'set-pressure', bar: 3 });
        assert.equal(value(lab, 'AI-1'), 3);
        assert.equal(meter(lab, 'dc-voltage', 'AI-1', 1, 2).display, '2.20 V');
        assert.equal(value(lab, 'DQ-6'), true, 'below 4.0 bar the alarm output is on');
        lab = operate(lab, { type: 'set-pressure', bar: 9 });
        assert.equal(value(lab, 'DQ-6'), true, 'above 8.0 bar too');
        lab = operate(lab, { type: 'set-pressure', bar: 8 });
        assert.equal(value(lab, 'DQ-6'), false, 'the limits themselves are inside');
        lab = operate(lab, { type: 'set-pressure', bar: 99 });
        assert.equal(lab.bench.pressureSetpoint, 10);
        // The alarm blocks the robot enable.
        lab = run(operate(pressStart(operate(lab, { type: 'set-pressure', bar: 6 })), { type: 'set-limit-by-hand', actuated: true }), 0.3);
        assert.equal(value(lab, 'DQ-5'), true);
        lab = operate(lab, { type: 'set-pressure', bar: 2 });
        assert.equal(value(lab, 'DQ-5'), false);
        // The trend is recorded.
        assert.ok(lab.recorders.bench.history['AI-1'].length >= 4);
    });

    it('5. I/O checkout validation: a point passes only on what was observed', () => {
        let lab = createLab();
        // Selecting or beginning is not passing.
        lab = send(lab, { type: 'begin-checkout', pointId: 'DI-3' });
        assert.equal(lab.pointStatus['DI-3'], 'In Progress');
        lab = send(lab, { type: 'record-checkout', at: AT, observations: '' });
        assert.equal(lab.message!.kind, 'refused');
        assert.match(lab.message!.text, /passes only after it has been operated and observed.*the HIGH state/);
        assert.equal(lab.pointStatus['DI-3'], 'In Progress');
        assert.equal(lab.records.length, 0);
        // One state only: still refused.
        lab = operate(lab, device('ProxSensor', true));
        assert.equal(lab.checkout!.seenHigh, true);
        lab = operate(lab, device('ProxSensor', false));
        lab = send(lab, { type: 'record-checkout', at: AT, observations: 'both states seen' });
        assert.equal(lab.pointStatus['DI-3'], 'Pass');
        assert.deepEqual([lab.records[0].id, lab.records[0].status, lab.records[0].pointId, lab.records[0].observations, lab.records[0].at], ['T-001', 'Pass', 'DI-3', 'both states seen', AT]);
        assert.equal(lab.checkout, null);
        // Recording without a session, and beginning on an unknown point.
        assert.equal(send(lab, { type: 'record-checkout', at: AT, observations: '' }).message!.kind, 'refused');
        assert.equal(send(lab, { type: 'begin-checkout', pointId: 'ZZ-1' }), lab);
        // Cancel returns the point to Not Tested; a new checkout keeps an earlier result until recorded.
        lab = send(lab, { type: 'begin-checkout', pointId: 'DI-5' }, { type: 'cancel-checkout' });
        assert.equal(lab.pointStatus['DI-5'], 'Not Tested');
        lab = send(lab, { type: 'begin-checkout', pointId: 'DI-5' }, { type: 'begin-checkout', pointId: 'DI-1' });
        assert.equal(lab.pointStatus['DI-5'], 'Not Tested', 'an abandoned checkout is not a result');
        lab = send(lab, { type: 'cancel-checkout' });
        // Every point of a healthy bench can be passed, each by operating it.
        lab = checkout(lab, 'DI-1', device('StartPB', true), device('StartPB', false));
        lab = checkout(lab, 'DI-2', device('StopPB', true), device('StopPB', false));
        lab = checkout(lab, 'DI-4', { type: 'set-limit-by-hand', actuated: true }, { type: 'set-limit-by-hand', actuated: false });
        lab = checkout(lab, 'DI-5', device('PartSensor', true), device('PartSensor', false));
        lab = checkout(lab, 'DI-6', device('SafetyOk', false), device('SafetyOk', true));
        lab = checkout(lab, 'AI-1', { type: 'set-pressure', bar: 7.5 }, { type: 'set-pressure', bar: 6 });
        lab = checkout(lab, 'DQ-1', device('StartPB', true), device('StartPB', false));
        lab = checkout(lab, 'DQ-2', device('PartSensor', true), device('PartSensor', false));
        lab = checkout(lab, 'DQ-3', { type: 'set-limit-by-hand', actuated: true }, { type: 'set-limit-by-hand', actuated: false });
        lab = checkout(lab, 'DQ-4', device('ProxSensor', true), device('ProxSensor', false));
        lab = checkout(lab, 'DQ-5', { type: 'set-limit-by-hand', actuated: true }, { type: 'set-limit-by-hand', actuated: false });
        lab = checkout(lab, 'DQ-6', { type: 'set-pressure', bar: 2 }, { type: 'set-pressure', bar: 6 });
        assert.deepEqual(Object.entries(lab.pointStatus).filter(([, s]) => s !== 'Pass'), [], lab.message?.text);
        assert.deepEqual(getReportSummary(lab), { total: 13, passed: 13, failed: 0, notTested: 0, pointsTotal: 13, checkoutCompletion: 100, complete: true });
        // The analog point needs two pressures at least 1 bar apart.
        const analog = send(operate(send(createLab(), { type: 'begin-checkout', pointId: 'AI-1' }), { type: 'set-pressure', bar: 6.5 }), { type: 'record-checkout', at: AT, observations: '' });
        assert.equal(analog.message!.kind, 'refused');
        // With a fault the same procedure fails, with the disagreement stated.
        const failed = checkout(withFault('missing-sensor-signal'), 'DI-3', device('ProxSensor', true), device('ProxSensor', false));
        assert.equal(failed.pointStatus['DI-3'], 'Fail');
        assert.match(failed.records[0].actual, /Expected HIGH \(device: target detected\); found LOW in the PLC\./);
        assert.equal(failed.message!.kind, 'fail');
    });

    it('6. measurement mode selection', () => {
        assert.deepEqual(METER_MODES.map((m) => m.id), ['dc-voltage', 'resistance', 'continuity']);
        assert.deepEqual(METER_MODES.map((m) => m.unit), ['V', 'Ω', 'Ω']);
        assert.deepEqual(UNSUPPORTED_METER_MODES, ['AC voltage'], 'AC is not offered: the bench has no AC circuit');
        let lab = createLab();
        assert.equal(getMeterReading(lab).status, 'not-connected');
        assert.equal(getMeterReading(lab).display, '----');
        assert.equal(send(lab, { type: 'record-measurement', at: AT }).message!.kind, 'refused');
        lab = send(lab, { type: 'set-meter', meter: { red: 2 } });
        assert.equal(getMeterReading(lab).status, 'not-connected', 'one lead is not a connection');
        lab = send(lab, { type: 'set-meter', meter: { black: 3 } });
        assert.deepEqual([getMeterReading(lab).mode, getMeterReading(lab).unit, getMeterReading(lab).status], ['dc-voltage', 'V', 'ok']);
        // Resistance and continuity are refused on a powered circuit.
        for (const mode of ['resistance', 'continuity'] as const) {
            const live = getMeterReading(send(lab, { type: 'set-meter', meter: { mode } }));
            assert.deepEqual([live.status, live.display, live.value], ['invalid', 'Err', null]);
            assert.match(live.message, /measured only with the supply switched off/);
        }
        // Changing the circuit takes the leads off; an unknown circuit is ignored.
        assert.deepEqual([send(lab, { type: 'set-meter', meter: { pointId: 'DQ-1' } }).meter.red, send(lab, { type: 'set-meter', meter: { pointId: 'DQ-1' } }).meter.black], [null, null]);
        assert.equal(send(lab, { type: 'set-meter', meter: { pointId: 'nope' } }), lab);
        // A lead on a test point that does not exist is not a connection.
        assert.equal(meter(lab, 'dc-voltage', 'DQ-1', 7, 0).status, 'not-connected');
        // The instruments belong to the bench.
        const cell = send(lab, { type: 'set-environment', env: 'robot-cell' });
        assert.equal(getMeterReading(cell).status, 'not-connected');
        assert.equal(getScopeCapture(cell), null);
        assert.equal(send(cell, { type: 'record-measurement', at: AT }).message!.kind, 'refused');
        assert.equal(send(cell, { type: 'begin-checkout', pointId: 'DI-1' }).message!.kind, 'refused');
    });

    it('7. voltage measurement calculations against known cases', () => {
        // 24 V across 1k + 2k + 3k: 4 mA, nodes at 24, 20, 12 and 0 V.
        assert.ok(Math.abs(loopCurrent(DIVIDER) - 0.004) < 1e-12);
        assert.deepEqual(nodeVoltages(DIVIDER).map((v) => Math.round(v * 1e9) / 1e9), [24, 20, 12, 0]);
        assert.equal(measure('dc-voltage', DIVIDER, 0, 3, true).value, 24);
        assert.equal(measure('dc-voltage', DIVIDER, 1, 2, true).display, '8.00 V');
        assert.equal(measure('dc-voltage', DIVIDER, 2, 1, true).value, -8, 'swapped leads give the opposite sign');
        assert.equal(measure('dc-voltage', DIVIDER, 2, 2, true).value, 0);
        // An open element: full voltage before it, none after it, and the full voltage across it.
        const open: SeriesCircuit = { ...DIVIDER, elements: [DIVIDER.elements[0], { ...DIVIDER.elements[1], resistance: OPEN }, DIVIDER.elements[2]] };
        assert.deepEqual(nodeVoltages(open), [24, 24, 0, 0]);
        assert.equal(loopCurrent(open), 0);
        assert.equal(measure('dc-voltage', open, 1, 2, true).value, 24);
        // The bench input loop: 0.1 ohm contact, 0.2 ohm wire, 4700 ohm input.
        let lab = operate(createLab(), device('ProxSensor', true));
        const loop = inputCircuit(lab.bench, 'ProxSensor');
        const expectedCurrent = 24 / (0.1 + 0.2 + INPUT_RESISTANCE);
        assert.ok(Math.abs(loopCurrent(loop) - expectedCurrent) < 1e-12);
        assert.ok(Math.abs(nodeVoltages(loop)[2] - expectedCurrent * INPUT_RESISTANCE) < 1e-9);
        assert.ok(nodeVoltages(loop)[2] < 24 && nodeVoltages(loop)[2] > 23.99, 'slightly below the supply: the series drop');
        assert.equal(meter(lab, 'dc-voltage', 'DI-3', 2, 3).display, '24.00 V');
        assert.equal(meter(lab, 'dc-voltage', 'DI-3', 0, 1).display, '0.00 V', 'a closed contact drops almost nothing');
        lab = operate(lab, device('ProxSensor', false));
        assert.equal(meter(lab, 'dc-voltage', 'DI-3', 2, 3).display, '0.00 V');
        assert.equal(meter(lab, 'dc-voltage', 'DI-3', 0, 1).display, '24.00 V', 'an open contact has the whole supply across it');
        // An output loop: 24 V at the load only while the PLC output is on.
        assert.equal(meter(lab, 'dc-voltage', 'DQ-1', 1, 2).display, '0.00 V');
        lab = pressStart(lab);
        const coil = meter(lab, 'dc-voltage', 'DQ-1', 1, 2);
        assert.ok(Math.abs(coil.value! - Math.round(((24 * 120) / 120.2) * 100) / 100) < 1e-9, 'divider of the 0.2 ohm wire and the 120 ohm coil');
        // Supply off: nothing to measure.
        const off = meter(bench(lab, { type: 'set-power', on: false }), 'dc-voltage', 'DQ-1', 1, 2);
        assert.equal(off.value, 0);
        assert.match(off.message, /supply is off/);
        // Readings are a function of the state: the same state always gives the same reading.
        assert.deepEqual(meter(lab, 'dc-voltage', 'DQ-1', 1, 2), meter(lab, 'dc-voltage', 'DQ-1', 1, 2));
    });

    it('8. resistance measurement calculations', () => {
        assert.equal(resistanceBetween(DIVIDER, 0, 3), 6000);
        assert.equal(resistanceBetween(DIVIDER, 1, 3), 5000);
        assert.equal(resistanceBetween(DIVIDER, 3, 1), 5000, 'lead order does not matter');
        assert.equal(measure('resistance', DIVIDER, 0, 2, false).display, '3000.0 Ω');
        assert.equal(measure('resistance', DIVIDER, 1, 1, false).value, 0);
        const off = bench(operate(createLab(), device('ProxSensor', true)), { type: 'set-power', on: false });
        assert.equal(meter(off, 'resistance', 'DI-3', 0, 1).display, '0.1 Ω', 'closed contact');
        assert.equal(meter(off, 'resistance', 'DI-3', 1, 2).display, '0.2 Ω', 'wire');
        assert.equal(meter(off, 'resistance', 'DI-3', 2, 3).display, '4700.0 Ω', 'PLC input');
        assert.equal(meter(off, 'resistance', 'DI-3', 0, 3).display, '4700.3 Ω', 'the whole loop in series');
        assert.equal(meter(off, 'resistance', 'DQ-4', 1, 2).display, '48.0 Ω', 'solenoid coil');
        assert.equal(meter(off, 'resistance', 'DQ-3', 0, 2).display, '240.2 Ω', 'wire and lamp');
        // An open contact reads over limit.
        const openContact = meter(bench(off, device('ProxSensor', false)), 'resistance', 'DI-3', 0, 1);
        assert.deepEqual([openContact.display, openContact.status, openContact.value], ['OL', 'overload', null]);
    });

    it('9. continuity testing', () => {
        const off = bench(operate(createLab(), device('ProxSensor', true)), { type: 'set-power', on: false });
        const wire = meter(off, 'continuity', 'DI-3', 1, 2);
        assert.deepEqual([wire.tone, wire.status, wire.display], [true, 'ok', '0.2 Ω']);
        // A path exists through the PLC input, but above the limit: no tone.
        const input = meter(off, 'continuity', 'DI-3', 2, 3);
        assert.equal(input.tone, false);
        assert.ok(input.value! > CONTINUITY_LIMIT);
        assert.match(input.message, /above 30/);
        // Open path.
        const open = meter(bench(off, device('ProxSensor', false)), 'continuity', 'DI-3', 0, 1);
        assert.deepEqual([open.tone, open.display, open.status], [false, 'OL', 'overload']);
        assert.match(open.message, /No continuity/);
        // The limit itself.
        const at = (r: number) => measure('continuity', { ...DIVIDER, elements: [{ id: 'r', name: 'R', resistance: r }, ...DIVIDER.elements.slice(1)] }, 0, 1, false).tone;
        assert.deepEqual([at(29.9), at(30)], [true, false]);
        // The broken wire of the fault scenario.
        const broken = bench(operate(withFault('missing-sensor-signal'), device('ProxSensor', true)), { type: 'set-power', on: false });
        assert.equal(meter(broken, 'continuity', 'DI-3', 0, 1).tone, true, 'the contact is good');
        assert.equal(meter(broken, 'continuity', 'DI-3', 1, 2).display, 'OL', 'the wire is open');
    });

    it('10. signal generation: every signal is read from the simulation state', () => {
        const lab = createLab();
        const signals = benchSignals(lab.bench);
        assert.equal(signals.length, 6 * 2 + 6 * 2 + 3);
        assert.equal(new Set(signals.map((s) => s.id)).size, signals.length);
        assert.deepEqual([...new Set(signals.map((s) => s.group))], ['Field devices', 'PLC inputs', 'PLC outputs', 'Loads', 'Analog']);
        // PLC signals are the values of the Control Logic runtime image.
        const io = getIoSnapshot(lab.bench.plc, BENCH_VARIABLES);
        for (const point of io) {
            const signal = signals.find((s) => s.id === point.address)!;
            assert.equal(signal.value, typeof point.value === 'boolean' ? (point.value ? 1 : 0) : point.value, point.address);
        }
        // The pulse sensor is a model of the conveyor: no conveyor, no pulses.
        const pulse = (l: LabState) => waveformSources(l.bench).find((s) => s.id === PULSE_SOURCE_ID)!;
        assert.equal(lab.bench.pulseFrequency, 0);
        const still = [0, 30, 60, 90].map((t) => pulse(lab).voltageAt(lab.bench.clockMs - t));
        assert.equal(new Set(still).size, 1, 'a stopped conveyor gives a steady level');
        const moving = run(pressStart(lab), 1);
        assert.equal(moving.bench.pulseFrequency, 5);
        const levels = new Set(Array.from({ length: 40 }, (_, i) => pulse(moving).voltageAt(moving.bench.clockMs - i * 10)));
        assert.deepEqual([...levels].sort((a, b) => a - b), [0, 24]);
        // The phase advances with simulated time at the model frequency.
        const later = run(moving, 1);
        assert.ok(Math.abs(later.bench.pulsePhase - moving.bench.pulsePhase - 5) < 1e-9);
        assert.equal(pulse(bench(moving, { type: 'set-power', on: false })).voltageAt(moving.bench.clockMs), 0);
        // Robot-cell signals come from the engines of the other labs.
        const cell = robotCellSignals(lab.cell);
        assert.ok(cell.some((s) => s.id === 'PLC.RobotEnable') && cell.some((s) => s.id === 'SAFE.estop-latch') && cell.some((s) => s.id === 'ROBOT.j1'));
        assert.equal(cell.filter((s) => s.group === 'Robot joints').length, 6);
    });

    it('11. signal transitions are detected and timestamped', () => {
        let lab = run(createLab(), 1);
        assert.equal(lab.recorders.bench.transitions.length, 0, 'nothing changes on an idle bench');
        lab = operate(lab, device('PartSensor', true));
        const changes = lab.recorders.bench.transitions;
        assert.deepEqual(changes.map((t) => [t.id, t.from, t.to]), [['DEV.DI-5', 0, 1], ['DI-5', 0, 1]]);
        assert.deepEqual(changes.map((t) => t.t), [1000, 1000], 'without a fault the PLC input follows at once');
        // Device -> input -> output, in order.
        lab = pressStart(operate(lab, device('PartSensor', false)));
        const t0 = lab.bench.clockMs;
        lab = operate(lab, device('PartSensor', true));
        const since = lab.recorders.bench.transitions.filter((t) => t.t >= t0).map((t) => t.id);
        assert.deepEqual(since, ['DEV.DI-5', 'DI-5', 'DQ-2', 'ACT.DQ-2']);
        assert.deepEqual(transitionsSince(lab.recorders.bench, 'DQ-2', t0).map((t) => [t.from, t.to]), [[1, 0]]);
        // Views: current, previous and last change.
        const view = getSignalViews(lab.recorders.bench).find((s) => s.id === 'DQ-2')!;
        assert.deepEqual([view.current, view.previous, view.lastChangeMs, view.text], [0, 1, t0, 'OFF']);
        const idle = getSignalViews(lab.recorders.bench).find((s) => s.id === 'DI-2')!;
        assert.deepEqual([idle.previous, idle.lastChangeMs, idle.changes], [null, null, 0]);
        // Robot cell: an emergency stop shows as transitions of the latch and of the PLC input.
        let cell = send(lab, { type: 'set-environment', env: 'robot-cell' }, { type: 'cell', action: { type: 'start-cycle' } });
        cell = run(cell, 1);
        assert.ok(cell.recorders['robot-cell'].history['ROBOT.j1'].length > 3, 'the joint angle is recorded as the robot moves');
        cell = send(cell, { type: 'cell', action: { type: 'press-estop', id: 'panel' } });
        const ids = cell.recorders['robot-cell'].transitions.map((t) => `${t.id}:${t.to}`);
        for (const expected of ['SAFE.estop-chain:0', 'SAFE.estop-latch:1', 'PLC.EStopHealthy:0', 'PLC.RobotEnable:0', 'MACH.running:0']) assert.ok(ids.includes(expected), `missing ${expected}`);
        assert.equal(cell.bench.clockMs, lab.bench.clockMs, 'only the selected environment runs');
    });

    it('12. signal history', () => {
        const sample = (v: number, analog = false): SignalSample[] => [{ id: 's', name: 'S', group: 'g', type: analog ? 'analog' : 'digital', value: v, unit: analog ? 'V' : '' }];
        let r = record(createRecorder(), 0, sample(0));
        assert.equal(record(r, 100, sample(0)), r, 'an unchanged value stores nothing');
        r = record(record(record(r, 200, sample(1)), 300, sample(1)), 500, sample(0));
        assert.deepEqual(r.history.s, [{ t: 0, v: 0 }, { t: 200, v: 1 }, { t: 500, v: 0 }]);
        assert.deepEqual(r.transitions.map((t) => [t.t, t.from, t.to]), [[200, 0, 1], [500, 1, 0]]);
        assert.equal(r.transitionCount, 2);
        assert.deepEqual([valueAt(r.history.s, -1), valueAt(r.history.s, 0), valueAt(r.history.s, 199), valueAt(r.history.s, 200), valueAt(r.history.s, 9999)], [null, 0, 0, 1, 0]);
        assert.deepEqual(traceWindow(r, 's', 100, 600), [{ t: 100, v: 0 }, { t: 200, v: 1 }, { t: 500, v: 0 }]);
        assert.deepEqual(traceWindow(r, 's', 250, 400), [{ t: 250, v: 1 }]);
        assert.deepEqual(traceWindow(r, 'unknown', 0, 100), []);
        // Analog: small movements are not stored, real changes are.
        let a = record(createRecorder(), 0, sample(1, true));
        a = record(a, 100, sample(1.005, true));
        assert.equal(a.history.s.length, 1);
        a = record(a, 200, sample(1.5, true));
        assert.equal(a.history.s.length, 2);
        assert.equal(a.transitions.length, 0, 'transitions are for digital signals');
        // Bounded.
        let big = createRecorder();
        for (let i = 0; i < 1000; i++) big = record(big, i, sample(i % 2));
        assert.equal(big.history.s.length, 400);
        assert.equal(big.transitions.length, 300);
        assert.equal(big.transitionCount, 999);
        // The lab records from the first instant, and the reset starts a new history.
        let lab = operate(createLab(), device('ProxSensor', true));
        assert.equal(lab.recorders.bench.history['DI-3'][0].t, 0);
        assert.ok(lab.recorders.bench.history['DI-3'].length === 2);
        lab = send(lab, { type: 'reset' });
        assert.equal(lab.recorders.bench.history['DI-3'].length, 1);
        assert.equal(lab.bench.clockMs, 0);
    });

    it('13. waveform generation and the oscilloscope', () => {
        const square = (hz: number): WaveformSource => ({ id: 'sq', name: 'Square', voltageAt: (t) => ((t * hz) / 1000) % 1 < 0.5 && t >= 0 ? 24 : t < 0 && (((t * hz) / 1000) % 1) + 1 < 0.5 ? 24 : 0 });
        const five = captureWaveform(square(5), 10000, { timePerDivisionMs: 50, triggerLevel: 12 });
        assert.deepEqual([five.triggered, five.frequency, five.periodMs, five.dutyPercent, five.min, five.max], [true, 5, 200, 50, 0, 24]);
        assert.equal(five.samples.length, 401);
        assert.equal(five.samples[five.samples.length - 1].t, 500, 'ten divisions of 50 ms');
        // The trigger puts a rising edge one division from the left.
        const edge = five.samples.findIndex((s, i) => i > 0 && s.v >= 12 && five.samples[i - 1].v < 12);
        assert.ok(Math.abs(five.samples[edge].t - 50) <= 2.5);
        // Another frequency and time base.
        const ten = captureWaveform(square(10), 10000, { timePerDivisionMs: 20, triggerLevel: 12 });
        assert.deepEqual([ten.frequency, ten.periodMs], [10, 100]);
        assert.equal(captureWaveform(square(2), 10000, { timePerDivisionMs: 200, triggerLevel: 12 }).frequency, 2);
        // Fewer than two edges on the screen: no frequency is claimed.
        const zoomed = captureWaveform(square(2), 10000, { timePerDivisionMs: 20, triggerLevel: 12 });
        assert.deepEqual([zoomed.frequency, zoomed.periodMs, zoomed.dutyPercent], [null, null, null]);
        // A steady level, or a trigger level outside the signal: not triggered.
        const flat = captureWaveform({ id: 'dc', name: 'DC', voltageAt: () => 3.4 }, 5000, { timePerDivisionMs: 50, triggerLevel: 12 });
        assert.deepEqual([flat.triggered, flat.frequency, flat.min, flat.max], [false, null, 3.4, 3.4]);
        assert.equal(captureWaveform(square(5), 10000, { timePerDivisionMs: 50, triggerLevel: 26 }).triggered, false);
        // On the bench the frequency follows the conveyor speed of the model.
        for (const [speed, hz] of [['slow', 2], ['medium', 5], ['fast', 10]] as const) {
            const lab = send(run(pressStart(bench(createLab(), { type: 'set-conveyor-speed', speed })), 2), { type: 'set-scope', scope: { timePerDivisionMs: hz === 2 ? 200 : 50 } });
            const capture = getScopeCapture(lab)!;
            assert.deepEqual([capture.triggered, capture.frequency], [true, hz], speed);
        }
        // Conveyor stopped: flat line, not triggered.
        assert.equal(getScopeCapture(createLab())!.triggered, false);
        // Other sources show the DC level of their test point.
        const dc = getScopeCapture(send(createLab(), { type: 'set-scope', scope: { sourceId: 'AI-1' } }))!;
        assert.ok(Math.abs(dc.min - 3.4) < 1e-9 && dc.min === dc.max);
        // Invalid settings are ignored; a recorded capture is stored with its frequency.
        const lab = run(pressStart(createLab()), 2);
        assert.equal(send(lab, { type: 'set-scope', scope: { timePerDivisionMs: 0 } }), lab);
        const stored = send(lab, { type: 'record-scope', at: AT }).measurements[0];
        assert.deepEqual([stored.instrument, stored.pointId, stored.value, stored.unit, stored.status], ['Oscilloscope', PULSE_SOURCE_ID, 5, 'Hz', 'triggered']);
    });

    it('14. signal fault injection', () => {
        assert.deepEqual(FAULTS.map((f) => f.id), ['missing-sensor-signal', 'stuck-input', 'output-open-load', 'transition-delay', 'wrong-mapping', 'analog-out-of-limits']);
        for (const f of FAULTS) assert.ok(f.title && f.symptoms && f.cause && f.explanation && f.investigate.length >= 2 && IO_POINTS.some((p) => p.id === f.pointId), f.id);
        // A fault starts from a known bench and changes only what it says it changes.
        const dirty = operate(pressStart(createLab()), device('ProxSensor', true));
        const injected = bench(dirty, { type: 'inject-fault', fault: 'stuck-input' });
        assert.equal(injected.bench.fault, 'stuck-input');
        assert.equal(injected.bench.devices.ProxSensor, false, 'the bench is back in its starting state');
        assert.equal(injected.bench.clockMs, dirty.bench.clockMs, 'time continues');
        assert.equal(bench(injected, { type: 'inject-fault', fault: null }).bench.fault, null);
        assert.equal(benchReducer(injected.bench, { type: 'inject-fault', fault: 'stuck-input' }), injected.bench);
        assert.equal(benchReducer(injected.bench, { type: 'inject-fault', fault: 'nope' as FaultId }), injected.bench);
        // Each fault has the physical effect it describes.
        let lab = operate(withFault('missing-sensor-signal'), device('ProxSensor', true));
        assert.equal(inputCircuit(lab.bench, 'ProxSensor').elements[1].resistance, OPEN);
        assert.equal(value(lab, 'DI-3'), false);
        lab = withFault('stuck-input');
        assert.equal(value(lab, 'DI-4'), true);
        assert.equal(value(lab, 'DQ-3'), true, 'the lamp follows the stuck input');
        lab = run(operate(pressStart(withFault('output-open-load')), device('ProxSensor', true)), 2);
        assert.equal(value(lab, 'DQ-4'), true);
        assert.equal(loadEnergised(lab.bench, 'SolenoidValve'), false);
        assert.equal(lab.bench.cylinder, 0, 'the cylinder never moves');
        lab = withFault('transition-delay');
        const t0 = lab.bench.clockMs;
        lab = run(bench(lab, device('PartSensor', true)), 2);
        const deviceAt = transitionsSince(lab.recorders.bench, 'DEV.DI-5', t0)[0].t;
        const inputAt = transitionsSince(lab.recorders.bench, 'DI-5', t0)[0].t;
        assert.ok(inputAt - deviceAt >= FAULT_DELAY_MS && inputAt - deviceAt <= FAULT_DELAY_MS + 100, `delay ${inputAt - deviceAt} ms`);
        // A pulse shorter than the delay never reaches the PLC.
        lab = run(bench(run(bench(operate(lab, device('PartSensor', false)), device('PartSensor', true)), 0.4), device('PartSensor', false)), 2);
        assert.equal(transitionsSince(lab.recorders.bench, 'DI-5', lab.bench.clockMs - 2400).filter((t) => t.to === 1).length, 0);
        lab = operate(withFault('wrong-mapping'), device('ProxSensor', true));
        assert.deepEqual([value(lab, 'DI-3'), value(lab, 'DI-4')], [false, true]);
        lab = operate(lab, device('ProxSensor', false), { type: 'set-limit-by-hand', actuated: true });
        assert.deepEqual([value(lab, 'DI-3'), value(lab, 'DI-4')], [true, false]);
        lab = operate(withFault('analog-out-of-limits'), { type: 'set-pressure', bar: 7 });
        assert.equal(value(lab, 'AI-1'), 2.5, 'the regulator setting no longer decides the pressure');
        assert.equal(value(lab, 'DQ-6'), true);
        // During an exercise the learner cannot remove or change the fault, or reset the bench.
        const running = exercise('ex-fault', 'stuck-input');
        for (const action of [{ type: 'inject-fault', fault: null }, { type: 'inject-fault', fault: 'wrong-mapping' }, { type: 'reset' }] as BenchAction[]) {
            const after = bench(running, action);
            assert.equal(after.bench.fault, 'stuck-input');
            assert.equal(after.message!.kind, 'refused');
        }
        assert.equal(send(running, { type: 'set-environment', env: 'robot-cell' }).env, 'bench');
    });

    it('15. fault detection: each fault can be found with the checkout and the instruments', () => {
        // Missing sensor signal: voltage present at the sensor, absent at the terminal.
        let lab = operate(withFault('missing-sensor-signal'), device('ProxSensor', true));
        assert.equal(meter(lab, 'dc-voltage', 'DI-3', 1, 3).display, '24.00 V');
        assert.equal(meter(lab, 'dc-voltage', 'DI-3', 2, 3).display, '0.00 V');
        assert.equal(meter(lab, 'dc-voltage', 'DI-3', 1, 2).display, '24.00 V', 'the whole supply is across the break');
        assert.deepEqual(getMismatches(lab), ['DI-3']);
        // Stuck input: the contact measures closed while the lever is free.
        lab = withFault('stuck-input');
        assert.deepEqual(getMismatches(lab), ['DI-4']);
        assert.equal(meter(bench(lab, { type: 'set-power', on: false }), 'resistance', 'DI-4', 0, 1).display, '0.1 Ω');
        assert.equal(meter(bench(createLab(), { type: 'set-power', on: false }), 'resistance', 'DI-4', 0, 1).display, 'OL', 'a healthy switch is open when not actuated');
        assert.equal(checkout(lab, 'DI-4', { type: 'set-limit-by-hand', actuated: true }, { type: 'set-limit-by-hand', actuated: false }).pointStatus['DI-4'], 'Fail');
        // Open load: voltage at the coil, no current, coil reads OL.
        lab = operate(pressStart(withFault('output-open-load')), device('ProxSensor', true));
        assert.equal(meter(lab, 'dc-voltage', 'DQ-4', 0, 2).display, '24.00 V');
        assert.equal(meter(lab, 'dc-voltage', 'DQ-4', 1, 2).display, '24.00 V');
        assert.equal(meter(bench(lab, { type: 'set-power', on: false }), 'resistance', 'DQ-4', 1, 2).display, 'OL');
        assert.deepEqual(getMismatches(lab), ['DQ-4']);
        assert.equal(checkout(pressStart(withFault('output-open-load')), 'DQ-4', device('ProxSensor', true), device('ProxSensor', false)).pointStatus['DQ-4'], 'Fail');
        // Delay: the level is right in the end, so only the timing gives it away.
        lab = operate(withFault('transition-delay'), device('PartSensor', true));
        assert.equal(run(lab, 1).bench.plc.inputs.PartSensor, true);
        assert.deepEqual(getMismatches(run(lab, 1)), [], 'after the delay the signals agree again');
        const delayed = checkout(withFault('transition-delay'), 'DI-5', device('PartSensor', true), device('PartSensor', false));
        assert.equal(delayed.pointStatus['DI-5'], 'Fail', 'the checkout catches a late response');
        // Wrong mapping: operating one device changes the other address.
        lab = operate(withFault('wrong-mapping'), device('ProxSensor', true));
        assert.deepEqual(getMismatches(lab), ['DI-3', 'DI-4']);
        assert.equal(meter(lab, 'dc-voltage', 'DI-3', 2, 3).display, '24.00 V', 'the proximity sensor wire carries 24 V');
        assert.equal(circuitFor(lab.bench, 'DI-3')!.nodes[2], 'PLC terminal DI-4', 'and that wire ends at terminal DI-4');
        assert.equal(checkout(withFault('wrong-mapping'), 'DI-3', device('ProxSensor', true), device('ProxSensor', false)).pointStatus['DI-3'], 'Fail');
        // Analog out of limits: a valid 8 mA signal that means 2.5 bar.
        lab = withFault('analog-out-of-limits');
        assert.equal(meter(lab, 'dc-voltage', 'AI-1', 1, 2).display, '2.00 V');
        assert.deepEqual(scaleAnalogInput(2, 0, 10), { value: 2.5, wireBreak: false });
        assert.deepEqual(getMismatches(lab), [], 'the PLC reads the transmitter correctly: the value itself is the problem');
        // A healthy bench shows no disagreement, also while it is operated.
        assert.deepEqual(getMismatches(run(operate(pressStart(createLab()), device('ProxSensor', true)), 2)), []);
    });

    it('16. test pass/fail evaluation of the seven exercises', () => {
        assert.deepEqual(EXERCISES.map((e) => e.number), [1, 2, 3, 4, 5, 6, 7]);
        for (const e of EXERCISES) assert.ok(e.title && e.objective && e.initialConditions && e.instrument && e.whyInstrument && e.procedure.length >= 3 && e.expectedObservation, e.id);
        // Nothing can be submitted without its evidence.
        for (const e of EXERCISES) {
            const started = exercise(e.id, e.id === 'ex-fault' ? 'stuck-input' : undefined);
            assert.equal(started.exercise!.status, 'in-progress', e.id);
            assert.ok(getExerciseCriteria(started).length > 0 && getExerciseCriteria(started).every((c) => !c.met), `${e.id}: no criterion is met at the start`);
            const early = submit(started, 'wire');
            assert.equal(early.exercise!.status, 'in-progress', e.id);
            assert.equal(early.message!.kind, 'refused');
            assert.equal(early.records.length, 0, `${e.id}: no record without evidence`);
        }
        // 1 and 2: the result is the result of the recorded checkout.
        let lab = submit(checkout(exercise('ex-di-checkout'), 'DI-3', device('ProxSensor', true), device('ProxSensor', false)), '');
        assert.deepEqual([lab.exercise!.status, lab.records.map((r) => r.status)], ['passed', ['Pass', 'Pass']]);
        lab = submit(checkout(exercise('ex-do-checkout'), 'DQ-1', device('StartPB', true), device('StartPB', false), device('StopPB', true), device('StopPB', false)), '');
        assert.equal(lab.exercise!.status, 'passed');
        // 3: two recorded readings, then the reason.
        const measured = recordMeter(operate(recordMeter(exercise('ex-voltage'), 'dc-voltage', 'DI-3', 2, 3), device('ProxSensor', true)), 'dc-voltage', 'DI-3', 2, 3);
        assert.deepEqual(measured.measurements.map((m) => m.display), ['0.00 V', '24.00 V']);
        assert.equal(submit(measured, 'drop').exercise!.status, 'passed');
        assert.equal(submit(measured, 'ac').exercise!.status, 'failed');
        assert.equal(submit(measured, '').exercise!.status, 'in-progress', 'an empty answer is not evaluated');
        // A reading at the wrong points does not count as evidence.
        assert.equal(getExerciseCriteria(recordMeter(exercise('ex-voltage'), 'dc-voltage', 'DI-3', 0, 1))[1].met, false);
        // 4: continuity with the supply off.
        const start4 = exercise('ex-continuity');
        assert.deepEqual([start4.bench.powered, start4.bench.fault, start4.bench.devices.ProxSensor], [false, 'missing-sensor-signal', true]);
        const tested = recordMeter(recordMeter(start4, 'continuity', 'DI-3', 0, 1), 'continuity', 'DI-3', 1, 2);
        assert.deepEqual(tested.measurements.map((m) => m.display), ['0.1 Ω', 'OL']);
        assert.equal(submit(tested, 'wire').exercise!.status, 'passed');
        assert.equal(submit(tested, 'contact').exercise!.status, 'failed');
        // Measured with the supply on, the readings are invalid and do not count.
        const live = recordMeter(recordMeter(bench(start4, { type: 'set-power', on: true }), 'continuity', 'DI-3', 0, 1), 'continuity', 'DI-3', 1, 2);
        assert.ok(getExerciseCriteria(live).every((c) => !c.met));
        // 5: the transitions must really have happened.
        const watched = operate(pressStart(exercise('ex-sensor-signal')), device('PartSensor', true), device('PartSensor', false));
        assert.ok(getExerciseCriteria(watched).every((c) => c.met));
        assert.equal(submit(watched, 'off').exercise!.status, 'passed');
        assert.equal(submit(watched, 'on').exercise!.status, 'failed');
        const noConveyor = operate(exercise('ex-sensor-signal'), device('PartSensor', true), device('PartSensor', false));
        assert.deepEqual(getExerciseCriteria(noConveyor).map((c) => c.met), [true, true, false], 'without Start the conveyor never ran');
        // 6: the frequency must match the model within 10 %.
        const captured = send(run(exercise('ex-scope'), 1), { type: 'record-scope', at: AT });
        assert.equal(captured.measurements[0].value, 10);
        assert.equal(submit(captured, '10').exercise!.status, 'passed');
        assert.equal(submit(captured, '10.9').exercise!.status, 'passed');
        assert.equal(submit(captured, '5').exercise!.status, 'failed');
        assert.equal(submit(captured, 'fast').exercise!.status, 'failed');
        // A capture of a steady signal is not evidence.
        assert.equal(getExerciseCriteria(send(exercise('ex-scope'), { type: 'set-scope', scope: { sourceId: 'AI-1' } }, { type: 'record-scope', at: AT }))[0].met, false);
        // 7: every scenario, right and wrong.
        assert.equal(send(createLab(), { type: 'start-exercise', exerciseId: 'ex-fault' }).exercise, null, 'a scenario must be chosen');
        for (const f of FAULTS) {
            const investigated = recordMeter(exercise('ex-fault', f.id), 'dc-voltage', f.pointId, 0, 1);
            assert.equal(investigated.bench.fault, f.id);
            const right = submit(investigated, f.id);
            assert.equal(right.exercise!.status, 'passed', f.id);
            assert.ok(right.exercise!.feedback!.includes(f.cause), `${f.id}: the cause is explained after the exercise`);
            assert.match(right.exercise!.feedback!, /Demonstrated in simulation\. Not a licence or authorisation\./);
            const wrong = submit(investigated, FAULTS.find((x) => x.id !== f.id)!.id);
            assert.equal(wrong.exercise!.status, 'failed', f.id);
            assert.equal(wrong.records[wrong.records.length - 1].status, 'Fail');
            assert.equal(submit(investigated, 'no-fault').exercise!.status, 'failed');
        }
        // A finished exercise cannot be submitted again; leaving restores a healthy bench.
        const done = submit(captured, '10');
        assert.equal(submit(done, '10').records.length, done.records.length);
        const left = send(exercise('ex-continuity'), { type: 'leave-exercise' });
        assert.deepEqual([left.exercise, left.bench.fault, left.bench.powered], [null, null, true]);
        assert.equal(send(createLab(), { type: 'start-exercise', exerciseId: 'nope' }).exercise, null);
    });

    it('17. measurement history', () => {
        let lab = operate(createLab(), device('ProxSensor', true));
        lab = recordMeter(lab, 'dc-voltage', 'DI-3', 2, 3);
        lab = recordMeter(run(lab, 1), 'dc-voltage', 'DI-3', 0, 1);
        lab = recordMeter(bench(lab, { type: 'set-power', on: false }), 'continuity', 'DI-3', 1, 2);
        lab = send(lab, { type: 'record-scope', at: AT });
        assert.deepEqual(lab.measurements.map((m) => m.id), ['M-001', 'M-002', 'M-003', 'M-004']);
        assert.deepEqual(lab.measurements.map((m) => m.instrument), ['Multimeter', 'Multimeter', 'Multimeter', 'Oscilloscope']);
        assert.deepEqual(lab.measurements.map((m) => m.mode).slice(0, 3), ['DC voltage', 'DC voltage', 'Continuity']);
        const first = lab.measurements[0];
        assert.deepEqual([first.value, first.unit, first.display, first.status, first.pointId, first.at], [24, 'V', '24.00 V', 'ok', 'DI-3', AT]);
        assert.equal(first.connection, 'Red: PLC terminal DI-3. Black: 0 V.');
        assert.deepEqual(first.nodes, [2, 3]);
        assert.ok(lab.measurements[1].atMs - first.atMs === 1000, 'each record carries its simulated time');
        // A stored reading is the reading the instrument showed at that moment.
        assert.equal(lab.measurements[2].display, meter(lab, 'continuity', 'DI-3', 1, 2).display);
        // Reset keeps the history; clearing empties it and restarts the numbering.
        const reset = send(lab, { type: 'reset' });
        assert.equal(reset.measurements.length, 4);
        assert.equal(recordMeter(reset, 'dc-voltage', 'DI-3', 2, 3).measurements[4].id, 'M-005');
        const cleared = send(lab, { type: 'clear-history' });
        assert.deepEqual([cleared.measurements.length, cleared.measurementCounter], [0, 0]);
        assert.equal(recordMeter(cleared, 'dc-voltage', 'DI-3', 2, 3).measurements[0].id, 'M-001');
    });

    it('18. test report generation and storage', () => {
        let lab = checkout(createLab(), 'DI-3', device('ProxSensor', true), device('ProxSensor', false));
        lab = checkout(bench(lab, { type: 'inject-fault', fault: 'stuck-input' }), 'DI-4', { type: 'set-limit-by-hand', actuated: true }, { type: 'set-limit-by-hand', actuated: false });
        lab = bench(lab, { type: 'inject-fault', fault: null });
        assert.deepEqual(getReportSummary(lab), { total: 2, passed: 1, failed: 1, notTested: 11, pointsTotal: 13, checkoutCompletion: 15, complete: false });
        for (const r of lab.records) {
            assert.match(r.id, /^T-\d{3}$/);
            for (const field of ['exercise', 'instrument', 'expected', 'actual', 'at'] as const) assert.ok(r[field], `${r.id}.${field}`);
            assert.equal(typeof r.atMs, 'number');
        }
        // An exercise record names the instrument and the reading that were really used.
        const ex = submit(recordMeter(recordMeter(exercise('ex-continuity'), 'continuity', 'DI-3', 0, 1), 'continuity', 'DI-3', 1, 2), 'wire');
        const rec = ex.records[0];
        assert.deepEqual([rec.exercise, rec.pointId, rec.instrument, rec.result, rec.status, rec.observations], ['Exercise 4: Continuity testing', 'DI-3', 'Multimeter', 'OL', 'Pass', 'note']);
        assert.equal(rec.actual, 'The wire between the sensor and the PLC terminal is open.');
        // Storage: a round trip, then tampering.
        const memory = new Map<string, string>();
        const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
        const store = new BrowserHistoryStore(storage);
        assert.equal(store.load(), null);
        store.save(toStoredHistory(lab));
        const reloaded = send(createLab(), { type: 'load-history', history: new BrowserHistoryStore(storage).load()! });
        assert.deepEqual(reloaded.records, lab.records);
        assert.deepEqual([reloaded.pointStatus['DI-3'], reloaded.pointStatus['DI-4'], reloaded.pointStatus['DI-1']], ['Pass', 'Fail', 'Not Tested']);
        assert.deepEqual(getReportSummary(reloaded), getReportSummary(lab));
        assert.equal(checkout(reloaded, 'DI-1', device('StartPB', true), device('StartPB', false)).records[2].id, 'T-003', 'numbering continues after a reload');
        assert.equal(parseStoredHistory('not json'), null);
        assert.equal(parseStoredHistory('{"records":"x"}'), null);
        // A point status cannot be claimed without a stored checkout record behind it.
        const forged = parseStoredHistory(JSON.stringify({ ...toStoredHistory(lab), records: [], pointStatus: Object.fromEntries(IO_POINTS.map((p) => [p.id, 'Pass'])) }))!;
        assert.deepEqual(forged.pointStatus, {});
        const mangled = parseStoredHistory(JSON.stringify({ ...toStoredHistory(lab), records: [{ id: 'T-001', status: 'Excellent' }, lab.records[1]] }))!;
        assert.deepEqual(mangled.records.map((r) => r.id), ['T-002']);
        store.clear();
        assert.equal(store.load(), null);
        assert.equal(new BrowserHistoryStore(null).load(), null);
    });

    it('19. integration with the PLC signals of the existing engine', () => {
        // The bench program is compiled and scanned by the Control Logic Lab; the bench has no scan logic.
        const source = readFileSync(join(FEATURE, 'engine', 'bench.ts'), 'utf8');
        assert.ok(source.includes("from '../../control-logic/engine/runtime'") && source.includes("from '../../control-logic/engine/structuredText'"));
        assert.ok(source.includes('compileStructuredText(BENCH_PROGRAM') && source.includes('scanOnce(PROGRAM'));
        assert.ok(!/function (scanOnce|evaluate|compile\w*)\b/.test(source), 'no PLC execution is re-implemented');
        assert.match(BENCH_PROGRAM, /MotorCmd := \(StartPB OR MotorCmd\) AND NOT StopPB AND SafetyOk;/);
        // The I/O list and the runtime image are the same thing.
        const lab = pressStart(createLab());
        const io = getIoSnapshot(lab.bench.plc, BENCH_VARIABLES);
        assert.deepEqual(io.map((p) => p.address), IO_POINTS.map((p) => p.id));
        for (const p of io) assert.equal(getPointView(lab.bench, p.address)!.value, p.value, p.address);
        assert.equal(lab.bench.plc.status, 'running');
        assert.ok(lab.bench.plc.scan >= 10, 'the runtime scans on its own period');
        // The robot-cell environment reads the engines of the other labs.
        const cellSource = readFileSync(join(FEATURE, 'engine', 'cellSignals.ts'), 'utf8');
        for (const lab2 of ['machine-operation/engine/machine', 'safety-procedures/engine/cell', 'system-simulation/engine/robot']) assert.ok(cellSource.includes(lab2), lab2);
        // Content, labels and wiring.
        const pages = researchPages();
        const terms = new Set(GLOSSARY_TERMS.map((t) => t.id));
        assert.equal(MEASUREMENT_NOTES.length, 8);
        for (const n of MEASUREMENT_NOTES) {
            assert.equal(n.sources.length > 0, n.evidence !== 'Generic', n.id);
            for (const src of n.sources) assert.ok(pages.get(src.page!)?.includes(src.match), `${n.id}: "${src.match}" is not on page ${src.page}`);
            for (const id of n.glossaryTermIds) assert.ok(terms.has(id), `${n.id}: unknown glossary term ${id}`);
        }
        assert.ok(INSTRUMENT_DIFFERENCES.length >= 6);
        const links = getModuleLinks();
        for (const l of links) assert.equal(l.href !== null, DASHBOARD_MODULES.find((m) => m.id === l.id)!.implementation === 'built', l.id);
        assert.deepEqual(links.filter((l) => !l.built).map((l) => l.id), ['industry-scenarios']);
        const files = ['content.ts', 'index.ts', ...['engine', 'ui'].flatMap((d) => readdirSync(join(FEATURE, d)).map((f) => join(d, f)))];
        const brands = /\b(Fluke|Tektronix|Keysight|Rigol|Siemens|Rockwell|Allen-Bradley|Omron|Beckhoff|SICK|FANUC|KUKA|ABB)\b/;
        for (const f of files) {
            const text = readFileSync(join(FEATURE, f), 'utf8');
            assert.ok(!/\p{Extended_Pictographic}/u.test(text), `${f} contains an emoji`);
            assert.ok(!brands.test(text), `${f} names a manufacturer`);
            assert.ok(!/Math\.random|Date\.now/.test(text), `${f}: no random or clock-based readings`);
            if (!f.startsWith('ui')) assert.ok(!text.includes('@/') && !/from 'react'/.test(text), `${f}: engine files are plain TypeScript`);
        }
        const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'labs', 'motion', 'page.tsx'), 'utf8');
        assert.ok(page.includes('<ModuleShell moduleId="test-measurement-lab">') && !page.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'test-measurement-lab')!.implementation, 'built');
        assert.deepEqual(getModuleModes('test-measurement-lab').map((m) => m.availability), ['available', 'planned', 'available', 'planned', 'planned', 'available', 'planned']);
        for (const f of ['tutor.ts', 'AITutorPanel.tsx']) {
            const text = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'ui', f), 'utf8');
            assert.ok(!text.includes('test-measurement/') && !text.includes('getMeterReading'), `${f} cannot produce readings`);
        }
    });
});
