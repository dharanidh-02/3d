import type { EngineNavGroup } from '@/platform/engine-shell/EngineFrame';
import { SECTOR } from '@/sector.config';
import type { SectorModule } from './types';

/** Left navigation, built from SECTOR.modules in order (consecutive items with the same group share a heading). */
export const SECTOR_NAV: EngineNavGroup[] = SECTOR.modules.reduce<EngineNavGroup[]>((groups, m) => {
    if (m.group === undefined) return groups;
    const last = groups[groups.length - 1];
    const item = { href: m.href, label: m.label, icon: m.icon };
    if (last && last.title === m.group && m.group !== '') last.items.push(item);
    else groups.push({ title: m.group, items: [item] });
    return groups;
}, []);

/** The page entry for a sector-relative path ("/labs/plc", "/labs/plc/x" -> PLC Lab). Longest match wins. */
export function findModule(path: string): SectorModule | undefined {
    return [...SECTOR.modules]
        .sort((a, b) => b.href.length - a.href.length)
        .find((m) => path === m.href || path.startsWith(m.href + '/'));
}

/** The path the left nav highlights: pages kept off the nav highlight nothing, except the glossary (a tab of Learning Paths). */
export function navPath(path: string): string {
    if (path === '/glossary' || path.startsWith('/glossary/')) return '/paths';
    return path;
}
