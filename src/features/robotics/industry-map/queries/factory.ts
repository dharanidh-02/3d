/**
 * Task 2 Industry Map: factory objects, interactions and the scene graph.
 *
 * Detail text is not written here. It is read from the modules that own it: Parts Explorer
 * (components and their internal parts), the knowledge base (machines), the Glossary (terms),
 * Product Teardowns (products) and the dashboard registry (modules and routes).
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { getGlossaryTermById } from '../../glossary/queries';
import { getComponentDetail } from '../../parts-explorer/catalogue/detail';
import { getModel, teardownHref } from '../../robot-library/catalogue';
import type { DigitalFactoryZone, FactoryEquipmentItem, InteractionCode, SceneNode } from '../schemas/explorer';
import { DIGITAL_FACTORY_ZONES } from '../data/digitalFactory';
import { DEFAULT_NO_ROUTE_REASON, INTERACTION_LEGEND, INTERACTION_ROUTES, NO_ROUTE_REASON } from '../data/interactions';
import { SCENE_NODES } from '../data/sceneGraph';
import { glossaryHref, partHref } from '../engine/hrefs';

/* ---------------- Objects ---------------- */

export function getFactoryObjects(zones: DigitalFactoryZone[] = DIGITAL_FACTORY_ZONES): (FactoryEquipmentItem & { zoneId: string })[] {
    return zones.flatMap((z) => z.equipment.map((e) => ({ ...e, zoneId: z.id })));
}

export function getFactoryObject(objectId: string): (FactoryEquipmentItem & { zoneId: string }) | undefined {
    return getFactoryObjects().find((o) => o.id === objectId);
}

/* ---------------- Links to other modules ---------------- */

export interface CrossLink {
    kind: 'part' | 'product' | 'term' | 'module';
    id: string;
    label: string;
    href: string;
    /** One line from the owning module, where it has one. */
    summary?: string;
}

export function partLink(partId: string): CrossLink | null {
    const d = getComponentDetail(partId);
    return d ? { kind: 'part', id: partId, label: d.component.name, href: partHref(partId), summary: d.component.primaryFunction } : null;
}

/**
 * Factory objects name the teardown subject they correspond to. Each one opens the matching
 * Product Teardowns robot model; parts that live inside a robot open that robot with the part
 * selected. The PLC cell has no robot model, so it has no Product Teardowns link.
 */
export const FACTORY_TEARDOWN_TARGETS: Record<string, { robotId: string; componentId?: string; label?: string }> = {
    'product-robot-arm': { robotId: 'art-6axis-medium' },
    'product-cobot': { robotId: 'cobot-6axis-pfl' },
    'product-amr': { robotId: 'amr-lift' },
    'product-servo-motor': { robotId: 'art-6axis-medium', componentId: 'j2-motor', label: 'Joint servo motor in the 6-axis articulated arm' },
    'product-safety-scanner': { robotId: 'amr-lift', componentId: 'scanner-front', label: 'Safety laser scanner on the AMR' },
};

export function productLink(productId: string): CrossLink | null {
    const t = FACTORY_TEARDOWN_TARGETS[productId];
    const m = t ? getModel(t.robotId) : undefined;
    if (!t || !m) return null;
    return { kind: 'product', id: productId, label: t.label ?? m.name, href: teardownHref({ robotId: m.id, componentId: t.componentId, mode: t.componentId ? 'explore' : undefined }) };
}

export function termLink(termId: string): CrossLink | null {
    const t = getGlossaryTermById(termId);
    return t ? { kind: 'term', id: termId, label: t.term, href: glossaryHref(termId), summary: t.shortDefinition } : null;
}

export interface ModuleLink {
    id: string;
    name: string;
    href: string | null;
    built: boolean;
}

export function moduleLink(moduleId: string): ModuleLink | null {
    const m = DASHBOARD_MODULES.find((x) => x.id === moduleId);
    return m ? { id: m.id, name: m.name, href: m.href ?? null, built: m.implementation === 'built' && !!m.href } : null;
}

const present = <T>(xs: (T | null)[]): T[] => xs.filter((x): x is T => x !== null);

export function getObjectLinks(object: Pick<FactoryEquipmentItem, 'componentIds' | 'glossaryIds' | 'teardownProductId'>) {
    return {
        parts: present(object.componentIds.map(partLink)),
        terms: present(object.glossaryIds.map(termLink)),
        product: object.teardownProductId ? productLink(object.teardownProductId) : null,
    };
}

/* ---------------- Interactions ---------------- */

export interface InteractionAvailability {
    code: InteractionCode;
    name: string;
    handledBy: 'viewer' | 'module';
    does: string;
    /** Listed for this object in the research object table. */
    listed: boolean;
    available: boolean;
    /** Why it is not available. Empty when it is. */
    reason: string;
    /** Module-handled interactions: where the action is carried out. */
    route: { module: ModuleLink; href: string; what: string } | null;
}

/**
 * All 13 legend interactions for one object. `partCount` is the number of parts in the model
 * being shown: isolate and explode need at least two.
 */
export function getInteractionAvailability(objectId: string, partCount: number): InteractionAvailability[] {
    const object = getFactoryObject(objectId);
    return INTERACTION_LEGEND.map((def) => {
        const base = { code: def.code, name: def.name, handledBy: def.handledBy, does: def.does };
        const listed = !!object && object.interactions.includes(def.code);
        if (!listed) return { ...base, listed, available: false, reason: 'The research does not list this interaction for this object.', route: null };
        if (def.handledBy === 'viewer') {
            if ((def.code === 'I' || def.code === 'E') && partCount < 2) return { ...base, listed, available: false, reason: 'This model has one part, so there is nothing to separate.', route: null };
            return { ...base, listed, available: true, reason: '', route: null };
        }
        const route = INTERACTION_ROUTES[objectId]?.[def.code];
        const mod = route ? moduleLink(route.moduleId) : null;
        if (!route || !mod) return { ...base, listed, available: false, reason: NO_ROUTE_REASON[objectId]?.[def.code] ?? DEFAULT_NO_ROUTE_REASON, route: null };
        if (!mod.built || !mod.href) return { ...base, listed, available: false, reason: `${mod.name} is not built yet.`, route: null };
        return { ...base, listed, available: true, reason: '', route: { module: mod, href: route.partId ? partHref(route.partId) : mod.href, what: route.what } };
    });
}

/* ---------------- Scene graph ---------------- */

export function getSceneNodes(): SceneNode[] {
    return [...SCENE_NODES].sort((a, b) => a.order - b.order);
}

export function getSceneNode(nodeId: string): SceneNode | undefined {
    return SCENE_NODES.find((n) => n.id === nodeId);
}

export function getSceneRoot(): SceneNode {
    return SCENE_NODES.find((n) => n.parentId === null)!;
}

export function getSceneChildren(nodeId: string): SceneNode[] {
    return getSceneNodes().filter((n) => n.parentId === nodeId);
}

/** Root first, the node itself last. */
export function getScenePath(nodeId: string): SceneNode[] {
    const path: SceneNode[] = [];
    let node = getSceneNode(nodeId);
    while (node) {
        path.unshift(node);
        node = node.parentId ? getSceneNode(node.parentId) : undefined;
    }
    return path;
}

export interface SceneTreeRow {
    node: SceneNode;
    depth: number;
    childCount: number;
}

/** Depth-first rows for the tree view. */
export function getSceneTree(): SceneTreeRow[] {
    const rows: SceneTreeRow[] = [];
    const walk = (node: SceneNode, depth: number) => {
        const children = getSceneChildren(node.id);
        rows.push({ node, depth, childCount: children.length });
        children.forEach((c) => walk(c, depth + 1));
    };
    walk(getSceneRoot(), 0);
    return rows;
}

export interface ModelPart {
    label: string;
    /** What is recorded about the part, and where the record comes from. */
    detail: string;
    origin: string;
    sceneNodeId?: string;
    partId?: string;
}

/**
 * Parts shown in the block model of a scene node: its child nodes where it has any; otherwise
 * the internal parts Parts Explorer records for its component; otherwise the node alone.
 */
export function getSceneNodeParts(nodeId: string): ModelPart[] {
    const node = getSceneNode(nodeId);
    if (!node) return [];
    const children = getSceneChildren(nodeId);
    if (children.length)
        return children.map((c) => {
            const part = c.componentIds.map(partLink).find(Boolean) ?? null;
            return { label: c.name, detail: part?.summary ?? 'Open this item in the scene graph to see what it contains.', origin: part ? 'Parts Explorer' : 'Research scene graph', sceneNodeId: c.id, partId: part?.id };
        });
    const internal = node.componentIds.length ? (getComponentDetail(node.componentIds[0])?.internalParts ?? []) : [];
    if (internal.length) return internal.map((p) => ({ label: p.name, detail: p.function, origin: 'Parts Explorer internal parts', partId: node.componentIds[0] }));
    const part = node.componentIds.map(partLink).find(Boolean) ?? null;
    return [{ label: node.name, detail: part?.summary ?? 'No further part breakdown is recorded for this item.', origin: part ? 'Parts Explorer' : 'Research scene graph', partId: part?.id }];
}

/** Parts shown in the block model of an object-table row. */
export function getObjectParts(objectId: string): ModelPart[] {
    const object = getFactoryObject(objectId);
    if (!object) return [];
    return object.parts.map((label) => ({ label, detail: `Listed by the research for "${object.object}".`, origin: 'Research object table' }));
}

export function getSceneNodeDetail(nodeId: string) {
    const node = getSceneNode(nodeId);
    if (!node) return undefined;
    const object = getFactoryObject(node.objectId)!;
    const machine = node.machineId ? (DEFAULT_KNOWLEDGE_DATASET.machines.find((m) => m.id === node.machineId) ?? null) : null;
    const components = node.componentIds.map((id) => getComponentDetail(id)).filter((d): d is NonNullable<typeof d> => !!d);
    const terms = present(node.glossaryIds.map(termLink));
    return {
        node,
        path: getScenePath(nodeId),
        parent: node.parentId ? (getSceneNode(node.parentId) ?? null) : null,
        children: getSceneChildren(nodeId),
        object,
        zone: DIGITAL_FACTORY_ZONES.find((z) => z.id === node.zoneId)!,
        machine,
        components,
        terms,
        product: node.teardownProductId ? productLink(node.teardownProductId) : null,
        parts: getSceneNodeParts(nodeId),
    };
}
