/**
 * Task 12 Safety & Procedures Lab: the lab reducer. It joins the practice cell (cell.ts) with
 * the scenario engine (scenario.ts) and keeps the scenario outcomes.
 *
 * Every learner action goes through here. In a scenario the action is first applied to a
 * copy of the cell, then judged: an unsafe action is rejected, the cell keeps its state from
 * before the action, and the scenario fails. The user interface cannot skip this check.
 */

import { getScenarioReview, getSafetyScenario, type SafetyScenario } from '../data/scenarios';
import { addEvent, cellReducer, createSafetyCell, type CellAction, type SafetyCellState } from './cell';
import { isVisibleToLearners } from './review';
import { currentStep, evaluateAction, evaluateState, missingCriteria, startRun, type ScenarioRun } from './scenario';

export interface ScenarioOutcome {
    attempts: number;
    completions: number;
    failures: number;
    lastStatus: 'in-progress' | 'completed' | 'failed';
}

export type ScenarioOutcomes = Record<string, ScenarioOutcome>;

export interface LabState {
    cell: SafetyCellState;
    scenarioId: string | null;
    run: ScenarioRun | null;
    outcomes: ScenarioOutcomes;
}

export type LabAction =
    | { type: 'cell'; action: CellAction }
    | { type: 'start-scenario'; scenarioId: string }
    | { type: 'restart-scenario' }
    | { type: 'leave-scenario' }
    | { type: 'reset-simulation' }
    | { type: 'load-outcomes'; outcomes: ScenarioOutcomes };

export function createLab(outcomes: ScenarioOutcomes = {}): LabState {
    return { cell: createSafetyCell(), scenarioId: null, run: null, outcomes };
}

const bump = (outcomes: ScenarioOutcomes, id: string, change: Partial<ScenarioOutcome> & { add?: 'attempts' | 'completions' | 'failures' }): ScenarioOutcomes => {
    const current = outcomes[id] ?? { attempts: 0, completions: 0, failures: 0, lastStatus: 'in-progress' as const };
    const next = { ...current, ...(change.lastStatus ? { lastStatus: change.lastStatus } : {}) };
    if (change.add) next[change.add] += 1;
    return { ...outcomes, [id]: next };
};

function begin(state: LabState, scenario: SafetyScenario): LabState {
    // A scenario always starts from a fresh cell with its own setup applied.
    let cell = scenario.setup.reduce(cellReducer, createSafetyCell());
    cell = { ...cell, events: [], eventCounter: 0, feedback: null, scenarioId: scenario.id };
    cell = addEvent(cell, { category: 'scenario', device: 'Scenario', description: `Scenario started: ${scenario.title}.`, previous: null, current: 'In progress' });
    cell = { ...cell, feedback: { kind: 'info', title: scenario.title, text: `${scenario.description} An unsafe action fails the scenario.` } };
    return { ...state, cell, scenarioId: scenario.id, run: startRun(scenario), outcomes: bump(state.outcomes, scenario.id, { add: 'attempts', lastStatus: 'in-progress' }) };
}

/** Records a change of run status (completed or failed) in the events, the feedback and the outcomes. */
function conclude(state: LabState, scenario: SafetyScenario, before: ScenarioRun, run: ScenarioRun, cell: SafetyCellState): LabState {
    if (before.status === run.status || run.status !== 'completed') return { ...state, cell, run };
    let next = addEvent(cell, { category: 'scenario', device: 'Scenario', description: `Scenario completed: ${scenario.title}.`, previous: 'In progress', current: 'Completed' });
    next = { ...next, feedback: { kind: 'success', title: 'Scenario completed', text: `${scenario.successFeedback} Demonstrated in simulation. Not a licence or authorisation.` } };
    return { ...state, cell: next, run, outcomes: bump(state.outcomes, scenario.id, { add: 'completions', lastStatus: 'completed' }) };
}

export function labReducer(state: LabState, action: LabAction): LabState {
    switch (action.type) {
        case 'load-outcomes':
            return { ...state, outcomes: action.outcomes };
        case 'reset-simulation':
            return createLab(state.outcomes);
        case 'leave-scenario':
            return state.scenarioId ? { ...createLab(state.outcomes) } : state;
        case 'start-scenario': {
            const scenario = getSafetyScenario(action.scenarioId);
            const review = scenario && getScenarioReview(scenario);
            // Content that learners may not see cannot be started, whatever the UI shows.
            if (!scenario || !review || !isVisibleToLearners(review)) return state;
            return begin(state, scenario);
        }
        case 'restart-scenario': {
            const scenario = state.scenarioId ? getSafetyScenario(state.scenarioId) : undefined;
            return scenario ? begin(state, scenario) : state;
        }
        case 'cell': {
            const scenario = state.scenarioId ? getSafetyScenario(state.scenarioId) : undefined;
            const run = state.run;
            const after = cellReducer(state.cell, action.action);
            if (!scenario || !run) return after === state.cell ? state : { ...state, cell: after };

            // Time passing is not a learner action: it is never unsafe and never a step.
            if (action.action.type === 'tick') return conclude(state, scenario, run, evaluateState(scenario, run, after), after);
            // Showing or hiding a field is display only.
            if (action.action.type === 'set-field-visible') return { ...state, cell: after };

            const verdict = evaluateAction(scenario, run, state.cell, action.action, after);
            if (verdict.locked) {
                const cell = { ...state.cell, feedback: { kind: 'unsafe' as const, title: 'Scenario failed', text: `${run.failure?.explanation ?? ''} Restart the scenario to try again.`.trim() } };
                return { ...state, cell };
            }
            if (!verdict.accepted && verdict.unsafe) {
                // The unsafe transition is rejected: the cell stays exactly as it was.
                let cell = addEvent(state.cell, { category: 'scenario', device: 'Scenario', description: `Unsafe action rejected: ${verdict.unsafe.description}`, previous: 'In progress', current: 'Failed' });
                cell = { ...cell, feedback: { kind: 'unsafe', title: 'Unsafe action: scenario failed', text: `${verdict.unsafe.description} ${verdict.unsafe.explanation} The action was not carried out. Restart the scenario to try again.` } };
                return { ...state, cell, run: verdict.run, outcomes: bump(state.outcomes, scenario.id, { add: 'failures', lastStatus: 'failed' }) };
            }
            let cell = after;
            if (verdict.stepCompleted) {
                cell = addEvent(cell, { category: 'scenario', device: 'Scenario', description: `Step done: ${verdict.stepCompleted.instruction}`, previous: `Step ${run.stepIndex + 1}`, current: verdict.run.stepIndex < scenario.steps.length ? `Step ${verdict.run.stepIndex + 1}` : 'All steps done' });
                // A stop explanation from the cell is more useful than the step note; keep it and add the note.
                const note = verdict.stepCompleted.explanation;
                cell = { ...cell, feedback: cell.feedback && cell.feedback !== state.cell.feedback && cell.feedback.kind !== 'info' ? { ...cell.feedback, text: `${cell.feedback.text} ${note}` } : { kind: 'info', title: 'Step done', text: note } };
            }
            return conclude(state, scenario, run, verdict.run, cell);
        }
    }
}

/* ---------------- Views ---------------- */

export interface ScenarioView {
    scenario: SafetyScenario;
    run: ScenarioRun;
    instruction: string | null;
    /** Criteria still missing once every step is done. */
    missing: string[];
}

export function getScenarioView(state: LabState): ScenarioView | null {
    const scenario = state.scenarioId ? getSafetyScenario(state.scenarioId) : undefined;
    if (!scenario || !state.run) return null;
    const allStepsDone = state.run.stepIndex >= scenario.steps.length;
    return { scenario, run: state.run, instruction: currentStep(scenario, state.run)?.instruction ?? null, missing: state.run.status === 'in-progress' && allStepsDone ? missingCriteria(scenario, state.cell).map((c) => c.label) : [] };
}

/* ---------------- Persistence of outcomes (this browser only) ---------------- */

interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

const STORAGE_KEY = 'robotics.safety-procedures.v1.outcomes';
export const OUTCOME_STORAGE_NOTE = 'Scenario results are kept in this browser only. They are not a record of training, a grade or an authorisation.';

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Reads stored outcomes, dropping anything malformed or belonging to an unknown scenario. */
export function parseStoredOutcomes(raw: string | null): ScenarioOutcomes {
    if (!raw) return {};
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        return {};
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const outcomes: ScenarioOutcomes = {};
    for (const [id, value] of Object.entries(data as Record<string, unknown>)) {
        if (!getSafetyScenario(id) || !value || typeof value !== 'object') continue;
        const o = value as Record<string, unknown>;
        if (!isCount(o.attempts) || !isCount(o.completions) || !isCount(o.failures)) continue;
        if (o.lastStatus !== 'in-progress' && o.lastStatus !== 'completed' && o.lastStatus !== 'failed') continue;
        // A stored result can never claim more completions or failures than attempts.
        if (o.completions + o.failures > o.attempts) continue;
        outcomes[id] = { attempts: o.attempts, completions: o.completions, failures: o.failures, lastStatus: o.lastStatus };
    }
    return outcomes;
}

export class BrowserOutcomeStore {
    constructor(private readonly storage: KeyValueStorage | null = typeof window === 'undefined' ? null : window.localStorage) {}
    load(): ScenarioOutcomes {
        return this.storage ? parseStoredOutcomes(this.storage.getItem(STORAGE_KEY)) : {};
    }
    save(outcomes: ScenarioOutcomes): void {
        this.storage?.setItem(STORAGE_KEY, JSON.stringify(outcomes));
    }
    clear(): void {
        this.storage?.removeItem(STORAGE_KEY);
    }
}
