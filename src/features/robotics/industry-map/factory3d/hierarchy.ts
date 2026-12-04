/**
 * Industry Map 3D factory: hierarchy queries over FACTORY_NODES and the scene parts.
 *
 * Pure functions, built once. The hierarchy tree, the 3D view and the toolbar all use these, so
 * a node selected in one is the same node in the others.
 */

import type { Vec3 } from '../../product-teardowns/module/scene';
import { worldPoint } from './compose';
import { FACTORY_NODES, FACTORY_SCENE, LINKED_NODES } from './scene';
import type { FactoryNode } from './nodes';

export const NODE_BY_ID = new Map(FACTORY_NODES.map((n) => [n.id, n]));

const CHILDREN = (() => {
    const m = new Map<string, FactoryNode[]>();
    for (const n of FACTORY_NODES) {
        const k = n.parentId ?? '';
        if (!m.has(k)) m.set(k, []);
        m.get(k)!.push(n);
    }
    return m;
})();

export const ROOT_ID = FACTORY_NODES.find((n) => n.kind === 'factory')!.id;

export function childrenOf(id: string): FactoryNode[] {
    return CHILDREN.get(id) ?? [];
}

/** The node and every node below it. */
export function subtreeIds(id: string): string[] {
    const out: string[] = [];
    const walk = (x: string) => {
        out.push(x);
        for (const c of childrenOf(x)) walk(c.id);
    };
    walk(id);
    return out;
}

/** Ancestors from the factory down to the node's parent. */
export function ancestorsOf(id: string): FactoryNode[] {
    const out: FactoryNode[] = [];
    let cur = NODE_BY_ID.get(id);
    while (cur && cur.parentId) {
        const p = NODE_BY_ID.get(cur.parentId);
        if (!p) break;
        out.unshift(p);
        cur = p;
    }
    return out;
}

/** The node's subtree plus linked instances (a product part type lights the J2 instance). */
export function highlightIds(id: string): string[] {
    const ids = subtreeIds(id);
    const extra = ids.flatMap((x) => LINKED_NODES[x] ?? []);
    return [...new Set([...ids, ...extra.flatMap(subtreeIds)])];
}

/** Scene parts drawn for each node (by the part's own node id). */
export const PARTS_BY_NODE = (() => {
    const m = new Map<string, string[]>();
    for (const p of FACTORY_SCENE.parts) {
        if (!p.nodeId || !p.shape) continue;
        if (!m.has(p.nodeId)) m.set(p.nodeId, []);
        m.get(p.nodeId)!.push(p.id);
    }
    return m;
})();

const PART_BY_ID = new Map(FACTORY_SCENE.parts.map((p) => [p.id, p]));
const PART_NODE = new Map(FACTORY_SCENE.parts.map((p) => [p.id, p.nodeId]));
export const nodeOfPart = (partId: string): string | null => PART_NODE.get(partId) ?? null;

/** Drawn part ids of a node's subtree (or of its linked instances). */
export function drawnParts(id: string): string[] {
    return highlightIds(id).flatMap((x) => PARTS_BY_NODE.get(x) ?? []);
}

/** True when anything in the node's subtree is drawn in the 3D factory. */
export function isDrawn(id: string): boolean {
    return drawnParts(id).length > 0;
}

/** True when exploding would move something below this node. */
export function canExplode(id: string): boolean {
    for (const pid of drawnParts(id)) {
        let cur = PART_BY_ID.get(pid);
        while (cur) {
            if (cur.explode) return true;
            cur = cur.parentId ? PART_BY_ID.get(cur.parentId) : undefined;
        }
    }
    return false;
}

/** Every node id not in the given set: the hidden list that isolates the set. */
export function hiddenForIsolate(keep: string[]): string[] {
    const k = new Set(keep);
    return FACTORY_NODES.map((n) => n.id).filter((x) => !k.has(x));
}

/**
 * Centre of a node in factory coordinates, from the parts actually drawn for it at the current
 * channel values (moving machines report where they are now). Null when nothing is drawn.
 */
export function nodeCentre(id: string, channels: Record<string, number>, maxParts = 24): Vec3 | null {
    const parts = drawnParts(id);
    if (!parts.length) return null;
    const step = Math.max(1, Math.floor(parts.length / maxParts));
    let n = 0;
    const sum: Vec3 = [0, 0, 0];
    for (let i = 0; i < parts.length; i += step) {
        // A rod is drawn between its two end points, not at its part origin.
        const shape = PART_BY_ID.get(parts[i])?.shape;
        const local: Vec3 = shape?.kind === 'rod' ? [(shape.from[0] + shape.to[0]) / 2, (shape.from[1] + shape.to[1]) / 2, (shape.from[2] + shape.to[2]) / 2] : [0, 0, 0];
        const p = worldPoint(FACTORY_SCENE.parts, parts[i], channels, local);
        sum[0] += p[0];
        sum[1] += p[1];
        sum[2] += p[2];
        n++;
    }
    return [sum[0] / n, sum[1] / n, sum[2] / n];
}

/** Search the hierarchy by name, category or function. */
export function searchNodes(query: string, limit = 30): FactoryNode[] {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const score = (n: FactoryNode) => (n.name.toLowerCase().startsWith(q) ? 0 : n.name.toLowerCase().includes(q) ? 1 : 2);
    return FACTORY_NODES.filter((n) => `${n.name} ${n.category} ${n.does}`.toLowerCase().includes(q))
        .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))
        .slice(0, limit);
}
