/**
 * Task 10 Control Logic Lab: learning notes and the statement of what the lab supports.
 * General engineering teaching text (evidence: Generic), linked to existing Glossary terms.
 */

import type { EvidenceLabel } from '../../industry-map/schemas/explorer';

export interface PlcNote {
    id: string;
    title: string;
    text: string;
    tryIt: string;
    glossaryTermIds: string[];
    evidence: EvidenceLabel;
}

export const PLC_NOTES: PlcNote[] = [
    { id: 'fundamentals', evidence: 'Generic', title: 'PLC fundamentals', text: 'A PLC is an industrial controller that reads inputs, runs a control program and sets outputs, over and over. It replaced panels of hard-wired relays, which is why its classic language looks like a relay diagram.', tryIt: 'Run the motor project and toggle the start input.', glossaryTermIds: ['plc', 'industrial-automation'] },
    { id: 'architecture', evidence: 'Generic', title: 'PLC architecture', text: 'A PLC has a processor, memory for the program and its variables, and input and output modules that connect it to sensors and actuators. The program never touches the field devices directly: it works on a copy of the inputs and an image of the outputs.', tryIt: 'Compare the input panel with the input snapshot of the last scan.', glossaryTermIds: ['plc', 'input-output'] },
    { id: 'scan-cycle', evidence: 'Generic', title: 'Scan cycle', text: 'Each scan reads all inputs, executes the program once from top to bottom, then writes all outputs. An input that changes during a scan is seen by the next scan, and an output changes only at the end of a scan.', tryIt: 'Use "Scan once" and watch the scan number, the snapshots and the outputs change together.', glossaryTermIds: ['scan-cycle', 'plc'] },
    { id: 'ladder', evidence: 'Generic', title: 'Ladder Logic', text: 'A rung is true when power can flow from the left rail to the coil. Contacts in series act as AND; parallel branches act as OR. A normally closed contact passes power when its variable is FALSE.', tryIt: 'Add a parallel branch to a rung and see when the rung has power.', glossaryTermIds: ['ladder-logic', 'iec-61131-3'] },
    { id: 'structured-text', evidence: 'Generic', title: 'Structured Text', text: 'Structured Text writes the same logic as statements: assignments, IF and CASE. It suits calculations and sequences that would be long in ladder. Both languages here run on the same engine and give the same result for the same logic.', tryIt: 'Switch a project between the two languages and run the same scenario.', glossaryTermIds: ['structured-text', 'iec-61131-3'] },
    { id: 'digital-io', evidence: 'Generic', title: 'Digital inputs and outputs', text: 'A digital input is one of two states, such as a button pressed or a sensor covered. A digital output switches a device such as a motor contactor, a valve or a lamp. Each has a name and an address in the controller.', tryIt: 'Read the I/O list of a project, then change an input and find the output it affects.', glossaryTermIds: ['input-output', 'photoelectric-sensor'] },
    { id: 'timers-counters', evidence: 'Generic', title: 'Timers and counters', text: 'An on-delay timer turns its output on after its input has been on for the preset time. An off-delay timer keeps its output on for the preset time after its input goes off. An up counter counts rising edges and turns its output on at the preset count.', tryIt: 'In the sorting project, hold the part sensor on for several scans and check that it counts once.', glossaryTermIds: ['plc', 'scan-cycle'] },
    { id: 'interlocks', evidence: 'Generic', title: 'Interlocks', text: 'An interlock is a condition that must be true before an action is allowed. Process interlocks prevent a wrong machine action. A function that protects people is a safety function and must be built from safety-rated devices, not from ordinary program logic.', tryIt: 'In the robot cell project, open the guard door and read why the enable is inhibited.', glossaryTermIds: ['interlock', 'safety-plc', 'emergency-stop'] },
    { id: 'troubleshooting', evidence: 'Generic', title: 'PLC troubleshooting', text: 'Start from the output that is wrong and work back along its rung: which contact is not passing power, and is that input really in the state you expect? Then check the device and its wiring. A step that waits for a signal should have a timeout so that a stuck sequence raises an alarm.', tryIt: 'Stop an output with one input, then find the open contact from the power-flow colours alone.', glossaryTermIds: ['interlock', 'input-output', 'plc'] },
];

export const STANDARDS_NOTICE = 'This lab uses an educational subset inspired by IEC 61131-3. It is not a conforming implementation of the standard and has not been validated against it.';

export const ST_SUPPORTED = ['VAR ... END_VAR declarations of BOOL, INT, REAL, TIME, TON, TOF and CTU', 'Assignment with :=', 'IF, ELSIF, ELSE, END_IF', 'CASE ... OF with whole-number labels and ELSE', 'Timer and counter calls with named inputs, for example T1(IN := Start, PT := T#5s)', 'NOT, AND, OR, XOR, comparisons, + - * / MOD and brackets', 'TRUE, FALSE, numbers and TIME values such as T#500ms', 'Comments with (* *) and //'];

export const ST_NOT_SUPPORTED = ['FOR, WHILE and REPEAT loops', 'Arrays, structures and strings', 'Functions and user function blocks', 'Other data types and VAR_INPUT / VAR_OUTPUT sections', 'Case-insensitive variable names (names are case-sensitive here)'];

export const RUNTIME_SIMPLIFICATIONS = ['One program in one task with a fixed simulated scan time.', 'Timers advance by the simulated scan time, so a preset is reached on a whole scan.', 'No retentive memory, forcing or interrupts.', 'A runtime error (for example division by zero) puts the PLC in FAULT with all outputs off.'];
