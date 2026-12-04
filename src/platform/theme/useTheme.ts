'use client';

/**
 * Light / dark theme: kept in localStorage and applied as the `.dark` class on <html>.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'sector:theme';
const listeners = new Set<() => void>();

function read(): boolean {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
}

function subscribe(cb: () => void) {
    listeners.add(cb);
    return () => listeners.delete(cb);
}

export function setDark(dark: boolean) {
    document.documentElement.classList.toggle('dark', dark);
    try {
        window.localStorage.setItem(KEY, dark ? 'dark' : 'light');
    } catch {
        // Storage blocked: the choice lasts for this page only.
    }
    listeners.forEach((l) => l());
}

export function useDarkMode(): [boolean, (dark: boolean) => void] {
    const dark = useSyncExternalStore(subscribe, read, () => false);
    return [dark, setDark];
}

/** Inline script for <head>: applies the saved theme before paint (no flash). */
export const THEME_BOOT_SCRIPT = `try{if(localStorage.getItem('${KEY}')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;
