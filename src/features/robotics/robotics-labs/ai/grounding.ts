/**
 * Feature 6, Section 6: AI integration points (grounding only).
 *
 * The AI tutor is platform-owned (lead). This module builds the grounded context it may use
 * and checks its output. AI never calculates, scores, controls equipment or sets status.
 */

import type {
    AIAssistPurpose,
    AIOutputCheck,
    ExperimentExecutionRecord,
    GroundedAIContext,
    GroundedFact,
    RoboticsLabsDataset,
} from '../schemas/types';
import { DEFAULT_ROBOTICS_LABS_DATASET } from '../data/index';

export const AI_PROHIBITED_ACTIONS = [
    'Execute or approve safety-critical logic',
    'Control real industrial equipment',
    'Invent manufacturer specifications',
    'Replace deterministic calculations or produce numerical engineering results',
    'Alter, falsify or invent experimental measurements',
    'Assign scores, pass/fail decisions or unverified engineering conclusions',
    'Reveal the troubleshooting root cause before the learner submits a diagnosis',
];

const PROHIBITED_CLAIM_PATTERNS: { pattern: RegExp; label: string }[] = [
    { pattern: /\byou (have )?(passed|failed)\b/i, label: 'Pass/fail decision' },
    { pattern: /\b(your )?score (is|was)\b/i, label: 'Score assignment' },
    { pattern: /\b(bypass|disable|bridge) (the )?(safety|interlock|e-?stop|light curtain|scanner)/i, label: 'Safety bypass advice' },
    { pattern: /\brated (torque|power|speed|payload) (of|is)\b/i, label: 'Manufacturer specification claim' },
];

export function buildGroundedAIContext(
    purpose: AIAssistPurpose,
    experimentId: string,
    execution?: ExperimentExecutionRecord,
    dataset: RoboticsLabsDataset = DEFAULT_ROBOTICS_LABS_DATASET
): GroundedAIContext {
    const exp = dataset.experiments.find((e) => e.id === experimentId);
    if (!exp) throw new Error(`Experiment "${experimentId}" not found.`);
    if (execution && execution.experimentId !== experimentId) throw new Error('Execution does not belong to this experiment.');
    const facts: GroundedFact[] = [];
    const evidence = exp.verificationStatus === 'research-verified' ? 'verified' : 'inferred';
    facts.push({ text: exp.objective, origin: `experiment:${exp.id}`, evidence });
    facts.push({ text: exp.engineeringBackground, origin: `experiment:${exp.id}`, evidence });
    for (const c of exp.calculations) {
        const def = dataset.calculations.find((d) => d.id === c.calculationId);
        if (def) facts.push({ text: `${def.name}: ${def.formula}. Assumptions: ${def.assumptions.join('; ') || 'none'}.`, origin: `calculation:${def.id}`, evidence: 'verified' });
    }
    const allowedNumbers: number[] = [];
    if (execution) {
        for (const r of execution.calculationResults) {
            facts.push({ text: `${r.outputParameterId} = ${r.value} ${r.unit}`, origin: `execution:${execution.id}`, evidence: 'deterministic-calculation' });
            allowedNumbers.push(r.value);
        }
        for (const v of Object.values(execution.inputValues)) if (typeof v === 'number') allowedNumbers.push(v);
        for (const v of Object.values(execution.measuredValues)) allowedNumbers.push(v);
        for (const o of execution.observations) facts.push({ text: o.text, origin: `observation:${o.id}`, evidence: 'learner-recorded' });
    }
    if (purpose === 'contextual-hint' || purpose === 'troubleshooting-guidance') {
        const ex = dataset.troubleshootingExercises.find((t) => t.id === exp.troubleshootingExerciseId);
        if (ex) {
            const hintsUsed = execution?.faultDiagnosis?.hintsUsed ?? 0;
            ex.hints.slice(0, Math.max(1, hintsUsed)).forEach((h) => facts.push({ text: h, origin: `troubleshooting:${ex.id}`, evidence: 'verified' }));
            ex.observableSymptoms.forEach((s) => facts.push({ text: `Symptom: ${s}`, origin: `troubleshooting:${ex.id}`, evidence: ex.evidence === 'confirmed-knowledge' ? 'verified' : 'inferred' }));
        }
    }
    const uncertaintyNotes: string[] = [];
    if (exp.usesPracticeSimulationValues) uncertaintyNotes.push('Some values are Practice simulation numbers, not manufacturer data.');
    if (exp.verificationStatus === 'proposed') uncertaintyNotes.push(`Proposed experiment: ${exp.verificationNote}`);
    for (const u of exp.inputParameters) {
        const p = dataset.parameters.find((d) => d.id === u.parameterId);
        if (p?.valueBasis === 'configurable') uncertaintyNotes.push(`${p.name} is model-specific; only a verified datasheet value is valid.`);
    }
    return {
        purpose,
        experimentId,
        executionId: execution?.id,
        facts,
        allowedNumbers,
        uncertaintyNotes,
        prohibitedActions: AI_PROHIBITED_ACTIONS,
        instructions:
            'Explain using only the facts provided. Quote only numbers in allowedNumbers. State uncertainty explicitly. If the answer is not supported by the facts, say so. Never decide scores or completion.',
    };
}

/** Deterministic guard on AI text: flags unsupported numbers and prohibited claims. */
export function checkAIOutput(text: string, context: GroundedAIContext, relativeTolerance = 0.01): AIOutputCheck {
    const numbers = (text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => Number.isFinite(n));
    const formulaNumbers = new Set(context.facts.flatMap((f) => (f.text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)));
    const supported = (n: number) =>
        formulaNumbers.has(n) ||
        context.allowedNumbers.some((a) => (a === 0 ? Math.abs(n) < 1e-9 : Math.abs(n - a) / Math.abs(a) <= relativeTolerance));
    const unsupportedNumbers = [...new Set(numbers.filter((n) => !supported(n)))];
    const prohibitedClaims = PROHIBITED_CLAIM_PATTERNS.filter((p) => p.pattern.test(text)).map((p) => p.label);
    return { acceptable: unsupportedNumbers.length === 0 && prohibitedClaims.length === 0, unsupportedNumbers, prohibitedClaims };
}
