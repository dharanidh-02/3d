/**
 * Robotics Knowledge Foundation — Public Barrel Export
 *
 * Pure domain data, relationship graph, search/retrieval queries, and validation.
 */

export * from './schemas/types';

export { INDUSTRIES } from './industries/data';
export { DOMAINS } from './domains/data';
export { CLASSIFICATIONS } from './classifications/data';
export { MACHINES } from './machines/data';
export { SUBSYSTEMS } from './subsystems/data';
export {
    COMPONENTS,
    MANIPULATOR_COMPONENTS,
    AUTOMATION_COMPONENTS,
    PERCEPTION_COMPONENTS,
    SAFETY_COMPONENTS,
    MOBILE_COMPONENTS,
    END_EFFECTOR_COMPONENTS,
} from './components/index';
export { WORKFLOWS } from './workflows/data';
export { FAILURES } from './failures/data';
export { ROLES } from './roles/data';

export {
    DEFAULT_KNOWLEDGE_DATASET,
    KNOWLEDGE_RELATIONSHIPS,
    buildKnowledgeRelationships,
    getRelationshipsForEntity,
} from './relationships/graph';

export * from './index/queries';
export { validateKnowledgeDataset, assertValidKnowledgeDataset } from './validators/validate';
