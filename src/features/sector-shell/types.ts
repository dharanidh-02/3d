/**
 * The shape every sector fills in (src/features/<sector>/sector.ts). The shell,
 * the left navigation, the dashboard and the placeholder pages are all drawn from it,
 * so the 5 sector projects share one shell and differ only in this config + content.
 */

/** Which layer a page belongs to (docs/STRUCTURE.md section 1). */
export type Layer =
    /** Same screen in every sector, only the content differs (src/features/modules/). */
    | 'shared'
    /** Unique to this sector (src/features/<sector>/labs/). */
    | 'sector'
    /** Page provided by the frame (settings, search). */
    | 'platform';

/** Release phase (docs/STRUCTURE.md section 5). 1 = Launch, 2 = Hands-on, 3 = Industry grade. */
export type Phase = 1 | 2 | 3;

export type SectorModule = {
    /** Sector-relative route ("/products"); the real URL is SECTOR.base + href. */
    href: string;
    label: string;
    /** Glyph id (platform/ui/Glyph.tsx). */
    icon: string;
    /** Left-nav heading. '' = no heading (Dashboard, Learning Paths). Omit for pages kept off the nav. */
    group?: string;
    layer: Layer;
    phase: Phase;
    /** One line: what the learner does on this page. */
    summary: string;
    /** Where the code lives, from src/. */
    code: string;
    /** Where this sector's content for the page lives, from src/ (shared modules only). */
    content?: string;
    /** Shared engines the page uses (src/features/engines/<id>). */
    engines?: string[];
    /** Full-screen 3D tool page: icon rail + full-width main instead of the left nav. */
    workspace?: boolean;
};

export type SectorConfig = {
    /** Folder id: 'robotics', 'ev-batteries', 'ai-data-center', 'renewable-energy', 'aerospace-drones'. */
    id: string;
    /** Full sector name, as in the research PDF title. */
    name: string;
    /** Short name for tight places (Exit button, page titles). */
    shortName: string;
    /** Glyph id for the sector mark (top-left placeholder in place of the brand logo). */
    icon: string;
    /** URL base of every sector page, e.g. '/robotics'. Change it here only; every link follows. */
    base: string;
    /** One paragraph for the dashboard. */
    intro: string;
    /** Every page, in left-nav order. Pages without `group` exist but stay off the nav. */
    modules: SectorModule[];
};
