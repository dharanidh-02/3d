/**
 * Parts Explorer 3D models: end effectors (grippers and process tools). Each tool is drawn with
 * the robot flange side up and the working end down.
 */

import type { SceneModel } from '../../../product-teardowns/module/scene';
import { Builder, boltCircle, box, circ, cyl, ext, gearOutline, lathe, rod, roundConnector, rr, sphere, threadProfile, torus, tube } from './kit';

/** ISO robot flange adapter at the top of a tool. */
function flangeAdapter(b: Builder, y: number, r = 0.32) {
    b.add('flange-adapter', 'Robot flange adapter', 'Bolts the tool to the robot’s ISO flange; a dowel pin fixes its orientation.', lathe([[0, 0], [r, 0], [r, 0.1], [r * 0.8, 0.14], [0, 0.14]], 64), 'alu-dark', { at: [0, y, 0], ex: [0, 0.6, 0] });
    boltCircle(b, 'flange-screw', 4, r * 0.75, y + 0.15, 0.025, { start: Math.PI / 4, ex: [0, 0.6, 0] });
}

export function parallelGripper(): SceneModel {
    const b = new Builder('Two-finger parallel gripper');
    flangeAdapter(b, 0.5);
    b.add('pg-body', 'Gripper body', 'Houses the drive and the guides for the jaws.', ext(rr(1.0, 0.55, 0.06), 0.6, [], 0.02), 'alu', { at: [0, 0.2, 0], labelled: true });
    b.add('pg-guide', 'Jaw guide', 'Precision guide that keeps the jaws parallel.', box(1.05, 0.1, 0.25), 'steel', { at: [0, -0.15, 0] });
    for (const s of [-1, 1]) {
        b.add(`pg-jaw-${s < 0 ? 'l' : 'r'}`, `Base jaw (${s < 0 ? 'left' : 'right'})`, 'Moves in and out together with the other jaw.', box(0.2, 0.14, 0.3), 'black-oxide', { at: [s * 0.3, -0.27, 0], behaviour: 'translating', ex: [s * 0.4, 0, 0] });
        b.add(`pg-finger-${s < 0 ? 'l' : 'r'}`, `Finger (${s < 0 ? 'left' : 'right'})`, 'Custom finger shaped to the part; bolted to the base jaw.', ext([[-0.06, 0], [0.06, 0], [0.06, 0.55], [0.03, 0.62], [-0.06, 0.62]].map(([x, z]) => [x * s, z] as [number, number]), 0.22, [], 0.01), 'alu', { at: [s * 0.3, -0.34, 0], rot: [-90, 0, 0], behaviour: 'translating', ex: [s * 0.4, -0.3, 0] });
    }
    b.add('pg-piston', 'Drive (piston or motor) with wedge hook', 'Turns the axial drive movement into the jaw stroke.', box(0.3, 0.3, 0.3), 'steel-dark', { at: [0, 0.2, 0], ex: [0, 0, 0.8] });
    for (const y of [0.35, 0.1]) b.add(`pg-port-${y}`, 'Air port', 'Open and close air connections (or an M8 connector on electric grippers).', cyl(0.035, 0.08, 16), 'brass', { at: [0.52, y, 0], rot: [0, 0, 90] });
    b.add('pg-sensor', 'Jaw position sensor', 'Signals open, closed or part gripped.', box(0.05, 0.2, 0.05), 'black-plastic', { at: [-0.52, 0.2, 0.15], behaviour: 'sensor' });
    b.add('pg-part', 'Gripped part (for reference)', 'Held between the fingers.', cyl(0.12, 0.3, 32), 'grey-plastic', { at: [0, -0.8, 0], ex: [0, -0.6, 0] });
    return b.model('Platform-created model of a two-finger parallel gripper: flange adapter, body, guide, base jaws, fingers, drive, ports and a position sensor.');
}

export function angularGripper(): SceneModel {
    const b = new Builder('Angular gripper');
    flangeAdapter(b, 0.45, 0.28);
    b.add('ag-body', 'Gripper body', 'Cylinder body: the piston moves the jaws through a lever.', ext(rr(0.55, 0.5, 0.08), 0.75, [], 0.02), 'alu', { at: [0, 0.07, 0], labelled: true });
    b.add('ag-piston', 'Piston and cam', 'Air pushes the piston; the cam opens or closes both jaws.', cyl(0.18, 0.3, 32), 'steel-dark', { at: [0, 0.15, 0], ex: [0, 0, 0.8] });
    b.add('ag-pivot', 'Jaw pivot pin', 'Both jaws swing about pins near the bottom.', cyl(0.035, 0.55, 16), 'steel', { at: [0, -0.3, 0], rot: [90, 0, 0] });
    for (const s of [-1, 1]) b.add(`ag-jaw-${s < 0 ? 'l' : 'r'}`, `Jaw (${s < 0 ? 'left' : 'right'})`, 'Swings open through an angle rather than sliding.', box(0.1, 0.7, 0.2), 'black-oxide', { at: [s * 0.14, -0.62, 0], rot: [0, 0, s * 12], behaviour: 'rotating', ex: [s * 0.4, -0.2, 0] });
    for (const y of [0.3, 0]) b.add(`ag-port-${y}`, 'Air port', 'Open and close air connections.', cyl(0.035, 0.08, 16), 'brass', { at: [0.3, y, 0], rot: [0, 0, 90] });
    return b.model('Platform-created model of a two-jaw angular gripper: flange adapter, body, piston and cam, pivot pin, swinging jaws and air ports.');
}

export function threeFingerGripper(): SceneModel {
    const b = new Builder('Three-finger centric gripper');
    flangeAdapter(b, 0.5);
    b.add('tf-body', 'Round body', 'Drives three jaws towards the centre at once, so round parts are centred.', lathe([[0, -0.2], [0.5, -0.2], [0.5, 0.45], [0, 0.45]], 72), 'alu', { labelled: true });
    for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * 360;
        const rad = (a * Math.PI) / 180;
        const g = b.group(`tf-finger-${i + 1}`, `Finger ${i + 1}`, 'Base jaw and finger moving in its own radial slot.', { at: [0.28 * Math.cos(rad), 0, -0.28 * Math.sin(rad)], rot: [0, a, 0], ex: [0.5 * Math.cos(rad), -0.2, -0.5 * Math.sin(rad)], behaviour: 'translating' });
        b.add(`tf-jaw-${i + 1}`, 'Base jaw', 'Slides in its radial guide.', box(0.3, 0.12, 0.16), 'black-oxide', { parent: g, at: [0, -0.26, 0] });
        b.add(`tf-tip-${i + 1}`, 'Finger', 'Holds the part.', box(0.1, 0.55, 0.14), 'alu', { parent: g, at: [-0.08, -0.58, 0] });
    }
    b.add('tf-wedge', 'Central wedge hook', 'One piston drives all three jaws through wedge surfaces.', cyl(0.15, 0.3, 32), 'steel-dark', { at: [0, 0.1, 0], ex: [0, 0, 0.9] });
    b.add('tf-part', 'Round part (for reference)', 'Centred between the fingers.', cyl(0.16, 0.3, 32), 'grey-plastic', { at: [0, -0.8, 0], ex: [0, -0.6, 0] });
    return b.model('Platform-created model of a three-finger centric gripper: round body, three base jaws with fingers, central wedge drive and a round part.');
}

export function adaptiveGripper(): SceneModel {
    const b = new Builder('Adaptive (underactuated) gripper');
    flangeAdapter(b, 0.55);
    b.add('ad-palm', 'Palm housing', 'Contains the motor and the linkages that drive the fingers.', ext(rr(0.9, 0.55, 0.12), 0.65, [], 0.03), 'grey-plastic', { at: [0, 0.2, 0], labelled: true });
    b.add('ad-motor', 'Drive motor', 'One motor drives all the finger joints.', cyl(0.15, 0.45, 32), 'black-oxide', { at: [0, 0.2, 0], rot: [0, 0, 90], ex: [0, 0, 0.9] });
    for (const s of [-1, 1]) {
        const g = b.group(`ad-finger-${s < 0 ? 'l' : 'r'}`, `Finger (${s < 0 ? 'left' : 'right'})`, 'Two linked phalanges: the finger wraps round the object and adapts to its shape.', { at: [s * 0.3, -0.12, 0], ex: [s * 0.5, -0.2, 0] });
        b.add(`ad-prox-${s}`, 'Proximal phalanx', 'First finger link.', box(0.12, 0.45, 0.22), 'alu-dark', { parent: g, at: [s * 0.05, -0.22, 0], rot: [0, 0, s * 12], behaviour: 'rotating' });
        b.add(`ad-dist-${s}`, 'Distal phalanx', 'Fingertip link; it keeps moving after the first link touches the object.', box(0.11, 0.38, 0.22), 'alu-dark', { parent: g, at: [s * 0.0, -0.62, 0], rot: [0, 0, -s * 18], behaviour: 'rotating' });
        b.add(`ad-pad-${s}`, 'Grip pad', 'Rubber pad for friction.', box(0.02, 0.32, 0.2), 'rubber', { parent: g, at: [-s * 0.065, -0.62, 0], rot: [0, 0, -s * 18] });
        for (const y of [-0.02, -0.44]) b.add(`ad-joint-${s}-${y}`, 'Finger joint', 'Pin joint between links.', cyl(0.05, 0.24, 20), 'steel', { parent: g, at: [s * 0.03, y, 0], rot: [90, 0, 0] });
    }
    b.add('ad-object', 'Irregular object (for reference)', 'Held by wrapping the fingers round it.', sphere(0.2), 'grey-plastic', { at: [0, -0.62, 0], ex: [0, -0.8, 0] });
    roundConnector(b, 'ad-conn', [0.46, 0.3, 0], [0, 0, -90], 0.8, { label: 'Power and communication connector' });
    return b.model('Platform-created model of an underactuated two-finger adaptive gripper: palm, single drive motor, linked phalanges with joints and pads, and an irregular object.');
}

export function gripperFingers(): SceneModel {
    const b = new Builder('Custom gripper finger set');
    for (const s of [-1, 1]) {
        const g = b.group(`gf-finger-${s < 0 ? 'l' : 'r'}`, `Finger (${s < 0 ? 'left' : 'right'})`, 'Machined finger made for one part family.', { at: [s * 0.35, 0, 0], ex: [s * 0.5, 0, 0] });
        b.add(`gf-mount-${s}`, 'Mounting block', 'Bolts to the gripper base jaw; dowels fix the position.', box(0.3, 0.2, 0.36), 'alu', { parent: g, at: [0, 0.5, 0] });
        for (const z of [-0.1, 0.1]) b.add(`gf-screw-${s}-${z}`, 'Fixing screw', 'Holds the finger on the jaw.', cyl(0.03, 0.05, 12), 'black-oxide', { parent: g, at: [0, 0.62, z] });
        b.add(`gf-blade-${s}`, 'Finger blade', 'Lightweight blade; pockets save weight.', ext([[-0.06, -0.15], [0.06, -0.15], [0.06, 0.15], [-0.06, 0.15]], 0.9, [], 0.01), 'alu', { parent: g, at: [-s * 0.06, 0.0, 0] });
        b.add(`gf-vee-${s}`, 'V-shaped insert', 'Centres round parts; replaceable when worn.', ext([[0, -0.14], [-s * 0.08, 0], [0, 0.14], [s * 0.04, 0.14], [s * 0.04, -0.14]], 0.25), 'rubber', { parent: g, at: [-s * 0.12, -0.4, 0], ex: [-s * 0.3, 0, 0] });
    }
    b.add('gf-part', 'Round part (for reference)', 'Part held in the V inserts.', cyl(0.16, 0.5, 40), 'grey-plastic', { at: [0, -0.4, 0], rot: [90, 0, 0], ex: [0, -0.8, 0] });
    return b.model('Platform-created model of a pair of custom gripper fingers: mounting blocks, screws, blades and replaceable V inserts, with a round part.');
}

export function vacuumGripper(): SceneModel {
    const b = new Builder('Vacuum gripper');
    flangeAdapter(b, 0.45);
    b.add('vg-frame', 'Frame plate', 'Carries the suction cups over the area of the part.', ext(rr(1.6, 0.9, 0.06), 0.06, [rr(0.6, 0.3, 0.04)]), 'alu', { at: [0, 0.3, 0], rot: [0, 0, 0], labelled: true });
    b.add('vg-generator', 'Vacuum generator (ejector)', 'Compressed air through a nozzle makes the vacuum, with no pump.', ext(rr(0.5, 0.2, 0.03), 0.22, [], 0.01), 'blue-plastic', { at: [0, 0.45, 0.25], rot: [0, 0, 90], ex: [0, 0.3, 0.4] });
    b.add('vg-switch', 'Vacuum switch', 'Signals when the vacuum is high enough to lift.', box(0.12, 0.12, 0.12), 'black-plastic', { at: [0.2, 0.45, 0.25], behaviour: 'sensor', ex: [0, 0.3, 0.4] });
    b.add('vg-silencer', 'Silencer', 'Quietens the exhaust air.', cyl(0.05, 0.18, 20), 'steel-dark', { at: [-0.35, 0.45, 0.25], rot: [0, 0, 90], ex: [0, 0.3, 0.4] });
    for (const [x, z] of [[-0.6, -0.3], [0.6, -0.3], [-0.6, 0.3], [0.6, 0.3]]) {
        const id = `vg-cup-${x > 0 ? 'r' : 'l'}${z > 0 ? 'f' : 'b'}`;
        const g = b.group(id, 'Suction cup with spring plunger', 'Bellows cup that seals on the part; the spring plunger evens out height differences.', { at: [x, 0, z], ex: [0, -0.3, 0] });
        b.add(`${id}-plunger`, 'Spring plunger', 'Lets the cup give a little on contact.', cyl(0.04, 0.3, 16), 'steel', { parent: g, at: [0, 0.15, 0] });
        b.add(`${id}-spring`, 'Spring', 'Pushes the cup down.', tube(0.06, 0.045, 0.14, 20), 'steel', { parent: g, at: [0, 0.1, 0] });
        b.add(`${id}-bellows`, 'Bellows cup', 'Flexible lip seals even on slightly curved surfaces.', lathe([[0.03, 0], [0.09, -0.02], [0.07, -0.06], [0.11, -0.1], [0.09, -0.14], [0.14, -0.2], [0.12, -0.2], [0.03, -0.05]], 40), 'rubber', { parent: g, at: [0, -0.02, 0] });
    }
    b.add('vg-hose', 'Vacuum hose', 'Joins the generator to the cups.', rod([0, 0.45, 0.15], [0.6, 0.35, 0.3], 0.025), 'blue-plastic');
    b.add('vg-part', 'Sheet part (for reference)', 'Flat part lifted by the cups.', box(1.7, 0.03, 1.0), 'steel', { at: [0, -0.24, 0], ex: [0, -0.8, 0] });
    return b.model('Platform-created model of a four-cup vacuum gripper: frame, ejector, vacuum switch, silencer, spring plungers with bellows cups, hose and a sheet part.');
}

export function magneticGripper(): SceneModel {
    const b = new Builder('Electro-permanent magnetic gripper');
    flangeAdapter(b, 0.45);
    b.add('mg-housing', 'Magnet housing', 'Steel housing; the field leaves only through the pole face.', ext(rr(1.0, 0.6, 0.05), 0.6, [], 0.02), 'steel-dark', { at: [0, 0.1, 0], labelled: true });
    b.add('mg-magnets', 'Permanent magnets', 'Hold the part with no power needed.', box(0.8, 0.15, 0.45), 'magnet-n', { at: [0, 0.2, 0], ex: [0, 0, 0.9] });
    b.add('mg-coil', 'Switching coil', 'A short current pulse turns the magnet field on or off at the face.', tube(0.25, 0.15, 0.25, 32), 'winding-copper', { at: [0, 0.0, 0], ex: [0, 0, 1.1] });
    for (let i = 0; i < 5; i += 1) b.add(`mg-pole-${i + 1}`, 'Pole strip', 'Alternate poles concentrate the holding force in thin parts.', box(0.14, 0.04, 0.55), i % 2 ? 'steel' : 'magnet-s', { at: [-0.4 + i * 0.2, -0.22, 0] });
    b.add('mg-led', 'Status LED', 'Shows magnet on or off.', cyl(0.03, 0.02, 12), 'led-green', { at: [0.4, 0.35, 0.3], rot: [90, 0, 0], behaviour: 'indicator' });
    roundConnector(b, 'mg-conn', [0.51, 0.15, 0], [0, 0, -90], 0.8, { label: 'Control connector' });
    b.add('mg-part', 'Steel sheet (for reference)', 'Ferrous part held by the magnet.', box(1.3, 0.04, 0.8), 'steel', { at: [0, -0.28, 0], ex: [0, -0.7, 0] });
    return b.model('Platform-created model of an electro-permanent magnetic gripper: housing, permanent magnets, switching coil, pole strips, LED and connector, holding a steel sheet.');
}

export function automaticToolChanger(): SceneModel {
    const b = new Builder('Automatic tool changer');
    const g1 = b.group('atc-master', 'Master plate (robot side)', 'Stays on the robot; locks onto any tool plate.', { at: [0, 0.25, 0], ex: [0, 0.6, 0] });
    b.add('atc-master-body', 'Master body', 'Carries the locking piston and the utility couplings.', lathe([[0, 0], [0.5, 0], [0.5, 0.3], [0.3, 0.34], [0, 0.34]], 72), 'alu', { parent: g1, labelled: true });
    b.add('atc-piston', 'Locking piston', 'Pushes the balls outward to lock the tool plate.', cyl(0.18, 0.2, 32), 'steel-dark', { parent: g1, at: [0, 0.1, 0] });
    for (let i = 0; i < 6; i += 1) b.add(`atc-ball-${i + 1}`, 'Locking ball', 'Engages the bearing race in the tool plate; fail-safe if air is lost.', sphere(0.035), 'steel', { parent: g1, at: [0.22 * Math.cos((i / 6) * Math.PI * 2), -0.02, 0.22 * Math.sin((i / 6) * Math.PI * 2)] });
    b.add('atc-pin', 'Alignment pin', 'Aligns the tool plate before locking.', cyl(0.035, 0.12, 16), 'steel', { parent: g1, at: [0.38, -0.05, 0] });
    b.add('atc-signal', 'Signal module (master)', 'Spring contacts pass sensor and power signals to the tool.', box(0.25, 0.2, 0.2), 'black-plastic', { parent: g1, at: [0.5, 0.12, 0.25] });
    const g2 = b.group('atc-tool', 'Tool plate (tool side)', 'One on every tool; the master picks it up.', { at: [0, -0.15, 0], ex: [0, -0.6, 0] });
    b.add('atc-tool-body', 'Tool plate body', 'Bolts to the tool.', lathe([[0, -0.2], [0.5, -0.2], [0.5, 0.05], [0, 0.05]], 72), 'alu-dark', { parent: g2 });
    b.add('atc-race', 'Locking ring', 'Hardened race the balls lock against.', tube(0.27, 0.2, 0.1, 48), 'steel', { parent: g2, at: [0, 0.05, 0] });
    b.add('atc-signal-tool', 'Signal module (tool)', 'Contact pads matching the master module.', box(0.25, 0.15, 0.2), 'black-plastic', { parent: g2, at: [0.5, -0.05, 0.25] });
    for (let i = 0; i < 4; i += 1) b.add(`atc-air-${i + 1}`, 'Air pass-through', 'Self-sealing air couplings for the tool.', cyl(0.04, 0.08, 16), 'brass', { parent: g2, at: [-0.35, 0.03, -0.2 + i * 0.13] });
    b.add('atc-rack', 'Tool stand (for reference)', 'Where tools are parked while not in use.', box(1.4, 0.06, 0.4), 'yellow-plastic', { at: [0, -0.55, -0.45] });
    return b.model('Platform-created model of an automatic tool changer: master plate with piston, locking balls, pin and signal module, and tool plate with locking ring, signal module and air pass-throughs.');
}

export function complianceUnit(): SceneModel {
    const b = new Builder('Compliance unit');
    b.add('cu-top', 'Robot-side plate', 'Bolts to the robot flange.', lathe([[0, 0.2], [0.45, 0.2], [0.45, 0.36], [0, 0.36]], 64), 'alu', { ex: [0, 0.5, 0] });
    b.add('cu-bottom', 'Tool-side plate', 'Carries the tool; it may tilt and shift a little.', lathe([[0, -0.36], [0.45, -0.36], [0.45, -0.2], [0, -0.2]], 64), 'alu', { ex: [0, -0.5, 0] });
    for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        b.add(`cu-spring-${i + 1}`, `Elastomer spring ${i + 1}`, 'Lets the tool yield sideways and tilt so a part can find its hole.', cyl(0.08, 0.4, 24), 'rubber', { at: [0.3 * Math.cos(a), 0, 0.3 * Math.sin(a)], ex: [0.3 * Math.cos(a), 0, 0.3 * Math.sin(a)] });
    }
    b.add('cu-lock', 'Lock piston', 'Air locks the unit rigid while the robot moves fast.', cyl(0.12, 0.3, 32), 'steel-dark', { ex: [0, 0, 0.8] });
    b.add('cu-boot', 'Protective boot (see-through)', 'Keeps dirt out of the springs.', tube(0.47, 0.45, 0.4, 64), 'housing-see-through');
    b.add('cu-sensor', 'Deflection sensor', 'Signals if the tool is pushed too far.', box(0.06, 0.15, 0.06), 'black-plastic', { at: [0.48, 0.1, 0], behaviour: 'sensor' });
    b.add('cu-peg', 'Peg (for reference)', 'Part being inserted; the unit takes up small misalignment.', cyl(0.08, 0.5, 24), 'steel', { at: [0, -0.62, 0], ex: [0, -0.9, 0] });
    return b.model('Platform-created model of a lockable compliance unit: plates, three elastomer springs, lock piston, boot, deflection sensor and a peg being inserted.');
}

export function spindleTool(): SceneModel {
    const b = new Builder('Robot spindle (milling/deburring)');
    b.add('sp-mount', 'Mounting bracket', 'Clamps the spindle to the robot flange.', ext(rr(0.7, 0.4, 0.04), 0.25, [circ(0.25, 48)]), 'alu-dark', { at: [0, 0.3, 0], ex: [0, 0, -0.5] });
    b.add('sp-body', 'Spindle housing', 'Holds the motor and precision bearings.', lathe([[0, -0.6], [0.24, -0.6], [0.24, 0.65], [0.2, 0.7], [0, 0.7]], 64), 'steel', { labelled: true });
    b.add('sp-fins', 'Cooling fins', 'Carry away the motor heat.', ext(gearOutline(24, 0.24, 0.28), 0.5, [circ(0.2, 48)]), 'alu', { at: [0, 0.3, 0] });
    b.add('sp-motor', 'High-speed motor', 'Turns the tool at high speed.', cyl(0.18, 0.6, 40), 'winding-copper', { at: [0, 0.1, 0], ex: [0.8, 0, 0] });
    b.add('sp-nose', 'Nose with collet nut', 'The collet clamps the tool shank.', lathe([[0, -0.6], [0.16, -0.6], [0.14, -0.75], [0, -0.75]], 48), 'steel', { behaviour: 'rotating', ex: [0, -0.3, 0] });
    b.add('sp-tool', 'Burr / cutter', 'Removes burrs or material; changeable.', lathe([[0, -1.15], [0.05, -1.1], [0.06, -0.95], [0.03, -0.9], [0.03, -0.75], [0, -0.75]], 32), 'steel-dark', { behaviour: 'rotating', ex: [0, -0.6, 0] });
    b.add('sp-float', 'Radial compliance ring', 'Lets the tool follow the edge with constant force.', torus(0.25, 0.03), 'rubber', { at: [0, -0.5, 0], rot: [90, 0, 0] });
    roundConnector(b, 'sp-power', [0, 0.72, 0.1], [0, 0, 0], 1.0, { label: 'Power connector' });
    b.add('sp-air', 'Sealing air port', 'Air keeps chips out of the bearings.', cyl(0.035, 0.08, 16), 'brass', { at: [0.1, 0.72, -0.1] });
    return b.model('Platform-created model of a robot spindle for deburring: mounting bracket, housing with fins, motor, collet nose, burr, compliance ring and connections.');
}

export function screwdriverTool(): SceneModel {
    const b = new Builder('Automatic screwdriving unit');
    b.add('sd-motor', 'Servo nut-runner motor', 'Controls the tightening torque and angle.', lathe([[0, 0.3], [0.18, 0.3], [0.18, 1.1], [0.14, 1.15], [0, 1.15]], 48), 'black-oxide', { ex: [0, 0.5, 0] });
    b.add('sd-transducer', 'Torque/angle transducer', 'Measures every tightening for the quality record.', cyl(0.16, 0.2, 40), 'steel', { at: [0, 0.2, 0], ex: [0, 0.3, 0] });
    b.add('sd-slide', 'Feed slide', 'Advances the bit and lets it float as the screw goes in.', box(0.12, 1.2, 0.2), 'alu', { at: [-0.3, 0.1, 0] });
    b.add('sd-carriage', 'Slide carriage', 'Carries the motor.', box(0.15, 0.5, 0.3), 'alu-dark', { at: [-0.18, 0.4, 0] });
    b.add('sd-spindle', 'Bit extension', 'Spring-loaded extension to the bit.', cyl(0.04, 0.6, 20), 'steel', { at: [0, -0.2, 0], behaviour: 'rotating', ex: [0, -0.3, 0] });
    b.add('sd-mouthpiece', 'Mouthpiece (screw jaws)', 'Holds the fed screw in line with the bit.', lathe([[0.04, -0.5], [0.1, -0.5], [0.07, -0.75], [0.03, -0.75]], 32), 'steel-dark', { at: [0, -0.1, 0], ex: [0, -0.5, 0] });
    b.add('sd-feed-tube', 'Screw feed tube', 'Blows screws from the feeder to the mouthpiece.', rod([0.08, -0.55, 0], [0.7, 0.2, 0.2], 0.03), 'glass-clear');
    b.add('sd-screw', 'Screw (for reference)', 'Being driven.', lathe(threadProfile(0.015, 0.025, 0.25, 0.03), 24), 'steel', { at: [0, -1.0, 0], ex: [0, -0.8, 0] });
    roundConnector(b, 'sd-conn', [0, 1.2, 0], [0, 0, 0], 0.9, { label: 'Motor and transducer cable' });
    return b.model('Platform-created model of an automatic screwdriving unit: servo nut-runner, torque/angle transducer, feed slide, bit extension, mouthpiece and screw feed tube.');
}

export function spotWeldGun(): SceneModel {
    const b = new Builder('Servo spot-weld gun (C-type)');
    b.add('sw-frame', 'C-frame', 'Rigid frame that takes the electrode force.', ext([[-0.2, -1.2], [0.9, -1.2], [0.9, 0.8], [-0.2, 0.8], [-0.2, 0.5], [0.6, 0.5], [0.6, -0.9], [-0.2, -0.9]], 0.25, [], 0.02), 'steel-dark', { rot: [90, 0, 0], labelled: true });
    b.add('sw-transformer', 'Weld transformer', 'Turns the supply into very high, low-voltage weld current.', box(0.5, 0.6, 0.5), 'grey-paint', { at: [0.65, 0.2, 0], ex: [0.6, 0, 0] });
    b.add('sw-servo', 'Servo actuator', 'Drives the moving electrode with programmable force.', lathe([[0, 0], [0.15, 0], [0.15, 0.7], [0, 0.7]], 40), 'black-oxide', { at: [-0.1, 0.65, 0], ex: [0, 0.5, 0] });
    b.add('sw-arm-moving', 'Moving electrode holder', 'Pushes the upper electrode onto the sheets.', cyl(0.06, 0.55, 24), 'winding-copper', { at: [-0.1, 0.25, 0], behaviour: 'translating', ex: [0, 0.3, 0] });
    b.add('sw-arm-fixed', 'Fixed electrode holder', 'Holds the lower electrode.', cyl(0.06, 0.4, 24), 'winding-copper', { at: [-0.1, -0.7, 0] });
    b.add('sw-tip-top', 'Upper electrode cap', 'Copper alloy cap; it wears and is dressed regularly.', lathe([[0, 0], [0.06, 0], [0.06, -0.05], [0.025, -0.1], [0, -0.1]], 24), 'brass', { at: [-0.1, -0.03, 0], behaviour: 'translating', ex: [0, 0.3, 0] });
    b.add('sw-tip-bottom', 'Lower electrode cap', 'Second electrode under the sheets.', lathe([[0, 0], [0.06, 0], [0.06, 0.05], [0.025, 0.1], [0, 0.1]], 24), 'brass', { at: [-0.1, -0.5, 0], ex: [0, -0.3, 0] });
    b.add('sw-sheets', 'Steel sheets (for reference)', 'Two sheets being joined by the weld spot.', box(0.6, 0.06, 0.6), 'steel', { at: [-0.25, -0.26, 0], ex: [-0.6, 0, 0] });
    for (const z of [-0.08, 0.08]) b.add(`sw-water-${z}`, 'Cooling water hose', 'Cools the electrodes and transformer.', rod([0.0, 0.5, z], [0.5, 0.55, z], 0.025), z > 0 ? 'blue-plastic' : 'red-plastic');
    b.add('sw-mount', 'Robot mounting plate', 'Bolts the gun to the robot.', box(0.5, 0.06, 0.5), 'alu-dark', { at: [0.65, 0.83, 0] });
    return b.model('Platform-created model of a C-type servo spot-weld gun: C-frame, weld transformer, servo actuator, electrode holders and caps, cooling hoses and mounting plate.');
}

export function weldingTorch(): SceneModel {
    const b = new Builder('MIG/MAG welding torch');
    b.add('wt-mount', 'Torch mount with collision sensor', 'Breaks away and stops the robot if the torch hits something.', lathe([[0, 0.5], [0.22, 0.5], [0.22, 0.8], [0, 0.8]], 48), 'black-oxide', { ex: [0, 0.4, 0] });
    b.add('wt-neck', 'Swan neck', 'Bent tube carrying wire, gas, current and coolant to the tip.', rod([0, 0.5, 0], [0.35, -0.3, 0], 0.08), 'winding-copper', { labelled: true });
    b.add('wt-neck-sleeve', 'Insulating sleeve', 'Electrically insulates the neck.', rod([0, 0.45, 0], [0.25, -0.1, 0], 0.095), 'black-plastic');
    b.add('wt-nozzle', 'Gas nozzle', 'Directs the shielding gas over the weld pool.', lathe([[0.05, 0], [0.11, 0], [0.11, -0.3], [0.08, -0.4], [0.06, -0.4], [0.06, -0.05]], 40), 'brass', { at: [0.38, -0.35, 0], rot: [0, 0, 25], ex: [0.3, -0.3, 0] });
    b.add('wt-tip', 'Contact tip', 'Passes the weld current into the wire; replaced as it wears.', lathe([[0, 0], [0.025, 0], [0.025, -0.25], [0.012, -0.3], [0, -0.3]], 24), 'winding-copper', { at: [0.39, -0.37, 0], rot: [0, 0, 25], ex: [0.5, -0.5, 0] });
    b.add('wt-wire', 'Filler wire', 'Fed continuously; it melts to form the weld.', rod([0.5, -0.65, 0], [0.56, -0.8, 0], 0.008), 'steel');
    b.add('wt-hose', 'Hose package', 'Wire liner, gas, power and coolant from the wire feeder.', rod([0, 0.8, 0], [-0.6, 1.4, 0], 0.07), 'rubber');
    b.add('wt-plate', 'Workpiece (for reference)', 'Plates being welded.', box(1.2, 0.05, 0.6), 'steel-dark', { at: [0.55, -0.85, 0], ex: [0, -0.4, 0] });
    return b.model('Platform-created model of a robot MIG/MAG welding torch: collision-sensing mount, swan neck with sleeve, gas nozzle, contact tip, filler wire and hose package.');
}

export function dispensingTool(): SceneModel {
    const b = new Builder('Bead dispensing valve');
    b.add('dv-body', 'Valve body', 'Opens and closes the flow of adhesive or sealant.', ext(rr(0.4, 0.4, 0.05), 0.7, [], 0.015), 'alu', { at: [0, 0.2, 0], labelled: true });
    b.add('dv-actuator', 'Pneumatic actuator', 'Lifts the needle to start the bead.', lathe([[0, 0.55], [0.15, 0.55], [0.15, 0.95], [0, 0.95]], 32), 'black-oxide', { ex: [0, 0.4, 0] });
    b.add('dv-needle', 'Valve needle (see body)', 'Seals on the seat; lifting it lets material flow.', cyl(0.025, 0.7, 16), 'steel', { at: [0, 0.1, 0], behaviour: 'translating', ex: [0.6, 0, 0] });
    b.add('dv-inlet', 'Material inlet', 'Pressurised material from the pump.', cyl(0.05, 0.25, 20), 'steel', { at: [0.3, 0.3, 0], rot: [0, 0, 90] });
    b.add('dv-heater', 'Heater band', 'Keeps the material at the right viscosity.', tube(0.24, 0.21, 0.12, 40), 'winding-copper', { at: [0, -0.1, 0] });
    b.add('dv-nozzle', 'Dispensing nozzle', 'Sets the bead shape and size.', lathe([[0, -0.15], [0.08, -0.15], [0.03, -0.55], [0.012, -0.6], [0, -0.6]], 32), 'brass', { ex: [0, -0.4, 0] });
    b.add('dv-bead', 'Bead (for reference)', 'Material laid on the part.', rod([-0.6, -0.68, 0], [0, -0.68, 0], 0.03), 'yellow-plastic');
    b.add('dv-part', 'Part (for reference)', 'Surface receiving the bead.', box(1.4, 0.04, 0.6), 'grey-paint', { at: [0, -0.73, 0] });
    for (const y of [0.85, 0.65]) b.add(`dv-air-${y}`, 'Actuator air port', 'Open and close air.', cyl(0.03, 0.08, 16), 'brass', { at: [0.17, y, 0], rot: [0, 0, 90] });
    return b.model('Platform-created model of a needle-type dispensing valve: body, pneumatic actuator, needle, material inlet, heater band and nozzle, laying a bead on a part.');
}

export function sprayGun(): SceneModel {
    const b = new Builder('Automatic spray gun');
    b.add('sg-body', 'Gun body', 'Mounted on the robot; controlled by air signals, not a trigger.', ext(rr(0.5, 0.4, 0.1), 0.7, [], 0.02), 'alu', { rot: [0, 0, 90], labelled: true });
    b.add('sg-piston', 'Needle piston', 'Air pulls the needle back to start the spray.', cyl(0.12, 0.25, 32), 'steel-dark', { at: [-0.4, 0, 0], rot: [0, 0, 90], ex: [-0.5, 0, 0] });
    b.add('sg-needle', 'Fluid needle', 'Opens the fluid nozzle.', cyl(0.02, 0.8, 16), 'steel', { at: [0.05, 0, 0], rot: [0, 0, 90], behaviour: 'translating', ex: [0, 0, 0.6] });
    b.add('sg-nozzle', 'Fluid nozzle', 'Meters the paint.', lathe([[0, 0], [0.07, 0], [0.04, 0.12], [0, 0.12]], 32), 'brass', { at: [0.48, 0, 0], rot: [0, 0, -90], ex: [0.3, 0, 0] });
    b.add('sg-aircap', 'Air cap', 'Atomising air breaks the paint into fine drops; the horns shape the fan.', lathe([[0.05, 0], [0.16, 0], [0.16, 0.06], [0.08, 0.1], [0.05, 0.1]], 40), 'steel', { at: [0.5, 0, 0], rot: [0, 0, -90], ex: [0.6, 0, 0] });
    for (const s of [-1, 1]) b.add(`sg-horn-${s}`, 'Air cap horn', 'Fan-shaping air outlets.', box(0.06, 0.12, 0.06), 'steel', { at: [0.6, s * 0.14, 0], parent: 'sg-aircap' });
    b.add('sg-fluid', 'Paint inlet', 'Paint from the pump or pressure pot.', cyl(0.04, 0.25, 20), 'steel', { at: [0.2, -0.32, 0] });
    for (const z of [-0.12, 0.12]) b.add(`sg-air-${z}`, 'Air inlet', 'Atomising and control air.', cyl(0.03, 0.2, 16), 'blue-plastic', { at: [-0.2, -0.32, z] });
    b.add('sg-spray', 'Spray fan (teaching aid)', 'Shows the flat spray pattern.', cyl(0.02, 0.8, 32, 0.4), 'glass-clear', { at: [1.1, 0, 0], rot: [0, 0, -90], ex: [0.6, 0, 0] });
    b.add('sg-mount', 'Mounting bar', 'Clamps the gun to the robot.', cyl(0.05, 0.6, 20), 'alu-dark', { at: [-0.1, 0.45, 0] });
    return b.model('Platform-created model of an automatic air spray gun: body, needle piston, fluid needle and nozzle, air cap with horns, paint and air inlets, mounting bar and a spray fan teaching aid.');
}


export function softGripper(): SceneModel {
    const b = new Builder('Soft pneumatic gripper');
    flangeAdapter(b, 0.5);
    b.add('sg-hub', 'Finger hub', 'Holds the soft fingers and feeds them air.', lathe([[0, 0], [0.42, 0], [0.42, 0.25], [0.3, 0.5], [0, 0.5]], 64), 'alu', { labelled: true });
    for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * 360 + 45;
        const rad = (a * Math.PI) / 180;
        const g = b.group(`sg-finger-${i + 1}`, `Soft finger ${i + 1}`, 'Moulded elastomer finger: air pressure in its chambers makes it bend inward round the object.', { at: [0.28 * Math.cos(rad), 0, -0.28 * Math.sin(rad)], rot: [0, a, 0], ex: [0.4 * Math.cos(rad), -0.2, -0.4 * Math.sin(rad)] });
        b.add(`sg-spine-${i + 1}`, 'Strain-limiting layer', 'Stiffer back layer: it does not stretch, so the finger bends instead of growing.', box(0.04, 0.7, 0.18), 'grey-plastic', { parent: g, at: [0.07, -0.38, 0], rot: [0, 0, -8] });
        for (let k = 0; k < 7; k += 1) b.add(`sg-chamber-${i + 1}-${k + 1}`, 'Air chamber', 'One of the bellows chambers that expand with air.', box(0.12, 0.07, 0.17), 'orange-paint', { parent: g, at: [0.0 - k * 0.012, -0.1 - k * 0.09, 0], rot: [0, 0, -8 - k * 2] });
        b.add(`sg-tip-${i + 1}`, 'Fingertip pad', 'Textured tip for grip on smooth objects.', box(0.1, 0.06, 0.17), 'rubber', { parent: g, at: [-0.09, -0.76, 0], rot: [0, 0, -22] });
    }
    b.add('sg-valve', 'Pressure/vacuum port', 'Positive pressure closes the fingers; vacuum opens them wider.', cyl(0.05, 0.12, 20), 'brass', { at: [0.45, 0.35, 0], rot: [0, 0, 90] });
    b.add('sg-object', 'Delicate object (for reference)', 'Soft fingers hold fragile or irregular items without marking them.', sphere(0.22), 'green-plastic', { at: [0, -0.75, 0], ex: [0, -0.8, 0] });
    return b.model('Platform-created model of a four-finger soft pneumatic gripper: flange adapter, hub, elastomer fingers with bellows chambers and strain-limiting layers, air port and a delicate object.');
}
