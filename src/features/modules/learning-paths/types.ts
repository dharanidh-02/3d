import type { ContentBase } from '../types';

/** Learning Paths: tracks of units with questions (research section 5). */
export type Question = {
    id: string;
    prompt: string;
    choices: string[];
    /** Index into choices. */
    answer: number;
    explain: string;
};

export type Unit = ContentBase & {
    title: string;
    /** Short lesson text (markdown allowed). */
    body: string;
    /** Labs, products or scenarios to open from this unit (sector-relative hrefs: '/labs/<lab-id>'). */
    links?: string[];
    questions: Question[];
};

export type Track = ContentBase & {
    title: string;
    summary: string;
    /** Role ids this track prepares for. */
    roleIds?: string[];
    units: Unit[];
};
