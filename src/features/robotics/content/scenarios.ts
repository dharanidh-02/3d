import type { Scenario } from '@/features/modules/scenarios/types';

/** Industry Scenarios content. Target for Phase 1: 8 cases from research section 10. */
export const SCENARIOS: Scenario[] = [
    {
        id: 'encoder-alarm',
        evidence: 'generic',
        title: 'Axis 3 stops with an encoder alarm',
        level: 'guided',
        brief: 'Night shift: the robot stops mid-cycle with an encoder alarm on axis 3. Production is waiting.',
        clues: [
            { id: 'c1', title: 'Alarm log', text: 'Axis 3 pulse coder communication error, three times this week.' },
            { id: 'c2', title: 'Cable route', text: 'The axis 3 cable rubs on the arm casting at full extension.' },
        ],
        causes: [
            { id: 'cable', text: 'Damaged encoder cable' },
            { id: 'motor', text: 'Failed motor winding' },
        ],
        rootCauseId: 'cable',
        fix: 'Replace the cable and re-route it with a guard.',
        verify: 'Run 50 cycles at full extension with no alarm.',
        roleIds: ['robot-technician'],
    },
];
