/**
 * Robotics Model Library: customisation. Evaluates a configuration (capacity against load,
 * reach, option rules) and stores saved designs in the browser. All ratings are Practice
 * simulation values.
 */

import type { CustomOption, RobotConfig, RobotModelDef, SavedDesign } from '../types';

export interface DesignIssue {
    level: 'error' | 'warning' | 'note';
    text: string;
}

export interface DesignEvaluation {
    capacityKg: number;
    loadKg: number;
    reachMm: number;
    utilisation: number;
    issues: DesignIssue[];
    ok: boolean;
}

/** Selected options, in group order. */
export function selectedOptions(model: RobotModelDef, cfg: RobotConfig): { group: string; option: CustomOption }[] {
    const out: { group: string; option: CustomOption }[] = [];
    for (const g of model.customGroups) {
        const v = cfg[g.id];
        const ids = Array.isArray(v) ? v : v ? [v] : [];
        for (const id of ids) {
            const o = g.options.find((x) => x.id === id);
            if (o) out.push({ group: g.id, option: o });
        }
    }
    return out;
}

export function evaluateDesign(model: RobotModelDef, cfg: RobotConfig): DesignEvaluation {
    const sel = selectedOptions(model, cfg);
    const driveGroup = model.customGroups.find((g) => g.kind === 'drive');
    const driveOpt = sel.find((s) => s.group === driveGroup?.id)?.option;
    // Drives set the capacity; modules with their own rating (a top module, a mast) cap it; negative values reduce it.
    let rated: number | undefined = driveOpt?.capacityKg;
    for (const { group, option } of sel) if (group !== driveGroup?.id && option.capacityKg && option.capacityKg > 0) rated = rated === undefined ? option.capacityKg : Math.min(rated, option.capacityKg);
    let capacityKg = rated ?? model.sim.payloadKg;
    let loadKg = 0;
    let reachMm = model.sim.reachMm;
    const issues: DesignIssue[] = [];
    for (const { group, option } of sel) {
        if (group !== driveGroup?.id && option.capacityKg && option.capacityKg < 0) capacityKg += option.capacityKg;
        if (option.loadKg) loadKg += option.loadKg;
        if (option.reachMm) reachMm += option.reachMm;
        if (option.note) issues.push({ level: 'note', text: option.note });
    }
    const ids = new Set(sel.map((s) => s.option.id));
    for (const { option } of sel) {
        for (const r of option.requires ?? []) if (!ids.has(r)) issues.push({ level: 'error', text: `${option.label} needs ${labelOf(model, r)}.` });
        for (const c of option.conflicts ?? []) if (ids.has(c)) issues.push({ level: 'error', text: `${option.label} cannot be combined with ${labelOf(model, c)}.` });
    }
    for (const g of model.customGroups) if (!g.multi && !cfg[g.id]) issues.push({ level: 'error', text: `Choose an option for ${g.label}.` });
    const utilisation = capacityKg > 0 ? loadKg / capacityKg : Infinity;
    if (loadKg > capacityKg) issues.push({ level: 'error', text: `Load ${fmt(loadKg)} kg exceeds the rated capacity ${fmt(capacityKg)} kg (Practice simulation). Choose stronger drives or a lighter tool or load.` });
    else if (utilisation > 0.85) issues.push({ level: 'warning', text: `Load uses ${Math.round(utilisation * 100)} % of the rated capacity: little margin for acceleration and tool offsets (Practice simulation).` });
    return { capacityKg, loadKg, reachMm, utilisation, issues, ok: !issues.some((i) => i.level === 'error') };
}

function labelOf(model: RobotModelDef, optionId: string): string {
    for (const g of model.customGroups) {
        const o = g.options.find((x) => x.id === optionId);
        if (o) return o.label;
    }
    return optionId;
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

/** Toggle or set an option in a configuration. */
export function chooseOption(model: RobotModelDef, cfg: RobotConfig, groupId: string, optionId: string): RobotConfig {
    const g = model.customGroups.find((x) => x.id === groupId);
    if (!g) return cfg;
    if (!g.multi) return { ...cfg, [groupId]: optionId };
    const cur = Array.isArray(cfg[groupId]) ? (cfg[groupId] as string[]) : [];
    return { ...cfg, [groupId]: cur.includes(optionId) ? cur.filter((x) => x !== optionId) : [...cur, optionId] };
}

/* ---------------- Saved designs ---------------- */

const KEY = 'robotics.robot-library.designs.v1';

function storage(): Storage | null {
    try {
        return typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
        return null;
    }
}

export function loadDesigns(robotId?: string): SavedDesign[] {
    const s = storage();
    if (!s) return [];
    try {
        const all = JSON.parse(s.getItem(KEY) ?? '[]') as SavedDesign[];
        return Array.isArray(all) ? all.filter((d) => !robotId || d.robotId === robotId) : [];
    } catch {
        return [];
    }
}

export function saveDesign(robotId: string, name: string, config: RobotConfig): SavedDesign {
    const d: SavedDesign = { id: `${robotId}-${Date.now().toString(36)}`, robotId, name: name.trim() || 'Untitled design', config, savedAt: new Date().toISOString() };
    const s = storage();
    if (s) {
        const all = loadDesigns();
        s.setItem(KEY, JSON.stringify([d, ...all].slice(0, 60)));
    }
    return d;
}

export function deleteDesign(id: string): void {
    const s = storage();
    if (!s) return;
    s.setItem(KEY, JSON.stringify(loadDesigns().filter((d) => d.id !== id)));
}
