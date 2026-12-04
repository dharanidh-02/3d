/**
 * Task 10 Control Logic Lab: the guided PLC projects.
 *
 * Every project has the same logic written twice, as Ladder Logic and as Structured Text,
 * and a scenario: a fixed sequence of input changes with the outputs expected after each. A
 * test runs every scenario in both languages on the engine, so no project is a mock-up.
 *
 * Addresses such as IN-1 are simulated identifiers, not real PLC hardware addresses. Timer
 * presets are Practice simulation values.
 */

import type { InterlockDefinition } from '../engine/interlock';
import type { LadderElement, LadderOutput, LadderProgram, LadderRung } from '../engine/ladder';
import type { Value, VariableDeclaration } from '../engine/program';

export interface ScenarioStep {
    description: string;
    /** Inputs changed before the scans of this step. */
    set?: Record<string, Value>;
    scans: number;
    /** Output values expected after the scans. */
    expect: Record<string, Value>;
}

export interface PlcProject {
    id: string;
    title: string;
    problem: string;
    objective: string;
    requirements: string[];
    expectedBehaviour: string[];
    explanation: string;
    variables: VariableDeclaration[];
    ladder: LadderProgram;
    structuredText: string;
    interlocks: InterlockDefinition[];
    scenario: ScenarioStep[];
    glossaryTermIds: string[];
    /** Learning Paths units this project supports. */
    unitIds: string[];
}

/* ----- compact builders ----- */

let inputs = 0;
let outputs = 0;
let internals = 0;
const startProject = () => {
    inputs = outputs = internals = 0;
};
const input = (name: string, description: string, initial = false): VariableDeclaration => ({ name, type: 'BOOL', kind: 'input', address: `IN-${++inputs}`, description, initial });
const output = (name: string, description: string): VariableDeclaration => ({ name, type: 'BOOL', kind: 'output', address: `OUT-${++outputs}`, description });
const internal = (name: string, type: VariableDeclaration['type'], description: string): VariableDeclaration => ({ name, type, kind: 'internal', address: `M-${++internals}`, description });

/**
 * A rung from text. Each string is one series group; inside it "|" separates parallel
 * branches and "&" separates series elements. "!" marks a normally closed contact and
 * "{...}" a comparison. Example: rung('r1', '...', ['Start | Motor', '!Stop'], [coil('Motor')]).
 */
function rung(id: string, comment: string, groups: string[], outs: Omit<LadderOutput, 'id'>[]): LadderRung {
    let n = 0;
    const element = (text: string): LadderElement => {
        const t = text.trim();
        const eid = `${id}-e${++n}`;
        if (t.startsWith('{')) return { id: eid, kind: 'compare', expression: t.slice(1, -1).trim() };
        return { id: eid, kind: 'contact', variable: t.replace(/^!/, '').trim(), negated: t.startsWith('!') };
    };
    return {
        id,
        comment,
        groups: groups.map((g, gi) => ({ id: `${id}-g${gi + 1}`, branches: g.split('|').map((b, bi) => ({ id: `${id}-g${gi + 1}-b${bi + 1}`, elements: b.split('&').map(element) })) })),
        outputs: outs.map((o, oi) => ({ ...o, id: `${id}-o${oi + 1}` }) as LadderOutput),
    };
}
const coil = (variable: string) => ({ kind: 'coil' as const, variable });
const setCoil = (variable: string) => ({ kind: 'set' as const, variable });
const resetCoil = (variable: string) => ({ kind: 'reset' as const, variable });
const ton = (instance: string, presetMs: number) => ({ kind: 'TON' as const, instance, presetMs });
const tof = (instance: string, presetMs: number) => ({ kind: 'TOF' as const, instance, presetMs });
const ctu = (instance: string, preset: number, resetVariable: string | null) => ({ kind: 'CTU' as const, instance, preset, resetVariable });

const pulse = (name: string, expect: Record<string, Value>, description: string): ScenarioStep[] => [
    { description, set: { [name]: true }, scans: 1, expect: {} },
    { description: `${name} released.`, set: { [name]: false }, scans: 1, expect },
];

/* ----- 1. Motor start/stop ----- */
startProject();
const MOTOR: PlcProject = {
    id: 'motor-start-stop',
    title: 'Motor Start/Stop Control',
    problem: 'A motor is started with a momentary start button and must keep running after the button is released, until stop is pressed.',
    objective: 'Build a seal-in (latching) circuit with a stop and an emergency-stop permissive.',
    requirements: ['Pressing Start runs the motor.', 'The motor keeps running when Start is released.', 'Pressing Stop stops the motor.', 'The motor cannot run unless the emergency-stop input is healthy.', 'The run lamp follows the motor.'],
    expectedBehaviour: ['Start pressed: motor and lamp on.', 'Start released: still on.', 'Stop pressed: off, and it stays off when Stop is released.', 'Emergency stop not healthy: off, even while Start is held.'],
    explanation: 'The motor output is used as a contact in parallel with the start button. Once the motor is on, that contact keeps the rung true, which is why it is called a seal-in. Stop and the emergency-stop input are in series, so either of them breaks the rung.',
    variables: [input('StartButton', 'Start push button (TRUE while pressed)'), input('StopButton', 'Stop push button (TRUE while pressed)'), input('EStopHealthy', 'Emergency-stop input (TRUE when not pressed)', true), output('MotorOutput', 'Motor command'), output('RunLamp', 'Running indicator lamp')],
    ladder: { rungs: [rung('r1', 'Seal-in: start or already running, and not stopped, and emergency stop healthy', ['StartButton | MotorOutput', '!StopButton', 'EStopHealthy'], [coil('MotorOutput')]), rung('r2', 'Run lamp follows the motor', ['MotorOutput'], [coil('RunLamp')])] },
    structuredText: `VAR
    StartButton : BOOL;
    StopButton : BOOL;
    EStopHealthy : BOOL;
    MotorOutput : BOOL;
    RunLamp : BOOL;
END_VAR

(* Seal-in: start, or already running, and no stop *)
IF (StartButton OR MotorOutput) AND NOT StopButton AND EStopHealthy THEN
    MotorOutput := TRUE;
ELSE
    MotorOutput := FALSE;
END_IF;

RunLamp := MotorOutput;
`,
    interlocks: [{ id: 'motor', output: 'MotorOutput', name: 'Motor run permissives', conditions: [{ label: 'Stop button not pressed', expression: 'NOT StopButton' }, { label: 'Emergency stop healthy', expression: 'EStopHealthy' }], note: 'Press Start to run the motor.' }],
    scenario: [
        { description: 'Nothing pressed.', scans: 1, expect: { MotorOutput: false, RunLamp: false } },
        { description: 'Start pressed.', set: { StartButton: true }, scans: 1, expect: { MotorOutput: true, RunLamp: true } },
        { description: 'Start released: the seal-in holds.', set: { StartButton: false }, scans: 2, expect: { MotorOutput: true, RunLamp: true } },
        { description: 'Stop pressed.', set: { StopButton: true }, scans: 1, expect: { MotorOutput: false, RunLamp: false } },
        { description: 'Stop released: stays off.', set: { StopButton: false }, scans: 1, expect: { MotorOutput: false } },
        { description: 'Start pressed again.', set: { StartButton: true }, scans: 1, expect: { MotorOutput: true } },
        { description: 'Emergency stop not healthy while Start is held.', set: { EStopHealthy: false }, scans: 1, expect: { MotorOutput: false, RunLamp: false } },
    ],
    glossaryTermIds: ['plc', 'ladder-logic', 'interlock', 'emergency-stop'],
    unitIds: ['auto-u05'],
};

/* ----- 2. Conveyor ----- */
startProject();
const CONVEYOR: PlcProject = {
    id: 'conveyor-belt',
    title: 'Conveyor Belt Control',
    problem: 'A conveyor runs on command but only with its guard closed, and must stop with an alarm if a part blocks the exit sensor for too long.',
    objective: 'Combine a run latch, a permissive and a timer-based jam alarm.',
    requirements: ['Start latches a run command; Stop clears it.', 'The motor runs only with the run command and the guard closed.', 'If the exit sensor stays blocked for 3 s while the motor runs, a jam alarm is set.', 'The jam alarm clears the run command.', 'The alarm is reset with the reset button once the sensor is clear.'],
    expectedBehaviour: ['Opening the guard stops the motor; closing it lets it run again without a new start.', 'A part at the exit for 3 s sets the jam alarm and stops the motor in the same scan.', 'Reset does nothing while the part is still at the sensor.'],
    explanation: 'The run command is kept separate from the motor output, so a permissive (the guard) can stop the motor without losing the command. The on-delay timer runs only while its rung has power, so a part that passes quickly never reaches the preset. Rung order matters: the jam rungs come before the run latch, so the alarm clears the run command in the scan in which it is set.',
    variables: [input('StartButton', 'Start push button'), input('StopButton', 'Stop push button'), input('GuardClosed', 'Guard switch (TRUE when closed)', true), input('PartAtExit', 'Photoelectric sensor at the conveyor exit'), input('ResetButton', 'Alarm reset push button'), output('ConveyorMotor', 'Conveyor motor command'), output('JamAlarm', 'Jam alarm lamp'), internal('RunCommand', 'BOOL', 'Latched run command'), internal('JamTimer', 'TON', 'Jam detection timer')],
    ladder: {
        rungs: [
            rung('r1', 'Exit sensor blocked while the conveyor is commanded to run', ['RunCommand', 'GuardClosed', 'PartAtExit'], [ton('JamTimer', 3000)]),
            rung('r2', 'Latch the jam alarm', ['JamTimer.Q'], [setCoil('JamAlarm')]),
            rung('r3', 'Reset only when the sensor is clear', ['ResetButton', '!PartAtExit'], [resetCoil('JamAlarm')]),
            rung('r4', 'Run command latch, cleared by Stop or a jam', ['StartButton | RunCommand', '!StopButton', '!JamAlarm'], [coil('RunCommand')]),
            rung('r5', 'Motor needs the run command and the guard closed', ['RunCommand', 'GuardClosed'], [coil('ConveyorMotor')]),
        ],
    },
    structuredText: `VAR
    RunCommand : BOOL;
    JamTimer : TON;
END_VAR

(* The jam is detected first, so the alarm stops the motor in the same scan *)
JamTimer(IN := RunCommand AND GuardClosed AND PartAtExit, PT := T#3s);
IF JamTimer.Q THEN
    JamAlarm := TRUE;
END_IF;
IF ResetButton AND NOT PartAtExit THEN
    JamAlarm := FALSE;
END_IF;

RunCommand := (StartButton OR RunCommand) AND NOT StopButton AND NOT JamAlarm;
ConveyorMotor := RunCommand AND GuardClosed;
`,
    interlocks: [{ id: 'conveyor', output: 'ConveyorMotor', name: 'Conveyor run permissives', conditions: [{ label: 'Run command latched', expression: 'RunCommand' }, { label: 'Guard closed', expression: 'GuardClosed' }, { label: 'No jam alarm', expression: 'NOT JamAlarm' }] }],
    scenario: [
        ...pulse('StartButton', { ConveyorMotor: true, JamAlarm: false }, 'Start pressed.'),
        { description: 'Guard opened.', set: { GuardClosed: false }, scans: 1, expect: { ConveyorMotor: false } },
        { description: 'Guard closed: runs again without a new start.', set: { GuardClosed: true }, scans: 1, expect: { ConveyorMotor: true } },
        { description: 'Part at the exit, just under 3 s.', set: { PartAtExit: true }, scans: 30, expect: { ConveyorMotor: true, JamAlarm: false } },
        { description: 'One more scan: the timer is done, the alarm is set and the motor stops.', scans: 1, expect: { JamAlarm: true, ConveyorMotor: false } },
        { description: 'The alarm stays latched.', scans: 3, expect: { ConveyorMotor: false, JamAlarm: true } },
        { description: 'Reset pressed with the part still there.', set: { ResetButton: true }, scans: 1, expect: { JamAlarm: true } },
        { description: 'Part removed: the reset takes effect.', set: { PartAtExit: false }, scans: 1, expect: { JamAlarm: false, ConveyorMotor: false } },
    ],
    glossaryTermIds: ['plc', 'photoelectric-sensor', 'interlock', 'scan-cycle'],
    unitIds: ['auto-u04', 'auto-u05'],
};

/* ----- 3. Sorting ----- */
startProject();
const SORTING: PlcProject = {
    id: 'object-sorting',
    title: 'Object Detection and Sorting',
    problem: 'Parts pass a sensor station. Metal parts must be diverted, and every part must be counted into batches of five.',
    objective: 'Use an off-delay timer, an up counter and a comparison.',
    requirements: ['A metal part at the station opens the diverter.', 'The diverter stays open for 1 s after the part has left.', 'Every part is counted.', 'A lamp shows the batch is nearly full at four parts and full at five.', 'The count reset button clears the count.'],
    expectedBehaviour: ['The diverter stays on for ten scans after the part leaves, then closes.', 'The counter counts once per part, however long the part stays at the sensor.', 'The batch lamp comes on at the fifth part.'],
    explanation: 'An up counter counts rising edges, so a part that sits in front of the sensor for many scans is still one count. The off-delay timer keeps its output on for the preset after its input goes off, which holds the diverter open while the part travels past.',
    variables: [input('PartSensor', 'Part detection sensor at the station'), input('MetalSensor', 'Inductive proximity sensor (TRUE for a metal part)'), input('CountReset', 'Count reset push button'), output('Diverter', 'Diverter solenoid valve'), output('NearlyFullLamp', 'Batch nearly full lamp'), output('BatchLamp', 'Batch full lamp'), internal('DivertTimer', 'TOF', 'Holds the diverter open'), internal('PartCounter', 'CTU', 'Counts parts')],
    ladder: {
        rungs: [
            rung('r1', 'Metal part present', ['PartSensor', 'MetalSensor'], [tof('DivertTimer', 1000)]),
            rung('r2', 'Diverter follows the off-delay timer', ['DivertTimer.Q'], [coil('Diverter')]),
            rung('r3', 'Count every part', ['PartSensor'], [ctu('PartCounter', 5, 'CountReset')]),
            rung('r4', 'Nearly full at four', ['{PartCounter.CV >= 4}'], [coil('NearlyFullLamp')]),
            rung('r5', 'Full at the preset', ['PartCounter.Q'], [coil('BatchLamp')]),
        ],
    },
    structuredText: `VAR
    DivertTimer : TOF;
    PartCounter : CTU;
END_VAR

DivertTimer(IN := PartSensor AND MetalSensor, PT := T#1s);
Diverter := DivertTimer.Q;

PartCounter(CU := PartSensor, R := CountReset, PV := 5);
NearlyFullLamp := PartCounter.CV >= 4;
BatchLamp := PartCounter.Q;
`,
    interlocks: [],
    scenario: [
        { description: 'A metal part arrives.', set: { PartSensor: true, MetalSensor: true }, scans: 1, expect: { Diverter: true, BatchLamp: false } },
        { description: 'The part leaves: the diverter is held for 1 s.', set: { PartSensor: false, MetalSensor: false }, scans: 10, expect: { Diverter: true } },
        { description: 'One more scan: the diverter closes.', scans: 1, expect: { Diverter: false } },
        ...pulse('PartSensor', { Diverter: false, NearlyFullLamp: false }, 'Second part (not metal).'),
        ...pulse('PartSensor', { NearlyFullLamp: false }, 'Third part.'),
        ...pulse('PartSensor', { NearlyFullLamp: true, BatchLamp: false }, 'Fourth part: nearly full.'),
        ...pulse('PartSensor', { NearlyFullLamp: true, BatchLamp: true }, 'Fifth part: batch full.'),
        ...pulse('CountReset', { NearlyFullLamp: false, BatchLamp: false }, 'Count reset.'),
    ],
    glossaryTermIds: ['plc', 'input-output', 'scan-cycle'],
    unitIds: ['auto-u02', 'auto-u05', 'auto-u10'],
};

/* ----- 4. Tank filling ----- */
startProject();
const TANK: PlcProject = {
    id: 'tank-filling',
    title: 'Tank Filling Control',
    problem: 'A tank is filled automatically between a low and a high level sensor, and its contents are mixed for a short time when it is full.',
    objective: 'Use set and reset coils for a two-level control, and a timer for a timed action.',
    requirements: ['Start latches automatic mode; Stop clears it.', 'Filling starts when the level is below the low sensor.', 'Filling stops at the high sensor or when automatic mode ends.', 'The mixer runs for 2 s when the tank reaches the high level.'],
    expectedBehaviour: ['The fill valve stays open between the low and the high sensor.', 'The valve closes at the high level and does not reopen until the level falls below the low sensor.', 'The mixer stops by itself after 2 s.'],
    explanation: 'With one sensor the valve would chatter around that level. Two sensors with a set and a reset give a band: set below low, reset at high. The reset rung is placed after the set rung, so when both are true in one scan the reset wins.',
    variables: [input('StartButton', 'Start push button'), input('StopButton', 'Stop push button'), input('LevelAboveLow', 'Low level sensor (TRUE when covered)'), input('LevelAtHigh', 'High level sensor (TRUE when covered)'), output('FillValve', 'Fill solenoid valve'), output('MixerMotor', 'Mixer motor command'), internal('AutoMode', 'BOOL', 'Automatic mode latch'), internal('Filling', 'BOOL', 'Filling in progress'), internal('MixTimer', 'TON', 'Mixing time')],
    ladder: {
        rungs: [
            rung('r1', 'Automatic mode latch', ['StartButton | AutoMode', '!StopButton'], [coil('AutoMode')]),
            rung('r2', 'Start filling below the low level', ['AutoMode', '!LevelAboveLow'], [setCoil('Filling')]),
            rung('r3', 'Stop filling at the high level or outside automatic mode', ['LevelAtHigh | !AutoMode'], [resetCoil('Filling')]),
            rung('r4', 'Fill valve', ['Filling'], [coil('FillValve')]),
            rung('r5', 'Mixing time starts at the high level', ['AutoMode', 'LevelAtHigh'], [ton('MixTimer', 2000)]),
            rung('r6', 'Mixer runs until the time is up', ['AutoMode', 'LevelAtHigh', '!MixTimer.Q'], [coil('MixerMotor')]),
        ],
    },
    structuredText: `VAR
    AutoMode : BOOL;
    Filling : BOOL;
    MixTimer : TON;
END_VAR

AutoMode := (StartButton OR AutoMode) AND NOT StopButton;

IF AutoMode AND NOT LevelAboveLow THEN
    Filling := TRUE;
END_IF;
IF LevelAtHigh OR NOT AutoMode THEN
    Filling := FALSE;
END_IF;
FillValve := Filling;

MixTimer(IN := AutoMode AND LevelAtHigh, PT := T#2s);
MixerMotor := AutoMode AND LevelAtHigh AND NOT MixTimer.Q;
`,
    interlocks: [{ id: 'fill', output: 'FillValve', name: 'Fill valve permissives', conditions: [{ label: 'Automatic mode on', expression: 'AutoMode' }, { label: 'Tank not at the high level', expression: 'NOT LevelAtHigh' }], note: 'Filling starts when the level falls below the low sensor.' }],
    scenario: [
        ...pulse('StartButton', { FillValve: true, MixerMotor: false }, 'Start pressed with the tank empty.'),
        { description: 'Level rises past the low sensor: still filling.', set: { LevelAboveLow: true }, scans: 1, expect: { FillValve: true } },
        { description: 'High level reached: valve closes, mixer starts.', set: { LevelAtHigh: true }, scans: 1, expect: { FillValve: false, MixerMotor: true } },
        { description: 'Just under 2 s of mixing.', scans: 19, expect: { MixerMotor: true } },
        { description: 'One more scan: mixing time is up.', scans: 1, expect: { MixerMotor: false } },
        { description: 'Level falls below high: the valve stays closed.', set: { LevelAtHigh: false }, scans: 1, expect: { FillValve: false } },
        { description: 'Level falls below low: filling starts again.', set: { LevelAboveLow: false }, scans: 1, expect: { FillValve: true } },
        { description: 'Stop pressed.', set: { StopButton: true }, scans: 1, expect: { FillValve: false, MixerMotor: false } },
    ],
    glossaryTermIds: ['plc', 'pneumatics', 'closed-loop-control'],
    unitIds: ['auto-u03', 'auto-u05'],
};

/* ----- 5. Traffic signal ----- */
startProject();
const TRAFFIC: PlcProject = {
    id: 'traffic-signal',
    title: 'Traffic Signal Control',
    problem: 'A single signal head must cycle red, green and yellow for fixed times while a run switch is on.',
    objective: 'Build a repeating timed sequence from cascaded timers. The Structured Text version selects the lamp with CASE.',
    requirements: ['Red for 5 s, then green for 4 s, then yellow for 2 s, then repeat.', 'Exactly one lamp is on while the switch is on.', 'All lamps are off when the switch is off.'],
    expectedBehaviour: ['The lamps change in the order red, green, yellow, red.', 'Switching off puts all lamps out on the next scan and restarts the sequence from red.'],
    explanation: 'Each timer starts the next when it finishes. When the last timer finishes it breaks the first rung, which resets the whole chain on the following scan, so the sequence repeats. Red is also held on during that restart scan so that a lamp is always lit.',
    variables: [input('RunSwitch', 'Run selector switch'), output('RedLamp', 'Red lamp'), output('GreenLamp', 'Green lamp'), output('YellowLamp', 'Yellow lamp'), internal('RedTimer', 'TON', 'Red phase time'), internal('GreenTimer', 'TON', 'Green phase time'), internal('YellowTimer', 'TON', 'Yellow phase time')],
    ladder: {
        rungs: [
            rung('r1', 'Red time; the end of yellow restarts the chain', ['RunSwitch', '!YellowTimer.Q'], [ton('RedTimer', 5000)]),
            rung('r2', 'Green time starts when red is done', ['RedTimer.Q'], [ton('GreenTimer', 4000)]),
            rung('r3', 'Yellow time starts when green is done', ['GreenTimer.Q'], [ton('YellowTimer', 2000)]),
            rung('r4', 'Red until its time is done, and during the restart scan', ['RunSwitch', '!RedTimer.Q | YellowTimer.Q'], [coil('RedLamp')]),
            rung('r5', 'Green', ['RedTimer.Q', '!GreenTimer.Q'], [coil('GreenLamp')]),
            rung('r6', 'Yellow', ['GreenTimer.Q', '!YellowTimer.Q'], [coil('YellowLamp')]),
        ],
    },
    structuredText: `VAR
    Phase : INT;
    RedTimer : TON;
    GreenTimer : TON;
    YellowTimer : TON;
END_VAR

RedTimer(IN := RunSwitch AND NOT YellowTimer.Q, PT := T#5s);
GreenTimer(IN := RedTimer.Q, PT := T#4s);
YellowTimer(IN := GreenTimer.Q, PT := T#2s);

(* 0 = red, 1 = green, 2 = yellow *)
Phase := 0;
IF RedTimer.Q THEN
    Phase := 1;
END_IF;
IF GreenTimer.Q THEN
    Phase := 2;
END_IF;
IF YellowTimer.Q THEN
    Phase := 0;
END_IF;

RedLamp := FALSE;
GreenLamp := FALSE;
YellowLamp := FALSE;
CASE Phase OF
    0: RedLamp := RunSwitch;
    1: GreenLamp := TRUE;
    2: YellowLamp := TRUE;
END_CASE;
`,
    interlocks: [],
    scenario: [
        { description: 'Switch off.', scans: 1, expect: { RedLamp: false, GreenLamp: false, YellowLamp: false } },
        { description: 'Switch on: red.', set: { RunSwitch: true }, scans: 1, expect: { RedLamp: true, GreenLamp: false, YellowLamp: false } },
        { description: 'Just under 5 s of red.', scans: 49, expect: { RedLamp: true, GreenLamp: false } },
        { description: 'One more scan: green.', scans: 1, expect: { RedLamp: false, GreenLamp: true, YellowLamp: false } },
        { description: 'Just under 4 s of green.', scans: 39, expect: { GreenLamp: true, YellowLamp: false } },
        { description: 'One more scan: yellow.', scans: 1, expect: { RedLamp: false, GreenLamp: false, YellowLamp: true } },
        { description: 'Just under 2 s of yellow.', scans: 19, expect: { YellowLamp: true } },
        { description: 'One more scan: back to red.', scans: 1, expect: { RedLamp: true, GreenLamp: false, YellowLamp: false } },
        { description: 'The chain has reset: still red.', scans: 5, expect: { RedLamp: true, GreenLamp: false, YellowLamp: false } },
        { description: 'Switch off.', set: { RunSwitch: false }, scans: 1, expect: { RedLamp: false, GreenLamp: false, YellowLamp: false } },
    ],
    glossaryTermIds: ['plc', 'sequential-function-chart', 'structured-text', 'scan-cycle'],
    unitIds: ['auto-u05'],
};

/* ----- 6. Robot cell start permissive ----- */
startProject();
const ROBOT_CELL: PlcProject = {
    id: 'robot-cell-permissive',
    title: 'Robot Cell Start Permissive',
    problem: 'A robot may be enabled only when the cell is in a safe, ready state, and must be disabled at once when any permissive is lost.',
    objective: 'Write a start permissive with several conditions and show why an output is inhibited.',
    requirements: ['Cell start enables the robot only if the robot is at its home position.', 'The enable needs: emergency stop healthy, guard door closed, air pressure present, robot in automatic.', 'Losing any of these, or pressing cell stop, removes the enable.', 'Restoring the condition does not re-enable the robot: a new start is required.', 'A fault lamp shows a lost emergency stop, guard or air pressure.'],
    expectedBehaviour: ['Opening the guard door drops the enable; closing it again leaves the robot disabled until the next start.', 'A start with the robot away from home is refused.', 'Once enabled, the robot may leave home without losing the enable.'],
    explanation: 'Home position is a start condition, not a running condition, so it sits in the same branch as the start button and not in series with the whole rung. The standing permissives are in series, so any one of them breaks the seal-in. In a real cell the emergency stop and guard door are handled by safety-rated hardware; this program only mirrors their state.',
    variables: [
        input('CellStart', 'Cell start push button'),
        input('CellStop', 'Cell stop push button'),
        input('EStopHealthy', 'Emergency-stop state from the safety system (TRUE when healthy)', true),
        input('GuardDoorClosed', 'Guard door state from the safety system (TRUE when closed)', true),
        input('AirPressureOk', 'Air pressure switch', true),
        input('RobotInAuto', 'Robot controller in automatic mode', true),
        input('RobotAtHome', 'Robot at its home position', true),
        output('RobotEnable', 'Robot enable command'),
        output('CellRunningLamp', 'Cell running lamp'),
        output('FaultLamp', 'Cell fault lamp'),
    ],
    ladder: {
        rungs: [
            rung('r1', 'Enable: start at home, or already enabled, and every permissive present', ['CellStart & RobotAtHome | RobotEnable', '!CellStop', 'EStopHealthy', 'GuardDoorClosed', 'AirPressureOk', 'RobotInAuto'], [coil('RobotEnable')]),
            rung('r2', 'Running lamp', ['RobotEnable'], [coil('CellRunningLamp')]),
            rung('r3', 'Fault lamp for a lost safety or air condition', ['!EStopHealthy | !GuardDoorClosed | !AirPressureOk'], [coil('FaultLamp')]),
        ],
    },
    structuredText: `VAR
    Permissives : BOOL;
END_VAR

Permissives := EStopHealthy AND GuardDoorClosed AND AirPressureOk AND RobotInAuto;

IF NOT Permissives OR CellStop THEN
    RobotEnable := FALSE;
ELSIF CellStart AND RobotAtHome THEN
    RobotEnable := TRUE;
END_IF;

CellRunningLamp := RobotEnable;
FaultLamp := NOT EStopHealthy OR NOT GuardDoorClosed OR NOT AirPressureOk;
`,
    interlocks: [
        {
            id: 'robot-enable',
            output: 'RobotEnable',
            name: 'Robot enable permissives',
            conditions: [
                { label: 'Emergency stop healthy', expression: 'EStopHealthy' },
                { label: 'Guard door closed', expression: 'GuardDoorClosed' },
                { label: 'Air pressure present', expression: 'AirPressureOk' },
                { label: 'Robot in automatic', expression: 'RobotInAuto' },
                { label: 'Cell stop not pressed', expression: 'NOT CellStop' },
            ],
            note: 'Press Cell start with the robot at home.',
        },
    ],
    scenario: [
        ...pulse('CellStart', { RobotEnable: true, CellRunningLamp: true, FaultLamp: false }, 'Cell start with everything ready.'),
        { description: 'Guard door opened.', set: { GuardDoorClosed: false }, scans: 1, expect: { RobotEnable: false, FaultLamp: true } },
        { description: 'Guard door closed: still disabled.', set: { GuardDoorClosed: true }, scans: 1, expect: { RobotEnable: false, FaultLamp: false } },
        { description: 'Start with the robot away from home: refused.', set: { RobotAtHome: false, CellStart: true }, scans: 1, expect: { RobotEnable: false } },
        { description: 'Robot back at home while start is held.', set: { RobotAtHome: true }, scans: 1, expect: { RobotEnable: true } },
        { description: 'Robot leaves home during the cycle: the enable holds.', set: { CellStart: false, RobotAtHome: false }, scans: 2, expect: { RobotEnable: true } },
        { description: 'Emergency stop.', set: { EStopHealthy: false }, scans: 1, expect: { RobotEnable: false, CellRunningLamp: false, FaultLamp: true } },
    ],
    glossaryTermIds: ['interlock', 'emergency-stop', 'safety-plc', 'robot-controller', 'robot-cell'],
    unitIds: ['auto-u08', 'eng-u10'],
};

export const PLC_PROJECTS: PlcProject[] = [MOTOR, CONVEYOR, SORTING, TANK, TRAFFIC, ROBOT_CELL];

export function getPlcProject(id: string): PlcProject | undefined {
    return PLC_PROJECTS.find((p) => p.id === id);
}
