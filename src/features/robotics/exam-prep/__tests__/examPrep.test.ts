import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { DeviceDashboardDataSource, loadDashboard } from '../../dashboard/service';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../../learning-paths/tracks/data/tracks';
import { demoTutorReply } from '../../ui/tutor';
import {
    BrowserExamProgressStore,
    DIFFICULTIES,
    EXAM_QUESTIONS,
    EXAM_SUBJECTS,
    InMemoryExamProgressStore,
    QUESTION_TYPES,
    emptyExamProgress,
    filterQuestions,
    findGlossaryTerms,
    generateResult,
    getExamActivity,
    getFeedback,
    getIncorrectQuestionIds,
    getPerformanceOverview,
    getQuestionById,
    getQuestionLinks,
    getRemainingSeconds,
    getRevisionQueue,
    getSessionCounts,
    getSubjectSummaries,
    getTopics,
    isCorrectAnswer,
    orderBySeed,
    parseStoredExamProgress,
    recordAnswer,
    recordResult,
    selectQuestions,
    sessionReducer,
    startSession,
    toPresentedQuestion,
    validateExamBank,
    type AssessmentConfig,
    type ExamQuestion,
    type ExamSession,
    type ExamSource,
} from '../index';

const ROOT = process.cwd();
const UI = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'exam-prep', 'ui', 'ExamPrep.tsx'), 'utf8');
const T0 = '2026-12-01T09:00:00.000Z';
const ME = 'learner-1';
const config = (partial: Partial<AssessmentConfig> = {}): AssessmentConfig => ({ mode: 'mock', title: 'Test', filters: {}, count: 10, seed: 1, timeLimitSeconds: null, ...partial });
const q = (id: string) => getQuestionById(id)!;
const wrongFor = (question: ExamQuestion) => [question.options.findIndex((_, i) => !question.correctIndexes.includes(i))];

/** Answers the current question of a session with the given option indexes. */
function answer(session: ExamSession, indexes: number[]): ExamSession {
    return indexes.reduce((s, optionIndex) => sessionReducer(s, { type: 'select', optionIndex }), session);
}

/** Answers every question of a mock session: `plan` says correct, wrong or skip per position. */
function sit(session: ExamSession, plan: ('correct' | 'wrong' | 'skip')[]): ExamSession {
    let s = session;
    plan.forEach((what, i) => {
        s = sessionReducer(s, { type: 'goto', index: i });
        const question = q(s.questionIds[i]);
        if (what !== 'skip') s = answer(s, what === 'correct' ? question.correctIndexes : wrongFor(question));
    });
    return s;
}

describe('Task 8 Exam Prep', () => {
    it('1. loads a valid bank of about 150 questions across 14 subjects', () => {
        const report = validateExamBank();
        assert.deepEqual(report.errors, []);
        assert.equal(report.valid, true);
        assert.deepEqual(report.totals, { questions: 185, subjects: 14, reused: 135, written: 50, verified: 42, inferred: 0, generic: 143 });
        assert.equal(EXAM_SUBJECTS.length, 14);
        for (const s of getSubjectSummaries()) assert.ok(s.count >= 7, `${s.name}: ${s.count}`);
        assert.equal(getSubjectSummaries().reduce((n, s) => n + s.count, 0), EXAM_QUESTIONS.length);
        const byType = Object.fromEntries(QUESTION_TYPES.map((t) => [t.id, EXAM_QUESTIONS.filter((x) => x.type === t.id).length]));
        assert.deepEqual(byType, { mcq: 149, 'true-false': 14, 'multi-select': 8, scenario: 14 });
        const byDifficulty = Object.fromEntries(DIFFICULTIES.map((d) => [d, EXAM_QUESTIONS.filter((x) => x.difficulty === d).length]));
        assert.deepEqual(byDifficulty, { Beginner: 65, Intermediate: 106, Advanced: 14 });
        for (const x of EXAM_QUESTIONS) {
            assert.ok(x.text && x.explanation && x.topic && x.learningObjective, x.id);
            assert.equal(getQuestionById(x.id), x);
        }
        assert.equal(getQuestionById('nope'), undefined);
    });

    it('1b. reuses the Learning Paths questions instead of copying them, and every citation is real', () => {
        const ds = DEFAULT_LEARNING_TRACKS_DATASET;
        const source = ds.assessments.flatMap((a) => a.questions);
        const reused = EXAM_QUESTIONS.filter((x) => x.origin === 'learning-paths');
        assert.equal(reused.length, source.length);
        for (const x of reused) {
            const original = source.find((o) => `lp-${o.id}` === x.id)!;
            assert.equal(x.options, original.options, 'the same option array, not a copy');
            assert.deepEqual(x.correctIndexes, [original.correctIndex]);
            assert.equal(x.explanation, original.explanation);
            assert.ok(ds.units.some((u) => u.id === x.unitId && u.title === x.topic));
            assert.notEqual(x.difficulty, 'Advanced', 'recall questions are never Advanced');
        }
        assert.equal(EXAM_QUESTIONS.filter((x) => x.practiceSimulation).length, 1, 'the one question with invented numbers keeps its Practice simulation label');
        assert.ok(!EXAM_QUESTIONS.find((x) => x.practiceSimulation)!.text.startsWith('Practice simulation'));

        const pages = new Map<number, string>();
        let buffer: string[] = [];
        for (const line of readFileSync(join(ROOT, 'docs', 'research', 'Sector Research — Robotics, Physical AI & Industrial Automation.txt'), 'utf8').split(/\r?\n/)) {
            buffer.push(line);
            const m = line.match(/Page (\d+) of 105/);
            if (m) {
                pages.set(Number(m[1]), buffer.join('\n'));
                buffer = [];
            }
        }
        let checked = 0;
        for (const x of EXAM_QUESTIONS.filter((y) => y.origin === 'exam-prep')) {
            assert.equal(x.evidence === 'Verified', x.sources.length > 0, x.id);
            for (const s of x.sources as ExamSource[]) {
                assert.ok(new RegExp(s.match, 'i').test(pages.get(s.page!) ?? ''), `${x.id}: "${s.match}" is not on page ${s.page}`);
                checked++;
            }
        }
        assert.ok(checked >= 30);
    });

    it('2. questions are unique', () => {
        assert.equal(new Set(EXAM_QUESTIONS.map((x) => x.id)).size, EXAM_QUESTIONS.length);
        const wording = EXAM_QUESTIONS.map((x) => `${x.scenario ?? ''} ${x.text}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
        assert.equal(new Set(wording).size, wording.length, 'no two questions have the same wording');
        const duplicate = [...EXAM_QUESTIONS, { ...EXAM_QUESTIONS[0], id: 'copy' }];
        assert.ok(validateExamBank(duplicate).errors.some((e) => e.code === 'DUPLICATE_QUESTION'));
        assert.ok(validateExamBank([...EXAM_QUESTIONS, EXAM_QUESTIONS[0]]).errors.some((e) => e.code === 'DUPLICATE_ID'));
        // Other invalid data is rejected too.
        const base = EXAM_QUESTIONS.find((x) => x.type === 'mcq' && !x.practiceSimulation)!;
        const bad = (patch: Partial<ExamQuestion>) => validateExamBank([...EXAM_QUESTIONS.filter((x) => x !== base), { ...base, ...patch }]).errors.map((e) => e.code);
        assert.ok(bad({ correctIndexes: [9] }).includes('INVALID_ANSWER'));
        assert.ok(bad({ correctIndexes: [] }).includes('INVALID_ANSWER'));
        assert.ok(bad({ explanation: '' }).includes('INCOMPLETE'));
        assert.ok(bad({ options: ['A', 'A', 'B', 'C'] }).includes('INVALID_OPTIONS'));
        assert.ok(bad({ type: 'true-false' }).includes('INVALID_TYPE'));
        assert.ok(bad({ glossaryTermIds: ['nope'] }).includes('MISSING_REFERENCE'));
        assert.ok(bad({ text: 'A motor delivers 12 kg of force. True?' }).includes('PRACTICE_LABEL'), 'an invented number must be labelled');
    });

    it('3-5. filters by subject, topic, difficulty and type, alone and combined', () => {
        for (const s of EXAM_SUBJECTS) {
            const list = filterQuestions({ subjectId: s.id });
            assert.ok(list.length > 0 && list.every((x) => x.subjectId === s.id), s.id);
        }
        const topics = getTopics('safety');
        assert.ok(topics.includes('Safety circuits') && topics.includes('Stop categories'));
        assert.deepEqual(getTopics('safety'), [...topics].sort());
        const byTopic = filterQuestions({ subjectId: 'safety', topic: 'Safety circuits' });
        assert.equal(byTopic.length, 3);
        assert.ok(byTopic.every((x) => x.topic === 'Safety circuits'));
        for (const d of DIFFICULTIES) assert.ok(filterQuestions({ difficulty: d }).every((x) => x.difficulty === d));
        assert.equal(filterQuestions({ difficulty: 'Advanced' }).length, 14);
        assert.ok(filterQuestions({ difficulty: 'Advanced' }).every((x) => x.type === 'scenario'));
        assert.equal(filterQuestions({ type: 'true-false' }).length, 14);
        const combined = filterQuestions({ subjectId: 'safety', difficulty: 'Advanced', type: 'scenario' });
        assert.deepEqual(combined.map((x) => x.id), ['xp-sc-stopping-time', 'xp-sc-bypass-interlock']);
        assert.deepEqual(filterQuestions({ subjectId: 'fundamentals', difficulty: 'Advanced' }), []);
        assert.equal(filterQuestions({}).length, EXAM_QUESTIONS.length);
        assert.equal(getTopics(null).length, new Set(EXAM_QUESTIONS.map((x) => x.topic)).size);
    });

    it('6. answer selection: one answer for single-answer types, several for multiple-select', () => {
        const mcq = EXAM_QUESTIONS.find((x) => x.type === 'mcq')!;
        let s = startSession(config({ count: 1 }), T0, EXAM_QUESTIONS, [mcq.id]);
        s = answer(s, [0]);
        s = answer(s, [2]);
        assert.deepEqual(s.answers[mcq.id], [2], 'a second choice replaces the first');
        assert.equal(sessionReducer(s, { type: 'select', optionIndex: 9 }), s, 'an option that does not exist is ignored');
        assert.equal(sessionReducer(s, { type: 'select', optionIndex: -1 }), s);
        s = sessionReducer(s, { type: 'clear' });
        assert.equal(s.answers[mcq.id], undefined);

        const tf = q('xp-tf-stop-category');
        assert.deepEqual(tf.options, ['True', 'False']);
        let t = answer(startSession(config({ count: 1 }), T0, EXAM_QUESTIONS, [tf.id]), [0, 1]);
        assert.deepEqual(t.answers[tf.id], [1]);

        const multi = q('xp-ms-61131-languages');
        t = answer(startSession(config({ count: 1 }), T0, EXAM_QUESTIONS, [multi.id]), [3, 0]);
        assert.deepEqual(t.answers[multi.id], [0, 3], 'several options, kept in order');
        t = answer(t, [0]);
        assert.deepEqual(t.answers[multi.id], [3], 'selecting an option again removes it');
        assert.match(multi.text, /Select every correct answer/);

        const scenario = q('xp-sc-encoder-alarm');
        assert.ok(scenario.scenario && scenario.options.length === 4 && scenario.correctIndexes.length === 1);
    });

    it('7-8. evaluates correct and incorrect answers', () => {
        for (const x of EXAM_QUESTIONS) {
            assert.equal(isCorrectAnswer(x, x.correctIndexes), true, x.id);
            assert.equal(isCorrectAnswer(x, [...x.correctIndexes].reverse()), true, 'order does not matter');
            assert.equal(isCorrectAnswer(x, wrongFor(x)), false, x.id);
            assert.equal(isCorrectAnswer(x, []), false);
            assert.equal(isCorrectAnswer(x, undefined), false);
        }
        const multi = q('xp-ms-61131-languages');
        assert.deepEqual(multi.correctIndexes, [0, 1, 3]);
        assert.equal(isCorrectAnswer(multi, [0, 1]), false, 'a partly correct multiple-select answer earns nothing');
        assert.equal(isCorrectAnswer(multi, [0, 1, 2, 3]), false, 'selecting everything is not correct');
        assert.equal(isCorrectAnswer(multi, [0, 1, 3, 3]), true, 'a repeated index is counted once');
    });

    it('9 and 16. calculates the score and generates the result', () => {
        const ids = ['xp-tf-stop-category', 'xp-ms-oee-factors', 'xp-sc-encoder-alarm', 'xp-mc-slam', 'xp-tf-pl-range'];
        let s = startSession(config({ title: 'Five questions', count: 5 }), T0, EXAM_QUESTIONS, ids);
        s = sit(s, ['correct', 'wrong', 'correct', 'skip', 'wrong']);
        s = sessionReducer(s, { type: 'submit', now: '2026-12-01T09:03:20.000Z' });
        const r = generateResult(s, 'ignored-because-submitted');
        assert.deepEqual([r.total, r.attempted, r.correct, r.incorrect, r.unanswered], [5, 4, 2, 2, 1]);
        assert.equal(r.scorePercent, 40, 'score = correct / total');
        assert.equal(r.accuracyPercent, 50, 'accuracy = correct / attempted');
        assert.equal(r.timeTakenSeconds, 200);
        assert.equal(r.timed, false);
        assert.equal(r.title, 'Five questions');
        assert.deepEqual(r.outcomes.map((o) => [o.answered, o.correct]), [[true, true], [true, false], [true, true], [false, false], [true, false]]);
        assert.deepEqual(r.bySubject.map((g) => [g.label, g.total, g.correct, g.incorrect, g.unanswered, g.scorePercent]), [
            ['Industrial Automation', 1, 0, 1, 0, 0],
            ['Robot Safety', 2, 1, 1, 0, 50],
            ['Autonomous Mobile Robots', 1, 0, 0, 1, 0],
            ['Industrial Maintenance and Troubleshooting', 1, 1, 0, 0, 100],
        ]);
        assert.deepEqual(r.byDifficulty.map((g) => [g.key, g.total, g.correct]), [['Beginner', 3, 1], ['Intermediate', 1, 0], ['Advanced', 1, 1]]);
        assert.deepEqual(r.revisionAreas.map((g) => g.label), ['Autonomous Mobile Robots', 'Industrial Automation', 'Robot Safety'], 'weakest first; a fully correct subject is not listed');
        assert.equal(r.bySubject.reduce((n, g) => n + g.total, 0), r.total);
        assert.deepEqual(generateResult(s, 'x'), r, 'deterministic');

        const nothing = generateResult(sessionReducer(startSession(config({ count: 2 }), T0, EXAM_QUESTIONS, ids.slice(0, 2)), { type: 'submit', now: T0 }), T0);
        assert.deepEqual([nothing.attempted, nothing.scorePercent, nothing.accuracyPercent, nothing.unanswered], [0, 0, null, 2]);
        const perfect = generateResult(sessionReducer(sit(startSession(config({ count: 2 }), T0, EXAM_QUESTIONS, ids.slice(0, 2)), ['correct', 'correct']), { type: 'submit', now: T0 }), T0);
        assert.deepEqual([perfect.scorePercent, perfect.accuracyPercent, perfect.revisionAreas.length], [100, 100, 0]);
        assert.ok(UI.includes('No pass mark is defined'), 'no examination standard is invented');
    });

    it('10. practice mode gives feedback only after the answer is submitted', () => {
        const id = 'xp-tf-fat-sat-order';
        let s = startSession(config({ mode: 'practice', count: 1 }), T0, EXAM_QUESTIONS, [id]);
        assert.equal(getFeedback(s, id), null, 'nothing before answering');
        assert.equal(sessionReducer(s, { type: 'check' }), s, 'an answer is needed before it can be checked');
        s = answer(s, [0]);
        assert.equal(getFeedback(s, id), null, 'selecting an option reveals nothing');
        s = sessionReducer(s, { type: 'check' });
        const wrong = getFeedback(s, id)!;
        assert.deepEqual([wrong.correct, wrong.correctIndexes], [false, [1]]);
        assert.match(wrong.explanation, /factory acceptance test comes first/);
        assert.equal(sessionReducer(s, { type: 'select', optionIndex: 1 }), s, 'a checked answer cannot be changed');
        s = sessionReducer(s, { type: 'retry' });
        assert.deepEqual([s.checked.length, s.answers[id]], [0, undefined], 'retry clears the answer');
        s = sessionReducer(answer(s, [1]), { type: 'check' });
        assert.equal(getFeedback(s, id)!.correct, true);
        assert.equal(getFeedback(s, 'xp-mc-slam'), null, 'no feedback for a question outside the session');
        for (const mode of ['revision', 'incorrect'] as const) {
            const p = sessionReducer(answer(startSession(config({ mode, count: 1 }), T0, EXAM_QUESTIONS, [id]), [1]), { type: 'check' });
            assert.equal(getFeedback(p, id)!.correct, true, `${mode} is a practice mode`);
        }
        const links = getQuestionLinks(q(id));
        assert.ok(links.glossaryTerms.some((t) => t.id === 'factory-acceptance-test') && links.modules.some((m) => m.moduleId === 'glossary'));
    });

    it('11. a mock test hides answers until it is submitted', () => {
        let s = startSession(config({ count: 10, seed: 3 }), T0);
        assert.equal(s.questionIds.length, 10);
        const first = s.questionIds[0];
        s = answer(s, q(first).correctIndexes);
        assert.equal(getFeedback(s, first), null, 'no feedback during the test');
        assert.equal(sessionReducer(s, { type: 'check' }), s, 'answers cannot be checked one by one in a mock test');
        assert.equal(sessionReducer(s, { type: 'retry' }), s);
        const presented = toPresentedQuestion(q(first));
        for (const key of ['correctIndexes', 'explanation', 'sources', 'evidence']) assert.equal(key in presented, false, `${key} is not sent to the question screen`);
        assert.deepEqual([presented.id, presented.text, presented.options], [q(first).id, q(first).text, q(first).options]);

        s = sessionReducer(s, { type: 'submit', now: '2026-12-01T09:05:00.000Z' });
        assert.deepEqual([s.status, s.submittedAt], ['submitted', '2026-12-01T09:05:00.000Z']);
        assert.equal(getFeedback(s, first)!.correct, true, 'feedback is available after submission');
        assert.equal(sessionReducer(s, { type: 'select', optionIndex: 0 }), s, 'answers are locked after submission');
        assert.equal(sessionReducer(s, { type: 'toggle-mark' }), s);
        assert.equal(sessionReducer(s, { type: 'submit', now: 'later' }), s, 'a test is submitted once');

        // Deterministic selection: the same configuration gives the same test.
        assert.deepEqual(selectQuestions(config({ seed: 3 })), selectQuestions(config({ seed: 3 })));
        assert.notDeepEqual(selectQuestions(config({ seed: 3 })), selectQuestions(config({ seed: 4 })));
        assert.equal(new Set(selectQuestions(config({ count: 30 }))).size, 30, 'no question twice');
        const safety = selectQuestions(config({ filters: { subjectId: 'safety', difficulty: 'Intermediate' }, count: 50 }));
        assert.equal(safety.length, 10, 'no more questions than exist');
        assert.ok(safety.every((id) => q(id).subjectId === 'safety' && q(id).difficulty === 'Intermediate'));
        assert.deepEqual(selectQuestions(config({ count: 0 })), []);
        assert.deepEqual([...orderBySeed(['a', 'b', 'c'], 1)].sort(), ['a', 'b', 'c']);

        // Timer.
        const timed = startSession(config({ count: 10, timeLimitSeconds: 600 }), T0);
        assert.equal(getRemainingSeconds(timed, '2026-12-01T09:01:30.000Z'), 510);
        assert.equal(getRemainingSeconds(timed, '2026-12-01T10:00:00.000Z'), 0, 'never negative');
        assert.equal(getRemainingSeconds(s, T0), null, 'untimed');
        const late = generateResult(sessionReducer(timed, { type: 'submit', now: '2026-12-01T09:30:00.000Z' }), T0);
        assert.deepEqual([late.timed, late.timeTakenSeconds], [true, 600], 'time taken never exceeds the limit');

        // The tutor never gives a grade and is locked out during a mock test.
        assert.equal(demoTutorReply('What is my score on this mock test?', { moduleId: 'exam-prep', moduleName: 'Exam Prep' }).kind, 'refusal');
        assert.ok(UI.includes("setTutorLock(mockRunning ? 'a mock test is in progress.' : null)"));
    });

    it('12. unanswered questions are counted and earn nothing', () => {
        let s = startSession(config({ count: 4 }), T0, EXAM_QUESTIONS, ['xp-tf-stop-category', 'xp-tf-pl-range', 'xp-mc-slam', 'xp-tf-3691']);
        assert.deepEqual(getSessionCounts(s), { total: 4, answered: 0, unanswered: 4, marked: 0 });
        s = sit(s, ['correct', 'skip', 'skip', 'wrong']);
        assert.deepEqual(getSessionCounts(s), { total: 4, answered: 2, unanswered: 2, marked: 0 });
        s = sessionReducer(s, { type: 'submit', now: T0 });
        const r = generateResult(s, T0);
        assert.deepEqual([r.unanswered, r.attempted, r.correct, r.scorePercent, r.accuracyPercent], [2, 2, 1, 25, 50]);
        const skipped = getFeedback(s, 'xp-tf-pl-range')!;
        assert.equal(skipped.correct, false);
        const progress = recordResult(emptyExamProgress(ME), r);
        assert.equal(progress.questionStats['xp-tf-pl-range'], undefined, 'an unanswered question is not an attempt');
        assert.deepEqual(getIncorrectQuestionIds(progress), ['xp-tf-3691'], 'and is not listed as incorrect');
    });

    it('13-14. navigation and marking for review', () => {
        let s = startSession(config({ count: 5, seed: 2 }), T0);
        assert.equal(s.index, 0);
        assert.equal(sessionReducer(s, { type: 'previous' }), s, 'cannot go before the first question');
        s = sessionReducer(sessionReducer(s, { type: 'next' }), { type: 'next' });
        assert.equal(s.index, 2);
        s = sessionReducer(s, { type: 'previous' });
        assert.equal(s.index, 1);
        s = sessionReducer(s, { type: 'goto', index: 4 });
        assert.equal(s.index, 4);
        assert.equal(sessionReducer(s, { type: 'next' }), s, 'cannot go past the last question');
        assert.equal(sessionReducer(s, { type: 'goto', index: 9 }), s);
        assert.equal(sessionReducer(s, { type: 'goto', index: -1 }), s);
        // Answers survive navigation.
        s = answer(sessionReducer(s, { type: 'goto', index: 0 }), [1]);
        s = sessionReducer(sessionReducer(s, { type: 'goto', index: 3 }), { type: 'goto', index: 0 });
        assert.deepEqual(s.answers[s.questionIds[0]], [1]);

        s = sessionReducer(s, { type: 'toggle-mark' });
        s = sessionReducer(sessionReducer(s, { type: 'goto', index: 2 }), { type: 'toggle-mark' });
        assert.deepEqual(s.marked, [s.questionIds[0], s.questionIds[2]]);
        assert.equal(getSessionCounts(s).marked, 2);
        s = sessionReducer(s, { type: 'toggle-mark' });
        assert.deepEqual(s.marked, [s.questionIds[0]], 'marking again removes the mark');
        assert.equal(Object.keys(s.answers).length, 1, 'marking does not answer the question');
        for (const text of ['Previous', 'Next', 'Mark for review', 'Submit mock test', 'Submit the mock test?', 'Keep working', 'Question navigation', 'role="timer"']) assert.ok(UI.includes(text), text);
    });

    it('15. tracks incorrect questions without duplicates and builds the revision order', () => {
        let p = emptyExamProgress(ME);
        p = recordAnswer(p, 'xp-mc-slam', false, '2026-12-01T09:00:00.000Z');
        p = recordAnswer(p, 'xp-mc-slam', false, '2026-12-01T09:01:00.000Z');
        p = recordAnswer(p, 'xp-tf-3691', false, '2026-12-01T09:02:00.000Z');
        p = recordAnswer(p, 'xp-tf-pl-range', true, '2026-12-01T09:03:00.000Z');
        assert.deepEqual(getIncorrectQuestionIds(p), ['xp-mc-slam', 'xp-tf-3691'], 'the same question is listed once');
        assert.deepEqual(p.questionStats['xp-mc-slam'], { attempts: 2, correct: 0, lastCorrect: false, lastAt: '2026-12-01T09:01:00.000Z' });

        const queue = getRevisionQueue(p);
        assert.deepEqual(queue.slice(0, 2), ['xp-mc-slam', 'xp-tf-3691'], 'incorrect questions first');
        assert.equal(queue.length, EXAM_QUESTIONS.length);
        assert.equal(new Set(queue).size, queue.length);
        assert.equal(queue[queue.length - 1], 'xp-tf-pl-range', 'a question answered correctly comes last');
        assert.ok(queue.slice(2, -1).every((id) => !p.questionStats[id]), 'never-attempted questions come before answered ones');
        assert.deepEqual(getRevisionQueue(p), queue, 'deterministic');
        assert.ok(getRevisionQueue(p, { subjectId: 'mobile-robots' }).every((id) => q(id).subjectId === 'mobile-robots'));

        // Answering it correctly later updates the revision status.
        p = recordAnswer(p, 'xp-mc-slam', true, '2026-12-01T09:10:00.000Z');
        assert.deepEqual(getIncorrectQuestionIds(p), ['xp-tf-3691']);
        assert.deepEqual([p.questionStats['xp-mc-slam'].attempts, p.questionStats['xp-mc-slam'].correct, p.questionStats['xp-mc-slam'].lastCorrect], [3, 1, true]);
        p = recordAnswer(p, 'xp-mc-slam', false, '2026-12-01T09:11:00.000Z');
        assert.deepEqual(getIncorrectQuestionIds(p), ['xp-tf-3691', 'xp-mc-slam'], 'and it returns if answered wrongly again');

        // An "incorrect questions" session draws exactly those questions.
        const s = startSession(config({ mode: 'incorrect', count: 2 }), T0, EXAM_QUESTIONS, getIncorrectQuestionIds(p));
        assert.deepEqual(s.questionIds, ['xp-tf-3691', 'xp-mc-slam']);
    });

    it('17. persists learner progress and reports only real performance', async () => {
        const empty = getPerformanceOverview(emptyExamProgress(ME));
        assert.deepEqual([empty.hasData, empty.questionsAttempted, empty.accuracyPercent, empty.completedAssessments, empty.lastActivity], [false, 0, null, 0, null]);

        const store = new InMemoryExamProgressStore();
        assert.equal(store.load(ME), null);
        let p = recordAnswer(emptyExamProgress(ME), 'xp-mc-slam', true, '2026-12-01T09:00:00.000Z');
        let s = sit(startSession(config({ title: 'Mock A', count: 3 }), T0, EXAM_QUESTIONS, ['xp-tf-stop-category', 'xp-tf-pl-range', 'xp-tf-3691']), ['correct', 'wrong', 'skip']);
        s = sessionReducer(s, { type: 'submit', now: '2026-12-01T09:20:00.000Z' });
        const result = generateResult(s, T0);
        p = recordResult(p, result);
        assert.equal(recordResult(p, result), p, 'the same test is not stored twice');
        store.save(p);
        const loaded = store.load(ME)!;
        assert.deepEqual(loaded, p);
        const o = getPerformanceOverview(loaded);
        assert.deepEqual([o.hasData, o.questionsAttempted, o.answersGiven, o.correctAnswers, o.incorrectAnswers, o.accuracyPercent, o.completedAssessments, o.toRevise], [true, 3, 3, 2, 1, 67, 1, 1]);
        assert.equal(o.lastActivity, '2026-12-01T09:20:00.000Z');
        assert.equal(store.load('someone-else'), null, 'learners are separate');

        // A question removed from the bank is ignored in the figures but kept in the record.
        const retired = recordAnswer(loaded, 'retired-question', false, '2026-12-01T09:30:00.000Z');
        assert.equal(getPerformanceOverview(retired).questionsAttempted, 3);
        assert.ok(retired.questionStats['retired-question'] && !getIncorrectQuestionIds(retired).includes('retired-question'));

        // Browser storage: survives a reload; malformed data is ignored.
        const memory = new Map<string, string>();
        const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) };
        new BrowserExamProgressStore(storage).save(p);
        assert.deepEqual(new BrowserExamProgressStore(storage).load(ME), p);
        assert.equal(parseStoredExamProgress('not json', ME), null);
        assert.equal(parseStoredExamProgress(null, ME), null);
        assert.equal(parseStoredExamProgress(JSON.stringify({ ...p, learnerId: 'x' }), ME), null);
        assert.equal(parseStoredExamProgress(JSON.stringify({ ...p, questionStats: { a: { attempts: 1, correct: 5, lastAt: 'x' } } }), ME), null, 'more correct than attempts is rejected');
        assert.deepEqual(parseStoredExamProgress(JSON.stringify({ ...p, incorrectIds: ['a', 'a'] }), ME)!.incorrectIds, ['a']);
        assert.equal(new BrowserExamProgressStore(null).load(ME), null);
        assert.throws(() => new BrowserExamProgressStore(null).save(p), /cannot be saved/);

        // The Dashboard shows the completed mock test as recent activity.
        assert.deepEqual(getExamActivity(p), [{ at: '2026-12-01T09:20:00.000Z', title: 'Completed: Mock A', detail: '1 of 3 correct (33 %). 1 unanswered.' }]);
        const source = new DeviceDashboardDataSource({ getProgress: () => [] }, { learnerId: ME }, () => getExamActivity(p));
        const dash = await loadDashboard(source, () => new Date('2026-12-01T12:00:00.000Z'));
        assert.equal(dash.status, 'ok');
        if (dash.status === 'ok') {
            const item = dash.model.recentActivity.find((a) => a.title === 'Completed: Mock A')!;
            assert.deepEqual([item.kind, item.href, item.detail], ['assessment-recorded', '/prep', '1 of 3 correct (33 %). 1 unanswered.']);
            assert.equal(dash.model.modules.find((m) => m.module.id === 'exam-prep')!.displayStatus, 'Available');
        }
    });

    it('18. links to other modules only where the target exists and is built', () => {
        assert.deepEqual(findGlossaryTerms('What does a PLC do in the scan cycle?'), ['plc', 'scan-cycle']);
        assert.deepEqual(findGlossaryTerms('Nothing technical here'), []);
        assert.ok(EXAM_QUESTIONS.filter((x) => x.glossaryTermIds.length > 0).length >= 90);
        const linked = new Set<string>();
        for (const x of EXAM_QUESTIONS) {
            const links = getQuestionLinks(x);
            assert.equal(links.glossaryTerms.length, x.glossaryTermIds.length);
            assert.equal(!!links.unit, x.unitId !== null);
            for (const m of links.modules) {
                linked.add(m.moduleId);
                assert.equal(DASHBOARD_MODULES.find((d) => d.id === m.moduleId)!.implementation, 'built');
                assert.ok(existsSync(join(ROOT, 'src', 'app', 'robotics', '(app)', ...m.href.split('/').filter(Boolean), 'page.tsx')), m.href);
            }
        }
        assert.deepEqual([...linked].sort(), ['glossary', 'learning-paths', 'parts-explorer', 'reference-library'], 'Industry Scenarios is not built, so scenario questions do not link to it');
        const scenariosBuilt = DASHBOARD_MODULES.map((m) => (m.id === 'industry-scenarios' ? { ...m, implementation: 'built' as const } : m));
        assert.ok(getQuestionLinks(q('xp-sc-encoder-alarm'), scenariosBuilt).modules.some((m) => m.moduleId === 'industry-scenarios'), 'it will link once that module is built');

        const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'prep', 'page.tsx'), 'utf8');
        assert.ok(page.includes('<ModuleShell moduleId="exam-prep">') && !page.includes('ModulePlaceholder'));
        assert.ok(UI.includes("from '@/features/sector-shell/nav'") && !UI.includes("from 'next/link'"));
        assert.deepEqual([...UI.matchAll(/href="(\/[^"]*)"/g)], [], 'no hard-coded routes');
        assert.ok(readFileSync(join(ROOT, 'src', 'features', 'robotics', 'content', 'prep.ts'), 'utf8').includes("q.type !== 'multi-select'"));
    });

    it('19. UI source: states, accessibility, responsiveness and theme tokens (static check; the browser check is separate)', () => {
        for (const text of ['No attempts yet.', '<LoadingState', '<ErrorState', 'No questions match', 'Practice Questions', 'Topic-wise practice', 'Mock test', 'Revision Mode', 'Incorrect Questions', 'Review answers', 'Retry assessment', 'Return to Exam Prep', 'Areas requiring revision', 'By subject', 'By difficulty', 'Submit answer', 'Try again', '<PracticeSimulationChip', '<EvidenceChip', 'toPresentedQuestion(stored)']) {
            assert.ok(UI.includes(text), text);
        }
        for (const token of ['<fieldset', '<legend', 'htmlFor=', 'aria-label="Question navigation"', 'aria-pressed', 'aria-live="polite"', 'role="alertdialog"']) assert.ok(UI.includes(token), token);
        for (const cls of ['grid-cols-2', 'lg:grid-cols-5', 'md:grid-cols-2', 'xl:grid-cols-4', 'xl:grid-cols-[minmax(0,1fr)_300px]', 'flex-wrap', 'min-w-0', 'overflow-x-auto']) assert.ok(UI.includes(cls), cls);
        assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(UI), false, 'no hard-coded colours');
        assert.equal(/\b(bg|text|border)-(white|black|gray|slate|zinc|neutral|red|green|blue|yellow)-?\d*/.test(UI), false);
        assert.equal(/\p{Extended_Pictographic}/u.test(UI + JSON.stringify(EXAM_QUESTIONS)), false, 'no emoji');
        assert.equal(/\b\d{2,3}\s?%/.test(UI.replace(/\{[^}]*\}/g, '')), false, 'no hard-coded percentages');
    });
});
