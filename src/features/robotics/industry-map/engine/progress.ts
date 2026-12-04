/**
 * Task 2 Industry Map: what the learner has explored, kept in this browser only.
 * The platform has no learner store yet, so this does not reach the Dashboard or My Progress.
 */

export const PROGRESS_STORAGE_KEY = 'robotics.industry-map.v1.explored';

export interface ProgressTotals {
    families: number;
    zones: number;
    sceneNodes: number;
    robotStages: number;
    cellStages: number;
}

export interface ProgressRow {
    id: 'families' | 'zones' | 'scene' | 'robot-lifecycle' | 'cell-lifecycle';
    label: string;
    done: number;
    total: number;
}

export function parseExplored(raw: string | null): string[] {
    if (!raw) return [];
    try {
        const v: unknown = JSON.parse(raw);
        return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [];
    } catch {
        return [];
    }
}

export function addExplored(explored: string[], key: string): string[] {
    return explored.includes(key) ? explored : [...explored, key];
}

export function summariseProgress(explored: string[], totals: ProgressTotals): { rows: ProgressRow[]; done: number; total: number; percent: number } {
    const count = (prefix: string) => explored.filter((k) => k.startsWith(prefix)).length;
    const rows: ProgressRow[] = [
        { id: 'families', label: 'Robot families opened', done: Math.min(count('family:'), totals.families), total: totals.families },
        { id: 'zones', label: 'Factory zones opened', done: Math.min(count('zone:'), totals.zones), total: totals.zones },
        { id: 'scene', label: 'Scene graph items opened', done: Math.min(count('scene:'), totals.sceneNodes), total: totals.sceneNodes },
        { id: 'robot-lifecycle', label: 'Robot lifecycle stages opened', done: Math.min(count('stage:rl-'), totals.robotStages), total: totals.robotStages },
        { id: 'cell-lifecycle', label: 'Robot cell lifecycle stages opened', done: Math.min(count('stage:cl-'), totals.cellStages), total: totals.cellStages },
    ];
    const done = rows.reduce((n, r) => n + r.done, 0);
    const total = rows.reduce((n, r) => n + r.total, 0);
    return { rows, done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}
