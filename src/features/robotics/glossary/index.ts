/**
 * Task 7 Glossary: public API.
 */

export * from './types';
export { GLOSSARY_TERMS, GLOSSARY_CATEGORIES } from './data/terms';
export * from './queries';
export { validateGlossary, type GlossaryIssue, type GlossaryValidationReport } from './validate';
