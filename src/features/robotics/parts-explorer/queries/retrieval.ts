import type {
    ComponentFamily,
    KnowledgeDataset,
    MachineRecord,
    SubsystemRecord,
} from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type {
    IndustryMapDataset,
    SystemRecord,
    IndustryWorkflowRecord,
    IndustryRoleProfile,
} from '../../industry-map/schemas/types';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../../industry-map/relationships/engine';
import {
    getComponentsByIndustry as f2GetComponentsByIndustry,
    getSystemById,
} from '../../industry-map/queries/retrieval';
import type {
    PartsExplorerDataset,
    ExplorerComponentRecord,
    ComponentCategoryRecord,
    ComponentFamilyRecord,
    InternalPartRecord,
    ComponentSpecificationProfile,
    OperatingParameterRecord,
    ComponentFailureRecord,
    CompleteComponentKnowledge,
} from '../schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../relationships/engine';

const defaultParts = DEFAULT_PARTS_EXPLORER_DATASET;
const defaultKnowledge = DEFAULT_KNOWLEDGE_DATASET;
const defaultMap = DEFAULT_INDUSTRY_MAP_DATASET;

export function getAllComponents(
    partsDataset: PartsExplorerDataset = defaultParts
): ExplorerComponentRecord[] {
    return partsDataset.components;
}

export function getComponentById(
    componentId: string,
    partsDataset: PartsExplorerDataset = defaultParts
): ExplorerComponentRecord | undefined {
    return partsDataset.components.find((c) => c.id === componentId);
}

export function getAllCategories(
    partsDataset: PartsExplorerDataset = defaultParts
): ComponentCategoryRecord[] {
    return partsDataset.categories;
}

export function getAllFamilies(
    partsDataset: PartsExplorerDataset = defaultParts
): ComponentFamilyRecord[] {
    return partsDataset.families;
}

export function getComponentsByCategory(
    categoryId: string,
    partsDataset: PartsExplorerDataset = defaultParts
): ExplorerComponentRecord[] {
    return partsDataset.components.filter((c) => c.categoryId === categoryId);
}

export function getComponentsByFamily(
    familyId: ComponentFamily | string,
    partsDataset: PartsExplorerDataset = defaultParts
): ExplorerComponentRecord[] {
    return partsDataset.components.filter((c) => c.familyId === familyId);
}

export function getComponentsBySubsystem(
    subsystemId: string,
    partsDataset: PartsExplorerDataset = defaultParts,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): ExplorerComponentRecord[] {
    const sub = knowledgeDataset.subsystems.find((s) => s.id === subsystemId);
    const subSet = new Set(sub?.componentIds ?? []);
    return partsDataset.components.filter(
        (c) => subSet.has(c.id) || c.base.connections.parentSubsystemIds.includes(subsystemId)
    );
}

export function getComponentsByMachine(
    machineId: string,
    partsDataset: PartsExplorerDataset = defaultParts,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): ExplorerComponentRecord[] {
    const machine = knowledgeDataset.machines.find((m) => m.id === machineId);
    const machineSet = new Set(machine?.componentIds ?? []);
    return partsDataset.components.filter(
        (c) =>
            machineSet.has(c.id) ||
            c.base.connections.compatibleMachineIds.includes(machineId as MachineRecord['id'])
    );
}

export function getComponentsByIndustry(
    industryId: string,
    partsDataset: PartsExplorerDataset = defaultParts,
    mapDataset: IndustryMapDataset = defaultMap,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): ExplorerComponentRecord[] {
    const f2Ids = new Set(
        f2GetComponentsByIndustry(industryId, mapDataset, knowledgeDataset).map((c) => c.id)
    );
    return partsDataset.components.filter((c) => f2Ids.has(c.id));
}

export function getComponentsBySystem(
    systemId: string,
    partsDataset: PartsExplorerDataset = defaultParts,
    mapDataset: IndustryMapDataset = defaultMap
): ExplorerComponentRecord[] {
    const sys = getSystemById(systemId, mapDataset);
    if (!sys) return [];
    const compSet = new Set(sys.componentIds);
    return partsDataset.components.filter((c) => compSet.has(c.id));
}

export function getComponentInternalParts(
    componentId: string,
    partsDataset: PartsExplorerDataset = defaultParts
): InternalPartRecord[] {
    return partsDataset.internalParts.filter((p) => p.componentId === componentId);
}

export function getConnectedComponents(
    componentId: string,
    partsDataset: PartsExplorerDataset = defaultParts
): ExplorerComponentRecord[] {
    const comp = getComponentById(componentId, partsDataset);
    if (!comp) return [];
    const peerIds = new Set(comp.base.connections.connectedComponentIds);
    return partsDataset.components.filter((c) => peerIds.has(c.id));
}

export function getComponentSpecifications(
    componentId: string,
    partsDataset: PartsExplorerDataset = defaultParts
): ComponentSpecificationProfile | undefined {
    return partsDataset.specifications.find((s) => s.componentId === componentId);
}

export function getComponentParameters(
    componentId: string,
    partsDataset: PartsExplorerDataset = defaultParts
): OperatingParameterRecord[] {
    return partsDataset.parameters.filter((p) => p.relatedComponentIds.includes(componentId));
}

export function getComponentFailures(
    componentId: string,
    partsDataset: PartsExplorerDataset = defaultParts
): ComponentFailureRecord[] {
    return partsDataset.failures.filter((f) => f.affectedComponentIds.includes(componentId));
}

export function getComponentWorkflows(
    componentId: string,
    mapDataset: IndustryMapDataset = defaultMap
): IndustryWorkflowRecord[] {
    return mapDataset.workflows.filter((w) => w.requiredComponentIds.includes(componentId));
}

export function getComponentRoles(
    componentId: string,
    partsDataset: PartsExplorerDataset = defaultParts,
    mapDataset: IndustryMapDataset = defaultMap
): IndustryRoleProfile[] {
    const comp = getComponentById(componentId, partsDataset);
    const directRoles = new Set(comp?.base.relatedRoleIds ?? []);
    return mapDataset.roles.filter((r) => directRoles.has(r.id));
}

export function getCompleteComponentKnowledge(
    componentId: string,
    partsDataset: PartsExplorerDataset = defaultParts,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge,
    mapDataset: IndustryMapDataset = defaultMap
): CompleteComponentKnowledge | undefined {
    const component = getComponentById(componentId, partsDataset);
    if (!component) return undefined;

    const category = partsDataset.categories.find((c) => c.id === component.categoryId);
    const family = partsDataset.families.find((f) => f.id === component.familyId);
    const internalParts = getComponentInternalParts(componentId, partsDataset);
    const specifications = getComponentSpecifications(componentId, partsDataset);
    const parameters = getComponentParameters(componentId, partsDataset);
    const connectedComponents = getConnectedComponents(componentId, partsDataset);

    const compatMachineIds = new Set<string>(component.base.connections.compatibleMachineIds);
    const machines: MachineRecord[] = knowledgeDataset.machines.filter(
        (m) => compatMachineIds.has(m.id) || m.componentIds.includes(componentId)
    );

    const parentSubIds = new Set(component.base.connections.parentSubsystemIds);
    const subsystems: SubsystemRecord[] = knowledgeDataset.subsystems.filter(
        (s) => parentSubIds.has(s.id) || s.componentIds.includes(componentId)
    );

    const systems: SystemRecord[] = mapDataset.systems.filter((s) =>
        s.componentIds.includes(componentId)
    );
    const failures = getComponentFailures(componentId, partsDataset);
    const workflows = getComponentWorkflows(componentId, mapDataset);
    const roles = getComponentRoles(componentId, partsDataset, mapDataset);
    const learning = partsDataset.learningProfiles.find((l) => l.componentId === componentId);
    const threeDReadiness = partsDataset.threeDMetadata.find((m) => m.componentId === componentId);

    return {
        component,
        category,
        family,
        internalParts,
        specifications,
        parameters,
        connectedComponents,
        machines,
        subsystems,
        systems,
        failures,
        workflows,
        roles,
        learning,
        threeDReadiness,
        sources: component.base.sources,
    };
}
