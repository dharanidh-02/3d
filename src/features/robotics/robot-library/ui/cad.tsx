'use client';

/**
 * Robotics Model Library: CAD workspace look. Dark (or light) engineering-software panels around the
 * 3D viewport, set through CSS variables so every panel follows the chosen theme.
 */

import type { CSSProperties, ReactNode } from 'react';

export const CAD_THEMES = {
    dark: { bg: 'rgb(30,31,34)', bar: 'rgb(43,45,49)', panel: 'rgb(37,39,43)', line: 'rgb(66,70,76)', fg: 'rgb(226,229,233)', muted: 'rgb(152,158,166)', hover: 'rgb(58,61,66)', view: 'rgb(48,51,56)', grid: ['rgb(86,90,96)', 'rgb(60,63,68)'] as [string, string] },
    light: { bg: 'rgb(226,230,235)', bar: 'rgb(250,251,252)', panel: 'rgb(255,255,255)', line: 'rgb(204,209,216)', fg: 'rgb(28,32,38)', muted: 'rgb(92,100,111)', hover: 'rgb(232,236,241)', view: 'rgb(214,219,225)', grid: ['rgb(170,176,184)', 'rgb(198,204,210)'] as [string, string] },
};
export type CadTheme = keyof typeof CAD_THEMES;

export const CAD_ACCENT = 'rgb(214,48,44)';
export const CAD_GOOD = 'rgb(52,168,83)';
export const CAD_WARN = 'rgb(230,160,30)';

export function cadVars(theme: CadTheme): CSSProperties {
    const T = CAD_THEMES[theme];
    return { '--cad-bg': T.bg, '--cad-bar': T.bar, '--cad-panel': T.panel, '--cad-line': T.line, '--cad-fg': T.fg, '--cad-muted': T.muted, '--cad-hover': T.hover } as CSSProperties;
}

export const panelStyle: CSSProperties = { background: 'var(--cad-panel)', color: 'var(--cad-fg)' };
export const lineBorder: CSSProperties = { border: '1px solid var(--cad-line)' };
export const muted: CSSProperties = { color: 'var(--cad-muted)' };

/** Toolbar button with an optional active state. */
export function ToolBtn({ label, active, onClick, title, disabled, children }: { label: string; active?: boolean; onClick: () => void; title?: string; disabled?: boolean; children?: ReactNode }) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={title ?? label}
            aria-pressed={active === undefined ? undefined : active}
            disabled={disabled}
            className="h-8 px-2.5 rounded-sm text-[12px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 disabled:opacity-40"
            style={active ? { background: CAD_ACCENT, color: 'white' } : { color: 'var(--cad-fg)' }}
        >
            {children}
            {label}
        </button>
    );
}

/** Segmented control. */
export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string; title?: string }[]; onChange: (v: T) => void }) {
    return (
        <div className="inline-flex rounded-sm overflow-hidden shrink-0" role="group" aria-label={label} style={lineBorder}>
            {options.map((o) => (
                <button key={o.id} type="button" title={o.title ?? o.label} aria-pressed={value === o.id} onClick={() => onChange(o.id)} className="px-2.5 h-8 text-[12px] font-semibold whitespace-nowrap" style={value === o.id ? { background: CAD_ACCENT, color: 'white' } : { color: 'var(--cad-fg)' }}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

/** Small bordered button used inside panels. */
export function PBtn({ children, onClick, disabled, primary, title, pressed }: { children: ReactNode; onClick: () => void; disabled?: boolean; primary?: boolean; title?: string; pressed?: boolean }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            title={title}
            aria-pressed={pressed}
            className="px-2.5 min-h-7 py-1 rounded-sm text-[12px] font-semibold disabled:opacity-40 text-left"
            style={primary || pressed ? { background: CAD_ACCENT, color: 'white', border: `1px solid ${CAD_ACCENT}` } : lineBorder}
        >
            {children}
        </button>
    );
}

export function SectionTitle({ children }: { children: ReactNode }) {
    return (
        <h3 className="text-[11px] font-bold uppercase tracking-[0.06em] mb-1.5" style={muted}>
            {children}
        </h3>
    );
}

export function Evidence({ e }: { e: 'Verified' | 'Inferred' | 'Generic' }) {
    const tone = e === 'Verified' ? CAD_GOOD : e === 'Inferred' ? CAD_WARN : 'var(--cad-muted)';
    return (
        <span className="inline-block text-[10px] font-bold uppercase tracking-[0.05em] px-1.5 rounded-sm align-middle" style={{ border: `1px solid ${tone}`, color: tone }} title={e === 'Verified' ? 'Stated in the sector research' : e === 'Inferred' ? 'Follows from the research' : 'General engineering knowledge'}>
            {e}
        </span>
    );
}

export function Message({ tone, children }: { tone: 'good' | 'bad' | 'info'; children: ReactNode }) {
    const c = tone === 'good' ? CAD_GOOD : tone === 'bad' ? CAD_ACCENT : 'var(--cad-muted)';
    return (
        <p role="status" className="text-[12.5px] rounded-sm px-2 py-1.5" style={{ borderLeft: `3px solid ${c}`, background: 'var(--cad-hover)' }}>
            {children}
        </p>
    );
}
