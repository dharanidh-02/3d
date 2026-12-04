/**
 * Robotics Model Library: field and service robots (overview models). A four-wheel-steered field
 * robot for weeding and precision spraying, built as a portal frame over two crop rows, and a
 * domestic floor-cleaning robot (robot vacuum) with its docking station. Both are generic,
 * platform-created educational overview models: vehicle travel and heading are joints, wheel
 * spin follows from the travel in extraChannels, and the task modules (sprayer, weeder, brushes,
 * suction fan) run on the same motion channels as every other robot in the library.
 */

import type { SceneModel } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, block, box, castor, camera, circlePts, cyl, ext, lathe, roundedRect, solidProfile, sphere, sweep, torus, wheel, platformProvenance, type P2 } from '../geometry/kit';
import { MAT, SRC, assembly, batteryFault, cableFault, comp, compM, generic, inferred, motorOverheat, practice, sensorContamination, steps, typical, vacuumLeak, verified, wheelWear, type StepInput } from '../content';
import type { ComponentDef, ConnectionKind, JointDef, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);
const conn = (a: [ConnectionKind, string][]) => a;

/** Vehicle frame: travels along X by 'vx' (m) and turns about Y by 'vyaw' (rad). */
function vehicle(b: RobotBuilder, label: string): string {
    return b.group('vehicle', 'root', { label, motions: [{ kind: 'translate', axis: 'x', channel: 'vx' }, { kind: 'rotate', axis: 'y', channel: 'vyaw' }] });
}

/** Differential-drive wheel angles from travel and heading. */
function diffWheels(ch: Record<string, number>, r: number, track: number): Record<string, number> {
    const x = ch.vx ?? 0;
    const yaw = ch.vyaw ?? 0;
    return { wl: (x - (yaw * track) / 2) / r, wr: (x + (yaw * track) / 2) / r };
}

const OVERVIEW_NOTE = (what: string) => `Platform-created educational overview model of a generic ${what}, not manufacturer data. It does not represent any manufacturer product; dimensions, ratings and capacities are Practice simulation values.`;

/* ======================================================================================
 * Field robot for weeding and precision spraying
 * ==================================================================================== */

/** Half wheelbase (X), half track (Z), wheel radius and width, frame beam centre height. */
const FIELD = { X: 0.8, Z: 0.75, r: 0.33, w: 0.18, beamY: 1.0, deckTop: 1.08 };

const CORNERS: { key: 'fl' | 'fr' | 'rl' | 'rr'; sx: number; sz: number; name: string }[] = [
    { key: 'fl', sx: 1, sz: 1, name: 'Front left' },
    { key: 'fr', sx: 1, sz: -1, name: 'Front right' },
    { key: 'rl', sx: -1, sz: 1, name: 'Rear left' },
    { key: 'rr', sx: -1, sz: -1, name: 'Rear right' },
];

/** One steered wheel module: steering actuator on the frame, steering leg and fork, hub drive motor and wheel. */
function drawFieldCorner(b: RobotBuilder, v: string, c: (typeof CORNERS)[number]): void {
    const { X, Z, r, w } = FIELD;
    const { key, sx, sz, name } = c;
    const g = b.group(b.uid('field-corner'), v, { at: [sx * X, 0, sz * Z], ex: [sx * 0.15, 0, sz * 0.35], label: `${name} wheel module` });
    // Steering actuator: fixed to the top of the frame corner.
    b.part(g, `steer-${key}`, `${name} steering gear housing`, cyl(0.08, 0.12, 32), 'paint-dark', { at: [0, 1.12, 0], behaviour: 'actuator' });
    b.part(g, `steer-${key}`, `${name} steering motor`, cyl(0.042, 0.13, 24), 'motor-black', { at: [sx * 0.145, 1.12, 0], rot: ALONG['+x'], behaviour: 'actuator' });
    b.part(g, `steer-${key}`, `${name} steering motor encoder cap`, cyl(0.036, 0.03, 20), 'encoder-cap', { at: [sx * 0.225, 1.12, 0], rot: ALONG['+x'], behaviour: 'sensor' });
    b.part(g, `steer-${key}`, `${name} steering angle sensor`, cyl(0.03, 0.02, 20), 'plastic-black', { at: [0, 1.19, 0], behaviour: 'sensor' });
    // Steered leg: turns about the vertical axis with the steering channel (rear wheels counter-steer).
    const st = b.group(b.uid('field-steer'), g, { label: `${name} steering leg`, motions: [{ kind: 'rotate', axis: 'y', channel: 'steer', scale: sx > 0 ? 1 : -1 }] });
    b.part(st, `leg-${key}`, `${name} steering slew bearing`, cyl(0.07, 0.05, 28), 'steel-dark', { at: [0, 0.915, 0] });
    b.part(st, `leg-${key}`, `${name} steering leg tube`, box(0.1, 0.2, 0.1), 'paint-orange', { at: [0, 0.79, 0], labelled: key === 'fl' });
    b.part(st, `leg-${key}`, `${name} wheel fork crown`, box(0.14, 0.05, 0.36), 'paint-orange', { at: [0, 0.665, 0] });
    for (const s of [1, -1]) {
        b.part(st, `leg-${key}`, `${name} wheel fork blade`, box(0.08, 0.34, 0.03), 'paint-orange', { at: [0, 0.47, s * 0.165] });
        b.part(st, `leg-${key}`, `${name} axle boss`, cyl(0.05, 0.03, 20), 'steel-dark', { at: [0, r, s * 0.165], rot: [90, 0, 0] });
    }
    // Hub drive motor in the wheel centre (stator held by the fork).
    b.part(st, `hub-${key}`, `${name} hub drive motor housing`, cyl(0.12, 0.28, 36), 'motor-black', { at: [0, r, 0], rot: [90, 0, 0], behaviour: 'actuator' });
    b.part(st, `hub-${key}`, `${name} hub motor cable gland`, cyl(0.022, 0.03, 14), 'connector', { at: [0, r + 0.08, sz * 0.13], rot: [90, 0, 0] });
    b.part(st, 'harness', `${name} hub motor cable`, sweep([[0, r + 0.08, sz * 0.145], [0.05, 0.55, sz * 0.12], [0.05, 0.86, sz * 0.055]], 0.012), 'cable-black', { behaviour: 'equipment' });
    const axle = b.group(b.uid('field-axle'), st, { at: [0, r, 0], rot: [0, 90, 0], label: `${name} wheel axle` });
    wheel(b, axle, `wheel-${key}`, `${name} field wheel`, { at: [0, 0, 0], r, w, channel: 'wsp', tyre: 'rubber', ex: [sz * 0.12, 0, 0] });
}

interface FieldOpts {
    implement: 'sprayer' | 'weeder' | 'combo';
    tank: 'small' | 'large';
    dualGnss: boolean;
    stereo: boolean;
    solar: boolean;
}

function fieldOpts(cfg: RobotConfig): FieldOpts {
    const s = multi(cfg, 'sensors');
    return {
        implement: sel(cfg, 'implement', 'sprayer') as FieldOpts['implement'],
        tank: sel(cfg, 'tank', 'small') as FieldOpts['tank'],
        dualGnss: s.includes('dual-gnss'),
        stereo: s.includes('stereo'),
        solar: sel(cfg, 'power', 'battery') === 'solar',
    };
}

export function buildFieldRobot(cfg: RobotConfig): SceneModel {
    const o = fieldOpts(cfg);
    const sprayer = o.implement !== 'weeder';
    const weeder = o.implement !== 'sprayer';
    const { Z, beamY, deckTop } = FIELD;
    const b = new RobotBuilder('Field weeding and spraying robot');
    const v = vehicle(b, 'Field robot');

    // Portal frame: two side beams over the wheel tracks, end cross beams, two inner cross members and a deck.
    for (const s of [1, -1]) b.part(v, 'frame', 'Portal frame side beam', box(2.0, 0.12, 0.1), 'paint-orange', { at: [0, beamY, s * Z], labelled: s > 0 });
    for (const s of [1, -1]) b.part(v, 'frame', 'Portal frame end cross beam', box(0.1, 0.12, 1.4), 'paint-orange', { at: [s * FIELD.X, beamY, 0] });
    b.part(v, 'frame', 'Camera shroud cross member', box(0.08, 0.08, 1.4), 'paint-dark', { at: [0.35, 0.98, 0] });
    b.part(v, 'frame', 'Implement cross member', box(0.08, 0.08, 1.4), 'paint-dark', { at: [-0.4, 0.98, 0] });
    b.part(v, 'frame', 'Chequer-plate equipment deck', box(1.4, 0.02, 1.3), 'floor-plate', { at: [0, 1.07, 0] });
    for (const [x, z] of [[0.8, 0.75], [0.8, -0.75], [-0.8, 0.75], [-0.8, -0.75]] as P2[]) b.part(v, 'frame', 'Portal frame corner gusset', box(0.16, 0.02, 0.16), 'steel-dark', { at: [x - Math.sign(x) * 0.02, 0.93, z] });

    for (const c of CORNERS) drawFieldCorner(b, v, c);

    // Canopy (outdoor protection) on four posts.
    const roofTop = 1.61 + (o.solar ? 0.03 : 0);
    const canopy = b.group('field-canopy', v, { ex: [0, 0.6, 0], label: 'Canopy' });
    for (const [x, z] of [[0.66, 0.6], [0.66, -0.6], [-0.66, 0.6], [-0.66, -0.6]] as P2[]) b.part(canopy, 'covers', 'Canopy support post', box(0.04, 0.5, 0.04), 'alu-anodised', { at: [x, 1.33, z] });
    b.part(canopy, 'covers', 'Weatherproof canopy roof', ext(roundedRect(1.5, 1.35, 0.06), 0.03, [], 0.006), 'paint-white', { at: [0, 1.595, 0] });
    b.part(canopy, 'covers', 'Canopy rain gutter', box(1.5, 0.02, 0.02), 'alu', { at: [0, 1.59, 0.68] });
    b.part(canopy, 'covers', 'Canopy rain gutter', box(1.5, 0.02, 0.02), 'alu', { at: [0, 1.59, -0.68] });
    if (o.solar) {
        b.part(canopy, 'solar-panel', 'Solar panel frame', box(1.42, 0.03, 1.27), 'alu', { at: [0, 1.625, 0] });
        for (let i = 0; i < 6; i += 1) for (let j = 0; j < 4; j += 1) b.part(canopy, 'solar-panel', 'Solar cell string', box(0.22, 0.006, 0.29), 'screen-blue', { at: [-0.575 + i * 0.23, 1.643, -0.45 + j * 0.3] });
    }
    // GNSS/RTK antenna(s) on masts above the canopy.
    for (const x of o.dualGnss ? [0.55, -0.55] : [0.55]) {
        b.part(canopy, 'gnss-antenna', 'GNSS antenna mast', cyl(0.012, 0.12, 12), 'alu', { at: [x, roofTop + 0.06, 0] });
        b.part(canopy, 'gnss-antenna', 'GNSS/RTK antenna dome', lathe(solidProfile([[0.08, 0], [0.08, 0.02], [0.06, 0.04], [0.02, 0.05]]), 32), 'plastic-light', { at: [x, roofTop + 0.12, 0], behaviour: 'sensor', labelled: x > 0 });
    }
    b.part(v, 'gnss-cable', 'GNSS antenna coaxial cable', sweep([[0.55, roofTop + 0.02, 0.03], [0.62, roofTop - 0.01, 0.5], [0.66, 1.35, 0.62], [0.3, 1.12, 0.62], [-0.05, 1.2, 0.45]], 0.008), 'cable-black', { behaviour: 'equipment' });
    // Warning beacon on the canopy.
    b.part(canopy, 'beacon', 'Field robot beacon base', cyl(0.045, 0.03, 24), 'plastic-black', { at: [-0.2, roofTop + 0.015, 0.45] });
    b.part(canopy, 'beacon', 'Amber rotating warning beacon', lathe(solidProfile([[0.04, 0], [0.04, 0.07], [0.03, 0.09]]), 24), 'led-amber', { at: [-0.2, roofTop + 0.03, 0.45], behaviour: 'indicator', glow: { channel: 'tool', material: 'led-amber' } });

    // Emergency stops on all four sides of the frame.
    for (const [x, z] of [[0, Z], [0, -Z], [FIELD.X, 0], [-FIELD.X, 0]] as P2[]) {
        b.part(v, 'estops', 'Field robot emergency stop collar', cyl(0.03, 0.012, 20), 'safety-yellow', { at: [x, 1.066, z] });
        b.part(v, 'estops', 'Field robot emergency stop button', lathe(solidProfile([[0.024, 0], [0.024, 0.014], [0.015, 0.026]]), 20), 'estop-red', { at: [x, 1.072, z], behaviour: 'controller' });
    }

    // Sealed electrical enclosure with controller and drives inside.
    const enc = b.group('field-enclosure', v, { at: [-0.35, deckTop, 0.3], ex: [0, 0.4, 0], label: 'Electrical enclosure' });
    block(b, enc, 'enclosure', 'Sealed IP-rated electrical enclosure', 0.6, 0.3, 0.6, 'paint-grey', { at: [0, 0.15, 0], radius: 0.03, labelled: true });
    b.part(enc, 'enclosure', 'Enclosure lid with gasket', box(0.62, 0.02, 0.62), 'paint-grey', { at: [0, 0.31, 0], ex: [0, 0.3, 0] });
    for (const z of [-0.15, 0, 0.15]) b.part(enc, 'enclosure', 'Sealed cable gland', cyl(0.018, 0.03, 14), 'plastic-black', { at: [0.315, 0.06, z], rot: ALONG['+x'] });
    block(b, enc, 'controller', 'Field robot navigation and vision computer', 0.3, 0.06, 0.25, 'alu-dark', { at: [-0.05, 0.08, -0.1], radius: 0.01, ex: [0, 0.55, 0], behaviour: 'controller' });
    for (let i = 0; i < 5; i += 1) b.part(enc, 'controller', 'Vision computer heat sink fin', box(0.28, 0.025, 0.004), 'alu', { at: [-0.05, 0.125, -0.2 + i * 0.045], ex: [0, 0.55, 0] });
    for (let i = 0; i < 4; i += 1) b.part(enc, 'motor-drives', 'Wheel module motor drive', box(0.06, 0.12, 0.16), 'plastic-black', { at: [-0.2 + i * 0.075, 0.07, 0.17], ex: [0, 0.5, 0], behaviour: 'controller' });

    // Battery pack and IMU on the deck.
    block(b, v, 'battery', 'Field robot lithium-ion battery pack', 0.55, 0.22, 0.5, 'battery-pack', { at: [-0.35, deckTop + 0.11, -0.33], radius: 0.02, ex: [0, 0.5, 0], labelled: true });
    for (const z of [-0.43, -0.23]) b.part(v, 'battery', 'Battery pack terminal', cyl(0.015, 0.025, 12), 'copper', { at: [-0.14, deckTop + 0.232, z], ex: [0, 0.5, 0] });
    b.part(v, 'battery', 'Battery lifting handle', box(0.3, 0.02, 0.03), 'plastic-black', { at: [-0.4, deckTop + 0.23, -0.33], ex: [0, 0.5, 0] });
    b.part(v, 'imu', 'Inertial measurement unit', box(0.06, 0.03, 0.06), 'alu-anodised', { at: [-0.025, deckTop + 0.015, -0.3], behaviour: 'sensor' });
    b.part(v, 'imu', 'IMU connector', cyl(0.008, 0.02, 10), 'connector', { at: [-0.025, deckTop + 0.015, -0.26], rot: [90, 0, 0] });
    b.part(v, 'harness', 'Main power cable to the enclosure', sweep([[-0.14, deckTop + 0.24, -0.33], [-0.1, deckTop + 0.18, -0.05], [-0.1, deckTop + 0.08, 0.15]], 0.012), 'cable-orange', { behaviour: 'equipment' });
    for (const s of [1, -1]) b.part(v, 'harness', 'Frame cable duct', box(1.5, 0.03, 0.05), 'conduit', { at: [0, 0.925, s * 0.66] });

    // Crop camera shroud under the frame (shades the cameras from the sun).
    const sh = b.group('field-shroud', v, { ex: [0, -0.2, 0], label: 'Camera shroud' });
    b.part(sh, 'camera-shroud', 'Camera shroud top plate', box(0.7, 0.01, 1.2), 'paint-white', { at: [0.35, 0.935, 0] });
    for (const s of [1, -1]) {
        b.part(sh, 'camera-shroud', 'Camera shroud side skirt', box(0.7, 0.42, 0.01), 'paint-white', { at: [0.35, 0.72, s * 0.6] });
        b.part(sh, 'camera-shroud', 'Shroud rubber light curtain', box(0.7, 0.08, 0.012), 'rubber', { at: [0.35, 0.47, s * 0.6] });
    }
    for (const x of [0.0, 0.7]) {
        b.part(sh, 'camera-shroud', 'Camera shroud end skirt', box(0.01, 0.42, 1.2), 'paint-white', { at: [x, 0.72, 0] });
        b.part(sh, 'camera-shroud', 'Shroud end rubber curtain', box(0.012, 0.08, 1.2), 'rubber', { at: [x, 0.47, 0] });
    }
    for (const z of [-0.55, 0, 0.55]) b.part(sh, 'camera-shroud', 'Shroud LED light bar', box(0.5, 0.02, 0.04), 'plastic-light', { at: [0.35, 0.92, z], behaviour: 'indicator' });
    camera(b, sh, 'crop-camera-left', 'Left row crop camera', { at: [0.35, 0.88, 0.375], rot: [90, 0, 0], s: 0.06, stereo: o.stereo });
    camera(b, sh, 'crop-camera-right', 'Right row crop camera', { at: [0.35, 0.88, -0.375], rot: [90, 0, 0], s: 0.06, stereo: o.stereo });

    // Implement mount: two vertical guides, electric lift actuator and the lifting tool bar.
    for (const s of [1, -1]) {
        b.part(v, 'implement-mount', 'Implement lift guide column', box(0.06, 0.42, 0.06), 'steel-dark', { at: [-0.4, 0.73, s * 0.6] });
        b.part(v, 'implement-mount', 'Lift guide top bracket', box(0.12, 0.03, 0.1), 'paint-dark', { at: [-0.4, 0.925, s * 0.6] });
    }
    b.part(v, 'lift-actuator', 'Implement lift actuator body', cyl(0.04, 0.3, 24), 'alu-anodised', { at: [-0.4, 0.79, 0], behaviour: 'actuator' });
    b.part(v, 'lift-actuator', 'Lift actuator motor', cyl(0.035, 0.12, 20), 'motor-black', { at: [-0.32, 0.86, 0], rot: ALONG['+x'], behaviour: 'actuator' });
    const lift = b.group('field-lift', v, { label: 'Tool bar', motions: [{ kind: 'translate', axis: 'y', channel: 'lift' }] });
    b.part(lift, 'lift-actuator', 'Lift actuator push rod', cyl(0.018, 0.12, 16), 'chrome', { at: [-0.4, 0.6, 0], behaviour: 'translating' });
    b.part(lift, 'tool-bar', 'Implement tool bar', box(0.08, 0.08, 1.3), 'paint-orange', { at: [-0.4, 0.5, 0], behaviour: 'translating', labelled: true });
    for (const s of [1, -1]) b.part(lift, 'tool-bar', 'Tool bar guide carriage', box(0.1, 0.08, 0.1), 'steel-dark', { at: [-0.4, 0.53, s * 0.6] });

    if (sprayer) {
        const th = o.tank === 'large' ? 0.42 : 0.3;
        block(b, v, 'spray-tank', 'Spray liquid tank', 0.6, th, 0.8, 'plastic-light', { at: [0.3, deckTop + th / 2, 0], radius: 0.06, labelled: true });
        b.part(v, 'spray-tank', 'Tank fill cap', cyl(0.06, 0.03, 24), 'plastic-black', { at: [0.3, deckTop + th + 0.015, 0.2] });
        b.part(v, 'spray-tank', 'Tank level sight strip', box(0.004, th * 0.8, 0.04), 'glass-clear', { at: [0.602, deckTop + th / 2, 0] });
        for (const x of [0.15, 0.45]) b.part(v, 'spray-tank', 'Tank retaining strap', box(0.04, 0.01, 0.82), 'steel-dark', { at: [x, deckTop + th + 0.002, 0] });
        block(b, v, 'spray-pump', 'Diaphragm spray pump', 0.16, 0.12, 0.16, 'paint-blue', { at: [0.3, deckTop + 0.06, -0.52], radius: 0.02, behaviour: 'actuator' });
        b.part(v, 'spray-pump', 'Spray pump motor', cyl(0.04, 0.12, 20), 'motor-black', { at: [0.44, deckTop + 0.06, -0.52], rot: ALONG['+x'], behaviour: 'actuator' });
        b.part(v, 'spray-pump', 'Pump pressure gauge', cyl(0.025, 0.012, 20), 'plastic-light', { at: [0.3, deckTop + 0.126, -0.52] });
        b.part(v, 'spray-plumbing', 'Tank to pump suction hose', sweep([[0.2, deckTop + 0.04, -0.38], [0.24, deckTop + 0.05, -0.44], [0.3, deckTop + 0.06, -0.44]], 0.012), 'cable-grey', { behaviour: 'equipment' });
        b.part(v, 'spray-plumbing', 'Pump to boom pressure hose', sweep([[0.3, deckTop + 0.1, -0.6], [0.3, 1.05, -0.69], [0.0, 0.98, -0.69], [-0.4, 0.75, -0.56], [-0.4, 0.56, -0.5]], 0.012), 'cable-grey', { behaviour: 'equipment' });
        b.part(lift, 'spray-plumbing', 'Boom liquid manifold', cyl(0.012, 1.1, 16), 'chrome', { at: [-0.35, 0.5, 0], rot: [90, 0, 0] });
        for (const z of [-0.45, -0.3, 0.3, 0.45]) {
            b.part(lift, 'spray-valves', 'Nozzle section solenoid valve', box(0.05, 0.05, 0.04), 'plastic-black', { at: [-0.4, 0.565, z], behaviour: 'actuator' });
            b.part(lift, 'spray-valves', 'Solenoid valve coil', cyl(0.015, 0.03, 14), 'copper', { at: [-0.4, 0.605, z] });
            b.part(lift, 'nozzles', 'Spray nozzle body', cyl(0.014, 0.06, 16), 'plastic-grey', { at: [-0.4, 0.43, z] });
            b.part(lift, 'nozzles', 'Flat-fan nozzle tip', cyl(0.01, 0.025, 16, 0.006), 'brass', { at: [-0.4, 0.388, z], behaviour: 'equipment', glow: { channel: 'tool', material: 'led-blue' } });
        }
    }
    if (weeder) {
        for (const z of [-0.495, -0.255, 0.255, 0.495]) {
            b.part(lift, 'weeder-motors', 'Finger weeder drive motor', cyl(0.035, 0.09, 20), 'motor-black', { at: [-0.48, 0.59, z], behaviour: 'actuator' });
            b.part(lift, 'weeder', 'Finger weeder shank', box(0.04, 0.3, 0.04), 'steel-dark', { at: [-0.48, 0.35, z] });
            const hoe = b.group(b.uid('field-hoe'), lift, { at: [-0.48, 0.16, z], label: 'Finger weeder rotor', motions: [{ kind: 'rotate', axis: 'y', channel: 'toolSpin', scale: z > 0 ? 1 : -1 }] });
            b.part(hoe, 'weeder', 'Finger weeder rotor disc', cyl(0.09, 0.015, 28), 'steel-dark', { behaviour: 'rotating' });
            for (let i = 0; i < 6; i += 1) {
                const a = (i / 6) * Math.PI * 2;
                b.part(hoe, 'weeder', 'Finger weeder rubber finger', box(0.012, 0.08, 0.012), 'pad-urethane', { at: [0.08 * Math.cos(a), -0.04, 0.08 * Math.sin(a)], behaviour: 'rotating' });
            }
        }
    }

    // Field fixture: soil strip, two crop beds with plants and a few weeds.
    b.part('root', 'field', 'Field soil strip', box(3.6, 0.02, 2.2), 'pallet', { at: [0, 0.01, 0] });
    for (const z of [-0.375, 0.375]) {
        b.part('root', 'field', 'Raised crop bed', box(3.6, 0.06, 0.3), 'carton', { at: [0, 0.05, z] });
        for (let i = 0; i < 12; i += 1) {
            const x = -1.65 + i * 0.3;
            b.part('root', 'field', 'Crop plant stem', cyl(0.008, 0.1, 8), 'led-green', { at: [x, 0.13, z] });
            b.part('root', 'field', 'Crop plant leaves', sphere(0.05), 'led-green', { at: [x, 0.2, z] });
            if (i % 3 === 1) b.part('root', 'field', 'Weed seedling', sphere(0.022), 'pcb', { at: [x + 0.14, 0.095, z + 0.06] });
        }
    }

    return b.model({
        viewDistance: 4.4,
        target: [0, 0.75, 0],
        provenance: platformProvenance('field robot for weeding and precision spraying (educational overview model)'),
        omissions: ['The RTK correction radio and its antenna are not drawn separately from the GNSS antenna.', 'Spray liquid filters, the pressure regulator and the return line are not drawn.', 'Wheel module suspension is not modelled; the fork is rigid.'],
    });
}

function fieldComponents(): ComponentDef[] {
    const c: ComponentDef[] = [
        assembly('robot', 'Field weeding and spraying robot', null, 'Portal-frame field robot with four steered wheel modules, navigation, crop vision and a lifting implement.'),
        assembly('platform', 'Field platform', 'robot', 'Portal frame, canopy, enclosure and safety devices.'),
        compM('frame', 'Portal frame and deck', 'structure', 'platform', 'High-clearance frame that straddles two crop rows and carries every other part.', { material: 'Welded galvanised or painted steel box sections with a chequer-plate deck.', evidence: 'Inferred' }, { specs: [practice('Ground clearance under the frame', '0.9 m'), practice('Track width', '1.5 m'), practice('Wheelbase', '1.6 m')], maintenance: 'Check welds and bolted joints for cracks after each season.' }),
        compM('covers', 'Canopy (outdoor protection)', 'structure', 'platform', 'Shades the equipment and keeps rain off the deck electronics.', { material: 'Painted aluminium roof on anodised aluminium posts.', evidence: 'Generic' }),
        compM('enclosure', 'Sealed electrical enclosure', 'structure', 'platform', 'Keeps dust, rain and spray liquid away from the computer and drives (outdoor protection).', { material: 'Painted steel or glass-fibre enclosure with gasketed lid and sealed cable glands.', evidence: 'Inferred' }, { specs: [typical('Ingress protection', 'IP65 to IP67 for outdoor electrical equipment')], maintenance: 'Check the lid gasket and cable glands; replace a hardened gasket.' }),
        compM('estops', 'Emergency stop buttons (4)', 'safety', 'platform', 'Stop every drive and the sprayer from any side of the robot.', { material: 'Plastic push buttons with safety contacts.', evidence: 'Generic' }, { partRef: 'emergency-stop' }),
        compM('beacon', 'Warning beacon', 'safety', 'platform', 'Flashing amber light that shows the robot is in automatic operation or spraying.', { material: 'Polycarbonate dome over an LED module.', evidence: 'Generic' }),
        assembly('traction', 'Traction and steering', 'robot', 'Four wheel modules, each with a hub drive motor and a steering actuator.'),
    ];
    for (const k of CORNERS) {
        c.push(
            compM(`leg-${k.key}`, `${k.name} steering leg and fork`, 'structure', 'traction', 'Carries the wheel and turns about the vertical axis on a slew bearing.', { material: 'Welded steel tube and fork with a steel slew bearing.', evidence: 'Generic' }, { partRef: 'rolling-bearing' }),
            compM(`steer-${k.key}`, `${k.name} steering actuator`, 'actuator', 'traction', 'Electric motor and reduction gear that set the wheel steering angle; an angle sensor reports it.', MAT.motor, { partRef: 'bldc-motor', specs: [practice('Steering range', '+/- 30 degrees'), practice('Rated power', '150 W')] }),
            compM(`hub-${k.key}`, `${k.name} hub drive motor`, 'actuator', 'traction', 'Drives the wheel directly from inside the hub; four-wheel drive gives traction in soft soil.', MAT.motor, { partRef: 'bldc-motor', specs: [practice('Rated power', '1.2 kW'), practice('Rated torque', '180 N m')], maintenance: 'Keep the cable gland sealed; check for mud packed round the housing.' }),
            compM(`wheel-${k.key}`, `${k.name} field wheel`, 'mobility', 'traction', 'Narrow agricultural tyre that runs in the wheel track between crop beds.', { material: 'Rubber agricultural tread on a steel rim.', evidence: 'Generic' }, { specs: [practice('Tyre diameter', '660 mm')] }),
        );
    }
    c.push(
        assembly('navigation', 'Navigation', 'robot', 'GNSS/RTK positioning and inertial sensing.'),
        compM('gnss-antenna', 'GNSS/RTK antenna', 'sensor', 'navigation', 'Receives satellite signals; with RTK corrections the position is accurate enough to follow crop rows. A second antenna gives the heading.', { material: 'Weatherproof plastic radome over a patch antenna and ground plane.', evidence: 'Generic' }, { partRef: 'navigation-sensors', specs: [typical('RTK horizontal accuracy', 'about 2 cm with corrections')] }),
        compM('gnss-cable', 'GNSS antenna cable', 'cabling', 'navigation', 'Low-loss coaxial cable from the antenna to the receiver in the enclosure.', MAT.cable),
        compM('imu', 'Inertial measurement unit (IMU)', 'sensor', 'navigation', 'Measures tilt and turn rate; bridges short GNSS dropouts and corrects antenna position on slopes.', { material: 'MEMS sensor board in an aluminium housing.', evidence: 'Generic' }, { partRef: 'imu' }),
        assembly('vision', 'Crop and weed vision', 'robot', 'Downward cameras under a light shroud.'),
        compM('camera-shroud', 'Camera shroud with lighting', 'structure', 'vision', 'Blocks direct sunlight so the cameras see the crop under constant LED lighting.', { material: 'Painted sheet metal with rubber light curtains and LED light bars.', evidence: 'Generic' }),
        compM('crop-camera-left', 'Left row crop camera', 'sensor', 'vision', 'Looks down on the left crop row; the computer separates crop plants from weeds.', { material: 'Aluminium housing with glass lens window.', evidence: 'Generic' }, { partRef: '2d-camera' }),
        compM('crop-camera-right', 'Right row crop camera', 'sensor', 'vision', 'Looks down on the right crop row.', { material: 'Aluminium housing with glass lens window.', evidence: 'Generic' }, { partRef: '2d-camera' }),
        assembly('implement', 'Implement', 'robot', 'Implement mount, lift and the spraying or weeding tools.'),
        compM('implement-mount', 'Implement mount (guide columns)', 'structure', 'implement', 'Two vertical guides that hold the tool bar square to the crop rows.', { material: 'Steel guide columns with bolted brackets.', evidence: 'Generic' }),
        compM('lift-actuator', 'Implement lift actuator', 'actuator', 'implement', 'Electric linear actuator that raises the tool bar for headland turns and transport.', { material: 'Aluminium tube, steel lead screw and chrome push rod.', evidence: 'Generic' }, { partRef: 'linear-actuator', specs: [practice('Lift stroke', '250 mm'), practice('Lift force', '2 kN')] }),
        compM('tool-bar', 'Tool bar', 'structure', 'implement', 'Carries the boom manifold, nozzles or weeding tools across both rows.', { material: 'Painted steel box section.', evidence: 'Generic' }),
        compM('spray-tank', 'Spray tank', 'structure', 'implement', 'Holds the spray liquid.', { material: 'Rotomoulded polyethylene tank with steel straps.', evidence: 'Generic' }, { specs: [practice('Capacity', '60 L (standard) or 120 L (large)')], maintenance: 'Rinse the tank after use; check the strainer in the fill opening.' }),
        compM('spray-pump', 'Spray pump', 'actuator', 'implement', 'Electric diaphragm pump that pressurises the boom.', { material: 'Plastic pump head, rubber diaphragms, electric motor.', evidence: 'Generic' }, { specs: [practice('Working pressure', '3 bar'), practice('Flow', '8 L/min')] }),
        compM('spray-plumbing', 'Spray hoses and boom manifold', 'cabling', 'implement', 'Carries the liquid from the tank through the pump to the nozzle valves.', { material: 'Reinforced PVC hose and stainless or chrome-plated manifold tube.', evidence: 'Generic' }),
        compM('spray-valves', 'Nozzle solenoid valves', 'actuator', 'implement', 'Switch each nozzle on for a few milliseconds when a weed passes under it (spot spraying).', { material: 'Plastic valve bodies with copper solenoid coils.', evidence: 'Generic' }),
        compM('nozzles', 'Spray nozzles', 'end-effector', 'implement', 'Flat-fan nozzles that place the spray on the target weed only.', { material: 'Plastic nozzle bodies with brass or ceramic tips.', evidence: 'Generic' }, { maintenance: 'Clean the tips and strainers; replace worn tips that spray unevenly.' }),
        compM('weeder', 'Finger weeder rotors', 'end-effector', 'implement', 'Rotating rubber fingers that uproot small weeds close to the crop without chemicals.', { material: 'Steel shanks and discs with flexible rubber fingers.', evidence: 'Generic' }),
        compM('weeder-motors', 'Weeder drive motors', 'actuator', 'implement', 'Drive the finger weeder rotors.', MAT.motor, { partRef: 'bldc-motor' }),
        assembly('power-control', 'Power and control', 'robot', 'Battery, computer, drives, wiring and optional solar panel.'),
        compM('battery', 'Battery pack', 'power', 'power-control', 'Powers the wheel modules, implement and electronics for a working shift.', MAT.battery, { partRef: 'battery-and-bms', specs: [practice('Capacity', '48 V, 200 Ah')] }),
        compM('controller', 'Navigation and vision computer', 'controller', 'power-control', 'Follows the planned route with GNSS/RTK and IMU, finds weeds in the camera images and times the valves or weeders.', MAT.electronics, { partRef: 'mobile-robot-controller' }),
        compM('motor-drives', 'Wheel module motor drives', 'controller', 'power-control', 'Power stages for the four hub motors and steering actuators.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        compM('harness', 'Wiring harness and cable ducts', 'cabling', 'power-control', 'Power and signal cables along the frame to every wheel module.', MAT.cable),
        compM('solar-panel', 'Solar panel', 'power', 'power-control', 'Optional: tops up the battery during the day to extend the working time.', { material: 'Monocrystalline cells under glass in an aluminium frame.', evidence: 'Generic' }, { specs: [practice('Peak power', '400 W')] }),
        comp('field', 'Field (soil and crop rows)', 'structure', 'robot', 'Soil strip with two raised crop beds, crop plants and weeds, drawn for context.', { material: 'Soil and plants.', fixture: true }),
    );
    return c;
}

function fieldComponentsFor(cfg: RobotConfig): ComponentDef[] {
    const o = fieldOpts(cfg);
    const sprayIds = ['spray-tank', 'spray-pump', 'spray-plumbing', 'spray-valves', 'nozzles'];
    const weedIds = ['weeder', 'weeder-motors'];
    return fieldComponents()
        .filter((c) => !(o.implement === 'weeder' && sprayIds.includes(c.id)) && !(o.implement === 'sprayer' && weedIds.includes(c.id)) && !(c.id === 'solar-panel' && !o.solar))
        .map((c) => (o.stereo && c.id.startsWith('crop-camera') ? { ...c, name: `${c.name} (stereo 3D)`, partRef: '3d-camera' } : c));
}

function fieldSteps(): StepInput[] {
    const s: StepInput[] = [
        { component: 'frame', on: null, point: 'Assembly stands', orient: ['Deck on top, open portal underneath', 'Upside down', 'Turned 90 degrees'], connect: conn([['mechanical', 'Set the frame level on four stands and check the diagonals']]), explain: 'The portal frame straddles the crop beds; every other part bolts to it.', hint: 'Start with the frame.' },
    ];
    for (const k of CORNERS) {
        s.push(
            { component: `leg-${k.key}`, with: [`steer-${k.key}`], on: 'frame', point: `${k.name} frame corner`, orient: ['Steering axis vertical, fork opening down', 'Fork opening up', 'Steering axis tilted'], connect: conn([['mechanical', 'Bolt the slew bearing and steering gear to the corner gusset'], ['electrical', 'Connect the steering motor power'], ['feedback', 'Connect the steering angle sensor']]), explain: 'The steering actuator turns the whole leg; the angle sensor tells the controller where the wheel points.', hint: `${k.name} corner of the frame.` },
            { component: `hub-${k.key}`, on: `leg-${k.key}`, point: `${k.name} fork axle bosses`, orient: ['Cable gland up, towards the leg', 'Cable gland down towards the soil'], connect: conn([['mechanical', 'Bolt the motor stator to both fork blades'], ['electrical', 'Connect the motor power and sensor cable through the gland']]), explain: 'A hub motor drives the wheel directly, so there is no exposed chain or shaft in the mud.', hint: 'Between the fork blades.' },
            { component: `wheel-${k.key}`, on: `hub-${k.key}`, point: `${k.name} hub motor rotor flange`, orient: ['Tread pattern pointing forward', 'Tread reversed'], connect: conn([['mechanical', 'Fit the wheel and torque the wheel nuts in a cross pattern']]), explain: 'All four tyres must be the same size or the robot will not track straight along the rows.', hint: 'On the hub motor.' },
        );
    }
    s.push(
        { component: 'implement-mount', on: 'frame', point: 'Rear implement cross member', orient: ['Guide columns vertical, square to the rows', 'Columns tilted'], connect: conn([['mechanical', 'Bolt both guide columns and check they are parallel']]), explain: 'Parallel guides keep the tool bar level across both rows as it lifts.', hint: 'Behind the camera shroud.' },
        { component: 'lift-actuator', on: 'implement-mount', point: 'Centre of the implement cross member', orient: ['Push rod down', 'Push rod up'], connect: conn([['mechanical', 'Pin the actuator top clevis'], ['electrical', 'Connect the actuator motor and end switches']]), explain: 'An electric actuator lifts the tool bar for headland turns and road transport.', hint: 'Between the guide columns.' },
        { component: 'tool-bar', on: 'implement-mount', point: 'Guide carriages and actuator rod end', orient: ['Square to the travel direction', 'Angled across the rows'], connect: conn([['mechanical', 'Fit the carriages on the guides and pin the actuator rod']]), explain: 'The tool bar must sit square to the rows so every tool works at the same distance behind the cameras.', hint: 'On the guides.' },
        { component: 'camera-shroud', on: 'frame', point: 'Front cross member', orient: ['Open side down, curtains touching the crop canopy', 'Open side up'], connect: conn([['mechanical', 'Hang the shroud from the cross member'], ['electrical', 'Connect the LED light bars']]), explain: 'The shroud and its LEDs give the cameras the same light in sun, cloud or at night.', hint: 'Ahead of the implement.' },
        { component: 'crop-camera-left', on: 'camera-shroud', point: 'Above the left crop row', orient: ['Lens looking straight down', 'Lens looking forward'], connect: conn([['data', 'Connect the camera to the vision computer'], ['electrical', 'Connect the camera supply']]), explain: 'Each camera looks down on one row; the computer separates crop plants from weeds.', hint: 'Inside the shroud, left.' },
        { component: 'crop-camera-right', on: 'camera-shroud', point: 'Above the right crop row', orient: ['Lens looking straight down', 'Lens looking forward'], connect: conn([['data', 'Connect the camera to the vision computer'], ['electrical', 'Connect the camera supply']]), explain: 'The camera must be ahead of the tools so the controller can time each treatment.', hint: 'Inside the shroud, right.' },
        { component: 'battery', on: 'frame', point: 'Deck, rear right', orient: ['Terminals towards the enclosure', 'Terminals to the outside'], connect: conn([['mechanical', 'Strap the pack to the deck'], ['electrical', 'Connect the main fuse and power cable (isolator off)'], ['data', 'Connect the BMS communication']]), explain: 'The pack sits low on the deck and central between the wheels for stability.', hint: 'On the deck.' },
        { component: 'enclosure', on: 'frame', point: 'Deck, rear left', orient: ['Cable glands facing the cable ducts', 'Glands facing up'], connect: conn([['mechanical', 'Bolt the enclosure on anti-vibration mounts']]), explain: 'Sealed glands and a gasketed lid keep dust, rain and spray out of the electronics.', hint: 'On the deck.' },
        { component: 'motor-drives', on: 'enclosure', point: 'Enclosure mounting plate', orient: ['Upright, heat sinks to the back plate', 'Upside down'], connect: conn([['electrical', 'Connect the DC bus and the four motor outputs'], ['data', 'Connect the drive bus to the computer']]), explain: 'Power stages for the four hub motors and the steering actuators.', hint: 'Inside the enclosure.' },
        { component: 'controller', on: 'enclosure', point: 'Enclosure mounting plate', orient: ['Heat sink up', 'Heat sink down'], connect: conn([['electrical', 'Connect 24 V'], ['data', 'Connect the drives, cameras, IMU and GNSS receiver']]), explain: 'Runs route following and the crop and weed detection.', hint: 'Inside the enclosure.' },
        { component: 'imu', on: 'frame', point: 'Deck centre line', orient: ['Arrow pointing forward, level', 'Turned sideways'], connect: conn([['mechanical', 'Screw the IMU flat to the deck'], ['data', 'Connect the IMU to the computer']]), explain: 'The IMU must be aligned with the vehicle axes, or tilt correction of the GNSS position will be wrong.', hint: 'Near the middle of the deck.' },
        { component: 'harness', on: 'enclosure', point: 'Cable ducts along the frame', orient: ['Cables in the ducts with drip loops at the glands', 'Cables loose across the deck'], connect: conn([['electrical', 'Route the hub motor and steering cables to each corner'], ['electrical', 'Connect the main power cable from the battery']]), explain: 'Drip loops stop water running along the cables into the glands.', hint: 'Along the side beams.' },
        { component: 'covers', on: 'frame', point: 'Four deck corners', orient: ['Roof sloping to the gutters', 'Roof upside down'], connect: conn([['mechanical', 'Bolt the posts and the roof']]), explain: 'The canopy keeps rain and direct sun off the deck equipment.', hint: 'Over the deck.' },
        { component: 'solar-panel', on: 'covers', point: 'Canopy roof', orient: ['Cells facing up', 'Cells facing down'], connect: conn([['mechanical', 'Clamp the panel frame to the roof'], ['electrical', 'Connect the panel to the charge controller']]), explain: 'Tops up the battery during the day.', hint: 'On the roof.' },
        { component: 'gnss-antenna', on: 'covers', point: 'Canopy roof masts', orient: ['Dome up, clear view of the sky', 'Dome down'], connect: conn([['mechanical', 'Screw the antenna onto its mast']]), explain: 'The antenna needs a clear sky view; with two antennas the robot also knows its heading when stopped.', hint: 'Highest point of the robot.' },
        { component: 'gnss-cable', on: 'gnss-antenna', point: 'Antenna to receiver', orient: ['Along the post with gentle bends', 'Sharp kinks at the roof edge'], connect: conn([['data', 'Connect the coaxial cable at the antenna and the receiver'], ['mechanical', 'Clip the cable along the canopy post']]), explain: 'A kinked or pinched coaxial cable weakens the satellite signal.', hint: 'Down the canopy post.' },
        { component: 'beacon', on: 'covers', point: 'Canopy roof', orient: ['Dome up, visible from all sides', 'Hidden under the roof'], connect: conn([['electrical', 'Connect to the controller status output']]), explain: 'Warns people that the robot is in automatic operation.', hint: 'On the roof.' },
        { component: 'estops', on: 'frame', point: 'All four sides of the frame', orient: ['Buttons on top, reachable from outside', 'Buttons under the deck'], connect: conn([['electrical', 'Wire all buttons in series on two channels to the safety relay']]), explain: 'A person can stop the robot from any side.', hint: 'On the beams.' },
        { component: 'spray-tank', on: 'frame', point: 'Deck, front', orient: ['Fill cap up, outlet at the bottom', 'Outlet on top'], connect: conn([['mechanical', 'Strap the tank to the deck']]), explain: 'The liquid mass sits centrally on the deck between the wheels.', hint: 'Front of the deck.' },
        { component: 'spray-pump', on: 'frame', point: 'Deck beside the tank', orient: ['Inlet towards the tank outlet', 'Inlet reversed'], connect: conn([['electrical', 'Connect the pump motor'], ['pneumatic', 'Connect the suction hose from the tank outlet']]), explain: 'The pump pressurises the boom; flow direction matters.', hint: 'Beside the tank.' },
        { component: 'spray-plumbing', on: 'spray-pump', point: 'Pump outlet to boom manifold', orient: ['Hose routed with slack for the lift travel', 'Hose pulled tight'], connect: conn([['pneumatic', 'Connect the pressure hose to the boom manifold']]), explain: 'The hose needs slack because the tool bar moves up and down.', hint: 'From the pump to the tool bar.' },
        { component: 'spray-valves', on: 'tool-bar', point: 'Top of the tool bar above each nozzle', orient: ['Flow arrow towards the nozzle', 'Flow arrow reversed'], connect: conn([['pneumatic', 'Connect each valve to the manifold'], ['electrical', 'Connect each coil to its valve driver output']]), explain: 'Each valve switches one nozzle so only the weed is sprayed.', hint: 'On the tool bar.' },
        { component: 'nozzles', on: 'spray-valves', point: 'Under each valve', orient: ['Fan aligned across the row', 'Fan along the row'], connect: conn([['pneumatic', 'Screw the nozzle body and tip onto the valve outlet']]), explain: 'The spray fan orientation and height set the treated width.', hint: 'Under the tool bar.' },
        { component: 'weeder-motors', on: 'tool-bar', point: 'Rear face of the tool bar', orient: ['Shaft down', 'Shaft up'], connect: conn([['mechanical', 'Clamp the motor bracket'], ['electrical', 'Connect motor power']]), explain: 'Each rotor has its own drive so the controller can set its speed.', hint: 'Behind the tool bar.' },
        { component: 'weeder', on: 'tool-bar', point: 'Weeder motor shafts beside each crop row', orient: ['Fingers pointing down, rotors either side of the row', 'Rotors over the crop row'], connect: conn([['mechanical', 'Fit the shanks and rotors and set the working depth']]), explain: 'The rotors work either side of the crop plant so the fingers pull weeds without damaging the crop.', hint: 'Either side of each row.' },
    );
    return s;
}

const CAMERA_TEXT = {
    symptoms: ['Weeds are missed along one row while the other row is treated normally.', 'The vision software reports low image quality on the left camera.', 'Crop plants on the left row are sometimes sprayed.'],
    inspections: [
        { id: 'i1', label: 'View the live image from the left crop camera', finding: 'The image is hazy with a brown film across one side.', relevant: true },
        { id: 'i2', label: 'Inspect the camera lens window', finding: 'Dried mud and spray residue on the window.', relevant: true },
        { id: 'i3', label: 'Check the shroud LED light bars', finding: 'All light bars on and even.', relevant: false },
        { id: 'i4', label: 'Check the nozzle valve outputs', finding: 'Valves switch correctly when tested.', relevant: false },
    ],
    causes: [
        { id: 'c1', text: 'Contaminated crop camera window', correct: true, feedback: 'Correct: the image is degraded only on this camera and the window is dirty.' },
        { id: 'c2', text: 'Failed light bar', correct: false, feedback: 'The light bars are all working.' },
        { id: 'c3', text: 'Sticking nozzle valves', correct: false, feedback: 'The valves switch correctly; the problem is in what the camera sees.' },
    ],
    replacements: [
        { id: 'r1', label: 'Clean the window, or fit a window or camera of the same type and re-run the camera calibration', compatible: true, reason: 'Same field of view and resolution; the calibration ties the image to the nozzle positions again.' },
        { id: 'r2', label: 'Camera with a different lens focal length', compatible: false, reason: 'The field of view and the image-to-ground scale would change, so treatments would be mistimed.' },
        { id: 'r3', label: 'Same camera without re-running the calibration', compatible: false, reason: 'The image positions would not match the nozzle positions.' },
    ],
    reconnect: ['Clean or fit the window and camera', 'Reconnect the camera cable', 'Run the camera calibration with the target board', 'Check the image under the shroud lighting'],
};

export function makeFieldRobot(): RobotModelSource {
    const full = fieldComponents();
    const joints: JointDef[] = [
        { id: 'drive', name: 'Travel', type: 'prismatic', channel: 'vx', min: -1500, max: 1500, home: 0, componentIds: ['hub-fl', 'hub-fr', 'hub-rl', 'hub-rr'], description: 'Drives the robot along the crop rows (Practice simulation path).' },
        { id: 'turn', name: 'Heading', type: 'revolute', channel: 'vyaw', min: -180, max: 180, home: 0, componentIds: ['steer-fl', 'steer-fr', 'steer-rl', 'steer-rr'], description: 'Turns the robot at the headland (simplified as a turn on the spot).' },
        { id: 'steer', name: 'Steering angle', type: 'revolute', channel: 'steer', min: -30, max: 30, home: 0, componentIds: ['steer-fl', 'steer-fr', 'steer-rl', 'steer-rr'], description: 'Four-wheel steering: the front wheels turn one way and the rear wheels the other for a tight turn.' },
        { id: 'lift', name: 'Implement lift', type: 'prismatic', channel: 'lift', min: 0, max: 250, home: 0, componentIds: ['lift-actuator', 'implement-mount', 'tool-bar'], description: 'Raises the tool bar from the working position for headland turns and transport.' },
    ];
    return {
        id: 'field-weeding-robot',
        familyId: 'fam-agri-forestry',
        robotType: 'Field robot (weeding and spraying)',
        detail: 'overview',
        name: 'Field Robot for Weeding and Spot Spraying',
        genericLabel: 'Generic field weeding robot: four-wheel-steered portal frame with crop cameras and spot sprayer',
        description: 'A battery-electric field robot that straddles two crop beds, follows the rows with GNSS/RTK and an IMU, finds weeds with downward cameras and treats them with a spot sprayer or mechanical finger weeders.',
        applications: ['Spot spraying of weeds in row crops', 'Mechanical inter-row and intra-row weeding', 'Crop monitoring along the rows'],
        characteristics: ['Portal frame with high crop clearance', 'Four hub-driven, steered wheel modules', 'GNSS/RTK, IMU and crop cameras under a shroud', 'Lifting tool bar with sprayer or weeder', 'Practice simulation tank 60 L'],
        provenance: 'Simplified educational model',
        provenanceNote: OVERVIEW_NOTE('field robot for weeding and spraying'),
        industryIds: ['agriculture'],
        applicationIds: [],
        classificationId: 'agricultural-robots',
        components: full,
        componentsFor: fieldComponentsFor,
        joints,
        sequences: [
            {
                id: 'spot-spray-row',
                name: 'Spot-spray along the rows',
                description: 'Drives along the crop beds with the tool bar lowered and switches the nozzles on as weeds pass under them (Practice simulation).',
                poses: [
                    { label: 'Start of row', joints: { drive: -1200, turn: 0, steer: 0, lift: 0 }, tool: 0 },
                    { label: 'Weed detected', joints: { drive: -600, turn: 0, steer: 0, lift: 0 }, tool: 1 },
                    { label: 'Crop plant: valves closed', joints: { drive: -200, turn: 0, steer: 0, lift: 0 }, tool: 0 },
                    { label: 'Weed detected', joints: { drive: 300, turn: 0, steer: 0, lift: 0 }, tool: 1 },
                    { label: 'Row end', joints: { drive: 1200, turn: 0, steer: 0, lift: 0 }, tool: 0 },
                ],
            },
            {
                id: 'headland-turn',
                name: 'Headland turn',
                description: 'Lifts the implement at the end of the row, steers all four wheels, turns and lowers the tool bar for the next pass.',
                poses: [
                    { label: 'Row end', joints: { drive: 1200, turn: 0, steer: 0, lift: 0 }, tool: 0 },
                    { label: 'Lift implement', joints: { drive: 1200, turn: 0, steer: 0, lift: 250 }, tool: 0 },
                    { label: 'Steer', joints: { drive: 1200, turn: 0, steer: 25, lift: 250 }, tool: 0 },
                    { label: 'Turn', joints: { drive: 1200, turn: 180, steer: 25, lift: 250 }, tool: 0 },
                    { label: 'Straighten', joints: { drive: 1200, turn: 180, steer: 0, lift: 250 }, tool: 0 },
                    { label: 'Lower implement', joints: { drive: 1200, turn: 180, steer: 0, lift: 0 }, tool: 0 },
                ],
            },
        ],
        toolAction: { on: 'Spray on / weeders running', off: 'Spray off / weeders stopped' },
        sim: { payloadKg: 200, reachMm: 0, speedNote: 'Practice simulation: 1.5 km/h while treating, 5 km/h on headlands.', massKg: 650, moveSeconds: 2 },
        learn: {
            definition: verified('An agricultural field robot is a professional service robot: a robot for commercial tasks outside industrial automation. Agriculture is one of the professional service robot subclasses.', SRC.classes),
            purpose: inferred('Removes weeds plant by plant, either with a precise dose of herbicide on the weed only or mechanically, so less chemical is used and the work runs autonomously for long shifts.', SRC.classes, SRC.applicationTable),
            workingPrinciple: inferred('The robot follows a planned route along the crop beds using GNSS/RTK and an IMU. Cameras under a light shroud look at the crop; the computer classifies crop and weed and, knowing the travel speed and the distance to the tool bar, opens a nozzle valve or runs the weeder exactly when the weed passes under it.', SRC.classes),
            architecture: inferred('Field chassis (portal frame over the rows) with traction and steering in four wheel modules, GNSS/RTK, IMU, crop and weed cameras, an implement mount, and a sprayer or weeding tool, all with outdoor protection.', SRC.classes),
            dof: generic('Planar motion in the field (travel and heading) with four-wheel steering, plus the implement lift and the tool action.'),
            materials: inferred('Welded steel frame, plastic spray tank, sealed enclosures and rubber agricultural tyres; electrical parts need outdoor protection against dust, rain and spray liquid.', SRC.classes),
            actuation: inferred('Electric hub drive motors and steering actuators in each wheel module, an electric linear actuator for the implement lift, an electric spray pump with solenoid valves or electric weeder drives.', SRC.classes, SRC.actuation),
            sensors: inferred('GNSS/RTK antenna and receiver, IMU, crop and weed cameras, steering angle sensors and wheel motor feedback.', SRC.classes, SRC.sensing),
            controller: generic('An on-board computer for navigation and vision, motor drives for the wheel modules, and a safety circuit with emergency stops.'),
            advantages: ['Treats weeds individually: far less herbicide or none at all', 'Light machine: less soil compaction than a tractor', 'Works long shifts autonomously'],
            limitations: ['Needs GNSS/RTK correction coverage and clear sky', 'Vision is affected by dust, mud and crop growth stage', 'Slow compared with a full-width tractor sprayer'],
            maintenance: ['Clean the camera windows and shroud', 'Rinse the sprayer and check the nozzle tips', 'Check tyre condition and wheel module cable glands', 'Check the enclosure seals'],
            commonFaults: ['Blocked nozzles or strainers', 'Dirty camera windows causing missed weeds', 'GNSS cable damage or poor correction signal', 'Mud ingress at wheel module seals'],
            industrialUsage: verified('Agriculture is listed under field and service robotics and as a professional service robot subclass.', SRC.classes, SRC.applicationTable),
        },
        assembly: steps(full, fieldSteps()),
        repairs: [
            {
                id: 'r-nozzle',
                title: 'Sprayer: one nozzle does not spray',
                difficulty: 'Guided',
                faultyComponentId: 'nozzles',
                symptoms: ['Weeds under one nozzle position survive while the others are treated.', 'The valve click can be heard but no spray comes out.', 'Pump pressure is normal.'],
                inspections: [
                    { id: 'i1', label: 'Run the nozzle test with water', finding: 'One nozzle gives only a drip; the others give a full fan.', relevant: true },
                    { id: 'i2', label: 'Remove and inspect the nozzle tip and strainer', finding: 'Strainer blocked with residue and a grain of sand in the tip.', relevant: true },
                    { id: 'i3', label: 'Read the pump pressure gauge', finding: 'Pressure at the set value.', relevant: false },
                    { id: 'i4', label: 'Measure the valve coil resistance', finding: 'Coil resistance within tolerance.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Blocked nozzle tip and strainer', correct: true, feedback: 'Correct: the valve works and the pressure is right, but the tip is blocked.' },
                    { id: 'c2', text: 'Failed spray pump', correct: false, feedback: 'The pressure is normal and the other nozzles spray.' },
                    { id: 'c3', text: 'Failed solenoid valve coil', correct: false, feedback: 'The coil measures correctly and the valve can be heard switching.' },
                ],
                removeOrder: ['nozzles'],
                replacements: [
                    { id: 'r1', label: 'Nozzle tip of the same size, spray angle and material', compatible: true, reason: 'Gives the calibrated flow and fan width at the working pressure.' },
                    { id: 'r2', label: 'Larger flow tip', compatible: false, reason: 'Would over-dose each weed and change the calibrated flow.' },
                    { id: 'r3', label: 'Tip with a different spray angle', compatible: false, reason: 'The treated width would no longer match the camera detection.' },
                ],
                reconnect: ['Clean the strainer and fit the tip', 'Align the fan across the row', 'Run the nozzle test with water', 'Check the flow from each nozzle'],
                testJointId: 'lift',
                testDescription: 'Lower the tool bar to working height and run the nozzle test: every nozzle must give an even fan and the same flow.',
                safetyNote: 'Press the emergency stop, switch off the pump and release the line pressure; wear chemical-resistant gloves and eye protection and rinse the system with water before opening it.',
            },
            {
                ...sensorContamination({ id: 'r-camera', joint: 'Left crop camera', faulty: 'crop-camera-left', sensor: 'left crop camera', testJointId: 'drive' }),
                title: 'Left crop camera: weeds missed along one row',
                ...CAMERA_TEXT,
                testDescription: 'Drive along a test row with marked weeds: every weed must be detected and no crop plant may be treated.',
                safetyNote: 'Stop the robot, press the emergency stop and switch the sprayer off before reaching under the shroud.',
            },
            {
                ...motorOverheat({ id: 'r-hub', joint: 'Front right hub drive', faulty: 'hub-fr', testJointId: 'drive' }),
                inspections: [
                    { id: 'i1', label: 'Check for mud packed between the hub motor and the fork', finding: 'Fork clear; no packed mud.', relevant: false },
                    { id: 'i2', label: 'Measure insulation resistance of the winding', finding: 'Insulation resistance low on one phase; water traces at the cable gland.', relevant: true },
                    { id: 'i3', label: 'Check the tyre and rolling resistance by hand (power off)', finding: 'Wheel turns freely.', relevant: false },
                    { id: 'i4', label: 'Measure the phase-to-phase resistance', finding: 'One phase pair reads lower than the other two.', relevant: true },
                ],
                causes: [
                    { id: 'c1', text: 'Winding insulation damaged by water ingress at the cable gland', correct: true, feedback: 'Correct: low insulation resistance and unbalanced phases show a winding fault that raises current and heat.' },
                    { id: 'c2', text: 'Mud packed round the motor', correct: false, feedback: 'The fork and motor are clear.' },
                    { id: 'c3', text: 'Seized wheel bearing', correct: false, feedback: 'The wheel turns freely with the power off.' },
                ],
                replacements: [
                    { id: 'r1', label: 'Hub motor of the same size, voltage, torque constant and sensor type, with a new gland seal', compatible: true, reason: 'The drive parameters and the fork mounting stay valid, and the new seal stops the water.' },
                    { id: 'r2', label: 'Higher-speed motor with a lower torque constant', compatible: false, reason: 'It would draw more current for the same traction and the drive parameters would not match.' },
                    { id: 'r3', label: 'Motor without the sealed housing rating', compatible: false, reason: 'It would not survive the wet and muddy field conditions.' },
                ],
                reconnect: ['Fit the motor between the fork blades and torque the bolts', 'Fit a new gland seal and connect the motor cable', 'Refit the wheel and torque the nuts', 'Monitor the motor temperature during a test run'],
                safetyNote: 'Press the emergency stop, switch off and lock the battery isolator, and support the frame on stands before removing a wheel.',
            },
            {
                ...cableFault({ id: 'r-gnss', joint: 'GNSS positioning', faulty: 'gnss-cable', cable: 'GNSS antenna cable', testJointId: 'drive' }),
                title: 'GNSS: robot loses RTK fix and wanders off the row',
                symptoms: ['The positioning drops from RTK fix to a float or standalone solution several times a row.', 'The robot weaves and stops to wait for a fix.', 'The fault appears more often on bumpy ground.'],
                inspections: [
                    { id: 'i1', label: 'Read the receiver signal strength', finding: 'Signal-to-noise ratio low on every satellite at once.', relevant: true },
                    { id: 'i2', label: 'Inspect the antenna cable along the canopy post', finding: 'Cable kinked and the jacket chafed where it crosses the roof edge.', relevant: true },
                    { id: 'i3', label: 'Check the correction radio link status', finding: 'Corrections arriving normally.', relevant: false },
                    { id: 'i4', label: 'Check the IMU readings', finding: 'IMU readings consistent.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Damaged GNSS antenna cable', correct: true, feedback: 'Correct: every satellite is weak at once while corrections arrive, and the cable is damaged.' },
                    { id: 'c2', text: 'Lost correction signal', correct: false, feedback: 'Corrections are arriving normally.' },
                    { id: 'c3', text: 'Faulty IMU', correct: false, feedback: 'The IMU is consistent and does not affect satellite signal strength.' },
                ],
                safetyNote: 'Press the emergency stop and switch the robot to manual mode before climbing to the canopy; use a step and do not stand on the deck equipment.',
                testDescription: 'Drive a test row: the receiver must hold an RTK fix along the whole row and the robot must stay on the row centre.',
            },
            { ...batteryFault({ id: 'r-battery', joint: 'Battery', faulty: 'battery' }), symptoms: ['The robot returns from the field far earlier than before.', 'The battery management system reports a cell voltage imbalance.', 'State of charge falls quickly when the wheels work in soft soil.'] },
        ],
        customGroups: [
            {
                id: 'implement',
                label: 'Implement',
                kind: 'end-effector',
                options: [
                    { id: 'sprayer', label: 'Spot sprayer', description: 'Tank, pump, solenoid valves and nozzles on the tool bar.', loadKg: 25 },
                    { id: 'weeder', label: 'Mechanical finger weeder', description: 'Four driven finger rotors either side of the crop rows; no chemicals.', loadKg: 35 },
                    { id: 'combo', label: 'Sprayer and weeder', description: 'Mechanical weeding next to the crop, spot spraying for weeds the fingers miss.', loadKg: 55 },
                ],
            },
            {
                id: 'tank',
                label: 'Spray tank',
                kind: 'module',
                options: [
                    { id: 'small', label: 'Standard tank (60 L)', description: 'Practice simulation: about half a day of spot spraying.', loadKg: 60 },
                    { id: 'large', label: 'Large tank (120 L)', description: 'Practice simulation: a full day; heavier on soft ground.', loadKg: 120, note: 'Only used when the sprayer is fitted.' },
                ],
            },
            {
                id: 'sensors',
                label: 'Navigation and vision',
                kind: 'sensors',
                multi: true,
                options: [
                    { id: 'dual-gnss', label: 'Second GNSS antenna', description: 'Two antennas give the heading even when the robot is stopped.' },
                    { id: 'stereo', label: 'Stereo crop cameras', description: 'Measure plant height as well as colour and shape.' },
                ],
            },
            {
                id: 'power',
                label: 'Power',
                kind: 'power',
                options: [
                    { id: 'battery', label: 'Battery only', description: 'Practice simulation runtime 10 h.' },
                    { id: 'solar', label: 'Battery and solar panel', description: 'Practice simulation runtime 14 h in summer.', loadKg: 25 },
                ],
            },
            { id: 'drive', label: 'Wheel modules', kind: 'drive', options: [{ id: 'standard', label: 'Standard hub drives', description: 'Practice simulation carrying capacity 250 kg.', capacityKg: 250 }] },
        ],
        defaultConfig: { implement: 'sprayer', tank: 'small', sensors: ['dual-gnss'], power: 'battery', drive: 'standard' },
        build: buildFieldRobot,
        extraChannels: (ch) => ({ wsp: (ch.vx ?? 0) / FIELD.r }),
        frontAzimuthDeg: 55,
    };
}

/* ======================================================================================
 * Floor-cleaning robot (robot vacuum) with docking station
 * ==================================================================================== */

const VAC = { R: 0.17, r: 0.036, wheelZ: 0.105, track: 0.21 };

/** Annular sector outline (X-Z plane) between two radii, angles in degrees from +X. */
function arcBand(rIn: number, rOut: number, a0: number, a1: number, n = 24): P2[] {
    const pts: P2[] = [];
    for (let i = 0; i <= n; i += 1) {
        const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
        pts.push([rOut * Math.cos(a), rOut * Math.sin(a)]);
    }
    for (let i = n; i >= 0; i -= 1) {
        const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
        pts.push([rIn * Math.cos(a), rIn * Math.sin(a)]);
    }
    return pts;
}

interface VacOpts {
    nav: 'lidar' | 'camera';
    mop: boolean;
    ultrasonic: boolean;
    battery: 'standard' | 'extended';
}

function vacOpts(cfg: RobotConfig): VacOpts {
    return {
        nav: sel(cfg, 'nav', 'lidar') as VacOpts['nav'],
        mop: sel(cfg, 'module', 'vacuum') === 'vacuum-mop',
        ultrasonic: multi(cfg, 'extras').includes('ultrasonic'),
        battery: sel(cfg, 'battery', 'standard') as VacOpts['battery'],
    };
}

export function buildRobotVacuum(cfg: RobotConfig): SceneModel {
    const o = vacOpts(cfg);
    const { r, wheelZ } = VAC;
    const b = new RobotBuilder('Floor-cleaning robot');
    const v = vehicle(b, 'Robot vacuum');

    // Chassis: base pan, side wall, brush housing, wheel wells.
    b.part(v, 'chassis', 'Vacuum base pan', ext(circlePts(0.163, 48), 0.006), 'plastic-grey', { at: [0, 0.013, 0] });
    b.part(v, 'chassis', 'Vacuum housing side wall', ext(arcBand(0.16, 0.166, 80, 280, 40), 0.064), 'plastic-grey', { at: [0, 0.048, 0] });
    b.part(v, 'chassis', 'Main brush housing', box(0.06, 0.006, 0.18), 'plastic-grey', { at: [-0.065, 0.048, 0] });
    for (const s of [1, -1]) b.part(v, 'chassis', 'Drive wheel well wall', box(0.08, 0.04, 0.004), 'plastic-grey', { at: [0.02, 0.036, s * 0.088] });
    for (const [x, z] of [[0.1, 0.1], [0.1, -0.1], [-0.1, 0.1], [-0.1, -0.1]] as P2[]) b.part(v, 'chassis', 'Vacuum chassis screw boss', cyl(0.005, 0.02, 10), 'plastic-black', { at: [x, 0.026, z] });

    // Top cover (lifted off in the exploded view).
    const top = b.group('vac-top', v, { ex: [0, 0.18, 0], label: 'Top cover' });
    b.part(top, 'top-cover', 'Vacuum top cover', lathe(solidProfile([[0.168, 0], [0.168, 0.004], [0.16, 0.008]]), 64), 'plastic-light', { at: [0, 0.08, 0], labelled: true });
    b.part(top, 'top-cover', 'Top cover trim ring', torus(0.166, 0.003), 'alu', { at: [0, 0.08, 0], rot: [90, 0, 0] });
    // User interface on the cover.
    for (const z of [-0.02, 0.02]) b.part(top, 'user-interface', 'Vacuum control button', cyl(0.009, 0.004, 20), 'plastic-grey', { at: [0.115, 0.09, z], behaviour: 'controller' });
    b.part(top, 'user-interface', 'Vacuum status light ring', torus(0.022, 0.0025), 'led-blue', { at: [0.115, 0.089, 0], rot: [90, 0, 0], behaviour: 'indicator', glow: { channel: 'tool', material: 'led-blue' } });
    b.part(top, 'user-interface', 'Wi-Fi status LED', box(0.006, 0.002, 0.003), 'led-green', { at: [0.09, 0.089, 0], behaviour: 'indicator' });
    if (o.nav === 'lidar') {
        b.part(top, 'lidar', 'Vacuum lidar turret base', cyl(0.045, 0.008, 36), 'plastic-black', { at: [-0.03, 0.092, 0], behaviour: 'sensor' });
        b.part(top, 'lidar', 'Lidar turret optical window', cyl(0.04, 0.014, 36), 'glass-dark', { at: [-0.03, 0.103, 0], behaviour: 'sensor' });
        b.part(top, 'lidar', 'Lidar turret cap', cyl(0.043, 0.008, 36), 'plastic-black', { at: [-0.03, 0.114, 0] });
    }

    // Front bumper with bump switches behind it.
    const bump = b.group('vac-bumper', v, { ex: [0.12, 0, 0], label: 'Front bumper' });
    b.part(bump, 'bumper', 'Vacuum front bumper shell', ext(arcBand(0.166, 0.172, -78, 78, 32), 0.05), 'plastic-black', { at: [0, 0.045, 0], labelled: true });
    b.part(bump, 'bumper', 'Bumper rubber strip', ext(arcBand(0.172, 0.175, -70, 70, 32), 0.012), 'rubber', { at: [0, 0.045, 0] });
    for (const a of [35, -35]) {
        const rad = (a * Math.PI) / 180;
        b.part(v, 'bump-switches', 'Bumper micro switch', box(0.012, 0.008, 0.014), 'plastic-black', { at: [0.152 * Math.cos(rad), 0.045, 0.152 * Math.sin(rad)], rot: [0, -a, 0], behaviour: 'sensor' });
        b.part(v, 'bump-switches', 'Bumper switch lever', box(0.006, 0.002, 0.01), 'steel', { at: [0.16 * Math.cos(rad), 0.05, 0.16 * Math.sin(rad)], rot: [0, -a, 0] });
    }
    // Wall-following IR sensor on the right side of the bumper.
    b.part(bump, 'wall-sensor', 'Side wall-following IR sensor', box(0.01, 0.012, 0.02), 'plastic-black', { at: [0.034, 0.05, -0.164], rot: [0, 78, 0], behaviour: 'sensor' });
    b.part(bump, 'wall-sensor', 'Wall sensor IR window', box(0.004, 0.008, 0.014), 'lens-dark', { at: [0.036, 0.05, -0.171], rot: [0, 78, 0], behaviour: 'sensor' });
    if (o.ultrasonic) for (const z of [-0.03, 0.03]) b.part(bump, 'ultrasonic', 'Front ultrasonic transducer', cyl(0.007, 0.008, 16), 'steel', { at: [0.167, 0.052, z], rot: ALONG['+x'], behaviour: 'sensor' });
    if (o.nav === 'camera') camera(b, v, 'front-camera', 'Vacuum front navigation camera', { at: [0.148, 0.062, 0], rot: [0, 90, 0], s: 0.018 });

    // Cliff sensors under the base pan.
    for (const [x, z] of [[0.14, 0.06], [0.14, -0.06], [0.05, 0.145], [0.05, -0.145], [-0.14, 0.07], [-0.14, -0.07]] as P2[]) {
        b.part(v, 'cliff-sensors', 'Cliff sensor housing', box(0.02, 0.006, 0.012), 'plastic-black', { at: [x, 0.007, z], behaviour: 'sensor' });
        b.part(v, 'cliff-sensors', 'Cliff sensor IR emitter and receiver window', box(0.014, 0.002, 0.007), 'lens-dark', { at: [x, 0.0035, z], behaviour: 'sensor' });
    }

    // Drive wheel modules: gearbox, motor, encoder, sprung swing arm and wheel.
    for (const s of [1, -1]) {
        const left = s > 0;
        const id = left ? 'drive-left' : 'drive-right';
        const nm = left ? 'Left' : 'Right';
        const g = b.group(b.uid('vac-drive'), v, { at: [0.02, r, s * wheelZ], ex: [0, 0, s * 0.12], label: `${nm} wheel module` });
        b.part(g, id, `${nm} wheel module gearbox`, box(0.075, 0.03, 0.016), 'plastic-grey', { at: [0, 0.004, -s * 0.02], behaviour: 'actuator' });
        b.part(g, id, `${nm} wheel drive motor`, cyl(0.0125, 0.04, 20), 'motor-black', { at: [0.045, 0.012, -s * 0.03], rot: ALONG['+x'], behaviour: 'actuator' });
        b.part(g, id, `${nm} wheel module swing-arm pivot`, cyl(0.004, 0.02, 10), 'steel', { at: [-0.035, 0.01, -s * 0.02], rot: [90, 0, 0] });
        b.part(g, id, `${nm} wheel suspension spring`, lathe([[0.004, 0], [0.005, 0.006], [0.004, 0.012], [0.005, 0.018], [0.004, 0.024], [0.003, 0.024], [0.003, 0]], 16), 'chrome', { at: [-0.02, 0.019, -s * 0.02] });
        const enc = left ? 'encoder-left' : 'encoder-right';
        b.part(g, enc, `${nm} wheel encoder disc`, cyl(0.01, 0.004, 24), 'encoder-cap', { at: [0.067, 0.012, -s * 0.03], rot: ALONG['+x'], behaviour: 'sensor' });
        b.part(g, enc, `${nm} wheel encoder sensor board`, box(0.002, 0.02, 0.02), 'pcb', { at: [0.071, 0.012, -s * 0.03], behaviour: 'sensor' });
        const axle = b.group(b.uid('vac-axle'), g, { rot: [0, 90, 0], label: `${nm} wheel axle` });
        wheel(b, axle, left ? 'wheel-left' : 'wheel-right', `${nm} vacuum drive wheel`, { at: [0, 0, 0], r, w: 0.022, channel: left ? 'wl' : 'wr', tyre: 'rubber', ex: [s * 0.06, 0, 0] });
    }
    castor(b, v, 'castor', { at: [0.125, 0, 0], r: 0.011 });

    // Side brush and its motor.
    b.part(v, 'side-brush-motor', 'Side brush motor', cyl(0.012, 0.022, 20), 'motor-black', { at: [0.115, 0.028, -0.105], behaviour: 'actuator' });
    const sb = b.group('vac-side-brush', v, { at: [0.115, 0.006, -0.105], ex: [0, -0.06, 0], label: 'Side brush', motions: [{ kind: 'rotate', axis: 'y', channel: 'brush', scale: 2 }] });
    b.part(sb, 'side-brush', 'Side brush hub', cyl(0.012, 0.006, 20), 'plastic-black', { behaviour: 'rotating' });
    for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        b.part(sb, 'side-brush', 'Side brush bristle arm', sweep([[0.008 * Math.cos(a), 0, 0.008 * Math.sin(a)], [0.04 * Math.cos(a + 0.15), -0.002, 0.04 * Math.sin(a + 0.15)], [0.075 * Math.cos(a + 0.35), -0.003, 0.075 * Math.sin(a + 0.35)]], 0.0025, 6), 'plastic-grey', { behaviour: 'rotating' });
    }

    // Main roller brush, its motor and belt.
    const rb = b.group('vac-roller', v, { at: [-0.065, 0.024, 0], ex: [0, -0.08, 0], label: 'Main roller brush', motions: [{ kind: 'rotate', axis: 'z', channel: 'brush', scale: 3 }] });
    b.part(rb, 'roller-brush', 'Main roller brush core', cyl(0.009, 0.16, 20), 'plastic-grey', { rot: [90, 0, 0], behaviour: 'rotating', labelled: true });
    for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * 360;
        const rad = (a * Math.PI) / 180;
        b.part(rb, 'roller-brush', i % 2 ? 'Roller rubber flap' : 'Roller bristle row', box(0.004, 0.012, 0.155), i % 2 ? 'rubber' : 'plastic-black', { at: [0.013 * Math.cos(rad), 0.013 * Math.sin(rad), 0], rot: [0, 0, a - 90], behaviour: 'rotating' });
    }
    for (const z of [-0.083, 0.083]) b.part(rb, 'roller-brush', 'Roller end cap', cyl(0.016, 0.006, 20), 'plastic-grey', { at: [0, 0, z], rot: [90, 0, 0] });
    b.part(v, 'roller-motor', 'Main brush motor', cyl(0.012, 0.04, 20), 'motor-black', { at: [-0.065, 0.05, 0.05], rot: [90, 0, 0], behaviour: 'actuator' });
    b.part(v, 'roller-motor', 'Main brush drive belt cover', box(0.03, 0.03, 0.008), 'plastic-black', { at: [-0.065, 0.036, 0.076] });

    // Suction fan: volute, impeller under a clear cover, motor.
    b.part(v, 'suction-fan', 'Suction fan volute housing', cyl(0.03, 0.012, 32), 'plastic-grey', { at: [-0.03, 0.054, -0.05], behaviour: 'actuator' });
    b.part(v, 'suction-fan', 'Suction fan clear cover', cyl(0.03, 0.014, 32), 'glass-clear', { at: [-0.03, 0.067, -0.05], glow: { channel: 'tool', material: 'led-blue' } });
    const imp = b.group('vac-impeller', v, { at: [-0.03, 0.066, -0.05], label: 'Fan impeller', motions: [{ kind: 'rotate', axis: 'y', channel: 'brush', scale: 8 }] });
    for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * 360;
        const rad = (a * Math.PI) / 180;
        b.part(imp, 'suction-fan', 'Suction fan impeller blade', box(0.018, 0.01, 0.002), 'alu', { at: [0.013 * Math.cos(rad), 0, -0.013 * Math.sin(rad)], rot: [0, a + 20, 0], behaviour: 'rotating' });
    }
    b.part(v, 'suction-fan', 'Suction fan motor', cyl(0.014, 0.02, 20), 'motor-black', { at: [-0.03, 0.038, -0.05], behaviour: 'actuator' });
    b.part(v, 'harness', 'Suction duct', sweep([[-0.06, 0.03, -0.03], [-0.07, 0.04, -0.045], [-0.055, 0.052, -0.05]], 0.008), 'plastic-black', { behaviour: 'equipment' });

    // Dust bin with filter (slides out of the rear).
    const bin = b.group('vac-bin', v, { at: [-0.125, 0.045, 0], ex: [-0.12, 0.05, 0], label: 'Dust bin', motions: [{ kind: 'translate', axis: 'x', channel: 'bin', scale: -1 }] });
    b.part(bin, 'dust-bin', 'Dust bin body', box(0.06, 0.05, 0.13), 'plastic-black', { behaviour: 'translating', labelled: true });
    b.part(bin, 'dust-bin', 'Dust bin viewing window', box(0.002, 0.03, 0.1), 'glass-clear', { at: [-0.031, 0, 0] });
    b.part(bin, 'dust-bin', 'Dust bin release handle', box(0.006, 0.01, 0.05), 'plastic-grey', { at: [-0.033, 0.018, 0] });
    b.part(bin, 'dust-bin', 'Dust bin inlet seal', box(0.004, 0.02, 0.08), 'rubber', { at: [0.032, -0.012, 0] });
    b.part(bin, 'bin-filter', 'Bin filter frame', box(0.006, 0.04, 0.11), 'plastic-light', { at: [0.02, 0.002, 0] });
    for (let i = 0; i < 5; i += 1) b.part(bin, 'bin-filter', 'Pleated filter fold', box(0.003, 0.034, 0.1), 'carton', { at: [0.014 - i * 0.004, 0.002, 0] });

    // Battery, controller board, charging contacts and wiring.
    const pack = o.battery === 'extended' ? 0.11 : 0.09;
    block(b, v, 'battery', 'Vacuum lithium-ion battery pack', pack, 0.022, 0.11, 'battery-pack', { at: [0.045, 0.028, 0], radius: 0.006, ex: [0, -0.08, 0], labelled: true });
    b.part(v, 'battery', 'Battery pack connector', box(0.01, 0.01, 0.02), 'connector', { at: [0.045 - pack / 2 - 0.004, 0.03, 0.03], ex: [0, -0.08, 0] });
    const pcb = b.group('vac-pcb', v, { ex: [0, 0.12, 0], label: 'Main board' });
    b.part(pcb, 'controller', 'Vacuum main controller board', box(0.12, 0.003, 0.14), 'pcb', { at: [0.06, 0.066, 0], behaviour: 'controller', labelled: true });
    b.part(pcb, 'controller', 'Main processor', box(0.02, 0.003, 0.02), 'black-oxide', { at: [0.06, 0.069, 0] });
    b.part(pcb, 'controller', 'Gyro and accelerometer chip', box(0.008, 0.002, 0.008), 'black-oxide', { at: [0.03, 0.0685, 0.03] });
    b.part(pcb, 'controller', 'Wi-Fi module', box(0.018, 0.003, 0.012), 'steel', { at: [0.09, 0.069, -0.04] });
    b.part(pcb, 'controller', 'Motor driver chips', box(0.03, 0.003, 0.01), 'black-oxide', { at: [0.04, 0.069, -0.04] });
    for (const [x, z] of [[0.005, 0.06], [0.005, -0.06], [0.115, 0.05], [0.115, -0.05]] as P2[]) b.part(pcb, 'controller', 'Board stand-off', cyl(0.003, 0.05, 8), 'brass', { at: [x, 0.04, z] });
    for (const z of [-0.035, 0.035]) b.part(v, 'charging-contacts', 'Vacuum charging contact plate', box(0.02, 0.004, 0.012), 'copper', { at: [0.135, 0.008, z] });
    b.part(v, 'harness', 'Battery to board cable', sweep([[0.045 - pack / 2 - 0.006, 0.035, 0.03], [-0.005, 0.05, 0.04], [0.01, 0.064, 0.05]], 0.003), 'cable-orange', { behaviour: 'equipment' });
    b.part(v, 'harness', 'Left wheel motor cable', sweep([[0.07, 0.05, 0.075], [0.07, 0.058, 0.05], [0.07, 0.064, 0.03]], 0.0025), 'cable-black', { behaviour: 'equipment' });
    b.part(v, 'harness', 'Right wheel motor cable', sweep([[0.07, 0.05, -0.075], [0.07, 0.058, -0.05], [0.07, 0.064, -0.03]], 0.0025), 'cable-black', { behaviour: 'equipment' });

    if (o.mop) {
        b.part(v, 'mop-module', 'Mop water reservoir', box(0.05, 0.008, 0.16), 'glass-clear', { at: [-0.115, 0.012, 0] });
        b.part(v, 'mop-module', 'Mop carrier plate', box(0.09, 0.004, 0.2), 'plastic-grey', { at: [-0.11, 0.006, 0] });
        b.part(v, 'mop-module', 'Microfibre mop pad', box(0.088, 0.004, 0.19), 'plastic-light', { at: [-0.11, 0.002, 0] });
    }

    // Docking station (fixture) ahead of the robot.
    const dock = b.group('vac-dock', 'root', { at: [0.3, 0, 0], ex: [0.15, 0, 0], label: 'Docking station' });
    b.part(dock, 'dock', 'Docking station ramp plate', box(0.12, 0.005, 0.26), 'plastic-black', { at: [-0.06, 0.0025, 0] });
    block(b, dock, 'dock', 'Docking station tower', 0.07, 0.1, 0.26, 'plastic-light', { at: [0.035, 0.05, 0], radius: 0.015 });
    for (const z of [-0.035, 0.035]) b.part(dock, 'dock', 'Dock spring charging contact', box(0.02, 0.006, 0.012), 'copper', { at: [-0.09, 0.008, z] });
    b.part(dock, 'dock', 'Dock homing IR beacon window', box(0.003, 0.03, 0.1), 'glass-dark', { at: [-0.001, 0.07, 0] });
    b.part(dock, 'dock', 'Dock status LED', box(0.01, 0.003, 0.03), 'led-green', { at: [0.035, 0.1015, 0], behaviour: 'indicator' });
    b.part(dock, 'dock', 'Dock mains adapter cable', sweep([[0.07, 0.02, 0.1], [0.12, 0.01, 0.13], [0.2, 0.004, 0.13]], 0.003), 'cable-black', { behaviour: 'equipment' });

    return b.model({
        viewDistance: 0.95,
        target: [0.06, 0.05, 0],
        provenance: platformProvenance('domestic floor-cleaning robot (robot vacuum) with docking station (educational overview model)'),
        omissions: ['The lidar turret internals (laser, rotating optics and motor) are not drawn.', 'Air ducts between the brush housing, bin and fan are simplified to one duct.', 'Speaker, microphone and the charging circuit are not drawn separately.'],
    });
}

function vacuumComponents(): ComponentDef[] {
    return [
        assembly('robot', 'Floor-cleaning robot', null, 'Round mobile base with cleaning modules, sensors, battery and docking station.'),
        assembly('body', 'Body and chassis', 'robot', 'Chassis, top cover and bumper.'),
        compM('chassis', 'Chassis (base pan and side wall)', 'structure', 'body', 'Moulded base that carries every other part and holds the brush housing.', { material: 'Injection-moulded ABS or PC/ABS plastic.', evidence: 'Generic' }, { specs: [practice('Diameter', '340 mm'), practice('Height without turret', '88 mm')] }),
        compM('top-cover', 'Top cover', 'structure', 'body', 'Closes the robot and carries the buttons and the turret.', { material: 'Injection-moulded plastic with a scratch-resistant finish.', evidence: 'Generic' }),
        compM('bumper', 'Front bumper', 'safety', 'body', 'Spring-mounted shell that moves on contact so the bump switches detect obstacles.', { material: 'Moulded plastic with a rubber strip.', evidence: 'Generic' }, { partRef: 'bumper-switch' }),
        compM('bump-switches', 'Bump switches', 'sensor', 'body', 'Micro switches behind the bumper; which one closes tells the robot where it hit.', { material: 'Plastic micro switches with steel levers.', evidence: 'Generic' }, { partRef: 'limit-switch' }),
        assembly('drive-system', 'Drive system', 'robot', 'Two sprung drive wheel modules and a front castor.'),
        compM('drive-left', 'Left wheel module (motor and gearbox)', 'actuator', 'drive-system', 'Small gear motor that drives the left wheel; a spring keeps the wheel pressed to the floor.', MAT.motor, { partRef: 'bldc-motor', specs: [practice('Motor power', '3 W')] }),
        compM('drive-right', 'Right wheel module (motor and gearbox)', 'actuator', 'drive-system', 'Drives the right wheel; the speed difference between the wheels steers the robot.', MAT.motor, { partRef: 'bldc-motor' }),
        compM('encoder-left', 'Left wheel encoder', 'sensor', 'drive-left', 'Counts wheel rotation for odometry and stall detection.', MAT.encoder, { partRef: 'wheel-encoder' }),
        compM('encoder-right', 'Right wheel encoder', 'sensor', 'drive-right', 'Counts wheel rotation for odometry.', MAT.encoder, { partRef: 'wheel-encoder' }),
        compM('wheel-left', 'Left drive wheel', 'mobility', 'drive-system', 'Rubber-tread wheel that grips hard floors and climbs carpet edges.', { material: 'Rubber tread on a plastic hub.', evidence: 'Generic' }, { specs: [practice('Wheel diameter', '72 mm')], maintenance: 'Remove hair from the axle and check the tread.' }),
        compM('wheel-right', 'Right drive wheel', 'mobility', 'drive-system', 'Rubber-tread drive wheel.', { material: 'Rubber tread on a plastic hub.', evidence: 'Generic' }),
        compM('castor', 'Front castor', 'mobility', 'drive-system', 'Free swivel wheel that carries the front of the robot.', { material: 'Plastic wheel in a plastic fork.', evidence: 'Generic' }),
        assembly('cleaning', 'Cleaning modules', 'robot', 'Side brush, main brush, suction fan, dust bin and optional mop.'),
        compM('side-brush', 'Side brush', 'end-effector', 'cleaning', 'Sweeps dirt out of corners and along walls into the path of the main brush.', { material: 'Nylon bristle arms on a plastic hub.', evidence: 'Generic' }, { maintenance: 'Replace bent or worn bristle arms.' }),
        compM('side-brush-motor', 'Side brush motor', 'actuator', 'cleaning', 'Small DC gear motor that turns the side brush.', MAT.motor),
        compM('roller-brush', 'Main roller brush', 'end-effector', 'cleaning', 'Lifts dirt from the floor and throws it towards the suction inlet.', { material: 'Plastic core with nylon bristle rows and rubber flaps.', evidence: 'Generic' }, { maintenance: 'Cut and remove hair wrapped round the roller and its end caps every week.' }),
        compM('roller-motor', 'Main brush motor', 'actuator', 'cleaning', 'Drives the main roller through a belt.', MAT.motor, { specs: [practice('Motor power', '8 W')] }),
        compM('suction-fan', 'Suction fan (impeller and motor)', 'actuator', 'cleaning', 'High-speed fan that draws air and dirt through the brush housing into the bin.', { material: 'Plastic volute and impeller, brushless motor.', evidence: 'Generic' }, { partRef: 'bldc-motor', specs: [practice('Suction power', '30 W')] }),
        compM('dust-bin', 'Dust bin', 'structure', 'cleaning', 'Collects the dirt; slides out of the rear to empty.', { material: 'Moulded plastic with a clear window and rubber inlet seal.', evidence: 'Generic' }, { specs: [practice('Volume', '0.4 L')] }),
        compM('bin-filter', 'Bin filter', 'structure', 'dust-bin', 'Pleated filter that stops dust reaching the fan.', { material: 'Pleated filter media in a plastic frame.', evidence: 'Generic' }, { maintenance: 'Tap clean every few runs; replace when clogged.' }),
        compM('mop-module', 'Mop module', 'end-effector', 'cleaning', 'Optional: water reservoir and microfibre pad that wipe the floor after vacuuming.', { material: 'Plastic reservoir and carrier with a microfibre pad.', evidence: 'Generic' }),
        assembly('sensing', 'Sensors', 'robot', 'Navigation, cliff, wall and obstacle sensors.'),
        compM('lidar', 'Lidar turret', 'sensor', 'sensing', 'Spinning laser range finder that maps the rooms for systematic cleaning paths.', { material: 'Plastic turret with an optical window.', evidence: 'Generic' }, { partRef: 'lidar' }),
        compM('front-camera', 'Front navigation camera', 'sensor', 'sensing', 'Camera used for visual mapping and obstacle recognition instead of a lidar.', { material: 'Plastic body, glass lens.', evidence: 'Generic' }, { partRef: '2d-camera' }),
        compM('cliff-sensors', 'Cliff sensors (6)', 'sensor', 'sensing', 'Downward infrared sensors that detect stairs and drops so the robot stops before the edge.', { material: 'IR emitter and receiver behind a dark window.', evidence: 'Generic' }, { partRef: 'photoelectric-sensor', maintenance: 'Wipe the windows with a dry cloth.' }),
        compM('wall-sensor', 'Wall-following IR sensor', 'sensor', 'sensing', 'Measures the distance to the wall so the robot can clean along it.', { material: 'IR emitter and receiver behind a dark window.', evidence: 'Generic' }, { partRef: 'photoelectric-sensor' }),
        compM('ultrasonic', 'Front ultrasonic sensors', 'sensor', 'sensing', 'Optional: detect glass, dark furniture and carpet ahead.', { material: 'Piezo transducers in steel cans.', evidence: 'Generic' }, { partRef: 'ultrasonic-sensor' }),
        assembly('electronics', 'Power and electronics', 'robot', 'Battery, controller, user interface and charging.'),
        compM('battery', 'Battery pack', 'power', 'electronics', 'Rechargeable pack that runs the motors, fan and electronics.', { material: 'Lithium-ion cells with a protection circuit board.', evidence: 'Generic' }, { partRef: 'battery-and-bms', specs: [practice('Capacity', '14.4 V, 5 Ah')] }),
        compM('controller', 'Main controller board', 'controller', 'electronics', 'Runs mapping, path planning and the motor control; reads every sensor.', MAT.electronics, { partRef: 'mobile-robot-controller' }),
        compM('user-interface', 'Buttons and status lights', 'controller', 'electronics', 'Start and home buttons, a status light ring and the Wi-Fi light (user interface).', { material: 'Plastic buttons over a switch board with LEDs.', evidence: 'Generic' }),
        compM('charging-contacts', 'Charging contacts', 'power', 'electronics', 'Meet the dock contacts when the robot docks.', { material: 'Copper alloy contact plates.', evidence: 'Generic' }, { partRef: 'charging-dock' }),
        compM('harness', 'Wiring and suction duct', 'cabling', 'electronics', 'Cables from the battery and board to the motors, and the duct from the brush housing to the fan.', MAT.cable),
        comp('dock', 'Docking station', 'power', 'robot', 'Charges the robot and sends an infrared homing signal.', { material: 'Plastic housing, copper spring contacts, mains adapter.', fixture: true, partRef: 'charging-dock' }),
    ];
}

function vacuumComponentsFor(cfg: RobotConfig): ComponentDef[] {
    const o = vacOpts(cfg);
    return vacuumComponents().filter((c) => !(c.id === 'lidar' && o.nav !== 'lidar') && !(c.id === 'front-camera' && o.nav !== 'camera') && !(c.id === 'mop-module' && !o.mop) && !(c.id === 'ultrasonic' && !o.ultrasonic));
}

const VAC_STEPS: StepInput[] = [
    { component: 'chassis', on: null, point: 'Work mat, upside down', orient: ['Brush opening facing up while upside down', 'Right way up'], connect: conn([['mechanical', 'Place the chassis upside down on a soft mat']]), explain: 'Most parts fit from underneath, so the chassis is worked on upside down.', hint: 'Start with the chassis.' },
    { component: 'drive-left', with: ['encoder-left'], on: 'chassis', point: 'Left wheel well', orient: ['Motor forward, spring above the swing arm', 'Motor to the rear'], connect: conn([['mechanical', 'Clip the module into the well and fit the pivot pin'], ['electrical', 'Connect the motor cable'], ['feedback', 'Connect the encoder cable']]), explain: 'The swing arm and spring keep the wheel on the floor over carpet edges.', hint: 'Left side, middle.' },
    { component: 'drive-right', with: ['encoder-right'], on: 'chassis', point: 'Right wheel well', orient: ['Motor forward, spring above the swing arm', 'Motor to the rear'], connect: conn([['mechanical', 'Clip the module into the well and fit the pivot pin'], ['electrical', 'Connect the motor cable'], ['feedback', 'Connect the encoder cable']]), explain: 'Differential drive: two independently driven wheels steer by speed difference.', hint: 'Right side, middle.' },
    { component: 'wheel-left', on: 'drive-left', point: 'Left gearbox output shaft', orient: ['Tread outward, hub inward', 'Reversed'], connect: conn([['mechanical', 'Push the wheel on and fit the retaining screw']]), explain: 'Both wheels must be the same size or the robot will curve.', hint: 'On the left module.' },
    { component: 'wheel-right', on: 'drive-right', point: 'Right gearbox output shaft', orient: ['Tread outward, hub inward', 'Reversed'], connect: conn([['mechanical', 'Push the wheel on and fit the retaining screw']]), explain: 'Matched wheels keep the odometry straight.', hint: 'On the right module.' },
    { component: 'castor', on: 'chassis', point: 'Front centre socket', orient: ['Swivel axis vertical', 'Tilted'], connect: conn([['mechanical', 'Press the castor into its socket']]), explain: 'The castor carries the front so the robot sits level.', hint: 'Front centre.' },
    { component: 'cliff-sensors', on: 'chassis', point: 'Six pockets round the underside edge', orient: ['Windows facing the floor', 'Windows facing up'], connect: conn([['electrical', 'Connect each sensor to the sensor harness']]), explain: 'Cliff sensors must look straight down, near the edge, to see a drop before the wheel reaches it.', hint: 'Round the edge of the base.' },
    { component: 'charging-contacts', on: 'chassis', point: 'Front underside, either side of the castor', orient: ['Contacts flush with the base', 'Recessed'], connect: conn([['electrical', 'Connect the contacts to the charge input']]), explain: 'They touch the dock contacts when the robot drives on to the dock ramp.', hint: 'Under the front.' },
    { component: 'roller-motor', on: 'chassis', point: 'Brush housing, left end', orient: ['Belt pulley towards the brush end', 'Pulley inward'], connect: conn([['mechanical', 'Fit the motor and the drive belt'], ['electrical', 'Connect the motor cable']]), explain: 'The belt drives the roller from one end so the roller can be lifted out for cleaning.', hint: 'Above the brush housing.' },
    { component: 'roller-brush', on: 'roller-motor', point: 'Brush housing', orient: ['Square end into the drive socket', 'Reversed'], connect: conn([['mechanical', 'Seat the roller in the drive socket and close the brush guard']]), explain: 'The square end engages the belt drive; the round end turns in a bearing cap.', hint: 'In the brush housing.' },
    { component: 'side-brush-motor', on: 'chassis', point: 'Front right corner', orient: ['Shaft down through the base', 'Shaft up'], connect: conn([['mechanical', 'Screw the motor to the base'], ['electrical', 'Connect the motor cable']]), explain: 'The side brush sits at the front corner to reach along walls.', hint: 'Front right.' },
    { component: 'side-brush', on: 'side-brush-motor', point: 'Side brush motor shaft', orient: ['Bristles sweeping inward', 'Bristles pointing up'], connect: conn([['mechanical', 'Press the brush on and fit the screw']]), explain: 'The arms sweep dirt from the edge towards the main brush.', hint: 'Under the front right corner.' },
    { component: 'suction-fan', on: 'chassis', point: 'Fan bay behind the brush housing', orient: ['Inlet facing the bin outlet', 'Inlet reversed'], connect: conn([['mechanical', 'Seat the fan in its foam mount'], ['electrical', 'Connect the fan motor']]), explain: 'The fan pulls air through the brush housing, bin and filter; the seals must be complete.', hint: 'Rear left of centre.' },
    { component: 'battery', on: 'chassis', point: 'Battery bay, centre', orient: ['Connector towards the board', 'Connector to the front'], connect: conn([['mechanical', 'Fit the pack and close the battery cover'], ['electrical', 'Connect the battery connector']]), explain: 'The heaviest part sits low between the wheels for stability.', hint: 'Centre of the base.' },
    { component: 'controller', on: 'chassis', point: 'Board stand-offs above the battery', orient: ['Components up', 'Components down'], connect: conn([['electrical', 'Connect power from the battery'], ['data', 'Connect the sensor and motor harnesses']]), explain: 'Every sensor and motor connects to the main board.', hint: 'Above the battery.' },
    { component: 'harness', on: 'controller', point: 'Along the chassis ribs', orient: ['Clipped clear of the wheels and fan', 'Loose'], connect: conn([['electrical', 'Clip the cables into the cable guides'], ['mechanical', 'Fit the suction duct between brush housing and fan']]), explain: 'Loose cables can be caught by the wheel modules or sucked against the fan inlet.', hint: 'Inside the chassis.' },
    { component: 'bump-switches', on: 'chassis', point: 'Front left and front right switch posts', orient: ['Levers facing the bumper', 'Levers inward'], connect: conn([['electrical', 'Connect both switches to the board']]), explain: 'Two switches tell the robot whether it hit something on the left or the right.', hint: 'Behind the bumper.' },
    { component: 'bumper', on: 'chassis', point: 'Front half of the body', orient: ['Rubber strip outward', 'Reversed'], connect: conn([['mechanical', 'Hook the bumper on its springs and check it moves freely']]), explain: 'The bumper must spring back after a contact or the switches stay closed.', hint: 'Front half.' },
    { component: 'wall-sensor', on: 'bumper', point: 'Right side of the bumper', orient: ['Window facing the wall', 'Facing forward'], connect: conn([['electrical', 'Connect the sensor to the board']]), explain: 'The robot follows walls on its right side, where the side brush is.', hint: 'Right side.' },
    { component: 'ultrasonic', on: 'bumper', point: 'Front of the bumper', orient: ['Transducers facing forward', 'Facing down'], connect: conn([['electrical', 'Connect the transducers to the board']]), explain: 'Ultrasound sees glass and dark surfaces that infrared can miss.', hint: 'Front of the bumper.' },
    { component: 'front-camera', on: 'chassis', point: 'Behind the bumper window', orient: ['Looking forward', 'Looking down'], connect: conn([['data', 'Connect the camera to the board']]), explain: 'The camera recognises features and obstacles for visual mapping.', hint: 'Front centre.' },
    { component: 'top-cover', on: 'chassis', point: 'Over the chassis', orient: ['Buttons at the front', 'Buttons at the rear'], connect: conn([['mechanical', 'Clip and screw the cover']]), explain: 'The cover protects the electronics and carries the controls.', hint: 'On top.' },
    { component: 'user-interface', on: 'top-cover', point: 'Front of the cover', orient: ['Buttons on top', 'Buttons inside'], connect: conn([['electrical', 'Connect the button board to the main board']]), explain: 'Start and home buttons with status lights.', hint: 'Front of the cover.' },
    { component: 'lidar', on: 'top-cover', point: 'Turret opening', orient: ['Window level, all round', 'Tilted'], connect: conn([['electrical', 'Connect the turret motor and data cable'], ['mechanical', 'Screw the turret base']]), explain: 'The turret stands above the cover so the laser sees all round the room.', hint: 'Raised turret.' },
    { component: 'dust-bin', on: 'chassis', point: 'Rear bin slot', orient: ['Handle outward, inlet towards the brush', 'Reversed'], connect: conn([['mechanical', 'Slide the bin in until it latches']]), explain: 'The inlet seal must meet the brush housing outlet or suction is lost.', hint: 'At the rear.' },
    { component: 'bin-filter', on: 'dust-bin', point: 'Bin outlet', orient: ['Pleats towards the dirt side', 'Reversed'], connect: conn([['mechanical', 'Press the filter into the bin outlet frame']]), explain: 'The filter stops dust reaching the fan and the room air.', hint: 'In the bin.' },
    { component: 'mop-module', on: 'chassis', point: 'Under the rear of the base', orient: ['Pad facing the floor', 'Pad up'], connect: conn([['mechanical', 'Slide the carrier on until it clicks']]), explain: 'The mop wipes the floor after the brushes and suction have removed loose dirt.', hint: 'Under the rear.' },
];

export function makeRobotVacuum(): RobotModelSource {
    const full = vacuumComponents();
    const joints: JointDef[] = [
        { id: 'drive', name: 'Travel', type: 'prismatic', channel: 'vx', min: -1000, max: 1000, home: 0, componentIds: ['drive-left', 'drive-right'], description: 'Drives the robot forward or back (Practice simulation path).' },
        { id: 'turn', name: 'Heading', type: 'revolute', channel: 'vyaw', min: -180, max: 180, home: 0, componentIds: ['drive-left', 'drive-right'], description: 'Turns the robot on the spot (differential steering).' },
        { id: 'brush', name: 'Brushes', type: 'continuous', channel: 'brush', min: -720, max: 720, home: 0, componentIds: ['side-brush-motor', 'roller-motor', 'suction-fan'], description: 'Turns the side brush, main roller and fan impeller together.' },
        { id: 'bin', name: 'Dust bin', type: 'prismatic', channel: 'bin', min: 0, max: 120, home: 0, componentIds: ['dust-bin'], description: 'Slides the dust bin out of the rear to empty it.' },
    ];
    return {
        id: 'robot-vacuum-cleaner',
        familyId: 'fam-service-domestic',
        robotType: 'Floor-cleaning robot',
        detail: 'overview',
        name: 'Floor-Cleaning Robot (Robot Vacuum)',
        genericLabel: 'Generic floor-cleaning robot: round differential-drive robot vacuum with lidar turret and docking station',
        description: 'A low, round domestic robot that maps its rooms, vacuums along planned paths with a side brush, main brush and suction fan, avoids stairs and obstacles with cliff and bump sensors, and returns to its dock to charge.',
        applications: ['Domestic floor cleaning', 'Small office and hotel room floor cleaning', 'Teaching mobile-robot sensing and navigation'],
        characteristics: ['Differential drive with front castor', 'Lidar or camera mapping', 'Cliff, bump and wall sensors', 'Side brush, roller brush and suction fan', 'Practice simulation runtime 120 min'],
        provenance: 'Simplified educational model',
        provenanceNote: OVERVIEW_NOTE('domestic floor-cleaning robot'),
        industryIds: [],
        applicationIds: [],
        classificationId: 'cleaning-robots',
        components: full,
        componentsFor: vacuumComponentsFor,
        joints,
        sequences: [
            {
                id: 'clean-room',
                name: 'Clean a room in lanes',
                description: 'Leaves the dock, cleans in parallel lanes with the brushes running and turns at each wall (Practice simulation path).',
                poses: [
                    { label: 'On the dock', joints: { drive: 0, turn: 0, brush: 0, bin: 0 }, tool: 0 },
                    { label: 'Reverse off the dock', joints: { drive: -300, turn: 0, brush: 0, bin: 0 }, tool: 1 },
                    { label: 'Turn into the room', joints: { drive: -300, turn: 180, brush: 180, bin: 0 }, tool: 1 },
                    { label: 'Clean a lane', joints: { drive: -300, turn: 180, brush: 720, bin: 0 }, tool: 1 },
                    { label: 'Turn at the wall', joints: { drive: -300, turn: 90, brush: 360, bin: 0 }, tool: 1 },
                    { label: 'Next lane', joints: { drive: 400, turn: 90, brush: -360, bin: 0 }, tool: 1 },
                    { label: 'Return to the dock', joints: { drive: 0, turn: 0, brush: 0, bin: 0 }, tool: 0 },
                ],
            },
            {
                id: 'empty-bin',
                name: 'Empty the dust bin',
                description: 'The bin slides out of the rear, is emptied and refitted.',
                poses: [
                    { label: 'Bin fitted', joints: { drive: 0, turn: 0, brush: 0, bin: 0 }, tool: 0 },
                    { label: 'Bin out', joints: { drive: 0, turn: 0, brush: 0, bin: 120 }, tool: 0 },
                    { label: 'Bin refitted', joints: { drive: 0, turn: 0, brush: 0, bin: 0 }, tool: 0 },
                ],
            },
            {
                id: 'spot-clean',
                name: 'Spot clean',
                description: 'Turns on the spot with full suction to clean one patch.',
                poses: [
                    { label: 'Start', joints: { drive: 300, turn: 0, brush: 0, bin: 0 }, tool: 1 },
                    { label: 'Spiral', joints: { drive: 300, turn: 180, brush: 720, bin: 0 }, tool: 1 },
                    { label: 'Spiral back', joints: { drive: 300, turn: -180, brush: -720, bin: 0 }, tool: 1 },
                    { label: 'Done', joints: { drive: 300, turn: 0, brush: 0, bin: 0 }, tool: 0 },
                ],
            },
        ],
        toolAction: { on: 'Suction on', off: 'Suction off' },
        sim: { payloadKg: 1, reachMm: 0, speedNote: 'Practice simulation: 0.3 m/s cleaning speed.', massKg: 3.5, moveSeconds: 1.2 },
        learn: {
            definition: verified('A floor-cleaning robot is a consumer service robot: a robot for personal or domestic use. Floor cleaning is one of the consumer service robot subclasses, with lawn mowing and toys or education.', SRC.classes),
            purpose: inferred('Keeps floors clean without a person pushing a vacuum cleaner; it runs on a schedule and returns to charge by itself.', SRC.classes),
            workingPrinciple: inferred('The robot maps its rooms with a lidar or camera, plans parallel cleaning lanes and drives them with two wheels at different speeds. The side brush sweeps edges towards the main brush, which lifts dirt into an air stream drawn by the suction fan through the bin and filter. Cliff sensors stop it at stairs, the bumper detects contacts, and the dock\'s infrared beacon guides it home to charge.', SRC.classes),
            architecture: inferred('Mobile base with drive motors and encoders, a battery and docking station, cameras or lidar with IR and ultrasonic sensing, cliff and bump sensors, a controller, the vacuum task module and a user interface.', SRC.classes),
            dof: generic('3 degrees of freedom in the floor plane (x, y, heading), plus the brush and fan rotation and the removable bin.'),
            materials: generic('Injection-moulded plastic housing and chassis, rubber tyres and brush flaps, nylon bristles, lithium-ion cells.'),
            actuation: inferred('Two small electric drive motors with gearboxes, separate motors for the side brush and the main brush, and a high-speed suction fan motor.', SRC.classes, SRC.actuation),
            sensors: inferred('Lidar or camera for mapping, cliff sensors, bump switches, a wall-following IR sensor, optional ultrasonic sensors, wheel encoders and a gyro.', SRC.classes, SRC.sensing),
            controller: generic('A single main board runs mapping, path planning and motor control, with Wi-Fi for an app.'),
            advantages: ['Cleans automatically on a schedule', 'Low and small: reaches under furniture', 'Safe around people: low speed, low force'],
            limitations: ['Cannot climb stairs or high thresholds', 'Small bin needs frequent emptying', 'Cables, socks and pet mess on the floor cause problems'],
            maintenance: ['Empty the bin and clean the filter', 'Remove hair from the main brush, side brush and wheels', 'Wipe the cliff sensor windows and charging contacts', 'Replace brushes and filter when worn'],
            commonFaults: ['Main brush jammed with hair', 'Dirty cliff sensors causing false stops', 'Blocked filter or poor bin seal reducing suction', 'Battery capacity loss'],
            industrialUsage: verified('Consumer service robotics: floor cleaning is a named subclass; professional cleaning is a professional service robot subclass.', SRC.classes),
        },
        assembly: steps(full, VAC_STEPS),
        repairs: [
            {
                ...motorOverheat({ id: 'r-brush', joint: 'Main brush', faulty: 'roller-brush', removeOrder: ['dust-bin'], testJointId: 'brush' }),
                title: 'Main brush: robot stops with a brush error',
                difficulty: 'Guided',
                symptoms: ['The robot stops after a few minutes and reports a main brush error.', 'The main brush motor is warm and the brush turns only in jerks.', 'A grinding sound comes from the brush housing.'],
                inspections: [
                    { id: 'i1', label: 'Turn the main brush by hand (robot off)', finding: 'Very stiff; hair wound tightly round the roller and into the end caps.', relevant: true },
                    { id: 'i2', label: 'Check the brush end caps and bearings', finding: 'Hair packed into the end cap bearing.', relevant: true },
                    { id: 'i3', label: 'Check the battery voltage', finding: 'Normal.', relevant: false },
                    { id: 'i4', label: 'Check the suction fan', finding: 'Fan spins freely.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Main brush jammed by wound hair (motor overloaded)', correct: true, feedback: 'Correct: the brush is stiff to turn, so the motor draws too much current and the controller stops it.' },
                    { id: 'c2', text: 'Low battery', correct: false, feedback: 'The battery voltage is normal.' },
                    { id: 'c3', text: 'Blocked suction fan', correct: false, feedback: 'The fan spins freely; the fault is at the brush.' },
                ],
                replacements: [
                    { id: 'r1', label: 'Clean the roller, or fit a roller and end caps of the same type', compatible: true, reason: 'Same length, drive end and bristle layout; it turns freely in the housing.' },
                    { id: 'r2', label: 'Roller from a different model with a different drive end', compatible: false, reason: 'It would not engage the belt drive socket.' },
                    { id: 'r3', label: 'Refit the roller with hair left in the end caps', compatible: false, reason: 'The brush would jam and overload the motor again.' },
                ],
                reconnect: ['Remove all hair from the roller and end caps', 'Seat the roller in the drive socket', 'Close the brush guard', 'Refit the dust bin'],
                testDescription: 'Run the brushes for a few minutes: the roller must turn smoothly with no brush error and normal motor temperature.',
                safetyNote: 'Switch the robot off and take it off the dock before turning it over; keep fingers clear of the brushes and use scissors carefully on the roller.',
            },
            {
                ...sensorContamination({ id: 'r-cliff', joint: 'Cliff sensors', faulty: 'cliff-sensors', sensor: 'cliff sensor', testJointId: 'drive' }),
                title: 'Cliff sensors: robot stops or backs away on a flat floor',
                symptoms: ['The robot reports a cliff error in the middle of a room.', 'It refuses to drive onto a dark rug.', 'It backs away from places with no step.'],
                inspections: [
                    { id: 'i1', label: 'Read the cliff sensor values in the service menu', finding: 'Two front sensors read as if there were no floor.', relevant: true },
                    { id: 'i2', label: 'Inspect the cliff sensor windows', finding: 'Dust and a sticky film on the front windows.', relevant: true },
                    { id: 'i3', label: 'Check the drive wheels', finding: 'Wheels turn freely.', relevant: false },
                    { id: 'i4', label: 'Check the battery state of charge', finding: 'Battery normal.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Dirty cliff sensor windows', correct: true, feedback: 'Correct: dirt weakens the reflected infrared, so the sensor sees a drop that is not there.' },
                    { id: 'c2', text: 'Low battery', correct: false, feedback: 'The battery is normal.' },
                    { id: 'c3', text: 'Drive wheel fault', correct: false, feedback: 'The wheels turn freely; the stops come from the sensors.' },
                ],
                replacements: [
                    { id: 'r1', label: 'Clean the windows, or fit a cliff sensor of the same type', compatible: true, reason: 'Same emitter, receiver and window geometry, so the drop threshold stays valid.' },
                    { id: 'r2', label: 'Tape over the sensor to stop the errors', compatible: false, reason: 'The robot would then drive off stairs.' },
                    { id: 'r3', label: 'Sensor of a different type or angle', compatible: false, reason: 'The distance threshold would not match and drops could be missed.' },
                ],
                reconnect: ['Wipe each window with a dry cloth', 'Reconnect any replaced sensor', 'Check the sensor readings in the service menu'],
                testDescription: 'Drive the robot across the floor and towards a test step on a table edge with a catch board: it must stop before every edge and run normally on the flat floor.',
                safetyNote: 'Switch the robot off before cleaning; test the stair detection only on a low test edge with a catch board, never at a real staircase.',
            },
            { ...batteryFault({ id: 'r-battery', joint: 'Battery', faulty: 'battery' }), symptoms: ['The robot returns to the dock long before the rooms are finished.', 'The app reports a battery fault or low capacity.', 'Charge level drops quickly when the fan runs at full power.'], safetyNote: 'Switch the robot off and take it off the dock; do not puncture, crush or short the pack, and recycle the old pack correctly.' },
            {
                ...vacuumLeak({ id: 'r-suction', joint: 'Suction', faulty: 'dust-bin' }),
                title: 'Suction: robot leaves dirt behind',
                symptoms: ['Fine dirt stays on the floor after cleaning.', 'The fan sounds higher than usual.', 'Dust collects round the bin slot.'],
                inspections: [
                    { id: 'i1', label: 'Check the airflow at the brush housing', finding: 'Weak suction at the brush opening.', relevant: true },
                    { id: 'i2', label: 'Inspect the bin inlet seal and the bin latch', finding: 'Inlet seal torn; the bin does not latch fully.', relevant: true },
                    { id: 'i3', label: 'Check the filter', finding: 'Filter recently cleaned.', relevant: false },
                    { id: 'i4', label: 'Check the main brush', finding: 'Brush turns freely.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Air leak at the dust bin inlet seal', correct: true, feedback: 'Correct: air leaks in at the bin instead of being drawn through the brush housing.' },
                    { id: 'c2', text: 'Blocked filter', correct: false, feedback: 'The filter is clean.' },
                    { id: 'c3', text: 'Jammed main brush', correct: false, feedback: 'The brush turns freely.' },
                ],
                replacements: [
                    { id: 'r1', label: 'Dust bin (or inlet seal) of the same type', compatible: true, reason: 'Seals against the brush housing outlet and latches correctly.' },
                    { id: 'r2', label: 'Bin from a different model', compatible: false, reason: 'It would not fit the slot or seal against the duct.' },
                    { id: 'r3', label: 'Refit the bin without the seal', compatible: false, reason: 'The leak would remain and suction would stay low.' },
                ],
                reconnect: ['Fit the new seal or bin', 'Refit the filter', 'Slide the bin in until it latches'],
                testDescription: 'Run a cleaning cycle on a test area with fine dirt: the floor must be clean and the fan sound normal.',
                safetyNote: 'Switch the robot off before removing the bin; empty the bin over a bin bag and avoid breathing the dust.',
            },
            { ...wheelWear({ id: 'r-wheel', joint: 'Left drive wheel', faulty: 'wheel-left', testJointId: 'drive' }), safetyNote: 'Switch the robot off and take it off the dock before turning it over to work on a wheel.' },
        ],
        customGroups: [
            {
                id: 'nav',
                label: 'Navigation sensor',
                kind: 'sensors',
                options: [
                    { id: 'lidar', label: 'Lidar turret', description: 'Maps rooms in the dark; adds height on top.' },
                    { id: 'camera', label: 'Front camera', description: 'Lower profile; visual mapping needs some light.' },
                ],
            },
            {
                id: 'module',
                label: 'Cleaning module',
                kind: 'module',
                options: [
                    { id: 'vacuum', label: 'Vacuum only', description: 'Brushes and suction.' },
                    { id: 'vacuum-mop', label: 'Vacuum and mop', description: 'Adds a water reservoir and mop pad at the rear.', loadKg: 0.3 },
                ],
            },
            {
                id: 'extras',
                label: 'Extra sensors',
                kind: 'sensors',
                multi: true,
                options: [{ id: 'ultrasonic', label: 'Front ultrasonic sensors', description: 'Detect glass, dark furniture and carpet ahead.' }],
            },
            {
                id: 'battery',
                label: 'Battery',
                kind: 'power',
                options: [
                    { id: 'standard', label: 'Standard pack', description: 'Practice simulation runtime 120 min.' },
                    { id: 'extended', label: 'Extended pack', description: 'Practice simulation runtime 180 min.', loadKg: 0.2 },
                ],
            },
        ],
        defaultConfig: { nav: 'lidar', module: 'vacuum', extras: [], battery: 'standard' },
        build: buildRobotVacuum,
        extraChannels: (ch) => diffWheels(ch, VAC.r, VAC.track),
        frontAzimuthDeg: 45,
    };
}
