import type {
    IndustryRecord,
    DomainRecord,
    ClassificationRecord,
    MachineRecord,
    SubsystemRecord,
    ComponentRecord,
    FailureRecord,
    KnowledgeDataset,
} from '../../knowledge/schemas/types';
import {
    getAllIndustries,
    getIndustryById,
    getDomainsByIndustry as f1GetDomainsByIndustry,
    getAllClassifications,
    getAllMachines,
    getAllSubsystems,
    getAllComponents,
    getAllFailures,
} from '../../knowledge/index/queries';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type {
    IndustryMapDataset,
    IndustryMapEdge,
    IndustryOverview,
    SystemRecord,
    IndustryWorkflowRecord,
    LifecycleStageRecord,
    IndustryRoleProfile,
    CareerSkillRecord,
    ThirteenStepMapping,
    CompleteIndustryPath,
    SystemEngineeringPath,
    IndustryMapSearchResult,
} from '../schemas/types';
import {
    DEFAULT_INDUSTRY_MAP_DATASET,
    INDUSTRY_MAP_EDGES,
    getRelationshipsForNode,
} from '../relationships/engine';

const defaultMap = DEFAULT_INDUSTRY_MAP_DATASET;
const defaultKnowledge = DEFAULT_KNOWLEDGE_DATASET;

function uniqueById<T extends { id: string }>(items: T[]): T[] {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const item of items) {
        if (!seen.has(item.id)) {
            seen.add(item.id);
            out.push(item);
        }
    }
    return out;
}

export function getIndustryMap(
    mapDataset: IndustryMapDataset = defaultMap,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
) {
    return {
        industries: getAllIndustries(knowledgeDataset),
        domains: knowledgeDataset.domains,
        classifications: getAllClassifications(knowledgeDataset),
        systems: mapDataset.systems,
        machines: getAllMachines(knowledgeDataset),
        lifecycleStages: mapDataset.lifecycleStages,
        workflows: mapDataset.workflows,
        roles: mapDataset.roles,
        skills: mapDataset.skills,
        mappings: mapDataset.mappings,
    };
}

export function getDomainsByIndustry(
    industryId: string,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): DomainRecord[] {
    return f1GetDomainsByIndustry(industryId, knowledgeDataset);
}

export function getClassificationsByIndustry(
    industryId: string,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): ClassificationRecord[] {
    const industry = getIndustryById(industryId, knowledgeDataset);
    if (!industry) return [];
    const domainIds = new Set(industry.relevantDomainIds);
    const directIds = new Set(industry.relatedClassificationIds);
    return getAllClassifications(knowledgeDataset).filter(
        (c) => directIds.has(c.id) || domainIds.has(c.domainId)
    );
}

export function getSystemsByIndustry(
    industryId: string,
    mapDataset: IndustryMapDataset = defaultMap
): SystemRecord[] {
    return mapDataset.systems.filter((s) => s.industryIds.includes(industryId));
}

export function getSystemById(
    systemId: string,
    mapDataset: IndustryMapDataset = defaultMap
): SystemRecord | undefined {
    return mapDataset.systems.find((s) => s.id === systemId);
}

export function getMachinesBySystem(
    systemId: string,
    mapDataset: IndustryMapDataset = defaultMap,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): MachineRecord[] {
    const sys = getSystemById(systemId, mapDataset);
    if (!sys) return [];
    const ids = new Set(sys.machineIds);
    return getAllMachines(knowledgeDataset).filter((m) => ids.has(m.id));
}

export function getMachinesByIndustry(
    industryId: string,
    mapDataset: IndustryMapDataset = defaultMap,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): MachineRecord[] {
    const industry = getIndustryById(industryId, knowledgeDataset);
    if (!industry) return [];
    const ids = new Set<string>(industry.typicalMachineIds);
    for (const sys of getSystemsByIndustry(industryId, mapDataset)) {
        for (const mId of sys.machineIds) ids.add(mId);
    }
    return getAllMachines(knowledgeDataset).filter(
        (m) => ids.has(m.id) || m.industryIds.includes(industryId)
    );
}

export function getComponentsByIndustry(
    industryId: string,
    mapDataset: IndustryMapDataset = defaultMap,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): ComponentRecord[] {
    const machines = getMachinesByIndustry(industryId, mapDataset, knowledgeDataset);
    if (machines.length === 0) return [];
    const compIds = new Set<string>();
    for (const m of machines) {
        for (const cId of m.componentIds) compIds.add(cId);
    }
    for (const sys of getSystemsByIndustry(industryId, mapDataset)) {
        for (const cId of sys.componentIds) compIds.add(cId);
    }
    return getAllComponents(knowledgeDataset).filter((c) => compIds.has(c.id));
}

export function getWorkflowsByIndustry(
    industryId: string,
    mapDataset: IndustryMapDataset = defaultMap
): IndustryWorkflowRecord[] {
    const sysIds = new Set(getSystemsByIndustry(industryId, mapDataset).map((s) => s.id));
    return mapDataset.workflows.filter(
        (w) => w.industryIds.includes(industryId) || w.systemIds.some((id) => sysIds.has(id))
    );
}

export function getLifecycleStages(
    mapDataset: IndustryMapDataset = defaultMap
): LifecycleStageRecord[] {
    return [...mapDataset.lifecycleStages].sort((a, b) => a.order - b.order);
}

export function getRolesByIndustry(
    industryId: string,
    mapDataset: IndustryMapDataset = defaultMap
): IndustryRoleProfile[] {
    const sysIds = new Set(getSystemsByIndustry(industryId, mapDataset).map((s) => s.id));
    return mapDataset.roles.filter(
        (r) => r.industryIds.includes(industryId) || r.systemIds.some((id) => sysIds.has(id))
    );
}

export function getSkillsByRole(
    roleId: string,
    mapDataset: IndustryMapDataset = defaultMap
): CareerSkillRecord[] {
    const role = mapDataset.roles.find((r) => r.id === roleId);
    const roleSkillIds = new Set(role?.careerSkillIds ?? []);
    return mapDataset.skills.filter(
        (s) => s.roleIds.includes(roleId) || roleSkillIds.has(s.id)
    );
}

export function getIndustryRelationships(
    industryId: string,
    edges: IndustryMapEdge[] = INDUSTRY_MAP_EDGES
): IndustryMapEdge[] {
    return getRelationshipsForNode('industry', industryId, edges);
}

export function getIndustryOverview(
    industryId: string,
    mapDataset: IndustryMapDataset = defaultMap,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): IndustryOverview | undefined {
    const industry = getIndustryById(industryId, knowledgeDataset);
    if (!industry) return undefined;

    const domains = getDomainsByIndustry(industryId, knowledgeDataset);
    const classifications = getClassificationsByIndustry(industryId, knowledgeDataset);
    const systems = getSystemsByIndustry(industryId, mapDataset);
    const machines = getMachinesByIndustry(industryId, mapDataset, knowledgeDataset);
    const components = getComponentsByIndustry(industryId, mapDataset, knowledgeDataset);
    const workflows = getWorkflowsByIndustry(industryId, mapDataset);
    const roles = getRolesByIndustry(industryId, mapDataset);

    const roleIds = new Set(roles.map((r) => r.id));
    const skills = uniqueById(
        mapDataset.skills.filter((s) => s.roleIds.some((rId) => roleIds.has(rId)))
    );

    return {
        industry,
        domains,
        classifications,
        systems,
        machines,
        components,
        workflows,
        roles,
        skills,
    };
}

export function getCompleteIndustryPath(
    industryId: string,
    mapDataset: IndustryMapDataset = defaultMap,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): CompleteIndustryPath | undefined {
    const overview = getIndustryOverview(industryId, mapDataset, knowledgeDataset);
    if (!overview) return undefined;

    const subIds = new Set<string>();
    for (const m of overview.machines) {
        for (const sId of m.subsystemIds) subIds.add(sId);
    }
    for (const sys of overview.systems) {
        for (const sId of sys.subsystemIds) subIds.add(sId);
    }
    const subsystems: SubsystemRecord[] = getAllSubsystems(knowledgeDataset).filter((s) =>
        subIds.has(s.id)
    );

    const thirteenStepMappings: ThirteenStepMapping[] = mapDataset.mappings.filter(
        (m) => m.industryId === industryId
    );

    return {
        ...overview,
        subsystems,
        thirteenStepMappings,
    };
}

export function getSystemEngineeringPath(
    systemId: string,
    mapDataset: IndustryMapDataset = defaultMap,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): SystemEngineeringPath | undefined {
    const system = getSystemById(systemId, mapDataset);
    if (!system) return undefined;

    const industries: IndustryRecord[] = getAllIndustries(knowledgeDataset).filter((i) =>
        system.industryIds.includes(i.id)
    );
    const domains: DomainRecord[] = knowledgeDataset.domains.filter((d) =>
        system.domainIds.includes(d.id)
    );
    const classifications: ClassificationRecord[] = getAllClassifications(knowledgeDataset).filter(
        (c) => system.classificationIds.includes(c.id)
    );

    const allMachines = getAllMachines(knowledgeDataset);
    const primarySet = new Set<string>(system.primaryMachineIds);
    const supportingSet = new Set<string>(system.supportingMachineIds);
    const primaryMachines = allMachines.filter((m) => primarySet.has(m.id));
    const supportingMachines = allMachines.filter((m) => supportingSet.has(m.id));

    const subSet = new Set<string>(system.subsystemIds);
    const subsystems = getAllSubsystems(knowledgeDataset).filter((s) => subSet.has(s.id));

    const compSet = new Set<string>(system.componentIds);
    const components = getAllComponents(knowledgeDataset).filter((c) => compSet.has(c.id));

    const wfSet = new Set<string>(system.workflowIds);
    const workflows = mapDataset.workflows.filter(
        (w) => wfSet.has(w.id) || w.systemIds.includes(system.id)
    );

    const roleSet = new Set<string>(system.roleIds);
    const roles = mapDataset.roles.filter(
        (r) => roleSet.has(r.id) || r.systemIds.includes(system.id)
    );

    const finalRoleIds = new Set(roles.map((r) => r.id));
    const skills = mapDataset.skills.filter((s) => s.roleIds.some((id) => finalRoleIds.has(id)));

    const machineSet = new Set<string>(system.machineIds);
    const failures: FailureRecord[] = getAllFailures(knowledgeDataset).filter((f) =>
        f.affectedMachineIds.some((mId) => machineSet.has(mId))
    );

    return {
        system,
        industries,
        domains,
        classifications,
        primaryMachines,
        supportingMachines,
        subsystems,
        components,
        workflows,
        roles,
        skills,
        failures,
    };
}

export function searchIndustryMap(
    query: string,
    mapDataset: IndustryMapDataset = defaultMap,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): IndustryMapSearchResult[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const results: IndustryMapSearchResult[] = [];

    const evaluate = (
        kind: IndustryMapSearchResult['kind'],
        id: string,
        name: string,
        description: string,
        extraText = ''
    ) => {
        const matchedFields: string[] = [];
        let score = 0;

        if (id.toLowerCase() === q) {
            score += 15;
            matchedFields.push('id');
        } else if (id.toLowerCase().includes(q)) {
            score += 5;
            matchedFields.push('id');
        }

        if (name.toLowerCase() === q) {
            score += 15;
            matchedFields.push('name');
        } else if (name.toLowerCase().includes(q)) {
            score += 6;
            matchedFields.push('name');
        }

        if (description.toLowerCase().includes(q)) {
            score += 3;
            matchedFields.push('description');
        }

        if (extraText && extraText.toLowerCase().includes(q)) {
            score += 2;
            matchedFields.push('keywords');
        }

        if (score > 0) {
            results.push({ kind, id, name, description, matchedFields, score });
        }
    };

    for (const ind of knowledgeDataset.industries) {
        evaluate('industry', ind.id, ind.name, ind.description, ind.mainApplications.join(' '));
    }
    for (const dom of knowledgeDataset.domains) {
        evaluate('domain', dom.id, dom.name, dom.description, dom.applications.join(' '));
    }
    for (const cls of knowledgeDataset.classifications) {
        evaluate('classification', cls.id, cls.name, cls.description, cls.typicalApplications.join(' '));
    }
    for (const sys of mapDataset.systems) {
        evaluate('system', sys.id, sys.name, sys.description, sys.purpose);
    }
    for (const m of knowledgeDataset.machines) {
        evaluate('machine', m.id, m.name, m.description, m.applications.join(' '));
    }
    for (const wf of mapDataset.workflows) {
        evaluate('workflow', wf.id, wf.name, wf.description, wf.toolsAndTechnologies.join(' '));
    }
    for (const r of mapDataset.roles) {
        evaluate('role', r.id, r.name, r.description, r.technicalKnowledge.join(' '));
    }
    for (const sk of mapDataset.skills) {
        evaluate('skill', sk.id, sk.name, sk.description, sk.requiredKnowledge.join(' '));
    }

    return results.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}
