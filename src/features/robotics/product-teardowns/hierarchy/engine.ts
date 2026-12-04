import type { KnowledgeDataset, MachineId } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { PartsExplorerDataset } from '../../parts-explorer/schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import type { AssemblyNode, ProductTeardownsDataset } from '../schemas/types';

/**
 * Dynamically builds the complete Machine -> Subsystem -> Component -> Internal Part
 * assembly hierarchy for all teardown machines without duplicating entity definitions.
 */
export function buildAssemblyHierarchy(
    teardownDataset: Pick<ProductTeardownsDataset, 'machines'>,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    partsDataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET
): AssemblyNode[] {
    const nodes: AssemblyNode[] = [];

    const machineMap = new Map(knowledgeDataset.machines.map((m) => [m.id, m]));
    const subMap = new Map(knowledgeDataset.subsystems.map((s) => [s.id, s]));
    const compMap = new Map(partsDataset.components.map((c) => [c.id, c]));

    for (const td of teardownDataset.machines) {
        const machineRec = machineMap.get(td.machineId);
        const machineNodeId = `${td.machineId}`;
        const subNodeIds: string[] = [];

        td.subsystemMappings.forEach((sm, sIdx) => {
            const subRec = subMap.get(sm.subsystemId);
            const subNodeId = `${td.machineId}::${sm.subsystemId}`;
            subNodeIds.push(subNodeId);

            const compNodeIds: string[] = [];
            sm.componentIds.forEach((compId, cIdx) => {
                const compRec = compMap.get(compId);
                const compNodeId = `${td.machineId}::${sm.subsystemId}::${compId}`;
                compNodeIds.push(compNodeId);

                const internalParts = partsDataset.internalParts.filter(
                    (ip) => ip.componentId === compId
                );
                const ipNodeIds: string[] = [];

                internalParts.forEach((ip, ipIdx) => {
                    const ipNodeId = `${compNodeId}::${ip.id}`;
                    ipNodeIds.push(ipNodeId);
                    nodes.push({
                        nodeId: ipNodeId,
                        entityId: ip.id,
                        entityType: 'internal-part',
                        parentNodeId: compNodeId,
                        childNodeIds: [],
                        displayName: ip.name,
                        assemblyOrder: ipIdx + 1,
                        threeDAssetRef: `model-${compId}/${ip.id}`,
                        sources: ip.sources,
                    });
                });

                nodes.push({
                    nodeId: compNodeId,
                    entityId: compId,
                    entityType: 'component',
                    parentNodeId: subNodeId,
                    childNodeIds: ipNodeIds,
                    displayName: compRec?.name ?? compId,
                    assemblyOrder: cIdx + 1,
                    threeDAssetRef: `model-${compId}`,
                    sources: compRec?.base.sources ?? td.sources,
                });
            });

            nodes.push({
                nodeId: subNodeId,
                entityId: sm.subsystemId,
                entityType: 'subsystem',
                parentNodeId: machineNodeId,
                childNodeIds: compNodeIds,
                displayName: subRec?.name ?? sm.subsystemId,
                assemblyOrder: sIdx + 1,
                sources: subRec?.sources ?? td.sources,
            });
        });

        nodes.push({
            nodeId: machineNodeId,
            entityId: td.machineId,
            entityType: 'machine',
            parentNodeId: null,
            childNodeIds: subNodeIds,
            displayName: machineRec?.name ?? td.machineId,
            assemblyOrder: 1,
            threeDAssetRef: `asset-${td.machineId.toLowerCase()}`,
            sources: td.sources,
        });
    }

    return nodes;
}

export function getChildAssemblyNodes(nodeId: string, nodes: AssemblyNode[]): AssemblyNode[] {
    return nodes
        .filter((n) => n.parentNodeId === nodeId)
        .sort((a, b) => a.assemblyOrder - b.assemblyOrder);
}

export function getParentAssemblyNode(
    nodeId: string,
    nodes: AssemblyNode[]
): AssemblyNode | undefined {
    const current = nodes.find((n) => n.nodeId === nodeId);
    if (!current || !current.parentNodeId) return undefined;
    return nodes.find((n) => n.nodeId === current.parentNodeId);
}

export function traverseMachineAssembly(
    machineId: MachineId,
    nodes: AssemblyNode[]
): AssemblyNode[] {
    const root = nodes.find((n) => n.nodeId === machineId && n.entityType === 'machine');
    if (!root) return [];

    const ordered: AssemblyNode[] = [];
    const visited = new Set<string>();

    const visit = (node: AssemblyNode) => {
        if (visited.has(node.nodeId)) return;
        visited.add(node.nodeId);
        ordered.push(node);
        for (const child of getChildAssemblyNodes(node.nodeId, nodes)) {
            visit(child);
        }
    };

    visit(root);
    return ordered;
}
