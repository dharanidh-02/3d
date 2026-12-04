/**
 * Task 2 Industry Map: integrity and evidence validation.
 */

import type { KnowledgeDataset, SourceReference } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { IndustryMapDataset } from '../schemas/types';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../relationships/engine';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { LEARNING_PATHS } from '../../learning-paths/data/paths';
import { INSUFFICIENT_INFORMATION, type Evidenced, type ExplorerValidationIssue, type ExplorerValidationReport, type IndustryMapExplorerDataset } from '../schemas/explorer';
import { DEFAULT_INDUSTRY_MAP_EXPLORER_DATASET } from '../queries/explorer';

const DOCS = new Set(['Sector Research — Robotics, Physical AI & Industrial Automation', 'Robot_Classification_Parts_and_Customisation_Professional_Reference.pdf']);

export function validateIndustryMapExplorer(
    dataset: IndustryMapExplorerDataset = DEFAULT_INDUSTRY_MAP_EXPLORER_DATASET,
    knowledge: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    mapData: IndustryMapDataset = DEFAULT_INDUSTRY_MAP_DATASET
): ExplorerValidationReport {
    const errors: ExplorerValidationIssue[] = [];
    const warnings: ExplorerValidationIssue[] = [];
    const err = (code: string, entityType: string, entityId: string, message: string) => errors.push({ severity: 'error', code, entityType, entityId, message });

    const set = (xs: { id: string }[]) => new Set(xs.map((x) => x.id));
    const industries = set(knowledge.industries);
    const domains = set(knowledge.domains);
    const classes = set(knowledge.classifications);
    const machines = new Set<string>(knowledge.machines.map((m) => m.id));
    const components = set(DEFAULT_PARTS_EXPLORER_DATASET.components);
    const roles = set(knowledge.roles);
    const workflows = new Set([...knowledge.workflows.map((w) => w.id), ...mapData.workflows.map((w) => w.id)]);
    const systems = set(mapData.systems);
    const f2Stages = set(mapData.lifecycleStages);
    const paths = set(LEARNING_PATHS);
    const familyIds = set(dataset.families);
    const zoneIds = set(dataset.zones);
    const appIds = set(dataset.applications);

    const refs = (type: string, id: string, what: string, values: string[], pool: Set<string>) => {
        for (const v of values) if (!pool.has(v)) err('MISSING_REFERENCE', type, id, `${what} "${v}" does not exist.`);
    };
    const unique = (type: string, items: { id: string }[]) => {
        const seen = new Set<string>();
        for (const i of items) {
            if (seen.has(i.id)) err('DUPLICATE_ID', type, i.id, `Duplicate ${type} id.`);
            seen.add(i.id);
        }
    };
    const checkSources = (type: string, id: string, sources: SourceReference[]) => {
        if (!sources.length) err('MISSING_SOURCES', type, id, 'Record has no source references.');
        for (const s of sources) {
            if (!DOCS.has(s.documentName)) err('UNKNOWN_SOURCE', type, id, `Unknown source document "${s.documentName}".`);
            if (!s.section) err('MISSING_SECTION', type, id, 'Source reference has no section.');
        }
    };
    const checkEvidence = (type: string, id: string, field: string, e: Evidenced<unknown>) => {
        if (e.evidence !== 'Generic') checkSources(type, `${id}.${field}`, e.sources);
        const text = JSON.stringify(e.value);
        if (e.evidence === 'Generic' && e.sources.length) err('GENERIC_WITH_SOURCE', type, id, `${field} is Generic but cites a source.`);
        if (text.includes(INSUFFICIENT_INFORMATION) && e.evidence !== 'Generic') err('UNVERIFIED_LABELLED_VERIFIED', type, id, `${field} states insufficient information but is labelled ${e.evidence}.`);
    };

    unique('family', dataset.families);
    unique('zone', dataset.zones);
    unique('zone-link', dataset.zoneLinks);
    unique('lifecycle-stage', [...dataset.robotLifecycle, ...dataset.cellLifecycle]);
    unique('application', dataset.applications);

    /* Families */
    if (dataset.families.length !== 12) err('FAMILY_COUNT', 'family', '*', `Expected 12 robot families, found ${dataset.families.length}.`);
    const numbers = dataset.families.map((f) => f.number).sort((a, b) => a - b);
    if (numbers.join() !== Array.from({ length: dataset.families.length }, (_, i) => i + 1).join()) err('FAMILY_NUMBERING', 'family', '*', 'Family numbers must be 1..n without gaps.');
    for (const f of dataset.families) {
        refs('family', f.id, 'Classification', f.classificationIds, classes);
        refs('family', f.id, 'Domain', f.domainIds, domains);
        refs('family', f.id, 'Machine', f.relatedMachineIds, machines);
        refs('family', f.id, 'Component', f.relatedComponentIds, components);
        refs('family', f.id, 'Application', f.applicationIds, appIds);
        refs('family', f.id, 'Zone', f.zoneIds, zoneIds);
        checkSources('family', f.id, f.sources);
        if (!f.subtypes.length) err('MISSING_SUBTYPES', 'family', f.id, 'Family must list its subtypes.');
        const evidenced: [string, Evidenced<unknown>][] = [
            ['description', f.description], ['researchTopLevelClass', f.researchTopLevelClass], ['operatingPrinciple', f.operatingPrinciple], ['operatingEnvironment', f.operatingEnvironment],
            ['motionCharacteristics', f.motionCharacteristics], ['degreesOfFreedom', f.degreesOfFreedom], ['payloadCharacteristics', f.payloadCharacteristics], ['navigationOrPositioning', f.navigationOrPositioning],
            ['commonSensors', f.commonSensors], ['commonActuators', f.commonActuators], ['additionalEquipment', f.additionalEquipment], ['safetyStandards', f.safetyStandards],
        ];
        for (const [field, e] of evidenced) checkEvidence('family', f.id, field, e);
        if (f.coverage === 'overview-only' && f.relatedMachineIds.length > 0) err('OVERVIEW_WITH_MACHINES', 'family', f.id, 'Overview-only families must not claim research machine coverage.');
        for (const a of f.applicationIds) {
            const app = dataset.applications.find((x) => x.id === a);
            if (app && !app.robotFamilyIds.includes(f.id)) err('ONE_WAY_RELATIONSHIP', 'family', f.id, `Application "${a}" does not list this family.`);
        }
        for (const z of f.zoneIds) {
            const zone = dataset.zones.find((x) => x.id === z);
            if (zone && !zone.robotFamilyIds.includes(f.id)) err('ONE_WAY_RELATIONSHIP', 'family', f.id, `Zone "${z}" does not list this family.`);
        }
    }

    /* Zones */
    if (dataset.zones.length !== 4) err('ZONE_COUNT', 'zone', '*', `Expected 4 digital factory zones, found ${dataset.zones.length}.`);
    for (const z of dataset.zones) {
        refs('zone', z.id, 'Machine', z.machineIds, machines);
        refs('zone', z.id, 'Family', z.robotFamilyIds, familyIds);
        refs('zone', z.id, 'System', z.systemIds, systems);
        refs('zone', z.id, 'Component', z.componentIds, components);
        refs('zone', z.id, 'Workflow', z.workflowIds, workflows);
        refs('zone', z.id, 'Role', z.roleIds, roles);
        checkSources('zone', z.id, z.sources);
        for (const [field, e] of [['description', z.description], ['responsibilities', z.responsibilities], ['sensorsAndActuators', z.sensorsAndActuators], ['dataInputs', z.dataInputs], ['dataOutputs', z.dataOutputs]] as [string, Evidenced<unknown>][]) {
            checkEvidence('zone', z.id, field, e);
        }
        for (const fam of z.robotFamilyIds) {
            const f = dataset.families.find((x) => x.id === fam);
            if (f && !f.zoneIds.includes(z.id)) err('ONE_WAY_RELATIONSHIP', 'zone', z.id, `Family "${fam}" does not list this zone.`);
        }
        if (!dataset.zoneLinks.some((l) => l.fromZoneId === z.id || l.toZoneId === z.id)) err('ORPHAN', 'zone', z.id, 'Zone has no communication relationship.');
    }
    for (const l of dataset.zoneLinks) {
        refs('zone-link', l.id, 'Zone', [l.fromZoneId, l.toZoneId], zoneIds);
        if (l.fromZoneId === l.toZoneId) err('SELF_LINK', 'zone-link', l.id, 'A zone link must connect two different zones.');
        checkSources('zone-link', l.id, l.sources);
    }

    /* Lifecycles */
    const checkLifecycle = (name: string, stages: IndustryMapExplorerDataset['robotLifecycle'], kind: string) => {
        const orders = stages.map((s) => s.order).sort((a, b) => a - b);
        if (orders.join() !== Array.from({ length: stages.length }, (_, i) => i + 1).join()) err('LIFECYCLE_ORDER', name, '*', 'Stage orders must be 1..n without gaps or duplicates.');
        for (const s of stages) {
            if (s.lifecycle !== kind) err('LIFECYCLE_KIND', name, s.id, `Stage is tagged "${s.lifecycle}".`);
            refs(name, s.id, 'Role', s.roleIds, roles);
            refs(name, s.id, 'Machine', s.relatedMachineIds, machines);
            refs(name, s.id, 'Component', s.relatedComponentIds, components);
            refs(name, s.id, 'Feature 2 lifecycle stage', s.featureTwoStageIds, f2Stages);
            checkSources(name, s.id, s.sources);
            checkEvidence(name, s.id, 'validationRequirements', s.validationRequirements);
            if (!s.activities.length || !s.keyOutputs.length || !s.roleNames.length) err('INCOMPLETE_STAGE', name, s.id, 'Stage needs activities, roles and outputs.');
        }
    };
    checkLifecycle('robot-lifecycle', dataset.robotLifecycle, 'robot-product');
    checkLifecycle('cell-lifecycle', dataset.cellLifecycle, 'robot-cell');
    const robotIds = set(dataset.robotLifecycle);
    const cellIds = set(dataset.cellLifecycle);
    for (const l of dataset.lifecycleLinks) {
        refs('lifecycle-link', l.id, 'Robot stage', [l.robotStageId], robotIds);
        refs('lifecycle-link', l.id, 'Cell stage', [l.cellStageId], cellIds);
        checkSources('lifecycle-link', l.id, l.sources);
    }

    /* Applications */
    for (const a of dataset.applications) {
        refs('application', a.id, 'Industry', a.industryIds, industries);
        refs('application', a.id, 'Family', a.robotFamilyIds, familyIds);
        refs('application', a.id, 'Classification', a.classificationIds, classes);
        refs('application', a.id, 'Machine', a.machineIds, machines);
        refs('application', a.id, 'Component', a.componentIds, components);
        refs('application', a.id, 'System', a.systemIds, systems);
        refs('application', a.id, 'Learning path', a.learningPathIds, paths);
        refs('application', a.id, 'Zone', a.zoneIds, zoneIds);
        checkSources('application', a.id, a.sources);
        for (const [field, e] of [['description', a.description], ['operationalRequirements', a.operationalRequirements], ['safetyConsiderations', a.safetyConsiderations]] as [string, Evidenced<unknown>][]) {
            checkEvidence('application', a.id, field, e);
        }
        if (!a.robotFamilyIds.length) err('ORPHAN', 'application', a.id, 'Application must link at least one robot family.');
        for (const fam of a.robotFamilyIds) {
            const f = dataset.families.find((x) => x.id === fam);
            if (f && !f.applicationIds.includes(a.id)) err('ONE_WAY_RELATIONSHIP', 'application', a.id, `Family "${fam}" does not list this application.`);
        }
        if (a.ifrClass && a.ifrCodes.length === 0) err('MISSING_IFR_CODE', 'application', a.id, 'IFR class without code.');
    }

    return {
        valid: errors.length === 0,
        totals: {
            families: dataset.families.length,
            researchDetailedFamilies: dataset.families.filter((f) => f.coverage === 'research-detailed').length,
            overviewFamilies: dataset.families.filter((f) => f.coverage === 'overview-only').length,
            zones: dataset.zones.length,
            zoneLinks: dataset.zoneLinks.length,
            robotLifecycleStages: dataset.robotLifecycle.length,
            cellLifecycleStages: dataset.cellLifecycle.length,
            lifecycleLinks: dataset.lifecycleLinks.length,
            applications: dataset.applications.length,
        },
        errors,
        warnings,
    };
}

export function assertValidIndustryMapExplorer(dataset: IndustryMapExplorerDataset = DEFAULT_INDUSTRY_MAP_EXPLORER_DATASET): ExplorerValidationReport {
    const r = validateIndustryMapExplorer(dataset);
    if (!r.valid) throw new Error(`Industry Map explorer validation failed:\n${r.errors.map((e) => `[${e.code}] ${e.entityType}:${e.entityId} ${e.message}`).join('\n')}`);
    return r;
}
