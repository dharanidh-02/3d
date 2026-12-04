/**
 * Task 3 Product Teardowns: 3D asset registry.
 *
 * AUDIT RESULT: the repository contains no 3D model files (public/ is empty; no .glb, .gltf,
 * .stl, .step, .obj, .urdf or .usd file exists). Every product is therefore registered as
 * MISSING with location null. No path or URL is invented.
 *
 * To add a model: place a real GLB under public/models/, add a ProductAssetRecord to
 * REGISTERED_ASSETS with its location, licence and componentMapping, and the viewer loads it.
 * Asset status for machines reuses Feature 4 MACHINE_3D_ASSETS; nothing is duplicated.
 */

import { MACHINE_3D_ASSETS } from '../data/threeDAssets';
import { getProductHierarchy, meshNameFor } from './hierarchy';
import { TEARDOWN_PRODUCTS } from './products';
import type { AssetFormat, ProductAssetRecord, TeardownProductDefinition } from './types';

/** Formats the browser viewer can load directly. Everything else needs conversion to GLB first. */
export const BROWSER_LOADABLE_FORMATS: AssetFormat[] = ['GLB', 'glTF'];

export const ASSET_PIPELINE_NOTES: Record<AssetFormat, string> = {
    GLB: 'Loaded directly by the viewer (glTF 2.0 binary).',
    glTF: 'Loaded directly by the viewer (glTF 2.0 with external buffers and textures).',
    STEP: 'CAD exchange format. Not browser-ready: must be tessellated and exported to GLB in a CAD tool first.',
    STL: 'Single unstructured mesh with no part names. Must be split per part, named and exported to GLB.',
    OBJ: 'Mesh format with weak hierarchy support. Must be regrouped per part and exported to GLB.',
    URDF: 'Robot description (links, joints, mesh references). An engineering source: meshes must be exported to GLB; joint data can drive kinematics later.',
    USD: 'Scene description used by simulation tools. Must be exported to GLB for the browser.',
};

export function isBrowserLoadable(format: AssetFormat): boolean {
    return BROWSER_LOADABLE_FORMATS.includes(format);
}

/** Real, registered assets. Empty: none exist yet. */
export const REGISTERED_ASSETS: ProductAssetRecord[] = [];

export const ASSET_REQUIREMENTS: string[] = [
    'Format: GLB (glTF 2.0 binary), Y-up, units in metres, 1:1 physical scale.',
    'One named mesh or group per hierarchy node, named "node:<entityId>" (see componentMapping).',
    'Each part must be a separate object so it can be selected, hidden and exploded.',
    'Pivot of each part at its own centre; the assembled pose stored as the default transform.',
    'Licence must permit redistribution in a web application; record the source and licence text.',
    'Generic and unbranded unless a manufacturer licence is held (STRUCTURE.md R6).',
    'Target size under 10 MB per product for browser delivery.',
];

function missingRecord(product: TeardownProductDefinition): ProductAssetRecord {
    const feature4 = product.machineId ? MACHINE_3D_ASSETS.find((a) => a.machineId === product.machineId) : undefined;
    return {
        assetId: feature4?.assetId ?? `asset-${product.id}`,
        productId: product.id,
        format: 'GLB',
        location: null,
        source: feature4 ? `None yet. Feature 4 status: ${feature4.availability} (${feature4.assetSource}).` : 'None yet. No model has been sourced for the proof-of-concept servo motor.',
        licence: 'Not applicable: no asset.',
        units: feature4?.units ?? 'metres',
        scale: '1:1 physical scale required',
        coordinateFrame: feature4?.coordinateSystem ?? 'Right-handed, Y-up (glTF)',
        componentMapping: null,
        hierarchyReference: `getProductHierarchy('${product.id}')`,
        availability: 'missing',
        validation: 'not-applicable',
        requirements: ASSET_REQUIREMENTS,
    };
}

export function getProductAsset(productId: string, registered: ProductAssetRecord[] = REGISTERED_ASSETS): ProductAssetRecord | undefined {
    const product = TEARDOWN_PRODUCTS.find((p) => p.id === productId);
    if (!product) return undefined;
    return registered.find((a) => a.productId === productId && a.availability === 'available') ?? missingRecord(product);
}

/** The mesh names an asset for this product must contain. */
export function getRequiredMeshNames(productId: string): { meshName: string; entityId: string; name: string }[] {
    return getProductHierarchy(productId)
        .filter((n) => n.entityType === 'component' || n.entityType === 'internal-part')
        .map((n) => ({ meshName: meshNameFor(n.entityId), entityId: n.entityId, name: n.name }));
}

/** Checks a record before it is registered. An "available" asset must be genuinely usable. */
export function validateAssetRecord(record: ProductAssetRecord): string[] {
    const issues: string[] = [];
    const nodes = getProductHierarchy(record.productId);
    if (!nodes.length) issues.push(`Unknown product "${record.productId}".`);
    if (record.availability === 'missing') {
        if (record.location !== null) issues.push('A missing asset must not carry a location.');
        if (record.componentMapping !== null) issues.push('A missing asset must not carry a component mapping.');
        return issues;
    }
    if (!record.location) issues.push('An available asset needs a location.');
    else {
        if (!record.location.startsWith('/models/')) issues.push('Asset location must be a local path under /models/.');
        if (/^https?:/i.test(record.location)) issues.push('Remote URLs are not allowed.');
        const ext = record.location.split('.').pop()?.toLowerCase();
        if (ext !== record.format.toLowerCase()) issues.push(`File extension ".${ext}" does not match format ${record.format}.`);
    }
    if (!isBrowserLoadable(record.format)) issues.push(`${record.format} is not browser-loadable: ${ASSET_PIPELINE_NOTES[record.format]}`);
    if (!record.licence.trim() || /not applicable/i.test(record.licence)) issues.push('Licence information is required.');
    if (!record.source.trim()) issues.push('Source is required.');
    if (!record.componentMapping) issues.push('Component mapping is required.');
    else {
        const entityIds = new Set(nodes.map((n) => n.entityId));
        for (const [mesh, entity] of Object.entries(record.componentMapping)) {
            if (!entityIds.has(entity)) issues.push(`Mesh "${mesh}" maps to unknown entity "${entity}".`);
        }
        const mapped = new Set(Object.values(record.componentMapping));
        const unmapped = getRequiredMeshNames(record.productId).filter((r) => !mapped.has(r.entityId));
        if (unmapped.length) issues.push(`Parts without a mesh: ${unmapped.map((u) => u.entityId).join(', ')}.`);
    }
    return issues;
}

/** Resolves loaded mesh names to hierarchy node IDs. Unknown meshes are reported, not guessed. */
export function mapMeshesToNodes(productId: string, meshNames: string[], componentMapping: Record<string, string>): { byMesh: Record<string, string>; unmappedMeshes: string[] } {
    const nodes = getProductHierarchy(productId);
    const byMesh: Record<string, string> = {};
    const unmappedMeshes: string[] = [];
    for (const mesh of meshNames) {
        const entityId = componentMapping[mesh];
        const node = entityId ? nodes.find((n) => n.entityId === entityId) : undefined;
        if (node) byMesh[mesh] = node.nodeId;
        else unmappedMeshes.push(mesh);
    }
    return { byMesh, unmappedMeshes };
}

export interface MissingAssetReportEntry {
    productId: string;
    productName: string;
    assetId: string;
    requiredFormat: AssetFormat;
    requiredMeshCount: number;
    currentStatus: string;
    requirements: string[];
}

export function getMissingAssetReport(registered: ProductAssetRecord[] = REGISTERED_ASSETS): MissingAssetReportEntry[] {
    return TEARDOWN_PRODUCTS.filter((p) => getProductAsset(p.id, registered)!.availability === 'missing').map((p) => {
        const a = getProductAsset(p.id, registered)!;
        return {
            productId: p.id,
            productName: p.name,
            assetId: a.assetId,
            requiredFormat: a.format,
            requiredMeshCount: getRequiredMeshNames(p.id).length,
            currentStatus: a.source,
            requirements: a.requirements,
        };
    });
}
