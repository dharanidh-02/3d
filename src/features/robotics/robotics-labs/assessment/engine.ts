/**
 * Feature 6, Module 8: deterministic experiment assessment.
 *
 * Every score is computed from recorded evidence with fixed rules. No LLM assigns scores.
 */

import type {
    AcceptanceCriterion,
    AssessmentCriterionKey,
    AssessmentProfile,
    CompetencyEvidence,
    CriterionScore,
    ExperimentAssessmentResult,
    ExperimentExecutionRecord,
    ExperimentRecord,
    ResultComparison,
    TroubleshootingExercise,
} from '../schemas/types';

export const ASSESSMENT_DISCLAIMER = 'Demonstrated in simulation. Not a licence or authorisation.';
export const COMPETENCY_DEMONSTRATED_THRESHOLD = 70;

const CRITERIA: AssessmentCriterionKey[] = [
    'prerequisite-completion',
    'component-identification',
    'procedure-correctness',
    'parameter-accuracy',
    'measurement-accuracy',
    'observation-quality',
    'fault-identification',
    'troubleshooting-approach',
    'final-result',
    'safety-compliance',
];

/** Whether a criterion can be assessed for this experiment's content. */
export function isCriterionApplicable(c: AssessmentCriterionKey, exp: ExperimentRecord): boolean {
    switch (c) {
        case 'component-identification':
            return exp.identificationTargets.length > 0;
        case 'parameter-accuracy':
            return exp.calculations.length > 0;
        case 'measurement-accuracy':
            return exp.measuredParameterIds.length > 0;
        case 'observation-quality':
            return exp.expectedObservations.length > 0;
        case 'fault-identification':
        case 'troubleshooting-approach':
            return !!exp.troubleshootingExerciseId;
        case 'final-result':
            return exp.acceptanceCriteria.length > 0;
        default:
            return true;
    }
}

/** Longest common subsequence length: order-sensitive partial credit. */
export function lcsLength(a: string[], b: string[]): number {
    const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
    for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++)
            dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    return dp[a.length][b.length];
}

/** Graded comparison score: 1 within tolerance, linear to 0 at tolerance × multiplier. */
export function graded(c: ResultComparison, multiplier: number): number {
    if (c.withinTolerance) return 1;
    const outer = c.tolerancePercent * multiplier;
    if (!Number.isFinite(c.relativeDifferencePercent) || c.relativeDifferencePercent >= outer || outer <= c.tolerancePercent) return 0;
    return (outer - c.relativeDifferencePercent) / (outer - c.tolerancePercent);
}

export function evaluateAcceptance(criterion: AcceptanceCriterion, value: number | undefined): boolean {
    if (value === undefined || !Number.isFinite(value)) return false;
    const eps = 1e-9;
    switch (criterion.operator) {
        case '<=':
            return value <= criterion.value + eps;
        case '>=':
            return value >= criterion.value - eps;
        case '<':
            return value < criterion.value;
        case '>':
            return value > criterion.value;
        case 'between':
            return value >= criterion.value - eps && value <= (criterion.upperValue ?? criterion.value) + eps;
    }
}

export function acceptanceValue(criterion: AcceptanceCriterion, ex: ExperimentExecutionRecord): number | undefined {
    const pick = (v: unknown) => (typeof v === 'number' ? v : undefined);
    if (criterion.source === 'measured') return pick(ex.measuredValues[criterion.parameterId]);
    if (criterion.source === 'input') return pick(ex.inputValues[criterion.parameterId]);
    return pick(ex.calculatedValues[criterion.parameterId]);
}

function containsKeyword(text: string, keyword: string): boolean {
    return text.toLowerCase().includes(keyword.toLowerCase());
}

function scoreCriterion(
    c: AssessmentCriterionKey,
    exp: ExperimentRecord,
    ex: ExperimentExecutionRecord,
    profile: AssessmentProfile,
    exercise?: TroubleshootingExercise
): { score: number; details: string[] } {
    const details: string[] = [];
    switch (c) {
        case 'prerequisite-completion':
            details.push(ex.prerequisitesSatisfiedAtStart ? 'Prerequisites satisfied at start.' : 'Prerequisites were not satisfied at start.');
            return { score: ex.prerequisitesSatisfiedAtStart ? 1 : 0, details };
        case 'component-identification': {
            const answered = new Set(ex.identificationAnswers.map((a) => `${a.entityKind}:${a.entityId}`));
            const targets = new Set(exp.identificationTargets.map((t) => `${t.entityKind}:${t.entityId}`));
            const mandatory = exp.identificationTargets.filter((t) => !t.optional);
            const correct = mandatory.filter((t) => answered.has(`${t.entityKind}:${t.entityId}`)).length;
            const wrong = [...answered].filter((a) => !targets.has(a)).length;
            details.push(`${correct}/${mandatory.length} mandatory targets identified; ${wrong} incorrect identifications.`);
            const denom = Math.max(1, mandatory.length);
            return { score: Math.max(0, (correct - wrong) / denom), details };
        }
        case 'procedure-correctness': {
            const expected = [...exp.procedure].sort((a, b) => a.order - b.order).map((s) => s.id);
            const logged = [...ex.procedureLog].sort((a, b) => a.sequence - b.sequence).map((l) => l.stepId);
            let score = expected.length ? lcsLength(expected, logged) / expected.length : 1;
            details.push(`Procedure order match ${Math.round(score * 100)} %.`);
            if (exp.sequenceTask) {
                const seq = exp.sequenceTask.expectedOrder;
                const seqScore = lcsLength(seq, ex.sequenceAnswer ?? []) / seq.length;
                details.push(`Sequence task match ${Math.round(seqScore * 100)} %.`);
                score = (score + seqScore) / 2;
            }
            return { score, details };
        }
        case 'parameter-accuracy':
        case 'measurement-accuracy': {
            const source = c === 'parameter-accuracy' ? 'learner-calculated' : 'measured';
            const comps = ex.resultComparisons.filter((r) => r.actualSource === source);
            const expectedCount = c === 'parameter-accuracy' ? exp.outputParameters.length : exp.measuredParameterIds.length;
            if (expectedCount === 0) return { score: 1, details: ['Not applicable.'] };
            const total = comps.reduce((s, r) => s + graded(r, profile.partialCreditToleranceMultiplier), 0);
            details.push(`${comps.filter((r) => r.withinTolerance).length}/${expectedCount} ${source} values within tolerance.`);
            return { score: total / expectedCount, details };
        }
        case 'observation-quality': {
            const required = exp.expectedObservations;
            let sum = 0;
            for (const o of required) {
                const rec = ex.observations.find((r) => r.expectedObservationId === o.id);
                if (!rec) {
                    details.push(`Missing observation ${o.id}.`);
                    continue;
                }
                const lengthOk = rec.text.trim().length >= o.minLength ? 1 : 0.5;
                const kw = o.expectedKeywords.length ? o.expectedKeywords.filter((k) => containsKeyword(rec.text, k)).length / o.expectedKeywords.length : 1;
                sum += lengthOk * (0.4 + 0.6 * kw);
            }
            return { score: required.length ? sum / required.length : 1, details };
        }
        case 'fault-identification': {
            const root = exercise?.candidateCauses.find((k) => k.isRootCause)?.id;
            const ok = !!root && ex.faultDiagnosis?.selectedCauseId === root;
            details.push(ok ? 'Correct root cause selected.' : 'Root cause not identified.');
            return { score: ok ? 1 : 0, details };
        }
        case 'troubleshooting-approach': {
            if (!exercise || !ex.faultDiagnosis) return { score: 0, details: ['No diagnosis submitted.'] };
            const essential = exercise.diagnosticSteps.filter((s) => s.essential).sort((a, b) => a.order - b.order).map((s) => s.id);
            const performed = ex.faultDiagnosis.diagnosticStepIds;
            const coverage = essential.length ? lcsLength(essential, performed) / essential.length : 1;
            const unjustified = ex.faultDiagnosis.partsReplaced.filter((p) => !exercise.justifiedPartReplacements.includes(p)).length;
            const penalty = ex.faultDiagnosis.hintsUsed * profile.hintPenalty + unjustified * profile.unnecessaryReplacementPenalty;
            details.push(`Essential diagnostic steps in order: ${Math.round(coverage * 100)} %; hints ${ex.faultDiagnosis.hintsUsed}; unjustified replacements ${unjustified}.`);
            return { score: Math.max(0, coverage - penalty), details };
        }
        case 'final-result': {
            const passed = exp.acceptanceCriteria.filter((a) => evaluateAcceptance(a, acceptanceValue(a, ex)));
            for (const a of exp.acceptanceCriteria) details.push(`${a.id}: ${passed.includes(a) ? 'met' : 'not met'}.`);
            return { score: passed.length / exp.acceptanceCriteria.length, details };
        }
        case 'safety-compliance': {
            const allConfirmed = exp.safetyChecks.every((s) => ex.safetyChecksConfirmed.some((c2) => c2.checkId === s.id));
            const critical = exp.procedure.filter((s) => s.safetyCritical).map((s) => s.id);
            const loggedIds = new Set(ex.procedureLog.map((l) => l.stepId));
            const skippedCritical = critical.filter((id) => !loggedIds.has(id));
            const ok = allConfirmed && skippedCritical.length === 0 && ex.safetyViolations.length === 0;
            if (!allConfirmed) details.push('Not all safety checks confirmed.');
            if (skippedCritical.length) details.push(`Safety-critical steps skipped: ${skippedCritical.join(', ')}.`);
            for (const v of ex.safetyViolations) details.push(`Violation: ${v.message}`);
            if (ok) details.push('Safety compliant.');
            return { score: ok ? 1 : 0, details };
        }
    }
}

export function assessExecution(
    exp: ExperimentRecord,
    ex: ExperimentExecutionRecord,
    profile: AssessmentProfile,
    exercise: TroubleshootingExercise | undefined,
    evaluatedBy: string,
    evaluatedAt: string
): ExperimentAssessmentResult {
    const applicable = CRITERIA.filter((c) => profile.weights[c] > 0 && isCriterionApplicable(c, exp));
    const totalWeight = applicable.reduce((s, c) => s + profile.weights[c], 0);
    const criterionScores: CriterionScore[] = applicable.map((c) => {
        const { score, details } = scoreCriterion(c, exp, ex, profile, exercise);
        const s = Math.min(1, Math.max(0, score));
        return { criterion: c, weight: profile.weights[c], score: s, weightedPoints: totalWeight ? (profile.weights[c] / totalWeight) * 100 * s : 0, details };
    });
    const totalPercent = Math.round(criterionScores.reduce((s, c) => s + c.weightedPoints, 0) * 100) / 100;
    const safety = criterionScores.find((c) => c.criterion === 'safety-compliance');
    const safetyGateTriggered = profile.safetyGate && (!safety || safety.score < 1);
    const passed = !safetyGateTriggered && totalPercent >= profile.passThresholdPercent;

    const competencyEvidence: CompetencyEvidence[] = exp.competencies.map((link) => {
        const relevant = criterionScores.filter((c) => link.criteria.includes(c.criterion));
        const scorePercent = relevant.length ? Math.round((relevant.reduce((s, c) => s + c.score, 0) / relevant.length) * 100) : 0;
        return { careerSkillId: link.careerSkillId, scorePercent, demonstrated: passed && scorePercent >= COMPETENCY_DEMONSTRATED_THRESHOLD, targetLevel: exp.difficultyLevel };
    });

    return {
        executionId: ex.id,
        experimentId: exp.id,
        profileId: profile.id,
        criterionScores,
        totalPercent,
        passThresholdPercent: profile.passThresholdPercent,
        safetyGateTriggered,
        passed,
        evaluatedAt,
        evaluatedBy,
        competencyEvidence,
        disclaimer: ASSESSMENT_DISCLAIMER,
    };
}

/** Validates a profile's configuration. */
export function validateAssessmentProfile(profile: AssessmentProfile): string[] {
    const issues: string[] = [];
    let total = 0;
    for (const c of CRITERIA) {
        const w = profile.weights[c];
        if (typeof w !== 'number' || w < 0 || !Number.isFinite(w)) issues.push(`Weight for ${c} must be a non-negative number.`);
        else total += w;
    }
    if (total <= 0) issues.push('At least one criterion must have a positive weight.');
    if (profile.passThresholdPercent <= 0 || profile.passThresholdPercent > 100) issues.push('Pass threshold must be in (0, 100].');
    if (profile.partialCreditToleranceMultiplier < 1) issues.push('Partial-credit multiplier must be at least 1.');
    if (profile.hintPenalty < 0 || profile.unnecessaryReplacementPenalty < 0) issues.push('Penalties must be non-negative.');
    return issues;
}
