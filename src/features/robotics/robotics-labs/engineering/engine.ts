/**
 * Feature 6, Module 5: parameter validation and calculation engine.
 *
 * Deterministic: identical inputs always yield identical outputs. No LLM is involved.
 */

import type {
    CalculationDefinition,
    CalculationResult,
    EngineeringParameterDefinition,
    ExperimentParameterUse,
    ExperimentRecord,
    ParameterValue,
    ParameterValueMap,
    ResultComparison,
    ValidationMessage,
} from '../schemas/types';
import { FORMULAS, FormulaDomainError } from './formulas';

export interface ParameterCatalogue {
    parameters: EngineeringParameterDefinition[];
    calculations: CalculationDefinition[];
}

/** Validates one value against its definition and optional experiment-level narrower bounds. */
export function validateParameterValue(
    definition: EngineeringParameterDefinition,
    value: unknown,
    use?: Pick<ExperimentParameterUse, 'min' | 'max'>
): ValidationMessage[] {
    const issues: ValidationMessage[] = [];
    const field = definition.id;

    if (value === undefined || value === null || value === '') {
        if (definition.validation.required) issues.push({ field, message: `${definition.name} is required.` });
        return issues;
    }

    switch (definition.dataType) {
        case 'boolean':
            if (typeof value !== 'boolean') issues.push({ field, message: `${definition.name} must be true or false.` });
            return issues;
        case 'enum': {
            const allowed = definition.validation.enumValues ?? [];
            if (typeof value !== 'string' || !allowed.includes(value)) {
                issues.push({ field, message: `${definition.name} must be one of: ${allowed.join(', ')}.` });
            }
            return issues;
        }
        case 'integer':
        case 'number': {
            if (typeof value !== 'number' || !Number.isFinite(value)) {
                issues.push({ field, message: `${definition.name} must be a finite number (${definition.unit}).` });
                return issues;
            }
            if ((definition.dataType === 'integer' || definition.validation.integer) && !Number.isInteger(value)) {
                issues.push({ field, message: `${definition.name} must be a whole number.` });
            }
            const min = use?.min ?? definition.min;
            const max = use?.max ?? definition.max;
            if (min !== undefined) {
                const exclusive = definition.validation.exclusiveMin && use?.min === undefined;
                if (exclusive ? value <= min : value < min) {
                    issues.push({
                        field,
                        message: `${definition.name} must be ${exclusive ? 'greater than' : 'at least'} ${min} ${definition.unit}.`,
                    });
                }
            }
            if (max !== undefined && value > max) {
                issues.push({ field, message: `${definition.name} must be at most ${max} ${definition.unit}.` });
            }
            return issues;
        }
    }
}

/**
 * Validates a set of values against an experiment's parameter uses.
 * Unknown parameter IDs (not declared by the experiment) are rejected.
 */
export function validateExperimentValues(
    values: ParameterValueMap,
    uses: ExperimentParameterUse[],
    catalogue: ParameterCatalogue,
    options: { requireAll: boolean }
): ValidationMessage[] {
    const issues: ValidationMessage[] = [];
    const defs = new Map(catalogue.parameters.map((p) => [p.id, p]));
    const declared = new Map(uses.map((u) => [u.parameterId, u]));

    for (const key of Object.keys(values)) {
        if (!declared.has(key)) {
            issues.push({ field: key, message: `Parameter "${key}" is not declared for this experiment.` });
        }
    }
    for (const use of uses) {
        const def = defs.get(use.parameterId);
        if (!def) {
            issues.push({ field: use.parameterId, message: `Unknown parameter definition "${use.parameterId}".` });
            continue;
        }
        const present = Object.prototype.hasOwnProperty.call(values, use.parameterId);
        if (!present) {
            if (options.requireAll && use.required) {
                issues.push({ field: use.parameterId, message: `${def.name} is required.` });
            }
            continue;
        }
        issues.push(...validateParameterValue(def, values[use.parameterId], use));
    }
    return issues;
}

export class CalculationError extends Error {
    constructor(
        public readonly calculationId: string,
        message: string
    ) {
        super(message);
        this.name = 'CalculationError';
    }
}

/** Runs a single calculation against a value map. */
export function runCalculation(definition: CalculationDefinition, values: ParameterValueMap): CalculationResult {
    const spec = FORMULAS[definition.formulaKey];
    if (!spec) throw new CalculationError(definition.id, `Unknown formula "${definition.formulaKey}".`);
    if (spec.arity !== definition.inputParameterIds.length) {
        throw new CalculationError(
            definition.id,
            `Formula "${definition.formulaKey}" expects ${spec.arity} inputs but ${definition.inputParameterIds.length} are bound.`
        );
    }
    const args: number[] = [];
    const inputs: Record<string, number> = {};
    for (const pid of definition.inputParameterIds) {
        const v = values[pid];
        if (typeof v !== 'number' || !Number.isFinite(v)) {
            throw new CalculationError(definition.id, `Input "${pid}" is missing or not numeric.`);
        }
        args.push(v);
        inputs[pid] = v;
    }
    let value: number;
    try {
        value = spec.fn(...args);
    } catch (e) {
        if (e instanceof FormulaDomainError) throw new CalculationError(definition.id, e.message);
        throw e;
    }
    if (!Number.isFinite(value)) {
        throw new CalculationError(definition.id, 'Calculation produced a non-finite result.');
    }
    return { calculationId: definition.id, outputParameterId: definition.outputParameterId, value, unit: '', inputs };
}

export interface ExperimentCalculationOutcome {
    results: CalculationResult[];
    values: Record<string, number>;
    errors: { calculationId: string; message: string }[];
}

/**
 * Evaluates an experiment's calculation chain in declared order. Outputs of earlier
 * calculations are available to later ones. A failing calculation is reported and any
 * dependent calculation is skipped with its own error.
 */
export function evaluateExperimentCalculations(
    experiment: Pick<ExperimentRecord, 'calculations'>,
    inputValues: ParameterValueMap,
    catalogue: ParameterCatalogue
): ExperimentCalculationOutcome {
    const calcMap = new Map(catalogue.calculations.map((c) => [c.id, c]));
    const units = new Map(catalogue.parameters.map((p) => [p.id, p.unit]));
    const working: ParameterValueMap = { ...inputValues };
    const results: CalculationResult[] = [];
    const values: Record<string, number> = {};
    const errors: { calculationId: string; message: string }[] = [];

    for (const use of experiment.calculations) {
        const def = calcMap.get(use.calculationId);
        if (!def) {
            errors.push({ calculationId: use.calculationId, message: 'Calculation definition not found.' });
            continue;
        }
        try {
            const r = runCalculation(def, working);
            r.unit = units.get(def.outputParameterId) ?? '';
            results.push(r);
            working[def.outputParameterId] = r.value;
            values[def.outputParameterId] = r.value;
        } catch (e) {
            errors.push({ calculationId: def.id, message: e instanceof Error ? e.message : String(e) });
        }
    }
    return { results, values, errors };
}

/** Compares an actual value with the expected (engine) value using a relative tolerance. */
export function compareWithTolerance(
    parameterId: string,
    unit: string,
    expected: number,
    actual: number,
    tolerancePercent: number,
    actualSource: ResultComparison['actualSource']
): ResultComparison {
    const absoluteDifference = Math.abs(actual - expected);
    const denominator = Math.abs(expected);
    const relativeDifferencePercent = denominator === 0 ? (absoluteDifference === 0 ? 0 : Infinity) : (absoluteDifference / denominator) * 100;
    // An absolute floor avoids failing near-zero expected values (e.g. a 0 mm margin).
    const absoluteFloor = 1e-9;
    const withinTolerance = absoluteDifference <= absoluteFloor || relativeDifferencePercent <= tolerancePercent;
    return {
        parameterId,
        unit,
        expected,
        actual,
        actualSource,
        absoluteDifference,
        relativeDifferencePercent,
        tolerancePercent,
        withinTolerance,
    };
}

/** Resolves the tolerance that applies to an output parameter of an experiment. */
export function toleranceForOutput(
    experiment: Pick<ExperimentRecord, 'calculations'>,
    outputParameterId: string,
    catalogue: ParameterCatalogue
): number | undefined {
    const calcMap = new Map(catalogue.calculations.map((c) => [c.id, c]));
    for (const use of experiment.calculations) {
        if (calcMap.get(use.calculationId)?.outputParameterId === outputParameterId) return use.tolerancePercent;
    }
    return undefined;
}

/** Practice-simulation defaults for an experiment's inputs (always labelled as such by callers). */
export function getPracticeDefaults(
    experiment: Pick<ExperimentRecord, 'inputParameters'>,
    catalogue: ParameterCatalogue
): { values: ParameterValueMap; label: 'Practice simulation'; configurableParameterIds: string[] } {
    const defs = new Map(catalogue.parameters.map((p) => [p.id, p]));
    const values: ParameterValueMap = {};
    const configurableParameterIds: string[] = [];
    for (const use of experiment.inputParameters) {
        const def = defs.get(use.parameterId);
        if (!def) continue;
        const v: ParameterValue | undefined = use.practiceValue ?? def.defaultValue;
        if (v === undefined) configurableParameterIds.push(def.id);
        else values[def.id] = v;
    }
    return { values, label: 'Practice simulation', configurableParameterIds };
}
