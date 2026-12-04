import type {
    KnowledgeDataset,
    SubsystemRecord,
} from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { IndustryMapDataset } from '../../industry-map/schemas/types';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../../industry-map/relationships/engine';
import type {
    PartsExplorerDataset,
    ExplorerComponentRecord,
    InternalPartRecord,
    CompleteComponentKnowledge,
} from '../../parts-explorer/schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import {
    getComponentInternalParts as f3GetComponentInternalParts,
    getCompleteComponentKnowledge,
} from '../../parts-explorer/queries/retrieval';
import type {
    ProductTeardownsDataset,
    MachineTeardownRecord,
    MachineOverview,
    MachineArchitecture,
    AssemblyNode,
    MachineOperatingInformation,
    OperatingModeDefinition,
    MachineFailureMapping,
    MachineLearningActivity,
    Machine3DAssetMetadata,
    MachineExplodedViewConfig,
    CompleteMachineTeardown,
    TeardownSearchResult,
} from '../schemas/types';
import { MACHINE_TEARDOWNS } from '../data/machines';
import { OPERATING_MODES } from '../data/operatingModes';
import { MACHINE_FAILURE_MAPPINGS } from '../data/machineFailures';
import { MACHINE_LEARNING_ACTIVITIES } from '../data/learningActivities';
import { MACHINE_3D_ASSETS } from '../data/threeDAssets';
import { MACHINE_EXPLODED_VIEWS } from '../data/explodedViews';
import {
    buildAssemblyHierarchy,
    traverseMachineAssembly,
} from '../hierarchy/engine';

export const DEFAULT_PRODUCT_TEARDOWNS_DATASET: ProductTeardownsDataset = {
    machines: MACHINE_TEARDOWNS,
    operatingModes: OPERATING_MODES,
    failureMappings: MACHINE_FAILURE_MAPPINGS,
    learningActivities: MACHINE_LEARNING_ACTIVITIES,
    threeDAssets: MACHINE_3D_ASSETS,
    explodedViews: MACHINE_EXPLODED_VIEWS,
};

const defaultTd = DEFAULT_PRODUCT_TEARDOWNS_DATASET;
const defaultKnowledge = DEFAULT_KNOWLEDGE_DATASET;
const defaultMap = DEFAULT_INDUSTRY_MAP_DATASET;
const defaultParts = DEFAULT_PARTS_EXPLORER_DATASET;

export function getAllTeardownMachines(
    tdDataset: ProductTeardownsDataset = defaultTd
): MachineTeardownRecord[] {
    return tdDataset.machines;
}

export function getTeardownByMachineId(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd
): MachineTeardownRecord | undefined {
    return tdDataset.machines.find((m) => m.machineId === machineId);
}

export function getMachineOverview(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge,
    mapDataset: IndustryMapDataset = defaultMap
): MachineOverview | undefined {
    const td = getTeardownByMachineId(machineId, tdDataset);
    const machine = knowledgeDataset.machines.find((m) => m.id === machineId);
    if (!td || !machine) return undefined;

    const industries = knowledgeDataset.industries.filter((i) =>
        machine.industryIds.includes(i.id)
    );
    const systems = mapDataset.systems.filter(
        (s) => td.relatedSystemIds.includes(s.id) || s.machineIds.includes(machine.id)
    );
    const classifications = knowledgeDataset.classifications.filter((c) =>
        machine.classificationIds.includes(c.id)
    );
    const roles = mapDataset.roles.filter((r) => machine.relatedRoleIds.includes(r.id));
    const workflows = mapDataset.workflows.filter((w) => w.machineIds.includes(machine.id));

    return {
        machine,
        industries,
        systems,
        classifications,
        roles,
        workflows,
        mainOperations: td.operatingInformation.operatingSequence,
    };
}

export function getMachineArchitecture(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd
): MachineArchitecture | undefined {
    return getTeardownByMachineId(machineId, tdDataset)?.architecture;
}

export function getMachineSubsystems(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): SubsystemRecord[] {
    const td = getTeardownByMachineId(machineId, tdDataset);
    if (!td) return [];
    const subIds = new Set(td.subsystemMappings.map((sm) => sm.subsystemId));
    return knowledgeDataset.subsystems.filter((s) => subIds.has(s.id));
}

export function getMachineComponents(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd,
    partsDataset: PartsExplorerDataset = defaultParts
): ExplorerComponentRecord[] {
    const td = getTeardownByMachineId(machineId, tdDataset);
    if (!td) return [];
    const compIds = new Set(td.subsystemMappings.flatMap((sm) => sm.componentIds));
    return partsDataset.components.filter((c) => compIds.has(c.id));
}

export function getMachineAssemblyHierarchy(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge,
    partsDataset: PartsExplorerDataset = defaultParts
): AssemblyNode[] {
    const td = getTeardownByMachineId(machineId, tdDataset);
    if (!td) return [];
    const allNodes =
        tdDataset.customAssemblyNodes ??
        buildAssemblyHierarchy(tdDataset, knowledgeDataset, partsDataset);
    return traverseMachineAssembly(td.machineId, allNodes);
}

export function getSubsystemComponents(
    subsystemId: string,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge,
    partsDataset: PartsExplorerDataset = defaultParts
): ExplorerComponentRecord[] {
    const sub = knowledgeDataset.subsystems.find((s) => s.id === subsystemId);
    const subSet = new Set(sub?.componentIds ?? []);
    return partsDataset.components.filter(
        (c) => subSet.has(c.id) || c.base.connections.parentSubsystemIds.includes(subsystemId)
    );
}

export function getComponentInternalParts(
    componentId: string,
    partsDataset: PartsExplorerDataset = defaultParts
): InternalPartRecord[] {
    return f3GetComponentInternalParts(componentId, partsDataset);
}

export function getMachineOperatingInformation(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd
): MachineOperatingInformation | undefined {
    return getTeardownByMachineId(machineId, tdDataset)?.operatingInformation;
}

export function getMachineOperatingModes(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd
): OperatingModeDefinition[] {
    const td = getTeardownByMachineId(machineId, tdDataset);
    if (!td) return [];
    const modeSet = new Set(td.operatingModeIds);
    return tdDataset.operatingModes.filter((m) => modeSet.has(m.id));
}

export function getMachineFailureScenarios(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd
): MachineFailureMapping[] {
    return tdDataset.failureMappings.filter((f) => f.machineId === machineId);
}

export function getMachineLearningActivities(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd
): MachineLearningActivity[] {
    return tdDataset.learningActivities.filter((a) => a.machineId === machineId);
}

export function getMachine3DAssetMetadata(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd
): Machine3DAssetMetadata | undefined {
    return tdDataset.threeDAssets.find((a) => a.machineId === machineId);
}

export function getMachineExplodedViewConfiguration(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd
): MachineExplodedViewConfig | undefined {
    return tdDataset.explodedViews.find((e) => e.machineId === machineId);
}

export function getCompleteMachineTeardown(
    machineId: string,
    tdDataset: ProductTeardownsDataset = defaultTd,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge,
    mapDataset: IndustryMapDataset = defaultMap,
    partsDataset: PartsExplorerDataset = defaultParts
): CompleteMachineTeardown | undefined {
    const td = getTeardownByMachineId(machineId, tdDataset);
    const overview = getMachineOverview(machineId, tdDataset, knowledgeDataset, mapDataset);
    if (!td || !overview) return undefined;

    const subsystems = getMachineSubsystems(machineId, tdDataset, knowledgeDataset);
    const components = getMachineComponents(machineId, tdDataset, partsDataset);

    const componentKnowledge: CompleteComponentKnowledge[] = [];
    for (const c of components) {
        const bundle = getCompleteComponentKnowledge(
            c.id,
            partsDataset,
            knowledgeDataset,
            mapDataset
        );
        if (bundle) componentKnowledge.push(bundle);
    }

    const compIdSet = new Set(components.map((c) => c.id));
    const internalParts = partsDataset.internalParts.filter((ip) => compIdSet.has(ip.componentId));
    const assemblyHierarchy = getMachineAssemblyHierarchy(
        machineId,
        tdDataset,
        knowledgeDataset,
        partsDataset
    );
    const operatingModes = getMachineOperatingModes(machineId, tdDataset);
    const failureScenarios = getMachineFailureScenarios(machineId, tdDataset);
    const learningActivities = getMachineLearningActivities(machineId, tdDataset);
    const threeDAssetMetadata = getMachine3DAssetMetadata(machineId, tdDataset);
    const explodedViewConfig = getMachineExplodedViewConfiguration(machineId, tdDataset);

    return {
        overview,
        architecture: td.architecture,
        subsystems,
        components,
        componentKnowledge,
        internalParts,
        assemblyHierarchy,
        operatingInformation: td.operatingInformation,
        operatingModes,
        failureScenarios,
        learningActivities,
        threeDAssetMetadata,
        explodedViewConfig,
        sources: td.sources,
    };
}

export function searchMachineTeardowns(
    query: string,
    tdDataset: ProductTeardownsDataset = defaultTd,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge,
    partsDataset: PartsExplorerDataset = defaultParts
): TeardownSearchResult[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const results: TeardownSearchResult[] = [];
    const compNameMap = new Map(partsDataset.components.map((c) => [c.id, c.name.toLowerCase()]));

    for (const td of tdDataset.machines) {
        const machine = knowledgeDataset.machines.find((m) => m.id === td.machineId);
        if (!machine) continue;

        let score = 0;
        const matchedFields: string[] = [];

        if (machine.id.toLowerCase() === q) {
            score += 15;
            matchedFields.push('machineId');
        }
        if (machine.name.toLowerCase().includes(q)) {
            score += 8;
            matchedFields.push('name');
        }
        if (machine.description.toLowerCase().includes(q) || machine.purpose.toLowerCase().includes(q)) {
            score += 4;
            matchedFields.push('description');
        }
        if (td.architecture.mainAssembly.toLowerCase().includes(q)) {
            score += 3;
            matchedFields.push('architecture');
        }
        const compIds = td.subsystemMappings.flatMap((sm) => sm.componentIds);
        if (
            compIds.some(
                (id) => id.toLowerCase().includes(q) || (compNameMap.get(id) ?? '').includes(q)
            )
        ) {
            score += 3;
            matchedFields.push('components');
        }
        if (
            tdDataset.failureMappings.some(
                (f) => f.machineId === td.machineId && f.failureName.toLowerCase().includes(q)
            )
        ) {
            score += 2;
            matchedFields.push('failures');
        }

        if (score > 0) {
            results.push({ machine, matchedFields, score });
        }
    }

    return results.sort((a, b) => b.score - a.score || a.machine.id.localeCompare(b.machine.id));
}
