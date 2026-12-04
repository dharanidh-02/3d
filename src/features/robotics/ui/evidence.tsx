import type { ReactNode } from 'react';
import type { SourceReference } from '../knowledge/schemas/types';
import type { EvidenceLabel, Evidenced } from '../industry-map/schemas/explorer';

/**
 * Evidence labels (STRUCTURE.md R3) shared by the Robotics modules:
 * Verified, Inferred, Generic, plus the "Practice simulation" label for invented numbers.
 */

const EVIDENCE_TONE: Record<EvidenceLabel, string> = {
    Verified: 'bg-good-soft text-good',
    Inferred: 'bg-warn-soft text-warn',
    Generic: 'bg-sunk text-muted',
};

/** What each label means. Shown as the chip tooltip and in the legend. */
export const EVIDENCE_MEANING: Record<EvidenceLabel, string> = {
    Verified: 'Stated in the research or team documents.',
    Inferred: 'Derived from documented information; not stated directly.',
    Generic: 'General engineering knowledge; not established by the project research.',
};

export const PRACTICE_SIMULATION_MEANING = 'An invented value for practice. It is not a real industrial measurement.';

export function EvidenceChip({ label }: { label: EvidenceLabel }) {
    return (
        <span className={`chip cursor-help ${EVIDENCE_TONE[label]}`} title={EVIDENCE_MEANING[label]} aria-label={`${label}: ${EVIDENCE_MEANING[label]}`}>
            {label}
        </span>
    );
}

export function PracticeSimulationChip() {
    return (
        <span className="chip cursor-help bg-stamp-soft text-stamp" title={PRACTICE_SIMULATION_MEANING} aria-label={`Practice simulation: ${PRACTICE_SIMULATION_MEANING}`}>
            Practice simulation
        </span>
    );
}

export function EvidenceLegend() {
    return (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-muted">Evidence:</span>
            <EvidenceChip label="Verified" />
            <span className="text-muted">stated in the research or team documents</span>
            <EvidenceChip label="Inferred" />
            <span className="text-muted">derived from documented information</span>
            <EvidenceChip label="Generic" />
            <span className="text-muted">not established by the project research</span>
        </div>
    );
}

export function sourceText(s: SourceReference): string {
    const doc = s.documentName.startsWith('Sector Research') ? 'Sector Research' : s.documentName.startsWith('Robot_Classification') ? 'Robot Classification reference' : s.documentName;
    return `${doc} ${s.section ?? ''}${s.page ? `, p. ${s.page}` : ''}`.trim();
}

export function Sources({ sources }: { sources: SourceReference[] }) {
    if (!sources.length) return null;
    return <p className="text-muted text-[12px] mt-1">Source: {[...new Set(sources.map(sourceText))].join('; ')}</p>;
}

/** A labelled value with its evidence chip and sources. */
export function Field({ label, e, emptyText = 'No matching research class.' }: { label: string; e: Evidenced<string | string[] | null>; emptyText?: string }) {
    const v = e.value;
    return (
        <div className="py-3 border-b border-line last:border-b-0">
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[14px]">{label}</span>
                <EvidenceChip label={e.evidence} />
            </div>
            {Array.isArray(v) ? (
                <ul className="mt-1 list-disc pl-5 text-[14px] space-y-0.5">
                    {v.map((x) => (
                        <li key={x}>{x}</li>
                    ))}
                </ul>
            ) : (
                <p className="mt-1 text-[14px]">{v ?? emptyText}</p>
            )}
            <Sources sources={e.sources} />
        </div>
    );
}

export function Chips({ items, tone = 'bg-sunk text-muted' }: { items: string[]; tone?: string }) {
    if (!items.length) return <p className="text-muted text-[14px]">None recorded.</p>;
    return (
        <div className="flex flex-wrap gap-2">
            {items.map((i) => (
                <span key={i} className={`chip ${tone}`}>
                    {i}
                </span>
            ))}
        </div>
    );
}

export function Block({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="mt-4">
            <h4 className="text-[13px] font-bold tracking-[0.06em] uppercase text-muted mb-2">{title}</h4>
            {children}
        </div>
    );
}

export function SelectButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
    return (
        <button type="button" aria-pressed={active} onClick={onClick} className={`card text-left p-3 w-full transition-none ${active ? 'border-accent bg-accent-soft' : 'card-hover'}`}>
            {children}
        </button>
    );
}
