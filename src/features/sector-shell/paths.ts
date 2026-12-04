import { SECTOR } from '@/sector.config';

/**
 * Every sector page uses short, sector-relative hrefs ("/products", "/labs/plc").
 * This turns them into real URLs in one place, so the whole sector can move to a
 * different address by changing SECTOR.base only.
 */
export const SECTOR_BASE = SECTOR.base;

export function enginePath(href: string): string {
    if (!href.startsWith('/') || href.startsWith(SECTOR_BASE + '/') || href === SECTOR_BASE) return href;
    const i = href.search(/[?#]/);
    const [route, rest] = i < 0 ? [href, ''] : [href.slice(0, i), href.slice(i)];
    if (route === '/' || route === '/home') return SECTOR_BASE + rest;
    return SECTOR_BASE + href;
}
