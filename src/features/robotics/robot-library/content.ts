/**
 * Robotics Model Library: helpers for writing robot records once.
 *
 * Research citations, component and assembly-step constructors, plausible wrong connections for
 * assembly practice, and repair-scenario templates. Templates only fill in names: the fault
 * physics they describe (an encoder that loses position, a brake that drags) is general
 * engineering knowledge and is labelled Generic on screen.
 */

import type { AssemblyConnection, AssemblyStep, ComponentCategory, ComponentDef, ConnectionKind, Evidence, RepairScenario, SourcedText, SpecRow } from './types';

/* ---------------- Research references ---------------- */

export const RS = (section: string, page: number) => `Sector Research §${section}, p. ${page}`;

export const SRC = {
    domains: RS('2.1', 7),
    classes: RS('2.6.1', 11),
    structure: RS('2.6.2', 12),
    actuation: RS('2.6.3', 13),
    mobility: RS('2.6.4', 14),
    control: RS('2.6.5', 14),
    sensing: RS('2.6.6', 14),
    eoat: RS('2.6.7', 15),
    applications: RS('2.6.8', 15),
    materials: RS('2.6.10', 16),
    applicationTable: RS('1', 5),
    machines: RS('3.5', 25),
};

export const verified = (text: string, ...sources: string[]): SourcedText => ({ text, evidence: 'Verified', sources });
export const inferred = (text: string, ...sources: string[]): SourcedText => ({ text, evidence: 'Inferred', sources });
export const generic = (text: string): SourcedText => ({ text, evidence: 'Generic', sources: [] });

/* ---------------- Components ---------------- */

export function comp(
    id: string,
    name: string,
    category: ComponentCategory,
    parentId: string | null,
    role: string,
    o: { partRef?: string; material?: string; evidence?: Evidence; specs?: SpecRow[]; maintenance?: string; fixture?: boolean } = {},
): ComponentDef {
    return {
        id,
        name,
        category,
        parentId,
        role,
        partRef: o.partRef,
        material: o.material ?? (category === 'assembly' ? 'Assembly of the parts below.' : 'Typical engineering material for this kind of part.'),
        materialEvidence: o.evidence ?? 'Generic',
        specs: o.specs,
        maintenance: o.maintenance,
        fixture: o.fixture,
    };
}

export const assembly = (id: string, name: string, parentId: string | null, role: string) => comp(id, name, 'assembly', parentId, role);

export const practice = (label: string, value: string): SpecRow => ({ label, value, kind: 'practice-simulation' });
export const typical = (label: string, value: string): SpecRow => ({ label, value, kind: 'typical-range' });

/** The usual materials, with the research reference where the research states them. */
export const MAT = {
    castLink: { material: 'Cast iron or cast aluminium for heavy arm links, with painted finish.', evidence: 'Inferred' as Evidence },
    machinedLink: { material: 'Machined aluminium links with plastic or painted covers.', evidence: 'Inferred' as Evidence },
    gear: { material: 'Hardened alloy steel gears; strain-wave flexspline in high-fatigue steel.', evidence: 'Inferred' as Evidence },
    motor: { material: 'Aluminium housing, laminated electrical-steel stator, copper windings, rare-earth rotor magnets.', evidence: 'Generic' as Evidence },
    encoder: { material: 'Optical or magnetic code disc and read head on a printed circuit board in a sealed cap.', evidence: 'Generic' as Evidence },
    brake: { material: 'Spring-applied, electrically released friction disc between steel plates.', evidence: 'Generic' as Evidence },
    cable: { material: 'Shielded, flex-rated copper conductors in a PUR or PVC jacket, held by clamps and a protective conduit.', evidence: 'Generic' as Evidence },
    electronics: { material: 'Printed circuit boards and power semiconductors in a sheet-steel or aluminium enclosure.', evidence: 'Generic' as Evidence },
    fingers: { material: 'Aluminium jaws with urethane pads.', evidence: 'Inferred' as Evidence },
    cups: { material: 'NBR, silicone or polyurethane suction cups chosen by temperature and surface.', evidence: 'Inferred' as Evidence },
    profile: { material: 'Extruded aluminium profile with hardened steel guide rails.', evidence: 'Generic' as Evidence },
    chassis: { material: 'Welded steel or aluminium chassis with plastic or sheet-metal covers.', evidence: 'Generic' as Evidence },
    battery: { material: 'Lithium-ion cells (often LiFePO4 in industrial vehicles) with a battery management system.', evidence: 'Generic' as Evidence },
    tyre: { material: 'Polyurethane tread on an aluminium or steel hub.', evidence: 'Generic' as Evidence },
    carbon: { material: 'Carbon-fibre tubes bonded to aluminium or steel end fittings.', evidence: 'Inferred' as Evidence },
};

/** comp() with one of the MAT presets. */
export function compM(id: string, name: string, category: ComponentCategory, parentId: string | null, role: string, m: { material: string; evidence: Evidence }, o: { partRef?: string; specs?: SpecRow[]; maintenance?: string; fixture?: boolean } = {}) {
    return comp(id, name, category, parentId, role, { ...o, material: m.material, evidence: m.evidence });
}

/* ---------------- Assembly steps ---------------- */

let cn = 0;
const conn = (kind: ConnectionKind, label: string): AssemblyConnection => {
    cn += 1;
    return { id: `c${cn}-${kind}`, kind, label };
};

/** Wrong connections that look plausible for each kind of component. */
const WRONG: Record<string, [ConnectionKind, string][]> = {
    actuator: [
        ['electrical', 'Plug the motor power cable into the encoder (feedback) port'],
        ['mechanical', 'Fasten the motor with the shaft key left out of the coupling'],
    ],
    sensor: [
        ['electrical', 'Connect the sensor to the motor power terminals'],
        ['data', 'Leave the sensor cable shield unconnected at both ends'],
    ],
    transmission: [
        ['mechanical', 'Mount the reducer dry, without the specified lubricant'],
        ['mechanical', 'Tighten the output bolts in sequence round the circle without the specified torque'],
    ],
    structure: [
        ['mechanical', 'Fasten with two bolts only and torque later'],
        ['electrical', 'Run the motor cables outside the cable guide'],
    ],
    controller: [
        ['electrical', 'Connect the drive outputs before the protective earth'],
        ['data', 'Connect the teach pendant to the motor power connector'],
    ],
    'end-effector': [
        ['pneumatic', 'Connect the vacuum line to the exhaust port'],
        ['mechanical', 'Mount the tool without the locating dowel pin'],
    ],
    cabling: [
        ['electrical', 'Route the cables across the joint without a bend radius loop'],
        ['electrical', 'Join the power and signal cables in one unshielded bundle'],
    ],
    mobility: [
        ['mechanical', 'Mount the wheel without tightening the hub to the gearbox shaft'],
        ['electrical', 'Swap the left and right motor phase leads'],
    ],
    power: [
        ['electrical', 'Connect the battery before the main fuse is fitted'],
        ['electrical', 'Reverse the battery polarity at the DC bus'],
    ],
    safety: [
        ['electrical', 'Wire the safety device to a standard (non-safety) input'],
        ['electrical', 'Bridge one of the two safety channels'],
    ],
};

export interface StepInput {
    component: string;
    on: string | null;
    point: string;
    orient: [string, ...string[]];
    connect: [ConnectionKind, string][];
    explain: string;
    hint: string;
    with?: string[];
    wrong?: [ConnectionKind, string][];
}

/** Builds an assembly step; wrong connections come from the component category unless given. */
export function step(s: StepInput, category: ComponentCategory): AssemblyStep {
    const wrong = (s.wrong ?? WRONG[category] ?? WRONG.structure).map(([k, l]) => conn(k, l));
    return {
        componentId: s.component,
        alsoInstalls: s.with,
        mountOn: s.on,
        mountPoint: s.point,
        orientation: { correct: s.orient[0], options: [...s.orient] },
        connections: s.connect.map(([k, l]) => conn(k, l)),
        wrongConnections: wrong,
        explanation: s.explain,
        hint: s.hint,
    };
}

/** Builds every step of a robot from its component list (category per step). */
export function steps(components: ComponentDef[], inputs: StepInput[]): AssemblyStep[] {
    const cat = new Map(components.map((c) => [c.id, c.category]));
    return inputs.map((s) => step(s, cat.get(s.component) ?? 'structure'));
}

/* ---------------- Repair scenario templates ---------------- */

interface Names {
    id: string;
    joint: string;
    /** Component ids. */
    faulty: string;
    removeOrder?: string[];
    testJointId?: string;
}

const SAFE_LOCKOUT = 'Switch off and lock out the main supply, wait for the DC bus to discharge, and support any axis that can fall under gravity before removing parts.';

export function encoderFault(n: Names & { motor: string }): RepairScenario {
    return {
        id: n.id,
        title: `${n.joint}: position lost after a power cycle`,
        difficulty: 'Guided',
        faultyComponentId: n.faulty,
        symptoms: [`Controller reports an encoder communication or position error on ${n.joint}.`, 'The axis refuses to move; other axes are normal.', 'The error returns after a reset.'],
        inspections: [
            { id: 'i1', label: `Read the alarm history for ${n.joint}`, finding: 'Repeated encoder communication errors, starting after a cable flex test.', relevant: true },
            { id: 'i2', label: 'Check the encoder feedback connector', finding: 'Connector seated, but the signal is intermittent when the cable is moved.', relevant: true },
            { id: 'i3', label: 'Measure the motor phase resistance', finding: 'All three phases balanced: the motor windings are healthy.', relevant: false },
            { id: 'i4', label: 'Check the reducer for backlash', finding: 'No measurable backlash at the joint output.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: 'Failed encoder (read head or electronics) on the motor', correct: true, feedback: 'Correct: the fault follows the encoder signal, and the motor and gearing test healthy.' },
            { id: 'c2', text: 'Worn reducer', correct: false, feedback: 'A worn reducer gives backlash and vibration, not a feedback error. The backlash check was clean.' },
            { id: 'c3', text: 'Shorted motor winding', correct: false, feedback: 'The phase resistances are balanced, so the windings are not shorted.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Encoder of the same type and resolution, matched to this motor', compatible: true, reason: 'Same interface, resolution and mounting: the drive reads it without a parameter change after re-mastering.' },
            { id: 'r2', label: 'Incremental encoder with a different resolution', compatible: false, reason: 'An incremental encoder loses position at power-off and the resolution does not match the drive parameters.' },
            { id: 'r3', label: 'Encoder from a different motor frame size', compatible: false, reason: 'The mounting and shaft interface do not fit this motor.' },
        ],
        reconnect: ['Fit the encoder and torque its screws', 'Reconnect the feedback connector and check the shield clamp', 'Re-master (calibrate the zero position) of the joint', 'Clear the alarm and check the position reading against the mark'],
        testJointId: n.testJointId,
        testDescription: `Jog ${n.joint} slowly through its range and back to the calibration mark: the reading must match the mark and no alarm may return.`,
        safetyNote: SAFE_LOCKOUT,
    };
}

export function brakeFault(n: Names): RepairScenario {
    return {
        id: n.id,
        title: `${n.joint}: axis drops slightly when the motors switch off`,
        difficulty: 'Independent',
        faultyComponentId: n.faulty,
        symptoms: [`${n.joint} sags a few millimetres at the tool when power is removed.`, 'A brake check routine reports low holding torque.', 'No alarm during motion.'],
        inspections: [
            { id: 'i1', label: 'Run the brake test routine', finding: 'Holding torque below the test threshold on this axis only.', relevant: true },
            { id: 'i2', label: 'Measure the brake release voltage', finding: 'Brake supply correct (24 V nominal) and switching cleanly.', relevant: false },
            { id: 'i3', label: 'Inspect the brake section for contamination', finding: 'Traces of grease on the friction surface.', relevant: true },
            { id: 'i4', label: 'Check the encoder reading', finding: 'Encoder healthy and consistent.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: 'Worn or contaminated holding brake', correct: true, feedback: 'Correct: the supply is fine and the friction surface is contaminated, so the brake cannot hold full torque.' },
            { id: 'c2', text: 'Brake supply fault', correct: false, feedback: 'The release voltage measured correct and switches cleanly.' },
            { id: 'c3', text: 'Encoder drift', correct: false, feedback: 'Drift would show while powered; the encoder reads consistently.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Holding brake of the same holding torque and supply voltage', compatible: true, reason: 'Holds the axis with the original safety margin and works from the existing 24 V brake supply.' },
            { id: 'r2', label: 'Brake with lower holding torque', compatible: false, reason: 'Would not hold the axis against gravity with the rated payload.' },
            { id: 'r3', label: 'Brake rated for a different supply voltage', compatible: false, reason: 'Would not release or would overheat on the existing brake supply.' },
        ],
        reconnect: ['Fit the brake and set the air gap', 'Reconnect the brake leads', 'Clean the mating surfaces and check for the source of the grease', 'Run the brake test routine'],
        testJointId: n.testJointId,
        testDescription: `Move ${n.joint} under load, switch the motors off and confirm the axis holds still; the brake test must pass.`,
        safetyNote: SAFE_LOCKOUT,
    };
}

export function reducerWear(n: Names): RepairScenario {
    return {
        id: n.id,
        title: `${n.joint}: vibration and position error at the tool`,
        difficulty: 'Proficient',
        faultyComponentId: n.faulty,
        symptoms: ['Path accuracy has drifted over weeks.', `Vibration and noise on ${n.joint} when it reverses.`, 'Motor current ripple increases during the move.'],
        inspections: [
            { id: 'i1', label: 'Measure backlash at the joint output', finding: 'Backlash clearly above the value recorded at commissioning.', relevant: true },
            { id: 'i2', label: 'Check the lubricant', finding: 'Grease darkened, with fine metal particles.', relevant: true },
            { id: 'i3', label: 'Check the encoder', finding: 'Encoder healthy.', relevant: false },
            { id: 'i4', label: 'Check the motor brake', finding: 'Brake releases fully during motion.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: 'Worn reducer (gear teeth or bearings)', correct: true, feedback: 'Correct: rising backlash with metal particles in the grease points to wear inside the reducer.' },
            { id: 'c2', text: 'Brake dragging', correct: false, feedback: 'The brake releases fully, so it is not dragging.' },
            { id: 'c3', text: 'Loose encoder', correct: false, feedback: 'A loose encoder would show position jumps, not mechanical backlash.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Reducer of the same type, ratio and size', compatible: true, reason: 'Same ratio keeps the drive parameters valid; same size fits the housing and output flange.' },
            { id: 'r2', label: 'Reducer with a different ratio', compatible: false, reason: 'The joint speed and the encoder scaling would no longer match the controller parameters.' },
            { id: 'r3', label: 'Lower-torque reducer of the same size', compatible: false, reason: 'It would be overloaded by the joint torque at rated payload.' },
        ],
        reconnect: ['Fit the reducer with the specified lubricant', 'Torque the input and output bolts in a cross pattern', 'Re-fit the motor and check the coupling', 'Re-master the axis'],
        testJointId: n.testJointId,
        testDescription: `Run ${n.joint} through a reversal test: the backlash and the motor current ripple must return to the commissioning values.`,
        safetyNote: SAFE_LOCKOUT,
    };
}

export function cableFault(n: Names & { cable: string }): RepairScenario {
    return {
        id: n.id,
        title: `${n.joint}: intermittent stops during fast moves`,
        difficulty: 'Independent',
        faultyComponentId: n.faulty,
        symptoms: ['Random stops with communication or encoder errors on different axes.', 'Faults occur only at certain arm positions.', 'Everything works when the robot moves slowly.'],
        inspections: [
            { id: 'i1', label: 'Correlate the faults with the robot position', finding: 'Faults appear when the arm is at the end of its rotation.', relevant: true },
            { id: 'i2', label: `Inspect the ${n.cable}`, finding: 'Jacket worn through at a clamp; shield exposed.', relevant: true },
            { id: 'i3', label: 'Measure the motor phase resistance', finding: 'Normal.', relevant: false },
            { id: 'i4', label: 'Check the controller event log for over-temperature', finding: 'No thermal events.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: `Damaged ${n.cable} (flex fatigue at a clamp)`, correct: true, feedback: 'Correct: position-dependent faults on several axes with a worn jacket point at the moving cable.' },
            { id: 'c2', text: 'All encoders failing together', correct: false, feedback: 'Several encoders failing at once is very unlikely; the common element is the cable.' },
            { id: 'c3', text: 'Controller overheating', correct: false, feedback: 'There are no thermal events in the log.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Flex-rated cable set of the same length and connector set', compatible: true, reason: 'Rated for continuous flexing through the joint and fits the existing connectors and clamps.' },
            { id: 'r2', label: 'Standard (fixed-installation) cable of the same cores', compatible: false, reason: 'Not rated for repeated bending; it would fail again quickly.' },
            { id: 'r3', label: 'Unshielded cable set', compatible: false, reason: 'Motor and encoder signals need shielding against interference.' },
        ],
        reconnect: ['Route the new cable through the guides with the original bend loops', 'Fit the clamps with protective sleeves', 'Reconnect each connector and check the shields', 'Run the robot to each end of its range'],
        testJointId: n.testJointId,
        testDescription: 'Run the full-range motion sequence at full speed: no communication or encoder error may occur.',
        safetyNote: SAFE_LOCKOUT,
    };
}

export function motorOverheat(n: Names): RepairScenario {
    return {
        id: n.id,
        title: `${n.joint}: drive trips on motor over-temperature`,
        difficulty: 'Proficient',
        faultyComponentId: n.faulty,
        symptoms: [`Over-temperature alarm on ${n.joint} after about an hour of production.`, 'Motor housing is much hotter than the other axes.', 'RMS current on this axis is higher than recorded at commissioning.'],
        inspections: [
            { id: 'i1', label: 'Compare the payload setting with the tool actually fitted', finding: 'Payload data match the tool.', relevant: false },
            { id: 'i2', label: 'Measure insulation resistance of the winding', finding: 'Insulation resistance low on one phase.', relevant: true },
            { id: 'i3', label: 'Check the brake release', finding: 'Brake releases fully.', relevant: false },
            { id: 'i4', label: 'Measure the phase-to-phase resistance', finding: 'One phase pair reads lower than the other two.', relevant: true },
        ],
        causes: [
            { id: 'c1', text: 'Insulation breakdown in the motor winding', correct: true, feedback: 'Correct: the low insulation resistance and unbalanced phases show a winding fault that raises current and heat.' },
            { id: 'c2', text: 'Wrong payload data', correct: false, feedback: 'The payload data were checked and match the tool.' },
            { id: 'c3', text: 'Dragging brake', correct: false, feedback: 'The brake releases fully.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Servo motor of the same frame, torque constant and encoder', compatible: true, reason: 'The drive parameters, mounting and feedback all stay valid.' },
            { id: 'r2', label: 'Higher-speed motor with a lower torque constant', compatible: false, reason: 'It would draw more current for the same joint torque and the drive parameters would not match.' },
            { id: 'r3', label: 'Motor without a holding brake', compatible: false, reason: 'This axis must hold its position against gravity when the power is off.' },
        ],
        reconnect: ['Fit the motor to the reducer input and check the coupling', 'Reconnect power, brake and feedback connectors', 'Re-master the axis', 'Monitor the motor temperature during a production cycle'],
        testJointId: n.testJointId,
        testDescription: `Run the production sequence and watch ${n.joint}: the current and the temperature rise must match the other axes.`,
        safetyNote: SAFE_LOCKOUT,
    };
}

export function sensorContamination(n: Names & { sensor: string }): RepairScenario {
    return {
        id: n.id,
        title: `${n.sensor}: unexpected protective stops`,
        difficulty: 'Guided',
        faultyComponentId: n.faulty,
        symptoms: ['The robot stops for no visible obstacle.', `The ${n.sensor} reports a contaminated window or a field infringement.`, 'Stops are more frequent in one area of the site.'],
        inspections: [
            { id: 'i1', label: `Read the ${n.sensor} diagnostics`, finding: 'Window contamination warning on part of the field.', relevant: true },
            { id: 'i2', label: 'Inspect the optical window', finding: 'Scratches and a film of dust across the window.', relevant: true },
            { id: 'i3', label: 'Check the drive motors', finding: 'Drives healthy.', relevant: false },
            { id: 'i4', label: 'Check the battery state of charge', finding: 'Battery normal.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: `Scratched or dirty ${n.sensor} window`, correct: true, feedback: 'Correct: the diagnostics and the inspection both show the window is impairing the measurement.' },
            { id: 'c2', text: 'Low battery', correct: false, feedback: 'The battery is normal.' },
            { id: 'c3', text: 'Drive fault', correct: false, feedback: 'The drives are healthy; the stops come from the sensor.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Replacement window or sensor of the same type, with its configuration restored', compatible: true, reason: 'Same fields and safety configuration; the configuration is restored and verified.' },
            { id: 'r2', label: 'Non-safety sensor of a similar size', compatible: false, reason: 'A non-safety device cannot perform a safety function.' },
            { id: 'r3', label: 'Same sensor without restoring the configuration', compatible: false, reason: 'The protective fields would not match the risk assessment.' },
        ],
        reconnect: ['Fit and align the sensor', 'Reconnect power and safety outputs', 'Restore and verify the configuration', 'Check the protective field with a test object'],
        testDescription: 'Approach the robot with a test object from each side: it must stop at the configured distance, and run normally when the path is clear.',
        safetyNote: 'Treat the safety function as unavailable until the field check passes; keep the area closed to traffic during the test.',
    };
}

export function wheelWear(n: Names): RepairScenario {
    return {
        id: n.id,
        title: `${n.joint}: robot drifts and reports odometry errors`,
        difficulty: 'Independent',
        faultyComponentId: n.faulty,
        symptoms: ['The robot pulls to one side when driving straight.', 'Localisation corrections are larger than usual.', 'Visible tread damage on one wheel.'],
        inspections: [
            { id: 'i1', label: 'Measure both drive wheel diameters', finding: 'One wheel is several millimetres smaller and the tread is chunked.', relevant: true },
            { id: 'i2', label: 'Check the wheel encoder counts per revolution', finding: 'Counts are consistent.', relevant: false },
            { id: 'i3', label: 'Check the drive motor current', finding: 'Normal on both sides.', relevant: false },
            { id: 'i4', label: 'Inspect the floor for debris', finding: 'Debris found near the charging area.', relevant: true },
        ],
        causes: [
            { id: 'c1', text: 'Worn drive wheel tread', correct: true, feedback: 'Correct: a smaller wheel travels less per revolution, so odometry and the straight-line drive drift.' },
            { id: 'c2', text: 'Encoder failure', correct: false, feedback: 'The encoder counts are consistent.' },
            { id: 'c3', text: 'Weak drive motor', correct: false, feedback: 'The motor currents are normal on both sides.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Drive wheel of the same diameter and tread material', compatible: true, reason: 'Keeps the odometry calibration and the floor contact behaviour.' },
            { id: 'r2', label: 'Larger-diameter wheel', compatible: false, reason: 'Changes ground clearance and odometry scaling; it may not fit the wheel well.' },
            { id: 'r3', label: 'Hard nylon wheel', compatible: false, reason: 'Less grip and more vibration for the sensors; not the specified tread.' },
        ],
        reconnect: ['Fit the wheel and torque the hub', 'Clean the floor area', 'Run the odometry calibration', 'Drive a straight test line'],
        testJointId: n.testJointId,
        testDescription: 'Drive the robot straight for a few metres and back: the drift must be within the calibration tolerance.',
        safetyNote: 'Switch the robot to manual mode, apply the emergency stop and lift the robot on stands before removing a wheel.',
    };
}

export function batteryFault(n: Names): RepairScenario {
    return {
        id: n.id,
        title: 'Battery: runtime has dropped sharply',
        difficulty: 'Guided',
        faultyComponentId: n.faulty,
        symptoms: ['The robot returns to charge far more often than before.', 'The battery management system reports a cell voltage imbalance.', 'State of charge falls quickly under load.'],
        inspections: [
            { id: 'i1', label: 'Read the BMS cell voltages', finding: 'One cell group reads well below the others under load.', relevant: true },
            { id: 'i2', label: 'Check the charging contacts', finding: 'Contacts clean and charging current normal.', relevant: false },
            { id: 'i3', label: 'Check the battery temperature log', finding: 'Higher temperature on the weak cell group.', relevant: true },
            { id: 'i4', label: 'Check the drive currents', finding: 'Normal.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: 'Degraded cells in the battery pack', correct: true, feedback: 'Correct: a weak, warmer cell group limits the usable capacity of the whole pack.' },
            { id: 'c2', text: 'Dirty charging contacts', correct: false, feedback: 'The contacts are clean and the charging current is normal.' },
            { id: 'c3', text: 'Drive motors drawing too much current', correct: false, feedback: 'The drive currents are normal.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Battery pack of the same chemistry, voltage and BMS interface', compatible: true, reason: 'Matches the charger, the DC bus and the robot software.' },
            { id: 'r2', label: 'Higher-voltage pack', compatible: false, reason: 'Would exceed the rating of the drives and the DC-DC converters.' },
            { id: 'r3', label: 'Pack of a different chemistry', compatible: false, reason: 'The charger profile and BMS would not match.' },
        ],
        reconnect: ['Fit the pack and secure the retainers', 'Reconnect the power and BMS connectors', 'Check polarity and the main fuse', 'Charge fully and check the BMS readings'],
        testDescription: 'Run a full charge and a timed mission: the runtime and the cell balance must be within specification.',
        safetyNote: 'Use insulated tools, keep the battery terminals covered and follow the battery handling procedure.',
    };
}

export function linearAxisWear(n: Names & { drive: string }): RepairScenario {
    return {
        id: n.id,
        title: `${n.joint}: noise and position error on the linear axis`,
        difficulty: 'Independent',
        faultyComponentId: n.faulty,
        symptoms: [`${n.joint} makes a grinding noise at speed.`, 'Following error increases along the stroke.', 'Repeatability has degraded.'],
        inspections: [
            { id: 'i1', label: `Inspect the ${n.drive}`, finding: 'Wear and contamination visible; lubrication interval overdue.', relevant: true },
            { id: 'i2', label: 'Check the motor coupling', finding: 'Coupling tight with no play.', relevant: false },
            { id: 'i3', label: 'Measure backlash at the carriage', finding: 'Play at the carriage above the commissioning value.', relevant: true },
            { id: 'i4', label: 'Check the encoder', finding: 'Encoder healthy.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: `Worn ${n.drive}`, correct: true, feedback: 'Correct: the play at the carriage with visible wear points to the linear drive element.' },
            { id: 'c2', text: 'Loose coupling', correct: false, feedback: 'The coupling is tight.' },
            { id: 'c3', text: 'Encoder failure', correct: false, feedback: 'The encoder is healthy.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: `${n.drive} of the same lead (or pitch) and size`, compatible: true, reason: 'Keeps the travel per motor revolution, so the axis scaling stays valid.' },
            { id: 'r2', label: `${n.drive} with a different lead`, compatible: false, reason: 'The travel per revolution changes, so every position would be wrong.' },
            { id: 'r3', label: 'Lighter-duty drive element', compatible: false, reason: 'Would wear out quickly at the rated load and speed.' },
        ],
        reconnect: ['Fit and align the drive element', 'Lubricate as specified', 'Re-tension or preload as specified', 'Reference (home) the axis'],
        testJointId: n.testJointId,
        testDescription: `Run ${n.joint} end to end at full speed: noise, following error and repeatability must be back within limits.`,
        safetyNote: 'Lock out the axis drives and secure any vertical axis against falling before opening covers.',
    };
}

export function vacuumLeak(n: Names): RepairScenario {
    return {
        id: n.id,
        title: 'End effector: parts dropped during transfer',
        difficulty: 'Guided',
        faultyComponentId: n.faulty,
        symptoms: ['Products slip or drop during fast moves.', 'The vacuum switch reports a weak or late vacuum.', 'An audible hiss at the gripper.'],
        inspections: [
            { id: 'i1', label: 'Read the vacuum level during a pick', finding: 'Vacuum level lower than at commissioning.', relevant: true },
            { id: 'i2', label: 'Inspect the suction cups or pad', finding: 'One cup lip is torn.', relevant: true },
            { id: 'i3', label: 'Check the supply air pressure', finding: 'Supply pressure normal.', relevant: false },
            { id: 'i4', label: 'Check the robot path speed', finding: 'Unchanged since commissioning.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: 'Damaged suction cup (leak)', correct: true, feedback: 'Correct: a torn lip lets air in, so the holding force drops.' },
            { id: 'c2', text: 'Low supply pressure', correct: false, feedback: 'The supply pressure is normal.' },
            { id: 'c3', text: 'Robot running too fast', correct: false, feedback: 'The speed has not changed; the gripper has.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Cup set of the same diameter and material for this product surface', compatible: true, reason: 'Restores the holding force the gripper was designed for.' },
            { id: 'r2', label: 'Smaller cups', compatible: false, reason: 'Less holding force than the design needs.' },
            { id: 'r3', label: 'Cups of a material unsuitable for the product temperature', compatible: false, reason: 'Would harden or deform in use.' },
        ],
        reconnect: ['Fit the cups and check the seals', 'Reconnect the vacuum lines', 'Check the vacuum switch threshold'],
        testDescription: 'Run pick-and-place cycles at full speed: the vacuum level must reach the threshold on every pick and no part may drop.',
        safetyNote: 'Vent the compressed air and lock out the robot before working on the gripper.',
    };
}

export function actuatorFault(n: Names): RepairScenario {
    return {
        id: n.id,
        title: `${n.joint}: actuator torque fault`,
        difficulty: 'Proficient',
        faultyComponentId: n.faulty,
        symptoms: [`The controller disables ${n.joint} with a torque or current fault.`, 'The robot cannot hold the commanded posture on that joint.', 'The joint temperature is higher than the others.'],
        inspections: [
            { id: 'i1', label: 'Read the joint actuator diagnostics', finding: 'Current saturates while the joint torque estimate stays low.', relevant: true },
            { id: 'i2', label: 'Back-drive the joint by hand with power off', finding: 'Rough, notchy feel in one direction.', relevant: true },
            { id: 'i3', label: 'Check the bus voltage', finding: 'Normal.', relevant: false },
            { id: 'i4', label: 'Check the IMU', finding: 'IMU healthy.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: 'Damaged gear stage inside the joint actuator', correct: true, feedback: 'Correct: high current with low output torque and a notchy feel point to the transmission inside the actuator.' },
            { id: 'c2', text: 'Low bus voltage', correct: false, feedback: 'The bus voltage is normal.' },
            { id: 'c3', text: 'IMU fault', correct: false, feedback: 'The IMU is healthy and does not drive the joint.' },
        ],
        removeOrder: [...(n.removeOrder ?? []), n.faulty],
        replacements: [
            { id: 'r1', label: 'Joint actuator module of the same size, ratio and firmware family', compatible: true, reason: 'Same mechanical interface and control parameters.' },
            { id: 'r2', label: 'Smaller actuator module', compatible: false, reason: 'Cannot deliver the joint torque the posture needs.' },
            { id: 'r3', label: 'Module with a different gear ratio', compatible: false, reason: 'The controller gains and torque limits would not match.' },
        ],
        reconnect: ['Fit the actuator and torque the flange screws', 'Reconnect power and the communication bus', 'Calibrate the joint zero', 'Run the joint self-test'],
        testJointId: n.testJointId,
        testDescription: `Move ${n.joint} through its range and hold a posture under load: current and temperature must be normal.`,
        safetyNote: 'Support the robot on its stand and disable the actuators before working on a joint.',
    };
}
