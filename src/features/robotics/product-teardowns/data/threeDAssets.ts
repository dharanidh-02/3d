import type { Machine3DAssetMetadata } from '../schemas/types';
import { MACHINE_TEARDOWNS } from './machines';
import { INTERNAL_PARTS } from '../../parts-explorer/data/internalParts';

const HIGH_PRIORITY_MACHINES = new Set(['M1', 'M2', 'M4', 'M6', 'M7', 'M8', 'M9', 'M10', 'M14']);

export const MACHINE_3D_ASSETS: Machine3DAssetMetadata[] = MACHINE_TEARDOWNS.map((td) => {
    const componentIds = Array.from(
        new Set(td.subsystemMappings.flatMap((sm) => sm.componentIds))
    );
    const internalPartIds = INTERNAL_PARTS.filter((p) =>
        componentIds.includes(p.componentId)
    ).map((p) => p.id);

    const availability = HIGH_PRIORITY_MACHINES.has(td.machineId) ? 'Required' : 'Under Research';

    return {
        machineId: td.machineId,
        assetId: `asset-${td.machineId.toLowerCase()}`,
        availability,
        assetSource: 'Generic unbranded 3D assembly (pending CAD / glTF / URDF asset pipeline)',
        supportedFormats: ['glTF', 'URDF'],
        modelHierarchy: [
            td.machineId,
            ...td.subsystemMappings.map((sm) => `${td.machineId}/${sm.subsystemId}`),
        ],
        coordinateSystem: 'Right-handed Z-up (URDF) / Y-up (glTF)',
        units: 'metres / radians',
        scaleInfo: '1:1 physical scale (pending validated mesh)',
        assemblyMetadata: `${td.subsystemMappings.length} subsystems, ${componentIds.length} mapped components`,
        explodedViewMetadata:
            internalPartIds.length > 0
                ? `Exploded-view config prepared (${internalPartIds.length} internal parts, transforms pending)`
                : 'Subsystem-level explode config prepared (transforms pending)',
        componentIds,
        internalPartIds,
        validationStatus: 'Pending',
    };
});
