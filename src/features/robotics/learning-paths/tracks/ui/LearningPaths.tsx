'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { DASHBOARD_MODULES } from '../../../dashboard/registry';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../../knowledge/relationships/graph';
import { INDUSTRY_ROLES } from '../../../industry-map/data/roles';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../../parts-explorer/relationships/engine';
import { getReferenceById } from '../../../reference-library/queries/retrieval';
import { ProgressIndicator } from '../../../ui/states';
import { Chips, EvidenceChip, EvidenceLegend, PracticeSimulationChip, Sources } from '../../../ui/evidence';
import { COMPETENCY_LEVELS } from '../../data/competencyLevels';
import { BrowserLearningStateStore, DEVICE_LEARNER_ID, DEVICE_STORAGE_NOTE } from '../browserStore';
import { getCatalogueTotals, getLearningActivities, getLearningAssessments, getRelatedPlatformModules, getTopicsByUnit } from '../catalogue';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../data/tracks';
import { getLearnerLearningProgress, getLearningCompetencies, getPathProgress, getPathUnitProgress } from '../progress';
import { recommendNextLearning } from '../recommendation';
import { LearningPathsService } from '../service';
import {
    SIMULATION_DISCLAIMER,
    type AssessmentAttemptResult,
    type CompetencyStatus,
    type LearnerLearningState,
    type LearningRecommendation,
    type LearningTrackRecord,
    type UnitAssessmentRecord,
    type UnitProgressView,
    type UnitStatus,
} from '../types';

const ds = DEFAULT_LEARNING_TRACKS_DATASET;
const LEARNER = DEVICE_LEARNER_ID;
/** The Glossary opens from Learning Paths (it is kept off the left nav). Linked only when built. */
const GLOSSARY = DASHBOARD_MODULES.find((m) => m.id === 'glossary' && m.implementation === 'built' && m.href) ?? null;

const STATUS_LABEL: Record<UnitStatus, string> = { completed: 'Completed', 'in-progress': 'In Progress', available: 'Available', locked: 'Locked' };
const STATUS_TONE: Record<UnitStatus, string> = {
    completed: 'bg-good-soft text-good',
    'in-progress': 'bg-accent-soft text-accent',
    available: 'bg-stamp-soft text-stamp',
    locked: 'bg-sunk text-muted',
};
const COMPETENCY_TONE: Record<CompetencyStatus, string> = { Demonstrated: 'bg-good-soft text-good', Developing: 'bg-accent-soft text-accent', 'Not evidenced': 'bg-sunk text-muted' };

const levelName = (code: string) => `${code} ${COMPETENCY_LEVELS.find((l) => l.code === code)?.name ?? ''}`.trim();
const hours = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10} h`;
const componentName = (id: string) => DEFAULT_PARTS_EXPLORER_DATASET.components.find((c) => c.id === id)?.name ?? id;
const machineName = (id: string) => DEFAULT_KNOWLEDGE_DATASET.machines.find((m) => m.id === id)?.name ?? id;
const referenceName = (id: string) => getReferenceById(id)?.name ?? id;
const roleName = (id: string) => INDUSTRY_ROLES.find((r) => r.id === id)?.name ?? id;
const industryName = (id: string) => DEFAULT_KNOWLEDGE_DATASET.industries.find((i) => i.id === id)?.name ?? id;
const competencyName = (id: string) => ds.competencies.find((c) => c.id === id)?.name ?? id;
const unitTitle = (id: string) => ds.units.find((u) => u.id === id)?.title ?? id;

function formatDate(iso: string | null): string {
    if (!iso) return 'No activity yet';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function StatTile({ label, value, hint }: { label: string; value: string; hint: string }) {
    return (
        <div className="card p-4">
            <div className="text-muted text-[13px] font-semibold">{label}</div>
            <div className="text-[26px] font-extrabold leading-tight mt-1">{value}</div>
            <div className="text-muted text-[13px] mt-1">{hint}</div>
        </div>
    );
}

function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
    return (
        <section id={id} className="py-4 border-b border-line last:border-b-0">
            <h3 className="font-bold text-[15px] mb-2">{title}</h3>
            {children}
        </section>
    );
}

function BulletList({ items }: { items: string[] }) {
    return (
        <ul className="list-disc pl-5 text-[14px] space-y-0.5">
            {items.map((i) => (
                <li key={i}>{i}</li>
            ))}
        </ul>
    );
}

/* ---------------- Knowledge check ---------------- */

function KnowledgeCheck({ assessment, view, disabled, onSubmit }: { assessment: UnitAssessmentRecord; view: UnitProgressView; disabled: boolean; onSubmit: (answers: number[]) => AssessmentAttemptResult | null }) {
    const [answers, setAnswers] = useState<(number | null)[]>(() => assessment.questions.map(() => null));
    const [attempt, setAttempt] = useState<AssessmentAttemptResult | null>(null);
    const complete = answers.every((a) => a !== null);

    return (
        <div className="space-y-3">
            <p className="text-[14px]">
                {assessment.questions.length} questions. Pass mark {assessment.passPercent} %. You can retake it; every attempt is kept.
                {view.attempts > 0 && ` Attempts: ${view.attempts}. Best score: ${view.bestScorePercent} %.`}
            </p>
            {disabled && <p className="text-muted text-[14px]">Start the unit to take the knowledge check.</p>}
            {assessment.questions.map((question, qi) => {
                const result = attempt?.perQuestion[qi];
                return (
                    <fieldset key={question.id} className="card p-3" disabled={disabled}>
                        <legend className="font-semibold text-[14px] px-1">
                            {qi + 1}. {question.prompt.replace(/^Practice simulation:\s*/, '')}
                        </legend>
                        <div className="flex flex-wrap gap-2 mb-2">
                            {question.prompt.startsWith('Practice simulation:') && <PracticeSimulationChip />}
                            <EvidenceChip label={question.evidence} />
                        </div>
                        <div className="space-y-1">
                            {question.options.map((option, oi) => (
                                <label key={option} className="flex items-start gap-2 text-[14px] cursor-pointer">
                                    <input
                                        type="radio"
                                        name={question.id}
                                        className="mt-1"
                                        checked={answers[qi] === oi}
                                        onChange={() => {
                                            setAnswers((prev) => prev.map((a, i) => (i === qi ? oi : a)));
                                            setAttempt(null);
                                        }}
                                    />
                                    <span>{option}</span>
                                </label>
                            ))}
                        </div>
                        {result && (
                            <p className={`mt-2 text-[13px] ${result.correct ? 'text-good' : 'text-warn'}`} role="status">
                                {result.correct ? 'Correct.' : 'Not correct.'} {result.explanation}
                            </p>
                        )}
                        <Sources sources={question.sources} />
                    </fieldset>
                );
            })}
            <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn btn-primary btn-sm" disabled={disabled || !complete} onClick={() => setAttempt(onSubmit(answers as number[]))}>
                    Submit answers
                </button>
                {!complete && !disabled && <span className="text-muted text-[13px]">Answer every question to submit.</span>}
                {attempt && (
                    <span className={`chip ${attempt.result.passed ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn'}`} role="status">
                        {attempt.result.passed ? 'Passed' : 'Not passed'}: {attempt.correct} of {attempt.total} correct ({attempt.result.scorePercent} %)
                    </span>
                )}
            </div>
        </div>
    );
}

/* ---------------- Unit detail ---------------- */

interface UnitActions {
    start: (unitId: string) => void;
    topic: (unitId: string, topicId: string) => void;
    activity: (unitId: string, activityId: string) => void;
    assess: (unitId: string, assessmentId: string, answers: number[]) => AssessmentAttemptResult | null;
    openUnit: (unitId: string) => void;
}

function UnitDetail({ view, state, enrolled, actions }: { view: UnitProgressView; state: LearnerLearningState; enrolled: boolean; actions: UnitActions }) {
    const { unit } = view;
    const topics = getTopicsByUnit(unit.id);
    const activities = getLearningActivities(unit.id);
    const assessments = getLearningAssessments(unit.id);
    const modules = getRelatedPlatformModules(unit.id);
    const record = state.records.find((r) => r.pathId === unit.pathId);
    const doneTopics = new Set(record?.completedTopicIds ?? []);
    const doneActivities = new Set(record?.completedActivityIds ?? []);
    const workable = view.status === 'in-progress' || view.status === 'completed';

    return (
        <div className="card p-5">
            <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                    <div className="text-muted text-[12px] font-semibold">Unit {unit.sequence}</div>
                    <h2 className="text-[20px] font-extrabold leading-tight">{unit.title}</h2>
                </div>
                <span className={`chip ${STATUS_TONE[view.status]}`}>{STATUS_LABEL[view.status]}</span>
            </div>
            <p className="text-[14px] mt-2">{unit.description}</p>
            <div className="flex flex-wrap gap-2 mt-3">
                <span className="chip bg-sunk text-muted">{levelName(unit.difficultyLevel)}</span>
                <span className="chip bg-sunk text-muted">About {unit.estimatedDurationMinutes} min</span>
                {unit.origin === 'proposed' ? <span className="chip bg-warn-soft text-warn">Proposed unit: not in the research sequence</span> : <span className="chip bg-good-soft text-good">Research step: {unit.researchSteps.join(', ')}</span>}
            </div>
            <Sources sources={unit.sources} />

            <div className="mt-4 flex flex-wrap items-center gap-3">
                {!enrolled && <span className="text-muted text-[14px]">Enrol in this path to start its units.</span>}
                {enrolled && view.status === 'available' && (
                    <button type="button" className="btn btn-primary" onClick={() => actions.start(unit.id)}>
                        Start unit
                    </button>
                )}
                {enrolled && view.status === 'in-progress' && (
                    <a href="#unit-topics" className="btn btn-primary">
                        Continue unit
                    </a>
                )}
                {view.status === 'locked' && <span className="text-[14px] text-warn">{view.reason}</span>}
                {view.status === 'completed' && <span className="text-[14px] text-good">You completed this unit. You can review it at any time.</span>}
            </div>

            <Section title="Learning objectives">
                <BulletList items={unit.learningObjectives} />
            </Section>

            <Section title="Prerequisites">
                {unit.prerequisiteModuleIds.length === 0 ? (
                    <p className="text-[14px]">None. This is the first unit of the path.</p>
                ) : (
                    <ul className="space-y-1">
                        {unit.prerequisiteModuleIds.map((id) => (
                            <li key={id} className="flex flex-wrap items-center gap-2 text-[14px]">
                                <button type="button" className="underline text-left" onClick={() => actions.openUnit(id)}>
                                    {unitTitle(id)}
                                </button>
                                <span className={`chip ${view.missingPrerequisiteIds.includes(id) ? 'bg-warn-soft text-warn' : 'bg-good-soft text-good'}`}>{view.missingPrerequisiteIds.includes(id) ? 'Not completed' : 'Completed'}</span>
                            </li>
                        ))}
                    </ul>
                )}
                {(unit.optionalPrerequisiteModuleIds ?? []).length > 0 && <p className="text-muted text-[13px] mt-2">Recommended, not required: {unit.optionalPrerequisiteModuleIds!.map(unitTitle).join(', ')}.</p>}
            </Section>

            <Section title={`Topics (${view.topicsDone} of ${view.topicsRequired} required studied)`} id="unit-topics">
                <div className="space-y-3">
                    {topics.map((topic) => {
                        const done = doneTopics.has(topic.id);
                        const blocked = topic.prerequisiteTopicIds.some((id) => !doneTopics.has(id));
                        return (
                            <div key={topic.id} className="card p-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-[14px]">{topic.title}</span>
                                    <EvidenceChip label={topic.evidence} />
                                    {topic.optional && <span className="chip bg-sunk text-muted">Optional</span>}
                                    {done && <span className="chip bg-good-soft text-good">Studied</span>}
                                </div>
                                <p className="text-[14px] mt-1">{topic.explanation}</p>
                                <p className="text-muted text-[13px] mt-2 font-semibold">After this topic you can:</p>
                                <BulletList items={topic.learningOutcomes} />
                                {topic.componentIds.length > 0 && <p className="text-[13px] mt-2">Components: {topic.componentIds.map(componentName).join(', ')}</p>}
                                {topic.machineIds.length > 0 && <p className="text-[13px] mt-1">Machines: {topic.machineIds.map(machineName).join('; ')}</p>}
                                {topic.referenceIds.length > 0 && <p className="text-[13px] mt-1">References: {topic.referenceIds.map(referenceName).join(', ')}</p>}
                                <Sources sources={topic.sources} />
                                {!done && (
                                    <div className="mt-2 flex flex-wrap items-center gap-2">
                                        <button type="button" className="btn btn-sm" disabled={!workable || blocked} onClick={() => actions.topic(unit.id, topic.id)}>
                                            Mark as studied
                                        </button>
                                        {workable && blocked && <span className="text-muted text-[13px]">Study the earlier required topic first.</span>}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </Section>

            <Section title={`Practical activities (${view.activitiesDone} of ${view.activitiesRequired} required confirmed)`}>
                <div className="space-y-3">
                    {activities.map((activity) => {
                        const mod = modules.find((m) => m.module.id === activity.platformModuleId);
                        const done = doneActivities.has(activity.id);
                        return (
                            <div key={activity.id} className="card p-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-[14px]">{activity.name}</span>
                                    <span className="chip bg-sunk text-muted">{activity.required ? 'Required' : 'Optional'}</span>
                                    {done && <span className="chip bg-good-soft text-good">{activity.completionMode === 'lab-result' ? 'Lab passed' : 'Confirmed'}</span>}
                                </div>
                                <p className="text-[14px] mt-1">{activity.description}</p>
                                <ol className="list-decimal pl-5 text-[14px] mt-2 space-y-0.5">
                                    {activity.instructions.map((i) => (
                                        <li key={i}>{i}</li>
                                    ))}
                                </ol>
                                <p className="text-muted text-[13px] mt-2">{activity.completionRequirement}</p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    {mod?.href ? (
                                        <Link href={mod.href} className="btn btn-sm">
                                            Open {mod.module.name}
                                        </Link>
                                    ) : (
                                        <span className="chip bg-sunk text-muted">{mod?.module.name ?? 'Module'}: coming soon</span>
                                    )}
                                    {activity.completionMode === 'self-declared' && !done && (
                                        <button type="button" className="btn btn-sm" disabled={!workable} onClick={() => actions.activity(unit.id, activity.id)}>
                                            I have done this activity
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </Section>

            <Section title="Assessment">
                {assessments.map((assessment) => (
                    <div key={assessment.id}>
                        <KnowledgeCheck key={unit.id} assessment={assessment} view={view} disabled={!workable} onSubmit={(answers) => actions.assess(unit.id, assessment.id, answers)} />
                        <p className="text-[13px] mt-3">
                            <span className="font-semibold">Practical assessment: </span>
                            {assessment.practicalExperimentIds.length
                                ? `${assessment.practicalExperimentIds.length} Robotics Labs experiment(s), scored by the lab's own assessment. Lab results are not reported to Learning Paths yet, so practical evidence cannot be recorded today.`
                                : 'No lab experiment is linked to this unit.'}
                        </p>
                        <p className="text-[13px] mt-1">
                            <span className="font-semibold">Competencies: </span>
                            {assessment.competencyIds.map(competencyName).join(', ')}. A competency is recorded only from a passed check or a passed lab.
                        </p>
                    </div>
                ))}
            </Section>

            <Section title="Completion criteria">
                <BulletList items={unit.completionCriteria} />
                {view.status !== 'completed' && view.missingRequirements.length > 0 && (
                    <>
                        <p className="text-muted text-[13px] mt-2 font-semibold">Still to do:</p>
                        <BulletList items={view.missingRequirements} />
                    </>
                )}
                <p className="text-muted text-[13px] mt-2">Opening or starting a unit does not complete it.</p>
            </Section>

            <Section title="Related modules">
                <div className="flex flex-wrap gap-2">
                    {modules.map((m) =>
                        m.href ? (
                            <Link key={m.module.id} href={m.href} className="btn btn-sm">
                                <Glyph e={m.module.icon} size={16} /> {m.module.name}
                            </Link>
                        ) : (
                            <span key={m.module.id} className="chip bg-sunk text-muted">
                                {m.module.name}: coming soon
                            </span>
                        )
                    )}
                </div>
            </Section>
        </div>
    );
}

/* ---------------- Path detail ---------------- */

function PathDetail({ path, state, views, onEnrol, onActivate, onOpenUnit, selectedUnitId }: { path: LearningTrackRecord; state: LearnerLearningState; views: UnitProgressView[]; onEnrol: () => void; onActivate: () => void; onOpenUnit: (id: string) => void; selectedUnitId: string | null }) {
    const progress = getPathProgress(path.id, state);
    const competencies = getLearningCompetencies(state).filter((c) => path.competencyIds.includes(c.competency.id));

    return (
        <div className="card p-5">
            <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                    <h2 className="text-[22px] font-extrabold leading-tight">{path.title}</h2>
                    <p className="text-[14px] mt-1">{path.description}</p>
                </div>
                {!progress.enrolled ? (
                    <button type="button" className="btn btn-primary" onClick={onEnrol}>
                        Enrol in this path
                    </button>
                ) : progress.active ? (
                    <span className="chip bg-accent-soft text-accent">Your active path</span>
                ) : (
                    <button type="button" className="btn" onClick={onActivate}>
                        Make this my active path
                    </button>
                )}
            </div>

            <Section title="Progress overview">
                {progress.enrolled ? (
                    <div className="space-y-3">
                        <div className="flex items-center gap-3">
                            <div className="flex-1">
                                <ProgressIndicator value={progress.completionPercent} label={`${path.title} progress`} />
                            </div>
                            <span className="font-bold text-[14px]">{progress.completionPercent} %</span>
                        </div>
                        <div className="grid gap-2 grid-cols-2 lg:grid-cols-4 text-[14px]">
                            <div>
                                <span className="font-bold">{progress.completedUnits}</span> of {progress.totalUnits} units completed
                            </div>
                            <div>
                                <span className="font-bold">{progress.remainingUnits}</span> units remaining
                            </div>
                            <div>
                                <span className="font-bold">{progress.completedActivities}</span> of {progress.totalActivities} practical activities done
                            </div>
                            <div>
                                <span className="font-bold">{progress.assessmentsPassed}</span> knowledge checks passed
                            </div>
                        </div>
                        <p className="text-muted text-[13px]">
                            Estimated study time of completed units: {hours(progress.estimatedMinutesCompleted)} (an estimate; time is not measured). Last activity: {formatDate(progress.lastActivityDate)}.
                        </p>
                    </div>
                ) : (
                    <p className="text-muted text-[14px]">You are not enrolled in this path, so there is no progress to show.</p>
                )}
            </Section>

            <Section title="Learning objectives">
                <BulletList items={path.learningObjectives} />
            </Section>

            <Section title="Target competencies">
                <div className="space-y-2">
                    {competencies.map((c) => (
                        <div key={c.competency.id} className="flex flex-wrap items-center gap-2 text-[14px]">
                            <span className="font-semibold">{c.competency.name}</span>
                            <span className={`chip ${COMPETENCY_TONE[c.status]}`}>{c.status}</span>
                            <span className="text-muted text-[13px]">{c.note}</span>
                        </div>
                    ))}
                </div>
                <p className="text-muted text-[13px] mt-2">{SIMULATION_DISCLAIMER}</p>
            </Section>

            <Section title="Prerequisites and sequence">
                <p className="text-[14px]">{path.prerequisitePathIds.length ? `Complete first: ${path.prerequisitePathIds.join(', ')}.` : 'No other path is required first. Units are completed in order.'}</p>
                <div className="flex flex-wrap items-center gap-2 mt-2">
                    <span className="text-[13px] font-semibold">Unit order</span>
                    <EvidenceChip label={path.sequenceEvidence} />
                </div>
                <p className="text-[13px] mt-1">{path.sequenceNote}</p>
                <p className="text-muted text-[13px] mt-1">Research pathway: {path.researchPathway}</p>
                <Sources sources={path.sources} />
            </Section>

            <Section title="Who it is for">
                <p className="text-[14px]">{path.targetLearner}</p>
                <p className="text-muted text-[13px] mt-2 font-semibold">Related roles</p>
                <Chips items={path.roleIds.map(roleName)} />
                <p className="text-muted text-[13px] mt-2 font-semibold">Related industries</p>
                <Chips items={path.industryIds.map(industryName)} />
            </Section>

            <Section title="Learning roadmap">
                {views.length === 0 ? (
                    <p className="text-muted text-[14px]">This path has no units yet.</p>
                ) : (
                    <ol className="space-y-2">
                        {views.map((v) => (
                            <li key={v.unit.id}>
                                <button
                                    type="button"
                                    aria-pressed={selectedUnitId === v.unit.id}
                                    onClick={() => onOpenUnit(v.unit.id)}
                                    className={`card text-left p-3 w-full flex flex-wrap items-center gap-3 ${selectedUnitId === v.unit.id ? 'border-accent bg-accent-soft' : 'card-hover'}`}
                                >
                                    <span className="font-extrabold text-[16px] w-7 shrink-0 text-center">{v.unit.sequence}</span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-semibold text-[14px]">{v.unit.title}</span>
                                        <span className="block text-muted text-[13px]">
                                            {levelName(v.unit.difficultyLevel)} · about {v.unit.estimatedDurationMinutes} min · {v.unit.topicIds.length} topics
                                            {v.unit.origin === 'proposed' ? ' · proposed unit' : ''}
                                        </span>
                                        {v.status === 'locked' && <span className="block text-muted text-[13px]">{v.reason}</span>}
                                    </span>
                                    <span className={`chip shrink-0 ${STATUS_TONE[v.status]}`}>{STATUS_LABEL[v.status]}</span>
                                </button>
                            </li>
                        ))}
                    </ol>
                )}
            </Section>
        </div>
    );
}

/* ---------------- Page ---------------- */

function NextStep({ rec, onOpen }: { rec: LearningRecommendation; onOpen: () => void }) {
    const external = rec.kind === 'practical-activity';
    const label = rec.kind === 'enrol' || rec.kind === 'new-path' ? 'Enrol and open the first unit' : rec.kind === 'continue-unit' ? 'Continue unit' : rec.kind === 'all-complete' ? null : 'Open unit';
    return (
        <div className="card p-5 border-accent">
            <div className="text-muted text-[13px] font-semibold">Next learning step</div>
            <div className="text-[20px] font-extrabold leading-tight mt-1">{rec.activityTitle}</div>
            {rec.pathTitle && (
                <p className="text-[14px] mt-1">
                    {rec.pathTitle}
                    {rec.unitTitle && rec.unitTitle !== rec.activityTitle ? ` · ${rec.unitTitle}` : ''}
                </p>
            )}
            <p className="text-[14px] mt-2">{rec.reason}</p>
            <div className="flex flex-wrap gap-2 mt-3">
                <span className="chip bg-sunk text-muted">{rec.prerequisiteStatus}</span>
                {rec.estimatedMinutes !== null && <span className="chip bg-sunk text-muted">About {rec.estimatedMinutes} min</span>}
                {rec.difficulty && <span className="chip bg-sunk text-muted">{levelName(rec.difficulty)}</span>}
            </div>
            <div className="mt-4">
                {external ? (
                    <Link href={rec.href} className="btn btn-primary">
                        Open the lab
                    </Link>
                ) : (
                    label && (
                        <button type="button" className="btn btn-primary" onClick={onOpen}>
                            {label}
                        </button>
                    )
                )}
            </div>
        </div>
    );
}

/** Learning Paths (Timeline Task 6): five role tracks with units, prerequisites, checks and progress. */
export function LearningPaths() {
    const service = useMemo(() => new LearningPathsService(new BrowserLearningStateStore()), []);
    const [state, setState] = useState<LearnerLearningState | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [pathId, setPathId] = useState<string | null>(null);
    const [unitId, setUnitId] = useState<string | null>(null);
    const detailRef = useRef<HTMLDivElement>(null);

    const load = useCallback(async () => {
        try {
            const s = service.getState(LEARNER);
            setState(s);
            setLoadError(null);
            setPathId((current) => current ?? s.activePathId);
        } catch (e) {
            setLoadError(e instanceof Error ? e.message : 'Your learning progress could not be loaded.');
        }
    }, [service]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) void load();
        });
        return () => {
            cancelled = true;
        };
    }, [load]);

    /** Runs one learner action, then re-reads the saved state so the screen shows what was stored. */
    const run = useCallback(
        <T,>(action: () => T): T | null => {
            try {
                const result = action();
                setState(service.getState(LEARNER));
                setActionError(null);
                return result;
            } catch (e) {
                setActionError(e instanceof Error ? e.message : 'The action could not be completed.');
                return null;
            }
        },
        [service]
    );

    const openUnit = useCallback((id: string) => {
        const unit = ds.units.find((u) => u.id === id);
        if (!unit) return;
        setPathId(unit.pathId);
        setUnitId(id);
        setActionError(null);
        requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }, []);

    const totals = useMemo(() => getCatalogueTotals(), []);

    if (loadError) {
        return (
            <div className="space-y-4">
                <h1 className="text-[28px] font-extrabold leading-tight">Learning Paths</h1>
                <div className="card p-5 space-y-3" role="alert">
                    <p className="font-semibold">Your learning progress could not be loaded.</p>
                    <p className="text-muted text-[14px]">{loadError}</p>
                    <button type="button" className="btn btn-sm" onClick={() => void load()}>
                        Try again
                    </button>
                </div>
            </div>
        );
    }
    if (!state) {
        return (
            <div className="space-y-4" aria-busy="true">
                <h1 className="text-[28px] font-extrabold leading-tight">Learning Paths</h1>
                <div className="card p-5 text-muted text-[14px]">Loading your learning paths</div>
            </div>
        );
    }

    const overall = getLearnerLearningProgress(state);
    const rec = recommendNextLearning(state);
    const path = pathId ? ds.tracks.find((p) => p.id === pathId) ?? null : null;
    const views = path ? getPathUnitProgress(path.id, state) : [];
    const unitView = unitId ? views.find((v) => v.unit.id === unitId) ?? null : null;
    const enrolled = path ? state.records.some((r) => r.pathId === path.id) : false;

    const actions: UnitActions = {
        start: (id) => void run(() => service.updateLearningProgress(LEARNER, id, { action: 'start' })),
        topic: (id, topicId) => void run(() => service.updateLearningProgress(LEARNER, id, { action: 'complete-topic', topicId })),
        activity: (id, activityId) => void run(() => service.updateLearningProgress(LEARNER, id, { action: 'complete-activity', activityId })),
        assess: (id, assessmentId, answers) => run(() => service.updateLearningProgress(LEARNER, id, { action: 'submit-assessment', assessmentId, answers }))?.attempt ?? null,
        openUnit,
    };

    const followRecommendation = () => {
        if (!rec.pathId) return;
        if (rec.kind === 'enrol' || rec.kind === 'new-path' || (rec.kind === 'prerequisite-unit' && !state.records.some((r) => r.pathId === rec.pathId))) {
            if (run(() => service.enrol(LEARNER, rec.pathId!)) === null) return;
        }
        if (rec.unitId) openUnit(rec.unitId);
        else setPathId(rec.pathId);
    };

    return (
        <div className="space-y-6">
            <header className="space-y-2">
                <h1 className="text-[28px] font-extrabold leading-tight">Learning Paths</h1>
                <p className="text-[15px] max-w-3xl">Five role-based paths from first principles to a finished project. Each path is an ordered set of units with topics, practical activities and a knowledge check; a unit unlocks when the one before it is complete.</p>
                <p className="text-muted text-[13px]">{DEVICE_STORAGE_NOTE}</p>
                {GLOSSARY?.href && (
                    <Link href={GLOSSARY.href} className="btn btn-sm">
                        <Glyph e={GLOSSARY.icon} size={16} /> Open the Glossary
                    </Link>
                )}
            </header>

            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <StatTile label="Learning paths" value={String(totals.paths)} hint={`${overall.paths.length} enrolled`} />
                <StatTile label="Units" value={String(totals.units)} hint={`${totals.topics} topics, ${totals.questions} check questions`} />
                <StatTile label="Estimated study time" value={`${totals.estimatedHours} h`} hint="All five paths, estimated" />
                <StatTile
                    label="Your progress"
                    value={overall.overall.completionPercent === null ? 'Not enrolled' : `${overall.overall.completionPercent} %`}
                    hint={overall.overall.completionPercent === null ? 'Enrol in a path to start' : `${overall.overall.completedUnits} of ${overall.overall.totalUnits} units in your paths`}
                />
            </div>

            <NextStep rec={rec} onOpen={followRecommendation} />

            {actionError && (
                <div className="card p-4 text-[14px] text-warn" role="alert">
                    {actionError}
                </div>
            )}

            <section aria-label="Learning path catalogue" className="space-y-3">
                <h2 className="text-[20px] font-extrabold">Choose a path</h2>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {ds.tracks.map((p) => {
                        const pp = getPathProgress(p.id, state);
                        return (
                            <button
                                key={p.id}
                                type="button"
                                aria-pressed={pathId === p.id}
                                onClick={() => {
                                    setPathId(p.id);
                                    setUnitId(null);
                                    setActionError(null);
                                }}
                                className={`card text-left p-4 flex flex-col gap-2 ${pathId === p.id ? 'border-accent bg-accent-soft' : 'card-hover'}`}
                            >
                                <span className="flex items-start gap-3">
                                    <Glyph e="nav-paths" size={32} tile />
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-bold text-[16px] leading-tight">{p.title}</span>
                                        <span className="block text-muted text-[13px]">{p.targetLearner}</span>
                                    </span>
                                </span>
                                <span className="text-[14px]">{p.description}</span>
                                <span className="flex flex-wrap gap-2">
                                    <span className="chip bg-sunk text-muted">{p.moduleIds.length} units</span>
                                    <span className="chip bg-sunk text-muted">About {p.estimatedDurationHours} h</span>
                                    <span className="chip bg-sunk text-muted">
                                        {p.expectedCompetencies[0]} to {p.expectedCompetencies[p.expectedCompetencies.length - 1]}
                                    </span>
                                    <span className="chip bg-good-soft text-good">{p.availability === 'available' ? 'Available' : 'Coming soon'}</span>
                                    {pp.active && <span className="chip bg-accent-soft text-accent">Active</span>}
                                </span>
                                {pp.enrolled ? (
                                    <span className="space-y-1">
                                        <ProgressIndicator value={pp.completionPercent} label={`${p.title} progress`} />
                                        <span className="block text-muted text-[13px]">
                                            {pp.completionPercent} % · {pp.completedUnits} of {pp.totalUnits} units
                                        </span>
                                    </span>
                                ) : (
                                    <span className="text-muted text-[13px]">Not enrolled</span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </section>

            {!path ? (
                <div className="card p-5 text-muted text-[14px]">Select a path above to see its objectives, roadmap and units.</div>
            ) : (
                <div className="grid gap-4 xl:grid-cols-2 items-start">
                    <PathDetail
                        path={path}
                        state={state}
                        views={views}
                        selectedUnitId={unitId}
                        onEnrol={() => void run(() => service.enrol(LEARNER, path.id))}
                        onActivate={() => void run(() => service.setActivePath(LEARNER, path.id))}
                        onOpenUnit={openUnit}
                    />
                    <div ref={detailRef} className="scroll-mt-4">
                        {unitView ? <UnitDetail key={unitView.unit.id} view={unitView} state={state} enrolled={enrolled} actions={actions} /> : <div className="card p-5 text-muted text-[14px]">Select a unit in the roadmap to see its topics, activities and knowledge check.</div>}
                    </div>
                </div>
            )}

            <section aria-label="Learning history" className="card p-5">
                <h2 className="text-[18px] font-extrabold mb-2">Learning history</h2>
                {overall.history.length === 0 ? (
                    <p className="text-muted text-[14px]">Nothing recorded yet. Enrol in a path and start a unit.</p>
                ) : (
                    <ul className="space-y-1 text-[14px]">
                        {overall.history.slice(0, 12).map((h, i) => (
                            <li key={`${h.at}-${i}`} className="flex flex-wrap gap-x-3">
                                <span className="text-muted text-[13px] w-44 shrink-0">{formatDate(h.at)}</span>
                                <span>{h.detail}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <EvidenceLegend />
            <p className="text-muted text-[13px]">A Verified topic or unit is one the research names; the explanations and questions are general engineering content written for this curriculum unless a source is shown.</p>
        </div>
    );
}
