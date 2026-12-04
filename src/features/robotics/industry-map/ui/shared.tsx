'use client';

import { useCallback, useSyncExternalStore, type ReactNode } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { EvidenceChip } from '../../ui/evidence';
import type { Crumb, MapNavAction } from '../engine/navigation';
import { PROGRESS_STORAGE_KEY, addExplored, parseExplored } from '../engine/progress';
import { moduleLink, type CrossLink } from '../queries/factory';

export function H2({ id, children }: { id: string; children: ReactNode }) {
    return (
        <h2 id={id} className="text-[20px] font-extrabold leading-tight">
            {children}
        </h2>
    );
}

export function Intro({ children }: { children: ReactNode }) {
    return <p className="text-muted text-[14px] max-w-[860px]">{children}</p>;
}

/** Where the learner is inside the Industry Map. Every crumb but the last goes back to that level. */
export function MapCrumbs({ crumbs, go }: { crumbs: Crumb[]; go: (action: MapNavAction) => void }) {
    return (
        <nav aria-label="Location in the Industry Map" className="min-w-0">
            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                {crumbs.map((c, i) => (
                    <li key={`${c.label}-${i}`} className="flex items-center gap-2 min-w-0">
                        {i > 0 && (
                            <span className="text-muted" aria-hidden>
                                /
                            </span>
                        )}
                        {c.action ? (
                            <button type="button" className="text-accent underline underline-offset-2 text-left" onClick={() => go(c.action!)}>
                                {c.label}
                            </button>
                        ) : (
                            <span className="font-semibold" aria-current="location">
                                {c.label}
                            </span>
                        )}
                    </li>
                ))}
            </ol>
        </nav>
    );
}

/** Links into Parts Explorer, Product Teardowns and the Glossary. */
export function CrossLinkList({ links, empty }: { links: CrossLink[]; empty: string }) {
    if (!links.length) return <p className="text-muted text-[14px]">{empty}</p>;
    return (
        <ul className="space-y-2">
            {links.map((l) => (
                <li key={`${l.kind}-${l.id}`} className="text-[14px]">
                    <Link href={l.href} className="text-accent underline font-semibold">
                        {l.label}
                    </Link>
                    {l.summary && <span className="text-muted"> — {l.summary}</span>}
                </li>
            ))}
        </ul>
    );
}

/** Related learning modules. A module that is not built is shown without a link. */
export function ModuleLinkList({ moduleIds }: { moduleIds: string[] }) {
    const modules = moduleIds.map(moduleLink).filter((m): m is NonNullable<typeof m> => !!m);
    if (!modules.length) return <p className="text-muted text-[14px]">No related module recorded.</p>;
    return (
        <div>
            <ul className="flex flex-wrap gap-2">
                {modules.map((m) =>
                    m.built && m.href ? (
                        <li key={m.id}>
                            <Link href={m.href} className="chip bg-accent-soft text-accent underline">
                                {m.name}
                            </Link>
                        </li>
                    ) : (
                        <li key={m.id}>
                            <span className="chip bg-sunk text-muted">{m.name} (coming soon)</span>
                        </li>
                    ),
                )}
            </ul>
            <p className="text-muted text-[12px] mt-2 flex flex-wrap items-center gap-2">
                <EvidenceChip label="Inferred" /> Platform mapping. The research does not name modules.
            </p>
        </div>
    );
}

/* ---------------- Explored items (this browser only) ---------------- */

const listeners = new Set<() => void>();
const EMPTY: string[] = [];
let cacheRaw: string | null = null;
let cacheValue: string[] = EMPTY;

function read(): string[] {
    let raw: string | null = null;
    try {
        raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    } catch {
        raw = null;
    }
    if (raw !== cacheRaw) {
        cacheRaw = raw;
        cacheValue = parseExplored(raw);
    }
    return cacheValue;
}

const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
};

/** The explored keys, plus functions to record one and to clear them. Storage failures are ignored. */
export function useExplored(): { explored: string[]; mark: (key: string) => void; reset: () => void } {
    const explored = useSyncExternalStore(subscribe, read, () => EMPTY);
    const write = useCallback((next: string[]) => {
        try {
            window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(next));
        } catch {
            /* private mode or full storage: progress is simply not kept */
        }
        listeners.forEach((fn) => fn());
    }, []);
    const mark = useCallback(
        (key: string) => {
            const current = read();
            const next = addExplored(current, key);
            if (next !== current) write(next);
        },
        [write],
    );
    const reset = useCallback(() => write([]), [write]);
    return { explored, mark, reset };
}
