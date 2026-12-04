'use client';

import type { ModeId, ModuleMode } from './modes';

/**
 * UI foundation: the seven-mode bar (Learn, Explore, Operate, Program, Commission, Fault
 * finding, Optimise). One component for every module; ModuleShell renders it.
 * Modes a module does not offer yet are shown but cannot be selected.
 */
export function ModeBar({ modes, active, onSelect }: { modes: ModuleMode[]; active: ModeId; onSelect: (mode: ModeId) => void }) {
    const current = modes.find((m) => m.id === active);
    const anyAvailable = modes.some((m) => m.availability === 'available');
    return (
        <div className="card p-2 min-w-0">
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:thin]" role="group" aria-label="Mode">
                {modes.map((m) => {
                    const selected = m.id === active && m.availability === 'available';
                    return (
                        <button
                            key={m.id}
                            type="button"
                            aria-pressed={selected}
                            disabled={m.availability !== 'available'}
                            title={m.note}
                            aria-label={m.availability === 'planned' ? `${m.label} (planned, not available yet)` : m.availability === 'not-applicable' ? `${m.label} (not used by this module)` : m.label}
                            onClick={() => onSelect(m.id)}
                            className={`btn btn-sm shrink-0 ${selected ? 'btn-primary' : ''}`}
                        >
                            {m.label}
                        </button>
                    );
                })}
            </div>
            <p className="text-muted text-[13px] px-2 pt-2" role="status">
                {anyAvailable && current ? (
                    <>
                        <span className="font-semibold">{current.label} mode:</span> {current.description}
                    </>
                ) : (
                    'The modes become available when this module is built.'
                )}
            </p>
        </div>
    );
}
