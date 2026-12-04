/**
 * Task 15 Networks & Protocols Lab: the network model. Pure data.
 *
 * One practice network: a robot cell, a supervisory level, an office network and an outside
 * connection, joined by an industrial gateway. Devices, addresses, zones and periods are
 * invented for teaching (Practice simulation). No manufacturer's product is represented.
 */

export type DeviceKind = 'plc' | 'robot-controller' | 'hmi' | 'switch' | 'workstation' | 'remote-io' | 'sensor' | 'actuator' | 'gateway' | 'server' | 'office-pc' | 'remote-user' | 'unknown-device';
export type ZoneId = 'cell' | 'supervisory' | 'enterprise' | 'external';

export const ZONES: { id: ZoneId; name: string; purpose: string }[] = [
    { id: 'cell', name: 'Cell network (OT)', purpose: 'The devices that control the machine. Their traffic is cyclic and must not be disturbed.' },
    { id: 'supervisory', name: 'Supervisory network (OT)', purpose: 'Engineering and monitoring systems that need controlled access to the cell.' },
    { id: 'enterprise', name: 'Office network (IT)', purpose: 'Office computers. They have no reason to talk to control devices directly.' },
    { id: 'external', name: 'Outside the plant', purpose: 'Remote users such as a machine supplier. Access is granted for a purpose and a time.' },
];

export interface DeviceDef {
    id: string;
    name: string;
    kind: DeviceKind;
    zone: ZoneId;
    /** Simulated address. null for devices without one. */
    ip: string | null;
    /** PROFINET-style device name, where the device has one. */
    deviceName: string | null;
    /** In the approved asset inventory. */
    inventory: boolean;
    /** Switches and the gateway pass traffic on; end devices do not. */
    forwards: boolean;
    /** Present in the network unless a scenario adds it. */
    optional: boolean;
    x: number;
    y: number;
    description: string;
}

const d = (id: string, name: string, kind: DeviceKind, zone: ZoneId, ip: string | null, x: number, y: number, description: string, extra: Partial<DeviceDef> = {}): DeviceDef => ({ id, name, kind, zone, ip, deviceName: null, inventory: true, forwards: false, optional: false, x, y, description, ...extra });

export const DEVICES: DeviceDef[] = [
    d('plc', 'Cell PLC', 'plc', 'cell', '192.168.10.10', 22, 47, 'Runs the cell program. IO controller for the remote I/O and the robot controller; data server for the HMI and the gateway.', { deviceName: 'plc-cell1' }),
    d('sw-cell', 'Cell switch', 'switch', 'cell', null, 50, 47, 'Industrial Ethernet switch of the cell. Every Ethernet device of the cell is plugged into it.', { forwards: true }),
    d('hmi', 'Operator HMI', 'hmi', 'cell', '192.168.10.12', 80, 42, 'Operator panel. Reads the cell status from the PLC and sends operator commands to it.'),
    d('robot', 'Robot controller', 'robot-controller', 'cell', '192.168.10.11', 80, 53, 'Controls the robot. Receives its enable signal from the PLC and returns its status.', { deviceName: 'robot-cell1' }),
    d('rio', 'Remote I/O station', 'remote-io', 'cell', '192.168.10.13', 50, 59, 'Brings sensor and actuator signals to the PLC over the network. Also the master of the two device links below it.', { deviceName: 'rio-station1' }),
    d('sensor', 'Part sensor', 'sensor', 'cell', null, 36, 66, 'A sensor on its own point-to-point link to the remote I/O station.'),
    d('actuator', 'Valve terminal', 'actuator', 'cell', null, 64, 66, 'An actuator on its own point-to-point link to the remote I/O station.'),
    d('gateway', 'Industrial gateway', 'gateway', 'supervisory', '192.168.10.1', 50, 27, 'Joins the networks and decides what may pass between them. Collects cell data from the PLC and passes it to the monitoring server.', { forwards: true }),
    d('sw-sup', 'Supervisory switch', 'switch', 'supervisory', null, 70, 27, 'Switch of the supervisory network.', { forwards: true }),
    d('workstation', 'Engineering workstation', 'workstation', 'supervisory', '192.168.20.20', 88, 22, 'Used to program and diagnose the PLC. Its access is approved and authenticated.'),
    d('server', 'Monitoring server', 'server', 'supervisory', '192.168.20.30', 88, 32, 'Receives production data published by the gateway.'),
    d('office-pc', 'Office PC', 'office-pc', 'enterprise', '10.0.0.50', 34, 8, 'An ordinary office computer.'),
    d('remote-user', 'Remote user', 'remote-user', 'external', '203.0.113.7', 10, 8, 'Someone connecting from outside the plant.', { inventory: false, optional: true }),
    d('rogue', 'Unknown laptop', 'unknown-device', 'cell', '192.168.10.99', 90, 64, 'A device that is not in the asset inventory.', { inventory: false, optional: true }),
];

export interface LinkDef {
    id: string;
    a: string;
    b: string;
    medium: 'Ethernet' | 'Device link';
    /** Unplugged unless a scenario plugs it in. */
    startsEnabled: boolean;
}

const l = (id: string, a: string, b: string, medium: LinkDef['medium'] = 'Ethernet', startsEnabled = true): LinkDef => ({ id, a, b, medium, startsEnabled });

export const LINKS: LinkDef[] = [
    l('l-plc', 'plc', 'sw-cell'),
    l('l-hmi', 'hmi', 'sw-cell'),
    l('l-robot', 'robot', 'sw-cell'),
    l('l-rio', 'rio', 'sw-cell'),
    l('l-sensor', 'rio', 'sensor', 'Device link'),
    l('l-actuator', 'rio', 'actuator', 'Device link'),
    l('l-uplink', 'sw-cell', 'gateway'),
    l('l-sup', 'gateway', 'sw-sup'),
    l('l-ws', 'workstation', 'sw-sup'),
    l('l-server', 'server', 'sw-sup'),
    l('l-office', 'office-pc', 'gateway'),
    l('l-remote', 'remote-user', 'gateway', 'Ethernet', false),
    l('l-rogue', 'rogue', 'sw-cell', 'Ethernet', false),
];

export interface ConnectionDef {
    id: string;
    name: string;
    source: string;
    destination: string;
    /** Catalogue id, or null for access that is not one catalogue protocol. */
    protocolId: string | null;
    /** How often a message is sent, in milliseconds. */
    periodMs: number;
    /** A response later than this counts as a timeout. */
    timeoutMs: number;
    /** The destination is found by its IP address (false: a direct device link). */
    byAddress: boolean;
    /** The destination must also carry the configured device name. */
    byName: boolean;
    /** Part of the approved communication of the plant. */
    approved: boolean;
    /** Changes something in the destination. */
    write: boolean;
    /** The source has logged in to the destination. */
    authenticated: boolean;
    description: string;
}

const c = (id: string, name: string, source: string, destination: string, protocolId: string | null, periodMs: number, description: string, extra: Partial<ConnectionDef> = {}): ConnectionDef => ({ id, name, source, destination, protocolId, periodMs, timeoutMs: periodMs, byAddress: true, byName: false, approved: true, write: false, authenticated: true, description, ...extra });

/** The approved communication of the plant. */
export const CONNECTIONS: ConnectionDef[] = [
    c('c-plc-rio', 'PLC and remote I/O: cyclic I/O data', 'plc', 'rio', 'profinet', 100, 'The PLC sends outputs and receives inputs every cycle.', { byName: true }),
    c('c-plc-robot', 'PLC and robot controller: signal exchange', 'plc', 'robot', 'profinet', 100, 'The PLC sends the robot enable and receives the robot status every cycle.', { byName: true }),
    c('c-hmi-plc', 'HMI and PLC: status and commands', 'hmi', 'plc', 'opc-ua', 500, 'The HMI reads the cell status and sends operator commands.'),
    c('c-rio-sensor', 'Remote I/O and part sensor', 'rio', 'sensor', 'io-link', 100, 'The sensor value and its diagnostics.', { byAddress: false }),
    c('c-rio-actuator', 'Remote I/O and valve terminal', 'rio', 'actuator', 'io-link', 100, 'The valve commands and the terminal diagnostics.', { byAddress: false }),
    c('c-gw-plc', 'Gateway and PLC: data collection', 'gateway', 'plc', 'opc-ua', 1000, 'The gateway reads production data from the PLC.'),
    c('c-gw-server', 'Gateway and monitoring server: publishing', 'gateway', 'server', 'mqtt', 1000, 'The gateway publishes the collected data to the monitoring server.'),
    c('c-ws-plc', 'Engineering workstation and PLC: engineering access', 'workstation', 'plc', null, 2000, 'Online access for programming and diagnostics. Approved, and the engineer is logged in.', { write: true }),
];

/** Communication that is not approved. It exists only while a security scenario makes it active. */
export const THREAT_CONNECTIONS: ConnectionDef[] = [
    c('t-rogue-plc', 'Unknown laptop to PLC: read requests', 'rogue', 'plc', 'modbus-tcp', 1000, 'Requests from a device that is not in the asset inventory.', { approved: false, authenticated: false }),
    c('t-unauth-write', 'HMI to PLC: change request without login', 'hmi', 'plc', null, 2000, 'A request to change the PLC from a session that has not logged in.', { approved: false, write: true, authenticated: false }),
    c('t-office-plc', 'Office PC to PLC: read requests', 'office-pc', 'plc', 'modbus-tcp', 1000, 'Requests from the office network directly to a control device.', { approved: false, authenticated: false }),
    c('t-hmi-robot', 'HMI to robot controller: unexpected requests', 'hmi', 'robot', 'modbus-tcp', 500, 'Communication that is not in the approved list of the cell.', { approved: false, authenticated: false }),
    c('t-remote-plc', 'Remote user to PLC: remote session', 'remote-user', 'plc', null, 2000, 'A remote session that nobody at the plant has approved.', { approved: false, write: true }),
    c('t-comp-rio', 'HMI to remote I/O: unexpected requests', 'hmi', 'rio', 'modbus-tcp', 500, 'Requests the HMI has no reason to send.', { approved: false, authenticated: false }),
];

export const ALL_CONNECTIONS: ConnectionDef[] = [...CONNECTIONS, ...THREAT_CONNECTIONS];

export interface EnvironmentDef {
    id: string;
    name: string;
    summary: string;
    deviceIds: string[];
}

export const ENVIRONMENTS: EnvironmentDef[] = [
    { id: 'ot', name: 'OT monitoring network (whole plant)', summary: 'The cell, the supervisory level, the office network and the gateway between them.', deviceIds: DEVICES.map((x) => x.id) },
    { id: 'cell', name: 'Industrial Ethernet network of the cell', summary: 'Every device of the cell on one switch.', deviceIds: ['plc', 'sw-cell', 'hmi', 'robot', 'rio', 'sensor', 'actuator'] },
    { id: 'plc-hmi', name: 'PLC to HMI communication', summary: 'A PLC, a switch and an operator panel.', deviceIds: ['plc', 'sw-cell', 'hmi'] },
    { id: 'plc-rio', name: 'PLC to remote I/O communication', summary: 'A PLC, a remote I/O station and its sensor and actuator.', deviceIds: ['plc', 'sw-cell', 'rio', 'sensor', 'actuator'] },
    { id: 'robot', name: 'Robot controller communication', summary: 'A PLC and a robot controller exchanging signals.', deviceIds: ['plc', 'sw-cell', 'robot'] },
];

export const getDevice = (id: string): DeviceDef | undefined => DEVICES.find((x) => x.id === id);
export const getLink = (id: string): LinkDef | undefined => LINKS.find((x) => x.id === id);
export const getConnection = (id: string): ConnectionDef | undefined => ALL_CONNECTIONS.find((x) => x.id === id);
export const getEnvironment = (id: string): EnvironmentDef | undefined => ENVIRONMENTS.find((x) => x.id === id);
export const deviceName = (id: string): string => getDevice(id)?.name ?? id;
export const linkName = (id: string): string => {
    const link = getLink(id);
    return link ? `${deviceName(link.a)} to ${deviceName(link.b)}` : id;
};
export const zoneName = (id: ZoneId): string => ZONES.find((z) => z.id === id)!.name;

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
export function isValidIp(ip: string): boolean {
    const m = IPV4.exec(ip.trim());
    return !!m && m.slice(1).every((part) => Number(part) <= 255);
}

/** Structural check of the model. Returns the problems found. */
export function validateTopology(devices: DeviceDef[] = DEVICES, links: LinkDef[] = LINKS, connections: ConnectionDef[] = ALL_CONNECTIONS): string[] {
    const problems: string[] = [];
    const ids = new Set(devices.map((x) => x.id));
    if (ids.size !== devices.length) problems.push('Two devices share an id.');
    for (const link of links) {
        if (!ids.has(link.a) || !ids.has(link.b)) problems.push(`Link ${link.id} ends at a device that does not exist.`);
        if (link.a === link.b) problems.push(`Link ${link.id} connects a device to itself.`);
    }
    if (new Set(links.map((x) => x.id)).size !== links.length) problems.push('Two links share an id.');
    for (const conn of connections) {
        if (!ids.has(conn.source) || !ids.has(conn.destination)) problems.push(`Connection ${conn.id} names a device that does not exist.`);
        if (conn.source === conn.destination) problems.push(`Connection ${conn.id} has the same source and destination.`);
        if (!(conn.periodMs > 0)) problems.push(`Connection ${conn.id} has no period.`);
    }
    for (const dev of devices) if (dev.ip !== null && !isValidIp(dev.ip)) problems.push(`Device ${dev.id} has an invalid address.`);
    const fixed = devices.filter((x) => x.ip !== null).map((x) => x.ip);
    if (new Set(fixed).size !== fixed.length) problems.push('Two devices start with the same address.');
    return problems;
}
