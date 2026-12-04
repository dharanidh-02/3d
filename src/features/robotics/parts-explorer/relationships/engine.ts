import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { IndustryMapDataset } from '../../industry-map/schemas/types';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../../industry-map/relationships/engine';
import type {
    PartsExplorerDataset,
    PartsExplorerEdge,
    PartsExplorerEntityKind,
    PartsExplorerRelationshipType,
} from '../schemas/types';
import { COMPONENT_FAMILIES } from '../data/families';
import { COMPONENT_CATEGORIES } from '../data/categories';
import { EXPLORER_COMPONENTS } from '../data/components';
import { INTERNAL_PARTS } from '../data/internalParts';
import { COMPONENT_SPECIFICATIONS } from '../data/specifications';
import { OPERATING_PARAMETERS } from '../data/parameters';
import { COMPONENT_FAILURES } from '../data/failures';
import { COMPONENT_LEARNING_PROFILES } from '../data/learning';
import { THREE_D_READINESS_METADATA } from '../data/threeDReadiness';

export const DEFAULT_PARTS_EXPLORER_DATASET: PartsExplorerDataset = {
    families: COMPONENT_FAMILIES,
    categories: COMPONENT_CATEGORIES,
    components: EXPLORER_COMPONENTS,
    internalParts: INTERNAL_PARTS,
    specifications: COMPONENT_SPECIFICATIONS,
    parameters: OPERATING_PARAMETERS,
    failures: COMPONENT_FAILURES,
    learningProfiles: COMPONENT_LEARNING_PROFILES,
    threeDMetadata: THREE_D_READINESS_METADATA,
};

/**
 * Builds the deduplicated Parts Explorer relationship graph across all 13 edge types,
 * integrating Feature 1 (machines, subsystems, industries) and Feature 2 (systems, workflows, roles).
 */
export function buildPartsExplorerEdges(
    partsDataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    mapDataset: IndustryMapDataset = DEFAULT_INDUSTRY_MAP_DATASET
): PartsExplorerEdge[] {
    const edges: PartsExplorerEdge[] = [];
    const seen = new Set<string>();

    const add = (
        type: PartsExplorerRelationshipType,
        fromKind: PartsExplorerEntityKind,
        fromId: string,
        toKind: PartsExplorerEntityKind,
        toId: string
    ) => {
        const key = `${type}:${fromKind}:${fromId}->${toKind}:${toId}`;
        if (seen.has(key)) return;
        seen.add(key);
        edges.push({ id: key, type, fromKind, fromId, toKind, toId });
    };

    const machineIndustryMap = new Map<string, string[]>();
    for (const m of knowledgeDataset.machines) {
        machineIndustryMap.set(m.id, m.industryIds);
    }

    for (const comp of partsDataset.components) {
        add('COMPONENT_CATEGORY', 'component', comp.id, 'category', comp.categoryId);
        add('COMPONENT_FAMILY', 'component', comp.id, 'family', comp.familyId);

        for (const subId of comp.base.connections.parentSubsystemIds) {
            add('COMPONENT_SUBSYSTEM', 'component', comp.id, 'subsystem', subId);
        }
        for (const machineId of comp.base.connections.compatibleMachineIds) {
            add('COMPONENT_MACHINE', 'component', comp.id, 'machine', machineId);
            for (const indId of machineIndustryMap.get(machineId) ?? []) {
                add('COMPONENT_INDUSTRY', 'component', comp.id, 'industry', indId);
            }
        }
        for (const peerId of comp.base.connections.connectedComponentIds) {
            add('COMPONENT_CONNECTED_COMPONENT', 'component', comp.id, 'component', peerId);
        }
        for (const roleId of comp.base.relatedRoleIds) {
            add('COMPONENT_ROLE', 'component', comp.id, 'role', roleId);
        }
    }

    for (const part of partsDataset.internalParts) {
        add('COMPONENT_INTERNAL_PART', 'component', part.componentId, 'internal-part', part.id);
    }

    for (const param of partsDataset.parameters) {
        for (const compId of param.relatedComponentIds) {
            add('COMPONENT_PARAMETER', 'component', compId, 'parameter', param.id);
        }
    }

    for (const fail of partsDataset.failures) {
        for (const compId of fail.affectedComponentIds) {
            add('COMPONENT_FAILURE', 'component', compId, 'failure', fail.id);
        }
    }

    for (const sys of mapDataset.systems) {
        for (const compId of sys.componentIds) {
            add('COMPONENT_SYSTEM', 'component', compId, 'system', sys.id);
        }
        for (const indId of sys.industryIds) {
            for (const compId of sys.componentIds) {
                add('COMPONENT_INDUSTRY', 'component', compId, 'industry', indId);
            }
        }
    }

    for (const wf of mapDataset.workflows) {
        for (const compId of wf.requiredComponentIds) {
            add('COMPONENT_WORKFLOW', 'component', compId, 'workflow', wf.id);
        }
    }

    for (const profile of partsDataset.learningProfiles) {
        for (const act of profile.activities) {
            add('COMPONENT_LEARNING_ACTIVITY', 'component', profile.componentId, 'learning-activity', act.id);
        }
    }

    return edges;
}

export const PARTS_EXPLORER_EDGES: PartsExplorerEdge[] = buildPartsExplorerEdges(
    DEFAULT_PARTS_EXPLORER_DATASET,
    DEFAULT_KNOWLEDGE_DATASET,
    DEFAULT_INDUSTRY_MAP_DATASET
);

export function getComponentReverseRelationships(
    kind: PartsExplorerEntityKind,
    id: string,
    edges: PartsExplorerEdge[] = PARTS_EXPLORER_EDGES
): PartsExplorerEdge[] {
    return edges.filter((e) => e.toKind === kind && e.toId === id);
}
