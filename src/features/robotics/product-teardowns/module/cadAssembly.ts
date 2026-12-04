/**
 * Teardown module: the engineering (CAD-style) view of a product model.
 *
 * A sector describes, for each product, an assembly tree over the parts that are actually drawn
 * in its scene model, which parts touch or drive which, the preset camera views, and an optional
 * working environment built from real scene geometry. Everything here is checked against the
 * loaded model: a tree entry can only name a part the model draws.
 */

import type { MaterialSpec, SceneModel, ScenePart, Vec3 } from './scene';

/** One entry of the assembly tree: an assembly with sub-assemblies, or a part of the model. */
export interface CadAssemblyNode {
    id: string;
    label: string;
    /** Model part ids drawn for this entry (a part entry has exactly one). */
    partIds?: string[];
    children?: CadAssemblyNode[];
}

/** How two drawn parts are connected in the model. */
export interface CadConnection {
    a: string;
    b: string;
    how: string;
}

/** A working environment placed around the product, built from scene geometry. */
export interface CadEnvironment {
    label: string;
    description: string;
    parts: ScenePart[];
    materials: Record<string, MaterialSpec>;
    viewDistance?: number;
    target?: Vec3;
    /** Parts of the product hidden in this environment (for example a teaching pointer replaced by real equipment). */
    hideProductParts?: string[];
}

/** Engineering facts about a part as it is drawn, for the information panel. */
export interface CadPartNote {
    category: string;
    purpose: string;
    /** What the part is made of in practice, when a source states it; otherwise a plain description of the drawn finish. */
    material: string;
    materialEvidence: 'Verified' | 'Inferred' | 'Generic';
    principle?: string;
    maintenance?: string;
}

export interface CadProductSpec {
    /** Azimuth (degrees) from which the camera sees the front of the product. */
    frontAzimuthDeg: number;
    assembly: CadAssemblyNode;
    connections: CadConnection[];
    notes: Record<string, CadPartNote>;
    environment: CadEnvironment;
    /** Parts that are teaching aids, not product parts: hidden in Explore, shown in Operate. */
    teachingAids: string[];
    /** Name of the length unit shown by the measurement tool, and why it is not a real unit. */
    unitName: string;
    unitNote: string;
    /** Shown above the viewer: where the geometry came from. */
    provenanceLabel: 'Manufacturer CAD' | 'Licensed engineering model' | 'Platform-created model' | 'Simplified educational model';
}

/* ---------------- Tree queries ---------------- */

/** Every node of the tree, depth first. */
export function flattenAssembly(root: CadAssemblyNode): CadAssemblyNode[] {
    const out: CadAssemblyNode[] = [];
    const walk = (n: CadAssemblyNode) => {
        out.push(n);
        n.children?.forEach(walk);
    };
    walk(root);
    return out;
}

/** All part ids drawn for a node and its sub-assemblies. */
export function partsUnder(node: CadAssemblyNode): string[] {
    return [...(node.partIds ?? []), ...(node.children ?? []).flatMap(partsUnder)];
}

/** The chain of tree nodes from the root down to the entry that lists the part (the entry included). */
export function assemblyPath(root: CadAssemblyNode, partId: string): CadAssemblyNode[] {
    const path: CadAssemblyNode[] = [];
    const walk = (n: CadAssemblyNode): boolean => {
        path.push(n);
        if (n.partIds?.includes(partId) || (n.children ?? []).some(walk)) return true;
        path.pop();
        return false;
    };
    return walk(root) ? path : [];
}

/** Parts connected to a part, with how. */
export function connectionsOf(connections: CadConnection[], partId: string): { partId: string; how: string }[] {
    return connections.filter((c) => c.a === partId || c.b === partId).map((c) => ({ partId: c.a === partId ? c.b : c.a, how: c.how }));
}

/** Tree check state for a node from the hidden parts: all shown, none shown, or mixed. */
export function visibilityOf(node: CadAssemblyNode, hidden: Set<string>): 'shown' | 'hidden' | 'mixed' {
    const parts = partsUnder(node);
    const n = parts.filter((p) => hidden.has(p)).length;
    return n === 0 ? 'shown' : n === parts.length ? 'hidden' : 'mixed';
}

/** Hidden parts after setting a node's visibility: the node's parts are added or removed. */
export function setVisibility(hidden: Set<string>, node: CadAssemblyNode, visible: boolean): Set<string> {
    const next = new Set(hidden);
    for (const p of partsUnder(node)) {
        if (visible) next.delete(p);
        else next.add(p);
    }
    return next;
}

/** Hidden parts that leave only the given parts visible. */
export function isolateParts(root: CadAssemblyNode, keep: string[]): Set<string> {
    const k = new Set(keep);
    return new Set(partsUnder(root).filter((p) => !k.has(p)));
}

/* ---------------- Model composition ---------------- */

/** The product model with the environment's parts and materials added. The product parts are unchanged. */
export function withEnvironment(model: SceneModel, env: CadEnvironment): SceneModel {
    return {
        ...model,
        parts: [...model.parts, ...env.parts],
        materials: { ...model.materials, ...env.materials },
        viewDistance: env.viewDistance ?? model.viewDistance,
        target: env.target ?? model.target,
    };
}

/* ---------------- Validation ---------------- */

/**
 * Problems with a product's CAD description. Empty when valid:
 *   every tree entry names parts the model draws, no part is listed twice,
 *   every drawn product part is in the tree (teaching aids excepted, which must exist),
 *   connections and notes name drawn parts, and environment parts carry no product node.
 */
export function validateCadSpec(model: SceneModel, spec: CadProductSpec): string[] {
    const errors: string[] = [];
    const drawn = new Map(model.parts.filter((p) => p.shape).map((p) => [p.id, p]));
    const seenNodes = new Set<string>();
    const listed = new Map<string, string>();
    for (const n of flattenAssembly(spec.assembly)) {
        if (seenNodes.has(n.id)) errors.push(`Tree entry ${n.id} appears twice`);
        seenNodes.add(n.id);
        if (!n.partIds?.length && !n.children?.length) errors.push(`Tree entry ${n.id} has no parts and no children`);
        for (const p of n.partIds ?? []) {
            if (!drawn.has(p)) errors.push(`Tree entry ${n.id} names ${p}, which the model does not draw`);
            if (listed.has(p)) errors.push(`${p} is listed under ${listed.get(p)} and ${n.id}`);
            listed.set(p, n.id);
        }
    }
    for (const a of spec.teachingAids) if (!drawn.has(a)) errors.push(`Teaching aid ${a} is not drawn`);
    for (const [id, p] of drawn) if (p.nodeId !== null && !listed.has(id) && !spec.teachingAids.includes(id)) errors.push(`${id} is drawn but missing from the tree`);
    for (const c of spec.connections) for (const p of [c.a, c.b]) if (!drawn.has(p)) errors.push(`Connection names ${p}, which is not drawn`);
    for (const id of Object.keys(spec.notes)) if (!drawn.has(id)) errors.push(`Note for ${id}, which is not drawn`);
    const ids = new Set(model.parts.map((p) => p.id));
    for (const p of spec.environment.parts) {
        if (ids.has(p.id)) errors.push(`Environment part ${p.id} clashes with a product part`);
        if (p.nodeId !== null) errors.push(`Environment part ${p.id} claims a product node`);
        if (p.parentId !== null && !ids.has(p.parentId) && !spec.environment.parts.some((q) => q.id === p.parentId)) errors.push(`Environment part ${p.id}: unknown parent ${p.parentId}`);
        const mats = { ...model.materials, ...spec.environment.materials };
        if (p.material && !mats[p.material]) errors.push(`Environment part ${p.id}: unknown material ${p.material}`);
    }
    for (const p of spec.environment.hideProductParts ?? []) if (!drawn.has(p)) errors.push(`Environment hides ${p}, which is not drawn`);
    return errors;
}
