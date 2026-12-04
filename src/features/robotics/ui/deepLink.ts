'use client';

import { useSyncExternalStore } from 'react';

/**
 * Reads one query parameter from the page address, for links that open a module on a given
 * record (for example /parts?part=servo-motor). The server render and the first client render
 * both see null, so the page hydrates cleanly and then shows the linked record.
 */

const subscribe = (onChange: () => void) => {
    window.addEventListener('popstate', onChange);
    return () => window.removeEventListener('popstate', onChange);
};

export function useQueryParam(name: string): string | null {
    return useSyncExternalStore(
        subscribe,
        () => new URLSearchParams(window.location.search).get(name),
        () => null,
    );
}
