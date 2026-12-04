/**
 * Feature 6: dataset assembly.
 *
 * Lab experiment lists are derived from the experiment catalogue (single source of truth),
 * so a lab can never list an experiment that does not reference it, or vice versa.
 */

import type { ExperimentRecord, LabDefinition, LabRecord, RoboticsLabsDataset } from '../schemas/types';
import { LAB_DEFINITIONS } from './labs';
import { ENGINEERING_PARAMETERS } from './parameters';
import { CALCULATIONS } from './calculations';
import { TROUBLESHOOTING_EXERCISES } from './troubleshooting';
import { ASSESSMENT_PROFILES } from './assessmentProfiles';
import { MOTION_AND_FUNDAMENTALS_EXPERIMENTS } from './experiments/motionAndFundamentals';
import { ROBOT_AND_AUTOMATION_EXPERIMENTS } from './experiments/robotAndAutomation';
import { PERCEPTION_MOBILE_AND_TOOLING_EXPERIMENTS } from './experiments/perceptionMobileAndTooling';

export const EXPERIMENTS: ExperimentRecord[] = [
    ...MOTION_AND_FUNDAMENTALS_EXPERIMENTS,
    ...ROBOT_AND_AUTOMATION_EXPERIMENTS,
    ...PERCEPTION_MOBILE_AND_TOOLING_EXPERIMENTS,
];

export function attachExperimentsToLabs(definitions: LabDefinition[], experiments: ExperimentRecord[]): LabRecord[] {
    return definitions.map((lab) => ({
        ...lab,
        experimentIds: experiments.filter((e) => e.labId === lab.id).map((e) => e.id),
    }));
}

export const LABS: LabRecord[] = attachExperimentsToLabs(LAB_DEFINITIONS, EXPERIMENTS);

export const DEFAULT_ROBOTICS_LABS_DATASET: RoboticsLabsDataset = {
    labs: LABS,
    experiments: EXPERIMENTS,
    parameters: ENGINEERING_PARAMETERS,
    calculations: CALCULATIONS,
    troubleshootingExercises: TROUBLESHOOTING_EXERCISES,
    assessmentProfiles: ASSESSMENT_PROFILES,
};

export { LAB_DEFINITIONS, ENGINEERING_PARAMETERS, CALCULATIONS, TROUBLESHOOTING_EXERCISES, ASSESSMENT_PROFILES };
