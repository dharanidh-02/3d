import type { Product } from '@/features/modules/teardowns/types';

/** Product Teardowns content. Target for Phase 1: 4-6 products (plan section 5). One sample below shows the format. */
export const PRODUCTS: Product[] = [
    {
        id: 'servo-motor',
        evidence: 'inferred',
        name: 'AC servo motor',
        summary: 'The motor inside every robot joint: it turns to an exact angle and holds it, using an encoder to know where it is.',
        usedIn: ['Robot joints', 'CNC axes', 'Packaging machines'],
        parts: [
            {
                partId: 'incremental-encoder',
                name: 'Encoder',
                does: 'Measures the shaft angle and speed so the drive can correct the position.',
                connects: 'Rear of the shaft; cable to the servo drive (A/B/Z channels).',
                healthySignal: 'Clean square waves, no missing counts.',
                failure: 'Position errors, following-error alarm, robot stops.',
            },
        ],
        steps: [{ title: 'Find the encoder', text: 'Remove the rear cover: the encoder disc sits on the end of the shaft.', focus: ['incremental-encoder'] }],
    },
];
