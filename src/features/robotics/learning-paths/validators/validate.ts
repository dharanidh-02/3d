import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { PartsExplorerDataset } from '../../parts-explorer/schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import type {
    LearningPathsDataset,
    LearnerProgressRecord,
    LearningValidationIssue,
    LearningPathsValidationReport,
} from '../schemas/types';
import { DEFAULT_LEARNING_PATHS_DATASET } from '../queries/retrieval';
import { detectCircularDependencies } from '../prerequisites/engine';

export function validateLearningPaths(
    lpDataset: LearningPathsDataset = DEFAULT_LEARNING_PATHS_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    partsDataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET,
    progressRecords: LearnerProgressRecord[] = []
): LearningPathsValidationReport {
    const errors: LearningValidationIssue[] = [];
    const warnings: LearningValidationIssue[] = [];
    const circularDependencies: LearningValidationIssue[] = [];
    const missingReferences: LearningValidationIssue[] = [];
    const duplicateIds: LearningValidationIssue[] = [];

    const addError = (issue: Omit<LearningValidationIssue, 'severity'>) => {
        const full: LearningValidationIssue = { severity: 'error', ...issue };
        errors.push(full);
        if (issue.code === 'DUPLICATE_ID') duplicateIds.push(full);
        if (issue.code === 'MISSING_REFERENCE') missingReferences.push(full);
        if (issue.code === 'CIRCULAR_DEPENDENCY') circularDependencies.push(full);
    };

    const addWarning = (issue: Omit<LearningValidationIssue, 'severity'>) => {
        warnings.push({ severity: 'warning', ...issue });
    };

    const collectUnique = <T extends { id: string }>(type: string, items: T[]): Set<string> => {
        const seen = new Set<string>();
        for (const item of items) {
            if (!item.id?.trim()) {
                addError({
                    code: 'MISSING_REQUIRED_FIELD',
                    entityType: type,
                    entityId: item.id,
                    message: `${type} is missing a non-empty id.`,
                });
                continue;
            }
            if (seen.has(item.id)) {
                addError({
                    code: 'DUPLICATE_ID',
                    entityType: type,
                    entityId: item.id,
                    message: `Duplicate ${type} id "${item.id}".`,
                });
            }
            seen.add(item.id);
        }
        return seen;
    };

    const pathIds = collectUnique('learning-path', lpDataset.paths);
    const moduleIds = collectUnique('learning-module', lpDataset.modules);
    const topicIds = collectUnique('learning-topic', lpDataset.topics);
    const activityIds = collectUnique('learning-activity', lpDataset.activities);
    const assessmentIds = collectUnique('assessment-mapping', lpDataset.assessments);
    const competencyCodes = new Set(lpDataset.competencyLevels.map((c) => c.code));

    const industryIds = new Set(knowledgeDataset.industries.map((i) => i.id));
    const domainIds = new Set(knowledgeDataset.domains.map((d) => d.id));
    const machineIds = new Set(knowledgeDataset.machines.map((m) => m.id));
    const subsystemIds = new Set(knowledgeDataset.subsystems.map((s) => s.id));
    const componentIds = new Set(partsDataset.components.map((c) => c.id));
    const internalPartIds = new Set(partsDataset.internalParts.map((ip) => ip.id));
    const roleIds = new Set(knowledgeDataset.roles.map((r) => r.id));

    const checkRefs = (
        entityType: string,
        entityId: string,
        targetType: string,
        targetSet: Set<string>,
        refs: string[],
        field: string
    ) => {
        for (const ref of refs) {
            if (!targetSet.has(ref)) {
                addError({
                    code: 'MISSING_REFERENCE',
                    entityType,
                    entityId,
                    message: `${entityType} "${entityId}" references missing ${targetType} "${ref}" in ${field}.`,
                });
            }
        }
    };

    // Validate Paths
    let competencyMappings = 0;
    for (const path of lpDataset.paths) {
        checkRefs('learning-path', path.id, 'industry', industryIds, path.industryIds, 'industryIds');
        checkRefs('learning-path', path.id, 'domain', domainIds, path.domainIds, 'domainIds');
        checkRefs('learning-path', path.id, 'role', roleIds, path.roleIds, 'roleIds');
        checkRefs('learning-path', path.id, 'learning-path', pathIds, path.prerequisitePathIds, 'prerequisitePathIds');
        checkRefs('learning-path', path.id, 'learning-module', moduleIds, path.moduleIds, 'moduleIds');
        checkRefs('learning-path', path.id, 'learning-activity', activityIds, path.requiredActivityIds, 'requiredActivityIds');
        checkRefs('learning-path', path.id, 'assessment-mapping', assessmentIds, path.assessmentIds, 'assessmentIds');
        if (!competencyCodes.has(path.difficultyLevel)) {
            addError({
                code: 'INVALID_COMPETENCY_LEVEL',
                entityType: 'learning-path',
                entityId: path.id,
                message: `Learning path "${path.id}" has invalid difficultyLevel "${path.difficultyLevel}".`,
            });
        }
        competencyMappings += path.expectedCompetencies.length;
        if (path.completionCriteria.length === 0) {
            addWarning({
                code: 'MISSING_COMPLETION_CRITERIA',
                entityType: 'learning-path',
                entityId: path.id,
                message: `Learning path "${path.id}" has no completionCriteria.`,
            });
        }
    }

    // Validate Modules & Prerequisite Relationships
    let prerequisiteRelationships = 0;
    for (const mod of lpDataset.modules) {
        checkRefs('learning-module', mod.id, 'learning-path', pathIds, [mod.pathId], 'pathId');
        checkRefs('learning-module', mod.id, 'learning-topic', topicIds, mod.topicIds, 'topicIds');
        checkRefs('learning-module', mod.id, 'learning-module', moduleIds, mod.prerequisiteModuleIds, 'prerequisiteModuleIds');
        prerequisiteRelationships += mod.prerequisiteModuleIds.length;

        if (mod.optionalPrerequisiteModuleIds) {
            checkRefs('learning-module', mod.id, 'learning-module', moduleIds, mod.optionalPrerequisiteModuleIds, 'optionalPrerequisiteModuleIds');
            prerequisiteRelationships += mod.optionalPrerequisiteModuleIds.length;
        }
        for (const group of mod.alternativePrerequisiteGroups ?? []) {
            checkRefs('learning-module', mod.id, 'learning-module', moduleIds, group, 'alternativePrerequisiteGroups');
            prerequisiteRelationships += group.length;
        }

        checkRefs('learning-module', mod.id, 'machine', machineIds, mod.relatedMachineIds, 'relatedMachineIds');
        checkRefs('learning-module', mod.id, 'component', componentIds, mod.relatedComponentIds, 'relatedComponentIds');
        checkRefs('learning-module', mod.id, 'learning-activity', activityIds, mod.activityIds, 'activityIds');
        checkRefs('learning-module', mod.id, 'assessment-mapping', assessmentIds, mod.assessmentIds, 'assessmentIds');
        checkRefs('learning-module', mod.id, 'learning-topic', topicIds, mod.completionConditions.requiredTopicIds, 'completionConditions.requiredTopicIds');
        checkRefs('learning-module', mod.id, 'learning-activity', activityIds, mod.completionConditions.requiredActivityIds, 'completionConditions.requiredActivityIds');
        checkRefs('learning-module', mod.id, 'assessment-mapping', assessmentIds, mod.completionConditions.requiredAssessmentIds, 'completionConditions.requiredAssessmentIds');

        if (!competencyCodes.has(mod.difficultyLevel)) {
            addError({
                code: 'INVALID_COMPETENCY_LEVEL',
                entityType: 'learning-module',
                entityId: mod.id,
                message: `Module "${mod.id}" has invalid difficultyLevel "${mod.difficultyLevel}".`,
            });
        }
        competencyMappings++;
    }

    // Circular dependencies
    const cycles = detectCircularDependencies(lpDataset.modules);
    for (const cycle of cycles) {
        addError({
            code: 'CIRCULAR_DEPENDENCY',
            entityType: 'learning-module',
            entityId: cycle[0],
            message: `Circular module prerequisite detected: ${cycle.join(' -> ')}.`,
        });
    }

    // Validate Topics
    for (const topic of lpDataset.topics) {
        checkRefs('learning-topic', topic.id, 'learning-module', moduleIds, [topic.moduleId], 'moduleId');
        checkRefs('learning-topic', topic.id, 'domain', domainIds, [topic.domainId], 'domainId');
        checkRefs('learning-topic', topic.id, 'machine', machineIds, topic.machineIds, 'machineIds');
        checkRefs('learning-topic', topic.id, 'subsystem', subsystemIds, topic.subsystemIds, 'subsystemIds');
        checkRefs('learning-topic', topic.id, 'component', componentIds, topic.componentIds, 'componentIds');
        checkRefs('learning-topic', topic.id, 'internal-part', internalPartIds, topic.internalPartIds, 'internalPartIds');
        checkRefs('learning-topic', topic.id, 'learning-activity', activityIds, topic.activityIds, 'activityIds');
        checkRefs('learning-topic', topic.id, 'learning-topic', topicIds, topic.prerequisiteTopicIds, 'prerequisiteTopicIds');
    }

    // Validate Activities
    for (const act of lpDataset.activities) {
        checkRefs('learning-activity', act.id, 'learning-topic', topicIds, [act.topicId], 'topicId');
        if (act.machineId) {
            checkRefs('learning-activity', act.id, 'machine', machineIds, [act.machineId], 'machineId');
        }
        if (act.componentId) {
            checkRefs('learning-activity', act.id, 'component', componentIds, [act.componentId], 'componentId');
        }
        checkRefs('learning-activity', act.id, 'learning-activity', activityIds, act.requiredPrerequisites, 'requiredPrerequisites');
    }

    // Validate Assessments
    for (const assess of lpDataset.assessments) {
        checkRefs('assessment-mapping', assess.id, 'learning-module', moduleIds, [assess.moduleId], 'moduleId');
        checkRefs('assessment-mapping', assess.id, 'learning-topic', topicIds, [assess.topicId], 'topicId');
        if (!competencyCodes.has(assess.competencyLevel)) {
            addError({
                code: 'INVALID_COMPETENCY_LEVEL',
                entityType: 'assessment-mapping',
                entityId: assess.id,
                message: `Assessment "${assess.id}" has invalid competencyLevel "${assess.competencyLevel}".`,
            });
        }
        competencyMappings++;
    }

    // Validate Role Pathways
    const seenRoles = new Set<string>();
    for (const rp of lpDataset.rolePathways) {
        if (seenRoles.has(rp.roleId)) {
            addError({
                code: 'DUPLICATE_ID',
                entityType: 'role-pathway',
                entityId: rp.roleId,
                message: `Duplicate role pathway for "${rp.roleId}".`,
            });
        }
        seenRoles.add(rp.roleId);
        checkRefs('role-pathway', rp.roleId, 'role', roleIds, [rp.roleId], 'roleId');
        checkRefs('role-pathway', rp.roleId, 'learning-path', pathIds, rp.recommendedPathIds, 'recommendedPathIds');
        checkRefs('role-pathway', rp.roleId, 'learning-module', moduleIds, rp.requiredModuleIds, 'requiredModuleIds');
        checkRefs('role-pathway', rp.roleId, 'component', componentIds, rp.requiredComponentIds, 'requiredComponentIds');
        checkRefs('role-pathway', rp.roleId, 'machine', machineIds, rp.relevantMachineIds, 'relevantMachineIds');
        checkRefs('role-pathway', rp.roleId, 'assessment-mapping', assessmentIds, rp.assessmentIds, 'assessmentIds');
        competencyMappings++;
    }

    // Validate Progress Records (when provided)
    for (const prog of progressRecords) {
        checkRefs('learner-progress', prog.learnerId, 'learning-path', pathIds, [prog.pathId], 'pathId');
        if (prog.currentModuleId) {
            checkRefs('learner-progress', prog.learnerId, 'learning-module', moduleIds, [prog.currentModuleId], 'currentModuleId');
        }
        checkRefs('learner-progress', prog.learnerId, 'learning-module', moduleIds, prog.completedModuleIds, 'completedModuleIds');
        checkRefs('learner-progress', prog.learnerId, 'learning-topic', topicIds, prog.completedTopicIds, 'completedTopicIds');
        checkRefs('learner-progress', prog.learnerId, 'learning-activity', activityIds, prog.completedActivityIds, 'completedActivityIds');
        if (prog.completionPercentage < 0 || prog.completionPercentage > 100) {
            addError({
                code: 'INVALID_PROGRESS',
                entityType: 'learner-progress',
                entityId: prog.learnerId,
                message: `Progress for "${prog.learnerId}" has out-of-range completionPercentage ${prog.completionPercentage}.`,
            });
        }
    }

    return {
        valid: errors.length === 0,
        totals: {
            learningPaths: lpDataset.paths.length,
            learningModules: lpDataset.modules.length,
            topics: lpDataset.topics.length,
            activities: lpDataset.activities.length,
            assessmentMappings: lpDataset.assessments.length,
            rolePathways: lpDataset.rolePathways.length,
            prerequisiteRelationships,
            competencyMappings,
        },
        circularDependencies,
        missingReferences,
        duplicateIds,
        errors,
        warnings,
    };
}

export function assertValidLearningPaths(
    lpDataset: LearningPathsDataset = DEFAULT_LEARNING_PATHS_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    partsDataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET,
    progressRecords: LearnerProgressRecord[] = []
): LearningPathsValidationReport {
    const report = validateLearningPaths(lpDataset, knowledgeDataset, partsDataset, progressRecords);
    if (!report.valid) {
        const preview = report.errors
            .slice(0, 5)
            .map((e) => `[${e.code}] ${e.message}`)
            .join('\n');
        throw new Error(
            `Learning Paths validation failed with ${report.errors.length} error(s):\n${preview}`
        );
    }
    return report;
}
