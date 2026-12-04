'use client';

import { useState, type Dispatch } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { EvidenceChip, Sources } from './evidence';
import { ErrorState, LoadingState } from './states';
import { TUTOR_DEMO_NOTICE, getSuggestedQuestions, type TutorAction, type TutorClient, type TutorContext, type TutorState } from './tutor';

/**
 * UI foundation: the AI Tutor panel. Interface only.
 *
 * It sends questions to a TutorClient. No AI service exists in this project, so the default
 * client is a labelled demonstration (Glossary look-ups). The panel shows the demonstration
 * notice for as long as that client is in use.
 */
export function AITutorPanel({ state, dispatch, context, client }: { state: TutorState; dispatch: Dispatch<TutorAction>; context: TutorContext; client: TutorClient }) {
    const [draft, setDraft] = useState('');
    const suggestions = getSuggestedQuestions(context);
    const busy = state.status === 'loading';

    const ask = (question: string) => {
        const q = question.trim();
        if (!q || busy) return;
        dispatch({ type: 'ask', question: q });
        setDraft('');
        client.ask(q, context).then(
            (reply) => dispatch({ type: 'reply', reply }),
            (e: unknown) => dispatch({ type: 'fail', message: e instanceof Error ? e.message : 'The tutor could not answer.' })
        );
    };

    return (
        <aside className="card p-4 space-y-3 min-w-0" aria-label="AI Tutor">
            <div className="flex items-center gap-2">
                <Glyph e="robo-ai" size={28} tile />
                <h2 className="font-bold text-[16px] flex-1 min-w-0">AI Tutor</h2>
                {state.messages.length > 0 && (
                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'clear' })} disabled={busy}>
                        Clear
                    </button>
                )}
                <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'close' })} aria-label="Close the AI Tutor panel">
                    Close
                </button>
            </div>

            {client.demonstration && (
                <p className="text-[13px] rounded-md bg-warn-soft text-warn px-3 py-2" role="note">
                    {TUTOR_DEMO_NOTICE}
                </p>
            )}

            <div className="text-[13px]">
                <span className="text-muted">Context: </span>
                <span className="font-semibold">{context.moduleName}</span>
                {context.topic && (
                    <>
                        <span className="text-muted"> · selected: </span>
                        <span className="font-semibold">{context.topic}</span>
                    </>
                )}
            </div>

            <div className="space-y-2 max-h-[420px] overflow-y-auto" aria-live="polite">
                {state.messages.length === 0 && state.status === 'idle' && <p className="text-muted text-[14px]">No questions yet. Ask about a term or concept on this page, or pick a suggestion below.</p>}
                {state.messages.map((m) => (
                    <div key={m.id} className={`rounded-md px-3 py-2 text-[14px] ${m.role === 'learner' ? 'bg-accent-soft' : 'bg-sunk'}`}>
                        <div className="text-muted text-[12px] font-semibold mb-1">{m.role === 'learner' ? 'You' : m.kind === 'refusal' ? 'Tutor' : client.demonstration ? 'Tutor (demonstration)' : 'Tutor'}</div>
                        <p>{m.text}</p>
                        {m.evidence && (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <EvidenceChip label={m.evidence} />
                                <span className="text-muted text-[12px]">From the Glossary</span>
                            </div>
                        )}
                        {m.sources && <Sources sources={m.sources} />}
                    </div>
                ))}
                {busy && <LoadingState label="The tutor is preparing an answer" />}
                {state.status === 'error' && <ErrorState title="The tutor could not answer." message={state.error ?? undefined} onRetry={state.pendingQuestion ? () => ask(state.pendingQuestion!) : undefined} />}
            </div>

            <div>
                <div className="text-muted text-[12px] font-semibold mb-1">Suggested questions</div>
                <div className="flex flex-wrap gap-2">
                    {suggestions.map((s) => (
                        <button key={s} type="button" className="btn btn-sm text-left" onClick={() => ask(s)} disabled={busy}>
                            {s}
                        </button>
                    ))}
                </div>
            </div>

            <form
                className="flex gap-2"
                onSubmit={(e) => {
                    e.preventDefault();
                    ask(draft);
                }}
            >
                <label htmlFor="tutor-question" className="sr-only">
                    Ask the tutor
                </label>
                <input id="tutor-question" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask about a term or concept" autoComplete="off" className="flex-1 min-w-0 rounded-md border border-line bg-surface px-3 py-2 text-[14px]" />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !draft.trim()}>
                    Ask
                </button>
            </form>
            <p className="text-muted text-[12px]">The tutor explains concepts. It never calculates grades or exam results.</p>
        </aside>
    );
}
