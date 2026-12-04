/**
 * Fields every content item shares, in every module and every sector.
 * Honesty label (plan standard R3): Verified = from a cited public source;
 * Inferred = engineering reasoning, not from a source; Generic = invented teaching example.
 */
export type Evidence = 'verified' | 'inferred' | 'generic';

export type Source = { title: string; url?: string; note?: string };

export type ContentBase = {
    /** Stable id, lowercase-with-dashes, unique inside its file: 'servo-motor'. Never change once published. */
    id: string;
    evidence: Evidence;
    sources?: Source[];
};
