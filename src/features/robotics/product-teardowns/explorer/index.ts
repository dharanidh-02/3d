/**
 * Task 3 Product Teardowns: public exports for the six-product catalogue and the reusable
 * exploration engine. UI lives in ./ui and imports from here.
 */
export * from './types';
export { TEARDOWN_PRODUCTS, SERVO_PART_STRUCTURE } from './products';
export * from './hierarchy';
export * from './engine';
export * from './tour';
export * from './assets';
export * from './queries';
export { validateTeardownExplorer, assertValidTeardownExplorer } from './validate';
