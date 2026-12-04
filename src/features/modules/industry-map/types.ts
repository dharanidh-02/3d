import type { ContentBase } from '../types';

/** Industry Map: the industry hierarchy and the lifecycle stages, top to bottom (research sections 2 and 6). */
export type MapStage = ContentBase & {
    title: string;
    /** Plain-words summary, 1-3 sentences. */
    summary: string;
    /** 'hierarchy' = a level of the industry; 'lifecycle' = a step in the life of a product or cell. */
    kind: 'hierarchy' | 'lifecycle';
    /** Parent stage id for nested levels (family -> subtype). */
    parent?: string;
    /** Machines, products and parts seen at this stage (ids from products.ts / parts.ts). */
    productIds?: string[];
    partIds?: string[];
    /** Roles that work here (ids from roles.ts). */
    roleIds?: string[];
};
