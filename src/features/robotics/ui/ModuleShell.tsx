'use client';

import { createContext, useContext, useMemo, useReducer, useState, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { DASHBOARD_MODULES } from '../dashboard/registry';
import { SECTOR } from '@/sector.config';
import { AITutorPanel } from './AITutorPanel';
import { ModeBar } from './ModeBar';
import { EmptyState } from './states';
import { getBreadcrumb, getDefaultMode, getModuleModes, getRelatedModules, selectMode, type ModeId } from './modes';
import { DEMO_TUTOR_CLIENT, INITIAL_TUTOR_STATE, tutorReducer, type TutorClient } from './tutor';

/**
 * UI foundation: the page template every Robotics module sits in.
 *
 *   breadcrumb · search entry · AI Tutor toggle
 *   module header (name, description, status)       [header="full"]
 *   seven-mode bar
 *   module content            | AI Tutor panel (when open)
 *   related modules
 *
 * The sidebar and top bar come from the shared frame (platform/engine-shell); this
 * template is the part inside the page. Modules read the active mode and report the item
 * the learner selected through useModuleShell().
 */

interface ModuleShellContext {
    mode: ModeId;
    /** Tells the AI Tutor what the learner has selected on the page. */
    setTopic: (topic: string | null) => void;
    /** Makes the AI Tutor unavailable, with the reason shown (for example during a mock test). null unlocks it. */
    setTutorLock: (reason: string | null) => void;
    /** Switches the mode bar to another available mode (unavailable modes are ignored). */
    selectMode: (mode: string) => void;
}

const Ctx = createContext<ModuleShellContext>({ mode: 'learn', setTopic: () => {}, setTutorLock: () => {}, selectMode: () => {} });

export function useModuleShell(): ModuleShellContext {
    return useContext(Ctx);
}

const STATUS: Record<string, { label: string; tone: string }> = {
    built: { label: 'Available', tone: 'bg-good-soft text-good' },
    placeholder: { label: 'Coming soon', tone: 'bg-sunk text-muted' },
    'no-route': { label: 'Coming soon', tone: 'bg-sunk text-muted' },
};

/** Sector-wide search is a platform page that is not built yet; this is only the entry point. */
const SEARCH = SECTOR.modules.find((m) => m.href === '/search') ?? null;

export function Breadcrumb({ moduleId }: { moduleId: string }) {
    const trail = getBreadcrumb(moduleId);
    return (
        <nav aria-label="Breadcrumb" className="min-w-0">
            <ol className="flex flex-wrap items-center gap-x-2 text-[14px]">
                {trail.map((c, i) => (
                    <li key={`${c.label}-${i}`} className="flex items-center gap-2 min-w-0">
                        {i > 0 && (
                            <span className="text-muted" aria-hidden>
                                /
                            </span>
                        )}
                        {c.href ? (
                            <Link href={c.href} className="text-muted hover:text-fg underline-offset-2 hover:underline">
                                {c.label}
                            </Link>
                        ) : (
                            <span className={i === trail.length - 1 ? 'font-semibold' : 'text-muted'} aria-current={i === trail.length - 1 ? 'page' : undefined}>
                                {c.label}
                            </span>
                        )}
                    </li>
                ))}
            </ol>
        </nav>
    );
}

export function ModuleShell({
    moduleId,
    header = 'compact',
    tutorClient = DEMO_TUTOR_CLIENT,
    modeBar = true,
    related: showRelated = true,
    children,
}: {
    moduleId: string;
    /** full: name, description and status. compact: the module draws its own title. */
    header?: 'full' | 'compact';
    tutorClient?: TutorClient;
    /** False hides the seven-mode bar, for a module that draws its own mode controls. */
    modeBar?: boolean;
    /** False hides the related modules, for a module whose workspace fills the window. */
    related?: boolean;
    children: ReactNode;
}) {
    const mod = DASHBOARD_MODULES.find((m) => m.id === moduleId);
    const modes = useMemo(() => getModuleModes(moduleId), [moduleId]);
    const [mode, setMode] = useState<ModeId>(() => getDefaultMode(moduleId));
    const [topic, setTopic] = useState<string | null>(null);
    const [tutor, dispatch] = useReducer(tutorReducer, INITIAL_TUTOR_STATE);
    const [tutorLock, setTutorLock] = useState<string | null>(null);
    const ctx = useMemo(() => ({ mode, setTopic, setTutorLock, selectMode: (m: string) => setMode((current) => selectMode(current, m, moduleId)) }), [mode, moduleId]);
    const tutorOpen = tutor.open && !tutorLock;
    const related = useMemo(() => getRelatedModules(moduleId), [moduleId]);

    if (!mod) return <EmptyState title="Unknown mod">This page is not one of the registered modules.</EmptyState>;
    const status = STATUS[mod.implementation];

    return (
        <Ctx.Provider value={ctx}>
            <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex-1 min-w-0">
                        <Breadcrumb moduleId={moduleId} />
                    </div>
                    {SEARCH && (
                        <Link href={SEARCH.href} className="btn btn-sm" title="Sector-wide search. This page is not built yet.">
                            <Glyph e={SEARCH.icon} size={16} /> Search
                        </Link>
                    )}
                    <button type="button" className={`btn btn-sm ${tutorOpen ? 'btn-primary' : ''}`} aria-expanded={tutorOpen} disabled={!!tutorLock} title={tutorLock ?? undefined} onClick={() => dispatch({ type: 'toggle' })}>
                        <Glyph e="robo-ai" size={16} /> AI Tutor
                    </button>
                </div>

                {header === 'full' && (
                    <header className="flex flex-wrap items-start gap-3">
                        <Glyph e={mod.icon} size={44} tile />
                        <div className="min-w-0 flex-1">
                            <div className="text-muted text-[12px] font-semibold">
                                Module {mod.number} · {mod.navGroup}
                            </div>
                            <h1 className="text-[28px] font-extrabold leading-tight">{mod.name}</h1>
                            <p className="text-[15px] mt-1 max-w-3xl">{mod.description}</p>
                        </div>
                        <span className={`chip shrink-0 ${status.tone}`}>{status.label}</span>
                    </header>
                )}

                {modeBar && <ModeBar modes={modes} active={mode} onSelect={(m) => setMode((current) => selectMode(current, m, moduleId))} />}

                {tutorLock && (
                    <p className="text-muted text-[13px]" role="status">
                        AI Tutor unavailable: {tutorLock}
                    </p>
                )}

                <div className={tutorOpen ? 'grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px] items-start' : ''}>
                    <div className="min-w-0">{children}</div>
                    {tutorOpen && (
                        <div className="xl:sticky xl:top-20 min-w-0">
                            <AITutorPanel state={tutor} dispatch={dispatch} context={{ moduleId, moduleName: mod.name, topic }} client={tutorClient} />
                        </div>
                    )}
                </div>

                {showRelated && related.length > 0 && (
                    <section aria-label="Related modules" className="pt-2">
                        <h2 className="text-[13px] font-bold tracking-[0.08em] uppercase text-muted mb-3">Related modules</h2>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            {related.map((m) => (
                                <Link key={m.id} href={m.href!} className="card card-hover p-4 flex items-start gap-3">
                                    <Glyph e={m.icon} size={32} tile />
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-bold text-[15px] leading-tight">{m.name}</span>
                                        <span className="block text-muted text-[13px]">{m.description}</span>
                                    </span>
                                    <span className={`chip shrink-0 ${STATUS[m.implementation].tone}`}>{STATUS[m.implementation].label}</span>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}
            </div>
        </Ctx.Provider>
    );
}

/**
 * The template in its not-built state: what the module will be, with the mode bar showing
 * the planned modes. Replace the route's page with the real module inside ModuleShell.
 */
export function RoboticsModulePlaceholder({ moduleId }: { moduleId: string }) {
    const mod = DASHBOARD_MODULES.find((m) => m.id === moduleId);
    const nav = mod?.href ? SECTOR.modules.find((m) => m.href === mod.href) : undefined;
    return (
        <ModuleShell moduleId={moduleId} header="full">
            <EmptyState title="This module is not built yet.">
                {nav && <p>{nav.summary}</p>}
                <p className="mt-2">Nothing here records progress, and no result from this page counts toward completion.</p>
            </EmptyState>
        </ModuleShell>
    );
}
