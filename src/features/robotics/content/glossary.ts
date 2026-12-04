import type { GlossaryTerm } from '@/features/modules/glossary/types';
import { GLOSSARY_TERMS } from '../glossary/data/terms';

/**
 * Glossary content in the shared module format, derived from the Robotics glossary records
 * (src/features/robotics/glossary) so there is one set of terms. Exam Prep and any shared
 * glossary screen read this.
 */
export const GLOSSARY: GlossaryTerm[] = GLOSSARY_TERMS.map((t) => ({
    id: t.id,
    evidence: t.evidence === 'Verified' ? 'verified' : t.evidence === 'Inferred' ? 'inferred' : 'generic',
    sources: t.sources.map((s) => ({ title: s.documentName, note: `${s.section}, p. ${s.page}` })),
    term: t.term,
    meaning: t.shortDefinition,
    aliases: [...(t.abbreviation ? [t.abbreviation] : []), ...t.aliases],
    see: t.relatedTermIds,
}));
