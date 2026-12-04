/**
 * UI foundation: the seven modes of the Timeline Plan, and which of them each module offers.
 * Pure data and functions (no React), shared by every module through ModuleShell.
 *
 * A mode is:
 *   available      : the module plans it and the module is built.
 *   planned        : the module plans it but the module is not built yet.
 *   not-applicable : the module does not use this mode.
 */

import { DASHBOARD_MODULES } from '../dashboard/registry';
import type { DashboardModuleDefinition } from '../dashboard/types';

export type ModeId = 'learn' | 'explore' | 'operate' | 'program' | 'commission' | 'fault-finding' | 'optimise';

export interface ModeDefinition {
    id: ModeId;
    label: string;
    description: string;
}

/** Research §7 mode set, in Timeline order. */
export const MODES: ModeDefinition[] = [
    { id: 'learn', label: 'Learn', description: 'Read and understand the concept.' },
    { id: 'explore', label: 'Explore', description: 'Look inside: components, structure and how things connect.' },
    { id: 'operate', label: 'Operate', description: 'Run the machine or system as an operator would.' },
    { id: 'program', label: 'Program', description: 'Write or change the program or control logic.' },
    { id: 'commission', label: 'Commission', description: 'Set up, check and prove the system before it runs.' },
    { id: 'fault-finding', label: 'Fault finding', description: 'Diagnose a fault from its symptoms and confirm the fix.' },
    { id: 'optimise', label: 'Optimise', description: 'Improve cycle time, quality or reliability.' },
];

const ALL: ModeId[] = MODES.map((m) => m.id);
const KNOWLEDGE: ModeId[] = ['learn', 'explore'];
const LEARN: ModeId[] = ['learn'];
/** Product Teardowns runs each product's simulation, so it adds operating, fault-finding and optimising. */
const TEARDOWN: ModeId[] = ['learn', 'explore', 'operate', 'fault-finding', 'optimise'];

/** Modes each module plans to offer. Laboratories and studios run the full set (sector.ts). */
function plannedModes(mod: DashboardModuleDefinition): ModeId[] {
    if (mod.id === 'dashboard') return ALL;
    if (mod.navGroup === 'Engineering Laboratories' || mod.navGroup === 'Engineering Studios') return ALL;
    if (mod.id === 'product-teardowns') return TEARDOWN;
    if (['industry-map', 'parts-explorer', 'reference-library', 'glossary'].includes(mod.id)) return KNOWLEDGE;
    return LEARN;
}

/**
 * Built laboratories and studios list the modes they really implement here. Their other
 * planned modes stay "planned" until they are built. Modules not listed offer every planned mode once built.
 */
const IMPLEMENTED_MODES: Record<string, ModeId[]> = {
    'system-simulation-lab': ['learn', 'explore', 'operate'],
    'control-logic-lab': ['learn', 'operate', 'program'],
    'machine-operation-lab': ['learn', 'operate'],
    'safety-procedures-lab': ['learn', 'explore', 'operate'],
    'test-measurement-lab': ['learn', 'operate', 'fault-finding'],
    'build-repair-bench': ['learn', 'operate'],
    'ai-vision-lab': ['learn', 'explore', 'operate'],
    'networks-protocols-lab': ['learn', 'explore', 'operate', 'fault-finding'],
    'monitoring-data-lab': ['learn', 'operate', 'fault-finding', 'optimise'],
};

export type ModeAvailability = 'available' | 'planned' | 'not-applicable';

export interface ModuleMode extends ModeDefinition {
    availability: ModeAvailability;
    note: string;
}

export function getModuleModes(moduleId: string, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): ModuleMode[] {
    const mod = registry.find((m) => m.id === moduleId);
    const planned = mod ? plannedModes(mod) : [];
    const built = mod?.implementation === 'built';
    return MODES.map((mode) => {
        const implemented = mod ? (IMPLEMENTED_MODES[mod.id] ?? planned) : [];
        const availability: ModeAvailability = !planned.includes(mode.id) ? 'not-applicable' : built && implemented.includes(mode.id) ? 'available' : 'planned';
        const note = availability === 'available' ? mode.description : availability === 'planned' ? `${mode.description} Planned: ${built ? 'not available in this module yet' : 'this module is not built yet'}.` : 'This module does not use this mode.';
        return { ...mode, availability, note };
    });
}

/** The mode a page opens in: the first available one, or Learn when none is available yet. */
export function getDefaultMode(moduleId: string, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): ModeId {
    return getModuleModes(moduleId, registry).find((m) => m.availability === 'available')?.id ?? 'learn';
}

/** Only an available mode can be selected; anything else keeps the current mode. */
export function selectMode(current: ModeId, requested: string, moduleId: string, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): ModeId {
    const target = getModuleModes(moduleId, registry).find((m) => m.id === requested);
    return target && target.availability === 'available' ? target.id : current;
}

/** Modules that plan to offer a mode (used by the Dashboard to filter its module grid). */
export function getModulesForMode(mode: ModeId, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): DashboardModuleDefinition[] {
    return registry.filter((m) => m.id !== 'dashboard' && plannedModes(m).includes(mode));
}

/* ---------------- Related modules ---------------- */

const RELATED: Record<string, string[]> = {
    dashboard: ['learning-paths', 'industry-map', 'glossary'],
    'industry-map': ['product-teardowns', 'parts-explorer', 'learning-paths'],
    'product-teardowns': ['parts-explorer', 'industry-map', 'build-repair-bench'],
    'parts-explorer': ['product-teardowns', 'glossary', 'reference-library'],
    'reference-library': ['glossary', 'safety-procedures-lab', 'learning-paths'],
    'learning-paths': ['glossary', 'exam-prep', 'my-progress'],
    glossary: ['learning-paths', 'parts-explorer', 'reference-library'],
    'exam-prep': ['learning-paths', 'glossary', 'my-progress'],
};

const MAX_RELATED = 3;

/** Related modules: a curated list for the knowledge modules, otherwise neighbours in the same sidebar group. */
export function getRelatedModules(moduleId: string, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): DashboardModuleDefinition[] {
    const mod = registry.find((m) => m.id === moduleId);
    if (!mod) return [];
    const ids = RELATED[moduleId] ?? [...registry.filter((m) => m.navGroup === mod.navGroup && m.id !== moduleId).map((m) => m.id), 'learning-paths'];
    return [...new Set(ids)]
        .map((id) => registry.find((m) => m.id === id))
        .filter((m): m is DashboardModuleDefinition => !!m && m.id !== moduleId && !!m.href)
        .slice(0, MAX_RELATED);
}

/** Breadcrumb trail of a module: Dashboard, its sidebar group, the module. */
export function getBreadcrumb(moduleId: string, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): { label: string; href: string | null }[] {
    const mod = registry.find((m) => m.id === moduleId);
    const home = registry.find((m) => m.id === 'dashboard');
    if (!mod) return [];
    if (mod.id === 'dashboard') return [{ label: mod.name, href: null }];
    return [
        { label: home?.name ?? 'Dashboard', href: home?.href ?? null },
        { label: mod.navGroup, href: null },
        { label: mod.name, href: null },
    ];
}
