/**
 * Task 5: Reference Library — Public Barrel Export
 */

export * from './schemas/types';
export { STANDARDS } from './data/standards';
export { ENGINEERING_TOOLS } from './data/tools';
export { OPEN_SOURCE_SOFTWARE } from './data/software';
export {
    REFERENCE_LIBRARY_CATEGORIES,
    getAllReferences,
    getReferenceById,
    getReferencesByCategory,
    getStandards,
    getStandardByNumber,
    getStandardsByDomain,
    getEngineeringTools,
    getEngineeringToolById,
    getOpenSourceSoftware,
    getSoftwareById,
    getOfficialResourceUrl,
    getReferencesByModule,
    getRelatedReferences,
    filterReferences,
    searchReferences,
} from './queries/retrieval';
export { validateReferenceLibrary } from './validators/validate';
