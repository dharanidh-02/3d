/**
 * Feature 6, Module 8: configurable assessment profiles.
 *
 * Weights are relative (0–100). Criteria that do not apply to a particular experiment
 * (e.g. fault identification on an experiment without a troubleshooting exercise) are
 * excluded at evaluation time and the remaining weights are renormalised.
 *
 * Pass thresholds follow research §18.2: terminology checks ≥ 80 % (L0) and
 * documentation rubric ≥ 70 % (L4 platform rule, flagged [Validate] with employers).
 */

import type { AssessmentCriterionKey, AssessmentProfile, SourceReference } from '../schemas/types';

const DOC_MAIN = 'Sector Research — Robotics, Physical AI & Industrial Automation';
const SRC_18: SourceReference = { documentName: DOC_MAIN, section: '§18.1, §18.2', evidenceType: 'platform', note: 'Thresholds marked [Validate] with employers in the research.' };

type Weights = Record<AssessmentCriterionKey, number>;

const zero: Weights = {
    'prerequisite-completion': 0,
    'component-identification': 0,
    'procedure-correctness': 0,
    'parameter-accuracy': 0,
    'measurement-accuracy': 0,
    'observation-quality': 0,
    'fault-identification': 0,
    'troubleshooting-approach': 0,
    'final-result': 0,
    'safety-compliance': 0,
};

function profile(id: string, name: string, description: string, weights: Partial<Weights>, passThresholdPercent: number): AssessmentProfile {
    return {
        id,
        name,
        description,
        weights: { ...zero, ...weights },
        passThresholdPercent,
        safetyGate: true,
        partialCreditToleranceMultiplier: 3,
        hintPenalty: 0.1,
        unnecessaryReplacementPenalty: 0.2,
        sources: [SRC_18],
    };
}

export const ASSESSMENT_PROFILES: AssessmentProfile[] = [
    profile(
        'aprof-identification',
        'Identification and construction',
        'Knowledge dimension: identifying components and internal parts, and ordering assembly steps.',
        {
            'prerequisite-completion': 5,
            'component-identification': 45,
            'procedure-correctness': 20,
            'observation-quality': 15,
            'safety-compliance': 15,
        },
        80
    ),
    profile(
        'aprof-engineering-calculation',
        'Engineering calculation and measurement',
        'Simulation dimension: correct metrics extracted and conclusions supported by data.',
        {
            'prerequisite-completion': 5,
            'component-identification': 5,
            'procedure-correctness': 10,
            'parameter-accuracy': 25,
            'measurement-accuracy': 20,
            'observation-quality': 10,
            'final-result': 15,
            'safety-compliance': 10,
        },
        70
    ),
    profile(
        'aprof-configuration-integration',
        'Configuration, programming and integration',
        'Configuration and optimisation dimensions: configuration passes automated checks and improvements hold without violating constraints.',
        {
            'prerequisite-completion': 5,
            'component-identification': 5,
            'procedure-correctness': 20,
            'parameter-accuracy': 15,
            'measurement-accuracy': 15,
            'observation-quality': 10,
            'final-result': 20,
            'safety-compliance': 10,
        },
        70
    ),
    profile(
        'aprof-safety-critical',
        'Safety-critical configuration and maintenance',
        'Safety dimension: hazards identified, procedure order and safety decisions. Higher threshold because errors can injure people.',
        {
            'prerequisite-completion': 5,
            'component-identification': 5,
            'procedure-correctness': 25,
            'parameter-accuracy': 15,
            'measurement-accuracy': 10,
            'observation-quality': 10,
            'final-result': 15,
            'safety-compliance': 15,
        },
        80
    ),
    profile(
        'aprof-fault-diagnosis',
        'Fault diagnosis and troubleshooting',
        'Troubleshooting dimension: correct root cause, steps taken, unnecessary parts swapped and hints used (§18.1).',
        {
            'prerequisite-completion': 5,
            'component-identification': 5,
            'procedure-correctness': 10,
            'parameter-accuracy': 10,
            'measurement-accuracy': 5,
            'observation-quality': 10,
            'fault-identification': 25,
            'troubleshooting-approach': 20,
            'final-result': 5,
            'safety-compliance': 5,
        },
        70
    ),
];
