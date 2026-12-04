import type { MachineExplodedViewConfig, ExplodedPartConfig } from '../schemas/types';
import { MACHINE_TEARDOWNS } from './machines';
import { EXPLORER_COMPONENTS } from '../../parts-explorer/data/components';
import { INTERNAL_PARTS } from '../../parts-explorer/data/internalParts';

const compNameMap = new Map(EXPLORER_COMPONENTS.map((c) => [c.id, c.name]));

export const MACHINE_EXPLODED_VIEWS: MachineExplodedViewConfig[] = MACHINE_TEARDOWNS.map((td) => {
    const parts: ExplodedPartConfig[] = [];

    for (const sm of td.subsystemMappings) {
        for (const compId of sm.componentIds) {
            const internalChildren = INTERNAL_PARTS.filter((p) => p.componentId === compId);
            parts.push({
                partId: compId,
                displayLabel: compNameMap.get(compId) ?? compId,
                assemblyGroup: sm.subsystemId,
                parentAssembly: `${td.machineId}/${sm.subsystemId}`,
                childAssemblies: internalChildren.map((ip) => ip.id),
                transformStatus: 'pending',
                visibilityStatus: 'visible',
            });

            for (const ip of internalChildren) {
                parts.push({
                    partId: ip.id,
                    displayLabel: ip.name,
                    assemblyGroup: compId,
                    parentAssembly: compId,
                    childAssemblies: [],
                    transformStatus: 'pending',
                    visibilityStatus: 'visible',
                });
            }
        }
    }

    return {
        machineId: td.machineId,
        status: 'pending',
        note: 'Exploded-view positions/rotations are pending validated 3D CAD/glTF model alignment; no fabricated coordinates.',
        parts,
    };
});
