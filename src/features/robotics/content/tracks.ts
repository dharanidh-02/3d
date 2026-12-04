import type { Track } from '@/features/modules/learning-paths/types';

/** Learning Paths content. Target for Phase 1: 3 tracks x 10 units, about 150 questions. */
export const TRACKS: Track[] = [
    {
        id: 'robotics-foundations',
        evidence: 'inferred',
        title: 'Robotics foundations',
        summary: 'What an industrial robot is made of and how it moves.',
        units: [
            {
                id: 'what-is-a-joint',
                evidence: 'inferred',
                title: 'What is inside a robot joint',
                body: 'Each joint has a servo motor, a gearbox and an encoder.',
                links: ['/products', '/labs/robot-arm'],
                questions: [
                    {
                        id: 'q1',
                        prompt: 'Which part tells the drive where the joint is?',
                        choices: ['Gearbox', 'Encoder', 'Brake'],
                        answer: 1,
                        explain: 'The encoder measures the shaft angle.',
                    },
                ],
            },
        ],
    },
];
