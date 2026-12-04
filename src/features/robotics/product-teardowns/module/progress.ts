/**
 * Teardown module: this browser's record of finished tours and inspected nodes.
 *
 * Only real learner actions are recorded: finishing a tour (Next on its last step) and opening
 * a node in the information card. Nothing is estimated and no percentage is invented. The
 * record lives in localStorage, so it is not shared between devices or accounts.
 */

import type { TeardownProgress } from './types';

export const EMPTY_PROGRESS: TeardownProgress = { toursCompleted: [], inspected: [] };

const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);

/** Parses a stored record; anything malformed becomes an empty record. */
export function parseProgress(raw: string | null): TeardownProgress {
    if (!raw) return EMPTY_PROGRESS;
    try {
        const v = JSON.parse(raw) as Partial<TeardownProgress>;
        return { toursCompleted: strings(v?.toursCompleted), inspected: strings(v?.inspected) };
    } catch {
        return EMPTY_PROGRESS;
    }
}

export const inspectedKey = (productId: string, nodeId: string) => `${productId}:${nodeId}`;

export function recordTour(p: TeardownProgress, productId: string): TeardownProgress {
    return p.toursCompleted.includes(productId) ? p : { ...p, toursCompleted: [...p.toursCompleted, productId] };
}

export function recordInspected(p: TeardownProgress, productId: string, nodeId: string): TeardownProgress {
    const key = inspectedKey(productId, nodeId);
    return p.inspected.includes(key) ? p : { ...p, inspected: [...p.inspected, key] };
}

/** Counts for one product, only over node IDs that still exist in it. */
export function productProgress(p: TeardownProgress, productId: string, nodeIds: string[]): { inspected: number; total: number; tourCompleted: boolean } {
    const ids = new Set(nodeIds.map((id) => inspectedKey(productId, id)));
    return { inspected: p.inspected.filter((k) => ids.has(k)).length, total: nodeIds.length, tourCompleted: p.toursCompleted.includes(productId) };
}
