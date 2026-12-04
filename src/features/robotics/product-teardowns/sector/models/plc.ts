/**
 * Task 3 Product Teardowns: PLC Cell, 3D model and operating simulation.
 *
 * A PLC cell is a system of separate equipment, so it is drawn as a cabinet and a small conveyor
 * station with no invented internal construction of the devices. The controller runs the
 * Control Logic Lab "Conveyor Belt Control" project: its ladder program is compiled with
 * compileLadder and executed scan by scan with scanOnce from the Control Logic Lab runtime.
 * There is no second interpreter here. The cell supplies the program inputs (buttons on the HMI,
 * the guard switch and the photo-eye on the remote I/O) and moves the conveyor from its outputs.
 *
 * The emergency stop is handled by the safety PLC, separate from the standard program: it drops
 * the safety contactor in the motor supply and holds the program's Stop input, so the run
 * command is cleared. CPU status lights follow the research example (Sector Research §3.6.4,
 * p. 34): RUN green, STOP yellow, MAINT yellow while a force is active. Belt speed, part spacing
 * and timings other than the program's own 3 s jam timer are Practice simulation values.
 */

import type { SceneModel, ScenePart } from '../../module/scene';
import { SIM_TICK_MS, clamp, pushEvent, type ControlView, type FaultScenario, type ProductSimulation, type Readout, type SimEvent } from '../../module/simulation';
import { getPlcProject } from '../../../control-logic/data/projects';
import { compileLadder } from '../../../control-logic/engine/ladder';
import { SCAN_TIME_MS, createPlc, getIoSnapshot, scanOnce, setInput, startPlc, stopPlc, type PlcState } from '../../../control-logic/engine/runtime';
import { MATERIALS, R, nodeOf } from './shared';

const P = 'product-plc-cell';
const N = {
    root: nodeOf(P, 'M6'),
    plc: nodeOf(P, 'plc'),
    pac: nodeOf(P, 'pac'),
    remoteIo: nodeOf(P, 'remote-io'),
    ioLink: nodeOf(P, 'io-link-master'),
    hmi: nodeOf(P, 'hmi-panel'),
    netSwitch: nodeOf(P, 'industrial-ethernet-switch'),
    safetyPlc: nodeOf(P, 'safety-plc'),
    estop: nodeOf(P, 'emergency-stop'),
};

/* ---------------- The Control Logic Lab program ---------------- */

export const CELL_PROJECT_ID = 'conveyor-belt';
const project = getPlcProject(CELL_PROJECT_ID);
if (!project) throw new Error('Control Logic Lab project conveyor-belt is missing');
const compiled = compileLadder(project.ladder, project.variables);
if (!compiled.ok || !compiled.program) throw new Error('Control Logic Lab project conveyor-belt does not compile');
export const CELL_PROJECT = project;
const PROGRAM = compiled.program;
const VARS = project.variables;

/* ---------------- Practice station ---------------- */

export const PLC_PRACTICE = {
    beltStart: -1.5,
    beltEnd: 1.5,
    sensorX: 1.3,
    partLength: 0.24,
    beltSpeed: 0.35,
    feedIntervalMs: 2500,
    buttonPulseMs: 300,
    maxParts: 4,
    markCount: 8,
};
const BELT_LEN = PLC_PRACTICE.beltEnd - PLC_PRACTICE.beltStart;

/* ---------------- 3D model ---------------- */

const led = (id: string, parentId: string, label: string, nodeId: string | null, channel: string, x: number, y: number, on = 'led-good'): ScenePart => ({
    id,
    parentId,
    label,
    nodeId,
    behaviour: 'indicator',
    role: `Lit while ${label} is on.`,
    shape: { kind: 'box', size: [0.025, 0.02, 0.01] },
    materialBy: { channel, materials: ['led-off', on] },
    position: [x, y, 0.051],
});

const cabinetModule = (id: string, label: string, nodeId: string | null, x: number, w: number, role: string, extra: Partial<ScenePart> = {}): ScenePart => ({
    id,
    parentId: 'cabinet',
    label,
    nodeId,
    behaviour: 'controller',
    role,
    shape: { kind: 'box', size: [w, 0.28, 0.1] },
    material: 'module',
    position: [x, 0.25, 0.08],
    explode: [0, 0, 0.35],
    ...extra,
});

const partSlot = (k: number): ScenePart[] => [
    { id: `part-${k}`, parentId: 'conveyor', label: 'Part on the conveyor (practice)', nodeId: null, behaviour: 'translating', role: 'Carried by the belt to the exit.', motions: [{ kind: 'translate', axis: 'x', channel: `partX${k}` }], visibleWhen: `part${k}` },
    { id: `part-${k}-box`, parentId: `part-${k}`, label: 'Part on the conveyor (practice)', nodeId: null, behaviour: 'equipment', role: 'Practice carton.', shape: { kind: 'box', size: [PLC_PRACTICE.partLength, 0.16, 0.22] }, material: 'carton', position: [0, 0.13, 0] },
];

const beltMark = (k: number): ScenePart => ({ id: `belt-mark-${k}`, parentId: 'conveyor', label: 'Belt', nodeId: null, behaviour: 'translating', role: 'Moves with the belt.', shape: { kind: 'box', size: [0.03, 0.005, 0.3] }, material: 'belt-mark', position: [0, 0.053, 0], motions: [{ kind: 'translate', axis: 'x', channel: `mark${k}` }] });

const roller = (x: number, k: number): ScenePart => ({ id: `roller-${k}`, parentId: 'conveyor', label: 'Belt roller', nodeId: null, behaviour: 'rotating', role: 'Turns with the belt.', shape: { kind: 'cylinder', radius: 0.05, length: 0.36 }, material: 'steel', position: [x, 0, 0], rotation: [90, 0, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'rollerAngle', scale: -1 }] });

export const PLC_MODEL: SceneModel = {
    materials: MATERIALS,
    viewDistance: 5.5,
    target: [0.3, 0.6, 0],
    provenance:
        'Platform-built 3D geometry of a practice cell: the control cabinet modules, network and operator devices are separate parts, with status lights driven by the running PLC program. The conveyor station is practice equipment. Device shapes are generic boxes; no internal construction of the devices is drawn or invented. Not a manufacturer CAD model.',
    omissions: [
        'Device internals are not drawn: a PLC cell is a system of separate products, and their construction is model-specific.',
        'Wiring and network cables are represented by the status lights only.',
        'The conveyor, photo-eye, guard, stack light and parts are practice equipment, not items of the product hierarchy.',
    ],
    parts: [
        { id: 'cell', parentId: null, label: 'PLC cell', nodeId: N.root, behaviour: 'structure', role: 'Controller cabinet, network, operator devices and the conveyor station they control.' },
        // Cabinet with the controllers and modules.
        { id: 'cabinet', parentId: 'cell', label: 'Control cabinet (practice)', nodeId: null, behaviour: 'equipment', role: 'Holds the controllers on a DIN rail; drawn see-through.', shape: { kind: 'box', size: [1.3, 0.9, 0.04] }, material: 'cabinet-paint', position: [-1.2, 1.0, -1.0] },
        { id: 'din-rail', parentId: 'cabinet', label: 'DIN rail', nodeId: null, behaviour: 'equipment', role: 'Mounting rail.', shape: { kind: 'box', size: [1.2, 0.035, 0.01] }, material: 'din-rail', position: [0, 0.25, 0.03] },
        { id: 'psu', parentId: 'cabinet', label: '24 V power supply (practice)', nodeId: null, behaviour: 'equipment', role: 'Supplies 24 V to the controllers and I/O.', shape: { kind: 'box', size: [0.12, 0.28, 0.1] }, material: 'din-rail', position: [-0.52, 0.25, 0.08] },
        cabinetModule('plc-cpu', 'PLC CPU', N.plc, -0.36, 0.16, 'Runs the ladder program scan by scan: read inputs, execute, write outputs.', { labelled: true }),
        led('cpu-run', 'plc-cpu', 'RUN', N.plc, 'cpuRun', -0.04, 0.1),
        led('cpu-stop', 'plc-cpu', 'STOP', N.plc, 'cpuStop', 0, 0.1, 'led-warn'),
        led('cpu-maint', 'plc-cpu', 'MAINT', N.plc, 'cpuMaint', 0.04, 0.1, 'led-warn'),
        cabinetModule('di-module', 'Digital input module', N.plc, -0.2, 0.1, 'Reads the HMI and local push-button signals into the input image.'),
        led('di-start', 'di-module', 'StartButton', N.plc, 'inStart', -0.02, 0.1),
        led('di-stop', 'di-module', 'StopButton', N.plc, 'inStop', -0.02, 0.06),
        led('di-reset', 'di-module', 'ResetButton', N.plc, 'inReset', -0.02, 0.02),
        cabinetModule('do-module', 'Digital output module', N.plc, -0.08, 0.1, 'Writes the output image to the conveyor motor and the alarm lamp.'),
        led('do-motor', 'do-module', 'ConveyorMotor output', N.plc, 'outMotor', -0.02, 0.1),
        led('do-jam', 'do-module', 'JamAlarm output', N.plc, 'outJam', -0.02, 0.06, 'led-bad'),
        cabinetModule('pac', 'PAC (supervisory controller)', N.pac, 0.06, 0.14, 'Collects production data from the PLC, here the count of delivered parts.', { glow: { channel: 'pacActive', material: 'led-good' } }),
        cabinetModule('safety-plc', 'Safety PLC', N.safetyPlc, 0.22, 0.12, 'Monitors the emergency stop and drops the safety contactor; separate from the standard program.', { material: 'safety-yellow', labelled: true }),
        led('safety-ok', 'safety-plc', 'Safety circuit OK', N.safetyPlc, 'safetyOk', -0.02, 0.1),
        { id: 'safety-contactor', parentId: 'cabinet', label: 'Safety contactor (practice)', nodeId: null, behaviour: 'equipment', role: 'Switches the motor supply; opened by the safety PLC.', shape: { kind: 'box', size: [0.08, 0.14, 0.1] }, materialBy: { channel: 'contactor', materials: ['led-bad', 'module'] }, position: [0.34, 0.25, 0.08] },
        cabinetModule('net-switch', 'Industrial Ethernet switch', N.netSwitch, 0.48, 0.1, 'Connects the PLC, PAC, HMI and remote I/O.'),
        led('net-port-1', 'net-switch', 'Port activity (PLC)', N.netSwitch, 'netActivity', -0.02, 0.1),
        led('net-port-2', 'net-switch', 'Port activity (remote I/O)', N.netSwitch, 'netRemote', -0.02, 0.06),
        // Operator station.
        { id: 'hmi-panel', parentId: 'cell', label: 'HMI panel', nodeId: N.hmi, behaviour: 'controller', role: 'Operator screen with Start, Stop and Reset; shows the alarm.', shape: { kind: 'box', size: [0.4, 0.3, 0.05] }, material: 'dark', position: [0.2, 1.1, -1.0], rotation: [-15, 0, 0], explode: [0, 0.2, 0.3], labelled: true },
        { id: 'hmi-screen', parentId: 'hmi-panel', label: 'HMI screen', nodeId: N.hmi, behaviour: 'indicator', role: 'Blue normally, red while the jam alarm is active.', shape: { kind: 'box', size: [0.34, 0.24, 0.005] }, materialBy: { channel: 'hmiState', materials: ['led-off', 'screen-on', 'led-bad'] }, position: [0, 0, 0.027] },
        { id: 'operator-post', parentId: 'cell', label: 'Operator post (practice)', nodeId: null, behaviour: 'equipment', role: 'Practice stand.', shape: { kind: 'box', size: [0.08, 0.95, 0.08] }, material: 'din-rail', position: [0.2, 0.475, -1.05] },
        { id: 'estop', parentId: 'cell', label: 'Emergency stop', nodeId: N.estop, behaviour: 'controller', role: 'Wired to the safety PLC; pressing it removes motor power.', shape: { kind: 'cylinder', radius: 0.045, length: 0.04 }, material: 'estop-red', position: [0.5, 1.0, -0.98], rotation: [90, 0, 0], motions: [{ kind: 'translate', axis: 'y', channel: 'estopPressed', scale: 0.015 }], labelled: true },
        // Conveyor station and field devices.
        { id: 'conveyor', parentId: 'cell', label: 'Conveyor (practice)', nodeId: null, behaviour: 'equipment', role: 'Practice conveyor driven by the PLC output.', position: [0, 0.7, 0] },
        { id: 'conveyor-frame', parentId: 'conveyor', label: 'Conveyor frame (practice)', nodeId: null, behaviour: 'equipment', role: 'Belt bed.', shape: { kind: 'box', size: [BELT_LEN + 0.1, 0.1, 0.38] }, material: 'din-rail' },
        { id: 'belt', parentId: 'conveyor', label: 'Belt (practice)', nodeId: null, behaviour: 'equipment', role: 'Moves while the motor runs.', shape: { kind: 'box', size: [BELT_LEN, 0.005, 0.32] }, material: 'belt', position: [0, 0.052, 0] },
        ...Array.from({ length: PLC_PRACTICE.markCount }, (_, k) => beltMark(k)),
        roller(PLC_PRACTICE.beltStart, 1),
        roller(PLC_PRACTICE.beltEnd, 2),
        { id: 'conveyor-legs', parentId: 'conveyor', label: 'Conveyor legs (practice)', nodeId: null, behaviour: 'equipment', role: 'Stand.', shape: { kind: 'box', size: [BELT_LEN - 0.2, 0.65, 0.05] }, material: 'din-rail', position: [0, -0.375, 0] },
        { id: 'conveyor-motor', parentId: 'conveyor', label: 'Conveyor motor (practice)', nodeId: null, behaviour: 'actuator', role: 'Runs while the PLC output and the safety contactor are both on.', shape: { kind: 'cylinder', radius: 0.07, length: 0.18 }, material: 'dark', position: [PLC_PRACTICE.beltEnd, -0.05, 0.3], rotation: [90, 0, 0], glow: { channel: 'motorRunning', material: 'energised' } },
        ...Array.from({ length: PLC_PRACTICE.maxParts }, (_, k) => partSlot(k)).flat(),
        { id: 'photo-eye', parentId: 'conveyor', label: 'Exit photo-eye (practice)', nodeId: null, behaviour: 'sensor', role: 'IO-Link sensor that sees a part at the exit: input PartAtExit.', shape: { kind: 'box', size: [0.05, 0.07, 0.05] }, materialBy: { channel: 'inPart', materials: ['dark', 'led-warn'] }, position: [PLC_PRACTICE.sensorX, 0.16, -0.22] },
        { id: 'reflector', parentId: 'conveyor', label: 'Reflector (practice)', nodeId: null, behaviour: 'equipment', role: 'Reflects the photo-eye beam.', shape: { kind: 'box', size: [0.05, 0.07, 0.01] }, material: 'marker', position: [PLC_PRACTICE.sensorX, 0.16, 0.22] },
        { id: 'guard-hinge', parentId: 'conveyor', label: 'Guard (practice)', nodeId: null, behaviour: 'equipment', role: 'Guard over the drive end.', position: [0.6, 0.35, -0.2], motions: [{ kind: 'rotate', axis: 'x', channel: 'guardOpen', scale: -1.2 }] },
        { id: 'guard', parentId: 'guard-hinge', label: 'Guard (practice)', nodeId: null, behaviour: 'equipment', role: 'Opening it removes the GuardClosed input.', shape: { kind: 'box', size: [0.7, 0.02, 0.42] }, material: 'fence', position: [0, 0, 0.2] },
        { id: 'guard-switch', parentId: 'conveyor', label: 'Guard switch (practice)', nodeId: null, behaviour: 'sensor', role: 'TRUE while the guard is closed: input GuardClosed.', shape: { kind: 'box', size: [0.05, 0.05, 0.05] }, materialBy: { channel: 'inGuard', materials: ['led-bad', 'led-good'] }, position: [0.25, 0.32, -0.22] },
        { id: 'stack-light', parentId: 'conveyor', label: 'Stack light (practice)', nodeId: null, behaviour: 'indicator', role: 'Green from the motor output, red from the jam alarm output.', shape: { kind: 'cylinder', radius: 0.012, length: 0.4 }, material: 'din-rail', position: [-1.6, 0.25, -0.2] },
        { id: 'stack-green', parentId: 'stack-light', label: 'Stack light green', nodeId: null, behaviour: 'indicator', role: 'Conveyor running.', shape: { kind: 'cylinder', radius: 0.035, length: 0.06 }, materialBy: { channel: 'outMotor', materials: ['led-off', 'led-good'] }, position: [0, 0.22, 0] },
        { id: 'stack-red', parentId: 'stack-light', label: 'Stack light red', nodeId: null, behaviour: 'indicator', role: 'Jam alarm.', shape: { kind: 'cylinder', radius: 0.035, length: 0.06 }, materialBy: { channel: 'outJam', materials: ['led-off', 'led-bad'] }, position: [0, 0.29, 0] },
        { id: 'remote-io', parentId: 'cell', label: 'Remote I/O station', nodeId: N.remoteIo, behaviour: 'controller', role: 'Collects the guard switch and photo-eye signals at the conveyor and sends them to the PLC over Ethernet.', shape: { kind: 'box', size: [0.3, 0.16, 0.1] }, material: 'module', position: [1.0, 0.85, -0.45], explode: [0, 0.3, -0.3], labelled: true },
        led('rio-guard', 'remote-io', 'GuardClosed input', N.remoteIo, 'inGuard', -0.1, 0.03),
        led('rio-part', 'remote-io', 'PartAtExit input', N.remoteIo, 'inPart', -0.06, 0.03),
        led('rio-comm', 'remote-io', 'Network link', N.remoteIo, 'remoteLink', 0.1, 0.03),
        { id: 'io-link-master', parentId: 'cell', label: 'IO-Link master', nodeId: N.ioLink, behaviour: 'controller', role: 'Connects the photo-eye as an IO-Link device and passes its switching signal and diagnostics.', shape: { kind: 'box', size: [0.12, 0.16, 0.08] }, material: 'module', position: [1.25, 0.85, -0.45], explode: [0.2, 0.3, -0.3] },
        led('iol-port', 'io-link-master', 'IO-Link port (photo-eye)', N.ioLink, 'inPart', 0, 0.03, 'led-warn'),
    ],
};

/* ---------------- Simulation ---------------- */

export type PlcFault = 'output-forced' | 'sensor-stuck' | 'remote-io-lost';

export interface PlcCellState {
    t: number;
    power: boolean;
    plc: PlcState;
    /** Time not yet scanned. */
    pendingMs: number;
    startMs: number;
    stopMs: number;
    resetMs: number;
    guardOpen: boolean;
    downstreamBlocked: boolean;
    feed: boolean;
    feedMs: number;
    beltSpeed: number;
    beltOffset: number;
    parts: number[];
    delivered: number;
    estop: boolean;
    safetyOk: boolean;
    /** Forced value of the motor output, or null. */
    forceMotor: boolean | null;
    fault: PlcFault | null;
    events: SimEvent[];
}

const ev = (s: PlcCellState, text: string, tone?: SimEvent['tone']): PlcCellState => ({ ...s, events: pushEvent(s.events, s.t, text, tone) });

/** True when some part covers the photo-eye. */
const partAtSensor = (s: PlcCellState) => s.parts.some((x) => Math.abs(x - PLC_PRACTICE.sensorX) <= PLC_PRACTICE.partLength / 2);
const remoteOk = (s: PlcCellState) => s.fault !== 'remote-io-lost';
const motorOutput = (s: PlcCellState) => (s.forceMotor !== null ? s.forceMotor : s.plc.outputs.ConveyorMotor === true);
const motorRunning = (s: PlcCellState) => s.power && motorOutput(s) && s.safetyOk;

/** The values the cell presents to the program inputs. Remote inputs read FALSE when the link is lost. */
export function fieldInputs(s: PlcCellState): Record<string, boolean> {
    const remote = remoteOk(s);
    return {
        StartButton: s.startMs > 0,
        // The safety PLC holds Stop while the safety circuit is open, so the run command is cleared.
        StopButton: s.stopMs > 0 || !s.safetyOk,
        ResetButton: s.resetMs > 0,
        GuardClosed: remote && !s.guardOpen,
        PartAtExit: remote && (s.fault === 'sensor-stuck' || partAtSensor(s)),
    };
}

function applyInputs(s: PlcCellState): PlcCellState {
    let plc = s.plc;
    for (const [name, value] of Object.entries(fieldInputs(s))) plc = setInput(plc, VARS, name, value);
    return { ...s, plc };
}

function plcStep(s0: PlcCellState, dt: number): PlcCellState {
    let s: PlcCellState = { ...s0, t: s0.t + dt, startMs: Math.max(0, s0.startMs - dt), stopMs: Math.max(0, s0.stopMs - dt), resetMs: Math.max(0, s0.resetMs - dt) };
    if (!s.power) return s;
    // Conveyor: parts ride the belt while the motor runs; the first part waits at the end if the next station is not taking parts.
    const run = motorRunning(s);
    const move = run ? s.beltSpeed * (dt / 1000) : 0;
    let parts = [...s.parts];
    let delivered = s.delivered;
    if (move > 0) {
        const sorted = parts.sort((a, b) => b - a);
        const next: number[] = [];
        for (const x of sorted) {
            const limit = next.length ? next[next.length - 1] - PLC_PRACTICE.partLength - 0.02 : s.downstreamBlocked ? PLC_PRACTICE.beltEnd - PLC_PRACTICE.partLength / 2 : Infinity;
            const nx = Math.min(x + move, limit);
            if (nx > PLC_PRACTICE.beltEnd + PLC_PRACTICE.partLength) delivered++;
            else next.push(nx);
        }
        parts = next;
    }
    s = { ...s, parts, delivered, beltOffset: s.beltOffset + move };
    if (delivered > s0.delivered) s = ev(s, `Part delivered to the next station (${delivered}).`);
    // Feeding new parts at the start of the belt when there is room.
    if (s.feed && run) {
        const feedMs = s.feedMs + dt;
        const room = parts.every((x) => x > PLC_PRACTICE.beltStart + PLC_PRACTICE.partLength + 0.05);
        if (feedMs >= PLC_PRACTICE.feedIntervalMs && room && parts.length < PLC_PRACTICE.maxParts) s = { ...s, feedMs: 0, parts: [...s.parts, PLC_PRACTICE.beltStart + PLC_PRACTICE.partLength / 2] };
        else s = { ...s, feedMs: Math.min(feedMs, PLC_PRACTICE.feedIntervalMs) };
    }
    // PLC scans at its own scan time, reading the field inputs each scan.
    let pending = s.pendingMs + dt;
    while (pending >= SCAN_TIME_MS) {
        const before = s.plc.outputs;
        s = applyInputs(s);
        s = { ...s, plc: scanOnce(PROGRAM, VARS, s.plc, SCAN_TIME_MS) };
        if (before.JamAlarm !== s.plc.outputs.JamAlarm) s = ev(s, s.plc.outputs.JamAlarm ? 'Program: JamAlarm set (exit blocked for 3 s). The run command is cleared.' : 'Program: JamAlarm reset.', s.plc.outputs.JamAlarm ? 'bad' : 'good');
        if (before.ConveyorMotor !== s.plc.outputs.ConveyorMotor) s = ev(s, `Program: ConveyorMotor ${s.plc.outputs.ConveyorMotor ? 'on' : 'off'}.`);
        pending -= SCAN_TIME_MS;
    }
    return { ...s, pendingMs: pending };
}

function plcAct(s: PlcCellState, id: string, value?: boolean | number | string): PlcCellState {
    switch (id) {
        case 'power': {
            const on = value === undefined ? !s.power : !!value;
            if (on === s.power) return s;
            return on ? ev({ ...s, power: true, plc: createPlc(VARS) }, 'Cabinet power on: the CPU starts in STOP.', 'warn') : ev({ ...s, power: false, plc: stopPlc(s.plc, VARS) }, 'Cabinet power off.');
        }
        case 'cpu-mode': {
            if (!s.power) return s;
            if (value === 'run') return s.plc.status === 'stopped' ? ev({ ...s, plc: startPlc(applyInputs(s).plc) }, 'CPU set to RUN: the program scans every 100 ms.', 'good') : s;
            return s.plc.status === 'running' ? ev({ ...s, plc: stopPlc(s.plc, VARS) }, 'CPU set to STOP: all outputs off.', 'warn') : s;
        }
        case 'start':
            return s.power ? { ...s, startMs: PLC_PRACTICE.buttonPulseMs } : s;
        case 'stop':
            return s.power ? { ...s, stopMs: PLC_PRACTICE.buttonPulseMs } : s;
        case 'reset':
            return s.power ? { ...s, resetMs: PLC_PRACTICE.buttonPulseMs } : s;
        case 'guard': {
            const open = value === undefined ? !s.guardOpen : !!value;
            return open === s.guardOpen ? s : ev({ ...s, guardOpen: open }, open ? 'Guard opened.' : 'Guard closed.');
        }
        case 'downstream':
            return ev({ ...s, downstreamBlocked: value === undefined ? !s.downstreamBlocked : !!value }, value ? 'The next station stops taking parts.' : 'The next station takes parts again.');
        case 'feed':
            return { ...s, feed: value === undefined ? !s.feed : !!value };
        case 'remove-part': {
            if (!s.parts.length) return s;
            const front = Math.max(...s.parts);
            return ev({ ...s, parts: s.parts.filter((x) => x !== front) }, 'Front part removed by hand.');
        }
        case 'belt-speed':
            return { ...s, beltSpeed: clamp(Number(value) || PLC_PRACTICE.beltSpeed, 0.1, 0.6) };
        case 'force-motor': {
            const v = value === 'on' ? true : value === 'off' ? false : null;
            return v === s.forceMotor ? s : ev({ ...s, forceMotor: v }, v === null ? 'Force removed: the program drives the motor output again.' : `ConveyorMotor forced ${v ? 'ON' : 'OFF'} from the force table. MAINT is lit.`, v === null ? 'good' : 'warn');
        }
        case 'estop':
            return s.estop ? s : ev({ ...s, estop: true, safetyOk: false }, 'Emergency stop: the safety PLC opened the safety contactor and holds the Stop input.', 'bad');
        case 'estop-release':
            return s.estop ? ev({ ...s, estop: false }, 'Emergency stop released. Press the safety reset.') : s;
        case 'safety-reset':
            if (s.estop || s.safetyOk) return s;
            return ev({ ...s, safetyOk: true }, 'Safety reset: contactor may close again. Press Start to run.');
        default:
            return s;
    }
}

const FAULTS: FaultScenario[] = [
    {
        id: 'output-forced',
        name: 'Output left forced',
        symptoms: 'The conveyor keeps running after Stop, with the guard open and after a jam alarm. The MAINT light is on.',
        causePartIds: ['plc-cpu', 'cpu-maint'],
        diagnosis: ['Look at the CPU lights: MAINT means a force is active.', 'Open the force table in the engineering tool.', 'Find the forced output and remove the force.', 'Test Stop, the guard and the jam alarm again.'],
        remedy: 'Remove the force from the force table.',
        evidence: 'Verified',
        source: `${R('3.6.4', 34)} (leaving outputs forced is a known operator error)`,
    },
    {
        id: 'sensor-stuck',
        name: 'Photo-eye stuck on',
        symptoms: 'A jam alarm comes 3 s after every start although no part is at the exit, and Reset does nothing.',
        causePartIds: ['photo-eye', 'io-link-master'],
        diagnosis: ['Check the PartAtExit input with no part in front of the sensor.', 'Check the IO-Link port diagnostics of the photo-eye.', 'Clean or realign the photo-eye and its reflector, or replace it.'],
        remedy: 'Repair the photo-eye, then reset the alarm.',
        evidence: 'Inferred',
        source: `${R('10', 76)} (outputs not firing, sequence stuck)`,
    },
    {
        id: 'remote-io-lost',
        name: 'Remote I/O link lost',
        symptoms: 'The conveyor stops as if the guard were open, and the network light of the remote I/O is off.',
        causePartIds: ['remote-io', 'net-switch'],
        diagnosis: ['Check the network status in the online diagnostics.', 'Check the link lights on the switch port and the remote I/O station.', 'Check the cable and connectors, then the station power.'],
        remedy: 'Restore the network link; the remote inputs return and the conveyor can be started again.',
        evidence: 'Inferred',
        source: `${R('3.6.4', 34)} (diagnostics: network status)`,
    },
];

function controls(s: PlcCellState): ControlView[] {
    const needPower = s.power ? null : 'Switch the cabinet power on.';
    return [
        { id: 'power', label: 'Cabinet power', kind: 'toggle', group: 'Cabinet', value: s.power, disabledReason: null },
        { id: 'cpu-mode', label: 'CPU mode', kind: 'choice', group: 'Cabinet', value: s.plc.status === 'running' ? 'run' : 'stop', options: [{ id: 'run', label: 'RUN' }, { id: 'stop', label: 'STOP' }], disabledReason: needPower },
        { id: 'force-motor', label: 'Force table: ConveyorMotor', kind: 'choice', group: 'Cabinet', value: s.forceMotor === null ? 'none' : s.forceMotor ? 'on' : 'off', options: [{ id: 'none', label: 'No force' }, { id: 'on', label: 'Force ON' }, { id: 'off', label: 'Force OFF' }], disabledReason: needPower },
        { id: 'start', label: 'Start', kind: 'button', group: 'HMI', disabledReason: needPower },
        { id: 'stop', label: 'Stop', kind: 'button', group: 'HMI', disabledReason: needPower },
        { id: 'reset', label: 'Reset alarm', kind: 'button', group: 'HMI', disabledReason: needPower },
        { id: 'guard', label: 'Guard open', kind: 'toggle', group: 'Conveyor', value: s.guardOpen, disabledReason: null },
        { id: 'feed', label: 'Feed parts', kind: 'toggle', group: 'Conveyor', value: s.feed, disabledReason: null },
        { id: 'downstream', label: 'Next station blocked', kind: 'toggle', group: 'Conveyor', value: s.downstreamBlocked, disabledReason: null },
        { id: 'remove-part', label: 'Remove front part', kind: 'button', group: 'Conveyor', disabledReason: s.parts.length ? null : 'No part on the belt.' },
        { id: 'belt-speed', label: 'Belt speed', kind: 'slider', group: 'Conveyor', value: s.beltSpeed, min: 0.1, max: 0.6, step: 0.05, unit: 'm/s', disabledReason: null, practice: true },
        { id: 'estop', label: 'Emergency stop', kind: 'button', group: 'Safety', danger: true, disabledReason: s.estop ? 'Already pressed.' : null },
        { id: 'estop-release', label: 'Release emergency stop', kind: 'button', group: 'Safety', disabledReason: s.estop ? null : 'Not pressed.' },
        { id: 'safety-reset', label: 'Safety reset', kind: 'button', group: 'Safety', disabledReason: s.estop ? 'Release the emergency stop first.' : s.safetyOk ? 'Safety circuit is OK.' : null },
    ];
}

const yn = (v: unknown) => (v ? '1' : '0');

function readouts(s: PlcCellState): Readout[] {
    const io = getIoSnapshot(s.plc, VARS);
    const ins = io.filter((p) => p.kind === 'input').map((p) => `${p.name} ${yn(p.value)}`).join(', ');
    const outs = io.filter((p) => p.kind === 'output').map((p) => `${p.name} ${yn(p.value)}`).join(', ');
    const timer = s.plc.blocks.JamTimer;
    return [
        { label: 'CPU', value: !s.power ? 'Off' : `${s.plc.status === 'running' ? 'RUN' : s.plc.status === 'fault' ? 'FAULT' : 'STOP'}${s.forceMotor !== null ? ', MAINT (force active)' : ''}`, tone: !s.power ? undefined : s.plc.status === 'running' ? (s.forceMotor !== null ? 'warn' : 'good') : 'warn' },
        { label: 'Scans', value: `${s.plc.scan} (every ${SCAN_TIME_MS} ms)`, practice: true },
        { label: 'Inputs (input image)', value: ins },
        { label: 'Outputs (output image)', value: outs, tone: s.plc.outputs.JamAlarm ? 'bad' : undefined },
        { label: 'Run command (internal)', value: s.plc.memory.RunCommand ? 'Latched' : 'Off' },
        { label: 'Jam timer', value: timer ? `${(timer.et / 1000).toFixed(1)} of 3.0 s${timer.q ? ', done' : ''}` : 'None', tone: timer?.q ? 'bad' : undefined },
        { label: 'Conveyor motor', value: motorRunning(s) ? `Running, ${s.beltSpeed.toFixed(2)} m/s` : 'Stopped', tone: motorRunning(s) ? 'good' : undefined, practice: true },
        { label: 'Safety circuit', value: s.estop ? 'Emergency stop pressed' : s.safetyOk ? 'OK, contactor closed' : 'Open: safety reset needed', tone: s.safetyOk ? 'good' : 'bad' },
        { label: 'Remote I/O link', value: remoteOk(s) ? 'OK' : 'Lost: remote inputs read FALSE', tone: remoteOk(s) ? 'good' : 'bad' },
        { label: 'Parts delivered (PAC count)', value: `${s.delivered}`, practice: true },
    ];
}

function channels(s: PlcCellState): Record<string, number> {
    const on = s.power ? 1 : 0;
    const f = fieldInputs(s);
    const out: Record<string, number> = {
        cpuRun: on && s.plc.status === 'running' ? 1 : 0,
        cpuStop: on && s.plc.status !== 'running' ? 1 : 0,
        cpuMaint: on && s.forceMotor !== null ? 1 : 0,
        inStart: on && s.plc.inputs.StartButton ? 1 : 0,
        inStop: on && s.plc.inputs.StopButton ? 1 : 0,
        inReset: on && s.plc.inputs.ResetButton ? 1 : 0,
        inGuard: on && f.GuardClosed ? 1 : 0,
        inPart: on && f.PartAtExit ? 1 : 0,
        outMotor: on && motorOutput(s) ? 1 : 0,
        outJam: on && s.plc.outputs.JamAlarm ? 1 : 0,
        pacActive: on ? 0.6 : 0,
        safetyOk: on && s.safetyOk ? 1 : 0,
        contactor: s.safetyOk ? 1 : 0,
        netActivity: on && s.plc.status === 'running' && s.plc.scan % 2 === 0 ? 1 : 0,
        netRemote: on && remoteOk(s) && s.plc.scan % 3 !== 0 ? 1 : 0,
        remoteLink: on && remoteOk(s) ? 1 : 0,
        hmiState: !on ? 0 : s.plc.outputs.JamAlarm ? 2 : 1,
        estopPressed: s.estop ? -1 : 0,
        motorRunning: motorRunning(s) ? 0.7 : 0,
        guardOpen: s.guardOpen ? 1 : 0,
        rollerAngle: s.beltOffset / 0.05,
    };
    for (let k = 0; k < PLC_PRACTICE.markCount; k++) {
        const spacing = BELT_LEN / PLC_PRACTICE.markCount;
        out[`mark${k}`] = PLC_PRACTICE.beltStart + ((((s.beltOffset + k * spacing) % BELT_LEN) + BELT_LEN) % BELT_LEN);
    }
    for (let k = 0; k < PLC_PRACTICE.maxParts; k++) {
        out[`part${k}`] = k < s.parts.length ? 1 : 0;
        out[`partX${k}`] = s.parts[k] ?? 0;
    }
    return out;
}

function partStatus(s: PlcCellState): Record<string, string> {
    const f = fieldInputs(s);
    return {
        'plc-cpu': !s.power ? 'Off.' : `${s.plc.status.toUpperCase()}, scan ${s.plc.scan}.${s.forceMotor !== null ? ' A force is active (MAINT).' : ''}`,
        'di-module': `StartButton ${yn(s.plc.inputs.StartButton)}, StopButton ${yn(s.plc.inputs.StopButton)}, ResetButton ${yn(s.plc.inputs.ResetButton)}.`,
        'do-module': `ConveyorMotor ${yn(motorOutput(s))}${s.forceMotor !== null ? ' (forced)' : ''}, JamAlarm ${yn(s.plc.outputs.JamAlarm)}.`,
        'remote-io': remoteOk(s) ? `GuardClosed ${yn(f.GuardClosed)}, PartAtExit ${yn(f.PartAtExit)}; link OK.` : 'Link lost: inputs read FALSE.',
        'io-link-master': s.fault === 'sensor-stuck' ? 'Port 1: photo-eye reports switched on continuously.' : `Port 1: photo-eye ${f.PartAtExit ? 'sees a part' : 'clear'}.`,
        'safety-plc': s.safetyOk ? 'Safety circuit OK.' : 'Safety circuit open: contactor off, Stop input held.',
        'hmi-panel': s.plc.outputs.JamAlarm ? 'Alarm: conveyor jam.' : 'No alarm.',
        pac: `Counted ${s.delivered} parts.`,
        'net-switch': remoteOk(s) ? 'All ports linked.' : 'Port to the remote I/O: no link.',
        estop: s.estop ? 'Pressed.' : 'Released.',
    };
}

/** Parts delivered in one simulated minute at a belt speed, with the feed on. */
export function measureThroughput(speed: number): number {
    let s = PLC_SIM.initial();
    for (const [id, v] of [['power', true], ['cpu-mode', 'run'], ['belt-speed', speed], ['feed', true], ['start']] as [string, boolean | number | string | undefined][]) s = PLC_SIM.act(s, id, v);
    for (let t = 0; t < 60000; t += SIM_TICK_MS) s = PLC_SIM.step(s, SIM_TICK_MS);
    return s.delivered;
}

export const PLC_SIM: ProductSimulation<PlcCellState> = {
    id: 'plc-cell',
    title: 'PLC cell simulation (Control Logic Lab conveyor program)',
    disclaimer: `The controller runs the Control Logic Lab project "${CELL_PROJECT.title}" with the Control Logic Lab compiler and scan engine; the cell supplies its inputs and moves the conveyor from its outputs. The station, belt speed and part flow are Practice simulation values. The safety circuit is a simplified teaching model, not a safety design.`,
    initial: () => ({
        t: 0,
        power: false,
        plc: createPlc(VARS),
        pendingMs: 0,
        startMs: 0,
        stopMs: 0,
        resetMs: 0,
        guardOpen: false,
        downstreamBlocked: false,
        feed: true,
        feedMs: PLC_PRACTICE.feedIntervalMs,
        beltSpeed: PLC_PRACTICE.beltSpeed,
        beltOffset: 0,
        parts: [],
        delivered: 0,
        estop: false,
        safetyOk: true,
        forceMotor: null,
        fault: null,
        events: [],
    }),
    step: plcStep,
    act: plcAct,
    controls,
    readouts,
    channels,
    events: (s) => s.events,
    partStatus,
    faults: FAULTS,
    injectFault: (s, id) => {
        const f = (FAULTS.find((x) => x.id === id)?.id ?? null) as PlcFault | null;
        if (f === 'output-forced') return ev({ ...s, fault: f, forceMotor: true }, 'A fault was introduced.', 'warn');
        return ev({ ...s, fault: f, forceMotor: s.fault === 'output-forced' ? null : s.forceMotor }, f ? 'A fault was introduced.' : 'Fault repaired.', f ? 'warn' : 'good');
    },
    activeFault: (s) => (s.fault === 'output-forced' && s.forceMotor === null ? null : s.fault),
    optimise: [
        {
            id: 'belt-speed',
            title: 'Belt speed and throughput',
            question: 'How many parts per minute does the conveyor deliver at each belt speed, with the same feed?',
            controlId: 'belt-speed',
            unit: 'm/s',
            values: [0.2, 0.35, 0.5],
            run: (v) => [{ label: 'Parts delivered in 60 s', value: `${measureThroughput(v)}` }],
        },
    ],
    relationships: [
        'Each scan the CPU reads the inputs (HMI buttons, guard switch and photo-eye through the remote I/O), runs the ladder program, then writes the outputs.',
        'Start latches the run command; the motor output needs the run command and the guard closed.',
        'A part held at the exit photo-eye for 3 s runs the jam timer out: the program sets the jam alarm and clears the run command.',
        'The conveyor motor runs only while its output is on and the safety contactor is closed.',
        'The emergency stop goes to the safety PLC, which opens the contactor and holds Stop, independent of the standard program.',
        'A forced output ignores the program until the force is removed; the MAINT light shows it.',
        'If the remote I/O link is lost, its inputs read FALSE, which the program treats as the guard open.',
    ],
};
