import type { CadAssemblyNode, CadPartNote } from '../../module/cadAssembly';
import type { SceneModel, ScenePart } from '../../module/scene';

export function buildGroupedAssembly(
    rootId: string,
    rootLabel: string,
    model: SceneModel,
    classify: (part: ScenePart) => { groupId: string; groupLabel: string },
    excludePartIds: string[] = []
): CadAssemblyNode {
    const excluded = new Set(excludePartIds);
    const groups = new Map<string, { label: string; children: CadAssemblyNode[] }>();

    for (const part of model.parts) {
        if (!part.shape || part.nodeId === null || excluded.has(part.id)) continue;
        const { groupId, groupLabel } = classify(part);
        let g = groups.get(groupId);
        if (!g) {
            g = { label: groupLabel, children: [] };
            groups.set(groupId, g);
        }
        g.children.push({
            id: `cad-part-${part.id}`,
            label: part.label,
            partIds: [part.id],
        });
    }

    return {
        id: rootId,
        label: rootLabel,
        children: [...groups.entries()].map(([id, g]) => ({
            id,
            label: g.label,
            children: g.children,
        })),
    };
}

export function buildNotesFromModel(
    model: SceneModel,
    overrides: Record<string, CadPartNote> = {}
): Record<string, CadPartNote> {
    const notes: Record<string, CadPartNote> = {};
    for (const part of model.parts) {
        if (!part.shape || part.nodeId === null) continue;
        if (overrides[part.id]) {
            notes[part.id] = overrides[part.id];
            continue;
        }
        notes[part.id] = {
            category: part.behaviour.charAt(0).toUpperCase() + part.behaviour.slice(1),
            purpose: part.role,
            material: part.material ? `Platform educational finish (${part.material}).` : 'Platform educational geometry.',
            materialEvidence: 'Generic',
        };
    }
    return notes;
}
