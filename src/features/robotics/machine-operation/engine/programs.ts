/**
 * Task 11 Machine Operation Lab: the robot programs the cell can run. A program is a list of
 * joint-space waypoints for the System Simulation Lab's generic six-axis model; the last
 * step returns to home. Positions are Practice simulation values.
 */

import { toRad } from '../../system-simulation/engine/math';
import { GENERIC_SIX_AXIS } from '../../system-simulation/engine/robot';

export interface ProgramStep {
    label: string;
    /** Joint angles in radians. */
    joints: number[];
}

export interface RobotProgram {
    id: string;
    name: string;
    description: string;
    steps: ProgramStep[];
}

const step = (label: string, degrees: number[]): ProgramStep => ({ label, joints: degrees.map(toRad) });
const HOME: ProgramStep = { label: 'Return to home', joints: [...GENERIC_SIX_AXIS.home] };

export const ROBOT_PROGRAMS: RobotProgram[] = [
    {
        id: 'pick-and-place',
        name: 'Pick and place cycle',
        description: 'Moves to a pick position on one side, lifts, moves to a place position on the other side and returns home.',
        steps: [
            step('Move above the pick position', [-40, 55, 30, 0, 50, 0]),
            step('Lower to the pick position', [-40, 38, 45, 0, 62, 0]),
            step('Lift the part', [-40, 55, 30, 0, 50, 0]),
            step('Move above the place position', [50, 55, 30, 0, 50, 0]),
            step('Lower to the place position', [50, 38, 45, 0, 62, 0]),
            step('Retreat', [50, 55, 30, 0, 50, 0]),
            HOME,
        ],
    },
    {
        id: 'reach-test',
        name: 'Reach test',
        description: 'A short test move: reach forward, turn the wrist and return home.',
        steps: [step('Reach forward', [0, 35, 40, 0, 60, 0]), step('Turn the wrist', [0, 35, 40, 60, 60, 90]), HOME],
    },
];

export function getRobotProgram(id: string): RobotProgram | undefined {
    return ROBOT_PROGRAMS.find((p) => p.id === id);
}
