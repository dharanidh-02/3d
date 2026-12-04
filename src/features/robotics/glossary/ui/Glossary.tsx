'use client';

import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { Chips, EvidenceChip, EvidenceLegend, Sources } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { useQueryParam } from '../../ui/deepLink';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../data/terms';
import { ALPHABET, INITIAL_GLOSSARY_VIEW, filterGlossary, getAvailableLetters, getGlossaryCategories, getGlossaryTermDetail, glossaryViewReducer, hasActiveFilters, type GlossaryViewAction, type GlossaryViewState } from '../queries';
import type { GlossaryTermDetail, GlossaryTermRecord } from '../types';

/** The Glossary is a tab of Learning Paths in the navigation, so it links back to it. */
const LEARNING_PATHS = DASHBOARD_MODULES.find((m) => m.id === 'learning-paths' && m.implementation === 'built' && m.href) ?? null;

const reducer = (state: GlossaryViewState, action: GlossaryViewAction) => glossaryViewReducer(state, action);

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="py-3 border-b border-line last:border-b-0">
            <h3 className="font-bold text-[14px] mb-1">{title}</h3>
            {children}
        </section>
    );
}

function TermCard({ term, category, active, onOpen }: { term: GlossaryTermRecord; category: string; active: boolean; onOpen: () => void }) {
    return (
        <button type="button" aria-pressed={active} onClick={onOpen} className={`card text-left p-4 w-full flex flex-col gap-2 ${active ? 'border-accent bg-accent-soft' : 'card-hover'}`}>
            <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-bold text-[16px] leading-tight">{term.term}</span>
                {term.abbreviation && <span className="text-muted text-[14px] font-semibold">{term.abbreviation}</span>}
            </span>
            <span className="text-[14px]">{term.shortDefinition}</span>
            <span className="flex flex-wrap gap-2">
                <span className="chip bg-sunk text-muted">{category}</span>
                <EvidenceChip label={term.evidence} />
            </span>
        </button>
    );
}

function TermDetail({ detail, onOpen, onClose }: { detail: GlossaryTermDetail; onOpen: (id: string) => void; onClose: () => void }) {
    const { term } = detail;
    return (
        <article className="card p-5" aria-label={`${term.term} details`}>
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <h2 className="text-[22px] font-extrabold leading-tight">{term.term}</h2>
                    {term.abbreviation && <p className="text-muted text-[15px] font-semibold">Abbreviation: {term.abbreviation}</p>}
                </div>
                <button type="button" className="btn btn-sm shrink-0" onClick={onClose}>
                    Close
                </button>
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
                <span className="chip bg-sunk text-muted">{detail.category.name}</span>
                <EvidenceChip label={term.evidence} />
            </div>
            <p className="text-[15px] mt-3 font-semibold">{term.shortDefinition}</p>
            {term.aliases.length > 0 && <p className="text-muted text-[13px] mt-1">Also called: {term.aliases.join(', ')}</p>}

            <Section title="Explanation">
                <p className="text-[14px]">{term.explanation}</p>
            </Section>
            <Section title="In industry">
                <p className="text-[14px]">{term.application}</p>
            </Section>
            {detail.relatedTerms.length > 0 && (
                <Section title="Related terms">
                    <div className="flex flex-wrap gap-2">
                        {detail.relatedTerms.map((r) => (
                            <button key={r.id} type="button" className="btn btn-sm" onClick={() => onOpen(r.id)}>
                                {r.term}
                            </button>
                        ))}
                    </div>
                </Section>
            )}
            {detail.components.length > 0 && (
                <Section title="Related components">
                    <Chips items={detail.components.map((c) => c.name)} />
                </Section>
            )}
            {detail.machines.length > 0 && (
                <Section title="Related machines">
                    <ul className="list-disc pl-5 text-[14px] space-y-0.5">
                        {detail.machines.map((m) => (
                            <li key={m.id}>{m.name}</li>
                        ))}
                    </ul>
                </Section>
            )}
            {detail.learningUnits.length > 0 && (
                <Section title="Related learning units">
                    <ul className="list-disc pl-5 text-[14px] space-y-0.5">
                        {detail.learningUnits.map((u) => (
                            <li key={u.id}>
                                {u.title} <span className="text-muted">({u.pathTitle})</span>
                            </li>
                        ))}
                    </ul>
                </Section>
            )}
            {detail.references.length > 0 && (
                <Section title="Standards and references">
                    <Chips items={detail.references.map((r) => r.name)} />
                </Section>
            )}
            {detail.moduleLinks.length > 0 && (
                <Section title="Explore further">
                    <ul className="space-y-2">
                        {detail.moduleLinks.map((m) => (
                            <li key={m.moduleId} className="flex flex-wrap items-center gap-2">
                                <Link href={m.href} className="btn btn-sm shrink-0">
                                    <Glyph e={m.icon} size={16} /> {m.name}
                                </Link>
                                <span className="text-muted text-[13px] min-w-0">{m.reason}</span>
                            </li>
                        ))}
                    </ul>
                </Section>
            )}
            <Section title="Evidence">
                <div className="flex flex-wrap items-center gap-2 text-[14px]">
                    <EvidenceChip label={term.evidence} />
                    <span>
                        {term.evidence === 'Verified'
                            ? 'The research states this definition at the place cited.'
                            : term.evidence === 'Inferred'
                              ? 'The research uses this term at the place cited but does not define it. The definition is standard engineering wording.'
                              : 'This term is not in the project research. The definition is general engineering knowledge.'}
                    </span>
                </div>
                <Sources sources={term.sources} />
                <p className="text-muted text-[13px] mt-1">The explanation and the industry example are teaching text written for this glossary.</p>
            </Section>
        </article>
    );
}

/** Glossary (Timeline Task 7): searchable robotics and automation terms with evidence labels. */
export function Glossary() {
    const [storedView, baseDispatch] = useReducer(reducer, INITIAL_GLOSSARY_VIEW);
    // A link such as /terms?term=robot-cell opens that term until the learner opens or closes one.
    const linkedTerm = useQueryParam('term');
    const [linkUsed, setLinkUsed] = useState(false);
    const view = useMemo(
        () => (!linkUsed && linkedTerm && GLOSSARY_TERMS.some((t) => t.id === linkedTerm) ? { ...storedView, selectedId: linkedTerm } : storedView),
        [linkUsed, linkedTerm, storedView],
    );
    const dispatch = (action: GlossaryViewAction) => {
        if (action.type === 'open' || action.type === 'close') setLinkUsed(true);
        baseDispatch(action);
    };
    const detailRef = useRef<HTMLDivElement>(null);
    const categories = useMemo(() => getGlossaryCategories(), []);
    const available = useMemo(() => new Set(getAvailableLetters()), []);
    const results = useMemo(() => filterGlossary({ query: view.query, categoryId: view.categoryId, letter: view.letter }), [view.query, view.categoryId, view.letter]);
    const detail = useMemo(() => (view.selectedId ? getGlossaryTermDetail(view.selectedId) : null), [view.selectedId]);
    const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
    const filtered = hasActiveFilters(view);

    const { setTopic } = useModuleShell();
    const selectedTerm = detail?.term.term ?? null;

    useEffect(() => {
        if (view.selectedId) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [view.selectedId]);

    // The AI Tutor panel shows the open term as its context.
    useEffect(() => {
        setTopic(selectedTerm);
    }, [selectedTerm, setTopic]);

    return (
        <div className="space-y-5">
            <header className="space-y-2">
                <h1 className="text-[28px] font-extrabold leading-tight">Glossary</h1>
                <p className="text-[15px] max-w-3xl">The technical terms of robotics, Physical AI and industrial automation in plain words, each with an industry example and links to where it appears in the platform.</p>
                <p className="text-muted text-[14px]">
                    {GLOSSARY_TERMS.length} terms in {categories.length} categories.
                </p>
                {LEARNING_PATHS?.href && (
                    <Link href={LEARNING_PATHS.href} className="btn btn-sm">
                        <Glyph e={LEARNING_PATHS.icon} size={16} /> Back to Learning Paths
                    </Link>
                )}
            </header>

            <div className="card p-4 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="glossary-search" className="font-semibold text-[14px]">
                        Search
                    </label>
                    <input
                        id="glossary-search"
                        type="search"
                        value={view.query}
                        onChange={(e) => dispatch({ type: 'search', query: e.target.value })}
                        placeholder="Term, abbreviation or keyword, for example PLC or laser"
                        autoComplete="off"
                        className="flex-1 min-w-0 basis-56 rounded-md border border-line bg-surface px-3 py-2 text-[15px]"
                    />
                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'clear-search' })} disabled={!view.query}>
                        Clear search
                    </button>
                </div>

                <div role="group" aria-label="Filter by category">
                    <div className="text-muted text-[13px] font-semibold mb-2">Category</div>
                    <div className="flex flex-wrap gap-2">
                        {categories.map((c) => (
                            <button key={c.id} type="button" aria-pressed={view.categoryId === c.id} onClick={() => dispatch({ type: 'category', categoryId: c.id })} className={`btn btn-sm ${view.categoryId === c.id ? 'btn-primary' : ''}`}>
                                {c.name} ({c.count})
                            </button>
                        ))}
                    </div>
                </div>

                <nav aria-label="Filter by first letter">
                    <div className="text-muted text-[13px] font-semibold mb-2">A to Z</div>
                    <div className="flex flex-wrap gap-1">
                        {ALPHABET.map((l) => (
                            <button
                                key={l}
                                type="button"
                                aria-pressed={view.letter === l}
                                aria-label={available.has(l) ? `Terms starting with ${l}` : `No terms starting with ${l}`}
                                disabled={!available.has(l)}
                                onClick={() => dispatch({ type: 'letter', letter: l })}
                                className={`btn btn-sm w-9 justify-center px-0 ${view.letter === l ? 'btn-primary' : ''}`}
                            >
                                {l}
                            </button>
                        ))}
                    </div>
                </nav>

                <div className="flex flex-wrap items-center gap-3" role="status" aria-live="polite">
                    <span className="text-[14px] font-semibold">
                        {results.length} of {GLOSSARY_TERMS.length} terms
                    </span>
                    {view.categoryId && <span className="chip bg-accent-soft text-accent">Category: {categoryName(view.categoryId)}</span>}
                    {view.letter && <span className="chip bg-accent-soft text-accent">Letter: {view.letter}</span>}
                    {view.query.trim() && <span className="chip bg-accent-soft text-accent">Search: {view.query.trim()}</span>}
                    {filtered && (
                        <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'clear-filters' })}>
                            Clear all filters
                        </button>
                    )}
                </div>
            </div>

            <div className={detail ? 'grid gap-4 xl:grid-cols-2 items-start' : ''}>
                <section aria-label="Glossary terms" className={detail ? 'order-2 xl:order-1' : ''}>
                    {results.length === 0 ? (
                        <div className="card p-5 space-y-3">
                            <p className="font-semibold">No terms match.</p>
                            <p className="text-muted text-[14px]">Try a shorter word, an abbreviation such as PLC or AMR, or remove a filter.</p>
                            <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'clear-filters' })}>
                                Clear all filters
                            </button>
                        </div>
                    ) : (
                        <ul className={`grid gap-3 ${detail ? '' : 'md:grid-cols-2 xl:grid-cols-3'}`}>
                            {results.map((t) => (
                                <li key={t.id}>
                                    <TermCard term={t} category={categoryName(t.categoryId)} active={view.selectedId === t.id} onOpen={() => dispatch({ type: 'open', id: t.id })} />
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
                {detail && (
                    <div ref={detailRef} className="order-1 xl:order-2 xl:sticky xl:top-4 scroll-mt-4">
                        <TermDetail detail={detail} onOpen={(id) => dispatch({ type: 'open', id })} onClose={() => dispatch({ type: 'close' })} />
                    </div>
                )}
            </div>

            <EvidenceLegend />
        </div>
    );
}
