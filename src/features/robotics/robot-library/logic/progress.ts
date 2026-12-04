/**
 * Robotics Model Library: practice progress per robot, kept in the browser. Every finished
 * activity is recorded with the help it used, so independent and assisted completions stay apart.
 * A completion is assisted when any hint, extra help or Show Answer was used.
 */

export type Activity = 'guided' | 'independent' | 'disassemble' | 'identify' | 'reconstruct';

export const ACTIVITY_LABEL: Record<Activity, string> = {
    guided: 'Guided assembly',
    independent: 'Independent assembly',
    disassemble: 'Disassembly',
    identify: 'Component identification',
    reconstruct: 'Reconstruction',
};

export interface HelpUsage {
    hints: number;
    /** Extra help: attachment location shown, orientation and connections explained. */
    extraHelp: number;
    answers: number;
}

export interface ActivityRecord extends HelpUsage {
    activity: Activity;
    completedAt: string;
    assisted: boolean;
    mistakes: number;
    /** 0-100 practice score. */
    score: number;
    detail?: string;
}

export const NO_HELP: HelpUsage = { hints: 0, extraHelp: 0, answers: 0 };

export const isAssisted = (h: HelpUsage) => h.hints + h.extraHelp + h.answers > 0;

/** Practice score: a mistake costs 4, a hint 2, extra help 3, a shown answer 8. Not an assessment. */
export function practiceScore(mistakes: number, h: HelpUsage): number {
    return Math.max(0, Math.min(100, 100 - mistakes * 4 - h.hints * 2 - h.extraHelp * 3 - h.answers * 8));
}

const key = (robotId: string) => `robotics.robot-library.progress.v1.${robotId}`;
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; list: ActivityRecord[] }>();

export function loadProgress(robotId: string): ActivityRecord[] {
    let raw: string | null = null;
    try {
        raw = window.localStorage.getItem(key(robotId));
    } catch {
        raw = null;
    }
    const hit = cache.get(robotId);
    if (hit && hit.raw === raw) return hit.list;
    let list: ActivityRecord[] = [];
    try {
        const v = raw ? JSON.parse(raw) : [];
        if (Array.isArray(v)) list = v.filter((r) => r && typeof r.activity === 'string');
    } catch {
        list = [];
    }
    cache.set(robotId, { raw, list });
    return list;
}

export function recordActivity(robotId: string, rec: Omit<ActivityRecord, 'completedAt' | 'assisted'>): ActivityRecord {
    const full: ActivityRecord = { ...rec, assisted: isAssisted(rec), completedAt: new Date().toISOString() };
    const list = [full, ...loadProgress(robotId)].slice(0, 40);
    try {
        window.localStorage.setItem(key(robotId), JSON.stringify(list));
    } catch {
        // Storage blocked: the record lasts for this page only.
        cache.set(robotId, { raw: null, list });
    }
    listeners.forEach((l) => l());
    return full;
}

export function subscribeProgress(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export interface ActivitySummary {
    activity: Activity;
    independent: number;
    assisted: number;
    best: ActivityRecord | null;
}

export function summariseProgress(list: ActivityRecord[]): ActivitySummary[] {
    return (Object.keys(ACTIVITY_LABEL) as Activity[]).map((a) => {
        const mine = list.filter((r) => r.activity === a);
        const best = mine.reduce<ActivityRecord | null>((b, r) => (!b || (!r.assisted && b.assisted) || (r.assisted === b.assisted && r.score > b.score) ? r : b), null);
        return { activity: a, independent: mine.filter((r) => !r.assisted).length, assisted: mine.filter((r) => r.assisted).length, best };
    });
}
