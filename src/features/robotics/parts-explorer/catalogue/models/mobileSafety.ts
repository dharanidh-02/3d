/**
 * Parts Explorer 3D models: mobile-robot components and safety devices.
 */

import type { SceneModel } from '../../../product-teardowns/module/scene';
import { Builder, box, cable, circ, cyl, dinModule, ext, finBank, ledColumn, lathe, rod, roundConnector, rr, torus, tube, type P2 } from './kit';

/* ---------------- Mobile robotics ---------------- */

export function batteryAndBms(): SceneModel {
    const b = new Builder('Lithium-ion battery pack with BMS');
    b.add('bat-case', 'Pack enclosure (see-through)', 'Steel enclosure; drawn see-through to show the cells.', ext(rr(2.0, 1.0, 0.05), 0.7, [], 0.02), 'housing-see-through');
    for (let i = 0; i < 8; i += 1) for (let j = 0; j < 4; j += 1) b.add(`bat-cell-${i}-${j}`, 'Cell', 'Cylindrical lithium-ion cell; cells in series set the voltage, in parallel the capacity.', cyl(0.09, 0.55, 24), 'cell-wrap', { at: [-0.84 + i * 0.24, -0.04, -0.33 + j * 0.22], ex: [0, 0, 0] });
    for (let i = 0; i < 8; i += 1) b.add(`bat-busbar-${i + 1}`, 'Cell connector strip', 'Nickel strip welded to the cell ends.', box(0.2, 0.01, 0.9), 'steel', { at: [-0.84 + i * 0.24, 0.24, 0], ex: [0, 0.3, 0] });
    b.add('bat-bms', 'Battery management board', 'Measures every cell voltage and temperature, balances the cells and opens the output on a fault.', box(1.4, 0.03, 0.7), 'pcb-green', { at: [0, 0.3, 0], ex: [0, 0.7, 0] });
    b.add('bat-mosfet', 'Protection switches', 'MOSFETs that disconnect the pack on over-current or a cell fault.', box(0.3, 0.05, 0.15), 'black-plastic', { at: [0.45, 0.34, 0.2], ex: [0, 0.7, 0] });
    b.add('bat-fuse', 'Main fuse', 'Last protection against a short circuit.', box(0.2, 0.08, 0.08), 'red-plastic', { at: [0.8, 0.3, -0.3], ex: [0, 0.7, 0] });
    b.add('bat-lid', 'Lid', 'Bolted lid.', box(2.0, 0.03, 1.0), 'chassis-paint', { at: [0, 0.37, 0], ex: [0, 1.1, 0] });
    for (const [k, z, m] of [['pos', 0.2, 'red-plastic'], ['neg', -0.2, 'black-plastic']] as const) b.add(`bat-term-${k}`, k === 'pos' ? 'Positive terminal' : 'Negative terminal', 'High-current output to the robot.', cyl(0.07, 0.12, 24), m, { at: [1.05, 0.1, z], rot: [0, 0, 90] });
    roundConnector(b, 'bat-comm', [1.0, 0.1, 0], [0, 0, -90], 0.7, { label: 'BMS communication connector' });
    ledColumn(b, 'bat-soc', ['led-green', 'led-green', 'led-green', 'led-amber'], [1.01, -0.05, -0.15], 0.1, { across: false });
    return b.model('Platform-created model of a mobile-robot lithium-ion pack: see-through enclosure, cells, connector strips, BMS board, protection switches, fuse, terminals and state-of-charge LEDs.', ['The cell count and layout are illustrative, not a particular pack’s configuration.']);
}

export function chargingDock(): SceneModel {
    const b = new Builder('Automatic charging dock');
    b.add('cd-base', 'Floor plate', 'Bolted to the floor so the dock does not move when the robot docks.', box(1.4, 0.05, 1.0), 'steel-dark', { at: [0, -0.6, 0] });
    b.add('cd-tower', 'Charger housing', 'Holds the charger electronics.', ext(rr(1.2, 0.5, 0.06), 1.1, [], 0.02), 'light-plastic', { at: [0, 0, -0.25], labelled: true });
    b.add('cd-front', 'Front fascia', 'Carries the contacts and the docking target.', box(1.1, 0.6, 0.04), 'grey-plastic', { at: [0, -0.15, 0.02] });
    for (const x of [-0.25, 0.25]) b.add(`cd-contact-${x}`, 'Spring-loaded contact', 'Touches the robot’s charging plates; live only when a robot is detected.', box(0.16, 0.05, 0.12), 'brass', { at: [x, -0.35, 0.1], ex: [0, 0, 0.5] });
    b.add('cd-target', 'Docking target', 'Reflective shape the robot’s scanner uses to line up.', ext([[-0.3, 0], [0, 0.12], [0.3, 0]], 0.2), 'checker-white', { at: [0, 0.05, 0.05], rot: [-90, 0, 0] });
    b.add('cd-ir', 'IR beacon', 'Guides the robot in for the last part of the approach.', cyl(0.05, 0.03, 16), 'led-red', { at: [0, 0.3, 0.04], rot: [90, 0, 0], behaviour: 'indicator' });
    ledColumn(b, 'cd-led', ['led-green', 'led-amber', 'led-red'], [-0.3, 0.42, 0.04], 0.15, { across: true });
    b.add('cd-charger', 'Charger module', 'Converts mains power to the battery charging current.', box(0.9, 0.6, 0.3), 'alu', { at: [0, 0.05, -0.25], ex: [0, 0, -0.8] });
    finBank(b, 'cd-fin', 8, 0.9, 0.5, 0.1, [0, 0.05, -0.55], { material: 'alu-dark' });
    cable(b, 'cd-mains', [0.5, -0.5, -0.45], [1.0, -0.6, -0.8], 0.03, { label: 'Mains supply cable' });
    return b.model('Platform-created model of an automatic charging dock: floor plate, housing, spring contacts, docking target, IR beacon, status LEDs and charger module.');
}

export function dcDcConverter(): SceneModel {
    const b = new Builder('DC-DC converter');
    b.add('dc-case', 'Finned case', 'Potted metal case: the fins spread the heat.', ext(rr(1.0, 0.8, 0.04), 0.3, [], 0.01), 'alu');
    finBank(b, 'dc-fin', 10, 0.9, 0.25, 0.7, [0, 0.27, 0], { material: 'alu', axis: 'x' });
    for (const [x, z] of [[-0.55, -0.3], [0.55, 0.3], [-0.55, 0.3], [0.55, -0.3]]) b.add(`dc-ear-${x}-${z}`, 'Mounting ear', 'Screws the converter to the chassis.', ext(rr(0.14, 0.14, 0.04), 0.05, [circ(0.03, 16)]), 'alu', { at: [x, -0.13, z] });
    b.add('dc-board', 'Converter board', 'Switching stage, transformer and output regulation.', box(0.9, 0.03, 0.7), 'pcb-green', { at: [0, 0.0, 0], ex: [0, 0.9, 0] });
    b.add('dc-transformer', 'Isolation transformer', 'Separates the input and output.', box(0.25, 0.12, 0.25), 'winding-copper', { at: [0.1, 0.08, 0], ex: [0, 1.0, 0] });
    b.add('dc-inductor', 'Output inductor', 'Smooths the output current.', tube(0.08, 0.04, 0.08, 24), 'winding-copper', { at: [-0.25, 0.08, 0.15], ex: [0, 1.0, 0] });
    for (const [k, x, m, label] of [['in', -0.52, 'red-plastic', 'Input wires (battery voltage)'], ['out', 0.52, 'blue-plastic', 'Output wires (24 V / 12 V / 5 V)']] as const) b.add(`dc-${k}`, label, k === 'in' ? 'From the battery.' : 'To the controller and sensors.', rod([x, 0, 0], [x + (x > 0 ? 0.5 : -0.5), 0, 0.1], 0.025), m);
    return b.model('Platform-created model of a chassis-mount isolated DC-DC converter: finned case, mounting ears, board, transformer, inductor and input/output leads.');
}

export function fleetManager(): SceneModel {
    const b = new Builder('Fleet manager server and wireless network');
    b.add('fm-server', 'Server (runs the fleet software)', 'The fleet manager is software: it assigns jobs, plans traffic and tracks every robot. Drawn here is the server it runs on.', ext(rr(1.6, 1.4, 0.04), 0.35, [], 0.01), 'black-plastic', { labelled: true });
    b.add('fm-bezel', 'Front bezel', 'Drive bays and status lights.', box(1.56, 0.32, 0.02), 'grey-plastic', { at: [0, 0, 0.71] });
    for (let i = 0; i < 6; i += 1) b.add(`fm-drive-${i + 1}`, 'Drive bay', 'Storage for maps, job logs and robot data.', box(0.2, 0.08, 0.02), 'alu-dark', { at: [-0.6 + i * 0.22, 0.05, 0.725] });
    ledColumn(b, 'fm-led', ['led-green', 'led-blue'], [0.65, -0.06, 0.725], 0.08, { across: true });
    b.add('fm-ap', 'Wireless access point', 'Robots reach the fleet manager over Wi-Fi.', ext(circ(0.35, 48), 0.08), 'light-plastic', { at: [0, 1.0, 0], ex: [0, 0.4, 0] });
    b.add('fm-ap-led', 'Access point LED', 'Radio status.', cyl(0.04, 0.01, 16), 'led-blue', { at: [0, 1.045, 0], behaviour: 'indicator', ex: [0, 0.4, 0] });
    b.add('fm-cable', 'Network cable', 'Links the access point and the server.', rod([0, 0.18, -0.3], [0, 0.96, 0], 0.025), 'blue-plastic');
    b.add('fm-robot', 'Mobile robot (for reference)', 'One robot of the fleet.', box(0.6, 0.18, 0.4), 'chassis-paint', { at: [1.3, 0.7, 0.6], ex: [0.4, 0, 0] });
    b.add('fm-link', 'Radio link (teaching aid)', 'Jobs and positions are exchanged continuously.', rod([0.25, 0.98, 0.1], [1.2, 0.8, 0.55], 0.01), 'led-blue');
    return b.model('Platform-created picture of what a fleet manager runs on: a server and a wireless access point, with one robot. The fleet manager itself is software and has no shape of its own.');
}

export function mobileRobotController(): SceneModel {
    const b = new Builder('Mobile robot controller');
    b.add('mc-case', 'Rugged case', 'Vibration-resistant case inside the robot chassis.', ext(rr(1.4, 0.9, 0.05), 0.4, [], 0.015), 'alu-dark');
    finBank(b, 'mc-fin', 12, 1.3, 0.14, 0.8, [0, 0.27, 0], { material: 'alu-dark', axis: 'x' });
    b.add('mc-board', 'Compute board', 'Runs localisation, path planning and the motor control loops.', box(1.2, 0.03, 0.75), 'pcb-green', { ex: [0, 0.9, 0] });
    b.add('mc-cpu', 'Processor module', 'Main processor with heat spreader.', box(0.3, 0.05, 0.3), 'steel', { at: [-0.2, 0.05, 0], ex: [0, 1.0, 0] });
    b.add('mc-safety', 'Safety controller', 'Separate channel that watches speed and the safety fields.', box(0.2, 0.04, 0.2), 'yellow-plastic', { at: [0.3, 0.05, 0.15], ex: [0, 1.0, 0] });
    b.add('mc-front', 'Connector panel', 'Sensor, motor and network connections.', box(1.36, 0.36, 0.02), 'black-plastic', { at: [0, 0, 0.46] });
    for (let i = 0; i < 3; i += 1) b.add(`mc-eth-${i + 1}`, 'Ethernet port', 'Lidar, cameras and network.', box(0.14, 0.12, 0.06), 'connector-metal', { at: [-0.5 + i * 0.18, 0, 0.48] });
    for (let i = 0; i < 2; i += 1) roundConnector(b, `mc-motor-${i + 1}`, [0.15 + i * 0.25, 0, 0.47], [90, 0, 0], 0.8, { label: `Drive motor connector ${i + 1}` });
    b.add('mc-power', 'Power input', 'From the DC-DC converter.', box(0.16, 0.1, 0.08), 'green-plastic', { at: [0.58, 0, 0.48] });
    b.add('mc-antenna', 'Wi-Fi antenna', 'Link to the fleet manager.', cyl(0.025, 0.4, 12), 'black-plastic', { at: [0.6, 0.4, -0.35] });
    return b.model('Platform-created model of a mobile robot controller: rugged finned case, compute board with processor and safety controller, connector panel and antenna.');
}

export function navigationSensors(): SceneModel {
    const b = new Builder('AMR navigation sensor set');
    b.add('ns-chassis', 'Robot chassis corner (for reference)', 'Shows where the sensors sit on a robot.', box(1.6, 0.4, 1.0), 'chassis-paint', { at: [0, -0.3, 0] });
    b.add('ns-scanner', 'Front safety laser scanner', 'Measures distances in a plane for mapping, localisation and protective fields.', lathe([[0, 0], [0.18, 0], [0.18, 0.12], [0.16, 0.3], [0, 0.3]], 40), 'yellow-plastic', { at: [0.7, -0.1, 0.35], ex: [0.4, 0, 0.3] });
    b.add('ns-scanner-window', 'Scanner window', 'The laser looks out through it.', tube(0.17, 0.15, 0.1, 40), 'glass-dark', { at: [0.7, 0.05, 0.35], ex: [0.4, 0, 0.3] });
    b.add('ns-camera', '3D depth camera', 'Sees obstacles above and below the scan plane.', box(0.4, 0.1, 0.1), 'black-plastic', { at: [0.81, 0.0, -0.1], ex: [0.5, 0.2, 0] });
    for (const x of [-0.12, 0.12]) b.add(`ns-cam-lens-${x}`, 'Depth camera lens', 'Stereo pair.', cyl(0.035, 0.02, 20), 'glass-dark', { at: [0.86, 0.0, -0.1 + x], rot: [0, 0, 90], ex: [0.5, 0.2, 0] });
    b.add('ns-imu', 'IMU', 'Measures turning and acceleration between scans.', box(0.12, 0.05, 0.12), 'alu', { at: [0, -0.08, 0], ex: [0, 0.5, 0] });
    for (const z of [-0.3, 0.3]) b.add(`ns-ultra-${z}`, 'Ultrasonic sensor', 'Sees glass and low obstacles the laser can miss.', cyl(0.06, 0.06, 24), 'foam', { at: [0.81, -0.35, z], rot: [0, 0, 90], ex: [0.4, 0, 0] });
    b.add('ns-floor', 'Floor marker reader', 'Camera that reads codes on the floor at stations.', box(0.2, 0.05, 0.2), 'black-plastic', { at: [-0.4, -0.52, 0], ex: [0, -0.4, 0] });
    b.add('ns-scan-plane', 'Scan plane (teaching aid)', 'Horizontal plane in which the scanner measures.', cyl(1.2, 0.005, 64), 'glass-clear', { at: [0.7, 0.07, 0.35] });
    return b.model('Platform-created model of the navigation sensors on a mobile robot corner: safety laser scanner, 3D depth camera, IMU, ultrasonic sensors and floor marker reader, with the scan plane drawn.');
}

/* ---------------- Safety devices ---------------- */

export function emergencyStop(): SceneModel {
    const b = new Builder('Emergency stop push button');
    b.add('es-enclosure', 'Yellow enclosure', 'Surface-mounted yellow box marks the device as an emergency stop.', ext(rr(0.8, 0.8, 0.08), 0.6, [], 0.03), 'yellow-plastic', { at: [0, -0.3, 0], labelled: true });
    b.add('es-collar', 'Guard collar', 'Shrouds the button against accidental operation while keeping it easy to strike.', tube(0.3, 0.26, 0.12, 48), 'yellow-plastic', { at: [0, 0.06, 0] });
    b.add('es-mushroom', 'Red mushroom head', 'Pressing it latches the contacts open; turn to release.', lathe([[0, 0], [0.12, 0], [0.12, 0.1], [0.26, 0.14], [0.27, 0.2], [0.22, 0.26], [0, 0.28]], 48), 'red-plastic', { at: [0, 0.02, 0], behaviour: 'actuator', ex: [0, 0.6, 0] });
    b.add('es-ring', 'Status ring', 'Shows the latched state (option).', torus(0.28, 0.012), 'led-red', { at: [0, 0.03, 0], rot: [90, 0, 0], ex: [0, 0.3, 0] });
    b.add('es-latch', 'Latching mechanism', 'Holds the button down until it is released deliberately.', cyl(0.1, 0.2, 24), 'black-plastic', { at: [0, -0.1, 0], ex: [0, 0, 0.8] });
    for (const [k, x] of [['1', -0.15], ['2', 0.15]] as const) b.add(`es-nc-${k}`, `NC contact block ${k}`, 'Positive-opening contacts: pressing the button forces them open, even if welded.', box(0.22, 0.3, 0.35), 'grey-plastic', { at: [x, -0.32, 0], ex: [x * 3, 0, 0.9] });
    b.add('es-gland', 'Cable entry', 'Cable into the enclosure.', cyl(0.08, 0.1, 24), 'black-plastic', { at: [0, -0.62, 0] });
    return b.model('Platform-created model of an emergency stop station: yellow enclosure, guard collar, red latching mushroom head, status ring, latch mechanism and two positive-opening NC contact blocks.');
}

export function enablingSwitch(): SceneModel {
    const b = new Builder('Three-position enabling switch');
    b.add('en-grip', 'Hand grip', 'Held in the hand while teaching.', lathe([[0, -0.9], [0.17, -0.9], [0.2, -0.6], [0.19, 0.4], [0.16, 0.6], [0, 0.62]], 48), 'black-plastic', { labelled: true });
    b.add('en-trigger', 'Enabling trigger', 'Off when released, enable in the middle, off again when squeezed hard (panic).', ext([[0, 0], [0.12, 0.03], [0.14, 0.4], [0.12, 0.8], [0, 0.82]], 0.2, [], 0.01), 'yellow-plastic', { at: [0.16, -0.5, -0.1], behaviour: 'actuator', ex: [0.5, 0, 0] });
    b.add('en-contacts', 'Three-position contact block', 'Two independent channels that both must agree.', box(0.12, 0.4, 0.18), 'grey-plastic', { at: [0.05, -0.1, 0], ex: [0, 0, 0.8] });
    b.add('en-spring', 'Trigger spring', 'Returns the trigger to off.', tube(0.04, 0.03, 0.2, 16), 'steel', { at: [0.12, -0.25, 0], rot: [0, 0, 90], ex: [0.3, 0, 0.6] });
    b.add('en-button', 'Top push button', 'Optional extra button, for example to confirm a point.', cyl(0.06, 0.05, 24), 'green-plastic', { at: [0, 0.63, 0] });
    cable(b, 'en-cable', [0, -0.9, 0], [0, -1.6, 0.2], 0.04);
    return b.model('Platform-created model of a hand-held three-position enabling switch: grip, yellow trigger, two-channel contact block, spring, top button and cable.');
}

export function safetyInterlock(): SceneModel {
    const b = new Builder('Guard-locking safety interlock');
    b.add('si-body', 'Interlock body', 'Fixed to the guard frame; it detects the actuator and can lock it.', ext(rr(0.4, 0.4, 0.05), 1.2, [], 0.015), 'yellow-plastic', { labelled: true });
    b.add('si-head', 'Actuator head', 'Entry slot for the actuator; can be turned for different approach directions.', box(0.42, 0.3, 0.42), 'black-plastic', { at: [0, 0.75, 0] });
    b.add('si-solenoid', 'Locking solenoid', 'Holds the bolt so the guard stays locked until the machine is safe.', cyl(0.12, 0.45, 24), 'winding-copper', { at: [0, 0.15, 0], ex: [0, 0, 0.8] });
    b.add('si-bolt', 'Locking bolt', 'Engages the actuator.', box(0.08, 0.2, 0.08), 'steel', { at: [0, 0.6, 0], ex: [0, 0, 0.8] });
    b.add('si-contacts', 'Safety contacts', 'Two channels: door closed and door locked.', box(0.3, 0.3, 0.2), 'grey-plastic', { at: [0, -0.3, 0], ex: [0, 0, 0.9] });
    ledColumn(b, 'si-led', ['led-green', 'led-amber'], [0, 0.3, 0.21], 0.1);
    b.add('si-release', 'Escape release', 'Lets someone trapped inside open the lock.', cyl(0.06, 0.06, 20), 'red-plastic', { at: [0, -0.1, 0.22], rot: [90, 0, 0] });
    roundConnector(b, 'si-conn', [0, -0.6, 0], [180, 0, 0], 0.9, { label: 'M12 connector' });
    b.add('si-actuator', 'Coded actuator (on the door)', 'Tongue mounted on the moving guard; coding stops simple defeat.', ext([[-0.06, 0], [0.06, 0], [0.06, 0.4], [0.03, 0.46], [-0.03, 0.46], [-0.06, 0.4]], 0.1), 'steel', { at: [0, 0.75, 0.5], rot: [-90, 0, 0], ex: [0, 0, 0.6] });
    b.add('si-actuator-plate', 'Actuator mounting plate', 'Bolted to the door.', box(0.3, 0.1, 0.06), 'steel-dark', { at: [0, 0.75, 0.97], ex: [0, 0, 0.6] });
    b.add('si-door', 'Guard door edge (for reference)', 'The moving guard.', box(0.8, 1.6, 0.05), 'mesh-dark', { at: [0.2, 0.2, 1.03], ex: [0, 0, 0.6] });
    return b.model('Platform-created model of a guard-locking interlock: body, head, locking solenoid and bolt, contacts, LEDs, escape release, connector and the coded actuator on the guard door.');
}

export function safetyLaserScanner(): SceneModel {
    const b = new Builder('Safety laser scanner');
    b.add('sl-base', 'Base with system plug', 'The plug keeps the configuration when the scanner is swapped.', ext(rr(0.8, 0.8, 0.06), 0.5, [], 0.02), 'yellow-plastic', { at: [0, -0.25, 0], labelled: true });
    b.add('sl-hood', 'Optics hood', 'Holds the window.', lathe([[0, 0], [0.36, 0], [0.36, 0.08], [0, 0.08]], 64), 'black-plastic', { at: [0, 0.38, 0], ex: [0, 0.5, 0] });
    b.add('sl-window', 'Optics window', 'Monitored for dirt; a dirty window stops the machine.', lathe([[0.33, 0], [0.36, 0], [0.36, 0.38], [0.33, 0.38]], 64), 'glass-dark', { ex: [0, 0.25, 0] });
    b.add('sl-mirror', 'Rotating mirror', 'Sweeps the laser round the scan field.', cyl(0.2, 0.25, 32), 'steel', { at: [0, 0.18, 0], behaviour: 'rotating', ex: [0, 0.35, 0] });
    b.add('sl-display', 'Status display', 'Shows field status and diagnostics.', box(0.3, 0.12, 0.01), 'screen-on', { at: [0, -0.15, 0.41], behaviour: 'indicator' });
    ledColumn(b, 'sl-led', ['led-red', 'led-green', 'led-amber'], [-0.25, -0.05, 0.41], 0.08);
    b.add('sl-plug', 'System plug', 'Holds the wiring and the saved configuration.', box(0.5, 0.18, 0.3), 'black-plastic', { at: [0, -0.48, -0.25], ex: [0, -0.4, 0] });
    b.add('sl-field', 'Protective field (teaching aid)', 'Anyone entering this zone stops the machine.', ext([[0, 0], ...[...Array(17)].map((_, i) => { const a = (-135 + i * 16.875) * (Math.PI / 180); return [1.4 * Math.sin(a), 1.4 * Math.cos(a)] as P2; })], 0.005), 'zone-protective', { at: [0, 0.18, 0] });
    return b.model('Platform-created model of a safety laser scanner: base, system plug, optics hood and window, rotating mirror, display and LEDs, with the protective field drawn as a teaching aid.');
}

export function lightCurtain(): SceneModel {
    const b = new Builder('Safety light curtain (pair)');
    for (const [k, x, label] of [['tx', -0.8, 'Emitter'], ['rx', 0.8, 'Receiver']] as const) {
        const g = b.group(`lc-${k}`, `${label} column`, k === 'tx' ? 'Sends many parallel infrared beams.' : 'Checks every beam; any interrupted beam stops the machine.', { at: [x, 0, 0], ex: [x * 0.4, 0, 0] });
        b.add(`lc-${k}-profile`, `${label} profile`, 'Aluminium profile holding the optics.', ext(rr(0.16, 0.16, 0.02), 2.0, [], 0.005), 'yellow-plastic', { parent: g });
        b.add(`lc-${k}-window`, 'Front window', 'Optics window.', box(0.01, 1.8, 0.1), 'glass-dark', { parent: g, at: [-Math.sign(x) * 0.08, 0, 0] });
        for (const y of [-1.05, 1.05]) b.add(`lc-${k}-cap-${y}`, 'End cap', 'Closes the profile.', box(0.18, 0.1, 0.18), 'black-plastic', { parent: g, at: [0, y, 0] });
        roundConnector(b, `lc-${k}-conn`, [0, -1.12, 0], [180, 0, 0], 0.7, { parent: g, label: 'M12 connector' });
        b.add(`lc-${k}-led`, 'Status LED', 'Green: clear; red: interrupted.', cyl(0.025, 0.01, 12), k === 'tx' ? 'led-green' : 'led-red', { parent: g, at: [0, 0.95, 0.085], rot: [90, 0, 0], behaviour: 'indicator' });
        for (const z of [-0.1, 0.1]) b.add(`lc-${k}-bracket-${z}`, 'Mounting bracket', 'Swivel bracket for alignment.', box(0.2, 0.06, 0.08), 'steel', { parent: g, at: [0, z * 8, -0.12] });
    }
    for (let i = 0; i < 12; i += 1) b.add(`lc-beam-${i + 1}`, 'Infrared beam (teaching aid)', 'One beam of the curtain.', rod([-0.72, -0.85 + i * 0.155, 0], [0.72, -0.85 + i * 0.155, 0], 0.006), i === 5 ? 'led-amber' : 'led-red');
    return b.model('Platform-created model of a safety light curtain pair: emitter and receiver columns with windows, end caps, connectors, LEDs and brackets, with the beams drawn as teaching aids.');
}

export function mutingSensor(): SceneModel {
    const b = new Builder('Muting sensor arm');
    b.add('mu-arm', 'Muting arm', 'Holds two muting sensors in front of the light curtain.', box(1.4, 0.08, 0.08), 'alu', { at: [0.3, 0, 0], labelled: true });
    for (const [k, x] of [['a', 0.6], ['b', 0.95]] as const) {
        const g = b.group(`mu-sensor-${k}`, `Muting sensor ${k.toUpperCase()}`, 'Photoelectric sensor: both must see the pallet in the right order and time before the curtain is muted.', { at: [x, 0.12, 0], ex: [0, 0.4, 0] });
        b.add(`mu-body-${k}`, 'Sensor housing', 'Compact photoelectric sensor.', box(0.18, 0.16, 0.3), 'red-plastic', { parent: g });
        b.add(`mu-lens-${k}`, 'Lens', 'Emitter and receiver optics.', cyl(0.05, 0.02, 20), 'glass-dark', { parent: g, at: [0, 0, 0.16], rot: [90, 0, 0] });
        b.add(`mu-beam-${k}`, 'Beam (teaching aid)', 'Crosses the conveyor diagonally.', rod([0, 0, 0.17], [x > 0.8 ? -0.5 : 0.5, 0, 1.3], 0.006), 'led-red', { parent: g });
    }
    b.add('mu-lamp', 'Muting lamp', 'Lights while muting is active, as required.', lathe([[0, 0], [0.08, 0], [0.08, 0.25], [0, 0.3]], 32), 'led-amber', { at: [-0.3, 0.05, 0], behaviour: 'indicator' });
    b.add('mu-curtain', 'Light curtain column (for reference)', 'The curtain the sensors mute.', box(0.16, 1.4, 0.16), 'yellow-plastic', { at: [-0.5, -0.3, 0] });
    b.add('mu-pallet', 'Pallet (for reference)', 'Material entering the cell.', box(0.8, 0.3, 0.9), 'carton', { at: [1.0, -0.45, 1.0], ex: [0, 0, 0.6] });
    return b.model('Platform-created model of a muting arm with two crossed photoelectric sensors and a muting lamp, beside the light curtain it mutes and an entering pallet.');
}

export function safetyMat(): SceneModel {
    const b = new Builder('Pressure-sensitive safety mat');
    b.add('sm-top', 'Ribbed top surface', 'Hard-wearing, anti-slip top layer.', box(2.0, 0.04, 1.4), 'rubber', { at: [0, 0.08, 0], ex: [0, 0.5, 0], labelled: true });
    for (let i = 0; i < 12; i += 1) b.add(`sm-rib-${i + 1}`, 'Anti-slip rib', 'Ribs on the surface.', box(1.9, 0.015, 0.03), 'rubber', { at: [0, 0.105, -0.6 + i * 0.11], ex: [0, 0.5, 0] });
    b.add('sm-plate-top', 'Upper contact plate', 'Steel plate; a foot pushes it onto the lower plate.', box(1.9, 0.01, 1.3), 'steel', { at: [0, 0.05, 0], ex: [0, 0.3, 0] });
    for (let i = 0; i < 6; i += 1) for (let j = 0; j < 4; j += 1) b.add(`sm-spacer-${i}-${j}`, 'Spacer', 'Keeps the plates apart until someone steps on the mat.', cyl(0.03, 0.03, 12), 'foam', { at: [-0.8 + i * 0.32, 0.03, -0.5 + j * 0.33], ex: [0, 0.15, 0] });
    b.add('sm-plate-bottom', 'Lower contact plate', 'Second contact plate.', box(1.9, 0.01, 1.3), 'steel', { at: [0, 0.01, 0] });
    b.add('sm-base', 'Base layer', 'Sealed bottom layer.', box(2.0, 0.02, 1.4), 'rubber', { at: [0, -0.01, 0], ex: [0, -0.2, 0] });
    for (const z of [-0.72, 0.72]) b.add(`sm-edge-${z}`, 'Ramp edge', 'Yellow trim ramp so people do not trip.', ext([[0, 0], [0.12, 0], [0, 0.12]], 2.0), 'yellow-plastic', { at: [0, 0.0, z], rot: [0, 0, 90] });
    cable(b, 'sm-cable', [1.0, 0.05, 0.5], [1.5, 0.05, 0.8], 0.03, { label: 'Four-wire cable to the controller' });
    b.add('sm-controller', 'Mat controller', 'Monitors the mat circuit and opens its safety outputs when the mat is pressed or a wire breaks.', box(0.3, 0.4, 0.2), 'yellow-plastic', { at: [1.6, 0.2, 0.85] });
    return b.model('Platform-created model of a pressure-sensitive safety mat: ribbed top, two contact plates with spacers, base, ramp edges, cable and controller.');
}

export function bumperSwitch(): SceneModel {
    const b = new Builder('Safety bumper (contact edge)');
    b.add('bp-chassis', 'Robot chassis front (for reference)', 'The bumper is fitted across the front of the vehicle.', box(1.8, 0.4, 0.4), 'chassis-paint', { at: [0, 0, -0.4] });
    b.add('bp-foam', 'Foam bumper', 'Soft foam that absorbs the stopping distance after contact.', ext(rr(1.8, 0.35, 0.12), 0.35, [], 0.04), 'foam', { at: [0, 0, 0.0], rot: [0, 0, 0], ex: [0, 0, 0.5], labelled: true });
    b.add('bp-cover', 'Protective cover', 'Tough outer skin.', ext(rr(1.84, 0.39, 0.13), 0.04, [rr(1.78, 0.33, 0.11)]), 'black-plastic', { at: [0, 0.17, 0], ex: [0, 0, 0.5] });
    b.add('bp-edge', 'Switching chamber', 'Conductive layers inside touch when the bumper is pressed and break the safety circuit.', box(1.7, 0.06, 0.03), 'winding-copper', { at: [0, 0, -0.16], ex: [0, 0, 0.25] });
    for (const x of [-0.85, 0.85]) b.add(`bp-endcap-${x}`, 'End cap', 'Closes the edge; one end carries the cable.', box(0.06, 0.32, 0.3), 'black-plastic', { at: [x, 0, 0], ex: [x * 0.3, 0, 0.5] });
    cable(b, 'bp-cable', [-0.9, 0, -0.1], [-1.2, -0.1, -0.4], 0.025, { label: 'Two-wire cable to the evaluation unit' });
    b.add('bp-resistor', 'Monitoring resistor', 'Terminating resistor lets the controller detect a broken wire.', box(0.08, 0.04, 0.04), 'blue-plastic', { at: [0.88, 0, -0.12], ex: [0.3, 0, 0.3] });
    return b.model('Platform-created model of a vehicle safety bumper: foam body, cover, switching chamber, end caps, cable and monitoring resistor, on the front of a chassis.');
}

export function perimeterGuarding(): SceneModel {
    const b = new Builder('Perimeter guarding section');
    for (const x of [-1.2, 0, 1.2]) {
        b.add(`pg-post-${x}`, 'Post', 'Steel post bolted to the floor.', box(0.08, 2.0, 0.08), 'safety-yellow', { at: [x, 0, 0] });
        b.add(`pg-foot-${x}`, 'Floor foot', 'Anchored to the floor.', box(0.25, 0.03, 0.25), 'safety-yellow', { at: [x, -1.0, 0] });
    }
    b.add('pg-panel-a', 'Mesh panel', 'Wire mesh: small enough openings that fingers cannot reach a hazard at this distance.', box(1.1, 1.7, 0.02), 'mesh-dark', { at: [-0.6, 0.1, 0] });
    b.add('pg-frame-a', 'Panel frame', 'Frame of the mesh panel.', ext(rr(1.12, 0.04, 0.01), 1.72, [rr(1.06, 0.02, 0.005)]), 'safety-yellow', { at: [-0.6, 0.1, 0], rot: [0, 0, 0] });
    b.add('pg-door', 'Hinged access door', 'Door into the cell; it carries the interlock actuator.', box(1.1, 1.7, 0.02), 'mesh-dark', { at: [0.6, 0.1, 0], behaviour: 'rotating', ex: [0, 0, 0.6] });
    for (const y of [-0.5, 0.6]) b.add(`pg-hinge-${y}`, 'Hinge', 'Lets the door swing.', cyl(0.03, 0.15, 16), 'steel', { at: [1.15, y, 0.05] });
    b.add('pg-handle', 'Door handle', 'Pull handle.', box(0.04, 0.25, 0.06), 'black-plastic', { at: [0.1, 0.1, 0.06], ex: [0, 0, 0.6] });
    b.add('pg-interlock', 'Interlock switch', 'Stops the machine when the door opens.', box(0.12, 0.3, 0.1), 'yellow-plastic', { at: [-0.04, 0.4, 0.07] });
    b.add('pg-sign', 'Warning sign', 'Hazard sign on the guard.', box(0.3, 0.3, 0.01), 'yellow-plastic', { at: [-0.6, 0.6, 0.02] });
    b.add('pg-kick', 'Kick plate', 'Closes the gap at floor level.', box(2.4, 0.15, 0.02), 'safety-yellow', { at: [0, -0.9, 0] });
    return b.model('Platform-created model of a perimeter guard section: posts and feet, mesh panel, hinged access door with handle and interlock, warning sign and kick plate.');
}

export function safetyRelay(): SceneModel {
    const b = new Builder('Safety relay module');
    const { front } = dinModule(b, 'sr', { width: 0.45, height: 1.0, depth: 0.75, body: 'yellow-plastic', front: 'yellow-plastic', terminalsTop: 4, terminalsBottom: 4, leds: ['led-green', 'led-green', 'led-green', 'led-red'], label: 'Safety relay' });
    b.add('sr-reset-mode', 'Reset mode selector', 'Selects automatic or monitored manual reset.', cyl(0.035, 0.02, 16), 'grey-plastic', { at: [0.1, 0.05, front], rot: [90, 0, 0] });
    for (const [k, y] of [['k1', 0.12], ['k2', -0.12]] as const) b.add(`sr-${k}`, `Force-guided relay ${k.toUpperCase()}`, 'Two relays in series; force-guided contacts let each check the other has really opened.', box(0.18, 0.2, 0.3), 'light-plastic', { at: [0, y, 0], ex: [0, 0, -0.9] });
    b.add('sr-board', 'Monitoring board', 'Checks both input channels and the relays before every start.', box(0.03, 0.85, 0.6), 'pcb-green', { at: [-0.15, 0, 0], ex: [-0.6, 0, 0] });
    b.add('sr-estop', 'E-stop channel inputs (wiring)', 'Two channels from the emergency stop.', rod([-0.1, 0.55, 0.3], [-0.1, 1.0, 0.6], 0.015), 'red-plastic');
    dinRail(b);
    return b.model('Platform-created model of a DIN-rail safety relay: yellow housing, terminals, LEDs, reset selector, two force-guided relays and the monitoring board.');
}

export function safetyPlc(): SceneModel {
    const b = new Builder('Safety PLC');
    const { front } = dinModule(b, 'spl', { width: 0.9, height: 1.0, depth: 0.75, body: 'yellow-plastic', front: 'black-plastic', terminalsTop: 8, terminalsBottom: 8, label: 'Safety CPU' });
    ledColumn(b, 'spl-led', ['led-green', 'led-green', 'led-red', 'led-amber'], [-0.32, 0.18, front], 0.06);
    b.add('spl-eth', 'Safety network port', 'Black-channel safety protocol over Ethernet.', box(0.14, 0.12, 0.06), 'connector-metal', { at: [0.28, 0.08, front] });
    b.add('spl-key', 'Configuration memory plug', 'Holds the validated safety program.', box(0.14, 0.05, 0.05), 'black-plastic', { at: [0.28, -0.1, front] });
    for (const [k, x] of [['a', -0.15], ['b', 0.15]] as const) b.add(`spl-cpu-${k}`, `Processor ${k.toUpperCase()}`, 'Two processors run the safety program and compare results; a mismatch drives the outputs safe.', box(0.18, 0.18, 0.03), 'black-plastic', { at: [x, 0.05, -0.06], ex: [0, 0, -1.0] });
    b.add('spl-board', 'Dual-channel board', 'Carries both channels and the test-pulse outputs.', box(0.8, 0.85, 0.03), 'pcb-green', { at: [0, 0, -0.1], ex: [0, 0, -1.0] });
    dinModule(b, 'spl-io', { width: 0.45, height: 1.0, depth: 0.75, body: 'yellow-plastic', front: 'black-plastic', terminalsTop: 4, terminalsBottom: 4, leds: Array(6).fill('led-green'), label: 'Safety I/O module' }, [0.68, 0, 0]);
    dinRail(b, 1.6);
    return b.model('Platform-created model of a safety PLC: yellow CPU housing with two processors on a dual-channel board, status LEDs, safety network port, configuration plug, and a safety I/O module.');
}

export function resetDevice(): SceneModel {
    const b = new Builder('Safety reset push button station');
    b.add('rd-box', 'Enclosure', 'Mounted outside the guarded area with a full view of it.', ext(rr(0.6, 0.6, 0.06), 1.1, [], 0.02), 'grey-plastic', { rot: [90, 0, 0] });
    b.add('rd-plate', 'Legend plate', 'Labels the reset function.', box(0.4, 0.12, 0.01), 'checker-white', { at: [0, 0.38, 0.56] });
    b.add('rd-bezel', 'Illuminated button bezel', 'Lights to show a reset is needed.', tube(0.17, 0.13, 0.06, 40), 'steel', { at: [0, 0.05, 0.58], rot: [90, 0, 0] });
    b.add('rd-button', 'Blue reset push button', 'Pressing and releasing it acknowledges that the area is clear; it does not start the machine.', lathe([[0, 0], [0.13, 0], [0.13, 0.06], [0, 0.07]], 40), 'blue-plastic', { at: [0, 0.05, 0.58], rot: [90, 0, 0], behaviour: 'actuator', ex: [0, 0, 0.4] });
    b.add('rd-contact', 'NO contact block', 'The safety relay watches for the falling edge of this contact.', box(0.24, 0.22, 0.3), 'grey-plastic', { at: [0, 0.05, 0.25], ex: [0, 0, -0.7] });
    b.add('rd-lamp', 'Lamp module', 'Lights the button.', box(0.15, 0.15, 0.15), 'light-plastic', { at: [0, 0.05, 0.06], ex: [0, 0, -0.9] });
    b.add('rd-key', 'Key-switch (option)', 'Restricts reset to authorised staff.', cyl(0.06, 0.06, 20), 'steel', { at: [0, -0.3, 0.58], rot: [90, 0, 0] });
    b.add('rd-gland', 'Cable entry', 'Cable in from below.', cyl(0.07, 0.1, 20), 'black-plastic', { at: [0, -0.58, 0.2] });
    return b.model('Platform-created model of a reset station: enclosure, legend plate, illuminated blue reset button, NO contact block, lamp module, optional key-switch and cable entry.');
}

function dinRail(b: Builder, width = 0.7) {
    b.add('din-rail', 'DIN rail (for reference)', 'Standard top-hat mounting rail the device clips onto.', ext([[-0.18, 0], [-0.18, 0.04], [-0.12, 0.04], [-0.12, 0.08], [0.12, 0.08], [0.12, 0.04], [0.18, 0.04], [0.18, 0]], width), 'din-rail', { at: [0, -0.42, -0.42], rot: [90, 0, 90] });
}

