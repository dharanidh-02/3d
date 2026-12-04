/**
 * Build & Repair Bench: the Robotics sector configuration. Data only.
 *
 * This is everything robotics-specific about the bench. Another sector supplies a file of the
 * same shape (module/types.ts) and the same screen and engine run it.
 *
 * Honesty rules for this content:
 *   - It is a teaching simulation. Steps are general practice written for learning; they are
 *     not a manufacturer's procedure, and every workflow is marked "pending review".
 *   - Interface patterns such as "pattern A" are made-up labels, and every number is a
 *     Practice simulation value. No real flange size, torque or mass is stated.
 *   - Evidence: Verified = the cited research passage states it; Generic = general
 *     engineering knowledge.
 */

import { DOC_MAIN } from '../../industry-map/data/explorerSources';
import type { BenchConfig, BenchSource, ComponentDef, RuleDef, StepDef, WorkflowDef } from '../module/types';

const s = (match: string, section: string, page: number): BenchSource => ({ document: DOC_MAIN, section, page, match });
const PS = true;
const PARTS = { label: 'Parts Explorer', href: '/parts' };
const REVIEW = { status: 'pending-review' as const, note: 'Written for teaching and not yet reviewed by a qualified robot technician. It is not a manufacturer procedure.' };

type Attrs = ComponentDef['attributes'];
const part = (id: string, name: string, kind: string, fn: string, description: string, attributes: Attrs, specs: [string, string][], link = false): ComponentDef => ({ id, name, kind, function: fn, description, attributes, specs: specs.map(([label, value]) => ({ label, value, practiceSimulation: PS })), ...(link ? { link: PARTS } : {}), evidence: 'Generic', sources: [] });

/* ---------------- Components ---------------- */

const END_EFFECTOR = 'End effector';
const gripper = (id: string, name: string, grip: string, flange: string, massKg: number, supply: string, description: string) => part(id, name, END_EFFECTOR, 'Holds the part while the arm moves it.', description, { grip, flange, massKg, supply }, [['Grip', grip], ['Flange interface', flange], ['Mass', `${massKg} kg`], ['Needs', supply === 'air' ? 'Compressed air' : 'Electric power']], true);

const SERVO = 'Servo motor';
const motor = (id: string, name: string, mount: string, shaftMm: number, ratedTorqueNm: number, brake: string, encoder: string, description: string) => part(id, name, SERVO, 'Turns electrical power into controlled torque and speed.', description, { mount, shaftMm, ratedTorqueNm, brake, encoder }, [['Mounting', mount], ['Shaft', `${shaftMm} mm`], ['Rated torque', `${ratedTorqueNm} Nm`], ['Holding brake', brake], ['Encoder interface', encoder]], true);

const COMPONENTS: ComponentDef[] = [
    gripper('gripper-parallel', 'Two-finger parallel gripper', 'parallel', 'pattern A', 1.2, 'air', 'Two fingers close on the sides of a part.'),
    gripper('gripper-parallel-long', 'Long-stroke parallel gripper', 'parallel', 'pattern A', 1.4, 'air', 'A parallel gripper with a longer finger stroke.'),
    gripper('gripper-vacuum', 'Vacuum gripper', 'vacuum', 'pattern A', 0.8, 'air', 'Suction cups hold a part by its top face.'),
    gripper('gripper-vacuum-electric', 'Electric vacuum gripper', 'vacuum', 'pattern A', 1.5, 'electric', 'A vacuum gripper with its own electric pump.'),
    gripper('gripper-vacuum-large', 'Large vacuum gripper', 'vacuum', 'pattern B', 4.5, 'air', 'A large suction frame for big sheets.'),

    motor('motor-worn', 'Fitted motor (to be replaced)', 'frame B', 19, 4.5, 'yes', 'type 1', 'The motor on the axis now. Its bearing is worn.'),
    motor('motor-spare', 'Spare motor, same type', 'frame B', 19, 4.5, 'yes', 'type 1', 'A new motor of the same type.'),
    motor('motor-no-brake', 'Same size, without brake', 'frame B', 19, 4.5, 'no', 'type 1', 'The same frame and torque, but no holding brake.'),
    motor('motor-small', 'Same frame, lower torque', 'frame B', 19, 2.4, 'yes', 'type 1', 'It fits mechanically but is weaker.'),
    motor('motor-other-frame', 'Larger frame motor', 'frame C', 24, 7.0, 'yes', 'type 1', 'A stronger motor with a different mounting and shaft.'),
    motor('motor-other-encoder', 'Same motor, other encoder', 'frame B', 19, 4.5, 'yes', 'type 2', 'Mechanically identical, with an encoder the drive cannot read.'),

    part('adapter-a', 'Adapter plate, pattern A', 'Adapter plate', 'Joins the tool to the flange of the arm.', 'Matches a pattern A flange.', { flange: 'pattern A', interface: 'coupling 1', massKg: 0.3 }, [['Flange side', 'pattern A'], ['Tool side', 'coupling 1'], ['Mass', '0.3 kg']]),
    part('adapter-b', 'Adapter plate, pattern B', 'Adapter plate', 'Joins the tool to the flange of the arm.', 'Matches a pattern B flange.', { flange: 'pattern B', interface: 'coupling 1', massKg: 0.4 }, [['Flange side', 'pattern B'], ['Tool side', 'coupling 1'], ['Mass', '0.4 kg']]),
    part('changer-1', 'Tool changer, coupling 1', 'Tool changer', 'Lets the tool be released and locked without unbolting it.', 'Robot side: coupling 1. Tool side: plate 1.', { robotSide: 'coupling 1', toolSide: 'plate 1', massKg: 0.6 }, [['Robot side', 'coupling 1'], ['Tool side', 'plate 1'], ['Mass', '0.6 kg']], true),
    part('changer-2', 'Tool changer, coupling 2', 'Tool changer', 'Lets the tool be released and locked without unbolting it.', 'Robot side: coupling 2. Tool side: plate 1.', { robotSide: 'coupling 2', toolSide: 'plate 1', massKg: 0.5 }, [['Robot side', 'coupling 2'], ['Tool side', 'plate 1'], ['Mass', '0.5 kg']], true),
    part('body-parallel', 'Parallel gripper body', 'Gripper body', 'Produces the gripping motion or the suction.', 'Pneumatic body with two jaws.', { toolSide: 'plate 1', type: 'parallel', supply: 'air', massKg: 0.9 }, [['Mounts on', 'plate 1'], ['Type', 'parallel'], ['Needs', 'Compressed air'], ['Mass', '0.9 kg']], true),
    part('body-vacuum', 'Vacuum gripper body', 'Gripper body', 'Produces the gripping motion or the suction.', 'A vacuum generator with a cup carrier.', { toolSide: 'plate 1', type: 'vacuum', supply: 'air', massKg: 0.5 }, [['Mounts on', 'plate 1'], ['Type', 'vacuum'], ['Needs', 'Compressed air'], ['Mass', '0.5 kg']], true),
    part('body-electric', 'Electric gripper body', 'Gripper body', 'Produces the gripping motion or the suction.', 'A parallel body with its own motor.', { toolSide: 'plate 1', type: 'parallel', supply: 'electric', massKg: 1.1 }, [['Mounts on', 'plate 1'], ['Type', 'parallel'], ['Needs', 'Electric power'], ['Mass', '1.1 kg']], true),
    part('fingers', 'Gripper fingers', 'Gripping elements', 'Touch the part and carry the gripping force into it.', 'Fingers for a parallel body.', { fits: 'parallel', massKg: 0.2 }, [['Fits', 'parallel body'], ['Mass', '0.2 kg']], true),
    part('cups', 'Suction cups', 'Gripping elements', 'Touch the part and carry the gripping force into it.', 'Cups for a vacuum body.', { fits: 'vacuum', massKg: 0.15 }, [['Fits', 'vacuum body'], ['Mass', '0.15 kg']], true),
    part('part-sensor', 'Part-presence sensor', 'Part sensor', 'Tells the controller whether a part is held.', 'A small sensor on the gripper body.', { detects: 'presence', massKg: 0.05 }, [['Detects', 'part present'], ['Mass', '0.05 kg']]),

    part('td-reducer', 'Reducer', 'Reducer', 'Lowers the speed of the motor and raises its torque.', 'A precision gear unit between the motor and the joint.', {}, [], true),
    part('td-motor', 'Servo motor with brake', SERVO, 'Turns electrical power into controlled torque and holds the axis when unpowered.', 'The drive of the joint. Its brake engages when power is removed.', {}, [], true),
    part('td-encoder', 'Encoder', 'Encoder', 'Measures the angle of the motor shaft for the controller.', 'A position sensor on the rear of the motor.', {}, [], true),
    part('td-output', 'Output flange', 'Output flange', 'Carries the slow, strong motion to the next link of the arm.', 'The plate the next link is bolted to.', {}, []),
];

/* ---------------- Workflows ---------------- */

const confirm = (id: string, title: string, instruction: string, explanation: string, toolIds?: string[]): StepDef => ({ id, type: 'confirm', title, instruction, explanation, ...(toolIds ? { toolIds } : {}) });
const SIMULATED_SAFE = 'On real equipment this is done under the site procedure by authorised people. That procedure is not taught here.';

const GRIPPER_CHANGE: WorkflowDef = {
    id: 'gripper-change',
    activity: 'Gripper change',
    title: 'Change the gripper for a new product',
    summary: 'The cell changes over to flat cartons that have no sides to grip. Replace the parallel gripper with one that suits them.',
    objective: 'Choose a compatible end effector, replace it in the right order and finish with the checks a tool change needs.',
    equipmentId: 'arm-tool',
    mode: 'guided',
    start: 'initial',
    toolIds: ['hex-keys', 'torque-wrench'],
    candidateIds: ['gripper-parallel-long', 'gripper-vacuum', 'gripper-vacuum-electric', 'gripper-vacuum-large'],
    steps: [
        confirm('stopped', 'Confirm the arm is stopped at the tool-change position', 'In the simulation the arm is stopped and nobody can start it. Confirm that you have checked this.', `The tool is only touched with the arm at rest. ${SIMULATED_SAFE}`),
        confirm('supplies-off', 'Confirm the supplies to the tool are off', 'Confirm that the air and the signals to the tool are switched off.', 'A gripper can move or drop its part when its supply changes, so the supplies are off before lines are undone.'),
        { id: 'remove-old', type: 'remove', slotId: 'tool', title: 'Remove the fitted gripper', instruction: 'Disconnect its lines and unbolt it from the flange.', explanation: 'The flange is now free.', toolIds: ['hex-keys'] },
        { id: 'fit-new', type: 'fit', slotId: 'tool', title: 'Fit the replacement gripper', instruction: 'Choose a gripper from the bench and bolt it to the flange. It must match the flange, be within the tool mass limit, run on a supply the arm has, and suit the product.', explanation: 'The gripper matches the flange interface, is within the tool mass limit, uses a supply the arm provides and holds a flat part from above.', toolIds: ['hex-keys', 'torque-wrench'] },
        confirm('reconnect', 'Reconnect the lines', 'Reconnect the air line and the signal cable, and check they cannot snag when the wrist turns.', 'Lines are routed so that no wrist position can stretch or trap them.'),
        { id: 'tool-data', type: 'choice', title: 'Update the controller for the new tool', instruction: 'The tool has changed. What must be set in the robot controller before any program is run?', options: [{ id: 'tcp', label: 'The tool data: the tool centre point and the payload of the new gripper.' }, { id: 'nothing', label: 'Nothing. The programs already contain the positions.' }, { id: 'master', label: 'The mastering of every axis.' }], correct: 'tcp', explanation: 'A different tool has a different tool centre point and mass. The research names "wrong TCP after tool change" as the common mistake of a changeover, leading to crashes and scrap.' },
        confirm('function-test', 'Test the gripper at reduced speed', 'Open and close the gripper, then run the first cycle at reduced speed and inspect the first part.', 'A changeover is validated by a first-article inspection.'),
    ],
    rules: [
        { id: 'flange', slotId: 'tool', attribute: 'flange', op: 'eq', ref: { from: 'equipment', key: 'flange' }, message: 'Its flange interface does not match the flange of the arm.' },
        { id: 'mass', slotId: 'tool', attribute: 'massKg', op: 'lte', ref: { from: 'equipment', key: 'toolMassLimitKg' }, message: 'It is heavier than the tool mass limit of the arm.' },
        { id: 'supply', slotId: 'tool', attribute: 'supply', op: 'in', ref: { from: 'equipment', key: 'supplies' }, message: 'It needs a supply that this arm does not bring to the tool.' },
    ],
    derived: [],
    requirements: [{ id: 'grip', description: 'The gripper holds a flat part from above', left: { slotId: 'tool', attribute: 'grip' }, op: 'eq', value: 'vacuum', message: 'It fits the arm, but it cannot hold a flat carton that has no sides to grip.' }],
    review: REVIEW,
    evidence: 'Verified',
    sources: [s('Wrong TCP', '§6.2', 58), s('manual and automatic tool changers', '§2.6.7', 15)],
};

const motorRule = (id: string, attribute: string, key: string, op: RuleDef['op'], message: string): RuleDef => ({ id, slotId: 'motor', attribute, op, ref: { from: 'equipment', key }, message });

const MOTOR_SWAP: WorkflowDef = {
    id: 'motor-swap',
    activity: 'Motor swap',
    title: 'Replace the motor of axis 2',
    summary: 'The motor of axis 2 has a worn bearing. Replace it with a motor the axis can use.',
    objective: 'Read the requirements of the axis, choose a compatible motor and replace it in a safe order.',
    equipmentId: 'axis-drive',
    mode: 'guided',
    start: 'initial',
    toolIds: ['hex-keys', 'torque-wrench', 'axis-support'],
    candidateIds: ['motor-spare', 'motor-no-brake', 'motor-small', 'motor-other-frame', 'motor-other-encoder'],
    steps: [
        confirm('stopped', 'Confirm the arm is stopped and isolated', 'In the simulation the arm is stopped and its energy is isolated. Confirm that you have checked this.', `Work on a drive is done with the energy isolated. ${SIMULATED_SAFE}`),
        confirm('support', 'Support the axis', 'Place the axis support under the upper arm so that it cannot drop.', 'The holding brake is part of the motor. Once the motor is out, nothing holds a gravity-loaded axis.', ['axis-support']),
        { id: 'remove-old', type: 'remove', slotId: 'motor', title: 'Remove the worn motor', instruction: 'Unplug the power and encoder connectors, then unbolt the motor.', explanation: 'The motor is out. The axis is resting on its support.', toolIds: ['hex-keys', 'axis-support'] },
        { id: 'fit-new', type: 'fit', slotId: 'motor', title: 'Fit the replacement motor', instruction: 'Choose a motor from the bench. Compare its mounting, shaft, torque, brake and encoder interface with what the axis needs.', explanation: 'Mounting, shaft and encoder interface match, the torque is sufficient and the motor has the holding brake this axis needs.', toolIds: ['hex-keys', 'torque-wrench'] },
        confirm('connectors', 'Reconnect the motor', 'Plug in the power and encoder connectors and check that both are locked.', 'A loose encoder connector shows up later as a position fault.'),
        { id: 'after', type: 'choice', title: 'Decide what the axis needs next', instruction: 'The new motor has its own encoder. What does the axis need before the robot can run its programs?', options: [{ id: 'master', label: 'Mastering of this axis: the controller no longer knows where its zero position is.' }, { id: 'run', label: 'Nothing. It can run its programs at once.' }, { id: 'tcp', label: 'New tool data.' }], correct: 'master', explanation: 'The zero position of an axis is tied to its encoder. With a new encoder the axis has to be mastered again.' },
        confirm('remove-support', 'Remove the support and test', 'With the brake holding, remove the axis support and move the axis slowly through its range.', 'The first movement after a repair is slow and watched.', ['axis-support']),
    ],
    rules: [
        motorRule('mount', 'mount', 'mount', 'eq', 'Its mounting does not fit the axis.'),
        motorRule('shaft', 'shaftMm', 'shaftMm', 'eq', 'Its shaft does not fit the reducer input.'),
        motorRule('torque', 'ratedTorqueNm', 'requiredTorqueNm', 'gte', 'Its rated torque is below what the axis requires.'),
        motorRule('brake', 'brake', 'brakeRequired', 'eq', 'It has no holding brake, and this axis is loaded by gravity.'),
        motorRule('encoder', 'encoder', 'encoderInterface', 'eq', 'The drive cannot read its encoder.'),
    ],
    derived: [],
    requirements: [],
    review: REVIEW,
    evidence: 'Generic',
    sources: [],
};

const AXES = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];
const OFFSETS = [3.5, -2, 4.5, -6, 1.5, -3];

const REMASTERING: WorkflowDef = {
    id: 'remastering',
    activity: 'Remastering',
    title: 'Remaster the arm after its position data was lost',
    summary: 'The encoder backup battery was changed with the controller switched off. The arm no longer knows where its axes are.',
    objective: 'Understand why mastering was lost and carry out the general sequence of remastering and checking it.',
    equipmentId: 'arm-mastering',
    mode: 'guided',
    start: 'initial',
    toolIds: ['maintenance-log'],
    candidateIds: [],
    steps: [
        { id: 'why', type: 'choice', title: 'Explain why remastering is needed', instruction: 'Why has the arm lost its position?', options: [{ id: 'battery', label: 'The encoders kept their position on the backup battery, and it was removed while the controller was off.' }, { id: 'program', label: 'The robot program was deleted.' }, { id: 'tool', label: 'The tool was changed.' }], correct: 'battery', explanation: 'The research states that the encoder backup battery is changed yearly with the controller powered on; otherwise remastering is needed.' },
        confirm('mode', 'Select manual reduced speed', 'In the simulation, confirm that the arm is in manual mode at reduced speed and that nobody else is in the cell.', 'Axes are moved to their marks slowly and by hand control.'),
        { id: 'align', type: 'adjust', title: 'Bring every axis to its zero mark', instruction: 'Move each axis until its witness mark lines up: 0.0 degrees, within 0.5 degrees.', explanation: 'Every axis is at its zero mark. This is the position the controller will store as zero.', items: AXES.map((axis, i) => ({ id: axis, label: `${axis} offset from its mark`, unit: 'deg', start: OFFSETS[i], target: 0, tolerance: 0.5, min: -10, max: 10, step: 0.5 })) },
        confirm('store', 'Store the zero position', 'Store this position as the zero position, using the mastering function of the controller.', 'How this is done differs between manufacturers and is described in the manual of the robot. Public information insufficient to verify this detail.'),
        { id: 'verify', type: 'choice', title: 'Check the result', instruction: 'How do you check that the mastering is right?', options: [{ id: 'taught', label: 'Move at reduced speed to known taught points and check that the tool arrives where it used to.' }, { id: 'auto', label: 'Start production in automatic and watch.' }, { id: 'none', label: 'No check is needed once the position is stored.' }], correct: 'taught', explanation: 'Drift of taught points is the sign of wrong mastering, so known points are checked slowly before production.' },
        confirm('record', 'Record the work', 'Write the remastering and its cause into the maintenance log.', 'The record lets the next person see why the positions may have shifted.', ['maintenance-log']),
    ],
    rules: [],
    derived: [],
    requirements: [],
    review: REVIEW,
    evidence: 'Verified',
    sources: [s('Mastering (zero position),', '§2.6.12', 17), s('Yearly encoder backup battery', '§3.6.1', 30), s('remastering); reducer grease', '§3.6.1', 30)],
};

const TOOL_SLOTS = ['adapter', 'changer', 'body', 'elements', 'sensor'];
const TOOL_RULES: RuleDef[] = [
    { id: 'adapter-flange', slotId: 'adapter', attribute: 'flange', op: 'eq', ref: { from: 'equipment', key: 'flange' }, message: 'The adapter plate does not match the flange of the arm.' },
    { id: 'changer-adapter', slotId: 'changer', attribute: 'robotSide', op: 'eq', ref: { from: 'slot', slotId: 'adapter', attribute: 'interface' }, message: 'The tool changer does not match the coupling of the adapter plate.' },
    { id: 'body-changer', slotId: 'body', attribute: 'toolSide', op: 'eq', ref: { from: 'slot', slotId: 'changer', attribute: 'toolSide' }, message: 'The gripper body does not mount on the tool side of the changer.' },
    { id: 'body-supply', slotId: 'body', attribute: 'supply', op: 'in', ref: { from: 'equipment', key: 'supplies' }, message: 'The gripper body needs a supply that this arm does not bring to the tool.' },
    { id: 'elements-body', slotId: 'elements', attribute: 'fits', op: 'eq', ref: { from: 'slot', slotId: 'body', attribute: 'type' }, message: 'The gripping elements do not fit this type of body.' },
];
const TOOL_DERIVED = [
    { id: 'tool-mass', label: 'Mass of the tool', unit: 'kg', base: 0, add: { slotIds: TOOL_SLOTS, attribute: 'massKg' }, practiceSimulation: PS },
    { id: 'remaining', label: 'Payload left for the part', unit: 'kg', base: { equipment: 'payloadKg' }, subtract: { slotIds: TOOL_SLOTS, attribute: 'massKg' }, practiceSimulation: PS },
];
const TOOL_PARTS = ['adapter-a', 'adapter-b', 'changer-1', 'changer-2', 'body-parallel', 'body-vacuum', 'body-electric', 'fingers', 'cups', 'part-sensor'];

const BUILD: WorkflowDef = {
    id: 'build-from-scratch',
    activity: 'Build from scratch',
    title: 'Build an end-of-arm tool',
    summary: 'Assemble a complete tool for the arm from the parts on the bench, from the flange outward.',
    objective: 'Choose parts that fit each other, assemble them in an order that works and check the result against the payload of the arm.',
    equipmentId: 'arm-eoat',
    mode: 'free',
    start: 'empty',
    toolIds: ['hex-keys', 'torque-wrench', 'fasteners'],
    candidateIds: TOOL_PARTS,
    steps: [],
    rules: TOOL_RULES,
    derived: TOOL_DERIVED,
    requirements: [{ id: 'payload', description: 'At least 4.0 kg of payload is left for the part', left: { derived: 'remaining' }, op: 'gte', value: 4, message: 'The tool is too heavy: less than 4.0 kg of payload is left for the part.' }],
    review: REVIEW,
    evidence: 'Verified',
    sources: [s('manual and automatic tool changers', '§2.6.7', 15), s('ISO 9409 flange series', '§2.6.7', 15)],
};

const CUSTOMISE: WorkflowDef = {
    id: 'customisation',
    activity: 'Customisation',
    title: 'Adapt the tool to a new part',
    summary: 'The tool was built for boxes. The new part is a flat sheet, and the cell must know that it is held.',
    objective: 'Change only what the new job needs, in an order the assembly allows, and see what each change does to the tool.',
    equipmentId: 'arm-eoat',
    mode: 'free',
    start: 'initial',
    toolIds: ['hex-keys', 'torque-wrench'],
    candidateIds: TOOL_PARTS,
    steps: [],
    rules: TOOL_RULES,
    derived: TOOL_DERIVED,
    requirements: [
        { id: 'vacuum', description: 'The tool holds a flat sheet from above', left: { slotId: 'body', attribute: 'type' }, op: 'eq', value: 'vacuum', message: 'A flat sheet has no sides to grip: the tool must hold it from above.' },
        { id: 'sensor', description: 'The tool reports whether a part is held', left: { slotId: 'sensor', attribute: 'detects' }, op: 'eq', value: 'presence', message: 'Nothing on the tool reports whether a part is held.' },
        { id: 'payload', description: 'At least 4.3 kg of payload is left for the part', left: { derived: 'remaining' }, op: 'gte', value: 4.3, message: 'Less than 4.3 kg of payload is left for the part.' },
    ],
    review: REVIEW,
    evidence: 'Generic',
    sources: [],
};

const TD_ORDER_OUT = ['encoder', 'output', 'motor', 'reducer'];
const TD_ORDER_IN = ['reducer', 'motor', 'encoder', 'output'];
const TD_NAME: Record<string, string> = { reducer: 'reducer', motor: 'motor', encoder: 'encoder', output: 'output flange' };

const REVERSE: WorkflowDef = {
    id: 'reverse-engineering',
    activity: 'Reverse engineering',
    title: 'Work out how a joint drive is built',
    summary: 'Inspect the drive of one joint, name what each part does, take it apart and put it together again.',
    objective: 'Identify the function and the connections of each component, then find an order of disassembly and reassembly that the construction allows.',
    equipmentId: 'axis-teardown',
    mode: 'guided',
    start: 'initial',
    toolIds: ['hex-keys', 'torque-wrench'],
    candidateIds: ['td-reducer', 'td-motor', 'td-encoder', 'td-output'],
    steps: [
        ...['motor', 'reducer', 'encoder', 'output'].map((slot): StepDef => ({ id: `identify-${slot}`, type: 'identify', slotId: slot, title: `Identify the ${TD_NAME[slot]}`, instruction: `Select the ${TD_NAME[slot]} in the work area and choose what it does.`, explanation: 'Correct. Its place in the chain from power to motion shows its function.' })),
        { id: 'chain', type: 'choice', title: 'Trace the path of the motion', instruction: 'In which order does the motion pass through the drive?', options: [{ id: 'right', label: 'Motor, then reducer, then output flange.' }, { id: 'reducer-first', label: 'Reducer, then motor, then output flange.' }, { id: 'encoder', label: 'Encoder, then output flange, then motor.' }], correct: 'right', explanation: 'The motor turns fast with little torque; the reducer turns that into slow, strong motion at the output flange. The encoder measures and carries no load.' },
        ...TD_ORDER_OUT.map((slot): StepDef => ({ id: `remove-${slot}`, type: 'remove', slotId: slot, title: `Remove the ${TD_NAME[slot]}`, instruction: `Undo its fastenings and take the ${TD_NAME[slot]} off.`, explanation: 'Removed and laid out on the bench.', toolIds: ['hex-keys'] })),
        ...TD_ORDER_IN.map((slot): StepDef => ({ id: `fit-${slot}`, type: 'fit', slotId: slot, title: `Refit the ${TD_NAME[slot]}`, instruction: `Choose the ${TD_NAME[slot]} from the bench and fit it.`, explanation: 'Fitted and tightened.', toolIds: ['hex-keys', 'torque-wrench'] })),
        { id: 'after', type: 'choice', title: 'Decide what follows reassembly', instruction: 'The drive is together again. What comes before a run-in test?', options: [{ id: 'master', label: 'Mastering and calibration of the axis.' }, { id: 'paint', label: 'Painting and labelling.' }, { id: 'ship', label: 'Packing.' }], correct: 'master', explanation: 'The research gives the order of robot manufacture: arm assembly, then mastering and kinematic calibration, then the run-in test.' },
    ],
    rules: [],
    derived: [],
    requirements: [],
    review: REVIEW,
    evidence: 'Verified',
    sources: [s('arm assembly → mastering and kinematic calibration', '§2.6.11', 16), s('virtual teardown', '§4.4', 48)],
};

/* ---------------- The configuration ---------------- */

export const ROBOTICS_BENCH: BenchConfig = {
    title: 'Build & Repair Bench',
    description: 'Practise changing a gripper, swapping a motor, remastering, building and adapting a tool, and working out how a joint drive is built.',
    notice: 'Educational simulation. The steps here are general practice written for learning. They are not a manufacturer procedure, and completing them does not qualify or authorise anyone to work on a real machine.',
    boundaries: [
        'Every number, interface name and limit is a Practice simulation value made up for teaching.',
        'Real work on a robot follows the manufacturer manual and the procedure of the site, and is done by trained, authorised people with the energy isolated.',
        'How a controller stores mastering data, and the fastening torques of real parts, differ between manufacturers and are not given here.',
        'The work area is a component diagram. It is not a 3D model: this project has no 3D assets yet.',
        'Each workflow is marked pending review: no qualified technician has checked it.',
    ],
    equipment: [
        { id: 'arm-tool', name: 'Practice arm: wrist and tool', description: 'The tool flange of a six-axis arm with the gripper it carries.', slots: [{ id: 'tool', name: 'Tool flange', description: 'Where the end effector is bolted on.', accepts: END_EFFECTOR, required: true, dependsOn: [], connections: [] }], initial: { tool: 'gripper-parallel' }, attributes: { flange: 'pattern A', toolMassLimitKg: 3, supplies: 'air' }, specs: [{ label: 'Flange interface', value: 'pattern A', practiceSimulation: PS }, { label: 'Tool mass limit', value: '3 kg', practiceSimulation: PS }, { label: 'Supply at the tool', value: 'Compressed air', practiceSimulation: PS }] },
        { id: 'axis-drive', name: 'Practice arm: axis 2 drive', description: 'The motor that raises and lowers the upper arm. The axis is loaded by gravity.', slots: [{ id: 'motor', name: 'Motor mount of axis 2', description: 'Where the servo motor is bolted to the reducer.', accepts: SERVO, required: true, dependsOn: [], connections: [] }], initial: { motor: 'motor-worn' }, attributes: { mount: 'frame B', shaftMm: 19, requiredTorqueNm: 4, brakeRequired: 'yes', encoderInterface: 'type 1' }, specs: [{ label: 'Mounting', value: 'frame B', practiceSimulation: PS }, { label: 'Reducer input', value: '19 mm shaft', practiceSimulation: PS }, { label: 'Required torque', value: '4 Nm', practiceSimulation: PS }, { label: 'Holding brake', value: 'required', practiceSimulation: PS }, { label: 'Encoder interface', value: 'type 1', practiceSimulation: PS }] },
        { id: 'arm-mastering', name: 'Practice arm: six axes', description: 'A six-axis arm whose stored axis positions have been lost.', slots: [], initial: {}, attributes: {}, specs: [{ label: 'Axes', value: '6', practiceSimulation: PS }, { label: 'Tolerance at each mark', value: '0.5 degrees', practiceSimulation: PS }] },
        {
            id: 'arm-eoat',
            name: 'Practice arm: end-of-arm tool',
            description: 'A complete tool, from the flange of the arm to the part.',
            slots: [
                { id: 'adapter', name: 'Adapter plate', description: 'On the flange of the arm.', accepts: 'Adapter plate', required: true, dependsOn: [], connections: [] },
                { id: 'changer', name: 'Tool changer', description: 'On the adapter plate.', accepts: 'Tool changer', required: true, dependsOn: ['adapter'], connections: [{ slotId: 'adapter', by: 'bolted to' }] },
                { id: 'body', name: 'Gripper body', description: 'On the tool side of the changer.', accepts: 'Gripper body', required: true, dependsOn: ['changer'], connections: [{ slotId: 'changer', by: 'locked into' }] },
                { id: 'elements', name: 'Gripping elements', description: 'On the gripper body.', accepts: 'Gripping elements', required: true, dependsOn: ['body'], connections: [{ slotId: 'body', by: 'mounted on' }] },
                { id: 'sensor', name: 'Part sensor', description: 'On the gripper body. Optional.', accepts: 'Part sensor', required: false, dependsOn: ['body'], connections: [{ slotId: 'body', by: 'mounted on' }] },
            ],
            initial: { adapter: 'adapter-a', changer: 'changer-1', body: 'body-parallel', elements: 'fingers', sensor: null },
            attributes: { flange: 'pattern A', payloadKg: 6, supplies: 'air' },
            specs: [{ label: 'Flange interface', value: 'pattern A', practiceSimulation: PS }, { label: 'Payload of the arm', value: '6 kg', practiceSimulation: PS }, { label: 'Supply at the tool', value: 'Compressed air', practiceSimulation: PS }],
        },
        {
            id: 'axis-teardown',
            name: 'Practice arm: joint drive',
            description: 'The drive of one joint: what turns it, what measures it and what carries the motion on.',
            slots: [
                { id: 'reducer', name: 'Reducer seat', description: 'In the joint housing.', accepts: 'Reducer', required: true, dependsOn: [], connections: [] },
                { id: 'motor', name: 'Motor mount', description: 'On the input of the reducer.', accepts: SERVO, required: true, dependsOn: ['reducer'], connections: [{ slotId: 'reducer', by: 'drives the input of' }] },
                { id: 'encoder', name: 'Encoder mount', description: 'On the rear of the motor.', accepts: 'Encoder', required: true, dependsOn: ['motor'], connections: [{ slotId: 'motor', by: 'measures the shaft of' }] },
                { id: 'output', name: 'Output side', description: 'On the output of the reducer.', accepts: 'Output flange', required: true, dependsOn: ['reducer'], connections: [{ slotId: 'reducer', by: 'bolted to the output of' }] },
            ],
            initial: { reducer: 'td-reducer', motor: 'td-motor', encoder: 'td-encoder', output: 'td-output' },
            attributes: {},
            specs: [],
        },
    ],
    components: COMPONENTS,
    tools: [
        { id: 'hex-keys', name: 'Hex key set', kind: 'tool', description: 'For the socket screws of flanges and motors.' },
        { id: 'torque-wrench', name: 'Torque wrench', kind: 'tool', description: 'Tightens a screw to a set torque.' },
        { id: 'axis-support', name: 'Axis support', kind: 'tool', description: 'Holds an arm link up while its motor and brake are out.' },
        { id: 'fasteners', name: 'Fastener set', kind: 'material', description: 'New screws and washers for the assembly.' },
        { id: 'maintenance-log', name: 'Maintenance log', kind: 'material', description: 'Where the work is recorded.' },
        { id: 'hammer', name: 'Hammer', kind: 'tool', description: 'Not a tool for precision assemblies.' },
        { id: 'grease', name: 'Grease', kind: 'material', description: 'For reducers at their service interval.' },
    ],
    workflows: [GRIPPER_CHANGE, MOTOR_SWAP, REMASTERING, BUILD, CUSTOMISE, REVERSE],
    notes: [
        { id: 'tooling', title: 'End effectors and tool changers', text: 'The research lists manual and automatic tool changers among end effectors, and notes that the mechanical interface follows the ISO 9409 flange series.', evidence: 'Verified', sources: [s('manual and automatic tool changers', '§2.6.7', 15), s('ISO 9409 flange series', '§2.6.7', 15)] },
        { id: 'changeover', title: 'Changeover', text: 'In a changeover the gripper or fixture is swapped for a new product and validated by a first-article inspection. The research names a wrong TCP after the tool change as the common mistake.', evidence: 'Verified', sources: [s('Wrong TCP', '§6.2', 58)] },
        { id: 'mastering', title: 'Mastering', text: 'Mastering sets the zero position of the axes. The research lists it under calibration, and states that the encoder backup battery is changed yearly with the controller powered on, because otherwise remastering is needed.', evidence: 'Verified', sources: [s('Mastering (zero position),', '§2.6.12', 17), s('Yearly encoder backup battery', '§3.6.1', 30)] },
        { id: 'compatibility', title: 'Compatibility', text: 'A replacement part has to match in every way that matters: how it mounts, what it connects to, what it needs and what it can deliver. One mismatch is enough to rule it out.', evidence: 'Generic', sources: [] },
        { id: 'order', title: 'Order of work', text: 'Parts are taken off from the outside in and put back from the inside out: a part cannot be removed while something still sits on it.', evidence: 'Generic', sources: [] },
    ],
};
