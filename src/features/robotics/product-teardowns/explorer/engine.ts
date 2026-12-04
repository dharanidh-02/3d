/**
 * Task 3 Product Teardowns: reusable viewer-state engine.
 *
 * A pure reducer shared by every product and by both views (the assembly diagram and the 3D
 * model viewer). It owns selection, highlighting, visibility, the assembled/exploded state
 * and the camera. Unknown node IDs are rejected so the view can never point at a part that
 * is not in the product.
 */

import { reduceViewer } from '../module/viewer';
import type { TreeIndex } from '../module/types';
import { getNode, getProductHierarchy, getRootNode } from './hierarchy';
import type { TeardownNode, ViewerAction, ViewerState } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export { CAMERA_LIMITS, DEFAULT_CAMERA, ViewerActionError, cameraPosition, createViewerState, isExploded, isHighlighted, isVisible } from '../module/viewer';

/** The robotics hierarchy, as the neutral reducer sees it. */
export const HIERARCHY_INDEX: TreeIndex = {
    hasProduct: (productId) => getProductHierarchy(productId).length > 0,
    node: (productId, nodeId) => {
        const n = getNode(productId, nodeId);
        return n ? { id: n.nodeId, parentId: n.parentNodeId, childIds: n.childNodeIds } : undefined;
    },
    allIds: (productId) => getProductHierarchy(productId).map((n) => n.nodeId),
};

export function viewerReducer(state: ViewerState, action: ViewerAction): ViewerState {
    return reduceViewer(HIERARCHY_INDEX, state, action);
}

/**
 * Explode offsets for the assembly diagram, in diagram steps (not physical distances):
 * each part moves out by (its outside-in order among siblings) × factor, accumulated down
 * the tree. A 3D asset uses its own geometry for explode directions instead.
 */
export function computeExplodeSteps(productId: string, factor: number): Record<string, number> {
    const f = clamp(factor, 0, 1);
    const out: Record<string, number> = {};
    const root = getRootNode(productId);
    if (!root) return out;
    const walk = (node: TeardownNode, base: number) => {
        out[node.nodeId] = base;
        const children = node.childNodeIds.map((id) => getNode(productId, id)).filter((n): n is TeardownNode => !!n).sort((a, b) => a.assemblyOrder - b.assemblyOrder);
        children.forEach((c, i) => walk(c, base + (i + 1) * f));
    };
    walk(root, 0);
    return out;
}

