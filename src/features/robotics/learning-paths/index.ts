/**
 * Feature 5: Learning Paths — Public Barrel Export
 *
 * Reuses Features 1–4 (Knowledge Foundation, Industry Map, Parts Explorer, Product Teardowns).
 */

export * from './schemas/types';

export { COMPETENCY_LEVELS } from './data/competencyLevels';
export { LEARNING_PATHS } from './data/paths';
export { LEARNING_MODULES } from './data/modules';
export { LEARNING_TOPICS } from './data/topics';
export { LEARNING_ACTIVITIES } from './data/activities';
export { ASSESSMENT_MAPPINGS } from './data/assessments';
export { ROLE_PATHWAYS } from './data/rolePaths';

export {
    checkModulePrerequisites,
    detectCircularDependencies,
    generateLearningSequence,
} from './prerequisites/engine';

export {
    calculateCompletionPercentage,
    canCompleteModule,
    completeModuleIfEligible,
    recommendNextModule,
} from './progression/service';

export * from './queries/retrieval';
export { validateLearningPaths, assertValidLearningPaths } from './validators/validate';

export * as learningTracks from './tracks/index';
