/**
 * Task 3 Product Teardowns: Product → Subsystem → Component → Internal Part hierarchy.
 *
 * Machine products reuse the Feature 4 assembly hierarchy (buildAssemblyHierarchy). The servo
 * motor is built from the Feature 3 component and its internal parts. No entity is redefined.
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { MACHINE_TEARDOWNS } from '../data/machines';
import { buildAssemblyHierarchy } from '../hierarchy/engine';
import { SERVO_PART_STRUCTURE, TEARDOWN_PRODUCTS } from './products';
import type { TeardownEntityType, TeardownNode, TeardownProductDefinition } from './types';

/** Asset naming contract: every hierarchy node maps to a mesh/group named "node:<entityId>". */
export const meshNameFor = (entityId: string): string => `node:${entityId}`;

const pe = DEFAULT_PARTS_EXPLORER_DATASET;
const kd = DEFAULT_KNOWLEDGE_DATASET;

function buildComponentAssembly(product: TeardownProductDefinition): TeardownNode[] {
    const component = pe.components.find((c) => c.id === product.rootComponentId);
    if (!component) return [];
    const rootId = product.id;
    const subsystemId = component.base.connections.parentSubsystemIds[0];
    const subsystem = kd.subsystems.find((s) => s.id === subsystemId);
    const subNodeId = `${rootId}::${subsystemId}`;
    const compNodeId = `${subNodeId}::${component.id}`;
    const parts = pe.internalParts.filter((p) => p.componentId === component.id);
    const partNodeId = (partId: string): string => {
        const parent = SERVO_PART_STRUCTURE[partId]?.parentPartId;
        return parent ? `${partNodeId(parent)}::${partId}` : `${compNodeId}::${partId}`;
    };
    const partNodes: TeardownNode[] = parts.map((p) => {
        const s = SERVO_PART_STRUCTURE[p.id];
        const parentPart = s?.parentPartId ?? null;
        return {
            nodeId: partNodeId(p.id),
            productId: product.id,
            entityId: p.id,
            entityType: 'internal-part',
            name: p.name,
            parentNodeId: parentPart ? partNodeId(parentPart) : compNodeId,
            childNodeIds: parts.filter((c) => SERVO_PART_STRUCTURE[c.id]?.parentPartId === p.id).map((c) => partNodeId(c.id)),
            depth: parentPart ? 4 : 3,
            assemblyOrder: s?.assemblyOrder ?? 99,
            partStatus: s?.status ?? 'varies-by-model',
            variabilityNote: s?.note ?? p.designVariabilityNote,
            placementEvidence: parentPart ? 'Inferred' : 'Verified',
            meshName: meshNameFor(p.id),
            sources: p.sources,
        };
    });
    const topParts = partNodes.filter((n) => n.parentNodeId === compNodeId).sort((a, b) => a.assemblyOrder - b.assemblyOrder);
    return [
        { nodeId: rootId, productId: product.id, entityId: product.id, entityType: 'product', name: product.name, parentNodeId: null, childNodeIds: [subNodeId], depth: 0, assemblyOrder: 1, partStatus: 'common', placementEvidence: 'Verified', meshName: meshNameFor(product.id), sources: product.sources },
        { nodeId: subNodeId, productId: product.id, entityId: subsystemId, entityType: 'subsystem', name: subsystem?.name ?? subsystemId, parentNodeId: rootId, childNodeIds: [compNodeId], depth: 1, assemblyOrder: 1, partStatus: 'common', placementEvidence: 'Verified', meshName: meshNameFor(subsystemId), sources: subsystem?.sources ?? product.sources },
        { nodeId: compNodeId, productId: product.id, entityId: component.id, entityType: 'component', name: component.name, parentNodeId: subNodeId, childNodeIds: topParts.map((n) => n.nodeId), depth: 2, assemblyOrder: 1, partStatus: 'common', placementEvidence: 'Verified', meshName: meshNameFor(component.id), sources: component.base.sources },
        ...partNodes,
    ];
}

function buildMachineAssembly(product: TeardownProductDefinition): TeardownNode[] {
    const teardown = MACHINE_TEARDOWNS.find((t) => t.machineId === product.machineId);
    if (!teardown) return [];
    const nodes = buildAssemblyHierarchy({ machines: [teardown] });
    const depthOf: Record<string, number> = { machine: 0, subsystem: 1, component: 2, 'internal-part': 3 };
    return nodes.map((n): TeardownNode => {
        const isRoot = n.entityType === 'machine';
        const status = n.entityType === 'internal-part' ? (SERVO_PART_STRUCTURE[n.entityId]?.status ?? 'varies-by-model') : 'common';
        const entityType: TeardownEntityType = n.entityType === 'machine' ? 'product' : n.entityType;
        return {
            nodeId: n.nodeId,
            productId: product.id,
            entityId: n.entityId,
            entityType,
            name: isRoot ? product.name : n.displayName,
            parentNodeId: n.parentNodeId,
            childNodeIds: n.childNodeIds,
            depth: depthOf[n.entityType],
            assemblyOrder: n.assemblyOrder,
            partStatus: status,
            variabilityNote: n.entityType === 'internal-part' ? SERVO_PART_STRUCTURE[n.entityId]?.note : undefined,
            placementEvidence: 'Verified',
            meshName: meshNameFor(n.entityId),
            sources: n.sources,
        };
    });
}

const cache = new Map<string, TeardownNode[]>();

export function getProductHierarchy(productId: string): TeardownNode[] {
    const hit = cache.get(productId);
    if (hit) return hit;
    const product = TEARDOWN_PRODUCTS.find((p) => p.id === productId);
    if (!product) return [];
    const nodes = product.kind === 'component-assembly' ? buildComponentAssembly(product) : buildMachineAssembly(product);
    cache.set(productId, nodes);
    return nodes;
}

export function getNode(productId: string, nodeId: string): TeardownNode | undefined {
    return getProductHierarchy(productId).find((n) => n.nodeId === nodeId);
}

export function getRootNode(productId: string): TeardownNode | undefined {
    return getProductHierarchy(productId).find((n) => n.parentNodeId === null);
}

export function getChildren(productId: string, nodeId: string): TeardownNode[] {
    const node = getNode(productId, nodeId);
    if (!node) return [];
    const all = getProductHierarchy(productId);
    return node.childNodeIds.map((id) => all.find((n) => n.nodeId === id)).filter((n): n is TeardownNode => !!n).sort((a, b) => a.assemblyOrder - b.assemblyOrder);
}

/** All descendants of a node, depth-first in assembly order. */
export function getDescendants(productId: string, nodeId: string): TeardownNode[] {
    const out: TeardownNode[] = [];
    const walk = (id: string) => {
        for (const c of getChildren(productId, id)) {
            out.push(c);
            walk(c.nodeId);
        }
    };
    walk(nodeId);
    return out;
}

export function getAncestors(productId: string, nodeId: string): TeardownNode[] {
    const out: TeardownNode[] = [];
    let cur = getNode(productId, nodeId);
    while (cur?.parentNodeId) {
        cur = getNode(productId, cur.parentNodeId);
        if (cur) out.unshift(cur);
    }
    return out;
}

/** Depth-first assembly sequence (outside-in), the order used for tours and exploding. */
export function getAssemblySequence(productId: string): TeardownNode[] {
    const root = getRootNode(productId);
    return root ? [root, ...getDescendants(productId, root.nodeId)] : [];
}

/** First node for an entity (an entity can appear once per product in this dataset). */
export function findNodeByEntity(productId: string, entityId: string): TeardownNode | undefined {
    return getProductHierarchy(productId).find((n) => n.entityId === entityId);
}
