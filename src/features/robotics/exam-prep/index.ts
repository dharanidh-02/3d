/**
 * Task 8 Exam Prep: public API.
 */

export * from './types';
export { EXAM_QUESTIONS, EXAM_SUBJECTS, findGlossaryTerms } from './data/bank';
export * from './engine';
export * from './progress';
export { validateExamBank, type ExamIssue, type ExamValidationReport } from './validate';
