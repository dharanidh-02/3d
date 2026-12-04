/**
 * Task 6 Learning Paths: progress saved in this browser.
 *
 * The platform has no sign-in or learner database yet. Until it does, progress is kept in
 * the browser's local storage under one device learner, and both Learning Paths and the
 * Dashboard read it through the same store. It is not shared between devices or browsers.
 */

import { emptyLearnerState } from './progress';
import type { LearningStateStore } from './service';
import type { LearnerLearningState } from './types';

export const DEVICE_LEARNER_ID = 'this-device';
export const DEVICE_STORAGE_NOTE = 'Progress is saved in this browser only. The platform has no sign-in yet, so it is not shared with other devices.';
const KEY_PREFIX = 'robotics.learning-paths.v1.';

interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Returns a usable state, or null when the stored value is missing or malformed. */
export function parseStoredState(raw: string | null, learnerId: string): LearnerLearningState | null {
    if (!raw) return null;
    try {
        const v = JSON.parse(raw) as Partial<LearnerLearningState>;
        if (!v || v.learnerId !== learnerId || !Array.isArray(v.records) || !isStringArray(v.startedUnitIds) || !Array.isArray(v.history)) return null;
        const recordsOk = v.records.every(
            (r) => r && typeof r.pathId === 'string' && r.learnerId === learnerId && isStringArray(r.completedModuleIds) && isStringArray(r.completedTopicIds) && isStringArray(r.completedActivityIds) && Array.isArray(r.assessmentResults)
        );
        if (!recordsOk) return null;
        return { ...emptyLearnerState(learnerId), ...v, activePathId: typeof v.activePathId === 'string' ? v.activePathId : null } as LearnerLearningState;
    } catch {
        return null;
    }
}

export class BrowserLearningStateStore implements LearningStateStore {
    constructor(private readonly storage: KeyValueStorage | null = typeof window === 'undefined' ? null : window.localStorage) {}

    load(learnerId: string): LearnerLearningState | null {
        if (!this.storage) return null;
        return parseStoredState(this.storage.getItem(KEY_PREFIX + learnerId), learnerId);
    }

    save(state: LearnerLearningState): void {
        if (!this.storage) throw new Error('Progress cannot be saved: browser storage is not available.');
        this.storage.setItem(KEY_PREFIX + state.learnerId, JSON.stringify(state));
    }
}
