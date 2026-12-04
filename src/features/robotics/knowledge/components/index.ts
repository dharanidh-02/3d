import type { ComponentRecord } from '../schemas/types';
import { MANIPULATOR_COMPONENTS } from './manipulator';
import { AUTOMATION_COMPONENTS } from './automation';
import { PERCEPTION_COMPONENTS } from './perception';
import { SAFETY_COMPONENTS } from './safety';
import { MOBILE_COMPONENTS } from './mobile';
import { END_EFFECTOR_COMPONENTS } from './endEffectors';

export const COMPONENTS: ComponentRecord[] = [
    ...MANIPULATOR_COMPONENTS,
    ...AUTOMATION_COMPONENTS,
    ...PERCEPTION_COMPONENTS,
    ...SAFETY_COMPONENTS,
    ...MOBILE_COMPONENTS,
    ...END_EFFECTOR_COMPONENTS,
];

export {
    MANIPULATOR_COMPONENTS,
    AUTOMATION_COMPONENTS,
    PERCEPTION_COMPONENTS,
    SAFETY_COMPONENTS,
    MOBILE_COMPONENTS,
    END_EFFECTOR_COMPONENTS,
};
