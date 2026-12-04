/**
 * Industry Map 3D factory: the factory simulation.
 *
 * One deterministic state machine for the whole factory. It steps the Product Teardowns
 * simulations of every embedded machine (robot arm, PLC cell, two cobots, AMR, safety scanner,
 * servo motor) with the same fixed tick, and adds the couplings a real cell has between them:
 *
 *  - Robot and conveyor handshake: the robot waits above the pick point until the PLC input
 *    PartAtExit is on, and the part at the exit leaves the belt when the gripper closes on it.
 *  - Light curtain: a broken beam opens the cell safety circuit, which the robot controller sees
 *    the same way as an open guard door (protective stop in automatic mode).
 *  - Inspection camera: counts an image each time a part passes under it on the belt.
 *  - AGV on a guide tape, the electrical cabinet with its door interlock, and the strain-wave
 *    gear set on the workbench are simulated here.
 *
 * Nothing is random and nothing moves by itself: every value shown comes from this state. All
 * speeds, times, counts and ratios are Practice simulation values.
 */

import { SIM_TICK_MS, clamp, pushEvent, type ControlView, type FaultScenario, type Readout, type SimEvent } from '../../product-teardowns/module/simulation';
import type { Overlay } from '../../product-teardowns/module/scene';
import { ARM_SIM, type ArmState } from '../../product-teardowns/sector/models/arm';
import { COBOT_SIM, type CobotState } from '../../product-teardowns/sector/models/cobot';
import { AMR_SIM, type AmrState } from '../../product-teardowns/sector/models/amr';
import { SCANNER_SIM, type ScannerState } from '../../product-teardowns/sector/models/scanner';
import { PLC_PRACTICE, PLC_SIM, fieldInputs, type PlcCellState } from '../../product-teardowns/sector/models/plc';
import { SERVO_SIM, type ServoState } from '../../product-teardowns/sector/models/servo';
import type { ProductSimulation } from '../../product-teardowns/module/simulation';
import { ch, mountOverlay, prefixChannels } from './compose';
import { AGV_PATH, AGV_STATIONS, ARM_WAIT_INDEX, CAMERA_LOCAL_X, MOUNTS } from './layout';
import type { SimId } from './nodes';

export type SubId = Exclude<SimId, 'fac'>;

export const SUB_SIMS: Record<SubId, ProductSimulation<unknown>> = {
    arm: ARM_SIM as ProductSimulation<unknown>,
    plc: PLC_SIM as ProductSimulation<unknown>,
    cobot: COBOT_SIM as ProductSimulation<unknown>,
    tc: COBOT_SIM as ProductSimulation<unknown>,
    amr: AMR_SIM as ProductSimulation<unknown>,
    scanner: SCANNER_SIM as ProductSimulation<unknown>,
    servo: SERVO_SIM as ProductSimulation<unknown>,
};
export const SUB_IDS = Object.keys(SUB_SIMS) as SubId[];

/** Practice simulation values of the factory-level equipment. */
export const FACTORY_PRACTICE = {
    agvSpeed: 0.6,
    agvStopDistance: 0.8,
    agvDwellMs: 3000,
    /** Distance along the tape where the obstacle is placed. */
    agvObstacleAt: 6,
    cameraFlashMs: 250,
    benchInputRevPerS: 0.5,
    benchRatio: 50,
    encoderCountsPerRev: 4096,
    doorRatePerS: 1.2,
    fanRevPerS: 3,
    /** Practice production order quantity on the MES screen. */
    orderQty: 20,
};

export type FacFault = 'curtain-misaligned' | 'ring-light-failed';

export interface AgvState {
    running: boolean;
    /** Distance travelled along the tape loop (m), wraps at the loop length. */
    s: number;
    waitMs: number;
    /** Station index the AGV last stopped at, -1 if none. */
    lastStation: number;
    loaded: boolean;
    obstacle: boolean;
    blocked: boolean;
    wheel: number;
    trips: number;
}

export interface FactoryState {
    t: number;
    arm: ArmState;
    plc: PlcCellState;
    cobot: CobotState;
    tc: CobotState;
    amr: AmrState;
    scanner: ScannerState;
    servo: ServoState;
    /** Robot waits for the PLC part signal before picking. */
    handshake: boolean;
    /** Infeed releases the next part only when the belt is empty and the robot has placed its part, so the robot keeps up. */
    paced: boolean;
    userGateOpen: boolean;
    curtainBroken: boolean;
    armHasPart: boolean;
    picked: number;
    emptyPicks: number;
    placed: number;
    fed: number;
    images: number;
    flashMs: number;
    armFan: number;
    cabinet: { main: boolean; doorOpen: boolean; door: number; fan: number };
    agv: AgvState;
    bench: { turning: boolean; input: number };
    fault: FacFault | null;
    events: SimEvent[];
}

/* ---------------- AGV path ---------------- */

const SEGMENTS = AGV_PATH.map((a, i) => {
    const b = AGV_PATH[(i + 1) % AGV_PATH.length];
    return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
});
export const AGV_LOOP_LENGTH = SEGMENTS.reduce((s, x) => s + x.length, 0);

/** Position and heading on the tape at a distance along it. Heading is the scene yaw (radians). */
export function agvPose(s: number): { x: number; z: number; yaw: number } {
    let d = ((s % AGV_LOOP_LENGTH) + AGV_LOOP_LENGTH) % AGV_LOOP_LENGTH;
    for (const seg of SEGMENTS) {
        if (d <= seg.length) {
            const f = seg.length ? d / seg.length : 0;
            const dx = seg.b[0] - seg.a[0];
            const dz = seg.b[1] - seg.a[1];
            // The AGV body points along local +x; scene yaw turns +x towards -z.
            return { x: seg.a[0] + dx * f, z: seg.a[1] + dz * f, yaw: Math.atan2(-dz, dx) };
        }
        d -= seg.length;
    }
    return { x: AGV_PATH[0][0], z: AGV_PATH[0][1], yaw: 0 };
}

/** Distance along the tape of the point nearest to (x, z). */
export function agvDistanceOf(x: number, z: number): number {
    let best = { d: Infinity, s: 0 };
    let acc = 0;
    for (const seg of SEGMENTS) {
        const dx = seg.b[0] - seg.a[0];
        const dz = seg.b[1] - seg.a[1];
        const f = clamp(((x - seg.a[0]) * dx + (z - seg.a[1]) * dz) / (seg.length * seg.length || 1), 0, 1);
        const dist = Math.hypot(seg.a[0] + dx * f - x, seg.a[1] + dz * f - z);
        if (dist < best.d) best = { d: dist, s: acc + f * seg.length };
        acc += seg.length;
    }
    return best.s;
}

export const AGV_STATION_S = AGV_STATIONS.map((st) => agvDistanceOf(st.at[0], st.at[1]));

/* ---------------- Helpers ---------------- */

const ev = (s: FactoryState, text: string, tone?: SimEvent['tone']): FactoryState => ({ ...s, events: pushEvent(s.events, s.t, text, tone) });
const partAtExit = (p: PlcCellState) => p.parts.some((x) => Math.abs(x - PLC_PRACTICE.sensorX) <= PLC_PRACTICE.partLength / 2);
const countPast = (p: PlcCellState, x: number) => p.parts.filter((v) => v >= x).length;

/** The safety circuit of the cell as the robot controller sees it: guard door and light curtain in series. */
function applyCellGuard(s: FactoryState): FactoryState {
    const open = s.userGateOpen || s.curtainBroken || s.fault === 'curtain-misaligned';
    return open === s.arm.gateOpen ? s : { ...s, arm: ARM_SIM.act(s.arm, 'gate', open) };
}

export function getSub(s: FactoryState, id: SubId): unknown {
    return s[id];
}

function setSub(s: FactoryState, id: SubId, v: unknown): FactoryState {
    return { ...s, [id]: v } as FactoryState;
}

/* ---------------- Initial state and step ---------------- */

export function initialFactory(): FactoryState {
    return {
        t: 0,
        arm: ARM_SIM.initial(),
        // The exit stopper holds the front part under the photo-eye until the robot takes it.
        plc: { ...PLC_SIM.initial(), downstreamBlocked: true },
        cobot: COBOT_SIM.initial(),
        tc: COBOT_SIM.initial(),
        amr: AMR_SIM.initial(),
        scanner: SCANNER_SIM.initial(),
        servo: SERVO_SIM.initial(),
        handshake: true,
        paced: true,
        userGateOpen: false,
        curtainBroken: false,
        armHasPart: false,
        picked: 0,
        emptyPicks: 0,
        placed: 0,
        fed: 0,
        images: 0,
        flashMs: 0,
        armFan: 0,
        cabinet: { main: false, doorOpen: false, door: 0, fan: 0 },
        agv: { running: false, s: AGV_STATION_S[0], waitMs: 0, lastStation: 0, loaded: false, obstacle: false, blocked: false, wheel: 0, trips: 0 },
        bench: { turning: false, input: 0 },
        fault: null,
        events: [],
    };
}

function stepAgv(s: FactoryState, dt: number): FactoryState {
    const a = { ...s.agv };
    let out = s;
    if (!a.running) return { ...s, agv: a };
    if (a.waitMs > 0) {
        a.waitMs = Math.max(0, a.waitMs - dt);
        return { ...s, agv: a };
    }
    const ahead = (((FACTORY_PRACTICE.agvObstacleAt - a.s) % AGV_LOOP_LENGTH) + AGV_LOOP_LENGTH) % AGV_LOOP_LENGTH;
    const blocked = a.obstacle && ahead <= FACTORY_PRACTICE.agvStopDistance;
    if (blocked !== a.blocked) out = ev(out, blocked ? 'AGV stopped: obstacle on the guide tape. It cannot drive round it and waits.' : 'AGV path clear: driving on.', blocked ? 'warn' : 'good');
    a.blocked = blocked;
    if (blocked) return { ...out, agv: a };
    const step = (FACTORY_PRACTICE.agvSpeed * dt) / 1000;
    const before = a.s;
    a.s = a.s + step;
    a.wheel += step / 0.1;
    // Stop at a station when it is passed.
    AGV_STATION_S.forEach((at, i) => {
        const crossed = (before < at && a.s >= at) || (before < at + AGV_LOOP_LENGTH && a.s >= at + AGV_LOOP_LENGTH);
        if (crossed && i !== a.lastStation) {
            a.waitMs = FACTORY_PRACTICE.agvDwellMs;
            a.lastStation = i;
            if (AGV_STATIONS[i].id === 'receiving') {
                a.loaded = true;
                out = ev(out, 'AGV loaded at the receiving dock.');
            } else {
                if (a.loaded) a.trips += 1;
                a.loaded = false;
                out = ev(out, 'AGV unloaded at the storage rack transfer point and charging on the floor contacts.');
            }
        }
    });
    if (a.s >= AGV_LOOP_LENGTH) a.s -= AGV_LOOP_LENGTH;
    return { ...out, agv: a };
}

export function stepFactory(s0: FactoryState, dt: number = SIM_TICK_MS): FactoryState {
    let s: FactoryState = { ...s0, t: s0.t + dt };
    // Handshake: the robot waits above the pick until the PLC sees a part at the exit.
    const partSignal = fieldInputs(s.plc).PartAtExit;
    if (s.handshake && s.arm.running && s.arm.mode === 'auto' && s.arm.programIndex === ARM_WAIT_INDEX && !partSignal) s = { ...s, arm: { ...s.arm, dwellMs: Math.max(s.arm.dwellMs, dt + 1) } };
    // Paced infeed: the next part is released when the belt is empty and the robot has placed its part.
    if (s.paced) {
        const feed = s.plc.parts.length === 0 && !s.arm.carrying;
        if (feed !== s.plc.feed) s = { ...s, plc: { ...s.plc, feed } };
    }
    const before = { arm: s.arm, plc: s.plc };
    for (const id of SUB_IDS) s = setSub(s, id, SUB_SIMS[id].step(getSub(s, id), dt));
    // Parts fed onto the belt and parts passing under the camera.
    if (s.plc.parts.length > before.plc.parts.length) s = { ...s, fed: s.fed + (s.plc.parts.length - before.plc.parts.length) };
    const passed = countPast(s.plc, CAMERA_LOCAL_X) - countPast(before.plc, CAMERA_LOCAL_X) + (s.plc.delivered - before.plc.delivered);
    if (passed > 0 && s.fault !== 'ring-light-failed') s = ev({ ...s, images: s.images + passed, flashMs: FACTORY_PRACTICE.cameraFlashMs }, `Camera: image ${s.images + passed} taken of a part on the conveyor.`);
    else if (passed > 0) s = ev(s, 'Camera triggered, but the ring light did not flash: the image is too dark to use.', 'warn');
    s = { ...s, flashMs: Math.max(0, s.flashMs - dt) };
    // Gripper closed: take the part at the exit off the belt, if there is one.
    if (!before.arm.carrying && s.arm.carrying) {
        if (partAtExit(s.plc)) {
            const front = Math.max(...s.plc.parts);
            s = ev({ ...s, plc: { ...s.plc, parts: s.plc.parts.filter((x) => x !== front) }, armHasPart: true, picked: s.picked + 1 }, 'Robot picked the part at the conveyor exit.', 'good');
        } else s = ev({ ...s, armHasPart: false, emptyPicks: s.emptyPicks + 1 }, 'Robot gripper closed on nothing: no part at the conveyor exit.', 'warn');
    }
    if (before.arm.carrying && !s.arm.carrying && s.armHasPart) s = ev({ ...s, armHasPart: false, placed: s.placed + 1 }, `Part placed in the outfeed tote (${s.placed + 1}).`);
    s = applyCellGuard(s);
    // Fans, cabinet door, AGV, bench gear set.
    const fanStep = (FACTORY_PRACTICE.fanRevPerS * 2 * Math.PI * dt) / 1000;
    const doorTarget = s.cabinet.doorOpen ? 1 : 0;
    const door = s.cabinet.door + clamp(doorTarget - s.cabinet.door, (-FACTORY_PRACTICE.doorRatePerS * dt) / 1000, (FACTORY_PRACTICE.doorRatePerS * dt) / 1000);
    s = {
        ...s,
        armFan: s.arm.power ? (s.armFan + fanStep) % (2 * Math.PI) : s.armFan,
        cabinet: { ...s.cabinet, door, fan: s.cabinet.main ? (s.cabinet.fan + fanStep) % (2 * Math.PI) : s.cabinet.fan },
        bench: s.bench.turning ? { ...s.bench, input: s.bench.input + (FACTORY_PRACTICE.benchInputRevPerS * 2 * Math.PI * dt) / 1000 } : s.bench,
    };
    return stepAgv(s, dt);
}

export function runFactory(s: FactoryState, ms: number): FactoryState {
    let x = s;
    for (let t = 0; t < ms; t += SIM_TICK_MS) x = stepFactory(x, SIM_TICK_MS);
    return x;
}

/* ---------------- Actions ---------------- */

/** The operating sequence that starts a machine, the same one the Product Teardowns tour uses. */
export const START_SEQUENCES: Record<SubId, [string, (boolean | number | string)?][]> = {
    arm: [['power', true], ['mode', 'auto'], ['motors', true], ['cycle-start']],
    plc: [['power', true], ['cpu-mode', 'run'], ['start']],
    cobot: [['power', true], ['motors', true], ['run']],
    tc: [['power', true], ['motors', true]],
    amr: [['power', true], ['resume'], ['mission', true]],
    scanner: [['power', true], ['reset'], ['machine-run', true]],
    servo: [['power', true], ['brake', true], ['enable', true], ['speed', 600], ['start']],
};

/** Acts on one machine. 'fac' is the factory-level equipment. */
export function actFactory(s0: FactoryState, target: SimId, controlId: string, value?: boolean | number | string): FactoryState {
    let s = s0;
    if (target !== 'fac') {
        // The guard door control goes through the cell safety circuit.
        if (target === 'arm' && controlId === 'gate') return applyCellGuard({ ...s, userGateOpen: value === undefined ? !s.userGateOpen : !!value });
        return setSub(s, target, SUB_SIMS[target].act(getSub(s, target), controlId, value));
    }
    const on = (cur: boolean) => (value === undefined ? !cur : !!value);
    switch (controlId) {
        case 'start-all': {
            for (const id of SUB_IDS) for (const [c, v] of START_SEQUENCES[id]) s = setSub(s, id, SUB_SIMS[id].act(getSub(s, id), c, v));
            s = { ...s, agv: { ...s.agv, running: true }, cabinet: s.cabinet.doorOpen ? s.cabinet : { ...s.cabinet, main: true } };
            return ev(s, 'Factory started: each machine was switched on with its normal operating sequence.', 'good');
        }
        case 'handshake': {
            const v = on(s.handshake);
            return ev({ ...s, handshake: v }, v ? 'Handshake connected: the robot waits for the part signal from the PLC before picking.' : 'Handshake disconnected: the robot no longer waits for the part signal and may pick an empty exit.', v ? 'good' : 'warn');
        }
        case 'paced': {
            const v = on(s.paced);
            return ev({ ...s, paced: v, plc: v ? s.plc : { ...s.plc, feed: true } }, v ? 'Paced infeed: the next part is released when the belt is empty and the robot has placed its part.' : 'Free infeed: parts are fed every few seconds whether or not the robot keeps up.', v ? 'good' : 'warn');
        }
        case 'curtain': {
            const v = on(s.curtainBroken);
            return applyCellGuard(ev({ ...s, curtainBroken: v }, v ? 'Light curtain beam broken: the safety circuit opens.' : 'Light curtain clear.', v ? 'warn' : undefined));
        }
        case 'agv-run': {
            const v = on(s.agv.running);
            return ev({ ...s, agv: { ...s.agv, running: v } }, v ? 'AGV started on its guide tape.' : 'AGV stopped.');
        }
        case 'agv-obstacle': {
            const v = on(s.agv.obstacle);
            return ev({ ...s, agv: { ...s.agv, obstacle: v } }, v ? 'A box was put on the AGV guide tape.' : 'The box was removed from the guide tape.');
        }
        case 'main-switch': {
            const v = on(s.cabinet.main);
            if (v && s.cabinet.doorOpen) return ev(s, 'The main switch cannot be turned on while the cabinet door is open.', 'warn');
            return ev({ ...s, cabinet: { ...s.cabinet, main: v } }, v ? 'Cabinet main switch on: the cabinet is live.' : 'Cabinet main switch off: the cabinet is isolated.', v ? undefined : 'good');
        }
        case 'cabinet-door': {
            const v = on(s.cabinet.doorOpen);
            if (v && s.cabinet.main) return ev(s, 'Door interlock: switch the main switch off before opening the cabinet.', 'warn');
            return ev({ ...s, cabinet: { ...s.cabinet, doorOpen: v } }, v ? 'Cabinet door opened.' : 'Cabinet door closed.');
        }
        case 'bench-turn': {
            const v = on(s.bench.turning);
            return { ...s, bench: { ...s.bench, turning: v } };
        }
        case 'reset-counts':
            return { ...s, picked: 0, emptyPicks: 0, placed: 0, fed: 0, images: 0 };
        default:
            return s;
    }
}

/** Starts one machine with its normal operating sequence. */
export function startMachine(s: FactoryState, id: SubId): FactoryState {
    let x = s;
    for (const [c, v] of START_SEQUENCES[id]) x = setSub(x, id, SUB_SIMS[id].act(getSub(x, id), c, v));
    return x;
}

/* ---------------- Factory-level controls, readouts and faults ---------------- */

/** Factory controls, each with the hierarchy nodes it belongs to. */
export function facControls(s: FactoryState): (ControlView & { nodeIds: string[] })[] {
    return [
        { id: 'handshake', label: 'Robot waits for the PLC part signal', kind: 'toggle', group: 'Robot and conveyor', value: s.handshake, disabledReason: null, nodeIds: ['fac-robot-cell', 'fac-conveyor', 'fac-photo-eye'] },
        { id: 'paced', label: 'Release one part at a time (paced infeed)', kind: 'toggle', group: 'Robot and conveyor', value: s.paced, disabledReason: null, nodeIds: ['fac-robot-cell', 'fac-conveyor'] },
        { id: 'curtain', label: 'Reach through the light curtain', kind: 'toggle', group: 'Light curtain', value: s.curtainBroken, disabledReason: null, nodeIds: ['fac-light-curtain', 'fac-robot-cell'] },
        { id: 'agv-run', label: 'AGV running', kind: 'toggle', group: 'AGV', value: s.agv.running, disabledReason: null, nodeIds: ['fac-agv', 'fac-agv-path', 'fac-agv-charger'] },
        { id: 'agv-obstacle', label: 'Box on the guide tape', kind: 'toggle', group: 'AGV', value: s.agv.obstacle, disabledReason: null, nodeIds: ['fac-agv', 'fac-agv-path'] },
        { id: 'main-switch', label: 'Main switch', kind: 'toggle', group: 'Cabinet', value: s.cabinet.main, disabledReason: s.cabinet.doorOpen && !s.cabinet.main ? 'Close the door first.' : null, nodeIds: ['fac-electrical-cabinet', 'fac-cabinet-main-switch'] },
        { id: 'cabinet-door', label: 'Cabinet door open', kind: 'toggle', group: 'Cabinet', value: s.cabinet.doorOpen, disabledReason: s.cabinet.main && !s.cabinet.doorOpen ? 'Switch the main switch off first (door interlock).' : null, nodeIds: ['fac-electrical-cabinet', 'fac-cabinet-door'] },
        { id: 'bench-turn', label: 'Turn the gear input', kind: 'toggle', group: 'Workbench', value: s.bench.turning, disabledReason: null, nodeIds: ['fac-workbench', 'fac-bench-gearbox', 'fac-bench-encoder'] },
        { id: 'reset-counts', label: 'Reset counters', kind: 'button', group: 'Robot and conveyor', disabledReason: null, nodeIds: ['fac-outfeed-tote', 'fac-camera-light'] },
    ];
}

const yes = (v: boolean) => (v ? 'Yes' : 'No');

export function benchReadout(s: FactoryState) {
    const turns = s.bench.input / (2 * Math.PI);
    return {
        inputTurns: turns,
        outputTurns: -turns / FACTORY_PRACTICE.benchRatio,
        counts: Math.round((((s.bench.input % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI) * FACTORY_PRACTICE.encoderCountsPerRev),
    };
}

/** Factory readouts for a node, or every factory readout when nodeId is null. */
export function facReadouts(s: FactoryState, nodeId: string | null): Readout[] {
    const b = benchReadout(s);
    const groups: Record<string, Readout[]> = {
        cell: [
            { label: 'Robot waits for part signal', value: yes(s.handshake) },
            { label: 'Paced infeed', value: yes(s.paced) },
            { label: 'Part at exit (PLC input)', value: yes(fieldInputs(s.plc).PartAtExit), tone: fieldInputs(s.plc).PartAtExit ? 'good' : 'muted' },
            { label: 'Parts fed', value: String(s.fed), practice: true },
            { label: 'Parts picked', value: String(s.picked), practice: true },
            { label: 'Empty picks', value: String(s.emptyPicks), tone: s.emptyPicks ? 'warn' : undefined, practice: true },
            { label: 'Parts in outfeed tote', value: String(s.placed), practice: true },
        ],
        curtain: [
            { label: 'Light curtain', value: s.fault === 'curtain-misaligned' ? 'Beams not received' : s.curtainBroken ? 'Beam broken' : 'Clear', tone: s.curtainBroken || s.fault === 'curtain-misaligned' ? 'bad' : 'good' },
            { label: 'Cell safety circuit', value: s.arm.gateOpen ? 'Open' : 'Closed', tone: s.arm.gateOpen ? 'bad' : 'good' },
            { label: 'Robot motors', value: s.arm.motors ? 'On' : 'Off' },
        ],
        camera: [
            { label: 'Images taken', value: String(s.images), practice: true },
            { label: 'Ring light', value: s.fault === 'ring-light-failed' ? 'Failed' : s.flashMs > 0 ? 'Flash' : 'Ready', tone: s.fault === 'ring-light-failed' ? 'bad' : undefined },
            { label: 'Quality result', value: 'Not modelled' },
        ],
        agv: [
            { label: 'AGV state', value: !s.agv.running ? 'Stopped' : s.agv.blocked ? 'Waiting: obstacle' : s.agv.waitMs > 0 ? `At ${AGV_STATIONS[s.agv.lastStation]?.name.toLowerCase()}` : 'Driving', tone: s.agv.blocked ? 'warn' : undefined },
            { label: 'Distance on tape', value: `${s.agv.s.toFixed(1)} of ${AGV_LOOP_LENGTH.toFixed(1)} m`, practice: true },
            { label: 'Loaded', value: yes(s.agv.loaded) },
            { label: 'Deliveries to rack', value: String(s.agv.trips), practice: true },
        ],
        cabinet: [
            { label: 'Main switch', value: s.cabinet.main ? 'On' : 'Off', tone: s.cabinet.main ? 'good' : 'muted' },
            { label: 'Door', value: s.cabinet.doorOpen ? 'Open' : 'Closed' },
            { label: 'Fan', value: s.cabinet.main ? 'Turning' : 'Stopped' },
        ],
        bench: [
            { label: 'Wave generator (input)', value: `${b.inputTurns.toFixed(2)} turns`, practice: true },
            { label: 'Flexspline (output)', value: `${b.outputTurns.toFixed(3)} turns`, practice: true },
            { label: 'Ratio', value: `${FACTORY_PRACTICE.benchRatio} : 1, output reversed`, practice: true },
            { label: 'Encoder counts', value: `${b.counts} of ${FACTORY_PRACTICE.encoderCountsPerRev}`, practice: true },
        ],
    };
    const map: Record<string, string> = {
        'fac-robot-cell': 'cell',
        'fac-conveyor': 'cell',
        'fac-photo-eye': 'cell',
        'fac-outfeed-tote': 'cell',
        'fac-light-curtain': 'curtain',
        'fac-safety-board': 'curtain',
        'fac-interlocked-door': 'curtain',
        'fac-camera-light': 'camera',
        'fac-agv': 'agv',
        'fac-agv-path': 'agv',
        'fac-agv-charger': 'agv',
        'fac-electrical-cabinet': 'cabinet',
        'fac-cabinet-door': 'cabinet',
        'fac-cabinet-main-switch': 'cabinet',
        'fac-workbench': 'bench',
        'fac-bench-gearbox': 'bench',
        'fac-bench-encoder': 'bench',
    };
    if (nodeId === null) return Object.values(groups).flat();
    return groups[map[nodeId] ?? ''] ?? [];
}

export const FAC_FAULTS: (FaultScenario & { nodeIds: string[] })[] = [
    {
        id: 'curtain-misaligned',
        name: 'Light curtain out of alignment',
        symptoms: 'The robot cannot run in automatic: the cell safety circuit stays open although nobody is at the opening and the gate is closed.',
        causePartIds: ['fac/curtain-receiver'],
        diagnosis: ['Read the safety circuit state on the robot cell readouts.', 'Check the guard door is closed.', 'Look at the light curtain beams: are they received?', 'Check the alignment of the receiver post.'],
        remedy: 'Realign the receiver with the emitter, check every beam is received, then reset and restart.',
        evidence: 'Generic',
        nodeIds: ['fac-light-curtain', 'fac-robot-cell'],
    },
    {
        id: 'ring-light-failed',
        name: 'Ring light failed',
        symptoms: 'The camera still triggers for each part but the image counter stops and every image is reported too dark.',
        causePartIds: ['fac/ring-light'],
        diagnosis: ['Watch the camera readouts while parts pass.', 'Check whether the ring light flashes.', 'Check the light supply and cable.'],
        remedy: 'Replace the ring light (or its supply) and check that images are taken again.',
        evidence: 'Generic',
        nodeIds: ['fac-camera-light'],
    },
];

export function injectFacFault(s: FactoryState, id: FacFault | null): FactoryState {
    return applyCellGuard(id ? ev({ ...s, fault: id }, `Fault introduced: ${FAC_FAULTS.find((f) => f.id === id)?.name}.`, 'warn') : ev({ ...s, fault: null }, 'Factory equipment repaired.', 'good'));
}

/* ---------------- Channels and overlays for the 3D scene ---------------- */

export function factoryChannels(s: FactoryState): Record<string, number> {
    let out: Record<string, number> = {};
    for (const id of SUB_IDS) out = { ...out, ...prefixChannels(id, SUB_SIMS[id].channels(getSub(s, id))) };
    const pose = agvPose(s.agv.s);
    const b = benchReadout(s);
    const c = (k: string) => ch('fac', k);
    Object.assign(out, {
        [c('curtainClear')]: s.curtainBroken || s.fault === 'curtain-misaligned' ? 0 : 1,
        [c('curtainReceived')]: s.fault === 'curtain-misaligned' ? 0 : 1,
        [c('safetyOk')]: s.arm.power && !s.arm.gateOpen && !s.arm.estop ? 1 : 0,
        [c('armPower')]: s.arm.power ? 1 : 0,
        [c('armFan')]: s.armFan,
        [c('flash')]: s.flashMs > 0 ? 1 : 0,
        [c('cameraPower')]: s.plc.power ? 1 : 0,
        [c('tote1')]: s.placed >= 1 ? 1 : 0,
        [c('tote2')]: s.placed >= 2 ? 1 : 0,
        [c('tote3')]: s.placed >= 3 ? 1 : 0,
        [c('tote4')]: s.placed >= 4 ? 1 : 0,
        [c('cabMain')]: s.cabinet.main ? 1 : 0,
        [c('cabDoor')]: s.cabinet.door,
        [c('cabFan')]: s.cabinet.fan,
        [c('cabBlink')]: s.cabinet.main && Math.floor(s.t / 400) % 2 === 0 ? 1 : 0,
        [c('agvX')]: pose.x,
        [c('agvZ')]: pose.z,
        [c('agvYaw')]: pose.yaw,
        [c('agvWheel')]: s.agv.wheel,
        [c('agvLoaded')]: s.agv.loaded ? 1 : 0,
        [c('agvLight')]: !s.agv.running ? 0 : s.agv.blocked ? 2 : 1,
        [c('agvObstacle')]: s.agv.obstacle ? 1 : 0,
        [c('agvCharging')]: s.agv.running && s.agv.waitMs > 0 && AGV_STATIONS[s.agv.lastStation]?.id === 'rack' ? 1 : 0,
        [c('benchIn')]: s.bench.input,
        [c('benchOut')]: (b.outputTurns * 2 * Math.PI),
        [c('screensOn')]: 1,
        [c('alarm')]: activeAlarms(s).length ? 1 : 0,
    });
    return out;
}

export function factoryOverlays(s: FactoryState): Overlay[] {
    const out: Overlay[] = [];
    for (const id of ['amr', 'scanner', 'cobot', 'tc'] as SubId[]) {
        const o = SUB_SIMS[id].overlays?.(getSub(s, id)) ?? [];
        for (const x of o) out.push(mountOverlay(id, MOUNTS[id], x));
    }
    return out;
}

/** Every alarm in the factory, for the control room. */
export function activeAlarms(s: FactoryState): { source: string; text: string; tone: 'bad' | 'warn' }[] {
    const out: { source: string; text: string; tone: 'bad' | 'warn' }[] = [];
    if (s.arm.trip) out.push({ source: 'Robot arm', text: s.arm.trip, tone: 'bad' });
    if (s.arm.estop) out.push({ source: 'Robot arm', text: 'Emergency stop pressed', tone: 'bad' });
    if (s.arm.gateOpen && s.arm.mode === 'auto') out.push({ source: 'Robot cell', text: 'Cell safety circuit open (guard door or light curtain)', tone: 'warn' });
    if (s.arm.positionLost) out.push({ source: 'Robot arm', text: 'Axis positions lost: mastering needed', tone: 'bad' });
    if (s.plc.plc.outputs.JamAlarm) out.push({ source: 'PLC cell', text: 'Conveyor jam alarm', tone: 'bad' });
    if (!s.plc.safetyOk) out.push({ source: 'PLC cell', text: 'Safety circuit open', tone: 'bad' });
    if (s.plc.fault === 'remote-io-lost') out.push({ source: 'PLC cell', text: 'Remote I/O station not reachable', tone: 'bad' });
    if (s.emptyPicks > 0) out.push({ source: 'Robot cell', text: `${s.emptyPicks} empty pick(s)`, tone: 'warn' });
    for (const [id, name] of [['cobot', 'Cobot (assembly)'], ['tc', 'Cobot (test cell)']] as const) {
        const c = s[id];
        if (c.protective) out.push({ source: name, text: 'Protective stop', tone: 'warn' });
        if (c.estop) out.push({ source: name, text: 'Emergency stop pressed', tone: 'bad' });
    }
    if (s.amr.protective) out.push({ source: 'AMR', text: 'Protective stop', tone: 'warn' });
    if (s.amr.lost) out.push({ source: 'AMR', text: 'Localisation lost', tone: 'bad' });
    if (s.amr.blockedAlerted) out.push({ source: 'AMR', text: 'Path blocked', tone: 'warn' });
    if (s.amr.battery < 20) out.push({ source: 'AMR', text: 'Battery low', tone: 'warn' });
    if (s.scanner.lockout) out.push({ source: 'Safety scanner', text: 'OSSD discrepancy lockout', tone: 'bad' });
    if (s.scanner.power && s.scanner.restartRequired) out.push({ source: 'Safety scanner', text: 'Restart interlock: reset needed', tone: 'warn' });
    if (s.servo.trip) out.push({ source: 'Servo (workbench)', text: s.servo.trip, tone: 'bad' });
    if (s.agv.blocked) out.push({ source: 'AGV', text: 'Obstacle on the guide tape', tone: 'warn' });
    if (s.fault === 'curtain-misaligned') out.push({ source: 'Light curtain', text: 'Beams not received', tone: 'bad' });
    if (s.fault === 'ring-light-failed') out.push({ source: 'Camera', text: 'Images too dark', tone: 'warn' });
    return out;
}
