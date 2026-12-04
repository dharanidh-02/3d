/**
 * Task 15 Networks & Protocols Lab: learning content and links to other modules.
 *
 * Evidence on a note describes its TEXT:
 *   Verified : the cited research passage states it.
 *   Inferred : the research names the subject at the cited place; the wording is standard
 *              engineering teaching text.
 *   Generic  : general engineering knowledge, not established by the project research.
 */

import { DASHBOARD_MODULES } from '../dashboard/registry';
import type { DashboardModuleDefinition } from '../dashboard/types';
import { GLOSSARY_TERMS } from '../glossary/data/terms';
import { DOC_MAIN } from '../industry-map/data/explorerSources';
import type { EvidenceLabel } from '../industry-map/schemas/explorer';
import type { SourceReference } from '../knowledge/schemas/types';
import { STANDARDS } from '../reference-library/data/standards';

export const MODULE_ID = 'networks-protocols-lab';

export interface NetworkSource extends SourceReference {
    match: string;
}

const s = (match: string, section: string, page: number): NetworkSource => ({ documentName: DOC_MAIN, section, page, evidenceType: 'finding', match });

export type NoteTopic = 'protocols' | 'topology' | 'faults' | 'security';

export interface NetworkNote {
    id: string;
    title: string;
    text: string;
    topics: NoteTopic[];
    glossaryTermIds: string[];
    evidence: EvidenceLabel;
    sources: NetworkSource[];
}

export const NETWORK_NOTES: NetworkNote[] = [
    { id: 'industrial-ethernet', title: 'Industrial networks', text: 'The research names EtherCAT, PROFINET and EtherNet/IP as the networks of an automated cell, with OPC UA for data exchange. Control traffic is cyclic: the same data is exchanged again and again on a fixed period, and a device that misses its data for too long reports a fault.', topics: ['protocols', 'topology'], glossaryTermIds: ['industrial-ethernet', 'profinet', 'ethernet-ip', 'ethercat', 'opc-ua'], evidence: 'Verified', sources: [s('EtherCAT, PROFINET and EtherNet/IP', '§1', 6), s('OPC UA for data exchange', '§1', 6)] },
    { id: 'remote-io', title: 'Remote I/O and device links', text: 'The research describes remote I/O as fieldbus modules that bring sensor and actuator signals to the PLC over a network, with IO-Link adding device parameters to the plain signal.', topics: ['topology', 'protocols'], glossaryTermIds: ['input-output', 'io-link'], evidence: 'Verified', sources: [s('IO-Link adds', '§3.2', 20)] },
    { id: 'data-upward', title: 'Data to the factory level', text: 'The research describes an edge computer or gateway that collects data and links the cell to factory systems through OPC UA or MQTT gateways and historians, with data latency and missing data as its typical problems.', topics: ['topology', 'protocols'], glossaryTermIds: ['opc-ua', 'mes'], evidence: 'Verified', sources: [s('OPC UA/MQTT', '§3.3', 21)] },
    { id: 'diagnosis', title: 'Finding a network fault', text: 'The research sets two network tasks: find a misnamed PROFINET device in a simulated network, and find an intermittent EtherNet/IP drop using counters and captures. Both start from symptoms: which connections are affected, what they have in common, and what the counters of each port say.', topics: ['faults'], glossaryTermIds: ['profinet', 'ethernet-ip'], evidence: 'Verified', sources: [s('PROFINET device in a', '§4.4', 48), s('EtherNet/IP drop', '§5.2', 52)] },
    { id: 'addressing', title: 'Addresses and names', text: 'Every device on an IP network needs an address that no other device uses. Some industrial protocols also identify a device by a configured name. A wrong address, a duplicated address and a wrong name give three different symptoms.', topics: ['faults', 'topology'], glossaryTermIds: ['industrial-ethernet'], evidence: 'Generic', sources: [] },
    { id: 'zones-conduits', title: 'Zones and conduits', text: 'The research lists what a learner should understand from IEC 62443: zones, conduits and security levels. A zone groups devices with the same protection needs; a conduit is the controlled path between two zones.', topics: ['security'], glossaryTermIds: ['iec-62443'], evidence: 'Verified', sources: [s('Zones, conduits,', '§13', 83), s('IEC 62443 security levels, zones', '§2.6.14', 18)] },
    { id: 'ot-security-role', title: 'OT security work', text: 'The research describes the OT cybersecurity engineer as securing robots, PLCs and networks with firewalls and OT monitoring: segmenting networks and reviewing access.', topics: ['security'], glossaryTermIds: ['iec-62443'], evidence: 'Verified', sources: [s('Zones and', '§4.3.2', 45)] },
];

export interface SecurityTopic {
    id: string;
    title: string;
    text: string;
    /** The control of the simulation that shows it, where there is one. */
    control: string | null;
    evidence: EvidenceLabel;
}

/** General, defensive concepts. Beyond zones and conduits they are not established by the project research. */
export const SECURITY_TOPICS: SecurityTopic[] = [
    { id: 'it-ot', title: 'IT and OT separation', text: 'Office systems and control systems have different jobs and different risks. A control device should not be reachable from an office computer.', control: 'Gateway rules between zones', evidence: 'Generic' },
    { id: 'segmentation', title: 'Network segmentation', text: 'Dividing a network into zones limits how far a problem can spread. Only named, needed connections cross from one zone to another.', control: 'Gateway rules between zones', evidence: 'Inferred' },
    { id: 'access-control', title: 'Access control', text: 'Only people and systems with a reason may change a controller, and each is given no more access than the job needs.', control: 'Login required for PLC changes', evidence: 'Generic' },
    { id: 'authentication', title: 'Device and user authentication', text: 'Before a request is accepted, the device checks who is asking. A request from a session that has not logged in is refused.', control: 'Login required for PLC changes', evidence: 'Generic' },
    { id: 'remote-access', title: 'Secure remote access', text: 'Remote access is requested, approved for a purpose and a time, and ended afterwards. It is never left open.', control: 'Approval for each remote session', evidence: 'Generic' },
    { id: 'monitoring', title: 'Industrial network monitoring', text: 'Control traffic is repetitive, so the approved communication can be written down. Anything else that appears is worth a look.', control: 'Allow-list on the cell switch', evidence: 'Inferred' },
    { id: 'asset-inventory', title: 'Asset inventory', text: 'A list of every device that belongs on the network. Without it nobody can say whether a device is supposed to be there.', control: 'Port security on the switches', evidence: 'Generic' },
    { id: 'communication-security', title: 'Communication security', text: 'Some protocols can sign and encrypt their messages; many fieldbus protocols cannot, and rely on the network around them being separated and controlled.', control: null, evidence: 'Generic' },
    { id: 'incident-awareness', title: 'Security incident awareness', text: 'A device that behaves unexpectedly is isolated first, so that it cannot reach anything else, then examined, cleaned and only then reconnected. What happened is recorded and reported.', control: 'Isolate and restore a device', evidence: 'Generic' },
];

export const SECURITY_SCOPE_NOTE = 'A defensive teaching simulation. It contains no attack technique: unapproved communication is a labelled event inside the simulation, and the exercises are about recognising and stopping it.';
export const TUTOR_LIMITS = 'The tutor can explain protocols, topologies, faults and security concepts. It cannot state protocol specifications that are not in the catalogue, change the simulation or reach any real network.';

export interface ModuleLink {
    id: string;
    name: string;
    href: string | null;
    built: boolean;
    icon: string;
    detail: string;
}

export function getModuleLinks(registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): ModuleLink[] {
    const standards = STANDARDS.filter((r) => r.relatedModuleIds.includes(MODULE_ID)).length;
    const terms = GLOSSARY_TERMS.filter((t) => t.categoryId === 'networks').length;
    const detail: Record<string, string> = {
        'reference-library': `${standards} standards linked to this lab, including the security standards`,
        glossary: `${terms} terms on industrial networks`,
        'control-logic-lab': 'The PLC program behind the robot enable carried by the network',
        'machine-operation-lab': 'The robot cell whose controller and HMI communicate here',
        'test-measurement-lab': 'The I/O signals that a remote I/O station carries',
        'monitoring-data-lab': 'What the monitoring server does with the data it receives',
        'digital-twin': 'Will reuse the device, link and zone model of this lab',
        'industry-scenarios': 'Network fault investigation in an industrial setting',
    };
    return Object.keys(detail).flatMap((id) => {
        const mod = registry.find((m) => m.id === id);
        if (!mod) return [];
        const built = mod.implementation === 'built' && !!mod.href;
        return [{ id, name: mod.name, href: built ? mod.href : null, built, icon: mod.icon, detail: detail[id] }];
    });
}

export const getNotes = (topic: NoteTopic): NetworkNote[] => NETWORK_NOTES.filter((n) => n.topics.includes(topic));
export const termName = (id: string): string | null => GLOSSARY_TERMS.find((t) => t.id === id)?.term ?? null;
export const standardName = (id: string): string | null => STANDARDS.find((r) => r.id === id)?.name ?? null;
