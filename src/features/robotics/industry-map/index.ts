/**
 * Feature 2: Industry Map — Public Barrel Export
 *
 * Connects Feature 1 (Robotics Knowledge Foundation) to Systems, Lifecycle Stages,
 * Workflows, Roles, Career Skills, and Thirteen-Step Industry Mappings.
 */

export * from './schemas/types';

export { SYSTEMS } from './data/systems';
export { LIFECYCLE_STAGES, INDUSTRY_WORKFLOWS } from './data/workflows';
export { INDUSTRY_ROLES } from './data/roles';
export { CAREER_SKILLS } from './data/skills';
export {
    SIMULATION_SCENARIOS,
    ASSESSMENTS,
    THIRTEEN_STEP_MAPPINGS,
} from './data/mappings';

export {
    DEFAULT_INDUSTRY_MAP_DATASET,
    INDUSTRY_MAP_EDGES,
    buildIndustryMapEdges,
    getForwardRelationships,
    getReverseRelationships,
    getRelationshipsForNode,
} from './relationships/engine';

export * from './queries/retrieval';
export { validateIndustryMap, assertValidIndustryMap } from './validators/validate';

/* Task 2: robot families, four-zone digital factory, research lifecycles, IFR applications. */
export * from './schemas/explorer';
export { ROBOT_FAMILIES } from './data/robotFamilies';
export { DIGITAL_FACTORY_ZONES, ZONE_LINKS, FAILURE_STATE_CUES } from './data/digitalFactory';
export { SCENE_NODES, SCENE_GRAPH_SEQUENCE_TEXT } from './data/sceneGraph';
export { INTERACTION_LEGEND, INTERACTION_ROUTES, VIEWER_CODES, MODULE_CODES } from './data/interactions';
export { FAMILY_CATEGORIES, SUBTYPE_CLASSIFICATIONS } from './data/familyCategories';
export { STAGE_LINKS } from './data/stageLinks';
export { AMR_MISSION_STEPS, AMR_MISSION_FACTS } from './data/logistics';
export * from './queries/factory';
export * from './queries/classification';
export { ROBOT_PRODUCT_LIFECYCLE, ROBOT_CELL_LIFECYCLE, LIFECYCLE_LINKS, LIFECYCLE_SAFETY_NOTE } from './data/lifecycles';
export { INDUSTRIAL_APPLICATIONS } from './data/applications';
export * from './queries/explorer';
export { validateIndustryMapExplorer, assertValidIndustryMapExplorer } from './validators/explorer';
