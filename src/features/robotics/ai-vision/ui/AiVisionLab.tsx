'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { EvidenceChip, PracticeSimulationChip, Sources } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { LAB_LIMITS, TUTOR_LIMITS, getModuleLinks, getNotes, termName, type NoteTopic } from '../content';
import { GRASP_SCENARIOS } from '../engine/grasp';
import { BrowserProgressStore, PROGRESS_STORAGE_NOTE, emptyProgress, progressReducer, summarise, type ProgressAction } from '../engine/progress';
import { SYNTHETIC_IMAGES } from '../engine/synthetic';
import { GraspLab } from './GraspLab';
import { VisionLab } from './VisionLab';

type Tab = 'overview' | 'vision' | 'physical-ai' | 'progress';
const TABS: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'vision', label: 'Machine Vision Lab' },
    { id: 'physical-ai', label: 'Physical AI Lab' },
    { id: 'progress', label: 'Results and progress' },
];

function Notes({ topic, title }: { topic: NoteTopic; title: string }) {
    return (
        <div className="space-y-2">
            <h3 className="font-bold text-[15px]">{title}</h3>
            <div className="grid gap-3 md:grid-cols-2">
                {getNotes(topic).map((n) => {
                    const terms = n.glossaryTermIds.map(termName).filter((t): t is string => !!t);
                    return (
                        <div key={n.id} className="rounded-md bg-sunk p-3 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[14px]">{n.title}</span>
                                <EvidenceChip label={n.evidence} />
                            </div>
                            <p className="text-[14px]">{n.text}</p>
                            {n.sources.length > 0 && <Sources sources={n.sources} />}
                            {terms.length > 0 && <p className="text-muted text-[13px]">Glossary: {terms.join(', ')}</p>}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

/** AI & Vision Lab (Timeline Task 17): machine vision on synthetic images and precomputed grasp sequences. */
export function AiVisionLab({ initialTab }: { initialTab?: 'vision' | 'physical-ai' }) {
    const [progress, dispatch] = useReducer(progressReducer, undefined, emptyProgress);
    const [tabChoice, setTab] = useState<Tab | null>(initialTab ?? null);
    const { mode, setTopic } = useModuleShell();
    const store = useRef<BrowserProgressStore | null>(null);
    const loaded = useRef(false);
    // The mode chooses the opening tab; the learner's own choice then takes over.
    const tab: Tab = tabChoice ?? (mode === 'operate' ? 'vision' : mode === 'explore' ? 'physical-ai' : 'overview');

    useEffect(() => {
        store.current = new BrowserProgressStore();
        dispatch({ type: 'load', progress: store.current.load() });
        loaded.current = true;
    }, []);
    useEffect(() => {
        if (loaded.current) store.current?.save(progress);
    }, [progress]);
    const record = useCallback((action: ProgressAction) => dispatch(action), []);

    const tutorTopic = tab === 'physical-ai' ? 'Physical AI' : 'Machine vision';
    useEffect(() => {
        setTopic(tutorTopic);
        return () => setTopic(null);
    }, [tutorTopic, setTopic]);

    const summary = summarise(progress);

    return (
        <div className="space-y-4">
            <header className="card p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-extrabold text-[22px] flex-1 min-w-[200px]">AI &amp; Vision Lab</h1>
                    <PracticeSimulationChip />
                </div>
                <div className="flex flex-wrap items-center gap-2" role="status" aria-label="Lab state">
                    <span className="chip bg-sunk text-muted">Progress: {summary.status}</span>
                    <span className="chip bg-sunk text-muted">
                        Experiments {summary.experimentsDone} of {summary.experimentsTotal}
                    </span>
                    <span className="chip bg-sunk text-muted">
                        Grasp sequences {summary.scenariosWatched} of {summary.scenariosTotal}
                    </span>
                    <span className="chip bg-sunk text-muted">
                        Activities {summary.activitiesDone} of {summary.activitiesTotal}
                    </span>
                </div>
                <p className="rounded-md bg-warn-soft text-warn p-3 text-[13px] font-semibold">Educational simulation. The images are synthetic drawings, the inspection uses classical image processing and not a trained AI model, and the grasp sequences are precomputed from a simple model, not run on a robot.</p>
                <div role="tablist" aria-label="Sections of the lab" className="flex flex-wrap gap-1">
                    {TABS.map((t) => (
                        <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`btn btn-sm ${tab === t.id ? 'btn-primary' : ''}`} onClick={() => setTab(t.id)}>
                            {t.label}
                        </button>
                    ))}
                </div>
            </header>

            {tab === 'overview' && (
                <section className="card p-4 space-y-4" aria-label="Overview">
                    <div className="grid gap-3 md:grid-cols-2">
                        <div className="rounded-md border border-line p-3 space-y-2">
                            <p className="font-bold text-[15px]">Machine Vision Lab</p>
                            <p className="text-[14px]">{SYNTHETIC_IMAGES.length} synthetic images in two inspection tasks. Preprocess an image, run an inspection method on it, then say what you found.</p>
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => setTab('vision')}>
                                Open the Machine Vision Lab
                            </button>
                        </div>
                        <div className="rounded-md border border-line p-3 space-y-2">
                            <p className="font-bold text-[15px]">Physical AI Lab</p>
                            <p className="text-[14px]">{GRASP_SCENARIOS.length} grasping scenarios. Predict the outcome, step through the precomputed sequence, then find what would make a failing grasp work.</p>
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => setTab('physical-ai')}>
                                Open the Physical AI Lab
                            </button>
                        </div>
                    </div>
                    <Notes topic="vision" title="Machine vision" />
                    <Notes topic="physical-ai" title="Physical AI and grasping" />
                    <div className="space-y-1">
                        <h3 className="font-bold text-[15px]">What this lab is and is not</h3>
                        <ul className="list-disc pl-5 text-[13px] space-y-0.5">
                            {LAB_LIMITS.map((x) => (
                                <li key={x}>{x}</li>
                            ))}
                        </ul>
                    </div>
                    <div className="space-y-1">
                        <h3 className="font-bold text-[15px]">Related modules</h3>
                        <ul className="grid gap-1 md:grid-cols-2 text-[13px]">
                            {getModuleLinks().map((m) => (
                                <li key={m.id} className="flex flex-wrap items-center gap-2">
                                    {m.href ? (
                                        <Link href={m.href} className="btn btn-sm">
                                            <Glyph e={m.icon} size={16} /> {m.name}
                                        </Link>
                                    ) : (
                                        <span className="chip bg-sunk text-muted">{m.name}: not built yet</span>
                                    )}
                                    <span className="text-muted">{m.detail}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="text-muted text-[13px]">{TUTOR_LIMITS}</p>
                    </div>
                </section>
            )}

            {tab === 'vision' && <VisionLab record={record} attempts={progress.experiments} />}
            {tab === 'physical-ai' && <GraspLab progress={progress} record={record} />}

            {tab === 'progress' && (
                <section className="card p-4 space-y-3" aria-label="Results and progress">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2" role="group" aria-label="Progress summary">
                        {[
                            ['Experiments submitted', `${summary.experimentsDone} of ${summary.experimentsTotal} images`],
                            ['Images answered correctly', String(summary.experimentsCorrect)],
                            ['Grasp sequences watched', `${summary.scenariosWatched} of ${summary.scenariosTotal}`],
                            ['Activities answered', `${summary.activitiesDone} of ${summary.activitiesTotal}, ${summary.activitiesCorrect} correct`],
                        ].map(([label, value]) => (
                            <div key={label} className="rounded-md bg-sunk p-2">
                                <p className="text-muted text-[12px]">{label}</p>
                                <p className="font-extrabold text-[15px] tabular-nums">{value}</p>
                            </div>
                        ))}
                    </div>
                    {summary.status === 'Not started' ? (
                        <p className="text-muted text-[14px]">Nothing has been recorded yet. Submit an experiment or watch a grasp sequence.</p>
                    ) : (
                        <div className="overflow-x-auto relative max-w-full" role="region" aria-label="Recorded experiments" tabIndex={0}>
                            <table className="w-full text-[13px] min-w-[520px]">
                                <caption className="sr-only">Vision experiments you have submitted</caption>
                                <thead>
                                    <tr className="text-left text-muted">
                                        <th scope="col">Image</th>
                                        <th scope="col">Submitted</th>
                                        <th scope="col">Correct</th>
                                        <th scope="col">Your last notes</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {SYNTHETIC_IMAGES.filter((i) => progress.experiments[i.id]).map((i) => (
                                        <tr key={i.id} className="align-top">
                                            <td className="font-semibold py-0.5">{i.name}</td>
                                            <td className="tabular-nums">{progress.experiments[i.id].attempts}</td>
                                            <td className="tabular-nums">{progress.experiments[i.id].correct}</td>
                                            <td>{progress.experiments[i.id].lastObservation || 'none'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" className="btn btn-sm" disabled={summary.status === 'Not started'} onClick={() => dispatch({ type: 'clear' })}>
                            Clear recorded progress
                        </button>
                        <span className="text-muted text-[13px]">{PROGRESS_STORAGE_NOTE}</span>
                    </div>
                </section>
            )}
        </div>
    );
}
