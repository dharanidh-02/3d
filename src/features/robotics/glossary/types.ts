/**
 * Task 7 Glossary: types. Pure data, no React.
 *
 * Evidence on a term describes its SHORT DEFINITION:
 *   Verified : the cited research passage states it.
 *   Inferred : the research uses the term at the cited place but does not define it; the
 *              definition is standard engineering wording.
 *   Generic  : the term is not in the project research; general engineering knowledge.
 * The detailed explanation and the example are teaching text written for this glossary.
 */

import type { MachineId, SourceReference } from '../knowledge/schemas/types';
import type { EvidenceLabel } from '../industry-map/schemas/explorer';

export type GlossaryCategoryId =
    | 'fundamentals'
    | 'components'
    | 'kinematics'
    | 'automation'
    | 'plc-control'
    | 'sensors'
    | 'safety'
    | 'vision'
    | 'physical-ai'
    | 'mobile-robots'
    | 'networks'
    | 'digital-twin';

export interface GlossaryCategory {
    id: GlossaryCategoryId;
    name: string;
    description: string;
}

/** A research citation plus the text pattern that must appear on the cited page (checked by a test). */
export interface GlossarySource extends SourceReference {
    match: string;
}

export interface GlossaryTermRecord {
    id: string;
    term: string;
    abbreviation: string | null;
    /** Other names and spellings a learner may search for. */
    aliases: string[];
    categoryId: GlossaryCategoryId;
    shortDefinition: string;
    explanation: string;
    /** A practical industrial use or example. */
    application: string;
    relatedTermIds: string[];
    /** Parts Explorer component ids. */
    componentIds: string[];
    machineIds: MachineId[];
    /** Reference Library ids (standards, tools, software). */
    referenceIds: string[];
    evidence: EvidenceLabel;
    sources: GlossarySource[];
}

export interface GlossaryFilters {
    query?: string;
    categoryId?: GlossaryCategoryId | null;
    /** 'A'..'Z', or '#' for terms that start with a digit. */
    letter?: string | null;
}

export interface GlossarySearchHit {
    term: GlossaryTermRecord;
    score: number;
    matchedFields: ('term' | 'abbreviation' | 'alias' | 'definition' | 'explanation' | 'application' | 'category')[];
}

export interface GlossaryModuleLink {
    moduleId: string;
    name: string;
    icon: string;
    /** Existing built route. */
    href: string;
    reason: string;
}

export interface GlossaryTermDetail {
    term: GlossaryTermRecord;
    category: GlossaryCategory;
    relatedTerms: GlossaryTermRecord[];
    components: { id: string; name: string }[];
    machines: { id: string; name: string }[];
    references: { id: string; name: string }[];
    learningUnits: { id: string; title: string; pathTitle: string }[];
    moduleLinks: GlossaryModuleLink[];
}
