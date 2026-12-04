import type { ContentBase } from '../types';

/** Capstone: one job end to end, station by station, then a debrief (Phase 2). */
export type CapstoneStation = { id: string; title: string; task: string; /** what the learner hands in */ deliverable: string };

export type Capstone = ContentBase & {
    title: string;
    brief: string;
    stations: CapstoneStation[];
    debrief: string;
};
