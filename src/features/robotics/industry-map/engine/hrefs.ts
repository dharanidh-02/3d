/** Sector-relative deep links into the other knowledge modules. */
export const partHref = (partId: string) => `/parts?part=${encodeURIComponent(partId)}`;
export const glossaryHref = (termId: string) => `/terms?term=${encodeURIComponent(termId)}`;
