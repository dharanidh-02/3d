import type { ContentBase } from '../types';
import type { Question } from '../learning-paths/types';

/** Exam Prep: question sets for interviews and trade exams. Same question shape as Learning Paths. */
export type PrepSet = ContentBase & {
    title: string;
    /** What it prepares for, without claiming an official exam unless the lead confirms. */
    for: string;
    questions: Question[];
};
