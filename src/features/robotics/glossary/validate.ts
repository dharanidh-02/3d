/**
 * Task 7 Glossary: data validation.
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../knowledge/relationships/graph';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../parts-explorer/relationships/engine';
import { getReferenceById } from '../reference-library/queries/retrieval';
import { GLOSSARY_CATEGORIES, GLOSSARY_TERMS } from './data/terms';
import type { GlossaryTermRecord } from './types';

export interface GlossaryIssue {
    code: string;
    termId: string;
    message: string;
}

export interface GlossaryValidationReport {
    valid: boolean;
    totals: { terms: number; categories: number; verified: number; inferred: number; generic: number; withAbbreviation: number };
    errors: GlossaryIssue[];
}

/** Terms allowed to state a number with a unit, because the research states it as a fact. */
const SOURCED_NUMBER_TERMS = new Set(['manual-reduced-speed']);

export function validateGlossary(terms: GlossaryTermRecord[] = GLOSSARY_TERMS): GlossaryValidationReport {
    const errors: GlossaryIssue[] = [];
    const err = (code: string, termId: string, message: string) => errors.push({ code, termId, message });
    const ids = new Set(terms.map((t) => t?.id));
    const categories = new Set<string>(GLOSSARY_CATEGORIES.map((c) => c.id));
    const components = new Set(DEFAULT_PARTS_EXPLORER_DATASET.components.map((c) => c.id));
    const machines = new Set<string>(DEFAULT_KNOWLEDGE_DATASET.machines.map((m) => m.id));
    const seenIds = new Set<string>();
    const seenNames = new Map<string, string>();
    const seenDefinitions = new Map<string, string>();
    const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

    for (const t of terms) {
        const id = t?.id ?? '(missing id)';
        if (!t || !text(t.id) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id)) {
            err('INVALID_ID', id, 'A term needs a lowercase-with-dashes id.');
            continue;
        }
        if (seenIds.has(t.id)) err('DUPLICATE_ID', t.id, 'Duplicate term id.');
        seenIds.add(t.id);
        if (!text(t.term) || !text(t.shortDefinition) || !text(t.explanation) || !text(t.application)) {
            err('INCOMPLETE', t.id, 'Term, short definition, explanation and application are required.');
            continue;
        }
        const name = t.term.trim().toLowerCase();
        if (seenNames.has(name)) err('DUPLICATE_TERM', t.id, `Same term as "${seenNames.get(name)}".`);
        seenNames.set(name, t.id);
        const definition = t.shortDefinition.trim().toLowerCase();
        if (seenDefinitions.has(definition)) err('DUPLICATE_DEFINITION', t.id, `Same definition as "${seenDefinitions.get(definition)}".`);
        seenDefinitions.set(definition, t.id);
        if (t.abbreviation !== null && !text(t.abbreviation)) err('INVALID_ABBREVIATION', t.id, 'An abbreviation must be text or null.');
        if (!categories.has(t.categoryId)) err('UNKNOWN_CATEGORY', t.id, `Unknown category "${t.categoryId}".`);
        for (const r of t.relatedTermIds ?? []) {
            if (r === t.id) err('SELF_REFERENCE', t.id, 'A term cannot be related to itself.');
            else if (!ids.has(r)) err('MISSING_REFERENCE', t.id, `Related term "${r}" does not exist.`);
        }
        if (new Set(t.relatedTermIds).size !== t.relatedTermIds.length) err('DUPLICATE_RELATION', t.id, 'A related term is listed twice.');
        for (const c of t.componentIds ?? []) if (!components.has(c)) err('MISSING_REFERENCE', t.id, `Unknown component "${c}".`);
        for (const m of t.machineIds ?? []) if (!machines.has(m)) err('MISSING_REFERENCE', t.id, `Unknown machine "${m}".`);
        for (const r of t.referenceIds ?? []) if (!getReferenceById(r)) err('MISSING_REFERENCE', t.id, `Unknown reference "${r}".`);

        if (!['Verified', 'Inferred', 'Generic'].includes(t.evidence)) err('INVALID_EVIDENCE', t.id, 'Evidence must be Verified, Inferred or Generic.');
        if (t.evidence === 'Generic' && t.sources.length) err('EVIDENCE', t.id, 'A Generic term must not cite the research.');
        if (t.evidence !== 'Generic' && !t.sources.length) err('EVIDENCE', t.id, `A ${t.evidence} term needs a research citation.`);
        for (const s of t.sources) if (!s.documentName || !/^§\d/.test(s.section ?? '') || !s.page || s.page < 1 || !text(s.match)) err('INVALID_SOURCE', t.id, 'A citation needs a document, section, page and the matched text.');

        const prose = `${t.shortDefinition} ${t.explanation} ${t.application}`;
        if (/\d+(\.\d+)?\s?(mm\/s|m\/s|mm|kg|N·m|Nm|rpm|bar|kW|ms|Hz|°)(?![A-Za-z])/.test(prose) && !SOURCED_NUMBER_TERMS.has(t.id)) err('UNSOURCED_NUMBER', t.id, 'A numeric value needs a research source or the Practice simulation label.');
        if (/\p{Extended_Pictographic}/u.test(prose + t.term)) err('EMOJI', t.id, 'No emoji.');
    }

    for (const c of GLOSSARY_CATEGORIES) if (!terms.some((t) => t?.categoryId === c.id)) err('EMPTY_CATEGORY', c.id, `Category "${c.name}" has no terms.`);

    const count = (label: string) => terms.filter((t) => t?.evidence === label).length;
    return {
        valid: errors.length === 0,
        totals: { terms: terms.length, categories: GLOSSARY_CATEGORIES.length, verified: count('Verified'), inferred: count('Inferred'), generic: count('Generic'), withAbbreviation: terms.filter((t) => t?.abbreviation).length },
        errors,
    };
}
