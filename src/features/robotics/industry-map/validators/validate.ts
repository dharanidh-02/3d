import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type {
    IndustryMapDataset,
    IndustryMapEdge,
    IndustryMapEntityKind,
    IndustryMapValidationIssue,
    IndustryMapValidationReport,
} from '../schemas/types';
import {
    DEFAULT_INDUSTRY_MAP_DATASET,
    buildIndustryMapEdges,
} from '../relationships/engine';

export function validateIndustryMap(
    mapDataset: IndustryMapDataset = DEFAULT_INDUSTRY_MAP_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    explicitEdges?: IndustryMapEdge[]
): IndustryMapValidationReport {
    const errors: IndustryMapValidationIssue[] = [];
    const warnings: IndustryMapValidationIssue[] = [];
    const duplicateRecords: IndustryMapValidationIssue[] = [];
    const invalidReferences: IndustryMapValidationIssue[] = [];

    const addError = (issue: Omit<IndustryMapValidationIssue, 'severity'>) => {
        const full: IndustryMapValidationIssue = { severity: 'error', ...issue };
        errors.push(full);
        if (issue.code === 'DUPLICATE_ID' || issue.code === 'DUPLICATE_RELATIONSHIP') {
            duplicateRecords.push(full);
        }
        if (issue.code === 'INVALID_REFERENCE' || issue.code === 'BROKEN_MAPPING_PATH') {
            invalidReferences.push(full);
        }
    };

    const addWarning = (issue: Omit<IndustryMapValidationIssue, 'severity'>) => {
        warnings.push({ severity: 'warning', ...issue });
    };

    // Feature 1 reference sets
    const industryIds = new Set(knowledgeDataset.industries.map((i) => i.id));
    const domainIds = new Set(knowledgeDataset.domains.map((d) => d.id));
    const classificationIds = new Set(knowledgeDataset.classifications.map((c) => c.id));
    const machineIds = new Set(knowledgeDataset.machines.map((m) => m.id));
    const subsystemIds = new Set(knowledgeDataset.subsystems.map((s) => s.id));
    const componentIds = new Set(knowledgeDataset.components.map((c) => c.id));
    const failureIds = new Set(knowledgeDataset.failures.map((f) => f.id));

    const collectUnique = <T extends { id: string }>(
        kind: IndustryMapEntityKind | 'mapping',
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

    const systemIds = collectUnique('system', mapDataset.systems);
    const lifecycleIds = new Set(mapDataset.lifecycleStages.map((l) => l.id));
    const workflowIds = collectUnique('workflow', mapDataset.workflows);
    const roleIds = collectUnique('role', mapDataset.roles);
    const skillIds = collectUnique('skill', mapDataset.skills);
    const simulationIds = collectUnique('scenario', mapDataset.simulations);
    const assessmentIds = collectUnique('assessment', mapDataset.assessments);
    collectUnique('mapping', mapDataset.mappings);

    const checkRefs = (
        srcKind: IndustryMapEntityKind | 'mapping',
        srcId: string,
        targetKind: IndustryMapEntityKind,
        targetSet: Set<string>,
        refs: string[],
        field: string
    ) => {
        for (const ref of refs) {
            if (!targetSet.has(ref)) {
                addError({
                    code: 'INVALID_REFERENCE',
                    entityKind: srcKind,
                    entityId: srcId,
                    message: `${srcKind} "${srcId}" references unknown ${targetKind} "${ref}" in ${field}.`,
                });
            }
        }
    };

    const industriesMapped = new Set<string>();
    const domainsConnected = new Set<string>();
    const classificationsConnected = new Set<string>();
    const machinesLinked = new Set<string>();

    // Validate Systems
    for (const sys of mapDataset.systems) {
        if (!sys.name?.trim() || !sys.description?.trim() || !sys.purpose?.trim()) {
            addError({
                code: 'MISSING_REQUIRED_FIELD',
                entityKind: 'system',
                entityId: sys.id,
                message: `System "${sys.id}" is missing required fields.`,
            });
        }
        checkRefs('system', sys.id, 'industry', industryIds, sys.industryIds, 'industryIds');
        checkRefs('system', sys.id, 'domain', domainIds, sys.domainIds, 'domainIds');
        checkRefs('system', sys.id, 'classification', classificationIds, sys.classificationIds, 'classificationIds');
        checkRefs('system', sys.id, 'machine', machineIds, sys.primaryMachineIds, 'primaryMachineIds');
        checkRefs('system', sys.id, 'machine', machineIds, sys.supportingMachineIds, 'supportingMachineIds');
        checkRefs('system', sys.id, 'machine', machineIds, sys.machineIds, 'machineIds');
        checkRefs('system', sys.id, 'subsystem', subsystemIds, sys.subsystemIds, 'subsystemIds');
        checkRefs('system', sys.id, 'component', componentIds, sys.componentIds, 'componentIds');
        checkRefs('system', sys.id, 'component', componentIds, sys.automationEquipmentIds, 'automationEquipmentIds');
        checkRefs('system', sys.id, 'component', componentIds, sys.sensorIds, 'sensorIds');
        checkRefs('system', sys.id, 'component', componentIds, sys.controlEquipmentIds, 'controlEquipmentIds');
        checkRefs('system', sys.id, 'component', componentIds, sys.safetyEquipmentIds, 'safetyEquipmentIds');
        checkRefs('system', sys.id, 'workflow', workflowIds, sys.workflowIds, 'workflowIds');
        checkRefs('system', sys.id, 'role', roleIds, sys.roleIds, 'roleIds');

        for (const id of sys.industryIds) if (industryIds.has(id)) industriesMapped.add(id);
        for (const id of sys.domainIds) if (domainIds.has(id)) domainsConnected.add(id);
        for (const id of sys.classificationIds) if (classificationIds.has(id)) classificationsConnected.add(id);
        for (const id of sys.machineIds) if (machineIds.has(id)) machinesLinked.add(id);
    }

    // Validate Workflows
    for (const wf of mapDataset.workflows) {
        for (const stageId of wf.lifecycleStageIds) {
            if (!lifecycleIds.has(stageId)) {
                addError({
                    code: 'INVALID_REFERENCE',
                    entityKind: 'workflow',
                    entityId: wf.id,
                    message: `Workflow "${wf.id}" references unknown lifecycleStageId "${stageId}".`,
                });
            }
        }
        checkRefs('workflow', wf.id, 'industry', industryIds, wf.industryIds, 'industryIds');
        checkRefs('workflow', wf.id, 'system', systemIds, wf.systemIds, 'systemIds');
        checkRefs('workflow', wf.id, 'machine', machineIds, wf.machineIds, 'machineIds');
        checkRefs('workflow', wf.id, 'component', componentIds, wf.requiredComponentIds, 'requiredComponentIds');
        checkRefs('workflow', wf.id, 'role', roleIds, wf.responsibleRoleIds, 'responsibleRoleIds');
        checkRefs('workflow', wf.id, 'failure', failureIds, wf.relatedFailureIds, 'relatedFailureIds');
    }

    // Validate Roles
    for (const role of mapDataset.roles) {
        checkRefs('role', role.id, 'industry', industryIds, role.industryIds, 'industryIds');
        checkRefs('role', role.id, 'system', systemIds, role.systemIds, 'systemIds');
        checkRefs('role', role.id, 'machine', machineIds, role.machineIds, 'machineIds');
        checkRefs('role', role.id, 'workflow', workflowIds, role.workflowIds, 'workflowIds');
        checkRefs('role', role.id, 'skill', skillIds, role.careerSkillIds, 'careerSkillIds');
    }

    // Validate Skills
    for (const skill of mapDataset.skills) {
        checkRefs('skill', skill.id, 'role', roleIds, skill.roleIds, 'roleIds');
        checkRefs('skill', skill.id, 'workflow', workflowIds, skill.workflowIds, 'workflowIds');
        checkRefs('skill', skill.id, 'machine', machineIds, skill.relatedMachineIds, 'relatedMachineIds');
        checkRefs('skill', skill.id, 'component', componentIds, skill.relatedComponentIds, 'relatedComponentIds');
    }

    // Validate Simulations & Assessments
    for (const sim of mapDataset.simulations) {
        checkRefs('scenario', sim.id, 'failure', failureIds, [sim.failureId], 'failureId');
    }
    for (const assess of mapDataset.assessments) {
        checkRefs('assessment', assess.id, 'scenario', simulationIds, [assess.scenarioId], 'scenarioId');
        checkRefs('assessment', assess.id, 'skill', skillIds, [assess.careerSkillId], 'careerSkillId');
    }

    // Validate Thirteen-Step Mappings (completeness + broken path detection)
    let completeMappingPaths = 0;
    let incompleteMappingPaths = 0;

    for (const m of mapDataset.mappings) {
        const hasAllTextFields =
            Boolean(m.operation?.trim()) &&
            Boolean(m.simulationDescription?.trim()) &&
            Boolean(m.threeDInteraction?.trim()) &&
            Boolean(m.assessmentCriteria?.trim());

        const refsValid =
            industryIds.has(m.industryId) &&
            classificationIds.has(m.classificationId) &&
            systemIds.has(m.systemId) &&
            machineIds.has(m.machineId) &&
            componentIds.has(m.componentId) &&
            roleIds.has(m.roleId) &&
            workflowIds.has(m.workflowId) &&
            failureIds.has(m.failureId) &&
            simulationIds.has(m.simulationScenarioId) &&
            assessmentIds.has(m.assessmentId) &&
            skillIds.has(m.careerSkillId);

        if (!hasAllTextFields || !refsValid) {
            incompleteMappingPaths++;
            addError({
                code: 'BROKEN_MAPPING_PATH',
                entityKind: 'mapping',
                entityId: m.id,
                message: `Thirteen-step mapping "${m.id}" is incomplete or has broken entity references.`,
            });
        } else {
            completeMappingPaths++;
        }

        checkRefs('mapping', m.id, 'industry', industryIds, [m.industryId], 'industryId');
        checkRefs('mapping', m.id, 'classification', classificationIds, [m.classificationId], 'classificationId');
        checkRefs('mapping', m.id, 'system', systemIds, [m.systemId], 'systemId');
        checkRefs('mapping', m.id, 'machine', machineIds, [m.machineId], 'machineId');
        checkRefs('mapping', m.id, 'component', componentIds, [m.componentId], 'componentId');
        checkRefs('mapping', m.id, 'role', roleIds, [m.roleId], 'roleId');
        checkRefs('mapping', m.id, 'workflow', workflowIds, [m.workflowId], 'workflowId');
        checkRefs('mapping', m.id, 'failure', failureIds, [m.failureId], 'failureId');
        checkRefs('mapping', m.id, 'scenario', simulationIds, [m.simulationScenarioId], 'simulationScenarioId');
        checkRefs('mapping', m.id, 'assessment', assessmentIds, [m.assessmentId], 'assessmentId');
        checkRefs('mapping', m.id, 'skill', skillIds, [m.careerSkillId], 'careerSkillId');
    }

    // Validate Relationship Edges (duplicates + endpoint existence)
    const edges = explicitEdges ?? buildIndustryMapEdges(mapDataset, knowledgeDataset);
    const seenEdgeKeys = new Set<string>();
    const kindToSet: Record<IndustryMapEntityKind, Set<string>> = {
        industry: industryIds,
        domain: domainIds,
        classification: classificationIds,
        system: systemIds,
        machine: machineIds,
        subsystem: subsystemIds,
        component: componentIds,
        workflow: workflowIds,
        role: roleIds,
        skill: skillIds,
        failure: failureIds,
        scenario: simulationIds,
        assessment: assessmentIds,
    };

    for (const edge of edges) {
        const sig = `${edge.type}:${edge.fromKind}:${edge.fromId}->${edge.toKind}:${edge.toId}`;
        if (seenEdgeKeys.has(sig)) {
            addError({
                code: 'DUPLICATE_RELATIONSHIP',
                entityKind: 'relationship',
                entityId: edge.id,
                message: `Duplicate relationship edge "${sig}".`,
            });
        }
        seenEdgeKeys.add(sig);

        if (!kindToSet[edge.fromKind].has(edge.fromId)) {
            addError({
                code: 'INVALID_REFERENCE',
                entityKind: 'relationship',
                entityId: edge.id,
                message: `Relationship "${edge.id}" has missing source ${edge.fromKind} "${edge.fromId}".`,
            });
        }
        if (!kindToSet[edge.toKind].has(edge.toId)) {
            addError({
                code: 'INVALID_REFERENCE',
                entityKind: 'relationship',
                entityId: edge.id,
                message: `Relationship "${edge.id}" has missing target ${edge.toKind} "${edge.toId}".`,
            });
        }
    }

    // Advisory warnings if any Feature 1 industries have no systems directly mapped yet
    for (const ind of knowledgeDataset.industries) {
        if (!industriesMapped.has(ind.id)) {
            addWarning({
                code: 'INDUSTRY_WITHOUT_SYSTEM',
                entityKind: 'industry',
                entityId: ind.id,
                message: `Industry "${ind.id}" is connected via domains/machines in Feature 1 but has no dedicated SystemRecord yet.`,
            });
        }
    }

    return {
        valid: errors.length === 0,
        totals: {
            industriesMapped: industriesMapped.size,
            domainsConnected: domainsConnected.size,
            classificationsConnected: classificationsConnected.size,
            systems: mapDataset.systems.length,
            machinesLinked: machinesLinked.size,
            lifecycleStages: mapDataset.lifecycleStages.length,
            workflows: mapDataset.workflows.length,
            roles: mapDataset.roles.length,
            skills: mapDataset.skills.length,
            relationshipEdges: edges.length,
            completeMappingPaths,
            incompleteMappingPaths,
        },
        duplicateRecords,
        invalidReferences,
        errors,
        warnings,
    };
}

export function assertValidIndustryMap(
    mapDataset: IndustryMapDataset = DEFAULT_INDUSTRY_MAP_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET
): IndustryMapValidationReport {
    const report = validateIndustryMap(mapDataset, knowledgeDataset);
    if (!report.valid) {
        const preview = report.errors
            .slice(0, 5)
            .map((e) => `[${e.code}] ${e.message}`)
            .join('\n');
        throw new Error(
            `Industry Map validation failed with ${report.errors.length} error(s):\n${preview}`
        );
    }
    return report;
}
