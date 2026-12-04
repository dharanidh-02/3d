import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { PartsExplorerDataset } from '../../parts-explorer/schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import type {
    ProductTeardownsDataset,
    TeardownValidationIssue,
    TeardownValidationReport,
} from '../schemas/types';
import { DEFAULT_PRODUCT_TEARDOWNS_DATASET } from '../queries/retrieval';
import { buildAssemblyHierarchy } from '../hierarchy/engine';

export function validateProductTeardowns(
    tdDataset: ProductTeardownsDataset = DEFAULT_PRODUCT_TEARDOWNS_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    partsDataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET
): TeardownValidationReport {
    const errors: TeardownValidationIssue[] = [];
    const warnings: TeardownValidationIssue[] = [];
    const brokenRelationships: TeardownValidationIssue[] = [];

    const addError = (issue: Omit<TeardownValidationIssue, 'severity'>) => {
        const full: TeardownValidationIssue = { severity: 'error', ...issue };
        errors.push(full);
        if (
            issue.code === 'MISSING_REFERENCE' ||
            issue.code === 'BROKEN_HIERARCHY' ||
            issue.code === 'CIRCULAR_HIERARCHY'
        ) {
            brokenRelationships.push(full);
        }
    };

    const addWarning = (issue: Omit<TeardownValidationIssue, 'severity'>) => {
        warnings.push({ severity: 'warning', ...issue });
    };

    const machineIds = new Set(knowledgeDataset.machines.map((m) => m.id));
    const subsystemIds = new Set(knowledgeDataset.subsystems.map((s) => s.id));
    const componentIds = new Set(partsDataset.components.map((c) => c.id));
    const internalPartIds = new Set(partsDataset.internalParts.map((ip) => ip.id));
    const failureIds = new Set(knowledgeDataset.failures.map((f) => f.id));
    const modeIds = new Set(tdDataset.operatingModes.map((m) => m.id));

    const seenTeardownMachines = new Set<string>();
    let totalSubsystemsMapped = 0;
    let totalComponentMappings = 0;

    for (const td of tdDataset.machines) {
        if (seenTeardownMachines.has(td.machineId)) {
            addError({
                code: 'DUPLICATE_ID',
                entityType: 'machine-teardown',
                entityId: td.machineId,
                message: `Duplicate machine teardown for "${td.machineId}".`,
            });
        }
        seenTeardownMachines.add(td.machineId);

        if (!machineIds.has(td.machineId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityType: 'machine-teardown',
                entityId: td.machineId,
                message: `Teardown references unknown machine "${td.machineId}".`,
            });
        }

        if (!td.sources || td.sources.length === 0) {
            addWarning({
                code: 'MISSING_SOURCE',
                entityType: 'machine-teardown',
                entityId: td.machineId,
                message: `Machine teardown "${td.machineId}" has no source references.`,
            });
        }

        if (td.subsystemMappings.length === 0) {
            addError({
                code: 'MISSING_COMPONENT_MAPPING',
                entityType: 'machine-teardown',
                entityId: td.machineId,
                message: `Machine teardown "${td.machineId}" has no subsystem/component mappings.`,
            });
        }

        for (const sm of td.subsystemMappings) {
            totalSubsystemsMapped++;
            if (!subsystemIds.has(sm.subsystemId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityType: 'subsystem-mapping',
                    entityId: sm.subsystemId,
                    message: `Machine "${td.machineId}" references unknown subsystem "${sm.subsystemId}".`,
                });
            }
            if (sm.componentIds.length === 0) {
                addError({
                    code: 'MISSING_COMPONENT_MAPPING',
                    entityType: 'subsystem-mapping',
                    entityId: sm.subsystemId,
                    message: `Machine "${td.machineId}" subsystem "${sm.subsystemId}" has no components mapped.`,
                });
            }
            for (const compId of sm.componentIds) {
                totalComponentMappings++;
                if (!componentIds.has(compId)) {
                    addError({
                        code: 'MISSING_REFERENCE',
                        entityType: 'component-mapping',
                        entityId: compId,
                        message: `Machine "${td.machineId}" subsystem "${sm.subsystemId}" references unknown component "${compId}".`,
                    });
                }
            }
        }

        for (const modeId of td.operatingModeIds) {
            if (!modeIds.has(modeId)) {
                addError({
                    code: 'INVALID_OPERATING_MODE',
                    entityType: 'operating-mode',
                    entityId: modeId,
                    message: `Machine "${td.machineId}" references invalid operating mode "${modeId}".`,
                });
            }
        }
    }

    // Validate Assembly Hierarchy (duplicate nodeIds, parent-child validity, cycles)
    const nodes =
        tdDataset.customAssemblyNodes ??
        buildAssemblyHierarchy(tdDataset, knowledgeDataset, partsDataset);

    const nodeMap = new Map<string, (typeof nodes)[number]>();
    for (const node of nodes) {
        if (nodeMap.has(node.nodeId)) {
            addError({
                code: 'DUPLICATE_ASSEMBLY_ID',
                entityType: 'assembly-node',
                entityId: node.nodeId,
                message: `Duplicate assembly nodeId "${node.nodeId}".`,
            });
        } else {
            nodeMap.set(node.nodeId, node);
        }
    }

    for (const node of nodes) {
        if (node.parentNodeId !== null) {
            const parent = nodeMap.get(node.parentNodeId);
            if (!parent) {
                addError({
                    code: 'BROKEN_HIERARCHY',
                    entityType: 'assembly-node',
                    entityId: node.nodeId,
                    message: `Assembly node "${node.nodeId}" references missing parentNodeId "${node.parentNodeId}".`,
                });
            } else if (!parent.childNodeIds.includes(node.nodeId)) {
                addError({
                    code: 'BROKEN_HIERARCHY',
                    entityType: 'assembly-node',
                    entityId: node.nodeId,
                    message: `Parent "${parent.nodeId}" does not list child "${node.nodeId}" in childNodeIds.`,
                });
            }
        }

        // Cycle check
        const visited = new Set<string>([node.nodeId]);
        let curr = node.parentNodeId;
        while (curr) {
            if (visited.has(curr)) {
                addError({
                    code: 'CIRCULAR_HIERARCHY',
                    entityType: 'assembly-node',
                    entityId: node.nodeId,
                    message: `Circular parent-child hierarchy detected at assembly node "${node.nodeId}".`,
                });
                break;
            }
            visited.add(curr);
            curr = nodeMap.get(curr)?.parentNodeId ?? null;
        }
    }

    // Validate Failure Mappings
    for (const fm of tdDataset.failureMappings) {
        if (!machineIds.has(fm.machineId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityType: 'failure-mapping',
                entityId: fm.id,
                message: `Failure mapping "${fm.id}" references unknown machine "${fm.machineId}".`,
            });
        }
        if (!failureIds.has(fm.failureId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityType: 'failure-mapping',
                entityId: fm.id,
                message: `Failure mapping "${fm.id}" references unknown Feature 1 failure "${fm.failureId}".`,
            });
        }
        if (!subsystemIds.has(fm.affectedSubsystemId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityType: 'failure-mapping',
                entityId: fm.id,
                message: `Failure mapping "${fm.id}" references unknown subsystem "${fm.affectedSubsystemId}".`,
            });
        }
        if (!componentIds.has(fm.affectedComponentId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityType: 'failure-mapping',
                entityId: fm.id,
                message: `Failure mapping "${fm.id}" references unknown component "${fm.affectedComponentId}".`,
            });
        }
    }

    // Validate Learning Activities
    for (const act of tdDataset.learningActivities) {
        if (!machineIds.has(act.machineId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityType: 'learning-activity',
                entityId: act.id,
                message: `Learning activity "${act.id}" references unknown machine "${act.machineId}".`,
            });
        }
        for (const compId of act.relatedComponentIds) {
            if (!componentIds.has(compId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityType: 'learning-activity',
                    entityId: act.id,
                    message: `Learning activity "${act.id}" references unknown component "${compId}".`,
                });
            }
        }
    }

    // Validate 3D Assets & Exploded Views
    let available3DAssets = 0;
    let missing3DAssets = 0;
    const mappedInternalParts = new Set<string>();

    for (const asset of tdDataset.threeDAssets) {
        if (!machineIds.has(asset.machineId) || !asset.assetId?.trim()) {
            addError({
                code: 'INVALID_3D_METADATA',
                entityType: '3d-asset',
                entityId: asset.machineId,
                message: `Invalid 3D asset metadata for machine "${asset.machineId}".`,
            });
        }
        if (asset.availability === 'Available') available3DAssets++;
        else missing3DAssets++;

        for (const ipId of asset.internalPartIds) {
            if (!internalPartIds.has(ipId)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityType: '3d-asset',
                    entityId: asset.machineId,
                    message: `3D asset for "${asset.machineId}" references unknown internal part "${ipId}".`,
                });
            } else {
                mappedInternalParts.add(ipId);
            }
        }
    }

    let incompleteExplodedViews = 0;
    for (const ev of tdDataset.explodedViews) {
        if (!machineIds.has(ev.machineId)) {
            addError({
                code: 'MISSING_REFERENCE',
                entityType: 'exploded-view',
                entityId: ev.machineId,
                message: `Exploded view references unknown machine "${ev.machineId}".`,
            });
        }
        if (ev.status === 'pending') {
            incompleteExplodedViews++;
        }
    }

    if (missing3DAssets > 0) {
        addWarning({
            code: 'PENDING_3D_ASSETS',
            entityType: '3d-asset',
            message: `${missing3DAssets} machine 3D assets are pending CAD/glTF/URDF delivery.`,
        });
    }

    return {
        valid: errors.length === 0,
        totals: {
            teardownMachines: tdDataset.machines.length,
            assemblyNodes: nodes.length,
            subsystemsMapped: totalSubsystemsMapped,
            componentMappings: totalComponentMappings,
            internalPartsMapped: mappedInternalParts.size,
            operatingModes: tdDataset.operatingModes.length,
            failureMappings: tdDataset.failureMappings.length,
            learningActivities: tdDataset.learningActivities.length,
            available3DAssets,
            missing3DAssets,
            incompleteExplodedViews,
        },
        brokenRelationships,
        errors,
        warnings,
    };
}

export function assertValidProductTeardowns(
    tdDataset: ProductTeardownsDataset = DEFAULT_PRODUCT_TEARDOWNS_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    partsDataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET
): TeardownValidationReport {
    const report = validateProductTeardowns(tdDataset, knowledgeDataset, partsDataset);
    if (!report.valid) {
        const preview = report.errors
            .slice(0, 5)
            .map((e) => `[${e.code}] ${e.message}`)
            .join('\n');
        throw new Error(
            `Product Teardowns validation failed with ${report.errors.length} error(s):\n${preview}`
        );
    }
    return report;
}
