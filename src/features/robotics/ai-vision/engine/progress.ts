/**
 * Task 17 AI & Vision Lab: what the learner has done, kept in this browser. Pure functions
 * plus a small storage class. Nothing is counted that the learner did not do.
 */

import { GRASP_SCENARIOS, evaluateGrasp, getGraspScenario } from './grasp';
import { SYNTHETIC_IMAGES, getSyntheticImage } from './synthetic';

export interface LabProgress {
    /** Submitted vision experiments, by image. */
    experiments: Record<string, { attempts: number; correct: number; lastObservation: string }>;
    /** Grasp sequences watched to the end. */
    watched: string[];
    /** Was the outcome predicted correctly, by scenario (first answer only). */
    predictions: Record<string, boolean>;
    /** Was a working change found for a failing grasp, by scenario (first answer only). */
    fixes: Record<string, boolean>;
    /** Was a holding grasp point chosen (first answer only). */
    graspPoint: boolean | null;
}

export type ProgressAction =
    | { type: 'load'; progress: LabProgress }
    | { type: 'experiment'; imageId: string; correct: boolean; observation: string }
    | { type: 'watched'; scenarioId: string }
    | { type: 'prediction'; scenarioId: string; correct: boolean }
    | { type: 'fix'; scenarioId: string; correct: boolean }
    | { type: 'grasp-point'; correct: boolean }
    | { type: 'clear' };

export const emptyProgress = (): LabProgress => ({ experiments: {}, watched: [], predictions: {}, fixes: {}, graspPoint: null });

export function progressReducer(state: LabProgress, action: ProgressAction): LabProgress {
    switch (action.type) {
        case 'load':
            return action.progress;
        case 'clear':
            return emptyProgress();
        case 'experiment': {
            if (!getSyntheticImage(action.imageId)) return state;
            const before = state.experiments[action.imageId] ?? { attempts: 0, correct: 0, lastObservation: '' };
            return { ...state, experiments: { ...state.experiments, [action.imageId]: { attempts: before.attempts + 1, correct: before.correct + (action.correct ? 1 : 0), lastObservation: action.observation.slice(0, 500) } } };
        }
        case 'watched':
            return !getGraspScenario(action.scenarioId) || state.watched.includes(action.scenarioId) ? state : { ...state, watched: [...state.watched, action.scenarioId] };
        case 'prediction':
            return !getGraspScenario(action.scenarioId) || action.scenarioId in state.predictions ? state : { ...state, predictions: { ...state.predictions, [action.scenarioId]: action.correct } };
        case 'fix':
            return !getGraspScenario(action.scenarioId) || action.scenarioId in state.fixes ? state : { ...state, fixes: { ...state.fixes, [action.scenarioId]: action.correct } };
        case 'grasp-point':
            return state.graspPoint !== null ? state : { ...state, graspPoint: action.correct };
    }
}

export interface ProgressSummary {
    experimentsDone: number;
    experimentsTotal: number;
    experimentsCorrect: number;
    scenariosWatched: number;
    scenariosTotal: number;
    activitiesDone: number;
    activitiesTotal: number;
    activitiesCorrect: number;
    status: 'Not started' | 'In progress' | 'All activities done';
}

/** Scenarios whose grasp fails: the ones that have a "what would fix it" activity. */
export const FAILING_SCENARIO_IDS = GRASP_SCENARIOS.filter((s) => !evaluateGrasp(s).success).map((s) => s.id);

export function summarise(progress: LabProgress): ProgressSummary {
    const experiments = Object.values(progress.experiments);
    const answers = [...Object.values(progress.predictions), ...Object.values(progress.fixes), ...(progress.graspPoint === null ? [] : [progress.graspPoint])];
    const activitiesTotal = GRASP_SCENARIOS.length + FAILING_SCENARIO_IDS.length + 1;
    const done = experiments.length + progress.watched.length + answers.length;
    const all = experiments.length === SYNTHETIC_IMAGES.length && progress.watched.length === GRASP_SCENARIOS.length && answers.length === activitiesTotal;
    return { experimentsDone: experiments.length, experimentsTotal: SYNTHETIC_IMAGES.length, experimentsCorrect: experiments.filter((e) => e.correct > 0).length, scenariosWatched: progress.watched.length, scenariosTotal: GRASP_SCENARIOS.length, activitiesDone: answers.length, activitiesTotal, activitiesCorrect: answers.filter(Boolean).length, status: done === 0 ? 'Not started' : all ? 'All activities done' : 'In progress' };
}

/** Reads stored progress and keeps only what is well formed and refers to things that exist. */
export function parseStoredProgress(raw: string | null): LabProgress {
    const out = emptyProgress();
    if (!raw) return out;
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        return out;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
    const d = data as Record<string, unknown>;
    const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
    const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
    for (const [id, value] of Object.entries(record(d.experiments))) {
        const e = record(value);
        if (getSyntheticImage(id) && count(e.attempts) && count(e.correct) && e.attempts > 0 && e.correct <= e.attempts) out.experiments[id] = { attempts: e.attempts, correct: e.correct, lastObservation: typeof e.lastObservation === 'string' ? e.lastObservation.slice(0, 500) : '' };
    }
    if (Array.isArray(d.watched)) out.watched = [...new Set(d.watched.filter((id): id is string => typeof id === 'string' && !!getGraspScenario(id)))];
    for (const [id, value] of Object.entries(record(d.predictions))) if (getGraspScenario(id) && typeof value === 'boolean') out.predictions[id] = value;
    for (const [id, value] of Object.entries(record(d.fixes))) if (FAILING_SCENARIO_IDS.includes(id) && typeof value === 'boolean') out.fixes[id] = value;
    if (typeof d.graspPoint === 'boolean') out.graspPoint = d.graspPoint;
    return out;
}

interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

const STORAGE_KEY = 'robotics.ai-vision.v1.progress';
export const PROGRESS_STORAGE_NOTE = 'Progress is kept in this browser only. It is not a record of training, a grade or an authorisation.';

export class BrowserProgressStore {
    constructor(private readonly storage: KeyValueStorage | null = typeof window === 'undefined' ? null : window.localStorage) {}
    load(): LabProgress {
        return this.storage ? parseStoredProgress(this.storage.getItem(STORAGE_KEY)) : emptyProgress();
    }
    save(progress: LabProgress): void {
        this.storage?.setItem(STORAGE_KEY, JSON.stringify(progress));
    }
    clear(): void {
        this.storage?.removeItem(STORAGE_KEY);
    }
}
