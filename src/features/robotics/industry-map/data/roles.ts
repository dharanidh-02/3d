import type { IndustryRoleProfile } from '../schemas/types';
import { ROLES as F1_ROLES } from '../../knowledge/roles/data';

const DOC_MAIN = 'Sector Research — Robotics, Physical AI & Industrial Automation';

function f1Role(id: string) {
    const found = F1_ROLES.find((r) => r.id === id);
    if (!found) {
        throw new Error(`Feature 1 role "${id}" not found`);
    }
    return found;
}

function buildRoleProfile(
    id: string,
    extra: Omit<
        IndustryRoleProfile,
        'id' | 'name' | 'description' | 'responsibilities' | 'machineIds' | 'technicalKnowledge' | 'toolsAndTechnologies' | 'sources'
    >
): IndustryRoleProfile {
    const base = f1Role(id);
    return {
        id: base.id,
        name: base.name,
        description: base.description,
        responsibilities: base.responsibilities,
        machineIds: base.relatedMachineIds,
        technicalKnowledge: base.requiredKnowledge,
        toolsAndTechnologies: base.tools,
        sources: base.sources.length > 0 ? base.sources : [{ documentName: DOC_MAIN, section: '§4.1', evidenceType: 'finding' }],
        ...extra,
    };
}

export const INDUSTRY_ROLES: IndustryRoleProfile[] = [
    buildRoleProfile('robotics-engineer', {
        industryIds: ['automotive-manufacturing', 'electronics-manufacturing', 'healthcare-and-medical-automation', 'aerospace', 'research-and-development'],
        systemIds: ['automotive-robotic-welding-cell', 'automated-assembly-line', 'cobot-machine-tending-workstation'],
        workflowIds: ['robot-cell-design', 'robot-programming'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['robot-configuration', 'robot-programming', 'motion-control', 'system-integration'],
    }),
    buildRoleProfile('automation-plc-engineer', {
        industryIds: ['automotive-manufacturing', 'food-and-beverage', 'electronics-manufacturing', 'pharmaceuticals-and-laboratories', 'general-manufacturing'],
        systemIds: ['automotive-robotic-welding-cell', 'robotic-pick-and-place-system', 'industrial-palletising-system', 'automated-assembly-line', 'conveyor-based-sorting-system', 'plc-controlled-production-line', 'robotic-packaging-system'],
        workflowIds: ['plc-sequence-configuration', 'conveyor-integration', 'virtual-commissioning', 'factory-acceptance-testing', 'fault-diagnosis', 'production-optimisation'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['plc-programming', 'industrial-networking', 'sensor-integration', 'fault-diagnosis'],
    }),
    buildRoleProfile('robot-programmer', {
        industryIds: ['automotive-manufacturing', 'electronics-manufacturing', 'metal-fabrication', 'general-manufacturing'],
        systemIds: ['automotive-robotic-welding-cell', 'robotic-pick-and-place-system', 'cobot-machine-tending-workstation', 'robotic-packaging-system'],
        workflowIds: ['robot-programming', 'production-optimisation'],
        requiredCompetencies: ['Guided', 'Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['robot-programming', 'robot-configuration', 'robot-calibration'],
    }),
    buildRoleProfile('robot-controls-engineer', {
        industryIds: ['automotive-manufacturing', 'electronics-manufacturing', 'aerospace', 'research-and-development'],
        systemIds: ['robotic-pick-and-place-system', 'automated-assembly-line'],
        workflowIds: ['production-optimisation'],
        requiredCompetencies: ['Proficient', 'Job-ready'],
        careerSkillIds: ['motion-control', 'servo-tuning', 'robot-calibration'],
    }),
    buildRoleProfile('mechanical-design-engineer', {
        industryIds: ['automotive-manufacturing', 'metal-fabrication', 'general-manufacturing'],
        systemIds: ['automated-assembly-line', 'automotive-robotic-welding-cell', 'industrial-palletising-system'],
        workflowIds: ['robot-cell-design'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['robot-configuration', 'machine-safety'],
    }),
    buildRoleProfile('electrical-controls-engineer', {
        industryIds: ['automotive-manufacturing', 'metal-fabrication', 'general-manufacturing', 'food-and-beverage'],
        systemIds: ['conveyor-based-sorting-system', 'plc-controlled-production-line', 'automotive-robotic-welding-cell'],
        workflowIds: ['safety-validation', 'factory-acceptance-testing'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['machine-safety', 'industrial-networking', 'sensor-integration'],
    }),
    buildRoleProfile('integration-engineer', {
        industryIds: ['automotive-manufacturing', 'warehousing-and-logistics', 'general-manufacturing', 'electronics-manufacturing'],
        systemIds: ['automotive-robotic-welding-cell', 'industrial-palletising-system', 'automated-assembly-line', 'amr-warehouse-fleet', 'cobot-machine-tending-workstation', 'vision-based-inspection-system', 'plc-controlled-production-line'],
        workflowIds: ['plc-sequence-configuration', 'conveyor-integration', 'vision-inspection-setup', 'amr-deployment', 'virtual-commissioning', 'factory-acceptance-testing'],
        requiredCompetencies: ['Proficient', 'Job-ready'],
        careerSkillIds: ['system-integration', 'industrial-networking', 'plc-programming', 'sensor-integration'],
    }),
    buildRoleProfile('commissioning-engineer', {
        industryIds: ['automotive-manufacturing', 'warehousing-and-logistics', 'food-and-beverage', 'general-manufacturing'],
        systemIds: ['automotive-robotic-welding-cell', 'amr-warehouse-fleet', 'plc-controlled-production-line'],
        workflowIds: ['amr-deployment', 'safety-validation', 'factory-acceptance-testing', 'site-acceptance-testing'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['system-integration', 'fault-diagnosis', 'machine-safety'],
    }),
    buildRoleProfile('robot-safety-engineer', {
        industryIds: ['automotive-manufacturing', 'metal-fabrication', 'warehousing-and-logistics', 'healthcare-and-medical-automation', 'general-manufacturing'],
        systemIds: ['automotive-robotic-welding-cell', 'industrial-palletising-system', 'amr-warehouse-fleet', 'cobot-machine-tending-workstation'],
        workflowIds: ['safety-validation', 'site-acceptance-testing'],
        requiredCompetencies: ['Proficient', 'Job-ready'],
        careerSkillIds: ['machine-safety', 'system-integration'],
    }),
    buildRoleProfile('field-service-engineer', {
        industryIds: ['automotive-manufacturing', 'electronics-manufacturing', 'metal-fabrication', 'warehousing-and-logistics', 'general-manufacturing'],
        systemIds: ['automotive-robotic-welding-cell', 'industrial-palletising-system', 'amr-warehouse-fleet'],
        workflowIds: ['site-acceptance-testing', 'fault-diagnosis', 'preventive-maintenance'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['fault-diagnosis', 'preventive-maintenance', 'robot-calibration'],
    }),
    buildRoleProfile('robotics-automation-technician', {
        industryIds: ['automotive-manufacturing', 'food-and-beverage', 'metal-fabrication', 'warehousing-and-logistics', 'general-manufacturing'],
        systemIds: ['automotive-robotic-welding-cell', 'industrial-palletising-system', 'conveyor-based-sorting-system', 'cobot-machine-tending-workstation', 'robotic-packaging-system'],
        workflowIds: ['fault-diagnosis', 'preventive-maintenance'],
        requiredCompetencies: ['Aware', 'Guided', 'Independent', 'Job-ready'],
        careerSkillIds: ['preventive-maintenance', 'fault-diagnosis', 'robot-configuration'],
    }),
    buildRoleProfile('perception-vision-engineer', {
        industryIds: ['electronics-manufacturing', 'pharmaceuticals-and-laboratories', 'food-and-beverage', 'agriculture', 'aerospace', 'mining-and-inspection'],
        systemIds: ['robotic-pick-and-place-system', 'vision-based-inspection-system'],
        workflowIds: ['vision-inspection-setup'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['computer-vision', 'sensor-integration', 'robot-calibration'],
    }),
    buildRoleProfile('navigation-autonomy-engineer', {
        industryIds: ['warehousing-and-logistics', 'healthcare-and-medical-automation', 'agriculture', 'mining-and-inspection'],
        systemIds: ['amr-warehouse-fleet'],
        workflowIds: ['amr-deployment'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['autonomous-navigation', 'sensor-integration'],
    }),
    buildRoleProfile('physical-ai-engineer', {
        industryIds: ['warehousing-and-logistics', 'agriculture', 'research-and-development'],
        systemIds: ['vision-based-inspection-system', 'amr-warehouse-fleet'],
        workflowIds: ['vision-inspection-setup'],
        requiredCompetencies: ['Proficient', 'Job-ready'],
        careerSkillIds: ['robot-learning', 'computer-vision'],
    }),
    buildRoleProfile('simulation-digital-twin-engineer', {
        industryIds: ['automotive-manufacturing', 'general-manufacturing', 'research-and-development'],
        systemIds: ['automotive-robotic-welding-cell', 'industrial-palletising-system', 'automated-assembly-line', 'plc-controlled-production-line'],
        workflowIds: ['virtual-commissioning'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['virtual-commissioning', 'system-integration'],
    }),
    buildRoleProfile('manufacturing-process-engineer', {
        industryIds: ['automotive-manufacturing', 'food-and-beverage', 'electronics-manufacturing', 'general-manufacturing'],
        systemIds: ['robotic-pick-and-place-system', 'industrial-palletising-system', 'automated-assembly-line', 'conveyor-based-sorting-system', 'vision-based-inspection-system', 'plc-controlled-production-line', 'robotic-packaging-system'],
        workflowIds: ['conveyor-integration', 'production-optimisation'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['production-optimisation', 'plc-programming'],
    }),
    buildRoleProfile('ot-cybersecurity-engineer', {
        industryIds: ['automotive-manufacturing', 'warehousing-and-logistics', 'general-manufacturing'],
        systemIds: ['plc-controlled-production-line', 'amr-warehouse-fleet'],
        workflowIds: ['plc-sequence-configuration'],
        requiredCompetencies: ['Proficient', 'Job-ready'],
        careerSkillIds: ['industrial-networking', 'system-integration'],
    }),
    buildRoleProfile('ros-software-engineer', {
        industryIds: ['warehousing-and-logistics', 'research-and-development'],
        systemIds: ['amr-warehouse-fleet'],
        workflowIds: ['amr-deployment'],
        requiredCompetencies: ['Independent', 'Proficient', 'Job-ready'],
        careerSkillIds: ['autonomous-navigation', 'system-integration'],
    }),
    buildRoleProfile('systems-engineer', {
        industryIds: ['automotive-manufacturing', 'aerospace', 'general-manufacturing'],
        systemIds: ['automotive-robotic-welding-cell', 'automated-assembly-line', 'plc-controlled-production-line'],
        workflowIds: ['robot-cell-design'],
        requiredCompetencies: ['Proficient', 'Job-ready'],
        careerSkillIds: ['system-integration', 'machine-safety'],
    }),
];
