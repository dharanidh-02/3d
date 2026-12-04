/**
 * Task 3 Product Teardowns: reusable guided-tour engine.
 *
 * One builder and one state machine serve every product. A tour is generated from the
 * product's hierarchy; step explanations are the Feature 3 function and working-principle
 * text of the part, so tour content is never authored twice.
 */

import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { findNodeByEntity, getAssemblySequence } from './hierarchy';
import { TEARDOWN_PRODUCTS } from './products';
import type { TeardownNode, TourDefinition, TourStep } from './types';

const pe = DEFAULT_PARTS_EXPLORER_DATASET;

function stepFor(node: TeardownNode, sequence: number, tourId: string): TourStep | null {
    if (node.entityType === 'internal-part') {
        const part = pe.internalParts.find((p) => p.id === node.entityId);
        if (!part) return null;
        return {
            id: `${tourId}-step-${sequence}`,
            sequence,
            title: part.name,
            explanation: `${part.function} ${part.workingPrinciple} Location: ${part.location}`,
            explanationEvidence: 'Verified',
            entityId: part.id,
            highlightNodeId: node.nodeId,
            viewpoint: null,
            learningObjective: `Identify the ${part.name.toLowerCase()} and explain its function.`,
            sources: part.sources,
        };
    }
    if (node.entityType === 'component') {
        const c = pe.components.find((x) => x.id === node.entityId);
        if (!c) return null;
        return {
            id: `${tourId}-step-${sequence}`,
            sequence,
            title: c.name,
            explanation: `${c.primaryFunction} ${c.base.workingPrinciple.operatingMechanism}`,
            explanationEvidence: c.coverageStatus === 'research-verified' ? 'Verified' : 'Inferred',
            entityId: c.id,
            highlightNodeId: node.nodeId,
            viewpoint: null,
            learningObjective: `Explain what the ${c.name.toLowerCase()} does in this product and what it connects to.`,
            sources: c.base.sources,
        };
    }
    return null;
}

/** Builds the tour for a product: curated entity order when defined, otherwise assembly order. */
export function buildProductTour(productId: string): TourDefinition | undefined {
    const product = TEARDOWN_PRODUCTS.find((p) => p.id === productId);
    if (!product) return undefined;
    const tourId = `tour-${productId}`;
    const nodes: TeardownNode[] = product.tourEntityOrder
        ? product.tourEntityOrder.map((e) => findNodeByEntity(productId, e)).filter((n): n is TeardownNode => !!n)
        : getAssemblySequence(productId).filter((n) => n.entityType === 'component');
    const steps: TourStep[] = [];
    for (const n of nodes) {
        const s = stepFor(n, steps.length + 1, tourId);
        if (s) steps.push(s);
    }
    return { id: tourId, productId, title: `Guided tour: ${product.name}`, steps };
}

/* ---------------- Tour state machine ---------------- */

// One state machine for every tour, kept in the sector-neutral teardown module.
export { currentStep, exitTour, nextStep, previousStep, restartTour, startTour, tourProgress } from '../module/tour';
