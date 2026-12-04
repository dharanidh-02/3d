import type { MachineLearningActivity } from '../schemas/types';
import { MACHINE_TEARDOWNS } from './machines';

const CORE_ACTIVITIES: MachineLearningActivity[] = [
    {
        id: 'la-m1-subsystems',
        machineId: 'M1',
        name: 'Identify M1 Main Subsystems & Joint Stack',
        description: 'Trace the 6-axis articulated robot from manipulator links down to motor, reducer, absolute encoder, and holding brake.',
        learningObjective: 'Map mechanical, actuation, sensing, control, and safety subsystems of an industrial robot.',
        requiredKnowledge: ['Subsystem definitions', 'Servo joint components'],
        relatedComponentIds: ['servo-motor', 'cycloidal-rv-reducer', 'absolute-encoder', 'holding-brake', 'robot-controller'],
        expectedOutcome: 'Correctly groups every joint and cabinet component under its parent subsystem.',
        assessmentCriteria: ['100% accurate component-to-subsystem mapping'],
        difficultyLevel: 'guided',
    },
    {
        id: 'la-m1-encoder-fault',
        machineId: 'M1',
        name: 'Diagnose M1 Encoder Mastering Loss',
        description: 'Investigate wrong pose after power-up and select the correct battery-swap and re-mastering procedure.',
        learningObjective: 'Understand multi-turn backup battery retention and safe PM swap.',
        requiredKnowledge: ['Absolute encoder working principle', 'LOTO & power-on battery swap rule'],
        relatedComponentIds: ['absolute-encoder', 'robot-controller'],
        expectedOutcome: 'Identifies dead backup battery and explains why swaps occur with controller powered on.',
        assessmentCriteria: ['Root cause identified without unnecessary motor replacement'],
        difficultyLevel: 'standard',
    },
    {
        id: 'la-m2-payload-safety',
        machineId: 'M2',
        name: 'Verify M2 Cobot Payload & PFL Safety Limits',
        description: 'Examine how distributed joint electronics and dual encoders enforce Power and Force Limiting.',
        learningObjective: 'Connect payload/CoG configuration to false protective stops and PFL safety.',
        requiredKnowledge: ['PFL collaboration mode', 'Payload & CoG setup'],
        relatedComponentIds: ['frameless-torque-motor', 'joint-electronics', 'robot-controller', 'force-torque-sensor'],
        expectedOutcome: 'Explains how wrong payload triggers protective stops and how dual encoders monitor joint motion.',
        assessmentCriteria: ['Correctly configures payload and justifies fence-free risk limits'],
        difficultyLevel: 'standard',
    },
    {
        id: 'la-m4-amr-nav',
        machineId: 'M4',
        name: 'Trace M4 AMR Navigation & Safety Architecture',
        description: 'Trace sensor data from LiDAR, 3D cameras, IMU, and wheel encoders to the navigation PC and safety PLC.',
        learningObjective: 'Distinguish autonomy planning from hardware-enforced safety scanner stops.',
        requiredKnowledge: ['SLAM', 'Sensor fusion', 'ISO 3691-4 safety fields'],
        relatedComponentIds: ['lidar', '3d-camera', 'imu', 'wheel-encoder', 'safety-laser-scanner', 'mobile-robot-controller'],
        expectedOutcome: 'Maps autonomy sensors vs safety-rated scanner OSSD paths.',
        assessmentCriteria: ['Identifies why safety PLC overrides Linux navigation PC'],
        difficultyLevel: 'standard',
    },
    {
        id: 'la-m6-plc-scan',
        machineId: 'M6',
        name: 'Trace M6 PLC Cyclic Scan & I/O Checkout',
        description: 'Follow a signal from a field sensor through remote I/O into the PLC cyclic scan and HMI alarm screen.',
        learningObjective: 'Understand deterministic cyclic scan and structured I/O fault diagnosis.',
        requiredKnowledge: ['IEC 61131-3 scan cycle', 'Remote I/O diagnostics'],
        relatedComponentIds: ['plc', 'remote-io', 'hmi-panel', 'industrial-ethernet-switch'],
        expectedOutcome: 'Traces input -> logic -> output -> HMI tag binding and diagnoses a faulty I/O slice.',
        assessmentCriteria: ['Identifies fault in diagnostic buffer with zero forces left active'],
        difficultyLevel: 'guided',
    },
    {
        id: 'la-m14-palletising-sequence',
        machineId: 'M14',
        name: 'Analyse M14 Palletising Cell Operating Sequence',
        description: 'Trace how PLC, conveyors, photo-eyes, vacuum gripper, and muted light curtains coordinate case palletising.',
        learningObjective: 'Understand multi-machine cell integration and safe pallet-exit muting.',
        requiredKnowledge: ['Conveyor staging', 'Vacuum safety factor', 'Light curtain muting'],
        relatedComponentIds: ['plc', 'conveyor', 'photoelectric-sensor', 'vacuum-gripper', 'light-curtain', 'hmi-panel'],
        expectedOutcome: 'Explains full case-to-pallet cycle and muting interlocks.',
        assessmentCriteria: ['Identifies vacuum-loss and case-jam recovery steps'],
        difficultyLevel: 'standard',
    },
];

// Ensure every M1-M14 machine has at least one structured learning activity
const COVERED_MACHINES = new Set(CORE_ACTIVITIES.map((a) => a.machineId));

const AUTO_ACTIVITIES: MachineLearningActivity[] = MACHINE_TEARDOWNS.filter(
    (td) => !COVERED_MACHINES.has(td.machineId)
).map((td) => {
    const compIds = Array.from(new Set(td.subsystemMappings.flatMap((sm) => sm.componentIds)));
    return {
        id: `la-${td.machineId.toLowerCase()}-architecture`,
        machineId: td.machineId,
        name: `Explore ${td.machineId} Subsystems & Operating Sequence`,
        description: `Identify the subsystems, key components, inputs/outputs, and safety requirements of ${td.machineId}.`,
        learningObjective: `Trace ${td.machineId} components to their parent subsystems and operating sequence.`,
        requiredKnowledge: ['Subsystem roles', 'Machine I/O signals'],
        relatedComponentIds: compIds,
        expectedOutcome: `Correctly maps ${td.machineId} components and explains its normal operating sequence.`,
        assessmentCriteria: ['Component-to-subsystem mapping 100% accurate', 'Safety conditions identified'],
        difficultyLevel: 'guided',
    };
});

export const MACHINE_LEARNING_ACTIVITIES: MachineLearningActivity[] = [
    ...CORE_ACTIVITIES,
    ...AUTO_ACTIVITIES,
];
