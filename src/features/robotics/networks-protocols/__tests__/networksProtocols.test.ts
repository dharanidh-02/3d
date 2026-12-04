import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { getCellIo } from '../../machine-operation/engine/machine';
import { getModuleModes } from '../../ui/modes';
import {
    ACTIVITIES,
    ALL_CONNECTIONS,
    CONNECTIONS,
    DEVICES,
    ENVIRONMENTS,
    FAULTS,
    LINKS,
    MAX_COMPARE,
    NETWORK_NOTES,
    NETWORK_NOTICE,
    PROTOCOLS,
    PROTOCOL_CATEGORIES,
    SECURITY_CONTROLS,
    SECURITY_SCENARIOS,
    SECURITY_TOPICS,
    SIMULATION_LIMITS,
    THREAT_CONNECTIONS,
    WATCHDOG_MESSAGES,
    activeConnections,
    advance,
    allApprovedOk,
    compareProtocols,
    connectionRoute,
    createLab,
    createNetwork,
    duplicateAddresses,
    filterProtocols,
    getDeviceView,
    getDiagnostics,
    getMetrics,
    getModuleLinks,
    getProtocol,
    getRelatedProtocols,
    getScenarioStatus,
    getSimulationChecks,
    isHidden,
    isValidIp,
    labReducer,
    linkUp,
    networkReducer,
    protocolsFor,
    reachFrom,
    standardName,
    validateTopology,
    visibleDevices,
    visibleLinks,
    type LabAction,
    type LabState,
    type NetworkAction,
    type NetworkState,
} from '../index';

const ROOT = process.cwd();
const FEATURE = join(ROOT, 'src', 'features', 'robotics', 'networks-protocols');

const run = (state: NetworkState, ...actions: NetworkAction[]): NetworkState => actions.reduce(networkReducer, state);
const healthy = (): NetworkState => advance(createNetwork(), 3);
const withFault = (id: string, seconds = 5): NetworkState => advance(run(createNetwork(), { type: 'start-fault', faultId: id }), seconds);
const withScenario = (id: string, seconds = 5): NetworkState => advance(run(createNetwork(), { type: 'start-scenario', scenarioId: id }), seconds);
const states = (s: NetworkState): Record<string, string> => Object.fromEntries(activeConnections(s).map((c) => [c.id, s.stats[c.id].state]));
const lab = (l: LabState, ...actions: LabAction[]): LabState => actions.reduce(labReducer, l);
const net = (l: LabState, ...actions: NetworkAction[]): LabState => actions.reduce((x, action) => labReducer(x, { type: 'net', action }), l);
const wait = (l: LabState, seconds: number): LabState => ({ ...l, net: advance(l.net, seconds) });
const start = (id: string): LabState => lab(createLab(), { type: 'start-activity', activityId: id });
const ALL_OK = { 'c-plc-rio': 'ok', 'c-plc-robot': 'ok', 'c-hmi-plc': 'ok', 'c-rio-sensor': 'ok', 'c-rio-actuator': 'ok', 'c-gw-plc': 'ok', 'c-gw-server': 'ok', 'c-ws-plc': 'ok' };

/** The corrective action of each fault. */
const FIX: Record<string, NetworkAction> = {
    cable: { type: 'set-link-enabled', linkId: 'l-hmi', enabled: true },
    switch: { type: 'set-device-power', deviceId: 'sw-cell', on: true },
    'device-off': { type: 'set-device-power', deviceId: 'rio', on: true },
    'wrong-address': { type: 'set-connection-address', connectionId: 'c-hmi-plc', address: '192.168.10.10' },
    'ip-conflict': { type: 'set-device-ip', deviceId: 'hmi', ip: '192.168.10.12' },
    'packet-loss': { type: 'repair-link', linkId: 'l-robot' },
    delay: { type: 'repair-link', linkId: 'l-plc' },
    'name-mismatch': { type: 'set-device-name', deviceId: 'rio', name: 'rio-station1' },
};

/** A defensive action that resolves each scenario. */
const DEFENCE: Record<string, NetworkAction[]> = {
    'unauthorised-device': [{ type: 'set-control', control: 'portSecurity', on: true }],
    'weak-access-control': [{ type: 'set-control', control: 'plcAuth', on: true }],
    unsegmented: [{ type: 'set-control', control: 'segmentation', on: true }],
    'suspicious-activity': [{ type: 'set-control', control: 'cellAllowList', on: true }],
    'remote-access': [{ type: 'set-control', control: 'remoteApproval', on: true }],
    'compromised-device': [{ type: 'quarantine-device', deviceId: 'hmi' }, { type: 'restore-device', deviceId: 'hmi' }],
};

function researchPages(): Map<number, string> {
    const file = join(ROOT, 'docs', 'research', 'Sector Research — Robotics, Physical AI & Industrial Automation.txt');
    const pages = new Map<number, string>();
    let buffer: string[] = [];
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        buffer.push(line);
        const m = line.match(/Page (\d+) of 105/);
        if (m) {
            pages.set(Number(m[1]), buffer.join('\n'));
            buffer = [];
        }
    }
    return pages;
}

describe('Task 15 Networks & Protocols Lab', () => {
    it('1. protocol catalogue loading', () => {
        assert.deepEqual(PROTOCOLS.map((p) => p.name), ['Modbus RTU', 'Modbus TCP', 'PROFINET', 'PROFIBUS', 'EtherNet/IP', 'EtherCAT', 'CANopen', 'IO-Link', 'OPC UA', 'MQTT']);
        assert.equal(new Set(PROTOCOLS.map((p) => p.id)).size, PROTOCOLS.length);
        const pages = researchPages();
        const terms = new Set(GLOSSARY_TERMS.map((t) => t.id));
        for (const p of PROTOCOLS) {
            assert.ok(PROTOCOL_CATEGORIES.includes(p.category), p.id);
            for (const field of [p.architecture, p.medium, p.topology]) assert.ok(field.length > 10, p.id);
            for (const list of [p.applications, p.deviceExamples, p.characteristics, p.advantages, p.limitations, p.relatedIds]) assert.ok(list.length > 0, p.id);
            for (const id of p.relatedIds) assert.ok(getProtocol(id), `${p.id}: unknown related protocol ${id}`);
            // Inferred entries cite the research; Generic ones (not in the research) cite nothing.
            assert.equal(p.sources.length > 0, p.evidence === 'Inferred', p.id);
            for (const src of p.sources) assert.ok(pages.get(src.page!)?.includes(src.match), `${p.id}: "${src.match}" is not on page ${src.page}`);
            if (p.glossaryTermId) assert.ok(terms.has(p.glossaryTermId), p.id);
            // No performance figures: no rates, cycle times, distances or node counts.
            const text = JSON.stringify(p);
            assert.ok(!/\d\s*(ms|µs|us|Mbit|kbit|Mbps|kbps|baud|nodes|metres|meters|km)\b/i.test(text.replace(/RS-\d+/g, '')), `${p.id} states a performance figure`);
        }
        assert.deepEqual(PROTOCOLS.filter((p) => p.evidence === 'Generic').map((p) => p.id), ['profibus'], 'PROFIBUS is not in the project research');
    });

    it('2. protocol detail retrieval', () => {
        const p = getProtocol('profinet')!;
        assert.equal(p.name, 'PROFINET');
        assert.equal(p.category, 'Industrial Ethernet');
        assert.match(p.topology, /device name/);
        assert.deepEqual(getRelatedProtocols('profinet').map((r) => r.id), ['profibus', 'ethernet-ip', 'ethercat']);
        assert.equal(getProtocol('nope'), undefined);
        assert.deepEqual(getRelatedProtocols('nope'), []);
        assert.deepEqual(protocolsFor('cyclic-io-ethernet').map((x) => x.id), ['profinet', 'ethernet-ip']);
        assert.deepEqual(protocolsFor('telemetry-broker').map((x) => x.id), ['mqtt']);
        assert.deepEqual(protocolsFor('sensor-point-to-point').map((x) => x.id), ['io-link']);
    });

    it('3. protocol filtering', () => {
        assert.equal(filterProtocols({}).length, PROTOCOLS.length);
        assert.deepEqual(filterProtocols({ category: 'Serial fieldbus' }).map((p) => p.id), ['modbus-rtu', 'profibus', 'canopen']);
        assert.deepEqual(filterProtocols({ category: 'Data exchange and messaging' }).map((p) => p.id), ['opc-ua', 'mqtt']);
        assert.deepEqual(filterProtocols({ query: 'broker' }).map((p) => p.id), ['mqtt']);
        assert.deepEqual(filterProtocols({ query: 'SERVO drive' }).map((p) => p.id), ['ethercat']);
        assert.deepEqual(filterProtocols({ category: 'Industrial Ethernet', query: 'register' }).map((p) => p.id), ['modbus-tcp'], 'filters combine');
        assert.deepEqual(filterProtocols({ query: 'no such protocol' }), []);
        assert.equal(filterProtocols({ query: '   ' }).length, PROTOCOLS.length);
    });

    it('4. protocol comparison', () => {
        const c = compareProtocols(['profinet', 'ethercat'])!;
        assert.deepEqual(c.protocols.map((p) => p.id), ['profinet', 'ethercat']);
        assert.deepEqual(c.rows.map((r) => r.id), ['category', 'model', 'medium', 'architecture', 'applications', 'devices', 'characteristics', 'evidence']);
        const row = (id: string) => c.rows.find((r) => r.id === id)!;
        assert.equal(row('category').same, true);
        assert.equal(row('model').same, false);
        assert.deepEqual(row('model').values, [getProtocol('profinet')!.architecture, getProtocol('ethercat')!.architecture], 'values come from the catalogue');
        assert.equal(compareProtocols(['profinet']), null);
        assert.equal(compareProtocols(['profinet', 'profinet']), null, 'the same protocol twice is not a comparison');
        assert.equal(compareProtocols(['profinet', 'nope']), null);
        assert.equal(compareProtocols(PROTOCOLS.map((p) => p.id))!.protocols.length, MAX_COMPARE);
    });

    it('5. network topology creation', () => {
        assert.deepEqual(validateTopology(), []);
        for (const kind of ['plc', 'robot-controller', 'hmi', 'switch', 'workstation', 'remote-io', 'sensor', 'actuator', 'gateway', 'server']) assert.ok(DEVICES.some((d) => d.kind === kind), `no ${kind}`);
        assert.deepEqual(ENVIRONMENTS.map((e) => e.id), ['ot', 'cell', 'plc-hmi', 'plc-rio', 'robot']);
        const s = createNetwork();
        assert.equal(s.envId, 'ot');
        assert.deepEqual(visibleDevices(s).map((d) => d.id).sort(), DEVICES.filter((d) => !d.optional).map((d) => d.id).sort());
        assert.ok(!visibleDevices(s).some((d) => d.id === 'rogue' || d.id === 'remote-user'), 'scenario devices are absent');
        assert.equal(visibleLinks(s).length, LINKS.length - 2);
        assert.ok(visibleLinks(s).every((l) => linkUp(s, l.id)));
        assert.deepEqual(s.security, { portSecurity: true, segmentation: true, plcAuth: true, remoteApproval: true, cellAllowList: false });
        assert.deepEqual(activeConnections(s).map((c) => c.id), CONNECTIONS.map((c) => c.id), 'only approved communication exists');
        // Every environment is a working sub-network.
        const expected: Record<string, string[]> = { 'plc-hmi': ['c-hmi-plc'], 'plc-rio': ['c-plc-rio', 'c-rio-sensor', 'c-rio-actuator'], robot: ['c-plc-robot'], cell: ['c-plc-rio', 'c-plc-robot', 'c-hmi-plc', 'c-rio-sensor', 'c-rio-actuator'] };
        for (const [envId, ids] of Object.entries(expected)) {
            const env = advance(createNetwork(envId), 3);
            assert.deepEqual(Object.keys(states(env)), ids, envId);
            assert.ok(allApprovedOk(env), envId);
        }
        assert.equal(run(s, { type: 'set-environment', envId: 'robot' }).envId, 'robot');
    });

    it('6. device connection relationships', () => {
        const s = healthy();
        const plc = getDeviceView(s, 'plc')!;
        assert.deepEqual(plc.links.map((l) => l.other), ['Cell switch']);
        assert.deepEqual(plc.connections.map((c) => `${c.id}:${c.role}`), ['c-plc-rio:source', 'c-plc-robot:source', 'c-hmi-plc:destination', 'c-gw-plc:destination', 'c-ws-plc:destination']);
        assert.equal(plc.ip, '192.168.10.10');
        assert.equal(plc.zone, 'cell');
        assert.equal(getDeviceView(s, 'sw-cell')!.links.length, 5);
        assert.equal(getDeviceView(s, 'rogue'), null);
        // Routes: only switches and the gateway pass traffic on.
        assert.deepEqual(connectionRoute(s, 'c-plc-robot'), ['l-plc', 'l-robot']);
        assert.deepEqual(connectionRoute(s, 'c-ws-plc'), ['l-ws', 'l-sup', 'l-uplink', 'l-plc']);
        assert.deepEqual(connectionRoute(s, 'c-rio-sensor'), ['l-sensor']);
        const fromSensor = reachFrom(s, 'sensor');
        assert.deepEqual([...fromSensor.keys()], ['sensor', 'rio'], 'the remote I/O station does not forward its device links into the network');
        assert.ok(!reachFrom(s, 'hmi').has('sensor'));
        assert.ok(reachFrom(s, 'hmi').has('server'));
        for (const c of CONNECTIONS) assert.ok(connectionRoute(s, c.id).length > 0, c.id);
    });

    it('7. connection-state changes follow the topology state', () => {
        let s = healthy();
        assert.deepEqual(states(s), ALL_OK);
        // Unplugging one cable fails exactly the connections that need it.
        s = run(s, { type: 'set-link-enabled', linkId: 'l-hmi', enabled: false });
        assert.equal(linkUp(s, 'l-hmi'), false);
        assert.equal(s.stats['c-hmi-plc'].state, 'ok', 'the state changes with the messages, not with the click');
        s = advance(s, 0.5);
        assert.equal(s.stats['c-hmi-plc'].state, 'degraded');
        s = advance(s, 1.5);
        assert.deepEqual(states(s), { ...ALL_OK, 'c-hmi-plc': 'failed' });
        assert.equal(s.stats['c-hmi-plc'].consecutiveFailures >= WATCHDOG_MESSAGES, true);
        assert.deepEqual(connectionRoute(s, 'c-hmi-plc'), []);
        // Plugging it in restores it after enough good messages.
        s = advance(run(s, { type: 'set-link-enabled', linkId: 'l-hmi', enabled: true }), 3);
        assert.deepEqual(states(s), ALL_OK);
        // A device switched off takes its links down.
        s = advance(run(s, { type: 'set-device-power', deviceId: 'gateway', on: false }), 8);
        assert.equal(linkUp(s, 'l-uplink'), false);
        assert.deepEqual(states(s), { ...ALL_OK, 'c-gw-plc': 'failed', 'c-gw-server': 'failed', 'c-ws-plc': 'failed' }, 'the cell keeps running without the gateway');
        // The uplink: the cell is cut off from the supervisory level.
        s = advance(run(healthy(), { type: 'set-link-enabled', linkId: 'l-uplink', enabled: false }), 8);
        assert.deepEqual(states(s), { ...ALL_OK, 'c-gw-plc': 'failed', 'c-ws-plc': 'failed' });
        // Actions on things that are not in the network change nothing.
        const cell = createNetwork('plc-hmi');
        assert.equal(run(cell, { type: 'set-link-enabled', linkId: 'l-robot', enabled: false }), cell);
        assert.equal(run(cell, { type: 'set-device-power', deviceId: 'robot', on: false }), cell);
        assert.equal(run(cell, { type: 'set-link-enabled', linkId: 'nope', enabled: false }), cell);
    });

    it('8. communication simulation is periodic and deterministic', () => {
        const s = advance(createNetwork(), 2);
        assert.equal(s.clockMs, 2000);
        for (const c of CONNECTIONS) assert.equal(s.stats[c.id].sent, Math.floor(2000 / c.periodMs), `${c.id} sends once per period`);
        assert.equal(s.stats['c-plc-robot'].lastLatencyMs, 2, 'two hops at 1 ms');
        assert.equal(s.stats['c-ws-plc'].lastLatencyMs, 4);
        assert.equal(s.stats['c-rio-sensor'].lastLatencyMs, 1);
        assert.deepEqual(advance(createNetwork(), 2), s, 'the same inputs give the same network');
        assert.equal(networkReducer(s, { type: 'tick', seconds: 0 }), s);
        assert.equal(networkReducer(s, { type: 'tick', seconds: Number.NaN }), s);
        assert.equal(networkReducer(s, { type: 'tick', seconds: 60 }).clockMs, 2200, 'a long frame is capped');
        // Port counters count the frames that really crossed each link.
        assert.equal(s.links['l-robot'].frames, s.stats['c-plc-robot'].sent);
        assert.equal(s.links['l-plc'].frames, ['c-plc-rio', 'c-plc-robot', 'c-hmi-plc', 'c-gw-plc', 'c-ws-plc'].reduce((sum, id) => sum + s.stats[id].sent, 0));
        const m = getMetrics(s);
        assert.deepEqual([m.devicesOnline, m.devicesTotal, m.connectionsOk, m.connectionsTotal, m.errors, m.timeouts, m.lossPercent, m.maxLatencyMs], [12, 12, 8, 8, 0, 0, 0, 4]);
        assert.equal(m.messages, CONNECTIONS.reduce((sum, c) => sum + s.stats[c.id].sent, 0));
        assert.equal(getMetrics(createNetwork()).lossPercent, null, 'no frames, no loss figure');
        assert.match(NETWORK_NOTICE, /not real protocol frames/);
    });

    it('9. message-event generation', () => {
        let s = advance(createNetwork(), 1);
        const history = s.stats['c-plc-robot'].messages;
        assert.equal(history.length, 10);
        assert.deepEqual(history.map((m) => m.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        assert.deepEqual(history.map((m) => m.atMs), [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
        assert.ok(history.every((m) => m.result === 'ok' && m.latencyMs === 2 && m.control === null));
        assert.equal(advance(s, 5).stats['c-plc-robot'].messages.length, 12, 'the history is bounded');
        // The event log records state changes, not every message.
        const idleToOk = s.events.filter((e) => e.category === 'communication');
        assert.equal(idleToOk.length, 7, 'the connections with a period of at most 1 s have each reported once');
        assert.match(idleToOk[0].message, /^Idle to OK\. Last result: Valid response\./);
        const count = advance(s, 5).events.length;
        assert.equal(count, 8, 'a steady network adds no events');
        s = advance(run(advance(s, 5), { type: 'set-link-enabled', linkId: 'l-robot', enabled: false }), 1);
        const texts = s.events.map((e) => `${e.category}|${e.subject}|${e.message}`);
        assert.ok(texts.includes('action|Robot controller to Cell switch|Cable unplugged.'));
        assert.ok(texts.some((t) => t.startsWith('communication|PLC and robot controller: signal exchange|OK to Degraded. Last result: No response (timeout).')));
        assert.ok(texts.some((t) => t.startsWith('communication|PLC and robot controller: signal exchange|Degraded to Failed.')));
        const failed = s.stats['c-plc-robot'].messages.filter((m) => m.result === 'timeout');
        assert.equal(failed.length, 10);
        assert.ok(failed.every((m) => m.latencyMs === null));
    });

    it('10. network fault injection', () => {
        assert.deepEqual(FAULTS.map((f) => f.id), ['cable', 'switch', 'device-off', 'wrong-address', 'ip-conflict', 'packet-loss', 'delay', 'name-mismatch']);
        const expected: Record<string, Record<string, string>> = {
            cable: { 'c-hmi-plc': 'failed' },
            switch: { 'c-plc-rio': 'failed', 'c-plc-robot': 'failed', 'c-hmi-plc': 'failed', 'c-gw-plc': 'failed', 'c-ws-plc': 'failed' },
            'device-off': { 'c-plc-rio': 'failed', 'c-rio-sensor': 'failed', 'c-rio-actuator': 'failed' },
            'wrong-address': { 'c-hmi-plc': 'failed' },
            'ip-conflict': { 'c-plc-robot': 'degraded' },
            'packet-loss': { 'c-plc-robot': 'degraded' },
            delay: { 'c-plc-rio': 'failed', 'c-plc-robot': 'failed' },
            'name-mismatch': { 'c-plc-rio': 'failed' },
        };
        for (const f of FAULTS) {
            for (const text of [f.title, f.symptoms, f.cause, f.correctiveAction, f.explanation]) assert.ok(text.length > 10, f.id);
            assert.ok(DEVICES.some((d) => d.id === f.affectedDevice) && CONNECTIONS.some((c) => c.id === f.affectedConnection), f.id);
            const s = withFault(f.id);
            assert.equal(s.fault!.faultId, f.id);
            assert.match(s.fault!.label, /^Fault F-0\d$/);
            assert.equal(s.fault!.injectedAtMs, 3000, 'a fault starts from a healthy, running network');
            assert.equal(s.fault!.recoveredAtMs, null);
            assert.equal(f.isFixed(s), false, f.id);
            assert.deepEqual(states(s), { ...ALL_OK, ...expected[f.id] }, f.id);
            assert.equal(states(s)[f.affectedConnection] !== 'ok', true, `${f.id}: the named connection is affected`);
            assert.ok(getDiagnostics(s).length > 0, `${f.id} shows in the diagnostics`);
            // The diagnostics and the events describe symptoms; they never state the cause.
            const shown = JSON.stringify([getDiagnostics(s), s.events.map((e) => e.message)]);
            assert.ok(!shown.includes(f.cause) && !shown.includes(f.title), `${f.id}: the cause is not given away`);
        }
        assert.equal(run(createNetwork(), { type: 'start-fault', faultId: 'nope' }).fault, null);
        // Each kind of fault has its own signature.
        assert.ok(getDiagnostics(withFault('cable')).some((d) => d.subject === 'Operator HMI to Cell switch' && /Link down/.test(d.text)));
        assert.equal(getDiagnostics(withFault('switch')).filter((d) => /Link down/.test(d.text)).length, 5);
        assert.ok(!getDiagnostics(withFault('wrong-address')).some((d) => /Link down|Port error/.test(d.text)), 'nothing physical is wrong');
        assert.ok(withFault('name-mismatch').stats['c-plc-rio'].messages.every((m) => m.result === 'name-mismatch'));
        // Ending the practice gives a clean network.
        assert.deepEqual(run(withFault('cable'), { type: 'end-fault' }), createNetwork());
    });

    it('11. communication timeout simulation', () => {
        // A device that does not answer: timeouts, and the watchdog after three in a row.
        let s = advance(run(healthy(), { type: 'set-device-power', deviceId: 'rio', on: false }), 0.2);
        assert.deepEqual([s.stats['c-plc-rio'].consecutiveFailures, s.stats['c-plc-rio'].state], [2, 'degraded']);
        s = advance(s, 0.1);
        assert.deepEqual([s.stats['c-plc-rio'].consecutiveFailures, s.stats['c-plc-rio'].state], [3, 'failed']);
        assert.equal(s.stats['c-plc-rio'].timeouts, 3);
        // Delay: the fast connection times out, the slow one only shows the latency.
        s = withFault('delay');
        const cyclic = s.stats['c-plc-rio'].messages[s.stats['c-plc-rio'].messages.length - 1];
        assert.deepEqual([cyclic.result, cyclic.latencyMs], ['late', 152]);
        assert.deepEqual([s.stats['c-hmi-plc'].state, s.stats['c-hmi-plc'].lastLatencyMs], ['ok', 152]);
        assert.equal(getMetrics(s).maxLatencyMs, 154);
        // Loss: a fixed share of the frames, never three in a row.
        s = withFault('packet-loss', 10);
        const link = s.links['l-robot'];
        // 30 frames crossed the link before the fault; from then on 30 in every 100 are lost.
        assert.equal(link.errors, Math.floor((link.frames * 30) / 100) - Math.floor((30 * 30) / 100));
        const st = s.stats['c-plc-robot'];
        assert.equal(st.errors, link.errors);
        assert.equal(st.state, 'degraded');
        let worst = 0;
        let streak = 0;
        for (const m of st.messages) {
            streak = m.result === 'lost' ? streak + 1 : 0;
            worst = Math.max(worst, streak);
        }
        assert.ok(worst >= 1 && worst < WATCHDOG_MESSAGES);
        assert.ok(getDiagnostics(s).some((d) => d.subject === 'Robot controller to Cell switch' && /Port error counter/.test(d.text)));
        assert.ok(getMetrics(s).lossPercent! > 0);
    });

    it('12. address-conflict detection', () => {
        assert.deepEqual(duplicateAddresses(createNetwork()), []);
        const s = withFault('ip-conflict');
        assert.deepEqual(duplicateAddresses(s), [['hmi', 'robot']]);
        // The answers come from the two devices in turn.
        assert.deepEqual(s.stats['c-plc-robot'].messages.slice(-6).map((m) => m.result), ['ok', 'wrong-device', 'ok', 'wrong-device', 'ok', 'wrong-device']);
        assert.equal(s.stats['c-plc-robot'].state, 'degraded');
        assert.equal(s.stats['c-hmi-plc'].state, 'ok', 'the HMI itself still reaches the PLC');
        // The test request shows it.
        const ping = (state: NetworkState, from: string, address: string) => run(state, { type: 'ping', from, address }).lastPing!;
        assert.equal(ping(s, 'plc', '192.168.10.11').replies, 2);
        assert.match(ping(s, 'plc', '192.168.10.11').text, /2 different devices answered/);
        assert.equal(ping(healthy(), 'plc', '192.168.10.11').replies, 1);
        assert.match(ping(healthy(), 'plc', '192.168.10.11').text, /Reply from 192\.168\.10\.11 in 2 ms/);
        assert.equal(ping(healthy(), 'plc', '192.168.10.200').replies, 0);
        assert.equal(ping(withFault('wrong-address'), 'hmi', '192.168.10.110').replies, 0, 'nothing lives at the wrong address');
        assert.equal(ping(withFault('wrong-address'), 'hmi', '192.168.10.10').replies, 1, 'and the PLC answers at its own');
        // Address input is validated.
        assert.ok(isValidIp('192.168.10.12') && !isValidIp('192.168.10.256') && !isValidIp('192.168.10') && !isValidIp('abc'));
        assert.equal(run(s, { type: 'set-device-ip', deviceId: 'hmi', ip: '999.1.1.1' }), s);
        assert.equal(run(s, { type: 'set-device-ip', deviceId: 'sw-cell', ip: '192.168.10.50' }), s, 'a switch has no address here');
        assert.equal(run(s, { type: 'ping', from: 'plc', address: 'nonsense' }), s);
        // Moving the HMI to another used address is still a conflict.
        assert.deepEqual(duplicateAddresses(run(s, { type: 'set-device-ip', deviceId: 'hmi', ip: '192.168.10.13' })), [['hmi', 'rio']]);
    });

    it('13. fault recovery', () => {
        for (const f of FAULTS) {
            let s = withFault(f.id);
            // Time alone never repairs anything.
            assert.equal(advance(s, 20).fault!.recoveredAtMs, null, `${f.id} does not heal by itself`);
            s = run(s, FIX[f.id]);
            assert.equal(f.isFixed(s), true, f.id);
            assert.equal(s.fault!.recoveredAtMs, null, `${f.id}: recovery is confirmed by communication, not by the action`);
            s = advance(s, 12);
            assert.ok(s.fault!.recoveredAtMs !== null, `${f.id} recovers`);
            assert.ok(allApprovedOk(s), f.id);
            assert.ok(s.events.some((e) => e.category === 'fault' && /Recovery confirmed/.test(e.message)), f.id);
        }
        // The wrong corrective action does not recover.
        let s = advance(run(withFault('wrong-address'), { type: 'repair-link', linkId: 'l-hmi' }, { type: 'set-device-power', deviceId: 'hmi', on: false }, { type: 'set-device-power', deviceId: 'hmi', on: true }), 10);
        assert.equal(s.fault!.recoveredAtMs, null);
        assert.equal(s.stats['c-hmi-plc'].state, 'failed');
        // Diagnosis is recorded separately from recovery.
        s = run(s, { type: 'submit-diagnosis', causeId: 'cable' });
        assert.equal(s.fault!.diagnosis, 'cable');
        assert.equal(run(s, { type: 'submit-diagnosis', causeId: 'nope' }), s);
        assert.equal(run(createNetwork(), { type: 'submit-diagnosis', causeId: 'cable' }).fault, null);
    });

    it('14. network event history', () => {
        let s = withFault('cable');
        s = advance(run(s, { type: 'ping', from: 'hmi', address: '192.168.10.10' }, { type: 'submit-diagnosis', causeId: 'cable' }, FIX.cable), 5);
        const ids = s.events.map((e) => e.id);
        assert.deepEqual(ids, ids.map((_, i) => `N-${String(i + 1).padStart(4, '0')}`));
        for (let i = 1; i < s.events.length; i++) assert.ok(s.events[i].atMs >= s.events[i - 1].atMs, 'events are in time order');
        assert.deepEqual([...new Set(s.events.map((e) => e.category))].sort(), ['action', 'communication', 'diagnostic', 'fault']);
        const last = (category: string) => s.events.filter((e) => e.category === category).pop()!;
        assert.match(last('fault').message, /Recovery confirmed/);
        assert.match(s.events.find((e) => e.category === 'diagnostic')!.message, /Test request to 192\.168\.10\.10: No reply/);
        for (const e of s.events) assert.ok(e.subject && e.message && typeof e.atMs === 'number');
        // Bounded.
        let many = createNetwork();
        for (let i = 0; i < 400; i++) many = run(many, { type: 'set-device-power', deviceId: 'hmi', on: i % 2 === 1 });
        assert.equal(many.events.length, 300);
        assert.equal(many.events[many.events.length - 1].id, 'N-0400');
        assert.deepEqual(run(many, { type: 'reset' }).events, []);
    });

    it('15. security scenario evaluation', () => {
        assert.deepEqual(SECURITY_SCENARIOS.map((x) => x.id), ['unauthorised-device', 'weak-access-control', 'unsegmented', 'suspicious-activity', 'remote-access', 'compromised-device']);
        assert.equal(getScenarioStatus(createNetwork()), null);
        for (const sc of SECURITY_SCENARIOS) {
            assert.ok(sc.question.options.some((o) => o.id === sc.question.correct), sc.id);
            for (const id of sc.referenceIds) assert.ok(standardName(id), `${sc.id}: unknown standard ${id}`);
            for (const id of sc.threatIds) assert.ok(THREAT_CONNECTIONS.some((c) => c.id === id && !c.approved), sc.id);
            const s = withScenario(sc.id);
            const status = getScenarioStatus(s)!;
            assert.equal(status.threatsContained, false, `${sc.id}: the unapproved communication gets through at the start`);
            assert.equal(status.approvedOk, true, sc.id);
            assert.equal(status.resolved, false, sc.id);
            for (const id of sc.threatIds) assert.equal(s.stats[id].state, 'ok', `${sc.id}: ${id}`);
            assert.ok(getDiagnostics(s).some((d) => d.severity === 'security'), sc.id);
            assert.ok(s.events.some((e) => e.category === 'security' && /Unapproved communication observed/.test(e.message)), sc.id);
            // Waiting does not resolve it.
            assert.equal(getScenarioStatus(advance(s, 20))!.resolved, false, sc.id);
        }
        // The secure baseline lets none of the unapproved communication through.
        let all: NetworkState = { ...healthy(), activeThreats: THREAT_CONNECTIONS.map((c) => c.id), present: { ...createNetwork().present, rogue: true, 'remote-user': true } };
        all = { ...all, links: { ...all.links, 'l-rogue': { ...all.links['l-rogue'], enabled: true }, 'l-remote': { ...all.links['l-remote'], enabled: true } } };
        all = advance(all, 6);
        assert.deepEqual(Object.fromEntries(THREAT_CONNECTIONS.map((c) => [c.id, all.stats[c.id].state])), { 't-rogue-plc': 'blocked', 't-unauth-write': 'blocked', 't-office-plc': 'blocked', 't-hmi-robot': 'ok', 't-remote-plc': 'blocked', 't-comp-rio': 'ok' }, 'traffic between approved cell devices needs the allow-list');
        assert.ok(allApprovedOk(all));
        assert.equal(run(createNetwork(), { type: 'start-scenario', scenarioId: 'nope' }).scenario, null);
        assert.deepEqual(run(withScenario('unsegmented'), { type: 'end-scenario' }), createNetwork());
    });

    it('16. defensive controls change the simulated network state', () => {
        assert.deepEqual(SECURITY_CONTROLS.map((c) => c.id), ['segmentation', 'portSecurity', 'plcAuth', 'remoteApproval', 'cellAllowList']);
        for (const sc of SECURITY_SCENARIOS) {
            let s = withScenario(sc.id);
            for (const action of DEFENCE[sc.id]) s = advance(run(s, action), 1);
            s = advance(s, 12);
            const status = getScenarioStatus(s)!;
            assert.deepEqual(status.checks.map((c) => c.met), status.checks.map(() => true), sc.id);
            assert.equal(status.resolved, true, sc.id);
            for (const id of sc.threatIds) if (s.activeThreats.includes(id)) assert.ok(s.stats[id].messages.slice(-2).every((m) => (m.result === 'blocked' || m.result === 'rejected') && m.control), `${sc.id}: the block names its control`);
            assert.ok(s.events.some((e) => e.category === 'security' && /blocked|Cleaned/.test(e.message)), sc.id);
        }
        // Other valid defences.
        let s = advance(run(withScenario('unauthorised-device'), { type: 'set-link-enabled', linkId: 'l-rogue', enabled: false }), 5);
        assert.equal(getScenarioStatus(s)!.resolved, false, 'an unplugged device sends nothing, so nothing is recorded as blocked yet');
        assert.equal(s.stats['t-rogue-plc'].state, 'failed');
        // A control that does not fit the weakness changes nothing for the threat.
        s = advance(run(withScenario('unsegmented'), { type: 'set-control', control: 'portSecurity', on: true }, { type: 'set-control', control: 'remoteApproval', on: true }, { type: 'set-control', control: 'plcAuth', on: true }), 6);
        assert.equal(s.stats['t-office-plc'].state, 'ok', 'the office PC is a known device sending read requests: only separation of the zones stops it');
        // Heavy-handed defence: the threat stops, production communication is broken, so it is not resolved.
        s = advance(run(withScenario('suspicious-activity'), { type: 'quarantine-device', deviceId: 'hmi' }), 8);
        let status = getScenarioStatus(s)!;
        assert.deepEqual([status.threatsContained, status.approvedOk, status.resolved], [true, false, false]);
        assert.equal(s.stats['c-hmi-plc'].state, 'failed');
        // Compromised device: blocking its traffic is not enough; it must be isolated and cleaned.
        s = advance(run(withScenario('compromised-device'), { type: 'set-control', control: 'cellAllowList', on: true }), 8);
        status = getScenarioStatus(s)!;
        assert.deepEqual([status.threatsContained, status.extraMet, status.resolved], [true, false, false]);
        assert.equal(run(s, { type: 'restore-device', deviceId: 'hmi' }), s, 'a device that is not isolated cannot be "restored"');
        // Controls that are switched off let approved traffic through as before; each toggle is logged.
        s = run(healthy(), { type: 'set-control', control: 'segmentation', on: false });
        assert.equal(s.security.segmentation, false);
        assert.match(s.events[s.events.length - 1].message, /Switched off/);
        assert.equal(run(s, { type: 'set-control', control: 'segmentation', on: false }), s);
        assert.equal(run(s, { type: 'quarantine-device', deviceId: 'sw-cell' }), s, 'network equipment is not isolated this way');
        // Segmentation decides what a test request from the office reaches.
        const reach = (state: NetworkState) => run(state, { type: 'ping', from: 'office-pc', address: '192.168.10.10' }).lastPing!.replies;
        assert.deepEqual([reach(healthy()), reach(s)], [0, 1]);
    });

    it('17. invalid topology handling', () => {
        const device = DEVICES[0];
        assert.deepEqual(validateTopology([device, device], [], []), ['Two devices share an id.', 'Two devices start with the same address.']);
        assert.deepEqual(validateTopology(DEVICES, [{ id: 'x', a: 'plc', b: 'ghost', medium: 'Ethernet', startsEnabled: true }], []), ['Link x ends at a device that does not exist.']);
        assert.deepEqual(validateTopology(DEVICES, [{ id: 'x', a: 'plc', b: 'plc', medium: 'Ethernet', startsEnabled: true }], []), ['Link x connects a device to itself.']);
        assert.deepEqual(validateTopology(DEVICES, [...LINKS, LINKS[0]], []), ['Two links share an id.']);
        const conn = CONNECTIONS[0];
        assert.deepEqual(validateTopology(DEVICES, LINKS, [{ ...conn, destination: 'ghost' }]), [`Connection ${conn.id} names a device that does not exist.`]);
        assert.deepEqual(validateTopology(DEVICES, LINKS, [{ ...conn, destination: conn.source }]), [`Connection ${conn.id} has the same source and destination.`]);
        assert.deepEqual(validateTopology(DEVICES, LINKS, [{ ...conn, periodMs: 0 }]), [`Connection ${conn.id} has no period.`]);
        assert.deepEqual(validateTopology([{ ...device, ip: '300.1.1.1' }], [], []), [`Device ${device.id} has an invalid address.`]);
        // Unknown environments, devices, links and connections never change the state.
        const s = healthy();
        assert.equal(createNetwork('nope').envId, 'ot');
        const invalid: NetworkAction[] = [
            { type: 'set-environment', envId: 'nope' },
            { type: 'set-device-power', deviceId: 'ghost', on: false },
            { type: 'set-link-enabled', linkId: 'ghost', enabled: false },
            { type: 'repair-link', linkId: 'ghost' },
            { type: 'set-device-name', deviceId: 'rio', name: 'Bad Name!' },
            { type: 'set-device-name', deviceId: 'hmi', name: 'hmi-1' },
            { type: 'set-connection-address', connectionId: 'ghost', address: '192.168.10.10' },
            { type: 'set-connection-address', connectionId: 'c-rio-sensor', address: '192.168.10.10' },
            { type: 'set-connection-address', connectionId: 't-rogue-plc', address: '192.168.10.10' },
            { type: 'quarantine-device', deviceId: 'ghost' },
            { type: 'ping', from: 'ghost', address: '192.168.10.10' },
            { type: 'end-fault' },
            { type: 'end-scenario' },
        ];
        for (const action of invalid) assert.equal(networkReducer(s, action), s, action.type);
        // A network cut in two: each half keeps what it can still reach.
        const split = advance(run(s, { type: 'set-device-power', deviceId: 'sw-cell', on: false }), 5);
        assert.deepEqual([...reachFrom(split, 'plc').keys()], ['plc']);
        assert.equal(split.stats['c-rio-sensor'].state, 'ok');
        assert.equal(split.stats['c-gw-server'].state, 'ok');
    });

    it('18. integration with the existing PLC and robot-cell state', () => {
        const source = readFileSync(join(FEATURE, 'engine', 'network.ts'), 'utf8');
        assert.ok(source.includes("from '../../safety-procedures/engine/cell'") && source.includes("from '../../machine-operation/engine/machine'"));
        // The HMI shows the cell only as fresh as its connection, and its commands need that connection.
        let s = healthy();
        assert.deepEqual(s.hmiView, { status: 'Ready', cycles: 0, atMs: 3000 });
        s = advance(run(s, { type: 'hmi-command', command: 'start' }), 2);
        assert.equal(s.cell.machine.programState, 'running', 'the command reached the cell of the other labs');
        assert.equal(s.hmiView!.status, 'Running');
        assert.equal(s.robotEnableSeen, true);
        assert.equal(getCellIo(s.cell.machine).find((p) => p.name === 'RobotEnable')!.value, true, 'the value carried is the output of the existing cell PLC program');
        assert.ok(s.serverSamples >= 4);
        // HMI cable out: the cell keeps running, the HMI shows old data and its commands do not arrive.
        s = advance(run(s, { type: 'set-link-enabled', linkId: 'l-hmi', enabled: false }), 4);
        assert.equal(s.cell.machine.programState, 'running');
        assert.ok(s.clockMs - s.hmiView!.atMs >= 3500, 'the HMI value is stale');
        const stopped = run(s, { type: 'hmi-command', command: 'stop' });
        assert.equal(stopped.cell.machine.programState, 'running');
        assert.match(stopped.events[stopped.events.length - 1].message, /Command "stop" not delivered: the connection to the PLC is failed\./);
        // Robot link out: the robot stops its cycle when the watchdog trips, and does not restart by itself.
        s = advance(run(healthy(), { type: 'hmi-command', command: 'start' }), 2);
        s = advance(run(s, { type: 'set-link-enabled', linkId: 'l-robot', enabled: false }), 0.2);
        assert.equal(s.cell.machine.programState, 'running', 'two missed messages are tolerated');
        s = advance(s, 0.2);
        assert.notEqual(s.cell.machine.programState, 'running');
        assert.equal(s.robotEnableSeen, false);
        assert.ok(s.events.some((e) => e.category === 'machine' && /communication watchdog/.test(e.message)));
        s = advance(run(s, { type: 'set-link-enabled', linkId: 'l-robot', enabled: true }), 5);
        assert.equal(s.stats['c-plc-robot'].state, 'ok');
        assert.notEqual(s.cell.machine.programState, 'running', 'restored communication does not restart the robot');
        // The operator recovers through the HMI: home, then start. A refused command is reported.
        const refused = run(s, { type: 'hmi-command', command: 'start' });
        assert.match(refused.events[refused.events.length - 1].message, /The cell refused it/);
        s = advance(run(s, { type: 'hmi-command', command: 'return-home' }), 10);
        s = advance(run(s, { type: 'hmi-command', command: 'start' }), 1);
        assert.equal(s.cell.machine.programState, 'running');
        // Monitoring data stops when the gateway cannot read the PLC.
        const cut = advance(run(healthy(), { type: 'set-link-enabled', linkId: 'l-uplink', enabled: false }), 5);
        const samples = cut.serverSamples;
        assert.equal(advance(cut, 5).serverSamples, samples);
    });

    it('19. guided exercises are evaluated from the simulation', () => {
        assert.deepEqual(ACTIVITIES.map((a) => a.number), [1, 2, 3, 4, 5, 6, 7]);
        for (const a of ACTIVITIES) for (const text of [a.title, a.objective, a.initialConfiguration, a.expectedObservations, a.criteria]) assert.ok(text.length > 10, a.id);
        const submit = (l: LabState, answers: Record<string, string>) => lab(l, { type: 'submit-activity', answers });
        // 1: either fitting protocol is accepted; an unanswered question is not evaluated.
        let l = start('ex-protocols');
        assert.equal(submit(l, { 'cyclic-io-ethernet': 'profinet' }).activity!.status, 'in-progress');
        assert.match(submit(l, {}).notice!, /Answer every question/);
        assert.equal(submit(l, { 'cyclic-io-ethernet': 'ethernet-ip', 'telemetry-broker': 'mqtt', 'sensor-point-to-point': 'io-link' }).activity!.status, 'passed');
        assert.equal(submit(l, { 'cyclic-io-ethernet': 'mqtt', 'telemetry-broker': 'mqtt', 'sensor-point-to-point': 'io-link' }).activity!.status, 'failed');
        // 2: building the network.
        l = start('ex-topology');
        assert.equal(l.net.envId, 'cell');
        assert.deepEqual(getSimulationChecks('ex-topology', l.net).map((c) => c.met), [false, false, false]);
        assert.equal(submit(l, {}).activity!.status, 'failed', 'nothing is connected yet');
        l = wait(net(l, { type: 'set-link-enabled', linkId: 'l-plc', enabled: true }, { type: 'set-link-enabled', linkId: 'l-hmi', enabled: true }), 4);
        assert.deepEqual(getSimulationChecks('ex-topology', l.net).map((c) => c.met), [false, true, false]);
        l = wait(net(l, { type: 'set-link-enabled', linkId: 'l-robot', enabled: true }), 3);
        assert.equal(submit(l, {}).activity!.status, 'passed');
        // 3: hidden fault; both the diagnosis and the recovery count.
        l = wait(start('ex-troubleshooting'), 4);
        assert.equal(isHidden(l), true);
        assert.equal(l.net.fault!.hidden, true);
        assert.equal(submit(l, { cause: 'wrong-address' }).activity!.status, 'failed', 'identified but not repaired');
        const repaired = wait(net(l, FIX['wrong-address']), 6);
        assert.equal(submit(repaired, { cause: 'cable' }).activity!.status, 'failed', 'repaired but wrongly diagnosed');
        const passed = submit(repaired, { cause: 'wrong-address' });
        assert.equal(passed.activity!.status, 'passed');
        assert.match(passed.activity!.result!.explanation, /Demonstrated in simulation\. Not a licence or authorisation\./);
        assert.equal(isHidden(passed), false);
        // A failed attempt can be corrected; attempts are counted.
        const second = submit(submit(repaired, { cause: 'cable' }), { cause: 'wrong-address' });
        assert.deepEqual([second.activity!.status, second.activity!.attempts], ['passed', 2]);
        // 4: the conflict.
        l = wait(start('ex-addressing'), 4);
        l = wait(net(l, FIX['ip-conflict']), 4);
        assert.equal(submit(l, { pair: 'hmi+plc' }).activity!.status, 'failed');
        assert.equal(submit(l, { pair: 'hmi+robot' }).activity!.status, 'passed');
        // 5: the answers are read from the counters.
        l = wait(start('ex-monitoring'), 3);
        assert.equal(submit(l, { connection: 'c-plc-robot', link: 'l-robot' }).activity!.status, 'passed');
        assert.equal(submit(l, { connection: 'c-plc-robot', link: 'l-plc' }).activity!.status, 'failed');
        assert.equal(submit(l, { connection: 'c-hmi-plc', link: 'l-robot' }).activity!.status, 'failed');
        // 6: the answers come from the topology and from a test request in the simulation.
        l = start('ex-segmentation');
        assert.equal(submit(l, { zone: 'cell', bridge: 'gateway', office: 'no' }).activity!.status, 'passed');
        assert.equal(submit(l, { zone: 'cell', bridge: 'sw-cell', office: 'no' }).activity!.status, 'failed');
        assert.equal(submit(l, { zone: 'cell', bridge: 'gateway', office: 'yes' }).activity!.status, 'failed');
        // 7: identify and contain.
        l = wait(start('ex-security'), 4);
        assert.equal(submit(l, { device: 'rogue' }).activity!.status, 'failed', 'identified but still communicating');
        l = wait(net(l, ...DEFENCE['unauthorised-device']), 4);
        assert.equal(submit(l, { device: 'hmi' }).activity!.status, 'failed');
        assert.equal(submit(l, { device: 'rogue' }).activity!.status, 'passed');
        // An exercise cannot be escaped by resetting or replacing its network.
        l = start('ex-troubleshooting');
        for (const action of [{ type: 'reset' }, { type: 'end-fault' }, { type: 'start-fault', faultId: 'cable' }, { type: 'set-environment', envId: 'cell' }, { type: 'start-scenario', scenarioId: 'unsegmented' }] as NetworkAction[]) {
            const after = net(l, action);
            assert.equal(after.net.fault!.faultId, 'wrong-address', action.type);
            assert.match(after.notice!, /locked while an exercise is running/);
        }
        assert.deepEqual(lab(l, { type: 'leave-activity' }), createLab());
        assert.equal(lab(createLab(), { type: 'start-activity', activityId: 'nope' }).activity, null);
    });

    it('20. content, labels and wiring', () => {
        const pages = researchPages();
        const terms = new Set(GLOSSARY_TERMS.map((t) => t.id));
        for (const n of NETWORK_NOTES) {
            assert.equal(n.sources.length > 0, n.evidence !== 'Generic', n.id);
            for (const src of n.sources) assert.ok(pages.get(src.page!)?.includes(src.match), `${n.id}: "${src.match}" is not on page ${src.page}`);
            for (const id of n.glossaryTermIds) assert.ok(terms.has(id), `${n.id}: unknown glossary term ${id}`);
        }
        assert.deepEqual(SECURITY_TOPICS.map((t) => t.title), ['IT and OT separation', 'Network segmentation', 'Access control', 'Device and user authentication', 'Secure remote access', 'Industrial network monitoring', 'Asset inventory', 'Communication security', 'Security incident awareness']);
        assert.ok(SIMULATION_LIMITS.some((x) => /No protocol stack is implemented/.test(x)));
        const links = getModuleLinks();
        for (const x of links) assert.equal(x.href !== null, DASHBOARD_MODULES.find((m) => m.id === x.id)!.implementation === 'built', x.id);
        assert.deepEqual(links.filter((x) => !x.built).map((x) => x.id), ['digital-twin', 'industry-scenarios']);
        assert.match(links.find((x) => x.id === 'reference-library')!.detail, /^[1-9]\d* standards/);
        const files = ['content.ts', 'index.ts', ...['engine', 'ui'].flatMap((d) => readdirSync(join(FEATURE, d)).map((f) => join(d, f)))];
        const brands = /\b(Siemens|Rockwell|Allen-Bradley|Beckhoff|Schneider|Cisco|Hirschmann|Moxa|Phoenix Contact|Omron|FANUC|KUKA|ABB|Wireshark)\b/;
        const offensive = /\b(exploit|payload|malware|password crack|brute.?force|port scan|shellcode|backdoor)\b/i;
        for (const f of files) {
            const text = readFileSync(join(FEATURE, f), 'utf8');
            assert.ok(!/\p{Extended_Pictographic}/u.test(text), `${f} contains an emoji`);
            assert.ok(!brands.test(text), `${f} names a manufacturer or product`);
            assert.ok(!offensive.test(text), `${f} contains attack wording`);
            assert.ok(!/Math\.random|Date\.now|fetch\(|WebSocket|XMLHttpRequest/.test(text), `${f}: deterministic and without network access`);
            if (!f.startsWith('ui')) assert.ok(!text.includes('@/') && !/from 'react'/.test(text), `${f}: engine files are plain TypeScript`);
        }
        assert.equal(ALL_CONNECTIONS.length, CONNECTIONS.length + THREAT_CONNECTIONS.length);
        const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'labs', 'networks', 'page.tsx'), 'utf8');
        assert.ok(page.includes('<ModuleShell moduleId="networks-protocols-lab">') && !page.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'networks-protocols-lab')!.implementation, 'built');
        assert.deepEqual(getModuleModes('networks-protocols-lab').map((m) => m.availability), ['available', 'available', 'available', 'planned', 'planned', 'available', 'planned']);
        const ui = readFileSync(join(FEATURE, 'ui', 'NetworksProtocolsLab.tsx'), 'utf8');
        assert.ok(ui.includes('labReducer') && ui.includes('NetworkDiagram'));
        for (const f of ['tutor.ts', 'AITutorPanel.tsx']) {
            const text = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'ui', f), 'utf8');
            assert.ok(!text.includes('networks-protocols/') && !text.includes('networkReducer'), `${f} cannot operate the network`);
        }
    });
});
