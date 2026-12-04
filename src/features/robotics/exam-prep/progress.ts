/**
 * Task 8 Exam Prep: the learner's record (attempts, incorrect questions, completed mock
 * tests) and where it is kept.
 *
 * The platform has no sign-in or learner database yet, so the app keeps this in browser
 * storage under the same device learner as Learning Paths. Tests and a future
 * platform-backed store use the same ExamProgressStore interface.
 */

import { EXAM_QUESTIONS } from './data/bank';
import type { AssessmentResult, ExamProgress, ExamQuestion, PerformanceOverview, QuestionFilters } from './types';

export function emptyExamProgress(learnerId: string): ExamProgress {
    return { learnerId, questionStats: {}, incorrectIds: [], results: [] };
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/**
 * Records one answer. A wrong answer puts the question on the incorrect list (once);
 * a later correct answer takes it off again.
 */
export function recordAnswer(progress: ExamProgress, questionId: string, correct: boolean, now: string): ExamProgress {
    const next = clone(progress);
    const stat = next.questionStats[questionId] ?? { attempts: 0, correct: 0, lastCorrect: false, lastAt: now };
    next.questionStats[questionId] = { attempts: stat.attempts + 1, correct: stat.correct + (correct ? 1 : 0), lastCorrect: correct, lastAt: now };
    next.incorrectIds = next.incorrectIds.filter((id) => id !== questionId);
    if (!correct) next.incorrectIds.push(questionId);
    return next;
}

/** Stores a completed mock test and records every answered question of it. Unanswered questions are not attempts. */
export function recordResult(progress: ExamProgress, result: AssessmentResult): ExamProgress {
    if (progress.results.some((r) => r.id === result.id)) return progress;
    let next = progress;
    for (const o of result.outcomes) if (o.answered) next = recordAnswer(next, o.questionId, o.correct, result.submittedAt);
    next = clone(next);
    next.results.push(result);
    return next;
}

/** Performance from the stored record only. Questions no longer in the bank are ignored, not deleted. */
export function getPerformanceOverview(progress: ExamProgress, bank: ExamQuestion[] = EXAM_QUESTIONS): PerformanceOverview {
    const known = new Set(bank.map((q) => q.id));
    const stats = Object.entries(progress.questionStats).filter(([id]) => known.has(id)).map(([, s]) => s);
    const answersGiven = stats.reduce((n, s) => n + s.attempts, 0);
    const correctAnswers = stats.reduce((n, s) => n + s.correct, 0);
    const dates = [...stats.map((s) => s.lastAt), ...progress.results.map((r) => r.submittedAt)].sort();
    return {
        hasData: answersGiven > 0 || progress.results.length > 0,
        questionsAttempted: stats.length,
        answersGiven,
        correctAnswers,
        incorrectAnswers: answersGiven - correctAnswers,
        accuracyPercent: answersGiven ? Math.round((correctAnswers / answersGiven) * 100) : null,
        completedAssessments: progress.results.length,
        toRevise: progress.incorrectIds.filter((id) => known.has(id)).length,
        lastActivity: dates.length ? dates[dates.length - 1] : null,
    };
}

/** Questions whose latest answer was wrong, oldest mistake first. */
export function getIncorrectQuestionIds(progress: ExamProgress, bank: ExamQuestion[] = EXAM_QUESTIONS): string[] {
    const known = new Set(bank.map((q) => q.id));
    return [...new Set(progress.incorrectIds)].filter((id) => known.has(id));
}

/**
 * Revision order: questions last answered wrongly, then questions never attempted, then
 * the rest (least recently answered first). Deterministic.
 */
export function getRevisionQueue(progress: ExamProgress, filters: QuestionFilters = {}, bank: ExamQuestion[] = EXAM_QUESTIONS): string[] {
    const pool = bank.filter((q) => (!filters.subjectId || q.subjectId === filters.subjectId) && (!filters.difficulty || q.difficulty === filters.difficulty) && (!filters.type || q.type === filters.type) && (!filters.topic || q.topic === filters.topic)).map((q) => q.id);
    const inPool = new Set(pool);
    const incorrect = getIncorrectQuestionIds(progress, bank).filter((id) => inPool.has(id));
    const wrong = new Set(incorrect);
    const unattempted = pool.filter((id) => !progress.questionStats[id]);
    const rest = pool.filter((id) => progress.questionStats[id] && !wrong.has(id)).sort((a, b) => progress.questionStats[a].lastAt.localeCompare(progress.questionStats[b].lastAt) || a.localeCompare(b));
    return [...incorrect, ...unattempted, ...rest];
}

export interface ExamActivityItem {
    at: string;
    title: string;
    detail: string;
}

/** Completed mock tests as activity items (for the Dashboard). Latest first. */
export function getExamActivity(progress: ExamProgress): ExamActivityItem[] {
    return [...progress.results]
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
        .map((r) => ({ at: r.submittedAt, title: `Completed: ${r.title}`, detail: `${r.correct} of ${r.total} correct (${r.scorePercent} %). ${r.unanswered} unanswered.` }));
}

/* ---------------- Storage ---------------- */

export interface ExamProgressStore {
    load(learnerId: string): ExamProgress | null;
    save(progress: ExamProgress): void;
}

export class InMemoryExamProgressStore implements ExamProgressStore {
    private readonly data = new Map<string, string>();
    load(learnerId: string): ExamProgress | null {
        const raw = this.data.get(learnerId);
        return raw ? (JSON.parse(raw) as ExamProgress) : null;
    }
    save(progress: ExamProgress): void {
        this.data.set(progress.learnerId, JSON.stringify(progress));
    }
}

interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

const KEY_PREFIX = 'robotics.exam-prep.v1.';

/** A usable record, or null when the stored value is missing or malformed. */
export function parseStoredExamProgress(raw: string | null, learnerId: string): ExamProgress | null {
    if (!raw) return null;
    try {
        const v = JSON.parse(raw) as Partial<ExamProgress>;
        if (!v || v.learnerId !== learnerId || typeof v.questionStats !== 'object' || v.questionStats === null || !Array.isArray(v.incorrectIds) || !Array.isArray(v.results)) return null;
        if (!v.incorrectIds.every((id) => typeof id === 'string')) return null;
        if (!Object.values(v.questionStats).every((s) => s && Number.isInteger(s.attempts) && Number.isInteger(s.correct) && s.correct <= s.attempts && typeof s.lastAt === 'string')) return null;
        return { learnerId, questionStats: v.questionStats, incorrectIds: [...new Set(v.incorrectIds)], results: v.results };
    } catch {
        return null;
    }
}

export class BrowserExamProgressStore implements ExamProgressStore {
    constructor(private readonly storage: KeyValueStorage | null = typeof window === 'undefined' ? null : window.localStorage) {}
    load(learnerId: string): ExamProgress | null {
        return this.storage ? parseStoredExamProgress(this.storage.getItem(KEY_PREFIX + learnerId), learnerId) : null;
    }
    save(progress: ExamProgress): void {
        if (!this.storage) throw new Error('Progress cannot be saved: browser storage is not available.');
        this.storage.setItem(KEY_PREFIX + progress.learnerId, JSON.stringify(progress));
    }
}
