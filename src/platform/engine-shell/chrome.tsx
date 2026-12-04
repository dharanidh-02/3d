'use client';

/**
 * Pieces of the frame: the sector mark, theme controls and the Exit button.
 * Shared by all sectors: do not edit.
 */
import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Moon, Sun } from 'lucide-react';
import { useDarkMode } from '@/platform/theme/useTheme';
import { Glyph } from '@/platform/ui/Glyph';
import { SECTOR } from '@/sector.config';

const noSubscribe = () => () => {};
/** True only after the first client render, so storage-backed UI never mismatches SSR. */
export function useMounted(): boolean {
    return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/** The sector mark: the sector's own icon (SECTOR.icon) on a tile. */
export function SectorMark({ size = 40 }: { size?: number }) {
    return <Glyph e={SECTOR.icon} size={size} tile />;
}

/** Top-left of the nav: sector mark + sector name. */
export function Logo({ height = 32 }: { height?: number }) {
    return (
        <span className="inline-flex items-center gap-2.5" aria-label={SECTOR.shortName}>
            <SectorMark size={height + 4} />
            <span className="leading-tight">
                <span className="block font-extrabold text-[18px] text-fg">{SECTOR.shortName}</span>
                <span className="block text-[11px] font-bold tracking-[0.08em] uppercase text-muted">Industry Skills</span>
            </span>
        </span>
    );
}

/** Light / dark switch. */
export function ThemeToggle() {
    const [dark, setDark] = useDarkMode();
    const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
    return (
        <button onClick={() => setDark(!dark)} aria-label={label} title={label} className="p-2 rounded-sm text-muted hover:bg-sunk hover:text-fg">
            {dark ? <Sun size={22} strokeWidth={2.2} aria-hidden /> : <Moon size={22} strokeWidth={2.2} aria-hidden />}
        </button>
    );
}

/** Light / Dark segmented choice for the account menu (same setting as ThemeToggle). */
export function ThemeChoice() {
    const [dark, setDark] = useDarkMode();
    const options = [
        { key: 'light', label: 'Light', Icon: Sun, on: !dark },
        { key: 'dark', label: 'Dark', Icon: Moon, on: dark },
    ];
    return (
        <div className="grid grid-cols-2 gap-1 rounded-sm bg-sunk p-1" role="radiogroup" aria-label="Theme">
            {options.map(({ key, label, Icon, on }) => (
                <button
                    key={key}
                    role="radio"
                    aria-checked={on}
                    onClick={() => !on && setDark(key === 'dark')}
                    className={`flex items-center justify-center gap-1.5 rounded-xs py-1.5 text-[14px] font-semibold transition-colors ${
                        on ? 'bg-surface text-accent shadow-sm' : 'text-muted hover:text-fg'
                    }`}
                >
                    <Icon size={15} strokeWidth={2.2} aria-hidden />
                    {label}
                </button>
            ))}
        </div>
    );
}

/** Leaves the sector. */
export function ExitButton({ label = 'Back' }: { label?: string }) {
    return (
        <Link href="/" className="btn btn-ghost btn-sm !normal-case !tracking-normal !text-[14px] shrink-0 max-w-[60vw]" aria-label={label} title={label}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
                <path d="M15 18l-6-6 6-6" />
            </svg>
            <span className="truncate hidden sm:inline">{label}</span>
        </Link>
    );
}
