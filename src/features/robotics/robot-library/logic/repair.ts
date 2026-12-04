/**
 * Robotics Model Library: repair practice. A small state machine over one RepairScenario:
 * symptoms -> inspect -> diagnose -> remove -> replace -> reconnect -> test -> done.
 */

import type { RepairScenario } from '../types';

export type RepairStage = 'symptoms' | 'inspect' | 'diagnose' | 'remove' | 'replace' | 'reconnect' | 'test' | 'done';

export const REPAIR_STAGES: { id: RepairStage; label: string }[] = [
    { id: 'symptoms', label: 'Symptoms' },
    { id: 'inspect', label: 'Inspect' },
    { id: 'diagnose', label: 'Diagnose' },
    { id: 'remove', label: 'Remove' },
    { id: 'replace', label: 'Replace' },
    { id: 'reconnect', label: 'Reconnect' },
    { id: 'test', label: 'Test' },
    { id: 'done', label: 'Done' },
];

export interface RepairState {
    scenarioId: string;
    stage: RepairStage;
    inspected: string[];
    diagnosisAttempts: string[];
    removed: string[];
    removeErrors: number;
    replacementAttempts: string[];
    reconnected: string[];
    tested: boolean;
    message: { tone: 'good' | 'bad' | 'info'; text: string } | null;
}

export function startRepair(s: RepairScenario): RepairState {
    return { scenarioId: s.id, stage: 'symptoms', inspected: [], diagnosisAttempts: [], removed: [], removeErrors: 0, replacementAttempts: [], reconnected: [], tested: false, message: null };
}

export type RepairAction =
    | { type: 'begin-inspection' }
    | { type: 'inspect'; id: string }
    | { type: 'to-diagnosis' }
    | { type: 'diagnose'; id: string }
    | { type: 'remove'; componentId: string }
    | { type: 'replace'; id: string }
    | { type: 'reconnect'; index: number }
    | { type: 'test-complete' };

export function repairReducer(s: RepairScenario, st: RepairState, a: RepairAction): RepairState {
    switch (a.type) {
        case 'begin-inspection':
            return st.stage === 'symptoms' ? { ...st, stage: 'inspect', message: null } : st;
        case 'inspect': {
            if (st.stage !== 'inspect' || st.inspected.includes(a.id)) return st;
            const i = s.inspections.find((x) => x.id === a.id);
            return { ...st, inspected: [...st.inspected, a.id], message: i ? { tone: i.relevant ? 'good' : 'info', text: i.finding } : null };
        }
        case 'to-diagnosis':
            return st.stage === 'inspect' && st.inspected.some((id) => s.inspections.find((x) => x.id === id)?.relevant) ? { ...st, stage: 'diagnose', message: null } : { ...st, message: { tone: 'bad', text: 'Inspect until you find evidence that points at the fault.' } };
        case 'diagnose': {
            if (st.stage !== 'diagnose') return st;
            const c = s.causes.find((x) => x.id === a.id);
            if (!c) return st;
            const attempts = [...st.diagnosisAttempts, a.id];
            return c.correct ? { ...st, diagnosisAttempts: attempts, stage: 'remove', message: { tone: 'good', text: c.feedback } } : { ...st, diagnosisAttempts: attempts, message: { tone: 'bad', text: c.feedback } };
        }
        case 'remove': {
            if (st.stage !== 'remove') return st;
            const expected = s.removeOrder[st.removed.length];
            if (a.componentId !== expected) return { ...st, removeErrors: st.removeErrors + 1, message: { tone: 'bad', text: st.removed.length < s.removeOrder.length - 1 ? 'Not yet: something is in the way. Remove the parts that block access first.' : 'That part is not the faulty one.' } };
            const removed = [...st.removed, a.componentId];
            const done = removed.length === s.removeOrder.length;
            return { ...st, removed, stage: done ? 'replace' : 'remove', message: done ? { tone: 'good', text: 'Faulty part removed. Choose a compatible replacement.' } : { tone: 'info', text: 'Removed. Continue.' } };
        }
        case 'replace': {
            if (st.stage !== 'replace') return st;
            const r = s.replacements.find((x) => x.id === a.id);
            if (!r) return st;
            const attempts = [...st.replacementAttempts, a.id];
            return r.compatible ? { ...st, replacementAttempts: attempts, stage: 'reconnect', message: { tone: 'good', text: r.reason } } : { ...st, replacementAttempts: attempts, message: { tone: 'bad', text: r.reason } };
        }
        case 'reconnect': {
            if (st.stage !== 'reconnect') return st;
            if (a.index !== st.reconnected.length) return { ...st, message: { tone: 'bad', text: 'Follow the order: fit the part before connecting it, and calibrate last.' } };
            const reconnected = [...st.reconnected, String(a.index)];
            const done = reconnected.length === s.reconnect.length;
            return { ...st, reconnected, stage: done ? 'test' : 'reconnect', message: done ? { tone: 'good', text: 'Reconnected. Run the functional test.' } : null };
        }
        case 'test-complete':
            return st.stage === 'test' ? { ...st, tested: true, stage: 'done', message: { tone: 'good', text: 'Test passed: the robot is back in service (Practice simulation).' } } : st;
    }
}

/** Mistakes made in a repair (wrong diagnoses, wrong removals, incompatible parts). */
export function repairMistakes(s: RepairScenario, st: RepairState): number {
    const wrongDx = st.diagnosisAttempts.filter((id) => !s.causes.find((c) => c.id === id)?.correct).length;
    const wrongParts = st.replacementAttempts.filter((id) => !s.replacements.find((r) => r.id === id)?.compatible).length;
    return wrongDx + wrongParts + st.removeErrors;
}

/** Removal choices: the remove order plus a few distractors, in a stable order. */
export function removalChoices(s: RepairScenario, componentIds: string[]): string[] {
    const set = new Set(s.removeOrder);
    const extra = componentIds.filter((id) => !set.has(id)).slice(0, 3);
    return [...s.removeOrder, ...extra].sort();
}
