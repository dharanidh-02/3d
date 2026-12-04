/**
 * Feature 6, Module 6: persistence port for learner runtime records.
 *
 * The project has no database and adding one needs lead approval, so persistence is a
 * port. The in-memory adapter is the default; a platform store (lead-owned "skill record")
 * can implement the same interface. Records are append-only per attempt: completed or
 * failed attempts are never overwritten, and every write is version-checked.
 */

import type { ExperimentExecutionRecord, LabAccessRecord } from '../schemas/types';
import type { LearnerProgressRecord } from '../../learning-paths/schemas/types';

export interface LabExecutionRepository {
    insert(record: ExperimentExecutionRecord): void;
    /** Replaces a record only if the stored version equals `expectedVersion`. Returns false on conflict. */
    update(record: ExperimentExecutionRecord, expectedVersion: number): boolean;
    get(executionId: string): ExperimentExecutionRecord | undefined;
    listByLearner(learnerId: string): ExperimentExecutionRecord[];
    listByLearnerAndExperiment(learnerId: string, experimentId: string): ExperimentExecutionRecord[];
    recordLabAccess(access: LabAccessRecord): void;
    listLabAccess(learnerId: string): LabAccessRecord[];
}

/** Feature 5 learner progress provider (Feature 5 defines the record but no store). */
export interface LearningProgressProvider {
    getProgress(learnerId: string): LearnerProgressRecord[];
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export class InMemoryLabExecutionRepository implements LabExecutionRepository {
    private readonly records = new Map<string, ExperimentExecutionRecord>();
    private readonly access: LabAccessRecord[] = [];

    insert(record: ExperimentExecutionRecord): void {
        if (this.records.has(record.id)) throw new Error(`Execution "${record.id}" already exists.`);
        this.records.set(record.id, clone(record));
    }

    update(record: ExperimentExecutionRecord, expectedVersion: number): boolean {
        const current = this.records.get(record.id);
        if (!current || current.version !== expectedVersion) return false;
        this.records.set(record.id, clone(record));
        return true;
    }

    get(executionId: string): ExperimentExecutionRecord | undefined {
        const r = this.records.get(executionId);
        return r ? clone(r) : undefined;
    }

    listByLearner(learnerId: string): ExperimentExecutionRecord[] {
        return [...this.records.values()].filter((r) => r.learnerId === learnerId).map(clone);
    }

    listByLearnerAndExperiment(learnerId: string, experimentId: string): ExperimentExecutionRecord[] {
        return this.listByLearner(learnerId)
            .filter((r) => r.experimentId === experimentId)
            .sort((a, b) => a.attemptNumber - b.attemptNumber);
    }

    recordLabAccess(access: LabAccessRecord): void {
        this.access.push({ ...access });
    }

    listLabAccess(learnerId: string): LabAccessRecord[] {
        return this.access.filter((a) => a.learnerId === learnerId).map((a) => ({ ...a }));
    }
}

export class InMemoryLearningProgressProvider implements LearningProgressProvider {
    private readonly byLearner = new Map<string, LearnerProgressRecord[]>();
    set(learnerId: string, records: LearnerProgressRecord[]): void {
        this.byLearner.set(learnerId, clone(records));
    }
    getProgress(learnerId: string): LearnerProgressRecord[] {
        return clone(this.byLearner.get(learnerId) ?? []);
    }
}
