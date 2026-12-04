/**
 * Feature 3: Parts Explorer — Public Barrel Export
 *
 * Reuses Feature 1 (Knowledge Foundation) and Feature 2 (Industry Map)
 * to provide deep component-level engineering knowledge, search, filtering,
 * 3D readiness metadata, and validation.
 */

export * from './schemas/types';

export { COMPONENT_FAMILIES } from './data/families';
export { COMPONENT_CATEGORIES } from './data/categories';
export { EXPLORER_COMPONENTS } from './data/components';
export { INTERNAL_PARTS } from './data/internalParts';
export { COMPONENT_SPECIFICATIONS } from './data/specifications';
export { OPERATING_PARAMETERS } from './data/parameters';
export { COMPONENT_FAILURES } from './data/failures';
export { COMPONENT_LEARNING_PROFILES } from './data/learning';
export { THREE_D_READINESS_METADATA } from './data/threeDReadiness';

export {
    DEFAULT_PARTS_EXPLORER_DATASET,
    PARTS_EXPLORER_EDGES,
    buildPartsExplorerEdges,
    getComponentReverseRelationships,
} from './relationships/engine';

export * from './queries/retrieval';
export { searchComponents, filterComponents } from './search/filter';
export { validatePartsExplorer, assertValidPartsExplorer } from './validators/validate';

/* Task 4: catalogue layer (types, connections, specifications, troubleshooting, learning, search). */
export { RESEARCH_NAMED_COMPONENTS } from './data/researchNamedComponents';
export * as partsCatalogue from './catalogue/index';
