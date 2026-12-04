/**
 * Task 2 Industry Map: the two linked lifecycles from research §6.0.
 * "Robotics has two linked lifecycles. The robot product lifecycle is run by robot and component
 * makers. The application (cell) lifecycle is run by integrators and end users." [Finding]
 * OSHA names manufacturing, integrating, operating and maintaining as phases and requires the
 * risk assessment to be repeated at each [Fact].
 *
 * Robot stage names, operations, roles and outputs follow the §6.0.1 table (11 stages). The cell
 * lifecycle follows the §1 sequence (14 stages) with the §6.1 and §6.0.2 tables; see below. Mapping role names to Feature 1 role IDs, and stages to machines,
 * components and Feature 2 lifecycle records, is Inferred.
 */

import type { MachineId } from '../../knowledge/schemas/types';
import type { Evidenced, LifecycleKind, LifecycleLink, LifecycleStage, StageDelivery } from '../schemas/explorer';
import { SRC, research, unverifiedList, verified } from './explorerSources';

const ROBOT_ARM_PARTS = ['servo-motor', 'harmonic-drive', 'cycloidal-rv-reducer', 'absolute-encoder', 'holding-brake', 'servo-drive-amplifier', 'robot-controller'];

function stage(
    lifecycle: LifecycleKind,
    order: number,
    id: string,
    name: string,
    activities: string[],
    roleNames: string[],
    roleIds: string[],
    keyOutputs: string[],
    validationRequirements: Evidenced<string[]>,
    relatedMachineIds: MachineId[],
    relatedComponentIds: string[],
    featureTwoStageIds: string[],
    page: number
): LifecycleStage {
    const source = lifecycle === 'robot-product' ? research('§6.0.1', page) : research('§6.0.2', page);
    return { id, lifecycle, order, name, activities, roleNames, roleIds, keyOutputs, validationRequirements, relatedMachineIds, relatedComponentIds, featureTwoStageIds, sources: [source] };
}

const R = (o: number, id: string, name: string, act: string[], roles: string[], ids: string[], out: string[], val: Evidenced<string[]>, m: MachineId[], c: string[], f2: string[], p: number) =>
    stage('robot-product', o, id, name, act, roles, ids, out, val, m, c, f2, p);

export const ROBOT_PRODUCT_LIFECYCLE: LifecycleStage[] = [
    R(1, 'rl-research', 'Research', ['Market and technology scans', 'New kinematics, actuators and learning methods'], ['Research scientist', 'Product manager'], ['robotics-research-scientist'], ['Concept papers', 'Patents'], unverifiedList(), [], [], ['research'], 53),
    R(2, 'rl-requirements', 'Requirements', ['Payload, reach, speed, accuracy', 'IP rating', 'Safety functions', 'Cost target'], ['Product manager', 'Systems engineer'], ['systems-engineer'], ['Product requirements', 'Safety concept'], unverifiedList(), ['M1', 'M2'], [], ['requirements'], 53),
    R(3, 'rl-design', 'Design', ['Kinematics, link and gear design', 'Motor sizing', 'Drive electronics', 'Controller software', 'Safety architecture'], ['Mechanical, electrical, electronics, firmware and controls engineers'], ['mechanical-design-engineer', 'electrical-controls-engineer', 'embedded-firmware-engineer', 'robot-controls-engineer'], ['CAD', 'Schematics', 'Firmware', 'FMEA'], unverifiedList(), ['M1', 'M2'], ROBOT_ARM_PARTS, ['design'], 53),
    R(4, 'rl-modelling-simulation', 'Modelling and simulation', ['Dynamics', 'FEA of links', 'Thermal of motors', 'Control-loop simulation', 'Reach/cycle studies'], ['Simulation, structural, thermal and controls engineers'], ['simulation-digital-twin-engineer', 'robot-controls-engineer'], ['Simulation reports'], unverifiedList(), ['M1', 'M2'], ['servo-motor', 'harmonic-drive'], ['modelling-and-simulation'], 53),
    R(5, 'rl-prototyping', 'Prototyping', ['Build axis and arm prototypes', 'Bring-up', 'First tuning'], ['Test and controls engineers', 'Technicians'], ['robot-controls-engineer', 'robotics-automation-technician'], ['Prototype test data'], unverifiedList(), ['M1', 'M2'], ROBOT_ARM_PARTS, ['prototyping'], 53),
    R(6, 'rl-verification-type-testing', 'Verification and type testing', ['ISO 9283 accuracy and repeatability', 'Safety-function tests', 'EMC', 'Environmental', 'Endurance'], ['Test, V&V and functional safety engineers'], ['robot-safety-engineer'], ['Test reports', 'Safety certificates'], verified(['ISO 9283 pose accuracy and repeatability', 'Safety-function tests', 'EMC, environmental and endurance tests'], research('§6.0.1', 53), research('§2.6.12', 17)), ['M1', 'M2'], ROBOT_ARM_PARTS, ['verification-and-testing'], 53),
    R(7, 'rl-industrialisation', 'Industrialisation', ['Production line', 'Test stations', 'Supplier qualification'], ['Manufacturing', 'Quality', 'Procurement'], ['manufacturing-process-engineer'], ['Line', 'Control plans'], unverifiedList(), [], [], ['industrialisation'], 53),
    R(8, 'rl-manufacturing', 'Manufacturing', ['Casting/machining', 'Gear and motor production', 'Assembly', 'Greasing', 'Mastering', 'Run-in'], ['Production', 'Quality'], ['manufacturing-process-engineer'], ['Finished robots (§2.6.11)'], verified(['Mastering and kinematic calibration', 'Run-in / burn-in test', 'Safety-function and stopping tests'], research('§2.6.11', 16)), ['M1', 'M2', 'M3'], ROBOT_ARM_PARTS, ['manufacturing'], 53),
    R(9, 'rl-launch-sales', 'Launch and sales', ['Documentation', 'Training', 'Application support'], ['Technical writer', 'Application sales'], [], ['Manuals', 'Offers'], unverifiedList(), [], [], [], 54),
    R(10, 'rl-service', 'Service', ['Spares', 'Field repair', 'Condition-based maintenance', 'Software updates'], ['Field service', 'Support'], ['field-service-engineer'], ['Service records'], unverifiedList(), ['M1', 'M2'], ROBOT_ARM_PARTS, ['maintenance'], 54),
    R(11, 'rl-end-of-life', 'End of life', ['Take-back', 'Remanufacture (60–80% of a returned robot reusable at one vendor)', 'Refurbished resale with inspection and 16 h test', 'Certified recycling of the rest'], ['Remanufacturing technician'], ['robotics-automation-technician'], ['Second-life robots', 'Recycled material'], verified(['Detailed inspection plus minimum 16-hour functional test (one vendor)'], research('§2.6.12', 17, 'fact', 'ABB circular economy')), ['M1'], [], ['decommissioning'], 54),
];

/*
 * The robot cell lifecycle follows the 14-stage sequence of research §1 (p. 5), verbatim:
 * "Business case → requirements → concept and layout → robot and tooling selection → mechanical
 * and electrical design → controls and robot programming → simulation and virtual commissioning →
 * risk assessment and safety design → build and factory acceptance test (FAT) → installation and
 * site acceptance test (SAT) → ramp-up → operation, monitoring and maintenance → continuous
 * improvement → redeployment or decommissioning."
 * Who, inputs, tools, decisions, outputs, validation, common mistakes and failure points come from
 * the §6.1 robot cell delivery table (pp. 56-57) where it has the stage. Detailed operations come
 * from the §6.0.2 table rows the stage covers; matching those rows to the §1 stages is Inferred.
 */
const CELL_SEQUENCE = research('§1', 5);
const d = (tableStage: string, page: number, who: string[], inputs: string[], tools: string[], decisions: string[], outputs: string[], validation: string[], mistakes: string[], failurePoints: string[]): StageDelivery => ({
    tableStage,
    who,
    inputs,
    tools,
    decisions,
    outputs,
    validation,
    mistakes,
    failurePoints,
    page,
});

interface CellStageInput {
    order: number;
    id: string;
    name: string;
    activities: string[];
    roleNames: string[];
    roleIds: string[];
    keyOutputs: string[];
    validation: Evidenced<string[]>;
    machines: MachineId[];
    components: string[];
    featureTwo: string[];
    tableRows: string[];
    tablePage: number;
    delivery?: StageDelivery;
    factoryNodeIds: string[];
}

function C(x: CellStageInput): LifecycleStage {
    const sources = [CELL_SEQUENCE, research('§6.0.2', x.tablePage), ...(x.delivery ? [research('§6.1', x.delivery.page)] : [])];
    return {
        id: x.id,
        lifecycle: 'robot-cell',
        order: x.order,
        name: x.name,
        activities: x.activities,
        roleNames: x.roleNames,
        roleIds: x.roleIds,
        keyOutputs: x.keyOutputs,
        validationRequirements: x.validation,
        relatedMachineIds: x.machines,
        relatedComponentIds: x.components,
        featureTwoStageIds: x.featureTwo,
        sources,
        delivery: x.delivery,
        tableRows: x.tableRows,
        factoryNodeIds: x.factoryNodeIds,
    };
}

export const ROBOT_CELL_LIFECYCLE: LifecycleStage[] = [
    C({
        order: 1,
        id: 'cl-business-case',
        name: 'Business case',
        activities: ['Define part, takt time, volumes', 'Reach and cycle study in OLP', 'ROI'],
        roleNames: ['Application sales', 'Simulation engineer'],
        roleIds: ['simulation-digital-twin-engineer'],
        keyOutputs: ['Concept layout', 'Feasibility report'],
        validation: unverifiedList(),
        machines: [],
        components: [],
        featureTwo: [],
        tableRows: ['Need and feasibility'],
        tablePage: 54,
        factoryNodeIds: ['fac-scr-production', 'fac-scr-mes'],
    }),
    C({
        order: 2,
        id: 'cl-requirements',
        name: 'Requirements',
        activities: ['User requirement spec', 'Interfaces to line and MES', 'Safety requirements'],
        roleNames: ['Systems engineer', 'Sales engineer', 'Customer'],
        roleIds: ['systems-engineer'],
        keyOutputs: ['Specification (URS, functional spec)'],
        validation: verified(['Customer sign-off'], research('§6.1', 56)),
        machines: [],
        components: [],
        featureTwo: ['requirements'],
        tableRows: ['Requirements and specification'],
        tablePage: 54,
        delivery: d('Requirements', 56, ['Systems / sales engineer'], ['Part drawings', 'Rate', 'Quality targets', 'Floor space', 'Budget'], ['Spreadsheets', 'Requirement tools'], ['Scope', 'Cycle time', 'Automation level'], ['Specification'], ['Customer sign-off'], ['Vague cycle time', 'Missing part variants'], ['Scope creep later']),
        factoryNodeIds: ['fac-scr-mes'],
    }),
    C({
        order: 3,
        id: 'cl-concept-layout',
        name: 'Concept and layout',
        activities: ['Decide robot count, layout and part flow', 'Reach and cycle-time studies (CAD, OLP)'],
        roleNames: ['Application engineer'],
        roleIds: ['integration-engineer'],
        keyOutputs: ['Layout', 'Concept cycle time'],
        validation: verified(['Reach and cycle-time simulation'], research('§6.1', 56)),
        machines: ['M1', 'M6'],
        components: [],
        featureTwo: ['design'],
        tableRows: ['Need and feasibility (concept layout)'],
        tablePage: 54,
        delivery: d('Concept and layout', 56, ['Application engineer'], ['Specification', 'Layouts'], ['CAD', 'Reach studies', 'OLP'], ['Robot count', 'Layout', 'Part flow'], ['Layout', 'Concept cycle time'], ['Reach and cycle-time simulation'], ['Ignoring maintenance access'], ['Robot cannot reach all points']),
        factoryNodeIds: ['fac-scr-cad', 'fac-robot-cell'],
    }),
    C({
        order: 4,
        id: 'cl-robot-tooling-selection',
        name: 'Robot and tooling selection',
        activities: ['Robot and EOAT selection', 'Payload and inertia check'],
        roleNames: ['Application engineer', 'Mechanical engineer'],
        roleIds: ['integration-engineer', 'mechanical-design-engineer'],
        keyOutputs: ['Selected robot + EOAT concept'],
        validation: verified(['Payload and inertia check'], research('§6.1', 57)),
        machines: ['M1', 'M2', 'M11', 'M12'],
        components: ['vacuum-gripper', 'parallel-gripper', 'robot-controller'],
        featureTwo: ['design'],
        tableRows: ['Detailed design (robot and EOAT selection)'],
        tablePage: 55,
        delivery: d('Robot and tooling selection', 57, ['Application / mechanical engineer'], ['Payload', 'Reach', 'Accuracy'], ['Vendor data', 'Calculators'], ['Model', 'Gripper type'], ['Selected robot + EOAT concept'], ['Payload and inertia check'], ['Forgetting gripper mass in payload'], ['Overloaded wrist', 'Thermal faults']),
        factoryNodeIds: ['arm:M1', 'cobot:M2'],
    }),
    C({
        order: 5,
        id: 'cl-mech-elec-design',
        name: 'Mechanical and electrical design',
        activities: ['Fixtures', 'Guarding', 'Electrical design', 'I/O list', 'Network design', 'Safety circuit'],
        roleNames: ['Mechanical, electrical and integration engineers'],
        roleIds: ['mechanical-design-engineer', 'electrical-controls-engineer', 'integration-engineer'],
        keyOutputs: ['Drawings', 'BOM', 'Schematics', 'I/O list'],
        validation: verified(['Design review', 'Calculations'], research('§6.1', 57)),
        machines: ['M1', 'M6', 'M7', 'M8'],
        components: ['plc', 'remote-io', 'safety-plc', 'circuit-breaker', 'power-supply-24v'],
        featureTwo: ['design'],
        tableRows: ['Detailed design'],
        tablePage: 55,
        delivery: d('Mechanical and electrical design', 57, ['Mechanical + electrical engineers'], ['Concept'], ['CAD', 'EPLAN'], ['Fixtures', 'Guarding', 'Panel', 'I/O list'], ['Drawings', 'BOM', 'Schematics'], ['Design review', 'Calculations'], ['Undersized supply', 'Missing spare I/O'], ['Late redesign']),
        factoryNodeIds: ['fac-electrical-cabinet', 'fac-cell-fence', 'fac-scr-cad'],
    }),
    C({
        order: 6,
        id: 'cl-controls-programming',
        name: 'Controls and robot programming',
        activities: ['Robot programs', 'PLC sequence and state model', 'HMI', 'Vision jobs'],
        roleNames: ['Robot programmer', 'PLC engineer', 'Vision engineer'],
        roleIds: ['robot-programmer', 'automation-plc-engineer', 'perception-vision-engineer'],
        keyOutputs: ['Programs', 'HMI'],
        validation: verified(['Simulation', 'Code review'], research('§6.1', 57)),
        machines: ['M1', 'M6', 'M9'],
        components: ['robot-controller', 'plc', 'hmi-panel', '2d-camera'],
        featureTwo: [],
        tableRows: ['Software'],
        tablePage: 55,
        delivery: d('Programming', 57, ['Robot programmer + PLC engineer'], ['I/O list', 'Sequence description'], ['Pendant / OLP', 'PLC IDE', 'HMI tool'], ['State machine', 'Handshake', 'Recipes'], ['Programs'], ['Simulation', 'Code review'], ['No fault-recovery paths'], ['Deadlocks', 'Unrecoverable stops']),
        factoryNodeIds: ['fac-scr-robot-prog', 'fac-scr-plc-prog', 'fac-robot-cell'],
    }),
    C({
        order: 7,
        id: 'cl-simulation-vc',
        name: 'Simulation and virtual commissioning',
        activities: ['Run PLC and robot code against a simulated cell', 'Test sequences and faults before build'],
        roleNames: ['Simulation engineer', 'PLC engineer'],
        roleIds: ['simulation-digital-twin-engineer', 'automation-plc-engineer'],
        keyOutputs: ['Bug list', 'Validated logic', 'VC report'],
        validation: verified(['Virtual commissioning per VDI/VDE 3693-1', 'Twin runs full sequences'], research('§6.0.2', 55, 'fact', 'VDI/VDE 3693-1'), research('§6.1', 57)),
        machines: ['M1', 'M6'],
        components: ['plc', 'robot-controller'],
        featureTwo: ['modelling-and-simulation'],
        tableRows: ['Virtual commissioning'],
        tablePage: 55,
        delivery: d('Virtual commissioning', 57, ['Simulation engineer'], ['CAD', 'Programs'], ['Twin tools', 'OPC UA'], ['Twin fidelity needed'], ['Bug list', 'Validated logic'], ['Twin runs full sequences'], ['Twin too simple to catch timing bugs'], ['False confidence']),
        factoryNodeIds: ['fac-scr-sim', 'fac-robot-cell'],
    }),
    C({
        order: 8,
        id: 'cl-risk-safety-design',
        name: 'Risk assessment and safety design',
        activities: ['Hazard identification and risk estimation per ISO 12100', 'Choose safeguards', 'PLr per function', 'The §6.0.2 table also starts a first-pass risk assessment right after the requirements; it is repeated at each phase'],
        roleNames: ['Functional safety engineer'],
        roleIds: ['robot-safety-engineer'],
        keyOutputs: ['Risk assessment', 'Safety design'],
        validation: verified(['Risk assessment per ISO 12100 with a required performance level (PLr) per safety function', 'PL verification', 'Functional tests'], research('§6.0.2', 54), research('§6.1', 57)),
        machines: ['M7', 'M8'],
        components: ['safety-laser-scanner', 'light-curtain', 'safety-interlock', 'emergency-stop'],
        featureTwo: ['design'],
        tableRows: ['Risk assessment (first pass)'],
        tablePage: 54,
        delivery: d('Risk assessment and safety design', 57, ['Safety engineer'], ['Layout', 'Tasks', 'Hazards'], ['ISO 12100 method', 'PL tools'], ['Safeguards', 'Required PL'], ['Risk assessment', 'Safety design'], ['PL verification', 'Functional tests'], ['Ignoring maintenance and setup tasks'], ['Unsafe access during intervention']),
        factoryNodeIds: ['fac-light-curtain', 'fac-interlocked-door', 'scanner:M7'],
    }),
    C({
        order: 9,
        id: 'cl-build-fat',
        name: 'Build and factory acceptance test (FAT)',
        activities: ['Fabricate guarding and fixtures', 'Build cabinet', 'Assemble cell', 'Factory acceptance test at integrator: cycle time, quality, safety functions'],
        roleNames: ['Technicians', 'Millwrights', 'Test engineer', 'Customer'],
        roleIds: ['robotics-automation-technician', 'integration-engineer'],
        keyOutputs: ['Assembled cell', 'FAT report', 'Punch list'],
        validation: verified(['Cycle time', 'Quality', 'Safety functions', 'Run-at-rate test'], research('§6.0.2', 55), research('§6.1', 57)),
        machines: ['M1', 'M6', 'M7', 'M8'],
        components: [],
        featureTwo: ['integration', 'verification-and-testing'],
        tableRows: ['Build', 'FAT'],
        tablePage: 55,
        delivery: d('FAT', 57, ['Integrator team + customer'], ['Built cell'], ['Checklists', 'Test parts'], ['Pass/fail criteria'], ['FAT report', 'Punch list'], ['Run-at-rate test'], ['Testing with ideal parts only'], ['Site failures with real parts']),
        factoryNodeIds: ['fac-robot-cell', 'fac-test-cell'],
    }),
    C({
        order: 10,
        id: 'cl-installation-sat',
        name: 'Installation and site acceptance test (SAT)',
        activities: ['Ship, rig, anchor', 'Cable', 'Network', 'I/O checkout', 'Mastering and TCP check', 'Tuning', 'Safety validation (scanner fields, light curtain distances, stopping tests)', 'Operator training'],
        roleNames: ['Millwrights', 'Electricians', 'Commissioning engineer', 'Safety engineer'],
        roleIds: ['robotics-automation-technician', 'commissioning-engineer', 'robot-safety-engineer'],
        keyOutputs: ['Installed cell', 'SAT report', 'Safety validation report'],
        validation: verified(['I/O checkout', 'Mastering and TCP check', 'Scanner fields, light-curtain distances and stopping tests', 'Production run'], research('§6.0.2', 55), research('§6.1', 57)),
        machines: ['M1', 'M6', 'M7', 'M8'],
        components: ['safety-laser-scanner', 'light-curtain', 'absolute-encoder', 'robot-controller'],
        featureTwo: ['integration', 'commissioning'],
        tableRows: ['Installation', 'Commissioning and SAT'],
        tablePage: 55,
        delivery: d('Installation and SAT', 57, ['Commissioning engineer'], ['Shipped cell'], ['Tools', 'Meters', 'Laptops'], ['Order of checkout'], ['SAT report'], ['I/O checkout', 'Safety validation', 'Production run'], ['Skipping I/O checkout'], ['Wiring faults found under production']),
        factoryNodeIds: ['fac-scr-plc', 'fac-light-curtain', 'scanner:M7', 'fac-scr-network'],
    }),
    C({
        order: 11,
        id: 'cl-ramp-up',
        name: 'Ramp-up',
        activities: ['Run the cell towards target rate', 'Train operators', 'Set improvement priorities from KPIs'],
        roleNames: ['Plant', 'Integrator'],
        roleIds: ['integration-engineer'],
        keyOutputs: ['Stable production'],
        validation: verified(['KPIs vs targets'], research('§6.1', 57)),
        machines: ['M1', 'M6', 'M14'],
        components: ['hmi-panel'],
        featureTwo: ['operation'],
        tableRows: ['Commissioning and SAT (operator training)', 'Production'],
        tablePage: 56,
        delivery: d('Ramp-up and operation', 57, ['Plant + integrator'], ['Running cell'], ['OEE dashboard', 'CMMS'], ['Improvement priorities'], ['Stable production'], ['KPIs vs targets'], ['No operator training'], ['Frequent stops', 'Misuse']),
        factoryNodeIds: ['fac-scr-production', 'fac-scr-scada'],
    }),
    C({
        order: 12,
        id: 'cl-operation-maintenance',
        name: 'Operation, monitoring and maintenance',
        activities: ['Operate', 'Handle alarms', 'Change recipes', 'Monitor OEE', 'Daily checks', 'Periodic PM (batteries, grease)', 'Corrective repair', 'Calibration'],
        roleNames: ['Operators', 'Supervisors', 'Technicians', 'Maintenance engineer'],
        roleIds: ['robotics-automation-technician', 'field-service-engineer'],
        keyOutputs: ['Output', 'OEE data', 'Work orders'],
        validation: unverifiedList(),
        machines: ['M1', 'M4', 'M6', 'M14'],
        components: ['hmi-panel', 'absolute-encoder', 'harmonic-drive', 'battery-and-bms'],
        featureTwo: ['operation', 'monitoring', 'maintenance'],
        tableRows: ['Production', 'Maintenance'],
        tablePage: 56,
        factoryNodeIds: ['fac-scr-alarms', 'fac-scr-scada', 'fac-cmms-terminal', 'fac-scr-diag'],
    }),
    C({
        order: 13,
        id: 'cl-continuous-improvement',
        name: 'Continuous improvement',
        activities: ['Cycle-time reduction', 'New parts', 'Software updates', 'Re-risk-assessment after change'],
        roleNames: ['Manufacturing, integration and safety engineers'],
        roleIds: ['manufacturing-process-engineer', 'integration-engineer', 'robot-safety-engineer'],
        keyOutputs: ['Change records'],
        validation: verified(['Re-risk-assessment after change'], research('§6.0.2', 56)),
        machines: ['M1', 'M6'],
        components: [],
        featureTwo: ['optimisation'],
        tableRows: ['Improvement and upgrade'],
        tablePage: 56,
        factoryNodeIds: ['fac-scr-production', 'fac-robot-cell'],
    }),
    C({
        order: 14,
        id: 'cl-redeployment-decommissioning',
        name: 'Redeployment or decommissioning',
        activities: ['Move robot to new task', 'Or LOTO, remove, return for remanufacture or recycling'],
        roleNames: ['Millwrights', 'Service'],
        roleIds: ['robotics-automation-technician', 'field-service-engineer'],
        keyOutputs: ['Decommission record'],
        validation: unverifiedList(),
        machines: ['M1'],
        components: [],
        featureTwo: ['decommissioning'],
        tableRows: ['Redeployment or decommissioning'],
        tablePage: 56,
        factoryNodeIds: ['fac-loto-station', 'arm:M1'],
    }),
];

export const LIFECYCLE_LINKS: LifecycleLink[] = [
    { id: 'll-sales-feasibility', robotStageId: 'rl-launch-sales', cellStageId: 'cl-business-case', relationship: 'Application sales support links the robot maker to the integrator at the start of a cell project.', evidence: 'Inferred', sources: [SRC.robotLifecycle, SRC.cellLifecycle] },
    { id: 'll-manufacturing-design', robotStageId: 'rl-manufacturing', cellStageId: 'cl-robot-tooling-selection', relationship: 'Finished robots from manufacturing are selected during robot and tooling selection.', evidence: 'Inferred', sources: [SRC.robotLifecycle, SRC.cellLifecycle] },
    { id: 'll-service-maintenance', robotStageId: 'rl-service', cellStageId: 'cl-operation-maintenance', relationship: 'OEM spares and field repair support the cell maintenance stage.', evidence: 'Inferred', sources: [SRC.robotLifecycle, SRC.cellLifecycle] },
    { id: 'll-service-upgrade', robotStageId: 'rl-service', cellStageId: 'cl-continuous-improvement', relationship: 'Both stages list software updates: OEM updates are applied during continuous improvement of the cell.', evidence: 'Inferred', sources: [SRC.robotLifecycle, SRC.cellLifecycle] },
    { id: 'll-decommission-eol', robotStageId: 'rl-end-of-life', cellStageId: 'cl-redeployment-decommissioning', relationship: 'A decommissioned cell returns its robot for remanufacture or recycling, entering the robot end-of-life stage.', evidence: 'Verified', sources: [SRC.cellLifecycle, SRC.robotLifecycle] },
];

/** OSHA phases with a repeated risk assessment (§6.0 [Fact]), applied to every cell stage. */
export const LIFECYCLE_SAFETY_NOTE: Evidenced<string> = verified(
    'The risk assessment is repeated at each phase: manufacturing, integrating, operating and maintaining (OSHA OTM IV-4).',
    SRC.lifecycleIntro
);
