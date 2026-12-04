/**
 * Task 12 Safety & Procedures Lab: gated procedure content (robot-cell entry, lockout/tagout).
 *
 * This file contains NO procedure. It defines the shape that reviewed training material must
 * have, the gate that keeps it from learners until it is approved (review.ts), and the way
 * an approved procedure is run through the scenario engine: steps are confirmed in order,
 * and a step out of order or with a required condition missing fails the walkthrough.
 */

import { isRobotEnabled, isRunning, type SafetyCellState } from './cell';
import { REVIEW_STATUS_LABEL, isVisibleToLearners, unavailableNotice, type ReviewRecord } from './review';
import { evaluateAction, startRun, type ScenarioDefinition, type ScenarioRun, type Verdict } from './scenario';

/** Simulation conditions that a reviewed procedure step may require. Names of states, not instructions. */
export const CELL_CONDITIONS: Record<string, { label: string; holds: (cell: SafetyCellState) => boolean }> = {
    'cycle-not-running': { label: 'The cycle is not running', holds: (cell) => !isRunning(cell) },
    'robot-enable-off': { label: 'The cell PLC does not enable the robot', holds: (cell) => !isRobotEnabled(cell) },
    'emergency-stop-latched': { label: 'An emergency stop is latched', holds: (cell) => cell.machine.estopLatched },
    'protective-stop-latched': { label: 'A protective stop is latched', holds: (cell) => cell.protectiveLatched },
    'no-stop-latched': { label: 'No stop is latched', holds: (cell) => !cell.machine.estopLatched && !cell.protectiveLatched },
};

export interface ProcedureStepContent {
    id: string;
    instruction: string;
    /** Keys of CELL_CONDITIONS that must hold when the step is confirmed. */
    requiredConditionIds: string[];
    explanation: string;
}

export interface ProcedureCheckpoint {
    id: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
}

/** Reviewed training material, exactly as the reviewer approved it. */
export interface ProcedureContent {
    overview: string;
    instructions: string[];
    hazards: string[];
    steps: ProcedureStepContent[];
    checkpoints: ProcedureCheckpoint[];
    /** Where the material comes from (document, issue, owner). */
    sourceNote: string;
}

export interface GatedContent {
    id: string;
    sectionId: 'cell-entry' | 'lockout';
    title: string;
    review: ReviewRecord;
    /** null: no material has been supplied. */
    body: ProcedureContent | null;
}

export interface LearnerView {
    visible: boolean;
    statusLabel: string;
    /** Shown instead of the content when it is not visible. */
    notice: string | null;
    /** The procedure. Always null unless the content is approved. */
    body: ProcedureContent | null;
}

/** The only way the UI obtains procedure content. Unapproved content never leaves this function. */
export function getLearnerView(item: GatedContent): LearnerView {
    const statusLabel = REVIEW_STATUS_LABEL[item.review.status];
    if (!isVisibleToLearners(item.review)) return { visible: false, statusLabel, notice: unavailableNotice(item.review), body: null };
    if (!item.body) return { visible: false, statusLabel, notice: 'This content is marked approved but no material is attached, so nothing can be shown.', body: null };
    return { visible: true, statusLabel, notice: null, body: item.body };
}

/* ---------------- Running an approved procedure ---------------- */

export interface ProcedureState {
    confirmedStepIds: string[];
    cell: SafetyCellState;
}

export interface ProcedureAction {
    type: 'confirm-step';
    stepId: string;
}

const nextStepId = (content: ProcedureContent, state: ProcedureState): string | null => content.steps.find((s) => !state.confirmedStepIds.includes(s.id))?.id ?? null;
const conditionsHold = (step: ProcedureStepContent, cell: SafetyCellState): boolean => step.requiredConditionIds.every((id) => CELL_CONDITIONS[id]?.holds(cell) === true);

/** Builds the walkthrough scenario of an approved procedure. Returns null for anything not approved. */
export function buildProcedureScenario(item: GatedContent): ScenarioDefinition<ProcedureState, ProcedureAction> | null {
    if (!isVisibleToLearners(item.review) || !item.body) return null;
    const content = item.body;
    return {
        id: item.id,
        title: item.title,
        topicId: item.sectionId,
        description: content.overview,
        objectives: ['Follow the reviewed sequence in order.', 'Confirm a step only when its required conditions are present.'],
        initialState: 'The practice cell in its present state.',
        setup: [],
        steps: content.steps.map((step) => ({
            id: step.id,
            instruction: step.instruction,
            explanation: step.explanation,
            expects: (before, action) => action.stepId === step.id && nextStepId(content, before) === step.id && conditionsHold(step, before.cell),
        })),
        unsafeRules: [
            { id: 'out-of-order', description: 'A step was confirmed out of sequence.', explanation: 'The reviewed sequence must be followed in order. Skipping ahead leaves an earlier protection unconfirmed.', violates: (before, action) => content.steps.some((s) => s.id === action.stepId) && nextStepId(content, before) !== action.stepId },
            {
                id: 'condition-missing',
                description: 'A step was confirmed while one of its required conditions was missing.',
                explanation: 'A step counts only when the condition it depends on is really present in the cell.',
                violates: (before, action) => {
                    const step = content.steps.find((s) => s.id === action.stepId);
                    return !!step && nextStepId(content, before) === step.id && !conditionsHold(step, before.cell);
                },
            },
        ],
        completion: [{ id: 'all-confirmed', label: 'Every step of the reviewed sequence is confirmed', holds: (state) => content.steps.every((s) => state.confirmedStepIds.includes(s.id)) }],
        successFeedback: 'Walkthrough complete. Demonstrated in simulation. Not a licence or authorisation.',
        reviewContentId: item.id,
    };
}

export interface ProcedureSession {
    contentId: string;
    run: ScenarioRun;
    confirmedStepIds: string[];
}

/** null when the content is not approved: a walkthrough of unapproved content cannot start. */
export function startProcedure(item: GatedContent): ProcedureSession | null {
    const scenario = buildProcedureScenario(item);
    return scenario ? { contentId: item.id, run: startRun(scenario), confirmedStepIds: [] } : null;
}

export function confirmProcedureStep(item: GatedContent, session: ProcedureSession, stepId: string, cell: SafetyCellState): { session: ProcedureSession; verdict: Verdict<ProcedureState, ProcedureAction> | null } {
    const scenario = buildProcedureScenario(item);
    if (!scenario || session.contentId !== item.id) return { session, verdict: null };
    const before: ProcedureState = { confirmedStepIds: session.confirmedStepIds, cell };
    const after: ProcedureState = { confirmedStepIds: [...session.confirmedStepIds, stepId], cell };
    const verdict = evaluateAction<ProcedureState, ProcedureAction>(scenario, session.run, before, { type: 'confirm-step', stepId }, after);
    return { session: { ...session, run: verdict.run, confirmedStepIds: verdict.accepted && verdict.stepCompleted ? after.confirmedStepIds : session.confirmedStepIds }, verdict };
}

/** Structural check of supplied material, used before it can be submitted for review. */
export function validateProcedureContent(content: ProcedureContent): string[] {
    const problems: string[] = [];
    if (!content.overview.trim()) problems.push('The overview is empty.');
    if (!content.sourceNote.trim()) problems.push('The source of the material is not stated.');
    if (!content.steps.length) problems.push('There are no steps.');
    if (new Set(content.steps.map((s) => s.id)).size !== content.steps.length) problems.push('Step ids are not unique.');
    for (const step of content.steps) for (const id of step.requiredConditionIds) if (!CELL_CONDITIONS[id]) problems.push(`Step ${step.id} requires an unknown condition "${id}".`);
    for (const c of content.checkpoints) if (c.correctIndex < 0 || c.correctIndex >= c.options.length) problems.push(`Checkpoint ${c.id} has no valid answer.`);
    return problems;
}
