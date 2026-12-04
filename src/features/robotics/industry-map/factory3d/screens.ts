/**
 * Industry Map 3D factory: the monitoring and engineering screens.
 *
 * Each screen is built only from the factory simulation state. Nothing is invented at display
 * time: a value that is not simulated is not shown. All counts and times are Practice simulation
 * values, and none of this is real plant data.
 */

import { ARM_PROGRAM } from '../../product-teardowns/sector/models/arm';
import { CELL_PROJECT, fieldInputs } from '../../product-teardowns/sector/models/plc';
import { describeRung } from '../../control-logic/engine/ladder';
import { activeAlarms, AGV_LOOP_LENGTH, FAC_FAULTS, FACTORY_PRACTICE, SUB_IDS, SUB_SIMS, type FactoryState } from './simulation';
import { ARM_BASE, ARM_PICK_POINT, ARM_PLACE_POINT, CELL_FENCE, HALL, MOUNTS, PLC_MOUNT, ZONE_RECTS, rectSize } from './layout';
import { F, type ScreenId } from './nodes';

export interface ScreenRow {
    label: string;
    value: string;
    tone?: 'good' | 'warn' | 'bad' | 'muted';
    /** Factory node to go to from this row. */
    nodeId?: string;
}

export interface ScreenSection {
    heading: string;
    rows: ScreenRow[];
}

export interface ScreenView {
    id: ScreenId;
    title: string;
    kind: 'Monitoring' | 'Engineering' | 'Maintenance' | 'Test';
    intro: string;
    sections: ScreenSection[];
    /** Values on this screen are invented teaching numbers. */
    practice: boolean;
    note: string;
}

const on = (v: boolean, a = 'On', b = 'Off') => (v ? a : b);
const sec = (ms: number | null) => (ms === null ? 'Not measured yet' : `${(ms / 1000).toFixed(1)} s`);
const NOTE = 'Educational simulation of a practice factory. It is not an operational digital twin and these are not real plant values.';

export const MACHINE_NAMES: Record<string, string> = {
    arm: 'Robot arm',
    plc: 'PLC cell and conveyor',
    cobot: 'Cobot (assembly station)',
    tc: 'Cobot (test cell)',
    amr: 'AMR',
    scanner: 'Safety scanner station',
    servo: 'Servo motor (workbench)',
};

const MACHINE_NODES: Record<string, string> = {
    arm: 'arm:M1',
    plc: 'plc:M6',
    cobot: 'cobot:M2',
    tc: 'tc:M2',
    amr: 'amr:M4',
    scanner: 'scanner:M7',
    servo: 'servo:product-servo-motor',
};

function machineRows(s: FactoryState): ScreenRow[] {
    const armState = !s.arm.power ? 'Off' : s.arm.trip ? 'Tripped' : s.arm.estop ? 'E-stop' : !s.arm.motors ? 'Motors off' : s.arm.running ? (s.arm.programIndex === 1 && !fieldInputs(s.plc).PartAtExit ? 'Waiting for part' : 'Running') : 'Idle';
    const cob = (c: FactoryState['cobot']) => (!c.power ? 'Off' : c.estop ? 'E-stop' : c.protective ? 'Protective stop' : !c.motors ? 'Brakes on' : c.running ? 'Running' : c.freedrive ? 'Hand guiding' : 'Idle');
    return [
        { label: 'Robot arm', value: armState, tone: s.arm.trip || s.arm.estop ? 'bad' : s.arm.running ? 'good' : 'muted', nodeId: MACHINE_NODES.arm },
        { label: 'PLC cell', value: !s.plc.power ? 'Off' : `CPU ${s.plc.plc.status === 'running' ? 'RUN' : 'STOP'}, belt ${on(s.plc.plc.outputs.ConveyorMotor === true, 'running', 'stopped')}`, tone: s.plc.plc.outputs.JamAlarm ? 'bad' : s.plc.power ? 'good' : 'muted', nodeId: MACHINE_NODES.plc },
        { label: 'Cobot (assembly)', value: cob(s.cobot), tone: s.cobot.protective ? 'warn' : s.cobot.running ? 'good' : 'muted', nodeId: MACHINE_NODES.cobot },
        { label: 'Cobot (test cell)', value: cob(s.tc), tone: s.tc.protective ? 'warn' : 'muted', nodeId: MACHINE_NODES.tc },
        { label: 'AMR', value: !s.amr.power ? 'Off' : s.amr.protective ? 'Protective stop' : s.amr.lost ? 'Lost' : s.amr.mission ? 'On mission' : 'Idle', tone: s.amr.lost ? 'bad' : s.amr.protective ? 'warn' : s.amr.mission ? 'good' : 'muted', nodeId: MACHINE_NODES.amr },
        { label: 'Safety scanner', value: !s.scanner.power ? 'Off' : s.scanner.ossd1 && s.scanner.ossd2 ? 'OSSDs on, machine may run' : 'OSSDs off', tone: s.scanner.lockout ? 'bad' : s.scanner.ossd1 ? 'good' : 'warn', nodeId: MACHINE_NODES.scanner },
        { label: 'Servo (workbench)', value: !s.servo.power ? 'Off' : `${Math.round(s.servo.speedRpm)} rpm`, tone: s.servo.trip ? 'bad' : 'muted', nodeId: MACHINE_NODES.servo },
        { label: 'AGV', value: !s.agv.running ? 'Stopped' : s.agv.blocked ? 'Waiting: obstacle' : 'Running', tone: s.agv.blocked ? 'warn' : s.agv.running ? 'good' : 'muted', nodeId: F.agv },
        { label: 'Electrical cabinet', value: on(s.cabinet.main, 'Live', 'Isolated'), tone: s.cabinet.main ? 'good' : 'muted', nodeId: F.cabinet },
    ];
}

export function buildScreen(id: ScreenId, s: FactoryState): ScreenView {
    const alarms = activeAlarms(s);
    switch (id) {
        case 'scada':
            return { id, title: 'SCADA overview', kind: 'Monitoring', intro: 'The state of every simulated machine. Select a row to go to the machine in the factory.', sections: [{ heading: 'Machines', rows: machineRows(s) }, { heading: 'Alarms', rows: [{ label: 'Active alarms', value: String(alarms.length), tone: alarms.length ? 'bad' : 'good', nodeId: F.scrAlarms }] }], practice: true, note: NOTE };
        case 'alarms':
            return {
                id,
                title: 'Alarm list',
                kind: 'Monitoring',
                intro: 'Active alarms raised by the simulated machines. An alarm clears when its cause is removed.',
                sections: [{ heading: alarms.length ? 'Active alarms' : 'No active alarms', rows: alarms.map((a) => ({ label: a.source, value: a.text, tone: a.tone })) }],
                practice: true,
                note: NOTE,
            };
        case 'robot-status':
            return {
                id,
                title: 'Robot status',
                kind: 'Monitoring',
                intro: 'Mode, motion and counts of the robots, from their simulations.',
                sections: [
                    {
                        heading: 'Robot arm (robot cell)',
                        rows: [
                            { label: 'Mode', value: s.arm.mode === 'auto' ? 'Automatic' : 'Manual', nodeId: MACHINE_NODES.arm },
                            { label: 'Motors', value: on(s.arm.motors), tone: s.arm.motors ? 'good' : 'muted' },
                            { label: 'Program step', value: s.arm.running ? ARM_PROGRAM[s.arm.programIndex].name : 'Not running' },
                            { label: 'Cycles', value: String(s.arm.cycles) },
                            { label: 'Last cycle time', value: sec(s.arm.lastCycleMs) },
                            { label: 'Safety circuit', value: s.arm.gateOpen ? 'Open' : 'Closed', tone: s.arm.gateOpen ? 'bad' : 'good', nodeId: F.lightCurtain },
                        ],
                    },
                    {
                        heading: 'Cobots',
                        rows: [
                            { label: 'Assembly cobot zone', value: s.cobot.zone, nodeId: MACHINE_NODES.cobot },
                            { label: 'Assembly cobot speed', value: `${s.cobot.speed}%` },
                            { label: 'Test cobot peak force', value: `${Math.round(s.tc.peakForce)} N (limit ${s.tc.forceLimit} N)`, nodeId: MACHINE_NODES.tc },
                        ],
                    },
                    {
                        heading: 'Mobile robots',
                        rows: [
                            { label: 'AMR battery', value: `${Math.round(s.amr.battery)}%`, tone: s.amr.battery < 20 ? 'warn' : undefined, nodeId: MACHINE_NODES.amr },
                            { label: 'AMR deliveries', value: String(s.amr.deliveries) },
                            { label: 'AGV position', value: `${s.agv.s.toFixed(1)} m of ${AGV_LOOP_LENGTH.toFixed(1)} m on the tape`, nodeId: F.agv },
                        ],
                    },
                ],
                practice: true,
                note: NOTE,
            };
        case 'plc-monitor': {
            const inputs = fieldInputs(s.plc);
            const outputs = s.plc.plc.outputs;
            return {
                id,
                title: 'PLC monitoring',
                kind: 'Monitoring',
                intro: 'The conveyor PLC: its mode and the inputs and outputs of its last scan. The program is the Control Logic Lab conveyor project.',
                sections: [
                    { heading: 'CPU', rows: [{ label: 'Power', value: on(s.plc.power) }, { label: 'Mode', value: s.plc.plc.status === 'running' ? 'RUN' : 'STOP', tone: s.plc.plc.status === 'running' ? 'good' : 'muted', nodeId: MACHINE_NODES.plc }, { label: 'Scans', value: String(s.plc.plc.scan) }] },
                    { heading: 'Inputs', rows: Object.entries(inputs).map(([k, v]) => ({ label: k, value: v ? '1' : '0', tone: v ? 'good' : 'muted', nodeId: k === 'PartAtExit' ? F.photoEye : undefined })) },
                    { heading: 'Outputs', rows: Object.entries(outputs).map(([k, v]) => ({ label: k, value: v ? '1' : '0', tone: k === 'JamAlarm' && v ? 'bad' : v ? 'good' : 'muted', nodeId: k === 'ConveyorMotor' ? F.conveyor : undefined })) },
                ],
                practice: false,
                note: 'Values come from the Control Logic Lab interpreter running the conveyor program in the factory simulation.',
            };
        }
        case 'production':
            return {
                id,
                title: 'Production',
                kind: 'Monitoring',
                intro: 'Counts kept by the simulation since the factory started. They are practice numbers, not OEE of a real line.',
                sections: [
                    {
                        heading: 'Robot cell',
                        rows: [
                            { label: 'Parts fed', value: String(s.fed), nodeId: F.conveyor },
                            { label: 'Images taken', value: String(s.images), nodeId: F.camera },
                            { label: 'Parts picked', value: String(s.picked), nodeId: MACHINE_NODES.arm },
                            { label: 'Parts placed', value: String(s.placed), nodeId: F.outfeed },
                            { label: 'Empty picks', value: String(s.emptyPicks), tone: s.emptyPicks ? 'warn' : undefined },
                            { label: 'Robot last cycle', value: sec(s.arm.lastCycleMs) },
                        ],
                    },
                    { heading: 'Logistics', rows: [{ label: 'AMR deliveries', value: String(s.amr.deliveries), nodeId: MACHINE_NODES.amr }, { label: 'AGV trips to the rack', value: String(s.agv.trips), nodeId: F.agv }] },
                ],
                practice: true,
                note: NOTE,
            };
        case 'network': {
            const plcUp = s.plc.power;
            const remote = plcUp && s.plc.fault !== 'remote-io-lost';
            const row = (label: string, up: boolean, nodeId?: string, why = 'No power'): ScreenRow => ({ label, value: up ? 'Reachable' : why, tone: up ? 'good' : 'bad', nodeId });
            return {
                id,
                title: 'Network',
                kind: 'Monitoring',
                intro: 'Devices on the practice network and whether they answer. The protocol on each link is not simulated.',
                sections: [
                    {
                        heading: 'Robot cell network',
                        rows: [
                            row('PLC CPU', plcUp, MACHINE_NODES.plc),
                            row('Remote I/O station', remote, 'plc:M6::plc-and-automation-control::remote-io', plcUp ? 'Link lost' : 'No power'),
                            row('Cell HMI', plcUp, 'plc:M6::human-machine-interface::hmi-panel'),
                            row('Industrial Ethernet switch', plcUp, 'plc:M6::communication-and-industrial-networks::industrial-ethernet-switch'),
                            row('Robot controller', s.arm.power, MACHINE_NODES.arm),
                        ],
                    },
                    { heading: 'Plant network', rows: [row('Fleet manager and AMR (Wi-Fi)', s.amr.power, MACHINE_NODES.amr), row('Safety scanner station', s.scanner.power, MACHINE_NODES.scanner), row('Electrical cabinet PLC', s.cabinet.main, F.cabCpu)] },
                ],
                practice: true,
                note: NOTE,
            };
        }
        case 'mes': {
            const qty = FACTORY_PRACTICE.orderQty;
            const done = Math.min(qty, s.placed);
            return {
                id,
                title: 'MES: orders, counts and quality',
                kind: 'Monitoring',
                intro: 'One practice production order, counted from the parts the robot places. The research lists the MES screen as showing orders, counts and quality.',
                sections: [
                    { heading: 'Order', rows: [{ label: 'Order', value: 'Practice order 1 (practice part)' }, { label: 'Quantity', value: String(qty) }, { label: 'Completed', value: String(done), nodeId: F.outfeed }, { label: 'Status', value: done >= qty ? 'Complete' : s.arm.running ? 'In progress' : 'Released, line not running', tone: done >= qty ? 'good' : undefined }] },
                    { heading: 'Quality', rows: [{ label: 'Parts imaged', value: String(s.images), nodeId: F.camera }, { label: 'Quality grading', value: 'Not modelled: no defect detection is simulated' }] },
                ],
                practice: true,
                note: NOTE,
            };
        }
        case 'robot-programming':
            return {
                id,
                title: 'Robot programming',
                kind: 'Engineering',
                intro: 'The robot cell program: practice waypoints in joint angles. The robot is at the highlighted step. Change the program in Product Teardowns or the System Simulation Lab.',
                sections: [
                    {
                        heading: `Program (${s.arm.running ? 'running' : 'stopped'}, override ${s.arm.override}%)`,
                        rows: ARM_PROGRAM.map((p, i) => ({ label: `${i + 1}. ${p.name}${p.grip ? ` (gripper ${p.grip})` : ''}${i === 1 ? ', waits for PartAtExit' : ''}`, value: p.joints.map((j) => `${j}°`).join(', '), tone: s.arm.running && s.arm.programIndex === i ? 'good' : undefined })),
                    },
                ],
                practice: true,
                note: 'Joint angles are Practice simulation values of a generic arm, not a manufacturer program.',
            };
        case 'plc-programming':
            return {
                id,
                title: 'PLC programming',
                kind: 'Engineering',
                intro: 'The conveyor ladder program from the Control Logic Lab, with the live value of each variable. Edit and test ladder logic in the Control Logic Lab.',
                sections: [
                    { heading: 'Rungs', rows: CELL_PROJECT.ladder.rungs.map((r, i) => ({ label: `Rung ${i + 1}: ${r.comment}`, value: describeRung(r) })) },
                    { heading: 'Variables (live)', rows: Object.entries(s.plc.plc.memory).map(([k, v]) => ({ label: k, value: typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v), tone: v === true ? 'good' : undefined })) },
                ],
                practice: false,
                note: 'The program and its values come from the Control Logic Lab interpreter. No second interpreter is used.',
            };
        case 'cad': {
            const r2 = (v: number) => v.toFixed(2);
            const [hw, hd] = rectSize(HALL);
            return {
                id,
                title: 'Layout and design',
                kind: 'Engineering',
                intro: 'The practice layout, in metres. Robot cell positions are computed from the robot kinematics so the conveyor exit is under the gripper at the pick pose.',
                sections: [
                    { heading: 'Hall and zones', rows: [{ label: 'Hall', value: `${hw} m by ${hd} m` }, ...Object.entries(ZONE_RECTS).map(([z, r]) => ({ label: z.replace('zone-', '').replace(/-/g, ' '), value: `${rectSize(r)[0]} m by ${rectSize(r)[1]} m`, nodeId: z }))] },
                    {
                        heading: 'Robot cell (computed)',
                        rows: [
                            { label: 'Robot base', value: `x ${r2(ARM_BASE[0])}, z ${r2(ARM_BASE[2])}`, nodeId: MACHINE_NODES.arm },
                            { label: 'Gripper at pick pose', value: `x ${r2(ARM_PICK_POINT[0])}, y ${r2(ARM_PICK_POINT[1])}, z ${r2(ARM_PICK_POINT[2])}` },
                            { label: 'Gripper at place pose', value: `x ${r2(ARM_PLACE_POINT[0])}, y ${r2(ARM_PLACE_POINT[1])}, z ${r2(ARM_PLACE_POINT[2])}`, nodeId: F.outfeed },
                            { label: 'PLC cell origin', value: `x ${r2(PLC_MOUNT.position[0])}, z ${r2(PLC_MOUNT.position[2])}, turned ${PLC_MOUNT.yawDeg} degrees`, nodeId: F.conveyor },
                            { label: 'Cell fence', value: `${r2(CELL_FENCE.x1 - CELL_FENCE.x0)} m by ${r2(CELL_FENCE.z1 - CELL_FENCE.z0)} m`, nodeId: F.cellFence },
                        ],
                    },
                    { heading: 'Other placements', rows: (['cobot', 'scanner', 'amr', 'tc'] as const).map((k) => ({ label: MACHINE_NAMES[k], value: `x ${r2(MOUNTS[k].position[0])}, z ${r2(MOUNTS[k].position[2])}`, nodeId: MACHINE_NODES[k] })) },
                ],
                practice: true,
                note: 'A practice layout for teaching, not a validated cell design or manufacturer CAD.',
            };
        }
        case 'simulation':
            return {
                id,
                title: 'Simulation',
                kind: 'Engineering',
                intro: 'The factory simulation steps every machine with the same fixed 50 ms tick. Use the play, pause and reset controls above the 3D view.',
                sections: [{ heading: `Simulated time ${(s.t / 1000).toFixed(1)} s`, rows: machineRows(s) }],
                practice: true,
                note: NOTE,
            };
        case 'diagnostics': {
            const faults: ScreenRow[] = [];
            for (const k of SUB_IDS) {
                const f = SUB_SIMS[k].activeFault(s[k]);
                if (f) faults.push({ label: MACHINE_NAMES[k], value: SUB_SIMS[k].faults.find((x) => x.id === f)?.name ?? f, tone: 'bad', nodeId: MACHINE_NODES[k] });
            }
            if (s.fault) faults.push({ label: 'Factory equipment', value: FAC_FAULTS.find((x) => x.id === s.fault)?.name ?? s.fault, tone: 'bad' });
            const events = [...SUB_IDS.flatMap((k) => (s[k] as { events: { t: number; text: string }[] }).events.map((e) => ({ ...e, who: MACHINE_NAMES[k] }))), ...s.events.map((e) => ({ ...e, who: 'Factory' }))].sort((a, b) => b.t - a.t).slice(0, 10);
            return {
                id,
                title: 'Diagnostics',
                kind: 'Engineering',
                intro: 'Faults introduced in Troubleshoot, and the most recent events from every machine.',
                sections: [
                    { heading: faults.length ? 'Active faults' : 'No active faults', rows: faults },
                    { heading: 'Recent events', rows: events.map((e) => ({ label: `${e.who}, ${(e.t / 1000).toFixed(1)} s`, value: e.text })) },
                ],
                practice: true,
                note: NOTE,
            };
        }
        case 'test-bench':
            return {
                id,
                title: 'Test control PC',
                kind: 'Test',
                intro: 'Contact-force test of the cobot in the test cell. Use the Test tool to run it at the current speed. It is an educational demonstration, not a validated measurement and not a collaborative-operation validation.',
                sections: [
                    {
                        heading: 'Settings and last result',
                        rows: [
                            { label: 'Programmed speed', value: `${s.tc.speed}%`, nodeId: 'tc:M2' },
                            { label: 'Force limit', value: `${s.tc.forceLimit} N` },
                            { label: 'Last peak contact force', value: `${Math.round(s.tc.peakForce)} N`, tone: s.tc.peakForce > s.tc.forceLimit ? 'warn' : undefined, nodeId: F.forceGauge },
                        ],
                    },
                ],
                practice: true,
                note: NOTE,
            };
        case 'cmms': {
            const orders = alarms.map((a, i) => ({ label: `Work order ${i + 1}: ${a.source}`, value: a.text, tone: a.tone }));
            return {
                id,
                title: 'CMMS work orders',
                kind: 'Maintenance',
                intro: 'A practice work order is raised for each active alarm. Clear the cause (Troubleshoot, then Replace or repair) and the order closes.',
                sections: [{ heading: orders.length ? 'Open work orders' : 'No open work orders', rows: orders }],
                practice: true,
                note: NOTE,
            };
        }
    }
}
