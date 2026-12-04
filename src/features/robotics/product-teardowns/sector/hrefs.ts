/**
 * Task 3 Product Teardowns: links between a teardown node and Parts Explorer, both ways.
 */

import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import type { TeardownNode } from '../explorer/types';

const pe = DEFAULT_PARTS_EXPLORER_DATASET;

/** Parts Explorer link for a node, carrying the way back to this node. */
export function partsExplorerHref(productId: string, node: TeardownNode): string | null {
    let componentId: string | null = null;
    if (node.entityType === 'component') componentId = node.entityId;
    if (node.entityType === 'internal-part') componentId = pe.internalParts.find((p) => p.id === node.entityId)?.componentId ?? null;
    if (!componentId || !pe.components.some((c) => c.id === componentId)) return null;
    return `/parts?part=${encodeURIComponent(componentId)}&product=${encodeURIComponent(productId)}&node=${encodeURIComponent(node.nodeId)}`;
}

/** Link back from Parts Explorer to the teardown node a learner came from. */
export function teardownReturnHref(productId: string, nodeId: string): string {
    return `/products?product=${encodeURIComponent(productId)}&node=${encodeURIComponent(nodeId)}`;
}
