import type {
    LearningPathsDataset,
    LearningPathRecord,
    LearningModuleRecord,
    LearningTopicRecord,
    LearningActivityRecord,
    AssessmentMappingRecord,
    RoleLearningPathway,
    LearnerProgressRecord,
    PrerequisiteCheckResult,
    LearningSequenceStep,
    NextModuleRecommendation,
    LearningPathSearchResult,
} from '../schemas/types';
import { COMPETENCY_LEVELS } from '../data/competencyLevels';
import { LEARNING_PATHS } from '../data/paths';
import { LEARNING_MODULES } from '../data/modules';
import { LEARNING_TOPICS } from '../data/topics';
import { LEARNING_ACTIVITIES } from '../data/activities';
import { ASSESSMENT_MAPPINGS } from '../data/assessments';
import { ROLE_PATHWAYS } from '../data/rolePaths';
import {
    checkModulePrerequisites,
    generateLearningSequence,
} from '../prerequisites/engine';
import { recommendNextModule } from '../progression/service';

export const DEFAULT_LEARNING_PATHS_DATASET: LearningPathsDataset = {
    competencyLevels: COMPETENCY_LEVELS,
    paths: LEARNING_PATHS,
    modules: LEARNING_MODULES,
    topics: LEARNING_TOPICS,
    activities: LEARNING_ACTIVITIES,
    assessments: ASSESSMENT_MAPPINGS,
    rolePathways: ROLE_PATHWAYS,
};

const defaultDs = DEFAULT_LEARNING_PATHS_DATASET;

export function getAllLearningPaths(
    dataset: LearningPathsDataset = defaultDs
): LearningPathRecord[] {
    return dataset.paths;
}

export function getLearningPathById(
    pathId: string,
    dataset: LearningPathsDataset = defaultDs
): LearningPathRecord | undefined {
    return dataset.paths.find((p) => p.id === pathId);
}

export function getLearningPathsByDomain(
    domainId: string,
    dataset: LearningPathsDataset = defaultDs
): LearningPathRecord[] {
    return dataset.paths.filter((p) => p.domainIds.includes(domainId));
}

export function getLearningPathsByIndustry(
    industryId: string,
    dataset: LearningPathsDataset = defaultDs
): LearningPathRecord[] {
    return dataset.paths.filter((p) => p.industryIds.includes(industryId));
}

export function getLearningPathsByRole(
    roleId: string,
    dataset: LearningPathsDataset = defaultDs
): LearningPathRecord[] {
    const pathway = dataset.rolePathways.find((rp) => rp.roleId === roleId);
    const recommended = new Set(pathway?.recommendedPathIds ?? []);
    return dataset.paths.filter((p) => p.roleIds.includes(roleId) || recommended.has(p.id));
}

export function getLearningModules(
    pathId: string,
    dataset: LearningPathsDataset = defaultDs
): LearningModuleRecord[] {
    return dataset.modules.filter((m) => m.pathId === pathId);
}

export function getLearningTopics(
    moduleId: string,
    dataset: LearningPathsDataset = defaultDs
): LearningTopicRecord[] {
    return dataset.topics.filter((t) => t.moduleId === moduleId);
}

export function getModulePrerequisites(
    moduleId: string,
    dataset: LearningPathsDataset = defaultDs
): LearningModuleRecord[] {
    const mod = dataset.modules.find((m) => m.id === moduleId);
    if (!mod) return [];
    const prereqIds = new Set(mod.prerequisiteModuleIds);
    return dataset.modules.filter((m) => prereqIds.has(m.id));
}

export function checkPrerequisites(
    moduleId: string,
    progress?: Pick<LearnerProgressRecord, 'completedModuleIds'>,
    dataset: LearningPathsDataset = defaultDs
): PrerequisiteCheckResult {
    const mod = dataset.modules.find((m) => m.id === moduleId);
    if (!mod) {
        return {
            satisfied: false,
            missingModuleIds: [],
            missingAlternativeGroups: [],
            satisfiedOptionalModuleIds: [],
            reason: `Module "${moduleId}" does not exist.`,
        };
    }
    return checkModulePrerequisites(mod, progress);
}

export function getRecommendedLearningSequence(
    pathId: string,
    progress?: Pick<LearnerProgressRecord, 'completedModuleIds'>,
    dataset: LearningPathsDataset = defaultDs
): LearningSequenceStep[] {
    return generateLearningSequence(pathId, dataset.modules, progress);
}

export function getLearningActivities(
    moduleId: string,
    dataset: LearningPathsDataset = defaultDs
): LearningActivityRecord[] {
    const mod = dataset.modules.find((m) => m.id === moduleId);
    if (!mod) return [];
    const actIds = new Set(mod.activityIds);
    return dataset.activities.filter((a) => actIds.has(a.id));
}

export function getAssessmentsByModule(
    moduleId: string,
    dataset: LearningPathsDataset = defaultDs
): AssessmentMappingRecord[] {
    return dataset.assessments.filter((a) => a.moduleId === moduleId);
}

export function getRequiredCompetencies(
    roleId: string,
    dataset: LearningPathsDataset = defaultDs
): RoleLearningPathway | undefined {
    return dataset.rolePathways.find((rp) => rp.roleId === roleId);
}

export function getLearningPathProgress(
    learnerId: string,
    pathId: string,
    progressRecords: LearnerProgressRecord[] = []
): LearnerProgressRecord | undefined {
    return progressRecords.find((p) => p.learnerId === learnerId && p.pathId === pathId);
}

export function getNextRecommendedModule(
    learnerId: string,
    pathId: string,
    progressRecords: LearnerProgressRecord[] = [],
    dataset: LearningPathsDataset = defaultDs
): NextModuleRecommendation {
    const progress = getLearningPathProgress(learnerId, pathId, progressRecords);
    return recommendNextModule(pathId, dataset.modules, progress);
}

export function searchLearningPaths(
    query: string,
    dataset: LearningPathsDataset = defaultDs
): LearningPathSearchResult[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const results: LearningPathSearchResult[] = [];

    for (const path of dataset.paths) {
        let score = 0;
        const matchedFields: string[] = [];

        if (path.id.toLowerCase() === q || path.title.toLowerCase() === q) {
            score += 15;
            matchedFields.push('title');
        } else if (path.title.toLowerCase().includes(q)) {
            score += 7;
            matchedFields.push('title');
        }

        if (path.category.toLowerCase().includes(q)) {
            score += 4;
            matchedFields.push('category');
        }

        if (path.description.toLowerCase().includes(q)) {
            score += 3;
            matchedFields.push('description');
        }

        const modTitles = dataset.modules
            .filter((m) => m.pathId === path.id)
            .map((m) => m.title.toLowerCase());
        if (modTitles.some((t) => t.includes(q))) {
            score += 3;
            matchedFields.push('modules');
        }

        if (score > 0) {
            results.push({ path, matchedFields, score });
        }
    }

    return results.sort((a, b) => b.score - a.score || a.path.title.localeCompare(b.path.title));
}
