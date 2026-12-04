import type { ContentBase } from '../types';

export type GlossaryTerm = ContentBase & {
    term: string;
    /** Plain-words meaning, 1-2 sentences. */
    meaning: string;
    /** Other spellings or abbreviations ('PLC', 'programmable logic controller'). */
    aliases?: string[];
    /** Related term ids. */
    see?: string[];
};
