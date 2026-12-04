/**
 * Task 4 Parts Explorer: public exports for the catalogue layer. UI lives in ./ui.
 */
export * from './classification';
export * from './connections';
export * from './detail';
export * from './search';
export { validatePartsCatalogue, type CatalogueValidationReport } from './validate';
