/**
 * Task 11 Machine Operation Lab: guided explanations and the list of simplifications.
 * General engineering teaching text (evidence: Generic). Each note links to existing
 * Glossary terms where one exists.
 */

import type { EvidenceLabel } from '../industry-map/schemas/explorer';

export interface OperationNote {
    id: string;
    title: string;
    text: string;
    /** What to try in the lab to see it. */
    tryIt: string;
    glossaryTermIds: string[];
    evidence: EvidenceLabel;
}

export const OPERATION_NOTES: OperationNote[] = [
    { id: 'teach-pendant', evidence: 'Generic', title: 'Teach pendant', text: 'The teach pendant is the hand-held unit used to jog the robot, select programs and read status and alarms. This lab shows a generic pendant; it does not reproduce any manufacturer’s screens.', tryIt: 'Open each pendant page and find where the joint angles, the tool position and the I/O are shown.', glossaryTermIds: ['teach-pendant', 'robot-controller'] },
    { id: 'operating-modes', evidence: 'Generic', title: 'Operating modes', text: 'In Manual mode a person moves the robot at reduced speed from the pendant. In Automatic mode the robot runs its program and nobody is inside the cell. The mode decides which commands are accepted.', tryIt: 'Try to jog in Automatic mode, then try to start a program in Manual mode, and read the refusal reasons.', glossaryTermIds: ['manual-reduced-speed'] },
    { id: 'enabling-switch', evidence: 'Generic', title: 'Enabling switch', text: 'The enabling switch has three positions. Motion is permitted only in the middle position. Letting go or squeezing fully both stop the robot, because a person in danger may do either.', tryIt: 'Hold a jog button and change the switch to Released or Fully pressed: the motion stops at once.', glossaryTermIds: ['enabling-switch', 'jogging'] },
    { id: 'emergency-stop', evidence: 'Generic', title: 'Emergency stop and reset', text: 'An emergency stop removes motion and stays in effect after the button is released. A separate, deliberate Reset is needed, and Reset only makes the cell ready: it must never start motion by itself.', tryIt: 'Press the emergency stop during a program, release it, press Reset and check that nothing moves until you start again.', glossaryTermIds: ['emergency-stop', 'stop-category'] },
    { id: 'interlocks', evidence: 'Generic', title: 'Interlocks and the cell PLC', text: 'The cell PLC enables the robot only when its permissives are present: emergency stop healthy, guard door closed, air pressure present and the robot in automatic. Losing one removes the enable and a new start is required.', tryIt: 'Open the guard door while a program runs, close it again and see that the program does not resume.', glossaryTermIds: ['interlock', 'plc', 'robot-cell', 'safety-plc'] },
    { id: 'hmi-alarms', evidence: 'Generic', title: 'HMI and alarms', text: 'The HMI shows the state of the cell and its alarms. Acknowledging an alarm records that the operator has seen it. It does not remove the cause: the alarm clears only when its condition is gone.', tryIt: 'Acknowledge an emergency-stop alarm while the button is still pressed and read its status.', glossaryTermIds: ['hmi'] },
];

/** How this training simulation differs from a real robot cell. Shown in the lab and in the report. */
export const SIMULATION_DIFFERENCES: string[] = [
    'Every safety state here is a software variable. A real cell uses safety-rated devices, wiring and a validated safety controller.',
    'The enabling switch is selected with buttons. A real one is held by hand and its positions are monitored by safety hardware.',
    'The emergency stop halts the simulated arm instantly. A real stop follows a defined stop category and the arm takes time and distance to stop.',
    'Manual speed, jog steps, program positions and timing are Practice simulation values, not limits taken from a standard.',
    'Only Manual (reduced speed) and Automatic are modelled. Manual high speed, tool and user frames and payload are not.',
    'Cartesian jogging moves the tool position only; tool orientation is not held constant.',
    'The overload fault is injected by a switch. No motor current or temperature is calculated.',
];

export const GENERIC_INTERFACE_NOTE = 'A generic teaching interface. It does not reproduce any manufacturer’s pendant, controller or HMI.';
