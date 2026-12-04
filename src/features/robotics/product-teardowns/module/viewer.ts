/**
 * Teardown module: the interaction engine.
 *
 * One pure reducer for view, rotate, zoom, isolate, explode, select, highlight, show/hide and
 * reset, over any hierarchy that a TreeIndex describes. Unknown node IDs are rejected so the
 * view can never point at a node that is not in the product.
 */

import type { CameraState, TreeIndex, ViewerAction, ViewerState } from './types';

export const DEFAULT_CAMERA: CameraState = { azimuthDeg: 35, elevationDeg: 20, distance: 3, target: [0, 0, 0] };
export const CAMERA_LIMITS = { minDistance: 0.5, maxDistance: 12, minElevationDeg: -85, maxElevationDeg: 85 };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;

export class ViewerActionError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ViewerActionError';
    }
}

export function createViewerState(productId: string): ViewerState {
    return { productId, selectedNodeId: null, highlightedNodeIds: [], hiddenNodeIds: [], explodeFactor: 0, camera: { ...DEFAULT_CAMERA, target: [0, 0, 0] }, cameraResetCount: 0 };
}

export function ancestorIds(tree: TreeIndex, productId: string, nodeId: string): string[] {
    const out: string[] = [];
    let cur = tree.node(productId, nodeId);
    while (cur?.parentId) {
        out.unshift(cur.parentId);
        cur = tree.node(productId, cur.parentId);
    }
    return out;
}

export function descendantIds(tree: TreeIndex, productId: string, nodeId: string): string[] {
    const out: string[] = [];
    const walk = (id: string) => {
        for (const c of tree.node(productId, id)?.childIds ?? []) {
            out.push(c);
            walk(c);
        }
    };
    walk(nodeId);
    return out;
}

function requireNode(tree: TreeIndex, state: ViewerState, nodeId: string) {
    const node = tree.node(state.productId, nodeId);
    if (!node) throw new ViewerActionError(`Node "${nodeId}" does not belong to product "${state.productId}".`);
    return node;
}

export function reduceViewer(tree: TreeIndex, state: ViewerState, action: ViewerAction): ViewerState {
    switch (action.type) {
        case 'load-product':
            if (!tree.hasProduct(action.productId)) throw new ViewerActionError(`Unknown product "${action.productId}".`);
            return createViewerState(action.productId);
        case 'select': {
            const node = requireNode(tree, state, action.nodeId);
            // Selecting a hidden node makes it and its ancestors visible again.
            const reveal = new Set([node.id, ...ancestorIds(tree, state.productId, node.id)]);
            return { ...state, selectedNodeId: node.id, highlightedNodeIds: [node.id], hiddenNodeIds: state.hiddenNodeIds.filter((id) => !reveal.has(id)) };
        }
        case 'clear-selection':
            return { ...state, selectedNodeId: null, highlightedNodeIds: [] };
        case 'highlight':
            action.nodeIds.forEach((id) => requireNode(tree, state, id));
            return { ...state, highlightedNodeIds: [...new Set(action.nodeIds)] };
        case 'toggle-visibility': {
            requireNode(tree, state, action.nodeId);
            return reduceViewer(tree, state, { type: 'set-visibility', nodeId: action.nodeId, visible: state.hiddenNodeIds.includes(action.nodeId) });
        }
        case 'set-visibility': {
            const node = requireNode(tree, state, action.nodeId);
            const set = new Set(state.hiddenNodeIds);
            for (const id of [node.id, ...descendantIds(tree, state.productId, node.id)]) {
                if (action.visible) set.delete(id);
                else set.add(id);
            }
            const selectedHidden = state.selectedNodeId !== null && set.has(state.selectedNodeId);
            return { ...state, hiddenNodeIds: [...set], selectedNodeId: selectedHidden ? null : state.selectedNodeId, highlightedNodeIds: state.highlightedNodeIds.filter((id) => !set.has(id)) };
        }
        case 'isolate': {
            const node = requireNode(tree, state, action.nodeId);
            const keep = new Set([node.id, ...descendantIds(tree, state.productId, node.id), ...ancestorIds(tree, state.productId, node.id)]);
            return { ...state, hiddenNodeIds: tree.allIds(state.productId).filter((id) => !keep.has(id)), selectedNodeId: node.id, highlightedNodeIds: [node.id] };
        }
        case 'show-all':
            return { ...state, hiddenNodeIds: [] };
        case 'explode':
            return { ...state, explodeFactor: 1 };
        case 'assemble':
            return { ...state, explodeFactor: 0 };
        case 'set-explode-factor':
            if (!Number.isFinite(action.factor)) throw new ViewerActionError('Explode factor must be a number.');
            return { ...state, explodeFactor: clamp(action.factor, 0, 1) };
        case 'reset-assembly':
            return { ...state, explodeFactor: 0, hiddenNodeIds: [], selectedNodeId: null, highlightedNodeIds: [] };
        case 'rotate':
            return {
                ...state,
                camera: {
                    ...state.camera,
                    azimuthDeg: wrap360(state.camera.azimuthDeg + action.azimuthDeltaDeg),
                    elevationDeg: clamp(state.camera.elevationDeg + action.elevationDeltaDeg, CAMERA_LIMITS.minElevationDeg, CAMERA_LIMITS.maxElevationDeg),
                },
            };
        case 'zoom':
            if (!(action.factor > 0)) throw new ViewerActionError('Zoom factor must be positive.');
            return { ...state, camera: { ...state.camera, distance: clamp(state.camera.distance / action.factor, CAMERA_LIMITS.minDistance, CAMERA_LIMITS.maxDistance) } };
        case 'pan': {
            const [x, y, z] = state.camera.target;
            return { ...state, camera: { ...state.camera, target: [x + action.dx, y + action.dy, z] } };
        }
        case 'reset-camera':
            return { ...state, camera: { ...DEFAULT_CAMERA, target: [0, 0, 0] }, cameraResetCount: state.cameraResetCount + 1 };
    }
}

export function isVisible(state: ViewerState, nodeId: string): boolean {
    return !state.hiddenNodeIds.includes(nodeId);
}

export function isHighlighted(state: ViewerState, nodeId: string): boolean {
    return state.highlightedNodeIds.includes(nodeId);
}

export function isExploded(state: ViewerState): boolean {
    return state.explodeFactor > 0;
}

/** Camera position on a sphere around the target (Y-up), for a 3D view. */
export function cameraPosition(camera: CameraState): [number, number, number] {
    const az = (camera.azimuthDeg * Math.PI) / 180;
    const el = (camera.elevationDeg * Math.PI) / 180;
    const [tx, ty, tz] = camera.target;
    return [tx + camera.distance * Math.cos(el) * Math.sin(az), ty + camera.distance * Math.sin(el), tz + camera.distance * Math.cos(el) * Math.cos(az)];
}

/**
 * The node whose parts the schematic draws: the selected node when it has parts of its own,
 * otherwise its parent, so a leaf is shown among its neighbours. With nothing selected, the root.
 */
export function focusNodeId(tree: TreeIndex, state: ViewerState, rootId: string): string {
    const sel = state.selectedNodeId ? tree.node(state.productId, state.selectedNodeId) : undefined;
    let id = !sel ? rootId : sel.childIds.length ? sel.id : (sel.parentId ?? sel.id);
    // A level with a single part that has parts of its own is a wrapper: show the level inside it.
    for (;;) {
        const n = tree.node(state.productId, id);
        const only = n && n.childIds.length === 1 ? tree.node(state.productId, n.childIds[0]) : undefined;
        if (!only || !only.childIds.length) return id;
        id = only.id;
    }
}

/** Applies a tour step's view: select the focus, highlight, set the explode amount and camera. */
export function applyStepView(
    tree: TreeIndex,
    state: ViewerState,
    view: { focusNodeId: string; highlightNodeIds: string[]; explodeFactor: number; azimuthDeg: number; elevationDeg: number },
): ViewerState {
    let s = reduceViewer(tree, { ...state, hiddenNodeIds: [] }, { type: 'select', nodeId: view.focusNodeId });
    if (view.highlightNodeIds.length) s = reduceViewer(tree, s, { type: 'highlight', nodeIds: view.highlightNodeIds });
    s = reduceViewer(tree, s, { type: 'set-explode-factor', factor: view.explodeFactor });
    return { ...s, camera: { ...s.camera, azimuthDeg: wrap360(view.azimuthDeg), elevationDeg: clamp(view.elevationDeg, CAMERA_LIMITS.minElevationDeg, CAMERA_LIMITS.maxElevationDeg), distance: DEFAULT_CAMERA.distance } };
}
