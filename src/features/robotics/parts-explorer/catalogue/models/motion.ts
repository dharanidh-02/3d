/**
 * Parts Explorer 3D models: manipulator and motion components.
 *
 * The servo motor and the holding brake reuse the Product Teardowns servo geometry, so the part
 * a learner opens here is the one they find inside the product. Every other model is built from
 * the kit for that component alone.
 */

import type { SceneModel, ScenePart, Vec3 } from '../../../product-teardowns/module/scene';
import { SERVO_MODEL } from '../../../product-teardowns/sector/models/servo';
import { arcSegment } from '../../../product-teardowns/sector/models/shared';
import { Builder, PART_MATERIALS, boltCircle, box, cable, circ, cyl, cycloidOutline, ellipse, ext, finBank, gearOutline, ledColumn, lathe, rod, roundConnector, rr, sphere, terminalRow, threadProfile, torus, tube, type P2 } from './kit';

const HORIZONTAL: Vec3 = [0, 0, -90];

/** A copy of some product parts (and everything under them) as a model of their own. */
export function extractFromProduct(model: SceneModel, rootIds: string[], label: string, provenance: string): SceneModel {
    const keep = new Set<string>();
    const walk = (id: string) => {
        keep.add(id);
        for (const p of model.parts) if (p.parentId === id) walk(p.id);
    };
    rootIds.forEach(walk);
    const tops = model.parts.filter((p) => rootIds.includes(p.id));
    const centre = [0, 1, 2].map((k) => tops.reduce((s, p) => s + (p.position?.[k] ?? 0), 0) / Math.max(1, tops.length)) as Vec3;
    const parts: ScenePart[] = [
        { id: 'root', parentId: null, label, nodeId: 'root', behaviour: 'structure', role: label },
        ...model.parts
            .filter((p) => keep.has(p.id))
            .map((p) => {
                const top = rootIds.includes(p.id);
                const pos = p.position ?? [0, 0, 0];
                return { ...p, parentId: top ? 'root' : p.parentId, nodeId: p.id, position: top ? ([pos[0] - centre[0], pos[1] - centre[1], pos[2] - centre[2]] as Vec3) : p.position, labelled: false };
            }),
    ];
    return { materials: { ...PART_MATERIALS, ...model.materials }, viewDistance: 3, target: [0, 0, 0], provenance, omissions: model.omissions, parts };
}

/* ---------------- Encoders and resolvers ---------------- */

export function absoluteEncoder(): SceneModel {
    const b = new Builder('Absolute encoder', HORIZONTAL);
    b.add('enc-housing', 'Encoder housing (see-through)', 'Seals the optics and electronics against dust and oil; drawn see-through to show the disc.', lathe([[0, -0.36], [0.4, -0.36], [0.42, -0.32], [0.42, 0.26], [0, 0.26]]), 'housing-see-through', { ex: [0, -0.45, 0] });
    b.add('enc-flange', 'Synchro flange', 'Centres the encoder on the machine and clamps it with servo clamps.', lathe([[0.08, 0.26], [0.46, 0.26], [0.46, 0.32], [0.36, 0.32], [0.36, 0.37], [0.08, 0.37]]), 'alu', { ex: [0, 0.3, 0] });
    b.add('enc-shaft', 'Solid shaft', 'Couples to the motor or axis through a flexible coupling.', cyl(0.06, 0.5, 32), 'shaft-steel', { at: [0, 0.5, 0], behaviour: 'rotating', ex: [0, 0.6, 0] });
    b.add('enc-bearing', 'Shaft bearings', 'Two small ball bearings carry the shaft so the disc runs true.', tube(0.14, 0.06, 0.08, 32), 'bearing-steel', { at: [0, 0.2, 0] });
    b.add('enc-disc', 'Code disc', 'Glass disc with several concentric tracks; together they give a unique code for every angle.', cyl(0.3, 0.012, 64), 'encoder-glass', { at: [0, 0.08, 0], behaviour: 'rotating', ex: [0, 0.2, 0] });
    [0.28, 0.24, 0.2, 0.16].forEach((r, i) => b.add(`enc-track-${i + 1}`, `Code track ${i + 1}`, 'One bit of the absolute code: light passes through the clear sectors only.', tube(r, r - 0.025, 0.016, 64), 'checker-black', { parent: 'enc-disc' }));
    b.add('enc-led', 'LED light source', 'Shines through the disc tracks onto the sensor array.', cyl(0.035, 0.05, 16), 'led-red', { at: [0.2, 0.17, 0], behaviour: 'sensor', ex: [0, 0.35, 0] });
    b.add('enc-readhead', 'Photodetector array', 'One photodiode per track reads the code under it.', box(0.16, 0.04, 0.12), 'black-plastic', { at: [0.2, 0.02, 0], behaviour: 'sensor' });
    [0, 1, 2].forEach((i) => b.add(`enc-gear-${i + 1}`, `Multi-turn gear stage ${i + 1}`, 'Reduction gears with magnets count whole turns, so the position survives a power cut.', ext(gearOutline(14, 0.06, 0.075), 0.03, [circ(0.012, 12)]), 'brass', { at: [-0.18 + i * 0.09, -0.08, (i % 2 ? 1 : -1) * 0.08], behaviour: 'rotating', ex: [0, -0.15, 0] }));
    b.add('enc-pcb', 'Signal processing board', 'Converts the track signals into a position word for the serial interface.', ext(circ(0.37), 0.03), 'pcb-green', { at: [0, -0.2, 0], ex: [0, -0.3, 0] });
    b.add('enc-chip', 'Interface chip', 'Sends the position over the digital interface.', box(0.12, 0.03, 0.12), 'black-plastic', { at: [0.05, -0.18, 0.05], parent: 'root' });
    roundConnector(b, 'enc-conn', [0.42, -0.15, 0], [0, 0, -90], 1, { label: 'Radial M12 connector' });
    boltCircle(b, 'enc-flange-screw', 3, 0.41, 0.33, 0.03, { start: Math.PI / 6 });
    return b.model('Platform-created model of a multi-turn absolute rotary encoder with a solid shaft: housing drawn see-through to show the code disc, light source, detector and the multi-turn gear stage.');
}

export function incrementalEncoder(): SceneModel {
    const b = new Builder('Incremental encoder (hollow shaft)', HORIZONTAL);
    b.add('inc-body', 'Housing', 'Aluminium housing round the hollow shaft.', lathe([[0.12, -0.12], [0.38, -0.12], [0.38, 0.08], [0.12, 0.08], [0.12, -0.12]]), 'alu', { ex: [0, -0.2, 0] });
    b.add('inc-cover', 'Cover (see-through)', 'Rear cover; drawn see-through to show the slotted disc.', lathe([[0.12, 0.08], [0.38, 0.08], [0.36, 0.12], [0.12, 0.12], [0.12, 0.08]]), 'housing-see-through', { ex: [0, 0.3, 0] });
    b.add('inc-shaft', 'Hollow shaft', 'Slides over the motor shaft; no coupling is needed.', tube(0.12, 0.09, 0.36, 40), 'shaft-steel', { behaviour: 'rotating' });
    b.add('inc-clamp', 'Clamping ring', 'Clamps the hollow shaft to the motor shaft.', tube(0.155, 0.12, 0.05, 40), 'steel', { at: [0, 0.18, 0], ex: [0, 0.25, 0] });
    b.add('inc-clamp-screw', 'Clamping screw', 'Tightens the ring.', cyl(0.02, 0.07, 12), 'black-oxide', { at: [0.17, 0.18, 0], rot: [0, 0, 90], parent: 'root' });
    b.add('inc-disc', 'Slotted disc', 'One ring of evenly spaced slots gives A and B pulses; one extra slot gives the index pulse.', tube(0.33, 0.13, 0.01, 72), 'encoder-glass', { at: [0, 0.05, 0], behaviour: 'rotating' });
    b.add('inc-track', 'Pulse track', 'Equal light and dark lines: each line edge is one count.', tube(0.32, 0.29, 0.012, 72), 'checker-black', { at: [0, 0.05, 0] });
    b.add('inc-sensor', 'Optical sensor (A, B, Z)', 'Two detectors a quarter-line apart give the A and B signals, and the direction.', box(0.1, 0.05, 0.08), 'black-plastic', { at: [0.3, 0.0, 0], behaviour: 'sensor' });
    b.add('inc-arm', 'Stator coupling (torque arm)', 'Spring plate that stops the housing turning while allowing small misalignment.', ext([...rr(0.8, 0.12, 0.05)], 0.015, [circ(0.03, 16, 0.32, 0)]), 'steel', { at: [0.25, -0.13, 0], ex: [0, -0.2, 0] });
    b.add('inc-gland', 'Cable gland', 'Seals the cable where it leaves the housing.', lathe([[0, 0], [0.05, 0], [0.05, 0.08], [0.035, 0.12], [0, 0.12]], 24), 'black-plastic', { at: [-0.38, -0.02, 0], rot: [0, 0, 90] });
    cable(b, 'inc-cable', [-0.5, -0.02, 0], [-1.0, -0.02, 0], 0.03);
    return b.model('Platform-created model of a hollow-shaft incremental encoder: slotted disc, A/B/Z sensor, clamping ring, torque arm and cable gland.');
}

export function resolver(): SceneModel {
    const b = new Builder('Resolver (frameless)', HORIZONTAL);
    b.add('res-stator', 'Stator lamination stack', 'Laminated ring with poles that carry the excitation and the two output windings.', ext(circ(0.5, 64), 0.2, [gearOutline(16, 0.36, 0.32)]), 'electrical-steel', { ex: [0, 0, 0] });
    b.add('res-winding-front', 'Stator windings (front)', 'Excitation and sine/cosine output coils.', torus(0.4, 0.035), 'winding-copper', { at: [0, 0.13, 0], rot: [90, 0, 0] });
    b.add('res-winding-rear', 'Stator windings (rear)', 'End turns of the coils.', torus(0.4, 0.035), 'winding-copper', { at: [0, -0.13, 0], rot: [90, 0, 0] });
    b.add('res-rotor', 'Shaped rotor lamination', 'Lobed rotor: as it turns, the gap changes and the two outputs vary with the sine and cosine of the angle.', ext(cycloidOutline(4, 0.26, 0.035), 0.2, [circ(0.08, 32)]), 'electrical-steel', { behaviour: 'rotating', ex: [0, 0.55, 0] });
    b.add('res-shaft', 'Motor shaft (for reference)', 'The rotor is pressed onto the motor shaft.', cyl(0.08, 0.7, 32), 'shaft-steel', { behaviour: 'rotating', ex: [0, 0.55, 0] });
    (['red-plastic', 'black-plastic', 'blue-plastic', 'yellow-plastic'] as const).forEach((m, i) => b.add(`res-lead-${i + 1}`, 'Winding lead', 'Excitation or output lead to the drive.', rod([0.48, -0.05 + i * 0.03, 0], [0.95, -0.05 + i * 0.03, 0.05 * i], 0.014), m));
    return b.model('Platform-created model of a frameless variable-reluctance resolver: wound stator, lobed rotor and leads. No electronics in the resolver itself.');
}

export function linearEncoder(): SceneModel {
    const b = new Builder('Linear encoder (sealed glass scale)');
    b.add('lin-housing', 'Scale housing', 'Aluminium extrusion that protects the scale; sealing lips close the slot.', ext(rr(0.16, 0.24, 0.02), 2.2), 'alu', { rot: [0, 0, 90] });
    b.add('lin-scale', 'Glass scale', 'Graduated glass strip; the read head counts the lines it passes.', box(2.0, 0.1, 0.012), 'encoder-glass', { at: [0, 0, 0.125] });
    b.add('lin-lips', 'Sealing lips', 'Rubber lips that keep chips and coolant out.', box(2.1, 0.02, 0.02), 'rubber', { at: [0, 0.07, 0.125] });
    [-1.12, 1.12].forEach((x, i) => b.add(`lin-endcap-${i + 1}`, 'End block', 'Closes the housing and carries the mounting holes.', box(0.08, 0.2, 0.26), 'alu-dark', { at: [x, 0, 0] }));
    b.add('lin-head', 'Read head', 'Slides along the scale with the machine axis and outputs the position.', ext(rr(0.32, 0.22, 0.03), 0.24, [], 0.01), 'alu-dark', { at: [0.3, 0.06, 0.22], behaviour: 'translating', ex: [0, 0.3, 0.3] });
    b.add('lin-head-blade', 'Head coupling', 'Thin blade through the sealing lips that carries the scanning unit.', box(0.04, 0.12, 0.08), 'steel', { at: [0.3, 0.06, 0.12] });
    cable(b, 'lin-cable', [0.3, 0.2, 0.22], [0.8, 0.5, 0.22], 0.03);
    return b.model('Platform-created model of a sealed linear encoder: aluminium housing, glass scale, sealing lips and read head.');
}

export function wheelEncoder(): SceneModel {
    const b = new Builder('Wheel encoder on a drive wheel', HORIZONTAL);
    b.add('we-tyre', 'Polyurethane tyre', 'Gives grip on the factory floor.', lathe([[0.42, -0.14], [0.55, -0.14], [0.58, -0.1], [0.58, 0.1], [0.55, 0.14], [0.42, 0.14], [0.42, -0.14]]), 'rubber', { behaviour: 'rotating' });
    b.add('we-hub', 'Wheel hub', 'Aluminium hub that carries the tyre.', lathe([[0.08, -0.14], [0.42, -0.14], [0.42, 0.14], [0.08, 0.14], [0.08, -0.14]]), 'alu', { behaviour: 'rotating' });
    boltCircle(b, 'we-hub-screw', 5, 0.25, 0.15, 0.025);
    b.add('we-axle', 'Axle', 'Carries the wheel from the gearbox.', cyl(0.07, 0.8, 32), 'shaft-steel', { at: [0, -0.3, 0], behaviour: 'rotating' });
    b.add('we-body', 'Encoder body', 'Small encoder on the motor or axle end; it counts wheel rotations for odometry.', lathe([[0, -0.1], [0.16, -0.1], [0.16, 0.08], [0.12, 0.1], [0, 0.1]]), 'black-plastic', { at: [0, -0.8, 0], ex: [0, -0.3, 0] });
    b.add('we-disc', 'Magnetic code wheel', 'Multi-pole magnet ring read by a Hall sensor array.', tube(0.14, 0.05, 0.02, 48), 'magnet-n', { at: [0, -0.68, 0], behaviour: 'rotating', ex: [0, -0.15, 0] });
    cable(b, 'we-cable', [0.16, -0.8, 0], [0.6, -0.95, 0], 0.025);
    return b.model('Platform-created model of a drive wheel with its rotary encoder for odometry.');
}

/* ---------------- Motors ---------------- */

export function servoMotor(): SceneModel {
    return { ...SERVO_MODEL, provenance: `${SERVO_MODEL.provenance} The same model is used in Product Teardowns.` };
}

export function holdingBrake(): SceneModel {
    const m = extractFromProduct(SERVO_MODEL, ['brake-coil', 'brake-armature', 'brake-disc'], 'Spring-applied holding brake', 'Coil body, armature plate and friction disc are the holding brake parts of the Product Teardowns servo model (platform-created); the springs, hub, end plate, screws, leads and shaft are added here to show how the brake is held together.');
    const b = new Builder('extra');
    for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        b.add(`brk-spring-${i + 1}`, `Compression spring ${i + 1}`, 'Presses the armature onto the friction disc whenever the coil is off, so the brake holds on power loss.', tube(0.022, 0.014, 0.05, 16), 'steel', { at: [0.2 * Math.cos(a), 0.02, 0.2 * Math.sin(a)], ex: [0, 0.25, 0] });
    }
    b.add('brk-hub', 'Splined hub', 'Fixed to the shaft; the friction disc slides on its splines so it can be clamped.', tube(0.075, 0.04, 0.07, 24), 'steel', { at: [0, -0.042, 0], behaviour: 'rotating', ex: [0, -0.35, 0] });
    b.add('brk-endplate', 'Friction end plate', 'The disc is clamped between the armature and this plate.', tube(0.3, 0.09, 0.02, 56), 'machined', { at: [0, -0.07, 0], ex: [0, -0.55, 0] });
    for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        b.add(`brk-screw-${i + 1}`, 'Fixing screw', 'Holds coil body and end plate together at the set air gap.', cyl(0.018, 0.16, 12), 'black-oxide', { at: [0.28 * Math.cos(a), -0.01, 0.28 * Math.sin(a)] });
    }
    b.add('brk-shaft', 'Motor shaft (for reference)', 'The shaft the brake holds.', cyl(0.04, 0.45, 24), 'shaft-steel', { at: [0, -0.02, 0], behaviour: 'rotating' });
    for (const [k, x, mat] of [['plus', 0.05, 'red-plastic'], ['minus', -0.05, 'blue-plastic']] as const) b.add(`brk-lead-${k}`, k === 'plus' ? 'Release lead (+24 V)' : 'Release lead (0 V)', 'With 24 V on these leads the coil pulls the armature back and the shaft is free.', rod([x, 0.08, 0.26], [x * 2, 0.3, 0.6], 0.012), mat);
    const extra = b.parts.filter((p) => p.id !== 'root');
    return { ...m, parts: [...m.parts, ...extra], omissions: [...b.model('').omissions, ...m.omissions, 'The air gap and spring force are not to scale.'] };
}

function finnedCircle(r: number, fin: number, n: number): P2[] {
    const pts: P2[] = [];
    for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        const w = (Math.PI * 2) / n;
        for (const [rad, f] of [[r, 0], [r, 0.35], [r + fin, 0.4], [r + fin, 0.6], [r, 0.65]] as const) pts.push([rad * Math.cos(a + f * w), rad * Math.sin(a + f * w)]);
    }
    return pts;
}

export function inductionMotor(): SceneModel {
    const b = new Builder('Three-phase induction motor (TEFC)', HORIZONTAL);
    b.add('im-frame', 'Finned frame', 'Cast frame; the fins carry the heat away in the air from the cooling fan.', ext(finnedCircle(0.5, 0.07, 24), 1.1, [circ(0.42, 48)]), 'blue-paint', { labelled: true });
    b.add('im-stator', 'Stator core and winding', 'Three-phase winding that makes the rotating field.', tube(0.42, 0.26, 0.9, 48), 'electrical-steel', { ex: [0, 0, 0] });
    b.add('im-rotor', 'Squirrel-cage rotor', 'Aluminium bars short-circuited by end rings; the rotating field induces the current that makes the torque.', cyl(0.25, 0.9, 40), 'alu-dark', { behaviour: 'rotating', ex: [0, 1.2, 0] });
    b.add('im-endshield-front', 'Drive-end endshield', 'Holds the front bearing.', lathe([[0.1, 0.55], [0.56, 0.55], [0.56, 0.6], [0.32, 0.68], [0.12, 0.7], [0.1, 0.7]]), 'blue-paint', { ex: [0, 0.5, 0] });
    b.add('im-endshield-rear', 'Non-drive-end endshield', 'Holds the rear bearing.', lathe([[0.1, -0.55], [0.56, -0.55], [0.56, -0.6], [0.32, -0.66], [0.1, -0.66]]), 'blue-paint', { ex: [0, -0.4, 0] });
    b.add('im-fan', 'Cooling fan', 'Fixed to the shaft; blows air over the fins.', ext(gearOutline(9, 0.15, 0.42), 0.06, [circ(0.07)]), 'grey-plastic', { at: [0, -0.74, 0], behaviour: 'rotating', ex: [0, -0.9, 0] });
    b.add('im-cowl', 'Fan cowl', 'Sheet-steel cover with an air-intake grille.', ext(circ(0.56, 56), 0.3, [circ(0.53, 56)]), 'grey-paint', { at: [0, -0.8, 0], ex: [0, -1.4, 0] });
    b.add('im-grille', 'Air-intake grille', 'Lets air in, keeps fingers out.', ext(circ(0.56, 56), 0.02, [0.15, 0.3, 0.45].flatMap((r) => [...Array(10)].map((_, i) => circ(0.04, 12, r * Math.cos(i * 0.628), r * Math.sin(i * 0.628))))), 'grey-paint', { at: [0, -0.96, 0], ex: [0, -1.5, 0] });
    b.add('im-shaft', 'Shaft with key', 'Drives the load through a coupling or pulley.', cyl(0.07, 0.4, 32), 'shaft-steel', { at: [0, 0.88, 0], behaviour: 'rotating', ex: [0, 1.2, 0] });
    b.add('im-key', 'Parallel key', 'Transmits the torque to the coupling hub.', box(0.03, 0.22, 0.03), 'steel', { at: [0.07, 0.95, 0], ex: [0, 1.2, 0] });
    b.add('im-terminal-box', 'Terminal box', 'Where the supply is connected (star or delta links).', box(0.3, 0.36, 0.34), 'blue-paint', { at: [-0.68, 0.1, 0], ex: [-0.3, 0, 0] });
    b.add('im-terminal-lid', 'Terminal box lid', 'Sealed lid over the terminals.', box(0.04, 0.38, 0.36), 'blue-paint', { at: [-0.85, 0.1, 0], ex: [-0.6, 0, 0] });
    b.add('im-gland', 'Cable gland', 'Seals the supply cable.', cyl(0.06, 0.1, 24), 'black-plastic', { at: [-0.68, 0.1, 0.22], rot: [90, 0, 0] });
    b.add('im-feet', 'Mounting feet', 'Foot mounting to the machine base.', box(0.12, 0.95, 0.9), 'blue-paint', { at: [0.62, 0, 0] });
    b.add('im-eyebolt', 'Lifting eye bolt', 'For lifting the motor.', torus(0.07, 0.02), 'steel', { at: [-0.68, -0.35, 0], rot: [0, 90, 0] });
    b.add('im-plate', 'Rating plate (blank)', 'Carries the ratings on a real motor; blank here.', box(0.01, 0.3, 0.2), 'rating-plate', { at: [-0.34, -0.2, 0.45], rot: [0, 45, 0] });
    return b.model('Platform-created model of a totally enclosed fan-cooled induction motor: finned frame, stator, squirrel-cage rotor, endshields, fan, cowl, terminal box and feet.', ['The rating plate is blank: no manufacturer data is shown.']);
}

export function bldcMotor(): SceneModel {
    const b = new Builder('Brushless DC motor', HORIZONTAL);
    b.add('bl-flange', 'Square front flange', 'Mounts the motor with four screws and centres it on its spigot.', ext(rr(0.7, 0.7, 0.08), 0.08, [circ(0.07, 24), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => circ(0.03, 12, x * 0.26, z * 0.26))], 0.01), 'alu', { at: [0, 0.4, 0], ex: [0, 0.4, 0] });
    b.add('bl-spigot', 'Centring spigot', 'Locates the motor in the machine bore.', tube(0.18, 0.07, 0.04, 40), 'alu', { at: [0, 0.46, 0], parent: 'bl-flange' });
    b.add('bl-body', 'Motor body', 'Round body over the stator; heat leaves through its surface.', lathe([[0, -0.36], [0.3, -0.36], [0.32, -0.33], [0.32, 0.36], [0, 0.36]]), 'alu-dark', { labelled: true });
    b.add('bl-stator', 'Wound stator', 'Three-phase winding switched electronically from the Hall sensor signals.', tube(0.28, 0.16, 0.5, 40), 'winding-copper', { ex: [0, 0, 0.8] });
    b.add('bl-rotor', 'Magnet rotor', 'Permanent magnets on the shaft; no brushes or commutator.', cyl(0.15, 0.5, 40), 'magnet-n', { behaviour: 'rotating', ex: [0, 1.0, 0] });
    b.add('bl-shaft', 'Shaft', 'Output shaft.', cyl(0.05, 1.1, 24), 'shaft-steel', { at: [0, 0.25, 0], behaviour: 'rotating', ex: [0, 1.0, 0] });
    b.add('bl-rear', 'Rear cap with Hall board', 'Holds the rear bearing and the Hall-effect sensors that tell the controller the rotor position.', lathe([[0, -0.36], [0.3, -0.36], [0.3, -0.44], [0.2, -0.48], [0, -0.48]]), 'black-plastic', { ex: [0, -0.4, 0] });
    (['red-plastic', 'black-plastic', 'blue-plastic'] as const).forEach((m, i) => b.add(`bl-phase-${i + 1}`, 'Phase lead', 'One of the three motor phases from the drive.', rod([-0.2 + i * 0.05, -0.46, 0.12], [-0.25 + i * 0.05, -0.95, 0.35], 0.018), m));
    b.add('bl-hall-cable', 'Hall sensor cable', 'Five-wire cable for the Hall sensors.', rod([0.18, -0.46, 0.05], [0.25, -0.95, 0.3], 0.02), 'rubber');
    return b.model('Platform-created model of an inrunner brushless DC motor: flange, body, wound stator, magnet rotor, Hall sensor cap and leads.');
}

export function steppersMotor(): SceneModel {
    const b = new Builder('Hybrid stepper motor', HORIZONTAL);
    const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    b.add('st-front', 'Front end cap', 'Holds the front bearing and the four mounting holes.', ext(rr(0.6, 0.6, 0.08), 0.16, corners.map(([x, z]) => circ(0.025, 12, x * 0.24, z * 0.24)), 0.012), 'alu-dark', { at: [0, 0.34, 0], ex: [0, 0.45, 0] });
    b.add('st-pilot', 'Pilot boss', 'Centres the motor.', tube(0.2, 0.06, 0.04, 40), 'alu', { at: [0, 0.44, 0], parent: 'root', ex: [0, 0.45, 0] });
    b.add('st-stack', 'Laminated stator stack', 'Toothed stator poles with two phase windings; each pulse moves the rotor one step.', ext(rr(0.58, 0.58, 0.05), 0.52, corners.map(([x, z]) => circ(0.025, 12, x * 0.24, z * 0.24))), 'electrical-steel', { labelled: true });
    b.add('st-rear', 'Rear end cap', 'Holds the rear bearing.', ext(rr(0.6, 0.6, 0.08), 0.14, corners.map(([x, z]) => circ(0.025, 12, x * 0.24, z * 0.24)), 0.012), 'alu-dark', { at: [0, -0.33, 0], ex: [0, -0.45, 0] });
    b.add('st-rotor', 'Toothed magnet rotor', 'Two toothed cups either side of an axial magnet; the teeth line up with the stator poles in steps.', ext(gearOutline(50, 0.2, 0.215), 0.44, [circ(0.04)]), 'steel-dark', { behaviour: 'rotating', ex: [0, 0, 0.9] });
    b.add('st-shaft', 'Shaft with flat', 'The flat takes a set screw from the coupling.', ext([...circ(0.05, 32).filter(([x]) => x < 0.035), [0.035, -0.035], [0.035, 0.035]], 0.9), 'shaft-steel', { at: [0, 0.4, 0], behaviour: 'rotating' });
    corners.forEach(([x, z], i) => b.add(`st-screw-${i + 1}`, 'Through bolt', 'Holds the end caps and stack together.', cyl(0.018, 0.04, 12), 'black-oxide', { at: [x * 0.24, -0.42, z * 0.24] }));
    b.add('st-connector', 'Motor connector', 'Four-wire connection for the two phases.', box(0.2, 0.08, 0.12), 'black-plastic', { at: [0, -0.25, 0.34] });
    return b.model('Platform-created model of a hybrid stepper motor: square end caps, laminated stack, toothed rotor, shaft with flat and connector.');
}

export function framelessTorqueMotor(): SceneModel {
    const b = new Builder('Frameless torque motor (kit)');
    b.add('fl-stator', 'Stator ring', 'Slotted lamination ring with the winding; it is bonded into the robot joint housing.', ext(circ(0.9, 96), 0.26, [gearOutline(36, 0.72, 0.66)]), 'electrical-steel', { labelled: true });
    b.add('fl-winding-front', 'Winding end turns (front)', 'Copper winding of the stator.', torus(0.76, 0.04), 'winding-copper', { at: [0, 0.15, 0], rot: [90, 0, 0] });
    b.add('fl-winding-rear', 'Winding end turns (rear)', 'Copper winding of the stator.', torus(0.76, 0.04), 'winding-copper', { at: [0, -0.15, 0], rot: [90, 0, 0] });
    b.add('fl-rotor', 'Rotor ring', 'Steel ring that carries the magnets; it mounts directly on the joint shaft.', tube(0.6, 0.44, 0.26, 72), 'steel-dark', { behaviour: 'rotating', ex: [0, 0.6, 0] });
    for (let i = 0; i < 24; i += 1) {
        const a = (i / 24) * 360;
        b.add(`fl-magnet-${i + 1}`, `Rotor magnet ${i + 1}`, 'Alternating north and south magnets form the rotor poles.', box(0.05, 0.24, 0.13), i % 2 ? 'magnet-s' : 'magnet-n', { parent: 'fl-rotor', at: [0.625 * Math.cos((a * Math.PI) / 180), 0, -0.625 * Math.sin((a * Math.PI) / 180)], rot: [0, a, 0] });
    }
    (['red-plastic', 'black-plastic', 'blue-plastic'] as const).forEach((m, i) => b.add(`fl-lead-${i + 1}`, 'Phase lead', 'Connects the winding to the drive.', rod([0.86, -0.05, -0.1 + i * 0.1], [1.4, -0.1, -0.1 + i * 0.12], 0.02), m));
    return b.model('Platform-created model of a frameless torque motor kit: slotted stator ring with winding and a magnet rotor ring, without housing, bearings or shaft.');
}

export function linearMotor(): SceneModel {
    const b = new Builder('Ironless linear motor');
    b.add('lm-track', 'U-channel magnet track', 'Steel channel lined with magnets on both inner walls.', ext([[-0.3, -0.2], [0.3, -0.2], [0.3, 0.2], [0.22, 0.2], [0.22, -0.12], [-0.22, -0.12], [-0.22, 0.2], [-0.3, 0.2]], 2.2), 'steel-dark', { rot: [0, 0, 90] });
    for (let i = 0; i < 10; i += 1) for (const side of [-1, 1]) b.add(`lm-magnet-${i + 1}-${side < 0 ? 'l' : 'r'}`, 'Track magnet', 'Alternating poles along the track.', box(0.18, 0.2, 0.03), (i + (side > 0 ? 1 : 0)) % 2 ? 'magnet-s' : 'magnet-n', { at: [-0.95 + i * 0.21, 0.06, side * 0.19] });
    b.add('lm-forcer', 'Coil forcer', 'Ironless coil plate that runs between the magnet rows; current in the coils pushes it along.', box(0.6, 0.32, 0.1), 'black-plastic', { at: [0.2, 0.2, 0], behaviour: 'translating', ex: [0, 0.5, 0] });
    b.add('lm-carriage', 'Carriage plate', 'Carries the load; mounted on the linear guides.', box(0.8, 0.05, 0.9), 'alu', { at: [0.2, 0.42, 0], behaviour: 'translating', ex: [0, 0.8, 0] });
    for (const side of [-1, 1]) {
        b.add(`lm-rail-${side < 0 ? 'l' : 'r'}`, 'Linear guide rail', 'Precision rail that guides the carriage.', box(2.2, 0.06, 0.08), 'steel', { at: [0, 0.27, side * 0.42] });
        b.add(`lm-block-${side < 0 ? 'l' : 'r'}`, 'Guide block', 'Recirculating-ball block running on the rail.', box(0.3, 0.1, 0.14), 'steel-dark', { at: [0.2, 0.34, side * 0.42], behaviour: 'translating', ex: [0, 0.6, 0] });
    }
    cable(b, 'lm-cable', [0.5, 0.42, 0], [1.2, 0.8, 0], 0.035);
    return b.model('Platform-created model of an ironless linear motor axis: U-channel magnet track, coil forcer, carriage and guides.');
}

/* ---------------- Gearing ---------------- */

export function gearbox(): SceneModel {
    const b = new Builder('Parallel-shaft gearbox');
    b.add('gb-housing', 'Housing (see-through)', 'Cast housing that holds the bearings and the oil; drawn see-through to show the gears.', ext(rr(1.5, 0.6, 0.14), 1.1), 'housing-see-through', { at: [0.05, 0, 0] });
    b.add('gb-pinion', 'Input pinion', 'Small gear on the input shaft; it turns fast with low torque.', ext(gearOutline(14, 0.19, 0.23), 0.26, [circ(0.05)]), 'steel', { at: [-0.42, 0.1, 0], rot: [90, 0, 0], behaviour: 'rotating', ex: [0, 0.8, 0] });
    b.add('gb-wheel', 'Output gear wheel', 'Large gear: the ratio of the teeth is the speed reduction and the torque gain.', ext(gearOutline(36, 0.43, 0.47), 0.24, [circ(0.07)]), 'steel', { at: [0.25, -0.05, 0], rot: [90, 0, 0], behaviour: 'rotating', ex: [0, 0.8, 0] });
    b.add('gb-input-shaft', 'Input shaft', 'Driven by the motor.', cyl(0.05, 1.0, 24), 'shaft-steel', { at: [-0.42, 0.1, 0.25], rot: [90, 0, 0], behaviour: 'rotating', ex: [0, 0.8, 0] });
    b.add('gb-output-shaft', 'Output shaft', 'Drives the load.', cyl(0.07, 1.0, 24), 'shaft-steel', { at: [0.25, -0.05, -0.25], rot: [90, 0, 0], behaviour: 'rotating', ex: [0, 0.8, 0] });
    for (const [x, y] of [[-0.42, 0.1], [0.25, -0.05]]) for (const z of [-0.27, 0.27]) b.add(`gb-bearing-${x}-${z}`, 'Shaft bearing', 'Carries a shaft in the housing wall.', tube(x < 0 ? 0.1 : 0.13, x < 0 ? 0.05 : 0.07, 0.06, 32), 'bearing-steel', { at: [x, y, z], rot: [90, 0, 0] });
    b.add('gb-cover', 'Inspection cover', 'Bolted cover for checking the gears.', box(0.5, 0.03, 0.4), 'grey-paint', { at: [0, 0.57, 0], ex: [0, 0.5, 0] });
    boltCircle(b, 'gb-cover-screw', 4, 0.22, 0.6, 0.025, { start: Math.PI / 4, ex: [0, 0.5, 0] });
    b.add('gb-breather', 'Breather plug', 'Lets the housing breathe as the oil warms.', cyl(0.04, 0.08, 16), 'brass', { at: [0.5, 0.6, 0.1] });
    b.add('gb-drain', 'Oil drain plug', 'For changing the oil.', cyl(0.04, 0.05, 6), 'steel', { at: [0.6, -0.5, 0.31], rot: [90, 0, 0] });
    b.add('gb-feet', 'Mounting feet', 'Bolt the gearbox to the machine.', box(1.6, 0.08, 0.8), 'grey-paint', { at: [0.05, -0.59, 0] });
    return b.model('Platform-created model of a single-stage parallel-shaft gearbox: housing drawn see-through, pinion, gear wheel, shafts, bearings, cover, breather and drain plug.');
}

export function planetaryGearbox(): SceneModel {
    const b = new Builder('Precision planetary gearbox', HORIZONTAL);
    b.add('pg-housing', 'Housing with ring gear (see-through)', 'The internal ring gear is cut into the housing; drawn see-through to show the planets.', lathe([[0.4, -0.22], [0.44, -0.22], [0.44, 0.3], [0.4, 0.3], [0.4, -0.22]]), 'housing-see-through');
    b.add('pg-ring', 'Ring gear', 'Fixed internal gear the planets roll inside.', ext(circ(0.4, 72), 0.2, [gearOutline(42, 0.37, 0.34)]), 'steel-dark', { at: [0, 0.05, 0] });
    b.add('pg-sun', 'Sun gear', 'Driven by the motor shaft at input speed.', ext(gearOutline(12, 0.085, 0.105), 0.2, [circ(0.03)]), 'steel', { at: [0, 0.05, 0], behaviour: 'rotating', ex: [0, -0.7, 0] });
    for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        b.add(`pg-planet-${i + 1}`, `Planet gear ${i + 1}`, 'Shares the load; rolls between sun and ring and turns the carrier.', ext(gearOutline(15, 0.115, 0.135), 0.18, [circ(0.035)]), 'steel', { at: [0.225 * Math.cos(a), 0.05, 0.225 * Math.sin(a)], behaviour: 'rotating', ex: [0.4 * Math.cos(a), 0.3, 0.4 * Math.sin(a)] });
    }
    b.add('pg-carrier', 'Planet carrier', 'Holds the planet pins and is the output member.', ext(circ(0.33, 48), 0.05, [0, 1, 2].map((i) => circ(0.035, 12, 0.225 * Math.cos((i / 3) * Math.PI * 2), 0.225 * Math.sin((i / 3) * Math.PI * 2)))), 'steel', { at: [0, 0.19, 0], behaviour: 'rotating', ex: [0, 0.4, 0] });
    b.add('pg-output-flange', 'Square output flange', 'Mounts the gearbox to the machine.', ext(rr(0.86, 0.86, 0.08), 0.09, [circ(0.12, 32), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => circ(0.03, 12, x * 0.33, z * 0.33))], 0.01), 'alu', { at: [0, 0.35, 0], ex: [0, 0.6, 0] });
    b.add('pg-output-shaft', 'Output shaft', 'Turns slower with higher torque.', cyl(0.1, 0.4, 32), 'shaft-steel', { at: [0, 0.6, 0], behaviour: 'rotating', ex: [0, 0.9, 0] });
    b.add('pg-adapter', 'Motor adapter flange', 'Matches the gearbox to the motor flange.', ext(rr(0.76, 0.76, 0.06), 0.16, [circ(0.12, 32)], 0.01), 'alu', { at: [0, -0.32, 0], ex: [0, -0.6, 0] });
    b.add('pg-clamp-hub', 'Input clamping hub', 'Clamps onto the motor shaft.', tube(0.1, 0.04, 0.12, 32), 'steel', { at: [0, -0.18, 0], behaviour: 'rotating', ex: [0, -0.9, 0] });
    boltCircle(b, 'pg-adapter-screw', 4, 0.3, -0.41, 0.025, { start: Math.PI / 4, ex: [0, -0.6, 0] });
    return b.model('Platform-created model of a single-stage precision planetary gearbox: ring gear, sun, three planets, carrier, output flange and shaft, motor adapter and clamping hub.');
}

export function harmonicDrive(): SceneModel {
    const b = new Builder('Strain-wave gear set', HORIZONTAL);
    b.add('hd-circular', 'Circular spline', 'Rigid ring with internal teeth; it has two teeth more than the flexspline.', ext(circ(0.62, 96), 0.2, [gearOutline(100, 0.48, 0.465)]), 'steel', { at: [0, 0.14, 0], ex: [0, 0.45, 0], labelled: true });
    boltCircle(b, 'hd-cs-screw', 8, 0.56, 0.25, 0.025, { ex: [0, 0.45, 0] });
    b.add('hd-flex', 'Flexspline', 'Thin-walled steel cup with external teeth; the wave generator flexes it into an ellipse.', lathe([[0.1, -0.42], [0.44, -0.42], [0.45, -0.4], [0.45, 0.22], [0.43, 0.22], [0.43, -0.39], [0.1, -0.39], [0.1, -0.42]]), 'steel', { behaviour: 'rotating', ex: [0, -0.5, 0], labelled: true });
    b.add('hd-flex-teeth', 'Flexspline teeth', 'External teeth that mesh with the circular spline at the two ends of the ellipse.', ext(gearOutline(98, 0.445, 0.462), 0.16, [circ(0.43, 96)]), 'steel', { parent: 'hd-flex', at: [0, 0.14, 0] });
    b.add('hd-wave', 'Wave generator', 'Elliptical cam on the input shaft; one turn moves the mesh by two teeth.', ext(ellipse(0.4, 0.36), 0.12, [circ(0.07, 32)]), 'alu-dark', { at: [0, 0.14, 0], behaviour: 'rotating', ex: [0, 1.0, 0], labelled: true });
    b.add('hd-wave-bearing', 'Flexible bearing', 'Thin-race ball bearing between the cam and the flexspline.', ext(ellipse(0.425, 0.385), 0.1, [ellipse(0.405, 0.365)]), 'bearing-steel', { parent: 'hd-wave' });
    b.add('hd-input', 'Input hub', 'Connects the wave generator to the motor shaft.', tube(0.11, 0.05, 0.25, 32), 'steel', { at: [0, 0.25, 0], behaviour: 'rotating', ex: [0, 1.3, 0] });
    return b.model('Platform-created model of a strain-wave (harmonic) gear component set: circular spline, flexspline cup and elliptical wave generator with its flexible bearing.');
}

export function cycloidalReducer(): SceneModel {
    const b = new Builder('Cycloidal (RV) reducer', HORIZONTAL);
    b.add('cy-housing', 'Pin housing', 'Housing with a ring of pins the cycloid discs roll against.', tube(0.72, 0.62, 0.36, 72), 'grey-paint', { labelled: true });
    for (let i = 0; i < 30; i += 1) {
        const a = (i / 30) * Math.PI * 2;
        b.add(`cy-pin-${i + 1}`, 'Housing pin', 'Roller pins in the housing: the discs have one lobe fewer than there are pins.', cyl(0.03, 0.3, 12), 'steel', { at: [0.6 * Math.cos(a), 0, 0.6 * Math.sin(a)] });
    }
    for (const [k, y] of [[1, -0.07], [2, 0.07]] as const) b.add(`cy-disc-${k}`, `Cycloid disc ${k}`, 'Lobed disc moved round eccentrically by the crankshafts; the lobes roll on the pins and the disc turns slowly backwards.', ext(cycloidOutline(29, 0.53, 0.032), 0.1, [circ(0.12, 32), ...[0, 1, 2].map((i) => circ(0.075, 24, 0.3 * Math.cos((i / 3) * Math.PI * 2 + 0.5), 0.3 * Math.sin((i / 3) * Math.PI * 2 + 0.5)))]), 'steel-dark', { at: [0, y, 0], behaviour: 'rotating', ex: [0, y * 6, 0] });
    for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        b.add(`cy-crank-${i + 1}`, `Crankshaft ${i + 1}`, 'Eccentric shaft that drives both discs.', cyl(0.05, 0.6, 20), 'steel', { at: [0.3 * Math.cos(a), 0, 0.3 * Math.sin(a)], behaviour: 'rotating', ex: [0, -0.8, 0] });
        b.add(`cy-spur-${i + 1}`, `Spur gear ${i + 1}`, 'First reduction stage: driven by the input pinion.', ext(gearOutline(24, 0.13, 0.15), 0.06, [circ(0.05)]), 'brass', { at: [0.3 * Math.cos(a), -0.34, 0.3 * Math.sin(a)], behaviour: 'rotating', ex: [0, -1.0, 0] });
    }
    b.add('cy-input', 'Input pinion', 'Driven by the motor; turns the three spur gears.', ext(gearOutline(12, 0.07, 0.09), 0.08, [circ(0.03)]), 'steel', { at: [0, -0.34, 0], behaviour: 'rotating', ex: [0, -1.2, 0] });
    b.add('cy-output', 'Output flange', 'Carried by the crankshafts; turns at the output speed.', lathe([[0.12, 0.2], [0.58, 0.2], [0.58, 0.3], [0.12, 0.3], [0.12, 0.2]]), 'alu', { behaviour: 'rotating', ex: [0, 0.7, 0] });
    boltCircle(b, 'cy-out-screw', 8, 0.45, 0.32, 0.025, { ex: [0, 0.7, 0] });
    return b.model('Platform-created model of a two-stage cycloidal (RV) reducer: spur input stage, three crankshafts, two cycloid discs, pin housing and output flange.');
}

export function rollingBearing(): SceneModel {
    const b = new Builder('Deep-groove ball bearing');
    b.add('brg-outer', 'Outer ring', 'Pressed into the housing; its raceway is the outer path of the balls.', lathe([[0.38, -0.12], [0.5, -0.12], [0.5, 0.12], [0.38, 0.12], [0.36, 0.06], [0.352, 0], [0.36, -0.06], [0.38, -0.12]], 96), 'bearing-steel', { labelled: true });
    b.add('brg-inner', 'Inner ring', 'Fits on the shaft; turns with it.', lathe([[0.16, -0.12], [0.28, -0.12], [0.3, -0.06], [0.308, 0], [0.3, 0.06], [0.28, 0.12], [0.16, 0.12], [0.16, -0.12]], 96), 'bearing-steel', { behaviour: 'rotating', ex: [0, -0.45, 0], labelled: true });
    for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2;
        b.add(`brg-ball-${i + 1}`, `Ball ${i + 1}`, 'Rolls between the raceways, so the load is carried with rolling, not sliding, friction.', sphere(0.05), 'steel', { at: [0.33 * Math.cos(a), 0, 0.33 * Math.sin(a)], behaviour: 'rotating', ex: [0.3 * Math.cos(a), 0, 0.3 * Math.sin(a)] });
    }
    b.add('brg-cage', 'Cage', 'Keeps the balls evenly spaced.', tube(0.355, 0.305, 0.03, 72), 'brass', { at: [0, -0.05, 0], ex: [0, 0.3, 0] });
    b.add('brg-shield', 'Shield (rear)', 'Pressed steel shield that keeps the grease in and dirt out. The front shield is removed to show the balls.', tube(0.48, 0.31, 0.01, 72), 'steel-dark', { at: [0, -0.115, 0], ex: [0, -0.8, 0] });
    return b.model('Platform-created model of a single-row deep-groove ball bearing: rings, balls, cage and one shield (the front shield is left off to show the balls).');
}

export function ballScrew(): SceneModel {
    const b = new Builder('Ball screw assembly', HORIZONTAL);
    b.add('bs-screw', 'Ground screw shaft', 'Helical raceway: turning it moves the nut along.', lathe(threadProfile(0.075, 0.095, 2.4, 0.11), 40), 'shaft-steel', { behaviour: 'rotating', labelled: true });
    b.add('bs-journal-a', 'Drive journal', 'Shaft end for the motor coupling.', cyl(0.055, 0.35, 24), 'shaft-steel', { at: [0, 1.37, 0], behaviour: 'rotating' });
    b.add('bs-journal-b', 'Support journal', 'Shaft end in the floating bearing.', cyl(0.055, 0.2, 24), 'shaft-steel', { at: [0, -1.3, 0], behaviour: 'rotating' });
    b.add('bs-nut', 'Ball nut', 'Recirculating balls run between nut and screw, so it moves with little friction.', lathe([[0.1, -0.25], [0.2, -0.25], [0.2, 0.15], [0.33, 0.15], [0.33, 0.25], [0.1, 0.25], [0.1, -0.25]]), 'steel', { at: [0, 0.2, 0], behaviour: 'translating', ex: [0.5, 0, 0], labelled: true });
    boltCircle(b, 'bs-nut-screw', 6, 0.27, 0.46, 0.022, { ex: [0.5, 0, 0] });
    b.add('bs-return', 'Ball return channel', 'Takes the balls back to the start of the loop.', box(0.06, 0.32, 0.08), 'steel-dark', { at: [0.21, 0.15, 0], ex: [0.6, 0, 0] });
    b.add('bs-fixed-block', 'Fixed-end bearing block', 'Angular-contact bearings take the thrust of the screw.', ext(rr(0.5, 0.42, 0.04), 0.3, [circ(0.07, 32)], 0.01), 'black-oxide', { at: [0, 1.2, 0], ex: [0, 0.4, 0] });
    b.add('bs-float-block', 'Floating-end bearing block', 'Supports the far end and lets the screw grow with heat.', ext(rr(0.45, 0.4, 0.04), 0.2, [circ(0.07, 32)], 0.01), 'black-oxide', { at: [0, -1.3, 0], ex: [0, -0.4, 0] });
    b.add('bs-locknut', 'Precision lock nut', 'Preloads the fixed-end bearings.', ext(hex2(0.09), 0.06, [circ(0.055, 24)]), 'steel', { at: [0, 1.4, 0] });
    return b.model('Platform-created model of a ball screw: ground screw, recirculating ball nut with return channel, fixed and floating bearing blocks.');
}
const hex2 = (r: number) => circ(r, 6);

export function linearActuator(): SceneModel {
    const b = new Builder('Electric rod actuator', HORIZONTAL);
    b.add('la-profile', 'Aluminium profile body', 'Carries the screw and guides the piston rod; the slots take sensors.', ext(rr(0.38, 0.38, 0.06), 1.6, [circ(0.05, 16, 0.12, 0.12), circ(0.05, 16, -0.12, 0.12), circ(0.05, 16, 0.12, -0.12), circ(0.05, 16, -0.12, -0.12)]), 'alu', { labelled: true });
    b.add('la-front-cap', 'Front end cap', 'Guides the rod and seals it.', ext(rr(0.42, 0.42, 0.06), 0.1, [circ(0.08, 24)], 0.01), 'black-plastic', { at: [0, 0.85, 0] });
    b.add('la-rear-cap', 'Rear end cap', 'Closes the body at the motor end.', ext(rr(0.42, 0.42, 0.06), 0.1, [], 0.01), 'black-plastic', { at: [0, -0.85, 0] });
    b.add('la-rod', 'Piston rod', 'Driven in and out by the internal ball screw.', cyl(0.07, 0.8, 32), 'shaft-steel', { at: [0, 1.15, 0], behaviour: 'translating', ex: [0, 0.5, 0] });
    b.add('la-rod-end', 'Rod-end clevis', 'Connects the rod to the load.', box(0.14, 0.14, 0.18), 'steel', { at: [0, 1.6, 0], behaviour: 'translating', ex: [0, 0.5, 0] });
    b.add('la-belt-housing', 'Belt housing', 'Covers the timing belt from the folded motor to the screw.', ext(rr(0.4, 0.86, 0.08), 0.18, [], 0.01), 'black-plastic', { at: [0, -0.99, 0.24] });
    b.add('la-motor', 'Servo motor (folded back)', 'Drives the screw through the belt.', lathe([[0, -0.6], [0.15, -0.6], [0.17, -0.55], [0.17, 0], [0, 0]]), 'black-oxide', { at: [0, -0.9, 0.48], rot: [180, 0, 0], ex: [0, 0, 0.5] });
    roundConnector(b, 'la-conn', [0, -0.5, 0.65], [90, 0, 0], 0.9, { label: 'Motor connector' });
    return b.model('Platform-created model of an electric rod actuator: profile body, piston rod with clevis, folded-back motor and belt housing.');
}

export function mechanicalCoupling(): SceneModel {
    const b = new Builder('Jaw coupling', HORIZONTAL);
    b.add('jc-hub-a', 'Hub (motor side)', 'Clamped to the motor shaft.', lathe([[0.07, -0.42], [0.3, -0.42], [0.3, -0.1], [0.07, -0.1], [0.07, -0.42]]), 'alu', { behaviour: 'rotating', ex: [0, -0.4, 0] });
    [0, 120, 240].forEach((c, i) => b.add(`jc-jaw-a-${i + 1}`, 'Jaw (motor side)', 'Curved jaw that pushes on the spider.', ext(arcSegment(0.12, 0.3, c, 42), 0.16), 'alu', { parent: 'jc-hub-a', at: [0, -0.02, 0] }));
    b.add('jc-hub-b', 'Hub (load side)', 'Clamped to the load shaft.', lathe([[0.07, 0.1], [0.3, 0.1], [0.3, 0.42], [0.07, 0.42], [0.07, 0.1]]), 'alu', { behaviour: 'rotating', ex: [0, 0.4, 0] });
    [60, 180, 300].forEach((c, i) => b.add(`jc-jaw-b-${i + 1}`, 'Jaw (load side)', 'Jaw between the motor-side jaws.', ext(arcSegment(0.12, 0.3, c, 42), 0.16), 'alu', { parent: 'jc-hub-b', at: [0, 0.02, 0] }));
    b.add('jc-spider', 'Elastomer spider', 'Flexible star between the jaws: it damps shocks and takes up small misalignment.', ext(gearOutline(6, 0.12, 0.31), 0.12, [circ(0.07, 24)]), 'yellow-plastic', { ex: [0.6, 0, 0], labelled: true });
    for (const y of [-0.26, 0.26]) b.add(`jc-clamp-${y < 0 ? 'a' : 'b'}`, 'Clamping screw', 'Tightens the split hub onto the shaft.', cyl(0.025, 0.14, 12), 'black-oxide', { at: [0.24, y, 0.1], rot: [90, 0, 0] });
    b.add('jc-shaft-a', 'Motor shaft (for reference)', 'Shaft end shown for context.', cyl(0.07, 0.4, 24), 'shaft-steel', { at: [0, -0.6, 0], behaviour: 'rotating', ex: [0, -0.4, 0] });
    b.add('jc-shaft-b', 'Load shaft (for reference)', 'Shaft end shown for context.', cyl(0.07, 0.4, 24), 'shaft-steel', { at: [0, 0.6, 0], behaviour: 'rotating', ex: [0, 0.4, 0] });
    return b.model('Platform-created model of a three-jaw elastomer coupling with clamping hubs and the shaft ends it joins.');
}

export function timingBeltDrive(): SceneModel {
    const b = new Builder('Timing belt drive');
    const big = { x: -0.7, r: 0.3 };
    const small = { x: 0.6, r: 0.19 };
    b.add('tb-pulley-driven', 'Driven pulley', 'Larger toothed pulley: the tooth ratio sets the speed reduction.', ext(gearOutline(30, 0.28, 0.3), 0.2, [circ(0.06)]), 'alu', { at: [big.x, 0, 0], rot: [90, 0, 0], behaviour: 'rotating', ex: [0, 0, 0.4] });
    b.add('tb-pulley-drive', 'Drive pulley', 'Small toothed pulley on the motor shaft.', ext(gearOutline(18, 0.17, 0.19), 0.2, [circ(0.04)]), 'alu', { at: [small.x, 0, 0], rot: [90, 0, 0], behaviour: 'rotating', ex: [0, 0, 0.4] });
    for (const p of [big, small]) for (const z of [-0.12, 0.12]) b.add(`tb-flange-${p.x}-${z}`, 'Pulley flange', 'Keeps the belt on the pulley.', cyl(p.r + 0.05, 0.02, 48), 'steel', { at: [p.x, 0, z], rot: [90, 0, 0] });
    const slope = Math.atan2(big.r - small.r, small.x - big.x);
    const len = Math.hypot(small.x - big.x, big.r - small.r);
    b.add('tb-belt-top', 'Timing belt (tight side)', 'Toothed belt with tension cords; it does not slip, so the ratio is exact.', box(len, 0.03, 0.2), 'rubber', { at: [(big.x + small.x) / 2, (big.r + small.r) / 2 + 0.015, 0], rot: [0, 0, (-slope * 180) / Math.PI] });
    b.add('tb-belt-bottom', 'Timing belt (slack side)', 'Return side of the belt.', box(len, 0.03, 0.2), 'rubber', { at: [(big.x + small.x) / 2, -(big.r + small.r) / 2 - 0.015, 0], rot: [0, 0, (slope * 180) / Math.PI] });
    b.add('tb-belt-wrap-a', 'Belt wrap (driven pulley)', 'Belt wrapped round the driven pulley.', ext(arcSegment(big.r, big.r + 0.03, 180, 180 + 2 * (slope * 180) / Math.PI, 24), 0.2), 'rubber', { at: [big.x, 0, 0], rot: [90, 0, 0] });
    b.add('tb-belt-wrap-b', 'Belt wrap (drive pulley)', 'Belt wrapped round the drive pulley.', ext(arcSegment(small.r, small.r + 0.03, 0, 180 - 2 * (slope * 180) / Math.PI, 24), 0.2), 'rubber', { at: [small.x, 0, 0], rot: [90, 0, 0] });
    b.add('tb-idler', 'Tensioner idler', 'Presses on the slack side to set the belt tension.', cyl(0.08, 0.18, 32), 'steel', { at: [0, -0.37, 0], rot: [90, 0, 0], behaviour: 'rotating' });
    b.add('tb-idler-arm', 'Tensioner arm', 'Adjustable arm that carries the idler.', box(0.4, 0.06, 0.04), 'black-oxide', { at: [0.15, -0.45, -0.12], rot: [0, 0, 20] });
    for (const p of [big, small]) b.add(`tb-shaft-${p.x}`, 'Shaft', 'Shaft through the pulley.', cyl(0.04, 0.5, 20), 'shaft-steel', { at: [p.x, 0, -0.1], rot: [90, 0, 0], behaviour: 'rotating' });
    return b.model('Platform-created model of a timing belt drive: two toothed pulleys with flanges, the belt and a tensioner idler.');
}

/* ---------------- Drives, controllers and electronics ---------------- */

export function servoDrive(): SceneModel {
    const b = new Builder('Servo drive');
    b.add('sd-housing', 'Drive housing', 'Book-style housing mounted side by side in the cabinet.', ext(rr(0.45, 1.0, 0.03), 1.5, [], 0.01), 'light-plastic', { labelled: true });
    b.add('sd-front', 'Front panel', 'Carries the display, keys and connectors.', box(0.43, 1.42, 0.03), 'black-plastic', { at: [0, 0, 0.51] });
    finBank(b, 'sd-fin', 8, 0.42, 1.3, 0.22, [0, 0, -0.61]);
    b.add('sd-display', 'Status display', 'Shows the drive state and fault codes.', box(0.22, 0.12, 0.01), 'screen-on', { at: [0, 0.55, 0.53], behaviour: 'indicator' });
    [0, 1, 2, 3].forEach((i) => b.add(`sd-key-${i + 1}`, 'Keypad key', 'For setting parameters at the drive.', box(0.06, 0.04, 0.02), 'grey-plastic', { at: [-0.12 + i * 0.08, 0.43, 0.53] }));
    b.add('sd-power-plug', 'Motor power connector (U V W PE)', 'Plug-in terminal block for the motor cable.', box(0.3, 0.12, 0.12), 'green-plastic', { at: [0, -0.62, 0.55], ex: [0, -0.2, 0.3] });
    b.add('sd-encoder-port', 'Encoder feedback connector', 'Feedback from the motor encoder.', box(0.22, 0.1, 0.06), 'connector-metal', { at: [0, 0.1, 0.54] });
    b.add('sd-io-port', 'Control I/O connector', 'Enable, limit switches and safe torque off inputs.', box(0.26, 0.16, 0.06), 'black-plastic', { at: [0, -0.15, 0.54] });
    [0, 1].forEach((i) => b.add(`sd-rj45-${i + 1}`, 'Fieldbus port', 'Real-time Ethernet to the motion controller.', box(0.12, 0.1, 0.06), 'connector-metal', { at: [-0.08 + i * 0.16, 0.3, 0.54] }));
    terminalRow(b, 'sd-supply', 4, 0.09, [0, 0.66, 0.5], { ex: [0, 0.3, 0] });
    ledColumn(b, 'sd-led', ['led-green', 'led-amber'], [0.16, 0.55, 0.53], 0.06);
    b.add('sd-fan', 'Cooling fan', 'Pulls air through the heat sink.', ext(circ(0.17, 40), 0.06, [0.05, 0.1, 0.14].flatMap((r) => [...Array(8)].map((_, i) => circ(0.018, 8, r * Math.cos(i * 0.785), r * Math.sin(i * 0.785))))), 'black-plastic', { at: [0, -0.78, 0], ex: [0, -0.3, 0] });
    return b.model('Platform-created model of a book-style servo drive: housing, heat sink, display, keypad, motor power plug, feedback and I/O connectors, fieldbus ports, supply terminals and fan.');
}

export function motorCurrentSensor(): SceneModel {
    const b = new Builder('Hall-effect current sensor');
    b.add('cs-body', 'Sensor body', 'Housing round a magnetic core with an air gap.', ext(rr(0.62, 0.34, 0.05), 0.6, [circ(0.14, 40)], 0.015), 'black-plastic', { labelled: true });
    b.add('cs-core', 'Magnetic core (see-through view)', 'Concentrates the field of the conductor onto the Hall cell in the gap.', ext(circ(0.24, 48), 0.5, [circ(0.16, 48)]), 'housing-see-through');
    b.add('cs-hall', 'Hall cell', 'Senses the field in the core gap; the output follows the current.', box(0.05, 0.12, 0.06), 'pcb-green', { at: [0.2, 0, 0], behaviour: 'sensor' });
    b.add('cs-busbar', 'Primary conductor (busbar)', 'The motor phase conductor passes through the aperture; nothing is cut or connected.', box(0.18, 1.3, 0.06), 'winding-copper', { ex: [0, 0, 0.6] });
    b.add('cs-pcb', 'Mounting board', 'The sensor pins solder into the drive board.', box(0.9, 0.04, 0.6), 'pcb-green', { at: [0, -0.34, 0.1], ex: [0, -0.4, 0] });
    [0, 1, 2, 3].forEach((i) => b.add(`cs-pin-${i + 1}`, 'Signal pin', 'Supply, ground and output pins.', box(0.02, 0.1, 0.02), 'brass', { at: [-0.15 + i * 0.1, -0.3, 0.12] }));
    return b.model('Platform-created model of a through-hole Hall-effect current sensor with its core, Hall cell, conductor and mounting board.');
}

export function jointElectronics(): SceneModel {
    const b = new Builder('Joint electronics (ring boards)');
    b.add('je-board-power', 'Power board (ring)', 'Inverter that drives the joint motor; the hollow centre leaves room for cables.', ext(circ(0.5, 64), 0.03, [circ(0.2, 40)]), 'pcb-green', { labelled: true });
    b.add('je-board-control', 'Control board (ring)', 'Motor control, encoder reading and safety monitoring for the joint.', ext(circ(0.5, 64), 0.03, [circ(0.2, 40)]), 'pcb-green', { at: [0, 0.25, 0], ex: [0, 0.4, 0], labelled: true });
    for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        b.add(`je-mosfet-${i + 1}`, 'Power transistor', 'Switches one leg of the three-phase bridge.', box(0.08, 0.04, 0.1), 'black-plastic', { at: [0.36 * Math.cos(a), 0.035, 0.36 * Math.sin(a)], rot: [0, (-a * 180) / Math.PI, 0] });
    }
    [0, 1, 2].forEach((i) => b.add(`je-cap-${i + 1}`, 'DC link capacitor', 'Smooths the supply to the inverter.', cyl(0.04, 0.1, 16), 'alu', { at: [0.3 * Math.cos(i * 2.1 + 0.5), 0.07, 0.3 * Math.sin(i * 2.1 + 0.5)] }));
    b.add('je-mcu', 'Microcontroller', 'Runs the current and position loops of the joint.', box(0.12, 0.02, 0.12), 'black-plastic', { at: [0.3, 0.275, 0], ex: [0, 0.4, 0] });
    b.add('je-safety', 'Safety monitor chip', 'Second channel that checks position and speed independently.', box(0.08, 0.02, 0.08), 'black-plastic', { at: [-0.3, 0.275, 0.05], ex: [0, 0.4, 0] });
    b.add('je-encoder-head', 'Encoder read head', 'Reads the encoder ring on the joint shaft.', box(0.1, 0.04, 0.06), 'black-plastic', { at: [0, 0.29, -0.3], behaviour: 'sensor', ex: [0, 0.4, 0] });
    for (let i = 0; i < 4; i += 1) b.add(`je-standoff-${i + 1}`, 'Standoff', 'Spaces the two boards.', cyl(0.02, 0.22, 12), 'brass', { at: [0.44 * Math.cos(i * 1.57 + 0.78), 0.125, 0.44 * Math.sin(i * 1.57 + 0.78)] });
    b.add('je-connector', 'Board-to-board connector', 'Links the power and control boards.', box(0.16, 0.2, 0.05), 'black-plastic', { at: [0, 0.125, 0.33] });
    b.add('je-bus-cable', 'Bus and power cable (through bore)', 'Runs through the hollow centre to the next joint.', cyl(0.06, 0.8, 24), 'orange-paint', { at: [0, 0.12, 0] });
    return b.model('Platform-created model of the ring-shaped power and control boards of a robot joint, with the bus cable through the centre.');
}

export function robotController(): SceneModel {
    const b = new Builder('Robot controller cabinet');
    b.add('rc-cabinet', 'Cabinet', 'Steel cabinet with the computer, servo drives, safety circuits and power supply.', ext(rr(1.0, 0.75, 0.03), 1.6, [], 0.01), 'cabinet-paint', { labelled: true });
    b.add('rc-door', 'Front door', 'Lockable door; opening it is only for qualified staff with the power isolated.', box(0.96, 1.5, 0.03), 'cabinet-paint', { at: [0, 0.02, 0.39], ex: [0, 0, 0.6] });
    b.add('rc-handle', 'Door handle', 'Locking handle.', box(0.04, 0.2, 0.05), 'black-plastic', { at: [0.4, 0.1, 0.42], ex: [0, 0, 0.6] });
    b.add('rc-main-switch', 'Main switch', 'Isolates the controller from the supply.', cyl(0.07, 0.04, 24), 'red-plastic', { at: [-0.34, 0.45, 0.43], rot: [90, 0, 0], ex: [0, 0, 0.6] });
    b.add('rc-switch-plate', 'Main switch plate', 'Yellow plate behind the main switch.', box(0.2, 0.2, 0.01), 'yellow-plastic', { at: [-0.34, 0.45, 0.41], ex: [0, 0, 0.6] });
    b.add('rc-fan-grille', 'Fan grille', 'Air inlet for the cabinet cooling fans.', ext(rr(0.3, 0.3, 0.03), 0.02, [...Array(5)].map((_, i) => rr(0.24, 0.02, 0.005).map(([x, z]) => [x, z - 0.1 + i * 0.05] as P2))), 'black-plastic', { at: [0.2, -0.45, 0.41], rot: [90, 0, 0], ex: [0, 0, 0.6] });
    roundConnector(b, 'rc-conn-motor', [0.5, -0.4, 0.15], [0, 0, -90], 1.3, { label: 'Robot motor cable connector' });
    roundConnector(b, 'rc-conn-signal', [0.5, -0.4, -0.15], [0, 0, -90], 1.1, { label: 'Robot signal cable connector' });
    roundConnector(b, 'rc-conn-pendant', [0.5, -0.1, 0], [0, 0, -90], 0.9, { label: 'Teach pendant connector' });
    b.add('rc-pendant-hook', 'Pendant holder', 'Where the teach pendant hangs when not in use.', box(0.04, 0.2, 0.25), 'black-plastic', { at: [-0.52, 0.3, 0] });
    b.add('rc-plinth', 'Plinth', 'Raises the cabinet off the floor.', box(1.0, 0.12, 0.7), 'black-oxide', { at: [0, -0.86, 0] });
    return b.model('Platform-created model of a robot controller cabinet: door, main switch, fan grille, connector panel and pendant holder.');
}

export function teachPendant(): SceneModel {
    const b = new Builder('Teach pendant', [-60, 0, 0]);
    b.add('tp-body', 'Pendant body', 'Hand-held housing; designed to be held with one hand while the other works the keys.', ext(rr(1.1, 0.75, 0.14), 0.14, [], 0.03), 'grey-plastic', { labelled: true });
    b.add('tp-screen', 'Touch screen', 'Shows the program, positions and messages.', box(0.66, 0.01, 0.46), 'screen-on', { at: [-0.05, 0.075, -0.02], behaviour: 'indicator' });
    b.add('tp-estop-collar', 'Emergency stop collar', 'Yellow collar round the stop button.', cyl(0.09, 0.03, 32), 'yellow-plastic', { at: [0.42, 0.085, -0.24] });
    b.add('tp-estop', 'Emergency stop button', 'Stops the robot at once; it latches until turned to release.', lathe([[0, 0], [0.04, 0], [0.04, 0.03], [0.075, 0.04], [0.075, 0.06], [0, 0.07]], 32), 'red-plastic', { at: [0.42, 0.1, -0.24] });
    for (let r = 0; r < 6; r += 1) for (let c = 0; c < 2; c += 1) b.add(`tp-key-${r}-${c}`, 'Jog key', 'Jogs an axis in the plus or minus direction.', box(0.07, 0.025, 0.05), 'black-plastic', { at: [0.36 + c * 0.1, 0.08, -0.08 + r * 0.06] });
    b.add('tp-mode-key', 'Mode selector key switch', 'Selects manual or automatic mode.', cyl(0.03, 0.04, 20), 'steel', { at: [-0.45, 0.085, -0.26] });
    b.add('tp-enabling', 'Enabling switch (rear)', 'Three-position switch: motion is allowed only while it is held in the middle position.', box(0.4, 0.06, 0.08), 'black-plastic', { at: [0, -0.1, 0.2], ex: [0, -0.3, 0] });
    b.add('tp-strap', 'Hand strap', 'Holds the pendant on the hand.', box(0.5, 0.02, 0.1), 'rubber', { at: [0, -0.09, -0.1] });
    cable(b, 'tp-cable', [0, 0, 0.38], [0.1, -0.2, 1.1], 0.035);
    return b.model('Platform-created model of a robot teach pendant: touch screen, emergency stop, jog keys, mode key switch, rear enabling switch and cable.');
}

export function dressPack(): SceneModel {
    const b = new Builder('Robot dress pack');
    const n = 20;
    for (let i = 0; i < n; i += 1) {
        const a = (i / (n - 1)) * (Math.PI * 0.6) + Math.PI * 0.2;
        const x = 1.2 * Math.cos(a);
        const y = 1.2 * Math.sin(a) - 0.8;
        b.add(`dp-segment-${i + 1}`, 'Corrugated protective hose', 'Flexible corrugated hose that protects the cables and air lines as the robot moves.', lathe([[0.09, -0.04], [0.125, -0.02], [0.125, 0.02], [0.09, 0.04], [0.09, -0.04]], 32), 'black-plastic', { at: [x, y, 0], rot: [0, 0, (a * 180) / Math.PI] });
    }
    for (const [k, a] of [[1, Math.PI * 0.2], [2, Math.PI * 0.8]] as const) {
        b.add(`dp-clamp-${k}`, `Hose clamp ${k}`, 'Fixes the hose to the robot arm.', ext(rr(0.36, 0.36, 0.06), 0.1, [circ(0.13, 32)], 0.01), 'alu-dark', { at: [1.2 * Math.cos(a), 1.2 * Math.sin(a) - 0.8, 0], rot: [0, 0, (a * 180) / Math.PI] });
        b.add(`dp-bracket-${k}`, `Mounting bracket ${k}`, 'Bolts the clamp to the robot.', box(0.1, 0.3, 0.3), 'alu', { at: [1.2 * Math.cos(a) * 1.18, (1.2 * Math.sin(a) - 0.8) * 1.0 - 0.05, 0] });
    }
    b.add('dp-swivel', 'Swivel ring', 'Lets the hose turn with the wrist without twisting.', tube(0.17, 0.12, 0.12, 40), 'steel', { at: [0, 0.4, 0], rot: [0, 0, 90] });
    b.add('dp-spring', 'Retraction spring guide', 'Pulls the hose back so it does not hang down.', rod([0.5, 0.25, 0.15], [-0.5, 0.25, 0.15], 0.02), 'steel');
    return b.model('Platform-created model of a robot dress pack: corrugated hose, clamps, brackets, swivel and retraction guide.');
}
