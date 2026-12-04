/**
 * Task 3 Product Teardowns: Safety Scanner system, 3D model and operating simulation.
 *
 * The product is the safety laser scanner with the safety PLC and safety relay it works with
 * (the M7 hierarchy). The scanner internals follow its documented working principle: a rotating
 * mirror sweeps infrared laser pulses across a plane and a dual-channel evaluation measures the
 * time of flight. Its outputs are two OSSDs (output signal switching devices) read by the safety
 * PLC, which drives the safety relay that switches the practice machine.
 *
 * Fields are built with the Safety Procedures Lab geometry (sectorPolygon, circleIntersectsPolygon)
 * and range limits. Detection is geometric: a round test object intersecting the field polygon.
 * The minimum distance check uses the general form S = K × T + C with K = 1600 mm/s and
 * C = 1200 mm, as a simplified illustration of the ISO 13855 approach, not a calculation for any
 * installation. Response time, stop times and field sizes are Practice simulation values.
 * This is an educational demonstration of protective-field behaviour, not a safety validation tool.
 */

import type { Overlay, SceneModel, ScenePart, Vec3 } from '../../module/scene';
import { SIM_TICK_MS, clamp, pushEvent, type ControlView, type FaultScenario, type ProductSimulation, type Readout, type SimEvent } from '../../module/simulation';
import { circleIntersectsPolygon, sectorPolygon, type Point } from '../../../safety-procedures/engine/geometry';
import { OBJECT_RADIUS, RANGE_LIMITS, SCAN_HALF_ANGLE } from '../../../safety-procedures/engine/devices';
import { MATERIALS, R, nodeOf } from './shared';

const P = 'product-safety-scanner';
const N = {
    root: nodeOf(P, 'M7'),
    scanner: nodeOf(P, 'safety-laser-scanner'),
    plc: nodeOf(P, 'safety-plc'),
    relay: nodeOf(P, 'safety-relay'),
};

export const SCANNER_PRACTICE = {
    responseMs: 100,
    discrepancyMs: 100,
    /** Machine stop time after the relay opens, by machine speed. */
    stopMs: { fast: 400, slow: 200 },
    machineSpeed: { fast: 3, slow: 1.2 },
    walkSpeed: 1.6,
    /** Field sets selected by the machine speed (field switching). */
    fieldSets: { fast: { protective: 2.2, warning: 3.4 }, slow: { protective: 1.8, warning: 2.8 } },
    misconfiguredProtective: 1.0,
    scanHeight: 0.2,
    hazardX: -0.35,
    K: 1600,
    C: 1200,
};

/* ---------------- 3D model ---------------- */

/** Scene position of a floor point: scene X = floor X, scene Z = -floor Y. */
const toScene = (p: Point, h = 0): Vec3 => [p.x, h, -p.y];
const SCALE_NOTE = 'drawn at about three times real size so its internals can be seen';

const scannerParts: ScenePart[] = [
    { id: 'scanner', parentId: 'cell', label: 'Safety laser scanner', nodeId: N.scanner, behaviour: 'sensor', role: `Watches the protective and warning fields in front of the machine (${SCALE_NOTE}).`, position: [0, 0, 0], labelled: true },
    { id: 'scanner-stand', parentId: 'scanner', label: 'Mounting bracket', nodeId: null, behaviour: 'equipment', role: 'Practice bracket.', shape: { kind: 'box', size: [0.2, 0.1, 0.3] }, material: 'din-rail', position: [-0.1, 0.05, 0] },
    { id: 'scanner-body', parentId: 'scanner', label: 'Scanner housing', nodeId: N.scanner, behaviour: 'structure', role: 'Holds the electronics; drawn see-through.', shape: { kind: 'box', size: [0.34, 0.24, 0.34] }, material: 'cover-see-through', position: [0, 0.22, 0], explode: [0, -0.15, 0] },
    { id: 'optics-cover', parentId: 'scanner', label: 'Optics cover (front window)', nodeId: N.scanner, behaviour: 'sensor', role: 'Window the laser passes through; the scanner monitors it for contamination.', shape: { kind: 'tube', outer: 0.16, inner: 0.15, length: 0.16 }, materialBy: { channel: 'windowState', materials: ['encoder-glass', 'carton'] }, position: [0, 0.42, 0], explode: [0, 0.3, 0], labelled: true },
    { id: 'mirror-rotor', parentId: 'scanner', label: 'Rotating mirror', nodeId: N.scanner, behaviour: 'rotating', role: 'Turns continuously and sweeps the laser pulses across the scan plane.', position: [0, 0.42, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'mirrorAngle' }], explode: [0, 0.18, 0] },
    { id: 'mirror', parentId: 'mirror-rotor', label: 'Rotating mirror', nodeId: N.scanner, behaviour: 'rotating', role: 'Deflects the pulses outwards.', shape: { kind: 'box', size: [0.13, 0.005, 0.09] }, material: 'aluminium', rotation: [0, 0, 45] },
    { id: 'mirror-motor', parentId: 'scanner', label: 'Mirror motor', nodeId: N.scanner, behaviour: 'actuator', role: 'Spins the mirror at constant speed.', shape: { kind: 'cylinder', radius: 0.04, length: 0.06 }, material: 'dark', position: [0, 0.33, 0], glow: { channel: 'powerOn', material: 'energised' }, explode: [0, 0.08, 0] },
    { id: 'laser-emitter', parentId: 'scanner', label: 'Laser emitter', nodeId: N.scanner, behaviour: 'actuator', role: 'Sends short infrared pulses up onto the mirror.', shape: { kind: 'cylinder', radius: 0.018, length: 0.05 }, material: 'dark', position: [0.06, 0.3, 0], glow: { channel: 'powerOn', material: 'led-bad' }, explode: [0.12, 0, 0] },
    { id: 'receiver', parentId: 'scanner', label: 'Receiver (photodiode)', nodeId: N.scanner, behaviour: 'sensor', role: 'Detects the reflected pulse; the delay gives the distance (time of flight).', shape: { kind: 'cylinder', radius: 0.022, length: 0.03 }, material: 'encoder-glass', position: [-0.06, 0.3, 0], glow: { channel: 'echo', material: 'led-warn' }, explode: [-0.12, 0, 0] },
    { id: 'eval-a', parentId: 'scanner', label: 'Evaluation channel A', nodeId: N.scanner, behaviour: 'controller', role: 'One of two independent processors that compare each distance with the field contours.', shape: { kind: 'box', size: [0.26, 0.01, 0.12] }, material: 'pcb', position: [0, 0.2, -0.07], glow: { channel: 'powerOn', material: 'led-good' }, explode: [0, -0.05, -0.2] },
    { id: 'eval-b', parentId: 'scanner', label: 'Evaluation channel B', nodeId: N.scanner, behaviour: 'controller', role: 'The second processor; the two channels cross-check each other.', shape: { kind: 'box', size: [0.26, 0.01, 0.12] }, material: 'pcb', position: [0, 0.2, 0.07], glow: { channel: 'powerOn', material: 'led-good' }, explode: [0, -0.05, 0.2] },
    { id: 'ossd-driver', parentId: 'scanner', label: 'OSSD output stage', nodeId: N.scanner, behaviour: 'controller', role: 'Drives the two safety outputs OSSD1 and OSSD2; both switch off when the protective field is occupied.', shape: { kind: 'box', size: [0.08, 0.04, 0.12] }, material: 'module', position: [-0.1, 0.13, 0], explode: [-0.15, -0.1, 0] },
    { id: 'status-ossd', parentId: 'scanner', label: 'OSSD status light', nodeId: N.scanner, behaviour: 'indicator', role: 'Green when the outputs are on, red when off.', shape: { kind: 'box', size: [0.01, 0.03, 0.05] }, materialBy: { channel: 'ossdLight', materials: ['led-off', 'led-bad', 'led-good'] }, position: [0.171, 0.25, -0.08] },
    { id: 'status-warning', parentId: 'scanner', label: 'Warning field light', nodeId: N.scanner, behaviour: 'indicator', role: 'Yellow while the warning field is occupied.', shape: { kind: 'box', size: [0.01, 0.03, 0.05] }, materialBy: { channel: 'warningLight', materials: ['led-off', 'led-warn'] }, position: [0.171, 0.25, 0] },
    { id: 'status-restart', parentId: 'scanner', label: 'Reset required light', nodeId: N.scanner, behaviour: 'indicator', role: 'Lit while the restart interlock waits for a reset.', shape: { kind: 'box', size: [0.01, 0.03, 0.05] }, materialBy: { channel: 'restartLight', materials: ['led-off', 'led-warn'] }, position: [0.171, 0.25, 0.08] },
    { id: 'system-plug', parentId: 'scanner', label: 'System plug', nodeId: N.scanner, behaviour: 'structure', role: 'Connector for power, the OSSDs and the field-switching inputs; also stores the configuration.', shape: { kind: 'box', size: [0.08, 0.08, 0.16] }, material: 'connector', position: [-0.2, 0.18, 0], explode: [-0.2, 0, 0] },
];

export const SCANNER_MODEL: SceneModel = {
    materials: MATERIALS,
    viewDistance: 5,
    target: [0.2, 0.3, 0],
    provenance: `Platform-built 3D geometry: the scanner is ${SCALE_NOTE}, with its mirror, laser, receiver, two evaluation channels and outputs as separate parts; the safety PLC and safety relay are drawn with their signals. The machine, test object and cell are practice equipment. Not a manufacturer CAD model.`,
    omissions: [
        'The optics are simplified: lenses, the heater and the window monitoring beams are not drawn.',
        'Wiring between the scanner, safety PLC and relay is shown by the status lights only.',
        'The scan is a single plane; real scanners also need the mounting height and a stop test planned by qualified staff.',
    ],
    parts: [
        { id: 'cell', parentId: null, label: 'Safety scanner system', nodeId: N.root, behaviour: 'structure', role: 'Scanner, safety PLC and safety relay guarding a practice machine.' },
        ...scannerParts,
        { id: 'safety-plc', parentId: 'cell', label: 'Safety PLC', nodeId: N.plc, behaviour: 'controller', role: 'Reads both OSSDs, checks they agree, selects the field set from the machine speed and drives the safety relay.', shape: { kind: 'box', size: [0.25, 0.35, 0.12] }, material: 'module', position: [-1.6, 1.0, 1.3], explode: [0, 0.3, 0.3], labelled: true },
        { id: 'plc-in1', parentId: 'safety-plc', label: 'Input OSSD1', nodeId: N.plc, behaviour: 'indicator', role: 'Lit while OSSD1 is on.', shape: { kind: 'box', size: [0.04, 0.03, 0.01] }, materialBy: { channel: 'ossd1', materials: ['led-off', 'led-good'] }, position: [-0.07, 0.12, 0.061] },
        { id: 'plc-in2', parentId: 'safety-plc', label: 'Input OSSD2', nodeId: N.plc, behaviour: 'indicator', role: 'Lit while OSSD2 is on.', shape: { kind: 'box', size: [0.04, 0.03, 0.01] }, materialBy: { channel: 'ossd2', materials: ['led-off', 'led-good'] }, position: [0, 0.12, 0.061] },
        { id: 'plc-out', parentId: 'safety-plc', label: 'Relay output', nodeId: N.plc, behaviour: 'indicator', role: 'Lit while the PLC allows the relay to close.', shape: { kind: 'box', size: [0.04, 0.03, 0.01] }, materialBy: { channel: 'relayCmd', materials: ['led-off', 'led-good'] }, position: [0.07, 0.12, 0.061] },
        { id: 'plc-fault', parentId: 'safety-plc', label: 'Fault light', nodeId: N.plc, behaviour: 'indicator', role: 'Red when the PLC has locked out.', shape: { kind: 'box', size: [0.04, 0.03, 0.01] }, materialBy: { channel: 'lockout', materials: ['led-off', 'led-bad'] }, position: [0.07, 0.05, 0.061] },
        { id: 'safety-relay', parentId: 'cell', label: 'Safety relay', nodeId: N.relay, behaviour: 'controller', role: 'Two force-guided contacts in series switch the machine power.', shape: { kind: 'box', size: [0.12, 0.3, 0.12] }, material: 'cover-see-through', position: [-1.25, 0.95, 1.3], explode: [0.2, 0.3, 0.3], labelled: true },
        { id: 'relay-k1', parentId: 'safety-relay', label: 'Contact K1', nodeId: N.relay, behaviour: 'translating', role: 'Closes while the relay is energised.', shape: { kind: 'box', size: [0.08, 0.015, 0.06] }, materialBy: { channel: 'k1', materials: ['led-bad', 'copper'] }, position: [0, 0.05, 0], motions: [{ kind: 'translate', axis: 'y', channel: 'k1', scale: 0.03 }] },
        { id: 'relay-k2', parentId: 'safety-relay', label: 'Contact K2', nodeId: N.relay, behaviour: 'translating', role: 'Second contact, so one welded contact cannot keep the machine running.', shape: { kind: 'box', size: [0.08, 0.015, 0.06] }, materialBy: { channel: 'k2', materials: ['led-bad', 'copper'] }, position: [0, -0.06, 0], motions: [{ kind: 'translate', axis: 'y', channel: 'k2', scale: 0.03 }] },
        { id: 'cabinet-panel', parentId: 'cell', label: 'Control panel (practice)', nodeId: null, behaviour: 'equipment', role: 'Practice panel carrying the safety PLC and relay.', shape: { kind: 'box', size: [0.8, 0.8, 0.04] }, material: 'cabinet-paint', position: [-1.45, 1.0, 1.22] },
        // Practice machine behind the scanner.
        { id: 'machine-base', parentId: 'cell', label: 'Practice machine', nodeId: null, behaviour: 'equipment', role: 'Hazardous machine guarded by the scanner.', shape: { kind: 'cylinder', radius: 0.45, length: 0.5 }, material: 'robot-paint', position: [-1.0, 0.25, 0] },
        { id: 'machine-rotor', parentId: 'machine-base', label: 'Machine moving arm', nodeId: null, behaviour: 'rotating', role: 'Turns while the relay is closed; slows to a stop when it opens.', position: [0, 0.3, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'machineAngle' }] },
        { id: 'machine-arm', parentId: 'machine-rotor', label: 'Machine moving arm', nodeId: null, behaviour: 'rotating', role: 'The hazard.', shape: { kind: 'box', size: [0.85, 0.08, 0.12] }, material: 'safety-yellow', position: [0.2, 0, 0] },
        { id: 'test-object', parentId: 'cell', label: 'Test object (person seen from above)', nodeId: null, behaviour: 'equipment', role: 'Moved by the learner into the fields.', motions: [{ kind: 'translate', axis: 'x', channel: 'objX' }, { kind: 'translate', axis: 'z', channel: 'objZ' }], visibleWhen: 'objectOn' },
        { id: 'test-object-body', parentId: 'test-object', label: 'Test object', nodeId: null, behaviour: 'equipment', role: 'Round test object.', shape: { kind: 'cylinder', radius: OBJECT_RADIUS, length: 1.4 }, material: 'person', position: [0, 0.7, 0] },
    ],
};

/* ---------------- Simulation ---------------- */

export type ScannerFault = 'window-dirty' | 'ossd-stuck' | 'field-misconfigured';
type Speed = 'fast' | 'slow';

export interface ScannerState {
    t: number;
    power: boolean;
    machineRun: boolean;
    machineMode: Speed;
    /** Machine speed in rad/s. */
    machineSpeed: number;
    machineAngle: number;
    objectOn: boolean;
    objDistance: number;
    objAngleDeg: number;
    walking: boolean;
    autoRestart: boolean;
    /** Protective-field request time, for the response time. */
    requestMs: number;
    ossd1: boolean;
    ossd2: boolean;
    restartRequired: boolean;
    discrepancyMs: number;
    lockout: string | null;
    fault: ScannerFault | null;
    /** Distance from the object to the hazard when the machine stood still after the last stop. */
    lastStopMargin: number | null;
    stopPending: boolean;
    events: SimEvent[];
}

const ev = (s: ScannerState, text: string, tone?: SimEvent['tone']): ScannerState => ({ ...s, events: pushEvent(s.events, s.t, text, tone) });
const APEX: Point = { x: 0, y: 0 };

/** Protective and warning ranges of the active field set. */
export function activeFields(s: ScannerState): { protective: number; warning: number } {
    const set = SCANNER_PRACTICE.fieldSets[s.machineMode];
    const protective = s.fault === 'field-misconfigured' && s.machineMode === 'fast' ? SCANNER_PRACTICE.misconfiguredProtective : set.protective;
    return { protective: clamp(protective, RANGE_LIMITS.protective.min, RANGE_LIMITS.protective.max), warning: clamp(set.warning, RANGE_LIMITS.warning.min, RANGE_LIMITS.warning.max) };
}

const polygons = (s: ScannerState) => {
    const f = activeFields(s);
    return { protective: sectorPolygon(APEX, 0, SCAN_HALF_ANGLE, f.protective), warning: sectorPolygon(APEX, 0, SCAN_HALF_ANGLE, f.warning) };
};
const objectPoint = (s: ScannerState): Point => ({ x: s.objDistance * Math.cos((s.objAngleDeg * Math.PI) / 180), y: s.objDistance * Math.sin((s.objAngleDeg * Math.PI) / 180) });

export function zoneOf(s: ScannerState): 'clear' | 'warning' | 'protective' {
    if (!s.objectOn) return 'clear';
    const p = polygons(s);
    const o = objectPoint(s);
    if (circleIntersectsPolygon(o, OBJECT_RADIUS, p.protective)) return 'protective';
    if (circleIntersectsPolygon(o, OBJECT_RADIUS, p.warning)) return 'warning';
    return 'clear';
}

/** Minimum distance S = K × T + C in millimetres (simplified illustration). T = scanner response + machine stop time. */
export function minimumDistanceMm(mode: Speed): number {
    const T = (SCANNER_PRACTICE.responseMs + SCANNER_PRACTICE.stopMs[mode]) / 1000;
    return SCANNER_PRACTICE.K * T + SCANNER_PRACTICE.C;
}

const relayClosed = (s: ScannerState) => s.power && s.ossd1 && s.ossd2 && !s.lockout;

function scannerStep(s0: ScannerState, dt: number): ScannerState {
    let s: ScannerState = { ...s0, t: s0.t + dt };
    if (s.walking && s.objectOn) {
        const d = Math.max(0.3, s.objDistance - SCANNER_PRACTICE.walkSpeed * (dt / 1000));
        s = { ...s, objDistance: d, walking: d > 0.3 };
    }
    if (s.power) {
        const request = zoneOf(s) === 'protective' || s.fault === 'window-dirty';
        if (request) {
            s = { ...s, requestMs: s.requestMs + dt };
            if (s.requestMs >= SCANNER_PRACTICE.responseMs && (s.ossd1 || s.ossd2)) {
                const stuck = s.fault === 'ossd-stuck';
                s = ev({ ...s, ossd1: false, ossd2: stuck ? s.ossd2 : false, restartRequired: !s.autoRestart, stopPending: true }, s.fault === 'window-dirty' ? 'Contamination of the optics cover: the scanner switched its OSSDs off.' : 'Protective field occupied: OSSDs switched off.', 'bad');
            }
        } else {
            s = { ...s, requestMs: 0 };
            if (!s.restartRequired && !s.lockout && !(s.ossd1 && s.ossd2)) s = ev({ ...s, ossd1: true, ossd2: true }, s.autoRestart ? 'Field clear: OSSDs on (automatic restart).' : 'OSSDs on.', 'good');
        }
        // Safety PLC: the two outputs must agree.
        if (s.ossd1 !== s.ossd2) {
            s = { ...s, discrepancyMs: s.discrepancyMs + dt };
            if (s.discrepancyMs >= SCANNER_PRACTICE.discrepancyMs && !s.lockout) s = ev({ ...s, lockout: 'OSSD discrepancy: the two outputs disagree' }, 'Safety PLC lockout: OSSD1 and OSSD2 disagree. The relay stays open.', 'bad');
        } else s = { ...s, discrepancyMs: 0 };
    }
    // Machine: runs while the relay is closed; otherwise decelerates over its stop time.
    const full = SCANNER_PRACTICE.machineSpeed[s.machineMode];
    const decel = full / (SCANNER_PRACTICE.stopMs[s.machineMode] / 1000);
    const target = s.machineRun && relayClosed(s) ? full : 0;
    const speed = target > s.machineSpeed ? Math.min(target, s.machineSpeed + decel * (dt / 1000)) : Math.max(target, s.machineSpeed - decel * (dt / 1000));
    s = { ...s, machineSpeed: speed, machineAngle: s.machineAngle + speed * (dt / 1000) };
    if (s.stopPending && speed === 0) {
        const margin = s.objectOn ? objectPoint(s).x - OBJECT_RADIUS - SCANNER_PRACTICE.hazardX : null;
        s = { ...s, stopPending: false, lastStopMargin: margin };
        if (margin !== null) s = ev(s, margin > 0 ? `Machine stood still with the object ${margin.toFixed(2)} m from the hazard.` : 'The object reached the hazard before the machine stood still.', margin > 0.2 ? 'good' : 'bad');
    }
    return s;
}

function scannerAct(s: ScannerState, id: string, value?: boolean | number | string): ScannerState {
    switch (id) {
        case 'power': {
            const on = value === undefined ? !s.power : !!value;
            if (on === s.power) return s;
            return on ? ev({ ...s, power: true, restartRequired: !s.autoRestart }, s.autoRestart ? 'Power on: self-test passed.' : 'Power on: self-test passed. Reset to switch the OSSDs on.') : ev({ ...s, power: false, ossd1: false, ossd2: false }, 'Power off: OSSDs off.', 'warn');
        }
        case 'machine-run':
            return ev({ ...s, machineRun: value === undefined ? !s.machineRun : !!value }, value ? 'Machine start requested.' : 'Machine stop requested.');
        case 'machine-mode': {
            const m: Speed = value === 'slow' ? 'slow' : 'fast';
            return m === s.machineMode ? s : ev({ ...s, machineMode: m }, `Machine speed ${m}: the safety PLC switches to the ${m === 'fast' ? 'larger' : 'smaller'} field set.`);
        }
        case 'machine-mode-index':
            return scannerAct(s, 'machine-mode', Number(value) ? 'slow' : 'fast');
        case 'auto-restart':
            return { ...s, autoRestart: value === undefined ? !s.autoRestart : !!value };
        case 'reset':
            if (s.lockout) return ev({ ...s, lockout: null, discrepancyMs: 0, restartRequired: true }, 'Lockout reset. Reset again to switch the OSSDs on.');
            if (!s.restartRequired) return s;
            if (zoneOf(s) === 'protective' || s.fault === 'window-dirty') return ev(s, 'Reset refused: the protective field is still occupied.', 'warn');
            return ev({ ...s, restartRequired: false }, 'Reset: restart interlock released.');
        case 'object':
            return ev({ ...s, objectOn: value === undefined ? !s.objectOn : !!value, walking: false }, value ? 'Test object placed.' : 'Test object removed.');
        case 'distance':
            return { ...s, objDistance: clamp(Number(value) || 3, 0.3, 4), walking: false };
        case 'angle':
            return { ...s, objAngleDeg: clamp(Number(value) || 0, -80, 80) };
        case 'walk':
            return s.objectOn ? ev({ ...s, objDistance: 3.6, walking: true }, `The person walks towards the machine at ${SCANNER_PRACTICE.walkSpeed} m/s.`) : s;
        default:
            return s;
    }
}

const FAULTS: FaultScenario[] = [
    {
        id: 'window-dirty',
        name: 'Optics cover contaminated',
        symptoms: 'The machine stops and will not restart, although nothing is in the protective field.',
        causePartIds: ['optics-cover'],
        diagnosis: ['Read the scanner status: contamination, not a field violation.', 'Inspect the optics cover for dust or scratches.', 'Clean it with the cleaner the manufacturer specifies.', 'Test the protective field with a test object afterwards.'],
        remedy: 'Clean the optics cover, reset and test the field.',
        evidence: 'Generic',
    },
    {
        id: 'ossd-stuck',
        name: 'OSSD2 stuck on',
        symptoms: 'When the protective field is occupied the safety PLC locks out with an OSSD discrepancy.',
        causePartIds: ['ossd-driver', 'plc-in2'],
        diagnosis: ['Watch both OSSD inputs on the safety PLC while occupying the field.', 'OSSD1 goes off, OSSD2 stays on: suspect a short to 24 V or a failed output.', 'Check the OSSD2 wiring for cross-circuits, then the scanner outputs.'],
        remedy: 'Repair the OSSD2 wiring or replace the scanner, then reset the lockout.',
        evidence: 'Inferred',
        source: 'Parts Explorer: safety laser scanner dual-channel evaluation',
    },
    {
        id: 'field-misconfigured',
        name: 'Protective field too short',
        symptoms: 'In fast mode the person gets much closer to the hazard before the machine stands still.',
        causePartIds: ['scanner', 'system-plug'],
        diagnosis: ['Compare the protective field size with the minimum distance for the stop time.', 'Check the field set used in fast mode and the switching inputs.', 'Reconfigure and revalidate with a stop test by qualified staff.'],
        remedy: 'Restore the correct fast-mode field set and revalidate.',
        evidence: 'Verified',
        source: R('10', 77),
    },
];

function controls(s: ScannerState): ControlView[] {
    return [
        { id: 'power', label: 'Power', kind: 'toggle', group: 'Scanner', value: s.power, disabledReason: null },
        { id: 'auto-restart', label: 'Automatic restart', kind: 'toggle', group: 'Scanner', value: s.autoRestart, disabledReason: null },
        { id: 'reset', label: 'Reset', kind: 'button', group: 'Scanner', disabledReason: !s.power ? 'Switch the power on first.' : s.lockout || s.restartRequired ? null : 'Nothing to reset.' },
        { id: 'machine-run', label: 'Machine running', kind: 'toggle', group: 'Machine', value: s.machineRun, disabledReason: null },
        { id: 'machine-mode', label: 'Machine speed', kind: 'choice', group: 'Machine', value: s.machineMode, options: [{ id: 'fast', label: 'Fast' }, { id: 'slow', label: 'Slow' }], disabledReason: null },
        { id: 'object', label: 'Test object placed', kind: 'toggle', group: 'Test object', value: s.objectOn, disabledReason: null },
        { id: 'distance', label: 'Distance from the scanner', kind: 'slider', group: 'Test object', value: Math.round(s.objDistance * 10) / 10, min: 0.3, max: 4, step: 0.1, unit: 'm', disabledReason: s.objectOn ? null : 'Place the test object.', practice: true },
        { id: 'angle', label: 'Direction', kind: 'slider', group: 'Test object', value: s.objAngleDeg, min: -80, max: 80, step: 5, unit: '°', disabledReason: s.objectOn ? null : 'Place the test object.' },
        { id: 'walk', label: 'Walk towards the machine', kind: 'button', group: 'Test object', disabledReason: s.objectOn ? (s.walking ? 'Walking.' : null) : 'Place the test object.' },
    ];
}

function readouts(s: ScannerState): Readout[] {
    const zone = s.power ? zoneOf(s) : 'clear';
    const f = activeFields(s);
    const S = minimumDistanceMm(s.machineMode);
    // The field must reach the minimum distance measured from the hazard, which is behind the scanner.
    const short = f.protective < S / 1000 + SCANNER_PRACTICE.hazardX;
    return [
        { label: 'Scanner', value: !s.power ? 'Off' : s.fault === 'window-dirty' ? 'Contamination error' : zone === 'protective' ? 'Protective field occupied' : zone === 'warning' ? 'Warning field occupied' : 'Fields clear', tone: !s.power ? undefined : s.fault === 'window-dirty' || zone === 'protective' ? 'bad' : zone === 'warning' ? 'warn' : 'good' },
        { label: 'OSSD1 / OSSD2', value: `${s.ossd1 ? 'On' : 'Off'} / ${s.ossd2 ? 'On' : 'Off'}`, tone: s.ossd1 !== s.ossd2 ? 'bad' : s.ossd1 ? 'good' : 'warn' },
        { label: 'Restart interlock', value: s.restartRequired ? 'Waiting for reset' : s.autoRestart ? 'Automatic restart' : 'Released', tone: s.restartRequired ? 'warn' : undefined },
        { label: 'Safety PLC', value: s.lockout ?? (relayClosed(s) ? 'Relay closed' : 'Relay open'), tone: s.lockout ? 'bad' : relayClosed(s) ? 'good' : 'warn' },
        { label: 'Active field set', value: `${s.machineMode === 'fast' ? 'Fast' : 'Slow'}: protective ${f.protective.toFixed(1)} m, warning ${f.warning.toFixed(1)} m`, practice: true },
        { label: 'Minimum distance S = K × T + C', value: `${(S / 1000).toFixed(2)} m (T = ${SCANNER_PRACTICE.responseMs} + ${SCANNER_PRACTICE.stopMs[s.machineMode]} ms)`, tone: short ? 'bad' : undefined, practice: true },
        { label: 'Machine', value: s.machineSpeed > 0.01 ? `Moving, ${s.machineSpeed.toFixed(1)} rad/s` : 'Stopped', tone: s.machineSpeed > 0.01 ? 'warn' : undefined, practice: true },
        { label: 'Last stop: object to hazard', value: s.lastStopMargin === null ? 'No stop yet' : `${s.lastStopMargin.toFixed(2)} m`, tone: s.lastStopMargin !== null && s.lastStopMargin < 0.2 ? 'bad' : undefined, practice: true },
    ];
}

function channels(s: ScannerState): Record<string, number> {
    const zone = s.power ? zoneOf(s) : 'clear';
    const o = objectPoint(s);
    return {
        powerOn: s.power ? 1 : 0,
        mirrorAngle: s.power ? (s.t / 1000) * 2 * Math.PI * 1.5 : 0,
        echo: s.power ? 0.4 + 0.4 * Math.abs(Math.sin(s.t / 90)) : 0,
        windowState: s.fault === 'window-dirty' ? 1 : 0,
        ossdLight: !s.power ? 0 : s.ossd1 && s.ossd2 ? 2 : 1,
        warningLight: zone !== 'clear' ? 1 : 0,
        restartLight: s.restartRequired && s.power ? 1 : 0,
        ossd1: s.ossd1 ? 1 : 0,
        ossd2: s.ossd2 ? 1 : 0,
        relayCmd: relayClosed(s) ? 1 : 0,
        lockout: s.lockout ? 1 : 0,
        k1: relayClosed(s) ? 1 : 0,
        k2: relayClosed(s) ? 1 : 0,
        machineAngle: s.machineAngle,
        objectOn: s.objectOn ? 1 : 0,
        objX: o.x,
        objZ: -o.y,
    };
}

function overlays(s: ScannerState): Overlay[] {
    if (!s.power) return [];
    const p = polygons(s);
    const zone = zoneOf(s);
    const floor = (pts: Point[]): [number, number][] => pts.map((q) => [q.x, -q.y]);
    // The beam is drawn where the mirror points, while it is inside the scanned angle.
    const a = ((((s.t / 1000) * 2 * Math.PI * 1.5) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const beamAngle = a > Math.PI ? a - 2 * Math.PI : a;
    const f = activeFields(s);
    const beam: Overlay[] = Math.abs(beamAngle) <= SCAN_HALF_ANGLE ? [{ kind: 'lines', id: 'beam', segments: [[toScene(APEX, SCANNER_PRACTICE.scanHeight), toScene({ x: f.warning * Math.cos(beamAngle), y: f.warning * Math.sin(beamAngle) }, SCANNER_PRACTICE.scanHeight)]], tone: 'accent' }] : [];
    const S = minimumDistanceMm(s.machineMode) / 1000 + SCANNER_PRACTICE.hazardX;
    return [
        { kind: 'floor-polygon', id: 'warning-field', points: floor(p.warning), tone: 'warn', opacity: zone === 'warning' ? 0.3 : 0.15, height: 0.01 },
        { kind: 'floor-polygon', id: 'protective-field', points: floor(p.protective), tone: 'bad', opacity: zone === 'protective' ? 0.4 : 0.2, height: 0.015 },
        { kind: 'lines', id: 'minimum-distance', segments: [[toScene({ x: S, y: -1.2 }, 0.03), toScene({ x: S, y: 1.2 }, 0.03)]], tone: 'muted' },
        ...beam,
    ];
}

function partStatus(s: ScannerState): Record<string, string> {
    const zone = s.power ? zoneOf(s) : 'clear';
    return {
        'mirror-rotor': s.power ? 'Turning (slowed down in this view).' : 'Stopped.',
        receiver: s.power ? 'Receiving echoes; each delay is converted to a distance.' : 'Off.',
        'eval-a': s.power ? `Comparing distances with the fields: ${zone}.` : 'Off.',
        'eval-b': s.power ? `Cross-checking channel A: ${zone}.` : 'Off.',
        'ossd-driver': `OSSD1 ${s.ossd1 ? 'on' : 'off'}, OSSD2 ${s.ossd2 ? 'on' : 'off'}${s.fault === 'ossd-stuck' ? ' (OSSD2 cannot switch off)' : ''}.`,
        'optics-cover': s.fault === 'window-dirty' ? 'Contaminated: the scanner reports an error.' : 'Clean.',
        'safety-plc': s.lockout ?? `Field set ${s.machineMode}; relay ${relayClosed(s) ? 'closed' : 'open'}.`,
        'safety-relay': relayClosed(s) ? 'K1 and K2 closed: machine power on.' : 'K1 and K2 open: machine power off.',
        'system-plug': `Field set inputs: ${s.machineMode}.`,
    };
}

/** Distance between the walking person and the hazard when the machine stood still. */
export function measureStopMargin(mode: Speed, misconfigured: boolean): number {
    let s = SCANNER_SIM.initial();
    if (misconfigured) s = SCANNER_SIM.injectFault(s, 'field-misconfigured');
    for (const [id, v] of [['auto-restart', true], ['power', true], ['machine-mode', mode], ['machine-run', true], ['object', true], ['angle', 0]] as [string, boolean | string | number][]) s = SCANNER_SIM.act(s, id, v);
    s = SCANNER_SIM.act(s, 'distance', 4);
    for (let t = 0; t < 2000; t += SIM_TICK_MS) s = SCANNER_SIM.step(s, SIM_TICK_MS);
    s = SCANNER_SIM.act(s, 'walk');
    for (let t = 0; t < 10000 && s.lastStopMargin === null; t += SIM_TICK_MS) s = SCANNER_SIM.step(s, SIM_TICK_MS);
    return s.lastStopMargin ?? NaN;
}

export const SCANNER_SIM: ProductSimulation<ScannerState> = {
    id: 'safety-scanner',
    title: 'Safety scanner system simulation',
    disclaimer:
        'Educational demonstration of protective-field behaviour, not a safety validation tool. Detection is a geometric test of a round object against the field shapes; response time, stop times and field sizes are Practice simulation values, and the minimum-distance line is a simplified illustration. Real fields are sized from the risk assessment and the manufacturer documentation, and validated by qualified staff.',
    initial: () => ({
        t: 0,
        power: false,
        machineRun: false,
        machineMode: 'fast',
        machineSpeed: 0,
        machineAngle: 0,
        objectOn: false,
        objDistance: 3.6,
        objAngleDeg: 0,
        walking: false,
        autoRestart: false,
        requestMs: 0,
        ossd1: false,
        ossd2: false,
        restartRequired: true,
        discrepancyMs: 0,
        lockout: null,
        fault: null,
        lastStopMargin: null,
        stopPending: false,
        events: [],
    }),
    step: scannerStep,
    act: scannerAct,
    controls,
    readouts,
    channels,
    overlays,
    events: (s) => s.events,
    partStatus,
    faults: FAULTS,
    injectFault: (s, id) => {
        const f = (FAULTS.find((x) => x.id === id)?.id ?? null) as ScannerFault | null;
        return ev({ ...s, fault: f }, f ? 'A fault was introduced.' : 'Fault repaired.', f ? 'warn' : 'good');
    },
    activeFault: (s) => s.fault,
    optimise: [
        {
            id: 'machine-mode',
            title: 'Machine speed and field switching',
            question: 'With the matching field set, how far from the hazard does a walking person stop the machine in each mode?',
            controlId: 'machine-mode-index',
            unit: '0 = fast, 1 = slow',
            values: [0, 1],
            run: (v) => {
                const mode: Speed = v ? 'slow' : 'fast';
                return [
                    { label: 'Protective field', value: `${SCANNER_PRACTICE.fieldSets[mode].protective.toFixed(1)} m` },
                    { label: 'Minimum distance S', value: `${(minimumDistanceMm(mode) / 1000).toFixed(2)} m` },
                    { label: 'Object to hazard at standstill', value: `${measureStopMargin(mode, false).toFixed(2)} m` },
                ];
            },
        },
    ],
    relationships: [
        'The mirror sweeps the laser pulses across the plane; the receiver measures each echo delay, which gives a distance.',
        'Two evaluation channels compare the distances with the active protective and warning field contours.',
        'An object in the warning field only signals; in the protective field both OSSDs switch off within the response time.',
        'The safety PLC reads both OSSDs; if they disagree it locks out. It opens the safety relay, and the machine slows to a stop over its stop time.',
        'With the restart interlock, the OSSDs stay off after the field clears until Reset is pressed.',
        'The machine speed selects the field set: faster means a longer stop, so a larger protective field is needed.',
    ],
};
