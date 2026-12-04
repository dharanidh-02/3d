import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { IndustryMapDataset } from '../../industry-map/schemas/types';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../../industry-map/relationships/engine';
import type {
    PartsExplorerDataset,
    PartsExplorerEntityKind,
    PartsExplorerValidationIssue,
    PartsExplorerValidationReport,
} from '../schemas/types';
import {
    DEFAULT_PARTS_EXPLORER_DATASET,
    buildPartsExplorerEdges,
} from '../relationships/engine';

export function validatePartsExplorer(
    partsDataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    mapDataset: IndustryMapDataset = DEFAULT_INDUSTRY_MAP_DATASET
): PartsExplorerValidationReport {
    const errors: PartsExplorerValidationIssue[] = [];
    const warnings: PartsExplorerValidationIssue[] = [];
    const missingReferences: PartsExplorerValidationIssue[] = [];
    const duplicateIds: PartsExplorerValidationIssue[] = [];

    const addError = (issue: Omit<PartsExplorerValidationIssue, 'severity'>) => {
        const full: PartsExplorerValidationIssue = { severity: 'error', ...issue };
        errors.push(full);
        if (issue.code === 'DUPLICATE_ID') duplicateIds.push(full);
        if (issue.code === 'MISSING_REFERENCE') missingReferences.push(full);
    };

    const addWarning = (issue: Omit<PartsExplorerValidationIssue, 'severity'>) => {
        warnings.push({ severity: 'warning', ...issue });
    };

    const collectUnique = <T extends { id: string }>(
        kind: PartsExplorerEntityKind,
        items: T[]
    ): Set<string> => {
        const seen = new Set<string>();
        for (const item of items) {
            if (!item.id?.trim()) {
                addError({
                    code: 'MISSING_REQUIRED_FIELD',
                    entityKind: kind,
                    entityId: item.id,
                    message: `${kind} record is missing a non-empty id.`,
                });
                continue;
            }
            if (seen.has(item.id)) {
                addError({
                    code: 'DUPLICATE_ID',
                    entityKind: kind,
                    entityId: item.id,
                    message: `Duplicate ${kind} id "${item.id}".`,
                });
            }
            seen.add(item.id);
        }
        return seen;
    };

    const familyIds = collectUnique('family', partsDataset.families);
    const categoryIds = collectUnique('category', partsDataset.categories);
    const componentIds = collectUnique('component', partsDataset.components);
    const internalPartIds = collectUnique('internal-part', partsDataset.internalParts);
    const parameterIds = collectUnique('parameter', partsDataset.parameters);
    const failureIds = collectUnique('failure', partsDataset.failures);

    const subsystemIds = new Set(knowledgeDataset.subsystems.map((s) => s.id));
    const machineIds = new Set(knowledgeDataset.machines.map((m) => m.id));
    const roleIds = new Set(knowledgeDataset.roles.map((r) => r.id));

    let totalSourceReferences = 0;

    // Validate Categories -> Families & Components
    for (const cat of partsDataset.categories) {
        totalSourceReferences += cat.sources.length;
        if (!familyIds.has(cat.familyId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityKind: 'category',
                entityId: cat.id,
                message: `Category "${cat.id}" references missing family "${cat.familyId}".`,
            });
        }
        for (const cId of cat.componentIds) {
            if (!componentIds.has(cId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'category',
                    entityId: cat.id,
                    message: `Category "${cat.id}" references missing component "${cId}".`,
                });
            }
        }
    }

    // Validate Components
    for (const comp of partsDataset.components) {
        totalSourceReferences += comp.base.sources.length;
        if (!comp.name?.trim() || !comp.primaryFunction?.trim()) {
            addError({
                code: 'MISSING_REQUIRED_FIELD',
                entityKind: 'component',
                entityId: comp.id,
                message: `Component "${comp.id}" is missing required name or primaryFunction.`,
            });
        }
        if (!categoryIds.has(comp.categoryId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityKind: 'component',
                entityId: comp.id,
                message: `Component "${comp.id}" references missing category "${comp.categoryId}".`,
            });
        }
        if (!familyIds.has(comp.familyId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityKind: 'component',
                entityId: comp.id,
                message: `Component "${comp.id}" references missing family "${comp.familyId}".`,
            });
        }
        for (const subId of comp.base.connections.parentSubsystemIds) {
            if (!subsystemIds.has(subId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'component',
                    entityId: comp.id,
                    message: `Component "${comp.id}" references missing subsystem "${subId}".`,
                });
            }
        }
        for (const mId of comp.base.connections.compatibleMachineIds) {
            if (!machineIds.has(mId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'component',
                    entityId: comp.id,
                    message: `Component "${comp.id}" references missing machine "${mId}".`,
                });
            }
        }
        for (const peerId of comp.base.connections.connectedComponentIds) {
            if (!componentIds.has(peerId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'component',
                    entityId: comp.id,
                    message: `Component "${comp.id}" references missing connected component "${peerId}".`,
                });
            }
        }
        for (const rId of comp.base.relatedRoleIds) {
            if (!roleIds.has(rId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'component',
                    entityId: comp.id,
                    message: `Component "${comp.id}" references missing role "${rId}".`,
                });
            }
        }
        if (!comp.base.sources || comp.base.sources.length === 0) {
            addWarning({
                code: 'MISSING_SOURCE',
                entityKind: 'source',
                entityId: comp.id,
                message: `Component "${comp.id}" has no source references.`,
            });
        } else {
            for (const src of comp.base.sources) {
                if (!src.documentName?.trim()) {
                    addError({
                        code: 'INVALID_SOURCE_REFERENCE',
                        entityKind: 'source',
                        entityId: comp.id,
                        message: `Component "${comp.id}" has a source reference without documentName.`,
                    });
                }
            }
        }
    }

    // Validate Internal Parts
    for (const part of partsDataset.internalParts) {
        totalSourceReferences += part.sources.length;
        if (!componentIds.has(part.componentId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityKind: 'internal-part',
                entityId: part.id,
                message: `Internal part "${part.id}" references missing component "${part.componentId}".`,
            });
        }
        for (const peerPartId of part.connectionsToOtherParts) {
            if (!internalPartIds.has(peerPartId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'internal-part',
                    entityId: part.id,
                    message: `Internal part "${part.id}" references missing peer internal part "${peerPartId}".`,
                });
            }
        }
    }

    // Validate Specifications
    let totalSpecs = 0;
    for (const specProfile of partsDataset.specifications) {
        totalSourceReferences += specProfile.sources.length;
        if (!componentIds.has(specProfile.componentId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityKind: 'specification',
                entityId: specProfile.componentId,
                message: `Specification profile references missing component "${specProfile.componentId}".`,
            });
        }
        for (const item of specProfile.specifications) {
            totalSpecs++;
            if (!item.key?.trim() || !item.label?.trim() || !item.value?.trim()) {
                addError({
                    code: 'INVALID_SPECIFICATION',
                    entityKind: 'specification',
                    entityId: specProfile.componentId,
                    message: `Component "${specProfile.componentId}" has an invalid/empty specification entry.`,
                });
            }
        }
    }

    // Validate Parameters
    for (const param of partsDataset.parameters) {
        totalSourceReferences += param.sources.length;
        for (const compId of param.relatedComponentIds) {
            if (!componentIds.has(compId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'parameter',
                    entityId: param.id,
                    message: `Parameter "${param.id}" references missing component "${compId}".`,
                });
            }
        }
    }

    // Validate Failures
    for (const fail of partsDataset.failures) {
        totalSourceReferences += fail.sources.length;
        for (const compId of fail.affectedComponentIds) {
            if (!componentIds.has(compId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'failure',
                    entityId: fail.id,
                    message: `Failure "${fail.id}" references missing component "${compId}".`,
                });
            }
        }
        for (const paramId of fail.relatedParameterIds) {
            if (!parameterIds.has(paramId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'failure',
                    entityId: fail.id,
                    message: `Failure "${fail.id}" references missing parameter "${paramId}".`,
                });
            }
        }
    }

    // Validate 3D Readiness Metadata
    for (const meta of partsDataset.threeDMetadata) {
        if (!meta.modelId?.trim() || !componentIds.has(meta.componentId)) {
            addError({
                code: 'INVALID_3D_METADATA',
                entityKind: '3d-metadata',
                entityId: meta.componentId,
                message: `3D metadata for "${meta.componentId}" is missing modelId or references unknown component.`,
            });
        }
        for (const pId of meta.internalPartIds) {
            if (!internalPartIds.has(pId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityKind: '3d-metadata',
                    entityId: meta.componentId,
                    message: `3D metadata for "${meta.componentId}" references missing internal part "${pId}".`,
                });
            }
        }
        if (meta.explodedViewAvailable && meta.internalPartIds.length === 0) {
            addError({
                code: 'INVALID_3D_METADATA',
                entityKind: '3d-metadata',
                entityId: meta.componentId,
                message: `3D metadata for "${meta.componentId}" marks explodedViewAvailable=true with zero internalPartIds.`,
            });
        }
    }

    const edges = buildPartsExplorerEdges(partsDataset, knowledgeDataset, mapDataset);

    return {
        valid: errors.length === 0,
        totals: {
            components: componentIds.size,
            categories: categoryIds.size,
            families: familyIds.size,
            internalParts: internalPartIds.size,
            specifications: totalSpecs,
            parameters: parameterIds.size,
            failures: failureIds.size,
            relationships: edges.length,
            sourceReferences: totalSourceReferences,
        },
        missingReferences,
        duplicateIds,
        errors,
        warnings,
    };
}

export function assertValidPartsExplorer(
    partsDataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    mapDataset: IndustryMapDataset = DEFAULT_INDUSTRY_MAP_DATASET
): PartsExplorerValidationReport {
    const report = validatePartsExplorer(partsDataset, knowledgeDataset, mapDataset);
    if (!report.valid) {
        const preview = report.errors
            .slice(0, 5)
            .map((e) => `[${e.code}] ${e.message}`)
            .join('\n');
        throw new Error(
            `Parts Explorer validation failed with ${report.errors.length} error(s):\n${preview}`
        );
    }
    return report;
}
