/**
 * Task 2 Industry Map: retrieval, hierarchy and search services.
 *
 * Composes the new family, zone, lifecycle and application data with Features 1–2 (industries,
 * classifications, machines, subsystems, components, workflows, roles, systems), Feature 4
 * (teardowns) and Feature 5 (learning paths) by ID. No records are copied.
 */

import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { IndustryMapDataset } from '../schemas/types';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../relationships/engine';
import { MACHINE_TEARDOWNS } from '../../product-teardowns/data/machines';
import { LEARNING_PATHS } from '../../learning-paths/data/paths';
import type {
    DigitalFactoryZone,
    Evidenced,
    ExplorerSearchResult,
    IndustrialApplication,
    IndustryMapExplorerDataset,
    LifecycleStage,
    RobotFamilyRecord,
} from '../schemas/explorer';
import { INSUFFICIENT_INFORMATION } from '../schemas/explorer';
import { ROBOT_FAMILIES } from '../data/robotFamilies';
import { DIGITAL_FACTORY_ZONES, ZONE_LINKS } from '../data/digitalFactory';
import { LIFECYCLE_LINKS, ROBOT_CELL_LIFECYCLE, ROBOT_PRODUCT_LIFECYCLE } from '../data/lifecycles';
import { INDUSTRIAL_APPLICATIONS } from '../data/applications';
import { inferred, research, unverifiedText, verified } from '../data/explorerSources';
import { SCENE_NODES } from '../data/sceneGraph';
import { STAGE_LINKS } from '../data/stageLinks';

export const DEFAULT_INDUSTRY_MAP_EXPLORER_DATASET: IndustryMapExplorerDataset = {
    families: ROBOT_FAMILIES,
    zones: DIGITAL_FACTORY_ZONES,
    zoneLinks: ZONE_LINKS,
    robotLifecycle: ROBOT_PRODUCT_LIFECYCLE,
    cellLifecycle: ROBOT_CELL_LIFECYCLE,
    lifecycleLinks: LIFECYCLE_LINKS,
    applications: INDUSTRIAL_APPLICATIONS,
};

const ex = DEFAULT_INDUSTRY_MAP_EXPLORER_DATASET;
const kd = DEFAULT_KNOWLEDGE_DATASET;
const im = DEFAULT_INDUSTRY_MAP_DATASET;

const uniq = <T>(xs: T[]): T[] => [...new Set(xs)];

/* ---------------- Families ---------------- */

export function getAllRobotFamilies(dataset: IndustryMapExplorerDataset = ex): RobotFamilyRecord[] {
    return [...dataset.families].sort((a, b) => a.number - b.number);
}

export function getRobotFamilyById(familyId: string, dataset: IndustryMapExplorerDataset = ex): RobotFamilyRecord | undefined {
    return dataset.families.find((f) => f.id === familyId);
}

/** Families relevant to an industry: via the industry's classifications or its applications. */
export function getRobotFamiliesByIndustry(industryId: string, dataset: IndustryMapExplorerDataset = ex, knowledge: KnowledgeDataset = kd): RobotFamilyRecord[] {
    const industry = knowledge.industries.find((i) => i.id === industryId);
    if (!industry) return [];
    const classIds = new Set(industry.relatedClassificationIds);
    const appFamilies = new Set(dataset.applications.filter((a) => a.industryIds.includes(industryId)).flatMap((a) => a.robotFamilyIds));
    return getAllRobotFamilies(dataset).filter((f) => appFamilies.has(f.id) || f.classificationIds.some((c) => classIds.has(c)));
}

/** Detail view of a family with knowledge reused from Features 1, 2, 4 and 5. */
export function getRobotFamilyDetail(familyId: string, dataset: IndustryMapExplorerDataset = ex, knowledge: KnowledgeDataset = kd, mapData: IndustryMapDataset = im) {
    const family = getRobotFamilyById(familyId, dataset);
    if (!family) return undefined;
    const classifications = knowledge.classifications.filter((c) => family.classificationIds.includes(c.id));
    const machines = knowledge.machines.filter((m) => family.relatedMachineIds.includes(m.id));
    const roleIds = uniq(machines.flatMap((m) => m.relatedRoleIds));
    const workflowIds = uniq(machines.flatMap((m) => m.typicalWorkflowIds));
    const fromTypes = <K extends 'advantages' | 'limitations' | 'typicalApplications'>(key: K): Evidenced<string[]> =>
        classifications.length
            ? inferred(uniq(classifications.flatMap((c) => c[key])), ...classifications.flatMap((c) => c.sources).slice(0, 3))
            : { value: [INSUFFICIENT_INFORMATION], evidence: 'Generic', sources: [] };
    return {
        family,
        classifications,
        machines,
        components: knowledge.components.filter((c) => family.relatedComponentIds.includes(c.id)),
        applications: dataset.applications.filter((a) => family.applicationIds.includes(a.id)),
        zones: dataset.zones.filter((z) => family.zoneIds.includes(z.id)),
        typicalApplications: fromTypes('typicalApplications'),
        advantages: fromTypes('advantages'),
        limitations: fromTypes('limitations'),
        workflows: knowledge.workflows.filter((w) => workflowIds.includes(w.id)),
        roles: knowledge.roles.filter((r) => roleIds.includes(r.id)),
        systems: mapData.systems.filter((s) => s.classificationIds.some((c) => family.classificationIds.includes(c))),
        teardownMachineIds: MACHINE_TEARDOWNS.filter((t) => family.relatedMachineIds.includes(t.machineId)).map((t) => t.machineId),
        /** A robot family follows the robot product lifecycle; its cells follow the cell lifecycle. */
        lifecycles: family.coverage === 'research-detailed' ? ['robot-product', 'robot-cell'] : [],
    };
}

/**
 * Classification hierarchy: family → robot type (Feature 1 classification) → configuration
 * dimension → machines → applications → operating environment → industrial systems.
 */
export function getRobotClassification(dataset: IndustryMapExplorerDataset = ex, knowledge: KnowledgeDataset = kd, mapData: IndustryMapDataset = im) {
    return getAllRobotFamilies(dataset).map((family) => ({
        familyId: family.id,
        familyName: family.name,
        number: family.number,
        coverage: family.coverage,
        researchTopLevelClass: family.researchTopLevelClass.value,
        operatingEnvironment: family.operatingEnvironment,
        subtypes: family.subtypes,
        types: knowledge.classifications
            .filter((c) => family.classificationIds.includes(c.id))
            .map((c) => ({
                classificationId: c.id,
                name: c.name,
                category: c.category,
                configuration: c.dimension,
                parentId: c.parentId ?? null,
                machineIds: knowledge.machines.filter((m) => m.classificationIds.includes(c.id)).map((m) => m.id),
                applicationIds: dataset.applications.filter((a) => a.classificationIds.includes(c.id)).map((a) => a.id),
                systemIds: mapData.systems.filter((s) => s.classificationIds.includes(c.id)).map((s) => s.id),
            })),
    }));
}

/* ---------------- Digital factory ---------------- */

export function getDigitalFactoryZones(dataset: IndustryMapExplorerDataset = ex): DigitalFactoryZone[] {
    return [...dataset.zones].sort((a, b) => a.order - b.order);
}

export function getDigitalFactoryZoneById(zoneId: string, dataset: IndustryMapExplorerDataset = ex): DigitalFactoryZone | undefined {
    return dataset.zones.find((z) => z.id === zoneId);
}

export function getZoneLinks(zoneId?: string, dataset: IndustryMapExplorerDataset = ex) {
    return zoneId ? dataset.zoneLinks.filter((l) => l.fromZoneId === zoneId || l.toZoneId === zoneId) : dataset.zoneLinks;
}

export function getZonesByIndustry(industryId: string, dataset: IndustryMapExplorerDataset = ex): DigitalFactoryZone[] {
    const ids = new Set(dataset.applications.filter((a) => a.industryIds.includes(industryId)).flatMap((a) => a.zoneIds));
    return getDigitalFactoryZones(dataset).filter((z) => ids.has(z.id));
}

/* ---------------- Lifecycles ---------------- */

export function getRobotLifecycle(dataset: IndustryMapExplorerDataset = ex): LifecycleStage[] {
    return [...dataset.robotLifecycle].sort((a, b) => a.order - b.order);
}

export function getRobotCellLifecycle(dataset: IndustryMapExplorerDataset = ex): LifecycleStage[] {
    return [...dataset.cellLifecycle].sort((a, b) => a.order - b.order);
}

export function getLifecycleStageById(stageId: string, dataset: IndustryMapExplorerDataset = ex): LifecycleStage | undefined {
    return [...dataset.robotLifecycle, ...dataset.cellLifecycle].find((s) => s.id === stageId);
}

/** Stage detail: inputs are the previous stage's key outputs (Inferred from the source order). */
export function getLifecycleStageDetail(stageId: string, dataset: IndustryMapExplorerDataset = ex, knowledge: KnowledgeDataset = kd) {
    const stage = getLifecycleStageById(stageId, dataset);
    if (!stage) return undefined;
    const list = stage.lifecycle === 'robot-product' ? getRobotLifecycle(dataset) : getRobotCellLifecycle(dataset);
    const idx = list.findIndex((s) => s.id === stageId);
    const prev = idx > 0 ? list[idx - 1] : undefined;
    return {
        stage,
        previous: prev ?? null,
        next: list[idx + 1] ?? null,
        // The §6.1 delivery table gives a stage's own inputs; otherwise they are the previous stage's outputs.
        inputs: stage.delivery ? verified(stage.delivery.inputs, research('§6.1', stage.delivery.page)) : prev ? inferred(prev.keyOutputs, ...prev.sources) : unverifiedText(),
        roles: knowledge.roles.filter((r) => stage.roleIds.includes(r.id)),
        machines: knowledge.machines.filter((m) => stage.relatedMachineIds.includes(m.id)),
        components: knowledge.components.filter((c) => stage.relatedComponentIds.includes(c.id)),
        /** Platform mapping of the stage to learning modules and glossary terms (Inferred). */
        links: STAGE_LINKS[stage.id] ?? { moduleIds: [], glossaryIds: [] },
        linkedStages: dataset.lifecycleLinks
            .filter((l) => l.robotStageId === stageId || l.cellStageId === stageId)
            .map((l) => ({ link: l, stage: getLifecycleStageById(l.robotStageId === stageId ? l.cellStageId : l.robotStageId, dataset)! })),
    };
}

/* ---------------- Applications ---------------- */

export function getIndustrialApplications(dataset: IndustryMapExplorerDataset = ex): IndustrialApplication[] {
    return dataset.applications;
}

export function getApplicationById(applicationId: string, dataset: IndustryMapExplorerDataset = ex): IndustrialApplication | undefined {
    return dataset.applications.find((a) => a.id === applicationId);
}

export function getApplicationsByIndustry(industryId: string, dataset: IndustryMapExplorerDataset = ex): IndustrialApplication[] {
    return dataset.applications.filter((a) => a.industryIds.includes(industryId));
}

export function getApplicationsByRobotFamily(familyId: string, dataset: IndustryMapExplorerDataset = ex): IndustrialApplication[] {
    return dataset.applications.filter((a) => a.robotFamilyIds.includes(familyId));
}

/** Robots (Feature 1 machines) used for an application, with their robot types. */
export function getRobotsByApplication(applicationId: string, dataset: IndustryMapExplorerDataset = ex, knowledge: KnowledgeDataset = kd) {
    const app = getApplicationById(applicationId, dataset);
    if (!app) return [];
    return knowledge.machines
        .filter((m) => app.machineIds.includes(m.id))
        .map((m) => ({ machine: m, robotTypeIds: m.classificationIds.filter((c) => app.classificationIds.includes(c)) }));
}

/** Full chain for one application: industry → application → family → type → machine → subsystem → component → workflow → role. */
export function getApplicationChain(applicationId: string, dataset: IndustryMapExplorerDataset = ex, knowledge: KnowledgeDataset = kd, mapData: IndustryMapDataset = im) {
    const app = getApplicationById(applicationId, dataset);
    if (!app) return undefined;
    const machines = knowledge.machines.filter((m) => app.machineIds.includes(m.id));
    const systems = mapData.systems.filter((s) => app.systemIds.includes(s.id));
    const workflowIds = uniq([...machines.flatMap((m) => m.typicalWorkflowIds), ...systems.flatMap((s) => s.workflowIds)]);
    const roleIds = uniq([...machines.flatMap((m) => m.relatedRoleIds), ...systems.flatMap((s) => s.roleIds)]);
    return {
        industries: knowledge.industries.filter((i) => app.industryIds.includes(i.id)),
        application: app,
        families: dataset.families.filter((f) => app.robotFamilyIds.includes(f.id)),
        robotTypes: knowledge.classifications.filter((c) => app.classificationIds.includes(c.id)),
        machines,
        subsystems: knowledge.subsystems.filter((s) => machines.some((m) => m.subsystemIds.includes(s.id))),
        components: knowledge.components.filter((c) => app.componentIds.includes(c.id)),
        operations: systems.map((s) => ({ systemId: s.id, operatingProcess: s.operatingProcess })),
        workflows: [...knowledge.workflows.filter((w) => workflowIds.includes(w.id)), ...mapData.workflows.filter((w) => workflowIds.includes(w.id))],
        roles: knowledge.roles.filter((r) => roleIds.includes(r.id)),
        learningPaths: LEARNING_PATHS.filter((p) => app.learningPathIds.includes(p.id)),
    };
}

/* ---------------- Industries ---------------- */

export function getIndustryRoles(industryId: string, knowledge: KnowledgeDataset = kd, mapData: IndustryMapDataset = im) {
    const industry = knowledge.industries.find((i) => i.id === industryId);
    if (!industry) return [];
    const ids = new Set([...industry.associatedRoleIds, ...mapData.roles.filter((r) => r.industryIds.includes(industryId)).map((r) => r.id)]);
    return knowledge.roles.filter((r) => ids.has(r.id));
}

/** Industry overview composed from Feature 1 plus the Task 2 data. */
export function getIndustryProfile(industryId: string, dataset: IndustryMapExplorerDataset = ex, knowledge: KnowledgeDataset = kd, mapData: IndustryMapDataset = im) {
    const industry = knowledge.industries.find((i) => i.id === industryId);
    if (!industry) return undefined;
    const applications = getApplicationsByIndustry(industryId, dataset);
    const pathIds = uniq(applications.flatMap((a) => a.learningPathIds));
    const machines = knowledge.machines.filter((m) => industry.typicalMachineIds.includes(m.id));
    return {
        industry,
        evidence: 'Verified' as const,
        applications,
        robotFamilies: getRobotFamiliesByIndustry(industryId, dataset, knowledge),
        machines,
        systems: mapData.systems.filter((s) => s.industryIds.includes(industryId)),
        components: knowledge.components.filter((c) => machines.some((m) => m.componentIds.includes(c.id))),
        workflows: knowledge.workflows.filter((w) => industry.typicalWorkflowIds.includes(w.id)),
        roles: getIndustryRoles(industryId, knowledge, mapData),
        zones: getZonesByIndustry(industryId, dataset),
        learningPaths: LEARNING_PATHS.filter((p) => pathIds.includes(p.id)),
        learningObjectives: inferred(uniq(LEARNING_PATHS.filter((p) => pathIds.includes(p.id)).flatMap((p) => p.learningObjectives)), ...industry.sources),
        operationalEnvironments: unverifiedText(),
        automationRequirements: unverifiedText(),
    };
}

/* ---------------- Search ---------------- */

export function searchIndustryKnowledge(query: string, dataset: IndustryMapExplorerDataset = ex, knowledge: KnowledgeDataset = kd, mapData: IndustryMapDataset = im): ExplorerSearchResult[] {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: ExplorerSearchResult[] = [];
    const add = (kind: ExplorerSearchResult['kind'], id: string, name: string, fields: Record<string, string | string[]>, parentId?: string) => {
        const matched: string[] = [];
        let score = 0;
        for (const [field, value] of Object.entries(fields)) {
            const text = (Array.isArray(value) ? value.join(' ') : value).toLowerCase();
            if (!text.includes(q)) continue;
            matched.push(field);
            score += field === 'name' ? (text === q ? 10 : 6) : 2;
        }
        if (matched.length) results.push({ kind, id, name, matchedFields: matched, score, parentId });
    };
    for (const i of knowledge.industries) add('industry', i.id, i.name, { name: i.name, description: i.description, applications: i.mainApplications });
    for (const f of dataset.families) {
        add('family', f.id, f.name, { name: f.name, subtypes: f.subtypes, description: f.description.value });
        for (const sub of f.subtypes) add('subtype', sub, sub, { name: sub }, f.id);
    }
    for (const c of knowledge.classifications) add('classification', c.id, c.name, { name: c.name, description: c.description });
    for (const z of dataset.zones) {
        add('zone', z.id, z.name, { name: z.name, description: z.description.value, areas: z.areas.map((a) => a.name) });
        for (const e of z.equipment) add('equipment', e.id, e.object, { name: e.object, parts: e.parts, sees: e.whatLearnerSees }, z.id);
    }
    for (const n of SCENE_NODES) add('scene-node', n.id, n.name, { name: n.name });
    for (const s of [...dataset.robotLifecycle, ...dataset.cellLifecycle]) add('lifecycle-stage', s.id, s.name, { name: s.name, activities: s.activities, outputs: s.keyOutputs });
    for (const a of dataset.applications) add('application', a.id, a.name, { name: a.name, description: a.description.value, ifr: a.ifrCodes });
    for (const m of knowledge.machines) add('machine', m.id, m.name, { name: m.name, description: m.description });
    for (const s of mapData.systems) add('system', s.id, s.name, { name: s.name, description: s.description });
    return results.sort((a, b) => b.score - a.score || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}
