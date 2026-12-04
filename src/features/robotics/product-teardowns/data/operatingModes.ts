import type { OperatingModeDefinition } from '../schemas/types';

export const OPERATING_MODES: OperatingModeDefinition[] = [
    {
        id: 'learn',
        name: 'Learn',
        description:
            'Introduce the complete machine, explain its industrial purpose, provide guided tours, and introduce major subsystems and key components.',
        availableMachineInfo: ['Machine overview', 'Purpose and applications', 'Subsystem summary', 'Guided tour steps'],
        requiredKnowledge: ['Basic manufacturing/automation context'],
        supportedOperations: ['Take guided machine tour', 'Read subsystem and component summaries'],
        expectedLearnerOutcome: 'Explains what the machine does, its major subsystems, and where it is used in industry.',
        relatedWorkflowIds: ['robot-cell-design'],
        relatedAssessmentActivities: ['Identify the main machine subsystems'],
    },
    {
        id: 'explore',
        name: 'Explore',
        description:
            'Explore machine architecture, navigate the assembly hierarchy (Machine -> Subsystem -> Component -> Internal Part), and prepare exploded-view inspection.',
        availableMachineInfo: ['Machine architecture', 'Assembly hierarchy', 'Component cards', 'Internal parts', 'Exploded-view metadata'],
        requiredKnowledge: ['Subsystem naming and basic mechanical/electrical roles'],
        supportedOperations: ['Navigate parent-child assembly tree', 'Inspect component & internal-part knowledge'],
        expectedLearnerOutcome: 'Traces every component and internal part back to its parent subsystem and machine.',
        relatedWorkflowIds: ['robot-cell-design'],
        relatedAssessmentActivities: ['Identify internal components', 'Trace a component to its parent subsystem'],
    },
    {
        id: 'operate',
        name: 'Operate',
        description:
            'Represent operating controls, HMI/teach-pendant functions, operating states, input/output relationships, and normal operating sequences.',
        availableMachineInfo: ['Inputs and outputs', 'Operating sequence', 'Controls and indicators', 'Safety conditions'],
        requiredKnowledge: ['Manual vs Auto modes', 'Safe cell entry and E-stop rules'],
        supportedOperations: ['Review operating sequence', 'Inspect control signals and state transitions'],
        expectedLearnerOutcome: 'Understands normal start-up, run, stop, and safe-state transitions.',
        relatedWorkflowIds: ['production-optimisation', 'amr-deployment'],
        relatedAssessmentActivities: ['Explain the machine operating sequence'],
    },
    {
        id: 'program',
        name: 'Program',
        description:
            'Identify robot and PLC programming relationships, map control inputs/outputs, and connect machine operation to frames, payloads, and logic.',
        availableMachineInfo: ['I/O mapping', 'Process parameters', 'Frames/TCP/recipes'],
        requiredKnowledge: ['Coordinate frames', 'IEC 61131-3 concepts', 'I/O handshakes'],
        supportedOperations: ['Map I/O handshakes', 'Inspect payload/TCP and recipe parameters'],
        expectedLearnerOutcome: 'Connects physical sensors and actuators to controller logic and waypoints.',
        relatedWorkflowIds: ['robot-programming', 'plc-sequence-configuration', 'vision-inspection-setup'],
        relatedAssessmentActivities: ['Trace a signal from sensor to controller'],
    },
    {
        id: 'commission',
        name: 'Commission',
        description:
            'Represent I/O checkout, system integration requirements, safety validation checkpoints, FAT/SAT, and virtual commissioning workflows.',
        availableMachineInfo: ['Safety conditions', 'Integration interfaces', 'FAT/SAT checklists'],
        requiredKnowledge: ['I/O checkout', 'ISO 13855 / ISO 10218 safety validation'],
        supportedOperations: ['Verify I/O checkout points', 'Review safety validation checkpoints'],
        expectedLearnerOutcome: 'Prepares systematic commissioning and safety validation checks before handover.',
        relatedWorkflowIds: ['virtual-commissioning', 'factory-acceptance-testing', 'site-acceptance-testing', 'safety-validation'],
        relatedAssessmentActivities: ['Validate safety checkpoints and I/O checkout'],
    },
    {
        id: 'fault-finding',
        name: 'Fault Finding',
        description:
            'Identify component failures, connect faults to observable machine symptoms and alarms, and follow structured diagnostic procedures.',
        availableMachineInfo: ['Failure mappings', 'Symptoms and alarms', 'Diagnostic methods', 'Maintenance actions'],
        requiredKnowledge: ['Structured troubleshooting (Symptoms -> Data -> Diagnosis -> Root cause -> Fix -> Verify)'],
        supportedOperations: ['Map symptoms to affected component', 'Select root-cause diagnostic check'],
        expectedLearnerOutcome: 'Diagnoses machine faults systematically without blind restarts or unnecessary part swaps.',
        relatedWorkflowIds: ['fault-diagnosis', 'preventive-maintenance'],
        relatedAssessmentActivities: ['Identify the cause of a machine fault'],
    },
    {
        id: 'optimise',
        name: 'Optimise',
        description:
            'Understand machine performance indicators, cycle-time drivers, throughput bottlenecks, and OEE improvement opportunities.',
        availableMachineInfo: ['Performance indicators', 'Process parameters', 'Monitoring telemetry'],
        requiredKnowledge: ['OEE (Availability x Performance x Quality)', 'Cycle-time and bottleneck analysis'],
        supportedOperations: ['Analyse cycle-time factors', 'Evaluate throughput and thermal/wear trade-offs'],
        expectedLearnerOutcome: 'Identifies safe, sustainable cycle-time and OEE improvements.',
        relatedWorkflowIds: ['production-optimisation', 'conveyor-integration'],
        relatedAssessmentActivities: ['Identify cycle-time and OEE optimisation levers'],
    },
];
