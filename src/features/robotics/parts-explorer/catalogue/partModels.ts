/**
 * The 3D model for a Parts Explorer component. Every catalogue component has its own model in
 * ./models; the card preview and the detail viewer both take it from here.
 *
 * A component id with no model (for example one added to the catalogue later) gets a plainly
 * labelled placeholder for its family instead of another component's model.
 */

import type { ComponentFamily } from '../../knowledge/schemas/types';
import type { SceneModel } from '../../product-teardowns/module/scene';
import { Builder, box, cyl, ext, rr } from './models/kit';
import { getComponentModel } from './models';

export interface PartModelEntry {
    model: SceneModel;
    sourceKind: 'dedicated-procedural' | 'family-educational';
    provenanceLabel: string;
}

export const DEDICATED_PROVENANCE_LABEL = 'Platform-created 3D model of this component';
export const FALLBACK_PROVENANCE_LABEL = 'Placeholder: no 3D model for this component yet';

const FAMILY_WORD: Record<ComponentFamily, string> = {
    'manipulator-and-motion': 'motion component',
    'automation-and-material-flow': 'automation device',
    'perception-and-vision': 'sensor',
    safety: 'safety device',
    'mobile-robotics': 'mobile-robot component',
    'end-effector': 'end effector',
};

/** A neutral housing that says it is a placeholder; it never borrows another part's model. */
function placeholderModel(componentName: string, family: ComponentFamily): SceneModel {
    const b = new Builder(`${componentName} (placeholder)`);
    b.add('placeholder-body', 'Placeholder housing', `Stands in for the ${FAMILY_WORD[family]} until a model of its own is made.`, ext(rr(1.0, 0.7, 0.08), 0.8, [], 0.03), 'grey-plastic');
    b.add('placeholder-face', 'Placeholder front', 'No internal parts are drawn.', box(0.9, 0.6, 0.02), 'black-plastic', { at: [0, 0, 0.36] });
    b.add('placeholder-port', 'Placeholder connector', 'No interface details are drawn.', cyl(0.08, 0.12, 24), 'connector-metal', { at: [0.55, 0, 0], rot: [0, 0, 90] });
    return b.model(`Placeholder for ${componentName}: no 3D model of this component has been made yet, so nothing here shows its real construction.`);
}

export function getPartModel(componentId: string, componentName: string, family: ComponentFamily): PartModelEntry {
    const model = getComponentModel(componentId);
    if (model) return { model, sourceKind: 'dedicated-procedural', provenanceLabel: DEDICATED_PROVENANCE_LABEL };
    return { model: placeholderModel(componentName, family), sourceKind: 'family-educational', provenanceLabel: FALLBACK_PROVENANCE_LABEL };
}
