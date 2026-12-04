/** Sector-relative deep links into the other knowledge modules. */
export const partHref = (partId: string) => `/parts?part=${encodeURIComponent(partId)}`;
export const productHref = (productId: string) => `/products?product=${encodeURIComponent(productId)}`;
export const glossaryHref = (termId: string) => `/terms?term=${encodeURIComponent(termId)}`;
