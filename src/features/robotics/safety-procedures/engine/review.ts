/**
 * Task 12 Safety & Procedures Lab: the content approval system. Pure functions.
 *
 * Operational safety procedures (robot-cell entry, lockout/tagout) may be shown to learners
 * only after a qualified industrial safety expert has approved them. This file holds the
 * review states, who may move content between them, and the single visibility rule.
 *
 * The app has no sign-in, so nobody can approve anything from the browser. A review record
 * is data in the repository; it changes only through a reviewed code change that carries the
 * reviewer's name and qualification.
 */

export type ReviewStatus = 'draft' | 'pending-expert-review' | 'approved' | 'rejected' | 'revision-required';

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
    draft: 'Draft',
    'pending-expert-review': 'Pending Expert Review',
    approved: 'Approved',
    rejected: 'Rejected',
    'revision-required': 'Revision Required',
};

export type ReviewRole = 'author' | 'safety-reviewer';

export interface ReviewActor {
    name: string;
    role: ReviewRole;
    /** The reviewer's safety qualification. Required for a decision. */
    qualification?: string;
}

export interface ReviewHistoryEntry {
    at: string;
    by: string;
    role: ReviewRole;
    from: ReviewStatus;
    to: ReviewStatus;
    comment: string;
}

export interface ReviewRecord {
    contentId: string;
    title: string;
    /**
     * procedure: steps a person would follow at a machine. Always needs expert approval.
     * simulation-exercise: operating this lab's simulated devices. General education.
     */
    kind: 'procedure' | 'simulation-exercise';
    status: ReviewStatus;
    /** Who approved it. Only set while the status is approved. */
    approvedBy: { name: string; qualification: string } | null;
    approvedAt: string | null;
    history: ReviewHistoryEntry[];
    note: string;
}

export const requiresExpertReview = (record: ReviewRecord): boolean => record.kind === 'procedure';

/**
 * THE visibility rule. Procedures are visible only when approved by a named, qualified
 * reviewer. Everything else about a procedure (its steps, checkpoints and assessment) must
 * be obtained through this check.
 */
export function isVisibleToLearners(record: ReviewRecord): boolean {
    if (!requiresExpertReview(record)) return true;
    return record.status === 'approved' && record.approvedBy !== null && record.approvedBy.name.trim() !== '' && record.approvedBy.qualification.trim() !== '' && record.approvedAt !== null;
}

export type ReviewAction =
    | { type: 'submit'; actor: ReviewActor; at: string; hasContent: boolean; comment?: string }
    | { type: 'approve'; actor: ReviewActor; at: string; comment?: string }
    | { type: 'reject'; actor: ReviewActor; at: string; comment: string }
    | { type: 'request-revision'; actor: ReviewActor; at: string; comment: string }
    /** The author changes the content. Any earlier approval is void. */
    | { type: 'revise'; actor: ReviewActor; at: string; comment?: string };

export interface ReviewResult {
    record: ReviewRecord;
    /** null when the transition was made. */
    error: string | null;
}

const fail = (record: ReviewRecord, error: string): ReviewResult => ({ record, error });

function move(record: ReviewRecord, action: ReviewAction, to: ReviewStatus): ReviewRecord {
    const entry: ReviewHistoryEntry = { at: action.at, by: action.actor.name, role: action.actor.role, from: record.status, to, comment: action.comment?.trim() ?? '' };
    return { ...record, status: to, approvedBy: null, approvedAt: null, history: [...record.history, entry] };
}

export function reviewReducer(record: ReviewRecord, action: ReviewAction): ReviewResult {
    const actor = action.actor;
    if (!actor.name.trim()) return fail(record, 'A review action needs a named person.');
    switch (action.type) {
        case 'submit':
            if (actor.role !== 'author') return fail(record, 'Only the author submits content for review.');
            if (record.status !== 'draft') return fail(record, `Only a draft can be submitted. This content is ${REVIEW_STATUS_LABEL[record.status]}.`);
            if (!action.hasContent) return fail(record, 'There is no content to review.');
            return { record: move(record, action, 'pending-expert-review'), error: null };
        case 'approve':
        case 'reject':
        case 'request-revision': {
            if (actor.role !== 'safety-reviewer') return fail(record, 'Only the authorised safety reviewer can decide a review.');
            if (!actor.qualification?.trim()) return fail(record, 'The reviewer must state their safety qualification.');
            if (record.status !== 'pending-expert-review') return fail(record, `Only content that is Pending Expert Review can be decided. This content is ${REVIEW_STATUS_LABEL[record.status]}.`);
            if (action.type !== 'approve' && !action.comment.trim()) return fail(record, 'A rejection or a revision request needs a comment.');
            if (action.type === 'approve') return { record: { ...move(record, action, 'approved'), approvedBy: { name: actor.name.trim(), qualification: actor.qualification.trim() }, approvedAt: action.at }, error: null };
            return { record: move(record, action, action.type === 'reject' ? 'rejected' : 'revision-required'), error: null };
        }
        case 'revise':
            if (actor.role !== 'author') return fail(record, 'Only the author revises content.');
            if (record.status === 'draft') return fail(record, 'The content is already a draft.');
            if (record.status === 'pending-expert-review') return fail(record, 'The content is with the reviewer. Wait for the decision.');
            // From approved, rejected or revision-required: back to draft, approval removed.
            return { record: move(record, action, 'draft'), error: null };
    }
}

export function draftRecord(contentId: string, title: string, kind: ReviewRecord['kind'], note: string): ReviewRecord {
    return { contentId, title, kind, status: 'draft', approvedBy: null, approvedAt: null, history: [], note };
}

/** What a learner is told about content they cannot see. */
export function unavailableNotice(record: ReviewRecord): string {
    return `This content is not available. Review status: ${REVIEW_STATUS_LABEL[record.status]}. It will be shown only after a qualified industrial safety expert has reviewed and approved it.`;
}
