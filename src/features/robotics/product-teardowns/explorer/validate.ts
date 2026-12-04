/**
 * Task 3 Product Teardowns: integrity validation for products, hierarchies, tours and assets.
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { ROBOT_FAMILIES } from '../../industry-map/data/robotFamilies';
import { LABS } from '../../robotics-labs/data/index';
import { getProductAsset, REGISTERED_ASSETS, validateAssetRecord } from './assets';
import { getProductHierarchy } from './hierarchy';
import { TEARDOWN_PRODUCTS } from './products';
import { buildProductTour } from './tour';
import type { ProductAssetRecord, TeardownExplorerIssue, TeardownExplorerReport, TeardownProductDefinition } from './types';

export function validateTeardownExplorer(products: TeardownProductDefinition[] = TEARDOWN_PRODUCTS, registered: ProductAssetRecord[] = REGISTERED_ASSETS): TeardownExplorerReport {
    const errors: TeardownExplorerIssue[] = [];
    const warnings: TeardownExplorerIssue[] = [];
    const err = (code: string, entityType: string, entityId: string, message: string) => errors.push({ severity: 'error', code, entityType, entityId, message });

    const machines = new Set<string>(DEFAULT_KNOWLEDGE_DATASET.machines.map((m) => m.id));
    const subsystems = new Set(DEFAULT_KNOWLEDGE_DATASET.subsystems.map((s) => s.id));
    const components = new Set(DEFAULT_PARTS_EXPLORER_DATASET.components.map((c) => c.id));
    const parts = new Map(DEFAULT_PARTS_EXPLORER_DATASET.internalParts.map((p) => [p.id, p]));
    const families = new Set(ROBOT_FAMILIES.map((f) => f.id));
    const labs = new Set(LABS.map((l) => l.id));

    const seen = new Set<string>();
    const orders = products.map((p) => p.order).sort((a, b) => a - b);
    if (orders.join() !== products.map((_, i) => i + 1).join()) err('PRODUCT_ORDER', 'product', '*', 'Product orders must be 1..n without gaps.');

    let nodeTotal = 0;
    let stepTotal = 0;
    let available = 0;
    for (const p of products) {
        if (seen.has(p.id)) err('DUPLICATE_ID', 'product', p.id, 'Duplicate product id.');
        seen.add(p.id);
        if (p.machineId && !machines.has(p.machineId)) err('MISSING_REFERENCE', 'product', p.id, `Unknown machine "${p.machineId}".`);
        if (p.rootComponentId && !components.has(p.rootComponentId)) err('MISSING_REFERENCE', 'product', p.id, `Unknown component "${p.rootComponentId}".`);
        if (!p.machineId && !p.rootComponentId) err('NO_BACKING_ENTITY', 'product', p.id, 'A product must reference a machine or a component.');
        if (p.kind === 'component-assembly' && !p.rootComponentId) err('KIND_MISMATCH', 'product', p.id, 'Component assemblies need a root component.');
        if (p.kind !== 'component-assembly' && !p.machineId) err('KIND_MISMATCH', 'product', p.id, 'Machine and system products need a machine.');
        if (p.robotFamilyId && !families.has(p.robotFamilyId)) err('MISSING_REFERENCE', 'product', p.id, `Unknown robot family "${p.robotFamilyId}".`);
        for (const l of p.relatedLabIds) if (!labs.has(l)) err('MISSING_REFERENCE', 'product', p.id, `Unknown lab "${l}".`);
        if (!p.sources.length) err('MISSING_SOURCES', 'product', p.id, 'Product has no sources.');

        const nodes = getProductHierarchy(p.id);
        nodeTotal += nodes.length;
        if (!nodes.length) {
            err('EMPTY_HIERARCHY', 'product', p.id, 'Product has no assembly hierarchy.');
            continue;
        }
        const byId = new Map(nodes.map((n) => [n.nodeId, n]));
        if (byId.size !== nodes.length) err('DUPLICATE_ID', 'node', p.id, 'Duplicate node ids in hierarchy.');
        const roots = nodes.filter((n) => n.parentNodeId === null);
        if (roots.length !== 1) err('ROOT_COUNT', 'product', p.id, `Expected exactly one root node, found ${roots.length}.`);
        for (const n of nodes) {
            if (n.parentNodeId) {
                const parent = byId.get(n.parentNodeId);
                if (!parent) err('ORPHAN', 'node', n.nodeId, 'Parent node does not exist.');
                else if (!parent.childNodeIds.includes(n.nodeId)) err('ONE_WAY_RELATIONSHIP', 'node', n.nodeId, 'Parent does not list this node as a child.');
            }
            for (const c of n.childNodeIds) {
                const child = byId.get(c);
                if (!child) err('MISSING_REFERENCE', 'node', n.nodeId, `Child "${c}" does not exist.`);
                else if (child.parentNodeId !== n.nodeId) err('ONE_WAY_RELATIONSHIP', 'node', n.nodeId, `Child "${c}" has a different parent.`);
            }
            if (n.entityType === 'subsystem' && !subsystems.has(n.entityId)) err('MISSING_REFERENCE', 'node', n.nodeId, `Unknown subsystem "${n.entityId}".`);
            if (n.entityType === 'component' && !components.has(n.entityId)) err('MISSING_REFERENCE', 'node', n.nodeId, `Component "${n.entityId}" is not in Parts Explorer.`);
            if (n.entityType === 'internal-part') {
                const part = parts.get(n.entityId);
                if (!part) err('MISSING_REFERENCE', 'node', n.nodeId, `Internal part "${n.entityId}" is not in Parts Explorer.`);
                else {
                    // An internal part must sit under its owning component (directly or via another part).
                    let cur = n.parentNodeId ? byId.get(n.parentNodeId) : undefined;
                    while (cur && cur.entityType === 'internal-part') cur = cur.parentNodeId ? byId.get(cur.parentNodeId) : undefined;
                    if (!cur || cur.entityId !== part.componentId) err('WRONG_PARENT', 'node', n.nodeId, `Internal part belongs to component "${part.componentId}".`);
                }
            }
            if (n.partStatus === 'confirmed-for-model' && !p.researchExampleModel.value) err('UNSUPPORTED_CONFIRMATION', 'node', n.nodeId, 'A part cannot be confirmed for a model when no model is selected.');
            if (!n.sources.length) err('MISSING_SOURCES', 'node', n.nodeId, 'Node has no sources.');
        }

        const tour = buildProductTour(p.id);
        if (!tour || !tour.steps.length) err('EMPTY_TOUR', 'product', p.id, 'Product has no guided tour steps.');
        else {
            stepTotal += tour.steps.length;
            tour.steps.forEach((s, i) => {
                if (s.sequence !== i + 1) err('TOUR_SEQUENCE', 'tour', s.id, 'Tour steps must be numbered 1..n in order.');
                const target = byId.get(s.highlightNodeId);
                if (!target) err('MISSING_REFERENCE', 'tour', s.id, `Highlight node "${s.highlightNodeId}" is not in the product.`);
                else if (target.entityId !== s.entityId) err('TOUR_MAPPING', 'tour', s.id, 'Step entity does not match its highlight node.');
                if (!s.explanation.trim() || !s.learningObjective.trim()) err('INCOMPLETE_STEP', 'tour', s.id, 'Step needs an explanation and a learning objective.');
            });
            for (const e of p.tourEntityOrder ?? []) if (!nodes.some((n) => n.entityId === e)) err('MISSING_REFERENCE', 'tour', p.id, `Tour entity "${e}" is not in the product.`);
        }

        const asset = getProductAsset(p.id, registered)!;
        if (asset.availability === 'available') available++;
        for (const issue of validateAssetRecord(asset)) err('INVALID_ASSET', 'asset', asset.assetId, issue);
    }
    for (const a of registered) if (!products.some((p) => p.id === a.productId)) err('MISSING_REFERENCE', 'asset', a.assetId, `Asset references unknown product "${a.productId}".`);

    return {
        valid: errors.length === 0,
        totals: { products: products.length, nodes: nodeTotal, tours: products.length, tourSteps: stepTotal, assetsAvailable: available, assetsMissing: products.length - available },
        errors,
        warnings,
    };
}

export function assertValidTeardownExplorer(): TeardownExplorerReport {
    const r = validateTeardownExplorer();
    if (!r.valid) throw new Error(`Teardown explorer validation failed:\n${r.errors.map((e) => `[${e.code}] ${e.entityType}:${e.entityId} ${e.message}`).join('\n')}`);
    return r;
}
