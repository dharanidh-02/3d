/**
 * Task 8 Exam Prep: the question bank.
 *
 * Two sources, one bank:
 *   1. The existing Learning Paths knowledge-check questions, reused by reference (not copied)
 *      and filed under an exam subject. Their difficulty is Beginner for units at level L0–L1
 *      and Intermediate otherwise: they test recall and understanding, so none is Advanced.
 *   2. Questions written for Exam Prep (newQuestions.ts): true/false, multiple-select and
 *      scenario questions. Scenario questions are the Advanced ones.
 *
 * Glossary links are derived: a term is linked when its name or abbreviation appears in the
 * question or its explanation.
 */

import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../../learning-paths/tracks/data/tracks';
import type { ExamQuestion, ExamSubject, ExamSubjectId } from '../types';
import { NEW_EXAM_QUESTIONS } from './newQuestions';

export const EXAM_SUBJECTS: ExamSubject[] = [
    { id: 'fundamentals', name: 'Robotics Fundamentals' },
    { id: 'robot-families', name: 'Robot Families and Classification' },
    { id: 'components', name: 'Robot Components' },
    { id: 'kinematics', name: 'Robot Kinematics and Motion' },
    { id: 'automation', name: 'Industrial Automation' },
    { id: 'plc-control', name: 'PLC and Control Systems' },
    { id: 'sensors-actuators', name: 'Sensors and Actuators' },
    { id: 'safety', name: 'Robot Safety' },
    { id: 'vision', name: 'Machine Vision and Perception' },
    { id: 'physical-ai', name: 'Physical AI' },
    { id: 'mobile-robots', name: 'Autonomous Mobile Robots' },
    { id: 'networks', name: 'Industrial Networks and Communication' },
    { id: 'digital-twin', name: 'Digital Twin and Simulation' },
    { id: 'maintenance', name: 'Industrial Maintenance and Troubleshooting' },
];

/** Exam subject of each Learning Paths unit. */
const UNIT_SUBJECT: Record<string, ExamSubjectId> = {
    'eng-u01': 'fundamentals', 'eng-u02': 'fundamentals', 'eng-u03': 'sensors-actuators', 'eng-u04': 'components', 'eng-u05': 'kinematics',
    'eng-u06': 'plc-control', 'eng-u07': 'digital-twin', 'eng-u08': 'vision', 'eng-u09': 'physical-ai', 'eng-u10': 'safety',
    'auto-u01': 'automation', 'auto-u02': 'sensors-actuators', 'auto-u03': 'automation', 'auto-u04': 'sensors-actuators', 'auto-u05': 'plc-control',
    'auto-u06': 'automation', 'auto-u07': 'networks', 'auto-u08': 'safety', 'auto-u09': 'digital-twin', 'auto-u10': 'automation',
    'perc-u01': 'vision', 'perc-u02': 'vision', 'perc-u03': 'vision', 'perc-u04': 'vision', 'perc-u05': 'vision', 'perc-u06': 'vision', 'perc-u07': 'vision', 'perc-u08': 'vision',
    'pai-u01': 'physical-ai', 'pai-u02': 'physical-ai', 'pai-u03': 'physical-ai', 'pai-u04': 'physical-ai', 'pai-u05': 'physical-ai', 'pai-u06': 'physical-ai', 'pai-u07': 'physical-ai',
    'tech-u01': 'safety', 'tech-u02': 'fundamentals', 'tech-u03': 'fundamentals', 'tech-u04': 'robot-families', 'tech-u05': 'components',
    'tech-u06': 'kinematics', 'tech-u07': 'maintenance', 'tech-u08': 'maintenance', 'tech-u09': 'maintenance', 'tech-u10': 'maintenance',
};

/** Questions whose subject differs from the rest of their unit. */
const QUESTION_SUBJECT: Record<string, ExamSubjectId> = {
    'eng-u02-q3': 'components',
    'eng-u08-q1': 'kinematics',
    'tech-u04-q2': 'mobile-robots',
    'tech-u04-q3': 'automation',
    'perc-u06-q2': 'sensors-actuators',
};

const PRACTICE_PREFIX = /^Practice simulation:\s*/;

const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_TERMS = 3;

/** Glossary terms named in a text: full names case-insensitively, abbreviations exactly. */
export function findGlossaryTerms(text: string): string[] {
    const found: string[] = [];
    for (const t of GLOSSARY_TERMS) {
        const byName = new RegExp(`(^|[^A-Za-z])${escape(t.term)}s?([^A-Za-z]|$)`, 'i').test(text);
        const byAbbreviation = !!t.abbreviation && t.abbreviation.length >= 2 && new RegExp(`(^|[^A-Za-z0-9])${escape(t.abbreviation)}([^A-Za-z0-9]|$)`).test(text);
        if (byName || byAbbreviation) found.push(t.id);
    }
    return found.slice(0, MAX_TERMS);
}

function reusedQuestions(): ExamQuestion[] {
    const ds = DEFAULT_LEARNING_TRACKS_DATASET;
    return ds.assessments.flatMap((assessment) => {
        const unit = ds.units.find((u) => u.id === assessment.unitId)!;
        const subject = UNIT_SUBJECT[unit.id];
        if (!subject) throw new Error(`Exam Prep: unit "${unit.id}" has no exam subject.`);
        return assessment.questions.map((q): ExamQuestion => ({
            id: `lp-${q.id}`,
            text: q.prompt.replace(PRACTICE_PREFIX, ''),
            scenario: null,
            subjectId: QUESTION_SUBJECT[q.id] ?? subject,
            topic: unit.title,
            difficulty: unit.difficultyLevel <= 'L1' ? 'Beginner' : 'Intermediate',
            type: 'mcq',
            options: q.options,
            correctIndexes: [q.correctIndex],
            explanation: q.explanation,
            learningObjective: unit.learningObjectives[0],
            glossaryTermIds: [],
            unitId: unit.id,
            componentIds: [],
            referenceIds: [],
            evidence: q.evidence,
            sources: q.sources,
            practiceSimulation: PRACTICE_PREFIX.test(q.prompt),
            origin: 'learning-paths',
        }));
    });
}

export const EXAM_QUESTIONS: ExamQuestion[] = [...reusedQuestions(), ...NEW_EXAM_QUESTIONS].map((q) => ({ ...q, glossaryTermIds: findGlossaryTerms(`${q.scenario ?? ''} ${q.text} ${q.explanation}`) }));
