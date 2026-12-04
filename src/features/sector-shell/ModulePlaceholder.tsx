import { notFound } from 'next/navigation';
import { Glyph } from '@/platform/ui/Glyph';
import { SECTOR } from '@/sector.config';
import { findModule } from './navigation';
import type { Layer, Phase } from './types';

export const LAYER_LABEL: Record<Layer, string> = {
    shared: 'Shared module',
    sector: `${SECTOR.shortName} lab`,
    platform: 'Platform page',
};

export const PHASE_LABEL: Record<Phase, string> = { 1: 'Phase 1 Launch', 2: 'Phase 2 Hands-on', 3: 'Phase 3 Industry grade' };

export function LayerChip({ layer }: { layer: Layer }) {
    const tone = layer === 'shared' ? 'bg-accent-soft text-accent' : layer === 'sector' ? 'bg-good-soft text-good' : 'bg-sunk text-muted';
    return <span className={`chip ${tone}`}>{LAYER_LABEL[layer]}</span>;
}

export function PhaseChip({ phase }: { phase: Phase }) {
    const tone = phase === 1 ? 'bg-stamp-soft text-stamp' : phase === 2 ? 'bg-warn-soft text-warn' : 'bg-sunk text-muted';
    return <span className={`chip ${tone}`}>{PHASE_LABEL[phase]}</span>;
}

/**
 * The page a module shows until it is built: its title, layer, phase, what it will
 * do and where its code and content go. Replace the route's page.tsx with the real
 * module when you start it.
 */
export function ModulePlaceholder({ href }: { href: string }) {
    const m = findModule(href);
    if (!m) notFound();
    return (
        <div>
            <div className="flex items-center gap-3">
                <Glyph e={m.icon} size={44} tile />
                <h1 className="text-[28px] font-extrabold leading-tight">{m.label}</h1>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
                <LayerChip layer={m.layer} />
                <PhaseChip phase={m.phase} />
            </div>
            <div className="card mt-6 p-6 space-y-4">
                <p className="text-[16px]">{m.summary}</p>
                <dl className="grid sm:grid-cols-[160px_1fr] gap-x-4 gap-y-2 text-[15px]">
                    <dt className="text-muted font-semibold">Code</dt>
                    <dd className="font-mono text-[14px] break-all">src/{m.code}</dd>
                    {m.content && (
                        <>
                            <dt className="text-muted font-semibold">Content</dt>
                            <dd className="font-mono text-[14px] break-all">src/{m.content}</dd>
                        </>
                    )}
                    {m.engines && m.engines.length > 0 && (
                        <>
                            <dt className="text-muted font-semibold">Shared engines</dt>
                            <dd className="font-mono text-[14px] break-all">{m.engines.map((e) => `src/features/engines/${e}`).join(', ')}</dd>
                        </>
                    )}
                </dl>
                <p className="text-muted text-[14px]">This page is a placeholder. The module is not built yet.</p>
            </div>
        </div>
    );
}
