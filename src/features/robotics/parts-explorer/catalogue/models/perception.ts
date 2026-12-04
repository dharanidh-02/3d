/**
 * Parts Explorer 3D models: perception and vision components.
 */

import type { SceneModel, Vec3 } from '../../../product-teardowns/module/scene';
import { Builder, boltCircle, box, cable, circ, cyl, ext, finBank, ledColumn, lathe, rod, roundConnector, rr, sphere, threadProfile, tube } from './kit';

const FORWARD: Vec3 = [90, 0, 0];

export function camera2d(): SceneModel {
    const b = new Builder('2D industrial camera with lens');
    b.add('c2-body', 'Camera body', 'Compact metal body that holds the image sensor and electronics.', ext(rr(0.6, 0.6, 0.05), 0.75, [], 0.015), 'alu', { rot: FORWARD });
    b.add('c2-mount', 'C-mount thread', 'Standard lens mount at the front.', tube(0.18, 0.14, 0.05, 40), 'steel', { at: [0, 0, 0.4], rot: FORWARD });
    b.add('c2-sensor', 'Image sensor', 'Array of pixels that turns light into an image.', box(0.24, 0.18, 0.02), 'glass-dark', { at: [0, 0, 0.3], ex: [0, 0, -0.6] });
    b.add('c2-board', 'Sensor and interface boards', 'Read out the sensor and send the images over the network.', box(0.5, 0.5, 0.03), 'pcb-green', { at: [0, 0, -0.05], ex: [0, 0, -0.9] });
    b.add('c2-lens', 'Fixed-focal lens', 'Projects the scene onto the sensor; the rings set focus and aperture.', lathe([[0.14, 0], [0.2, 0], [0.22, 0.05], [0.22, 0.55], [0.2, 0.6], [0.14, 0.6]], 48), 'black-oxide', { at: [0, 0, 0.42], rot: FORWARD, ex: [0, 0, 0.8] });
    b.add('c2-focus', 'Focus ring', 'Knurled ring with a locking screw.', tube(0.235, 0.215, 0.12, 48), 'black-plastic', { at: [0, 0, 0.75], rot: FORWARD, ex: [0, 0, 0.8] });
    b.add('c2-iris', 'Aperture ring', 'Sets how much light passes and the depth of field.', tube(0.235, 0.215, 0.08, 48), 'black-plastic', { at: [0, 0, 0.55], rot: FORWARD, ex: [0, 0, 0.8] });
    b.add('c2-glass', 'Front lens element', 'First glass element of the lens.', cyl(0.15, 0.01, 40), 'glass-dark', { at: [0, 0, 1.025], rot: FORWARD, ex: [0, 0, 0.8] });
    b.add('c2-eth', 'Ethernet connector (with power)', 'Images out and power in over one cable.', box(0.2, 0.16, 0.08), 'connector-metal', { at: [-0.1, 0, -0.41] });
    roundConnector(b, 'c2-io', [0.17, 0, -0.38], [-90, 0, 0], 0.7, { label: 'Trigger and I/O connector' });
    ledColumn(b, 'c2-led', ['led-green', 'led-amber'], [0.2, 0.2, -0.38], 0.08, { across: false });
    for (const y of [-0.3, 0.3]) b.add(`c2-tap-${y}`, 'Mounting thread', 'M3 threads for the camera bracket.', cyl(0.025, 0.02, 12), 'steel-dark', { at: [0, y + (y > 0 ? 0.01 : -0.01), 0], rot: [0, 0, 0] });
    return b.model('Platform-created model of a compact 2D machine-vision camera with a C-mount fixed-focal lens: body, sensor, boards, lens rings, network and I/O connectors.');
}

export function camera3d(): SceneModel {
    const b = new Builder('3D stereo camera with projector');
    b.add('c3-body', 'Camera bar', 'Rigid aluminium bar that keeps the two cameras exactly aligned.', ext(rr(2.0, 0.45, 0.12), 0.45, [], 0.03), 'alu-dark', { rot: FORWARD });
    for (const [k, x] of [['l', -0.75], ['r', 0.75]] as const) {
        b.add(`c3-cam-${k}`, `${k === 'l' ? 'Left' : 'Right'} camera`, 'Sees the scene from a slightly different angle; depth comes from the difference.', lathe([[0, 0], [0.13, 0], [0.13, 0.08], [0, 0.08]], 40), 'black-oxide', { at: [x, 0, 0.23], rot: FORWARD });
        b.add(`c3-glass-${k}`, 'Lens window', 'Protective glass over the lens.', cyl(0.1, 0.01, 40), 'glass-dark', { at: [x, 0, 0.315], rot: FORWARD });
    }
    b.add('c3-projector', 'Pattern projector', 'Projects a light pattern so plain surfaces still show texture for depth matching.', lathe([[0, 0], [0.17, 0], [0.17, 0.08], [0, 0.08]], 40), 'black-oxide', { at: [0, 0, 0.23], rot: FORWARD });
    b.add('c3-proj-glass', 'Projector window', 'Window over the projector.', cyl(0.13, 0.01, 40), 'led-blue', { at: [0, 0, 0.315], rot: FORWARD, behaviour: 'indicator' });
    b.add('c3-rgb', 'Colour camera', 'Adds colour to the depth image.', cyl(0.05, 0.08, 24), 'black-oxide', { at: [0.35, 0, 0.23], rot: FORWARD });
    b.add('c3-board', 'Depth processing board', 'Computes the point cloud from the two images.', box(1.7, 0.35, 0.03), 'pcb-green', { at: [0, 0, -0.05], ex: [0, 0, -0.8] });
    finBank(b, 'c3-fin', 14, 1.6, 0.35, 0.1, [0, 0, -0.28], { material: 'alu-dark' });
    roundConnector(b, 'c3-conn', [0.85, 0, -0.25], [-90, 0, 0], 0.9, { label: 'Data and power connector' });
    b.add('c3-mount', 'Mounting plate', 'Fixes the camera above the work area.', box(0.5, 0.05, 0.3), 'steel', { at: [0, 0.25, -0.05] });
    return b.model('Platform-created model of an active-stereo 3D camera: rigid bar, two cameras, pattern projector, colour camera, depth board, fins and connector.');
}

export function cameraLens(): SceneModel {
    const b = new Builder('Machine-vision lens (C-mount)', [90, 0, 0]);
    b.add('ln-barrel', 'Lens barrel', 'Holds the glass elements in exact position.', lathe([[0.18, -0.6], [0.32, -0.6], [0.34, -0.55], [0.34, 0.55], [0.36, 0.6], [0.36, 0.7], [0.3, 0.7], [0.3, 0.6], [0.18, 0.6]], 64), 'black-oxide', { labelled: true });
    b.add('ln-mount', 'C-mount thread', 'Screws into the camera.', lathe(threadProfile(0.19, 0.21, 0.16, 0.03), 48), 'steel', { at: [0, -0.68, 0], ex: [0, -0.5, 0] });
    b.add('ln-focus', 'Focus ring', 'Moves the elements to focus at the working distance.', tube(0.37, 0.34, 0.32, 64), 'black-plastic', { at: [0, 0.2, 0], ex: [0.6, 0, 0] });
    b.add('ln-iris-ring', 'Aperture ring', 'Opens and closes the iris.', tube(0.37, 0.34, 0.2, 64), 'black-plastic', { at: [0, -0.3, 0], ex: [0.6, 0, 0] });
    for (const [k, y] of [['f', 0.2], ['i', -0.3]] as const) b.add(`ln-lock-${k}`, 'Locking screw', 'Locks the ring so vibration cannot change the setting.', cyl(0.03, 0.08, 12), 'steel', { at: [0.4, y, 0], rot: [0, 0, 90], ex: [0.6, 0, 0] });
    for (const [k, y, r] of [['1', 0.62, 0.28], ['2', 0.3, 0.24], ['3', -0.05, 0.2], ['4', -0.45, 0.17]] as const) b.add(`ln-element-${k}`, `Glass element ${k}`, 'Lens elements together form a sharp, low-distortion image.', lathe([[0, -0.04], [r, -0.03], [r, 0.03], [0, 0.05]], 48), 'glass-clear', { at: [0, y, 0], ex: [0, 0, -0.7 - Number(k) * 0.1] });
    b.add('ln-iris', 'Iris diaphragm', 'Blades that set the aperture.', tube(0.2, 0.07, 0.01, 48), 'black-oxide', { at: [0, -0.2, 0], ex: [0, 0, -0.9] });
    return b.model('Platform-created model of a fixed-focal C-mount lens: barrel, mount thread, focus and aperture rings with locks, glass elements and iris (elements drawn out of the barrel when exploded).');
}

export function industrialLighting(): SceneModel {
    const b = new Builder('LED ring light');
    b.add('il-housing', 'Ring housing', 'Aluminium ring that carries the LEDs and spreads their heat.', ext(circ(0.8, 96), 0.18, [circ(0.35, 64)]), 'alu-dark', { labelled: true });
    for (let i = 0; i < 32; i += 1) {
        const a = (i / 32) * Math.PI * 2;
        const r = i % 2 ? 0.48 : 0.62;
        b.add(`il-led-${i + 1}`, 'LED', 'High-power LED; the ring lights the part evenly from all round.', cyl(0.035, 0.02, 12), 'led-blue', { at: [r * Math.cos(a), -0.1, r * Math.sin(a)], behaviour: 'indicator', ex: [0, -0.3, 0] });
    }
    b.add('il-diffuser', 'Diffuser', 'Opal cover that softens the light and avoids hot spots.', ext(circ(0.78, 96), 0.03, [circ(0.37, 64)]), 'glass-clear', { at: [0, -0.13, 0], ex: [0, -0.6, 0] });
    b.add('il-board', 'LED board', 'Ring circuit board with the LEDs and current regulation.', ext(circ(0.74, 96), 0.02, [circ(0.4, 64)]), 'pcb-green', { at: [0, -0.07, 0], ex: [0, -0.15, 0] });
    roundConnector(b, 'il-conn', [0.82, 0, 0], [0, 0, -90], 0.8, { label: 'Power and strobe connector' });
    boltCircle(b, 'il-screw', 3, 0.75, 0.1, 0.025, { start: Math.PI / 2 });
    b.add('il-camera', 'Camera lens through the ring (for reference)', 'The camera looks through the centre of the ring.', cyl(0.25, 0.6, 40), 'black-oxide', { at: [0, 0.35, 0], ex: [0, 0.6, 0] });
    return b.model('Platform-created model of an LED ring light: housing, LED ring, board, diffuser and connector, with the camera lens it surrounds.');
}

export function barcodeReader(): SceneModel {
    const b = new Builder('Fixed-mount barcode reader');
    b.add('bc-body', 'Housing', 'Compact sealed housing for mounting over a conveyor.', ext(rr(0.7, 0.5, 0.06), 0.55, [], 0.02), 'black-plastic', { rot: FORWARD });
    b.add('bc-window', 'Front window', 'Protects the lens and the light.', box(0.6, 0.42, 0.01), 'glass-dark', { at: [0, 0, 0.28] });
    b.add('bc-lens', 'Imaging lens', 'Focuses the code onto the image sensor.', cyl(0.08, 0.1, 32), 'black-oxide', { at: [0, 0, 0.22], rot: FORWARD, ex: [0, 0, 0.4] });
    for (let i = 0; i < 6; i += 1) b.add(`bc-light-${i + 1}`, 'Illumination LED', 'Lights the code briefly for each read.', cyl(0.025, 0.02, 12), 'led-red', { at: [(i % 3 - 1) * 0.2, i < 3 ? 0.13 : -0.13, 0.27], rot: FORWARD, behaviour: 'indicator' });
    b.add('bc-aimer', 'Aiming pattern', 'Laser or LED spot that shows where the reader is looking.', cyl(0.02, 0.02, 12), 'led-green', { at: [0, 0.13, 0.27], rot: FORWARD });
    b.add('bc-feedback', 'Good-read LED bar', 'Flashes green when a code is decoded.', box(0.5, 0.04, 0.02), 'led-green', { at: [0, 0.26, 0], behaviour: 'indicator' });
    b.add('bc-board', 'Decoder board', 'Finds and decodes 1D and 2D codes in the image.', box(0.6, 0.4, 0.03), 'pcb-green', { at: [0, 0, -0.05], ex: [0, 0, -0.8] });
    roundConnector(b, 'bc-conn', [0, -0.1, -0.29], [-90, 0, 0], 0.8, { label: 'Power, trigger and Ethernet connector' });
    b.add('bc-bracket', 'Mounting bracket', 'Angles the reader to avoid direct reflections.', ext([[-0.3, 0], [0.3, 0], [0.3, 0.05], [-0.3, 0.05]], 0.5), 'steel', { at: [0, -0.28, 0] });
    b.add('bc-label', 'Code label (for reference)', 'The code being read.', box(0.5, 0.01, 0.3), 'checker-white', { at: [0, -0.4, 0.9], rot: [-20, 0, 0], ex: [0, 0, 0.4] });
    for (let i = 0; i < 12; i += 1) b.add(`bc-bar-${i + 1}`, 'Bar', 'Bars of the code.', box(0.015 + (i % 3) * 0.008, 0.012, 0.22), 'checker-black', { at: [-0.2 + i * 0.035, 0, 0], parent: 'bc-label' });
    return b.model('Platform-created model of a fixed-mount image-based barcode reader: housing, window, lens, illumination, aimer, feedback LEDs, decoder board, connector, bracket and a code label.');
}

export function visionController(): SceneModel {
    const b = new Builder('Vision controller');
    b.add('vc-body', 'Controller housing', 'Runs the inspection programs for several cameras.', ext(rr(0.9, 0.7, 0.05), 1.3, [], 0.015), 'grey-plastic');
    finBank(b, 'vc-fin', 8, 0.8, 1.2, 0.12, [0, 0, -0.42], { material: 'alu-dark' });
    b.add('vc-front', 'Front panel', 'Ports and status.', box(0.86, 1.24, 0.02), 'black-plastic', { at: [0, 0, 0.36] });
    for (let i = 0; i < 4; i += 1) b.add(`vc-cam-${i + 1}`, `Camera port ${i + 1}`, 'Dedicated camera input.', box(0.16, 0.13, 0.08), 'connector-metal', { at: [-0.2 + (i % 2) * 0.25, 0.4 - Math.floor(i / 2) * 0.18, 0.38] });
    b.add('vc-eth', 'Network port', 'Results to the PLC and the plant network.', box(0.16, 0.13, 0.08), 'connector-metal', { at: [0.3, 0.4, 0.38] });
    b.add('vc-display', 'Monitor output', 'Shows live images during setup.', box(0.14, 0.05, 0.06), 'connector-metal', { at: [0.3, 0.2, 0.38] });
    b.add('vc-io', 'Parallel I/O terminal', 'Trigger inputs and OK/NOK outputs.', box(0.7, 0.12, 0.12), 'green-plastic', { at: [0, -0.15, 0.4] });
    b.add('vc-power', 'Power terminal', '24 V DC supply.', box(0.25, 0.1, 0.12), 'green-plastic', { at: [0, -0.5, 0.4] });
    ledColumn(b, 'vc-led', ['led-green', 'led-green', 'led-amber', 'led-red'], [-0.3, -0.33, 0.38], 0.1, { across: true });
    b.add('vc-board', 'Image processing board', 'Processor that runs the vision tools.', box(0.8, 1.1, 0.03), 'pcb-green', { at: [0, 0, -0.1], ex: [0, 0, -1.0] });
    return b.model('Platform-created model of a multi-camera vision controller: housing, heat sink, camera, network and monitor ports, I/O and power terminals, status LEDs and processing board.');
}

export function calibrationTarget(): SceneModel {
    const b = new Builder('Camera calibration target');
    b.add('ct-plate', 'Rigid backing plate', 'Flat, stable plate so the pattern geometry is known exactly.', box(2.0, 0.05, 1.4), 'alu', { labelled: true });
    for (let i = 0; i < 10; i += 1) for (let j = 0; j < 7; j += 1) if ((i + j) % 2 === 0) b.add(`ct-sq-${i}-${j}`, 'Checkerboard square', 'Corners between squares are found in the image and matched to their known positions.', box(0.18, 0.01, 0.18), 'checker-black', { at: [-0.81 + i * 0.18, 0.03, -0.54 + j * 0.18], ex: [0, 0.2, 0] });
    b.add('ct-surface', 'Printed surface', 'White matte surface that does not reflect the lights.', box(1.9, 0.01, 1.3), 'checker-white', { at: [0, 0.028, 0] });
    for (const [x, z] of [[-0.95, -0.65], [0.95, 0.65], [-0.95, 0.65], [0.95, -0.65]]) b.add(`ct-marker-${x}-${z}`, 'Orientation marker', 'Shows which way round the target lies.', cyl(0.035, 0.012, 16), x < 0 && z < 0 ? 'led-red' : 'checker-black', { at: [x * 0.97, 0.035, z * 0.97] });
    b.add('ct-stand', 'Tilting stand', 'Lets the target be shown to the camera at many angles.', box(0.12, 0.8, 0.12), 'steel-dark', { at: [0, -0.45, 0], ex: [0, -0.4, 0] });
    b.add('ct-foot', 'Stand base', 'Heavy base.', cyl(0.4, 0.06, 40), 'steel-dark', { at: [0, -0.88, 0], ex: [0, -0.4, 0] });
    return b.model('Platform-created model of a checkerboard calibration target on a rigid plate with orientation markers and a tilting stand.');
}

export function lidar(): SceneModel {
    const b = new Builder('2D/3D lidar');
    b.add('ld-base', 'Base housing', 'Holds the motor, electronics and connector.', lathe([[0, -0.4], [0.42, -0.4], [0.44, -0.36], [0.44, 0], [0, 0]], 64), 'black-plastic', { ex: [0, -0.4, 0] });
    b.add('ld-window', 'Optical window', 'Clear band the laser looks out through all the way round.', lathe([[0.38, 0], [0.4, 0], [0.4, 0.3], [0.38, 0.3]], 64), 'glass-dark', { ex: [0, 0.2, 0] });
    b.add('ld-cap', 'Top cap', 'Closes the rotating head.', lathe([[0, 0.3], [0.42, 0.3], [0.42, 0.36], [0.3, 0.42], [0, 0.42]], 64), 'black-plastic', { ex: [0, 0.6, 0] });
    b.add('ld-rotor', 'Rotating optical head', 'Spins the laser and receiver to scan the surroundings.', cyl(0.3, 0.26, 40), 'alu-dark', { at: [0, 0.15, 0], behaviour: 'rotating', ex: [0, 0.35, 0] });
    b.add('ld-laser', 'Laser emitter', 'Sends short infrared pulses.', box(0.1, 0.06, 0.08), 'led-red', { at: [0.25, 0.2, 0], parent: 'ld-rotor' });
    b.add('ld-receiver', 'Receiver lens', 'Catches the reflection; the time of flight gives the distance.', cyl(0.07, 0.04, 24), 'glass-dark', { at: [0.27, 0.1, 0], rot: [0, 0, 90], parent: 'ld-rotor' });
    b.add('ld-motor', 'Spindle motor', 'Turns the head at constant speed.', cyl(0.15, 0.2, 32), 'steel', { at: [0, -0.15, 0], ex: [0, -0.8, 0] });
    b.add('ld-board', 'Timing board', 'Measures the pulse times and builds the scan.', ext(circ(0.38, 48), 0.03), 'pcb-green', { at: [0, -0.32, 0], ex: [0, -1.0, 0] });
    roundConnector(b, 'ld-conn', [0, -0.4, 0.3], [180, 0, 0], 0.8, { label: 'Ethernet and power connector' });
    boltCircle(b, 'ld-foot', 3, 0.35, -0.42, 0.03);
    return b.model('Platform-created model of a spinning time-of-flight lidar: base, window band, cap, rotating head with laser and receiver, spindle motor, timing board and connector.');
}

export function ultrasonicSensor(): SceneModel {
    const b = new Builder('Ultrasonic distance sensor (M30)', [0, 0, -90]);
    b.add('us-barrel', 'Threaded barrel', 'M30 barrel for mounting with two nuts.', lathe(threadProfile(0.28, 0.3, 1.2, 0.08), 48), 'brass');
    b.add('us-transducer', 'Piezo transducer', 'Sends ultrasonic pulses and listens for the echo; distance comes from the echo time.', lathe([[0, 0.6], [0.26, 0.6], [0.26, 0.68], [0, 0.66]], 48), 'foam', { ex: [0, 0.5, 0] });
    b.add('us-ring', 'Damping ring', 'Decouples the transducer from the barrel.', tube(0.3, 0.26, 0.06, 48), 'rubber', { at: [0, 0.62, 0], ex: [0, 0.5, 0] });
    b.add('us-board', 'Echo evaluation board', 'Measures the echo time and converts it to a distance or switching output.', box(0.3, 0.7, 0.03), 'pcb-green', { at: [0, 0.05, 0], ex: [0.6, 0, 0] });
    for (const [k, y] of [['f', 0.32], ['r', -0.32]] as const) b.add(`us-nut-${k}`, 'Lock nut', 'Clamps the sensor in its bracket.', ext(circ(0.4, 6), 0.08, [circ(0.3, 32)]), 'steel', { at: [0, y, 0], ex: [0, y > 0 ? 0.3 : -0.3, 0] });
    b.add('us-end', 'Rear cap with buttons', 'Teach buttons set the switching distances.', lathe([[0, -0.6], [0.28, -0.6], [0.26, -0.72], [0, -0.72]], 40), 'black-plastic');
    ledColumn(b, 'us-led', ['led-green', 'led-amber'], [0.12, -0.73, 0], 0.08, { across: false });
    roundConnector(b, 'us-conn', [0, -0.9, 0], [180, 0, 0], 1.0, { label: 'M12 connector' });
    b.add('us-cone', 'Sound cone (teaching aid)', 'Shows how the sound spreads; objects inside it are detected.', cyl(0.05, 1.2, 32, 0.45), 'glass-clear', { at: [0, 1.3, 0] });
    return b.model('Platform-created model of an M30 ultrasonic sensor: threaded barrel, piezo transducer, damping ring, board, nuts, teach buttons, LEDs and connector, with the sound cone drawn as a teaching aid.');
}

export function imu(): SceneModel {
    const b = new Builder('Inertial measurement unit');
    b.add('imu-case', 'Sealed case', 'Aluminium case with mounting flanges; its axes are marked on the lid.', ext(rr(0.9, 0.9, 0.08), 0.45, [], 0.02), 'alu');
    b.add('imu-lid', 'Lid (see-through)', 'Drawn see-through to show the sensor board.', box(0.86, 0.02, 0.86), 'housing-see-through', { at: [0, 0.24, 0], ex: [0, 0.6, 0] });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.add(`imu-flange-${x}-${z}`, 'Mounting ear', 'Bolts the unit rigidly to the robot.', ext(rr(0.18, 0.18, 0.05), 0.06, [circ(0.035, 16)]), 'alu', { at: [x * 0.5, -0.2, z * 0.5] });
    b.add('imu-board', 'Sensor board', 'Carries the MEMS sensors and the processor.', box(0.8, 0.03, 0.8), 'pcb-green', { at: [0, 0, 0], ex: [0, 0.3, 0] });
    b.add('imu-gyro', 'Three-axis gyroscope', 'Measures rotation rates.', box(0.14, 0.03, 0.14), 'black-plastic', { at: [-0.2, 0.03, 0.15], behaviour: 'sensor', ex: [0, 0.35, 0] });
    b.add('imu-accel', 'Three-axis accelerometer', 'Measures acceleration and the direction of gravity.', box(0.12, 0.03, 0.12), 'black-plastic', { at: [0.2, 0.03, 0.15], behaviour: 'sensor', ex: [0, 0.35, 0] });
    b.add('imu-mcu', 'Fusion processor', 'Combines the sensors into orientation and motion data.', box(0.18, 0.03, 0.18), 'black-plastic', { at: [0, 0.03, -0.2], ex: [0, 0.35, 0] });
    b.add('imu-axis-x', 'X axis marking (teaching aid)', 'Measurement axes are marked on the case.', rod([0, 0.26, 0], [0.6, 0.26, 0], 0.015), 'red-plastic');
    b.add('imu-axis-z', 'Z axis marking (teaching aid)', 'Measurement axes are marked on the case.', rod([0, 0.26, 0], [0, 0.26, 0.6], 0.015), 'blue-plastic');
    b.add('imu-axis-y', 'Y axis marking (teaching aid)', 'Measurement axes are marked on the case.', rod([0, 0.26, 0], [0, 0.8, 0], 0.015), 'green-plastic');
    roundConnector(b, 'imu-conn', [0.47, 0, 0], [0, 0, -90], 0.8, { label: 'Data and power connector' });
    return b.model('Platform-created model of a ruggedised IMU: case, see-through lid, sensor board with gyroscope, accelerometer and fusion processor, mounting ears, connector and axis markings.');
}

export function loadCell(): SceneModel {
    const b = new Builder('Single-point load cell');
    b.add('lc-body', 'Aluminium spring element', 'Bends very slightly under load; the holes concentrate the strain where the gauges are.', ext([...rr(1.6, 0.4, 0.02)], 0.4, [circ(0.12, 32, -0.18, 0), circ(0.12, 32, 0.18, 0), rr(0.36, 0.1, 0.01)]), 'alu', { rot: [90, 0, 0] });
    for (const x of [-0.18, 0.18]) for (const y of [0.2, -0.2]) b.add(`lc-gauge-${x}-${y}`, 'Strain gauge', 'Its resistance changes as it stretches; four gauges form a Wheatstone bridge.', box(0.12, 0.005, 0.1), 'winding-copper', { at: [x, y + (y > 0 ? 0.003 : -0.003), 0], behaviour: 'sensor', ex: [0, y > 0 ? 0.3 : -0.3, 0] });
    b.add('lc-potting', 'Protective potting', 'Covers the gauges against moisture.', box(0.6, 0.02, 0.36), 'rubber', { at: [0, 0.215, 0], ex: [0, 0.5, 0] });
    for (const [k, x] of [['fixed', -0.65], ['load', 0.65]] as const) for (const z of [-0.1, 0.1]) b.add(`lc-bolt-${k}-${z}`, k === 'fixed' ? 'Fixing bolt' : 'Load platform bolt', k === 'fixed' ? 'Fixes one end to the frame.' : 'The load acts on this end.', cyl(0.035, 0.5, 16), 'steel', { at: [x, 0, z] });
    b.add('lc-platform', 'Weighing platform (for reference)', 'The load sits here.', box(1.2, 0.05, 1.0), 'steel', { at: [0.65, 0.5, 0], ex: [0, 0.6, 0] });
    b.add('lc-base', 'Base frame (for reference)', 'Fixed structure.', box(0.6, 0.06, 0.6), 'steel-dark', { at: [-0.65, -0.48, 0] });
    cable(b, 'lc-cable', [-0.8, 0.05, 0], [-1.4, 0.0, 0.2], 0.03, { label: 'Shielded 4- or 6-wire cable' });
    return b.model('Platform-created model of a single-point bending-beam load cell: spring element, strain gauges, potting, bolts and cable, with the platform and frame it sits between.');
}

export function forceTorqueSensor(): SceneModel {
    const b = new Builder('Six-axis force/torque sensor');
    b.add('ft-tool-plate', 'Tool-side plate', 'The gripper bolts here; all forces on the tool pass through the sensor.', lathe([[0, 0.12], [0.55, 0.12], [0.55, 0.26], [0, 0.26]], 72), 'alu', { ex: [0, 0.6, 0] });
    boltCircle(b, 'ft-tool-screw', 6, 0.42, 0.28, 0.03, { ex: [0, 0.6, 0] });
    b.add('ft-pin', 'Locating pin', 'Aligns the tool.', cyl(0.035, 0.08, 16), 'steel', { at: [0.3, 0.3, 0], ex: [0, 0.6, 0] });
    b.add('ft-robot-plate', 'Robot-side plate', 'Bolts to the robot flange.', lathe([[0, -0.26], [0.55, -0.26], [0.55, -0.12], [0, -0.12]], 72), 'alu', { ex: [0, -0.6, 0] });
    b.add('ft-body', 'Measuring body (see-through)', 'Housing of the strain-gauged spokes.', tube(0.56, 0.5, 0.24, 72), 'housing-see-through');
    b.add('ft-hub', 'Central hub', 'Spokes join the hub to the outer ring.', cyl(0.16, 0.22, 40), 'steel', { ex: [0, 0, 0] });
    for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * 180;
        b.add(`ft-spoke-${i + 1}`, `Spoke pair ${i + 1}`, 'Strain-gauged spokes: from the six bridge signals the electronics compute three forces and three torques.', box(0.9, 0.1, 0.08), 'steel', { rot: [0, a, 0], ex: [0, 0, 0] });
        for (const s of [-1, 1]) b.add(`ft-gauge-${i}-${s}`, 'Strain gauge', 'Measures the bending of the spoke.', box(0.1, 0.005, 0.06), 'winding-copper', { at: [s * 0.3 * Math.cos((a * Math.PI) / 180), 0.053, -s * 0.3 * Math.sin((a * Math.PI) / 180)], rot: [0, a, 0], behaviour: 'sensor' });
    }
    b.add('ft-board', 'Signal board', 'Amplifies and digitises the bridge signals.', box(0.2, 0.02, 0.12), 'pcb-green', { at: [0, 0, 0.36], ex: [0, 0, 0.5] });
    roundConnector(b, 'ft-conn', [0.56, 0, 0], [0, 0, -90], 0.8, { label: 'Signal and power connector' });
    return b.model('Platform-created model of a six-axis force/torque sensor: tool and robot plates, see-through measuring body, hub with three strain-gauged spoke pairs, board and connector.');
}

export function jointTorqueSensor(): SceneModel {
    const b = new Builder('Joint torque sensor (hollow)');
    b.add('jt-outer', 'Outer flange', 'Bolts to the joint output.', tube(0.75, 0.6, 0.18, 96), 'alu', { labelled: true });
    boltCircle(b, 'jt-outer-screw', 12, 0.68, 0.1, 0.025);
    b.add('jt-inner', 'Inner flange', 'Bolts to the next arm link; the torque passes through the spokes.', tube(0.35, 0.22, 0.18, 72), 'alu', { ex: [0, 0.5, 0] });
    boltCircle(b, 'jt-inner-screw', 8, 0.29, 0.1, 0.02, { ex: [0, 0.5, 0] });
    for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * 360 + 45;
        const rad = (a * Math.PI) / 180;
        b.add(`jt-spoke-${i + 1}`, `Measuring spoke ${i + 1}`, 'Thin spoke that shears slightly under torque.', box(0.27, 0.16, 0.06), 'alu', { at: [0.475 * Math.cos(rad), 0, -0.475 * Math.sin(rad)], rot: [0, a, 0] });
        b.add(`jt-gauge-${i + 1}`, 'Strain gauge', 'Measures the shear in the spoke; together they give the joint torque.', box(0.1, 0.005, 0.04), 'winding-copper', { at: [0.475 * Math.cos(rad), 0.083, -0.475 * Math.sin(rad)], rot: [0, a, 0], behaviour: 'sensor' });
    }
    b.add('jt-board', 'Bridge electronics', 'Amplifies the signal on the sensor itself.', ext(rr(0.3, 0.12, 0.02), 0.02), 'pcb-green', { at: [0, 0.1, -0.48], ex: [0, 0.4, 0] });
    b.add('jt-cable', 'Signal cable', 'To the joint electronics.', rod([0, 0.1, -0.55], [0, 0.1, -1.0], 0.025), 'rubber');
    return b.model('Platform-created model of a hollow spoke-type joint torque sensor: outer and inner flanges, four measuring spokes with strain gauges, bridge electronics and cable.');
}

export function tactileSensor(): SceneModel {
    const b = new Builder('Tactile sensor pad on a fingertip');
    b.add('ts-finger', 'Gripper fingertip (for reference)', 'The pad is fitted to the inside of a gripper finger.', ext(rr(0.5, 0.4, 0.08), 1.2, [], 0.02), 'alu-dark', { at: [0, 0, -0.25] });
    b.add('ts-skin', 'Elastomer skin', 'Soft outer layer that grips and spreads the contact force.', ext(rr(0.48, 0.1, 0.04), 1.0, [], 0.02), 'rubber', { at: [0, 0.05, 0.03], ex: [0, 0, 0.6] });
    for (let i = 0; i < 4; i += 1) for (let j = 0; j < 8; j += 1) b.add(`ts-taxel-${i}-${j}`, 'Sensing element (taxel)', 'Each element measures the pressure on its spot; together they map the contact.', box(0.08, 0.08, 0.02), (i + j) % 3 ? 'pcb-green' : 'led-amber', { at: [-0.15 + i * 0.1, -0.3 + j * 0.1 + 0.05, -0.03], behaviour: 'sensor', ex: [0, 0, 0.35] });
    b.add('ts-flex', 'Flexible circuit', 'Carries the element signals to the reader.', box(0.12, 0.6, 0.01), 'winding-copper', { at: [0, -0.8, -0.05], ex: [0, -0.3, 0] });
    b.add('ts-reader', 'Readout chip', 'Scans the elements and sends the pressure map.', box(0.16, 0.12, 0.03), 'black-plastic', { at: [0, -1.1, -0.05], ex: [0, -0.3, 0] });
    b.add('ts-object', 'Grasped object (for reference)', 'What the finger is holding.', sphere(0.25), 'grey-plastic', { at: [0, 0.1, 0.32], ex: [0, 0, 1.0] });
    return b.model('Platform-created model of a tactile sensor pad: elastomer skin over a grid of sensing elements, flexible circuit and readout chip, on a gripper fingertip.');
}

