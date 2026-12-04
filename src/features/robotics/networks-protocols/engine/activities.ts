/**
 * Task 15 Networks & Protocols Lab: guided exercises and the lab reducer. Pure functions.
 *
 * An exercise is judged from the state of the network simulation and from the learner's
 * answers. No answer is typed in here: every key is calculated from the protocol catalogue,
 * the topology or the simulation when the answer is checked.
 */

import { FAULTS, SECURITY_SCENARIOS, advance, approvedActive, createNetwork, duplicateAddresses, getNetworkFault, getScenarioStatus, getSecurityScenario, networkReducer, visibleLinks, type NetworkAction, type NetworkState } from './network';
import { PROTOCOLS, USE_CASE_TEXT, protocolsFor, type UseCase } from './protocols';
import { DEVICES, ZONES, deviceName, getDevice, linkName } from './topology';

export interface Option {
    id: string;
    label: string;
}

export interface ActivityQuestion {
    id: string;
    label: string;
    options: Option[];
}

export interface ActivityDefinition {
    id: string;
    number: number;
    title: string;
    objective: string;
    initialConfiguration: string;
    instructions: string[];
    expectedObservations: string;
    criteria: string;
    /** The part of the workspace the exercise is done in. */
    section: 'protocols' | 'topology' | 'faults' | 'security';
    setup: (fresh: NetworkState) => NetworkState;
    questions: (state: NetworkState) => ActivityQuestion[];
}

const PROTOCOL_OPTIONS: Option[] = PROTOCOLS.map((p) => ({ id: p.id, label: p.name }));
const IDENTIFY: UseCase[] = ['cyclic-io-ethernet', 'telemetry-broker', 'sensor-point-to-point'];
const CAUSE_OPTIONS: Option[] = FAULTS.map((f) => ({ id: f.id, label: f.cause }));
const BUILD_LINKS = ['l-plc', 'l-hmi', 'l-robot'];
const pairId = (ids: string[]): string => [...ids].sort().join('+');
const PAIR_OPTIONS: Option[] = [['hmi', 'robot'], ['plc', 'rio'], ['hmi', 'plc'], ['robot', 'rio']].map((p) => ({ id: pairId(p), label: `${deviceName(p[0])} and ${deviceName(p[1])}` }));

const startFault = (faultId: string) => (fresh: NetworkState): NetworkState => networkReducer(fresh, { type: 'start-fault', faultId, hidden: true });

function unpluggedCell(fresh: NetworkState): NetworkState {
    const cell = networkReducer(fresh, { type: 'set-environment', envId: 'cell' });
    const links = { ...cell.links };
    for (const id of BUILD_LINKS) links[id] = { ...links[id], enabled: false };
    return advance({ ...cell, links }, 1);
}

export const ACTIVITIES: ActivityDefinition[] = [
    { id: 'ex-protocols', number: 1, title: 'Protocol identification', objective: 'Choose a suitable protocol for three communication jobs.', initialConfiguration: 'No network is needed. Use the protocol explorer and the comparison.', instructions: ['Read each job.', 'Look up candidate protocols in the explorer and compare them.', 'Choose a protocol for each job.'], expectedObservations: 'Each job matches the communication model, the medium and the typical use of one kind of protocol.', criteria: 'Each chosen protocol is one the catalogue lists for that job. Where two fit, either is accepted.', section: 'protocols', setup: (s) => s, questions: () => IDENTIFY.map((u) => ({ id: u, label: USE_CASE_TEXT[u], options: PROTOCOL_OPTIONS })) },
    { id: 'ex-topology', number: 2, title: 'Network topology', objective: 'Connect a PLC, an HMI and a robot controller through a switch and see the communication start.', initialConfiguration: 'The cell network with the cables of the PLC, the HMI and the robot controller unplugged.', instructions: ['Select each of the three devices and plug its cable into the cell switch.', 'Watch the connection states change from failed to OK.', 'Submit when the HMI and the robot controller both communicate with the PLC.'], expectedObservations: 'A connection starts only when both of its devices have a path through the switch.', criteria: 'The three cables are plugged in and both connections are OK in the simulation.', section: 'topology', setup: unpluggedCell, questions: () => [] },
    { id: 'ex-troubleshooting', number: 3, title: 'Communication troubleshooting', objective: 'Find out why the HMI no longer communicates with the PLC, and restore it.', initialConfiguration: 'The whole plant network. After a change to the HMI project, the HMI shows no values. The cause is not shown.', instructions: ['Check the link states and the connection history of the HMI.', 'Send test requests from the HMI and compare the addresses.', 'Apply the corrective action, wait for recovery, choose the cause and submit.'], expectedObservations: 'Every link is up and the PLC answers at its own address, yet the HMI connection gets no response.', criteria: 'The cause is identified and every approved connection is OK again.', section: 'faults', setup: startFault('wrong-address'), questions: () => [{ id: 'cause', label: 'What was the cause?', options: CAUSE_OPTIONS }] },
    { id: 'ex-addressing', number: 4, title: 'Device addressing', objective: 'Identify and resolve an address conflict.', initialConfiguration: 'The whole plant network. Since the HMI was replaced, the robot signal exchange drops out again and again. The cause is not shown.', instructions: ['Look at the message history of the affected connection.', 'Send a test request to the address concerned and compare device addresses.', 'Give one device a free address, wait for recovery, name the two devices and submit.'], expectedObservations: 'Valid and invalid answers alternate, and a test request is answered by two devices.', criteria: 'The two devices are named, no address is used twice and every approved connection is OK again.', section: 'faults', setup: startFault('ip-conflict'), questions: () => [{ id: 'pair', label: 'Which two devices shared an address?', options: PAIR_OPTIONS }] },
    { id: 'ex-monitoring', number: 5, title: 'Network monitoring', objective: 'Read the communication events and counters and identify the abnormal behaviour.', initialConfiguration: 'The whole plant network, running. Something is not normal; nothing has failed.', instructions: ['Let the network run for a while.', 'Compare the error counts of the connections and the port counters of the links.', 'Name the affected connection and the link, then submit.'], expectedObservations: 'One connection is degraded, never failed, and one link counts errors.', criteria: 'The connection and the link match the counters of the simulation.', section: 'faults', setup: (s) => advance(startFault('packet-loss')(s), 5), questions: (state) => [{ id: 'connection', label: 'Which connection shows errors?', options: approvedActive(state).map((c) => ({ id: c.id, label: c.name })) }, { id: 'link', label: 'Which link counts the errors?', options: visibleLinks(state).map((l) => ({ id: l.id, label: linkName(l.id) })) }] },
    { id: 'ex-segmentation', number: 6, title: 'OT segmentation', objective: 'Explore the zones of the plant network and what the gateway lets through.', initialConfiguration: 'The whole plant network with the gateway rules switched on.', instructions: ['Select devices and read their zones.', 'Send a test request from the Office PC to the address of the PLC.', 'Compare it with the gateway data collection, then answer.'], expectedObservations: 'The office network cannot reach the PLC, while the approved data collection works.', criteria: 'The answers match the topology and the result of the simulation.', section: 'security', setup: (s) => advance(s, 3), questions: () => [{ id: 'zone', label: 'Which zone is the cell PLC in?', options: ZONES.map((z) => ({ id: z.id, label: z.name })) }, { id: 'bridge', label: 'Which device decides what passes between the zones?', options: ['sw-cell', 'gateway', 'sw-sup', 'server'].map((id) => ({ id, label: deviceName(id) })) }, { id: 'office', label: 'With the gateway rules on, does a test request from the Office PC reach the PLC?', options: [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }] }] },
    { id: 'ex-security', number: 7, title: 'Security investigation', objective: 'Investigate an unauthorised device connection and stop it without disturbing production.', initialConfiguration: 'The whole plant network. The event log shows communication with the PLC that nobody recognises.', instructions: ['Find the unapproved communication in the diagnostics and the event log.', 'Inspect the devices and find the one that is not in the asset inventory.', 'Apply a defensive control, check that approved communication still works, then submit.'], expectedObservations: 'The unapproved communication changes to blocked and every approved connection stays OK.', criteria: 'The device is identified, its communication is blocked and no approved connection is disturbed.', section: 'security', setup: (s) => networkReducer(s, { type: 'start-scenario', scenarioId: 'unauthorised-device', hidden: true }), questions: () => [{ id: 'device', label: SECURITY_SCENARIOS[0].question.label, options: SECURITY_SCENARIOS[0].question.options }] },
];

export const getActivity = (id: string): ActivityDefinition | undefined => ACTIVITIES.find((a) => a.id === id);

export interface ActivityCheck {
    label: string;
    met: boolean;
}

export interface ActivityResult {
    passed: boolean;
    checks: ActivityCheck[];
    explanation: string;
}

/** The conditions of an exercise that the simulation itself decides. */
export function getSimulationChecks(activityId: string, state: NetworkState): ActivityCheck[] {
    switch (activityId) {
        case 'ex-topology':
            return [
                { label: 'The cables of the PLC, the HMI and the robot controller are plugged in', met: BUILD_LINKS.every((id) => state.links[id].enabled) },
                { label: 'The HMI communicates with the PLC', met: state.stats['c-hmi-plc'].state === 'ok' },
                { label: 'The PLC communicates with the robot controller', met: state.stats['c-plc-robot'].state === 'ok' },
            ];
        case 'ex-troubleshooting':
            return [{ label: 'Recovery is confirmed: every approved connection is OK again', met: state.fault?.recoveredAtMs != null }];
        case 'ex-addressing':
            return [
                { label: 'No address is used by two devices', met: duplicateAddresses(state).length === 0 },
                { label: 'Recovery is confirmed: every approved connection is OK again', met: state.fault?.recoveredAtMs != null },
            ];
        case 'ex-security':
            return getScenarioStatus(state)?.checks ?? [];
        default:
            return [];
    }
}

interface Key {
    accepts: (answer: string) => boolean;
    text: string;
}

function answerKey(activityId: string, state: NetworkState): Record<string, Key> {
    const exact = (id: string, text: string): Key => ({ accepts: (a) => a === id, text });
    switch (activityId) {
        case 'ex-protocols':
            return Object.fromEntries(IDENTIFY.map((u): [string, Key] => [u, { accepts: (a) => protocolsFor(u).some((p) => p.id === a), text: protocolsFor(u).map((p) => p.name).join(' or ') }]));
        case 'ex-troubleshooting':
            return { cause: exact('wrong-address', getNetworkFault('wrong-address')!.cause) };
        case 'ex-addressing': {
            // The pair is read from the fault itself, applied to a healthy network.
            const pair = duplicateAddresses(getNetworkFault('ip-conflict')!.apply(createNetwork()))[0];
            return { pair: exact(pairId(pair), pair.map(deviceName).join(' and ')) };
        }
        case 'ex-monitoring': {
            const conn = [...approvedActive(state)].sort((a, b) => state.stats[b.id].errors - state.stats[a.id].errors)[0];
            const link = [...visibleLinks(state)].sort((a, b) => state.links[b.id].errors - state.links[a.id].errors)[0];
            return { connection: exact(conn.id, conn.name), link: exact(link.id, linkName(link.id)) };
        }
        case 'ex-segmentation': {
            const secure = advance(createNetwork(), 1);
            const reached = networkReducer(secure, { type: 'ping', from: 'office-pc', address: secure.ips.plc! }).lastPing!.replies > 0;
            const gateway = DEVICES.find((d) => d.kind === 'gateway')!;
            const zone = getDevice('plc')!.zone;
            return { zone: exact(zone, ZONES.find((z) => z.id === zone)!.name), bridge: exact(gateway.id, gateway.name), office: exact(reached ? 'yes' : 'no', reached ? 'Yes' : 'No') };
        }
        case 'ex-security': {
            const q = getSecurityScenario('unauthorised-device')!.question;
            return { device: exact(q.correct, q.options.find((o) => o.id === q.correct)!.label) };
        }
        default:
            return {};
    }
}

const EXPLANATIONS: Record<string, string> = {
    'ex-protocols': 'Match the job to the communication model: cyclic I/O needs an industrial Ethernet protocol built for it, a broker means publish and subscribe, and a single sensor on its own cable is a point-to-point device link.',
    'ex-topology': 'End devices do not pass traffic on. Each needs its own link to the switch, and a connection works only when a path exists between its two devices.',
    'ex-troubleshooting': getNetworkFault('wrong-address')!.explanation,
    'ex-addressing': getNetworkFault('ip-conflict')!.explanation,
    'ex-monitoring': getNetworkFault('packet-loss')!.explanation,
    'ex-segmentation': 'The plant is divided into zones, and the gateway is the one controlled path between them. It passes the approved data collection and stops a request from the office network to a control device.',
    'ex-security': getSecurityScenario('unauthorised-device')!.explanation,
};

/** null: at least one question is unanswered, so nothing is evaluated. */
export function evaluateActivity(activityId: string, state: NetworkState, answers: Record<string, string>): ActivityResult | null {
    const activity = getActivity(activityId);
    if (!activity) return null;
    const questions = activity.questions(state);
    if (questions.some((q) => !(answers[q.id] ?? '').trim())) return null;
    const key = answerKey(activityId, state);
    const checks: ActivityCheck[] = [...getSimulationChecks(activityId, state), ...questions.map((q) => ({ label: `${q.label} Expected: ${key[q.id].text}.`, met: key[q.id].accepts(answers[q.id]) }))];
    return { passed: checks.every((c) => c.met), checks, explanation: `${EXPLANATIONS[activityId]} Demonstrated in simulation. Not a licence or authorisation.` };
}

/* ---------------- Lab reducer ---------------- */

export interface ActivityRun {
    activityId: string;
    status: 'in-progress' | 'passed' | 'failed';
    result: ActivityResult | null;
    attempts: number;
}

export interface LabState {
    net: NetworkState;
    activity: ActivityRun | null;
    /** Why the last action was not carried out. */
    notice: string | null;
}

export type LabAction = { type: 'net'; action: NetworkAction } | { type: 'start-activity'; activityId: string } | { type: 'submit-activity'; answers: Record<string, string> } | { type: 'leave-activity' };

export const createLab = (): LabState => ({ net: createNetwork(), activity: null, notice: null });

/** Actions that would replace the network of a running exercise. */
const LOCKED: NetworkAction['type'][] = ['reset', 'set-environment', 'start-fault', 'end-fault', 'start-scenario', 'end-scenario'];
const open = (run: ActivityRun | null): boolean => run !== null && run.status !== 'passed';

export function labReducer(lab: LabState, action: LabAction): LabState {
    switch (action.type) {
        case 'net': {
            if (open(lab.activity) && LOCKED.includes(action.action.type)) return { ...lab, notice: 'This is locked while an exercise is running. Submit or leave the exercise first.' };
            const net = networkReducer(lab.net, action.action);
            if (net === lab.net) return lab;
            return { ...lab, net, notice: action.action.type === 'tick' ? lab.notice : null };
        }
        case 'start-activity': {
            const activity = getActivity(action.activityId);
            if (!activity) return lab;
            return { net: activity.setup(createNetwork()), activity: { activityId: activity.id, status: 'in-progress', result: null, attempts: 0 }, notice: null };
        }
        case 'submit-activity': {
            const run = lab.activity;
            if (!run || run.status === 'passed') return lab;
            const result = evaluateActivity(run.activityId, lab.net, action.answers);
            if (!result) return { ...lab, notice: 'Answer every question before submitting.' };
            // A failed attempt can be corrected and submitted again; the attempts are counted.
            return { ...lab, activity: { ...run, status: result.passed ? 'passed' : 'failed', result, attempts: run.attempts + 1 }, notice: null };
        }
        case 'leave-activity':
            return lab.activity ? createLab() : lab;
    }
}

/** Is the cause of the present fault, or the nature of the present scenario, hidden from the learner? */
export const isHidden = (lab: LabState): boolean => open(lab.activity) && (lab.net.fault?.hidden === true || lab.net.scenario?.hidden === true);
