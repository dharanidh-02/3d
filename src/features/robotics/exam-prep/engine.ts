/**
 * Task 8 Exam Prep: question queries, assessment building, the session state machine,
 * evaluation and results. Pure and deterministic: no randomness, no clock except the
 * timestamps passed in.
 *
 * This is the only place answers are checked. The question screen receives
 * PresentedQuestion objects, which carry no answer; in a mock test getFeedback() returns
 * nothing until the test is submitted.
 */

import { DASHBOARD_MODULES } from '../dashboard/registry';
import type { DashboardModuleDefinition } from '../dashboard/types';
import { GLOSSARY_TERMS } from '../glossary/data/terms';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../learning-paths/tracks/data/tracks';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../parts-explorer/relationships/engine';
import { getReferenceById } from '../reference-library/queries/retrieval';
import { EXAM_QUESTIONS, EXAM_SUBJECTS } from './data/bank';
import type {
    AssessmentConfig,
    AssessmentResult,
    Difficulty,
    ExamQuestion,
    ExamSession,
    ExamSubjectId,
    GroupScore,
    PresentedQuestion,
    QuestionFilters,
    QuestionOutcome,
    QuestionType,
} from './types';

export const DIFFICULTIES: Difficulty[] = ['Beginner', 'Intermediate', 'Advanced'];
export const QUESTION_TYPES: { id: QuestionType; label: string }[] = [
    { id: 'mcq', label: 'Multiple choice' },
    { id: 'true-false', label: 'True or false' },
    { id: 'multi-select', label: 'Multiple select' },
    { id: 'scenario', label: 'Scenario' },
];

const percent = (part: number, whole: number): number => (whole <= 0 ? 0 : Math.round((part / whole) * 100));

/* ---------------- Bank queries ---------------- */

export function getAllQuestions(bank: ExamQuestion[] = EXAM_QUESTIONS): ExamQuestion[] {
    return bank;
}

export function getQuestionById(id: string, bank: ExamQuestion[] = EXAM_QUESTIONS): ExamQuestion | undefined {
    return bank.find((q) => q.id === id);
}

export function filterQuestions(filters: QuestionFilters, bank: ExamQuestion[] = EXAM_QUESTIONS): ExamQuestion[] {
    return bank.filter((q) => (!filters.subjectId || q.subjectId === filters.subjectId) && (!filters.topic || q.topic === filters.topic) && (!filters.difficulty || q.difficulty === filters.difficulty) && (!filters.type || q.type === filters.type));
}

export interface SubjectSummary {
    id: ExamSubjectId;
    name: string;
    count: number;
    byDifficulty: Record<Difficulty, number>;
    topics: string[];
}

export function getSubjectSummaries(bank: ExamQuestion[] = EXAM_QUESTIONS): SubjectSummary[] {
    return EXAM_SUBJECTS.map((s) => {
        const qs = bank.filter((q) => q.subjectId === s.id);
        const count = (d: Difficulty) => qs.filter((q) => q.difficulty === d).length;
        return { id: s.id, name: s.name, count: qs.length, byDifficulty: { Beginner: count('Beginner'), Intermediate: count('Intermediate'), Advanced: count('Advanced') }, topics: [...new Set(qs.map((q) => q.topic))].sort() };
    });
}

export function getTopics(subjectId: ExamSubjectId | null | undefined, bank: ExamQuestion[] = EXAM_QUESTIONS): string[] {
    return [...new Set(bank.filter((q) => !subjectId || q.subjectId === subjectId).map((q) => q.topic))].sort();
}

export const subjectName = (id: string): string => EXAM_SUBJECTS.find((s) => s.id === id)?.name ?? id;

/** Removes the answer, explanation and evidence, for the question screen. */
export function toPresentedQuestion(q: ExamQuestion): PresentedQuestion {
    const { correctIndexes: _answer, explanation: _explanation, sources: _sources, evidence: _evidence, ...presented } = q;
    void _answer;
    void _explanation;
    void _sources;
    void _evidence;
    return presented;
}

export interface QuestionLinks {
    glossaryTerms: { id: string; term: string }[];
    unit: { id: string; title: string; pathTitle: string } | null;
    components: { id: string; name: string }[];
    references: { id: string; name: string }[];
    /** Built modules where the related material lives. */
    modules: { moduleId: string; name: string; icon: string; href: string }[];
}

/** Related learning material for a question. A module is linked only when it is built. */
export function getQuestionLinks(q: ExamQuestion, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): QuestionLinks {
    const ds = DEFAULT_LEARNING_TRACKS_DATASET;
    const unitRecord = q.unitId ? ds.units.find((u) => u.id === q.unitId) : undefined;
    const glossaryTerms = q.glossaryTermIds.map((id) => GLOSSARY_TERMS.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t).map((t) => ({ id: t.id, term: t.term }));
    const components = q.componentIds.map((id) => DEFAULT_PARTS_EXPLORER_DATASET.components.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c).map((c) => ({ id: c.id, name: c.name }));
    const references = q.referenceIds.map((id) => getReferenceById(id)).filter((r): r is NonNullable<typeof r> => !!r).map((r) => ({ id: r.id, name: r.name }));
    const modules: QuestionLinks['modules'] = [];
    const link = (moduleId: string, wanted: boolean) => {
        const m = registry.find((x) => x.id === moduleId);
        if (wanted && m && m.implementation === 'built' && m.href) modules.push({ moduleId, name: m.name, icon: m.icon, href: m.href });
    };
    link('glossary', glossaryTerms.length > 0);
    link('learning-paths', !!unitRecord);
    link('parts-explorer', components.length > 0);
    link('reference-library', references.length > 0);
    link('industry-scenarios', q.type === 'scenario');
    return {
        glossaryTerms,
        unit: unitRecord ? { id: unitRecord.id, title: unitRecord.title, pathTitle: ds.tracks.find((p) => p.id === unitRecord.pathId)?.title ?? unitRecord.pathId } : null,
        components,
        references,
        modules,
    };
}

/* ---------------- Building an assessment ---------------- */

/** FNV-1a hash: a fixed, repeatable ordering key for a (seed, question) pair. */
function hash(text: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
}

/** Orders questions by a seeded hash. The same seed always gives the same order. */
export function orderBySeed(ids: string[], seed: number): string[] {
    return [...ids].sort((a, b) => hash(`${seed}:${a}`) - hash(`${seed}:${b}`) || a.localeCompare(b));
}

/**
 * Draws the questions of an assessment: the filtered bank, ordered by the seed, cut to the
 * requested count. Pass `candidateIds` to draw from a given list instead (revision modes).
 */
export function selectQuestions(config: AssessmentConfig, bank: ExamQuestion[] = EXAM_QUESTIONS, candidateIds?: string[]): string[] {
    const allowed = new Set(filterQuestions(config.filters, bank).map((q) => q.id));
    const count = Math.max(0, Math.floor(config.count));
    if (candidateIds) return candidateIds.filter((id) => allowed.has(id)).slice(0, count);
    return orderBySeed([...allowed], config.seed).slice(0, count);
}

export function startSession(config: AssessmentConfig, now: string, bank: ExamQuestion[] = EXAM_QUESTIONS, candidateIds?: string[]): ExamSession {
    return { config, questionIds: selectQuestions(config, bank, candidateIds), answers: {}, checked: [], marked: [], index: 0, startedAt: now, status: 'in-progress', submittedAt: null };
}

/* ---------------- Session state ---------------- */

export const isPracticeMode = (session: ExamSession): boolean => session.config.mode !== 'mock';

export type SessionAction =
    | { type: 'select'; optionIndex: number }
    | { type: 'clear' }
    | { type: 'next' }
    | { type: 'previous' }
    | { type: 'goto'; index: number }
    | { type: 'toggle-mark' }
    | { type: 'check' }
    | { type: 'retry' }
    | { type: 'submit'; now: string };

export function sessionReducer(session: ExamSession, action: SessionAction, bank: ExamQuestion[] = EXAM_QUESTIONS): ExamSession {
    const id = session.questionIds[session.index];
    const question = id ? getQuestionById(id, bank) : undefined;
    const locked = session.status === 'submitted' || (!!id && session.checked.includes(id));
    switch (action.type) {
        case 'select': {
            if (!question || locked || action.optionIndex < 0 || action.optionIndex >= question.options.length || !Number.isInteger(action.optionIndex)) return session;
            const current = session.answers[id] ?? [];
            // Single-answer types replace the selection; multiple-select toggles the option.
            const next = question.type === 'multi-select' ? (current.includes(action.optionIndex) ? current.filter((i) => i !== action.optionIndex) : [...current, action.optionIndex].sort((a, b) => a - b)) : [action.optionIndex];
            return { ...session, answers: { ...session.answers, [id]: next } };
        }
        case 'clear': {
            if (!id || locked) return session;
            const answers = { ...session.answers };
            delete answers[id];
            return { ...session, answers };
        }
        case 'next':
            return session.index < session.questionIds.length - 1 ? { ...session, index: session.index + 1 } : session;
        case 'previous':
            return session.index > 0 ? { ...session, index: session.index - 1 } : session;
        case 'goto':
            return Number.isInteger(action.index) && action.index >= 0 && action.index < session.questionIds.length ? { ...session, index: action.index } : session;
        case 'toggle-mark':
            if (!id || session.status === 'submitted') return session;
            return { ...session, marked: session.marked.includes(id) ? session.marked.filter((m) => m !== id) : [...session.marked, id] };
        case 'check':
            // Practice modes only: an answer is needed before it can be checked.
            if (!id || !isPracticeMode(session) || locked || !(session.answers[id]?.length > 0)) return session;
            return { ...session, checked: [...session.checked, id] };
        case 'retry': {
            if (!id || !isPracticeMode(session) || session.status === 'submitted' || !session.checked.includes(id)) return session;
            const answers = { ...session.answers };
            delete answers[id];
            return { ...session, answers, checked: session.checked.filter((c) => c !== id) };
        }
        case 'submit':
            return session.status === 'submitted' ? session : { ...session, status: 'submitted', submittedAt: action.now };
    }
}

/* ---------------- Evaluation ---------------- */

/** Correct only when exactly the correct options are selected. */
export function isCorrectAnswer(question: ExamQuestion, selected: number[] | undefined): boolean {
    const chosen = [...new Set(selected ?? [])].sort((a, b) => a - b);
    const correct = [...question.correctIndexes].sort((a, b) => a - b);
    return chosen.length > 0 && chosen.length === correct.length && chosen.every((v, i) => v === correct[i]);
}

export interface QuestionFeedback {
    correct: boolean;
    correctIndexes: number[];
    explanation: string;
    question: ExamQuestion;
}

/**
 * Feedback for a question of a session. Practice modes: after the answer is checked.
 * Mock test: only after the whole test is submitted. Otherwise null.
 */
export function getFeedback(session: ExamSession, questionId: string, bank: ExamQuestion[] = EXAM_QUESTIONS): QuestionFeedback | null {
    const question = getQuestionById(questionId, bank);
    if (!question || !session.questionIds.includes(questionId)) return null;
    const revealed = session.status === 'submitted' || (isPracticeMode(session) && session.checked.includes(questionId));
    if (!revealed) return null;
    return { correct: isCorrectAnswer(question, session.answers[questionId]), correctIndexes: question.correctIndexes, explanation: question.explanation, question };
}

export interface SessionCounts {
    total: number;
    answered: number;
    unanswered: number;
    marked: number;
}

export function getSessionCounts(session: ExamSession): SessionCounts {
    const answered = session.questionIds.filter((id) => (session.answers[id]?.length ?? 0) > 0).length;
    return { total: session.questionIds.length, answered, unanswered: session.questionIds.length - answered, marked: session.marked.length };
}

/** Seconds left on a timed test. null when the test is untimed. Never negative. */
export function getRemainingSeconds(session: ExamSession, now: string): number | null {
    if (session.config.timeLimitSeconds === null) return null;
    const elapsed = Math.floor((new Date(now).getTime() - new Date(session.startedAt).getTime()) / 1000);
    return Math.max(0, session.config.timeLimitSeconds - elapsed);
}

function groupScores(outcomes: QuestionOutcome[], keyOf: (q: ExamQuestion) => string, labelOf: (key: string) => string, order: string[], bank: ExamQuestion[]): GroupScore[] {
    const groups = new Map<string, QuestionOutcome[]>();
    for (const o of outcomes) {
        const q = getQuestionById(o.questionId, bank);
        if (!q) continue;
        const key = keyOf(q);
        groups.set(key, [...(groups.get(key) ?? []), o]);
    }
    return order
        .filter((key) => groups.has(key))
        .map((key) => {
            const list = groups.get(key)!;
            const correct = list.filter((o) => o.correct).length;
            const unanswered = list.filter((o) => !o.answered).length;
            return { key, label: labelOf(key), total: list.length, correct, incorrect: list.length - correct - unanswered, unanswered, scorePercent: percent(correct, list.length) };
        });
}

/** The result of a session, by the scoring policy documented on AssessmentResult. */
export function generateResult(session: ExamSession, now: string, bank: ExamQuestion[] = EXAM_QUESTIONS): AssessmentResult {
    const submittedAt = session.submittedAt ?? now;
    const outcomes: QuestionOutcome[] = session.questionIds.map((questionId) => {
        const selected = session.answers[questionId] ?? [];
        const question = getQuestionById(questionId, bank);
        return { questionId, selected, answered: selected.length > 0, correct: !!question && isCorrectAnswer(question, selected) };
    });
    const total = outcomes.length;
    const attempted = outcomes.filter((o) => o.answered).length;
    const correct = outcomes.filter((o) => o.correct).length;
    const bySubject = groupScores(outcomes, (q) => q.subjectId, subjectName, EXAM_SUBJECTS.map((s) => s.id), bank);
    const elapsed = Math.max(0, Math.floor((new Date(submittedAt).getTime() - new Date(session.startedAt).getTime()) / 1000));
    const limit = session.config.timeLimitSeconds;
    return {
        id: `${session.config.mode}-${session.startedAt}`,
        title: session.config.title,
        mode: session.config.mode,
        config: session.config,
        startedAt: session.startedAt,
        submittedAt,
        total,
        attempted,
        correct,
        incorrect: attempted - correct,
        unanswered: total - attempted,
        scorePercent: percent(correct, total),
        accuracyPercent: attempted ? percent(correct, attempted) : null,
        timeTakenSeconds: limit === null ? elapsed : Math.min(elapsed, limit),
        timed: limit !== null,
        outcomes,
        bySubject,
        byDifficulty: groupScores(outcomes, (q) => q.difficulty, (k) => k, DIFFICULTIES, bank),
        revisionAreas: bySubject.filter((g) => g.correct < g.total).sort((a, b) => a.scorePercent - b.scorePercent || a.label.localeCompare(b.label)),
    };
}
