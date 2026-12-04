/**
 * Task 7 Glossary: search, filters and term detail. Pure functions.
 *
 * Links to other modules are derived from the existing records (components, teardown
 * products, references, learning units) and from the Dashboard registry, so a link exists
 * only when the target record exists and its module is built.
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../knowledge/relationships/graph';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../parts-explorer/relationships/engine';
import { getProductsByComponent } from '../product-teardowns/explorer/queries';
import { getReferenceById } from '../reference-library/queries/retrieval';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../learning-paths/tracks/data/tracks';
import { DASHBOARD_MODULES } from '../dashboard/registry';
import type { DashboardModuleDefinition } from '../dashboard/types';
import { GLOSSARY_CATEGORIES, GLOSSARY_TERMS } from './data/terms';
import type { GlossaryCategory, GlossaryCategoryId, GlossaryFilters, GlossaryModuleLink, GlossarySearchHit, GlossaryTermDetail, GlossaryTermRecord } from './types';

const byName = (a: GlossaryTermRecord, b: GlossaryTermRecord) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' });

/** All terms in alphabetical order. */
export function getAllGlossaryTerms(terms: GlossaryTermRecord[] = GLOSSARY_TERMS): GlossaryTermRecord[] {
    return [...terms].sort(byName);
}

export function getGlossaryTermById(id: string, terms: GlossaryTermRecord[] = GLOSSARY_TERMS): GlossaryTermRecord | undefined {
    return terms.find((t) => t.id === id);
}

export function getGlossaryCategories(terms: GlossaryTermRecord[] = GLOSSARY_TERMS): (GlossaryCategory & { count: number })[] {
    return GLOSSARY_CATEGORIES.map((c) => ({ ...c, count: terms.filter((t) => t.categoryId === c.id).length }));
}

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** The navigation letter of a term: 'A'..'Z'. */
export function letterOf(term: GlossaryTermRecord): string {
    const first = term.term.trim().charAt(0).toUpperCase();
    return ALPHABET.includes(first) ? first : '#';
}

/** Letters that have at least one term. */
export function getAvailableLetters(terms: GlossaryTermRecord[] = GLOSSARY_TERMS): string[] {
    const used = new Set(terms.map(letterOf));
    return ALPHABET.filter((l) => used.has(l));
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Ranked search over the term, abbreviation, other names, category and definition text.
 * Every word of the query must be found somewhere in the term. An empty query returns [].
 */
export function searchGlossary(query: string, terms: GlossaryTermRecord[] = GLOSSARY_TERMS): GlossarySearchHit[] {
    const q = norm(query);
    if (!q) return [];
    const words = q.split(' ');
    const hits: GlossarySearchHit[] = [];
    for (const term of terms) {
        const category = GLOSSARY_CATEGORIES.find((c) => c.id === term.categoryId)?.name ?? '';
        const fields: [GlossarySearchHit['matchedFields'][number], string, number][] = [
            ['term', norm(term.term), 10],
            ['abbreviation', norm(term.abbreviation ?? ''), 10],
            ['alias', norm(term.aliases.join(' | ')), 6],
            ['definition', norm(term.shortDefinition), 4],
            ['category', norm(category), 2],
            ['explanation', norm(term.explanation), 2],
            ['application', norm(term.application), 1],
        ];
        const all = fields.map((f) => f[1]).join(' ');
        if (!words.every((w) => all.includes(w))) continue;
        let score = 0;
        const matchedFields: GlossarySearchHit['matchedFields'] = [];
        for (const [name, text, weight] of fields) {
            if (!text || !words.some((w) => text.includes(w))) continue;
            matchedFields.push(name);
            score += weight * words.filter((w) => text.includes(w)).length;
            if (text === q) score += 20;
            else if (text.startsWith(q)) score += 5;
        }
        hits.push({ term, score, matchedFields });
    }
    return hits.sort((a, b) => b.score - a.score || byName(a.term, b.term));
}

export function hasActiveFilters(f: GlossaryFilters): boolean {
    return !!(f.query?.trim() || f.categoryId || f.letter);
}

/**
 * Search, category and letter combined (all must match). With a query the result is in
 * relevance order; without one it is alphabetical.
 */
export function filterGlossary(filters: GlossaryFilters, terms: GlossaryTermRecord[] = GLOSSARY_TERMS): GlossaryTermRecord[] {
    const base = filters.query?.trim() ? searchGlossary(filters.query, terms).map((h) => h.term) : getAllGlossaryTerms(terms);
    return base.filter((t) => (!filters.categoryId || t.categoryId === filters.categoryId) && (!filters.letter || letterOf(t) === filters.letter));
}

export function getTermsByCategory(categoryId: GlossaryCategoryId, terms: GlossaryTermRecord[] = GLOSSARY_TERMS): GlossaryTermRecord[] {
    return getAllGlossaryTerms(terms).filter((t) => t.categoryId === categoryId);
}

export function getTermsByComponent(componentId: string, terms: GlossaryTermRecord[] = GLOSSARY_TERMS): GlossaryTermRecord[] {
    return getAllGlossaryTerms(terms).filter((t) => t.componentIds.includes(componentId));
}

export function getRelatedTerms(id: string, terms: GlossaryTermRecord[] = GLOSSARY_TERMS): GlossaryTermRecord[] {
    const term = getGlossaryTermById(id, terms);
    if (!term) return [];
    return term.relatedTermIds.map((r) => getGlossaryTermById(r, terms)).filter((t): t is GlossaryTermRecord => !!t);
}

const MAX_UNITS = 6;

/** Learning units whose topics use one of the term's components or references. */
export function getLearningUnitsForTerm(term: GlossaryTermRecord): { id: string; title: string; pathTitle: string }[] {
    const ds = DEFAULT_LEARNING_TRACKS_DATASET;
    const unitIds = new Set(ds.topics.filter((t) => t.componentIds.some((c) => term.componentIds.includes(c)) || t.referenceIds.some((r) => term.referenceIds.includes(r))).map((t) => t.unitId));
    return ds.units
        .filter((u) => unitIds.has(u.id))
        .slice(0, MAX_UNITS)
        .map((u) => ({ id: u.id, title: u.title, pathTitle: ds.tracks.find((p) => p.id === u.pathId)?.title ?? u.pathId }));
}

export function getGlossaryTermDetail(id: string, terms: GlossaryTermRecord[] = GLOSSARY_TERMS, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): GlossaryTermDetail | null {
    const term = getGlossaryTermById(id, terms);
    const category = term && GLOSSARY_CATEGORIES.find((c) => c.id === term.categoryId);
    if (!term || !category) return null;

    const components = term.componentIds.map((c) => DEFAULT_PARTS_EXPLORER_DATASET.components.find((x) => x.id === c)).filter((c): c is NonNullable<typeof c> => !!c).map((c) => ({ id: c.id, name: c.name }));
    const machines = term.machineIds.map((m) => DEFAULT_KNOWLEDGE_DATASET.machines.find((x) => x.id === m)).filter((m): m is NonNullable<typeof m> => !!m).map((m) => ({ id: m.id, name: m.name }));
    const references = term.referenceIds.map((r) => getReferenceById(r)).filter((r): r is NonNullable<typeof r> => !!r).map((r) => ({ id: r.id, name: r.name }));
    const learningUnits = getLearningUnitsForTerm(term);
    const products = [...new Map(term.componentIds.flatMap((c) => getProductsByComponent(c)).map((p) => [p.id, p])).values()];

    const moduleLinks: GlossaryModuleLink[] = [];
    const link = (moduleId: string, reason: string) => {
        const m = registry.find((x) => x.id === moduleId);
        if (m && m.implementation === 'built' && m.href) moduleLinks.push({ moduleId, name: m.name, icon: m.icon, href: m.href, reason });
    };
    if (components.length) link('parts-explorer', `Component records: ${components.map((c) => c.name).join(', ')}.`);
    if (products.length) link('product-teardowns', `Found in the teardown of: ${products.map((p) => p.name).join(', ')}.`);
    if (machines.length) link('industry-map', `Machines: ${machines.map((m) => m.name).join('; ')}.`);
    if (learningUnits.length) link('learning-paths', `Taught in: ${learningUnits.map((u) => `${u.title} (${u.pathTitle})`).join('; ')}.`);
    if (references.length) link('reference-library', `References: ${references.map((r) => r.name).join(', ')}.`);

    return { term, category, relatedTerms: getRelatedTerms(id, terms), components, machines, references, learningUnits, moduleLinks };
}

/* ---------------- Screen state ---------------- */

export interface GlossaryViewState {
    query: string;
    categoryId: GlossaryCategoryId | null;
    letter: string | null;
    selectedId: string | null;
}

export type GlossaryViewAction =
    | { type: 'search'; query: string }
    | { type: 'clear-search' }
    | { type: 'category'; categoryId: GlossaryCategoryId | null }
    | { type: 'letter'; letter: string | null }
    | { type: 'clear-filters' }
    | { type: 'open'; id: string }
    | { type: 'close' };

export const INITIAL_GLOSSARY_VIEW: GlossaryViewState = { query: '', categoryId: null, letter: null, selectedId: null };

/** Selecting the active category or letter again clears it. Unknown terms and unused letters are ignored. */
export function glossaryViewReducer(state: GlossaryViewState, action: GlossaryViewAction, terms: GlossaryTermRecord[] = GLOSSARY_TERMS): GlossaryViewState {
    switch (action.type) {
        case 'search':
            return { ...state, query: action.query };
        case 'clear-search':
            return { ...state, query: '' };
        case 'category':
            return { ...state, categoryId: action.categoryId === state.categoryId ? null : action.categoryId };
        case 'letter':
            if (action.letter && !getAvailableLetters(terms).includes(action.letter)) return state;
            return { ...state, letter: action.letter === state.letter ? null : action.letter };
        case 'clear-filters':
            return { ...state, query: '', categoryId: null, letter: null };
        case 'open':
            return getGlossaryTermById(action.id, terms) ? { ...state, selectedId: action.id } : state;
        case 'close':
            return { ...state, selectedId: null };
    }
}
