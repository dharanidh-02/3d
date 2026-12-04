/**
 * Teardown module: the browser store for the learner's record (see progress.ts for the rules).
 */

import { useCallback, useSyncExternalStore } from 'react';
import { EMPTY_PROGRESS, parseProgress } from './progress';
import type { TeardownProgress } from './types';

/* ---------------- Browser store ---------------- */

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: TeardownProgress }>();

function read(key: string): TeardownProgress {
    let raw: string | null = null;
    try {
        raw = window.localStorage.getItem(key);
    } catch {
        raw = null;
    }
    const hit = cache.get(key);
    if (hit && hit.raw === raw) return hit.value;
    const value = parseProgress(raw);
    cache.set(key, { raw, value });
    return value;
}

const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
};

export function useTeardownProgress(key: string): { progress: TeardownProgress; update: (fn: (p: TeardownProgress) => TeardownProgress) => void; reset: () => void } {
    const progress = useSyncExternalStore(
        subscribe,
        () => read(key),
        () => EMPTY_PROGRESS,
    );
    const write = useCallback(
        (next: TeardownProgress) => {
            try {
                window.localStorage.setItem(key, JSON.stringify(next));
            } catch {
                /* private mode or full storage: progress is simply not kept */
            }
            listeners.forEach((fn) => fn());
        },
        [key],
    );
    const update = useCallback(
        (fn: (p: TeardownProgress) => TeardownProgress) => {
            const current = read(key);
            const next = fn(current);
            if (next !== current) write(next);
        },
        [key, write],
    );
    const reset = useCallback(() => write(EMPTY_PROGRESS), [write]);
    return { progress, update, reset };
}
