/**
 * Parts Explorer 3D models: automation and material-flow components (cabinet devices, field
 * devices, pneumatics and conveying).
 */

import type { SceneModel, Vec3 } from '../../../product-teardowns/module/scene';
import { Builder, box, cable, circ, cyl, dinModule, ext, finBank, hex, ledColumn, lathe, rod, roundConnector, rr, terminalRow, threadProfile, tube, type P2 } from './kit';

const HORIZONTAL: Vec3 = [0, 0, -90];

/** A short length of 35 mm top-hat rail behind DIN devices. */
function dinRail(b: Builder, width: number, y = -0.42, z = -0.42) {
    b.add('din-rail', 'DIN rail (for reference)', 'Standard top-hat mounting rail the device clips onto.', ext([[-0.18, 0], [-0.18, 0.04], [-0.12, 0.04], [-0.12, 0.08], [0.12, 0.08], [0.12, 0.04], [0.18, 0.04], [0.18, 0]], width), 'din-rail', { at: [0, y, z], rot: [90, 0, 90] });
}

/* ---------------- Cabinet power and switching ---------------- */

export function powerSupply24v(): SceneModel {
    const b = new Builder('24 V DC power supply');
    const { front } = dinModule(b, 'ps', { width: 0.9, height: 1.25, depth: 0.95, body: 'alu', front: 'grey-plastic', terminalsTop: 6, terminalsBottom: 6, leds: ['led-green', 'led-amber'], label: 'Power supply' });
    b.add('ps-vents', 'Ventilation slots', 'Let convection air through the housing; keep the space above and below clear.', ext(rr(0.8, 0.9, 0.02), 0.02, [...Array(9)].map((_, i) => rr(0.06, 0.8, 0.02).map(([x, z]) => [x - 0.32 + i * 0.08, z] as P2))), 'alu-dark', { at: [0, 0.64, 0], ex: [0, 0.4, 0] });
    b.add('ps-pot', 'Output voltage trimmer', 'Fine adjustment of the output voltage.', cyl(0.035, 0.03, 20), 'blue-plastic', { at: [0.25, 0.2, front], rot: [90, 0, 0] });
    b.add('ps-transformer', 'Switching transformer', 'Isolates the 24 V output from the mains.', box(0.3, 0.3, 0.28), 'winding-copper', { at: [0.1, -0.05, 0], ex: [0.9, 0, 0] });
    b.add('ps-capacitor', 'Bulk capacitor', 'Stores energy so short mains dips do not drop the output.', cyl(0.1, 0.32, 24), 'blue-plastic', { at: [-0.22, 0.1, -0.1], ex: [0.9, 0, 0] });
    b.add('ps-board', 'Power board', 'Rectifier, switching stage and regulation.', box(0.04, 1.0, 0.8), 'pcb-green', { at: [-0.4, 0, 0], ex: [0.9, 0, 0] });
    dinRail(b, 1.1, -0.42, -0.52);
    return b.model('Platform-created model of a DIN-rail 24 V DC switch-mode power supply: housing, terminals, status LEDs, trimmer and the main internal parts.');
}

export function circuitBreaker(): SceneModel {
    const b = new Builder('Miniature circuit breaker (3-pole)');
    for (let i = 0; i < 3; i += 1) {
        const x = (i - 1) * 0.3;
        b.add(`cb-pole-${i + 1}`, `Pole ${i + 1}`, 'One protected conductor: thermal trip for overload, magnetic trip for short circuit.', ext([[-0.14, -0.4], [0.14, -0.4], [0.14, 0.4], [-0.14, 0.4]].map(([px, z]) => [px, z] as P2), 1.2, [], 0.01), 'light-plastic', { at: [x, 0, 0] });
        b.add(`cb-front-${i + 1}`, 'Raised front', 'Front step that sits through the cover cut-out.', box(0.27, 0.6, 0.18), 'light-plastic', { at: [x, 0, 0.48] });
        b.add(`cb-term-top-${i + 1}`, 'Line terminal', 'Supply conductor clamp.', cyl(0.05, 0.03, 16), 'steel', { at: [x, 0.5, 0.25], rot: [90, 0, 0] });
        b.add(`cb-term-bot-${i + 1}`, 'Load terminal', 'Outgoing conductor clamp.', cyl(0.05, 0.03, 16), 'steel', { at: [x, -0.5, 0.25], rot: [90, 0, 0] });
        b.add(`cb-window-${i + 1}`, 'Contact position window', 'Shows red when the contacts are closed.', box(0.08, 0.05, 0.01), 'red-plastic', { at: [x, -0.18, 0.575] });
    }
    b.add('cb-toggle-bar', 'Common toggle', 'One handle for all three poles, so they always switch together.', box(0.82, 0.14, 0.08), 'black-plastic', { at: [0, 0.08, 0.6], behaviour: 'actuator', ex: [0, 0, 0.3] });
    b.add('cb-bimetal', 'Bimetal strip (pole 1)', 'Bends as it heats with overload current and trips the latch.', box(0.03, 0.4, 0.06), 'brass', { at: [-0.3, 0.1, -0.1], ex: [0, 0, -0.6] });
    b.add('cb-coil', 'Magnetic trip coil (pole 1)', 'Pulls the latch at once on a short circuit.', tube(0.07, 0.04, 0.2, 24), 'winding-copper', { at: [-0.3, -0.2, -0.1], ex: [0, 0, -0.6] });
    b.add('cb-arc-chute', 'Arc chute (pole 1)', 'Steel plates that split and cool the arc when the contacts open.', box(0.2, 0.2, 0.2), 'steel-dark', { at: [-0.3, -0.05, 0.15], ex: [0, 0, -0.6] });
    dinRail(b, 1.0, -0.2, -0.45);
    return b.model('Platform-created model of a three-pole miniature circuit breaker with one pole’s trip parts (bimetal, magnetic coil, arc chute) shown.');
}

export function contactor(): SceneModel {
    const b = new Builder('Contactor');
    b.add('ct-base', 'Base housing', 'Holds the magnet system and clips onto the rail.', ext(rr(0.9, 0.8, 0.04), 1.1, [], 0.01), 'grey-plastic');
    b.add('ct-top', 'Contact carrier housing', 'Holds the fixed main contacts and the terminals.', ext(rr(0.86, 0.32, 0.04), 1.0, [], 0.01), 'light-plastic', { at: [0, 0, 0.55], ex: [0, 0, 0.5] });
    b.add('ct-coil', 'Operating coil', 'Energised by the control circuit: its field pulls the armature down and closes the contacts.', tube(0.24, 0.12, 0.3, 32), 'winding-copper', { at: [0, -0.15, 0.05], rot: [90, 0, 0], ex: [0, 0, -0.8] });
    b.add('ct-core', 'Fixed iron core', 'E-shaped laminated core.', box(0.55, 0.3, 0.24), 'electrical-steel', { at: [0, -0.15, -0.22], ex: [0, 0, -1.1] });
    b.add('ct-armature', 'Moving armature', 'Pulled onto the core when the coil is on; it carries the moving contacts.', box(0.55, 0.12, 0.2), 'electrical-steel', { at: [0, -0.15, 0.3], behaviour: 'translating', ex: [0, 0, -0.3] });
    b.add('ct-bridge', 'Moving contact bridges', 'Three bridges close the three main poles at once.', box(0.6, 0.05, 0.08), 'brass', { at: [0, 0.15, 0.55], ex: [0, 0, 0.3] });
    b.add('ct-indicator', 'Position indicator', 'Shows whether the contactor is pulled in.', box(0.18, 0.12, 0.04), 'red-plastic', { at: [0, 0.05, 0.73], ex: [0, 0, 0.5] });
    for (const [k, y] of [['line', 0.47], ['load', -0.47]] as const) terminalRow(b, `ct-${k}`, 3, 0.26, [0, y, 0.6], { ex: [0, y > 0 ? 0.3 : -0.3, 0.5] });
    for (const [k, x] of [['a1', -0.33], ['a2', 0.33]] as const) b.add(`ct-${k}`, `Coil terminal ${k.toUpperCase()}`, 'Control voltage to the coil.', cyl(0.04, 0.03, 12), 'steel', { at: [x, 0.3, 0.72], rot: [90, 0, 0], ex: [0, 0, 0.5] });
    b.add('ct-aux', 'Auxiliary contact block', 'Extra low-current contacts for interlocks and feedback.', ext(rr(0.6, 0.18, 0.03), 0.6, [], 0.01), 'grey-plastic', { at: [0, 0.05, 0.81], ex: [0, 0, 0.9] });
    dinRail(b, 1.1, -0.3, -0.45);
    return b.model('Platform-created model of a three-pole AC contactor: coil, core and armature, contact bridges, main and coil terminals and an auxiliary contact block.');
}

export function mainDisconnect(): SceneModel {
    const b = new Builder('Main disconnect switch');
    b.add('md-body', 'Switch body', 'Load-break switch mounted inside the cabinet.', ext(rr(0.9, 0.7, 0.04), 0.9, [], 0.01), 'black-plastic');
    for (let i = 0; i < 3; i += 1) for (const y of [-0.52, 0.52]) b.add(`md-term-${i}-${y > 0 ? 't' : 'b'}`, 'Power terminal', 'Clamps one supply or outgoing phase.', box(0.18, 0.14, 0.18), 'steel', { at: [(i - 1) * 0.28, y, 0.1] });
    b.add('md-shaft', 'Extension shaft', 'Square shaft from the switch to the door handle.', box(0.06, 0.06, 1.0), 'steel', { at: [0, 0, 0.8], ex: [0, 0, 0.3] });
    b.add('md-door', 'Cabinet door (section)', 'The handle mounts through the door, so the door cannot be opened while the switch is on.', box(1.4, 1.4, 0.03), 'cabinet-paint', { at: [0, 0, 1.3], ex: [0, 0, 0.6] });
    b.add('md-plate', 'Yellow handle plate', 'Marks the main isolator.', ext(circ(0.36, 48), 0.03), 'yellow-plastic', { at: [0, 0, 1.33], rot: [90, 0, 0], ex: [0, 0, 0.8] });
    b.add('md-handle', 'Red rotary handle', 'Turns the supply on and off; it can be padlocked in the off position.', ext([[-0.06, -0.3], [0.06, -0.3], [0.08, 0.25], [0, 0.32], [-0.08, 0.25]], 0.12, [], 0.02), 'red-plastic', { at: [0, 0, 1.42], rot: [90, 0, 0], behaviour: 'actuator', ex: [0, 0, 1.0] });
    b.add('md-hub', 'Handle hub', 'Couples the handle to the shaft.', cyl(0.12, 0.1, 32), 'red-plastic', { at: [0, 0, 1.4], rot: [90, 0, 0], ex: [0, 0, 1.0] });
    b.add('md-lock', 'Padlock hasp', 'Takes a personal padlock during lockout.', ext(rr(0.18, 0.04, 0.02), 0.12, [circ(0.03, 16, 0, 0)]), 'red-plastic', { at: [0.3, 0, 1.36], ex: [0, 0, 1.0] });
    return b.model('Platform-created model of a door-coupled main disconnect switch: switch body, terminals, extension shaft, door section and lockable red/yellow handle.');
}

/* ---------------- Controllers and I/O ---------------- */

export function plc(): SceneModel {
    const b = new Builder('Compact PLC (CPU)');
    const { front } = dinModule(b, 'plc', { width: 1.1, height: 1.0, depth: 0.75, body: 'grey-plastic', front: 'black-plastic', terminalsTop: 10, terminalsBottom: 10, label: 'CPU module' });
    ledColumn(b, 'plc-status', ['led-green', 'led-amber', 'led-red'], [-0.42, 0.18, front], 0.06);
    ledColumn(b, 'plc-in', Array(10).fill('led-green'), [-0.3, 0.27, front], 0.06, { across: true });
    ledColumn(b, 'plc-out', Array(10).fill('led-amber'), [-0.3, -0.27, front], 0.06, { across: true });
    b.add('plc-port-a', 'Ethernet port', 'Programming and fieldbus port.', box(0.14, 0.12, 0.06), 'connector-metal', { at: [0.32, 0.08, front] });
    b.add('plc-card', 'Memory card slot', 'Holds the program and data backup.', box(0.14, 0.02, 0.04), 'black-plastic', { at: [0.32, -0.08, front] });
    b.add('plc-switch', 'RUN/STOP switch', 'Selects whether the program runs.', box(0.08, 0.05, 0.04), 'grey-plastic', { at: [-0.1, 0.05, front], behaviour: 'actuator' });
    b.add('plc-board', 'CPU board', 'Processor, memory and the input/output circuits.', box(0.95, 0.85, 0.03), 'pcb-green', { at: [0, 0, -0.1], ex: [0, 0, -1.0] });
    b.add('plc-chip', 'Processor', 'Scans the program: read inputs, solve logic, write outputs.', box(0.18, 0.18, 0.03), 'black-plastic', { at: [0.1, 0.1, -0.07], ex: [0, 0, -1.0] });
    b.add('plc-bus', 'Expansion bus connector', 'Joins expansion modules on the right side.', box(0.04, 0.4, 0.2), 'black-plastic', { at: [0.57, 0, 0] });
    dinRail(b, 1.4);
    return b.model('Platform-created model of a compact PLC CPU: housing, terminal rows, status and I/O LEDs, Ethernet port, memory card, RUN/STOP switch and internal board.');
}

export function pac(): SceneModel {
    const b = new Builder('Programmable automation controller (rack)');
    b.add('pac-rack', 'Backplane rack', 'Carries the power supply, controller and I/O cards and their shared bus.', box(2.2, 1.3, 0.12), 'alu-dark', { at: [0, 0, -0.45] });
    const slots: [string, string, number][] = [['pac-psu', 'Power supply module', 0.5], ['pac-cpu', 'Controller module', 0.45], ['pac-net', 'Network module', 0.3], ['pac-io-1', 'Digital I/O card', 0.3], ['pac-io-2', 'Analog I/O card', 0.3], ['pac-io-3', 'Motion card', 0.3]];
    let x = -1.05;
    slots.forEach(([id, label, w], i) => {
        x += w / 2;
        const g = b.group(id, label, i === 1 ? 'Runs control, motion and data tasks on one processor.' : 'Plug-in module on the rack backplane.', { at: [x, 0, 0], ex: [0, 0, 0.5 + (i % 2) * 0.3] });
        b.add(`${id}-body`, label, 'Module housing.', ext(rr(w - 0.02, 0.75, 0.03), 1.2, [], 0.01), i === 1 ? 'black-plastic' : 'grey-plastic', { parent: g });
        b.add(`${id}-face`, 'Front label strip', 'Label and indicator area.', box(w - 0.06, 0.5, 0.01), 'black-plastic', { parent: g, at: [0, 0.3, 0.38] });
        ledColumn(b, `${id}-led`, ['led-green', 'led-green', 'led-amber'], [-(w - 0.06) / 2 + 0.06, 0.48, 0.39], 0.07, { parent: g });
        if (i >= 3) b.add(`${id}-plug`, 'Field wiring plug', 'Removable terminal plug for the field wires.', box(w - 0.08, 0.5, 0.12), 'black-plastic', { parent: g, at: [0, -0.25, 0.42] });
        x += w / 2;
    });
    b.add('pac-display', 'Controller display', 'Status and IP address.', box(0.3, 0.1, 0.01), 'screen-on', { parent: 'pac-cpu', at: [0, 0.12, 0.39], behaviour: 'indicator' });
    [0, 1].forEach((i) => b.add(`pac-eth-${i + 1}`, 'Ethernet port', 'Network connection.', box(0.12, 0.1, 0.06), 'connector-metal', { parent: 'pac-net', at: [0, -0.1 - i * 0.16, 0.4] }));
    return b.model('Platform-created model of a rack-based programmable automation controller with power supply, controller, network and I/O modules on one backplane.');
}

export function digitalIoModule(): SceneModel {
    const b = new Builder('Digital I/O module');
    const { front } = dinModule(b, 'dio', { width: 0.45, height: 1.0, depth: 0.75, body: 'grey-plastic', front: 'light-plastic', label: 'Digital I/O module' });
    b.add('dio-plug', 'Spring terminal plug (16 points)', 'Removable plug: wiring stays in place when the module is changed.', box(0.36, 0.7, 0.14), 'black-plastic', { at: [0, -0.05, front + 0.03], ex: [0, 0, 0.4] });
    for (let i = 0; i < 16; i += 1) b.add(`dio-entry-${i + 1}`, 'Wire entry', 'One input or output point.', box(0.05, 0.03, 0.02), 'checker-white', { at: [i % 2 ? 0.08 : -0.08, 0.25 - Math.floor(i / 2) * 0.075, front + 0.105], ex: [0, 0, 0.4] });
    ledColumn(b, 'dio-led', Array(8).fill('led-green'), [0.17, 0.25, front + 0.105], 0.075);
    b.add('dio-board', 'Isolated input/output board', 'Opto-couplers separate the field signals from the bus.', box(0.03, 0.85, 0.6), 'pcb-green', { at: [-0.1, 0, -0.05], ex: [-0.6, 0, 0] });
    b.add('dio-bus', 'Backplane connector', 'Links the module to the controller.', box(0.3, 0.12, 0.06), 'black-plastic', { at: [0, -0.3, -0.38] });
    dinRail(b, 0.7);
    return b.model('Platform-created model of a 16-point digital I/O module with a removable spring-terminal plug, channel LEDs and isolated board.');
}

export function analogIoModule(): SceneModel {
    const b = new Builder('Analog I/O module');
    const { front } = dinModule(b, 'aio', { width: 0.45, height: 1.0, depth: 0.75, body: 'grey-plastic', front: 'light-plastic', label: 'Analog I/O module' });
    b.add('aio-plug', 'Terminal plug (8 channels)', 'Two-wire and four-wire connections for 4-20 mA or 0-10 V signals.', box(0.36, 0.7, 0.14), 'black-plastic', { at: [0, -0.05, front + 0.03], ex: [0, 0, 0.4] });
    for (let i = 0; i < 8; i += 1) b.add(`aio-entry-${i + 1}`, 'Wire entry', 'One analog terminal.', box(0.08, 0.035, 0.02), 'checker-white', { at: [0, 0.25 - i * 0.075, front + 0.105], ex: [0, 0, 0.4] });
    ledColumn(b, 'aio-led', ['led-green', 'led-green', 'led-green', 'led-green', 'led-red'], [0.15, 0.25, front + 0.105], 0.1);
    b.add('aio-board', 'Converter board', 'Analog-to-digital and digital-to-analog converters with filtering.', box(0.03, 0.85, 0.6), 'pcb-green', { at: [-0.1, 0, -0.05], ex: [-0.6, 0, 0] });
    b.add('aio-adc', 'A/D converter', 'Turns the measured current or voltage into a number.', box(0.02, 0.12, 0.12), 'black-plastic', { at: [-0.075, 0.15, 0], ex: [-0.6, 0, 0] });
    b.add('aio-shield', 'Shield clamp bar', 'Grounds the cable shields to reduce noise.', box(0.4, 0.04, 0.06), 'steel', { at: [0, -0.56, 0.3], ex: [0, -0.3, 0] });
    dinRail(b, 0.7);
    return b.model('Platform-created model of an analog I/O module: terminal plug, channel and fault LEDs, converter board and shield clamp.');
}

export function remoteIo(): SceneModel {
    const b = new Builder('IP67 remote I/O block');
    b.add('rio-body', 'Sealed housing', 'Fully potted IP67 housing mounted on the machine, not in a cabinet.', ext(rr(0.6, 0.35, 0.06), 2.0, [], 0.02), 'black-plastic', { rot: [0, 0, 0] });
    for (const y of [-0.92, 0.92]) b.add(`rio-hole-${y > 0 ? 't' : 'b'}`, 'Mounting hole', 'Fixes the block to the machine frame.', tube(0.06, 0.03, 0.36, 16), 'steel', { at: [0, y, 0], rot: [90, 0, 0] });
    for (let i = 0; i < 8; i += 1) {
        const x = i % 2 ? 0.15 : -0.15;
        const y = 0.6 - Math.floor(i / 2) * 0.33;
        roundConnector(b, `rio-port-${i + 1}`, [x, y, 0.17], [90, 0, 0], 0.8, { label: `M12 I/O port ${i + 1}` });
        b.add(`rio-led-${i + 1}`, 'Port LED', 'Shows the signal state of the port.', cyl(0.02, 0.01, 12), 'led-green', { at: [x + (x > 0 ? 0.12 : -0.12), y + 0.1, 0.18], rot: [90, 0, 0], behaviour: 'indicator' });
    }
    roundConnector(b, 'rio-bus-in', [0.15, 0.95, 0], [0, 0, 0], 0.9, { label: 'Fieldbus in (M12 D-coded)' });
    roundConnector(b, 'rio-bus-out', [-0.15, 0.95, 0], [0, 0, 0], 0.9, { label: 'Fieldbus out' });
    roundConnector(b, 'rio-power', [0, -0.95, 0], [180, 0, 0], 1.0, { label: 'Power in (M12 L-coded)' });
    b.add('rio-label', 'Address window', 'Rotary switches for the station address under a sealed window.', box(0.3, 0.12, 0.01), 'glass-dark', { at: [0, -0.62, 0.18] });
    return b.model('Platform-created model of an IP67 remote I/O block: sealed housing, eight M12 ports with LEDs, fieldbus and power connectors.');
}

export function ioLinkMaster(): SceneModel {
    const b = new Builder('IO-Link master');
    b.add('iol-body', 'Sealed housing', 'IP67 housing that connects up to eight IO-Link devices to the fieldbus.', ext(rr(0.62, 0.38, 0.06), 2.0, [], 0.02), 'grey-plastic');
    b.add('iol-face', 'Front face', 'Moulded face with the port markings.', box(0.56, 1.9, 0.02), 'black-plastic', { at: [0, 0, 0.19] });
    for (let i = 0; i < 8; i += 1) {
        const x = i % 2 ? 0.15 : -0.15;
        const y = 0.6 - Math.floor(i / 2) * 0.33;
        roundConnector(b, `iol-port-${i + 1}`, [x, y, 0.2], [90, 0, 0], 0.8, { label: `IO-Link port ${i + 1} (class A)` });
        b.add(`iol-led-${i + 1}`, 'Port status LED', 'Green: IO-Link communication; red: device or wiring fault.', cyl(0.02, 0.01, 12), i === 5 ? 'led-red' : 'led-green', { at: [x + (x > 0 ? 0.12 : -0.12), y + 0.1, 0.21], rot: [90, 0, 0], behaviour: 'indicator' });
    }
    roundConnector(b, 'iol-eth-1', [0.15, 0.95, 0], [0, 0, 0], 0.9, { label: 'Ethernet port 1' });
    roundConnector(b, 'iol-eth-2', [-0.15, 0.95, 0], [0, 0, 0], 0.9, { label: 'Ethernet port 2' });
    roundConnector(b, 'iol-power', [0, -0.95, 0], [180, 0, 0], 1.0, { label: 'Power in' });
    b.add('iol-sensor', 'IO-Link sensor (example device)', 'A device on port 1: it sends measured values and accepts parameters over the same three wires.', lathe([[0, -0.3], [0.07, -0.3], [0.07, 0.3], [0, 0.3]], 32), 'steel', { at: [-0.5, 0.75, 0.55], rot: [0, 0, 60], ex: [-0.4, 0, 0.3] });
    cable(b, 'iol-cable', [-0.15, 0.6, 0.38], [-0.33, 0.68, 0.55], 0.025, { label: 'Unshielded 3-wire M12 cable' });
    return b.model('Platform-created model of an IO-Link master: housing, eight class-A ports with status LEDs, Ethernet and power connectors, with one example sensor connected.');
}

export function communicationModule(): SceneModel {
    const b = new Builder('Communication module');
    const { front } = dinModule(b, 'cm', { width: 0.4, height: 1.0, depth: 0.75, body: 'grey-plastic', front: 'black-plastic', leds: ['led-green', 'led-amber', 'led-green'], label: 'Communication module' });
    [0, 1].forEach((i) => b.add(`cm-rj45-${i + 1}`, `Network port ${i + 1}`, 'RJ45 port with link and activity LEDs; two ports allow a line or ring.', box(0.16, 0.14, 0.1), 'connector-metal', { at: [0, -0.05 - i * 0.2, front] }));
    b.add('cm-dsub', 'Serial fieldbus connector', 'Nine-pin connector for a serial fieldbus.', ext([[-0.12, 0.04], [0.12, 0.04], [0.1, -0.04], [-0.1, -0.04]], 0.06), 'connector-metal', { at: [0, 0.35, front], rot: [90, 0, 0] });
    b.add('cm-board', 'Protocol board', 'Translates between the controller bus and the network protocol.', box(0.03, 0.85, 0.6), 'pcb-green', { at: [-0.08, 0, -0.05], ex: [-0.6, 0, 0] });
    b.add('cm-chip', 'Network controller', 'Handles the real-time network traffic.', box(0.02, 0.14, 0.14), 'black-plastic', { at: [-0.055, 0.1, 0], ex: [-0.6, 0, 0] });
    b.add('cm-bus', 'Side bus connector', 'Joins the module to the controller.', box(0.04, 0.3, 0.2), 'black-plastic', { at: [-0.21, 0, 0] });
    dinRail(b, 0.6);
    return b.model('Platform-created model of a DIN-rail communication module with two network ports, a serial fieldbus connector and the protocol board.');
}

export function industrialEthernetSwitch(): SceneModel {
    const b = new Builder('Industrial Ethernet switch');
    b.add('sw-body', 'Metal housing', 'Robust housing with a finned side for passive cooling: no fan to fail.', ext(rr(0.6, 0.9, 0.04), 1.3, [], 0.01), 'alu');
    finBank(b, 'sw-fin', 6, 0.5, 1.2, 0.12, [0, 0, -0.5], { material: 'alu-dark' });
    b.add('sw-front', 'Front plate', 'Port and LED panel.', box(0.56, 1.24, 0.02), 'black-plastic', { at: [0, 0, 0.46] });
    for (let i = 0; i < 8; i += 1) {
        const y = 0.38 - i * 0.12;
        b.add(`sw-port-${i + 1}`, `RJ45 port ${i + 1}`, 'Shielded Ethernet port.', box(0.18, 0.1, 0.08), 'connector-metal', { at: [0.05, y, 0.48] });
        b.add(`sw-link-${i + 1}`, 'Link/activity LED', 'Lights when a device is connected and flickers with traffic.', cyl(0.015, 0.01, 10), 'led-green', { at: [-0.12, y, 0.48], rot: [90, 0, 0], behaviour: 'indicator' });
    }
    b.add('sw-power', 'Redundant power terminals', 'Two 24 V supplies: the switch keeps running if one fails.', box(0.34, 0.08, 0.12), 'green-plastic', { at: [0, 0.58, 0.4], ex: [0, 0.3, 0] });
    b.add('sw-relay', 'Fault relay contact', 'Opens on power loss or a link fault to signal the controller.', box(0.18, 0.08, 0.12), 'green-plastic', { at: [0, -0.58, 0.4], ex: [0, -0.3, 0] });
    dinRail(b, 0.8, -0.3, -0.62);
    return b.model('Platform-created model of a fanless DIN-rail Ethernet switch: finned housing, eight ports with link LEDs, redundant power and fault relay terminals.');
}

export function edgeIpcGateway(): SceneModel {
    const b = new Builder('Edge industrial PC / gateway');
    b.add('ipc-body', 'Fanless chassis', 'The finned aluminium chassis is the heat sink for the processor.', ext(rr(1.4, 0.7, 0.05), 1.0, [], 0.015), 'alu-dark');
    finBank(b, 'ipc-fin', 12, 1.3, 0.12, 0.6, [0, 0.56, 0], { material: 'alu-dark', axis: 'x' });
    b.add('ipc-front', 'I/O panel', 'Connector panel.', box(1.34, 0.9, 0.02), 'black-plastic', { at: [0, -0.02, 0.36] });
    [0, 1, 2].forEach((i) => b.add(`ipc-eth-${i + 1}`, `Ethernet port ${i + 1}`, 'Separate ports keep the machine network apart from the plant network.', box(0.16, 0.13, 0.08), 'connector-metal', { at: [-0.5 + i * 0.2, 0.15, 0.38] }));
    [0, 1].forEach((i) => b.add(`ipc-usb-${i + 1}`, 'USB port', 'Service and storage.', box(0.1, 0.04, 0.06), 'connector-metal', { at: [0.15 + i * 0.14, 0.18, 0.38] }));
    b.add('ipc-serial', 'Serial port', 'Connects older devices.', ext([[-0.12, 0.04], [0.12, 0.04], [0.1, -0.04], [-0.1, -0.04]], 0.06), 'connector-metal', { at: [0.5, 0.15, 0.38], rot: [90, 0, 0] });
    b.add('ipc-display', 'Display port', 'Local monitor for setup.', box(0.12, 0.05, 0.06), 'connector-metal', { at: [-0.3, -0.12, 0.38] });
    b.add('ipc-power', 'Power terminal', 'Wide-range DC input.', box(0.18, 0.08, 0.1), 'green-plastic', { at: [0.45, -0.12, 0.39] });
    ledColumn(b, 'ipc-led', ['led-green', 'led-amber', 'led-blue'], [-0.55, -0.12, 0.38], 0.08, { across: true });
    b.add('ipc-antenna', 'Wireless antenna', 'For cellular or Wi-Fi uplink.', cyl(0.03, 0.45, 16), 'black-plastic', { at: [0.62, 0.75, 0.2], ex: [0, 0.3, 0] });
    b.add('ipc-board', 'Main board', 'Processor, memory and solid-state storage.', box(1.2, 0.03, 0.55), 'pcb-green', { at: [0, 0.1, -0.02], ex: [0, 0, -0.9] });
    b.add('ipc-cpu', 'Processor with heat spreader', 'Pressed against the chassis so its heat leaves through the fins.', box(0.22, 0.05, 0.22), 'steel', { at: [0, 0.14, -0.05], ex: [0, 0, -0.9] });
    b.add('ipc-bracket', 'DIN/wall mounting bracket', 'Mounts the PC on a rail or panel.', box(0.8, 0.6, 0.04), 'steel', { at: [0, 0, -0.38] });
    return b.model('Platform-created model of a fanless edge PC / gateway: finned chassis, Ethernet, USB, serial and display ports, power input, antenna and main board.');
}

export function hmiPanel(): SceneModel {
    const b = new Builder('HMI touch panel');
    b.add('hmi-bezel', 'Front bezel', 'Sealed front (IP65) that sits in the panel cut-out.', ext(rr(1.6, 1.15, 0.06), 0.08, [], 0.02), 'alu-dark', { rot: [90, 0, 0] });
    b.add('hmi-screen', 'Touch screen', 'Shows the process and takes the operator’s input.', box(1.36, 0.92, 0.01), 'screen-on', { at: [0, 0, 0.045], behaviour: 'indicator' });
    b.add('hmi-glass', 'Touch film', 'Resistive or capacitive touch layer over the display.', box(1.4, 0.96, 0.005), 'glass-clear', { at: [0, 0, 0.052] });
    b.add('hmi-body', 'Rear housing', 'Holds the display and the computer.', ext(rr(1.45, 1.0, 0.05), 0.28, [], 0.02), 'black-plastic', { at: [0, 0, -0.18], rot: [90, 0, 0], ex: [0, 0, -0.6] });
    for (const [x, y] of [[-0.75, 0], [0.75, 0], [0, 0.55], [0, -0.55]]) b.add(`hmi-clip-${x}-${y}`, 'Mounting clamp', 'Clamps the panel against the cabinet door.', box(0.12, 0.06, 0.1), 'steel', { at: [x * 0.95, y * 0.95, -0.12], ex: [x, y, -0.3] });
    b.add('hmi-gasket', 'Front gasket', 'Seals the cut-out.', ext(rr(1.5, 1.05, 0.05), 0.02, [rr(1.4, 0.95, 0.05)]), 'rubber', { at: [0, 0, -0.05], rot: [90, 0, 0] });
    [0, 1].forEach((i) => b.add(`hmi-eth-${i + 1}`, 'Ethernet port', 'Connects to the PLC network.', box(0.14, 0.12, 0.08), 'connector-metal', { at: [-0.3 + i * 0.2, -0.38, -0.34], ex: [0, 0, -0.6] }));
    b.add('hmi-power', 'Power terminal', '24 V DC supply.', box(0.18, 0.08, 0.1), 'green-plastic', { at: [0.4, -0.38, -0.34], ex: [0, 0, -0.6] });
    b.add('hmi-usb', 'USB port', 'Recipe and project transfer.', box(0.1, 0.04, 0.06), 'connector-metal', { at: [0.1, -0.38, -0.34], ex: [0, 0, -0.6] });
    return b.model('Platform-created model of a panel-mounted HMI: bezel, touch screen, rear housing, mounting clamps, gasket and ports.');
}

export function variableFrequencyDrive(): SceneModel {
    const b = new Builder('Variable frequency drive');
    b.add('vfd-body', 'Drive housing', 'Wall- or panel-mounted housing.', ext(rr(0.8, 0.7, 0.04), 1.6, [], 0.015), 'light-plastic');
    finBank(b, 'vfd-fin', 9, 0.7, 1.4, 0.2, [0, 0, -0.45], { material: 'alu' });
    b.add('vfd-keypad', 'Keypad and display', 'Set the speed and read the frequency, current and faults.', box(0.4, 0.42, 0.06), 'black-plastic', { at: [0, 0.4, 0.38], ex: [0, 0, 0.5] });
    b.add('vfd-display', 'Display', 'Shows the output frequency.', box(0.3, 0.12, 0.01), 'screen-on', { at: [0, 0.5, 0.415], behaviour: 'indicator', ex: [0, 0, 0.5] });
    [0, 1, 2, 3].forEach((i) => b.add(`vfd-key-${i + 1}`, 'Key', 'Run, stop and adjust keys.', cyl(0.035, 0.02, 16), i === 1 ? 'red-plastic' : i === 0 ? 'green-plastic' : 'grey-plastic', { at: [-0.12 + i * 0.08, 0.3, 0.42], rot: [90, 0, 0], ex: [0, 0, 0.5] }));
    b.add('vfd-cover', 'Terminal cover', 'Covers the power and control terminals.', box(0.76, 0.5, 0.03), 'light-plastic', { at: [0, -0.45, 0.36], ex: [0, 0, 0.6] });
    terminalRow(b, 'vfd-mains', 3, 0.14, [-0.18, -0.5, 0.25], { ex: [0, 0, 0.3] });
    terminalRow(b, 'vfd-motor', 3, 0.14, [0.18, -0.5, 0.25], { ex: [0, 0, 0.3] });
    terminalRow(b, 'vfd-control', 8, 0.07, [0, -0.32, 0.25], { material: 'green-plastic', ex: [0, 0, 0.3] });
    b.add('vfd-dclink', 'DC link capacitors', 'Smooth the rectified mains before the inverter.', cyl(0.1, 0.35, 24), 'blue-plastic', { at: [-0.18, 0.1, 0], ex: [0.9, 0, 0] });
    b.add('vfd-igbt', 'IGBT power module', 'Switches the DC link to make variable-frequency AC for the motor.', box(0.3, 0.06, 0.24), 'black-plastic', { at: [0.15, 0.1, -0.28], ex: [0.9, 0, 0] });
    b.add('vfd-fan', 'Cooling fan', 'Blows air through the heat sink.', cyl(0.15, 0.06, 32), 'black-plastic', { at: [0, -0.83, -0.4], ex: [0, -0.4, 0] });
    return b.model('Platform-created model of a variable frequency drive: housing, heat sink, keypad, terminal cover, mains/motor/control terminals, DC link, IGBT module and fan.');
}

/* ---------------- Field sensors and switches ---------------- */

export function proximitySensor(): SceneModel {
    const b = new Builder('Inductive proximity sensor (M18)', HORIZONTAL);
    b.add('px-barrel', 'Threaded barrel', 'Nickel-plated brass barrel; two nuts set the sensing distance to the target.', lathe(threadProfile(0.17, 0.19, 1.2, 0.07), 48), 'brass', { labelled: true });
    b.add('px-face', 'Sensing face', 'Plastic cap over the coil: metal in front of it changes the coil’s field.', lathe([[0, 0.6], [0.18, 0.6], [0.18, 0.66], [0, 0.68]], 48), 'blue-plastic', { ex: [0, 0.3, 0] });
    b.add('px-coil', 'Ferrite core and coil', 'Oscillator coil: an approaching metal target damps it and switches the output.', tube(0.13, 0.04, 0.12, 32), 'winding-copper', { at: [0, 0.5, 0], ex: [0, 0.65, 0] });
    b.add('px-board', 'Evaluation board', 'Oscillator, comparator and output transistor.', box(0.22, 0.6, 0.03), 'pcb-green', { at: [0, 0.1, 0], ex: [0.5, 0, 0] });
    for (const [k, y] of [['front', 0.3], ['rear', -0.3]] as const) b.add(`px-nut-${k}`, `Lock nut (${k})`, 'Clamps the sensor in its bracket.', ext(hex(0.27), 0.08, [circ(0.19, 32)]), 'steel', { at: [0, y, 0], ex: [0, y > 0 ? 0.4 : -0.4, 0] });
    b.add('px-led', 'Output LED', 'Lights when a target is detected.', cyl(0.04, 0.02, 12), 'led-amber', { at: [0, -0.62, 0.1], behaviour: 'indicator' });
    b.add('px-end', 'Connector end', 'Rear end with the M12 connector.', lathe([[0, -0.6], [0.17, -0.6], [0.15, -0.7], [0, -0.7]], 40), 'black-plastic');
    roundConnector(b, 'px-conn', [0, -0.88, 0], [180, 0, 0], 1.0, { label: 'M12 connector' });
    b.add('px-target', 'Steel target (for reference)', 'The detected object: ferrous metal is detected at the full rated distance.', box(0.5, 0.05, 0.5), 'steel-dark', { at: [0, 0.82, 0], ex: [0, 0.6, 0] });
    return b.model('Platform-created model of a cylindrical M18 inductive proximity sensor: threaded barrel, sensing face, coil, board, lock nuts, LED and M12 connector, with a steel target.');
}

export function photoelectricSensor(): SceneModel {
    const b = new Builder('Photoelectric sensor (retro-reflective)');
    b.add('pe-body', 'Housing', 'Compact rectangular housing with two mounting holes.', ext(rr(0.4, 0.7, 0.05), 1.0, [circ(0.04, 16, 0, 0.25), circ(0.04, 16, 0, -0.25)], 0.015), 'red-plastic', { rot: [0, 90, 0] });
    b.add('pe-lens-tx', 'Emitter lens', 'Sends the red light beam towards the reflector.', cyl(0.11, 0.04, 32), 'glass-dark', { at: [0.36, 0.2, 0], rot: [0, 0, 90] });
    b.add('pe-lens-rx', 'Receiver lens', 'Collects the light returned by the reflector.', cyl(0.11, 0.04, 32), 'glass-dark', { at: [0.36, -0.15, 0], rot: [0, 0, 90] });
    b.add('pe-polar', 'Polarising filters', 'Ignore shiny objects so only the reflector’s light counts.', box(0.01, 0.6, 0.3), 'glass-clear', { at: [0.32, 0.02, 0], ex: [0.4, 0, 0] });
    b.add('pe-led-emitter', 'LED emitter', 'Red light source behind the lens.', cyl(0.03, 0.06, 12), 'led-red', { at: [0.22, 0.2, 0], rot: [0, 0, 90], ex: [0.2, 0, 0] });
    b.add('pe-photo', 'Photodiode', 'Receives the returned light.', box(0.04, 0.06, 0.06), 'black-plastic', { at: [0.22, -0.15, 0], ex: [0.2, 0, 0] });
    b.add('pe-led-out', 'Output LED', 'Yellow: output on.', cyl(0.025, 0.02, 12), 'led-amber', { at: [0, 0.52, 0.12], behaviour: 'indicator' });
    b.add('pe-led-stab', 'Stability LED', 'Green: enough light margin.', cyl(0.025, 0.02, 12), 'led-green', { at: [0, 0.52, -0.12], behaviour: 'indicator' });
    b.add('pe-pot', 'Sensitivity adjuster', 'Sets the switching threshold.', cyl(0.04, 0.02, 16), 'grey-plastic', { at: [-0.12, 0.52, 0] });
    roundConnector(b, 'pe-conn', [0, -0.55, 0], [180, 0, 0], 0.8, { label: 'M8 connector' });
    b.add('pe-reflector', 'Reflector (for reference)', 'Prismatic reflector across the conveyor that returns the beam.', ext(circ(0.3, 6), 0.06), 'red-plastic', { at: [1.6, 0.05, 0], rot: [0, 0, 90], ex: [0.5, 0, 0] });
    b.add('pe-beam', 'Light beam (teaching aid)', 'Shows the path of the beam; an object breaking it switches the output.', rod([0.38, 0.05, 0], [1.57, 0.05, 0], 0.012), 'led-red');
    return b.model('Platform-created model of a retro-reflective photoelectric sensor: housing, emitter and receiver lenses, polarising filters, LEDs, adjuster, M8 connector and its reflector.');
}

export function limitSwitch(): SceneModel {
    const b = new Builder('Mechanical limit switch');
    b.add('ls-body', 'Metal body', 'Die-cast body holding the snap-action contacts.', ext(rr(0.6, 0.45, 0.05), 1.0, [], 0.015), 'alu', { at: [0, -0.2, 0] });
    b.add('ls-cover', 'Contact cover', 'Removed to wire the contacts.', box(0.56, 0.6, 0.03), 'alu-dark', { at: [0, -0.3, 0.24], ex: [0, 0, 0.5] });
    b.add('ls-head', 'Rotary head', 'Turns the lever movement into a push on the contact plunger; it can be turned in 90 degree steps.', cyl(0.18, 0.3, 32), 'alu', { at: [0, 0.42, 0], rot: [90, 0, 0] });
    b.add('ls-shaft', 'Lever shaft', 'Carries the lever.', cyl(0.04, 0.12, 16), 'steel', { at: [0, 0.42, 0.21], rot: [90, 0, 0] });
    b.add('ls-lever', 'Roller lever arm', 'Pushed by a cam or the moving part; the angle at which the switch operates is fixed in the head.', box(0.06, 0.6, 0.04), 'steel', { at: [0.18, 0.62, 0.28], rot: [0, 0, -35], behaviour: 'actuator', ex: [0, 0, 0.3] });
    b.add('ls-roller', 'Roller', 'Rolls on the cam.', cyl(0.1, 0.08, 32), 'black-plastic', { at: [0.36, 0.86, 0.28], rot: [90, 0, 0], behaviour: 'rotating', ex: [0, 0, 0.3] });
    b.add('ls-contact', 'Snap-action contact block', 'Normally open and normally closed contacts with positive opening.', box(0.36, 0.3, 0.2), 'grey-plastic', { at: [0, -0.3, 0.1], ex: [0, 0, 0.9] });
    b.add('ls-gland', 'Cable entry', 'Threaded entry for the cable gland.', cyl(0.09, 0.12, 24), 'black-plastic', { at: [0, -0.76, 0] });
    b.add('ls-cam', 'Cam (for reference)', 'The moving machine part that operates the switch.', box(0.6, 0.12, 0.3), 'steel-dark', { at: [0.6, 1.05, 0.28], ex: [0.3, 0.3, 0] });
    return b.model('Platform-created model of a mechanical limit switch: metal body, rotary head, roller lever, snap-action contact block and cable entry, with a cam.');
}

/* ---------------- Pneumatics ---------------- */

export function pneumaticCylinder(): SceneModel {
    const b = new Builder('Pneumatic cylinder (ISO profile)', HORIZONTAL);
    b.add('pc-barrel', 'Profile barrel (see-through)', 'Extruded tube with sensor slots; drawn see-through to show the piston.', ext(rr(0.5, 0.5, 0.07), 1.6, [circ(0.2, 48)]), 'housing-see-through');
    b.add('pc-cap-front', 'Front end cap', 'Holds the rod bearing and seal.', ext(rr(0.56, 0.56, 0.06), 0.18, [circ(0.07, 24)], 0.01), 'alu', { at: [0, 0.89, 0], ex: [0, 0.4, 0] });
    b.add('pc-cap-rear', 'Rear end cap', 'Closes the rear chamber.', ext(rr(0.56, 0.56, 0.06), 0.18, [], 0.01), 'alu', { at: [0, -0.89, 0], ex: [0, -0.4, 0] });
    b.add('pc-piston', 'Piston with seals', 'Air on one side pushes it; a magnet ring lets sensors see the position.', cyl(0.2, 0.14, 48), 'alu-dark', { at: [0, 0.1, 0], behaviour: 'translating', ex: [0, 0.2, 0.6] });
    b.add('pc-magnet', 'Magnet ring', 'Detected through the barrel wall by the reed or Hall sensor.', tube(0.205, 0.17, 0.04, 48), 'magnet-n', { at: [0, 0.1, 0], parent: 'pc-piston' });
    b.add('pc-rod', 'Piston rod', 'Hard-chromed rod that pushes the load.', cyl(0.06, 1.4, 32), 'shaft-steel', { at: [0, 0.8, 0], behaviour: 'translating', ex: [0, 0.2, 0.6] });
    b.add('pc-rod-nut', 'Rod nut', 'Fixes the attachment to the rod.', ext(hex(0.1), 0.08, [circ(0.06, 24)]), 'steel', { at: [0, 1.4, 0], ex: [0, 0.2, 0.6] });
    for (const [k, y] of [['a', 0.86], ['b', -0.86]] as const) b.add(`pc-port-${k}`, `Air port ${k.toUpperCase()}`, k === 'a' ? 'Air here retracts the rod.' : 'Air here extends the rod.', cyl(0.05, 0.1, 20), 'brass', { at: [0.3, y, 0], rot: [0, 0, 90] });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.add(`pc-tie-${x}-${z}`, 'Cap screw', 'Holds the end caps on the profile.', cyl(0.025, 0.04, 12), 'black-oxide', { at: [x * 0.2, -0.99, z * 0.2] });
    b.add('pc-sensor', 'Position sensor (in slot)', 'Clamped in the slot; switches when the piston magnet passes.', box(0.04, 0.2, 0.05), 'black-plastic', { at: [0.26, 0.1, 0], behaviour: 'sensor' });
    return b.model('Platform-created model of a double-acting ISO profile cylinder: barrel drawn see-through, end caps, piston with magnet ring, rod, rod nut, ports and a slot sensor.');
}

export function pneumaticValve(): SceneModel {
    const b = new Builder('5/2 solenoid valve');
    b.add('pv-body', 'Valve body (see-through)', 'Aluminium body with the bore for the spool; drawn see-through.', ext(rr(1.3, 0.36, 0.04), 0.5, [], 0.01), 'housing-see-through');
    b.add('pv-spool', 'Spool', 'Slides to connect port 1 to 2 or to 4, switching the cylinder direction.', lathe([[0, -0.6], [0.07, -0.6], [0.07, -0.45], [0.045, -0.4], [0.045, -0.2], [0.07, -0.15], [0.07, 0.05], [0.045, 0.1], [0.045, 0.3], [0.07, 0.35], [0.07, 0.6], [0, 0.6]], 32), 'steel', { rot: [0, 0, 90], behaviour: 'translating', ex: [0, 0.6, 0] });
    b.add('pv-solenoid', 'Solenoid pilot', 'Coil energised by the controller: pilot air moves the spool.', ext(rr(0.36, 0.36, 0.03), 0.4, [], 0.01), 'black-plastic', { at: [-0.85, 0.02, 0], rot: [0, 0, 90], ex: [-0.5, 0, 0] });
    b.add('pv-coil-plug', 'Coil connector', 'Electrical connection to the coil.', box(0.22, 0.12, 0.3), 'grey-plastic', { at: [-0.85, 0.26, 0], ex: [-0.5, 0.3, 0] });
    b.add('pv-led', 'Coil LED', 'Lights when the coil is energised.', cyl(0.025, 0.02, 12), 'led-amber', { at: [-0.85, 0.33, 0.1], behaviour: 'indicator', ex: [-0.5, 0.3, 0] });
    b.add('pv-override', 'Manual override', 'Push to switch the valve by hand during setup.', cyl(0.035, 0.04, 16), 'yellow-plastic', { at: [-0.68, 0.22, 0] });
    b.add('pv-spring', 'Return spring cap', 'Spring returns the spool when the coil is off (monostable).', ext(rr(0.3, 0.3, 0.04), 0.14, [], 0.01), 'black-plastic', { at: [0.72, 0, 0], rot: [0, 0, 90], ex: [0.4, 0, 0] });
    const ports: [string, string, number, number][] = [['1', 'Port 1: supply', 0, -1], ['3', 'Port 3: exhaust', -0.35, -1], ['5', 'Port 5: exhaust', 0.35, -1], ['2', 'Port 2: to cylinder', -0.18, 1], ['4', 'Port 4: to cylinder', 0.18, 1]];
    for (const [n, label, x, side] of ports) b.add(`pv-port-${n}`, label, 'Push-in fitting for the air tube.', lathe([[0.03, 0], [0.07, 0], [0.07, 0.08], [0.06, 0.14], [0.03, 0.14]], 24), side > 0 ? 'blue-plastic' : 'black-plastic', { at: [x, side * 0.25, 0], rot: side > 0 ? [0, 0, 0] : [180, 0, 0] });
    b.add('pv-base', 'Sub-base (manifold)', 'Several valves can share one supply and exhaust in a manifold.', box(1.3, 0.12, 0.6), 'alu', { at: [0, -0.32, 0], ex: [0, -0.4, 0] });
    return b.model('Platform-created model of a 5/2 single-solenoid valve: body drawn see-through with its spool, solenoid pilot, coil plug, manual override, return spring and five ports.');
}

export function frlUnit(): SceneModel {
    const b = new Builder('Filter-regulator-lubricator (FRL)');
    const units: [string, string, string, number][] = [['frl-filter', 'Filter', 'Removes water and dirt; the drain empties the bowl.', -0.6], ['frl-reg', 'Regulator', 'Holds the outlet pressure steady at the set value.', 0], ['frl-lub', 'Lubricator', 'Adds a fine oil mist for tools that need it.', 0.6]];
    for (const [id, label, role, x] of units) {
        const g = b.group(id, label, role, { at: [x, 0, 0], ex: [x * 0.7, 0, 0] });
        b.add(`${id}-head`, `${label} head`, 'Aluminium head with the internal passages.', ext(rr(0.5, 0.5, 0.04), 0.45, [], 0.01), 'alu', { parent: g, at: [0, 0.4, 0] });
        b.add(`${id}-bowl`, `${label} bowl`, 'Clear bowl with a metal guard.', lathe([[0, -0.55], [0.1, -0.55], [0.18, -0.4], [0.2, 0.15], [0, 0.15]], 40), 'glass-clear', { parent: g, at: [0, -0.02, 0] });
        b.add(`${id}-guard`, 'Bowl guard', 'Protects the bowl.', lathe([[0.2, 0.0], [0.22, 0.0], [0.22, 0.15], [0.2, 0.15]], 40), 'alu-dark', { parent: g });
    }
    b.add('frl-element', 'Filter element', 'Sintered element that catches particles.', cyl(0.08, 0.35, 24), 'checker-white', { parent: 'frl-filter', at: [0, -0.15, 0] });
    b.add('frl-drain', 'Drain valve', 'Lets out the collected water.', cyl(0.04, 0.1, 16), 'black-plastic', { parent: 'frl-filter', at: [0, -0.62, 0] });
    b.add('frl-knob', 'Pressure adjusting knob', 'Pull to unlock, turn to set the pressure.', cyl(0.13, 0.15, 32), 'black-plastic', { parent: 'frl-reg', at: [0, 0.72, 0] });
    b.add('frl-gauge', 'Pressure gauge', 'Shows the outlet pressure.', cyl(0.16, 0.06, 40), 'steel', { parent: 'frl-reg', at: [0, 0.4, 0.3], rot: [90, 0, 0] });
    b.add('frl-gauge-face', 'Gauge face', 'Dial with the pressure scale.', cyl(0.14, 0.005, 40), 'checker-white', { parent: 'frl-reg', at: [0, 0.4, 0.335], rot: [90, 0, 0] });
    b.add('frl-oil-screw', 'Oil feed adjuster', 'Sets the drip rate.', cyl(0.05, 0.08, 16), 'brass', { parent: 'frl-lub', at: [0, 0.68, 0] });
    for (const [k, x] of [['in', -0.95], ['out', 0.95]] as const) b.add(`frl-port-${k}`, k === 'in' ? 'Air inlet' : 'Air outlet', k === 'in' ? 'Compressed air from the supply.' : 'Clean, regulated air to the machine.', cyl(0.07, 0.15, 24), 'brass', { at: [x, 0.4, 0], rot: [0, 0, 90] });
    b.add('frl-bracket', 'Wall bracket', 'Mounts the unit.', box(1.7, 0.08, 0.06), 'steel', { at: [0, 0.4, -0.3] });
    return b.model('Platform-created model of a modular FRL unit: filter with element and drain, regulator with knob and gauge, lubricator, inlet and outlet ports.');
}

export function fixtureClamp(): SceneModel {
    const b = new Builder('Pneumatic swing clamp on a fixture');
    b.add('fc-plate', 'Fixture base plate', 'Locates the workpiece on pins and carries the clamps.', box(2.0, 0.12, 1.2), 'steel-dark', { at: [0, -0.4, 0] });
    for (const [x, z] of [[-0.6, -0.3], [0.6, 0.3]]) b.add(`fc-pin-${x}`, 'Locating pin', 'Positions the workpiece repeatably.', lathe([[0, 0], [0.05, 0], [0.05, 0.12], [0.03, 0.16], [0, 0.16]], 24), 'steel', { at: [x, -0.34, z] });
    b.add('fc-part', 'Workpiece (for reference)', 'The part being held for machining or assembly.', box(1.5, 0.2, 0.8), 'grey-paint', { at: [0, -0.22, 0], ex: [0, 0.6, 0] });
    b.add('fc-body', 'Clamp cylinder body', 'Double-acting cylinder: the rod turns 90 degrees as it retracts.', ext(rr(0.4, 0.4, 0.05), 0.7, [], 0.01), 'alu', { at: [1.1, -0.05, 0] });
    b.add('fc-rod', 'Swing rod', 'Rises, swings over the part and pulls down.', cyl(0.06, 0.4, 24), 'shaft-steel', { at: [1.1, 0.45, 0], behaviour: 'translating', ex: [0, 0.4, 0] });
    b.add('fc-arm', 'Clamp arm', 'Presses the workpiece onto the fixture.', ext(rr(0.6, 0.14, 0.06), 0.12, [], 0.01), 'black-oxide', { at: [0.85, 0.6, 0], ex: [0, 0.4, 0] });
    b.add('fc-pad', 'Pressure pad', 'Swivel pad that spreads the clamping force.', cyl(0.06, 0.1, 20), 'steel', { at: [0.6, 0.5, 0], ex: [0, 0.4, 0] });
    for (const y of [0.1, -0.2]) b.add(`fc-port-${y}`, 'Air port', 'Clamp and release air connections.', cyl(0.04, 0.08, 16), 'brass', { at: [1.32, y, 0], rot: [0, 0, 90] });
    b.add('fc-toggle', 'Manual toggle clamp', 'Over-centre clamp for a second clamping point.', box(0.5, 0.08, 0.1), 'red-plastic', { at: [-1.0, 0.0, 0], rot: [0, 0, 25] });
    b.add('fc-toggle-base', 'Toggle clamp base', 'Bolted to the plate.', box(0.25, 0.2, 0.25), 'steel', { at: [-1.1, -0.25, 0] });
    return b.model('Platform-created model of a fixture with a pneumatic swing clamp, locating pins, a manual toggle clamp and a reference workpiece.');
}

/* ---------------- Material flow ---------------- */

export function conveyor(): SceneModel {
    const b = new Builder('Belt conveyor section');
    for (const z of [-0.45, 0.45]) b.add(`cv-frame-${z > 0 ? 'r' : 'l'}`, 'Side frame', 'Aluminium profile that carries the rollers and guides.', ext(rr(2.6, 0.08, 0.02), 0.22, [], 0.005), 'alu', { at: [0, 0, z], rot: [90, 0, 0] });
    for (const x of [-1.25, 1.25]) b.add(`cv-pulley-${x > 0 ? 'drive' : 'tail'}`, x > 0 ? 'Drive pulley' : 'Tail pulley', x > 0 ? 'Driven by the gear motor; pulls the belt.' : 'Turns the belt round; it carries the tension adjuster.', cyl(0.1, 0.84, 32), 'steel', { at: [x, 0, 0], rot: [90, 0, 0], behaviour: 'rotating' });
    b.add('cv-belt-top', 'Belt (carrying side)', 'Fabric-reinforced belt that carries the product.', box(2.5, 0.02, 0.8), 'belt', { at: [0, 0.11, 0] });
    b.add('cv-belt-bottom', 'Belt (return side)', 'Return run of the belt.', box(2.5, 0.02, 0.8), 'belt', { at: [0, -0.11, 0] });
    b.add('cv-bed', 'Slider bed', 'Sheet under the belt that supports the load.', box(2.4, 0.03, 0.82), 'steel-dark', { at: [0, 0.085, 0] });
    for (const z of [-0.5, 0.5]) b.add(`cv-guide-${z}`, 'Side guide rail', 'Keeps the product on the belt.', box(2.5, 0.06, 0.03), 'yellow-plastic', { at: [0, 0.3, z] });
    for (const [x, z] of [[-1.1, -0.45], [-1.1, 0.45], [1.1, -0.45], [1.1, 0.45]]) b.add(`cv-leg-${x}-${z}`, 'Support leg', 'Adjustable-height stand.', box(0.08, 0.8, 0.08), 'alu', { at: [x, -0.5, z] });
    b.add('cv-motor', 'Gear motor', 'Drives the head pulley through a right-angle gearbox.', lathe([[0, 0], [0.12, 0], [0.12, 0.45], [0, 0.45]], 32), 'blue-paint', { at: [1.25, 0, -0.5], rot: [-90, 0, 0], ex: [0, 0, -0.5] });
    b.add('cv-gearbox', 'Right-angle gearbox', 'Reduces the motor speed to the belt speed.', box(0.25, 0.25, 0.2), 'blue-paint', { at: [1.25, 0, -0.55], ex: [0, 0, -0.5] });
    b.add('cv-carton', 'Carton (for reference)', 'Product on the belt.', box(0.4, 0.3, 0.35), 'carton', { at: [-0.3, 0.27, 0], ex: [0, 0.6, 0] });
    return b.model('Platform-created model of a belt conveyor section: side frames, drive and tail pulleys, belt, slider bed, guides, legs and gear motor.');
}

export function conveyorStopper(): SceneModel {
    const b = new Builder('Pneumatic conveyor stopper');
    b.add('cs-body', 'Stopper cylinder body', 'Mounted under the conveyor between the belts.', ext(rr(0.4, 0.4, 0.05), 0.9, [], 0.01), 'alu');
    b.add('cs-rod', 'Stop rod', 'Raised by air to stop the carrier; lowered to let it pass.', cyl(0.07, 0.4, 32), 'shaft-steel', { at: [0, 0.6, 0], behaviour: 'translating', ex: [0, 0.4, 0] });
    b.add('cs-head', 'Damped stop head', 'Rocker with an oil damper that brings the carrier to rest without a shock.', box(0.3, 0.2, 0.36), 'black-oxide', { at: [0, 0.88, 0], ex: [0, 0.6, 0] });
    b.add('cs-roller', 'Contact roller', 'Rolls against the carrier so the stopper can lower under load.', cyl(0.08, 0.3, 24), 'black-plastic', { at: [0.18, 0.96, 0], rot: [90, 0, 0], ex: [0, 0.6, 0] });
    b.add('cs-damper', 'Damper adjuster', 'Sets the damping to suit the carrier weight.', cyl(0.04, 0.1, 16), 'brass', { at: [-0.18, 0.88, 0], rot: [0, 0, 90], ex: [0, 0.6, 0] });
    b.add('cs-flange', 'Mounting flange', 'Bolts the stopper to the conveyor cross-member.', ext(rr(0.6, 0.6, 0.05), 0.06, [circ(0.08, 24)], 0.01), 'steel', { at: [0, 0.48, 0] });
    for (const y of [0.25, -0.25]) b.add(`cs-port-${y}`, 'Air port', 'Raise and lower air connections.', cyl(0.04, 0.08, 16), 'brass', { at: [0.24, y, 0], rot: [0, 0, 90] });
    b.add('cs-sensor', 'Position sensor', 'Signals whether the stopper is up or down.', box(0.04, 0.2, 0.05), 'black-plastic', { at: [-0.21, 0, 0], behaviour: 'sensor' });
    b.add('cs-carrier', 'Workpiece carrier (for reference)', 'Pallet held by the stopper.', box(0.9, 0.12, 0.6), 'grey-plastic', { at: [-0.62, 1.0, 0], ex: [-0.5, 0.3, 0] });
    return b.model('Platform-created model of a damped pneumatic stopper with its mounting flange, ports and sensor, holding a workpiece carrier.');
}

export function partsFeeder(): SceneModel {
    const b = new Builder('Vibratory bowl feeder');
    b.add('pf-base', 'Drive base', 'Electromagnetic drive and leaf springs that vibrate the bowl.', lathe([[0, -0.6], [0.55, -0.6], [0.55, -0.2], [0, -0.2]], 64), 'grey-paint', { ex: [0, -0.5, 0] });
    for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        b.add(`pf-spring-${i + 1}`, 'Leaf spring pack', 'Angled springs make the bowl twist and lift, so parts climb the track.', box(0.05, 0.28, 0.16), 'steel', { at: [0.42 * Math.cos(a), -0.12, 0.42 * Math.sin(a)], rot: [15, (-a * 180) / Math.PI, 0], ex: [0, -0.3, 0] });
    }
    b.add('pf-magnet', 'Drive magnet', 'Pulses at mains frequency to drive the vibration.', cyl(0.2, 0.2, 32), 'winding-copper', { at: [0, -0.35, 0], ex: [0, -0.8, 0] });
    b.add('pf-bowl', 'Stainless bowl', 'Holds the bulk parts.', lathe([[0, 0], [0.7, 0.05], [0.75, 0.55], [0.72, 0.55], [0.67, 0.08], [0, 0.03]], 72), 'steel', { ex: [0, 0.3, 0] });
    for (let i = 0; i < 18; i += 1) {
        const a = (i / 18) * Math.PI * 2;
        b.add(`pf-track-${i + 1}`, 'Spiral track', 'Inside ramp the parts climb; tooling at the top turns them all the same way.', box(0.22, 0.02, 0.1), 'steel', { at: [0.64 * Math.cos(a), 0.06 + (i / 18) * 0.45, 0.64 * Math.sin(a)], rot: [0, (-a * 180) / Math.PI + 90, 8], parent: 'pf-bowl' });
    }
    b.add('pf-outlet', 'Linear track outlet', 'Takes the oriented parts to the pick point.', box(0.9, 0.08, 0.14), 'steel', { at: [1.15, 0.5, 0], ex: [0.4, 0.3, 0] });
    b.add('pf-sensor', 'Queue sensor', 'Stops the feeder when the track is full.', box(0.08, 0.1, 0.08), 'black-plastic', { at: [1.4, 0.6, 0], behaviour: 'sensor', ex: [0.4, 0.3, 0] });
    for (let i = 0; i < 10; i += 1) b.add(`pf-part-${i + 1}`, 'Part (for reference)', 'Small part being fed.', cyl(0.04, 0.06, 12), 'brass', { at: [0.2 * Math.cos(i * 1.9), 0.08, 0.25 * Math.sin(i * 1.9)], parent: 'pf-bowl' });
    return b.model('Platform-created model of a vibratory bowl feeder: drive base, leaf springs, drive magnet, bowl with spiral track, outlet track and queue sensor.');
}

