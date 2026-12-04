/**
 * Task 8 Exam Prep: question-bank validation.
 */

import { GLOSSARY_TERMS } from '../glossary/data/terms';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../learning-paths/tracks/data/tracks';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../parts-explorer/relationships/engine';
import { getReferenceById } from '../reference-library/queries/retrieval';
import { EXAM_QUESTIONS, EXAM_SUBJECTS } from './data/bank';
import type { ExamQuestion } from './types';

export interface ExamIssue {
    code: string;
    questionId: string;
    message: string;
}

export interface ExamValidationReport {
    valid: boolean;
    totals: { questions: number; subjects: number; reused: number; written: number; verified: number; inferred: number; generic: number };
    errors: ExamIssue[];
}

const normalise = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function validateExamBank(bank: ExamQuestion[] = EXAM_QUESTIONS): ExamValidationReport {
    const errors: ExamIssue[] = [];
    const err = (code: string, questionId: string, message: string) => errors.push({ code, questionId, message });
    const subjects = new Set<string>(EXAM_SUBJECTS.map((s) => s.id));
    const terms = new Set(GLOSSARY_TERMS.map((t) => t.id));
    const units = new Set(DEFAULT_LEARNING_TRACKS_DATASET.units.map((u) => u.id));
    const components = new Set(DEFAULT_PARTS_EXPLORER_DATASET.components.map((c) => c.id));
    const ids = new Set<string>();
    const texts = new Map<string, string>();
    const filled = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

    for (const q of bank) {
        const id = q?.id ?? '(missing id)';
        if (!q || !filled(q.id)) {
            err('INVALID_ID', id, 'A question needs an id.');
            continue;
        }
        if (ids.has(q.id)) err('DUPLICATE_ID', q.id, 'Duplicate question id.');
        ids.add(q.id);
        if (!filled(q.text) || !filled(q.explanation) || !filled(q.topic) || !filled(q.learningObjective)) {
            err('INCOMPLETE', q.id, 'Text, explanation, topic and learning objective are required.');
            continue;
        }
        // The same wording twice is a duplicate, unless the scenario differs.
        const key = normalise(`${q.scenario ?? ''} ${q.text}`);
        if (texts.has(key)) err('DUPLICATE_QUESTION', q.id, `Same question as "${texts.get(key)}".`);
        texts.set(key, q.id);

        if (!subjects.has(q.subjectId)) err('UNKNOWN_SUBJECT', q.id, `Unknown subject "${q.subjectId}".`);
        if (!['Beginner', 'Intermediate', 'Advanced'].includes(q.difficulty)) err('INVALID_DIFFICULTY', q.id, 'Unknown difficulty.');
        if (!Array.isArray(q.options) || q.options.some((o) => !filled(o)) || new Set(q.options).size !== q.options.length) {
            err('INVALID_OPTIONS', q.id, 'Options must be distinct, non-empty text.');
            continue;
        }
        const n = q.options.length;
        const c = q.correctIndexes ?? [];
        if (!c.length || c.some((i) => !Number.isInteger(i) || i < 0 || i >= n) || new Set(c).size !== c.length) err('INVALID_ANSWER', q.id, 'Every correct answer must be one of the options, listed once.');
        if (q.type === 'true-false') {
            if (n !== 2 || q.options[0] !== 'True' || q.options[1] !== 'False' || c.length !== 1) err('INVALID_TYPE', q.id, 'A true/false question has the options True and False and one answer.');
        } else if (q.type === 'multi-select') {
            if (n !== 4 || c.length < 2 || c.length >= n) err('INVALID_TYPE', q.id, 'A multiple-select question has four options, at least two correct and at least one wrong.');
            if (!/select every correct answer/i.test(q.text)) err('INVALID_TYPE', q.id, 'A multiple-select question must tell the learner to select every correct answer.');
        } else if (q.type === 'mcq' || q.type === 'scenario') {
            if (n !== 4 || c.length !== 1) err('INVALID_TYPE', q.id, 'This question type has four options and one answer.');
        } else err('INVALID_TYPE', q.id, 'Unknown question type.');
        if ((q.type === 'scenario') !== filled(q.scenario)) err('INVALID_TYPE', q.id, 'Only scenario questions have a scenario, and they must have one.');
        if (q.type === 'scenario' && q.difficulty !== 'Advanced') err('INVALID_DIFFICULTY', q.id, 'Scenario questions are Advanced.');

        for (const t of q.glossaryTermIds ?? []) if (!terms.has(t)) err('MISSING_REFERENCE', q.id, `Unknown glossary term "${t}".`);
        if (q.unitId !== null && !units.has(q.unitId)) err('MISSING_REFERENCE', q.id, `Unknown learning unit "${q.unitId}".`);
        for (const comp of q.componentIds ?? []) if (!components.has(comp)) err('MISSING_REFERENCE', q.id, `Unknown component "${comp}".`);
        for (const r of q.referenceIds ?? []) if (!getReferenceById(r)) err('MISSING_REFERENCE', q.id, `Unknown reference "${r}".`);

        if (!['Verified', 'Inferred', 'Generic'].includes(q.evidence)) err('INVALID_EVIDENCE', q.id, 'Unknown evidence label.');
        if ((q.evidence === 'Generic') !== (q.sources.length === 0)) err('EVIDENCE', q.id, 'Only Generic questions have no source, and they must have none.');
        const prose = `${q.scenario ?? ''} ${q.text} ${q.options.join(' ')}`;
        const hasInventedNumber = /\d+(\.\d+)?\s?(N·m|N|kg|rpm|bar|kW|ms)(?![A-Za-z/])/.test(prose);
        if (hasInventedNumber !== q.practiceSimulation) err('PRACTICE_LABEL', q.id, 'A question with invented values must carry the Practice simulation label, and only such a question.');
        if (/\p{Extended_Pictographic}/u.test(prose + q.explanation)) err('EMOJI', q.id, 'No emoji.');
    }
    for (const s of EXAM_SUBJECTS) if (!bank.some((q) => q?.subjectId === s.id)) err('EMPTY_SUBJECT', s.id, `Subject "${s.name}" has no questions.`);

    const count = (label: string) => bank.filter((q) => q?.evidence === label).length;
    return {
        valid: errors.length === 0,
        totals: { questions: bank.length, subjects: EXAM_SUBJECTS.length, reused: bank.filter((q) => q?.origin === 'learning-paths').length, written: bank.filter((q) => q?.origin === 'exam-prep').length, verified: count('Verified'), inferred: count('Inferred'), generic: count('Generic') },
        errors,
    };
}
