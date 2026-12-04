import type { Part } from '@/features/modules/parts/types';

/** Parts Explorer content. Target for Phase 1: 80-120 parts. */
export const PARTS: Part[] = [
    {
        id: 'incremental-encoder',
        evidence: 'inferred',
        name: 'Incremental encoder',
        family: 'sensing',
        does: 'Gives pulses as the shaft turns; the drive counts them to know position and speed.',
        connects: 'Mounted on the motor shaft; signal cable to the drive.',
        interfaces: ['A/B/Z channels', '5 V line driver'],
        failures: ['Dirty or cracked disc', 'Cable damage causing missed counts'],
        usedInProductIds: ['servo-motor'],
    },
];
