import type { ContentBase } from '../types';

/**
 * Industry Scenarios: detective fault cases (research section 10 and 16).
 * Flow: Failure -> Symptoms -> Data -> Diagnosis -> Root cause -> Fix -> Verify.
 * The answer (rootCauseId) is checked on the server, never shown in the page code.
 */
export type Clue = { id: string; title: string; /** what the learner sees: an alarm text, a reading, a log line */ text: string; /** true = points away from the real cause */ misleading?: boolean };

export type Scenario = ContentBase & {
    title: string;
    level: 'guided' | 'standard' | 'expert';
    /** What the learner is told at the start. */
    brief: string;
    clues: Clue[];
    /** Possible causes the learner picks from. */
    causes: { id: string; text: string }[];
    rootCauseId: string;
    fix: string;
    /** How to prove the fix worked. */
    verify: string;
    roleIds?: string[];
};
