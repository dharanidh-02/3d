import type {
    LearningModuleRecord,
    LearningPathRecord,
    LearnerProgressRecord,
    NextModuleRecommendation,
} from '../schemas/types';
import {
    checkModulePrerequisites,
    generateLearningSequence,
} from '../prerequisites/engine';

export function calculateCompletionPercentage(
    path: LearningPathRecord,
    progress: Pick<LearnerProgressRecord, 'completedModuleIds'>
): number {
    if (path.moduleIds.length === 0) return 0;
    const completed = new Set(progress.completedModuleIds);
    const doneCount = path.moduleIds.filter((id) => completed.has(id)).length;
    return Math.round((doneCount / path.moduleIds.length) * 100);
}

/**
 * Enforces Section 7: Learners cannot be marked as having completed a module
 * unless all required topics, activities, and passed assessments are satisfied.
 */
export function canCompleteModule(
    module: LearningModuleRecord,
    progress: LearnerProgressRecord
): { eligible: boolean; missingRequirements: string[] } {
    const missing: string[] = [];
    const completedTopics = new Set(progress.completedTopicIds);
    const completedActivities = new Set(progress.completedActivityIds);
    const passedAssessments = new Set(
        progress.assessmentResults.filter((r) => r.passed).map((r) => r.assessmentId)
    );

    const prereqCheck = checkModulePrerequisites(module, progress);
    if (!prereqCheck.satisfied) {
        missing.push(prereqCheck.reason);
    }

    for (const tId of module.completionConditions.requiredTopicIds) {
        if (!completedTopics.has(tId)) missing.push(`Missing topic: ${tId}`);
    }
    for (const aId of module.completionConditions.requiredActivityIds) {
        if (!completedActivities.has(aId)) missing.push(`Missing activity: ${aId}`);
    }
    for (const asId of module.completionConditions.requiredAssessmentIds) {
        if (!passedAssessments.has(asId)) missing.push(`Unpassed assessment: ${asId}`);
    }

    return { eligible: missing.length === 0, missingRequirements: missing };
}

export function completeModuleIfEligible(
    module: LearningModuleRecord,
    path: LearningPathRecord,
    progress: LearnerProgressRecord
): { updated: LearnerProgressRecord; completed: boolean; missingRequirements: string[] } {
    const check = canCompleteModule(module, progress);
    if (!check.eligible) {
        return { updated: progress, completed: false, missingRequirements: check.missingRequirements };
    }

    const completedModuleIds = progress.completedModuleIds.includes(module.id)
        ? progress.completedModuleIds
        : [...progress.completedModuleIds, module.id];

    const completionPercentage = calculateCompletionPercentage(path, { completedModuleIds });
    const isPathComplete = completionPercentage === 100;

    return {
        completed: true,
        missingRequirements: [],
        updated: {
            ...progress,
            completedModuleIds,
            completionPercentage,
            status: isPathComplete ? 'Completed' : 'In Progress',
            competencyLevel: module.difficultyLevel,
        },
    };
}

export function recommendNextModule(
    pathId: string,
    allModules: LearningModuleRecord[],
    progress?: LearnerProgressRecord
): NextModuleRecommendation {
    const sequence = generateLearningSequence(pathId, allModules, progress);
    if (sequence.length === 0) {
        return {
            module: null,
            reason: `No modules found for learning path "${pathId}".`,
            missingPrerequisites: [],
        };
    }

    const nextAvailable = sequence.find((step) => step.status === 'available');
    if (nextAvailable) {
        return {
            module: nextAvailable.module,
            reason: nextAvailable.reason,
            missingPrerequisites: [],
        };
    }

    const allCompleted = sequence.every((step) => step.status === 'completed');
    if (allCompleted) {
        return {
            module: null,
            reason: 'All modules in this learning path are already completed.',
            missingPrerequisites: [],
        };
    }

    const nextLocked = sequence.find((step) => step.status === 'locked');
    const missing = nextLocked
        ? checkModulePrerequisites(nextLocked.module, progress).missingModuleIds
        : [];
    return {
        module: null,
        reason: nextLocked
            ? `Next module "${nextLocked.module.id}" is locked pending prerequisites.`
            : 'No available module found.',
        missingPrerequisites: missing,
    };
}
