/**
 * Task 2 Industry Map: state of the object viewer.
 *
 * Camera and explode state are owned by the Product Teardowns viewer engine (viewerReducer),
 * which is reused here rather than copied. This reducer adds part selection, isolate and
 * inspect for a block model, and refuses any interaction the research does not list for the
 * object being viewed.
 */

import { createViewerState, viewerReducer } from '../../product-teardowns/explorer/engine';
import type { ViewerState } from '../../product-teardowns/explorer/types';
import type { InteractionCode } from '../schemas/explorer';

export interface ObjectViewState {
    /** Camera and explode factor (Product Teardowns viewer state). */
    base: ViewerState;
    /** Part IDs of the model being viewed. */
    partIds: string[];
    /** Interactions the research lists for the object. */
    allowed: InteractionCode[];
    selectedPartId: string | null;
    isolated: boolean;
    inspecting: boolean;
    /** Why the last action was refused, or null. */
    refusal: string | null;
}

export type ObjectViewAction =
    | { type: 'view' }
    | { type: 'rotate'; azimuthDeltaDeg: number; elevationDeltaDeg: number }
    | { type: 'zoom'; factor: number }
    | { type: 'select-part'; partId: string | null }
    | { type: 'isolate' }
    | { type: 'show-all' }
    | { type: 'set-explode'; factor: number }
    | { type: 'inspect'; on: boolean };

const CODE_FOR: Record<ObjectViewAction['type'], InteractionCode | null> = {
    view: 'V',
    rotate: 'R',
    zoom: 'Z',
    'select-part': null,
    isolate: 'I',
    'show-all': null,
    'set-explode': 'E',
    inspect: 'In',
};

export function createObjectView(objectKey: string, partIds: string[], allowed: InteractionCode[]): ObjectViewState {
    return { base: createViewerState(objectKey), partIds, allowed, selectedPartId: null, isolated: false, inspecting: false, refusal: null };
}

export function hiddenPartIds(state: ObjectViewState): string[] {
    return state.isolated && state.selectedPartId ? state.partIds.filter((id) => id !== state.selectedPartId) : [];
}

export function objectViewReducer(state: ObjectViewState, action: ObjectViewAction): ObjectViewState {
    const code = CODE_FOR[action.type];
    if (code && !state.allowed.includes(code)) return { ...state, refusal: `The research does not list this interaction (${code}) for this object.` };
    const ok = (next: Partial<ObjectViewState>): ObjectViewState => ({ ...state, ...next, refusal: null });
    switch (action.type) {
        case 'view': {
            const base = viewerReducer(viewerReducer(state.base, { type: 'reset-camera' }), { type: 'assemble' });
            return ok({ base, isolated: false });
        }
        case 'rotate':
            return ok({ base: viewerReducer(state.base, action) });
        case 'zoom':
            return ok({ base: viewerReducer(state.base, action) });
        case 'select-part':
            if (action.partId !== null && !state.partIds.includes(action.partId)) return { ...state, refusal: 'That part is not in this model.' };
            return ok({ selectedPartId: action.partId, isolated: action.partId === null ? false : state.isolated });
        case 'isolate':
            if (!state.selectedPartId) return { ...state, refusal: 'Select a part first, then isolate it.' };
            if (state.partIds.length < 2) return { ...state, refusal: 'This model has one part, so there is nothing to hide.' };
            return ok({ isolated: true });
        case 'show-all':
            return ok({ isolated: false });
        case 'set-explode':
            if (state.partIds.length < 2) return { ...state, refusal: 'This model has one part, so there is nothing to move apart.' };
            return ok({ base: viewerReducer(state.base, { type: 'set-explode-factor', factor: action.factor }) });
        case 'inspect':
            return ok({ inspecting: action.on });
    }
}
