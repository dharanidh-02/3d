/**
 * Task 8 Exam Prep: types. Pure data, no React.
 */

import type { SourceReference } from '../knowledge/schemas/types';
import type { EvidenceLabel } from '../industry-map/schemas/explorer';

export type ExamSubjectId =
    | 'fundamentals'
    | 'robot-families'
    | 'components'
    | 'kinematics'
    | 'automation'
    | 'plc-control'
    | 'sensors-actuators'
    | 'safety'
    | 'vision'
    | 'physical-ai'
    | 'mobile-robots'
    | 'networks'
    | 'digital-twin'
    | 'maintenance';

export interface ExamSubject {
    id: ExamSubjectId;
    name: string;
}

export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type QuestionType = 'mcq' | 'true-false' | 'multi-select' | 'scenario';

/** A research citation plus the text that must be on the cited page (checked by a test). */
export interface ExamSource extends SourceReference {
    match: string;
}

/** A question as stored, including its answer. Never sent to the question screen as is. */
export interface ExamQuestion {
    id: string;
    text: string;
    /** The industrial situation the question is about (scenario questions only). */
    scenario: string | null;
    subjectId: ExamSubjectId;
    topic: string;
    difficulty: Difficulty;
    type: QuestionType;
    options: string[];
    /** Indexes of every correct option. One for mcq, true-false and scenario. */
    correctIndexes: number[];
    explanation: string;
    learningObjective: string;
    glossaryTermIds: string[];
    /** Learning Paths unit the question belongs to or supports, when there is one. */
    unitId: string | null;
    componentIds: string[];
    referenceIds: string[];
    evidence: EvidenceLabel;
    sources: ExamSource[] | SourceReference[];
    /** True when the question uses invented numbers. */
    practiceSimulation: boolean;
    /** reused: an existing Learning Paths knowledge-check question. written: new for Exam Prep. */
    origin: 'learning-paths' | 'exam-prep';
}

/** What the question screen receives: no answer and no explanation. */
export type PresentedQuestion = Omit<ExamQuestion, 'correctIndexes' | 'explanation' | 'sources' | 'evidence'>;

export interface QuestionFilters {
    subjectId?: ExamSubjectId | null;
    topic?: string | null;
    difficulty?: Difficulty | null;
    type?: QuestionType | null;
}

export type SessionMode = 'practice' | 'mock' | 'revision' | 'incorrect';

export interface AssessmentConfig {
    mode: SessionMode;
    title: string;
    filters: QuestionFilters;
    /** Number of questions requested. */
    count: number;
    /** Changes which questions are drawn and their order. The same seed gives the same assessment. */
    seed: number;
    /** Mock tests only. null means untimed. */
    timeLimitSeconds: number | null;
}

export interface ExamSession {
    config: AssessmentConfig;
    questionIds: string[];
    /** Selected option indexes per question. */
    answers: Record<string, number[]>;
    /** Practice modes: questions whose answer has been submitted and checked. */
    checked: string[];
    marked: string[];
    index: number;
    startedAt: string;
    status: 'in-progress' | 'submitted';
    submittedAt: string | null;
}

export interface QuestionOutcome {
    questionId: string;
    selected: number[];
    answered: boolean;
    correct: boolean;
}

export interface GroupScore {
    key: string;
    label: string;
    total: number;
    correct: number;
    incorrect: number;
    unanswered: number;
    scorePercent: number;
}

/**
 * Scoring policy (the same everywhere):
 *   one mark per question; no negative marking; a multiple-select question earns its mark
 *   only when exactly the correct options are selected; an unanswered question earns nothing.
 *   Score = correct / total questions. Accuracy = correct / attempted questions.
 *   No pass mark is defined: the platform has no examination standard to apply.
 */
export interface AssessmentResult {
    id: string;
    title: string;
    mode: SessionMode;
    config: AssessmentConfig;
    startedAt: string;
    submittedAt: string;
    total: number;
    attempted: number;
    correct: number;
    incorrect: number;
    unanswered: number;
    scorePercent: number;
    /** null when nothing was attempted. */
    accuracyPercent: number | null;
    timeTakenSeconds: number;
    timed: boolean;
    outcomes: QuestionOutcome[];
    bySubject: GroupScore[];
    byDifficulty: GroupScore[];
    /** Subjects with at least one wrong or unanswered question, weakest first. */
    revisionAreas: GroupScore[];
}

export interface QuestionStat {
    attempts: number;
    correct: number;
    lastCorrect: boolean;
    lastAt: string;
}

/** One learner's Exam Prep record. */
export interface ExamProgress {
    learnerId: string;
    questionStats: Record<string, QuestionStat>;
    /** Questions whose most recent answer was wrong. No duplicates. */
    incorrectIds: string[];
    /** Completed mock tests, oldest first. */
    results: AssessmentResult[];
}

export interface PerformanceOverview {
    hasData: boolean;
    questionsAttempted: number;
    answersGiven: number;
    correctAnswers: number;
    incorrectAnswers: number;
    accuracyPercent: number | null;
    completedAssessments: number;
    toRevise: number;
    lastActivity: string | null;
}
