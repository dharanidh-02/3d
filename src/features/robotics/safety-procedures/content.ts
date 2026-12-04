/**
 * Task 12 Safety & Procedures Lab: learning content and links to other modules.
 *
 * Evidence on a note describes its TEXT:
 *   Verified : the cited research passage states it.
 *   Inferred : the research names the subject at the cited place; the wording is standard
 *              engineering teaching text.
 *   Generic  : general engineering knowledge, not established by the project research.
 *
 * Nothing here is a procedure. The notes on lockout/tagout and cell access are general,
 * non-operational awareness only. No regulatory requirement, performance level or
 * safety-distance value is stated beyond what the research says.
 */

import { DASHBOARD_MODULES } from '../dashboard/registry';
import type { DashboardModuleDefinition } from '../dashboard/types';
import { EXAM_QUESTIONS } from '../exam-prep/data/bank';
import { GLOSSARY_TERMS } from '../glossary/data/terms';
import { DOC_MAIN } from '../industry-map/data/explorerSources';
import type { EvidenceLabel } from '../industry-map/schemas/explorer';
import type { SourceReference } from '../knowledge/schemas/types';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../learning-paths/tracks/data/tracks';
import { STANDARDS } from '../reference-library/data/standards';
import type { TopicId } from './data/scenarios';

export const MODULE_ID = 'safety-procedures-lab';

export interface SafetySource extends SourceReference {
    /** Text that appears on the cited page of the research. */
    match: string;
}

const s = (match: string, section: string, page: number): SafetySource => ({ documentName: DOC_MAIN, section, page, evidenceType: 'finding', match });

export interface SafetyNote {
    id: string;
    title: string;
    text: string;
    topicIds: TopicId[];
    glossaryTermIds: string[];
    evidence: EvidenceLabel;
    sources: SafetySource[];
}

export const SAFETY_NOTES: SafetyNote[] = [
    {
        id: 'safety-scanners',
        title: 'Safety scanners',
        text: 'A safety laser scanner uses a rotating laser and time of flight to detect people entering a configured field, and slows or stops motion. Its fields are set up with configuration software, and the research describes a thorough check with a test object at all field edges, repeated after any change.',
        topicIds: ['scanner'],
        glossaryTermIds: ['safety-laser-scanner', 'lidar'],
        evidence: 'Verified',
        sources: [s('Rotating laser time-', '§3.3', 21), s('Thorough check with test object at all', '§3.6.5', 35)],
    },
    {
        id: 'protective-fields',
        title: 'Protective fields',
        text: 'The protective field is the field that causes a safe stop. Field sets are assigned to monitoring cases and switched by control inputs, and the switch must be planned so that the new field is active before the hazard.',
        topicIds: ['scanner'],
        glossaryTermIds: ['safety-laser-scanner', 'safety-distance'],
        evidence: 'Verified',
        sources: [s('Protective field (safe stop', '§3.6.5', 35), s('Field sets assigned to monitoring', '§3.6.5', 35)],
    },
    {
        id: 'warning-fields',
        title: 'Warning fields',
        text: 'The warning field is a non-safety field. It is used to warn or to slow the machine before the protective field is reached; it must not be relied on to protect a person.',
        topicIds: ['scanner'],
        glossaryTermIds: ['safety-laser-scanner', 'speed-and-separation-monitoring'],
        evidence: 'Verified',
        sources: [s('warning field (non-safety', '§3.6.5', 35)],
    },
    {
        id: 'light-curtains',
        title: 'Light curtains',
        text: 'A light curtain detects intrusion through an opening with an array of infrared beams: any broken beam trips its outputs. The research names resolution (finger or hand detection) and muting as its typical issues, and testing with objects of different sizes as the learning task.',
        topicIds: ['light-curtain'],
        glossaryTermIds: ['light-curtain', 'safety-distance'],
        evidence: 'Verified',
        sources: [s('Array of infrared', '§3.3', 21), s('resolution vs', '§3.3', 21)],
    },
    {
        id: 'emergency-stop-systems',
        title: 'Emergency stop systems',
        text: 'The safety chain of a robot controller (emergency stops, guard doors, enabling device, general stop) opens to stop the motors. After an emergency stop the latched device is reset first, and only then are the motors switched on again.',
        topicIds: ['estop'],
        glossaryTermIds: ['emergency-stop', 'stop-category', 'safety-plc'],
        evidence: 'Verified',
        sources: [s('Safety chain (E-stops, guard', '§3.6.1', 30), s('reset the latched device, then', '§3.6.1', 30)],
    },
    {
        id: 'safety-interlocks',
        title: 'Safety interlocks',
        text: 'An interlock is a condition that must be true before an action is allowed. An interlock that protects people is a safety function and is built from safety-rated devices and logic, not from ordinary control code.',
        topicIds: ['scanner', 'light-curtain', 'estop', 'cell-entry'],
        glossaryTermIds: ['interlock', 'safety-plc'],
        evidence: 'Inferred',
        sources: [s('I/O and interlock engine', '§21', 98)],
    },
    {
        id: 'machine-responses',
        title: 'Safety-related machine responses',
        text: 'When a safety function is demanded, the machine is brought to a stop in a defined way, described by a stop category. The stop stays in effect until it is deliberately reset, and a reset must never start motion by itself.',
        topicIds: ['scanner', 'light-curtain', 'estop'],
        glossaryTermIds: ['stop-category', 'emergency-stop'],
        evidence: 'Inferred',
        sources: [s('Stop categories (IEC', '§2.6.14', 17)],
    },
    {
        id: 'cell-access-hazards',
        title: 'Robot-cell access hazards',
        text: 'Inside a robot cell a person can be struck or trapped by the robot, its tool or the part, and a robot that is standing still may be waiting for a signal, not switched off. This is why access is controlled by safeguards and by a site procedure.',
        topicIds: ['cell-entry'],
        glossaryTermIds: ['robot-cell', 'risk-assessment', 'manual-reduced-speed'],
        evidence: 'Generic',
        sources: [],
    },
    {
        id: 'hazardous-energy',
        title: 'Hazardous-energy awareness',
        text: 'A machine can hold energy in several forms: electrical, pneumatic, hydraulic, mechanical (springs, raised loads) and thermal. Some of it remains after the machine is switched off, which is called stored energy. Knowing which energies a machine has is the starting point of any energy-control method.',
        topicIds: ['lockout'],
        glossaryTermIds: ['lockout-tagout', 'holding-brake'],
        evidence: 'Generic',
        sources: [],
    },
    {
        id: 'lockout-tagout-concepts',
        title: 'Lockout and tagout concepts',
        text: 'The research lists lockout/tagout among the safeguards of a robot installation. It also states that lockout/tagout authorisation is governed by employer authorisation and national law, not by course completion: the platform can teach the reasoning but cannot grant the authorisation.',
        topicIds: ['lockout'],
        glossaryTermIds: ['lockout-tagout'],
        evidence: 'Verified',
        sources: [s('devices, awareness devices, LOTO', '§2.6.14', 18), s('lockout/tagout', '§13', 83)],
    },
];

/** Terms explained without steps: general, non-operational vocabulary for the lockout section. */
export const LOCKOUT_TERMS: { term: string; meaning: string; evidence: EvidenceLabel }[] = [
    { term: 'Isolation', meaning: 'Separating a machine from an energy source so that the energy cannot reach it.', evidence: 'Generic' },
    { term: 'Lockout', meaning: 'Securing an isolating device so that it cannot be operated.', evidence: 'Generic' },
    { term: 'Tagout', meaning: 'Marking an isolating device to say who has isolated it and why.', evidence: 'Generic' },
    { term: 'Stored energy', meaning: 'Energy that remains in a machine after its supplies are isolated.', evidence: 'Generic' },
    { term: 'Verification', meaning: 'Confirming that the isolation has really removed the energy, before work begins.', evidence: 'Generic' },
    { term: 'Release and recovery', meaning: 'Returning a machine to service in a controlled way after the work is finished.', evidence: 'Generic' },
];

export const LOCKOUT_TERMS_NOTE = 'These are meanings of words, not instructions. How isolation, lockout, verification and release are carried out on a particular machine is defined by the site procedure and the people authorised by the employer.';

/** How this training simulation differs from a real safety system. */
export const SIMULATION_DIFFERENCES: string[] = [
    'Every dimension, range, beam spacing and speed is a Practice simulation value. None is a safety distance or comes from a standard.',
    'The scanner is a flat half-turn sector with no response time, no shadows behind objects and no reflectivity limits.',
    'The light curtain has no response time, no muting or blanking, and the test object is a round bar held in the plane of the beams.',
    'The emergency-stop chain is a set of software states. A real chain is redundant, self-checking, safety-rated hardware.',
    'The robot stops instantly. A real robot takes time and distance to stop, which is what the position of a safeguard is calculated from.',
    'The reset and restart rules shown are those of this practice cell. The rules of a real cell come from its risk assessment and its site procedure.',
    'The coverage check is a grid search on a floor plan. It is not a validation of a protective field.',
];

/** What the AI Tutor may and may not do in this module. Shown to the learner. */
export const TUTOR_LIMITS = 'The tutor can explain safety terms and what you see in this simulation. It cannot approve a procedure, authorise cell entry or lockout, change the simulation state or replace expert review.';

/* ---------------- Links to other modules ---------------- */

export interface ModuleLink {
    id: string;
    name: string;
    href: string | null;
    built: boolean;
    icon: string;
    /** What this lab finds there. */
    detail: string;
}

export function getModuleLinks(registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): ModuleLink[] {
    const safetyTerms = GLOSSARY_TERMS.filter((t) => t.categoryId === 'safety').length;
    const standards = STANDARDS.filter((r) => r.relatedModuleIds.includes(MODULE_ID)).length;
    const units = DEFAULT_LEARNING_TRACKS_DATASET.units.filter((u) => u.relatedPlatformModuleIds.includes(MODULE_ID)).length;
    const questions = EXAM_QUESTIONS.filter((q) => q.subjectId === 'safety').length;
    const detail: Record<string, string> = {
        glossary: `${safetyTerms} robot-safety terms`,
        'reference-library': `${standards} standards linked to this lab`,
        'learning-paths': `${units} learning units that use this lab`,
        'exam-prep': `${questions} practice questions on safety`,
        'machine-operation-lab': 'Operate the same cell from its pendant and HMI',
        'control-logic-lab': 'The PLC program that enables the robot',
        'industry-scenarios': 'Safety incidents in an industrial setting',
    };
    return Object.keys(detail).flatMap((id) => {
        const mod = registry.find((m) => m.id === id);
        if (!mod) return [];
        const built = mod.implementation === 'built' && !!mod.href;
        return [{ id, name: mod.name, href: built ? mod.href : null, built, icon: mod.icon, detail: detail[id] }];
    });
}

export const getNotesForTopic = (topicId: TopicId): SafetyNote[] => SAFETY_NOTES.filter((n) => n.topicIds.includes(topicId));
export const termName = (id: string): string | null => GLOSSARY_TERMS.find((t) => t.id === id)?.term ?? null;
