/**
 * Industry Map 3D factory: the 13 interaction codes of the research object table (§7).
 *
 * For a selected hierarchy node, each code is either available, with the action it performs, or
 * unavailable, with the reason. Every action is a real change: the camera, the visible set, the
 * explode amount, or the factory simulation state. Tests run the simulation on a copy of the state
 * and report what they measured; they never change the live factory.
 */

import type { ControlView } from '../../product-teardowns/module/simulation';
import { measureContactPeak } from '../../product-teardowns/sector/models/cobot';
import { measureStopMargin } from '../../product-teardowns/sector/models/scanner';
import { fieldInputs } from '../../product-teardowns/sector/models/plc';
import { FAC_FAULTS, FACTORY_PRACTICE, SUB_IDS, SUB_SIMS, actFactory, benchReadout, facControls, getSub, initialFactory, injectFacFault, runFactory, startMachine, type FacFault, type FactoryState, type SubId } from './simulation';
import { F, type FactoryNode } from './nodes';
import { NODE_BY_ID, ancestorsOf, canExplode, isDrawn, nodeOfPart, subtreeIds } from './hierarchy';

export type InteractionCode = 'V' | 'R' | 'Z' | 'I' | 'E' | 'In' | 'C' | 'Co' | 'D' | 'Rp' | 'T' | 'S' | 'Tr';
export const INTERACTION_CODES: InteractionCode[] = ['V', 'R', 'Z', 'I', 'E', 'In', 'C', 'Co', 'D', 'Rp', 'T', 'S', 'Tr'];

export const INTERACTION_NAMES: Record<InteractionCode, string> = {
    V: 'View',
    R: 'Rotate',
    Z: 'Zoom',
    I: 'Isolate',
    E: 'Explode',
    In: 'Inspect',
    C: 'Configure',
    Co: 'Connect',
    D: 'Disconnect',
    Rp: 'Replace',
    T: 'Test',
    S: 'Simulate',
    Tr: 'Troubleshoot',
};

export interface Availability {
    enabled: boolean;
    /** What the action does when enabled, or why it is unavailable. */
    note: string;
}

/* ---------------- Which machine a node belongs to ---------------- */

/** The simulated machine whose subtree contains the node, if any. */
export function machineOf(node: FactoryNode): SubId | null {
    if (node.sim && node.sim !== 'fac') return node.sim;
    return null;
}

/** Factory-level controls that belong to the node or one of its ancestors or descendants. */
export function controlsFor(node: FactoryNode, s: FactoryState): ControlView[] {
    const sub = machineOf(node);
    if (sub) return SUB_SIMS[sub].controls(getSub(s, sub));
    const near = new Set([node.id, ...subtreeIds(node.id)]);
    return facControls(s).filter((c) => c.nodeIds.some((x) => near.has(x)));
}

/* ---------------- Connections (Co) and disconnections (D) ---------------- */

export type LinkKind = 'signal' | 'safety' | 'network' | 'power' | 'material';

export interface FactoryLink {
    id: string;
    from: string;
    to: string;
    kind: LinkKind;
    label: string;
}

const PLC = 'plc:M6';
const ARM = 'arm:M1';
const ARM_CTRL = 'arm:M1::robot-control-systems::robot-controller';
const REMOTE_IO = 'plc:M6::plc-and-automation-control::remote-io';
const PLC_SWITCH = 'plc:M6::communication-and-industrial-networks::industrial-ethernet-switch';
const PLC_HMI = 'plc:M6::human-machine-interface::hmi-panel';

/** Practice connections drawn by Connect. They describe the simulated couplings, not a wiring diagram. */
export const FACTORY_LINKS: FactoryLink[] = [
    { id: 'eye-plc', from: F.photoEye, to: REMOTE_IO, kind: 'signal', label: 'Photo-eye to PLC input PartAtExit' },
    { id: 'plc-arm', from: PLC, to: ARM_CTRL, kind: 'signal', label: 'PLC to robot controller: part ready (handshake)' },
    { id: 'conv-motor', from: REMOTE_IO, to: F.conveyor, kind: 'power', label: 'PLC output ConveyorMotor to the conveyor drive' },
    { id: 'curtain-safety', from: F.lightCurtain, to: F.safetyBoard, kind: 'safety', label: 'Light curtain OSSDs to the safety board' },
    { id: 'door-safety', from: F.door, to: F.safetyBoard, kind: 'safety', label: 'Gate interlock switch to the safety board' },
    { id: 'camera-plc', from: F.camera, to: PLC, kind: 'signal', label: 'Camera trigger and image count' },
    { id: 'plc-switch', from: PLC, to: PLC_SWITCH, kind: 'network', label: 'PLC on the cell network' },
    { id: 'switch-io', from: PLC_SWITCH, to: REMOTE_IO, kind: 'network', label: 'Remote I/O station on the cell network' },
    { id: 'switch-hmi', from: PLC_SWITCH, to: PLC_HMI, kind: 'network', label: 'Cell HMI on the cell network' },
    { id: 'cell-scada', from: PLC_SWITCH, to: F.videoWall, kind: 'network', label: 'Cell network to the control room screens' },
    { id: 'arm-tote', from: ARM, to: F.outfeed, kind: 'material', label: 'Robot places parts in the outfeed tote' },
    { id: 'amr-fleet', from: 'amr:M4', to: F.scrRobots, kind: 'network', label: 'AMR status to the robot status screen (Wi-Fi)' },
    { id: 'agv-tape', from: F.agv, to: F.agvPath, kind: 'signal', label: 'AGV guide sensor follows the magnetic tape' },
    { id: 'agv-rack', from: F.agv, to: F.racks, kind: 'material', label: 'AGV delivers totes to the storage rack' },
    { id: 'cab-main', from: F.cabMain, to: F.cabPsu, kind: 'power', label: 'Main switch feeds the cabinet power supply' },
    { id: 'cab-psu-cpu', from: F.cabPsu, to: F.cabCpu, kind: 'power', label: '24 V DC to the PLC CPU' },
    { id: 'cab-cpu-io', from: F.cabCpu, to: F.cabIo, kind: 'signal', label: 'PLC backplane to I/O modules' },
    { id: 'cab-cpu-drives', from: F.cabCpu, to: F.cabDrives, kind: 'network', label: 'Fieldbus to the servo drives' },
    { id: 'gauge-pc', from: F.forceGauge, to: F.daq, kind: 'signal', label: 'Force gauge to the data acquisition unit' },
    { id: 'daq-pc', from: F.daq, to: F.testPc, kind: 'network', label: 'DAQ to the test control PC' },
    { id: 'enc-bench', from: F.benchEncoder, to: F.benchMeter, kind: 'signal', label: 'Encoder counts read on the bench' },
];

/** Links touching the node's subtree. */
export function linksFor(id: string): FactoryLink[] {
    const ids = new Set(subtreeIds(id));
    return FACTORY_LINKS.filter((l) => ids.has(l.from) || ids.has(l.to));
}

export interface Disconnection {
    id: string;
    label: string;
    nodeIds: string[];
    isDisconnected: (s: FactoryState) => boolean;
    disconnect: (s: FactoryState) => FactoryState;
    reconnect: (s: FactoryState) => FactoryState;
    effect: string;
}

export const DISCONNECTIONS: Disconnection[] = [
    {
        id: 'handshake',
        label: 'PLC to robot handshake',
        nodeIds: [F.robotCell, F.photoEye, F.conveyor, ARM_CTRL],
        isDisconnected: (s) => !s.handshake,
        disconnect: (s) => actFactory(s, 'fac', 'handshake', false),
        reconnect: (s) => actFactory(s, 'fac', 'handshake', true),
        effect: 'The robot no longer waits for PartAtExit, so it can pick an empty exit (counted as empty picks).',
    },
    {
        id: 'remote-io',
        label: 'Remote I/O station network link',
        nodeIds: [REMOTE_IO, PLC_SWITCH],
        isDisconnected: (s) => s.plc.fault === 'remote-io-lost',
        disconnect: (s) => ({ ...s, plc: SUB_SIMS.plc.injectFault(s.plc, 'remote-io-lost') as FactoryState['plc'] }),
        reconnect: (s) => ({ ...s, plc: SUB_SIMS.plc.injectFault(s.plc, null) as FactoryState['plc'] }),
        effect: 'The PLC loses the field inputs and outputs: the conveyor stops and the network screen shows the station unreachable.',
    },
    {
        id: 'amr-mission',
        label: 'AMR mission from the fleet manager',
        nodeIds: ['amr:M4'],
        isDisconnected: (s) => !s.amr.mission,
        disconnect: (s) => ({ ...s, amr: SUB_SIMS.amr.act(s.amr, 'mission', false) as FactoryState['amr'] }),
        reconnect: (s) => ({ ...s, amr: SUB_SIMS.amr.act(s.amr, 'mission', true) as FactoryState['amr'] }),
        effect: 'The AMR has no mission and stops where it is.',
    },
    {
        id: 'cabinet-supply',
        label: 'Cabinet main supply',
        nodeIds: [F.cabinet, F.cabMain, F.cabPsu],
        isDisconnected: (s) => !s.cabinet.main,
        disconnect: (s) => actFactory(s, 'fac', 'main-switch', false),
        reconnect: (s) => actFactory(s, 'fac', 'main-switch', true),
        effect: 'The cabinet is isolated: the fan stops and the door may be opened.',
    },
];

export function disconnectionsFor(id: string): Disconnection[] {
    const ids = new Set(subtreeIds(id));
    return DISCONNECTIONS.filter((d) => d.nodeIds.some((x) => ids.has(x)));
}

/* ---------------- Faults (Tr) and replacement (Rp) ---------------- */

export interface NodeFault {
    target: SubId | 'fac';
    id: string;
    name: string;
    symptoms: string;
    diagnosis: string[];
    remedy: string;
    causeNodeIds: string[];
}

const ALL_FAULTS: NodeFault[] = [
    ...SUB_IDS.flatMap((sub) =>
        SUB_SIMS[sub].faults.map((f) => ({ target: sub as SubId | 'fac', id: f.id, name: f.name, symptoms: f.symptoms, diagnosis: f.diagnosis, remedy: f.remedy, causeNodeIds: f.causePartIds.map((p) => nodeOfPart(`${sub}/${p}`)).filter((x): x is string => !!x) })),
    ),
    ...FAC_FAULTS.map((f) => ({ target: 'fac' as const, id: f.id, name: f.name, symptoms: f.symptoms, diagnosis: f.diagnosis, remedy: f.remedy, causeNodeIds: [...f.causePartIds.map(nodeOfPart).filter((x): x is string => !!x), ...f.nodeIds] })),
];

/** Faults that can be introduced at this node: its machine's faults, or faults caused in its subtree. */
export function faultsFor(node: FactoryNode): NodeFault[] {
    const sub = machineOf(node);
    const ids = new Set(subtreeIds(node.id));
    return ALL_FAULTS.filter((f) => (sub && f.target === sub && (node.kind === 'equipment' || f.causeNodeIds.some((x) => ids.has(x)))) || f.causeNodeIds.some((x) => ids.has(x)));
}

export function activeFaultOf(s: FactoryState, target: SubId | 'fac'): string | null {
    return target === 'fac' ? s.fault : SUB_SIMS[target].activeFault(getSub(s, target));
}

export function injectFault(s: FactoryState, target: SubId | 'fac', id: string | null): FactoryState {
    if (target === 'fac') return injectFacFault(s, id as FacFault | null);
    return { ...s, [target]: SUB_SIMS[target].injectFault(getSub(s, target), id) };
}

/** Active faults whose cause lies in the node's subtree: what Replace can repair here. */
export function replaceableFaults(node: FactoryNode, s: FactoryState): NodeFault[] {
    const ids = new Set(subtreeIds(node.id));
    return ALL_FAULTS.filter((f) => activeFaultOf(s, f.target) === f.id && f.causeNodeIds.some((x) => ids.has(x)));
}

/* ---------------- Tests (T) ---------------- */

export interface TestCheck {
    label: string;
    expected: string;
    observed: string;
    pass: boolean;
}

export interface TestResult {
    id: string;
    title: string;
    method: string;
    checks: TestCheck[];
}

export interface FactoryTest {
    id: string;
    title: string;
    nodeIds: string[];
    run: (s: FactoryState) => TestResult;
}

const sec = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const started = () => runFactory(actFactory(initialFactory(), 'fac', 'start-all'), 20000);

export const FACTORY_TESTS: FactoryTest[] = [
    {
        id: 'gate-interlock',
        title: 'Guard door interlock',
        nodeIds: [F.door, F.safetyBoard, ARM, F.robotCell],
        run: () => {
            const s0 = started();
            const s1 = runFactory(actFactory(s0, 'arm', 'gate', true), 1000);
            const s2 = runFactory(actFactory(actFactory(s1, 'arm', 'gate', false), 'arm', 'reset'), 500);
            return {
                id: 'gate-interlock',
                title: 'Guard door interlock',
                method: 'Starts the factory, runs 20 s, opens the cell gate in automatic and runs 1 s, then closes it.',
                checks: [
                    { label: 'Robot running before', expected: 'Running', observed: s0.arm.running ? 'Running' : 'Not running', pass: s0.arm.running },
                    { label: 'Robot after gate opened', expected: 'Stopped, motors off', observed: `${s1.arm.running ? 'Running' : 'Stopped'}, motors ${s1.arm.motors ? 'on' : 'off'}`, pass: !s1.arm.running && !s1.arm.motors },
                    { label: 'Safety circuit after gate closed', expected: 'Closed', observed: s2.arm.gateOpen ? 'Open' : 'Closed', pass: !s2.arm.gateOpen },
                ],
            };
        },
    },
    {
        id: 'light-curtain',
        title: 'Light curtain stop',
        nodeIds: [F.lightCurtain, F.safetyBoard, F.robotCell],
        run: (live) => {
            const s0 = started();
            const s1 = runFactory(actFactory(s0, 'fac', 'curtain', true), 1000);
            const s2 = runFactory(actFactory(s1, 'fac', 'curtain', false), 500);
            const faulty = live.fault === 'curtain-misaligned';
            return {
                id: 'light-curtain',
                title: 'Light curtain stop',
                method: 'Starts the factory, runs 20 s, breaks a beam for 1 s, then clears it. Uses a fresh copy of the factory.',
                checks: [
                    { label: 'Robot after beam broken', expected: 'Stopped, motors off', observed: `${s1.arm.running ? 'Running' : 'Stopped'}, motors ${s1.arm.motors ? 'on' : 'off'}`, pass: !s1.arm.running && !s1.arm.motors },
                    { label: 'Safety circuit after beam cleared', expected: 'Closed', observed: s2.arm.gateOpen ? 'Open' : 'Closed', pass: !s2.arm.gateOpen },
                    { label: 'Live curtain alignment', expected: 'All beams received', observed: faulty ? 'Beams not received (fault active)' : 'All beams received', pass: !faulty },
                ],
            };
        },
    },
    {
        id: 'handshake-run',
        title: 'Conveyor and robot handshake',
        nodeIds: [F.robotCell, F.conveyor, F.photoEye, PLC, ARM, F.outfeed],
        run: () => {
            const s = runFactory(actFactory(initialFactory(), 'fac', 'start-all'), 60000);
            return {
                id: 'handshake-run',
                title: 'Conveyor and robot handshake',
                method: 'Starts the factory and runs 60 s with the handshake and paced infeed on.',
                checks: [
                    { label: 'Parts picked', expected: 'More than 0', observed: String(s.picked), pass: s.picked > 0 },
                    { label: 'Empty picks', expected: '0', observed: String(s.emptyPicks), pass: s.emptyPicks === 0 },
                    { label: 'Conveyor jam alarm', expected: 'Off', observed: s.plc.plc.outputs.JamAlarm ? 'On' : 'Off', pass: !s.plc.plc.outputs.JamAlarm },
                    { label: 'Parts placed', expected: 'Equal to picked, or one less while carrying', observed: `${s.placed} placed, ${s.picked} picked`, pass: s.placed === s.picked || s.placed === s.picked - 1 },
                ],
            };
        },
    },
    {
        id: 'photo-eye',
        title: 'Photo-eye part detection',
        nodeIds: [F.photoEye, F.conveyor, REMOTE_IO],
        run: () => {
            let s = startMachine(initialFactory(), 'plc');
            let at: number | null = null;
            for (let t = 0; t < 30000 && at === null; t += 50) {
                s = runFactory(s, 50);
                if (fieldInputs(s.plc).PartAtExit) at = s.t;
            }
            const later = runFactory(s, 2000);
            return {
                id: 'photo-eye',
                title: 'Photo-eye part detection',
                method: 'Starts the PLC cell alone (no robot) and waits for the first part to reach the exit.',
                checks: [
                    { label: 'PartAtExit input', expected: 'On within 30 s', observed: at === null ? 'Never on' : `On at ${sec(at)}`, pass: at !== null },
                    { label: 'Part held at the exit stopper', expected: 'Still detected 2 s later', observed: fieldInputs(later.plc).PartAtExit ? 'Detected' : 'Not detected', pass: fieldInputs(later.plc).PartAtExit },
                ],
            };
        },
    },
    {
        id: 'camera',
        title: 'Inspection camera trigger',
        nodeIds: [F.camera],
        run: (live) => {
            const s = runFactory(injectFacFault(actFactory(initialFactory(), 'fac', 'start-all'), live.fault === 'ring-light-failed' ? 'ring-light-failed' : null), 30000);
            return {
                id: 'camera',
                title: 'Inspection camera trigger',
                method: `Starts the factory and runs 30 s${live.fault === 'ring-light-failed' ? ' with the live ring light fault' : ''}, counting parts fed and images taken.`,
                checks: [
                    { label: 'Parts fed past the camera', expected: 'More than 0', observed: String(s.fed), pass: s.fed > 0 },
                    { label: 'Images taken', expected: 'More than 0', observed: String(s.images), pass: s.images > 0 },
                ],
            };
        },
    },
    {
        id: 'contact-force',
        title: 'Cobot contact-force check',
        nodeIds: ['tc:M2', 'cobot:M2', F.forceGauge, F.testFixture, F.daq, F.testPc],
        run: (live) => {
            const speed = live.tc.speed;
            const lower = Math.max(5, Math.round(speed / 2));
            const peak = measureContactPeak(speed);
            const peakLow = measureContactPeak(lower);
            return {
                id: 'contact-force',
                title: 'Cobot contact-force check',
                method: `Runs the cobot into the hand at the test cell speed (${speed}%) and at ${lower}%, with separation monitoring off, until it stands still. The set limit triggers the stop; the arm still moves during its stopping time, so the peak is above the limit. Educational demonstration, not a validated measurement: permissible forces come from the application risk assessment.`,
                checks: [
                    { label: 'Protective stop on contact', expected: 'Stops', observed: Number.isFinite(peak) ? 'Stopped' : 'Did not stop', pass: Number.isFinite(peak) },
                    { label: `Peak force at ${speed}%`, expected: `Stop triggered at ${live.tc.forceLimit} N (set limit)`, observed: `${Math.round(peak)} N peak, ${Math.round(peak - live.tc.forceLimit)} N overshoot`, pass: peak >= live.tc.forceLimit },
                    { label: `Peak force at ${lower}%`, expected: 'Lower than at the test speed', observed: `${Math.round(peakLow)} N`, pass: lower === speed || peakLow < peak },
                ],
            };
        },
    },
    {
        id: 'stop-margin',
        title: 'Safety scanner stop margin',
        nodeIds: ['scanner:M7', F.scannerStation],
        run: (live) => {
            const mis = live.scanner.fault === 'field-misconfigured';
            const margin = measureStopMargin(live.scanner.machineMode, mis);
            return {
                id: 'stop-margin',
                title: 'Safety scanner stop margin',
                method: `A person walks towards the machine with field set "${live.scanner.machineMode}"${mis ? ' and the live field configuration fault' : ''}. Measures the distance left when the machine stood still.`,
                checks: [{ label: 'Distance left at standstill', expected: 'More than 0 m', observed: Number.isFinite(margin) ? `${margin.toFixed(2)} m` : 'Not measured', pass: margin > 0 }],
            };
        },
    },
    {
        id: 'amr-obstacle',
        title: 'AMR obstacle stop',
        nodeIds: ['amr:M4'],
        run: () => {
            // The practice person stands in the right aisle of the AMR floor (AMR model OBSTACLES.person).
            const PERSON = { x: 2.5, y: 0 };
            let s = actFactory(startMachine(initialFactory(), 'amr'), 'amr', 'person', true);
            let minGap = Infinity;
            let stoppedAt: number | null = null;
            for (let t = 0; t < 60000 && stoppedAt === null; t += 50) {
                s = runFactory(s, 50);
                minGap = Math.min(minGap, Math.hypot(s.amr.pose.x - PERSON.x, s.amr.pose.y - PERSON.y));
                if (s.amr.blockedMs > 0) stoppedAt = s.t;
            }
            const held = runFactory(s, 1500);
            const s2 = runFactory(actFactory(held, 'amr', 'person', false), 3000);
            return {
                id: 'amr-obstacle',
                title: 'AMR obstacle stop',
                method: 'Puts a person in the right aisle, starts the AMR mission and runs until the robot waits for the blocked path, then removes the person.',
                checks: [
                    { label: 'Robot waits for the blocked path', expected: 'Within 60 s', observed: stoppedAt === null ? 'Never' : `At ${sec(stoppedAt)}`, pass: stoppedAt !== null },
                    { label: 'Speed while blocked', expected: 'Stopped', observed: `${held.amr.v.toFixed(2)} m/s`, pass: Math.abs(held.amr.v) < 0.02 },
                    { label: 'Closest approach (robot centre to person)', expected: 'More than 1 m', observed: `${minGap.toFixed(2)} m`, pass: minGap > 1 },
                    { label: 'After the person left', expected: 'Driving again', observed: `${s2.amr.v.toFixed(2)} m/s`, pass: s2.amr.v > 0.05 },
                ],
            };
        },
    },
    {
        id: 'agv-obstacle',
        title: 'AGV obstacle stop',
        nodeIds: [F.agv, F.agvPath],
        run: () => {
            let s = actFactory(actFactory(initialFactory(), 'fac', 'agv-run', true), 'fac', 'agv-obstacle', true);
            s = runFactory(s, 60000);
            const gap = FACTORY_PRACTICE.agvObstacleAt - s.agv.s;
            const s2 = runFactory(actFactory(s, 'fac', 'agv-obstacle', false), 3000);
            return {
                id: 'agv-obstacle',
                title: 'AGV obstacle stop',
                method: 'Runs the AGV for 60 s with a box on the guide tape, then removes the box.',
                checks: [
                    { label: 'AGV waiting', expected: 'Blocked by the box', observed: s.agv.blocked ? 'Blocked' : 'Not blocked', pass: s.agv.blocked },
                    { label: 'Distance to the box', expected: `At least ${FACTORY_PRACTICE.agvStopDistance - 0.05} m`, observed: `${gap.toFixed(2)} m`, pass: gap >= FACTORY_PRACTICE.agvStopDistance - 0.05 },
                    { label: 'After the box is removed', expected: 'Moving', observed: s2.agv.blocked ? 'Still blocked' : 'Moving', pass: !s2.agv.blocked && s2.agv.s !== s.agv.s },
                ],
            };
        },
    },
    {
        id: 'servo-speed',
        title: 'Servo speed response',
        nodeIds: ['servo:product-servo-motor', F.bench, F.benchServo],
        run: () => {
            const s = runFactory(startMachine(initialFactory(), 'servo'), 3000);
            return {
                id: 'servo-speed',
                title: 'Servo speed response',
                method: 'Powers the bench servo, releases the brake, enables it, commands 600 rpm and runs 3 s.',
                checks: [{ label: 'Speed after 3 s', expected: '600 rpm within 2%', observed: `${Math.round(s.servo.speedRpm)} rpm`, pass: Math.abs(s.servo.speedRpm - 600) <= 12 }],
            };
        },
    },
    {
        id: 'cabinet-interlock',
        title: 'Cabinet door interlock',
        nodeIds: [F.cabinet, F.cabDoor, F.cabMain],
        run: () => {
            const live = actFactory(initialFactory(), 'fac', 'main-switch', true);
            const tryOpen = actFactory(live, 'fac', 'cabinet-door', true);
            const isolated = actFactory(actFactory(live, 'fac', 'main-switch', false), 'fac', 'cabinet-door', true);
            const tryOn = actFactory(isolated, 'fac', 'main-switch', true);
            return {
                id: 'cabinet-interlock',
                title: 'Cabinet door interlock',
                method: 'Tries to open the door with the main switch on, then switches off, opens the door and tries to switch on again.',
                checks: [
                    { label: 'Open door while live', expected: 'Refused', observed: tryOpen.cabinet.doorOpen ? 'Door opened' : 'Refused', pass: !tryOpen.cabinet.doorOpen },
                    { label: 'Open door when isolated', expected: 'Opens', observed: isolated.cabinet.doorOpen ? 'Opens' : 'Refused', pass: isolated.cabinet.doorOpen },
                    { label: 'Switch on with door open', expected: 'Refused', observed: tryOn.cabinet.main ? 'Switched on' : 'Refused', pass: !tryOn.cabinet.main },
                ],
            };
        },
    },
    {
        id: 'gear-ratio',
        title: 'Strain-wave gear ratio',
        nodeIds: [F.bench, F.benchGear, F.benchEncoder],
        run: () => {
            const s = runFactory(actFactory(initialFactory(), 'fac', 'bench-turn', true), 4000);
            const b = benchReadout(s);
            const ratio = b.outputTurns !== 0 ? b.inputTurns / b.outputTurns : NaN;
            return {
                id: 'gear-ratio',
                title: 'Strain-wave gear ratio',
                method: 'Turns the wave generator for 4 s and compares input and output turns.',
                checks: [
                    { label: 'Input turns', expected: 'More than 0', observed: b.inputTurns.toFixed(2), pass: b.inputTurns > 0 },
                    { label: 'Ratio input : output', expected: `-${FACTORY_PRACTICE.benchRatio} (reversed)`, observed: ratio.toFixed(1), pass: Math.abs(ratio + FACTORY_PRACTICE.benchRatio) < 0.01 },
                ],
            };
        },
    },
];

export function testsFor(id: string): FactoryTest[] {
    const ids = new Set(subtreeIds(id));
    return FACTORY_TESTS.filter((t) => t.nodeIds.some((x) => ids.has(x)));
}

/* ---------------- Simulate (S) ---------------- */

export interface SimulateAction {
    label: string;
    apply: (s: FactoryState) => FactoryState;
}

export function simulateFor(node: FactoryNode, s: FactoryState): SimulateAction | null {
    const sub = machineOf(node);
    if (sub) return { label: `Start the ${SUB_SIMS[sub].title.replace(/ operating simulation$/i, '').toLowerCase()} with its normal operating sequence`, apply: (x) => startMachine(x, sub) };
    if (node.kind === 'factory' || node.kind === 'zone' || node.id === F.robotCell) return { label: 'Start every machine in the factory', apply: (x) => actFactory(x, 'fac', 'start-all') };
    const c = controlsFor(node, s).find((x) => x.kind === 'toggle' && ['agv-run', 'bench-turn'].includes(x.id));
    if (c) return { label: c.id === 'agv-run' ? 'Run the AGV on its guide tape' : 'Turn the gear input', apply: (x) => actFactory(x, 'fac', c.id, true) };
    return null;
}

/* ---------------- Availability of the 13 codes ---------------- */

export function availability(node: FactoryNode, s: FactoryState): Record<InteractionCode, Availability> {
    const drawn = isDrawn(node.id);
    const notDrawn = 'Not drawn in the 3D factory: this item is listed in the product hierarchy only.';
    const ctrls = controlsFor(node, s);
    const links = linksFor(node.id);
    const disc = disconnectionsFor(node.id);
    const rep = replaceableFaults(node, s);
    const tests = testsFor(node.id);
    const sim = simulateFor(node, s);
    const faults = faultsFor(node);
    const sub = machineOf(node);
    return {
        V: drawn ? { enabled: true, note: 'Frame the camera on this item.' } : { enabled: false, note: notDrawn },
        R: drawn ? { enabled: true, note: 'Turn the view around this item.' } : { enabled: false, note: notDrawn },
        Z: drawn ? { enabled: true, note: 'Zoom in or out on this item.' } : { enabled: false, note: notDrawn },
        I: drawn ? { enabled: true, note: 'Show only this item and the items below it.' } : { enabled: false, note: notDrawn },
        E: canExplode(node.id) ? { enabled: true, note: 'Pull the parts of this item apart.' } : { enabled: false, note: drawn ? 'This item has no exploded view: its parts are drawn as one assembly.' : notDrawn },
        In: { enabled: true, note: node.screenId ? 'Open the screen and read the live values.' : 'Read the function, location, evidence and live state of this item.' },
        C: ctrls.length ? { enabled: true, note: `${ctrls.length} setting${ctrls.length > 1 ? 's' : ''} you can change.` } : { enabled: false, note: 'This item has no settings in the simulation.' },
        Co: links.length || disc.some((d) => d.isDisconnected(s)) ? { enabled: true, note: disc.some((d) => d.isDisconnected(s)) ? 'Reconnect the link and show the connections.' : `Show ${links.length} connection${links.length > 1 ? 's' : ''} in the 3D view.` } : { enabled: false, note: 'No simulated connections at this item.' },
        D: disc.length ? (disc.every((d) => d.isDisconnected(s)) ? { enabled: false, note: 'Already disconnected. Use Connect to reconnect.' } : { enabled: true, note: disc.map((d) => d.label).join('; ') }) : { enabled: false, note: 'No link here can be disconnected in the simulation.' },
        Rp: rep.length ? { enabled: true, note: `Replace or repair: ${rep.map((f) => f.name).join('; ')}.` } : { enabled: false, note: faults.length ? 'Nothing has failed here. Introduce a fault with Troubleshoot first.' : 'No replaceable failure is simulated for this item.' },
        T: tests.length ? { enabled: true, note: `${tests.length} test${tests.length > 1 ? 's' : ''} you can run on a copy of the factory.` } : { enabled: false, note: 'No simulated test exists for this item.' },
        S: sim ? { enabled: true, note: sim.label + '.' } : { enabled: false, note: sub ? 'Already covered by the machine.' : 'This item has no simulated behaviour of its own.' },
        Tr: faults.length ? { enabled: true, note: `${faults.length} fault${faults.length > 1 ? 's' : ''} to introduce and diagnose.` } : { enabled: false, note: 'No fault is simulated for this item.' },
    };
}

/** Where a node is: the zone and area names on its ancestor path. */
export function locationOf(id: string): string {
    const path = [...ancestorsOf(id), NODE_BY_ID.get(id)].filter((n): n is FactoryNode => !!n);
    const zone = path.find((n) => n.kind === 'zone');
    const area = path.find((n) => n.kind === 'area');
    return [zone?.name, area?.name].filter(Boolean).join(', ') || 'Factory';
}
