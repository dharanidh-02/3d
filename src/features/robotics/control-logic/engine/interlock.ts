/**
 * Task 10 Control Logic Lab: interlock evaluation.
 *
 * An interlock lists the permissive conditions an output depends on. Evaluating it against
 * the PLC memory shows which conditions hold and, when the output is off, why.
 *
 * This explains the program; it does not replace it. The program still decides the output.
 * It is an educational simulation and not a safety function: see SAFETY_NOTICE.
 */

import { CompileError, symbolTable, typeOf, type VariableDeclaration } from './program';
import { evaluateOnState, type PlcState } from './runtime';
import { parseExpression } from './structuredText';

export const SAFETY_NOTICE = 'Educational simulation only. This is not a certified safety PLC or a real machine control system. Software interlocks do not replace certified safety circuits, safety-rated hardware or professional safety validation.';

export interface InterlockDefinition {
    id: string;
    /** The output the conditions permit. */
    output: string;
    name: string;
    conditions: { label: string; expression: string }[];
    /** Anything else the output needs that is not a standing permissive (for example a start command). */
    note?: string;
}

export interface InterlockEvaluation {
    id: string;
    name: string;
    output: string;
    outputOn: boolean;
    /** True when every permissive condition holds. */
    permitted: boolean;
    conditions: { label: string; expression: string; satisfied: boolean; error: string | null }[];
    /** Plain-language reason for the present output state. */
    reason: string;
}

export function evaluateInterlock(definition: InterlockDefinition, state: PlcState, variables: VariableDeclaration[]): InterlockEvaluation {
    const symbols = symbolTable(variables);
    const conditions = definition.conditions.map((c) => {
        try {
            const expr = parseExpression(c.expression);
            if (typeOf(expr, symbols) !== 'BOOL') throw new CompileError('The condition is not a BOOL expression.');
            return { ...c, satisfied: evaluateOnState(expr, state, variables) === true, error: null };
        } catch (e) {
            return { ...c, satisfied: false, error: e instanceof Error ? e.message : 'The condition could not be evaluated.' };
        }
    });
    const permitted = conditions.every((c) => c.satisfied);
    const outputOn = state.status === 'running' && state.outputs[definition.output] === true;
    const missing = conditions.filter((c) => !c.satisfied).map((c) => c.label);
    const reason =
        state.status !== 'running'
            ? `${definition.output} is off because the PLC is not running.`
            : outputOn
              ? `${definition.output} is on: every permissive condition holds.`
              : missing.length
                ? `${definition.output} is inhibited by: ${missing.join('; ')}.`
                : `${definition.output} is off although every permissive holds${definition.note ? `. ${definition.note}` : '. It is waiting for its command.'}`;
    return { id: definition.id, name: definition.name, output: definition.output, outputOn, permitted, conditions, reason };
}
