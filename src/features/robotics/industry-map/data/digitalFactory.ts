/**
 * Task 2 Industry Map: the four-zone digital factory, exactly as named in research §7:
 * "a production line with robot cells, a logistics area with AMRs, an engineering bay
 * (workbench, cabinet room, test cell, workstations) and a control room." [Platform]
 *
 * Equipment comes from the §7 object table. The research does not assign every object to a
 * zone: objects on the §7 production-line scene graph, or whose name states the zone, are
 * labelled Verified; all other placements are labelled Inferred.
 */

import type { DigitalFactoryZone, FactoryEquipmentItem, InteractionCode, ZoneLink } from '../schemas/explorer';
import { SRC, inferred, verified } from './explorerSources';

interface EqExtra {
    /** Items to show as parts: defaults to the "what the learner sees" list. */
    parts?: string[];
    areaId?: string;
    componentIds?: string[];
    glossaryIds?: string[];
    teardownProductId?: string;
}

/** One row of the research §7 object table. `codes` is the Interactions column as printed. */
const eq = (id: string, object: string, category: string, whatLearnerSees: string, codes: string, page: number, zoneAssignment: FactoryEquipmentItem['zoneAssignment'], extra: EqExtra = {}): FactoryEquipmentItem => ({
    id,
    object,
    category,
    whatLearnerSees,
    parts: extra.parts ?? whatLearnerSees.split(', '),
    interactions: codes.split(' ') as InteractionCode[],
    page,
    zoneAssignment,
    areaId: extra.areaId,
    componentIds: extra.componentIds ?? [],
    glossaryIds: extra.glossaryIds ?? [],
    teardownProductId: extra.teardownProductId,
});

/**
 * The last row of the research §7 object table is not an object: it lists the visual cues of
 * a failure and gives it the single interaction Tr (troubleshoot).
 */
export const FAILURE_STATE_CUES = {
    category: 'Failure states',
    cues: ['Red halos', 'Alarm codes', 'Frozen pose', 'Smoke/heat cues'],
    whatLearnerSees: 'Visual symptoms',
    interactions: ['Tr'] as InteractionCode[],
    page: 60,
};

export const DIGITAL_FACTORY_ZONES: DigitalFactoryZone[] = [
    {
        id: 'zone-production-line',
        order: 1,
        name: 'Production line with robot cells',
        description: verified('The production line with robot cells. Scene graph: factory → production line → robot cell → robot arm → joint → servo motor, strain-wave gearbox, encoder, brake → controller cabinet → PLC rack → conveyor → sensors → safety devices → HMI → Ethernet switch → MES screen.', SRC.digitalFactory),
        responsibilities: inferred(['Run robot cells that produce parts', 'Move parts by conveyor between cells', 'Keep people safe with guarding and safety devices', 'Report counts, OEE and quality data to factory systems'], SRC.digitalFactory, SRC.edgeMes),
        areas: [],
        equipment: [
            eq('obj-facility', 'Factory hall, line, cell fencing, aisles', 'Facility', 'Full line with material flow animated', 'V R Z I S', 58, 'Verified', { parts: ['Factory hall', 'Line', 'Cell fencing', 'Aisles'], glossaryIds: ['robot-cell', 'industrial-automation'] }),
            eq('obj-robot-arm', '6-axis robot arm', 'Machine', 'Joints, links, cables, frames and axes on demand', 'V R Z I E In C S T Tr', 58, 'Verified', { parts: ['Joints', 'Links', 'Cables', 'Frames and axes on demand'], componentIds: ['servo-motor', 'harmonic-drive', 'absolute-encoder', 'holding-brake', 'dress-pack'], glossaryIds: ['industrial-robot', 'degrees-of-freedom', 'coordinate-frame'], teardownProductId: 'product-robot-arm' }),
            eq('obj-joint-module', 'Joint module', 'Subsystem', 'Motor, gearbox, encoder, brake, bearings, seals', 'V R Z I E In Rp T Tr', 58, 'Verified', { parts: ['Motor', 'Gearbox', 'Encoder', 'Brake', 'Bearings', 'Seals'], componentIds: ['servo-motor', 'harmonic-drive', 'absolute-encoder', 'holding-brake', 'rolling-bearing'], glossaryIds: ['servo-motor', 'strain-wave-gear', 'encoder', 'holding-brake', 'reducer'], teardownProductId: 'product-servo-motor' }),
            eq('obj-controller-cabinet', 'Robot controller cabinet', 'Equipment', 'CPU, drives, safety board, PSU, fans, wiring, fault LEDs', 'V Z I E In Co D Rp T Tr', 58, 'Verified', { parts: ['CPU', 'Drives', 'Safety board', 'PSU', 'Fans', 'Wiring', 'Fault LEDs'], componentIds: ['robot-controller', 'servo-drive-amplifier', 'power-supply-24v'], glossaryIds: ['robot-controller', 'servo-drive'] }),
            eq('obj-teach-pendant', 'Teach pendant', 'Controller', 'Screen, jog keys, enabling switch, E-stop', 'In C S T', 59, 'Inferred', { parts: ['Screen', 'Jog keys', 'Enabling switch', 'E-stop'], componentIds: ['teach-pendant', 'enabling-switch', 'emergency-stop'], glossaryIds: ['teach-pendant', 'enabling-switch', 'jogging', 'emergency-stop'] }),
            eq('obj-end-effectors', 'End effectors', 'Equipment', 'Vacuum gripper, 2-finger gripper, tool changer', 'V R E In C Rp T Tr', 59, 'Inferred', { parts: ['Vacuum gripper', '2-finger gripper', 'Tool changer'], componentIds: ['vacuum-gripper', 'parallel-gripper', 'automatic-tool-changer'], glossaryIds: ['end-effector', 'gripper', 'tool-centre-point'] }),
            eq('obj-plc-rack', 'PLC rack and remote I/O', 'Controller', 'CPU, modules, live I/O LEDs', 'V Z In C Co D Rp T Tr', 59, 'Verified', { parts: ['CPU', 'Modules', 'Live I/O LEDs'], componentIds: ['plc', 'remote-io', 'digital-io-module', 'analog-io-module'], glossaryIds: ['plc', 'input-output', 'scan-cycle'], teardownProductId: 'product-plc-cell' }),
            eq('obj-conveyor', 'Conveyor with VFD and sensors', 'Infrastructure', 'Belt, motor, photo-eyes, stoppers', 'V In C S T Tr', 59, 'Verified', { parts: ['Belt', 'Motor', 'Photo-eyes', 'Stoppers'], componentIds: ['conveyor', 'variable-frequency-drive', 'photoelectric-sensor', 'conveyor-stopper'], glossaryIds: ['variable-frequency-drive', 'photoelectric-sensor'] }),
            eq('obj-camera', 'Camera, lens, ring light, calibration plate', 'Sensor', 'Frustum, images, detections', 'V In C S T Tr', 59, 'Verified', { parts: ['Camera', 'Lens', 'Ring light', 'Calibration plate'], componentIds: ['2d-camera', 'camera-lens', 'industrial-lighting', 'calibration-target'], glossaryIds: ['machine-vision', 'hand-eye-calibration', 'object-detection'] }),
            eq('obj-force-torque', 'Force/torque sensor', 'Sensor', 'Live wrench vectors', 'In S T', 59, 'Inferred', { parts: ['Force/torque sensor'], componentIds: ['force-torque-sensor'], glossaryIds: ['force-torque-sensor'] }),
            eq('obj-safety', 'Fence, door switch, light curtain, laser scanner, E-stops, safety PLC', 'Safety system', 'Fields drawn on floor, beam arrays', 'V In C S T Tr', 59, 'Verified', { parts: ['Fence', 'Door switch', 'Light curtain', 'Laser scanner', 'E-stops', 'Safety PLC'], componentIds: ['perimeter-guarding', 'safety-interlock', 'light-curtain', 'safety-laser-scanner', 'emergency-stop', 'safety-plc'], glossaryIds: ['interlock', 'light-curtain', 'safety-laser-scanner', 'emergency-stop', 'safety-plc'], teardownProductId: 'product-safety-scanner' }),
            eq('obj-pneumatics', 'Pneumatics', 'Infrastructure', 'FRL unit, valve island, hoses', 'V In C T Tr', 59, 'Inferred', { parts: ['FRL unit', 'Valve island', 'Hoses'], componentIds: ['frl-unit', 'pneumatic-valve', 'pneumatic-cylinder'], glossaryIds: ['pneumatics'] }),
            eq('obj-network', 'Industrial network', 'Infrastructure', 'Switch, cables, device icons, topology overlay', 'V In Co D C T Tr', 59, 'Verified', { parts: ['Switch', 'Cables', 'Device icons', 'Topology overlay'], componentIds: ['industrial-ethernet-switch', 'communication-module'], glossaryIds: ['industrial-ethernet', 'profinet', 'ethercat', 'ethernet-ip', 'opc-ua'] }),
        ],
        machineIds: ['M1', 'M2', 'M3', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12', 'M13', 'M14'],
        robotFamilyIds: ['family-industrial-manufacturing'],
        systemIds: ['automotive-robotic-welding-cell', 'robotic-pick-and-place-system', 'industrial-palletising-system', 'automated-assembly-line', 'conveyor-based-sorting-system', 'cobot-machine-tending-workstation', 'vision-based-inspection-system', 'plc-controlled-production-line', 'robotic-packaging-system'],
        componentIds: ['servo-motor', 'harmonic-drive', 'absolute-encoder', 'holding-brake', 'robot-controller', 'servo-drive-amplifier', 'teach-pendant', 'plc', 'remote-io', 'conveyor', 'variable-frequency-drive', 'photoelectric-sensor', '2d-camera', 'industrial-lighting', 'safety-laser-scanner', 'light-curtain', 'safety-interlock', 'emergency-stop', 'safety-plc', 'hmi-panel', 'vacuum-gripper', 'parallel-gripper', 'pneumatic-valve', 'force-torque-sensor'],
        sensorsAndActuators: verified(['Servo motors with encoders and brakes', 'Conveyor motor on VFD', 'Photo-eyes', 'Camera with ring light', 'Force/torque sensor', 'Light curtain, laser scanner, door switch', 'Pneumatic valve island'], SRC.objectTable),
        dataInputs: inferred(['Production orders from MES', 'Robot and PLC programs from engineering', 'Material delivered line-side by AMRs'], SRC.edgeMes, SRC.intralogistics),
        dataOutputs: verified(['Production counts', 'OEE', 'Quality data', 'Alarms'], SRC.edgeMes),
        workflowIds: ['robot-cell-delivery', 'production-changeover', 'fault-recovery', 'safety-validation', 'vision-inspection-setup'],
        roleIds: ['robot-programmer', 'automation-plc-engineer', 'robotics-automation-technician', 'commissioning-engineer', 'robot-safety-engineer'],
        sources: [SRC.digitalFactory, SRC.objectTable],
    },
    {
        id: 'zone-logistics-area',
        order: 2,
        name: 'Logistics area with AMRs',
        description: verified('The logistics area with AMRs: fleet, docks and the transport of material to and from the line.', SRC.digitalFactory, SRC.intralogistics),
        responsibilities: verified(['Receive transport orders', 'Assign robots to missions', 'Drive, dock and transfer loads at line side', 'Return and charge robots'], SRC.intralogistics),
        areas: [],
        equipment: [
            eq('obj-amr-fleet', 'AMR fleet and docks', 'Machine', 'Chassis, LiDAR rays, cameras, battery, protective fields', 'V R E In C S T Tr', 59, 'Verified', { parts: ['Chassis', 'LiDAR rays', 'Cameras', 'Battery', 'Protective fields'], componentIds: ['mobile-robot-controller', 'lidar', 'battery-and-bms', 'charging-dock', 'fleet-manager', 'safety-laser-scanner'], glossaryIds: ['amr', 'agv', 'lidar', 'slam', 'fleet-manager'], teardownProductId: 'product-amr' }),
        ],
        machineIds: ['M4', 'M5', 'M7'],
        robotFamilyIds: ['family-ground-mobile'],
        systemIds: ['amr-warehouse-fleet'],
        componentIds: ['lidar', 'imu', 'wheel-encoder', 'mobile-robot-controller', 'battery-and-bms', 'charging-dock', 'fleet-manager', 'safety-laser-scanner'],
        sensorsAndActuators: verified(['LiDAR', 'Cameras', 'Wheel encoders and drive motors', 'Protective-field safety scanners', 'Battery'], SRC.objectTable, SRC.familyEquipment),
        dataInputs: verified(['Transport orders', 'Map', 'Battery thresholds'], SRC.intralogistics),
        dataOutputs: verified(['Missions', 'Robot status', 'KPIs', 'Delivered loads'], SRC.fleetManager, SRC.intralogistics),
        workflowIds: ['amr-deployment', 'fault-recovery'],
        roleIds: ['navigation-autonomy-engineer', 'integration-engineer', 'robotics-automation-technician'],
        sources: [SRC.digitalFactory, SRC.intralogistics, SRC.fleetManager],
    },
    {
        id: 'zone-engineering-bay',
        order: 3,
        name: 'Engineering bay',
        description: verified('The engineering bay: workbench, cabinet room, test cell and workstations.', SRC.digitalFactory),
        responsibilities: inferred(['Write and simulate robot and PLC programs', 'Build and test cabinets and sub-assemblies', 'Maintain and repair equipment under lockout'], SRC.digitalFactory, SRC.objectTable),
        areas: [
            { id: 'area-workbench', name: 'Workbench', note: inferred('Named in research §7. The maintenance bay, LOTO station, spare parts and CMMS terminal are placed here by inference.', SRC.digitalFactory, SRC.objectTable) },
            { id: 'area-cabinet-room', name: 'Cabinet room', note: inferred('Named in research §7. The electrical cabinet is placed here by inference.', SRC.digitalFactory, SRC.objectTable) },
            { id: 'area-test-cell', name: 'Test cell', note: verified('Named in research §7. The research object table has no row for the test cell.', SRC.digitalFactory, SRC.objectTable) },
            { id: 'area-workstations', name: 'Workstations', note: inferred('Named in research §7. The engineering laptop is placed here by inference.', SRC.digitalFactory, SRC.objectTable) },
        ],
        equipment: [
            eq('obj-engineering-laptop', 'Engineering laptop', 'Workstation', 'PLC IDE, robot OLP, ROS 2 terminal, notebook', 'C S T', 59, 'Verified', { parts: ['PLC IDE', 'Robot OLP', 'ROS 2 terminal', 'Notebook'], areaId: 'area-workstations', glossaryIds: ['offline-programming', 'ros-2', 'iec-61131-3'] }),
            eq('obj-electrical-cabinet', 'Electrical cabinet', 'Infrastructure', 'Breakers, PSUs, contactors, terminals', 'V Z I In Co D Rp T Tr', 59, 'Inferred', { parts: ['Breakers', 'PSUs', 'Contactors', 'Terminals'], areaId: 'area-cabinet-room', componentIds: ['circuit-breaker', 'power-supply-24v', 'contactor', 'main-disconnect'] }),
            eq('obj-maintenance-bay', 'Maintenance bay, LOTO station, spare parts, CMMS terminal', 'Human work area', 'Tools, PPE, work orders', 'V In T', 60, 'Inferred', { parts: ['Maintenance bay', 'LOTO station', 'Spare parts', 'CMMS terminal'], areaId: 'area-workbench', glossaryIds: ['lockout-tagout'] }),
        ],
        machineIds: ['M1', 'M6'],
        robotFamilyIds: ['family-industrial-manufacturing'],
        systemIds: [],
        componentIds: ['plc', 'robot-controller', 'servo-drive-amplifier'],
        sensorsAndActuators: inferred(['Test-cell robot and drives', 'Cabinet breakers, contactors and power supplies'], SRC.objectTable),
        dataInputs: inferred(['Work orders', 'Faulty parts from the line'], SRC.objectTable),
        dataOutputs: inferred(['Robot programs', 'PLC programs', 'Completed work orders'], SRC.objectTable),
        workflowIds: ['robot-cell-delivery', 'preventive-maintenance', 'physical-ai-policy-development'],
        roleIds: ['robot-programmer', 'automation-plc-engineer', 'simulation-digital-twin-engineer', 'field-service-engineer', 'electrical-controls-engineer'],
        sources: [SRC.digitalFactory, SRC.objectTable],
    },
    {
        id: 'zone-control-room',
        order: 4,
        name: 'Control room',
        description: verified('The control room, with HMI, SCADA, OEE dashboard and alarm list, and the MES screen showing orders, counts and quality.', SRC.digitalFactory, SRC.objectTable),
        responsibilities: inferred(['Monitor live KPIs, trends and alarms', 'Release production orders', 'Track counts and quality'], SRC.objectTable),
        areas: [],
        equipment: [
            eq('obj-hmi-scada', 'HMI, SCADA, OEE dashboard, alarm list', 'Monitoring', 'Live KPIs, trends, alarms', 'V C S Tr', 59, 'Inferred', { parts: ['HMI', 'SCADA', 'OEE dashboard', 'Alarm list'], componentIds: ['hmi-panel', 'edge-ipc-gateway'], glossaryIds: ['hmi', 'scada', 'oee'] }),
            eq('obj-mes-screen', 'Control room / MES screen', 'Control interface', 'Orders, counts, quality', 'V C', 59, 'Verified', { parts: ['Orders', 'Counts', 'Quality'], glossaryIds: ['mes'] }),
        ],
        machineIds: ['M6'],
        robotFamilyIds: [],
        systemIds: [],
        componentIds: ['hmi-panel', 'fleet-manager'],
        sensorsAndActuators: verified(['None: the control room consumes data rather than sensing or actuating'], SRC.objectTable),
        dataInputs: verified(['Production counts', 'OEE', 'Quality data', 'Alarms', 'Fleet status and KPIs'], SRC.edgeMes, SRC.fleetManager),
        dataOutputs: verified(['Orders'], SRC.objectTable),
        workflowIds: [],
        roleIds: ['manufacturing-process-engineer', 'systems-engineer'],
        sources: [SRC.digitalFactory, SRC.objectTable],
    },
];

export const ZONE_LINKS: ZoneLink[] = [
    {
        id: 'zl-line-to-control',
        fromZoneId: 'zone-production-line',
        toZoneId: 'zone-control-room',
        kind: 'information',
        carries: 'Production counts, OEE and quality data',
        via: ['Edge/IPC and MES connector', 'OPC UA/MQTT gateways', 'Historians'],
        evidence: 'Verified',
        sources: [SRC.edgeMes],
    },
    {
        id: 'zl-control-to-line',
        fromZoneId: 'zone-control-room',
        toZoneId: 'zone-production-line',
        kind: 'instruction',
        carries: 'Production orders shown on the MES screen and released to the line',
        via: ['MES', 'ISA-95', 'OPC UA Robotics (OPC 40010)'],
        evidence: 'Inferred',
        sources: [SRC.objectTable, SRC.standards],
    },
    {
        id: 'zl-control-to-logistics',
        fromZoneId: 'zone-control-room',
        toZoneId: 'zone-logistics-area',
        kind: 'instruction',
        carries: 'Transport orders turned into robot missions',
        via: ['WMS/MES', 'Fleet manager'],
        evidence: 'Verified',
        sources: [SRC.fleetManager, SRC.intralogistics],
    },
    {
        id: 'zl-logistics-to-control',
        fromZoneId: 'zone-logistics-area',
        toZoneId: 'zone-control-room',
        kind: 'information',
        carries: 'Mission status and fleet KPIs',
        via: ['Fleet manager', 'WMS/MES'],
        evidence: 'Verified',
        sources: [SRC.fleetManager],
    },
    {
        id: 'zl-logistics-to-line',
        fromZoneId: 'zone-logistics-area',
        toZoneId: 'zone-production-line',
        kind: 'material',
        carries: 'Materials delivered at line side',
        via: ['AMRs'],
        evidence: 'Verified',
        sources: [SRC.intralogistics],
    },
    {
        id: 'zl-engineering-to-line',
        fromZoneId: 'zone-engineering-bay',
        toZoneId: 'zone-production-line',
        kind: 'instruction',
        carries: 'Robot programs and PLC programs prepared on engineering workstations',
        via: ['PLC IDE', 'Robot OLP', 'Industrial Ethernet (EtherCAT, PROFINET, EtherNet/IP)'],
        evidence: 'Inferred',
        sources: [SRC.objectTable, SRC.communication],
    },
    {
        id: 'zl-line-to-engineering',
        fromZoneId: 'zone-production-line',
        toZoneId: 'zone-engineering-bay',
        kind: 'maintenance',
        carries: 'Work orders and parts for maintenance and repair under lockout',
        via: ['CMMS terminal', 'LOTO station'],
        evidence: 'Inferred',
        sources: [SRC.objectTable],
    },
];
