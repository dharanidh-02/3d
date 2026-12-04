import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { getPlcProject } from '../../control-logic/data/projects';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { forwardKinematics, withinLimits } from '../../system-simulation/engine/kinematics';
import { toDeg, toRad } from '../../system-simulation/engine/math';
import { GENERIC_SIX_AXIS } from '../../system-simulation/engine/robot';
import { createSimulation, simulationReducer } from '../../system-simulation/engine/simulation';
import { getModuleModes } from '../../ui/modes';
import { getSuggestedQuestions } from '../../ui/tutor';
import {
    ALARM_DEFINITIONS,
    CELL_PLC_PROJECT_TITLE,
    GENERIC_INTERFACE_NOTE,
    MANUAL_JOINT_SPEED,
    MANUAL_LINEAR_SPEED,
    OPERATION_NOTES,
    ROBOT_PROGRAMS,
    SAFETY_NOTICE,
    SIMULATION_DIFFERENCES,
    alarmStatus,
    createMachine,
    filterAlarms,
    getActiveAlarms,
    getCellIo,
    getCellStatus,
    getEnableInterlock,
    getRobotStatus,
    getWorkflow,
    jogBlockers,
    machineReducer,
    robotEnabled,
    startBlockers,
    type AlarmCode,
    type MachineAction,
    type MachineState,
} from '../index';

const ROOT = process.cwd();
const FEATURE = join(ROOT, 'src', 'features', 'robotics', 'machine-operation');
const model = GENERIC_SIX_AXIS;

const apply = (state: MachineState, ...actions: MachineAction[]): MachineState => actions.reduce(machineReducer, state);
/** Advances simulated time in 0.1 s ticks. */
function run(state: MachineState, seconds: number): MachineState {
    let s = state;
    for (let i = 0; i < Math.round(seconds * 10); i++) s = machineReducer(s, { type: 'tick', seconds: 0.1 });
    return s;
}
/** Ticks until the predicate holds (or fails the test after the limit). */
function runUntil(state: MachineState, done: (s: MachineState) => boolean, limitSeconds = 120): MachineState {
    let s = state;
    for (let i = 0; i < limitSeconds * 10 && !done(s); i++) s = machineReducer(s, { type: 'tick', seconds: 0.1 });
    assert.ok(done(s), 'the expected state was not reached in time');
    return s;
}
const auto = (): MachineState => apply(createMachine(), { type: 'set-mode', mode: 'auto' });
const running = (): MachineState => run(apply(auto(), { type: 'start' }), 1);
const atHome = (s: MachineState): boolean => s.robot.joints.every((q, i) => Math.abs(q - model.home[i]) < 1e-6);
const openAlarm = (s: MachineState, code: AlarmCode) => s.alarms.find((a) => a.code === code && a.clearedAtMs === null);
const lastEvent = (s: MachineState): string => s.events[s.events.length - 1]?.message ?? '';
/** Manual-mode recovery: bring the robot home, then select Automatic. */
function recoverToAuto(state: MachineState): MachineState {
    let s = apply(state, { type: 'set-mode', mode: 'manual' }, { type: 'set-enabling', state: 'enabled' });
    for (let i = 0; i < 2000 && !atHome(s); i++) s = machineReducer(s, { type: 'move-home', seconds: 0.1 });
    assert.ok(atHome(s), 'move-home brings the robot home');
    return apply(s, { type: 'set-enabling', state: 'released' }, { type: 'set-mode', mode: 'auto' });
}

describe('Task 11 Machine Operation Lab', () => {
    it('1. starts in a known safe state', () => {
        const s = createMachine();
        assert.equal(s.mode, 'manual');
        assert.equal(s.enabling, 'released');
        assert.equal(s.estopLatched, false);
        assert.equal(s.programState, 'idle');
        assert.equal(s.plc.status, 'running');
        assert.equal(robotEnabled(s), false, 'the robot is not enabled until a start is accepted');
        assert.deepEqual(s.alarms, []);
        assert.ok(atHome(s));
        assert.equal(getCellStatus(s), 'Ready');
        assert.equal(getRobotStatus(s), 'Manual: motion not enabled');
    });

    it('2. operating mode: changes are accepted only when the rules allow', () => {
        let s = auto();
        assert.equal(s.mode, 'auto');
        assert.match(lastEvent(s), /Operating mode set to Automatic/);
        // Automatic cannot be selected with the enabling switch held.
        s = apply(createMachine(), { type: 'set-enabling', state: 'enabled' }, { type: 'set-mode', mode: 'auto' });
        assert.equal(s.mode, 'manual');
        assert.deepEqual(s.refusal, { command: 'mode', reasons: ['Release the enabling switch before selecting Automatic.'] });
        // The mode cannot change under a running or paused program.
        s = machineReducer(running(), { type: 'set-mode', mode: 'manual' });
        assert.equal(s.mode, 'auto');
        assert.equal(s.programState, 'running');
        assert.match(s.refusal!.reasons[0], /running or paused/);
        s = apply(running(), { type: 'pause' }, { type: 'set-mode', mode: 'manual' });
        assert.equal(s.mode, 'auto');
        // Leaving Automatic removes the robot enable (the PLC permissive "robot in automatic" is lost).
        s = apply(running(), { type: 'stop' }, { type: 'set-mode', mode: 'manual' });
        assert.equal(s.mode, 'manual');
        assert.equal(robotEnabled(s), false);
    });

    it('3. enabling switch: motion only in the middle position', () => {
        const base = createMachine();
        for (const position of ['released', 'panic'] as const) {
            const s = apply(base, { type: 'set-enabling', state: position }, { type: 'jog-joint', index: 0, direction: 1, seconds: 0.1 });
            assert.deepEqual(s.robot.joints, base.robot.joints, `${position}: no motion`);
            assert.equal(s.refusal!.command, 'jog');
            assert.ok(openAlarm(s, 'MOTION_INHIBITED'), 'a refused movement raises the motion-inhibited alarm');
        }
        let s = apply(base, { type: 'set-enabling', state: 'enabled' }, { type: 'jog-joint', index: 0, direction: 1, seconds: 0.1 });
        assert.ok(s.robot.joints[0] > base.robot.joints[0]);
        assert.equal(s.refusal, null);
        // Releasing or squeezing fully during a move-home stops it where it is.
        s = apply(base, { type: 'set-enabling', state: 'enabled' });
        for (let i = 0; i < 20; i++) s = machineReducer(s, { type: 'jog-joint', index: 1, direction: -1, seconds: 0.1 });
        const before = s.robot.joints;
        s = apply(s, { type: 'set-enabling', state: 'panic' }, { type: 'move-home', seconds: 0.1 });
        assert.deepEqual(run(s, 1).robot.joints, before);
        assert.match(jogBlockers(s).join(' '), /fully pressed/);
    });

    it('4. joint jog: one joint, reduced speed, inside the limits', () => {
        let s = apply(createMachine(), { type: 'set-enabling', state: 'enabled' });
        const start = s.robot.joints;
        for (let i = 0; i < 10; i++) s = machineReducer(s, { type: 'jog-joint', index: 2, direction: 1, seconds: 0.1 });
        assert.ok(Math.abs(s.robot.joints[2] - start[2] - MANUAL_JOINT_SPEED) < 1e-9, '1 s of jogging moves the joint by the manual speed');
        assert.ok(Math.abs(toDeg(MANUAL_JOINT_SPEED) - 12) < 1e-9);
        assert.ok(MANUAL_JOINT_SPEED < model.nominalJointSpeed, 'manual speed is below the automatic speed');
        s.robot.joints.forEach((q, i) => i !== 2 && assert.equal(q, start[i]));
        assert.equal(s.selectedJoint, 2);
        for (let i = 0; i < 10; i++) s = machineReducer(s, { type: 'jog-joint', index: 2, direction: -1, seconds: 0.1 });
        assert.ok(Math.abs(s.robot.joints[2] - start[2]) < 1e-9);
        // A long frame is capped, and a joint never passes its limit.
        const big = machineReducer(s, { type: 'jog-joint', index: 0, direction: 1, seconds: 60 });
        assert.ok(big.robot.joints[0] - s.robot.joints[0] <= MANUAL_JOINT_SPEED * 0.2 + 1e-9);
        for (let i = 0; i < 2000; i++) s = machineReducer(s, { type: 'jog-joint', index: 1, direction: 1, seconds: 0.2 });
        assert.equal(s.robot.joints[1], model.joints[1].max);
        assert.ok(withinLimits(model, s.robot.joints));
        // Invalid input is ignored.
        assert.equal(machineReducer(s, { type: 'jog-joint', index: 9, direction: 1, seconds: 0.1 }), s);
        assert.equal(machineReducer(s, { type: 'jog-joint', index: 0, direction: 1, seconds: Number.NaN }), s);
    });

    it('5. Cartesian jog: the tool moves along one axis through the existing inverse kinematics', () => {
        let s = apply(createMachine(), { type: 'set-enabling', state: 'enabled' });
        const p0 = forwardKinematics(model, s.robot.joints).position;
        for (let i = 0; i < 10; i++) s = machineReducer(s, { type: 'jog-cartesian', axis: 0, direction: -1, seconds: 0.1 });
        const p1 = forwardKinematics(model, s.robot.joints).position;
        assert.ok(Math.abs(p1[0] - (p0[0] - MANUAL_LINEAR_SPEED)) < 2e-3, `X moved by about the manual linear speed (${p1[0] - p0[0]})`);
        assert.ok(Math.abs(p1[1] - p0[1]) < 2e-3 && Math.abs(p1[2] - p0[2]) < 2e-3, 'Y and Z are held');
        assert.ok(withinLimits(model, s.robot.joints));
        // At the edge of the workspace the tool stops; nothing jumps and the limits hold.
        for (let i = 0; i < 120; i++) s = machineReducer(s, { type: 'jog-cartesian', axis: 2, direction: 1, seconds: 0.2 });
        const top = s.robot.joints;
        s = machineReducer(s, { type: 'jog-cartesian', axis: 2, direction: 1, seconds: 0.2 });
        assert.deepEqual(s.robot.joints, top);
        assert.ok(withinLimits(model, s.robot.joints));
        assert.ok(s.events.some((e) => /cannot move further/.test(e.message)));
    });

    it('6. manual movement is refused in Automatic, and a program is refused in Manual', () => {
        const a = auto();
        for (const action of [{ type: 'jog-joint', index: 0, direction: 1, seconds: 0.1 }, { type: 'jog-cartesian', axis: 0, direction: 1, seconds: 0.1 }, { type: 'move-home', seconds: 0.1 }] as MachineAction[]) {
            const s = machineReducer(a, action);
            assert.deepEqual(s.robot.joints, a.robot.joints);
            assert.ok(s.refusal!.reasons.includes('Jogging is available only in Manual mode.'));
        }
        const m = machineReducer(createMachine(), { type: 'start' });
        assert.equal(m.programState, 'idle');
        assert.deepEqual(m.refusal, { command: 'start', reasons: ['A program runs only in Automatic mode.'] });
        assert.equal(robotEnabled(m), false);
    });

    it('7. the cell is controlled by the Control Logic Lab PLC program, not by a second PLC', () => {
        assert.equal(CELL_PLC_PROJECT_TITLE, getPlcProject('robot-cell-permissive')!.title);
        let s = auto();
        const io = (state: MachineState) => Object.fromEntries(getCellIo(state).map((p) => [p.name, p.value]));
        assert.deepEqual(io(s), { CellStart: false, CellStop: false, EStopHealthy: true, GuardDoorClosed: true, AirPressureOk: true, RobotInAuto: true, RobotAtHome: true, RobotEnable: false, CellRunningLamp: false, FaultLamp: false });
        assert.match(getEnableInterlock(s).reason, /every permissive holds/);
        s = machineReducer(s, { type: 'start' });
        assert.equal(io(s).RobotEnable, true);
        assert.equal(io(s).CellRunningLamp, true);
        assert.equal(io(s).CellStart, false, 'the start command is a pulse');
        const scans = s.plc.scan;
        s = run(s, 1);
        assert.equal(s.plc.scan, scans + 10, 'the PLC scans every 100 ms of simulated time');
        assert.equal(io(s).RobotAtHome, false, 'the robot has left home; the enable is sealed in');
        assert.equal(robotEnabled(s), true);
        // The machine mirrors its conditions to the PLC inputs and obeys the PLC output.
        s = machineReducer(s, { type: 'set-condition', name: 'airPressureOk', value: false });
        assert.equal(io(s).AirPressureOk, false);
        assert.equal(io(s).RobotEnable, false);
        assert.equal(io(s).FaultLamp, true);
        assert.equal(s.programState, 'aborted');
        assert.match(getEnableInterlock(s).reason, /Air pressure present/);
        // The engine reuses the two existing engines: no kinematics or scan logic of its own.
        const source = readFileSync(join(FEATURE, 'engine', 'machine.ts'), 'utf8');
        assert.ok(source.includes("from '../../control-logic/engine/runtime'") && source.includes("from '../../system-simulation/engine/simulation'"));
        assert.ok(!/Math\.(cos|sin|atan2)/.test(source), 'no kinematics is re-implemented');
        assert.ok(!/function (scanOnce|forwardKinematics|compileLadder)/.test(source));
    });

    it('8. start: accepted only in Automatic, at home, with every permissive', () => {
        const cases: [string, (s: MachineState) => MachineState, RegExp][] = [
            ['guard open', (s) => machineReducer(s, { type: 'set-condition', name: 'guardDoorClosed', value: false }), /guard door is open/],
            ['air low', (s) => machineReducer(s, { type: 'set-condition', name: 'airPressureOk', value: false }), /air pressure is low/],
            ['overload', (s) => machineReducer(s, { type: 'set-condition', name: 'overload', value: true }), /motor overload fault is present/],
            ['e-stop', (s) => machineReducer(s, { type: 'press-estop' }), /emergency stop is pressed/],
            ['PLC stopped', (s) => machineReducer(s, { type: 'set-plc-running', running: false }), /PLC is not running/],
        ];
        for (const [name, prepare, reason] of cases) {
            const s = run(machineReducer(prepare(auto()), { type: 'start' }), 2);
            assert.notEqual(s.programState, 'running', name);
            assert.equal(robotEnabled(s), false, name);
            assert.ok(atHome(s), `${name}: the robot did not move`);
            assert.match(s.refusal!.reasons.join(' '), reason, name);
        }
        // Away from home.
        let s = apply(createMachine(), { type: 'set-enabling', state: 'enabled' });
        for (let i = 0; i < 20; i++) s = machineReducer(s, { type: 'jog-joint', index: 0, direction: 1, seconds: 0.1 });
        s = apply(s, { type: 'set-enabling', state: 'released' }, { type: 'set-mode', mode: 'auto' }, { type: 'start' });
        assert.equal(s.programState, 'idle');
        assert.match(startBlockers(s).join(' '), /not at its home position/);
        // Everything ready.
        s = machineReducer(auto(), { type: 'start' });
        assert.equal(s.programState, 'running');
        assert.equal(getCellStatus(s), 'Running');
        assert.equal(s.refusal, null);
    });

    it('9. a program runs its steps through the existing robot motion engine and completes at home', () => {
        for (const program of ROBOT_PROGRAMS) {
            assert.ok(program.steps.length >= 3);
            for (const step of program.steps) assert.ok(withinLimits(model, step.joints), `${program.id}: ${step.label} is inside the joint limits`);
            assert.deepEqual(program.steps[program.steps.length - 1].joints, model.home, `${program.id} ends at home`);
            let s = apply(auto(), { type: 'select-program', id: program.id }, { type: 'start' });
            const seen = new Set<number>();
            let previous = s.robot.joints;
            for (let i = 0; i < 1200 && s.programState === 'running'; i++) {
                s = machineReducer(s, { type: 'tick', seconds: 0.1 });
                seen.add(s.programStep);
                s.robot.joints.forEach((q, j) => assert.ok(Math.abs(q - previous[j]) <= model.nominalJointSpeed * 0.1 + 1e-9, 'no joint exceeds the model speed'));
                previous = s.robot.joints;
            }
            assert.equal(s.programState, 'completed', program.id);
            assert.equal(seen.size, program.steps.length, 'every step was executed');
            assert.ok(atHome(s));
            assert.equal(s.cyclesCompleted, 1);
            assert.match(lastEvent(s), /Program completed/);
            // A completed program does not repeat by itself.
            const later = run(s, 3);
            assert.equal(later.programState, 'completed');
            assert.ok(atHome(later));
            // A second cycle can be started from home.
            assert.equal(machineReducer(later, { type: 'start' }).programState, 'running');
        }
        // Selecting a program is not possible while one runs; unknown ids are ignored.
        const r = running();
        assert.equal(machineReducer(r, { type: 'select-program', id: 'reach-test' }), r);
        assert.equal(machineReducer(auto(), { type: 'select-program', id: 'nope' }).programId, 'pick-and-place');
    });

    it('10. pause, resume, stop and the speed override', () => {
        let s = machineReducer(running(), { type: 'pause' });
        assert.equal(s.programState, 'paused');
        assert.equal(getCellStatus(s), 'Paused');
        const held = s.robot.joints;
        s = run(s, 2);
        assert.deepEqual(s.robot.joints, held, 'a paused robot holds its position');
        assert.equal(robotEnabled(s), true);
        const step = s.programStep;
        s = machineReducer(s, { type: 'start' });
        assert.equal(s.programState, 'running');
        assert.equal(s.programStep, step, 'resume continues the same step');
        assert.match(lastEvent(s), /Program resumed/);
        assert.notDeepEqual(run(s, 0.5).robot.joints, held);
        // Stop ends the program, removes the enable and does not resume.
        s = machineReducer(run(s, 0.5), { type: 'stop' });
        assert.equal(s.programState, 'stopped');
        assert.equal(robotEnabled(s), false);
        const stopped = s.robot.joints;
        assert.deepEqual(run(s, 2).robot.joints, stopped);
        assert.equal(machineReducer(s, { type: 'start' }).programState, 'stopped', 'a restart away from home is refused');
        // Speed override: half speed takes longer.
        const duration = (percent: number) => {
            const done = runUntil(apply(auto(), { type: 'set-speed', percent }, { type: 'start' }), (x) => x.programState === 'completed');
            return done.clockMs;
        };
        assert.ok(duration(50) > duration(100) * 1.5);
        assert.equal(machineReducer(auto(), { type: 'set-speed', percent: 500 }).speedPercent, 100);
        assert.equal(machineReducer(auto(), { type: 'set-speed', percent: 1 }).speedPercent, 25);
        assert.equal(machineReducer(auto(), { type: 'set-speed', percent: Number.NaN }).speedPercent, 100);
    });

    it('11. emergency stop: immediate stop, latched, reset needs release, and nothing restarts', () => {
        let s = machineReducer(running(), { type: 'press-estop' });
        const stoppedAt = s.robot.joints;
        assert.equal(s.estopLatched, true);
        assert.equal(s.programState, 'aborted');
        assert.equal(robotEnabled(s), false);
        assert.equal(s.robot.motionTarget, null);
        assert.equal(getCellStatus(s), 'Emergency stop');
        assert.equal(getRobotStatus(s), 'Stopped by emergency stop');
        assert.equal(openAlarm(s, 'ESTOP')!.severity, 'critical');
        assert.ok(openAlarm(s, 'PROGRAM_STOPPED'));
        assert.deepEqual(run(s, 2).robot.joints, stoppedAt);
        // Reset while the button is pressed is refused.
        s = machineReducer(s, { type: 'reset' });
        assert.equal(s.estopLatched, true);
        assert.deepEqual(s.refusal, { command: 'reset', reasons: ['The emergency stop is still pressed. Release it first.'] });
        // Releasing the button does not clear the stop.
        s = machineReducer(s, { type: 'release-estop' });
        assert.equal(s.estopPressed, false);
        assert.equal(s.estopLatched, true);
        assert.ok(openAlarm(s, 'ESTOP'), 'the alarm stays until reset');
        assert.match(startBlockers(s).join(' '), /has not been reset/);
        assert.equal(machineReducer(s, { type: 'start' }).programState, 'aborted');
        assert.deepEqual(run(s, 2).robot.joints, stoppedAt);
        // Reset clears the latch but never restarts the program or re-enables the robot.
        s = machineReducer(s, { type: 'reset' });
        assert.equal(s.estopLatched, false);
        assert.equal(s.programState, 'idle');
        assert.equal(s.programStep, 0);
        assert.equal(robotEnabled(s), false);
        assert.match(lastEvent(s) + s.events.map((e) => e.message).join(' '), /nothing has been restarted/);
        const after = run(s, 5);
        assert.deepEqual(after.robot.joints, stoppedAt, 'no automatic restart after reset');
        assert.notEqual(after.programState, 'running');
        // The operator must recover deliberately: home in Manual, Automatic, Start.
        assert.equal(machineReducer(s, { type: 'start' }).programState, 'idle', 'start away from home is refused');
        const again = machineReducer(recoverToAuto(s), { type: 'start' });
        assert.equal(again.programState, 'running');
        assert.equal(again.programStep, 0, 'the program starts from its first step');
        // In Manual the emergency stop blocks jogging too.
        const m = apply(createMachine(), { type: 'set-enabling', state: 'enabled' }, { type: 'press-estop' }, { type: 'jog-joint', index: 0, direction: 1, seconds: 0.1 });
        assert.ok(atHome(m));
        assert.match(m.refusal!.reasons.join(' '), /emergency stop is pressed/);
    });

    it('12. guard door interlock: stops Automatic, never resumes by itself, and allows Manual', () => {
        let s = machineReducer(running(), { type: 'set-condition', name: 'guardDoorClosed', value: false });
        assert.equal(s.programState, 'aborted');
        assert.equal(robotEnabled(s), false);
        assert.equal(openAlarm(s, 'INTERLOCK')!.severity, 'high');
        assert.match(s.events.map((e) => e.message).join(' '), /Program aborted: The guard door is open\./);
        const stoppedAt = s.robot.joints;
        s = machineReducer(run(s, 1), { type: 'set-condition', name: 'guardDoorClosed', value: true });
        assert.equal(openAlarm(s, 'INTERLOCK'), undefined, 'the interlock alarm clears with its condition');
        s = run(s, 3);
        assert.equal(s.programState, 'aborted');
        assert.equal(robotEnabled(s), false, 'closing the door does not re-enable the robot');
        assert.deepEqual(s.robot.joints, stoppedAt);
        // Manual mode with the door open: jogging with the enabling switch is allowed, and no interlock alarm.
        const m = apply(createMachine(), { type: 'set-condition', name: 'guardDoorClosed', value: false }, { type: 'set-enabling', state: 'enabled' }, { type: 'jog-joint', index: 0, direction: 1, seconds: 0.1 });
        assert.ok(!atHome(m));
        assert.equal(openAlarm(m, 'INTERLOCK'), undefined);
    });

    it('13. overload fault, air pressure and a stopped PLC', () => {
        // Overload: latched like a trip; removing the fault is not enough.
        let s = machineReducer(running(), { type: 'set-condition', name: 'overload', value: true });
        assert.equal(s.programState, 'aborted');
        assert.equal(getCellStatus(s), 'Fault');
        assert.ok(openAlarm(s, 'OVERLOAD'));
        assert.equal(machineReducer(s, { type: 'reset' }).overloadLatched, true, 'reset is refused while the fault is present');
        s = machineReducer(s, { type: 'set-condition', name: 'overload', value: false });
        assert.equal(s.overloadLatched, true);
        assert.ok(openAlarm(s, 'OVERLOAD'));
        s = machineReducer(s, { type: 'reset' });
        assert.equal(s.overloadLatched, false);
        assert.equal(openAlarm(s, 'OVERLOAD'), undefined);
        assert.notEqual(run(s, 3).programState, 'running');
        // Overload blocks jogging as well.
        const m = apply(createMachine(), { type: 'set-enabling', state: 'enabled' }, { type: 'set-condition', name: 'overload', value: true }, { type: 'jog-joint', index: 0, direction: 1, seconds: 0.1 });
        assert.ok(atHome(m));
        // Air pressure: an alarm in any mode; in Automatic the PLC removes the enable.
        s = machineReducer(createMachine(), { type: 'set-condition', name: 'airPressureOk', value: false });
        assert.equal(openAlarm(s, 'AIR_PRESSURE')!.severity, 'medium');
        // PLC stopped: outputs off, program aborted, start refused; RUN does not restart anything.
        s = machineReducer(running(), { type: 'set-plc-running', running: false });
        assert.equal(s.plc.status, 'stopped');
        assert.equal(s.programState, 'aborted');
        assert.ok(openAlarm(s, 'PLC_STOPPED'));
        assert.equal(getCellStatus(s), 'Fault');
        s = machineReducer(s, { type: 'set-plc-running', running: true });
        assert.equal(openAlarm(s, 'PLC_STOPPED'), undefined);
        assert.equal(robotEnabled(s), false);
        assert.notEqual(run(s, 3).programState, 'running');
    });

    it('14. alarms: active, acknowledged, cleared and historical; acknowledging resolves nothing', () => {
        let s = machineReducer(running(), { type: 'press-estop' });
        const estop = openAlarm(s, 'ESTOP')!;
        assert.equal(alarmStatus(estop), 'active');
        assert.equal(estop.raisedAtMs, s.clockMs);
        assert.ok(estop.id && estop.title && estop.description && estop.trigger);
        // Acknowledge: recorded, and nothing else changes.
        const acked = machineReducer(s, { type: 'acknowledge', id: estop.id });
        assert.equal(alarmStatus(openAlarm(acked, 'ESTOP')!), 'acknowledged');
        assert.equal(acked.estopLatched, true);
        assert.equal(acked.estopPressed, true);
        assert.equal(acked.programState, 'aborted');
        assert.equal(robotEnabled(acked), false);
        assert.deepEqual(acked.robot, s.robot);
        assert.deepEqual(acked.plc, s.plc);
        assert.ok(getActiveAlarms(acked).some((a) => a.code === 'ESTOP'), 'the condition is still present');
        assert.match(startBlockers(acked).join(' '), /emergency stop is pressed/);
        assert.equal(machineReducer(acked, { type: 'acknowledge', id: estop.id }), acked, 'acknowledging twice changes nothing');
        assert.equal(machineReducer(acked, { type: 'acknowledge', id: 'A-999' }), acked);
        // Acknowledged, then the condition is removed: historical.
        s = apply(acked, { type: 'release-estop' }, { type: 'reset' });
        const record = s.alarms.find((a) => a.id === estop.id)!;
        assert.equal(alarmStatus(record), 'historical');
        assert.ok(record.clearedAtMs !== null && record.acknowledgedAtMs !== null);
        // Condition removed before acknowledgement: cleared, still waiting for the operator.
        s = apply(machineReducer(auto(), { type: 'set-condition', name: 'guardDoorClosed', value: false }), { type: 'set-condition', name: 'guardDoorClosed', value: true });
        const interlock = s.alarms.find((a) => a.code === 'INTERLOCK')!;
        assert.equal(alarmStatus(interlock), 'cleared');
        s = machineReducer(s, { type: 'acknowledge-all' });
        assert.equal(alarmStatus(s.alarms.find((a) => a.code === 'INTERLOCK')!), 'historical');
        assert.equal(machineReducer(s, { type: 'acknowledge-all' }), s);
        // The same condition returning raises a new record; history is kept.
        s = machineReducer(s, { type: 'set-condition', name: 'guardDoorClosed', value: false });
        assert.equal(s.alarms.filter((a) => a.code === 'INTERLOCK').length, 2);
        assert.equal(new Set(s.alarms.map((a) => a.id)).size, s.alarms.length);
        // Filters.
        s = machineReducer(s, { type: 'press-estop' });
        assert.deepEqual(filterAlarms(s, { severity: 'critical' }).map((a) => a.code), ['ESTOP']);
        assert.ok(filterAlarms(s, { status: 'historical' }).every((a) => alarmStatus(a) === 'historical'));
        assert.equal(filterAlarms(s, { status: 'historical' }).length, 1);
        assert.deepEqual(filterAlarms(s, { severity: 'high', status: 'active' }).map((a) => a.code), ['INTERLOCK']);
        assert.equal(filterAlarms(s).length, s.alarms.length);
        assert.equal(filterAlarms(s)[0].code, 'ESTOP', 'newest first');
        // Every required alarm type exists.
        assert.deepEqual(ALARM_DEFINITIONS.map((d) => d.code), ['ESTOP', 'INTERLOCK', 'OVERLOAD', 'AIR_PRESSURE', 'PLC_STOPPED', 'PROGRAM_STOPPED', 'MOTION_INHIBITED']);
        for (const severity of ['critical', 'high', 'medium', 'low']) assert.ok(ALARM_DEFINITIONS.some((d) => d.severity === severity));
    });

    it('15. simulated safety conditions cannot be bypassed by ordinary actions', () => {
        const ordinary: MachineAction[] = [
            { type: 'set-mode', mode: 'manual' },
            { type: 'set-mode', mode: 'auto' },
            { type: 'set-enabling', state: 'released' },
            { type: 'set-enabling', state: 'enabled' },
            { type: 'set-enabling', state: 'panic' },
            { type: 'jog-joint', index: 0, direction: 1, seconds: 0.2 },
            { type: 'jog-cartesian', axis: 2, direction: -1, seconds: 0.2 },
            { type: 'move-home', seconds: 0.2 },
            { type: 'select-program', id: 'reach-test' },
            { type: 'start' },
            { type: 'pause' },
            { type: 'stop' },
            { type: 'set-speed', percent: 100 },
            { type: 'acknowledge-all' },
            { type: 'reset' },
            { type: 'set-plc-running', running: false },
            { type: 'set-plc-running', running: true },
            { type: 'set-condition', name: 'airPressureOk', value: true },
            { type: 'select-joint', index: 3 },
            { type: 'tick', seconds: 0.2 },
        ];
        const triples = (check: (s: MachineState, path: string) => void, origin: MachineState, extra: MachineAction[] = []) => {
            const actions = [...ordinary, ...extra];
            for (const a of actions)
                for (const b of actions)
                    for (const c of actions) {
                        const s = run(apply(origin, a, b, c), 0.3);
                        check(s, [a, b, c].map((x) => x.type).join(' > '));
                    }
        };
        // Emergency stop pressed (during a run and at rest): nothing moves, whatever is tried.
        for (const origin of [machineReducer(running(), { type: 'press-estop' }), machineReducer(createMachine(), { type: 'press-estop' })]) {
            triples(
                (s, path) => {
                    assert.deepEqual(s.robot.joints, origin.robot.joints, `moved with the emergency stop pressed: ${path}`);
                    assert.equal(s.estopLatched, true, path);
                    assert.equal(robotEnabled(s), false, path);
                    assert.notEqual(s.programState, 'running', path);
                    assert.ok(openAlarm(s, 'ESTOP'), path);
                },
                origin,
                [{ type: 'set-condition', name: 'guardDoorClosed', value: true }, { type: 'set-condition', name: 'overload', value: false }]
            );
        }
        // Released but not reset: still nothing moves without Reset.
        const released = apply(running(), { type: 'press-estop' }, { type: 'release-estop' });
        triples((s, path) => {
            if (!path.includes('reset')) assert.deepEqual(s.robot.joints, released.robot.joints, `moved before reset: ${path}`);
            assert.notEqual(s.programState, 'running', `restarted after an emergency stop without recovery: ${path}`);
        }, released);
        // Guard door open: no program runs and the PLC never enables the robot.
        const doorOpen = machineReducer(auto(), { type: 'set-condition', name: 'guardDoorClosed', value: false });
        triples((s, path) => {
            assert.notEqual(s.programState, 'running', `program running with the guard open: ${path}`);
            assert.equal(robotEnabled(s), false, path);
        }, doorOpen);
        // Overload present: nothing moves.
        const overloaded = machineReducer(running(), { type: 'set-condition', name: 'overload', value: true });
        triples((s, path) => assert.deepEqual(s.robot.joints, overloaded.robot.joints, `moved with an overload: ${path}`), overloaded);
        // Automatic mode never accepts a manual movement, and motion in Automatic needs the PLC enable.
        triples((s, path) => {
            if (!path.includes('start') && !path.includes('set-mode')) assert.ok(atHome(s), `moved in Automatic without a program: ${path}`);
            if (s.programState === 'running') assert.equal(robotEnabled(s), true, path);
        }, auto());
    });

    it('16. event log: timestamped, ordered, complete and bounded', () => {
        let s = createMachine();
        assert.deepEqual(s.events, []);
        s = run(s, 1.5);
        assert.equal(s.clockMs, 1500);
        s = apply(s, { type: 'set-mode', mode: 'auto' }, { type: 'start' });
        s = machineReducer(run(s, 1), { type: 'press-estop' });
        s = apply(s, { type: 'acknowledge-all' }, { type: 'release-estop' }, { type: 'reset' });
        const text = s.events.map((e) => e.message);
        for (const expected of [/Operating mode set to Automatic/, /Program started: Pick and place cycle/, /Emergency stop pressed/, /Program aborted/, /Alarm raised: Emergency stop activated/, /alarms? acknowledged/, /Emergency stop button released/, /Reset accepted/, /Alarm condition cleared: Emergency stop activated/]) {
            assert.ok(text.some((m) => expected.test(m)), `missing event ${expected}`);
        }
        assert.equal(s.events[0].atMs, 1500);
        for (let i = 1; i < s.events.length; i++) assert.ok(s.events[i].atMs >= s.events[i - 1].atMs);
        assert.deepEqual([...new Set(s.events.map((e) => e.kind))].sort(), ['alarm', 'operation', 'safety']);
        // A held, refused jog is logged once, not once per frame.
        let r = auto();
        const count = r.events.length;
        for (let i = 0; i < 50; i++) r = machineReducer(r, { type: 'jog-joint', index: 0, direction: 1, seconds: 0.016 });
        assert.equal(r.events.filter((e) => /refused/.test(e.message)).length, 1);
        assert.ok(r.events.length <= count + 2);
        // The log is bounded.
        let b = createMachine();
        for (let i = 0; i < 400; i++) b = machineReducer(b, { type: 'set-enabling', state: i % 2 ? 'released' : 'enabled' });
        assert.equal(b.events.length, 300);
    });

    it('17. the guided workflow follows what really happened', () => {
        let s = createMachine();
        const done = (state: MachineState) => getWorkflow(state).filter((w) => w.done).map((w) => w.id);
        assert.equal(getWorkflow(s).length, 10);
        assert.deepEqual(done(s), []);
        s = machineReducer(s, { type: 'set-enabling', state: 'enabled' });
        assert.deepEqual(done(s), ['inspect', 'enabling-held']);
        s = machineReducer(s, { type: 'jog-joint', index: 0, direction: 1, seconds: 0.1 });
        assert.ok(done(s).includes('jogged'));
        // Selecting Automatic away from home does not count.
        let wrong = apply(s, { type: 'set-enabling', state: 'released' }, { type: 'set-mode', mode: 'auto' });
        assert.ok(!done(wrong).includes('auto-selected-at-home'));
        wrong = machineReducer(wrong, { type: 'start' });
        assert.ok(!done(wrong).includes('program-started'), 'a refused start does not count');
        s = recoverToAuto(s);
        assert.ok(done(s).includes('auto-selected-at-home'));
        s = run(machineReducer(s, { type: 'start' }), 1);
        s = machineReducer(s, { type: 'press-estop' });
        assert.ok(done(s).includes('estop-during-run'));
        s = machineReducer(s, { type: 'acknowledge-all' });
        assert.ok(done(s).includes('alarm-acknowledged'));
        assert.ok(!done(machineReducer(s, { type: 'reset' })).includes('reset-after-stop'), 'a refused reset does not count');
        s = apply(s, { type: 'release-estop' }, { type: 'reset' });
        assert.ok(done(s).includes('reset-after-stop'));
        s = machineReducer(recoverToAuto(s), { type: 'start' });
        assert.ok(done(s).includes('restarted-after-reset'));
        s = runUntil(s, (x) => x.programState === 'completed');
        assert.equal(done(s).length, 10);
        // An emergency stop at rest is not "during a run".
        assert.ok(!done(machineReducer(createMachine(), { type: 'press-estop' })).includes('estop-during-run'));
    });

    it('18. reset simulation returns to the initial state; the engine is deterministic', () => {
        const messy = apply(running(), { type: 'press-estop' }, { type: 'set-condition', name: 'airPressureOk', value: false });
        assert.deepEqual(machineReducer(messy, { type: 'reset-simulation' }), createMachine());
        const script = (): MachineState => run(apply(auto(), { type: 'start' }), 4);
        assert.deepEqual(script(), script());
        // The reducer never mutates its input.
        const before = JSON.stringify(messy);
        run(apply(messy, { type: 'release-estop' }, { type: 'reset' }, { type: 'acknowledge-all' }), 1);
        assert.equal(JSON.stringify(messy), before);
    });

    it('19. the robot engine actions added for this lab behave like the rest of that engine', () => {
        const sim = createSimulation(model);
        const target = [10, 50, 40, 0, 45, 0].map(toRad);
        const set = simulationReducer(sim, { type: 'set-joints', joints: target });
        assert.deepEqual(set.joints, target);
        assert.equal(set.status, 'idle');
        assert.equal(simulationReducer(sim, { type: 'set-joints', joints: [0, 0] }), sim);
        assert.equal(simulationReducer(sim, { type: 'set-joints', joints: [0, 0, 0, 0, 0, Number.NaN] }), sim);
        assert.equal(simulationReducer(sim, { type: 'set-joints', joints: [toRad(999), 0, 0, 0, 0, 0] }).joints[0], model.joints[0].max);
        let move = simulationReducer(sim, { type: 'move-to-joints', joints: target });
        assert.equal(move.status, 'playing');
        for (let i = 0; i < 50 && move.status === 'playing'; i++) move = simulationReducer(move, { type: 'tick', seconds: 0.1 });
        assert.equal(move.status, 'completed');
        assert.deepEqual(move.joints, target);
        assert.equal(simulationReducer(sim, { type: 'move-to-joints', joints: model.home }).status, 'completed');
    });

    it('20. content: honest labels, real glossary links, generic interface, no emoji', () => {
        assert.match(SAFETY_NOTICE, /Training simulation only/);
        assert.match(SAFETY_NOTICE, /not a certified safety circuit/);
        assert.match(GENERIC_INTERFACE_NOTE, /does not reproduce any manufacturer/);
        assert.ok(SIMULATION_DIFFERENCES.length >= 6);
        assert.deepEqual(OPERATION_NOTES.map((n) => n.title), ['Teach pendant', 'Operating modes', 'Enabling switch', 'Emergency stop and reset', 'Interlocks and the cell PLC', 'HMI and alarms']);
        const termIds = new Set(GLOSSARY_TERMS.map((t) => t.id));
        for (const n of OPERATION_NOTES) {
            assert.equal(n.evidence, 'Generic');
            assert.ok(n.glossaryTermIds.length > 0);
            for (const id of n.glossaryTermIds) assert.ok(termIds.has(id), `${n.id}: unknown glossary term ${id}`);
        }
        const files = ['content.ts', 'index.ts', ...readdirSync(join(FEATURE, 'engine')).map((f) => join('engine', f)), ...readdirSync(join(FEATURE, 'ui')).map((f) => join('ui', f))];
        const brands = /\b(FANUC|KUKA|ABB|Yaskawa|Motoman|Siemens|Rockwell|Allen-Bradley|Universal Robots|Staubli|Kawasaki|Denso|Omron|Mitsubishi|SmartPad|FlexPendant|iPendant)\b/i;
        for (const f of files) {
            const text = readFileSync(join(FEATURE, f), 'utf8');
            assert.ok(!/\p{Extended_Pictographic}/u.test(text), `${f} contains an emoji`);
            assert.ok(!brands.test(text), `${f} names a manufacturer`);
            assert.ok(!text.includes('@/platform/') || f.startsWith('ui'), `${f}: engine files do not import the platform`);
        }
    });

    it('21. wiring: the page, the registry, the modes and the tutor', () => {
        const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'labs', 'robot-arm', 'page.tsx'), 'utf8');
        assert.ok(page.includes('<ModuleShell moduleId="machine-operation-lab">') && !page.includes('ModulePlaceholder'));
        const mod = DASHBOARD_MODULES.find((m) => m.id === 'machine-operation-lab')!;
        assert.equal(mod.implementation, 'built');
        assert.equal(mod.href, '/labs/robot-arm');
        assert.deepEqual(getModuleModes('machine-operation-lab').map((m) => m.availability), ['available', 'planned', 'available', 'planned', 'planned', 'planned', 'planned']);
        assert.equal(getSuggestedQuestions({ moduleId: 'machine-operation-lab', moduleName: mod.name, mode: 'operate', topic: null } as Parameters<typeof getSuggestedQuestions>[0]).length, 3);
        // The UI exists and drives the engine; it holds no safety logic of its own.
        const ui = readFileSync(join(FEATURE, 'ui', 'MachineOperationLab.tsx'), 'utf8');
        assert.ok(ui.includes('machineReducer') && ui.includes('RobotViewport'));
        assert.ok(!/estopLatched\s*[:=]\s*(true|false)/.test(ui), 'the UI never sets a safety state directly');
        // The AI Tutor has no access to the machine state or its reducer.
        for (const f of ['tutor.ts', 'AITutorPanel.tsx']) {
            const text = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'ui', f), 'utf8');
            assert.ok(!text.includes('machine-operation/') && !text.includes('machineReducer'), `${f} cannot control the simulation`);
        }
        assert.ok(existsSync(join(FEATURE, 'engine', 'programs.ts')));
    });
});
