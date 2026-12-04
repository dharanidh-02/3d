/**
 * Task 15 Networks & Protocols Lab: the network simulation. A pure, deterministic reducer.
 *
 * It holds the state of the practice network (which cables are plugged in, which devices are
 * powered, their addresses and names, the security controls) and, every simulated period,
 * decides for each connection whether its message gets a valid response. Everything the page
 * shows (link colours, connection states, counters, events) is read from this state.
 *
 * EDUCATIONAL MESSAGE-FLOW SIMULATION. No protocol stack is implemented and nothing touches a
 * real network. Addresses, periods, latencies and loss rates are Practice simulation values.
 *
 * The cell behind the network is not simulated again: the PLC and the robot are the cell of
 * the Machine Operation and Safety labs. The network decides what reaches them: the HMI shows
 * the cell status only as fresh as its connection, operator commands need that connection,
 * and the robot stops its cycle when the signal exchange with the PLC is lost.
 */

import { getCellIo } from '../../machine-operation/engine/machine';
import { cellReducer, createSafetyCell, getCellStatus, isRunning, type SafetyCellState } from '../../safety-procedures/engine/cell';
import { ALL_CONNECTIONS, CONNECTIONS, DEVICES, LINKS, deviceName, getConnection, getDevice, getEnvironment, getLink, isValidIp, linkName, type ConnectionDef } from './topology';

export const NETWORK_NOTICE = 'Educational simulation. This network exists only in your browser. Messages are simulated events, not real protocol frames, and every address, period and latency is a Practice simulation value.';

/** Practice simulation values. */
export const HOP_LATENCY_MS = 1;
/** A connection is reported as failed after this many messages in a row without a valid response. */
export const WATCHDOG_MESSAGES = 3;
const RECENT_WINDOW = 5;
const MESSAGE_HISTORY = 12;
const EVENT_LIMIT = 300;

export type MessageResult = 'ok' | 'timeout' | 'late' | 'lost' | 'wrong-device' | 'name-mismatch' | 'blocked' | 'rejected';
export type ConnectionState = 'idle' | 'ok' | 'degraded' | 'failed' | 'blocked';

/** What the sending device observes. A symptom, never the root cause. */
export const RESULT_TEXT: Record<MessageResult, string> = {
    ok: 'Valid response',
    timeout: 'No response (timeout)',
    late: 'Response too late (timeout)',
    lost: 'Message lost (no response)',
    'wrong-device': 'The device at this address does not offer this connection',
    'name-mismatch': 'No device with the configured device name',
    blocked: 'Blocked by a security control',
    rejected: 'Rejected by the PLC: no login',
};

export interface MessageRecord {
    seq: number;
    atMs: number;
    result: MessageResult;
    latencyMs: number | null;
    /** The control that blocked it, when one did. */
    control: string | null;
}

export interface ConnectionStats {
    sent: number;
    ok: number;
    errors: number;
    timeouts: number;
    blocked: number;
    consecutiveFailures: number;
    recent: MessageResult[];
    messages: MessageRecord[];
    lastLatencyMs: number | null;
    state: ConnectionState;
}

export interface LinkState {
    enabled: boolean;
    lossPercent: number;
    delayMs: number;
    /** Port counters. */
    frames: number;
    errors: number;
}

export type ControlId = 'portSecurity' | 'segmentation' | 'plcAuth' | 'remoteApproval' | 'cellAllowList';

export const SECURITY_CONTROLS: { id: ControlId; label: string; effect: string }[] = [
    { id: 'segmentation', label: 'Gateway rules between zones', effect: 'Only approved connections may pass from one zone to another.' },
    { id: 'portSecurity', label: 'Port security on the switches', effect: 'A device that is not in the asset inventory gets no communication through a switch.' },
    { id: 'plcAuth', label: 'Login required for PLC changes', effect: 'The PLC rejects any request to change it from a session that has not logged in.' },
    { id: 'remoteApproval', label: 'Approval for each remote session', effect: 'A remote session passes the gateway only after someone at the plant has approved it.' },
    { id: 'cellAllowList', label: 'Allow-list on the cell switch', effect: 'The cell switch passes only the approved connections of the cell.' },
];

export type EventCategory = 'communication' | 'fault' | 'security' | 'action' | 'diagnostic' | 'machine';

export interface NetEvent {
    id: string;
    atMs: number;
    category: EventCategory;
    subject: string;
    message: string;
}

export interface PingResult {
    atMs: number;
    from: string;
    address: string;
    replies: number;
    latencyMs: number | null;
    text: string;
}

export interface FaultRun {
    faultId: string;
    /** Shown to the learner instead of the fault name. */
    label: string;
    injectedAtMs: number;
    /** True inside an exercise: the cause is not shown. */
    hidden: boolean;
    diagnosis: string | null;
    recoveredAtMs: number | null;
}

export interface ScenarioRun {
    scenarioId: string;
    startedAtMs: number;
    hidden: boolean;
}

export interface NetworkState {
    envId: string;
    clockMs: number;
    present: Record<string, boolean>;
    power: Record<string, boolean>;
    ips: Record<string, string | null>;
    names: Record<string, string | null>;
    links: Record<string, LinkState>;
    /** What each connection is configured to look for. */
    config: Record<string, { address: string | null; deviceName: string | null }>;
    stats: Record<string, ConnectionStats>;
    due: Record<string, number>;
    activeThreats: string[];
    security: Record<ControlId, boolean>;
    quarantined: string[];
    compromised: string[];
    /** The cell of the other labs. */
    cell: SafetyCellState;
    /** What the HMI last received from the PLC. */
    hmiView: { status: string; cycles: number; atMs: number } | null;
    /** The robot enable as last received by the robot controller. */
    robotEnableSeen: boolean;
    /** Data sets that reached the monitoring server. */
    serverSamples: number;
    events: NetEvent[];
    eventCounter: number;
    lastPing: PingResult | null;
    fault: FaultRun | null;
    scenario: ScenarioRun | null;
}

export type NetworkAction =
    | { type: 'set-environment'; envId: string }
    | { type: 'tick'; seconds: number }
    | { type: 'set-link-enabled'; linkId: string; enabled: boolean }
    | { type: 'repair-link'; linkId: string }
    | { type: 'set-device-power'; deviceId: string; on: boolean }
    | { type: 'set-device-ip'; deviceId: string; ip: string }
    | { type: 'set-device-name'; deviceId: string; name: string }
    | { type: 'set-connection-address'; connectionId: string; address: string }
    | { type: 'ping'; from: string; address: string }
    | { type: 'hmi-command'; command: 'start' | 'stop' | 'return-home' }
    | { type: 'set-control'; control: ControlId; on: boolean }
    | { type: 'quarantine-device'; deviceId: string }
    | { type: 'restore-device'; deviceId: string }
    | { type: 'start-fault'; faultId: string; hidden?: boolean }
    | { type: 'submit-diagnosis'; causeId: string }
    | { type: 'end-fault' }
    | { type: 'start-scenario'; scenarioId: string; hidden?: boolean }
    | { type: 'end-scenario' }
    | { type: 'reset' };

/* ---------------- Creation ---------------- */

const emptyStats = (): ConnectionStats => ({ sent: 0, ok: 0, errors: 0, timeouts: 0, blocked: 0, consecutiveFailures: 0, recent: [], messages: [], lastLatencyMs: null, state: 'idle' });

export function createNetwork(envId = 'ot'): NetworkState {
    return {
        envId: getEnvironment(envId) ? envId : 'ot',
        clockMs: 0,
        present: Object.fromEntries(DEVICES.map((d) => [d.id, !d.optional])),
        power: Object.fromEntries(DEVICES.map((d) => [d.id, true])),
        ips: Object.fromEntries(DEVICES.map((d) => [d.id, d.ip])),
        names: Object.fromEntries(DEVICES.map((d) => [d.id, d.deviceName])),
        links: Object.fromEntries(LINKS.map((l) => [l.id, { enabled: l.startsEnabled, lossPercent: 0, delayMs: 0, frames: 0, errors: 0 }])),
        config: Object.fromEntries(ALL_CONNECTIONS.map((c) => [c.id, { address: c.byAddress ? getDevice(c.destination)!.ip : null, deviceName: c.byName ? getDevice(c.destination)!.deviceName : null }])),
        stats: Object.fromEntries(ALL_CONNECTIONS.map((c) => [c.id, emptyStats()])),
        due: Object.fromEntries(ALL_CONNECTIONS.map((c) => [c.id, c.periodMs])),
        activeThreats: [],
        security: { portSecurity: true, segmentation: true, plcAuth: true, remoteApproval: true, cellAllowList: false },
        quarantined: [],
        compromised: [],
        cell: createSafetyCell(),
        hmiView: null,
        robotEnableSeen: false,
        serverSamples: 0,
        events: [],
        eventCounter: 0,
        lastPing: null,
        fault: null,
        scenario: null,
    };
}

/* ---------------- Topology state ---------------- */

export const inNetwork = (state: NetworkState, deviceId: string): boolean => !!getEnvironment(state.envId)?.deviceIds.includes(deviceId) && state.present[deviceId] === true;
const alive = (state: NetworkState, deviceId: string): boolean => inNetwork(state, deviceId) && state.power[deviceId];

/** A link carries traffic when it is plugged in and both of its ends are present and powered. */
export function linkUp(state: NetworkState, linkId: string): boolean {
    const link = getLink(linkId);
    return !!link && state.links[linkId].enabled && alive(state, link.a) && alive(state, link.b);
}

export const visibleLinks = (state: NetworkState) => LINKS.filter((l) => inNetwork(state, l.a) && inNetwork(state, l.b));
export const visibleDevices = (state: NetworkState) => DEVICES.filter((d) => inNetwork(state, d.id));

/** The connections that exist now: approved ones, and threats made active by a scenario. */
export function activeConnections(state: NetworkState): ConnectionDef[] {
    return ALL_CONNECTIONS.filter((c) => (c.approved || state.activeThreats.includes(c.id)) && inNetwork(state, c.source) && inNetwork(state, c.destination));
}

interface Route {
    nodes: string[];
    links: string[];
}

/** Every device that can be reached from a device, with the route. Only switches and the gateway pass traffic on. */
export function reachFrom(state: NetworkState, from: string): Map<string, Route> {
    const routes = new Map<string, Route>();
    if (!alive(state, from)) return routes;
    routes.set(from, { nodes: [from], links: [] });
    const queue = [from];
    for (let head = 0; head < queue.length; head++) {
        const node = queue[head];
        if (node !== from && !getDevice(node)!.forwards) continue;
        const route = routes.get(node)!;
        for (const link of LINKS) {
            if (link.a !== node && link.b !== node) continue;
            const next = link.a === node ? link.b : link.a;
            if (routes.has(next) || !linkUp(state, link.id)) continue;
            routes.set(next, { nodes: [...route.nodes, next], links: [...route.links, link.id] });
            queue.push(next);
        }
    }
    return routes;
}

/** Devices that hold the same address as another present device. */
export function duplicateAddresses(state: NetworkState): string[][] {
    const groups = new Map<string, string[]>();
    for (const d of visibleDevices(state)) {
        const ip = state.ips[d.id];
        if (ip) groups.set(ip, [...(groups.get(ip) ?? []), d.id]);
    }
    return [...groups.values()].filter((g) => g.length > 1);
}

/* ---------------- One message ---------------- */

interface Attempt {
    result: MessageResult;
    latencyMs: number | null;
    control: string | null;
    links: Record<string, LinkState>;
}

function securityBlock(state: NetworkState, conn: Pick<ConnectionDef, 'approved' | 'source'>, target: string, route: Route): string | null {
    const interior = route.nodes.slice(1, -1);
    if (state.quarantined.includes(conn.source) || state.quarantined.includes(target)) return 'Device isolated from the network';
    if (state.security.portSecurity && interior.some((n) => getDevice(n)!.kind === 'switch') && [conn.source, target].some((id) => !getDevice(id)!.inventory && getDevice(id)!.zone !== 'external')) return 'Port security on the switch';
    if (getDevice(conn.source)!.zone === 'external') return state.security.remoteApproval && !conn.approved ? 'Remote session not approved' : null;
    if (interior.includes('gateway') && state.security.segmentation && !conn.approved) return 'Gateway rule: not an approved connection between zones';
    if (state.security.cellAllowList && !conn.approved && interior.includes('sw-cell')) return 'Allow-list of the cell switch';
    return null;
}

function attempt(state: NetworkState, conn: ConnectionDef, seq: number): Attempt {
    const none = (result: MessageResult, links = state.links): Attempt => ({ result, latencyMs: null, control: null, links });
    const routes = reachFrom(state, conn.source);
    const config = state.config[conn.id];
    const candidates = conn.byAddress ? [...routes.keys()].filter((id) => id !== conn.source && state.ips[id] === config.address) : routes.has(conn.destination) ? [conn.destination] : [];
    if (!candidates.length) return none('timeout');
    // Two devices on one address: the answers come from one, then the other.
    const others = candidates.filter((id) => id !== conn.destination);
    const target = candidates.length === 1 ? candidates[0] : candidates.includes(conn.destination) && seq % 2 === 0 ? conn.destination : others[0];
    const route = routes.get(target)!;

    const control = securityBlock(state, conn, target, route);
    if (control) return { result: 'blocked', latencyMs: null, control, links: state.links };

    // The frame travels the route: port counters count it, and a bad link loses a fixed share.
    const links = { ...state.links };
    let lost = false;
    for (const id of route.links) {
        const link = links[id];
        const hit = Math.floor(((link.frames + 1) * link.lossPercent) / 100) > Math.floor((link.frames * link.lossPercent) / 100);
        links[id] = { ...link, frames: link.frames + 1, errors: link.errors + (hit ? 1 : 0) };
        lost = lost || hit;
    }
    if (lost) return none('lost', links);
    if (target !== conn.destination) return none('wrong-device', links);
    if (conn.byName && state.names[target] !== config.deviceName) return none('name-mismatch', links);
    if (state.security.plcAuth && conn.write && conn.destination === 'plc' && !conn.authenticated) return { result: 'rejected', latencyMs: null, control: 'Login required for PLC changes', links };
    const latencyMs = route.links.length * HOP_LATENCY_MS + route.links.reduce((sum, id) => sum + links[id].delayMs, 0);
    if (latencyMs > conn.timeoutMs) return { result: 'late', latencyMs, control: null, links };
    return { result: 'ok', latencyMs, control: null, links };
}

function nextState(conn: ConnectionDef, stats: ConnectionStats): ConnectionState {
    if (stats.sent === 0) return 'idle';
    const last = stats.recent[stats.recent.length - 1];
    if (!conn.approved && (last === 'blocked' || last === 'rejected')) return 'blocked';
    if (stats.consecutiveFailures >= WATCHDOG_MESSAGES) return 'failed';
    return stats.recent.some((r) => r !== 'ok') ? 'degraded' : 'ok';
}

const STATE_TEXT: Record<ConnectionState, string> = { idle: 'Idle', ok: 'OK', degraded: 'Degraded', failed: 'Failed', blocked: 'Blocked' };
export { STATE_TEXT as CONNECTION_STATE_TEXT };

export function addEvent(state: NetworkState, category: EventCategory, subject: string, message: string): NetworkState {
    const eventCounter = state.eventCounter + 1;
    return { ...state, eventCounter, events: [...state.events, { id: `N-${String(eventCounter).padStart(4, '0')}`, atMs: state.clockMs, category, subject, message }].slice(-EVENT_LIMIT) };
}

function sendMessage(state: NetworkState, conn: ConnectionDef, atMs: number): NetworkState {
    const before = state.stats[conn.id];
    const seq = before.sent;
    const a = attempt(state, conn, seq);
    const failed = a.result !== 'ok';
    const stats: ConnectionStats = {
        sent: before.sent + 1,
        ok: before.ok + (failed ? 0 : 1),
        errors: before.errors + (failed && a.result !== 'blocked' && a.result !== 'rejected' ? 1 : 0),
        timeouts: before.timeouts + (a.result === 'timeout' || a.result === 'late' || a.result === 'lost' ? 1 : 0),
        blocked: before.blocked + (a.result === 'blocked' || a.result === 'rejected' ? 1 : 0),
        consecutiveFailures: failed ? before.consecutiveFailures + 1 : 0,
        recent: [...before.recent, a.result].slice(-RECENT_WINDOW),
        messages: [...before.messages, { seq: seq + 1, atMs, result: a.result, latencyMs: a.latencyMs, control: a.control }].slice(-MESSAGE_HISTORY),
        lastLatencyMs: a.latencyMs ?? before.lastLatencyMs,
        state: 'idle',
    };
    stats.state = nextState(conn, stats);
    let s: NetworkState = { ...state, links: a.links, stats: { ...state.stats, [conn.id]: stats } };
    if (stats.state !== before.state) {
        if (conn.approved) s = addEvent(s, 'communication', conn.name, `${STATE_TEXT[before.state]} to ${STATE_TEXT[stats.state]}. Last result: ${RESULT_TEXT[a.result]}${a.control ? ` (${a.control})` : ''}.`);
        else if (stats.state === 'blocked') s = addEvent(s, 'security', conn.name, `Unapproved communication blocked: ${a.control}.`);
        else s = addEvent(s, 'security', conn.name, `Unapproved communication observed from ${deviceName(conn.source)} to ${deviceName(conn.destination)}. It is getting through.`);
    }
    // What the delivered messages carry: the state of the existing cell.
    if (a.result === 'ok') {
        if (conn.id === 'c-hmi-plc') s = { ...s, hmiView: { status: getCellStatus(s.cell), cycles: s.cell.machine.cyclesCompleted, atMs } };
        if (conn.id === 'c-plc-robot') s = { ...s, robotEnableSeen: getCellIo(s.cell.machine).find((p) => p.name === 'RobotEnable')?.value === true };
        if (conn.id === 'c-gw-server' && (s.stats['c-gw-plc'].state === 'ok' || s.stats['c-gw-plc'].state === 'degraded')) s = { ...s, serverSamples: s.serverSamples + 1 };
    }
    if (conn.id === 'c-plc-robot' && stats.state === 'failed') {
        s = { ...s, robotEnableSeen: false };
        if (isRunning(s.cell)) s = addEvent({ ...s, cell: cellReducer(s.cell, { type: 'stop-cycle' }) }, 'machine', 'Robot controller', 'Signal exchange with the PLC lost (communication watchdog). The robot cycle has been stopped.');
    }
    return s;
}

/* ---------------- Diagnostics ---------------- */

export const approvedActive = (state: NetworkState): ConnectionDef[] => activeConnections(state).filter((c) => c.approved);
export const allApprovedOk = (state: NetworkState): boolean => approvedActive(state).every((c) => state.stats[c.id].state === 'ok');

function pingNow(state: NetworkState, from: string, address: string): PingResult {
    const base = { atMs: state.clockMs, from, address };
    if (!alive(state, from)) return { ...base, replies: 0, latencyMs: null, text: `${deviceName(from)} is not running, so it cannot send a test request.` };
    const routes = reachFrom(state, from);
    const answering = [...routes.keys()].filter((id) => id !== from && state.ips[id] === address);
    const allowed = answering.filter((id) => {
        const approved = CONNECTIONS.some((c) => (c.source === from && c.destination === id) || (c.source === id && c.destination === from));
        return securityBlock(state, { approved, source: from }, id, routes.get(id)!) === null;
    });
    if (!allowed.length) return { ...base, replies: 0, latencyMs: null, text: answering.length ? `No reply from ${address}: the request was stopped by a security control on the way.` : `No reply from ${address}.` };
    const route = routes.get(allowed[0])!;
    const latencyMs = route.links.length * HOP_LATENCY_MS + route.links.reduce((sum, id) => sum + state.links[id].delayMs, 0);
    return { ...base, replies: allowed.length, latencyMs, text: allowed.length > 1 ? `${allowed.length} different devices answered for ${address}. An address must belong to one device only.` : `Reply from ${address} in ${latencyMs} ms.` };
}

export interface Diagnostic {
    severity: 'error' | 'warning' | 'security';
    subject: string;
    text: string;
}

/** What a diagnostics view would list now. Symptoms and counters, not causes. */
export function getDiagnostics(state: NetworkState): Diagnostic[] {
    const out: Diagnostic[] = [];
    for (const conn of activeConnections(state)) {
        const st = state.stats[conn.id];
        const last = st.messages[st.messages.length - 1];
        if (conn.approved && (st.state === 'failed' || st.state === 'degraded')) out.push({ severity: st.state === 'failed' ? 'error' : 'warning', subject: conn.name, text: `${STATE_TEXT[st.state]}. Last result: ${last ? RESULT_TEXT[last.result] : 'none'}. Errors ${st.errors}, of which timeouts ${st.timeouts}, in ${st.sent} messages.` });
        if (!conn.approved && st.state !== 'blocked' && st.sent > 0) out.push({ severity: 'security', subject: conn.name, text: `Unapproved communication is getting through (${st.ok} of ${st.sent} messages answered).` });
    }
    for (const link of visibleLinks(state)) {
        if (link.startsEnabled && !linkUp(state, link.id)) out.push({ severity: 'error', subject: linkName(link.id), text: 'Link down: no signal on this port.' });
        if (state.links[link.id].errors > 0) out.push({ severity: 'warning', subject: linkName(link.id), text: `Port error counter: ${state.links[link.id].errors} of ${state.links[link.id].frames} frames.` });
    }
    return out;
}

export interface NetworkMetrics {
    devicesOnline: number;
    devicesTotal: number;
    connectionsOk: number;
    connectionsTotal: number;
    messages: number;
    errors: number;
    timeouts: number;
    /** Lost frames as a percentage of all frames counted on the ports. */
    lossPercent: number | null;
    /** Highest latency of the last messages, in ms. */
    maxLatencyMs: number | null;
}

export function getMetrics(state: NetworkState): NetworkMetrics {
    const devices = visibleDevices(state);
    const conns = approvedActive(state);
    const stats = conns.map((c) => state.stats[c.id]);
    const links = visibleLinks(state).map((l) => state.links[l.id]);
    const frames = links.reduce((sum, l) => sum + l.frames, 0);
    const latencies = stats.map((s) => s.lastLatencyMs).filter((v): v is number => v !== null);
    return { devicesOnline: devices.filter((d) => state.power[d.id]).length, devicesTotal: devices.length, connectionsOk: stats.filter((s) => s.state === 'ok').length, connectionsTotal: conns.length, messages: stats.reduce((sum, s) => sum + s.sent, 0), errors: stats.reduce((sum, s) => sum + s.errors, 0), timeouts: stats.reduce((sum, s) => sum + s.timeouts, 0), lossPercent: frames ? Math.round((links.reduce((sum, l) => sum + l.errors, 0) / frames) * 1000) / 10 : null, maxLatencyMs: latencies.length ? Math.max(...latencies) : null };
}

/* ---------------- Faults ---------------- */

export interface FaultDefinition {
    id: string;
    title: string;
    category: 'Physical connection' | 'Device' | 'Addressing' | 'Link quality';
    /** What an operator notices first. */
    symptoms: string;
    cause: string;
    affectedDevice: string;
    affectedConnection: string;
    apply: (state: NetworkState) => NetworkState;
    /** The root cause is gone (communication may still need a moment to recover). */
    isFixed: (state: NetworkState) => boolean;
    correctiveAction: string;
    explanation: string;
}

const withLink = (state: NetworkState, id: string, change: Partial<LinkState>): NetworkState => ({ ...state, links: { ...state.links, [id]: { ...state.links[id], ...change } } });

export const FAULTS: FaultDefinition[] = [
    { id: 'cable', title: 'Network cable disconnected', category: 'Physical connection', symptoms: 'The HMI shows old values and its buttons do nothing.', cause: 'The network cable of the HMI is unplugged.', affectedDevice: 'hmi', affectedConnection: 'c-hmi-plc', apply: (s) => withLink(s, 'l-hmi', { enabled: false }), isFixed: (s) => s.links['l-hmi'].enabled, correctiveAction: 'Plug the cable of the HMI in again.', explanation: 'Only the HMI connection fails and its port shows "link down": the fault is on that one cable, not in the switch or the PLC.' },
    { id: 'switch', title: 'Industrial switch failure', category: 'Device', symptoms: 'Everything in the cell stops communicating at the same moment and the robot stops.', cause: 'The cell switch has lost power.', affectedDevice: 'sw-cell', affectedConnection: 'c-plc-robot', apply: (s) => ({ ...s, power: { ...s.power, 'sw-cell': false } }), isFixed: (s) => s.power['sw-cell'], correctiveAction: 'Restore the power of the cell switch.', explanation: 'Every Ethernet connection of the cell fails together and every port of the switch is down, while the device links below the remote I/O station keep working. The one thing they all share is the switch.' },
    { id: 'device-off', title: 'Device communication timeout', category: 'Device', symptoms: 'The PLC reports that it has lost the remote I/O station.', cause: 'The remote I/O station is switched off.', affectedDevice: 'rio', affectedConnection: 'c-plc-rio', apply: (s) => ({ ...s, power: { ...s.power, rio: false } }), isFixed: (s) => s.power.rio, correctiveAction: 'Switch the remote I/O station on again.', explanation: 'The PLC gets no response from the station, and the station’s own links to its sensor and valve terminal are down too: the device itself is not running.' },
    { id: 'wrong-address', title: 'Incorrect device addressing', category: 'Addressing', symptoms: 'After a change to the HMI project, the HMI shows no values.', cause: 'The HMI is configured with the wrong address for the PLC.', affectedDevice: 'hmi', affectedConnection: 'c-hmi-plc', apply: (s) => ({ ...s, config: { ...s.config, 'c-hmi-plc': { ...s.config['c-hmi-plc'], address: '192.168.10.110' } } }), isFixed: (s) => s.config['c-hmi-plc'].address === s.ips.plc, correctiveAction: 'Set the PLC address in the HMI connection to the address the PLC really has.', explanation: 'Every link is up and the PLC answers a test request at its own address, yet the HMI gets no response: it is asking an address where no device is.' },
    { id: 'ip-conflict', title: 'IP address conflict', category: 'Addressing', symptoms: 'Since the HMI was replaced, the robot signal exchange drops out again and again.', cause: 'The HMI has been given the address of the robot controller.', affectedDevice: 'hmi', affectedConnection: 'c-plc-robot', apply: (s) => ({ ...s, ips: { ...s.ips, hmi: s.ips.robot } }), isFixed: (s) => duplicateAddresses(s).length === 0, correctiveAction: 'Give the HMI an address that no other device uses.', explanation: 'The PLC reaches the robot address, but the answers come from two devices in turn, so every second message is wrong. A test request to that address is answered by two devices.' },
    { id: 'packet-loss', title: 'Packet loss', category: 'Link quality', symptoms: 'The robot signal exchange shows occasional errors but never fails completely.', cause: 'The cable between the robot controller and the cell switch is damaged and loses frames.', affectedDevice: 'robot', affectedConnection: 'c-plc-robot', apply: (s) => withLink(s, 'l-robot', { lossPercent: 30 }), isFixed: (s) => s.links['l-robot'].lossPercent === 0, correctiveAction: 'Repair the link between the robot controller and the cell switch.', explanation: 'Single messages are lost but never three in a row, so the watchdog does not trip. The port error counter of one link climbs: that link is the place to look.' },
    { id: 'delay', title: 'Communication delay', category: 'Link quality', symptoms: 'The cyclic connections of the PLC fail, yet the HMI still shows values.', cause: 'The link between the PLC and the cell switch delays every frame.', affectedDevice: 'plc', affectedConnection: 'c-plc-rio', apply: (s) => withLink(s, 'l-plc', { delayMs: 150 }), isFixed: (s) => s.links['l-plc'].delayMs === 0, correctiveAction: 'Repair the link between the PLC and the cell switch.', explanation: 'Nothing is lost, but every response through that link arrives late. The fast cyclic connections time out; the slower HMI connection tolerates the delay and only shows a high latency.' },
    { id: 'name-mismatch', title: 'Device name mismatch', category: 'Addressing', symptoms: 'After the remote I/O station was exchanged, the PLC does not take it into the data exchange.', cause: 'The new remote I/O station has a different device name from the one in the PLC configuration.', affectedDevice: 'rio', affectedConnection: 'c-plc-rio', apply: (s) => ({ ...s, names: { ...s.names, rio: 'rio-station2' } }), isFixed: (s) => s.names.rio === s.config['c-plc-rio'].deviceName, correctiveAction: 'Give the remote I/O station the device name the PLC expects.', explanation: 'The station is powered, linked and answers at its address, but the PLC looks for a device name that no device has.' },
];

export const getNetworkFault = (id: string): FaultDefinition | undefined => FAULTS.find((f) => f.id === id);

/** Runs the network forward in 0.1 s steps. */
export function advance(state: NetworkState, seconds: number): NetworkState {
    let s = state;
    for (let i = 0; i < Math.round(Math.min(seconds, 300) * 10); i++) s = networkReducer(s, { type: 'tick', seconds: 0.1 });
    return s;
}

/* ---------------- Security scenarios ---------------- */

export const WEAKNESSES: { id: string; label: string }[] = [
    { id: 'open-port', label: 'An unused switch port accepts any device.' },
    { id: 'plc-no-auth', label: 'The PLC accepts changes without a login.' },
    { id: 'flat-network', label: 'Nothing separates the office network from the cell network.' },
    { id: 'open-remote', label: 'Remote sessions reach the cell without anyone approving them.' },
    { id: 'no-allow-list', label: 'The cell switch passes any communication between cell devices.' },
];

export interface SecurityScenario {
    id: string;
    title: string;
    briefing: string;
    /** What the learner is asked to identify. */
    question: { label: string; options: { id: string; label: string }[]; correct: string };
    threatIds: string[];
    setup: (state: NetworkState) => NetworkState;
    /** Beyond containing the threats and keeping the approved communication working. */
    extra?: { label: string; holds: (state: NetworkState) => boolean };
    explanation: string;
    referenceIds: string[];
}

const deviceOptions = (ids: string[]) => ids.map((id) => ({ id, label: deviceName(id) }));
const weak = (control: ControlId) => (s: NetworkState): NetworkState => ({ ...s, security: { ...s.security, [control]: false } });

export const SECURITY_SCENARIOS: SecurityScenario[] = [
    { id: 'unauthorised-device', title: 'Unauthorised device connection', briefing: 'The event log shows communication with the PLC that nobody recognises.', question: { label: 'Which device is not in the asset inventory?', options: deviceOptions(['hmi', 'workstation', 'rogue', 'office-pc']), correct: 'rogue' }, threatIds: ['t-rogue-plc'], setup: (s) => withLink({ ...weak('portSecurity')(s), present: { ...s.present, rogue: true } }, 'l-rogue', { enabled: true }), explanation: 'A laptop plugged into a spare port of the cell switch could talk to the PLC because the port accepted any device. Port security, or unplugging and locking the unused port, stops it without touching the approved communication. An asset inventory is what tells you that the device does not belong.', referenceIds: ['std-iec-62443-3-3'] },
    { id: 'weak-access-control', title: 'Weak access-control configuration', briefing: 'Requests to change the PLC are arriving from a session that never logged in, and the PLC accepts them.', question: { label: 'What is the weakness?', options: WEAKNESSES, correct: 'plc-no-auth' }, threatIds: ['t-unauth-write'], setup: weak('plcAuth'), explanation: 'The PLC accepted change requests without checking who sent them. With a login required, the request is rejected while the logged-in engineering workstation keeps its access.', referenceIds: ['std-iec-62443-3-3'] },
    { id: 'unsegmented', title: 'Unsegmented network', briefing: 'An office computer is reading data directly from the cell PLC.', question: { label: 'What is the weakness?', options: WEAKNESSES, correct: 'flat-network' }, threatIds: ['t-office-plc'], setup: weak('segmentation'), explanation: 'With no rules at the gateway the office network and the cell were one flat network. Zones with a controlled conduit between them let the approved data collection through and nothing else.', referenceIds: ['std-iec-62443-3-2', 'std-iec-62443-3-3'] },
    { id: 'suspicious-activity', title: 'Suspicious communication activity', briefing: 'Monitoring shows a connection inside the cell that is not in the approved communication list.', question: { label: 'Which device is the source of the unapproved communication?', options: deviceOptions(['plc', 'hmi', 'rio', 'workstation']), correct: 'hmi' }, threatIds: ['t-hmi-robot'], setup: (s) => s, explanation: 'Network monitoring compares what is seen with what is approved. An allow-list on the cell switch drops the unexpected connection and keeps the HMI working, which isolating the whole HMI would not.', referenceIds: ['std-iec-62443-3-3'] },
    { id: 'remote-access', title: 'Unapproved remote-access attempt', briefing: 'Someone outside the plant has an open session to the PLC. Nobody at the plant asked for it.', question: { label: 'What is the weakness?', options: WEAKNESSES, correct: 'open-remote' }, threatIds: ['t-remote-plc'], setup: (s) => withLink({ ...weak('remoteApproval')(s), present: { ...s.present, 'remote-user': true } }, 'l-remote', { enabled: true }), explanation: 'The remote connection was always open. Secure remote access means each session is requested, approved for a purpose and a time, and ended afterwards.', referenceIds: ['std-iec-62443-3-3'] },
    { id: 'compromised-device', title: 'Compromised simulated device', briefing: 'The HMI is sending requests to the remote I/O station that it has no reason to send. The HMI has been marked as compromised.', question: { label: 'Which device must be isolated?', options: deviceOptions(['plc', 'hmi', 'rio', 'robot']), correct: 'hmi' }, threatIds: ['t-comp-rio'], setup: (s) => ({ ...s, compromised: ['hmi'] }), extra: { label: 'The compromised device has been isolated, cleaned and reconnected', holds: (s) => s.compromised.length === 0 }, explanation: 'A compromised device is first isolated so that it cannot reach anything else, then cleaned and only then reconnected. Blocking its unexpected traffic alone leaves a compromised device on the network.', referenceIds: ['std-iec-62443-3-3'] },
];

export const getSecurityScenario = (id: string): SecurityScenario | undefined => SECURITY_SCENARIOS.find((s) => s.id === id);

export interface ScenarioStatus {
    threatsContained: boolean;
    approvedOk: boolean;
    extraMet: boolean;
    resolved: boolean;
    checks: { label: string; met: boolean }[];
}

export function getScenarioStatus(state: NetworkState): ScenarioStatus | null {
    const scenario = state.scenario && getSecurityScenario(state.scenario.scenarioId);
    if (!scenario) return null;
    const threatsContained = scenario.threatIds.every((id) => !state.activeThreats.includes(id) || state.stats[id].state === 'blocked');
    const approvedOk = allApprovedOk(state);
    const extraMet = scenario.extra ? scenario.extra.holds(state) : true;
    const checks = [{ label: 'The unapproved communication no longer gets through', met: threatsContained }, { label: 'Every approved connection is working', met: approvedOk }, ...(scenario.extra ? [{ label: scenario.extra.label, met: extraMet }] : [])];
    return { threatsContained, approvedOk, extraMet, resolved: threatsContained && approvedOk && extraMet, checks };
}

/* ---------------- Reducer ---------------- */

const resetStats = (state: NetworkState, ids: string[]): NetworkState => ({ ...state, stats: { ...state.stats, ...Object.fromEntries(ids.map((id) => [id, emptyStats()])) }, due: { ...state.due, ...Object.fromEntries(ids.map((id) => [id, state.clockMs + getConnection(id)!.periodMs])) } });

export function networkReducer(state: NetworkState, action: NetworkAction): NetworkState {
    switch (action.type) {
        case 'reset':
            return createNetwork(state.envId);
        case 'set-environment': {
            if (!getEnvironment(action.envId) || action.envId === state.envId) return state;
            return createNetwork(action.envId);
        }
        case 'tick': {
            if (!(action.seconds > 0)) return state;
            const clockMs = state.clockMs + Math.round(Math.min(action.seconds, 0.2) * 1000);
            let s: NetworkState = { ...state, clockMs, cell: cellReducer(state.cell, { type: 'tick', seconds: Math.min(action.seconds, 0.2) }) };
            for (const conn of activeConnections(s)) {
                while (s.due[conn.id] <= clockMs) {
                    const at = s.due[conn.id];
                    s = sendMessage({ ...s, due: { ...s.due, [conn.id]: at + conn.periodMs } }, conn, at);
                }
            }
            if (s.fault && s.fault.recoveredAtMs === null && getNetworkFault(s.fault.faultId)!.isFixed(s) && allApprovedOk(s)) s = addEvent({ ...s, fault: { ...s.fault, recoveredAtMs: clockMs } }, 'fault', s.fault.label, 'Recovery confirmed: every approved connection is working again.');
            return s;
        }
        case 'set-link-enabled': {
            const link = getLink(action.linkId);
            if (!link || !inNetwork(state, link.a) || !inNetwork(state, link.b) || state.links[link.id].enabled === action.enabled) return state;
            return addEvent(withLink(state, link.id, { enabled: action.enabled }), 'action', linkName(link.id), action.enabled ? 'Cable plugged in.' : 'Cable unplugged.');
        }
        case 'repair-link': {
            const link = getLink(action.linkId);
            if (!link || !inNetwork(state, link.a) || !inNetwork(state, link.b)) return state;
            return addEvent(withLink(state, link.id, { lossPercent: 0, delayMs: 0, frames: 0, errors: 0 }), 'action', linkName(link.id), 'Link repaired: cable replaced, port settings checked, counters cleared.');
        }
        case 'set-device-power': {
            if (!inNetwork(state, action.deviceId) || state.power[action.deviceId] === action.on) return state;
            return addEvent({ ...state, power: { ...state.power, [action.deviceId]: action.on } }, 'action', deviceName(action.deviceId), action.on ? 'Switched on.' : 'Switched off.');
        }
        case 'set-device-ip': {
            const ip = action.ip.trim();
            if (!inNetwork(state, action.deviceId) || getDevice(action.deviceId)!.ip === null || !isValidIp(ip) || state.ips[action.deviceId] === ip) return state;
            return addEvent({ ...state, ips: { ...state.ips, [action.deviceId]: ip } }, 'action', deviceName(action.deviceId), `Address set to ${ip}.`);
        }
        case 'set-device-name': {
            const name = action.name.trim().toLowerCase();
            if (!inNetwork(state, action.deviceId) || getDevice(action.deviceId)!.deviceName === null || !/^[a-z0-9-]{1,32}$/.test(name) || state.names[action.deviceId] === name) return state;
            return addEvent({ ...state, names: { ...state.names, [action.deviceId]: name } }, 'action', deviceName(action.deviceId), `Device name set to ${name}.`);
        }
        case 'set-connection-address': {
            const conn = getConnection(action.connectionId);
            const address = action.address.trim();
            if (!conn || !conn.byAddress || !conn.approved || !isValidIp(address) || state.config[conn.id].address === address) return state;
            return addEvent({ ...state, config: { ...state.config, [conn.id]: { ...state.config[conn.id], address } } }, 'action', conn.name, `Destination address set to ${address}.`);
        }
        case 'ping': {
            const address = action.address.trim();
            if (!inNetwork(state, action.from) || !isValidIp(address)) return state;
            const result = pingNow(state, action.from, address);
            return addEvent({ ...state, lastPing: result }, 'diagnostic', deviceName(action.from), `Test request to ${address}: ${result.text}`);
        }
        case 'hmi-command': {
            if (!inNetwork(state, 'hmi') || !inNetwork(state, 'plc')) return state;
            const st = state.stats['c-hmi-plc'].state;
            if (st !== 'ok' && st !== 'degraded') return addEvent(state, 'machine', 'Operator HMI', `Command "${action.command}" not delivered: the connection to the PLC is ${STATE_TEXT[st].toLowerCase()}.`);
            const cell = cellReducer(state.cell, { type: action.command === 'start' ? 'start-cycle' : action.command === 'stop' ? 'stop-cycle' : 'return-home' });
            return addEvent({ ...state, cell }, 'machine', 'Operator HMI', `Command "${action.command}" delivered to the PLC.${cell.feedback?.kind === 'refused' ? ` The cell refused it: ${cell.feedback.text}` : ''}`);
        }
        case 'set-control': {
            if (!(action.control in state.security) || state.security[action.control] === action.on) return state;
            const control = SECURITY_CONTROLS.find((c) => c.id === action.control)!;
            return addEvent({ ...state, security: { ...state.security, [action.control]: action.on } }, 'security', control.label, action.on ? `Switched on. ${control.effect}` : 'Switched off.');
        }
        case 'quarantine-device': {
            const device = getDevice(action.deviceId);
            if (!device || device.forwards || !inNetwork(state, device.id) || state.quarantined.includes(device.id)) return state;
            return addEvent({ ...state, quarantined: [...state.quarantined, device.id] }, 'security', device.name, 'Isolated from the network. None of its communication is passed on.');
        }
        case 'restore-device': {
            if (!state.quarantined.includes(action.deviceId)) return state;
            const cleaned = state.compromised.includes(action.deviceId);
            const removed = state.activeThreats.filter((id) => getConnection(id)!.source === action.deviceId && cleaned);
            return addEvent({ ...state, quarantined: state.quarantined.filter((id) => id !== action.deviceId), compromised: state.compromised.filter((id) => id !== action.deviceId), activeThreats: state.activeThreats.filter((id) => !removed.includes(id)) }, 'security', deviceName(action.deviceId), cleaned ? 'Cleaned, checked and reconnected.' : 'Reconnected.');
        }
        case 'start-fault': {
            const index = FAULTS.findIndex((f) => f.id === action.faultId);
            if (index < 0) return state;
            const fault = FAULTS[index];
            const label = `Fault F-${String(index + 1).padStart(2, '0')}`;
            // A fault starts from a healthy, running network.
            const healthy = advance(createNetwork('ot'), 3);
            const s = fault.apply({ ...healthy, fault: { faultId: fault.id, label, injectedAtMs: healthy.clockMs, hidden: action.hidden === true, diagnosis: null, recoveredAtMs: null } });
            return addEvent(s, 'fault', label, 'A fault condition is present in the network.');
        }
        case 'submit-diagnosis': {
            if (!state.fault || !getNetworkFault(action.causeId)) return state;
            return addEvent({ ...state, fault: { ...state.fault, diagnosis: action.causeId } }, 'diagnostic', state.fault.label, `Diagnosis recorded: ${getNetworkFault(action.causeId)!.cause}`);
        }
        case 'end-fault':
            return state.fault ? createNetwork(state.envId) : state;
        case 'start-scenario': {
            const scenario = getSecurityScenario(action.scenarioId);
            if (!scenario) return state;
            const s = scenario.setup({ ...advance(createNetwork('ot'), 3), activeThreats: scenario.threatIds });
            const started = resetStats({ ...s, scenario: { scenarioId: scenario.id, startedAtMs: s.clockMs, hidden: action.hidden === true } }, scenario.threatIds);
            return addEvent(started, 'security', 'Security scenario', scenario.briefing);
        }
        case 'end-scenario':
            return state.scenario ? createNetwork(state.envId) : state;
    }
}

/* ---------------- Views ---------------- */

export interface DeviceView {
    id: string;
    name: string;
    kind: string;
    zone: string;
    ip: string | null;
    deviceName: string | null;
    powered: boolean;
    inventory: boolean;
    quarantined: boolean;
    compromised: boolean;
    links: { id: string; other: string; up: boolean; plugged: boolean; medium: string; frames: number; errors: number }[];
    connections: { id: string; name: string; role: 'source' | 'destination'; state: ConnectionState }[];
}

export function getDeviceView(state: NetworkState, id: string): DeviceView | null {
    const device = getDevice(id);
    if (!device || !inNetwork(state, id)) return null;
    return {
        id,
        name: device.name,
        kind: device.kind,
        zone: device.zone,
        ip: state.ips[id],
        deviceName: state.names[id],
        powered: state.power[id],
        inventory: device.inventory,
        quarantined: state.quarantined.includes(id),
        compromised: state.compromised.includes(id),
        links: visibleLinks(state).filter((l) => l.a === id || l.b === id).map((l) => ({ id: l.id, other: deviceName(l.a === id ? l.b : l.a), up: linkUp(state, l.id), plugged: state.links[l.id].enabled, medium: l.medium, frames: state.links[l.id].frames, errors: state.links[l.id].errors })),
        connections: activeConnections(state).filter((c) => c.source === id || c.destination === id).map((c) => ({ id: c.id, name: c.name, role: c.source === id ? 'source' : 'destination', state: state.stats[c.id].state })),
    };
}

/** The route the next message of a connection would take, for drawing. Empty when there is none. */
export function connectionRoute(state: NetworkState, connectionId: string): string[] {
    const conn = getConnection(connectionId);
    if (!conn) return [];
    return reachFrom(state, conn.source).get(conn.destination)?.links ?? [];
}
