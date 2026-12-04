/**
 * UI foundation: AI Tutor panel state and the demonstration responder. Pure (no React).
 *
 * There is NO AI service in this project (the team lead owns the AI tutor, STRUCTURE.md §3).
 * The panel talks to a TutorClient. Until a real client is supplied, DEMO_TUTOR_CLIENT answers
 * by looking the question up in the Glossary: real, sourced definitions, clearly labelled as a
 * demonstration and not as an AI answer. It never produces grades or scores.
 */

import type { SourceReference } from '../knowledge/schemas/types';
import type { EvidenceLabel } from '../industry-map/schemas/explorer';
import { searchGlossary } from '../glossary/queries';

export interface TutorContext {
    moduleId: string;
    moduleName: string;
    /** The item the learner has selected on the page, when the module reports one. */
    topic?: string | null;
}

export type TutorReplyKind = 'demo-glossary' | 'demo-no-match' | 'refusal';

export interface TutorReply {
    text: string;
    kind: TutorReplyKind;
    evidence?: EvidenceLabel;
    sources?: SourceReference[];
}

export interface TutorMessage {
    id: number;
    role: 'learner' | 'tutor';
    text: string;
    kind?: TutorReplyKind;
    evidence?: EvidenceLabel;
    sources?: SourceReference[];
}

export interface TutorClient {
    /** True for the built-in demonstration; the panel then shows the demonstration notice. */
    demonstration: boolean;
    ask(question: string, context: TutorContext): Promise<TutorReply>;
}

export const TUTOR_DEMO_NOTICE = 'Demonstration only. No AI service is connected: answers are Glossary look-ups, not AI responses.';
export const TUTOR_GRADING_REFUSAL = 'The tutor does not calculate grades, scores or exam results. Assessments are scored only by the assessment engine. I can explain the concept instead.';

/** Requests for a grade or score, which the tutor must never answer with a number. */
export function isGradingRequest(question: string): boolean {
    return /\b(grade|grading|score|marks?|percent(age)?|pass(ed)?|fail(ed)?|result)\b/i.test(question) && /\b(my|me|i|exam|test|quiz|assessment|check|answer)\b/i.test(question);
}

const STOP = /\b(what|whats|is|are|a|an|the|explain|define|meaning|of|does|do|mean|tell|me|about|how|works?|please|in|simple|words)\b/gi;

/** Deterministic demonstration reply: a Glossary look-up, or an honest "no match". */
export function demoTutorReply(question: string, context: TutorContext): TutorReply {
    if (isGradingRequest(question)) return { kind: 'refusal', text: TUTOR_GRADING_REFUSAL };
    const cleaned = question.replace(/[?!.,]/g, ' ').replace(STOP, ' ').replace(/\s+/g, ' ').trim();
    const hit = (cleaned ? searchGlossary(cleaned) : []).find((h) => h.matchedFields.some((f) => f === 'term' || f === 'abbreviation' || f === 'alias'));
    if (!hit) {
        return { kind: 'demo-no-match', text: `No Glossary entry matches that question. A connected AI tutor would answer it using the content of ${context.moduleName}; this demonstration can only look terms up.` };
    }
    const t = hit.term;
    return { kind: 'demo-glossary', text: `${t.term}${t.abbreviation ? ` (${t.abbreviation})` : ''}: ${t.shortDefinition} ${t.explanation} Example: ${t.application}`, evidence: t.evidence, sources: t.sources };
}

export const DEMO_TUTOR_CLIENT: TutorClient = {
    demonstration: true,
    ask: (question, context) => Promise.resolve(demoTutorReply(question, context)),
};

const SUGGESTIONS: Record<string, string[]> = {
    'industry-map': ['What is a robot cell?', 'What is an AMR?', 'What is a factory acceptance test?', 'What is a strain-wave gear?'],
    'product-teardowns': ['What is a servo motor?', 'What is a reducer?', 'What is an encoder?', 'What is a safety laser scanner?', 'What is an AMR?'],
    'parts-explorer': ['What is a holding brake?', 'What is a light curtain?', 'What is a force/torque sensor?'],
    'reference-library': ['What is ISO 10218?', 'What is IEC 61131-3?', 'What is a Performance Level?'],
    'learning-paths': ['What is inverse kinematics?', 'What is a scan cycle?', 'What is sim-to-real transfer?'],
    glossary: ['What is a PLC?', 'What is SLAM?', 'What is a digital twin?'],
    'control-logic-lab': ['What is a PLC?', 'What is ladder logic?', 'What is a scan cycle?'],
    'ai-vision-lab': ['What is machine vision?', 'What is physical AI?', 'What is sim-to-real transfer?'],
    'build-repair-bench': ['What is an end effector?', 'What is a servo motor?', 'What is a holding brake?'],
    'networks-protocols-lab': ['What is PROFINET?', 'What is OPC UA?', 'What is IEC 62443?'],
    'monitoring-data-lab': ['What is OEE?', 'What is SCADA?', 'What is an HMI?'],
    'test-measurement-lab': ['What is input/output?', 'What is a PLC?', 'What is an encoder?'],
    'safety-procedures-lab': ['What is a safety laser scanner?', 'What is a light curtain?', 'What is an emergency stop?'],
    'machine-operation-lab': ['What is an enabling switch?', 'What is an emergency stop?', 'What is an interlock?'],
    'system-simulation-lab': ['What is forward kinematics?', 'What is a singularity?', 'What is PID control?'],
};
const DEFAULT_SUGGESTIONS = ['What is an industrial robot?', 'What is a PLC?', 'What is risk assessment?'];

export function getSuggestedQuestions(context: TutorContext): string[] {
    const base = SUGGESTIONS[context.moduleId] ?? DEFAULT_SUGGESTIONS;
    return context.topic?.trim() ? [`What is ${context.topic.trim()}?`, ...base.slice(0, 2)] : base;
}

/* ---------------- Panel state ---------------- */

export interface TutorState {
    open: boolean;
    status: 'idle' | 'loading' | 'error';
    messages: TutorMessage[];
    error: string | null;
    /** The question to resend when the learner retries after an error. */
    pendingQuestion: string | null;
}

export type TutorAction =
    | { type: 'toggle' }
    | { type: 'open' }
    | { type: 'close' }
    | { type: 'ask'; question: string }
    | { type: 'reply'; reply: TutorReply }
    | { type: 'fail'; message: string }
    | { type: 'clear' };

export const INITIAL_TUTOR_STATE: TutorState = { open: false, status: 'idle', messages: [], error: null, pendingQuestion: null };

export function tutorReducer(state: TutorState, action: TutorAction): TutorState {
    switch (action.type) {
        case 'toggle':
            return { ...state, open: !state.open };
        case 'open':
            return { ...state, open: true };
        case 'close':
            return { ...state, open: false };
        case 'ask': {
            const question = action.question.trim();
            if (!question || state.status === 'loading') return state;
            // A retry resends the same question without adding it to the conversation twice.
            const retry = state.status === 'error' && state.pendingQuestion === question;
            const messages = retry ? state.messages : [...state.messages, { id: state.messages.length + 1, role: 'learner' as const, text: question }];
            return { ...state, status: 'loading', error: null, pendingQuestion: question, messages };
        }
        case 'reply':
            if (state.status !== 'loading') return state;
            return { ...state, status: 'idle', pendingQuestion: null, messages: [...state.messages, { id: state.messages.length + 1, role: 'tutor', text: action.reply.text, kind: action.reply.kind, evidence: action.reply.evidence, sources: action.reply.sources }] };
        case 'fail':
            if (state.status !== 'loading') return state;
            return { ...state, status: 'error', error: action.message };
        case 'clear':
            return { ...INITIAL_TUTOR_STATE, open: state.open };
    }
}
