/**
 * Task 14 Monitoring & Data Lab: the OEE calculation. Pure functions, one unit throughout
 * (milliseconds and whole units), fractions from 0 to 1.
 *
 *   Availability = operating time / planned production time
 *   Performance  = (ideal cycle time x total units) / operating time
 *   Quality      = good units / total units
 *   OEE          = Availability x Performance x Quality
 *
 * Missing data is never filled in. A component that cannot be calculated is null, the reason
 * is listed, and OEE is null whenever one of its components is.
 */

export interface OeeInput {
    /** Time production was planned to run, in milliseconds. */
    plannedTimeMs: number;
    /** Time lost inside the planned time, in milliseconds. */
    downtimeMs: number;
    /** Configured ideal time for one unit, in milliseconds. */
    idealCycleMs: number;
    totalUnits: number;
    goodUnits: number;
}

export interface OeeResult {
    availability: number | null;
    performance: number | null;
    quality: number | null;
    oee: number | null;
    plannedTimeMs: number;
    downtimeMs: number;
    operatingTimeMs: number;
    idealCycleMs: number;
    totalUnits: number;
    goodUnits: number;
    rejectedUnits: number;
    /** Why a value is missing, or what was adjusted. */
    notes: string[];
}

const isCount = (v: number): boolean => Number.isFinite(v) && v >= 0;

export function calculateOee(input: OeeInput): OeeResult {
    const notes: string[] = [];
    const base = { plannedTimeMs: input.plannedTimeMs, downtimeMs: input.downtimeMs, idealCycleMs: input.idealCycleMs, totalUnits: input.totalUnits, goodUnits: input.goodUnits };
    const empty: OeeResult = { ...base, availability: null, performance: null, quality: null, oee: null, operatingTimeMs: 0, rejectedUnits: 0, notes };
    if (![input.plannedTimeMs, input.downtimeMs, input.idealCycleMs, input.totalUnits, input.goodUnits].every(isCount)) {
        notes.push('The input contains a value that is missing, negative or not a number.');
        return empty;
    }
    if (input.downtimeMs > input.plannedTimeMs) {
        notes.push('Downtime is longer than the planned production time, so the data is not consistent.');
        return empty;
    }
    if (input.goodUnits > input.totalUnits) {
        notes.push('There are more good units than total units, so the data is not consistent.');
        return empty;
    }
    const operatingTimeMs = input.plannedTimeMs - input.downtimeMs;
    const rejectedUnits = input.totalUnits - input.goodUnits;

    let availability: number | null = null;
    if (input.plannedTimeMs === 0) notes.push('Availability: no planned production time in this range.');
    else availability = operatingTimeMs / input.plannedTimeMs;

    let performance: number | null = null;
    if (operatingTimeMs === 0) notes.push('Performance: no operating time in this range.');
    else if (input.idealCycleMs === 0) notes.push('Performance: no ideal cycle time is configured.');
    else {
        performance = (input.idealCycleMs * input.totalUnits) / operatingTimeMs;
        if (performance > 1) {
            notes.push('Performance came out above 100 %, which means the ideal cycle time is set too long. It is shown as 100 %.');
            performance = 1;
        }
    }

    let quality: number | null = null;
    if (input.totalUnits === 0) notes.push('Quality: no units were produced in this range.');
    else quality = input.goodUnits / input.totalUnits;

    const oee = availability === null || performance === null || quality === null ? null : availability * performance * quality;
    if (oee === null && !notes.some((n) => n.startsWith('OEE'))) notes.push('OEE is not shown because at least one of its three components is missing.');
    return { ...base, availability, performance, quality, oee, operatingTimeMs, rejectedUnits, notes };
}

/** A fraction as a percentage with one decimal, or the given text when it is missing. */
export function percent(value: number | null, missing = 'No data'): string {
    return value === null ? missing : `${(Math.round(value * 1000) / 10).toFixed(1)} %`;
}

export type OeeComponent = 'availability' | 'performance' | 'quality';
export const OEE_COMPONENT_LABEL: Record<OeeComponent, string> = { availability: 'Availability', performance: 'Performance', quality: 'Quality' };

/** The component with the lowest value: the one that holds the OEE down most. null when any is missing. */
export function lowestComponent(result: OeeResult): OeeComponent | null {
    if (result.availability === null || result.performance === null || result.quality === null) return null;
    const entries: [OeeComponent, number][] = [['availability', result.availability], ['performance', result.performance], ['quality', result.quality]];
    return entries.reduce((low, e) => (e[1] < low[1] ? e : low))[0];
}
