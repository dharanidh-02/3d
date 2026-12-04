import type { ContentBase } from '../types';

/** Product Teardowns: one 3D product, its explode steps and a card per part (research section 3). */
export type PartCard = {
    /** Part id; when the same part is in parts.ts, use that id so both screens share one card. */
    partId: string;
    name: string;
    /** What it does. */
    does: string;
    /** How it connects (mechanical, electrical, signals). */
    connects: string;
    /** What a healthy part looks like in data (a reading, a signal). */
    healthySignal?: string;
    /** What breaks or what the operator sees when it fails. */
    failure: string;
};

export type TeardownStep = { title: string; text: string; /** part ids highlighted in this step */ focus: string[] };

export type Product = ContentBase & {
    name: string;
    summary: string;
    /** Where it is used in industry. */
    usedIn: string[];
    parts: PartCard[];
    /** Guided tour, in order. */
    steps: TeardownStep[];
    /** 3D model: the lead decides the format (code-drawn or glTF). Leave empty until then. */
    model?: string;
};
