import type { WorkflowRecord } from '../schemas/types';

const DOC_MAIN = 'Sector Research — Robotics, Physical AI & Industrial Automation';

export const WORKFLOWS: WorkflowRecord[] = [
    {
        id: 'robot-cell-delivery',
        name: 'Robot Cell Delivery (Integrator Project)',
        category: 'cell-delivery',
        description:
            'End-to-end delivery of an industrial robot cell from user requirement specification through virtual commissioning, FAT, site installation, SAT, and ramp-up.',
        stages: [
            'Requirements & URS',
            'Concept & layout',
            'Robot & EOAT selection',
            'Mechanical & electrical design',
            'Controller & PLC programming',
            'Virtual commissioning (VC)',
            'Risk assessment & safety validation',
            'Factory Acceptance Test (FAT)',
            'Site installation & Site Acceptance Test (SAT)',
            'Production ramp-up & handover',
        ],
        machineIds: ['M1', 'M2', 'M3', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12', 'M14'],
        roleIds: [
            'systems-engineer',
            'mechanical-design-engineer',
            'electrical-controls-engineer',
            'robot-programmer',
            'automation-plc-engineer',
            'integration-engineer',
            'robot-safety-engineer',
            'commissioning-engineer',
        ],
        commonMistakes: [
            'Forgetting gripper and dress-pack mass in payload calculation',
            'Testing FAT with ideal parts only',
            'Using a virtual twin too simple to catch I/O timing bugs',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§6.0.2, §6.1', evidenceType: 'finding' }],
    },
    {
        id: 'amr-deployment',
        name: 'AMR Intralogistics Deployment',
        category: 'deployment',
        description:
            'Site survey, mapping, zone and speed-rule setup, fleet manager integration, and traffic validation for autonomous mobile robots.',
        stages: [
            'Facility & floor survey',
            'SLAM map creation',
            'Forbidden & reduced-speed zone setup',
            'Charging dock & mission configuration',
            'WMS/MES integration',
            'Safety validation per ISO 3691-4 / ANSI/A3 R15.08',
        ],
        machineIds: ['M4', 'M5', 'M7'],
        roleIds: ['navigation-autonomy-engineer', 'integration-engineer', 'robot-safety-engineer', 'commissioning-engineer'],
        commonMistakes: [
            'Unmapped reflective glass walls or dynamic racking changes',
            'Underestimating opportunity charging windows',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§6, §3.5', evidenceType: 'finding' }],
    },
    {
        id: 'vision-inspection-setup',
        name: 'Vision-Guided Pick & Inspection Setup',
        category: 'deployment',
        description:
            'Camera mounting, controlled industrial lighting selection, hand-eye calibration, tool threshold tuning, and false-reject validation.',
        stages: [
            'Optics & lighting selection',
            'Camera mounting & ROI setup',
            'Hand-eye calibration',
            'Recipe & threshold tuning',
            'Validation across lighting & part variation',
        ],
        machineIds: ['M1', 'M2', 'M3', 'M9'],
        roleIds: ['perception-vision-engineer', 'integration-engineer', 'robot-programmer'],
        commonMistakes: [
            'Relying on ambient factory lighting instead of controlled illumination',
            'Skipping hand-eye recalibration after camera or tool movement',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.3, §3.5, §6', evidenceType: 'finding' }],
    },
    {
        id: 'physical-ai-policy-development',
        name: 'Physical AI Policy Development & Sim-to-Real',
        category: 'ai-development',
        description:
            'Data collection or simulation setup, domain randomisation, policy training (RL/imitation/VLA), held-out evaluation, and safe real-world deployment.',
        stages: [
            'Task & reward/demonstration definition',
            'Simulation environment & domain randomisation',
            'Policy training (RL / IL / VLA)',
            'Held-out & out-of-distribution evaluation',
            'Safety-bounded deployment & fallback monitoring',
        ],
        machineIds: ['M1', 'M2', 'M9', 'M13'],
        roleIds: ['physical-ai-engineer', 'robotics-research-scientist', 'simulation-digital-twin-engineer'],
        commonMistakes: [
            'Insufficient domain randomisation causing sim-to-real failure on shiny or novel objects',
            'Deploying learned policies without deterministic safety limits',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§2.1, §6, §10', evidenceType: 'finding' }],
    },
    {
        id: 'preventive-maintenance',
        name: 'Preventive Maintenance & Inspection',
        category: 'maintenance',
        description:
            'Scheduled daily, periodic, yearly, and multi-year maintenance including oil seal checks, brake hold tests, encoder backup battery replacement, and reducer regreasing.',
        stages: [
            'LOTO & safe state verification',
            'Visual, seal, and cable wear inspection',
            'Brake hold & stopping-performance test',
            'Backup battery & filter replacement',
            'Lubrication & log documentation',
        ],
        machineIds: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12', 'M13', 'M14'],
        roleIds: ['robotics-automation-technician', 'field-service-engineer'],
        commonMistakes: [
            'Skipping annual encoder backup battery replacement leading to lost mastering',
            'Performing mechanical work without LOTO',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.5.3, §6', evidenceType: 'fact' }],
    },
    {
        id: 'production-changeover',
        name: 'Production Changeover & Recipe Switching',
        category: 'operations',
        description:
            'Switching EOAT fingers/cups, updating PLC/HMI recipes, verifying payload and TCP settings, and running first-article inspection.',
        stages: [
            'Select new recipe on HMI',
            'Swap fingers/cups or trigger automatic tool changer',
            'Verify payload, CoG, and TCP selection',
            'Dry run & first-article quality check',
        ],
        machineIds: ['M1', 'M2', 'M3', 'M6', 'M11', 'M12', 'M14'],
        roleIds: ['robotics-automation-technician', 'robot-programmer', 'manufacturing-process-engineer'],
        commonMistakes: [
            'Changing gripper or part mass without updating payload parameters',
            'Not updating TCP after tool change',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§6, §10', evidenceType: 'finding' }],
    },
    {
        id: 'fault-recovery',
        name: 'Structured Fault Diagnosis & Recovery',
        category: 'operations',
        description:
            'Systematic troubleshooting following symptoms -> data -> diagnosis -> root cause -> corrective action -> verification without blind restarts.',
        stages: [
            'Observe symptoms & read alarm/diagnostic buffer',
            'Collect sensor, drive, and I/O data',
            'Isolate root cause before resetting',
            'Apply corrective action with LOTO if required',
            'Verify operation over test cycles',
        ],
        machineIds: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12', 'M13', 'M14'],
        roleIds: ['robotics-automation-technician', 'field-service-engineer', 'automation-plc-engineer', 'robot-controls-engineer'],
        commonMistakes: [
            'Repeatedly resetting alarms without finding the root cause',
            'Replacing parts before checking cables and power rails',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§10', evidenceType: 'finding' }],
    },
    {
        id: 'safety-validation',
        name: 'Cell Risk Assessment & Safety Validation',
        category: 'safety',
        description:
            'Hazard identification, ISO 13855 safety distance calculation, PL/SIL verification, single-channel fault testing, and test-object validation.',
        stages: [
            'Risk assessment (ISO 12100 / ISO 10218)',
            'Safety distance & PL/SIL calculation',
            'Scanner field & light curtain configuration',
            'Dual-channel & single-channel fault testing',
            'Test-rod / test-piece validation & documentation',
        ],
        machineIds: ['M1', 'M2', 'M4', 'M6', 'M7', 'M8', 'M10', 'M14'],
        roleIds: ['robot-safety-engineer', 'commissioning-engineer', 'electrical-controls-engineer'],
        commonMistakes: [
            'Misconfigured scanner protective fields that do not match stopping distance',
            'Bypassing door interlocks during commissioning without restoring safeguards',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.5.3, §6, §13', evidenceType: 'finding' }],
    },
];
