/**
 * Feature 4: Product Teardowns — Public Barrel Export
 *
 * Reuses Feature 1 (Knowledge Foundation), Feature 2 (Industry Map), and Feature 3 (Parts Explorer).
 */

export * from './schemas/types';

export { MACHINE_TEARDOWNS } from './data/machines';
export { OPERATING_MODES } from './data/operatingModes';
export { MACHINE_FAILURE_MAPPINGS } from './data/machineFailures';
export { MACHINE_LEARNING_ACTIVITIES } from './data/learningActivities';
export { MACHINE_3D_ASSETS } from './data/threeDAssets';
export { MACHINE_EXPLODED_VIEWS } from './data/explodedViews';

export {
    buildAssemblyHierarchy,
    getChildAssemblyNodes,
    getParentAssemblyNode,
    traverseMachineAssembly,
} from './hierarchy/engine';

export * from './queries/retrieval';
export { validateProductTeardowns, assertValidProductTeardowns } from './validators/validate';

/* Task 3: six-product catalogue and the reusable exploration engine. */
export * as teardownExplorer from './explorer/index';
