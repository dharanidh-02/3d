/**
 * Robotics Model Library: mobile robots. A differential-drive autonomous mobile robot (AMR) with a
 * lift top module, an autonomous pallet-stacker AGV with a steered drive wheel and a lifting mast,
 * a mobile manipulator (the AMR base carrying the collaborative arm) and a tracked inspection robot
 * with a pan-tilt sensor mast. Vehicle travel and heading are joints, so the same motion runner
 * drives them as the arm joints; wheel spin follows from the travel in extraChannels.
 */

import type { SceneModel } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, block, box, cableRun, camera, castor, cyl, ext, lathe, lidar, roundedRect, servoMotor, solidProfile, sphere, torus, wheel, platformProvenance, type ToolKind } from '../geometry/kit';
import { MAT, SRC, actuatorFault, assembly, batteryFault, cableFault, comp, compM, encoderFault, inferred, practice, sensorContamination, steps, verified, wheelWear, type StepInput } from '../content';
import { COBOT_JOINTS, COBOT_TOOLS, cobotArmComponents, cobotArmSteps, cobotToolOption, drawCobotArm, toolComponents } from './cobot';
import type { ComponentDef, ConnectionKind, JointDef, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);
const conn = (a: [ConnectionKind, string][]) => a;

/** Vehicle frame: travels along X by 'vx' (m) and turns about Y by 'vyaw' (rad). */
function vehicle(b: RobotBuilder, label: string): string {
    return b.group('vehicle', 'root', { label, motions: [{ kind: 'translate', axis: 'x', channel: 'vx' }, { kind: 'rotate', axis: 'y', channel: 'vyaw' }] });
}

const VEHICLE_JOINTS = (maxMm: number): JointDef[] => [
    { id: 'drive', name: 'Travel', type: 'prismatic', channel: 'vx', min: -maxMm, max: maxMm, home: 0, componentIds: ['drive-left', 'drive-right'], description: 'Drives the vehicle forward or back (Practice simulation path).' },
    { id: 'turn', name: 'Heading', type: 'revolute', channel: 'vyaw', min: -180, max: 180, home: 0, componentIds: ['drive-left', 'drive-right'], description: 'Turns the vehicle on the spot (differential steering).' },
];

/** Differential-drive wheel angles from travel and heading. */
function diffWheels(ch: Record<string, number>, r: number, track: number): Record<string, number> {
    const x = ch.vx ?? 0;
    const yaw = ch.vyaw ?? 0;
    return { wl: (x - (yaw * track) / 2) / r, wr: (x + (yaw * track) / 2) / r };
}

/* ---------------- AMR base (shared with the mobile manipulator) ---------------- */

const AMR = { L: 1.0, W: 0.68, H: 0.3, r: 0.1, track: 0.56 };

interface AmrOpts {
    lift: boolean;
    camera3d: boolean;
    battery: 'standard' | 'extended';
}

/** Draws the AMR chassis on the vehicle frame. Top deck at y = AMR.H. */
function drawAmrBase(b: RobotBuilder, v: string, o: AmrOpts): void {
    const { L, W, H, r, track } = AMR;
    const cl = 0.03;
    // Chassis frame: floor pan, side members, cross members.
    b.part(v, 'chassis', 'Chassis floor pan', ext(roundedRect(L - 0.04, W - 0.04, 0.08), 0.008, [], 0.002), 'steel-dark', { at: [0, cl + 0.034, 0] });
    for (const z of [-W / 2 + 0.05, W / 2 - 0.05]) b.part(v, 'chassis', 'Chassis side member', box(L - 0.1, 0.12, 0.03), 'paint-dark', { at: [0, cl + 0.1, z] });
    for (const x of [-L / 2 + 0.08, 0, L / 2 - 0.08]) b.part(v, 'chassis', 'Chassis cross member', box(0.03, 0.1, W - 0.12), 'paint-dark', { at: [x, cl + 0.09, 0] });
    b.part(v, 'chassis', 'Bumper rail (front)', box(0.03, 0.08, W - 0.1), 'plastic-black', { at: [L / 2 - 0.005, cl + 0.07, 0] });
    b.part(v, 'chassis', 'Bumper rail (rear)', box(0.03, 0.08, W - 0.1), 'plastic-black', { at: [-L / 2 + 0.005, cl + 0.07, 0] });
    // Top cover (shell) with cut-outs implied by the scanner corners.
    const cover = b.group('cover', v, { ex: [0, 0.35, 0], label: 'Top cover' });
    b.part(cover, 'top-cover', 'Top cover shell', ext(roundedRect(L, W, 0.1), H - cl - 0.06, [], 0.012), 'paint-white', { at: [0, cl + 0.06 + (H - cl - 0.06) / 2, 0], labelled: true });
    b.part(cover, 'top-cover', 'Status light band', box(L * 0.7, 0.014, 0.004), 'led-blue', { at: [0, H - 0.07, W / 2 + 0.003], behaviour: 'indicator' });
    b.part(cover, 'top-cover', 'Status light band', box(L * 0.7, 0.014, 0.004), 'led-blue', { at: [0, H - 0.07, -W / 2 - 0.003], behaviour: 'indicator' });
    b.part(cover, 'top-cover', 'Operator display', box(0.004, 0.06, 0.12), 'screen-blue', { at: [-L / 2 - 0.002, H - 0.09, 0.15], behaviour: 'indicator' });
    // Emergency stops on two corners.
    for (const [x, z] of [[L / 2 - 0.12, W / 2 - 0.09], [-L / 2 + 0.12, -W / 2 + 0.09]] as [number, number][]) {
        b.part(v, 'estops', 'Emergency stop collar', cyl(0.028, 0.012, 20), 'safety-yellow', { at: [x, H + 0.006, z] });
        b.part(v, 'estops', 'Emergency stop button', lathe(solidProfile([[0.022, 0], [0.022, 0.014], [0.014, 0.024]]), 20), 'estop-red', { at: [x, H + 0.012, z], behaviour: 'controller' });
    }
    // Drive units: motor + gearbox + wheel on each side.
    for (const side of [1, -1]) {
        const id = side > 0 ? 'drive-left' : 'drive-right';
        const wid = side > 0 ? 'wheel-left' : 'wheel-right';
        const eid = side > 0 ? 'wheel-encoder-left' : 'wheel-encoder-right';
        const g = b.group(b.uid('drive'), v, { at: [0, r, (side * track) / 2], ex: [0, 0, side * 0.25], label: side > 0 ? 'Left drive unit' : 'Right drive unit' });
        servoMotor(b, g, { motor: id, encoder: eid, brake: id }, { at: [0, 0, -side * 0.06], rot: side > 0 ? ALONG['-z'] : ALONG['+z'], size: 0.075, length: 0.15, ex: [0, 0, -side * 0.12], labelPrefix: side > 0 ? 'Left' : 'Right' });
        b.part(g, id, 'Drive gearbox', cyl(0.05, 0.05, 28), 'alu-dark', { at: [0, 0, -side * 0.025], rot: ALONG['+z'] });
        b.part(g, id, 'Suspension swing arm', box(0.22, 0.03, 0.02), 'steel-dark', { at: [0.08, 0.04, -side * 0.05] });
        b.part(g, id, 'Suspension spring', lathe([[0.014, 0], [0.016, 0.02], [0.014, 0.04], [0.016, 0.06], [0.014, 0.08], [0.01, 0.08], [0.01, 0]], 16), 'chrome', { at: [0.17, 0.05, -side * 0.05] });
        const wr = b.group(b.uid('wheel-axle'), g, { rot: [0, 90, 0], label: 'Wheel axle' });
        wheel(b, wr, wid, side > 0 ? 'Left drive wheel' : 'Right drive wheel', { at: [0, 0, 0], r, w: 0.05, channel: side > 0 ? 'wl' : 'wr', tyre: 'tyre-pu', ex: [side * 0.1, 0, 0] });
    }
    // Castors at the corners.
    for (const x of [L / 2 - 0.13, -L / 2 + 0.13]) for (const z of [W / 2 - 0.12, -W / 2 + 0.12]) castor(b, v, 'castors', { at: [x, 0, z], r: 0.035 });
    // Battery, BMS, DC-DC, controller, safety PLC inside.
    const pack = o.battery === 'extended' ? 0.42 : 0.32;
    block(b, v, 'battery', 'Lithium-ion battery pack', pack, 0.12, 0.3, 'battery-pack', { at: [-0.12, cl + 0.12, 0], radius: 0.01, ex: [0, 0.5, 0], labelled: true });
    b.part(v, 'bms', 'Battery management board', box(0.12, 0.012, 0.09), 'pcb', { at: [-0.12 - pack / 2 + 0.07, cl + 0.19, 0.08], ex: [0, 0.55, 0], behaviour: 'controller' });
    b.part(v, 'battery', 'Battery terminal', cyl(0.012, 0.02, 12), 'copper', { at: [-0.12 + pack / 2 - 0.03, cl + 0.19, -0.1], ex: [0, 0.5, 0] });
    block(b, v, 'mobile-controller', 'Navigation computer', 0.18, 0.06, 0.15, 'alu-dark', { at: [0.25, cl + 0.12, 0.1], ex: [0, 0.45, 0], behaviour: 'controller' });
    for (let i = 0; i < 6; i += 1) b.part(v, 'mobile-controller', 'Heat sink fin', box(0.16, 0.02, 0.003), 'alu', { at: [0.25, cl + 0.16, 0.04 + i * 0.022], ex: [0, 0.45, 0] });
    b.part(v, 'safety-plc', 'Safety controller', box(0.1, 0.07, 0.06), 'safety-yellow', { at: [0.27, cl + 0.12, -0.12], ex: [0, 0.45, 0], behaviour: 'controller' });
    b.part(v, 'dc-dc', 'DC-DC converter', box(0.09, 0.05, 0.08), 'alu-anodised', { at: [0.1, cl + 0.1, -0.15], ex: [0, 0.42, 0], behaviour: 'controller' });
    b.part(v, 'motor-drives', 'Dual motor drive', box(0.12, 0.04, 0.1), 'plastic-black', { at: [0.08, cl + 0.1, 0.15], ex: [0, 0.42, 0], behaviour: 'controller' });
    cableRun(b, v, 'harness', 'Power harness', [[-0.12 + pack / 2 - 0.03, cl + 0.2, -0.1], [0, cl + 0.18, -0.15], [0.06, cl + 0.12, -0.15]], 0.008, 'cable-orange');
    cableRun(b, v, 'harness', 'Motor cables', [[0.08, cl + 0.12, 0.15], [0.02, cl + 0.12, 0.22], [0, r, 0.18]], 0.006, 'cable-black');
    cableRun(b, v, 'harness', 'Motor cables', [[0.08, cl + 0.12, 0.1], [0.02, cl + 0.12, -0.2], [0, r, -0.18]], 0.006, 'cable-black');
    // Safety scanners on diagonal corners (360-degree coverage) and charging contacts.
    lidar(b, v, 'scanner-front', 'Front safety laser scanner', { at: [L / 2 - 0.04, cl + 0.1, W / 2 - 0.04], r: 0.045, safety: true });
    lidar(b, v, 'scanner-rear', 'Rear safety laser scanner', { at: [-L / 2 + 0.04, cl + 0.1, -W / 2 + 0.04], r: 0.045, safety: true });
    if (o.camera3d) camera(b, v, 'camera-3d', 'Front 3D camera', { at: [L / 2 + 0.005, H - 0.08, 0], rot: [0, 90, 0], s: 0.035, stereo: true });
    for (const z of [-0.06, 0.06]) b.part(v, 'charging-contacts', 'Charging contact', box(0.012, 0.03, 0.06), 'copper', { at: [-L / 2 - 0.004, cl + 0.06, z] });
    // Lift module on the deck.
    if (o.lift) {
        const lm = b.group('lift', v, { at: [0, H, 0], ex: [0, 0.6, 0], label: 'Lift module' });
        b.part(lm, 'lift-module', 'Lift housing', box(0.6, 0.03, 0.5), 'alu-dark', { at: [0, 0.015, 0] });
        servoMotor(b, lm, { motor: 'lift-motor' }, { at: [0.2, 0.04, 0.12], rot: ALONG['+x'], size: 0.05, length: 0.1, labelPrefix: 'Lift' });
        for (const [x, z] of [[-0.2, -0.16], [-0.2, 0.16], [0.2, -0.16], [0.05, 0.16]] as [number, number][]) b.part(lm, 'lift-module', 'Lift screw jack', cyl(0.018, 0.06, 16), 'chrome', { at: [x, 0.05, z] });
        const top = b.group('lift-top', lm, { label: 'Lift plate', motions: [{ kind: 'translate', axis: 'y', channel: 'lift' }] });
        b.part(top, 'lift-module', 'Lift top plate', ext(roundedRect(0.75, 0.6, 0.04), 0.02, [], 0.004), 'paint-dark', { at: [0, 0.1, 0] });
        b.part(top, 'lift-module', 'Anti-slip pad', box(0.7, 0.004, 0.55), 'rubber', { at: [0, 0.112, 0] });
    }
}

function amrBaseComponents(o: { lift: boolean }): ComponentDef[] {
    const c: ComponentDef[] = [
        assembly('mobile-base', 'Mobile base', 'robot', 'Chassis, drive units, battery, sensors and computing.'),
        compM('chassis', 'Chassis frame', 'structure', 'mobile-base', 'Welded frame that carries every other part and the payload.', MAT.chassis),
        compM('top-cover', 'Top cover', 'structure', 'mobile-base', 'Protective shell with status lights and the operator display.', { material: 'Painted sheet metal or moulded plastic.', evidence: 'Generic' }),
        assembly('drive-system', 'Drive system', 'mobile-base', 'Two driven wheels (differential drive) and castors.'),
        compM('drive-left', 'Left drive unit (motor, gearbox, brake)', 'actuator', 'drive-system', 'Motor and gearbox that turn the left wheel; a brake holds the robot on slopes.', MAT.motor, { partRef: 'bldc-motor', specs: [practice('Rated power', '400 W')] }),
        compM('drive-right', 'Right drive unit (motor, gearbox, brake)', 'actuator', 'drive-system', 'Motor and gearbox that turn the right wheel.', MAT.motor, { partRef: 'bldc-motor' }),
        compM('wheel-left', 'Left drive wheel', 'mobility', 'drive-system', 'Polyurethane tread wheel; the speed difference between the wheels steers the robot.', MAT.tyre, { maintenance: 'Check the tread diameter: wear changes odometry.' }),
        compM('wheel-right', 'Right drive wheel', 'mobility', 'drive-system', 'Polyurethane tread wheel.', MAT.tyre),
        compM('wheel-encoder-left', 'Left wheel encoder', 'sensor', 'drive-left', 'Counts wheel rotation for odometry.', MAT.encoder, { partRef: 'wheel-encoder' }),
        compM('wheel-encoder-right', 'Right wheel encoder', 'sensor', 'drive-right', 'Counts wheel rotation for odometry.', MAT.encoder, { partRef: 'wheel-encoder' }),
        compM('castors', 'Castors (4)', 'mobility', 'drive-system', 'Free swivel wheels that carry the corners.', { material: 'Steel fork, nylon or PU wheel.', evidence: 'Generic' }),
        assembly('power', 'Power system', 'mobile-base', 'Battery, BMS, DC-DC conversion and charging.'),
        compM('battery', 'Battery pack', 'power', 'power', 'Stores the energy for driving and the payload.', MAT.battery, { partRef: 'battery-and-bms', specs: [practice('Capacity', '48 V, 40 Ah')] }),
        compM('bms', 'Battery management system', 'controller', 'battery', 'Monitors cell voltages and temperatures; protects the pack.', MAT.electronics, { partRef: 'battery-and-bms' }),
        compM('dc-dc', 'DC-DC converter', 'power', 'power', 'Makes the 24 V and 12 V supplies for the computer and sensors.', MAT.electronics, { partRef: 'dc-dc-converter' }),
        compM('charging-contacts', 'Charging contacts', 'power', 'power', 'Meet the charging station contacts when the robot docks.', { material: 'Copper alloy contacts.', evidence: 'Generic' }, { partRef: 'charging-dock' }),
        compM('harness', 'Wiring harness', 'cabling', 'mobile-base', 'Power and motor cables inside the chassis.', MAT.cable),
        assembly('compute', 'Control and safety', 'mobile-base', 'Navigation computer, drives and safety.'),
        compM('mobile-controller', 'Navigation computer', 'controller', 'compute', 'Runs mapping, localisation (SLAM) and path planning; commands the drives.', MAT.electronics, { partRef: 'mobile-robot-controller' }),
        compM('motor-drives', 'Motor drive', 'controller', 'compute', 'Power stage for the two wheel motors.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        compM('safety-plc', 'Safety controller', 'safety', 'compute', 'Switches scanner protective fields with speed and stops the robot safely.', MAT.electronics, { partRef: 'safety-plc' }),
        assembly('sensing', 'Sensors', 'mobile-base', 'Safety scanners and cameras.'),
        compM('scanner-front', 'Front safety laser scanner', 'safety', 'sensing', 'Protective and warning fields in front; also feeds navigation.', { material: 'Die-cast housing with optical window.', evidence: 'Generic' }, { partRef: 'safety-laser-scanner' }),
        compM('scanner-rear', 'Rear safety laser scanner', 'safety', 'sensing', 'Covers the rear and sides; diagonal corners give 360 degrees.', { material: 'Die-cast housing with optical window.', evidence: 'Generic' }, { partRef: 'safety-laser-scanner' }),
        compM('camera-3d', 'Front 3D camera', 'sensor', 'sensing', 'Sees obstacles above and below the scanner plane.', { material: 'Aluminium housing, glass lenses.', evidence: 'Generic' }, { partRef: '3d-camera' }),
        compM('estops', 'Emergency stop buttons', 'safety', 'mobile-base', 'Stop the robot from any side.', { material: 'Plastic push button, safety contacts.', evidence: 'Generic' }, { partRef: 'emergency-stop' }),
    ];
    if (o.lift) {
        c.push(
            assembly('top-module', 'Top module', 'robot', 'Lift module for carrying racks and carts.'),
            compM('lift-module', 'Lift module', 'structure', 'top-module', 'Raises a plate to lift a rack or cart off the floor.', { material: 'Steel plate, screw jacks.', evidence: 'Generic' }, { partRef: 'linear-actuator', specs: [practice('Lift stroke', '60 mm')] }),
            compM('lift-motor', 'Lift motor', 'actuator', 'lift-module', 'Drives the lift screw jacks.', MAT.motor, { partRef: 'bldc-motor' }),
        );
    }
    return c;
}

function amrBaseSteps(o: { lift: boolean }): StepInput[] {
    const s: StepInput[] = [
        { component: 'chassis', on: null, point: 'Assembly stand', orient: ['Bumper rails front and rear', 'Turned 90 degrees'], connect: conn([['mechanical', 'Set the chassis on the stand and check it is square']]), explain: 'Everything else bolts to the chassis frame.', hint: 'Start with the frame.' },
        { component: 'drive-left', with: ['wheel-encoder-left'], on: 'chassis', point: 'Left suspension mount', orient: ['Wheel outboard, motor inboard', 'Wheel inboard'], connect: conn([['mechanical', 'Bolt the swing arm and fit the suspension spring'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the wheel encoder']]), explain: 'The drive wheels are sprung so they keep traction on uneven floors while the castors carry the corners.', hint: 'Mid-length, left side.' },
        { component: 'drive-right', with: ['wheel-encoder-right'], on: 'chassis', point: 'Right suspension mount', orient: ['Wheel outboard, motor inboard', 'Wheel inboard'], connect: conn([['mechanical', 'Bolt the swing arm and fit the spring'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the wheel encoder']]), explain: 'Differential drive: two independently driven wheels; turning is by speed difference.', hint: 'Mid-length, right side.' },
        { component: 'wheel-left', on: 'drive-left', point: 'Left gearbox output', orient: ['Tread centred on the hub', 'Hub reversed'], connect: conn([['mechanical', 'Fit the wheel and torque the hub nuts']]), explain: 'Both drive wheels must have the same diameter or the robot drifts.', hint: 'On the left gearbox.' },
        { component: 'wheel-right', on: 'drive-right', point: 'Right gearbox output', orient: ['Tread centred on the hub', 'Hub reversed'], connect: conn([['mechanical', 'Fit the wheel and torque the hub nuts']]), explain: 'Matched wheel diameters keep odometry straight.', hint: 'On the right gearbox.' },
        { component: 'castors', on: 'chassis', point: 'Four corners', orient: ['Swivel axis vertical', 'Tilted'], connect: conn([['mechanical', 'Bolt the four castors at equal height']]), explain: 'Castors carry the corners; they must not lift the drive wheels off the floor.', hint: 'At the corners.' },
        { component: 'battery', with: ['bms'], on: 'chassis', point: 'Battery bay', orient: ['Terminals towards the power distribution', 'Terminals to the rear'], connect: conn([['mechanical', 'Secure the pack with the retainers'], ['electrical', 'Connect the main power (main switch off)'], ['data', 'Connect the BMS communication']]), explain: 'The pack sits low and central for stability.', hint: 'In the centre bay.' },
        { component: 'dc-dc', on: 'chassis', point: 'Electronics tray', orient: ['Upright', 'Upside down'], connect: conn([['electrical', 'Connect battery input and 24 V output']]), explain: 'Converts battery voltage to the electronics supplies.', hint: 'Electronics tray.' },
        { component: 'motor-drives', on: 'chassis', point: 'Electronics tray', orient: ['Upright', 'Upside down'], connect: conn([['electrical', 'Connect DC bus and the two motor outputs'], ['data', 'Connect the drive bus to the computer']]), explain: 'Power stage for both wheel motors.', hint: 'Electronics tray.' },
        { component: 'mobile-controller', on: 'chassis', point: 'Electronics tray, front', orient: ['Heat sink up', 'Heat sink down'], connect: conn([['electrical', 'Connect 24 V'], ['data', 'Connect drives, scanners and cameras']]), explain: 'Runs mapping, localisation and path planning.', hint: 'Front of the tray.' },
        { component: 'safety-plc', on: 'chassis', point: 'Electronics tray', orient: ['Upright', 'Sideways'], connect: conn([['electrical', 'Wire the emergency stops and the drive safe torque off on two channels'], ['data', 'Connect the scanners']]), explain: 'Switches the scanner fields with speed and stops the drives safely.', hint: 'Beside the computer.' },
        { component: 'charging-contacts', on: 'chassis', point: 'Rear face', orient: ['Contacts facing back', 'Facing forward'], connect: conn([['electrical', 'Connect the contacts to the charge input']]), explain: 'The robot reverses onto the charging station.', hint: 'At the rear.' },
        { component: 'harness', on: 'chassis', point: 'Inside the chassis', orient: ['Clipped along the frame', 'Loose'], connect: conn([['electrical', 'Clip and route the power and motor cables']]), explain: 'Cables clipped clear of the wheels and the suspension travel.', hint: 'Inside the frame.' },
        { component: 'scanner-front', on: 'chassis', point: 'Front-left corner', orient: ['Window facing out at the corner', 'Facing in'], connect: conn([['electrical', 'Connect 24 V'], ['data', 'Connect to the safety controller']]), explain: 'Corner mounting lets two scanners see 360 degrees.', hint: 'Front corner.' },
        { component: 'scanner-rear', on: 'chassis', point: 'Rear-right corner', orient: ['Window facing out at the corner', 'Facing in'], connect: conn([['electrical', 'Connect 24 V'], ['data', 'Connect to the safety controller']]), explain: 'The diagonal pair covers the full perimeter.', hint: 'Opposite corner.' },
        { component: 'top-cover', on: 'chassis', point: 'Over the chassis', orient: ['Display at the rear', 'Display at the front'], connect: conn([['mechanical', 'Fit and screw the cover'], ['electrical', 'Connect the status lights and display']]), explain: 'The cover protects the electronics and shows the robot status.', hint: 'Over everything inside.' },
        { component: 'estops', on: 'top-cover', point: 'Two opposite corners', orient: ['Button on top', 'Button underneath'], connect: conn([['electrical', 'Wire to the safety controller on two channels']]), explain: 'Reachable from any side of the robot.', hint: 'On the corners of the cover.' },
        { component: 'camera-3d', on: 'top-cover', point: 'Front face', orient: ['Looking forward and slightly down', 'Looking up'], connect: conn([['data', 'Connect to the navigation computer']]), explain: 'Sees obstacles the 2D scanners miss, like table tops and overhangs.', hint: 'Front of the cover.' },
    ];
    if (o.lift) {
        s.push(
            { component: 'lift-module', on: 'top-cover', point: 'Deck', orient: ['Plate centred on the deck', 'Offset'], connect: conn([['mechanical', 'Bolt the lift module to the chassis through the deck']]), explain: 'The lift picks up racks and carts from underneath.', hint: 'On top.' },
            { component: 'lift-motor', on: 'lift-module', point: 'Lift drive position', orient: ['Pinion on the drive shaft', 'Off the shaft'], connect: conn([['mechanical', 'Couple to the screw jacks'], ['electrical', 'Connect power and limit switches']]), explain: 'Drives all four screw jacks together.', hint: 'Inside the lift module.' },
        );
    }
    return s;
}

const AMR_LEARN = {
    sensors: verified('Safety laser scanners, lidar and cameras for navigation; wheel encoders and an IMU for odometry.', SRC.sensing, SRC.mobility),
    controller: verified('An on-board computer for SLAM and path planning, with a safety controller for the scanners.', SRC.control),
    actuation: verified('Electric wheel motors; differential drive is the most common layout.', SRC.mobility, SRC.actuation),
    materials: inferred('Steel or aluminium chassis, painted covers, polyurethane wheels, lithium-ion batteries.', SRC.materials),
};

/* ---------------- AMR ---------------- */

export function buildAmr(cfg: RobotConfig): SceneModel {
    const b = new RobotBuilder('Autonomous mobile robot');
    const v = vehicle(b, 'AMR');
    drawAmrBase(b, v, { lift: sel(cfg, 'top', 'lift') === 'lift', camera3d: multi(cfg, 'sensors').includes('camera-3d'), battery: sel(cfg, 'battery', 'standard') as 'standard' | 'extended' });
    if (sel(cfg, 'top', 'lift') === 'lift') {
        // A cart parked ahead for context (fixture).
        b.part('root', 'site', 'Floor marking', box(2.6, 0.002, 0.05), 'safety-yellow', { at: [0.8, 0.001, 0.6] });
    }
    // Charging station behind the robot.
    const cs = b.group('dock', 'root', { at: [-1.0, 0, 0], ex: [-0.3, 0, 0], label: 'Charging station' });
    block(b, cs, 'site', 'Charging station housing', 0.12, 0.35, 0.4, 'paint-grey', { at: [0, 0.175, 0], radius: 0.02 });
    for (const z of [-0.06, 0.06]) b.part(cs, 'site', 'Station contact', box(0.02, 0.03, 0.06), 'copper', { at: [0.07, 0.09, z] });
    b.part(cs, 'site', 'Station status LED', box(0.004, 0.02, 0.06), 'led-green', { at: [0.062, 0.3, 0], behaviour: 'indicator' });
    return b.model({ viewDistance: 2.6, target: [0, 0.2, 0], provenance: platformProvenance('differential-drive autonomous mobile robot with lift module'), omissions: ['The IMU and Wi-Fi antennas inside the computer are not drawn separately.', 'Suspension is simplified to one swing arm and spring per drive wheel.'] });
}

export function makeAmr(): RobotModelSource {
    const comps = (cfg: RobotConfig) => {
        const lift = sel(cfg, 'top', 'lift') === 'lift';
        return [assembly('robot', 'AMR system', null, 'Mobile base, top module and charging station.'), ...amrBaseComponents({ lift }), comp('site', 'Charging station and site', 'power', 'robot', 'Charging station the robot docks to.', { material: 'Sheet-steel housing, copper contacts.', fixture: true, partRef: 'charging-dock' })];
    };
    const full = comps({ top: 'lift' });
    return {
        id: 'amr-lift',
        familyId: 'fam-amr',
        name: 'Autonomous Mobile Robot with Lift Module',
        genericLabel: 'Generic differential-drive AMR with lift top module',
        description: 'A low, differential-drive mobile robot that maps its site and plans its own paths; the lift module picks up racks and carts.',
        applications: ['Moving racks and carts between stations', 'Line-side parts supply', 'Hospital and laboratory transport'],
        characteristics: ['Differential drive with four castors', 'Two safety laser scanners (360 degrees)', 'SLAM navigation, free path planning', 'Practice simulation payload 300 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['warehousing-and-logistics', 'automotive-manufacturing', 'electronics-manufacturing', 'healthcare-and-medical-automation', 'general-manufacturing'],
        applicationIds: ['app-mobile-material-transport', 'app-material-handling'],
        classificationId: 'amr',
        components: full,
        componentsFor: comps,
        joints: [...VEHICLE_JOINTS(1500), { id: 'lift', name: 'Lift plate', type: 'prismatic', channel: 'lift', min: 0, max: 60, home: 0, componentIds: ['lift-module', 'lift-motor'], description: 'Raises the top plate.' }],
        sequences: [
            {
                id: 'fetch-cart',
                name: 'Fetch a cart',
                description: 'Drives under a cart, lifts it, turns and drives away (Practice simulation path).',
                poses: [
                    { label: 'Start', joints: { drive: 0, turn: 0, lift: 0 } },
                    { label: 'Under the cart', joints: { drive: 900, turn: 0, lift: 0 } },
                    { label: 'Lift', joints: { drive: 900, turn: 0, lift: 60 } },
                    { label: 'Turn', joints: { drive: 900, turn: 90, lift: 60 } },
                    { label: 'Turn back', joints: { drive: 900, turn: 0, lift: 60 } },
                    { label: 'Deliver', joints: { drive: -300, turn: 0, lift: 60 } },
                    { label: 'Set down', joints: { drive: -300, turn: 0, lift: 0 } },
                    { label: 'Dock', joints: { drive: 0, turn: 0, lift: 0 } },
                ],
            },
        ],
        sim: { payloadKg: 300, reachMm: 0, speedNote: 'Practice simulation: 1.5 m/s maximum, slower near people.', massKg: 140, moveSeconds: 1.6 },
        learn: {
            definition: verified('An autonomous mobile robot moves material and navigates freely using maps and on-board sensors.', SRC.domains, SRC.mobility),
            purpose: verified('Flexible material flow without fixed paths: it re-plans around obstacles.', SRC.mobility),
            workingPrinciple: inferred('The robot builds a map with its lidar (SLAM), localises itself in it, plans a path to the goal and drives the two wheels at different speeds to steer. Safety scanners slow and stop it near people.', SRC.mobility, SRC.sensing),
            architecture: verified('Wheeled mobile base: differential drive with castors.', SRC.mobility),
            dof: generic3('3 degrees of freedom in the floor plane (x, y, heading), plus the lift.'),
            materials: AMR_LEARN.materials,
            actuation: AMR_LEARN.actuation,
            sensors: AMR_LEARN.sensors,
            controller: AMR_LEARN.controller,
            advantages: ['No floor installation: navigates by map', 'Avoids obstacles and re-plans', 'Easy to change routes'],
            limitations: ['Needs a reasonably flat floor', 'Busy areas slow it down', 'Battery charging must be planned'],
            maintenance: ['Clean the scanner windows', 'Check drive wheel tread wear', 'Check battery health and charging contacts'],
            commonFaults: ['Dirty scanner windows causing nuisance stops', 'Worn drive wheels causing drift', 'Battery capacity loss'],
            industrialUsage: verified('Intralogistics, line-side supply and hospital transport.', SRC.mobility, SRC.applications),
        },
        assembly: steps(full, amrBaseSteps({ lift: true })),
        repairs: [
            wheelWear({ id: 'r-wheel', joint: 'Drive wheels', faulty: 'wheel-left', testJointId: 'drive' }),
            sensorContamination({ id: 'r-scanner', joint: 'Front scanner', faulty: 'scanner-front', sensor: 'safety laser scanner', testJointId: 'drive' }),
            batteryFault({ id: 'r-battery', joint: 'Battery', faulty: 'battery' }),
            encoderFault({ id: 'r-wenc', joint: 'Right wheel', faulty: 'wheel-encoder-right', motor: 'drive-right', testJointId: 'turn' }),
        ],
        customGroups: [
            { id: 'top', label: 'Top module', kind: 'module', options: [{ id: 'lift', label: 'Lift module', description: 'Lifts racks and carts.', capacityKg: 300 }, { id: 'deck', label: 'Flat deck', description: 'Plain deck for a custom top module.', capacityKg: 400 }] },
            { id: 'battery', label: 'Battery', kind: 'power', options: [{ id: 'standard', label: 'Standard pack', description: 'Practice simulation runtime 8 h.' }, { id: 'extended', label: 'Extended pack', description: 'Practice simulation runtime 12 h; heavier.', loadKg: 15 }] },
            { id: 'sensors', label: 'Extra sensors', kind: 'sensors', multi: true, options: [{ id: 'camera-3d', label: 'Front 3D camera', description: 'Detects overhanging obstacles.' }] },
            { id: 'payload', label: 'Payload', kind: 'module', options: [{ id: 'cart', label: 'Parts cart, 150 kg', description: 'Practice simulation load.', loadKg: 150 }, { id: 'rack', label: 'Loaded rack, 280 kg', description: 'Practice simulation load.', loadKg: 280 }, { id: 'heavy', label: 'Heavy rack, 450 kg', description: 'Practice simulation load.', loadKg: 450 }] },
        ],
        defaultConfig: { top: 'lift', battery: 'standard', sensors: ['camera-3d'], payload: 'cart' },
        build: buildAmr,
        extraChannels: (ch) => diffWheels(ch, AMR.r, AMR.track),
        frontAzimuthDeg: 60,
    };
}

function generic3(text: string) {
    return { text, evidence: 'Generic' as const, sources: [] };
}

/* ---------------- Mobile manipulator ---------------- */

export function buildMobileManipulator(cfg: RobotConfig): SceneModel {
    const b = new RobotBuilder('Mobile manipulator');
    const v = vehicle(b, 'Mobile manipulator');
    drawAmrBase(b, v, { lift: false, camera3d: true, battery: sel(cfg, 'battery', 'extended') as 'standard' | 'extended' });
    // Arm riser with the cobot control box inside it.
    const riser = b.group('riser', v, { at: [0.15, AMR.H, 0], ex: [0, 0.4, 0], label: 'Arm riser' });
    block(b, riser, 'arm-riser', 'Arm riser housing', 0.34, 0.26, 0.34, 'paint-dark', { at: [0, 0.13, 0], radius: 0.03 });
    block(b, riser, 'arm-control-box', 'Arm control box', 0.26, 0.16, 0.22, 'paint-grey', { at: [0, 0.1, 0], radius: 0.01, ex: [0, 0, 0.35], behaviour: 'controller' });
    const armRoot = b.group('arm-root', riser, { at: [0, 0.26, 0], ex: [0, 0.25, 0], label: 'Arm mounting' });
    drawCobotArm(b, armRoot, { p: 'arm-', s: 0.85, tool: sel(cfg, 'tool', 'parallel-gripper') as ToolKind, sensors: multi(cfg, 'sensors'), reach: 'standard', ch: 'q' });
    // Parts tray.
    b.part(v, 'parts-tray', 'Parts tray', box(0.3, 0.06, 0.4), 'plastic-grey', { at: [-0.28, AMR.H + 0.03, 0] });
    for (let i = 0; i < 3; i += 1) b.part(v, 'parts-tray', 'Part in tray', box(0.05, 0.04, 0.05), 'alu', { at: [-0.32 + (i % 2) * 0.08, AMR.H + 0.08, -0.1 + i * 0.1] });
    // A machine table to tend.
    b.part('root', 'site', 'Machine loading table', box(0.6, 0.8, 0.6), 'paint-grey', { at: [1.3, 0.4, 0] });
    b.part('root', 'site', 'Fixture', box(0.12, 0.05, 0.12), 'steel-dark', { at: [1.15, 0.825, 0] });
    return b.model({ viewDistance: 3.0, target: [0.2, 0.55, 0], provenance: platformProvenance('mobile manipulator: AMR base with a collaborative arm'), omissions: ['Cabling between the arm control box and the base computer runs inside the riser and is not drawn.'] });
}

export function makeMobileManipulator(): RobotModelSource {
    const base = amrBaseComponents({ lift: false });
    const all: ComponentDef[] = [
        assembly('robot', 'Mobile manipulator', null, 'Mobile base, arm and their integration.'),
        ...base,
        assembly('arm', 'Collaborative arm', 'robot', 'Six-axis power- and force-limiting arm.'),
        compM('arm-riser', 'Arm riser', 'structure', 'arm', 'Raises the arm to working height and houses its control box.', MAT.chassis),
        compM('arm-control-box', 'Arm control box', 'controller', 'arm', 'Arm controller and power supply, fed from the vehicle battery.', MAT.electronics, { partRef: 'robot-controller' }),
        ...cobotArmComponents('arm-', 'arm'),
        compM('arm-base-cable', 'Arm base cable', 'cabling', 'arm', 'Power and bus cable from the arm control box to the arm base.', MAT.cable),
        compM('parts-tray', 'Parts tray', 'structure', 'robot', 'Carries parts between stations.', { material: 'Moulded plastic tray.', evidence: 'Generic' }),
        comp('site', 'Machine table', 'structure', 'robot', 'Station being tended.', { material: 'Painted steel.', fixture: true }),
    ];
    const comps = (cfg: RobotConfig) => toolComponents(all, 'arm-tool', sel(cfg, 'tool', 'parallel-gripper') as ToolKind);
    const armJoints = COBOT_JOINTS('arm-', 'q', 'Arm ');
    return {
        id: 'mobile-manipulator',
        familyId: 'fam-specialised',
        name: 'Mobile Manipulator (AMR with Collaborative Arm)',
        genericLabel: 'Generic mobile manipulator: differential-drive AMR carrying a six-axis cobot',
        description: 'An autonomous mobile base carrying a collaborative arm, so one robot can drive to a station and pick, place or tend a machine there.',
        applications: ['Machine tending across several machines', 'Laboratory sample handling', 'Kitting and line-side picking'],
        characteristics: ['Differential-drive AMR base', 'Six-axis PFL arm on a riser', 'Arm runs from the vehicle battery', 'Practice simulation arm payload 5 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['electronics-manufacturing', 'pharmaceuticals-and-laboratories', 'general-manufacturing', 'research-and-development'],
        applicationIds: ['app-machine-tending', 'app-packaging-picking-placing', 'app-mobile-material-transport'],
        classificationId: 'mobile-manipulators',
        components: comps({}),
        componentsFor: comps,
        joints: [...VEHICLE_JOINTS(1200), ...armJoints],
        sequences: [
            {
                id: 'tend',
                name: 'Drive to a machine and load it',
                description: 'Drives to the machine table, picks a part from the tray and places it in the fixture.',
                poses: [
                    { label: 'Park', joints: { drive: 0, turn: 0, 'arm-j1': 0, 'arm-j2': 0, 'arm-j3': 0, 'arm-j4': 0, 'arm-j5': 0, 'arm-j6': 0 }, tool: 0 },
                    { label: 'Fold arm', joints: { drive: 0, turn: 0, 'arm-j1': 0, 'arm-j2': -30, 'arm-j3': 110, 'arm-j4': -80, 'arm-j5': 0, 'arm-j6': 0 }, tool: 0 },
                    { label: 'Drive to machine', joints: { drive: 450, turn: 0, 'arm-j1': 0, 'arm-j2': -30, 'arm-j3': 110, 'arm-j4': -80, 'arm-j5': 0, 'arm-j6': 0 }, tool: 0 },
                    { label: 'Reach to tray', joints: { drive: 450, turn: 0, 'arm-j1': 180, 'arm-j2': 25, 'arm-j3': 80, 'arm-j4': -15, 'arm-j5': 0, 'arm-j6': 0 }, tool: 0 },
                    { label: 'Grip part', joints: { drive: 450, turn: 0, 'arm-j1': 180, 'arm-j2': 25, 'arm-j3': 80, 'arm-j4': -15, 'arm-j5': 0, 'arm-j6': 0 }, tool: 1 },
                    { label: 'Swing to fixture', joints: { drive: 450, turn: 0, 'arm-j1': 0, 'arm-j2': 30, 'arm-j3': 45, 'arm-j4': 15, 'arm-j5': 0, 'arm-j6': 0 }, tool: 1 },
                    { label: 'Release', joints: { drive: 450, turn: 0, 'arm-j1': 0, 'arm-j2': 30, 'arm-j3': 45, 'arm-j4': 15, 'arm-j5': 0, 'arm-j6': 0 }, tool: 0 },
                    { label: 'Fold and return', joints: { drive: 0, turn: 0, 'arm-j1': 0, 'arm-j2': -30, 'arm-j3': 110, 'arm-j4': -80, 'arm-j5': 0, 'arm-j6': 0 }, tool: 0 },
                ],
            },
        ],
        toolAction: { on: 'Close / activate tool', off: 'Open / release tool' },
        sim: { payloadKg: 5, reachMm: 720, repeatabilityMm: 0.1, speedNote: 'Practice simulation: the arm only moves when the base is stopped.', massKg: 210, moveSeconds: 1.6 },
        learn: {
            definition: verified('A mobile manipulator combines a mobile base with a robot arm (the research lists mobile manipulators as an emerging category).', SRC.classes, SRC.mobility),
            purpose: inferred('One robot serves several stations: it drives to each and handles parts there, instead of an arm fixed at each station.', SRC.mobility),
            workingPrinciple: inferred('The base navigates to a station and stops; the arm then locates the station (often with a camera or reference marks, because the base parks with some error) and runs its task. Base and arm share one battery and a coordinating controller.', SRC.mobility, SRC.control),
            architecture: verified('Wheeled mobile base plus an articulated collaborative arm.', SRC.mobility, SRC.structure),
            dof: generic3('3 in the floor plane plus 6 arm joints.'),
            materials: AMR_LEARN.materials,
            actuation: verified('Electric wheel motors and electric joint drives with strain-wave gears.', SRC.actuation),
            sensors: verified('Base safety scanners and cameras, arm joint encoders and torque sensing; often a wrist camera.', SRC.sensing),
            controller: verified('Navigation computer for the base, robot controller for the arm, and a safety controller covering both.', SRC.control),
            advantages: ['One robot serves many stations', 'No fixed installation at each station', 'Combines transport and handling'],
            limitations: ['Parking accuracy needs vision or reference marks', 'Arm payload limited by base stability', 'Safety assessment covers both moving base and arm'],
            maintenance: ['Base: wheels, scanners and battery', 'Arm: joint modules and cabling', 'Re-check the station references'],
            commonFaults: ['Station position errors after parking', 'Battery capacity loss', 'Scanner window contamination'],
            industrialUsage: verified('An emerging category: machine tending, laboratories and kitting.', SRC.classes),
        },
        assembly: steps(all, [
            ...amrBaseSteps({ lift: false }),
            { component: 'arm-riser', on: 'top-cover', point: 'Front of the deck', orient: ['Arm mount on top', 'Upside down'], connect: conn([['mechanical', 'Bolt the riser through the deck to the chassis']]), explain: 'The riser must be bolted to the chassis, not just the cover, to carry the arm forces.', hint: 'Front of the deck.' },
            { component: 'arm-control-box', on: 'arm-riser', point: 'Inside the riser', orient: ['Connectors to the rear', 'To the front'], connect: conn([['electrical', 'Connect the DC supply from the vehicle battery'], ['data', 'Connect to the navigation computer and the safety controller']]), explain: 'The arm runs from the vehicle battery; the two safety systems are linked.', hint: 'Inside the riser.' },
            ...cobotArmSteps('arm-', 'arm-riser', 'Top of the riser'),
            { component: 'arm-base-cable', on: 'arm-base', point: 'Base connector to the control box', orient: ['Strain relief at the base', 'Cable pulled tight'], connect: conn([['electrical', 'Connect the base cable at both ends']]), explain: 'Carries power and the robot bus to the arm.', hint: 'Between the arm base and the control box.' },
            { component: 'parts-tray', on: 'top-cover', point: 'Rear of the deck', orient: ['Within the arm reach', 'Outside the reach'], connect: conn([['mechanical', 'Fix the tray to the deck']]), explain: 'The tray must be within the arm reach.', hint: 'Rear of the deck.' },
        ]),
        repairs: [
            actuatorFault({ id: 'r-arm-j2', joint: 'Arm J2 shoulder', faulty: 'arm-j2-housing', testJointId: 'arm-j2' }),
            batteryFault({ id: 'r-battery', joint: 'Battery', faulty: 'battery' }),
            sensorContamination({ id: 'r-scanner', joint: 'Rear scanner', faulty: 'scanner-rear', sensor: 'safety laser scanner', testJointId: 'drive' }),
            wheelWear({ id: 'r-wheel', joint: 'Drive wheels', faulty: 'wheel-right', testJointId: 'drive' }),
        ],
        customGroups: [
            { id: 'battery', label: 'Battery', kind: 'power', options: [{ id: 'standard', label: 'Standard pack', description: 'Practice simulation runtime 5 h with the arm working.' }, { id: 'extended', label: 'Extended pack', description: 'Practice simulation runtime 8 h.' }] },
            { id: 'drive', label: 'Arm size', kind: 'drive', options: [{ id: 'standard', label: 'Standard arm', description: 'Practice simulation payload 5 kg.', capacityKg: 5 }] },
            { id: 'sensors', label: 'Arm sensors', kind: 'sensors', multi: true, options: [{ id: 'camera', label: 'Wrist camera', description: 'Finds the station references after parking.' }, { id: 'ft', label: 'Force/torque sensor', description: 'For insertion tasks.', loadKg: 0.3 }] },
            { id: 'tool', label: 'End effector', kind: 'end-effector', options: COBOT_TOOLS.map(cobotToolOption) },
            { id: 'payload', label: 'Part', kind: 'module', options: [{ id: 'p1', label: 'Machined part, 1 kg', description: 'Practice simulation part.', loadKg: 1 }, { id: 'p3', label: 'Sample rack, 3 kg', description: 'Practice simulation part.', loadKg: 3 }, { id: 'p6', label: 'Housing, 6 kg', description: 'Practice simulation part.', loadKg: 6 }] },
        ],
        defaultConfig: { battery: 'extended', drive: 'standard', sensors: ['camera'], tool: 'parallel-gripper', payload: 'p1' },
        build: buildMobileManipulator,
        extraChannels: (ch) => diffWheels(ch, AMR.r, AMR.track),
        frontAzimuthDeg: 50,
    };
}

/* ---------------- AGV: autonomous pallet stacker ---------------- */

export function buildForkliftAgv(cfg: RobotConfig): SceneModel {
    const guidance = sel(cfg, 'guidance', 'laser');
    const high = sel(cfg, 'mast', 'standard') === 'high';
    const b = new RobotBuilder('Autonomous pallet stacker AGV');
    const v = b.group('vehicle', 'root', { label: 'AGV', motions: [{ kind: 'translate', axis: 'x', channel: 'vx' }, { kind: 'rotate', axis: 'y', channel: 'vyaw' }] });
    // Drive tower (rear, -X), forks point forward (+X... the forks lead when loading: they face -X here and the tower +X).
    const T = { L: 0.75, W: 0.8, H: 1.25 };
    const tower = b.group('tower', v, { at: [0.45, 0, 0], label: 'Drive tower' });
    b.part(tower, 'chassis', 'Drive tower frame', ext(roundedRect(T.L, T.W, 0.12), 0.35, [], 0.01), 'paint-dark', { at: [0, 0.07 + 0.175, 0] });
    const hood = b.group('hood', tower, { ex: [0.3, 0.3, 0], label: 'Hood' });
    b.part(hood, 'covers', 'Tower hood', ext(roundedRect(T.L - 0.02, T.W - 0.02, 0.12), T.H - 0.45, [], 0.015), 'paint-orange', { at: [0, 0.42 + (T.H - 0.45) / 2, 0], labelled: true });
    b.part(hood, 'covers', 'Hood top', box(T.L - 0.08, 0.02, T.W - 0.08), 'paint-dark', { at: [0, T.H - 0.02, 0] });
    b.part(hood, 'covers', 'Warning stripe', box(0.004, 0.08, T.W - 0.2), 'hazard-black', { at: [T.L / 2 - 0.004, 0.5, 0] });
    b.part(hood, 'covers', 'Operator panel', box(0.004, 0.14, 0.2), 'screen-blue', { at: [T.L / 2 + 0.003, 0.95, 0.15], behaviour: 'indicator' });
    // Steered drive wheel unit under the tower.
    const steer = b.group('steer', tower, { at: [0.05, 0, 0], label: 'Steer unit', motions: [{ kind: 'rotate', axis: 'y', channel: 'steer' }], ex: [0, -0.15, 0.4] });
    b.part(steer, 'steer-unit', 'Slewing ring', cyl(0.16, 0.04, 40), 'steel-dark', { at: [0, 0.27, 0] });
    servoMotor(b, steer, { motor: 'steer-unit' }, { at: [0.15, 0.3, 0], size: 0.07, length: 0.14, labelPrefix: 'Steer' });
    servoMotor(b, steer, { motor: 'traction-motor', brake: 'traction-motor', encoder: 'traction-encoder' }, { at: [0, 0.17, 0.08], rot: ALONG['+z'], size: 0.12, length: 0.2, labelPrefix: 'Traction' });
    b.part(steer, 'traction-motor', 'Traction gearbox', cyl(0.09, 0.08, 28), 'alu-dark', { at: [0, 0.13, 0.02], rot: ALONG['+z'] });
    const sw = b.group('steer-wheel', steer, { rot: [0, 90, 0], label: 'Drive wheel axle' });
    wheel(b, sw, 'drive-wheel', 'Drive wheel', { at: [0.07, 0.125, 0], r: 0.125, w: 0.08, channel: 'wd', tyre: 'tyre-pu' });
    // Stabiliser castors.
    for (const z of [-0.3, 0.3]) castor(b, tower, 'castors', { at: [0.25, 0, z], r: 0.045 });
    // Battery, controller, safety.
    block(b, tower, 'battery', 'Lithium-ion traction battery', 0.3, 0.32, 0.5, 'battery-pack', { at: [-0.18, 0.62, 0], radius: 0.01, ex: [0, 0, 0.8], labelled: true });
    block(b, tower, 'agv-controller', 'Vehicle controller', 0.2, 0.25, 0.08, 'alu-dark', { at: [0.18, 0.72, -0.28], ex: [0, 0, -0.6], behaviour: 'controller' });
    b.part(tower, 'safety-plc', 'Safety controller', box(0.1, 0.12, 0.06), 'safety-yellow', { at: [0.18, 0.95, -0.3], ex: [0, 0, -0.6], behaviour: 'controller' });
    b.part(tower, 'motor-drives', 'Traction and steer drives', box(0.2, 0.14, 0.06), 'plastic-black', { at: [0.18, 0.5, -0.3], ex: [0, 0, -0.6], behaviour: 'controller' });
    lidar(b, tower, 'scanner-rear', 'Rear safety laser scanner', { at: [T.L / 2 + 0.02, 0.12, 0], rot: [0, 0, -90], r: 0.05, safety: true });
    for (const z of [-T.W / 2 + 0.06, T.W / 2 - 0.06]) {
        b.part(tower, 'estops', 'Emergency stop collar', cyl(0.03, 0.012, 20), 'safety-yellow', { at: [T.L / 2 - 0.06, T.H + 0.006, z] });
        b.part(tower, 'estops', 'Emergency stop button', lathe(solidProfile([[0.024, 0], [0.024, 0.014], [0.015, 0.025]]), 20), 'estop-red', { at: [T.L / 2 - 0.06, T.H + 0.012, z], behaviour: 'controller' });
    }
    b.part(tower, 'warning-light', 'Rotating warning beacon', cyl(0.04, 0.09, 24), 'led-amber', { at: [-0.2, T.H + 0.035, T.W / 2 - 0.1], behaviour: 'indicator' });
    b.part(tower, 'warning-light', 'Blue spot projector', cyl(0.03, 0.05, 16), 'led-blue', { at: [T.L / 2 - 0.03, 0.4, T.W / 2 - 0.08], rot: ALONG['+x'], behaviour: 'indicator' });
    // Mast (at the front of the tower, -X side) with lift carriage and forks.
    const mH = high ? 2.6 : 2.0;
    const mast = b.group('mast', v, { at: [0.05, 0, 0], ex: [-0.3, 0, 0], label: 'Mast' });
    for (const z of [-0.3, 0.3]) {
        b.part(mast, 'mast', 'Outer mast upright', ext(roundedRect(0.08, 0.05, 0.005), mH, [], 0.002), 'paint-dark', { at: [0, 0.05 + mH / 2, z], labelled: z < 0 });
        b.part(mast, 'mast', 'Mast guide channel', box(0.02, mH - 0.1, 0.03), 'steel', { at: [-0.05, mH / 2, z] });
    }
    b.part(mast, 'mast', 'Mast cross tie', box(0.06, 0.06, 0.66), 'paint-dark', { at: [0, mH + 0.02, 0] });
    b.part(mast, 'mast', 'Mast cross tie', box(0.06, 0.06, 0.66), 'paint-dark', { at: [0, 0.9, 0] });
    b.part(mast, 'lift-cylinder', 'Hydraulic lift cylinder', cyl(0.035, mH * 0.85, 24), 'chrome', { at: [0.02, mH * 0.45, 0] });
    b.part(mast, 'lift-cylinder', 'Hydraulic power unit', box(0.18, 0.16, 0.2), 'paint-blue', { at: [0.25, 0.2, 0.15], ex: [0.3, 0, 0.3] });
    cableRun(b, mast, 'lift-cylinder', 'Hydraulic hose', [[0.25, 0.28, 0.15], [0.12, 0.2, 0.05], [0.04, 0.12, 0]], 0.01, 'cable-black');
    for (const z of [-0.18, 0.18]) b.part(mast, 'lift-chain', 'Lift chain', box(0.015, mH * 0.8, 0.02), 'black-oxide', { at: [-0.03, mH * 0.5, z] });
    b.part(mast, 'lift-chain', 'Chain sheave', cyl(0.04, 0.42, 24), 'steel', { at: [-0.01, mH * 0.92, 0], rot: ALONG['+z'] });
    if (guidance === 'laser') {
        b.part(mast, 'nav-laser', 'Navigation laser post', cyl(0.025, 0.25, 16), 'alu', { at: [0, mH + 0.17, 0] });
        lidar(b, mast, 'nav-laser', 'Reflector navigation laser', { at: [0, mH + 0.3, 0], r: 0.055 });
    }
    // Lift carriage and forks, moving up by 'flift'.
    const car = b.group('carriage', mast, { label: 'Fork carriage', motions: [{ kind: 'translate', axis: 'y', channel: 'flift' }] });
    b.part(car, 'fork-carriage', 'Fork carriage plate', box(0.05, 0.4, 0.72), 'paint-dark', { at: [-0.09, 0.3, 0] });
    b.part(car, 'fork-carriage', 'Load backrest', box(0.03, 0.5, 0.72), 'paint-dark', { at: [-0.09, 0.75, 0] });
    for (let i = 0; i < 5; i += 1) b.part(car, 'fork-carriage', 'Backrest bar', box(0.02, 0.48, 0.02), 'steel-dark', { at: [-0.11, 0.75, -0.3 + i * 0.15] });
    for (const z of [-0.22, 0.22]) {
        b.part(car, 'forks', 'Fork tine', box(1.15, 0.06, 0.16), 'steel-dark', { at: [-0.7, 0.13, z], labelled: z < 0 });
        b.part(car, 'forks', 'Fork shank', box(0.05, 0.3, 0.16), 'steel-dark', { at: [-0.13, 0.25, z] });
        b.part(car, 'fork-sensors', 'Fork tip sensor', box(0.03, 0.02, 0.05), 'plastic-black', { at: [-1.25, 0.15, z], behaviour: 'sensor' });
    }
    b.part(car, 'fork-sensors', 'Pallet-present sensor', box(0.03, 0.05, 0.05), 'safety-yellow', { at: [-0.13, 0.22, 0], behaviour: 'sensor' });
    // Base legs with load wheels (stay on the floor).
    for (const z of [-0.22, 0.22]) {
        b.part(v, 'base-legs', 'Base leg', box(1.1, 0.07, 0.15), 'paint-dark', { at: [-0.55, 0.06, z] });
        const lw = b.group(b.uid('lw'), v, { at: [-1.0, 0.04, z], rot: [0, 90, 0], label: 'Load wheel' });
        wheel(b, lw, 'load-wheels', 'Load wheel', { at: [0, 0, 0], r: 0.04, w: 0.07, channel: 'wl', tyre: 'tyre-pu' });
    }
    lidar(b, v, 'scanner-front', 'Front safety scanner (fork side)', { at: [-0.05, 0.06, 0], rot: [0, 0, 90], r: 0.04, safety: true });
    if (guidance === 'magnetic') b.part(v, 'guidance-sensor', 'Magnetic tape guidance sensor', box(0.06, 0.02, 0.3), 'plastic-black', { at: [0.25, 0.015, 0], behaviour: 'sensor' });
    // Pallet with load ahead and a floor tape or reflectors.
    const pal = b.group('pallet-load', 'root', { at: [-1.75, 0, 0], label: 'Pallet' });
    for (const z of [-0.5, 0, 0.5]) b.part(pal, 'site', 'Pallet block', box(1.2, 0.1, 0.1), 'pallet', { at: [0, 0.05, z] });
    b.part(pal, 'site', 'Pallet deck', box(1.2, 0.03, 1.1), 'pallet', { at: [0, 0.115, 0] });
    for (let i = 0; i < 2; i += 1) for (let j = 0; j < 2; j += 1) b.part(pal, 'site', 'Carton', box(0.55, 0.4, 0.5), 'carton', { at: [-0.28 + i * 0.56, 0.33, -0.26 + j * 0.52] });
    if (guidance === 'magnetic') b.part('root', 'site', 'Magnetic floor tape', box(4, 0.002, 0.05), 'hazard-black', { at: [-0.5, 0.001, 0] });
    else for (const [x, z] of [[-3, -2], [1.5, 2], [-1, 2.2]] as [number, number][]) b.part('root', 'site', 'Reflector post', cyl(0.04, 1.8, 16), 'safety-yellow', { at: [x, 0.9 + (high ? 0.6 : 0), z] });
    return b.model({ viewDistance: 6, target: [-0.2, 0.8, 0], provenance: platformProvenance('autonomous pallet stacker AGV with a steered drive wheel and lifting mast'), omissions: ['The mast is drawn as a single stage; real high masts telescope.', 'Hydraulic valves are inside the power unit and not drawn.'] });
}

export function makeForkliftAgv(): RobotModelSource {
    const all: ComponentDef[] = [
        assembly('robot', 'Pallet stacker AGV system', null, 'Vehicle, mast, guidance and site.'),
        assembly('truck', 'Vehicle', 'robot', 'Chassis, drive and power.'),
        compM('chassis', 'Drive tower frame', 'structure', 'truck', 'Carries the drive unit, battery and controls; counterweight for the load.', MAT.chassis),
        compM('base-legs', 'Base legs', 'structure', 'truck', 'Straddle legs under the forks with load wheels that carry the pallet weight.', { material: 'Welded steel.', evidence: 'Generic' }),
        compM('covers', 'Hood and covers', 'structure', 'truck', 'Protect the drive tower; carry the operator panel.', { material: 'Painted sheet steel.', evidence: 'Generic' }),
        assembly('drive', 'Drive and steering', 'truck', 'Steered drive wheel and support wheels.'),
        compM('steer-unit', 'Steer unit', 'actuator', 'drive', 'Turns the whole drive wheel unit on a slewing ring to steer.', MAT.motor, { partRef: 'servo-motor' }),
        compM('traction-motor', 'Traction motor and brake', 'actuator', 'drive', 'Drives the wheel through a gearbox; spring-applied brake.', MAT.motor, { partRef: 'servo-motor', specs: [practice('Rated power', '1.5 kW')] }),
        compM('traction-encoder', 'Traction encoder', 'sensor', 'traction-motor', 'Speed and odometry.', MAT.encoder, { partRef: 'wheel-encoder' }),
        compM('drive-wheel', 'Drive wheel', 'mobility', 'drive', 'Polyurethane drive and steer wheel.', MAT.tyre),
        compM('castors', 'Stabiliser castors', 'mobility', 'drive', 'Keep the tower level.', { material: 'Steel fork and PU wheel.', evidence: 'Generic' }),
        compM('load-wheels', 'Load wheels', 'mobility', 'drive', 'Carry the pallet weight at the leg tips.', MAT.tyre),
        assembly('lift', 'Lifting mast', 'robot', 'Mast, hydraulics, carriage and forks.'),
        compM('mast', 'Mast', 'structure', 'lift', 'Upright channels that guide the fork carriage.', { material: 'Rolled steel sections.', evidence: 'Generic' }),
        compM('lift-cylinder', 'Hydraulic lift cylinder and power unit', 'actuator', 'lift', 'Pump, valves and cylinder lift the carriage.', { material: 'Chrome-plated rod, steel cylinder, hydraulic oil.', evidence: 'Generic' }, { partRef: 'linear-actuator' }),
        compM('lift-chain', 'Lift chains and sheave', 'transmission', 'lift', 'Double the carriage stroke relative to the cylinder.', { material: 'Steel leaf chain.', evidence: 'Generic' }),
        compM('fork-carriage', 'Fork carriage and backrest', 'structure', 'lift', 'Carries the forks up the mast.', { material: 'Welded steel.', evidence: 'Generic' }),
        compM('forks', 'Forks', 'end-effector', 'lift', 'Enter the pallet openings and lift it.', { material: 'Forged steel.', evidence: 'Generic' }),
        compM('fork-sensors', 'Fork sensors', 'sensor', 'lift', 'Fork tip obstacle sensors and pallet-present sensor.', { material: 'Plastic housings, optical or inductive sensors.', evidence: 'Generic' }, { partRef: 'ultrasonic-sensor' }),
        assembly('power-control', 'Power and control', 'robot', 'Battery, controllers and safety.'),
        compM('battery', 'Traction battery', 'power', 'power-control', 'Powers traction, steering and hydraulics.', MAT.battery, { partRef: 'battery-and-bms', specs: [practice('Capacity', '24 V, 200 Ah')] }),
        compM('agv-controller', 'Vehicle controller', 'controller', 'power-control', 'Follows the programmed path and runs the lift sequence; talks to the fleet manager.', MAT.electronics, { partRef: 'mobile-robot-controller' }),
        compM('motor-drives', 'Traction, steer and pump drives', 'controller', 'power-control', 'Power stages for the motors.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        compM('safety-plc', 'Safety controller', 'safety', 'power-control', 'Switches scanner fields with speed and steering; stops safely.', MAT.electronics, { partRef: 'safety-plc' }),
        compM('scanner-rear', 'Tower-side safety scanner', 'safety', 'power-control', 'Protects in the drive direction.', { material: 'Die-cast housing, optical window.', evidence: 'Generic' }, { partRef: 'safety-laser-scanner' }),
        compM('scanner-front', 'Fork-side safety scanner', 'safety', 'power-control', 'Low scanner between the legs protects when driving forks-first.', { material: 'Die-cast housing, optical window.', evidence: 'Generic' }, { partRef: 'safety-laser-scanner' }),
        compM('estops', 'Emergency stops', 'safety', 'power-control', 'On both sides of the tower.', { material: 'Push buttons with safety contacts.', evidence: 'Generic' }, { partRef: 'emergency-stop' }),
        compM('warning-light', 'Beacon and blue spot', 'safety', 'power-control', 'Warn people that the vehicle is moving.', { material: 'LED lamps.', evidence: 'Generic' }),
        assembly('guidance', 'Guidance', 'robot', 'How the AGV follows its fixed paths.'),
        compM('nav-laser', 'Reflector navigation laser', 'sensor', 'guidance', 'Measures angles to reflectors on the walls to locate the vehicle on its programmed paths.', { material: 'Rotating laser head.', evidence: 'Generic' }, { partRef: 'navigation-sensors' }),
        compM('guidance-sensor', 'Magnetic tape sensor', 'sensor', 'guidance', 'Follows magnetic tape on the floor.', { material: 'Hall-effect sensor array.', evidence: 'Generic' }, { partRef: 'navigation-sensors' }),
        comp('site', 'Pallet and guidance infrastructure', 'structure', 'robot', 'Pallet, reflectors or floor tape.', { material: 'Wooden pallet, cartons, reflectors.', fixture: true }),
    ];
    const comps = (cfg: RobotConfig) => all.filter((c) => (sel(cfg, 'guidance', 'laser') === 'laser' ? c.id !== 'guidance-sensor' : c.id !== 'nav-laser'));
    return {
        id: 'agv-pallet-stacker',
        familyId: 'fam-agv',
        name: 'Autonomous Pallet Stacker AGV',
        genericLabel: 'Generic pallet stacker AGV: steered drive wheel, hydraulic mast, reflector or tape guidance',
        description: 'A driverless pallet truck that follows programmed paths, picks pallets with its forks and lifts them onto conveyors or racks.',
        applications: ['Pallet transport between production and warehouse', 'Conveyor and rack loading', 'End-of-line pallet removal'],
        characteristics: ['Fixed paths: reflector laser or magnetic tape', 'Steered single drive wheel', 'Hydraulic lifting mast', 'Practice simulation load 1200 kg'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['warehousing-and-logistics', 'food-and-beverage', 'automotive-manufacturing', 'general-manufacturing'],
        applicationIds: ['app-mobile-material-transport', 'app-material-handling', 'app-palletising'],
        classificationId: 'autonomous-forklifts',
        components: comps({ guidance: 'laser' }),
        componentsFor: comps,
        joints: [
            { id: 'drive', name: 'Travel', type: 'prismatic', channel: 'vx', min: -1500, max: 1500, home: 0, componentIds: ['traction-motor', 'drive-wheel'], description: 'Drives along the programmed path (Practice simulation).' },
            { id: 'turn', name: 'Heading', type: 'revolute', channel: 'vyaw', min: -90, max: 90, home: 0, componentIds: ['steer-unit'], description: 'Vehicle heading on the path.' },
            { id: 'steer', name: 'Steer angle', type: 'revolute', channel: 'steer', min: -90, max: 90, home: 0, componentIds: ['steer-unit'], description: 'Angle of the drive wheel unit.' },
            { id: 'lift', name: 'Fork lift', type: 'prismatic', channel: 'flift', min: 0, max: 1500, home: 0, componentIds: ['lift-cylinder', 'fork-carriage', 'forks'], description: 'Raises the forks.' },
        ],
        sequences: [
            {
                id: 'pick-pallet',
                name: 'Pick a pallet and lift it',
                description: 'Drives forks-first into the pallet, lifts it, reverses out and raises it to conveyor height.',
                poses: [
                    { label: 'Approach', joints: { drive: 0, turn: 0, steer: 0, lift: 0 } },
                    { label: 'Forks in', joints: { drive: -700, turn: 0, steer: 0, lift: 0 } },
                    { label: 'Lift pallet', joints: { drive: -700, turn: 0, steer: 0, lift: 120 } },
                    { label: 'Reverse out', joints: { drive: 200, turn: 0, steer: 0, lift: 120 } },
                    { label: 'Steer', joints: { drive: 200, turn: 0, steer: 60, lift: 120 } },
                    { label: 'Turn', joints: { drive: 200, turn: 60, steer: 60, lift: 120 } },
                    { label: 'Raise to conveyor', joints: { drive: 200, turn: 60, steer: 0, lift: 800 } },
                    { label: 'Lower', joints: { drive: 200, turn: 0, steer: 0, lift: 0 } },
                ],
            },
        ],
        sim: { payloadKg: 1200, reachMm: 0, speedNote: 'Practice simulation: 1.2 m/s empty, slower loaded and when lifting.', massKg: 1100, moveSeconds: 2 },
        learn: {
            definition: verified('An automated guided vehicle follows fixed paths defined by wires, tape, reflectors or markers.', SRC.mobility, SRC.domains),
            purpose: verified('Repetitive pallet and load transport along defined routes; automated forklifts are an important AGV variant.', SRC.mobility, SRC.classes),
            workingPrinciple: inferred('The vehicle locates itself on its programmed path (here by measuring the angles to wall reflectors, or by following floor tape), steers the drive wheel to stay on the path, and stops at pick and drop positions where the hydraulic mast lifts the forks. Safety scanners switch their fields with speed and steering.', SRC.mobility, SRC.sensing),
            architecture: verified('Wheeled vehicle with a lifting mast: tricycle layout with one steered drive wheel.', SRC.mobility),
            dof: generic3('Floor motion along the path, steering, and the fork lift.'),
            materials: inferred('Welded steel chassis and mast, forged forks, polyurethane wheels, lithium-ion or lead-acid traction battery.', SRC.materials),
            actuation: verified('Electric traction and steering; hydraulic lift.', SRC.actuation, SRC.mobility),
            sensors: verified('Navigation laser or tape sensor, safety scanners, fork sensors, encoders.', SRC.sensing),
            controller: verified('Vehicle controller with a fleet manager that assigns transport orders.', SRC.control),
            advantages: ['Predictable, repeatable routes', 'Handles heavy pallets', 'Mature technology'],
            limitations: ['Route changes need infrastructure or reprogramming', 'Stops (rather than re-plans) at obstacles', 'Needs good floors and clear aisles'],
            maintenance: ['Hydraulic oil and hoses', 'Lift chains: lubrication and elongation check', 'Drive wheel tread and brake'],
            commonFaults: ['Lift chain wear', 'Hydraulic leaks causing load drift', 'Navigation errors from dirty or moved reflectors'],
            industrialUsage: verified('Warehousing, production logistics, food and beverage.', SRC.mobility, SRC.applications),
        },
        assembly: steps(all, [
            { component: 'chassis', on: null, point: 'Assembly stand', orient: ['Mast face towards the legs', 'Reversed'], connect: conn([['mechanical', 'Set the frame level on the stand']]), explain: 'The drive tower frame carries everything and balances the load.', hint: 'Start with the frame.' },
            { component: 'base-legs', on: 'chassis', point: 'Front of the frame', orient: ['Legs forward, parallel', 'Splayed'], connect: conn([['mechanical', 'Bolt the legs to the frame']]), explain: 'The legs go under the pallet and carry its weight on the load wheels.', hint: 'They point forward.' },
            { component: 'load-wheels', on: 'base-legs', point: 'Leg tips', orient: ['Axle across the leg', 'Along the leg'], connect: conn([['mechanical', 'Fit the wheels and axles']]), explain: 'The load wheels carry the pallet.', hint: 'At the leg tips.' },
            { component: 'steer-unit', on: 'chassis', point: 'Slewing ring under the tower', orient: ['Steer motor above the ring', 'Below'], connect: conn([['mechanical', 'Bolt the slewing ring'], ['electrical', 'Connect the steer motor'], ['feedback', 'Connect the steer angle sensor']]), explain: 'The whole drive unit turns on the ring to steer.', hint: 'Under the tower.' },
            { component: 'traction-motor', with: ['traction-encoder'], on: 'steer-unit', point: 'Drive unit', orient: ['Gearbox on the wheel side', 'Reversed'], connect: conn([['mechanical', 'Fit the motor and gearbox'], ['electrical', 'Connect power and brake'], ['feedback', 'Connect the encoder']]), explain: 'Drives the wheel; the brake holds the vehicle.', hint: 'In the steer unit.' },
            { component: 'drive-wheel', on: 'traction-motor', point: 'Gearbox output', orient: ['Tread centred', 'Hub reversed'], connect: conn([['mechanical', 'Fit and torque the wheel']]), explain: 'Single steered drive wheel.', hint: 'On the gearbox.' },
            { component: 'castors', on: 'chassis', point: 'Either side of the drive wheel', orient: ['Swivel axis vertical', 'Tilted'], connect: conn([['mechanical', 'Fit and set the spring preload']]), explain: 'Stabilise the tower without lifting the drive wheel.', hint: 'Beside the drive wheel.' },
            { component: 'mast', on: 'chassis', point: 'Front face of the tower', orient: ['Uprights vertical', 'Leaning'], connect: conn([['mechanical', 'Bolt the mast and check it is plumb']]), explain: 'The mast guides the fork carriage.', hint: 'Front of the tower.' },
            { component: 'lift-cylinder', on: 'mast', point: 'Between the uprights', orient: ['Rod up', 'Rod down'], connect: conn([['mechanical', 'Pin the cylinder'], ['pneumatic', 'Connect the hydraulic hose to the power unit'], ['electrical', 'Connect the pump motor']]), explain: 'The cylinder lifts the carriage through the chains.', hint: 'Inside the mast.' },
            { component: 'fork-carriage', on: 'mast', point: 'Mast guide channels', orient: ['Backrest up', 'Upside down'], connect: conn([['mechanical', 'Fit the carriage rollers in the channels']]), explain: 'Rollers run in the mast channels.', hint: 'In the mast.' },
            { component: 'lift-chain', on: 'fork-carriage', point: 'Carriage to mast anchor over the sheave', orient: ['Over the sheave', 'Under the sheave'], connect: conn([['mechanical', 'Fit the chains and set equal tension']]), explain: 'The chains double the cylinder stroke; equal tension keeps the forks level.', hint: 'Over the sheave.' },
            { component: 'forks', on: 'fork-carriage', point: 'Carriage bar', orient: ['Tines horizontal, tips forward', 'Tips back'], connect: conn([['mechanical', 'Hang and lock the forks at the pallet width']]), explain: 'Fork spacing matches the pallet openings.', hint: 'On the carriage.' },
            { component: 'fork-sensors', on: 'forks', point: 'Fork tips and backrest', orient: ['Facing along the forks', 'Facing up'], connect: conn([['electrical', 'Connect to the vehicle controller']]), explain: 'Detect obstacles at the tips and confirm the pallet is fully on the forks.', hint: 'Tips and heel.' },
            { component: 'battery', on: 'chassis', point: 'Battery compartment', orient: ['Terminals to the controller side', 'Reversed'], connect: conn([['mechanical', 'Secure the battery'], ['electrical', 'Connect the main plug (key off)']]), explain: 'Sits low in the tower as part of the counterweight.', hint: 'In the tower.' },
            { component: 'motor-drives', on: 'chassis', point: 'Electrical panel', orient: ['Heat sink to the airflow', 'Blocked'], connect: conn([['electrical', 'Connect battery and motor outputs']]), explain: 'Power stages for traction, steer and pump.', hint: 'Electrical panel.' },
            { component: 'agv-controller', on: 'chassis', point: 'Electrical panel', orient: ['Connectors down', 'Up'], connect: conn([['electrical', 'Connect 24 V'], ['data', 'Connect the drives, navigation and the fleet radio']]), explain: 'Follows the path and runs the lift sequence.', hint: 'Electrical panel.' },
            { component: 'safety-plc', on: 'chassis', point: 'Electrical panel', orient: ['Upright', 'Sideways'], connect: conn([['electrical', 'Wire the emergency stops and safe torque off on two channels'], ['data', 'Connect both scanners']]), explain: 'Field switching with speed and steering is set here.', hint: 'Electrical panel.' },
            { component: 'scanner-rear', on: 'chassis', point: 'Tower front, low', orient: ['Window outward, level', 'Tilted up'], connect: conn([['data', 'Connect to the safety controller']]), explain: 'Protects in the tower-first direction.', hint: 'Low on the tower.' },
            { component: 'scanner-front', on: 'base-legs', point: 'Between the legs, low', orient: ['Window towards the forks, level', 'Upwards'], connect: conn([['data', 'Connect to the safety controller']]), explain: 'Protects when driving forks-first.', hint: 'Between the legs.' },
            { component: 'nav-laser', on: 'mast', point: 'Top of the mast', orient: ['Level, clear view all round', 'Tilted'], connect: conn([['data', 'Connect to the vehicle controller'], ['electrical', 'Connect 24 V']]), explain: 'Sits high to see the reflectors over loads and people.', hint: 'Top of the mast.' },
            { component: 'guidance-sensor', on: 'chassis', point: 'Under the tower, centred', orient: ['Sensor face down over the tape', 'Face up'], connect: conn([['data', 'Connect to the vehicle controller']]), explain: 'Reads the magnetic tape just above the floor.', hint: 'Under the vehicle.' },
            { component: 'covers', on: 'chassis', point: 'Over the tower', orient: ['Panel towards the operator side', 'Reversed'], connect: conn([['mechanical', 'Fit the hood'], ['electrical', 'Connect the operator panel']]), explain: 'Protects the drive tower.', hint: 'Over the tower.' },
            { component: 'estops', on: 'covers', point: 'Both sides of the hood', orient: ['Button up', 'Hidden'], connect: conn([['electrical', 'Wire to the safety controller']]), explain: 'Reachable from both sides.', hint: 'On the hood.' },
            { component: 'warning-light', on: 'covers', point: 'Top and front of the hood', orient: ['Visible from all sides', 'Hidden'], connect: conn([['electrical', 'Connect to the controller outputs']]), explain: 'Beacon and blue spot warn people.', hint: 'On the hood.' },
        ]),
        repairs: [
            { ...wheelWear({ id: 'r-wheel', joint: 'Drive wheel', faulty: 'drive-wheel', testJointId: 'drive' }) },
            sensorContamination({ id: 'r-nav', joint: 'Navigation laser', faulty: 'nav-laser', sensor: 'navigation laser', testJointId: 'drive' }),
            cableFault({ id: 'r-hose', joint: 'Lift', faulty: 'lift-cylinder', cable: 'hydraulic hose and seals', testJointId: 'lift' }),
            batteryFault({ id: 'r-battery', joint: 'Battery', faulty: 'battery' }),
        ],
        customGroups: [
            { id: 'guidance', label: 'Guidance', kind: 'sensors', options: [{ id: 'laser', label: 'Reflector laser navigation', description: 'Reflectors on walls and posts; paths are virtual.' }, { id: 'magnetic', label: 'Magnetic tape', description: 'Tape on the floor; cheapest, least flexible.' }] },
            { id: 'mast', label: 'Mast', kind: 'links', options: [{ id: 'standard', label: 'Standard mast (1.5 m lift)', description: 'Conveyor and floor-level racks.', capacityKg: 1200 }, { id: 'high', label: 'High mast', description: 'Higher racks; less capacity at height.', capacityKg: 1000, reachMm: 600 }] },
            { id: 'battery', label: 'Battery', kind: 'power', options: [{ id: 'li', label: 'Lithium-ion', description: 'Opportunity charging.' }, { id: 'lead', label: 'Lead-acid', description: 'Heavier; battery exchange.' }] },
            { id: 'payload', label: 'Load', kind: 'module', options: [{ id: 'p600', label: 'Pallet, 600 kg', description: 'Practice simulation load.', loadKg: 600 }, { id: 'p1000', label: 'Pallet, 1000 kg', description: 'Practice simulation load.', loadKg: 1000 }, { id: 'p1500', label: 'Pallet, 1500 kg', description: 'Practice simulation load.', loadKg: 1500 }] },
        ],
        defaultConfig: { guidance: 'laser', mast: 'standard', battery: 'li', payload: 'p600' },
        build: buildForkliftAgv,
        extraChannels: (ch) => ({ wd: (ch.vx ?? 0) / 0.125, wl: (ch.vx ?? 0) / 0.04 }),
        frontAzimuthDeg: 30,
    };
}

/* ---------------- Tracked inspection robot ---------------- */

/** Points around a track loop: two sprocket arcs joined by straight runs (in the XY plane). */
function trackLoop(L: number, r: number, n: number): [number, number, number][] {
    // Returns [x, y, angle] samples evenly spaced along the loop.
    const per = 2 * L + 2 * Math.PI * r;
    const out: [number, number, number][] = [];
    for (let i = 0; i < n; i += 1) {
        let s = (i / n) * per;
        if (s < L) { out.push([-L / 2 + s, -r, 0]); continue; }
        s -= L;
        if (s < Math.PI * r) { const a = -Math.PI / 2 + s / r; out.push([L / 2 + r * Math.cos(a), r * Math.sin(a), a + Math.PI / 2]); continue; }
        s -= Math.PI * r;
        if (s < L) { out.push([L / 2 - s, r, Math.PI]); continue; }
        s -= L;
        const a = Math.PI / 2 + s / r;
        out.push([-L / 2 + r * Math.cos(a), r * Math.sin(a), a + Math.PI / 2]);
    }
    return out;
}

export function buildTracked(cfg: RobotConfig): SceneModel {
    const sensors = multi(cfg, 'sensors');
    const b = new RobotBuilder('Tracked inspection robot');
    const v = vehicle(b, 'Tracked robot');
    const L = 0.62;
    const R = 0.1;
    const track = 0.5;
    // Hull.
    const hull = b.group('hull', v, { at: [0, R + 0.02, 0], label: 'Hull' });
    b.part(hull, 'hull', 'Sealed hull', ext(roundedRect(L + 0.1, 0.34, 0.04), 0.16, [], 0.01), 'paint-dark', { at: [0, 0.02, 0], labelled: true });
    const lid = b.group('lid', hull, { ex: [0, 0.3, 0], label: 'Hull lid' });
    b.part(lid, 'hull-lid', 'Hull lid', box(L + 0.06, 0.02, 0.32), 'paint-yellow', { at: [0, 0.11, 0] });
    for (const x of [-0.25, 0.25]) for (const z of [-0.13, 0.13]) b.part(lid, 'hull-lid', 'Lid screw', cyl(0.008, 0.006, 10), 'steel', { at: [x, 0.123, z] });
    b.part(lid, 'hull-lid', 'Radio antenna', cyl(0.006, 0.3, 8), 'plastic-black', { at: [-0.3, 0.27, 0.12] });
    b.part(lid, 'hull-lid', 'Antenna base', cyl(0.018, 0.03, 16), 'plastic-black', { at: [-0.3, 0.135, 0.12] });
    // Internals.
    block(b, hull, 'battery', 'Battery pack', 0.3, 0.09, 0.2, 'battery-pack', { at: [-0.1, 0.0, 0], radius: 0.01, ex: [0, 0.5, 0] });
    block(b, hull, 'controller', 'Robot computer and radio', 0.16, 0.05, 0.16, 'alu-dark', { at: [0.17, 0.02, 0], ex: [0, 0.45, 0], behaviour: 'controller' });
    b.part(hull, 'motor-drives', 'Track motor drives', box(0.1, 0.03, 0.12), 'pcb', { at: [0.17, 0.07, 0], ex: [0, 0.5, 0], behaviour: 'controller' });
    // Tracks on both sides.
    for (const side of [1, -1]) {
        const tz = (side * track) / 2;
        const tg = b.group(b.uid('track'), v, { at: [0, R, tz], ex: [0, 0, side * 0.25], label: side > 0 ? 'Left track' : 'Right track' });
        const tid = side > 0 ? 'track-left' : 'track-right';
        const did = side > 0 ? 'track-drive-left' : 'track-drive-right';
        b.part(tg, tid, 'Track side frame', box(L, 0.05, 0.02), 'steel-dark', { at: [0, 0, -side * 0.05] });
        // Drive sprocket (rear) and idler (front), with road wheels.
        const sp = b.group(b.uid('spr'), tg, { at: [-L / 2, 0, 0], label: 'Drive sprocket', motions: [{ kind: 'rotate', axis: 'z', channel: side > 0 ? 'wl' : 'wr', scale: -1 }] });
        b.part(sp, did, 'Drive sprocket', cyl(R * 0.85, 0.06, 12), 'black-oxide', { rot: [90, 0, 0], behaviour: 'rotating' });
        for (let i = 0; i < 10; i += 1) { const a = (i / 10) * Math.PI * 2; b.part(sp, did, 'Sprocket tooth', box(0.02, 0.025, 0.06), 'black-oxide', { at: [Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88, 0], rot: [0, 0, (a * 180) / Math.PI] }); }
        servoMotor(b, tg, { motor: did, encoder: did }, { at: [-L / 2, 0, -side * 0.06], rot: side > 0 ? ALONG['-z'] : ALONG['+z'], size: 0.07, length: 0.12, labelPrefix: side > 0 ? 'Left track' : 'Right track' });
        const id = b.group(b.uid('idl'), tg, { at: [L / 2, 0, 0], label: 'Idler', motions: [{ kind: 'rotate', axis: 'z', channel: side > 0 ? 'wl' : 'wr', scale: -1 }] });
        b.part(id, tid, 'Idler wheel', cyl(R * 0.85, 0.05, 28), 'alu-dark', { rot: [90, 0, 0], behaviour: 'rotating' });
        for (const x of [-L / 4, 0, L / 4]) b.part(tg, tid, 'Road wheel', cyl(R * 0.45, 0.05, 20), 'alu-dark', { at: [x, -R * 0.5, 0], rot: [90, 0, 0] });
        // Track pads around the loop.
        for (const [x, y, a] of trackLoop(L, R, 34)) b.part(tg, tid, 'Track pad', box(0.045, 0.014, 0.085), 'rubber', { at: [x, y, 0], rot: [0, 0, (a * 180) / Math.PI] });
    }
    // Pan-tilt sensor mast.
    const mast = b.group('mast', v, { at: [0.12, R + 0.15, 0], ex: [0, 0.6, 0], label: 'Sensor mast' });
    b.part(mast, 'mast', 'Mast base', cyl(0.05, 0.04, 28), 'alu-dark', { at: [0, 0.02, 0] });
    const up = b.group('mast-up', mast, { label: 'Mast tube', motions: [{ kind: 'translate', axis: 'y', channel: 'mz' }] });
    b.part(up, 'mast', 'Telescopic mast tube', cyl(0.025, 0.35, 20), 'alu-anodised', { at: [0, 0.2, 0] });
    const pan = b.group('pan', up, { at: [0, 0.38, 0], label: 'Pan', motions: [{ kind: 'rotate', axis: 'y', channel: 'pan' }] });
    block(b, pan, 'pan-tilt', 'Pan-tilt unit housing', 0.08, 0.06, 0.1, 'paint-dark', { at: [0, 0.03, 0], radius: 0.01 });
    const tilt = b.group('tilt', pan, { at: [0, 0.09, 0], label: 'Tilt', motions: [{ kind: 'rotate', axis: 'z', channel: 'tilt' }] });
    b.part(tilt, 'pan-tilt', 'Tilt yoke', box(0.02, 0.06, 0.18), 'paint-dark', { at: [0, 0, 0] });
    const head = b.group('head', tilt, { rot: [0, 90, 0], label: 'Sensor head' });
    camera(b, head, 'zoom-camera', 'Zoom camera', { at: [0.045, 0, 0.02], s: 0.05 });
    if (sensors.includes('thermal')) camera(b, head, 'thermal-camera', 'Thermal camera', { at: [-0.045, 0, 0.02], s: 0.045 });
    b.part(head, 'lights', 'LED floodlight', box(0.16, 0.02, 0.02), 'led-amber', { at: [0, 0.05, 0.05], behaviour: 'indicator' });
    if (sensors.includes('gas')) {
        b.part(v, 'gas-sensor', 'Gas detector', box(0.06, 0.06, 0.06), 'safety-yellow', { at: [-0.22, R + 0.17, -0.1], behaviour: 'sensor' });
        b.part(v, 'gas-sensor', 'Gas detector inlet', cyl(0.012, 0.03, 12), 'plastic-black', { at: [-0.22, R + 0.21, -0.1] });
    }
    if (sensors.includes('lidar')) lidar(b, v, 'nav-lidar', '3D lidar', { at: [-0.12, R + 0.15, 0.05], r: 0.04 });
    b.part(v, 'lights', 'Front driving lights', box(0.01, 0.025, 0.2), 'led-amber', { at: [L / 2 + 0.05, R + 0.04, 0], behaviour: 'indicator' });
    b.part(v, 'estops', 'Emergency stop button', lathe(solidProfile([[0.02, 0], [0.02, 0.012], [0.013, 0.02]]), 20), 'estop-red', { at: [-0.25, R + 0.155, -0.12], behaviour: 'controller' });
    // Site: a pipe rack and a gauge to inspect.
    b.part('root', 'site', 'Process pipe', cyl(0.08, 2.4, 28), 'steel', { at: [1.2, 0.6, -0.9], rot: ALONG['+x'] });
    b.part('root', 'site', 'Pipe support', box(0.08, 0.55, 0.08), 'paint-dark', { at: [0.6, 0.27, -0.9] });
    b.part('root', 'site', 'Pressure gauge', cyl(0.06, 0.02, 24), 'plastic-light', { at: [1.0, 0.6, -0.8], rot: [90, 0, 0] });
    b.part('root', 'site', 'Gauge glass', torus(0.06, 0.008), 'chrome', { at: [1.0, 0.6, -0.79] });
    void sphere;
    return b.model({ viewDistance: 2.4, target: [0.1, 0.3, 0], provenance: platformProvenance('tracked inspection robot with pan-tilt sensor mast'), omissions: ['Track pads are drawn without the inner guide teeth.', 'Suspension of the road wheels is not drawn.'] });
}

export function makeTracked(): RobotModelSource {
    const all: ComponentDef[] = [
        assembly('robot', 'Tracked inspection robot', null, 'Hull, tracks, sensor mast and payload sensors.'),
        assembly('platform', 'Tracked platform', 'robot', 'Hull, tracks and drives.'),
        compM('hull', 'Sealed hull', 'structure', 'platform', 'Waterproof box that carries the battery and electronics.', { material: 'Welded aluminium or steel; sealed for wet and dusty sites.', evidence: 'Inferred' }),
        compM('hull-lid', 'Hull lid with antenna', 'structure', 'platform', 'Sealed lid; carries the radio antenna.', { material: 'Painted aluminium with gasket.', evidence: 'Generic' }),
        compM('track-left', 'Left track (pads, idler, road wheels)', 'mobility', 'platform', 'Rubber track spreads the weight and climbs obstacles.', { material: 'Rubber pads on steel-reinforced belt; aluminium wheels.', evidence: 'Generic' }),
        compM('track-right', 'Right track (pads, idler, road wheels)', 'mobility', 'platform', 'Second track; skid steering by track speed difference.', { material: 'Rubber pads on steel-reinforced belt; aluminium wheels.', evidence: 'Generic' }),
        compM('track-drive-left', 'Left track drive (motor, gearbox, sprocket)', 'actuator', 'platform', 'Drives the left track sprocket.', MAT.motor, { partRef: 'bldc-motor' }),
        compM('track-drive-right', 'Right track drive (motor, gearbox, sprocket)', 'actuator', 'platform', 'Drives the right track sprocket.', MAT.motor, { partRef: 'bldc-motor' }),
        compM('battery', 'Battery pack', 'power', 'platform', 'Powers drives, computer and sensors.', MAT.battery, { partRef: 'battery-and-bms' }),
        compM('controller', 'Robot computer and radio', 'controller', 'platform', 'Teleoperation and autonomous route following; streams video and data.', MAT.electronics, { partRef: 'mobile-robot-controller' }),
        compM('motor-drives', 'Track motor drives', 'controller', 'platform', 'Power stage for the two track motors.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        compM('estops', 'Emergency stop', 'safety', 'platform', 'Local stop; the operator station has another.', { material: 'Push button with safety contacts.', evidence: 'Generic' }, { partRef: 'emergency-stop' }),
        compM('lights', 'Lights', 'sensor', 'platform', 'Driving lights and floodlight for dark areas.', { material: 'LED modules.', evidence: 'Generic' }),
        assembly('payload', 'Inspection payload', 'robot', 'Mast and sensors.'),
        compM('mast', 'Telescopic mast', 'structure', 'payload', 'Raises the sensor head to see over equipment.', { material: 'Anodised aluminium tube.', evidence: 'Generic' }, { partRef: 'linear-actuator' }),
        compM('pan-tilt', 'Pan-tilt unit', 'actuator', 'payload', 'Points the sensor head.', MAT.motor, { partRef: 'servo-motor' }),
        compM('zoom-camera', 'Zoom camera', 'sensor', 'payload', 'Reads gauges and inspects equipment.', { material: 'Sealed housing, glass window.', evidence: 'Generic' }, { partRef: '2d-camera' }),
        compM('thermal-camera', 'Thermal camera', 'sensor', 'payload', 'Finds hot spots on motors, bearings and electrical gear.', { material: 'Sealed housing, germanium window.', evidence: 'Generic' }, { partRef: '2d-camera' }),
        compM('gas-sensor', 'Gas detector', 'sensor', 'payload', 'Detects gas leaks along the route.', { material: 'Electrochemical or catalytic cells.', evidence: 'Generic' }),
        compM('nav-lidar', '3D lidar', 'sensor', 'payload', 'Maps the site for autonomous routes.', { material: 'Rotating laser head.', evidence: 'Generic' }, { partRef: 'lidar' }),
        comp('site', 'Inspection site', 'structure', 'robot', 'Pipe and gauge being inspected.', { material: 'Steel pipe.', fixture: true }),
    ];
    const comps = (cfg: RobotConfig) => {
        const s = multi(cfg, 'sensors');
        return all.filter((c) => !(c.id === 'thermal-camera' && !s.includes('thermal')) && !(c.id === 'gas-sensor' && !s.includes('gas')) && !(c.id === 'nav-lidar' && !s.includes('lidar')));
    };
    return {
        id: 'tracked-inspection',
        familyId: 'fam-specialised',
        name: 'Tracked Inspection Robot',
        genericLabel: 'Generic tracked inspection robot with telescopic pan-tilt sensor mast',
        description: 'A sealed tracked vehicle that carries cameras and gas sensors along inspection routes in plants, tunnels and hazardous areas.',
        applications: ['Routine plant inspection rounds', 'Gauge reading and thermal checks', 'Inspection in hazardous or confined areas'],
        characteristics: ['Skid-steered rubber tracks', 'Telescopic pan-tilt mast', 'Zoom, thermal and gas sensing', 'Teleoperated or autonomous routes'],
        provenance: 'Platform-created model',
        provenanceNote: 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.',
        industryIds: ['mining-and-inspection', 'research-and-development'],
        applicationIds: ['app-inspection-testing'],
        classificationId: 'inspection-robots',
        components: comps({ sensors: ['thermal', 'gas', 'lidar'] }),
        componentsFor: comps,
        joints: [
            { id: 'drive', name: 'Travel', type: 'prismatic', channel: 'vx', min: -1200, max: 1200, home: 0, componentIds: ['track-drive-left', 'track-drive-right'], description: 'Drives forward or back (Practice simulation).' },
            { id: 'turn', name: 'Heading', type: 'revolute', channel: 'vyaw', min: -180, max: 180, home: 0, componentIds: ['track-left', 'track-right'], description: 'Skid-steer turn on the spot.' },
            { id: 'mast', name: 'Mast height', type: 'prismatic', channel: 'mz', min: 0, max: 250, home: 0, componentIds: ['mast'], description: 'Raises the sensor head.' },
            { id: 'pan', name: 'Pan', type: 'revolute', channel: 'pan', min: -170, max: 170, home: 0, componentIds: ['pan-tilt'], description: 'Turns the sensor head.' },
            { id: 'tilt', name: 'Tilt', type: 'revolute', channel: 'tilt', min: -60, max: 60, home: 0, componentIds: ['pan-tilt'], description: 'Tilts the sensor head.' },
        ],
        sequences: [
            {
                id: 'gauge-round',
                name: 'Read a gauge',
                description: 'Drives to the pipe, raises the mast and points the camera at the gauge.',
                poses: [
                    { label: 'Start', joints: { drive: 0, turn: 0, mast: 0, pan: 0, tilt: 0 } },
                    { label: 'Drive', joints: { drive: 800, turn: 0, mast: 0, pan: 0, tilt: 0 } },
                    { label: 'Raise mast', joints: { drive: 800, turn: 0, mast: 250, pan: 0, tilt: 0 } },
                    { label: 'Point at gauge', joints: { drive: 800, turn: 0, mast: 250, pan: 70, tilt: 10 } },
                    { label: 'Scan pipe', joints: { drive: 800, turn: 0, mast: 250, pan: 110, tilt: 5 } },
                    { label: 'Stow', joints: { drive: 800, turn: 0, mast: 0, pan: 0, tilt: 0 } },
                    { label: 'Turn back', joints: { drive: 800, turn: 180, mast: 0, pan: 0, tilt: 0 } },
                ],
            },
        ],
        sim: { payloadKg: 15, reachMm: 0, speedNote: 'Practice simulation: 1 m/s maximum.', massKg: 60, moveSeconds: 1.6 },
        learn: {
            definition: verified('Inspection robots are service and specialised robots that carry sensors into places that are hard, slow or unsafe for people.', SRC.domains, SRC.classes),
            purpose: inferred('Regular, recorded inspection rounds: gauge readings, thermal images and gas measurements in plants, tunnels and hazardous areas.', SRC.applications),
            workingPrinciple: inferred('Two tracks driven at different speeds steer the robot (skid steering). An operator drives it remotely or it follows a recorded route; the mast raises the sensor head, which the pan-tilt unit points at each inspection point.', SRC.mobility),
            architecture: verified('Tracked mobile platform with a sensor payload.', SRC.mobility),
            dof: generic3('Floor motion and heading, plus mast, pan and tilt.'),
            materials: inferred('Sealed aluminium or steel hull, rubber tracks; for explosive atmospheres, certified enclosures.', SRC.materials),
            actuation: verified('Electric track motors; small electric pan-tilt actuators.', SRC.actuation),
            sensors: verified('Cameras (visual and thermal), gas detectors, lidar.', SRC.sensing),
            controller: verified('On-board computer with radio link to the operator station.', SRC.control),
            advantages: ['Keeps people out of hazardous areas', 'Repeatable, recorded inspections', 'Tracks handle rough ground and steps'],
            limitations: ['Skid steering wears tracks and floors', 'Radio range in steel structures', 'Hazardous-area certification adds cost'],
            maintenance: ['Track tension and pad wear', 'Seal and gasket checks', 'Clean the camera windows'],
            commonFaults: ['Thrown or worn tracks', 'Water ingress at seals', 'Dirty camera windows'],
            industrialUsage: verified('Inspection in industrial and hazardous environments.', SRC.applications, SRC.classes),
        },
        assembly: steps(all, [
            { component: 'hull', on: null, point: 'Assembly stand', orient: ['Mast mount at the front', 'Reversed'], connect: conn([['mechanical', 'Set the hull on the stand']]), explain: 'The sealed hull carries everything.', hint: 'Start with the hull.' },
            { component: 'track-drive-left', on: 'hull', point: 'Left rear drive housing', orient: ['Sprocket outboard', 'Inboard'], connect: conn([['mechanical', 'Bolt the motor and sprocket'], ['electrical', 'Connect motor power through the sealed gland'], ['feedback', 'Connect the encoder']]), explain: 'Rear sprockets drive the tracks.', hint: 'Left rear.' },
            { component: 'track-drive-right', on: 'hull', point: 'Right rear drive housing', orient: ['Sprocket outboard', 'Inboard'], connect: conn([['mechanical', 'Bolt the motor and sprocket'], ['electrical', 'Connect motor power through the gland'], ['feedback', 'Connect the encoder']]), explain: 'Skid steering: each track has its own drive.', hint: 'Right rear.' },
            { component: 'track-left', on: 'track-drive-left', point: 'Over the sprocket, road wheels and idler', orient: ['Pads facing out', 'Pads facing in'], connect: conn([['mechanical', 'Fit the track and set the idler tension']]), explain: 'Correct tension keeps the track on the sprocket.', hint: 'Left side.' },
            { component: 'track-right', on: 'track-drive-right', point: 'Over the sprocket, road wheels and idler', orient: ['Pads facing out', 'Pads facing in'], connect: conn([['mechanical', 'Fit the track and set the idler tension']]), explain: 'Both tracks at the same tension.', hint: 'Right side.' },
            { component: 'battery', on: 'hull', point: 'Battery cradle', orient: ['Terminals to the electronics', 'Reversed'], connect: conn([['mechanical', 'Strap the battery'], ['electrical', 'Connect the main fuse and power']]), explain: 'Low in the hull for stability.', hint: 'Inside the hull.' },
            { component: 'motor-drives', on: 'hull', point: 'Electronics tray', orient: ['Upright', 'Inverted'], connect: conn([['electrical', 'Connect power and motor outputs']]), explain: 'Power stage for both tracks.', hint: 'Electronics tray.' },
            { component: 'controller', on: 'hull', point: 'Electronics tray', orient: ['Connectors to the glands', 'Away'], connect: conn([['electrical', 'Connect 12/24 V'], ['data', 'Connect drives, cameras and sensors']]), explain: 'Streams video and data to the operator.', hint: 'Electronics tray.' },
            { component: 'estops', on: 'hull', point: 'Rear deck', orient: ['Button up', 'Hidden'], connect: conn([['electrical', 'Wire to the drive enable']]), explain: 'Local stop.', hint: 'On the deck.' },
            { component: 'hull-lid', on: 'hull', point: 'Over the hull', orient: ['Gasket seated all round', 'Gasket pinched'], connect: conn([['mechanical', 'Torque the lid screws evenly'], ['data', 'Connect the antenna']]), explain: 'An evenly seated gasket keeps water and dust out.', hint: 'On top of the hull.' },
            { component: 'mast', on: 'hull-lid', point: 'Front mast mount', orient: ['Vertical', 'Tilted'], connect: conn([['mechanical', 'Bolt the mast base'], ['electrical', 'Connect through the sealed gland']]), explain: 'Raises the sensors over equipment.', hint: 'Front of the lid.' },
            { component: 'pan-tilt', on: 'mast', point: 'Top of the mast', orient: ['Pan axis vertical', 'Tilted'], connect: conn([['mechanical', 'Fit the unit'], ['electrical', 'Connect power'], ['data', 'Connect control']]), explain: 'Points the sensor head.', hint: 'Mast top.' },
            { component: 'zoom-camera', on: 'pan-tilt', point: 'Sensor head', orient: ['Lens forward', 'Backward'], connect: conn([['data', 'Connect video']]), explain: 'Reads gauges from a distance.', hint: 'On the head.' },
            { component: 'thermal-camera', on: 'pan-tilt', point: 'Sensor head beside the zoom camera', orient: ['Aligned with the zoom camera', 'Pointing elsewhere'], connect: conn([['data', 'Connect video']]), explain: 'Aligned so thermal and visual images overlap.', hint: 'Beside the zoom camera.' },
            { component: 'lights', on: 'pan-tilt', point: 'Head and hull front', orient: ['Facing forward', 'Backward'], connect: conn([['electrical', 'Connect the lights']]), explain: 'Light for dark areas.', hint: 'Head and front.' },
            { component: 'gas-sensor', on: 'hull-lid', point: 'Rear deck', orient: ['Inlet up', 'Inlet blocked'], connect: conn([['data', 'Connect to the computer']]), explain: 'Samples the air along the route.', hint: 'On the deck.' },
            { component: 'nav-lidar', on: 'hull-lid', point: 'Deck behind the mast', orient: ['Level', 'Tilted'], connect: conn([['data', 'Connect to the computer']]), explain: 'Maps the site for autonomous rounds.', hint: 'On the deck.' },
        ]),
        repairs: [
            { ...wheelWear({ id: 'r-track', joint: 'Left track', faulty: 'track-left', testJointId: 'drive' }), title: 'Left track: robot pulls to one side and the track jumps' },
            sensorContamination({ id: 'r-camera', joint: 'Zoom camera', faulty: 'zoom-camera', sensor: 'camera window', testJointId: 'pan' }),
            encoderFault({ id: 'r-drive', joint: 'Right track drive', faulty: 'track-drive-right', motor: 'track-drive-right', testJointId: 'turn' }),
            batteryFault({ id: 'r-battery', joint: 'Battery', faulty: 'battery' }),
        ],
        customGroups: [
            { id: 'sensors', label: 'Inspection sensors', kind: 'sensors', multi: true, options: [{ id: 'thermal', label: 'Thermal camera', description: 'Hot spots on equipment.', loadKg: 1 }, { id: 'gas', label: 'Gas detector', description: 'Leak detection.', loadKg: 1 }, { id: 'lidar', label: '3D lidar', description: 'Autonomous rounds.', loadKg: 1 }] },
            { id: 'battery', label: 'Battery', kind: 'power', options: [{ id: 'standard', label: 'Standard pack', description: 'Practice simulation runtime 4 h.' }, { id: 'extended', label: 'Extended pack', description: 'Practice simulation runtime 7 h.', loadKg: 4 }] },
            { id: 'drive', label: 'Payload rating', kind: 'drive', options: [{ id: 'standard', label: 'Standard drives', description: 'Practice simulation payload 15 kg.', capacityKg: 15 }] },
            { id: 'payload', label: 'Extra equipment', kind: 'module', options: [{ id: 'none', label: 'None', description: 'Sensors only.', loadKg: 0 }, { id: 'arm', label: 'Small manipulator arm, 12 kg', description: 'Practice simulation load.', loadKg: 12 }] },
        ],
        defaultConfig: { sensors: ['thermal', 'gas'], battery: 'standard', drive: 'standard', payload: 'none' },
        build: buildTracked,
        extraChannels: (ch) => diffWheels(ch, 0.1, 0.5),
        frontAzimuthDeg: 50,
    };
}
