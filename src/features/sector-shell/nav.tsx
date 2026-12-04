'use client';

import NextLink from 'next/link';
import { usePathname as useNextPathname, useRouter as useNextRouter } from 'next/navigation';
import { useMemo, type ComponentProps } from 'react';
import { SECTOR_BASE, enginePath } from './paths';

export { SECTOR_BASE, enginePath } from './paths';

/**
 * Use these instead of next/link and next/navigation inside a sector, always with
 * sector-relative hrefs: <Link href="/labs/plc">.
 */
export function Link({ href, ...props }: ComponentProps<typeof NextLink>) {
    return <NextLink href={typeof href === 'string' ? enginePath(href) : href} {...props} />;
}

export function useRouter() {
    const router = useNextRouter();
    return useMemo(
        () => ({
            ...router,
            push: (href: string, options?: Parameters<typeof router.push>[1]) => router.push(enginePath(href), options),
            replace: (href: string, options?: Parameters<typeof router.replace>[1]) => router.replace(enginePath(href), options),
            prefetch: (href: string) => router.prefetch(enginePath(href)),
        }),
        [router],
    );
}

/** The sector-relative path: the base itself reads as "/home". */
export function usePathname(): string {
    const path = useNextPathname() ?? '';
    if (!path.startsWith(SECTOR_BASE)) return path;
    return path.slice(SECTOR_BASE.length) || '/home';
}
