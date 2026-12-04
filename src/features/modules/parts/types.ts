import type { ContentBase } from '../types';

/** Parts Explorer: the sector's component library. */
export type Part = ContentBase & {
    name: string;
    /** Subsystem it belongs to: 'actuation', 'sensing', 'control', 'safety', 'end-effector', 'mobility', 'power', 'network'. */
    family: string;
    does: string;
    connects: string;
    /** Interfaces / signals: '24 V DC', 'EtherCAT', 'incremental A/B/Z'. */
    interfaces?: string[];
    failures: string[];
    roleIds?: string[];
    /** Products that contain it (ids from products.ts). */
    usedInProductIds?: string[];
};
