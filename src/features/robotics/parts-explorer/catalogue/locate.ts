/**
 * Where a Parts Explorer component sits inside a Product Teardowns product.
 *
 * The product hierarchy says which node a component is; the product's CAD model says whether any
 * part of that node is drawn. A product whose model draws the component is preferred, so Locate in
 * Product can select and frame real geometry; otherwise the node is still opened in the tree.
 */

import { findNodeByEntity } from '../../product-teardowns/explorer/hierarchy';
import { getProductById } from '../../product-teardowns/explorer/queries';
import { teardownReturnHref } from '../../product-teardowns/sector/hrefs';
import { PRODUCT_MODELS } from '../../product-teardowns/sector/models';

export interface ProductLocation {
    productId: string;
    productName: string;
    nodeId: string;
    /** Number of drawn CAD parts for the node in that product (0: shown in the tree only). */
    drawnParts: number;
    href: string;
}

export function locateInProduct(componentId: string, productIds: string[]): ProductLocation | null {
    const found: ProductLocation[] = [];
    for (const productId of productIds) {
        const node = findNodeByEntity(productId, componentId);
        const product = getProductById(productId);
        if (!node || !product) continue;
        const model = PRODUCT_MODELS[productId]?.model;
        const drawnParts = model ? model.parts.filter((p) => p.shape && p.nodeId === node.nodeId).length : 0;
        found.push({ productId, productName: product.name, nodeId: node.nodeId, drawnParts, href: teardownReturnHref(productId, node.nodeId) });
    }
    return found.find((f) => f.drawnParts > 0) ?? found[0] ?? null;
}

/** Every product the component appears in, for "Found in" lists. */
export function productNames(productIds: string[]): string[] {
    return productIds.map((id) => getProductById(id)?.name).filter((n): n is string => !!n);
}
