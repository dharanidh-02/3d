import type { ContentBase } from '../types';

/** Role Explorer (research section 4). */
export type Role = ContentBase & {
    title: string;
    /** 'core' = the sector trains for it; 'supporting' = related; 'not-represented' = mentioned only. */
    coverage: 'core' | 'supporting' | 'not-represented';
    family: string;
    does: string;
    skills: string[];
    /** Typical tools and software. */
    tools?: string[];
    /** True when the job legally needs a licence or authorisation the platform cannot give. */
    requiresLicence?: boolean;
    /** Track ids and lab hrefs that build this role's skills. */
    trackIds?: string[];
    labs?: string[];
};
