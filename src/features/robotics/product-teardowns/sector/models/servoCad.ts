/**
 * Product Teardowns, Servo Motor: the engineering (CAD-style) description of the 3D model.
 *
 * The assembly tree lists only parts that SERVO_MODEL draws (validateCadSpec checks this). The
 * connections describe how the drawn parts sit together in this model. Material and maintenance
 * notes are general engineering practice for this kind of motor (labelled Generic), not data from
 * a manufacturer. The industrial environment is a motor test bench built from scene geometry: its
 * coupling turns with the simulated shaft angle; the load unit, torque transducer and drive are
 * drawn equipment and are not simulated.
 */

import type { CadAssemblyNode, CadPartNote, CadProductSpec } from '../../module/cadAssembly';
import type { MaterialSpec, ScenePart } from '../../module/scene';
import { roundedRect } from './shared';
import { SERVO_MODEL } from './servo';

const label = (id: string) => SERVO_MODEL.parts.find((p) => p.id === id)?.label ?? id;
const leaf = (id: string, name?: string): CadAssemblyNode => ({ id: `cad-part-${id}`, label: name ?? label(id), partIds: [id] });
const group = (id: string, name: string, children: CadAssemblyNode[]): CadAssemblyNode => ({ id, label: name, children });

const ASSEMBLY: CadAssemblyNode = group('cad-servo', 'Servo motor', [
    group('cad-housing', 'Motor housing', [
        group('cad-housing-body', 'Housing body', [leaf('housing'), leaf('rating-plate')]),
        group('cad-front', 'Front endbell and mounting flange', [leaf('front-endbell', 'Mounting flange'), leaf('flange-pilot'), leaf('shaft-seal')]),
        leaf('rear-endbell'),
        group('cad-rear-cover', 'Rear cover', [leaf('rear-cover', 'Cover body'), leaf('rear-cover-cap'), ...[1, 2, 3, 4].map((i) => leaf(`rear-cover-screw-${i}`))]),
    ]),
    group('cad-stator', 'Stator assembly', [
        leaf('stator-core'),
        group('cad-windings', 'Windings', [leaf('end-turns-front'), leaf('end-turns-rear'), ...[1, 2, 3, 4, 5, 6].map((i) => leaf(`winding-coil-${i}`))]),
    ]),
    group('cad-rotor', 'Rotor assembly', [leaf('rotor-core'), group('cad-magnets', 'Permanent magnets', [1, 2, 3, 4].map((i) => leaf(`magnet-${i}`))), group('cad-shaft', 'Output shaft', [leaf('shaft', 'Shaft'), leaf('shaft-key')])]),
    group('cad-bearings', 'Bearing assembly', [
        group('cad-front-bearing', 'Front bearing', [leaf('front-bearing', 'Outer race'), leaf('front-bearing-balls', 'Rolling elements'), leaf('front-bearing-inner', 'Inner race')]),
        group('cad-rear-bearing', 'Rear bearing', [leaf('rear-bearing', 'Outer race'), leaf('rear-bearing-balls', 'Rolling elements'), leaf('rear-bearing-inner', 'Inner race')]),
    ]),
    group('cad-encoder', 'Encoder assembly', [leaf('encoder-disc'), leaf('encoder-track'), leaf('encoder-read-head'), leaf('encoder-led'), leaf('encoder-board')]),
    group('cad-brake', 'Brake assembly', [leaf('brake-coil'), leaf('brake-armature'), leaf('brake-disc')]),
    group('cad-electrical', 'Electrical connections', [
        group('cad-power', 'Power connector', [leaf('power-connector', 'Connector shell'), leaf('power-connector-flange', 'Socket flange'), leaf('power-connector-ring', 'Coupling ring')]),
        group('cad-feedback', 'Feedback connector', [leaf('feedback-connector', 'Connector shell'), leaf('feedback-connector-flange', 'Socket flange'), leaf('feedback-connector-ring', 'Coupling ring')]),
    ]),
]);

const CONNECTIONS: CadProductSpec['connections'] = [
    { a: 'rotor-core', b: 'shaft', how: 'The rotor core sits on the shaft centre seat; they turn as one.' },
    ...[1, 2, 3, 4].map((i) => ({ a: `magnet-${i}`, b: 'rotor-core', how: 'Bonded to the rotor surface.' })),
    { a: 'shaft-key', b: 'shaft', how: 'Fitted in the keyway of the output end.' },
    { a: 'shaft', b: 'front-bearing-inner', how: 'Press fit on the front bearing seat.' },
    { a: 'shaft', b: 'rear-bearing-inner', how: 'Press fit on the rear bearing seat.' },
    { a: 'front-bearing-inner', b: 'front-bearing-balls', how: 'Rolling contact.' },
    { a: 'front-bearing-balls', b: 'front-bearing', how: 'Rolling contact.' },
    { a: 'rear-bearing-inner', b: 'rear-bearing-balls', how: 'Rolling contact.' },
    { a: 'rear-bearing-balls', b: 'rear-bearing', how: 'Rolling contact.' },
    { a: 'front-bearing', b: 'front-endbell', how: 'Seated in the bore of the front endbell.' },
    { a: 'rear-bearing', b: 'rear-endbell', how: 'Seated in the bore of the rear endbell.' },
    { a: 'shaft-seal', b: 'shaft', how: 'The seal lip runs on the shaft.' },
    { a: 'shaft-seal', b: 'front-endbell', how: 'Held in the front endbell.' },
    { a: 'flange-pilot', b: 'front-endbell', how: 'Machined on the flange face.' },
    { a: 'front-endbell', b: 'housing', how: 'Closes the front of the housing.' },
    { a: 'rear-endbell', b: 'housing', how: 'Closes the rear of the housing.' },
    { a: 'rating-plate', b: 'housing', how: 'Fixed to the side of the housing.' },
    { a: 'stator-core', b: 'housing', how: 'Pressed into the housing, which takes its heat away.' },
    ...[1, 2, 3, 4, 5, 6].map((i) => ({ a: `winding-coil-${i}`, b: 'stator-core', how: 'Lies in a stator slot.' })),
    { a: 'end-turns-front', b: 'winding-coil-1', how: 'The coil sides join at the end turns.' },
    { a: 'end-turns-rear', b: 'winding-coil-1', how: 'The coil sides join at the end turns.' },
    { a: 'power-connector', b: 'end-turns-front', how: 'Phase leads run from the connector to the windings (leads not drawn).' },
    { a: 'power-connector', b: 'housing', how: 'Socket flange screwed to the top of the housing.' },
    { a: 'feedback-connector', b: 'encoder-board', how: 'Encoder signal and thermal sensor leads (cable not drawn).' },
    { a: 'feedback-connector', b: 'housing', how: 'Socket flange screwed to the top of the housing.' },
    { a: 'brake-coil', b: 'rear-endbell', how: 'Mounted behind the rear endbell, round the shaft.' },
    { a: 'brake-armature', b: 'brake-coil', how: 'Pushed by springs, pulled back by the coil when powered.' },
    { a: 'brake-disc', b: 'brake-armature', how: 'Clamped by the armature when the brake is engaged.' },
    { a: 'brake-disc', b: 'shaft', how: 'Its hub turns with the shaft.' },
    { a: 'encoder-disc', b: 'shaft', how: 'Fixed on the rear shaft extension.' },
    { a: 'encoder-read-head', b: 'encoder-disc', how: 'Reads the disc without touching it.' },
    { a: 'encoder-read-head', b: 'encoder-board', how: 'Mounted on the board.' },
    { a: 'rear-cover', b: 'rear-endbell', how: 'Screwed to the rear endbell over the brake and encoder.' },
    ...[1, 2, 3, 4].map((i) => ({ a: `rear-cover-screw-${i}`, b: 'rear-cover-cap', how: 'Holds the end plate and cover.' })),
];

const G = (o: Omit<CadPartNote, 'materialEvidence'>): CadPartNote => ({ ...o, materialEvidence: 'Generic' });
const bearingNote = G({ category: 'Rolling-element bearing', purpose: 'Supports the shaft so it turns freely and stays centred in the stator.', material: 'Typically hardened bearing steel.', principle: 'Balls roll between the inner race (turning with the shaft) and the outer race (fixed in the endbell).', maintenance: 'Usually sealed and greased for life; noise, heat or vibration are signs of wear.' });
const coilNote = G({ category: 'Winding', purpose: 'Carries a phase current; with the other phases it makes the rotating field.', material: 'Typically enamelled copper wire.', principle: 'Current in the coil makes a magnetic field across the air gap.', maintenance: 'Insulation resistance can be tested; overheating ages the insulation.' });
const magnetNote = G({ category: 'Permanent magnet', purpose: 'Gives the rotor a fixed magnetic field for the stator field to pull on.', material: 'Typically a rare-earth magnet (for example neodymium-iron-boron).', principle: 'The rotating stator field attracts the magnet poles, producing torque.', maintenance: 'No routine maintenance; high temperature can weaken it permanently.' });

const NOTES: Record<string, CadPartNote> = {
    housing: G({ category: 'Structure', purpose: 'Encloses the motor and carries its heat to the air through the ribs.', material: 'Typically aluminium alloy or steel, painted.', principle: 'Heat from the stator flows into the housing and out through its surface.', maintenance: 'Keep the surface clean so it can shed heat.' }),
    'front-endbell': G({ category: 'Structure', purpose: 'Bolts the motor to the machine and holds the front bearing.', material: 'Typically cast aluminium alloy, machined at the mounting face.', principle: 'The four bolts and the centring spigot fix the motor so the shaft lines up with the load.', maintenance: 'Check the mounting bolts are tight; a loose flange misaligns the shaft.' }),
    'flange-pilot': G({ category: 'Locating feature', purpose: 'Centres the motor in the machine bore.', material: 'Machined part of the flange.' }),
    'shaft-seal': G({ category: 'Seal', purpose: 'Keeps dust and liquid out of the front bearing.', material: 'Typically a synthetic rubber lip seal.', maintenance: 'Replace if worn or hardened; a leaking seal lets dirt reach the bearing.' }),
    'rear-endbell': G({ category: 'Structure', purpose: 'Closes the rear of the housing and holds the rear bearing.', material: 'Typically cast aluminium alloy.' }),
    'rear-cover': G({ category: 'Cover', purpose: 'Protects the brake and the encoder.', material: 'Typically aluminium alloy or plastic.', maintenance: 'Removed only to service the encoder or brake.' }),
    'rating-plate': G({ category: 'Marking', purpose: 'Carries the type and ratings on a real motor. Blank here: no manufacturer data is shown.', material: 'Typically a metal or laminated plate.' }),
    'stator-core': G({ category: 'Magnetic circuit', purpose: 'Guides the magnetic field and holds the windings in its slots.', material: 'Typically stacked, insulated electrical-steel laminations.', principle: 'Laminations limit eddy-current losses in the changing field.', maintenance: 'No routine maintenance.' }),
    'end-turns-front': coilNote,
    'end-turns-rear': coilNote,
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`winding-coil-${i}`, coilNote])),
    'rotor-core': G({ category: 'Rotor', purpose: 'Carries the magnets and passes their torque to the shaft.', material: 'Typically electrical-steel laminations.', principle: 'Torque on the magnets acts through the core onto the shaft.' }),
    ...Object.fromEntries([1, 2, 3, 4].map((i) => [`magnet-${i}`, magnetNote])),
    shaft: G({ category: 'Power transmission', purpose: 'Carries the motor torque to the machine.', material: 'Typically hardened and ground steel.', principle: 'Stepped diameters locate the bearings, the rotor and the rear hubs.', maintenance: 'Check run-out and the keyway; a damaged shaft end spoils the coupling fit.' }),
    'shaft-key': G({ category: 'Power transmission', purpose: 'Locks the coupling or pulley to the shaft.', material: 'Typically steel key stock.' }),
    'front-bearing': bearingNote,
    'front-bearing-balls': bearingNote,
    'front-bearing-inner': bearingNote,
    'rear-bearing': bearingNote,
    'rear-bearing-balls': bearingNote,
    'rear-bearing-inner': bearingNote,
    'brake-coil': G({ category: 'Holding brake', purpose: 'Releases the brake when 24 V is applied.', material: 'Typically a copper coil in a steel body.', principle: 'Spring-applied, electrically released: with no power the springs clamp the disc, so the shaft is held if power is lost.', maintenance: 'Check the release voltage and the air gap.' }),
    'brake-armature': G({ category: 'Holding brake', purpose: 'Presses on the friction disc to hold the shaft.', material: 'Typically steel.', principle: 'Springs push it onto the disc; the energised coil pulls it back.' }),
    'brake-disc': G({ category: 'Holding brake', purpose: 'Turns with the shaft and is clamped when the brake engages.', material: 'Typically a friction lining on a steel or aluminium hub.', principle: 'A holding brake holds a stopped shaft; using it to stop a turning shaft wears the lining.', maintenance: 'Check holding torque and wear.' }),
    'encoder-disc': G({ category: 'Feedback', purpose: 'Carries the code pattern that encodes the shaft angle.', material: 'Typically glass or metal with a printed pattern.', principle: 'The read head sees the pattern pass and reports the angle.', maintenance: 'Keep it clean and sealed; contamination causes position errors.' }),
    'encoder-track': G({ category: 'Feedback', purpose: 'One mark on the disc, so its turning can be followed in the model.', material: 'Part of the disc pattern.' }),
    'encoder-read-head': G({ category: 'Feedback', purpose: 'Reads the code disc and reports the shaft angle to the drive.', material: 'Typically optical or magnetic sensing electronics.', principle: 'The drive needs this angle to switch the phase currents (commutation) and to control position.', maintenance: 'A lost or noisy signal trips the drive; check the feedback cable and connector first.' }),
    'encoder-led': G({ category: 'Teaching indicator', purpose: 'Shows whether the encoder signal is valid in the simulation. Not a real motor part.', material: 'Not applicable.' }),
    'encoder-board': G({ category: 'Feedback', purpose: 'Turns the read-head signal into position data for the drive.', material: 'Typically a printed circuit board.' }),
    'power-connector': G({ category: 'Electrical connection', purpose: 'Brings the three phase currents (and often the brake supply) from the drive.', material: 'Typically a metal or plastic shell with plated contacts.', maintenance: 'Check the plug is locked and the contacts are clean and tight.' }),
    'feedback-connector': G({ category: 'Electrical connection', purpose: 'Carries the encoder data and the thermal sensor leads to the drive.', material: 'Typically a metal shell with plated contacts.', maintenance: 'Feedback faults often start here: check locking and shielding.' }),
};

/* ---------------- Industrial environment: motor test bench ---------------- */

const ENV_MATERIALS: Record<string, MaterialSpec> = {
    'env-floor': { color: '#5f646a', metalness: 0.05, roughness: 0.92 },
    'env-wall': { color: '#8f969d', metalness: 0.05, roughness: 0.9 },
    'env-bench-frame': { color: '#3d4a5a', metalness: 0.55, roughness: 0.45 },
    'env-bench-top': { color: '#6e7276', metalness: 0.7, roughness: 0.38 },
    'env-plate': { color: '#7d858d', metalness: 0.8, roughness: 0.32 },
    'env-coupling': { color: '#c7ccd1', metalness: 0.9, roughness: 0.22 },
    'env-spider': { color: '#d9a43a', metalness: 0.1, roughness: 0.7 },
    'env-load': { color: '#2f5b8a', metalness: 0.45, roughness: 0.45 },
    'env-drive': { color: '#d3d7db', metalness: 0.3, roughness: 0.5 },
    'env-screen': { color: '#123a5a', metalness: 0.1, roughness: 0.25 },
    'env-cable-power': { color: '#d9752b', metalness: 0.1, roughness: 0.7 },
    'env-cable-feedback': { color: '#3e8a54', metalness: 0.1, roughness: 0.7 },
    'env-guard': { color: '#bcd4e6', metalness: 0.1, roughness: 0.1, opacity: 0.25 },
    'env-hazard': { color: '#f2c200', metalness: 0.2, roughness: 0.6 },
};

const E = (p: Omit<ScenePart, 'nodeId' | 'behaviour'> & { behaviour?: ScenePart['behaviour'] }): ScenePart => ({ behaviour: 'equipment', nodeId: null, ...p });
const BENCH_TOP_Y = -0.85;
const cable = (id: string, name: string, material: string, pts: [number, number, number][]): ScenePart[] =>
    pts.slice(1).map((to, i) => E({ id: `${id}-${i + 1}`, parentId: 'env-bench', label: name, role: 'Cable from the drive to the motor connector (drawn equipment).', shape: { kind: 'rod', from: pts[i], to, radius: 0.028 }, material }));

const ENV_PARTS: ScenePart[] = [
    E({ id: 'env-bench', parentId: null, label: 'Motor test bench', role: 'Test bench equipment around the motor. Drawn equipment; only the coupling follows the simulation.' }),
    E({ id: 'env-floor', parentId: 'env-bench', label: 'Workshop floor', role: 'Floor of the test area.', shape: { kind: 'box', size: [16, 0.04, 11] }, material: 'env-floor', position: [0.4, -2.55, -0.5] }),
    E({ id: 'env-floor-marking', parentId: 'env-bench', label: 'Test area floor marking', role: 'Yellow line marking the test area boundary.', shape: { kind: 'box', size: [7.4, 0.012, 0.08] }, material: 'env-hazard', position: [0.4, -2.525, 1.9] }),
    E({ id: 'env-wall', parentId: 'env-bench', label: 'Workshop wall', role: 'Back wall of the test area.', shape: { kind: 'box', size: [16, 5.5, 0.12] }, material: 'env-wall', position: [0.4, 0.2, -3.4] }),
    E({ id: 'env-bench-top', parentId: 'env-bench', label: 'Bench top (T-slot plate)', role: 'Steel bench plate the test fixtures are bolted to.', shape: { kind: 'extrude', outline: roundedRect(6.2, 2.2, 0.04), depth: 0.08, bevel: 0.01 }, material: 'env-bench-top', position: [0.6, BENCH_TOP_Y - 0.04, -0.3] }),
    ...[
        [-2.35, 0.6],
        [3.55, 0.6],
        [-2.35, -1.2],
        [3.55, -1.2],
    ].map(([x, z], i) => E({ id: `env-leg-${i + 1}`, parentId: 'env-bench', label: 'Bench leg', role: 'Bench frame leg.', shape: { kind: 'box', size: [0.1, 1.6, 0.1] }, material: 'env-bench-frame', position: [x, BENCH_TOP_Y - 0.88, z] })),
    E({ id: 'env-bench-rail', parentId: 'env-bench', label: 'Bench frame rail', role: 'Lower frame rail.', shape: { kind: 'box', size: [5.9, 0.08, 0.08] }, material: 'env-bench-frame', position: [0.6, -2.1, 0.6] }),
    E({ id: 'env-mount-plate', parentId: 'env-bench', label: 'Motor mounting plate', role: 'Upright plate the motor flange is bolted to; the shaft passes through its bore.', shape: { kind: 'extrude', outline: roundedRect(1.6, 1.6, 0.05), holes: [[...Array(40)].map((_, i) => [0.46 * Math.cos((i / 40) * Math.PI * 2), 0.46 * Math.sin((i / 40) * Math.PI * 2)] as [number, number])], depth: 0.1, bevel: 0.01 }, material: 'env-plate', position: [0.96, -0.05, 0], rotation: [0, 0, -90] }),
    E({ id: 'env-plate-foot', parentId: 'env-bench', label: 'Mounting plate foot', role: 'Angle foot bolting the plate to the bench.', shape: { kind: 'box', size: [0.6, 0.08, 1.6] }, material: 'env-plate', position: [1.25, BENCH_TOP_Y + 0.04, 0] }),
    E({ id: 'env-coupling', parentId: 'env-bench', label: 'Jaw coupling', behaviour: 'rotating', role: 'Connects the motor shaft to the load unit. It turns with the simulated shaft angle.', motions: [{ kind: 'rotate', axis: 'x', channel: 'shaftAngle' }], position: [1.48, 0, 0] }),
    E({ id: 'env-coupling-hub-a', parentId: 'env-coupling', label: 'Jaw coupling hub (motor side)', behaviour: 'rotating', role: 'Clamped on the motor shaft.', shape: { kind: 'cylinder', radius: 0.17, length: 0.16, segments: 32 }, material: 'env-coupling', position: [-0.09, 0, 0], rotation: [0, 0, 90] }),
    E({ id: 'env-coupling-spider', parentId: 'env-coupling', label: 'Coupling spider', behaviour: 'rotating', role: 'Elastomer insert between the jaws; it takes up small misalignment.', shape: { kind: 'cylinder', radius: 0.165, length: 0.04, segments: 8 }, material: 'env-spider', rotation: [0, 0, 90] }),
    E({ id: 'env-coupling-hub-b', parentId: 'env-coupling', label: 'Jaw coupling hub (load side)', behaviour: 'rotating', role: 'Clamped on the load shaft.', shape: { kind: 'cylinder', radius: 0.17, length: 0.16, segments: 32 }, material: 'env-coupling', position: [0.11, 0, 0], rotation: [0, 0, 90] }),
    E({ id: 'env-coupling-mark', parentId: 'env-coupling', label: 'Coupling mark', behaviour: 'rotating', role: 'A painted line on the hub so the turning can be seen.', shape: { kind: 'box', size: [0.14, 0.04, 0.03] }, material: 'env-hazard', position: [0.11, 0.17, 0] }),
    E({ id: 'env-torque-sensor', parentId: 'env-bench', label: 'Inline torque transducer', role: 'Test equipment between coupling and load. Drawn only: no torque reading is simulated.', shape: { kind: 'lathe', profile: [[0, -0.12], [0.14, -0.12], [0.14, 0.12], [0, 0.12]], segments: 40 }, material: 'env-drive', position: [1.82, 0, 0], rotation: [0, 0, 90] }),
    E({ id: 'env-torque-stand', parentId: 'env-bench', label: 'Transducer stand', role: 'Holds the transducer body at shaft height.', shape: { kind: 'box', size: [0.24, 0.71, 0.36] }, material: 'env-bench-frame', position: [1.82, BENCH_TOP_Y + 0.355, 0] }),
    E({ id: 'env-load-unit', parentId: 'env-bench', label: 'Load unit (brake dynamometer)', role: 'Test equipment that would load the motor shaft. Drawn only: no load torque is simulated.', shape: { kind: 'extrude', outline: roundedRect(0.9, 0.9, 0.1), depth: 0.8, bevel: 0.02 }, material: 'env-load', position: [2.45, 0, 0], rotation: [0, 0, -90] }),
    E({ id: 'env-load-foot', parentId: 'env-bench', label: 'Load unit foot', role: 'Bolts the load unit to the bench.', shape: { kind: 'box', size: [0.9, 0.42, 1.1] }, material: 'env-bench-frame', position: [2.45, BENCH_TOP_Y + 0.21, 0] }),
    E({ id: 'env-guard', parentId: 'env-bench', label: 'Coupling guard', role: 'Clear guard over the turning coupling. A real bench interlocks it; this one is drawn only.', shape: { kind: 'box', size: [1.05, 0.8, 0.9] }, material: 'env-guard', position: [1.55, -0.1, 0] }),
    E({ id: 'env-drive', parentId: 'env-bench', label: 'Servo drive (test equipment)', role: 'The drive that powers the motor. Its state is shown in the control panel; the box itself is drawn equipment.', shape: { kind: 'extrude', outline: roundedRect(0.45, 0.75, 0.03), depth: 1.05, bevel: 0.01 }, material: 'env-drive', position: [-1.75, BENCH_TOP_Y + 0.525, -0.75] }),
    E({ id: 'env-drive-screen', parentId: 'env-drive', label: 'Drive display', role: 'Status display of the drive (drawn equipment).', shape: { kind: 'box', size: [0.2, 0.18, 0.01] }, material: 'env-screen', position: [0, 0.28, 0.38] }),
    E({ id: 'env-drive-lamp', parentId: 'env-drive', label: 'Drive enabled lamp', behaviour: 'indicator', role: 'Lights while the simulated drive energises the motor.', shape: { kind: 'sphere', radius: 0.03 }, material: 'led-off', glow: { channel: 'statorEnergy', material: 'led-good' }, position: [0.12, 0.1, 0.38] }),
    E({ id: 'env-estop', parentId: 'env-bench', label: 'Emergency stop station', role: 'Drawn equipment. The emergency stop that acts on the simulation is in the control panel.', shape: { kind: 'box', size: [0.24, 0.2, 0.24] }, material: 'env-hazard', position: [-0.95, BENCH_TOP_Y + 0.1, 0.75] }),
    E({ id: 'env-estop-head', parentId: 'env-estop', label: 'Emergency stop button', role: 'Red mushroom head (drawn equipment).', shape: { kind: 'cylinder', radius: 0.08, length: 0.06, segments: 28 }, material: 'estop-red', position: [0, 0.13, 0] }),
    ...cable('env-power-cable', 'Motor power cable', 'env-cable-power', [
        [0.33, 0.83, 0],
        [0.33, 1.15, -0.2],
        [-1.2, 1.2, -0.6],
        [-1.75, 0.95, -0.75],
        [-1.75, 0.2, -0.75],
    ]),
    ...cable('env-feedback-cable', 'Encoder feedback cable', 'env-cable-feedback', [
        [-0.33, 0.78, 0],
        [-0.33, 1.05, -0.3],
        [-1.1, 1.05, -0.95],
        [-1.6, 0.85, -0.95],
        [-1.6, 0.2, -0.95],
    ]),
];

export const SERVO_CAD: CadProductSpec = {
    frontAzimuthDeg: 90,
    assembly: ASSEMBLY,
    connections: CONNECTIONS,
    notes: NOTES,
    teachingAids: ['output-marker'],
    unitName: 'model units',
    unitNote: 'Lengths are in the model’s own unit. This platform model is not drawn to a manufacturer’s dimensions, so measurements compare parts of this model with each other; they are not real sizes in millimetres.',
    provenanceLabel: 'Platform-created model',
    environment: {
        label: 'Motor test bench',
        description: 'The same interactive motor bolted to a test-bench mounting plate, coupled to a load unit, with its drive, cables and an emergency stop station. The coupling turns with the simulated shaft; the bench equipment is drawn and not simulated.',
        parts: ENV_PARTS,
        materials: ENV_MATERIALS,
        viewDistance: 9.5,
        target: [0.4, -0.5, -0.2],
        hideProductParts: ['output-marker'],
    },
};
