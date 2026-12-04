/**
 * Task 6 Learning Paths: the five tracks of the Timeline Plan and the assembled dataset.
 *
 * Unit ORDER comes from research §5.1 (p. 50). The research gives the step names and their
 * order only; unit descriptions, topics and questions are this curriculum's own content and
 * carry their own evidence labels.
 */

import type { LearningPathCategory } from '../../schemas/types';
import type { CompetencyRecord, LearningTrackRecord, LearningTracksDataset, TrackCategory } from '../types';
import { PASS_PERCENT, SRC_PATHWAY, buildTrack, type BuiltTrack } from './builder';
import { ENGINEER_UNITS } from './units/engineer';
import { AUTOMATION_UNITS } from './units/automation';
import { PERCEPTION_UNITS } from './units/perception';
import { PHYSICAL_AI_UNITS } from './units/physicalAi';
import { TECHNICIAN_UNITS } from './units/technician';

export const LEARNING_COMPETENCIES: CompetencyRecord[] = [
    { id: 'robotics-fundamentals', name: 'Robotics fundamentals', description: 'The maths, physics and terminology behind robots and automated machines.', careerSkillIds: [] },
    { id: 'robot-classification', name: 'Robot classification', description: 'Recognising robot and machine types and what each is used for.', careerSkillIds: ['robot-configuration'] },
    { id: 'component-identification', name: 'Component identification', description: 'Recognising components and stating what each does.', careerSkillIds: [] },
    { id: 'motion-kinematics', name: 'Motion and kinematics', description: 'Joint drivetrains, kinematics and motion control.', careerSkillIds: ['motion-control', 'servo-tuning'] },
    { id: 'robot-programming', name: 'Robot programming', description: 'Programming and operating robots and their software.', careerSkillIds: ['robot-programming'] },
    { id: 'plc-programming', name: 'PLC programming', description: 'Writing and debugging IEC 61131-3 control logic.', careerSkillIds: ['plc-programming'] },
    { id: 'industrial-automation', name: 'Industrial automation', description: 'Electrical, pneumatic, drive, network and line knowledge for automated machines.', careerSkillIds: ['industrial-networking', 'system-integration', 'production-optimisation'] },
    { id: 'machine-vision', name: 'Machine vision', description: 'Cameras, lighting, image processing and learned vision.', careerSkillIds: ['computer-vision'] },
    { id: 'robot-perception', name: 'Robot perception', description: 'Turning sensor data into an understanding of the scene.', careerSkillIds: ['computer-vision', 'autonomous-navigation'] },
    { id: 'sensor-integration', name: 'Sensor integration', description: 'Connecting sensors to controllers and using their signals correctly.', careerSkillIds: ['sensor-integration'] },
    { id: 'robot-learning', name: 'Robot learning', description: 'Reinforcement and imitation learning, simulation and deployment of learned behaviour.', careerSkillIds: ['robot-learning'] },
    { id: 'troubleshooting', name: 'Troubleshooting', description: 'Finding root causes and maintaining equipment.', careerSkillIds: ['fault-diagnosis', 'preventive-maintenance'] },
    { id: 'safety-awareness', name: 'Safety awareness', description: 'Hazards, safeguards and safe working around machines.', careerSkillIds: ['machine-safety'] },
    { id: 'commissioning', name: 'Commissioning', description: 'Proving a machine or cell from simulation to acceptance.', careerSkillIds: ['virtual-commissioning', 'system-integration', 'robot-calibration'] },
];

interface TrackDef {
    id: string;
    prefix: string;
    title: string;
    trackCategory: TrackCategory;
    category: LearningPathCategory;
    description: string;
    targetLearner: string;
    researchPathway: string;
    sequenceEvidence: LearningTrackRecord['sequenceEvidence'];
    sequenceNote: string;
    objectives: string[];
    industryIds: string[];
    domainIds: string[];
    roleIds: string[];
    suggestedNextTrackIds: string[];
    built: BuiltTrack;
}

const TRACK_DEFS: TrackDef[] = [
    {
        id: 'track-robotics-engineer',
        prefix: 'eng',
        title: 'Robotics Engineer',
        trackCategory: 'robotics-engineer',
        category: 'industrial-robotics',
        description: 'The main path: from maths and physics through actuators, kinematics, control, software, perception and AI to a safe, integrated robot cell.',
        targetLearner: 'Students and engineers aiming at robotics engineering roles',
        researchPathway: 'Mathematics → Physics → Programming → Electronics and sensors → Actuators and drives → Kinematics and dynamics → Control → ROS 2 → Simulation → Perception → Motion planning → AI for robotics → Safety → Integration → Real-world project → Robotics Engineer',
        sequenceEvidence: 'Inferred',
        sequenceNote: 'The research gives 15 steps in this order. They are grouped into 10 units here; the order is the research order, the grouping is this curriculum\'s choice.',
        objectives: ['Explain how a robot joint is driven, measured and controlled', 'Relate joint motion to tool motion', 'Describe how perception, planning and learning extend a robot', 'Describe how a robot cell is made safe, integrated and commissioned'],
        industryIds: ['automotive-manufacturing', 'electronics-manufacturing', 'general-manufacturing'],
        domainIds: ['industrial-manipulation-robotics', 'collaborative-robotics'],
        roleIds: ['robotics-engineer', 'robot-programmer', 'robot-controls-engineer', 'integration-engineer'],
        suggestedNextTrackIds: ['track-automation', 'track-perception', 'track-physical-ai', 'track-technician'],
        built: buildTrack('eng', 'track-robotics-engineer', ENGINEER_UNITS),
    },
    {
        id: 'track-automation',
        prefix: 'auto',
        title: 'Automation',
        trackCategory: 'automation',
        category: 'industrial-automation',
        description: 'Industrial automation and control: electrics, sensors and I/O, pneumatics, drives, PLC programming, HMI, networks, safety circuits and a complete line.',
        targetLearner: 'Learners aiming at automation, PLC, controls and commissioning roles',
        researchPathway: 'Electrical basics → sensors and I/O → pneumatics → motors and VFDs → PLC (ladder → ST → SFC) → HMI/SCADA → networks → safety circuits → virtual commissioning → line project',
        sequenceEvidence: 'Verified',
        sequenceNote: 'The ten units are the ten research steps, in the research order.',
        objectives: ['Explain how a machine is powered, sensed and actuated', 'Write and debug PLC logic in the IEC 61131-3 languages', 'Explain machine networks and safety circuits', 'Commission and troubleshoot a production line'],
        industryIds: ['automotive-manufacturing', 'food-and-beverage', 'general-manufacturing', 'pharmaceuticals-and-laboratories'],
        domainIds: ['industrial-automation'],
        roleIds: ['automation-plc-engineer', 'electrical-controls-engineer', 'integration-engineer', 'commissioning-engineer', 'manufacturing-process-engineer'],
        suggestedNextTrackIds: ['track-robotics-engineer', 'track-technician', 'track-perception', 'track-physical-ai'],
        built: buildTrack('auto', 'track-automation', AUTOMATION_UNITS),
    },
    {
        id: 'track-perception',
        prefix: 'perc',
        title: 'Perception',
        trackCategory: 'perception',
        category: 'physical-ai',
        description: 'How robots see: image processing, cameras and calibration, 3D geometry, deep learning, point clouds and pose estimation, ending in a bin-picking project.',
        targetLearner: 'Learners aiming at perception and vision engineering roles',
        researchPathway: 'Linear algebra → image processing → camera models and calibration → 3D geometry → deep learning → point clouds → pose estimation → bin-picking project',
        sequenceEvidence: 'Verified',
        sequenceNote: 'The eight units are the eight research steps, in the research order.',
        objectives: ['Process and interpret camera images', 'Calibrate a camera and relate it to a robot', 'Use 3D data and learned vision', 'Design a vision-guided picking application'],
        industryIds: ['warehousing-and-logistics', 'electronics-manufacturing', 'automotive-manufacturing'],
        domainIds: ['physical-ai-and-autonomous-robotics', 'industrial-manipulation-robotics'],
        roleIds: ['perception-vision-engineer', 'physical-ai-engineer'],
        suggestedNextTrackIds: ['track-physical-ai', 'track-robotics-engineer', 'track-automation', 'track-technician'],
        built: buildTrack('perc', 'track-perception', PERCEPTION_UNITS),
    },
    {
        id: 'track-physical-ai',
        prefix: 'pai',
        title: 'Physical AI',
        trackCategory: 'physical-ai',
        category: 'physical-ai',
        description: 'Robots that learn: reinforcement and imitation learning, simulation and randomisation, sim-to-real transfer and foundation models, ending in a learned-manipulation project.',
        targetLearner: 'Learners aiming at Physical AI and robot learning roles',
        researchPathway: 'Python + PyTorch → RL foundations → simulation and randomisation → imitation learning → sim-to-real → VLA/foundation models → learned-manipulation project',
        sequenceEvidence: 'Verified',
        sequenceNote: 'The seven units are the seven research steps, in the research order.',
        objectives: ['Explain how a robot behaviour is learned', 'Use simulation and randomisation to prepare a policy for reality', 'Evaluate a learned policy honestly', 'Explain why learned behaviour stays inside independent safety limits'],
        industryIds: ['warehousing-and-logistics', 'electronics-manufacturing', 'research-and-development'],
        domainIds: ['physical-ai-and-autonomous-robotics', 'collaborative-robotics'],
        roleIds: ['physical-ai-engineer', 'perception-vision-engineer', 'simulation-digital-twin-engineer'],
        suggestedNextTrackIds: ['track-perception', 'track-robotics-engineer', 'track-automation', 'track-technician'],
        built: buildTrack('pai', 'track-physical-ai', PHYSICAL_AI_UNITS),
    },
    {
        id: 'track-technician',
        prefix: 'tech',
        title: 'Technician',
        trackCategory: 'technician',
        category: 'robotics-fundamentals',
        description: 'Practical knowledge for installing, operating, maintaining and repairing robots and automated machines.',
        targetLearner: 'Learners aiming at robotics and automation technician or field service roles',
        researchPathway: 'Workshop safety → electrical and mechanical basics → drawings → robot operation and jogging → preventive maintenance → fault finding',
        sequenceEvidence: 'Inferred',
        sequenceNote: 'The research gives six steps; they keep the research order. Four further units (machine and component identification; motors, drives and feedback devices; calibration, testing and measurement; component replacement) are proposed by this curriculum to cover the Timeline topics and are labelled as proposed.',
        objectives: ['Work safely around robots and machines', 'Identify machines and components and read their drawings', 'Operate and maintain a robot', 'Find faults and replace components correctly'],
        industryIds: ['automotive-manufacturing', 'general-manufacturing', 'food-and-beverage', 'warehousing-and-logistics'],
        domainIds: ['industrial-manipulation-robotics', 'industrial-automation'],
        roleIds: ['robotics-automation-technician', 'field-service-engineer'],
        suggestedNextTrackIds: ['track-automation', 'track-robotics-engineer', 'track-perception', 'track-physical-ai'],
        built: buildTrack('tech', 'track-technician', TECHNICIAN_UNITS),
    },
];

const uniq = <T>(xs: T[]): T[] => [...new Set(xs)];

function toTrack(def: TrackDef): LearningTrackRecord {
    const units = def.built.units;
    const levels = uniq(units.map((u) => u.difficultyLevel)).sort();
    return {
        id: def.id,
        title: def.title,
        description: def.description,
        category: def.category,
        targetLearner: def.targetLearner,
        difficultyLevel: levels[0],
        estimatedDurationHours: Math.round((units.reduce((s, u) => s + u.estimatedDurationMinutes, 0) / 60) * 10) / 10,
        industryIds: def.industryIds,
        domainIds: def.domainIds,
        roleIds: def.roleIds,
        // The research presents each branch as starting from basics; it states no path prerequisite.
        prerequisitePathIds: [],
        moduleIds: units.map((u) => u.id),
        learningObjectives: def.objectives,
        requiredActivityIds: units.flatMap((u) => u.completionConditions.requiredActivityIds),
        assessmentIds: units.flatMap((u) => u.assessmentIds),
        expectedCompetencies: levels,
        completionCriteria: [`Complete all ${units.length} units in order.`, `Pass every unit knowledge check with at least ${PASS_PERCENT} %.`],
        sources: [SRC_PATHWAY],
        trackCategory: def.trackCategory,
        researchPathway: def.researchPathway,
        availability: 'available',
        sequenceEvidence: def.sequenceEvidence,
        sequenceNote: def.sequenceNote,
        competencyIds: uniq(units.flatMap((u) => u.competencyIds)),
        suggestedNextTrackIds: def.suggestedNextTrackIds,
    };
}

export const LEARNING_TRACKS: LearningTrackRecord[] = TRACK_DEFS.map(toTrack);

export const DEFAULT_LEARNING_TRACKS_DATASET: LearningTracksDataset = {
    tracks: LEARNING_TRACKS,
    units: TRACK_DEFS.flatMap((d) => d.built.units),
    topics: TRACK_DEFS.flatMap((d) => d.built.topics),
    activities: TRACK_DEFS.flatMap((d) => d.built.activities),
    assessments: TRACK_DEFS.flatMap((d) => d.built.assessments),
    competencies: LEARNING_COMPETENCIES,
};
