import type { CompetencyLevelDefinition } from '../schemas/types';

export const COMPETENCY_LEVELS: CompetencyLevelDefinition[] = [
    {
        code: 'L0',
        name: 'Aware',
        description: 'Identifies major robot and automation components and understands foundational terminology.',
        measurableCriteria: 'Names major robot and automation components; passes terminology checks >= 80%.',
    },
    {
        code: 'L1',
        name: 'Explorer',
        description: 'Explains how cell subsystems work and connect; completes guided tours and trace tasks.',
        measurableCriteria: 'Explains subsystem roles and connections; completes guided 3D/component trace tasks.',
    },
    {
        code: 'L2',
        name: 'Operator',
        description: 'Understands safe machine operation via HMI and teach pendant and responds to standard alarms.',
        measurableCriteria: 'Operates simulated cell safely via HMI/pendant; follows LOTO/safety rules; responds to standard alarms.',
    },
    {
        code: 'L3',
        name: 'Practitioner',
        description: 'Configures and programs robots and PLCs, runs simulations, and resolves guided faults.',
        measurableCriteria: 'Configures frames/payload/PLC sequences; runs simulations; diagnoses guided faults.',
    },
    {
        code: 'L4',
        name: 'Job-ready',
        description: 'Completes integrated engineering tasks, solves standard-difficulty faults unaided, and documents findings.',
        measurableCriteria: 'Two Intermediate+ projects, one role simulation passed, three unaided standard faults, documentation rubric >= 70% (demonstrated in simulation).',
    },
    {
        code: 'L5',
        name: 'Advanced',
        description: 'Solves expert-level intermittent faults, designs and optimises systems, and mentors peers.',
        measurableCriteria: 'Solves expert-level faults under constraints; designs and optimises multi-machine cells.',
    },
];
