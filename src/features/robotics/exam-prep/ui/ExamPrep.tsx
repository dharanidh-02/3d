'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { DEVICE_LEARNER_ID, DEVICE_STORAGE_NOTE } from '../../learning-paths/tracks/browserStore';
import { EvidenceChip, EvidenceLegend, PracticeSimulationChip, Sources } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { EmptyState, ErrorState, LoadingState, ProgressIndicator } from '../../ui/states';
import { EXAM_QUESTIONS, EXAM_SUBJECTS } from '../data/bank';
import {
    DIFFICULTIES,
    QUESTION_TYPES,
    filterQuestions,
    generateResult,
    getFeedback,
    getQuestionById,
    getQuestionLinks,
    getRemainingSeconds,
    getSessionCounts,
    getSubjectSummaries,
    getTopics,
    isPracticeMode,
    sessionReducer,
    startSession,
    subjectName,
    toPresentedQuestion,
    type SessionAction,
} from '../engine';
import { BrowserExamProgressStore, emptyExamProgress, getIncorrectQuestionIds, getPerformanceOverview, getRevisionQueue, recordAnswer, recordResult } from '../progress';
import type { AssessmentConfig, AssessmentResult, Difficulty, ExamProgress, ExamSession, ExamSubjectId, GroupScore, PresentedQuestion, QuestionFilters, QuestionType } from '../types';

const LEARNER = DEVICE_LEARNER_ID;
const PRACTICE_COUNT = 10;
const MOCK_COUNTS = [10, 20, 30];
/** Timed mock tests allow one minute per question. This is a practice setting, not an examination standard. */
const SECONDS_PER_QUESTION = 60;
const TYPE_LABEL: Record<QuestionType, string> = { mcq: 'Multiple choice', 'true-false': 'True or false', 'multi-select': 'Multiple select', scenario: 'Scenario' };
const MODE_LABEL = { practice: 'Practice', mock: 'Mock test', revision: 'Revision', incorrect: 'Incorrect questions' } as const;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function StatTile({ label, value, hint }: { label: string; value: string; hint: string }) {
    return (
        <div className="card p-4">
            <div className="text-muted text-[13px] font-semibold">{label}</div>
            <div className="text-[26px] font-extrabold leading-tight mt-1">{value}</div>
            <div className="text-muted text-[13px] mt-1">{hint}</div>
        </div>
    );
}

function Select<T extends string>({ id, label, value, options, onChange }: { id: string; label: string; value: T | ''; options: { value: T; label: string }[]; onChange: (v: T | '') => void }) {
    return (
        <div className="min-w-0">
            <label htmlFor={id} className="block text-muted text-[13px] font-semibold mb-1">
                {label}
            </label>
            <select id={id} value={value} onChange={(e) => onChange(e.target.value as T | '')} className="w-full rounded-md border border-line bg-surface px-3 py-2 text-[14px]">
                <option value="">All</option>
                {options.map((o) => (
                    <option key={o.value} value={o.value}>
                        {o.label}
                    </option>
                ))}
            </select>
        </div>
    );
}

/* ---------------- Feedback (never rendered for an unsubmitted mock test) ---------------- */

function Feedback({ session, questionId }: { session: ExamSession; questionId: string }) {
    const fb = getFeedback(session, questionId);
    if (!fb) return null;
    const links = getQuestionLinks(fb.question);
    const answered = (session.answers[questionId]?.length ?? 0) > 0;
    return (
        <div className={`rounded-md p-4 space-y-2 ${fb.correct ? 'bg-good-soft' : 'bg-warn-soft'}`} role="status">
            <p className={`font-bold text-[15px] ${fb.correct ? 'text-good' : 'text-warn'}`}>{fb.correct ? 'Correct' : answered ? 'Not correct' : 'Not answered'}</p>
            <p className="text-[14px]">
                <span className="font-semibold">Correct answer: </span>
                {fb.correctIndexes.map((i) => fb.question.options[i]).join('; ')}
            </p>
            <p className="text-[14px]">{fb.explanation}</p>
            <div className="flex flex-wrap items-center gap-2">
                <EvidenceChip label={fb.question.evidence} />
                <span className="text-muted text-[13px]">Objective: {fb.question.learningObjective}</span>
            </div>
            <Sources sources={fb.question.sources} />
            {(links.glossaryTerms.length > 0 || links.unit || links.components.length > 0 || links.references.length > 0) && (
                <div className="text-[13px] space-y-0.5">
                    <p className="font-semibold">Related learning material</p>
                    {links.glossaryTerms.length > 0 && <p>Glossary: {links.glossaryTerms.map((t) => t.term).join(', ')}</p>}
                    {links.unit && (
                        <p>
                            Learning unit: {links.unit.title} ({links.unit.pathTitle})
                        </p>
                    )}
                    {links.components.length > 0 && <p>Components: {links.components.map((c) => c.name).join(', ')}</p>}
                    {links.references.length > 0 && <p>References: {links.references.map((r) => r.name).join(', ')}</p>}
                </div>
            )}
            {links.modules.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                    {links.modules.map((m) => (
                        <Link key={m.moduleId} href={m.href} className="btn btn-sm">
                            <Glyph e={m.icon} size={16} /> {m.name}
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ---------------- Question ---------------- */

function QuestionCard({ question, number, total, selected, locked, onSelect }: { question: PresentedQuestion; number: number; total: number; selected: number[]; locked: boolean; onSelect: (i: number) => void }) {
    const multiple = question.type === 'multi-select';
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[15px]">
                    Question {number} of {total}
                </span>
                <span className="chip bg-sunk text-muted">{question.difficulty}</span>
                <span className="chip bg-sunk text-muted">{TYPE_LABEL[question.type]}</span>
                {question.practiceSimulation && <PracticeSimulationChip />}
            </div>
            <p className="text-muted text-[13px]">
                {subjectName(question.subjectId)} · {question.topic}
            </p>
            {question.scenario && (
                <div className="rounded-md bg-sunk p-3">
                    <div className="text-muted text-[12px] font-semibold mb-1">Scenario</div>
                    <p className="text-[15px]">{question.scenario}</p>
                </div>
            )}
            <fieldset disabled={locked} className="space-y-2">
                <legend className="text-[17px] font-semibold leading-snug mb-2">{question.text}</legend>
                {multiple && <p className="text-muted text-[13px]">More than one answer is correct. Select every correct answer.</p>}
                {question.options.map((option, i) => {
                    const on = selected.includes(i);
                    return (
                        <label key={option} className={`card flex items-start gap-3 p-3 cursor-pointer ${on ? 'outline outline-2 outline-[var(--accent)] font-semibold' : 'card-hover'}`}>
                            <input type={multiple ? 'checkbox' : 'radio'} name={question.id} checked={on} onChange={() => onSelect(i)} className="mt-1 shrink-0" />
                            <span className="text-[15px] min-w-0">{option}</span>
                        </label>
                    );
                })}
            </fieldset>
        </div>
    );
}

function Navigator({ session, onGoto }: { session: ExamSession; onGoto: (i: number) => void }) {
    const practice = isPracticeMode(session);
    return (
        <nav aria-label="Question navigation">
            <div className="flex flex-wrap gap-1">
                {session.questionIds.map((id, i) => {
                    const answered = (session.answers[id]?.length ?? 0) > 0;
                    const marked = session.marked.includes(id);
                    const fb = practice ? getFeedback(session, id) : null;
                    const tone = i === session.index ? 'btn-primary' : fb ? (fb.correct ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn') : answered ? 'bg-accent-soft text-accent' : '';
                    const state = [fb ? (fb.correct ? 'correct' : 'not correct') : answered ? 'answered' : 'not answered', marked ? 'marked for review' : ''].filter(Boolean).join(', ');
                    return (
                        <button key={id} type="button" onClick={() => onGoto(i)} aria-current={i === session.index ? 'true' : undefined} aria-label={`Question ${i + 1}: ${state}`} className={`btn btn-sm w-10 justify-center px-0 ${tone} ${marked ? 'underline decoration-2 underline-offset-4' : ''}`}>
                            {i + 1}
                        </button>
                    );
                })}
            </div>
            <p className="text-muted text-[12px] mt-2">Filled: answered. Underlined: marked for review.</p>
        </nav>
    );
}

/* ---------------- Result ---------------- */

function ScoreTable({ title, groups }: { title: string; groups: GroupScore[] }) {
    return (
        <div className="card p-4">
            <h3 className="font-bold text-[15px] mb-3">{title}</h3>
            <ul className="space-y-3">
                {groups.map((g) => (
                    <li key={g.key}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[14px]">
                            <span className="font-semibold min-w-0">{g.label}</span>
                            <span className="text-muted">
                                {g.correct} of {g.total} correct ({g.scorePercent} %)
                            </span>
                        </div>
                        <ProgressIndicator value={g.scorePercent} label={`${g.label} score`} />
                    </li>
                ))}
            </ul>
        </div>
    );
}

function ResultView({ result, onReview, onRetry, onHome }: { result: AssessmentResult; onReview: () => void; onRetry: () => void; onHome: () => void }) {
    return (
        <div className="space-y-5">
            <header>
                <div className="text-muted text-[13px] font-semibold">{MODE_LABEL[result.mode]} result</div>
                <h2 className="text-[24px] font-extrabold leading-tight">{result.title}</h2>
            </header>
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <StatTile label="Score" value={`${result.scorePercent} %`} hint={`${result.correct} of ${result.total} questions correct`} />
                <StatTile label="Accuracy" value={result.accuracyPercent === null ? 'None' : `${result.accuracyPercent} %`} hint={`${result.correct} correct of ${result.attempted} attempted`} />
                <StatTile label="Incorrect" value={String(result.incorrect)} hint={`${result.unanswered} unanswered`} />
                <StatTile label={result.timed ? 'Time taken' : 'Time'} value={result.timed ? clock(result.timeTakenSeconds) : 'Untimed'} hint={result.timed ? `Limit ${clock(result.config.timeLimitSeconds ?? 0)}` : `Elapsed ${clock(result.timeTakenSeconds)}`} />
            </div>
            <p className="text-muted text-[13px]">Scoring: one mark per question, no negative marking; a multiple-select question scores only when exactly the correct options are selected; unanswered questions score nothing. No pass mark is defined.</p>
            <div className="grid gap-4 lg:grid-cols-2">
                <ScoreTable title="By subject" groups={result.bySubject} />
                <ScoreTable title="By difficulty" groups={result.byDifficulty} />
            </div>
            <div className="card p-4">
                <h3 className="font-bold text-[15px] mb-2">Areas requiring revision</h3>
                {result.revisionAreas.length === 0 ? (
                    <p className="text-[14px]">None from this assessment: every question was answered correctly.</p>
                ) : (
                    <ul className="list-disc pl-5 text-[14px] space-y-0.5">
                        {result.revisionAreas.map((g) => (
                            <li key={g.key}>
                                {g.label}: {g.incorrect} incorrect, {g.unanswered} unanswered
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" onClick={onReview}>
                    Review answers
                </button>
                <button type="button" className="btn" onClick={onRetry}>
                    Retry assessment
                </button>
                <button type="button" className="btn" onClick={onHome}>
                    Return to Exam Prep
                </button>
            </div>
        </div>
    );
}

/* ---------------- Page ---------------- */

type View = 'home' | 'session' | 'result' | 'review';

function OptionCard({ title, children, action }: { title: string; children: ReactNode; action: ReactNode }) {
    return (
        <div className="card p-4 flex flex-col gap-2">
            <h3 className="font-bold text-[16px]">{title}</h3>
            <div className="text-[14px] flex-1">{children}</div>
            <div>{action}</div>
        </div>
    );
}

/** Exam Prep (Timeline Task 8): practice, topic-wise practice, mock tests and revision. */
export function ExamPrep() {
    const store = useMemo(() => new BrowserExamProgressStore(), []);
    const [progress, setProgress] = useState<ExamProgress | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [view, setView] = useState<View>('home');
    const [session, setSession] = useState<ExamSession | null>(null);
    const [result, setResult] = useState<AssessmentResult | null>(null);
    const [confirming, setConfirming] = useState(false);
    const [starts, setStarts] = useState(0);
    const [now, setNow] = useState<string | null>(null);
    const [filters, setFilters] = useState<QuestionFilters>({});
    const [mock, setMock] = useState<{ subjectId: ExamSubjectId | ''; difficulty: Difficulty | ''; count: number; timed: boolean }>({ subjectId: '', difficulty: '', count: MOCK_COUNTS[0], timed: true });
    const { setTutorLock } = useModuleShell();

    const load = useCallback(async () => {
        try {
            setProgress(store.load(LEARNER) ?? emptyExamProgress(LEARNER));
            setLoadError(null);
        } catch (e) {
            setLoadError(e instanceof Error ? e.message : 'Your Exam Prep record could not be loaded.');
        }
    }, [store]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) void load();
        });
        return () => {
            cancelled = true;
        };
    }, [load]);

    const save = useCallback(
        (next: ExamProgress) => {
            setProgress(next);
            try {
                store.save(next);
                setSaveError(null);
            } catch (e) {
                setSaveError(e instanceof Error ? e.message : 'Your progress could not be saved.');
            }
        },
        [store]
    );

    const mockRunning = view === 'session' && session?.config.mode === 'mock' && session.status === 'in-progress';
    const timed = mockRunning && session.config.timeLimitSeconds !== null;

    // The AI Tutor is unavailable while a mock test is running.
    useEffect(() => {
        setTutorLock(mockRunning ? 'a mock test is in progress.' : null);
        return () => setTutorLock(null);
    }, [mockRunning, setTutorLock]);

    const finishMock = useCallback(
        (current: ExamSession, at: string) => {
            const submitted = sessionReducer(current, { type: 'submit', now: at });
            const r = generateResult(submitted, at);
            setSession(submitted);
            setResult(r);
            setConfirming(false);
            setView('result');
            if (progress) save(recordResult(progress, r));
        },
        [progress, save]
    );

    // Countdown for a timed mock test; the test is submitted when the time runs out.
    useEffect(() => {
        if (!timed || !session) return;
        const tick = () => {
            const at = new Date().toISOString();
            setNow(at);
            if (getRemainingSeconds(session, at) === 0) finishMock(session, at);
        };
        const handle = setInterval(tick, 1000);
        return () => clearInterval(handle);
    }, [timed, session, finishMock]);

    const summaries = useMemo(() => getSubjectSummaries(), []);
    const matching = useMemo(() => filterQuestions(filters), [filters]);
    const mockPool = useMemo(() => filterQuestions({ subjectId: mock.subjectId || null, difficulty: mock.difficulty || null }), [mock.subjectId, mock.difficulty]);

    if (loadError) return <ErrorState title="Your Exam Prep record could not be loaded." message={loadError} onRetry={() => void load()} />;
    if (!progress) return <LoadingState label="Loading Exam Prep" />;

    const overview = getPerformanceOverview(progress);
    const incorrectIds = getIncorrectQuestionIds(progress);

    const begin = (config: AssessmentConfig, candidateIds?: string[]) => {
        const at = new Date().toISOString();
        setSession(startSession(config, at, EXAM_QUESTIONS, candidateIds));
        setResult(null);
        setConfirming(false);
        setNow(at);
        setStarts((n) => n + 1);
        setView('session');
    };
    const seed = progress.results.length + starts;
    const goHome = () => {
        setView('home');
        setSession(null);
        setResult(null);
    };

    const dispatch = (action: SessionAction) => {
        if (!session) return;
        const next = sessionReducer(session, action);
        setSession(next);
        // A checked practice answer is an attempt: record it straight away.
        if (action.type === 'check' && next !== session) {
            const id = next.questionIds[next.index];
            const fb = getFeedback(next, id);
            if (fb) save(recordAnswer(progress, id, fb.correct, new Date().toISOString()));
        }
    };

    /* ----- Session ----- */
    if (view === 'session' && session) {
        const id = session.questionIds[session.index];
        const stored = id ? getQuestionById(id) : undefined;
        if (!stored) {
            return (
                <EmptyState title="No questions match this selection." action={<button type="button" className="btn btn-sm" onClick={goHome}>Return to Exam Prep</button>}>
                    Change the filters and start again.
                </EmptyState>
            );
        }
        const practice = isPracticeMode(session);
        const counts = getSessionCounts(session);
        const checked = session.checked.includes(id);
        const selected = session.answers[id] ?? [];
        const remaining = now ? getRemainingSeconds(session, now) : null;
        const last = session.index === session.questionIds.length - 1;
        return (
            <div className="space-y-4">
                <div className="card p-4 flex flex-wrap items-center gap-3 sticky top-[72px] z-10">
                    <div className="min-w-0 flex-1">
                        <div className="text-muted text-[12px] font-semibold">{MODE_LABEL[session.config.mode]}</div>
                        <h2 className="font-extrabold text-[18px] leading-tight">{session.config.title}</h2>
                    </div>
                    <span className="chip bg-sunk text-muted">
                        {counts.answered} of {counts.total} answered
                    </span>
                    {counts.marked > 0 && <span className="chip bg-sunk text-muted">{counts.marked} marked</span>}
                    {remaining !== null && (
                        <span className={`chip ${remaining <= 60 ? 'bg-warn-soft text-warn' : 'bg-accent-soft text-accent'}`} role="timer" aria-label="Time remaining">
                            Time left {clock(remaining)}
                        </span>
                    )}
                    <div className="basis-full">
                        <ProgressIndicator value={Math.round(((session.index + 1) / counts.total) * 100)} label="Position in the question set" />
                    </div>
                </div>

                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px] items-start">
                    <div className="card p-5 space-y-4 min-w-0">
                        <QuestionCard question={toPresentedQuestion(stored)} number={session.index + 1} total={counts.total} selected={selected} locked={checked} onSelect={(i) => dispatch({ type: 'select', optionIndex: i })} />
                        <Feedback session={session} questionId={id} />
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className="btn" onClick={() => dispatch({ type: 'previous' })} disabled={session.index === 0}>
                                Previous
                            </button>
                            <button type="button" className="btn" onClick={() => dispatch({ type: 'next' })} disabled={last}>
                                Next
                            </button>
                            <button type="button" className="btn" aria-pressed={session.marked.includes(id)} onClick={() => dispatch({ type: 'toggle-mark' })}>
                                {session.marked.includes(id) ? 'Marked for review' : 'Mark for review'}
                            </button>
                            {practice && !checked && (
                                <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: 'check' })} disabled={selected.length === 0}>
                                    Submit answer
                                </button>
                            )}
                            {practice && checked && (
                                <button type="button" className="btn" onClick={() => dispatch({ type: 'retry' })}>
                                    Try again
                                </button>
                            )}
                        </div>
                        {saveError && (
                            <p className="text-warn text-[13px]" role="alert">
                                {saveError}
                            </p>
                        )}
                    </div>

                    <div className="card p-4 space-y-4">
                        <Navigator session={session} onGoto={(i) => dispatch({ type: 'goto', index: i })} />
                        {practice ? (
                            <button
                                type="button"
                                className="btn w-full justify-center"
                                onClick={() => {
                                    const at = new Date().toISOString();
                                    setResult(generateResult(session, at));
                                    setView('result');
                                }}
                            >
                                Finish practice
                            </button>
                        ) : confirming ? (
                            <div className="space-y-2" role="alertdialog" aria-label="Confirm submission">
                                <p className="text-[14px] font-semibold">Submit the mock test?</p>
                                <p className="text-[14px]">
                                    {counts.answered} answered, {counts.unanswered} unanswered, {counts.marked} marked for review. You cannot change answers after submitting.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" className="btn btn-primary btn-sm" onClick={() => finishMock(session, new Date().toISOString())}>
                                        Submit now
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => setConfirming(false)}>
                                        Keep working
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <button type="button" className="btn btn-primary w-full justify-center" onClick={() => setConfirming(true)}>
                                Submit mock test
                            </button>
                        )}
                        <button type="button" className="btn btn-sm w-full justify-center" onClick={goHome}>
                            {practice ? 'Leave practice' : 'Abandon test (not recorded)'}
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    /* ----- Result and review ----- */
    if (view === 'result' && result && session) {
        return (
            <ResultView
                result={result}
                onReview={() => setView('review')}
                onHome={goHome}
                // The same configuration and seed give the same questions again.
                onRetry={() => begin(session.config, session.config.mode === 'mock' || session.config.mode === 'practice' ? undefined : session.questionIds)}
            />
        );
    }
    if (view === 'review' && result && session) {
        const reviewed: ExamSession = { ...session, status: 'submitted' };
        return (
            <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-[22px] font-extrabold flex-1 min-w-0">Review answers: {result.title}</h2>
                    <button type="button" className="btn btn-sm" onClick={() => setView('result')}>
                        Back to the result
                    </button>
                    <button type="button" className="btn btn-sm" onClick={goHome}>
                        Return to Exam Prep
                    </button>
                </div>
                {session.questionIds.map((qid, i) => {
                    const q = getQuestionById(qid);
                    if (!q) return null;
                    const chosen = session.answers[qid] ?? [];
                    return (
                        <div key={qid} className="card p-4 space-y-2">
                            <div className="text-muted text-[13px] font-semibold">
                                Question {i + 1} · {subjectName(q.subjectId)} · {q.difficulty}
                            </div>
                            {q.scenario && <p className="text-[14px] rounded-md bg-sunk p-3">{q.scenario}</p>}
                            <p className="font-semibold text-[15px]">{q.text}</p>
                            <p className="text-[14px]">
                                <span className="font-semibold">Your answer: </span>
                                {chosen.length ? chosen.map((c) => q.options[c]).join('; ') : 'Not answered'}
                            </p>
                            <Feedback session={reviewed} questionId={qid} />
                        </div>
                    );
                })}
            </div>
        );
    }

    /* ----- Home ----- */
    const topics = getTopics(filters.subjectId);
    const mockCount = Math.min(mock.count, mockPool.length);
    return (
        <div className="space-y-6">
            <header className="space-y-2">
                <h1 className="text-[28px] font-extrabold leading-tight">Exam Prep</h1>
                <p className="text-[15px] max-w-3xl">Test what you have learned. Practise with instant feedback, sit a mock test, and revise the questions you got wrong.</p>
                <p className="text-muted text-[14px]">
                    {EXAM_QUESTIONS.length} questions in {EXAM_SUBJECTS.length} subjects.
                </p>
                <p className="text-muted text-[13px]">{DEVICE_STORAGE_NOTE}</p>
            </header>

            <section aria-label="Performance overview" className="space-y-3">
                <h2 className="text-[13px] font-bold tracking-[0.08em] uppercase text-muted">Your performance</h2>
                {overview.hasData ? (
                    <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
                        <StatTile label="Questions attempted" value={String(overview.questionsAttempted)} hint={`of ${EXAM_QUESTIONS.length} in the bank`} />
                        <StatTile label="Correct answers" value={String(overview.correctAnswers)} hint={`${overview.answersGiven} answers given`} />
                        <StatTile label="Incorrect answers" value={String(overview.incorrectAnswers)} hint={`${overview.toRevise} still to revise`} />
                        <StatTile label="Accuracy" value={overview.accuracyPercent === null ? 'None' : `${overview.accuracyPercent} %`} hint="Correct of all answers given" />
                        <StatTile label="Mock tests completed" value={String(overview.completedAssessments)} hint="Practice sets are not counted" />
                    </div>
                ) : (
                    <EmptyState title="No attempts yet.">Your results appear here after you answer your first question. Nothing is shown until there is real data.</EmptyState>
                )}
            </section>

            <section aria-label="Learning options" className="space-y-3">
                <h2 className="text-[13px] font-bold tracking-[0.08em] uppercase text-muted">Choose how to practise</h2>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    <OptionCard
                        title="Practice Questions"
                        action={
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => begin({ mode: 'practice', title: 'Mixed practice', filters: {}, count: PRACTICE_COUNT, seed, timeLimitSeconds: null })}>
                                Start practice
                            </button>
                        }
                    >
                        {PRACTICE_COUNT} questions from all subjects. Each answer is checked and explained straight away.
                    </OptionCard>
                    <OptionCard
                        title="Revision Mode"
                        action={
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => begin({ mode: 'revision', title: 'Revision', filters: {}, count: PRACTICE_COUNT, seed, timeLimitSeconds: null }, getRevisionQueue(progress))}>
                                Start revision
                            </button>
                        }
                    >
                        {PRACTICE_COUNT} questions, starting with the ones you last got wrong, then the ones you have not tried.
                    </OptionCard>
                    <OptionCard
                        title="Incorrect Questions"
                        action={
                            <button type="button" className="btn btn-primary btn-sm" disabled={incorrectIds.length === 0} onClick={() => begin({ mode: 'incorrect', title: 'Incorrect questions', filters: {}, count: incorrectIds.length, seed, timeLimitSeconds: null }, incorrectIds)}>
                                Revisit {incorrectIds.length} question{incorrectIds.length === 1 ? '' : 's'}
                            </button>
                        }
                    >
                        {incorrectIds.length === 0 ? 'No incorrect questions are recorded.' : 'Questions whose latest answer was wrong. A question leaves this list when you answer it correctly.'}
                    </OptionCard>
                    <OptionCard title="Topic-Wise Practice and Mock Test" action={<a href="#exam-setup" className="btn btn-sm">Set up below</a>}>
                        Choose a subject, topic, difficulty and question type, or build a mock test.
                    </OptionCard>
                </div>
            </section>

            <section id="exam-setup" aria-label="Topic-wise practice" className="card p-5 space-y-4 scroll-mt-20">
                <h2 className="text-[18px] font-extrabold">Topic-wise practice</h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Select id="f-subject" label="Subject" value={filters.subjectId ?? ''} options={summaries.map((s) => ({ value: s.id, label: `${s.name} (${s.count})` }))} onChange={(v) => setFilters((f) => ({ ...f, subjectId: v || null, topic: null }))} />
                    <Select id="f-topic" label="Topic" value={filters.topic ?? ''} options={topics.map((t) => ({ value: t, label: t }))} onChange={(v) => setFilters((f) => ({ ...f, topic: v || null }))} />
                    <Select id="f-difficulty" label="Difficulty" value={filters.difficulty ?? ''} options={DIFFICULTIES.map((d) => ({ value: d, label: d }))} onChange={(v) => setFilters((f) => ({ ...f, difficulty: v || null }))} />
                    <Select id="f-type" label="Question type" value={filters.type ?? ''} options={QUESTION_TYPES.map((t) => ({ value: t.id, label: t.label }))} onChange={(v) => setFilters((f) => ({ ...f, type: v || null }))} />
                </div>
                <div className="flex flex-wrap items-center gap-3" role="status" aria-live="polite">
                    <span className="font-semibold text-[14px]">{matching.length} questions match</span>
                    <button type="button" className="btn btn-primary btn-sm" disabled={matching.length === 0} onClick={() => begin({ mode: 'practice', title: filters.subjectId ? `${subjectName(filters.subjectId)} practice` : 'Filtered practice', filters, count: matching.length, seed, timeLimitSeconds: null })}>
                        Practise these questions
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => setFilters({})} disabled={!filters.subjectId && !filters.topic && !filters.difficulty && !filters.type}>
                        Clear filters
                    </button>
                </div>
                {matching.length === 0 && <p className="text-muted text-[14px]">No questions match these filters. Remove one to continue.</p>}

                <div className="overflow-x-auto relative">
                    <table className="w-full text-[14px]">
                        <caption className="sr-only">Questions per subject and difficulty</caption>
                        <thead>
                            <tr className="text-left text-muted">
                                <th className="py-2 pr-3 font-semibold">Subject</th>
                                <th className="py-2 px-2 font-semibold">Questions</th>
                                {DIFFICULTIES.map((d) => (
                                    <th key={d} className="py-2 px-2 font-semibold">
                                        {d}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {summaries.map((s) => (
                                <tr key={s.id} className="border-t border-line">
                                    <td className="py-2 pr-3">
                                        <button type="button" className="underline underline-offset-2 text-left" onClick={() => setFilters({ subjectId: s.id })}>
                                            {s.name}
                                        </button>
                                    </td>
                                    <td className="py-2 px-2">{s.count}</td>
                                    {DIFFICULTIES.map((d) => (
                                        <td key={d} className="py-2 px-2">
                                            {s.byDifficulty[d]}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <section aria-label="Mock test" className="card p-5 space-y-4">
                <h2 className="text-[18px] font-extrabold">Mock test</h2>
                <p className="text-[14px]">Answers and explanations stay hidden until you submit. The AI Tutor is unavailable while a mock test is running.</p>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Select id="m-subject" label="Subject" value={mock.subjectId} options={summaries.map((s) => ({ value: s.id, label: s.name }))} onChange={(v) => setMock((m) => ({ ...m, subjectId: v }))} />
                    <Select id="m-difficulty" label="Difficulty" value={mock.difficulty} options={DIFFICULTIES.map((d) => ({ value: d, label: d }))} onChange={(v) => setMock((m) => ({ ...m, difficulty: v }))} />
                    <div>
                        <label htmlFor="m-count" className="block text-muted text-[13px] font-semibold mb-1">
                            Number of questions
                        </label>
                        <select id="m-count" value={mock.count} onChange={(e) => setMock((m) => ({ ...m, count: Number(e.target.value) }))} className="w-full rounded-md border border-line bg-surface px-3 py-2 text-[14px]">
                            {MOCK_COUNTS.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </div>
                    <label className="flex items-center gap-2 text-[14px] self-end pb-2">
                        <input type="checkbox" checked={mock.timed} onChange={(e) => setMock((m) => ({ ...m, timed: e.target.checked }))} />
                        Timed: one minute per question
                    </label>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[14px]" role="status">
                        {mockPool.length === 0 ? 'No questions match this subject and difficulty.' : `${mockCount} question${mockCount === 1 ? '' : 's'}${mockPool.length < mock.count ? ` (only ${mockPool.length} available)` : ''}, ${mock.timed ? `${clock(mockCount * SECONDS_PER_QUESTION)} minutes` : 'untimed'}.`}
                    </span>
                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={mockPool.length === 0}
                        onClick={() =>
                            begin({
                                mode: 'mock',
                                title: `Mock test: ${mock.subjectId ? subjectName(mock.subjectId) : 'all subjects'}${mock.difficulty ? `, ${mock.difficulty}` : ''}`,
                                filters: { subjectId: mock.subjectId || null, difficulty: mock.difficulty || null },
                                count: mockCount,
                                seed,
                                timeLimitSeconds: mock.timed ? mockCount * SECONDS_PER_QUESTION : null,
                            })
                        }
                    >
                        Start mock test
                    </button>
                </div>
                <p className="text-muted text-[13px]">The time allowance and question counts are practice settings. They are not an official examination standard, and no pass mark is applied.</p>
            </section>

            {progress.results.length > 0 && (
                <section aria-label="Completed mock tests" className="card p-5">
                    <h2 className="text-[18px] font-extrabold mb-2">Completed mock tests</h2>
                    <ul className="space-y-1 text-[14px]">
                        {[...progress.results]
                            .reverse()
                            .slice(0, 8)
                            .map((r) => (
                                <li key={r.id} className="flex flex-wrap gap-x-3">
                                    <span className="text-muted text-[13px] w-44 shrink-0">{new Date(r.submittedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                                    <span>
                                        {r.title}: {r.correct} of {r.total} correct ({r.scorePercent} %)
                                    </span>
                                </li>
                            ))}
                    </ul>
                </section>
            )}

            <EvidenceLegend />
        </div>
    );
}
