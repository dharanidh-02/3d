import type {
    EntityKind,
    KnowledgeDataset,
    ValidationIssue,
    ValidationReport,
} from '../schemas/types';
import {
    DEFAULT_KNOWLEDGE_DATASET,
    buildKnowledgeRelationships,
} from '../relationships/graph';

const EXPECTED_MACHINE_IDS = [
    'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7',
    'M8', 'M9', 'M10', 'M11', 'M12', 'M13', 'M14',
] as const;

export function validateKnowledgeDataset(
    dataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET
): ValidationReport {
    const errors: ValidationIssue[] = [];
    const warnings: ValidationIssue[] = [];
    const missingReferences: ValidationIssue[] = [];
    const duplicateIds: ValidationIssue[] = [];

    const recordError = (issue: Omit<ValidationIssue, 'severity'>) => {
        const full: ValidationIssue = { severity: 'error', ...issue };
        errors.push(full);
        if (issue.code === 'DUPLICATE_ID') duplicateIds.push(full);
        if (issue.code === 'MISSING_REFERENCE') missingReferences.push(full);
    };

    const recordWarning = (issue: Omit<ValidationIssue, 'severity'>) => {
        warnings.push({ severity: 'warning', ...issue });
    };

    // Helper: check unique IDs & required non-empty strings
    const collectIds = <T extends { id: string }>(kind: EntityKind, items: T[]): Set<string> => {
        const seen = new Set<string>();
        for (const item of items) {
            if (!item.id || !item.id.trim()) {
                recordError({
                    code: 'REQUIRED_FIELD_MISSING',
                    entityKind: kind,
                    entityId: item.id,
                    message: `${kind} record is missing a non-empty id.`,
                });
                continue;
            }
            if (seen.has(item.id)) {
                recordError({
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

    const industryIds = collectIds('industry', dataset.industries);
    const domainIds = collectIds('domain', dataset.domains);
    const classificationIds = collectIds('classification', dataset.classifications);
    const machineIds = collectIds('machine', dataset.machines);
    const subsystemIds = collectIds('subsystem', dataset.subsystems);
    const componentIds = collectIds('component', dataset.components);
    const workflowIds = collectIds('workflow', dataset.workflows);
    const failureIds = collectIds('failure', dataset.failures);
    const roleIds = collectIds('role', dataset.roles);

    const checkRefs = (
        sourceKind: EntityKind,
        sourceId: string,
        targetKind: EntityKind,
        targetSet: Set<string>,
        refs: string[],
        label: string
    ) => {
        for (const ref of refs) {
            if (!targetSet.has(ref)) {
                recordError({
                    code: 'MISSING_REFERENCE',
                    entityKind: sourceKind,
                    entityId: sourceId,
                    message: `${sourceKind} "${sourceId}" references missing ${targetKind} "${ref}" in ${label}.`,
                });
            }
        }
    };

    // Check M1-M14 completeness
    for (const expectedId of EXPECTED_MACHINE_IDS) {
        if (!machineIds.has(expectedId)) {
            recordError({
                code: 'MISSING_REQUIRED_MACHINE',
                entityKind: 'machine',
                entityId: expectedId,
                message: `Required machine ID "${expectedId}" from research §3.5 is missing.`,
            });
        }
    }

    // Validate Industries
    for (const ind of dataset.industries) {
        if (!ind.name?.trim() || !ind.description?.trim()) {
            recordError({
                code: 'REQUIRED_FIELD_MISSING',
                entityKind: 'industry',
                entityId: ind.id,
                message: `Industry "${ind.id}" is missing name or description.`,
            });
        }
        checkRefs('industry', ind.id, 'domain', domainIds, ind.relevantDomainIds, 'relevantDomainIds');
        checkRefs('industry', ind.id, 'machine', machineIds, ind.typicalMachineIds, 'typicalMachineIds');
        checkRefs('industry', ind.id, 'workflow', workflowIds, ind.typicalWorkflowIds, 'typicalWorkflowIds');
        checkRefs('industry', ind.id, 'role', roleIds, ind.associatedRoleIds, 'associatedRoleIds');
        checkRefs('industry', ind.id, 'classification', classificationIds, ind.relatedClassificationIds, 'relatedClassificationIds');
    }

    // Validate Domains
    for (const dom of dataset.domains) {
        if (!dom.name?.trim() || !dom.description?.trim() || !dom.purpose?.trim()) {
            recordError({
                code: 'REQUIRED_FIELD_MISSING',
                entityKind: 'domain',
                entityId: dom.id,
                message: `Domain "${dom.id}" is missing required fields.`,
            });
        }
        checkRefs('domain', dom.id, 'industry', industryIds, dom.relatedIndustryIds, 'relatedIndustryIds');
        checkRefs('domain', dom.id, 'classification', classificationIds, dom.classificationIds, 'classificationIds');
        checkRefs('domain', dom.id, 'machine', machineIds, dom.associatedMachineIds, 'associatedMachineIds');
    }

    // Validate Classifications & Hierarchy
    const classificationMap = new Map(dataset.classifications.map((c) => [c.id, c]));
    for (const cls of dataset.classifications) {
        if (!cls.name?.trim() || !cls.description?.trim() || !cls.workingPrinciple?.trim()) {
            recordError({
                code: 'REQUIRED_FIELD_MISSING',
                entityKind: 'classification',
                entityId: cls.id,
                message: `Classification "${cls.id}" is missing required fields.`,
            });
        }
        checkRefs('classification', cls.id, 'domain', domainIds, [cls.domainId], 'domainId');
        if (cls.parentId) {
            if (cls.parentId === cls.id) {
                recordError({
                    code: 'INVALID_HIERARCHY',
                    entityKind: 'classification',
                    entityId: cls.id,
                    message: `Classification "${cls.id}" cannot be its own parent.`,
                });
            } else if (!classificationIds.has(cls.parentId)) {
                recordError({
                    code: 'MISSING_REFERENCE',
                    entityKind: 'classification',
                    entityId: cls.id,
                    message: `Classification "${cls.id}" references missing parent classification "${cls.parentId}".`,
                });
            } else {
                // Detect cycles in parent chain
                const visited = new Set<string>([cls.id]);
                let curr: string | undefined = cls.parentId;
                while (curr) {
                    if (visited.has(curr)) {
                        recordError({
                            code: 'INVALID_HIERARCHY',
                            entityKind: 'classification',
                            entityId: cls.id,
                            message: `Cycle detected in classification hierarchy involving "${cls.id}" and "${curr}".`,
                        });
                        break;
                    }
                    visited.add(curr);
                    curr = classificationMap.get(curr)?.parentId;
                }
            }
        }
        if (cls.childIds) {
            checkRefs('classification', cls.id, 'classification', classificationIds, cls.childIds, 'childIds');
        }
        checkRefs('classification', cls.id, 'machine', machineIds, cls.relatedMachineIds, 'relatedMachineIds');
        checkRefs('classification', cls.id, 'subsystem', subsystemIds, cls.relatedSubsystemIds, 'relatedSubsystemIds');
        checkRefs('classification', cls.id, 'component', componentIds, cls.relatedComponentIds, 'relatedComponentIds');
    }

    // Validate Machines
    for (const machine of dataset.machines) {
        if (!machine.name?.trim() || !machine.description?.trim() || !machine.purpose?.trim()) {
            recordError({
                code: 'REQUIRED_FIELD_MISSING',
                entityKind: 'machine',
                entityId: machine.id,
                message: `Machine "${machine.id}" is missing required fields.`,
            });
        }
        checkRefs('machine', machine.id, 'classification', classificationIds, machine.classificationIds, 'classificationIds');
        checkRefs('machine', machine.id, 'industry', industryIds, machine.industryIds, 'industryIds');
        checkRefs('machine', machine.id, 'subsystem', subsystemIds, machine.subsystemIds, 'subsystemIds');
        checkRefs('machine', machine.id, 'component', componentIds, machine.componentIds, 'componentIds');
        checkRefs('machine', machine.id, 'workflow', workflowIds, machine.typicalWorkflowIds, 'typicalWorkflowIds');
        checkRefs('machine', machine.id, 'failure', failureIds, machine.failureIds, 'failureIds');
        checkRefs('machine', machine.id, 'role', roleIds, machine.relatedRoleIds, 'relatedRoleIds');
        if (!machine.sources || machine.sources.length === 0) {
            recordWarning({
                code: 'MISSING_SOURCE',
                entityKind: 'machine',
                entityId: machine.id,
                message: `Machine "${machine.id}" has no source references.`,
            });
        }
    }

    // Validate Subsystems
    for (const sub of dataset.subsystems) {
        if (!sub.name?.trim() || !sub.description?.trim() || !sub.purpose?.trim()) {
            recordError({
                code: 'REQUIRED_FIELD_MISSING',
                entityKind: 'subsystem',
                entityId: sub.id,
                message: `Subsystem "${sub.id}" is missing required fields.`,
            });
        }
        checkRefs('subsystem', sub.id, 'machine', machineIds, sub.parentMachineIds, 'parentMachineIds');
        checkRefs('subsystem', sub.id, 'component', componentIds, sub.componentIds, 'componentIds');
    }

    // Validate Components
    for (const comp of dataset.components) {
        if (
            !comp.identity?.name?.trim() ||
            !comp.identity?.description?.trim() ||
            !comp.purpose?.whyItExists?.trim() ||
            !comp.workingPrinciple?.operatingMechanism?.trim()
        ) {
            recordError({
                code: 'REQUIRED_FIELD_MISSING',
                entityKind: 'component',
                entityId: comp.id,
                message: `Component "${comp.id}" is missing required identity, purpose, or working principle fields.`,
            });
        }
        if (comp.id !== comp.identity.id) {
            recordError({
                code: 'ID_MISMATCH',
                entityKind: 'component',
                entityId: comp.id,
                message: `Component "${comp.id}" does not match identity.id "${comp.identity.id}".`,
            });
        }
        checkRefs('component', comp.id, 'subsystem', subsystemIds, comp.connections.parentSubsystemIds, 'parentSubsystemIds');
        checkRefs('component', comp.id, 'machine', machineIds, comp.connections.compatibleMachineIds, 'compatibleMachineIds');
        checkRefs('component', comp.id, 'component', componentIds, comp.connections.connectedComponentIds, 'connectedComponentIds');
        checkRefs('component', comp.id, 'failure', failureIds, comp.failureKnowledge.failureIds, 'failureIds');
        checkRefs('component', comp.id, 'role', roleIds, comp.relatedRoleIds, 'relatedRoleIds');
        if (!comp.sources || comp.sources.length === 0) {
            recordWarning({
                code: 'MISSING_SOURCE',
                entityKind: 'component',
                entityId: comp.id,
                message: `Component "${comp.id}" has no source references.`,
            });
        }
    }

    // Validate Workflows, Failures, Roles
    for (const wf of dataset.workflows) {
        checkRefs('workflow', wf.id, 'machine', machineIds, wf.machineIds, 'machineIds');
        checkRefs('workflow', wf.id, 'role', roleIds, wf.roleIds, 'roleIds');
    }
    for (const fail of dataset.failures) {
        checkRefs('failure', fail.id, 'machine', machineIds, fail.affectedMachineIds, 'affectedMachineIds');
        checkRefs('failure', fail.id, 'component', componentIds, fail.affectedComponentIds, 'affectedComponentIds');
    }
    for (const role of dataset.roles) {
        checkRefs('role', role.id, 'machine', machineIds, role.relatedMachineIds, 'relatedMachineIds');
        checkRefs('role', role.id, 'component', componentIds, role.relatedComponentIds, 'relatedComponentIds');
    }

    // Validate generated relationship endpoints
    const relationships = buildKnowledgeRelationships(dataset);
    const kindToSet: Record<EntityKind, Set<string>> = {
        industry: industryIds,
        domain: domainIds,
        classification: classificationIds,
        machine: machineIds,
        subsystem: subsystemIds,
        component: componentIds,
        workflow: workflowIds,
        failure: failureIds,
        role: roleIds,
    };
    for (const rel of relationships) {
        if (!kindToSet[rel.fromKind].has(rel.fromId)) {
            recordError({
                code: 'BROKEN_RELATIONSHIP',
                entityKind: rel.fromKind,
                entityId: rel.fromId,
                message: `Relationship "${rel.id}" has missing source ${rel.fromKind} "${rel.fromId}".`,
            });
        }
        if (!kindToSet[rel.toKind].has(rel.toId)) {
            recordError({
                code: 'BROKEN_RELATIONSHIP',
                entityKind: rel.toKind,
                entityId: rel.toId,
                message: `Relationship "${rel.id}" has missing target ${rel.toKind} "${rel.toId}".`,
            });
        }
    }

    return {
        valid: errors.length === 0,
        totals: {
            industries: dataset.industries.length,
            domains: dataset.domains.length,
            classifications: dataset.classifications.length,
            machines: dataset.machines.length,
            subsystems: dataset.subsystems.length,
            components: dataset.components.length,
            workflows: dataset.workflows.length,
            failures: dataset.failures.length,
            roles: dataset.roles.length,
            relationships: relationships.length,
        },
        missingReferences,
        duplicateIds,
        errors,
        warnings,
    };
}

export function assertValidKnowledgeDataset(
    dataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET
): ValidationReport {
    const report = validateKnowledgeDataset(dataset);
    if (!report.valid) {
        const preview = report.errors
            .slice(0, 5)
            .map((e) => `[${e.code}] ${e.message}`)
            .join('\n');
        throw new Error(
            `Robotics Knowledge validation failed with ${report.errors.length} error(s):\n${preview}`
        );
    }
    return report;
}
