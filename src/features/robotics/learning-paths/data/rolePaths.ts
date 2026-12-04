import type { RoleLearningPathway } from '../schemas/types';
import { INDUSTRY_ROLES } from '../../industry-map/data/roles';

const DISCLAIMER =
    'Demonstrated in simulation. Not a licence or authorisation; physical hardware practice still required per Section 19.';

function f2Role(id: string) {
    const found = INDUSTRY_ROLES.find((r) => r.id === id);
    if (!found) throw new Error(`Feature 2 role "${id}" not found`);
    return found;
}

function makeRolePath(
    roleId: string,
    extra: Omit<
        RoleLearningPathway,
        'roleId' | 'roleDescription' | 'requiredKnowledgeAreas' | 'relevantMachineIds' | 'workflowIds' | 'technicalSkills' | 'honestDisclaimer' | 'sources'
    >
): RoleLearningPathway {
    const role = f2Role(roleId);
    return {
        roleId: role.id,
        roleDescription: role.description,
        requiredKnowledgeAreas: role.technicalKnowledge,
        relevantMachineIds: role.machineIds,
        workflowIds: role.workflowIds,
        technicalSkills: role.careerSkillIds,
        honestDisclaimer: DISCLAIMER,
        sources: role.sources,
        ...extra,
    };
}

export const ROLE_PATHWAYS: RoleLearningPathway[] = [
    makeRolePath('robotics-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-robotics', 'path-physical-ai'],
        requiredModuleIds: ['mod-fund-anatomy', 'mod-fund-kinematics-actuation', 'mod-ind-controller-programming'],
        requiredComponentIds: ['servo-motor', 'robot-controller', 'absolute-encoder'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-fund-kinematics', 'assess-ind-programming'],
        completionCriteria: ['Complete core robotics modules', 'Pass programming and integration assessments'],
    }),
    makeRolePath('automation-plc-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-automation'],
        requiredModuleIds: ['mod-auto-plc-io', 'mod-auto-drives-hmi-networks', 'mod-auto-safety-integration'],
        requiredComponentIds: ['plc', 'remote-io', 'hmi-panel', 'variable-frequency-drive'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-auto-plc', 'assess-auto-network'],
        completionCriteria: ['Complete IEC 61131-3, drives, and network modules'],
    }),
    makeRolePath('robot-programmer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-robotics'],
        requiredModuleIds: ['mod-fund-anatomy', 'mod-ind-controller-programming'],
        requiredComponentIds: ['robot-controller', 'teach-pendant', 'welding-torch'],
        expectedCompetencyLevel: 'L3',
        assessmentIds: ['assess-ind-programming'],
        completionCriteria: ['Configure TCP/payload and teach singularity-free paths'],
    }),
    makeRolePath('robot-controls-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-robotics'],
        requiredModuleIds: ['mod-fund-kinematics-actuation', 'mod-ind-joint-drivetrain', 'mod-ind-tuning-maintenance'],
        requiredComponentIds: ['servo-motor', 'servo-drive-amplifier', 'force-torque-sensor'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-ind-drivetrain', 'assess-pai-grasp'],
        completionCriteria: ['Tune servo loops and analyse Bode stability margins'],
    }),
    makeRolePath('integration-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-robotics', 'path-industrial-automation'],
        requiredModuleIds: ['mod-auto-plc-io', 'mod-auto-drives-hmi-networks', 'mod-auto-safety-integration'],
        requiredComponentIds: ['plc', 'robot-controller', 'industrial-ethernet-switch', 'safety-plc'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-auto-network', 'assess-auto-safety'],
        completionCriteria: ['Integrate robot, PLC, vision, and safety I/O'],
    }),
    makeRolePath('robotics-automation-technician', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-robotics', 'path-industrial-automation'],
        requiredModuleIds: ['mod-fund-sensors-safety', 'mod-ind-joint-drivetrain', 'mod-ind-tuning-maintenance'],
        requiredComponentIds: ['teach-pendant', 'hmi-panel', 'absolute-encoder', 'holding-brake'],
        expectedCompetencyLevel: 'L3',
        assessmentIds: ['assess-fund-safety', 'assess-ind-fault'],
        completionCriteria: ['Execute safe PM procedures and diagnose standard faults'],
    }),
    makeRolePath('mechanical-design-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-robotics'],
        requiredModuleIds: ['mod-fund-anatomy', 'mod-fund-sensors-safety', 'mod-ind-joint-drivetrain'],
        requiredComponentIds: ['harmonic-drive', 'cycloidal-rv-reducer', 'parallel-gripper', 'vacuum-gripper'],
        expectedCompetencyLevel: 'L3',
        assessmentIds: ['assess-fund-terminology', 'assess-fund-kinematics'],
        completionCriteria: ['Select reducers and EOAT matching payload and safety margins'],
    }),
    makeRolePath('electrical-controls-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-automation'],
        requiredModuleIds: ['mod-auto-plc-io', 'mod-auto-drives-hmi-networks', 'mod-auto-safety-integration'],
        requiredComponentIds: ['servo-drive-amplifier', 'plc', 'safety-plc', 'safety-relay', 'emergency-stop'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-auto-network', 'assess-auto-safety'],
        completionCriteria: ['Verify dual-channel safety circuits and cabinet I/O'],
    }),
    makeRolePath('robot-safety-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-automation'],
        requiredModuleIds: ['mod-fund-sensors-safety', 'mod-auto-safety-integration'],
        requiredComponentIds: ['safety-laser-scanner', 'light-curtain', 'safety-plc', 'safety-interlock'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-fund-safety', 'assess-auto-safety'],
        completionCriteria: ['Calculate ISO 13855 distances and validate PL/SIL functions'],
    }),
    makeRolePath('perception-vision-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-physical-ai'],
        requiredModuleIds: ['mod-fund-sensors-safety', 'mod-pai-perception-fusion'],
        requiredComponentIds: ['2d-camera', '3d-camera', 'industrial-lighting', 'vision-controller'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-pai-vision'],
        completionCriteria: ['Calibrate cameras and recover vision accuracy under lighting drift'],
    }),
    makeRolePath('navigation-autonomy-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-mobile-robotics'],
        requiredModuleIds: ['mod-mob-architecture-sensors', 'mod-mob-slam-navigation', 'mod-mob-fleet-power-safety'],
        requiredComponentIds: ['lidar', 'imu', 'wheel-encoder', 'mobile-robot-controller', 'fleet-manager'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-mob-sensors', 'assess-mob-nav', 'assess-mob-fleet'],
        completionCriteria: ['Recover SLAM localisation and optimise AMR fleet traffic'],
    }),
    makeRolePath('physical-ai-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-robotics', 'path-physical-ai'],
        requiredModuleIds: ['mod-pai-perception-fusion', 'mod-pai-planning-grasping', 'mod-pai-rl-sim2real'],
        requiredComponentIds: ['3d-camera', 'force-torque-sensor', 'tactile-sensor', 'adaptive-gripper'],
        expectedCompetencyLevel: 'L5',
        assessmentIds: ['assess-pai-vision', 'assess-pai-grasp', 'assess-pai-policy'],
        completionCriteria: ['Evaluate sim-to-real failure clusters and enforce safety bounds'],
    }),
    makeRolePath('simulation-digital-twin-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-automation', 'path-physical-ai'],
        requiredModuleIds: ['mod-auto-safety-integration', 'mod-pai-rl-sim2real'],
        requiredComponentIds: ['plc', 'robot-controller', 'conveyor'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-auto-plc', 'assess-pai-policy'],
        completionCriteria: ['Couple PLC/robot logic to virtual twins and catch seeded bugs'],
    }),
    makeRolePath('manufacturing-process-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-automation'],
        requiredModuleIds: ['mod-auto-drives-hmi-networks', 'mod-auto-safety-integration'],
        requiredComponentIds: ['conveyor', 'variable-frequency-drive', 'plc', 'hmi-panel'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-auto-network'],
        completionCriteria: ['Balance automated line throughput and improve OEE'],
    }),
    makeRolePath('commissioning-engineer', {
        recommendedPathIds: ['path-robotics-fundamentals', 'path-industrial-automation', 'path-mobile-robotics'],
        requiredModuleIds: ['mod-auto-safety-integration', 'mod-mob-fleet-power-safety'],
        requiredComponentIds: ['plc', 'robot-controller', 'safety-laser-scanner', 'light-curtain'],
        expectedCompetencyLevel: 'L4',
        assessmentIds: ['assess-auto-safety', 'assess-mob-fleet'],
        completionCriteria: ['Execute systematic I/O checkout and safety validation'],
    }),
];
