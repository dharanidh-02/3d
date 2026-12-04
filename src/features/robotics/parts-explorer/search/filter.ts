import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { IndustryMapDataset } from '../../industry-map/schemas/types';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../../industry-map/relationships/engine';
import type {
    PartsExplorerDataset,
    ExplorerComponentRecord,
    ComponentFilterCriteria,
    ComponentSearchResult,
} from '../schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../relationships/engine';
import {
    getComponentsByIndustry,
    getComponentsByMachine,
    getComponentsBySubsystem,
} from '../queries/retrieval';

const defaultParts = DEFAULT_PARTS_EXPLORER_DATASET;
const defaultKnowledge = DEFAULT_KNOWLEDGE_DATASET;
const defaultMap = DEFAULT_INDUSTRY_MAP_DATASET;

export function searchComponents(
    query: string,
    partsDataset: PartsExplorerDataset = defaultParts,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge
): ComponentSearchResult[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const results: ComponentSearchResult[] = [];

    for (const comp of partsDataset.components) {
        const matchedFields: string[] = [];
        let score = 0;

        if (comp.id.toLowerCase() === q) {
            score += 15;
            matchedFields.push('id');
        } else if (comp.id.toLowerCase().includes(q)) {
            score += 6;
            matchedFields.push('id');
        }

        if (comp.name.toLowerCase() === q) {
            score += 15;
            matchedFields.push('name');
        } else if (comp.name.toLowerCase().includes(q)) {
            score += 7;
            matchedFields.push('name');
        }

        if (comp.alternativeNames.some((n) => n.toLowerCase().includes(q))) {
            score += 5;
            matchedFields.push('alternativeNames');
        }

        if (comp.categoryId.toLowerCase().includes(q) || comp.familyId.toLowerCase().includes(q)) {
            score += 4;
            matchedFields.push('category/family');
        }

        if (comp.base.identity.description.toLowerCase().includes(q)) {
            score += 3;
            matchedFields.push('description');
        }

        if (
            comp.primaryFunction.toLowerCase().includes(q) ||
            comp.base.purpose.industrialApplications.some((a) => a.toLowerCase().includes(q))
        ) {
            score += 3;
            matchedFields.push('function/applications');
        }

        if (
            comp.base.connections.compatibleMachineIds.some((mId) => mId.toLowerCase() === q) ||
            comp.base.connections.parentSubsystemIds.some((sId) => sId.toLowerCase().includes(q))
        ) {
            score += 3;
            matchedFields.push('machine/subsystem');
        }

        const compFailures = partsDataset.failures.filter((f) =>
            f.affectedComponentIds.includes(comp.id)
        );
        if (
            compFailures.some((f) => f.name.toLowerCase().includes(q)) ||
            comp.base.failureKnowledge.commonFailures.some((f) => f.toLowerCase().includes(q))
        ) {
            score += 2;
            matchedFields.push('failures');
        }

        const machineNames = knowledgeDataset.machines
            .filter((m) => comp.base.connections.compatibleMachineIds.includes(m.id))
            .map((m) => m.name.toLowerCase());
        if (machineNames.some((mn) => mn.includes(q))) {
            score += 2;
            matchedFields.push('machineName');
        }

        if (score > 0) {
            results.push({ component: comp, matchedFields, score });
        }
    }

    return results.sort((a, b) => b.score - a.score || a.component.name.localeCompare(b.component.name));
}

export function filterComponents(
    criteria: ComponentFilterCriteria,
    partsDataset: PartsExplorerDataset = defaultParts,
    knowledgeDataset: KnowledgeDataset = defaultKnowledge,
    mapDataset: IndustryMapDataset = defaultMap
): ExplorerComponentRecord[] {
    let pool = partsDataset.components;

    if (criteria.categoryId) {
        pool = pool.filter((c) => c.categoryId === criteria.categoryId);
    }
    if (criteria.familyId) {
        pool = pool.filter((c) => c.familyId === criteria.familyId);
    }
    if (criteria.coverageStatus) {
        pool = pool.filter((c) => c.coverageStatus === criteria.coverageStatus);
    }
    if (criteria.machineId) {
        const machineSet = new Set(
            getComponentsByMachine(criteria.machineId, partsDataset, knowledgeDataset).map((c) => c.id)
        );
        pool = pool.filter((c) => machineSet.has(c.id));
    }
    if (criteria.subsystemId) {
        const subSet = new Set(
            getComponentsBySubsystem(criteria.subsystemId, partsDataset, knowledgeDataset).map((c) => c.id)
        );
        pool = pool.filter((c) => subSet.has(c.id));
    }
    if (criteria.industryId) {
        const indSet = new Set(
            getComponentsByIndustry(criteria.industryId, partsDataset, mapDataset, knowledgeDataset).map(
                (c) => c.id
            )
        );
        pool = pool.filter((c) => indSet.has(c.id));
    }
    if (criteria.failureSeverity) {
        const matchingCompIds = new Set<string>();
        for (const f of partsDataset.failures) {
            if (f.severity === criteria.failureSeverity) {
                for (const id of f.affectedComponentIds) matchingCompIds.add(id);
            }
        }
        pool = pool.filter((c) => matchingCompIds.has(c.id));
    }
    if (criteria.technologyKeyword?.trim()) {
        const kw = criteria.technologyKeyword.trim().toLowerCase();
        pool = pool.filter(
            (c) =>
                c.communicationInterfaces.some((i) => i.toLowerCase().includes(kw)) ||
                c.base.workingPrinciple.technicalPrinciples.some((p) => p.toLowerCase().includes(kw)) ||
                c.base.identity.description.toLowerCase().includes(kw)
        );
    }

    return pool;
}
