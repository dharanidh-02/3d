/**
 * Robotics Model Library: aerial and underwater robots (overview-level families in the research).
 * A civil inspection quadcopter (multirotor UAV) with a two-axis camera gimbal, and an open-frame
 * inspection ROV with vectored thrusters, a pressure housing, a tether and an optional gripper.
 * Vehicle travel, altitude or heave and heading are joints, so the same motion runner drives them;
 * rotor and thruster spin follow from the vehicle motion in extraChannels.
 *
 * Both are platform-created educational overview models: proportions are typical of the kind and
 * every number is a Practice simulation value, not manufacturer data. The quadcopter is a civil
 * inspection vehicle only: no weapon, targeting or defence payload is modelled.
 */

import type { SceneModel, Vec3 } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, block, box, camera, circlePts, connector, cyl, ext, lathe, roundedRect, solidProfile, sphere, sweep, torus, tube, platformProvenance } from '../geometry/kit';
import { SRC, actuatorFault, assembly, batteryFault, cableFault, comp, compM, generic, inferred, motorOverheat, practice, sensorContamination, steps, typical, verified } from '../content';
import type { ComponentDef, ConnectionKind, Evidence, RepairScenario, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);
const conn = (a: [ConnectionKind, string][]) => a;
const fix = (base: RepairScenario, o: Partial<RepairScenario>): RepairScenario => ({ ...base, ...o });
const mat = (material: string, evidence: Evidence = 'Generic') => ({ material, evidence });

/** The equipment lists by robot category (Industry Map family records cite the same reference). */
const EQUIP = 'Robot Classification Reference §3, Additional Equipment by Robot Category';

const PROVENANCE_NOTE =
    'Platform-created educational overview model, not manufacturer data. It does not represent any manufacturer product; dimensions, ratings and performance figures are Practice simulation values. The research covers this robot family at overview level only.';

/* ================================================================================================
 * Multirotor inspection UAV (quadcopter)
 * ============================================================================================== */

const UAV = { armR: 0.32, armY: 0.241, loY: 0.213, upY: 0.269 };

const ROTORS = [
    { id: 'fl', name: 'Front-left', yaw: -45, dir: 1, front: true },
    { id: 'fr', name: 'Front-right', yaw: 45, dir: -1, front: true },
    { id: 'rl', name: 'Rear-left', yaw: -135, dir: -1, front: false },
    { id: 'rr', name: 'Rear-right', yaw: 135, dir: 1, front: false },
];

export function buildQuadcopter(cfg: RobotConfig): SceneModel {
    const dual = sel(cfg, 'payload', 'rgb') === 'dual';
    const battL = sel(cfg, 'battery', 'standard') === 'extended' ? 0.19 : 0.15;
    const b = new RobotBuilder('Inspection multirotor');
    const u = b.group('uav', 'root', {
        label: 'Multirotor vehicle',
        motions: [
            { kind: 'translate', axis: 'x', channel: 'ux' },
            { kind: 'translate', axis: 'y', channel: 'uy' },
            { kind: 'rotate', axis: 'y', channel: 'uyaw' },
        ],
    });
    const { armR, armY, loY, upY } = UAV;

    // Centre frame: two carbon plates with aluminium standoffs; the arms are clamped between them.
    b.part(u, 'airframe', 'Multirotor lower centre plate', ext(roundedRect(0.24, 0.2, 0.03), 0.006, [], 0.001), 'carbon', { at: [0, loY, 0], labelled: true });
    b.part(u, 'airframe', 'Multirotor upper centre plate', ext(roundedRect(0.24, 0.2, 0.03), 0.006, [], 0.001), 'carbon', { at: [0, upY, 0], ex: [0, 0.18, 0] });
    for (const [x, z] of [[0.105, 0], [-0.105, 0], [0, 0.085], [0, -0.085]] as [number, number][]) b.part(u, 'airframe', 'Multirotor plate standoff', cyl(0.005, 0.05, 12), 'alu', { at: [x, armY, z] });
    b.part(u, 'airframe', 'Multirotor battery tray pad', box(0.17, 0.003, 0.08), 'rubber', { at: [0.02, 0.2735, 0], ex: [0, 0.18, 0] });
    for (const dx of [-0.04, 0.04]) b.part(u, 'airframe', 'Multirotor battery strap', box(0.014, 0.003, 0.1), 'plastic-black', { at: [0.02 + dx, 0.3265, 0], ex: [0, 0.3, 0] });

    // Arms, motors, propellers, ESCs and navigation lights.
    for (const r of ROTORS) {
        const a = b.group(`arm-${r.id}`, u, { rot: [0, r.yaw, 0], label: `${r.name} arm` });
        b.part(a, 'arms', `${r.name} carbon arm tube`, cyl(0.014, 0.255, 24), 'carbon', { at: [0.2075, armY, 0], rot: [0, 0, -90] });
        b.part(a, 'arms', `${r.name} arm root clamp`, box(0.05, 0.05, 0.04), 'alu-dark', { at: [0.1, armY, 0] });
        b.part(a, 'arms', `${r.name} motor clamp`, box(0.045, 0.034, 0.034), 'alu-dark', { at: [armR, armY, 0] });
        b.part(a, 'arms', `${r.name} motor mount disc`, cyl(0.03, 0.005, 28), 'alu-dark', { at: [armR, 0.2605, 0] });
        const motor = `motor-${r.id}`;
        const prop = `prop-${r.id}`;
        b.part(a, motor, `${r.name} motor stator base`, cyl(0.026, 0.012, 28), 'motor-black', { at: [armR, 0.269, 0], behaviour: 'actuator', ex: [0, 0.08, 0] });
        const rg = b.group(`rotor-${r.id}`, a, { at: [armR, 0.275, 0], ex: [0, 0.08, 0], label: `${r.name} rotor`, motions: [{ kind: 'rotate', axis: 'y', channel: `r${r.id}` }] });
        b.part(rg, motor, `${r.name} motor rotor bell`, cyl(0.028, 0.022, 28), 'alu-dark', { at: [0, 0.011, 0], behaviour: 'rotating' });
        b.part(rg, motor, `${r.name} motor shaft`, cyl(0.004, 0.014, 10), 'steel', { at: [0, 0.029, 0] });
        const pg = b.group(`prop-${r.id}-g`, rg, { ex: [0, 0.1, 0], label: `${r.name} propeller` });
        b.part(pg, prop, `${r.name} propeller hub`, cyl(0.013, 0.012, 20), 'plastic-black', { at: [0, 0.028, 0], behaviour: 'rotating' });
        for (const s of [1, -1]) b.part(pg, prop, `${r.name} propeller blade`, box(0.165, 0.004, 0.032), 'carbon', { at: [s * 0.0955, 0.028, 0], rot: [s * r.dir * 10, 0, 0], behaviour: 'rotating' });
        b.part(pg, prop, `${r.name} propeller nut`, lathe(solidProfile([[0.009, 0], [0.009, 0.006], [0.004, 0.012]]), 16), 'alu', { at: [0, 0.034, 0] });
        const esc = `esc-${r.id}`;
        b.part(a, esc, `${r.name} ESC board`, box(0.055, 0.012, 0.026), 'pcb', { at: [0.2, 0.221, 0], behaviour: 'controller', ex: [0, -0.06, 0] });
        b.part(a, esc, `${r.name} ESC capacitor`, cyl(0.005, 0.02, 12), 'plastic-black', { at: [0.2, 0.219, 0.018], rot: [0, 0, -90], ex: [0, -0.06, 0] });
        b.part(a, 'status-indicators', `${r.name} navigation LED`, box(0.02, 0.008, 0.012), r.front ? 'led-green' : 'led-red', { at: [armR, 0.22, 0], behaviour: 'indicator' });
        b.part(a, 'harness', `${r.name} ESC power lead`, sweep([[0.05, 0.219, 0], [0.12, 0.222, 0.006], [0.172, 0.221, 0]], 0.003), 'cable-orange', { behaviour: 'equipment' });
        b.part(a, 'harness', `${r.name} motor phase leads`, sweep([[0.228, 0.222, 0], [0.28, 0.226, 0.016], [0.31, 0.262, 0.022]], 0.0025), 'cable-black', { behaviour: 'equipment' });
    }

    // Power distribution board, flight controller stack and IMU.
    b.part(u, 'pdb', 'Power distribution board', box(0.09, 0.005, 0.09), 'pcb', { at: [0, 0.2185, 0], behaviour: 'controller', ex: [0, 0.1, 0] });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as [number, number][]) b.part(u, 'pdb', 'Distribution board solder pad', box(0.012, 0.002, 0.012), 'copper', { at: [0.03 * x, 0.2215, 0.03 * z], ex: [0, 0.1, 0] });
    b.part(u, 'pdb', 'Distribution board current sensor', box(0.016, 0.006, 0.012), 'plastic-black', { at: [-0.03, 0.224, 0], ex: [0, 0.1, 0] });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as [number, number][]) b.part(u, 'flight-controller', 'Flight controller nylon standoff', cyl(0.003, 0.012, 8), 'plastic-light', { at: [0.025 * x, 0.227, 0.025 * z], ex: [0, 0.14, 0] });
    block(b, u, 'flight-controller', 'Flight controller case', 0.065, 0.014, 0.065, 'alu-dark', { at: [0, 0.24, 0], radius: 0.008, behaviour: 'controller', ex: [0, 0.14, 0], labelled: true });
    for (const z of [-0.02, 0, 0.02]) b.part(u, 'flight-controller', 'Flight controller port connector', box(0.006, 0.006, 0.012), 'connector', { at: [-0.035, 0.24, z], ex: [0, 0.14, 0] });
    b.part(u, 'imu', 'IMU vibration damping pad', box(0.026, 0.003, 0.026), 'rubber', { at: [0, 0.2485, 0], ex: [0, 0.16, 0] });
    b.part(u, 'imu', 'IMU sensor module', box(0.022, 0.006, 0.022), 'pcb', { at: [0, 0.253, 0], behaviour: 'sensor', ex: [0, 0.16, 0] });

    // GNSS on its mast, radio telemetry, status LED and buzzer.
    b.part(u, 'gnss-mast', 'GNSS mast base', cyl(0.014, 0.012, 20), 'plastic-black', { at: [-0.105, 0.278, 0] });
    b.part(u, 'gnss-mast', 'GNSS mast folding hinge', box(0.016, 0.014, 0.016), 'plastic-black', { at: [-0.105, 0.3, 0] });
    b.part(u, 'gnss-mast', 'GNSS mast tube', cyl(0.006, 0.12, 12), 'carbon', { at: [-0.105, 0.344, 0] });
    b.part(u, 'gnss', 'GNSS receiver and compass puck', lathe(solidProfile([[0.04, 0], [0.04, 0.01], [0.03, 0.022], [0.01, 0.026]]), 32), 'paint-white', { at: [-0.105, 0.404, 0], behaviour: 'sensor', labelled: true });
    b.part(u, 'gnss', 'GNSS signal cable', sweep([[-0.1, 0.29, 0.008], [-0.085, 0.276, 0.03], [-0.035, 0.24, 0.02]], 0.002), 'cable-black', { behaviour: 'equipment' });
    b.part(u, 'radio', 'Telemetry radio module', box(0.05, 0.016, 0.035), 'alu-anodised', { at: [-0.06, 0.28, -0.075], behaviour: 'controller' });
    for (const z of [0.07, -0.07]) {
        b.part(u, 'radio', 'Radio antenna base', cyl(0.007, 0.012, 14), 'plastic-black', { at: [-0.11, 0.278, z] });
        b.part(u, 'radio', 'Radio antenna whip', cyl(0.0035, 0.09, 10), 'plastic-black', { at: [-0.11, 0.329, z] });
    }
    b.part(u, 'radio', 'Radio antenna coax', sweep([[-0.085, 0.282, -0.075], [-0.1, 0.276, -0.072], [-0.11, 0.276, -0.07]], 0.002), 'cable-black', { behaviour: 'equipment' });
    b.part(u, 'status-indicators', 'Rear status LED bar', box(0.004, 0.012, 0.03), 'led-green', { at: [-0.123, armY, 0], behaviour: 'indicator' });
    b.part(u, 'status-indicators', 'Failsafe buzzer', cyl(0.008, 0.008, 16), 'plastic-black', { at: [-0.06, 0.22, -0.05] });

    // Flight battery on the upper plate.
    block(b, u, 'battery', 'Multirotor lithium-polymer flight battery', battL, 0.05, 0.085, 'battery-pack', { at: [0.02, 0.3, 0], radius: 0.008, ex: [0, 0.35, 0], labelled: true });
    b.part(u, 'battery', 'Flight battery main connector', box(0.02, 0.012, 0.014), 'safety-yellow', { at: [0.02 - battL / 2 - 0.01, 0.29, 0.03], ex: [0, 0.35, 0] });
    b.part(u, 'harness', 'Flight battery main lead', sweep([[0.02 - battL / 2 - 0.02, 0.29, 0.03], [-0.09, 0.28, 0.05], [-0.1, 0.245, 0.05], [-0.04, 0.223, 0.035]], 0.004), 'cable-orange', { behaviour: 'equipment' });
    b.part(u, 'harness', 'Gimbal power and video cable', sweep([[0.03, 0.235, 0], [0.1, 0.205, 0.01], [0.13, 0.195, 0.03]], 0.0025), 'cable-black', { behaviour: 'equipment' });

    // Landing gear: four struts to two skids that stand on the floor.
    for (const x of [0.07, -0.07])
        for (const sz of [1, -1]) {
            b.part(u, 'landing-gear', 'Landing gear mount block', box(0.03, 0.012, 0.03), 'plastic-black', { at: [x, 0.204, sz * 0.08] });
            b.part(u, 'landing-gear', 'Landing gear strut', sweep([[x, 0.2, sz * 0.08], [x, 0.11, sz * 0.13], [x, 0.024, sz * 0.16]], 0.009), 'carbon', {});
        }
    for (const sz of [1, -1]) {
        b.part(u, 'landing-gear', 'Landing skid tube', cyl(0.012, 0.44, 20), 'carbon', { at: [0, 0.012, sz * 0.16], rot: [0, 0, 90] });
        for (const x of [0.23, -0.23]) b.part(u, 'landing-gear', 'Landing skid rubber end cap', cyl(0.0125, 0.02, 16), 'rubber', { at: [x, 0.012, sz * 0.16], rot: [0, 0, 90] });
    }

    // Two-axis payload gimbal under the front of the centre plate.
    for (const z of [0.025, -0.025]) b.part(u, 'gimbal-mount', 'Gimbal vibration damper ball', sphere(0.006), 'rubber', { at: [0.105, 0.204, z] });
    b.part(u, 'gimbal-mount', 'Gimbal damped mounting plate', box(0.07, 0.006, 0.07), 'alu-dark', { at: [0.13, 0.195, 0] });
    b.part(u, 'gimbal-yaw-motor', 'Gimbal yaw motor', cyl(0.02, 0.018, 24), 'motor-black', { at: [0.13, 0.183, 0], behaviour: 'actuator' });
    const yg = b.group('gimbal-yaw', u, { at: [0.13, 0.174, 0], ex: [0, -0.12, 0], label: 'Gimbal yaw axis', motions: [{ kind: 'rotate', axis: 'y', channel: 'gyaw' }] });
    b.part(yg, 'gimbal-yaw-motor', 'Gimbal yaw arm', box(0.016, 0.01, 0.17), 'alu-dark', { at: [0, -0.005, 0] });
    b.part(yg, 'gimbal-yaw-motor', 'Gimbal side arm', box(0.016, 0.08, 0.01), 'alu-dark', { at: [0, -0.045, 0.08] });
    b.part(yg, 'gimbal-pitch-motor', 'Gimbal pitch motor', cyl(0.018, 0.016, 24), 'motor-black', { at: [0, -0.07, 0.067], rot: [90, 0, 0], behaviour: 'actuator' });
    const pg = b.group('gimbal-pitch', yg, { at: [0, -0.07, 0], label: 'Gimbal pitch axis', motions: [{ kind: 'rotate', axis: 'z', channel: 'gpitch' }] });
    b.part(pg, 'gimbal-pitch-motor', 'Gimbal camera cradle', box(0.05, 0.006, 0.13), 'alu', { at: [0, -0.028, 0] });
    b.part(pg, 'gimbal-pitch-motor', 'Gimbal cradle side plate', box(0.03, 0.04, 0.004), 'alu', { at: [0, -0.01, 0.057] });
    if (dual) {
        camera(b, pg, 'payload-camera', 'Zoom inspection camera', { at: [0, 0, -0.03], rot: [0, 90, 0], s: 0.042 });
        camera(b, pg, 'thermal-camera', 'Thermal inspection camera', { at: [0, 0, 0.025], rot: [0, 90, 0], s: 0.038 });
    } else camera(b, pg, 'payload-camera', 'Zoom inspection camera', { at: [0, 0, 0], rot: [0, 90, 0], s: 0.045 });

    // Site: landing pad and a utility pole to inspect (fixtures).
    b.part('root', 'site', 'Landing pad mat', box(1.2, 0.004, 1.2), 'paint-dark', { at: [0, 0.002, 0] });
    for (const z of [0.12, -0.12]) b.part('root', 'site', 'Landing pad H marking bar', box(0.36, 0.001, 0.05), 'safety-yellow', { at: [-0.42, 0.0045, z] });
    b.part('root', 'site', 'Landing pad H marking cross', box(0.05, 0.001, 0.19), 'safety-yellow', { at: [-0.42, 0.0045, 0] });
    b.part('root', 'site', 'Inspection target utility pole', cyl(0.1, 4.2, 28), 'cast-grey', { at: [2.4, 2.1, -0.4] });
    b.part('root', 'site', 'Utility pole cross arm', box(0.08, 0.08, 1.4), 'steel-dark', { at: [2.4, 3.9, -0.4] });
    for (const dz of [0.6, -0.6]) b.part('root', 'site', 'Utility pole insulator', cyl(0.04, 0.14, 16), 'plastic-light', { at: [2.4, 4.01, -0.4 + dz] });

    return b.model({
        viewDistance: 2.4,
        target: [0.1, 0.25, 0],
        provenance: platformProvenance('civil inspection quadcopter (multirotor UAV) with a two-axis camera gimbal'),
        omissions: [
            'Failsafe functions (return-to-home, geofence, low-battery landing, loss-of-link handling) are flight software; only their physical indicators (LEDs, buzzer) are drawn.',
            'Altitude, travel and heading are shown as straight moves; the attitude changes (pitch and roll) a multirotor uses to move are not simulated.',
            'Rotor spin is a visual effect that follows the vehicle motion; it is not an aerodynamic simulation.',
            'Wiring is simplified to the main power, motor, GNSS, radio and gimbal leads.',
        ],
    });
}

function quadComponents(): ComponentDef[] {
    const motorSpecs = [practice('Motor size', '4014 class outrunner (Practice simulation)'), practice('Rated speed', '380 rpm per volt (Practice simulation)')];
    const c: ComponentDef[] = [
        assembly('robot', 'Inspection multirotor system', null, 'Airframe, propulsion, avionics, power, payload gimbal and the landing site.'),
        assembly('airframe-asm', 'Airframe', 'robot', 'Centre frame, arms and landing gear.'),
        compM('airframe', 'Centre frame (plates and standoffs)', 'structure', 'airframe-asm', 'Two carbon plates and standoffs that clamp the arms and carry the electronics, battery and gimbal.', mat('Carbon-fibre composite plates with aluminium standoffs.', 'Inferred'), { specs: [practice('Plate size', '240 x 200 mm'), practice('Frame mass', '0.45 kg')], maintenance: 'Check the plates for cracks and the standoff screws for tightness after every hard landing.' }),
        compM('arms', 'Arms (4)', 'structure', 'airframe-asm', 'Carbon tubes that hold the motors at the corners of the square; the motor-to-motor diagonal sets the propeller size.', mat('Carbon-fibre tubes with aluminium clamps.', 'Inferred'), { specs: [practice('Motor-to-motor diagonal', '640 mm'), practice('Tube diameter', '28 mm')], maintenance: 'Check the arm clamps and look for delamination at the motor end.' }),
        compM('landing-gear', 'Landing gear', 'structure', 'airframe-asm', 'Struts and skids that hold the vehicle and the gimbal clear of the ground on take-off and landing.', mat('Carbon struts and skids with rubber end caps.'), { specs: [practice('Ground clearance under the camera', '60 mm')] }),
        assembly('propulsion', 'Propulsion', 'robot', 'Four motors with their ESCs and propellers.'),
        ...ROTORS.flatMap((r) => [
            compM(`motor-${r.id}`, `${r.name} propulsion motor`, 'actuator', 'propulsion', `Brushless outrunner motor that spins the ${r.name.toLowerCase()} propeller ${r.dir > 0 ? 'anticlockwise' : 'clockwise'} (seen from above).`, mat('Aluminium bell, laminated stator, copper windings, neodymium magnets.'), { partRef: 'bldc-motor', specs: motorSpecs, maintenance: 'Spin by hand: it must turn smoothly with no grit; check the bearing play.' }),
            compM(`esc-${r.id}`, `${r.name} ESC (electronic speed controller)`, 'controller', 'propulsion', `Switches the battery current into the three motor phases of the ${r.name.toLowerCase()} motor at the speed the flight controller commands.`, mat('Power MOSFETs and a microcontroller on a printed circuit board, heat-shrink covered.'), { partRef: 'servo-drive-amplifier', specs: [practice('Continuous current', '35 A'), practice('Supply', '6S lithium-polymer')] }),
            compM(`prop-${r.id}`, `${r.name} propeller`, 'mobility', 'propulsion', `Fixed-pitch two-blade propeller; ${r.dir > 0 ? 'anticlockwise' : 'clockwise'} rotation so the motor torques cancel.`, mat('Carbon-fibre reinforced composite.', 'Inferred'), { specs: [practice('Diameter x pitch', '14 x 4.8 in')], maintenance: 'Replace any chipped, cracked or bent propeller; never fly unbalanced propellers.' }),
        ]),
        assembly('avionics', 'Avionics', 'robot', 'Flight controller, IMU, GNSS, radio and status indicators.'),
        compM('flight-controller', 'Flight controller', 'controller', 'avionics', 'Runs the attitude and position control loops, mixes them into four motor commands and runs the failsafe functions.', mat('Microcontroller board in an aluminium case on vibration-isolating standoffs.'), { specs: [practice('Control loop rate', '1 kHz attitude, 50 Hz position')] }),
        compM('imu', 'IMU (inertial measurement unit)', 'sensor', 'flight-controller', 'Gyroscopes and accelerometers that measure the vehicle attitude and rotation rates for stabilisation.', mat('MEMS sensors on a damped circuit board.'), { partRef: 'imu', specs: [practice('Gyro range', '2000 degrees per second')], maintenance: 'Calibrate on a level surface after a crash or a frame change.' }),
        compM('gnss', 'GNSS receiver with compass', 'sensor', 'avionics', 'Satellite positioning and heading for position hold, waypoints and return-to-home.', mat('Patch antenna, receiver and magnetometer in a plastic dome.'), { specs: [practice('Position update rate', '10 Hz')], maintenance: 'Recalibrate the compass away from steel structures when warned.' }),
        compM('gnss-mast', 'GNSS mast', 'structure', 'avionics', 'Raises the GNSS and compass away from the magnetic fields of the power wiring.', mat('Carbon tube with a plastic folding hinge.')),
        compM('radio', 'Radio telemetry and control link', 'controller', 'avionics', 'Two-way link to the ground station: commands up, telemetry and video down.', mat('Radio module in an aluminium case with whip antennas.'), { specs: [practice('Range in the open', '2 km')] }),
        compM('status-indicators', 'Status LEDs and failsafe buzzer', 'safety', 'avionics', 'Navigation lights show orientation; the status LED and buzzer signal arming, low battery and failsafe states.', mat('LEDs and a piezo buzzer.')),
        assembly('power', 'Power system', 'robot', 'Flight battery, distribution and wiring.'),
        compM('battery', 'Flight battery', 'power', 'power', 'Lithium-polymer pack that powers the motors, avionics and payload.', mat('Lithium-polymer pouch cells in a protective wrap with a balance lead.', 'Inferred'), { partRef: 'battery-and-bms', specs: [practice('Capacity', '6S, 10 Ah'), practice('Pack mass', '1.3 kg')], maintenance: 'Store at storage voltage, check for swelling, and retire packs with high internal resistance.' }),
        compM('pdb', 'Power distribution board', 'power', 'power', 'Splits the battery current to the four ESCs and supplies regulated power to the avionics.', mat('Thick-copper printed circuit board with a current sensor.')),
        compM('harness', 'Wiring harness', 'cabling', 'power', 'Battery lead, ESC power leads, motor phase leads and the gimbal cable.', mat('Silicone-insulated copper wire.')),
        assembly('payload', 'Payload gimbal', 'robot', 'Damped mount, two gimbal motors and the inspection camera.'),
        compM('gimbal-mount', 'Gimbal damped mount', 'structure', 'payload', 'Rubber dampers isolate the camera from motor vibration.', mat('Aluminium plate on rubber damper balls.')),
        compM('gimbal-yaw-motor', 'Gimbal yaw motor and arm', 'actuator', 'payload', 'Turns the camera left and right independently of the vehicle heading.', mat('Brushless gimbal motor with an aluminium yoke.'), { partRef: 'bldc-motor', specs: [practice('Yaw range', 'plus or minus 120 degrees')] }),
        compM('gimbal-pitch-motor', 'Gimbal pitch motor and cradle', 'actuator', 'payload', 'Tilts the camera from looking ahead to looking straight down, and holds it level as the vehicle tilts.', mat('Brushless gimbal motor with an aluminium cradle.'), { partRef: 'bldc-motor', specs: [practice('Pitch range', '-90 to +20 degrees')] }),
        compM('payload-camera', 'Zoom inspection camera', 'sensor', 'payload', 'Records close-up images of the structure being inspected.', mat('Aluminium body, glass lens.'), { partRef: '2d-camera', specs: [practice('Optical zoom', '20x')] }),
        compM('thermal-camera', 'Thermal inspection camera', 'sensor', 'payload', 'Shows hot spots on electrical and mechanical equipment.', mat('Aluminium body, infrared-transmitting lens.'), { partRef: '2d-camera', specs: [practice('Resolution', '640 x 512 pixels')] }),
        comp('site', 'Landing pad and inspection target', 'structure', 'robot', 'Landing pad and a utility pole to inspect.', { material: 'Rubber mat; steel pole.', fixture: true }),
    ];
    return c;
}

function quadSteps(): Parameters<typeof steps>[1] {
    const s: Parameters<typeof steps>[1] = [
        { component: 'airframe', on: null, point: 'Assembly bench', orient: ['Arrow on the plate pointing forward', 'Arrow pointing backward'], connect: conn([['mechanical', 'Fit the standoffs to the lower plate with thread-locking compound']]), explain: 'The centre frame carries every other part; its forward arrow sets the flight controller orientation.', hint: 'Start with the centre plates.' },
        { component: 'landing-gear', on: 'airframe', point: 'Underside of the lower plate', orient: ['Skids parallel to the forward axis', 'Skids across the vehicle'], connect: conn([['mechanical', 'Bolt the four strut mounts under the lower plate']]), explain: 'The landing gear lets the vehicle stand during assembly and keeps the gimbal off the ground.', hint: 'Underneath.' },
        { component: 'arms', on: 'airframe', point: 'Arm clamps between the plates, on the diagonals', orient: ['Motor mounts facing up', 'Motor mounts facing down'], connect: conn([['mechanical', 'Clamp the four arms between the plates and torque the clamp screws']]), explain: 'An X layout puts the motors on the diagonals so the camera sees forward between the front propellers.', hint: 'Four diagonals.' },
    ];
    for (const r of ROTORS)
        s.push({ component: `motor-${r.id}`, on: 'arms', point: `${r.name} motor mount`, orient: [r.dir > 0 ? 'Anticlockwise motor (thread for anticlockwise prop)' : 'Clockwise motor (thread for clockwise prop)', r.dir > 0 ? 'Clockwise motor' : 'Anticlockwise motor'], connect: conn([['mechanical', 'Fasten the motor with four screws of the specified length']]), explain: 'Diagonal motors turn the same way so the reaction torques cancel; yaw comes from speeding up one diagonal pair.', hint: `${r.name} arm tip.`, wrong: [['mechanical', 'Use longer screws that touch the motor windings'], ['electrical', 'Connect the motor straight to the battery lead']] });
    for (const r of ROTORS)
        s.push({ component: `esc-${r.id}`, on: 'arms', point: `${r.name} arm, under the tube`, orient: ['Heat sink side facing the airflow', 'Wrapped against the frame plate'], connect: conn([['electrical', 'Connect the three motor phase leads'], ['electrical', 'Connect the power leads to the distribution board (check polarity)'], ['data', 'Connect the ESC signal lead to the flight controller output']]), explain: 'The ESC sits in the propeller downwash so it is cooled in flight.', hint: `${r.name} arm.`, wrong: [['electrical', 'Connect the ESC power leads with reversed polarity'], ['data', 'Connect the signal lead to the wrong motor output']] });
    s.push(
        { component: 'pdb', on: 'airframe', point: 'Centre of the lower plate', orient: ['Battery pads to the rear', 'Battery pads to the front'], connect: conn([['mechanical', 'Mount on nylon standoffs'], ['electrical', 'Solder the four ESC power leads']]), explain: 'Distributes battery current to the four ESCs and feeds the avionics regulator.', hint: 'Centre of the frame.' },
        { component: 'harness', on: 'pdb', point: 'From the distribution board along the arms', orient: ['Leads tied along the arms', 'Leads hanging loose'], connect: conn([['electrical', 'Tie the battery, ESC and motor leads clear of the propellers']]), explain: 'Loose leads can be cut by a propeller or pick up vibration.', hint: 'Along the arms.', wrong: [['electrical', 'Run the signal leads in the same twisted bundle as the battery lead'], ['mechanical', 'Leave a lead loop inside the propeller disc']] },
        { component: 'flight-controller', with: ['imu'], on: 'pdb', point: 'Stacked on the distribution board', orient: ['Arrow pointing forward', 'Arrow rotated 90 degrees'], connect: conn([['mechanical', 'Mount on the damping standoffs'], ['electrical', 'Connect the regulated supply from the distribution board'], ['data', 'Connect the four ESC signal leads in motor order']]), explain: 'The IMU must be aligned with the frame axes; a wrong orientation makes the vehicle flip on take-off.', hint: 'On top of the distribution board.', wrong: [['data', 'Connect the ESC signal leads in the wrong motor order'], ['mechanical', 'Screw the board rigidly to the plate without dampers']] },
        { component: 'gnss-mast', on: 'airframe', point: 'Rear of the upper plate', orient: ['Mast vertical', 'Mast folded down'], connect: conn([['mechanical', 'Clamp the mast base to the upper plate']]), explain: 'Height keeps the compass away from the magnetic field of the battery current.', hint: 'Upper plate, rear.' },
        { component: 'gnss', on: 'gnss-mast', point: 'Top of the mast', orient: ['Arrow pointing forward', 'Arrow pointing backward'], connect: conn([['mechanical', 'Fix the puck to the mast top'], ['data', 'Connect the GNSS and compass cable to the flight controller']]), explain: 'The compass arrow must match the frame arrow or position hold circles.', hint: 'Top of the mast.' },
        { component: 'radio', on: 'airframe', point: 'Upper plate, rear right', orient: ['Antennas vertical and apart', 'Antennas taped together'], connect: conn([['electrical', 'Connect the supply'], ['data', 'Connect the telemetry port to the flight controller'], ['electrical', 'Fit both antennas before powering the radio']]), explain: 'Two separated antennas give diversity reception; transmitting without an antenna can damage the radio.', hint: 'Rear of the upper plate.' },
        { component: 'status-indicators', on: 'airframe', point: 'Arm tips and rear edge', orient: ['Green at the front, red at the rear', 'Red at the front'], connect: conn([['electrical', 'Connect the LEDs and buzzer to the flight controller outputs']]), explain: 'Navigation colours show the pilot which way the vehicle faces; the buzzer warns of low battery and failsafe states.', hint: 'Arm tips and rear.' },
        { component: 'gimbal-mount', on: 'airframe', point: 'Under the front of the lower plate', orient: ['Dampers between plate and mount', 'Rigid, without dampers'], connect: conn([['mechanical', 'Fit the damper balls and the mounting plate']]), explain: 'Dampers stop motor vibration blurring the images.', hint: 'Front, underneath.' },
        { component: 'gimbal-yaw-motor', on: 'gimbal-mount', point: 'Centre of the mounting plate', orient: ['Axis vertical', 'Axis horizontal'], connect: conn([['mechanical', 'Bolt the yaw motor'], ['electrical', 'Connect the gimbal power and control cable']]), explain: 'The yaw axis turns the camera without turning the vehicle.', hint: 'Under the mount plate.' },
        { component: 'gimbal-pitch-motor', on: 'gimbal-yaw-motor', point: 'End of the yaw side arm', orient: ['Axis across the vehicle', 'Axis along the vehicle'], connect: conn([['mechanical', 'Bolt the pitch motor to the side arm'], ['electrical', 'Connect the pitch motor lead']]), explain: 'The pitch axis tilts the camera down towards the structure.', hint: 'Side arm.' },
        { component: 'payload-camera', on: 'gimbal-pitch-motor', point: 'Camera cradle', orient: ['Lens forward, cradle balanced', 'Lens backward'], connect: conn([['mechanical', 'Clamp the camera and balance the cradle'], ['data', 'Connect the video and control cable']]), explain: 'A balanced cradle lets the small gimbal motors hold the camera with little current.', hint: 'In the cradle.' },
        { component: 'thermal-camera', on: 'gimbal-pitch-motor', point: 'Camera cradle beside the zoom camera', orient: ['Aligned with the zoom camera', 'Pointing sideways'], connect: conn([['mechanical', 'Clamp beside the zoom camera and re-balance'], ['data', 'Connect the video cable']]), explain: 'Aligned cameras let thermal and visual images be compared directly.', hint: 'Beside the zoom camera.' },
        { component: 'battery', on: 'airframe', point: 'Battery tray on the upper plate', orient: ['Lead to the rear, centre of mass on the centre', 'Pushed fully forward'], connect: conn([['mechanical', 'Strap the battery so the centre of mass is on the vehicle centre'], ['electrical', 'Connect the main lead only after all checks, propellers off']]), explain: 'The battery is the heaviest part: its position sets the balance.', hint: 'Upper plate.', wrong: [['electrical', 'Connect the battery with the propellers fitted on the bench'], ['mechanical', 'Fit the battery without straps']] },
    );
    for (const r of ROTORS)
        s.push({ component: `prop-${r.id}`, on: `motor-${r.id}`, point: `${r.name} motor shaft`, orient: [r.dir > 0 ? 'Anticlockwise propeller, leading edge up' : 'Clockwise propeller, leading edge up', 'Propeller upside down'], connect: conn([['mechanical', 'Fit and torque the propeller nut']]), explain: 'Propellers go on last, after the motor direction test, so a wrong command cannot spin them on the bench.', hint: `${r.name} motor.`, wrong: [['mechanical', 'Fit a propeller of the opposite rotation'], ['mechanical', 'Leave the prop nut hand-tight only']] });
    return s;
}

export function makeQuadcopter(): RobotModelSource {
    const all = quadComponents();
    const comps = (cfg: RobotConfig) => all.filter((c) => !(c.id === 'thermal-camera' && sel(cfg, 'payload', 'rgb') !== 'dual'));
    const motors = ROTORS.map((r) => `motor-${r.id}`);
    return {
        id: 'multirotor-inspection-uav',
        familyId: 'fam-aerospace-defence',
        robotType: 'Multirotor UAV',
        detail: 'overview',
        name: 'Multirotor Inspection UAV (Quadcopter)',
        genericLabel: 'Generic civil inspection quadcopter with two-axis camera gimbal',
        description: 'A four-rotor uncrewed aircraft that carries a stabilised camera up to structures such as poles, roofs and towers for visual and thermal inspection.',
        applications: ['Visual inspection of poles, towers, roofs and bridges', 'Thermal surveys of electrical equipment', 'Mapping and survey support'],
        characteristics: ['Quadcopter in X layout, four brushless motors with ESCs', 'Flight controller with IMU, GNSS and compass', 'Two-axis gimbal with zoom camera (thermal option)', 'Practice simulation payload 2 kg'],
        provenance: 'Simplified educational model',
        provenanceNote: PROVENANCE_NOTE,
        industryIds: ['mining-and-inspection', 'research-and-development'],
        applicationIds: ['app-inspection-testing'],
        classificationId: 'inspection-robots',
        components: all,
        componentsFor: comps,
        joints: [
            { id: 'altitude', name: 'Altitude', type: 'prismatic', channel: 'uy', min: 0, max: 3000, home: 0, componentIds: motors, description: 'Climbs and descends by changing all four rotor speeds together (Practice simulation). At 0 the vehicle stands on its landing gear.' },
            { id: 'travel', name: 'Forward travel', type: 'prismatic', channel: 'ux', min: -1500, max: 2000, home: 0, componentIds: motors, description: 'Moves forward or back; a real multirotor tilts to do this (Practice simulation path).' },
            { id: 'yaw', name: 'Heading (yaw)', type: 'revolute', channel: 'uyaw', min: -180, max: 180, home: 0, componentIds: motors, description: 'Turns the vehicle by speeding up one diagonal pair of rotors and slowing the other.' },
            { id: 'gimbal-pitch', name: 'Gimbal pitch', type: 'revolute', channel: 'gpitch', min: -90, max: 20, home: 0, componentIds: ['gimbal-pitch-motor'], description: 'Tilts the camera down (negative) or up.' },
            { id: 'gimbal-yaw', name: 'Gimbal yaw', type: 'revolute', channel: 'gyaw', min: -120, max: 120, home: 0, componentIds: ['gimbal-yaw-motor'], description: 'Turns the camera left or right.' },
        ],
        sequences: [
            {
                id: 'pole-inspection',
                name: 'Inspect a utility pole',
                description: 'Takes off, climbs, flies to the pole, points the camera at the cross arm, scans and returns to land (Practice simulation path).',
                poses: [
                    { label: 'Landed', joints: { altitude: 0, travel: 0, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': 0 } },
                    { label: 'Take off', joints: { altitude: 1200, travel: 0, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': 0 } },
                    { label: 'Climb', joints: { altitude: 2800, travel: 0, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': 0 } },
                    { label: 'Fly to the pole', joints: { altitude: 2800, travel: 1500, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': 0 } },
                    { label: 'Point at the cross arm', joints: { altitude: 2800, travel: 1500, yaw: -15, 'gimbal-pitch': 10, 'gimbal-yaw': -30 } },
                    { label: 'Scan the insulators', joints: { altitude: 2800, travel: 1500, yaw: -15, 'gimbal-pitch': -20, 'gimbal-yaw': 30 } },
                    { label: 'Look down the pole', joints: { altitude: 2800, travel: 1500, yaw: -15, 'gimbal-pitch': -70, 'gimbal-yaw': 0 } },
                    { label: 'Return', joints: { altitude: 2000, travel: 0, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': 0 } },
                    { label: 'Land', joints: { altitude: 0, travel: 0, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': 0 } },
                ],
            },
            {
                id: 'preflight-gimbal-check',
                name: 'Pre-flight gimbal check',
                description: 'On the ground, propellers removed: drives each gimbal axis to its limits and back, as in a pre-flight check.',
                poses: [
                    { label: 'Level', joints: { altitude: 0, travel: 0, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': 0 } },
                    { label: 'Look straight down', joints: { altitude: 0, travel: 0, yaw: 0, 'gimbal-pitch': -90, 'gimbal-yaw': 0 } },
                    { label: 'Look up', joints: { altitude: 0, travel: 0, yaw: 0, 'gimbal-pitch': 20, 'gimbal-yaw': 0 } },
                    { label: 'Yaw left', joints: { altitude: 0, travel: 0, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': 120 } },
                    { label: 'Yaw right', joints: { altitude: 0, travel: 0, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': -120 } },
                    { label: 'Centre', joints: { altitude: 0, travel: 0, yaw: 0, 'gimbal-pitch': 0, 'gimbal-yaw': 0 } },
                ],
            },
        ],
        sim: { payloadKg: 2, reachMm: 0, speedNote: 'Practice simulation: 10 m/s maximum, 2 m/s near structures; about 30 minutes flight time.', massKg: 4.5, moveSeconds: 2.5 },
        learn: {
            definition: verified('Aerial robots are one of the mobility types the research names; it covers them in the aerospace sector document.', SRC.mobility),
            purpose: inferred('Carries a camera or another mission sensor to high, remote or hazardous places quickly, so inspections need less climbing and fewer access platforms.', SRC.mobility),
            workingPrinciple: generic('Four fixed-pitch propellers give lift. The flight controller changes the speed of each motor hundreds of times a second: all four together to climb, one side faster to tilt and move, one diagonal pair faster to turn. The IMU keeps it level; the GNSS and compass hold its position.'),
            architecture: verified('Airframe with propellers, propulsion motors and ESCs, a flight controller with IMU and GNSS, battery, power distribution, radio telemetry, landing gear, a payload gimbal with camera, and failsafe functions.', EQUIP),
            dof: generic('Six degrees of freedom in the air, controlled through four rotor speeds (an under-actuated vehicle); the gimbal adds pitch and yaw for the camera.'),
            materials: inferred('Carbon-fibre plates and arms for stiffness at low mass; aluminium motor bells and fittings; lithium-polymer battery.', SRC.materials),
            actuation: verified('Propulsion motors with ESCs, and propellers.', EQUIP),
            sensors: verified('IMU, GNSS, and a camera or mission sensor.', EQUIP),
            controller: inferred('A flight controller runs the stabilisation and navigation loops and the failsafe functions, linked by radio to a ground station.', EQUIP),
            advantages: ['Reaches high structures without scaffolding or climbing', 'Fast to deploy', 'Stabilised close-up and thermal images'],
            limitations: ['Short flight time per battery', 'Wind, rain and magnetic interference near steel structures', 'Flights are regulated: operator competence and permissions are needed'],
            maintenance: ['Inspect and replace damaged propellers', 'Check motor bearings and arm clamps', 'Manage battery storage voltage and retire swollen packs', 'Calibrate the IMU and compass after changes'],
            commonFaults: ['ESC or motor faults causing a rotor to lag', 'Chipped propellers causing vibration', 'Battery capacity loss and voltage sag', 'Compass interference near steel'],
            industrialUsage: inferred('Civil inspection of energy, telecom and building infrastructure; survey and mapping. Regulation of uncrewed aircraft applies.', SRC.mobility),
        },
        assembly: steps(all, quadSteps()),
        repairs: [
            fix(motorOverheat({ id: 'r-esc', joint: 'Front-left rotor', faulty: 'esc-fl', removeOrder: ['prop-fl'], testJointId: 'altitude' }), {
                title: 'Front-left rotor: motor stutters and its ESC runs hot',
                difficulty: 'Independent',
                symptoms: ['The flight log shows the front-left motor output saturating during take-off.', 'On the bench (propellers removed) the front-left motor stutters at low throttle.', 'The front-left ESC is much hotter than the other three after a short test.'],
                inspections: [
                    { id: 'i1', label: 'Compare the four ESC temperatures after a bench run', finding: 'The front-left ESC is far hotter than the others.', relevant: true },
                    { id: 'i2', label: 'Swap the front-left and front-right motor leads at the ESCs', finding: 'The stutter stays with the front-left ESC, not with the motor.', relevant: true },
                    { id: 'i3', label: 'Turn the front-left motor by hand', finding: 'Smooth, with no rough bearing or rubbing.', relevant: false },
                    { id: 'i4', label: 'Check the propeller', finding: 'Undamaged and balanced.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Failed power stage in the front-left ESC', correct: true, feedback: 'Correct: the fault follows the ESC when the motor leads are swapped, and the ESC overheats.' },
                    { id: 'c2', text: 'Worn motor bearing', correct: false, feedback: 'The motor turns smoothly and the fault did not follow the motor.' },
                    { id: 'c3', text: 'Damaged propeller', correct: false, feedback: 'The propeller is fine, and the fault shows with the propellers removed.' },
                ],
                replacements: [
                    { id: 'r1', label: 'ESC of the same current rating, voltage range and signal protocol', compatible: true, reason: 'Drives the motor within its rating and works with the flight controller settings.' },
                    { id: 'r2', label: 'Lower-current ESC', compatible: false, reason: 'Would overheat at full thrust.' },
                    { id: 'r3', label: 'ESC rated for a lower battery voltage', compatible: false, reason: 'The flight battery voltage would destroy it.' },
                ],
                reconnect: ['Connect the power leads to the distribution board (check polarity)', 'Connect the three motor phase leads', 'Connect the signal lead to the flight controller output', 'Check the motor direction with the propellers still off', 'Fit the propeller and torque the nut'],
                testDescription: 'On a tethered test stand, raise the altitude: all four rotors must share the load evenly and the ESC temperatures must stay matched.',
                safetyNote: 'Remove all propellers before any bench power-up, disconnect the flight battery before handling the wiring, and run powered tests only on a tethered stand or in a netted test area.',
            }),
            fix(sensorContamination({ id: 'r-camera', joint: 'Zoom camera', faulty: 'payload-camera', sensor: 'camera lens', testJointId: 'gimbal-pitch' }), {
                title: 'Zoom camera: blurred and spotted inspection images',
                symptoms: ['Inspection images are soft and have dark spots in the same place on every frame.', 'Autofocus hunts on clear, high-contrast targets.', 'The problem started after a flight in dust and drizzle.'],
                inspections: [
                    { id: 'i1', label: 'Check the camera diagnostics and a test image', finding: 'Contrast low across the frame; spots fixed in position.', relevant: true },
                    { id: 'i2', label: 'Inspect the lens front element', finding: 'Dried water marks and dust film on the lens.', relevant: true },
                    { id: 'i3', label: 'Check the gimbal motors for vibration', finding: 'Gimbal holds steady.', relevant: false },
                    { id: 'i4', label: 'Check the battery voltage', finding: 'Battery normal.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Contaminated or scratched camera lens', correct: true, feedback: 'Correct: fixed spots and low contrast come from the front element, not from motion.' },
                    { id: 'c2', text: 'Gimbal vibration', correct: false, feedback: 'Vibration gives motion blur that changes frame to frame; the gimbal is steady.' },
                    { id: 'c3', text: 'Low battery', correct: false, feedback: 'The battery is normal.' },
                ],
                replacements: [
                    { id: 'r1', label: 'Clean the lens, or fit the same camera model with its settings restored', compatible: true, reason: 'Restores image quality; the same model fits the cradle and keeps the gimbal balance.' },
                    { id: 'r2', label: 'Heavier camera of a different model', compatible: false, reason: 'Unbalances the cradle and may exceed the gimbal motor torque.' },
                    { id: 'r3', label: 'Wipe the lens with an abrasive cloth', compatible: false, reason: 'Scratches the coating and makes the problem permanent.' },
                ],
                reconnect: ['Clean or fit the camera', 'Re-balance the gimbal cradle', 'Reconnect the video and control cable', 'Run the gimbal calibration'],
                testDescription: 'Tilt the gimbal through its range and record a test target: the image must be sharp with no fixed spots.',
                safetyNote: 'Disconnect the flight battery and remove the propellers before working on the gimbal.',
            }),
            fix(batteryFault({ id: 'r-battery', joint: 'Flight battery', faulty: 'battery' }), {
                title: 'Flight battery: flight time has dropped and voltage sags',
                symptoms: ['Low-battery warnings come well before the usual flight time.', 'The voltage sags sharply on take-off.', 'One cell group reads lower than the others in the log.'],
                safetyNote: 'Handle lithium-polymer packs with care: never use a swollen or damaged pack, charge on a fire-safe surface, and discharge to storage voltage before disposal.',
            }),
            fix(motorOverheat({ id: 'r-motor', joint: 'Rear-right rotor', faulty: 'motor-rr', removeOrder: ['prop-rr'], testJointId: 'yaw' }), {
                title: 'Rear-right rotor: vibration and a hot motor',
                symptoms: ['Vibration levels in the flight log are high on one axis.', 'The rear-right motor is hotter than the others after landing.', 'A grinding sound when the rear-right motor is turned by hand.'],
                inspections: [
                    { id: 'i1', label: 'Turn each motor by hand', finding: 'The rear-right motor feels rough and has axial play.', relevant: true },
                    { id: 'i2', label: 'Check the propellers', finding: 'All propellers undamaged and balanced.', relevant: false },
                    { id: 'i3', label: 'Measure the motor phase resistances', finding: 'Balanced on all three phases.', relevant: false },
                    { id: 'i4', label: 'Look inside the motor bell', finding: 'Grit around the bearing and rub marks on the magnets.', relevant: true },
                ],
                causes: [
                    { id: 'c1', text: 'Worn or contaminated motor bearing', correct: true, feedback: 'Correct: rough rotation, play and rub marks point to the bearing.' },
                    { id: 'c2', text: 'Unbalanced propeller', correct: false, feedback: 'The propellers are undamaged and balanced.' },
                    { id: 'c3', text: 'Shorted winding', correct: false, feedback: 'The phase resistances are balanced.' },
                ],
                replacements: [
                    { id: 'r1', label: 'Motor of the same size, speed constant and rotation direction', compatible: true, reason: 'Keeps the thrust balance and the controller tuning.' },
                    { id: 'r2', label: 'Motor with a higher speed constant', compatible: false, reason: 'The rotors would no longer produce equal thrust at the same command.' },
                    { id: 'r3', label: 'Motor with the opposite thread on the shaft', compatible: false, reason: 'The propeller nut could loosen in flight.' },
                ],
                reconnect: ['Fit the motor with screws of the specified length', 'Connect the phase leads and check the direction (propellers off)', 'Fit the propeller and torque the nut', 'Check vibration levels in a short tethered hover'],
                testDescription: 'In a tethered hover, turn the vehicle: the vibration levels and motor temperatures must match on all four rotors.',
                safetyNote: 'Remove all propellers before any bench power-up and disconnect the flight battery before handling a motor.',
            }),
        ],
        customGroups: [
            { id: 'drive', label: 'Propulsion set', kind: 'drive', options: [{ id: 'standard', label: 'Standard motors and 14 inch propellers', description: 'Practice simulation payload 2 kg.', capacityKg: 2 }, { id: 'high-thrust', label: 'High-thrust motors and 15 inch propellers', description: 'Practice simulation payload 3 kg; shorter flight time.', capacityKg: 3 }] },
            { id: 'battery', label: 'Flight battery', kind: 'power', options: [{ id: 'standard', label: 'Standard pack', description: 'Practice simulation flight time 30 minutes.', loadKg: 0 }, { id: 'extended', label: 'Extended pack', description: 'Practice simulation flight time 38 minutes; uses part of the payload allowance.', loadKg: 0.5 }] },
            { id: 'payload', label: 'Gimbal payload', kind: 'sensors', options: [{ id: 'rgb', label: 'Zoom camera', description: 'Visual inspection.', loadKg: 0.5 }, { id: 'dual', label: 'Zoom and thermal cameras', description: 'Visual and thermal inspection.', loadKg: 0.9 }] },
            { id: 'site', label: 'Operating area', kind: 'mounting', options: [{ id: 'open', label: 'Open site, line of sight', description: 'GNSS position hold available.' }, { id: 'near-steel', label: 'Close to steel structures', description: 'Compass interference likely.', note: 'Practice simulation: near large steel structures, calibrate the compass and keep a larger stand-off distance.' }] },
        ],
        defaultConfig: { drive: 'standard', battery: 'standard', payload: 'rgb', site: 'open' },
        build: buildQuadcopter,
        extraChannels: (ch) => {
            const s = 60 * (ch.uy ?? 0) + 25 * (ch.ux ?? 0) + 4 * (ch.uyaw ?? 0);
            return Object.fromEntries(ROTORS.map((r) => [`r${r.id}`, s * r.dir]));
        },
        frontAzimuthDeg: 60,
    };
}

/* ================================================================================================
 * Inspection ROV (remotely operated vehicle)
 * ============================================================================================== */

const H_THRUSTERS = [
    { id: 'thruster-hfl', name: 'Front-left horizontal thruster', sx: 1, sz: 1, conn: 0 },
    { id: 'thruster-hfr', name: 'Front-right horizontal thruster', sx: 1, sz: -1, conn: 180 },
    { id: 'thruster-hrl', name: 'Rear-left horizontal thruster', sx: -1, sz: 1, conn: 45 },
    { id: 'thruster-hrr', name: 'Rear-right horizontal thruster', sx: -1, sz: -1, conn: 135 },
];
const V_THRUSTERS = [
    { id: 'thruster-vl', name: 'Left vertical thruster', sz: 1, conn: 315 },
    { id: 'thruster-vr', name: 'Right vertical thruster', sz: -1, conn: 225 },
];
const ROV_CAP = { x: -0.225, y: 0.28, r: 0.048 };
const capPoint = (deg: number, dx = 0): Vec3 => [ROV_CAP.x + dx, ROV_CAP.y + ROV_CAP.r * Math.sin((deg * Math.PI) / 180), ROV_CAP.r * Math.cos((deg * Math.PI) / 180)];

/** Ducted thruster built along +Y, centred on the duct: shroud, motor pod, stator vanes, three-blade propeller. */
function thruster(b: RobotBuilder, parent: string, component: string, label: string, o: { at: Vec3; rot?: Vec3; spin: string }): void {
    const g = b.group(b.uid('thr'), parent, { at: o.at, rot: o.rot, label });
    b.part(g, component, `${label} duct shroud`, tube(0.05, 0.045, 0.08, 40), 'plastic-black', { behaviour: 'actuator' });
    b.part(g, component, `${label} motor pod`, cyl(0.024, 0.07, 28), 'alu-anodised', { at: [0, -0.01, 0], behaviour: 'actuator' });
    b.part(g, component, `${label} motor end cap`, cyl(0.018, 0.012, 24), 'alu-dark', { at: [0, -0.051, 0] });
    b.part(g, component, `${label} cable gland`, cyl(0.006, 0.014, 12), 'connector', { at: [0, -0.064, 0] });
    for (let i = 0; i < 3; i += 1) {
        const sg = b.group(b.uid('vane'), g, { rot: [0, i * 120, 0], label: `${label} stator vane` });
        b.part(sg, component, `${label} stator vane`, box(0.023, 0.006, 0.004), 'plastic-black', { at: [0.0345, -0.02, 0] });
    }
    const pg = b.group(b.uid('thprop'), g, { at: [0, 0.02, 0], label: `${label} propeller`, motions: [{ kind: 'rotate', axis: 'y', channel: o.spin }] });
    b.part(pg, component, `${label} propeller hub`, cyl(0.012, 0.016, 20), 'plastic-grey', { behaviour: 'rotating' });
    for (let i = 0; i < 3; i += 1) {
        const bg = b.group(b.uid('thblade'), pg, { rot: [0, i * 120, 0], label: `${label} propeller blade` });
        b.part(bg, component, `${label} propeller blade`, box(0.03, 0.003, 0.016), 'plastic-grey', { at: [0.027, 0, 0], rot: [25, 0, 0], behaviour: 'rotating' });
    }
}

export function buildRov(cfg: RobotConfig): SceneModel {
    const sensors = multi(cfg, 'sensors');
    const gripper = sel(cfg, 'tool', 'gripper') === 'gripper';
    const Lb = sel(cfg, 'battery', 'standard') === 'extended' ? 0.38 : 0.3;
    const b = new RobotBuilder('Inspection ROV');
    const v = b.group('rov', 'root', {
        label: 'ROV vehicle',
        motions: [
            { kind: 'translate', axis: 'x', channel: 'rx' },
            { kind: 'translate', axis: 'y', channel: 'ry' },
            { kind: 'rotate', axis: 'y', channel: 'ryaw' },
        ],
    });

    // Open frame: two side panels with lightening holes, skids, cross members and a mid deck.
    const holes = [-0.22, 0, 0.22].map((x) => circlePts(0.075, 28, x, -0.02));
    for (const sz of [1, -1]) {
        b.part(v, 'frame', 'ROV frame side panel', ext(roundedRect(0.78, 0.42, 0.04), 0.016, holes, 0.002), 'plastic-light', { at: [0, 0.21, sz * 0.26], rot: [-90, 0, 0], labelled: sz > 0, ex: [0, 0, sz * 0.25] });
        b.part(v, 'frame', 'ROV frame skid runner', box(0.8, 0.025, 0.04), 'plastic-black', { at: [0, 0.0125, sz * 0.26] });
    }
    for (const x of [0.36, -0.36]) {
        b.part(v, 'frame', 'ROV frame bottom cross member', box(0.03, 0.03, 0.504), 'alu-dark', { at: [x, 0.03, 0] });
        b.part(v, 'frame', 'ROV frame top cross member', box(0.03, 0.03, 0.504), 'alu-dark', { at: [x, 0.4, 0] });
    }
    b.part(v, 'frame', 'ROV frame mid deck plate', ext(roundedRect(0.5, 0.504, 0.02), 0.012, [], 0.002), 'plastic-light', { at: [0, 0.19, 0] });
    b.part(v, 'frame', 'ROV frame lifting bail', sweep([[-0.12, 0.54, 0], [-0.08, 0.6, 0], [0.08, 0.6, 0], [0.12, 0.54, 0]], 0.008), 'steel', { ex: [0, 0.35, 0] });

    // Ballast and trim weights on the skids.
    for (const x of [0.25, -0.25]) for (const sz of [1, -1]) b.part(v, 'trim-weights', 'ROV trim weight', box(0.06, 0.02, 0.04), 'steel-dark', { at: [x, 0.035, sz * 0.225] });

    // Syntactic foam buoyancy block on top, with ducts for the vertical thrusters.
    const fg = b.group('foam', v, { ex: [0, 0.35, 0], label: 'Buoyancy block' });
    b.part(fg, 'buoyancy', 'ROV syntactic foam buoyancy block', ext(roundedRect(0.8, 0.56, 0.05), 0.12, [circlePts(0.068, 28, 0, 0.16), circlePts(0.068, 28, 0, -0.16)], 0.01), 'paint-yellow', { at: [0, 0.48, 0], labelled: true });
    for (const x of [0.25, -0.25]) b.part(fg, 'buoyancy', 'ROV foam retaining strap', box(0.03, 0.004, 0.58), 'plastic-black', { at: [x, 0.542, 0] });

    // Electronics pressure housing: acrylic tube, saddle clamps, front dome and rear end cap.
    const hg = b.group('housing', v, { ex: [0, 0.2, 0], label: 'Electronics pressure housing' });
    b.part(hg, 'electronics-housing', 'ROV electronics housing tube', tube(0.07, 0.063, 0.38, 48), 'glass-clear', { at: [-0.005, 0.28, 0], rot: [0, 0, -90], labelled: true });
    for (const x of [0.11, -0.11]) {
        b.part(hg, 'electronics-housing', 'ROV housing saddle clamp', box(0.03, 0.02, 0.12), 'plastic-grey', { at: [x, 0.206, 0] });
        b.part(hg, 'electronics-housing', 'ROV housing clamp band', torus(0.071, 0.004), 'steel', { at: [x, 0.28, 0], rot: [0, 90, 0] });
    }
    b.part(hg, 'front-dome', 'ROV front end cap flange', cyl(0.078, 0.02, 40), 'alu-dark', { at: [0.195, 0.28, 0], rot: [0, 0, -90], ex: [0.15, 0, 0] });
    b.part(hg, 'front-dome', 'ROV acrylic camera dome', lathe([[0.07, 0], [0.068, 0.015], [0.06, 0.035], [0.045, 0.055], [0.025, 0.067], [0.001, 0.07]], 40), 'glass-clear', { at: [0.205, 0.28, 0], rot: [0, 0, -90], ex: [0.15, 0, 0] });
    b.part(hg, 'front-dome', 'ROV front flange O-ring', torus(0.066, 0.003), 'rubber', { at: [0.184, 0.28, 0], rot: [0, 90, 0], ex: [0.15, 0, 0] });
    for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        b.part(hg, 'front-dome', 'ROV dome retaining bolt', cyl(0.004, 0.006, 8), 'steel', { at: [0.207, 0.28 + 0.074 * Math.sin(a), 0.074 * Math.cos(a)], rot: [0, 0, -90], ex: [0.15, 0, 0] });
    }
    b.part(hg, 'rear-end-cap', 'ROV rear end cap', cyl(0.078, 0.03, 40), 'alu-dark', { at: [-0.21, 0.28, 0], rot: [0, 0, -90], ex: [-0.15, 0, 0] });
    b.part(hg, 'rear-end-cap', 'ROV rear end cap O-ring', torus(0.066, 0.003), 'rubber', { at: [-0.194, 0.28, 0], rot: [0, 90, 0], ex: [-0.15, 0, 0] });
    for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        b.part(hg, 'rear-end-cap', 'ROV end cap retaining bolt', cyl(0.004, 0.006, 8), 'steel', { at: [-0.227, 0.28 + 0.07 * Math.sin(a), 0.07 * Math.cos(a)], rot: [0, 0, -90], ex: [-0.15, 0, 0] });
    }
    for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) connector(b, hg, 'wet-mate-connectors', 'ROV wet-mate connector', { at: capPoint(deg), rot: ALONG['-x'], size: 0.009 });
    b.part(hg, 'depth-sensor', 'ROV depth sensor body', cyl(0.012, 0.025, 20), 'steel', { at: [-0.2375, 0.28, 0], rot: ALONG['-x'], behaviour: 'sensor' });
    b.part(hg, 'depth-sensor', 'ROV depth sensor port cap', cyl(0.008, 0.006, 16), 'plastic-black', { at: [-0.253, 0.28, 0], rot: ALONG['-x'] });

    // Inside the housing: controller tray, thruster drivers, IMU and compass, leak sensors, tilting camera.
    b.part(hg, 'rov-controller', 'ROV electronics tray', box(0.3, 0.004, 0.1), 'alu', { at: [-0.01, 0.262, 0] });
    b.part(hg, 'rov-controller', 'ROV main controller board', box(0.1, 0.02, 0.08), 'pcb', { at: [0.05, 0.274, 0], behaviour: 'controller' });
    for (const x of [-0.16, -0.12, -0.08]) for (const z of [0.025, -0.025]) b.part(hg, 'thruster-drivers', 'ROV thruster motor driver', box(0.03, 0.012, 0.025), 'pcb', { at: [x, 0.27, z], behaviour: 'controller' });
    b.part(hg, 'imu-compass', 'ROV IMU and compass module', box(0.025, 0.01, 0.025), 'pcb', { at: [-0.03, 0.269, 0], behaviour: 'sensor' });
    b.part(hg, 'leak-sensors', 'ROV electronics housing leak probe', box(0.02, 0.004, 0.015), 'copper', { at: [-0.17, 0.222, 0], behaviour: 'sensor' });
    b.part(hg, 'leak-sensors', 'ROV leak alarm LED', box(0.006, 0.006, 0.006), 'led-red', { at: [-0.12, 0.267, 0.045], behaviour: 'indicator' });
    b.part(hg, 'camera-tilt', 'ROV camera tilt servo', box(0.025, 0.03, 0.03), 'motor-black', { at: [0.15, 0.28, 0], behaviour: 'actuator' });
    const tg = b.group('cam-tilt', hg, { at: [0.19, 0.28, 0], label: 'Camera tilt', motions: [{ kind: 'rotate', axis: 'z', channel: 'ctilt' }] });
    b.part(tg, 'camera-tilt', 'ROV camera tilt bracket', box(0.012, 0.04, 0.004), 'alu', { at: [0, 0, 0.024] });
    camera(b, tg, 'main-camera', 'ROV main camera', { at: [0.022, 0, 0], rot: [0, 90, 0], s: 0.04 });

    // Battery housing under the mid deck.
    const bg = b.group('batt', v, { ex: [0, -0.1, 0.4], label: 'Battery housing' });
    b.part(bg, 'battery', 'ROV battery housing tube', tube(0.055, 0.049, Lb, 40), 'alu-anodised', { at: [0, 0.12, 0], rot: [0, 0, -90], labelled: true });
    for (const sx of [1, -1]) b.part(bg, 'battery', 'ROV battery housing end cap', cyl(0.058, 0.02, 36), 'alu-dark', { at: [sx * (Lb / 2 + 0.01), 0.12, 0], rot: [0, 0, -90] });
    b.part(bg, 'battery', 'ROV battery pack', box(Lb - 0.04, 0.06, 0.06), 'battery-pack', { at: [0, 0.12, 0] });
    for (const x of [0.08, -0.08]) b.part(bg, 'battery', 'ROV battery housing strap', box(0.025, 0.012, 0.11), 'steel', { at: [x, 0.18, 0] });
    connector(b, bg, 'battery', 'ROV battery housing connector', { at: [-(Lb / 2 + 0.02), 0.12, 0], rot: ALONG['-x'], size: 0.008 });
    b.part(bg, 'battery', 'ROV battery power cable', sweep([[-(Lb / 2 + 0.036), 0.12, 0], [-0.29, 0.17, 0.0], capPoint(270, -0.02)], 0.005), 'cable-black', { behaviour: 'equipment' });
    b.part(bg, 'leak-sensors', 'ROV battery housing leak probe', box(0.02, 0.004, 0.015), 'copper', { at: [-0.1, 0.075, 0], behaviour: 'sensor' });

    // Thrusters: four vectored horizontal thrusters and two vertical thrusters.
    for (const t of H_THRUSTERS) {
        const theta = (Math.atan2(-t.sz, t.sx) * 180) / Math.PI;
        const c: Vec3 = [t.sx * 0.3, 0.3, t.sz * 0.17];
        thruster(b, v, t.id, t.name, { at: c, rot: [0, theta, -90], spin: `tp-${t.id}` });
        b.part(v, t.id, `${t.name} mounting bracket`, box(0.04, 0.03, 0.045), 'alu-dark', { at: [t.sx * 0.3, 0.3, t.sz * 0.2325] });
        const k = 0.071 / Math.SQRT2;
        const end: Vec3 = [c[0] - t.sx * k, c[1], c[2] - t.sz * k];
        const p0 = capPoint(t.conn, -0.02);
        const p1: Vec3 = [p0[0] - 0.04, p0[1], p0[2] * 1.5];
        const mid: Vec3 = [(p1[0] + end[0]) / 2, Math.max(p1[1], end[1]) + 0.05, (p1[2] + end[2]) / 2 + t.sz * 0.04];
        b.part(v, 'thruster-cables', `${t.name} cable`, sweep([p0, p1, mid, end], 0.004), 'cable-black', { behaviour: 'equipment' });
    }
    for (const t of V_THRUSTERS) {
        thruster(b, fg, t.id, t.name, { at: [0, 0.48, t.sz * 0.16], spin: `tp-${t.id}` });
        const p0 = capPoint(t.conn, -0.02);
        const p1: Vec3 = [p0[0] - 0.04, p0[1] + 0.03, p0[2] * 1.5];
        const end: Vec3 = [0, 0.409, t.sz * 0.16];
        b.part(v, 'thruster-cables', `${t.name} cable`, sweep([p0, p1, [-0.14, 0.4, t.sz * 0.11], end], 0.004), 'cable-black', { behaviour: 'equipment' });
    }

    // Lights on the lower front of the frame.
    for (const sz of [1, -1]) {
        b.part(v, 'lights', 'ROV light mounting bracket', box(0.02, 0.08, 0.02), 'alu-dark', { at: [0.365, 0.085, sz * 0.14] });
        b.part(v, 'lights', 'ROV LED light pod', cyl(0.025, 0.06, 28), 'alu-anodised', { at: [0.4, 0.12, sz * 0.14], rot: [0, 0, -90], behaviour: 'indicator' });
        b.part(v, 'lights', 'ROV LED light lens', cyl(0.022, 0.004, 28), 'led-amber', { at: [0.432, 0.12, sz * 0.14], rot: [0, 0, -90], behaviour: 'indicator' });
        b.part(v, 'lights', 'ROV light cable', sweep([[0.37, 0.12, sz * 0.14], [0.3, 0.17, sz * 0.1], [0.22, 0.215, sz * 0.05]], 0.003), 'cable-black', { behaviour: 'equipment' });
    }

    // Optional sensors and tool.
    if (sensors.includes('sonar')) {
        b.part(v, 'sonar', 'ROV imaging sonar head', cyl(0.03, 0.09, 28), 'paint-dark', { at: [0.33, 0.37, 0], rot: [90, 0, 0], behaviour: 'sensor', labelled: true });
        b.part(v, 'sonar', 'ROV sonar transducer face', box(0.004, 0.045, 0.07), 'lens-dark', { at: [0.361, 0.37, 0], behaviour: 'sensor' });
        b.part(v, 'sonar', 'ROV sonar cable', sweep([[0.3, 0.37, 0.04], [0.25, 0.36, 0.06], [0.2, 0.33, 0.07]], 0.003), 'cable-black', { behaviour: 'equipment' });
    }
    if (sensors.includes('aux-camera')) {
        b.part(v, 'aux-camera', 'ROV downward camera bracket', box(0.05, 0.05, 0.02), 'alu-dark', { at: [-0.34, 0.07, 0] });
        camera(b, v, 'aux-camera', 'ROV downward camera', { at: [-0.31, 0.1, 0], rot: [90, 0, 0], s: 0.035 });
    }
    if (gripper) {
        const gg = b.group('gripper', v, { ex: [0.3, 0, 0], label: 'Gripper' });
        b.part(gg, 'gripper', 'ROV gripper mounting clamp', box(0.04, 0.05, 0.08), 'alu-dark', { at: [0.36, 0.07, 0] });
        b.part(gg, 'gripper', 'ROV gripper actuator body', cyl(0.03, 0.12, 28), 'alu-anodised', { at: [0.43, 0.07, 0], rot: [0, 0, -90], behaviour: 'actuator' });
        b.part(gg, 'gripper', 'ROV gripper jaw base', box(0.02, 0.04, 0.07), 'steel-dark', { at: [0.5, 0.07, 0] });
        for (const side of [1, -1]) {
            const jg = b.group(b.uid('jaw'), gg, { at: [0.51, 0.07, side * 0.012], label: 'Gripper jaw', motions: [{ kind: 'translate', axis: 'z', channel: 'grip', scale: side * 0.5 }] });
            b.part(jg, 'gripper', 'ROV gripper jaw', box(0.07, 0.03, 0.008), 'steel', { at: [0.035, 0, 0], behaviour: 'translating' });
            b.part(jg, 'gripper', 'ROV gripper jaw pad', box(0.015, 0.03, 0.006), 'pad-urethane', { at: [0.06, 0, -side * 0.006] });
        }
        b.part(gg, 'gripper', 'ROV gripper cable', sweep([[0.37, 0.09, 0.03], [0.3, 0.15, 0.04], [0.2, 0.215, 0.03]], 0.003), 'cable-black', { behaviour: 'equipment' });
    }

    // Tether: pigtail to the top connector, strain relief on the rear frame, run to the deck reel.
    b.part(v, 'tether', 'ROV tether pigtail', sweep([capPoint(90, -0.02), [-0.31, 0.38, 0], [-0.36, 0.41, 0]], 0.006), 'cable-orange', { behaviour: 'equipment' });
    b.part(v, 'tether', 'ROV tether termination bracket', box(0.05, 0.03, 0.06), 'alu-dark', { at: [-0.37, 0.415, 0] });
    b.part(v, 'tether', 'ROV tether strain relief', lathe(solidProfile([[0.022, 0], [0.022, 0.02], [0.012, 0.06], [0.01, 0.08]]), 24), 'rubber', { at: [-0.395, 0.415, 0], rot: ALONG['-x'] });
    b.part(v, 'tether', 'ROV tether', sweep([[-0.47, 0.415, 0], [-0.7, 0.35, 0.05], [-0.95, 0.06, 0.1], [-1.3, 0.015, 0.1], [-1.6, 0.03, 0.05], [-1.85, 0.3, 0]], 0.009), 'cable-orange', { behaviour: 'equipment', labelled: true });

    // Deck and tether management reel (fixtures).
    b.part('root', 'deck-reel', 'Vessel deck plate', box(3.6, 0.01, 1.8), 'floor-plate', { at: [-0.8, -0.005, 0] });
    const rx = -2.05;
    b.part('root', 'deck-reel', 'Tether reel base frame', box(0.6, 0.05, 0.56), 'paint-dark', { at: [rx, 0.025, 0] });
    for (const sz of [1, -1]) {
        b.part('root', 'deck-reel', 'Tether reel side stand', box(0.06, 0.38, 0.04), 'paint-dark', { at: [rx, 0.24, sz * 0.24] });
        b.part('root', 'deck-reel', 'Tether reel drum flange', cyl(0.3, 0.015, 40), 'paint-yellow', { at: [rx, 0.4, sz * 0.19], rot: [90, 0, 0] });
    }
    b.part('root', 'deck-reel', 'Tether reel drum', cyl(0.22, 0.36, 40), 'paint-yellow', { at: [rx, 0.4, 0], rot: [90, 0, 0] });
    b.part('root', 'deck-reel', 'Tether wound on the reel', cyl(0.235, 0.34, 40), 'cable-orange', { at: [rx, 0.4, 0], rot: [90, 0, 0] });
    b.part('root', 'deck-reel', 'Tether reel axle', cyl(0.025, 0.54, 20), 'steel', { at: [rx, 0.4, 0], rot: [90, 0, 0] });
    b.part('root', 'deck-reel', 'Tether reel slip ring', cyl(0.05, 0.06, 24), 'alu-dark', { at: [rx, 0.4, 0.3], rot: [90, 0, 0] });
    b.part('root', 'deck-reel', 'Tether reel drive motor', box(0.12, 0.1, 0.1), 'motor-black', { at: [rx, 0.1, -0.2] });

    return b.model({
        viewDistance: 3.3,
        target: [-0.65, 0.25, 0],
        provenance: platformProvenance('open-frame inspection ROV (remotely operated underwater vehicle)'),
        omissions: [
            'The tether is drawn from the vehicle to the deck reel at the home pose; tether slack and drag in the water are not simulated.',
            'Heave lifts the vehicle off the deck as a straight move; launch and recovery equipment and the water itself are not drawn.',
            'Thruster spin is a visual effect that follows the vehicle motion; it is not a hydrodynamic simulation.',
            'Pressure housings are shown with transparent walls so the electronics can be seen; real housings may be aluminium.',
        ],
    });
}

function rovComponents(): ComponentDef[] {
    const thrusterSpecs = [practice('Thrust', '5 kgf forward, 4 kgf reverse'), practice('Supply', '48 V')];
    return [
        assembly('robot', 'Inspection ROV system', null, 'Vehicle, tether and the deck reel.'),
        assembly('structure', 'Vehicle structure', 'robot', 'Open frame, buoyancy and trim.'),
        compM('frame', 'Open frame', 'structure', 'structure', 'Side panels, skids and cross members that carry every other part and protect the thrusters.', mat('Polyethylene panels and anodised aluminium cross members; plastics and anodised aluminium resist seawater corrosion.', 'Inferred'), { specs: [practice('Frame size', '800 x 560 x 600 mm')], maintenance: 'Rinse with fresh water after every dive and check the fasteners for corrosion.' }),
        compM('buoyancy', 'Syntactic foam buoyancy block', 'structure', 'structure', 'Makes the vehicle slightly positively buoyant and puts the centre of buoyancy above the centre of mass, so it floats upright.', mat('Syntactic foam: hollow glass microspheres in a resin matrix, rated for the working depth.', 'Inferred'), { specs: [practice('Depth rating', '300 m'), practice('Net buoyancy', '+0.3 kg')] }),
        compM('trim-weights', 'Ballast and trim weights', 'structure', 'structure', 'Small weights moved along the skids to trim the vehicle level and near-neutral in the water.', mat('Coated steel or lead weights.'), { specs: [practice('Trim range', '0.4 kg')] }),
        assembly('housings', 'Pressure housings and connectors', 'robot', 'Electronics and battery housings, end caps and wet-mate connectors.'),
        compM('electronics-housing', 'Electronics pressure housing', 'structure', 'housings', 'Pressure-resistant tube that keeps the electronics dry at depth.', mat('Cast acrylic or anodised aluminium tube with O-ring sealed end caps.', 'Inferred'), { specs: [practice('Depth rating', '300 m'), practice('Tube diameter', '140 mm')], maintenance: 'Inspect and grease the O-rings before every dive; check for scratches across sealing surfaces.' }),
        compM('front-dome', 'Front dome end cap', 'structure', 'housings', 'Transparent dome that lets the camera see out and resists the water pressure.', mat('Cast acrylic dome in an anodised aluminium flange with an O-ring seal.', 'Inferred'), { maintenance: 'Clean with fresh water and a soft cloth; replace a scratched dome.' }),
        compM('rear-end-cap', 'Rear end cap', 'structure', 'housings', 'Seals the rear of the housing and carries the connectors and the depth sensor.', mat('Anodised aluminium cap with double O-ring seals.', 'Inferred'), { maintenance: 'Grease the O-rings and check the sealing groove for sand or hair.' }),
        compM('wet-mate-connectors', 'Wet-mate connectors', 'cabling', 'housings', 'Underwater connectors for the thrusters, battery and tether: they seal when mated.', mat('Corrosion-resistant connector bodies with rubber seals and plated contacts.', 'Inferred'), { maintenance: 'Rinse after every dive, lubricate with the specified grease and fit dummy plugs on unused ports.' }),
        compM('battery', 'Battery housing and pack', 'power', 'housings', 'Sealed lithium-ion pack that powers the vehicle; the tether carries data and charging power.', mat('Lithium-ion cells with a BMS in a sealed aluminium tube.', 'Inferred'), { partRef: 'battery-and-bms', specs: [practice('Capacity', '14.8 V, 18 Ah'), practice('Runtime', '3 h')], maintenance: 'Charge only with the housing open and vented; check the BMS log.' }),
        assembly('propulsion', 'Propulsion', 'robot', 'Six thrusters and their motor drivers.'),
        ...H_THRUSTERS.map((t) => compM(t.id, t.name, 'actuator', 'propulsion', 'Ducted brushless thruster set at 45 degrees; together the four vectored thrusters give surge, sway and yaw.', mat('Plastic duct and propeller, anodised aluminium motor pod with a flooded or oil-filled brushless motor.'), { partRef: 'bldc-motor', specs: thrusterSpecs, maintenance: 'Check the propeller for line or weed after every dive and turn it by hand for roughness.' })),
        ...V_THRUSTERS.map((t) => compM(t.id, t.name, 'actuator', 'propulsion', 'Ducted brushless thruster pointing up and down through the buoyancy block for heave.', mat('Plastic duct and propeller, anodised aluminium motor pod.'), { partRef: 'bldc-motor', specs: thrusterSpecs })),
        compM('thruster-drivers', 'Thruster motor drivers (6)', 'controller', 'propulsion', 'Electronic speed controllers that drive the six thruster motors from the controller commands.', mat('Power electronics on circuit boards inside the electronics housing.'), { partRef: 'servo-drive-amplifier', specs: [practice('Continuous current', '25 A each')] }),
        compM('thruster-cables', 'Thruster cables', 'cabling', 'propulsion', 'Molded underwater cables from each thruster to its wet-mate connector.', mat('Polyurethane-jacketed copper cables with molded boots.')),
        assembly('control', 'Control and navigation', 'robot', 'Controller, IMU and compass, depth sensor, sonar and leak sensors.'),
        compM('rov-controller', 'ROV controller', 'controller', 'control', 'Runs depth and heading hold, mixes the pilot commands into six thruster commands and talks to the surface over the tether.', mat('Embedded computer on an aluminium tray.'), { specs: [practice('Control loop rate', '100 Hz')] }),
        compM('imu-compass', 'IMU and compass', 'sensor', 'rov-controller', 'Measures attitude, rotation rates and heading for heading hold and stabilisation.', mat('MEMS sensors and magnetometer on a circuit board.'), { partRef: 'imu', specs: [practice('Heading accuracy', '2 degrees')] }),
        compM('depth-sensor', 'Depth sensor', 'sensor', 'control', 'Pressure sensor whose reading gives the depth for depth hold.', mat('Stainless steel pressure transducer.'), { specs: [practice('Range', '0 to 300 m'), typical('Pressure rise', 'about 1 bar per 10 m of seawater')] }),
        compM('leak-sensors', 'Leak sensors', 'safety', 'control', 'Probes in each housing that alarm at the first drop of water so the pilot can surface before damage spreads.', mat('Exposed conductive probes on small circuit boards.'), { maintenance: 'Test each probe with a damp swab before the dive.' }),
        compM('sonar', 'Imaging sonar', 'sensor', 'control', 'Sees structures and obstacles in turbid water where the camera cannot.', mat('Sealed housing with a polyurethane acoustic window.'), { specs: [practice('Range', '50 m')] }),
        assembly('vision', 'Cameras and lights', 'robot', 'Tilting main camera, optional downward camera and lights.'),
        compM('main-camera', 'Main camera', 'sensor', 'vision', 'Forward camera inside the dome for piloting and inspection video.', mat('Camera module with a glass lens.'), { partRef: '2d-camera', specs: [practice('Resolution', '1920 x 1080 pixels')] }),
        compM('camera-tilt', 'Camera tilt servo', 'actuator', 'vision', 'Tilts the main camera up and down inside the dome.', mat('Small servo motor with an aluminium bracket.'), { partRef: 'servo-motor', specs: [practice('Tilt range', 'plus or minus 60 degrees')] }),
        compM('aux-camera', 'Downward camera', 'sensor', 'vision', 'Looks down at the seabed or the structure below the vehicle.', mat('Sealed camera housing with a glass window.'), { partRef: '2d-camera' }),
        compM('lights', 'LED lights', 'sensor', 'vision', 'Light the scene for the cameras; daylight fades quickly with depth.', mat('LED modules in sealed aluminium pods.'), { partRef: 'industrial-lighting', specs: [practice('Output', '1500 lumen each')] }),
        assembly('tether-system', 'Tether and tether management', 'robot', 'Tether, strain relief and deck reel.'),
        compM('tether', 'Tether with strain relief', 'cabling', 'tether-system', 'Carries data (and charging power) between the vehicle and the surface; the strain relief takes the pull off the connector.', mat('Neutrally buoyant tether with a strength member, polyurethane jacket and a rubber strain relief.', 'Inferred'), { specs: [practice('Length', '300 m'), practice('Breaking strength', '100 kg')], maintenance: 'Inspect the jacket for cuts and kinks; never pull the vehicle by the connector.' }),
        comp('deck-reel', 'Deck and tether reel', 'structure', 'tether-system', 'Vessel deck and the tether management reel with slip ring.', { material: 'Steel deck; painted steel reel.', fixture: true }),
        assembly('tooling', 'Tooling', 'robot', 'Optional single-function gripper.'),
        compM('gripper', 'Single-function gripper', 'end-effector', 'tooling', 'Opens and closes to pick up small objects or hold onto a structure.', mat('Anodised aluminium body, stainless steel jaws.', 'Inferred'), { partRef: 'parallel-gripper', specs: [practice('Jaw opening', '40 mm'), practice('Grip force', '50 N')] }),
    ];
}

export function makeRov(): RobotModelSource {
    const all = rovComponents();
    const comps = (cfg: RobotConfig) => {
        const s = multi(cfg, 'sensors');
        const tool = sel(cfg, 'tool', 'gripper');
        return all.filter((c) => !(c.id === 'sonar' && !s.includes('sonar')) && !(c.id === 'aux-camera' && !s.includes('aux-camera')) && !((c.id === 'gripper' || c.id === 'tooling') && tool !== 'gripper'));
    };
    const hThr = H_THRUSTERS.map((t) => t.id);
    const vThr = V_THRUSTERS.map((t) => t.id);
    const thrSteps = [
        ...H_THRUSTERS.map((t) => ({ component: t.id, on: 'frame', point: `${t.name.replace(' horizontal thruster', '')} corner bracket`, orient: ['Duct at 45 degrees, propeller towards the outside', 'Duct straight fore and aft'] as [string, ...string[]], connect: conn([['mechanical', 'Bolt the thruster to its corner bracket'], ['electrical', 'Route its cable to the rear end cap']]), explain: 'Four thrusters at 45 degrees can push the vehicle forward, sideways and turn it, by combining their thrusts.', hint: 'Frame corner.', wrong: [['mechanical', 'Fit the propeller of the opposite hand'], ['electrical', 'Connect the thruster to the wrong driver port']] as [ConnectionKind, string][] })),
        ...V_THRUSTERS.map((t) => ({ component: t.id, on: 'buoyancy', point: `${t.sz > 0 ? 'Left' : 'Right'} duct through the foam`, orient: ['Axis vertical', 'Axis horizontal'] as [string, ...string[]], connect: conn([['mechanical', 'Fix the thruster in the foam duct'], ['electrical', 'Route its cable to the rear end cap']]), explain: 'The vertical thrusters push the vehicle down against its small positive buoyancy, or up.', hint: 'Through the foam block.', wrong: [['mechanical', 'Mount the thruster with the duct blocked by the foam'], ['electrical', 'Swap the left and right vertical thruster cables']] as [ConnectionKind, string][] })),
    ];
    return {
        id: 'inspection-rov',
        familyId: 'fam-underwater-marine',
        robotType: 'ROV (remotely operated vehicle)',
        detail: 'overview',
        name: 'Inspection ROV (Remotely Operated Vehicle)',
        genericLabel: 'Generic open-frame inspection ROV with vectored thrusters and tether',
        description: 'A tethered underwater vehicle piloted from the surface: cameras, lights and sonar inspect hulls, pipelines and underwater structures, and a small gripper picks up objects.',
        applications: ['Ship hull and propeller inspection', 'Pipeline, dam and offshore structure inspection', 'Aquaculture net and mooring checks'],
        characteristics: ['Open frame with syntactic foam buoyancy', 'Four vectored and two vertical thrusters', 'Pressure housing with camera dome, depth sensor, IMU and compass, leak sensors', 'Tether to a deck reel; Practice simulation depth rating 300 m'],
        provenance: 'Simplified educational model',
        provenanceNote: PROVENANCE_NOTE,
        industryIds: ['mining-and-inspection', 'research-and-development'],
        applicationIds: ['app-inspection-testing'],
        classificationId: 'underwater-robots',
        components: all,
        componentsFor: comps,
        joints: [
            { id: 'surge', name: 'Surge (forward travel)', type: 'prismatic', channel: 'rx', min: -1500, max: 2000, home: 0, componentIds: hThr, description: 'Moves forward or back with the vectored horizontal thrusters (Practice simulation path).' },
            { id: 'heave', name: 'Heave (up and down)', type: 'prismatic', channel: 'ry', min: 0, max: 1500, home: 0, componentIds: vThr, description: 'Rises and descends with the vertical thrusters. At 0 the vehicle rests on the deck on its skids.' },
            { id: 'yaw', name: 'Heading (yaw)', type: 'revolute', channel: 'ryaw', min: -180, max: 180, home: 0, componentIds: hThr, description: 'Turns on the spot by running diagonal thrusters in opposite directions.' },
            { id: 'camera-tilt', name: 'Camera tilt', type: 'revolute', channel: 'ctilt', min: -60, max: 60, home: 0, componentIds: ['camera-tilt', 'main-camera'], description: 'Tilts the main camera down (negative) or up inside the dome.' },
            { id: 'gripper', name: 'Gripper opening', type: 'prismatic', channel: 'grip', min: 0, max: 40, home: 0, componentIds: ['gripper'], description: 'Opens the gripper jaws (0 is closed).' },
        ],
        sequences: [
            {
                id: 'structure-inspection',
                name: 'Inspect a structure and recover a sample',
                description: 'Lifts off the deck, moves out, looks along the structure, picks up a small object with the gripper and returns (Practice simulation path).',
                poses: [
                    { label: 'On deck', joints: { surge: 0, heave: 0, yaw: 0, 'camera-tilt': 0, gripper: 0 } },
                    { label: 'Lift off', joints: { surge: 0, heave: 600, yaw: 0, 'camera-tilt': 0, gripper: 0 } },
                    { label: 'Move out', joints: { surge: 1500, heave: 600, yaw: 0, 'camera-tilt': 0, gripper: 0 } },
                    { label: 'Look down the structure', joints: { surge: 1500, heave: 600, yaw: 30, 'camera-tilt': -40, gripper: 0 } },
                    { label: 'Look along it', joints: { surge: 1500, heave: 600, yaw: -30, 'camera-tilt': 10, gripper: 0 } },
                    { label: 'Descend and open the gripper', joints: { surge: 1500, heave: 200, yaw: 0, 'camera-tilt': -50, gripper: 40 } },
                    { label: 'Close on the object', joints: { surge: 1500, heave: 200, yaw: 0, 'camera-tilt': -50, gripper: 10 } },
                    { label: 'Return', joints: { surge: 0, heave: 600, yaw: 0, 'camera-tilt': 0, gripper: 10 } },
                    { label: 'Land on deck', joints: { surge: 0, heave: 0, yaw: 0, 'camera-tilt': 0, gripper: 10 } },
                ],
            },
            {
                id: 'predive-check',
                name: 'Pre-dive function check',
                description: 'On deck: tilts the camera, cycles the gripper and lifts the vehicle briefly, as in a pre-dive check.',
                poses: [
                    { label: 'Home', joints: { surge: 0, heave: 0, yaw: 0, 'camera-tilt': 0, gripper: 0 } },
                    { label: 'Camera down', joints: { surge: 0, heave: 0, yaw: 0, 'camera-tilt': -60, gripper: 0 } },
                    { label: 'Camera up', joints: { surge: 0, heave: 0, yaw: 0, 'camera-tilt': 60, gripper: 0 } },
                    { label: 'Gripper open', joints: { surge: 0, heave: 0, yaw: 0, 'camera-tilt': 0, gripper: 40 } },
                    { label: 'Gripper closed', joints: { surge: 0, heave: 0, yaw: 0, 'camera-tilt': 0, gripper: 0 } },
                    { label: 'Short lift', joints: { surge: 0, heave: 300, yaw: 0, 'camera-tilt': 0, gripper: 0 } },
                    { label: 'Set down', joints: { surge: 0, heave: 0, yaw: 0, 'camera-tilt': 0, gripper: 0 } },
                ],
            },
        ],
        sim: { payloadKg: 5, reachMm: 0, speedNote: 'Practice simulation: 1.5 m/s forward, 0.5 m/s vertical; 300 m depth rating.', massKg: 18, moveSeconds: 2.5 },
        learn: {
            definition: verified('Underwater robots are named among the service and specialised robots and among the other mobility types in the research.', SRC.domains, SRC.mobility),
            purpose: inferred('Takes cameras, sonar and tools under water to inspect hulls, pipelines and structures without sending divers.', SRC.domains),
            workingPrinciple: generic('Foam makes the vehicle float slightly; thrusters push it in every direction. The pilot drives it from the surface through the tether while the controller holds depth (from the pressure sensor) and heading (from the IMU and compass).'),
            architecture: verified('Pressure-resistant enclosure, buoyancy material, ballast and trim, thrusters with motor drivers, a tether with tether management, depth sensor, IMU and compass, sonar, cameras, lights, leak sensors and corrosion-resistant seals and connectors.', EQUIP),
            dof: generic('Up to six degrees of freedom in the water; this layout controls surge, sway, heave and yaw, while buoyancy keeps it upright (pitch and roll are passively stable).'),
            materials: verified('Underwater construction must be pressure-resistant and corrosion-resistant.', EQUIP),
            actuation: verified('Thrusters with motor drivers; ballast and trim.', EQUIP),
            sensors: verified('Depth sensor, IMU and compass, sonar or acoustic positioning, cameras and leak sensors.', EQUIP),
            controller: inferred('An embedded controller in the housing runs depth and heading hold and the thruster mixing; the pilot station at the surface connects through the tether.', EQUIP),
            advantages: ['Keeps divers out of deep, cold or dangerous water', 'Long working time with surface power or charging through the tether', 'Recorded, repeatable inspection video'],
            limitations: ['The tether limits range and catches on structures', 'Poor visibility in turbid water', 'Currents can exceed the thruster force'],
            maintenance: ['Rinse with fresh water after every dive', 'Inspect and grease every O-ring and connector', 'Test the leak sensors before each dive', 'Check thrusters for fouling'],
            commonFaults: ['Leaks at O-rings or connectors', 'Thrusters fouled by line or weed', 'Tether damage from kinks or abrasion', 'Scratched or fouled camera dome'],
            industrialUsage: inferred('Inspection of ship hulls, ports, dams, pipelines, offshore structures and aquaculture installations.', SRC.domains),
        },
        assembly: steps(all, [
            { component: 'frame', on: null, point: 'Assembly stand on deck', orient: ['Skids down, lifting bail mounts on top', 'Upside down'], connect: conn([['mechanical', 'Assemble the side panels, cross members and mid deck with stainless fasteners']]), explain: 'The open frame carries everything and protects the thrusters from knocks.', hint: 'Start with the frame.', wrong: [['mechanical', 'Use plain steel screws that will corrode in seawater'], ['mechanical', 'Fasten with two bolts only and torque later']] },
            { component: 'trim-weights', on: 'frame', point: 'Inside the skids', orient: ['Low and evenly spaced', 'Bunched at one end'], connect: conn([['mechanical', 'Bolt the weights to the skids']]), explain: 'Weights low in the frame and foam high on top keep the vehicle upright; moving them trims it level.', hint: 'On the skids.' },
            { component: 'electronics-housing', on: 'frame', point: 'Saddle clamps on the mid deck', orient: ['Camera end forward', 'Camera end backward'], connect: conn([['mechanical', 'Clamp the tube in the saddles without squeezing it']]), explain: 'The housing keeps the electronics dry; over-tight clamps can crack an acrylic tube.', hint: 'Centre of the frame.' },
            { component: 'rov-controller', on: 'electronics-housing', point: 'Electronics tray in the tube', orient: ['Connectors towards the rear end cap', 'Connectors towards the dome'], connect: conn([['electrical', 'Connect the supply from the battery connector'], ['data', 'Connect the tether interface']]), explain: 'The controller runs depth and heading hold and talks to the surface.', hint: 'On the tray.' },
            { component: 'imu-compass', on: 'rov-controller', point: 'Tray centre, aligned with the vehicle axis', orient: ['Arrow pointing forward', 'Arrow pointing sideways'], connect: conn([['data', 'Connect to the controller']]), explain: 'The heading reference must be aligned with the vehicle and away from the motor currents.', hint: 'Middle of the tray.' },
            { component: 'thruster-drivers', on: 'rov-controller', point: 'Rear of the tray', orient: ['Heat spreaders against the tray', 'Away from the tray'], connect: conn([['electrical', 'Connect the power bus'], ['data', 'Connect the six command lines in thruster order']]), explain: 'Each driver powers one thruster; the tray carries their heat to the housing wall and the water.', hint: 'Rear of the tray.' },
            { component: 'leak-sensors', on: 'electronics-housing', point: 'Lowest point of each housing', orient: ['Probes at the bottom', 'Probes at the top'], connect: conn([['data', 'Connect the leak inputs to the controller']]), explain: 'Water collects at the bottom first, so that is where the probes sit.', hint: 'Bottom of the housings.' },
            { component: 'camera-tilt', on: 'rov-controller', point: 'Front of the tray', orient: ['Tilt axis across the vehicle', 'Tilt axis along the vehicle'], connect: conn([['mechanical', 'Screw the servo to the tray front'], ['electrical', 'Connect the servo supply and signal']]), explain: 'Tilting the camera inside the dome changes the view without moving the vehicle.', hint: 'Front of the tray.' },
            { component: 'main-camera', on: 'camera-tilt', point: 'Tilt bracket', orient: ['Lens forward, centred in the dome', 'Lens backward'], connect: conn([['mechanical', 'Clamp the camera in the bracket'], ['data', 'Connect the video cable']]), explain: 'Centred in the dome the image stays sharp across the tilt range.', hint: 'In the bracket.' },
            { component: 'front-dome', on: 'electronics-housing', point: 'Front of the tube', orient: ['O-ring seated and greased', 'O-ring dry and twisted'], connect: conn([['mechanical', 'Fit the flange and dome and torque the bolts evenly']]), explain: 'A clean, greased, untwisted O-ring is what keeps the sea out.', hint: 'Front of the tube.', wrong: [['mechanical', 'Fit the O-ring dry'], ['mechanical', 'Tighten one bolt fully before the others']] },
            { component: 'rear-end-cap', on: 'electronics-housing', point: 'Rear of the tube', orient: ['Connectors facing out', 'Connectors facing in'], connect: conn([['mechanical', 'Fit the end cap with greased O-rings and torque the bolts evenly'], ['electrical', 'Connect the internal side of each penetrator']]), explain: 'The rear cap carries all the connections through the pressure boundary.', hint: 'Rear of the tube.', wrong: [['mechanical', 'Fit the end cap with a grain of sand on the O-ring'], ['electrical', 'Leave an internal connector unplugged']] },
            { component: 'wet-mate-connectors', on: 'rear-end-cap', point: 'Ports on the rear end cap', orient: ['Keyed and fully seated', 'Forced in rotated'], connect: conn([['electrical', 'Screw in each bulkhead connector with its seal']]), explain: 'Wet-mate connectors seal when mated; unused ports get dummy plugs.', hint: 'Rear cap ports.', wrong: [['electrical', 'Leave an unused port open without a dummy plug'], ['electrical', 'Mate the connectors without grease']] },
            { component: 'depth-sensor', on: 'rear-end-cap', point: 'Centre port of the rear cap', orient: ['Sensing port facing the water', 'Sensing port blocked'], connect: conn([['mechanical', 'Screw in with its O-ring'], ['data', 'Connect to the controller']]), explain: 'Water pressure rises about one bar for every ten metres, so pressure gives depth.', hint: 'Centre of the rear cap.' },
            { component: 'battery', on: 'frame', point: 'Under the mid deck', orient: ['Connector to the rear', 'Connector to the front'], connect: conn([['mechanical', 'Strap the battery housing under the deck'], ['electrical', 'Connect the battery cable to the rear end cap']]), explain: 'The heavy battery sits low, helping keep the vehicle upright.', hint: 'Under the mid deck.' },
            { component: 'buoyancy', on: 'frame', point: 'Top of the frame', orient: ['Thruster ducts over the vertical thruster positions', 'Turned 90 degrees'], connect: conn([['mechanical', 'Strap the foam block to the frame']]), explain: 'Foam high on the vehicle puts the centre of buoyancy above the centre of mass.', hint: 'On top.', wrong: [['mechanical', 'Screw directly into the foam without load spreaders'], ['mechanical', 'Fit the foam with the ducts blocked']] },
            ...thrSteps,
            { component: 'thruster-cables', on: 'wet-mate-connectors', point: 'From each thruster to its rear cap port', orient: ['Tied along the frame clear of the ducts', 'Loose near the propellers'], connect: conn([['electrical', 'Mate each thruster cable to its port and tie it to the frame']]), explain: 'A loose cable can be pulled into a propeller.', hint: 'Along the frame.', wrong: [['electrical', 'Plug a thruster into the wrong port'], ['mechanical', 'Leave a cable loop in front of a duct']] },
            { component: 'lights', on: 'frame', point: 'Lower front of the frame', orient: ['Facing forward, either side of the camera view', 'Facing back'], connect: conn([['mechanical', 'Bolt the light brackets'], ['electrical', 'Connect the light cables']]), explain: 'Lights set apart from the camera reduce glare from particles in the water.', hint: 'Lower front.' },
            { component: 'sonar', on: 'frame', point: 'Front top cross member', orient: ['Transducer face forward', 'Face backward'], connect: conn([['mechanical', 'Clamp to the cross member'], ['data', 'Connect to the controller']]), explain: 'Sonar sees structures in water too murky for the camera.', hint: 'Front top.' },
            { component: 'aux-camera', on: 'frame', point: 'Rear bottom cross member', orient: ['Looking down', 'Looking up'], connect: conn([['mechanical', 'Bolt the bracket'], ['data', 'Connect the video cable']]), explain: 'A downward view helps when landing on or following the bottom.', hint: 'Rear, underneath.' },
            { component: 'gripper', on: 'frame', point: 'Front bottom cross member', orient: ['Jaws forward, in the camera view', 'Jaws backward'], connect: conn([['mechanical', 'Clamp to the front cross member'], ['electrical', 'Connect the gripper cable']]), explain: 'The gripper must be in view of the tilted camera so the pilot can see what it holds.', hint: 'Front, underneath.' },
            { component: 'tether', on: 'wet-mate-connectors', point: 'Top port of the rear cap and the rear strain relief', orient: ['Strain relief clamped to the frame', 'Hanging from the connector'], connect: conn([['mechanical', 'Clamp the strain relief to the frame'], ['data', 'Mate the tether connector']]), explain: 'The frame takes the tether pull, never the connector.', hint: 'Rear top.', wrong: [['mechanical', 'Let the tether hang from the connector only'], ['data', 'Mate the tether to a thruster port']] },
        ]),
        repairs: [
            fix(actuatorFault({ id: 'r-thruster', joint: 'Front-left horizontal thruster', faulty: 'thruster-hfl', testJointId: 'surge' }), {
                title: 'Front-left thruster: vehicle pulls to one side',
                difficulty: 'Guided',
                symptoms: ['The vehicle yaws to the left when the pilot commands straight ahead.', 'The front-left thruster driver reports high current.', 'A rough noise from the front-left thruster.'],
                inspections: [
                    { id: 'i1', label: 'Read the thruster driver currents', finding: 'Front-left current high while its thrust is low.', relevant: true },
                    { id: 'i2', label: 'Turn the front-left propeller by hand (power off)', finding: 'Stiff, with fishing line wound round the shaft behind the propeller.', relevant: true },
                    { id: 'i3', label: 'Check the battery voltage', finding: 'Normal.', relevant: false },
                    { id: 'i4', label: 'Check the compass calibration', finding: 'Heading correct.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Line wrapped round the thruster shaft, damaging the shaft seal and bearing', correct: true, feedback: 'Correct: high current with low thrust and a stiff propeller point to fouling in the thruster.' },
                    { id: 'c2', text: 'Low battery', correct: false, feedback: 'The battery voltage is normal and would affect every thruster.' },
                    { id: 'c3', text: 'Compass error', correct: false, feedback: 'The heading is correct; the vehicle really is being pushed off course.' },
                ],
                replacements: [
                    { id: 'r1', label: 'Thruster of the same thrust, voltage and propeller hand', compatible: true, reason: 'Keeps the thrust balance and the controller mixing valid.' },
                    { id: 'r2', label: 'Thruster with the opposite propeller hand', compatible: false, reason: 'Would push the wrong way for the same command.' },
                    { id: 'r3', label: 'Higher-voltage thruster', compatible: false, reason: 'Does not match the driver and battery voltage.' },
                ],
                reconnect: ['Fit the thruster to its bracket', 'Mate its wet-mate connector with grease', 'Check the thrust direction with a short pulse on deck', 'Trim test in the water'],
                testDescription: 'Command straight surge: the vehicle must hold its heading and all four horizontal thruster currents must match.',
                safetyNote: 'Isolate the vehicle power at the surface before touching a propeller, and only run thrusters on deck in short pulses with hands clear.',
            }),
            fix(cableFault({ id: 'r-leak', joint: 'Electronics housing', faulty: 'rear-end-cap', cable: 'rear end cap seal', removeOrder: ['tether', 'thruster-cables', 'wet-mate-connectors'], testJointId: 'heave' }), {
                title: 'Leak alarm in the electronics housing',
                difficulty: 'Proficient',
                symptoms: ['The leak alarm sounds at the pilot station during descent.', 'Drops of water at the bottom of the electronics housing after recovery.', 'The alarm clears after drying but returns on the next dive.'],
                inspections: [
                    { id: 'i1', label: 'Inspect the rear end cap O-rings', finding: 'A nick in the outer O-ring and sand in the groove.', relevant: true },
                    { id: 'i2', label: 'Run a vacuum test on the housing', finding: 'The vacuum decays slowly: the housing is not sealed.', relevant: true },
                    { id: 'i3', label: 'Check the front dome for cracks', finding: 'No cracks; dome seal clean.', relevant: false },
                    { id: 'i4', label: 'Check the thruster currents', finding: 'Normal.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Damaged O-ring and contaminated groove on the rear end cap', correct: true, feedback: 'Correct: the nicked O-ring and sand let water past the seal, and the vacuum test confirms the leak.' },
                    { id: 'c2', text: 'Cracked front dome', correct: false, feedback: 'The dome is undamaged and its seal is clean.' },
                    { id: 'c3', text: 'Faulty leak probe', correct: false, feedback: 'There really is water in the housing, so the probe is working.' },
                ],
                replacements: [
                    { id: 'r1', label: 'New O-rings of the specified size and compound, groove cleaned and greased', compatible: true, reason: 'Restores the seal at the rated depth.' },
                    { id: 'r2', label: 'Thicker O-ring to "seal better"', compatible: false, reason: 'Over-squeezes in the groove and can fail or stop the cap seating.' },
                    { id: 'r3', label: 'Silicone sealant on the joint', compatible: false, reason: 'Prevents proper O-ring sealing and the cap could not be serviced.' },
                ],
                reconnect: ['Fit the end cap with new greased O-rings', 'Torque the bolts evenly', 'Mate the connectors and the tether', 'Vacuum test the housing before the dive'],
                testDescription: 'Pass a vacuum test on deck, then dive and hold at depth: the leak alarm must stay quiet.',
                safetyNote: 'Isolate the battery and the surface power before opening a pressure housing; open it slowly, as a housing recovered from depth can hold a pressure difference.',
            }),
            fix(cableFault({ id: 'r-tether', joint: 'Tether', faulty: 'tether', cable: 'tether', testJointId: 'surge' }), {
                title: 'Tether: video and telemetry drop out',
                symptoms: ['Video freezes and telemetry drops out for seconds at a time.', 'Drop-outs happen when the tether is pulled tight or wound on the reel.', 'All on-board systems log normally between drop-outs.'],
                inspections: [
                    { id: 'i1', label: 'Correlate the drop-outs with the tether movement', finding: 'Drop-outs when the tether is bent near the strain relief.', relevant: true },
                    { id: 'i2', label: 'Inspect the tether near the vehicle', finding: 'A kink and cut jacket just behind the strain relief.', relevant: true },
                    { id: 'i3', label: 'Check the reel slip ring', finding: 'Slip ring clean, continuity good.', relevant: false },
                    { id: 'i4', label: 'Check the controller temperature', finding: 'Normal.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Damaged tether conductors at a kink behind the strain relief', correct: true, feedback: 'Correct: movement-dependent drop-outs with visible damage point at the tether.' },
                    { id: 'c2', text: 'Faulty slip ring on the reel', correct: false, feedback: 'The slip ring tests clean.' },
                    { id: 'c3', text: 'Controller overheating', correct: false, feedback: 'The controller temperature is normal.' },
                ],
                replacements: [
                    { id: 'r1', label: 'Tether section of the same type, re-terminated with a new strain relief', compatible: true, reason: 'Same buoyancy, strength member and conductors; the termination is tested before use.' },
                    { id: 'r2', label: 'Ordinary cable without a strength member', compatible: false, reason: 'Would stretch and break under load.' },
                    { id: 'r3', label: 'Negatively buoyant cable', compatible: false, reason: 'Would drag the vehicle down and snag on the bottom.' },
                ],
                reconnect: ['Re-terminate the tether and fit the strain relief', 'Clamp the strain relief to the frame', 'Mate the tether connector', 'Test video and telemetry on deck while flexing the tether'],
                testDescription: 'Drive the vehicle away and back while the reel pays out and recovers the tether: no drop-outs may occur.',
                safetyNote: 'Switch off the surface power supply before cutting or terminating the tether; the tether can carry hazardous voltage.',
            }),
            fix(sensorContamination({ id: 'r-dome', joint: 'Front dome', faulty: 'front-dome', sensor: 'camera dome', removeOrder: [], testJointId: 'camera-tilt' }), {
                title: 'Camera dome: hazy, streaked video',
                symptoms: ['Video is hazy at every camera tilt angle.', 'Bright streaks appear when the lights are on.', 'The camera image is sharp when tested on deck without the dome.'],
                inspections: [
                    { id: 'i1', label: 'Inspect the dome outside', finding: 'Fine scratches and a film of marine growth.', relevant: true },
                    { id: 'i2', label: 'Test the camera without the dome', finding: 'Image sharp: the camera is healthy.', relevant: true },
                    { id: 'i3', label: 'Check the light output', finding: 'Normal.', relevant: false },
                    { id: 'i4', label: 'Check the leak sensors', finding: 'Dry.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Scratched and fouled front dome', correct: true, feedback: 'Correct: the camera is sharp on its own, so the dome is degrading the image.' },
                    { id: 'c2', text: 'Faulty camera', correct: false, feedback: 'The camera gives a sharp image without the dome.' },
                    { id: 'c3', text: 'Condensation from a leak', correct: false, feedback: 'The leak sensors are dry and the haze is on the outside.' },
                ],
                replacements: [
                    { id: 'r1', label: 'Dome of the same material, size and depth rating', compatible: true, reason: 'Fits the flange and holds the rated pressure.' },
                    { id: 'r2', label: 'Thinner dome from a shallower-rated vehicle', compatible: false, reason: 'Could implode at the working depth.' },
                    { id: 'r3', label: 'Polish out the scratches with abrasive paste', compatible: false, reason: 'Removes material and can lower the pressure rating.' },
                ],
                reconnect: ['Fit the dome with a new greased O-ring', 'Torque the retaining bolts evenly', 'Vacuum test the housing', 'Check the image at each tilt angle'],
                testDescription: 'Tilt the camera through its range: the image must be clear with no streaks from the lights.',
                safetyNote: 'Isolate the vehicle power before opening a pressure housing, and handle acrylic domes with soft gloves to avoid new scratches.',
            }),
            fix(batteryFault({ id: 'r-battery', joint: 'Battery', faulty: 'battery' }), {
                title: 'Battery: dive time has dropped sharply',
                symptoms: ['The low-battery warning comes well before the planned dive time.', 'The BMS reports a cell voltage imbalance.', 'The voltage sags when all thrusters run hard.'],
                safetyNote: 'Isolate the battery before opening its housing, vent the housing before charging, and never charge a sealed lithium-ion housing.',
            }),
        ],
        customGroups: [
            { id: 'drive', label: 'Thruster set', kind: 'drive', options: [{ id: 'standard', label: 'Standard thrusters', description: 'Practice simulation payload 5 kg in water.', capacityKg: 5 }, { id: 'uprated', label: 'Uprated thrusters', description: 'Practice simulation payload 8 kg; more current from the battery.', capacityKg: 8 }] },
            { id: 'battery', label: 'Battery housing', kind: 'power', options: [{ id: 'standard', label: 'Standard battery tube', description: 'Practice simulation dive time 3 h.', loadKg: 0 }, { id: 'extended', label: 'Long battery tube', description: 'Practice simulation dive time 4.5 h; needs more trim.', loadKg: 0.5 }] },
            { id: 'tool', label: 'Tooling', kind: 'end-effector', options: [{ id: 'gripper', label: 'Single-function gripper', description: 'Picks up small objects.', loadKg: 1.5 }, { id: 'none', label: 'No gripper', description: 'Inspection only.', loadKg: 0 }] },
            { id: 'sensors', label: 'Extra sensors', kind: 'sensors', multi: true, options: [{ id: 'sonar', label: 'Imaging sonar', description: 'Sees in murky water.', loadKg: 1 }, { id: 'aux-camera', label: 'Downward camera', description: 'View below the vehicle.', loadKg: 0.3 }] },
        ],
        defaultConfig: { drive: 'standard', battery: 'standard', tool: 'gripper', sensors: ['sonar'] },
        build: buildRov,
        extraChannels: (ch) => {
            const s = 60 * (ch.rx ?? 0);
            const y = 10 * (ch.ryaw ?? 0);
            const h = 60 * (ch.ry ?? 0);
            return { 'tp-thruster-hfl': s - y, 'tp-thruster-hfr': -(s + y), 'tp-thruster-hrl': s + y, 'tp-thruster-hrr': -(s - y), 'tp-thruster-vl': h, 'tp-thruster-vr': -h };
        },
        frontAzimuthDeg: 55,
    };
}
