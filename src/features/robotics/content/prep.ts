import type { PrepSet } from '@/features/modules/exam-prep/types';
import { EXAM_QUESTIONS, EXAM_SUBJECTS } from '../exam-prep/data/bank';

/**
 * Exam Prep content in the shared module format, derived from the Robotics question bank
 * (src/features/robotics/exam-prep) so there is one set of questions. The shared format
 * holds one answer per question, so multiple-select questions are not included here.
 * These are practice questions; no official exam is claimed.
 */
export const PREP_SETS: PrepSet[] = EXAM_SUBJECTS.map((subject) => ({
    id: subject.id,
    evidence: 'generic' as const,
    title: subject.name,
    for: 'Practice and revision of the Robotics learning content',
    questions: EXAM_QUESTIONS.filter((q) => q.subjectId === subject.id && q.type !== 'multi-select').map((q) => ({
        id: q.id,
        prompt: q.scenario ? `${q.scenario} ${q.text}` : q.text,
        choices: q.options,
        answer: q.correctIndexes[0],
        explain: q.explanation,
    })),
}));
