import type { Role } from '@/features/modules/roles/types';

/** Role Explorer content: the 22 core roles plus the ecosystem roles from research section 4. */
export const ROLES: Role[] = [
    {
        id: 'robot-technician',
        evidence: 'inferred',
        title: 'Robot maintenance technician',
        coverage: 'core',
        family: 'Operations and maintenance',
        does: 'Keeps robot cells running: daily checks, fault finding, part swaps and recovery after a stop.',
        skills: ['Reading alarms', 'Teach pendant basics', 'Safe cell entry', 'Encoder and servo checks'],
        labs: ['/labs/robot-arm', '/scenarios'],
    },
];
