/**
 * Feature 6, Module 2: helpers that build ExperimentRecords from compact definitions.
 *
 * Output parameters and the practice-simulation flag are derived from the calculation
 * and parameter catalogues so they cannot drift from the declared calculations.
 */

import type {
    AcceptanceCriterion,
    AcceptanceOperator,
    ExperimentCalculationUse,
    ExperimentParameterUse,
    ExperimentRecord,
    ExpectedObservation,
    IdentificationTarget,
    ProcedureStep,
    SafetyCheck,
    SourceReference,
} from '../../schemas/types';
import { CALCULATIONS } from '../calculations';
import { ENGINEERING_PARAMETERS } from '../parameters';

export const DOC_MAIN = 'Sector Research — Robotics, Physical AI & Industrial Automation';

export const src = (section: string, evidenceType: SourceReference['evidenceType'] = 'finding', note?: string): SourceReference => ({
    documentName: DOC_MAIN,
    section,
    evidenceType,
    note,
});

/** Builds ordered procedure steps. Each entry: text, or [text, safetyCritical, holdPoint]. */
export function steps(prefix: string, entries: (string | [string, boolean, boolean?])[]): ProcedureStep[] {
    return entries.map((e, i) => {
        const [instruction, safetyCritical, holdPoint] = typeof e === 'string' ? [e, false, false] : e;
        return { id: `${prefix}-s${i + 1}`, order: i + 1, instruction, safetyCritical, holdPoint: holdPoint ?? false };
    });
}

export function checks(prefix: string, descriptions: string[]): SafetyCheck[] {
    return descriptions.map((description, i) => ({ id: `${prefix}-sc${i + 1}`, description }));
}

export function obs(id: string, prompt: string, expectedKeywords: string[], required = true, minLength = 40): ExpectedObservation {
    return { id, prompt, expectedKeywords, required, minLength };
}

export function inp(parameterId: string, opts: Partial<Omit<ExperimentParameterUse, 'parameterId'>> = {}): ExperimentParameterUse {
    return { parameterId, required: opts.required ?? true, min: opts.min, max: opts.max, practiceValue: opts.practiceValue };
}

export function calcUse(calculationId: string, tolerancePercent = 1): ExperimentCalculationUse {
    return { calculationId, tolerancePercent };
}

export function acc(
    id: string,
    description: string,
    parameterId: string,
    operator: AcceptanceOperator,
    value: number,
    source: AcceptanceCriterion['source'] = 'calculated',
    upperValue?: number
): AcceptanceCriterion {
    return { id, description, parameterId, operator, value, source, upperValue };
}

export function component(entityId: string, optional = false, variabilityNote?: string): IdentificationTarget {
    return { entityKind: 'component', entityId, optional, variabilityNote };
}

export function part(entityId: string, optional = false, variabilityNote?: string): IdentificationTarget {
    return { entityKind: 'internal-part', entityId, optional, variabilityNote };
}

export type ExperimentInput = Omit<
    ExperimentRecord,
    | 'outputParameters'
    | 'usesPracticeSimulationValues'
    | 'internalPartIds'
    | 'identificationTargets'
    | 'failureIds'
    | 'componentFailureIds'
    | 'measuredParameterIds'
    | 'calculations'
    | 'inputParameters'
    | 'acceptanceCriteria'
> &
    Partial<
        Pick<
            ExperimentRecord,
            | 'internalPartIds'
            | 'identificationTargets'
            | 'failureIds'
            | 'componentFailureIds'
            | 'measuredParameterIds'
            | 'calculations'
            | 'inputParameters'
            | 'acceptanceCriteria'
        >
    >;

const calcById = new Map(CALCULATIONS.map((c) => [c.id, c]));
const paramById = new Map(ENGINEERING_PARAMETERS.map((p) => [p.id, p]));

export function experiment(input: ExperimentInput): ExperimentRecord {
    const calculations = input.calculations ?? [];
    const inputParameters = input.inputParameters ?? [];
    const outputParameters: ExperimentParameterUse[] = [];
    for (const use of calculations) {
        const def = calcById.get(use.calculationId);
        if (def && !outputParameters.some((o) => o.parameterId === def.outputParameterId)) {
            outputParameters.push({ parameterId: def.outputParameterId, required: true });
        }
    }
    const usesPracticeSimulationValues = inputParameters.some(
        (u) => u.practiceValue !== undefined || paramById.get(u.parameterId)?.valueBasis === 'practice-simulation'
    );
    return {
        ...input,
        internalPartIds: input.internalPartIds ?? [],
        identificationTargets: input.identificationTargets ?? [],
        failureIds: input.failureIds ?? [],
        componentFailureIds: input.componentFailureIds ?? [],
        measuredParameterIds: input.measuredParameterIds ?? [],
        calculations,
        inputParameters,
        outputParameters,
        acceptanceCriteria: input.acceptanceCriteria ?? [],
        usesPracticeSimulationValues,
    };
}

/** Standard safety checks reused across labs. */
export const STD_CHECKS = {
    simulationOnly: 'I understand this is a simulation and does not authorise work on live equipment.',
    cellClear: 'The cell is clear of people before any motion.',
    loto: 'Lockout/tagout applied and zero energy verified before contact with the equipment.',
    manualSpeed: 'Manual reduced speed (≤ 250 mm/s) and the enabling switch are used for all jogging and teaching.',
    estopKnown: 'The emergency stop location is known and it has been tested.',
    pneumaticExhaust: 'Pneumatic pressure is exhausted before touching jaws, cups or cylinders.',
    protectiveFields: 'Protective fields and safety functions remain active throughout the test.',
};
