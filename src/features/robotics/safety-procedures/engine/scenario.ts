/**
 * Task 12 Safety & Procedures Lab: the scenario engine. Pure and generic: it knows nothing
 * about robots or safety devices. A scenario supplies the state type S and the action type A.
 *
 * Rule: any unsafe step fails the scenario. An unsafe action is rejected (the caller keeps
 * the state from before it), the run becomes "failed" and stays failed; a failed run can
 * never be completed. It has to be started again.
 *
 * The shared engine folder src/features/engines/procedure-safety is still a README. This
 * file is written without sector words in its types so that it can move there with the
 * lead's approval.
 */

export interface ScenarioStep<S, A> {
    id: string;
    instruction: string;
    /** True when this action, taken from `before` and leading to `after`, is the expected one. */
    expects: (before: S, action: A, after: S) => boolean;
    /** Shown when the step has been done. */
    explanation: string;
}

export interface UnsafeRule<S, A> {
    id: string;
    /** What the unsafe action is, in the learner's words. */
    description: string;
    violates: (before: S, action: A, after: S) => boolean;
    /** Why it is unsafe in this scenario. */
    explanation: string;
}

export interface CompletionCriterion<S> {
    id: string;
    label: string;
    holds: (state: S) => boolean;
}

export interface ScenarioDefinition<S, A> {
    id: string;
    title: string;
    topicId: string;
    description: string;
    objectives: string[];
    /** What the simulation looks like when the scenario starts. */
    initialState: string;
    /** Actions applied to a fresh simulation before the learner starts. */
    setup: A[];
    steps: ScenarioStep<S, A>[];
    unsafeRules: UnsafeRule<S, A>[];
    /** Conditions that must all hold, after the last step, for the scenario to be complete. */
    completion: CompletionCriterion<S>[];
    successFeedback: string;
    /** The content-review record that decides whether learners may see this scenario. */
    reviewContentId: string;
}

export type RunStatus = 'in-progress' | 'completed' | 'failed';

export interface ScenarioFailure {
    ruleId: string;
    description: string;
    explanation: string;
    /** The step the learner was on. */
    stepId: string | null;
}

export interface ScenarioRun {
    scenarioId: string;
    status: RunStatus;
    /** Index of the step the learner is on; equals the number of steps when all are done. */
    stepIndex: number;
    completedStepIds: string[];
    failure: ScenarioFailure | null;
    /** Learner actions evaluated so far (accepted or rejected). */
    actionCount: number;
}

export function startRun<S, A>(definition: ScenarioDefinition<S, A>): ScenarioRun {
    return { scenarioId: definition.id, status: 'in-progress', stepIndex: 0, completedStepIds: [], failure: null, actionCount: 0 };
}

export const currentStep = <S, A>(definition: ScenarioDefinition<S, A>, run: ScenarioRun): ScenarioStep<S, A> | null => (run.status === 'in-progress' ? (definition.steps[run.stepIndex] ?? null) : null);

/** Completion criteria that do not hold in this state. */
export function missingCriteria<S, A>(definition: ScenarioDefinition<S, A>, state: S): CompletionCriterion<S>[] {
    return definition.completion.filter((c) => !c.holds(state));
}

export interface Verdict<S, A> {
    run: ScenarioRun;
    /** False: the caller must discard `after` and keep `before`. */
    accepted: boolean;
    unsafe: UnsafeRule<S, A> | null;
    stepCompleted: ScenarioStep<S, A> | null;
    /** The run was already failed, so the action was not evaluated. */
    locked: boolean;
}

/** Marks the run completed when every step is done and every criterion holds. Never revives a failed run. */
export function evaluateState<S, A>(definition: ScenarioDefinition<S, A>, run: ScenarioRun, state: S): ScenarioRun {
    if (run.status !== 'in-progress' || run.stepIndex < definition.steps.length) return run;
    return missingCriteria(definition, state).length === 0 ? { ...run, status: 'completed' } : run;
}

/**
 * Evaluates one learner action. `after` is the state the simulation would move to.
 * Unsafe rules are checked first, so an action that is both expected and unsafe fails.
 */
export function evaluateAction<S, A>(definition: ScenarioDefinition<S, A>, run: ScenarioRun, before: S, action: A, after: S): Verdict<S, A> {
    if (run.scenarioId !== definition.id) throw new Error(`Run ${run.scenarioId} does not belong to scenario ${definition.id}.`);
    if (run.status === 'failed') return { run, accepted: false, unsafe: null, stepCompleted: null, locked: true };
    const counted: ScenarioRun = { ...run, actionCount: run.actionCount + 1 };
    if (run.status === 'completed') return { run: counted, accepted: true, unsafe: null, stepCompleted: null, locked: false };

    const unsafe = definition.unsafeRules.find((rule) => rule.violates(before, action, after)) ?? null;
    if (unsafe) {
        const failure: ScenarioFailure = { ruleId: unsafe.id, description: unsafe.description, explanation: unsafe.explanation, stepId: definition.steps[run.stepIndex]?.id ?? null };
        return { run: { ...counted, status: 'failed', failure }, accepted: false, unsafe, stepCompleted: null, locked: false };
    }

    const step = definition.steps[run.stepIndex];
    if (step && step.expects(before, action, after)) {
        const advanced: ScenarioRun = { ...counted, stepIndex: run.stepIndex + 1, completedStepIds: [...run.completedStepIds, step.id] };
        return { run: evaluateState(definition, advanced, after), accepted: true, unsafe: null, stepCompleted: step, locked: false };
    }
    return { run: evaluateState(definition, counted, after), accepted: true, unsafe: null, stepCompleted: null, locked: false };
}

/** Progress in whole percent, for display. */
export function runProgress<S, A>(definition: ScenarioDefinition<S, A>, run: ScenarioRun): number {
    if (run.status === 'completed') return 100;
    return definition.steps.length ? Math.floor((run.stepIndex / definition.steps.length) * 100) : 0;
}

/** Structural check of a scenario definition. Returns the problems found. */
export function validateScenario<S, A>(definition: ScenarioDefinition<S, A>): string[] {
    const problems: string[] = [];
    if (!definition.id || !definition.title) problems.push('A scenario needs an id and a title.');
    if (!definition.steps.length) problems.push(`${definition.id}: no steps.`);
    if (!definition.unsafeRules.length) problems.push(`${definition.id}: no unsafe-action rules.`);
    if (!definition.completion.length) problems.push(`${definition.id}: no completion criteria.`);
    if (!definition.objectives.length) problems.push(`${definition.id}: no learning objectives.`);
    if (!definition.reviewContentId) problems.push(`${definition.id}: no content-review record.`);
    const ids = [...definition.steps.map((s) => s.id), ...definition.unsafeRules.map((r) => r.id), ...definition.completion.map((c) => c.id)];
    if (new Set(ids).size !== ids.length) problems.push(`${definition.id}: duplicate step, rule or criterion id.`);
    return problems;
}
