/**
 * Task 2 Industry Map: categories for the 12 robot families.
 *
 * The team classification reference lists the 12 families without grouping them. The Sector
 * Research §2.6.1 defines six top-level robot classes. Each family is grouped under the research
 * class already recorded on it (`researchTopLevelClass`); families the research does not class
 * are grouped under "Not classed in the research". The class names and definitions are Verified;
 * placing a team family under a research class is Inferred.
 */

import type { FamilyCategory } from '../schemas/explorer';
import { SRC, generic, verified } from './explorerSources';

export const FAMILY_CATEGORIES: FamilyCategory[] = [
    {
        id: 'cat-industrial-robot',
        name: 'Industrial robot',
        definition: verified('Automatically controlled, reprogrammable, multipurpose manipulator, programmable in three or more axes, fixed or mobile, for industrial automation. Subclasses: traditional (fenced), collaborative-capable, mobile manipulator.', SRC.topClasses),
        familyIds: ['family-industrial-manufacturing'],
    },
    {
        id: 'cat-industrial-mobile-robot',
        name: 'Industrial mobile robot (IMR)',
        definition: verified('Mobile platform, with or without manipulator, in industrial settings. Subclasses: AMR, AGV, mobile manipulator.', SRC.topClasses),
        familyIds: ['family-ground-mobile'],
    },
    {
        id: 'cat-professional-service-robot',
        name: 'Professional service robot',
        definition: verified('Robot for commercial tasks outside industrial automation. Subclasses: transport and logistics, hospitality, professional cleaning, agriculture, search/rescue/security.', SRC.topClasses),
        familyIds: ['family-agricultural-forestry', 'family-service-domestic-personal'],
    },
    {
        id: 'cat-medical-robot',
        name: 'Medical robot',
        definition: verified('Separate ISO category in IFR statistics. Subclasses: surgery, rehabilitation and non-invasive therapy, diagnostics and lab analysis.', SRC.topClasses),
        familyIds: ['family-medical-healthcare'],
    },
    {
        id: 'cat-consumer-service-robot',
        name: 'Consumer service robot',
        definition: verified('Personal/domestic use. Subclasses: floor cleaning, lawn mowing, toys/education.', SRC.topClasses),
        familyIds: ['family-educational-research-hobby'],
    },
    {
        id: 'cat-dynamically-stable',
        name: 'Dynamically stable mobile robot',
        definition: verified('Needs active control to stay balanced; may fall without power. Subclasses: bipedal humanoid, quadruped, wheeled balancing.', SRC.topClasses),
        familyIds: ['family-humanoid-social'],
    },
    {
        id: 'cat-not-classed',
        name: 'Not classed in the research',
        definition: generic('The Sector Research §2.6.1 has no top-level class for these families. They come from the team classification reference only.'),
        familyIds: ['family-aerial', 'family-aquatic-underwater', 'family-soft-continuum-bioinspired', 'family-wearable-human-assist', 'family-special-purpose-extreme'],
    },
];

/**
 * Team-reference subtypes matched to the robot types already in the knowledge base (Feature 1).
 * The match is Inferred. A subtype with no entry has no further record: it is shown by name only.
 */
export const SUBTYPE_CLASSIFICATIONS: Record<string, Record<string, string[]>> = {
    'family-industrial-manufacturing': {
        'Articulated arms (4-, 5-, 6-, 7-axis)': ['articulated-robots', 'redundant-7-dof-robots', 'dual-arm-robots'],
        SCARA: ['scara-robots'],
        'Cartesian / gantry / portal': ['cartesian-robots', 'gantry-robots'],
        'Delta / parallel': ['delta-parallel-robots'],
        Cylindrical: ['cylindrical-robots'],
        'Polar / spherical': ['spherical-polar-robots'],
        'Collaborative robots (cobots)': ['power-and-force-limiting', 'hand-guiding', 'speed-and-separation-monitoring', 'safety-rated-monitored-stop'],
        'Industrial mobile manipulators': ['mobile-manipulators'],
    },
    'family-ground-mobile': {
        'AGV: line-, wire-, magnetic- and marker-guided': ['agv', 'autonomous-forklifts'],
        'AMR: map-based and SLAM-based': ['amr'],
        'Legged: biped, quadruped, hexapod, multi-legged': ['quadruped-robots', 'hexapod-robots'],
    },
};
