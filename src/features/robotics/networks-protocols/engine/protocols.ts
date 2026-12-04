/**
 * Task 15 Networks & Protocols Lab: the protocol knowledge service. Pure data and functions.
 *
 * Evidence on an entry:
 *   Inferred : the project research names the protocol at the cited place; the description
 *              is standard engineering teaching text.
 *   Generic  : the protocol is not in the project research; general engineering knowledge.
 *
 * Only qualitative, widely documented characteristics are stated. No cycle times, data rates,
 * node counts, distances or compatibility claims are given: none is established by the
 * project research. Where a detail is not established it reads "Public information
 * insufficient to verify this detail."
 */

import { DOC_MAIN } from '../../industry-map/data/explorerSources';
import type { EvidenceLabel } from '../../industry-map/schemas/explorer';
import type { SourceReference } from '../../knowledge/schemas/types';

export const UNVERIFIED = 'Public information insufficient to verify this detail.';

export interface ProtocolSource extends SourceReference {
    /** Text that appears on the cited page of the research. */
    match: string;
}

const s = (match: string, section: string, page: number): ProtocolSource => ({ documentName: DOC_MAIN, section, page, evidenceType: 'finding', match });

export type ProtocolCategory = 'Serial fieldbus' | 'Industrial Ethernet' | 'Device-level link' | 'Data exchange and messaging';
export const PROTOCOL_CATEGORIES: ProtocolCategory[] = ['Serial fieldbus', 'Industrial Ethernet', 'Device-level link', 'Data exchange and messaging'];

/** A communication job, used by the comparison and by the protocol-identification exercise. */
export type UseCase = 'cyclic-io-ethernet' | 'motion-drives' | 'serial-multidrop' | 'device-bus-embedded' | 'sensor-point-to-point' | 'structured-data-upward' | 'telemetry-broker';

export interface ProtocolEntry {
    id: string;
    name: string;
    category: ProtocolCategory;
    /** Who talks to whom, and who starts. */
    architecture: string;
    medium: string;
    topology: string;
    applications: string[];
    deviceExamples: string[];
    characteristics: string[];
    advantages: string[];
    limitations: string[];
    relatedIds: string[];
    useCases: UseCase[];
    /** Existing Glossary term, when there is one. */
    glossaryTermId: string | null;
    evidence: EvidenceLabel;
    sources: ProtocolSource[];
}

const LISTED = s('Modbus TCP/RTU, CANopen, IO-Link', '§13', 83);
const ETHERNETS = s('EtherCAT, PROFINET and EtherNet/IP', '§1', 6);

export const PROTOCOLS: ProtocolEntry[] = [
    {
        id: 'modbus-rtu', name: 'Modbus RTU', category: 'Serial fieldbus',
        architecture: 'One client (master) polls the servers (slaves) one after another; a server only answers when asked.',
        medium: 'Serial line, commonly RS-485.', topology: 'A multi-drop line: every device on the same pair of wires, each with its own station address.',
        applications: ['Reading meters, drives and simple instruments', 'Connecting older or low-cost devices to a controller'],
        deviceExamples: ['Energy meter', 'Variable-speed drive', 'Temperature controller'],
        characteristics: ['Request and response of numbered registers and coils', 'The data has no built-in meaning: a register map from the device maker is needed'],
        advantages: ['Simple and openly documented', 'Supported by a very wide range of devices'],
        limitations: ['Only one client asks, so devices cannot report by themselves', 'No authentication or encryption in the protocol'],
        relatedIds: ['modbus-tcp'], useCases: ['serial-multidrop'], glossaryTermId: null, evidence: 'Inferred', sources: [LISTED],
    },
    {
        id: 'modbus-tcp', name: 'Modbus TCP', category: 'Industrial Ethernet',
        architecture: 'Client and server: a client opens a connection and asks; the server answers.',
        medium: 'Ethernet, carried over TCP/IP.', topology: 'Any Ethernet layout, normally a star through switches. Devices are addressed by IP address.',
        applications: ['HMI or supervisory software reading a controller', 'Linking controllers of different makes'],
        deviceExamples: ['PLC', 'HMI', 'Gateway', 'Robot controller interface'],
        characteristics: ['The same register and coil model as Modbus RTU', 'Polled: the update rate is whatever the client asks for'],
        advantages: ['Runs on ordinary Ethernet equipment', 'Simple to implement and to diagnose'],
        limitations: ['Not designed for time-critical cyclic control', 'No authentication or encryption in the protocol'],
        relatedIds: ['modbus-rtu', 'opc-ua'], useCases: [], glossaryTermId: null, evidence: 'Inferred', sources: [s('EtherNet/IP, Modbus TCP,', '§2.2', 9), LISTED],
    },
    {
        id: 'profinet', name: 'PROFINET', category: 'Industrial Ethernet',
        architecture: 'An IO controller (usually the PLC) exchanges cyclic data with IO devices; each side sends its data on a fixed cycle.',
        medium: 'Industrial Ethernet.', topology: 'Star, line or ring through industrial switches. An IO device is identified by its device name as well as its address.',
        applications: ['PLC to remote I/O, drives and valve terminals', 'PLC to robot controller signal exchange'],
        deviceExamples: ['PLC', 'Remote I/O station', 'Drive', 'Robot controller'],
        characteristics: ['Cyclic exchange of I/O data plus acyclic diagnostics', 'A device whose name does not match the configuration is not taken into the data exchange'],
        advantages: ['Diagnostics are part of the protocol', 'Standard Ethernet services can share the same cable'],
        limitations: ['Devices must be named and configured to match the controller project', 'Cyclic data is not protected by the basic protocol: the network has to be separated and controlled'],
        relatedIds: ['profibus', 'ethernet-ip', 'ethercat'], useCases: ['cyclic-io-ethernet'], glossaryTermId: 'profinet', evidence: 'Inferred', sources: [ETHERNETS, s('PROFINET device in a', '§4.4', 48)],
    },
    {
        id: 'profibus', name: 'PROFIBUS', category: 'Serial fieldbus',
        architecture: 'Masters poll their slaves; where there are several masters they pass the right to send between them.',
        medium: 'Serial line, commonly RS-485 (PROFIBUS DP).', topology: 'A line with a terminating resistor at each end. Each station has a bus address.',
        applications: ['PLC to remote I/O and drives in existing plants'],
        deviceExamples: ['PLC', 'Remote I/O station', 'Drive'],
        characteristics: ['Cyclic exchange of I/O data between a master and its slaves', 'Sensitive to wiring: termination and cable routing matter'],
        advantages: ['Long established, with a large installed base'],
        limitations: ['A serial bus: one wiring fault can disturb every station on the segment', 'New plants are generally built on industrial Ethernet instead'],
        relatedIds: ['profinet', 'modbus-rtu'], useCases: ['serial-multidrop'], glossaryTermId: null, evidence: 'Generic', sources: [],
    },
    {
        id: 'ethernet-ip', name: 'EtherNet/IP', category: 'Industrial Ethernet',
        architecture: 'A scanner (usually the PLC) exchanges cyclic data with adapters; data is produced by one device and consumed by others.',
        medium: 'Industrial Ethernet, using standard TCP and UDP.', topology: 'Star, line or ring through industrial switches. Devices are addressed by IP address.',
        applications: ['PLC to remote I/O, drives and robots'],
        deviceExamples: ['PLC', 'Remote I/O station', 'Drive', 'Robot controller'],
        characteristics: ['Cyclic I/O messages plus request and response messages for configuration and diagnostics', 'Uses the Common Industrial Protocol (CIP) object model'],
        advantages: ['Built on standard Internet protocols', 'Port and connection counters support fault finding'],
        limitations: ['Cyclic traffic can load a badly planned network', 'Not protected by the basic protocol: the network has to be separated and controlled'],
        relatedIds: ['profinet', 'ethercat'], useCases: ['cyclic-io-ethernet'], glossaryTermId: 'ethernet-ip', evidence: 'Inferred', sources: [ETHERNETS, s('EtherNet/IP drop', '§5.2', 52)],
    },
    {
        id: 'ethercat', name: 'EtherCAT', category: 'Industrial Ethernet',
        architecture: 'One main device sends a frame that passes through every sub-device in turn; each reads its outputs and inserts its inputs as the frame goes by.',
        medium: 'Industrial Ethernet cabling, with dedicated EtherCAT devices.', topology: 'Typically a line from device to device, without switches.',
        applications: ['Motion control: a controller with several servo drives', 'Fast I/O close to a machine controller'],
        deviceExamples: ['Motion controller', 'Servo drive', 'I/O terminal'],
        characteristics: ['One frame serves many devices in a cycle', 'Devices can be synchronised with each other'],
        advantages: ['Well suited to synchronised multi-axis motion'],
        limitations: ['Needs EtherCAT-capable devices: ordinary Ethernet devices cannot simply be added to the line', 'A break in the line cuts off the devices behind it unless a ring is used'],
        relatedIds: ['profinet', 'ethernet-ip', 'canopen'], useCases: ['motion-drives'], glossaryTermId: 'ethercat', evidence: 'Inferred', sources: [ETHERNETS, LISTED],
    },
    {
        id: 'canopen', name: 'CANopen', category: 'Serial fieldbus',
        architecture: 'Every node can send on the bus; messages carry an identifier that also sets their priority. Process data is sent without being asked for, and settings are read and written on request.',
        medium: 'CAN bus: a twisted pair.', topology: 'A line with a terminating resistor at each end. Each node has a node number.',
        applications: ['Drives and sensors inside machines', 'Mobile robots and vehicles'],
        deviceExamples: ['Motor controller', 'Encoder', 'Battery management unit'],
        characteristics: ['Every device describes its data in an object dictionary', 'Standard device profiles exist for drives and I/O'],
        advantages: ['Robust two-wire bus with priorities', 'Well suited to compact, embedded machines'],
        limitations: ['Limited message size and bus length', 'Every node shares one bus: a faulty node can disturb all of them'],
        relatedIds: ['ethercat', 'modbus-rtu'], useCases: ['device-bus-embedded'], glossaryTermId: null, evidence: 'Inferred', sources: [LISTED],
    },
    {
        id: 'io-link', name: 'IO-Link', category: 'Device-level link',
        architecture: 'Point to point: one port of an IO-Link master talks to one sensor or actuator.',
        medium: 'A standard unshielded sensor cable.', topology: 'One cable from each device to a port of the master. The master is itself a device on a fieldbus or Ethernet network.',
        applications: ['Sensors and actuators that report values and diagnostics as well as a switching signal'],
        deviceExamples: ['Photoelectric sensor', 'Pressure sensor', 'Valve terminal', 'Gripper'],
        characteristics: ['The research notes that it adds device parameters to the plain signal', 'Not a network: it does not connect devices to each other'],
        advantages: ['Device settings can be stored and written again after a device is replaced', 'Uses ordinary sensor wiring'],
        limitations: ['Only reaches one device per port', 'Needs an IO-Link master to reach the controller'],
        relatedIds: ['profinet', 'ethernet-ip'], useCases: ['sensor-point-to-point'], glossaryTermId: 'io-link', evidence: 'Inferred', sources: [s('IO-Link adds', '§3.2', 20), LISTED],
    },
    {
        id: 'opc-ua', name: 'OPC UA', category: 'Data exchange and messaging',
        architecture: 'Client and server: a client browses, reads, writes and subscribes to data that a server offers. A publish and subscribe form also exists.',
        medium: 'Ethernet, carried over TCP/IP.', topology: 'Any IP network. It usually crosses from the machine network to supervision and production systems.',
        applications: ['Passing machine data to SCADA, MES and other software', 'Exchange between controllers of different makes'],
        deviceExamples: ['PLC', 'Robot controller', 'HMI or SCADA system', 'Edge gateway'],
        characteristics: ['Data is described by an information model, so a value arrives with its meaning', 'Security is part of the standard: certificates, signing and encryption'],
        advantages: ['Vendor neutral', 'Structured data and built-in security'],
        limitations: ['More to configure than a simple register protocol', 'In its client and server form it is not meant for fast cyclic I/O'],
        relatedIds: ['mqtt', 'modbus-tcp'], useCases: ['structured-data-upward'], glossaryTermId: 'opc-ua', evidence: 'Inferred', sources: [s('OPC UA for data exchange', '§1', 6), s('OPC UA/MQTT', '§3.3', 21)],
    },
    {
        id: 'mqtt', name: 'MQTT', category: 'Data exchange and messaging',
        architecture: 'Publish and subscribe through a broker: a device publishes messages under a topic and the broker passes them to every subscriber of that topic.',
        medium: 'Ethernet or wireless, carried over TCP/IP.', topology: 'Every client connects to the broker; clients do not connect to each other.',
        applications: ['Sending production counts and condition data to IT or cloud systems'],
        deviceExamples: ['Edge gateway', 'Monitoring server', 'Smart sensor'],
        characteristics: ['Small messages; the sender does not need to know who receives them', 'The content of a message is not defined by the protocol'],
        advantages: ['Lightweight', 'Easy to add another receiver of the same data'],
        limitations: ['Everything depends on the broker', 'Not meant for control: delivery time is not defined'],
        relatedIds: ['opc-ua'], useCases: ['telemetry-broker'], glossaryTermId: null, evidence: 'Inferred', sources: [s('IO-Link, OPC UA, MQTT', '§2.2', 9), s('OPC UA/MQTT', '§3.3', 21)],
    },
];

export const getProtocol = (id: string): ProtocolEntry | undefined => PROTOCOLS.find((p) => p.id === id);
export const protocolName = (id: string): string => getProtocol(id)?.name ?? id;

export interface ProtocolFilters {
    category?: ProtocolCategory | null;
    query?: string;
}

/** Protocols of a category whose text contains every word of the query. */
export function filterProtocols(filters: ProtocolFilters, catalogue: ProtocolEntry[] = PROTOCOLS): ProtocolEntry[] {
    const words = (filters.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    return catalogue.filter((p) => {
        if (filters.category && p.category !== filters.category) return false;
        const text = [p.name, p.category, p.architecture, p.medium, p.topology, ...p.applications, ...p.deviceExamples, ...p.characteristics].join(' ').toLowerCase();
        return words.every((w) => text.includes(w));
    });
}

export const getRelatedProtocols = (id: string): ProtocolEntry[] => (getProtocol(id)?.relatedIds ?? []).map(getProtocol).filter((p): p is ProtocolEntry => !!p);

export const COMPARISON_ROWS: { id: string; label: string; value: (p: ProtocolEntry) => string }[] = [
    { id: 'category', label: 'Category', value: (p) => p.category },
    { id: 'model', label: 'Communication model', value: (p) => p.architecture },
    { id: 'medium', label: 'Medium', value: (p) => p.medium },
    { id: 'architecture', label: 'Network architecture', value: (p) => p.topology },
    { id: 'applications', label: 'Typical applications', value: (p) => p.applications.join('; ') },
    { id: 'devices', label: 'Device examples', value: (p) => p.deviceExamples.join(', ') },
    { id: 'characteristics', label: 'Characteristics', value: (p) => p.characteristics.join('; ') },
    { id: 'evidence', label: 'Evidence', value: (p) => p.evidence },
];

export const MAX_COMPARE = 3;

export interface Comparison {
    protocols: ProtocolEntry[];
    rows: { id: string; label: string; values: string[]; same: boolean }[];
}

/** A side-by-side comparison of two or three protocols. null for fewer than two known, distinct ids. */
export function compareProtocols(ids: string[]): Comparison | null {
    const protocols = [...new Set(ids)].map(getProtocol).filter((p): p is ProtocolEntry => !!p).slice(0, MAX_COMPARE);
    if (protocols.length < 2) return null;
    return { protocols, rows: COMPARISON_ROWS.map((r) => ({ id: r.id, label: r.label, values: protocols.map(r.value), same: new Set(protocols.map(r.value)).size === 1 })) };
}

export const USE_CASE_TEXT: Record<UseCase, string> = {
    'cyclic-io-ethernet': 'A PLC exchanges cyclic I/O data with a remote I/O station over Ethernet.',
    'motion-drives': 'A motion controller drives several servo axes that must move in step, on a line of devices without switches.',
    'serial-multidrop': 'A controller polls several simple devices that share one serial line.',
    'device-bus-embedded': 'Drives and sensors inside a mobile robot share a two-wire bus on which any node may send.',
    'sensor-point-to-point': 'One sensor reports its measured value and diagnostics over its own ordinary sensor cable.',
    'structured-data-upward': 'A PLC offers named, structured data to supervision software, with certificates and encryption.',
    'telemetry-broker': 'An edge gateway sends production counts to several IT systems through a broker.',
};

/** Every protocol of the catalogue that fits a use case. */
export const protocolsFor = (useCase: UseCase): ProtocolEntry[] => PROTOCOLS.filter((p) => p.useCases.includes(useCase));

/** What this lab does and does not do with protocols. */
export const SIMULATION_LIMITS: string[] = [
    'No protocol stack is implemented. A "message" in this lab is a simulated event with a result, not a frame with real protocol content.',
    'The protocol assigned to a connection decides only its label and, for PROFINET, the device-name check. Timing, frame formats, services and error codes of the real protocols are not reproduced.',
    'Addresses, periods, latencies, loss rates and the three-message watchdog are Practice simulation values.',
    'Routing is simplified: switches and the gateway forward, end devices do not. Subnets, VLANs, ARP and redundancy protocols are not modelled.',
    'The security scenarios are defensive and schematic. They contain no attack technique: "unapproved traffic" is a labelled event inside the simulation.',
    'Nothing here connects to a real network or device.',
];
