'use client';

import { useEffect, useMemo, useReducer, useState, type Dispatch, type ReactNode } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { EvidenceChip, PracticeSimulationChip, Sources } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { SECURITY_SCOPE_NOTE, SECURITY_TOPICS, TUTOR_LIMITS, getModuleLinks, getNotes, standardName, termName, type NoteTopic } from '../content';
import { ACTIVITIES, createLab, getActivity, getSimulationChecks, isHidden, labReducer, type LabAction, type LabState } from '../engine/activities';
import { CONNECTION_STATE_TEXT, FAULTS, NETWORK_NOTICE, RESULT_TEXT, SECURITY_CONTROLS, SECURITY_SCENARIOS, WATCHDOG_MESSAGES, activeConnections, getDeviceView, getDiagnostics, getMetrics, getNetworkFault, getScenarioStatus, getSecurityScenario, visibleDevices, type ConnectionState, type EventCategory, type NetworkAction, type NetworkState } from '../engine/network';
import { MAX_COMPARE, PROTOCOLS, PROTOCOL_CATEGORIES, SIMULATION_LIMITS, compareProtocols, filterProtocols, getProtocol, getRelatedProtocols, protocolName, type ProtocolCategory } from '../engine/protocols';
import { ENVIRONMENTS, ZONES, deviceName, getConnection, getDevice, zoneName } from '../engine/topology';
import { NetworkDiagram } from './NetworkDiagram';

type Section = NoteTopic;
const SECTIONS: { id: Section; label: string; summary: string }[] = [
    { id: 'protocols', label: 'Protocol explorer', summary: 'Catalogue and comparison.' },
    { id: 'topology', label: 'Network and communication', summary: 'Devices, links and connections.' },
    { id: 'faults', label: 'Fault simulation', summary: 'Inject, diagnose and recover.' },
    { id: 'security', label: 'OT security', summary: 'Zones, controls and scenarios.' },
];
const STATE_TONE: Record<ConnectionState, string> = { idle: 'bg-sunk text-muted', ok: 'bg-good-soft text-good', degraded: 'bg-warn-soft text-warn', failed: 'bg-bad-soft text-bad', blocked: 'bg-accent-soft text-accent' };
const CATEGORY_LABEL: Record<EventCategory, string> = { communication: 'Communication', fault: 'Fault', security: 'Security', action: 'Action', diagnostic: 'Diagnostic', machine: 'Machine' };
const CATEGORY_TONE: Record<EventCategory, string> = { communication: 'text-accent', fault: 'text-bad', security: 'text-stamp', action: 'text-muted', diagnostic: 'text-warn', machine: 'text-good' };
const KIND_TEXT: Record<string, string> = { plc: 'PLC', 'robot-controller': 'Robot controller', hmi: 'HMI', switch: 'Industrial switch', workstation: 'Engineering workstation', 'remote-io': 'Remote I/O', sensor: 'Sensor', actuator: 'Actuator', gateway: 'Industrial gateway', server: 'Monitoring server', 'office-pc': 'Office computer', 'remote-user': 'Remote user', 'unknown-device': 'Unknown device' };

const clock = (ms: number) => `T+${(ms / 1000).toFixed(1)} s`;

function Panel({ title, children, aside, id }: { title: string; children: ReactNode; aside?: ReactNode; id: string }) {
    return (
        <section className="card p-4 space-y-3 min-w-0" aria-labelledby={id}>
            <div className="flex flex-wrap items-center gap-2">
                <h2 id={id} className="font-extrabold text-[16px] flex-1 min-w-0">
                    {title}
                </h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex justify-between gap-3 text-[14px]">
            <span className="text-muted">{label}</span>
            <span className="font-semibold tabular-nums text-right min-w-0 break-words">{children}</span>
        </div>
    );
}

function TableBox({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="overflow-x-auto relative max-w-full" role="region" aria-label={label} tabIndex={0}>
            {children}
        </div>
    );
}

type Send = Dispatch<LabAction>;
const useNet = (send: Send) => (action: NetworkAction) => send({ type: 'net', action });

/* ---------------- Protocol explorer ---------------- */

function ProtocolExplorer() {
    const [category, setCategory] = useState<ProtocolCategory | 'all'>('all');
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState(PROTOCOLS[0].id);
    const [compare, setCompare] = useState<string[]>([]);
    const list = filterProtocols({ category: category === 'all' ? null : category, query });
    const selected = getProtocol(selectedId)!;
    const comparison = compareProtocols(compare);
    const toggle = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < MAX_COMPARE ? [...c, id] : c));
    const term = selected.glossaryTermId ? termName(selected.glossaryTermId) : null;
    const list2 = (title: string, items: string[]) => (
        <div>
            <p className="text-[13px] font-bold">{title}</p>
            <ul className="list-disc pl-5 text-[14px]">
                {items.map((i) => (
                    <li key={i}>{i}</li>
                ))}
            </ul>
        </div>
    );
    return (
        <>
            <Panel title="Protocol catalogue" id="catalogue-title" aside={<span className="chip bg-sunk text-muted">{list.length} of {PROTOCOLS.length}</span>}>
                <div className="flex flex-wrap gap-2">
                    <label className="text-[13px] font-semibold flex items-center gap-1">
                        Category
                        <select className="rounded-md border border-line bg-surface p-1 text-[13px]" value={category} onChange={(e) => setCategory(e.target.value as ProtocolCategory | 'all')}>
                            <option value="all">All</option>
                            {PROTOCOL_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="text-[13px] font-semibold flex items-center gap-1 flex-1 min-w-[160px]">
                        Search
                        <input type="search" className="rounded-md border border-line bg-surface p-1 text-[13px] flex-1 min-w-0" value={query} onChange={(e) => setQuery(e.target.value)} />
                    </label>
                </div>
                {list.length === 0 ? (
                    <p className="text-muted text-[14px]">No protocol matches. Clear the search or the category.</p>
                ) : (
                    <ul className="grid gap-1 sm:grid-cols-2">
                        {list.map((p) => (
                            <li key={p.id} className={`rounded-md bg-sunk p-2 flex flex-wrap items-center gap-2 ${selectedId === p.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                <button type="button" className="text-left flex-1 min-w-[120px]" aria-pressed={selectedId === p.id} onClick={() => setSelectedId(p.id)}>
                                    <span className="font-bold text-[14px] block">{p.name}</span>
                                    <span className="text-muted text-[13px] block">{p.category}</span>
                                </button>
                                <label className="text-[13px] flex items-center gap-1">
                                    <input type="checkbox" checked={compare.includes(p.id)} disabled={!compare.includes(p.id) && compare.length >= MAX_COMPARE} onChange={() => toggle(p.id)} aria-label={`Compare ${p.name}`} /> Compare
                                </label>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
            <Panel title={selected.name} id="protocol-title" aside={<EvidenceChip label={selected.evidence} />}>
                <Row label="Category">{selected.category}</Row>
                <div className="text-[14px] space-y-2">
                    <p>
                        <span className="font-bold">Communication architecture: </span>
                        {selected.architecture}
                    </p>
                    <p>
                        <span className="font-bold">Medium: </span>
                        {selected.medium}
                    </p>
                    <p>
                        <span className="font-bold">Topology: </span>
                        {selected.topology}
                    </p>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                    {list2('Typical applications', selected.applications)}
                    {list2('Device examples', selected.deviceExamples)}
                    {list2('Characteristics', selected.characteristics)}
                    {list2('Advantages', selected.advantages)}
                    {list2('Limitations', selected.limitations)}
                    <div>
                        <p className="text-[13px] font-bold">Related protocols</p>
                        <div className="flex flex-wrap gap-1">
                            {getRelatedProtocols(selected.id).map((r) => (
                                <button key={r.id} type="button" className="btn btn-sm" onClick={() => setSelectedId(r.id)}>
                                    {r.name}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
                {selected.sources.length > 0 ? <Sources sources={selected.sources} /> : <p className="text-muted text-[12px]">Not named in the project research: general engineering knowledge.</p>}
                {term && <p className="text-muted text-[13px]">Glossary: {term}</p>}
                <p className="text-muted text-[13px]">Performance figures, limits and compatibility are not stated: public information insufficient to verify this detail.</p>
            </Panel>
            <Panel title="Protocol comparison" id="compare-title" aside={<span className="chip bg-sunk text-muted">{compare.length} of {MAX_COMPARE} selected</span>}>
                {!comparison ? (
                    <p className="text-muted text-[14px]">Tick &quot;Compare&quot; on two or three protocols in the catalogue.</p>
                ) : (
                    <TableBox label="Protocol comparison table">
                        <table className="w-full text-[13px] min-w-[560px]">
                            <caption className="sr-only">Comparison of the selected protocols</caption>
                            <thead>
                                <tr className="text-left">
                                    <th scope="col" className="text-muted pr-2">Property</th>
                                    {comparison.protocols.map((p) => (
                                        <th key={p.id} scope="col" className="pr-2">
                                            {p.name}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {comparison.rows.map((r) => (
                                    <tr key={r.id} className="align-top border-t border-line">
                                        <th scope="row" className="text-left text-muted pr-2 py-1 font-semibold">
                                            {r.label}
                                            {r.same && <span className="block font-normal">same</span>}
                                        </th>
                                        {r.values.map((v, i) => (
                                            <td key={i} className="pr-2 py-1">
                                                {v}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </TableBox>
                )}
            </Panel>
        </>
    );
}

/* ---------------- Device and connection details ---------------- */

function DeviceDetails({ net, deviceId, send }: { net: NetworkState; deviceId: string; send: Send }) {
    const act = useNet(send);
    const view = getDeviceView(net, deviceId);
    const [ip, setIp] = useState('');
    const [name, setName] = useState('');
    const [target, setTarget] = useState('192.168.10.10');
    if (!view) return <p className="text-muted text-[14px]">Select a device in the diagram or in the device list.</p>;
    const def = getDevice(deviceId)!;
    return (
        <div className="space-y-2">
            <p className="text-[13px]">{def.description}</p>
            <Row label="Type">{KIND_TEXT[view.kind]}</Row>
            <Row label="Zone">{zoneName(def.zone)}</Row>
            <Row label="Address">{view.ip ?? 'none'}</Row>
            {view.deviceName !== null && <Row label="Device name">{view.deviceName}</Row>}
            <Row label="Power">{view.powered ? 'On' : 'Off'}</Row>
            <Row label="Asset inventory">{view.inventory ? 'Listed' : 'Not listed'}</Row>
            {(view.quarantined || view.compromised) && <Row label="Security state">{[view.compromised && 'Marked as compromised', view.quarantined && 'Isolated'].filter(Boolean).join(', ')}</Row>}
            <button type="button" className="btn btn-sm" onClick={() => act({ type: 'set-device-power', deviceId, on: !view.powered })}>
                Switch {view.powered ? 'off' : 'on'}
            </button>
            <div>
                <p className="text-[13px] font-bold">Links</p>
                <ul className="space-y-1">
                    {view.links.map((l) => (
                        <li key={l.id} className="rounded-md bg-sunk p-2 text-[13px] space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="flex-1 min-w-[100px]">
                                    to {l.other} ({l.medium})
                                </span>
                                <span className={`chip ${l.up ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>Link {l.up ? 'up' : 'down'}</span>
                            </div>
                            <p className="text-muted tabular-nums">
                                Port counters: {l.frames} frames, {l.errors} errors
                            </p>
                            <div className="flex flex-wrap gap-1">
                                <button type="button" className="btn btn-sm" aria-label={`${l.plugged ? 'Unplug' : 'Plug in'} the cable to ${l.other}`} onClick={() => act({ type: 'set-link-enabled', linkId: l.id, enabled: !l.plugged })}>
                                    {l.plugged ? 'Unplug cable' : 'Plug in cable'}
                                </button>
                                <button type="button" className="btn btn-sm" aria-label={`Repair the link to ${l.other}`} onClick={() => act({ type: 'repair-link', linkId: l.id })}>
                                    Repair link
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
            {def.ip !== null && (
                <div className="flex flex-wrap items-end gap-1">
                    <label className="text-[13px] font-semibold flex-1 min-w-[120px]">
                        New address
                        <input className="block w-full rounded-md border border-line bg-surface p-1 text-[13px]" value={ip} placeholder={view.ip ?? ''} onChange={(e) => setIp(e.target.value)} />
                    </label>
                    <button type="button" className="btn btn-sm" onClick={() => act({ type: 'set-device-ip', deviceId, ip })}>
                        Set address
                    </button>
                </div>
            )}
            {def.deviceName !== null && (
                <div className="flex flex-wrap items-end gap-1">
                    <label className="text-[13px] font-semibold flex-1 min-w-[120px]">
                        New device name
                        <input className="block w-full rounded-md border border-line bg-surface p-1 text-[13px]" value={name} placeholder={view.deviceName ?? ''} onChange={(e) => setName(e.target.value)} />
                    </label>
                    <button type="button" className="btn btn-sm" onClick={() => act({ type: 'set-device-name', deviceId, name })}>
                        Set name
                    </button>
                </div>
            )}
            {def.ip !== null && (
                <div className="space-y-1 rounded-md border border-line p-2">
                    <div className="flex flex-wrap items-end gap-1">
                        <label className="text-[13px] font-semibold flex-1 min-w-[120px]">
                            Test request to address
                            <input className="block w-full rounded-md border border-line bg-surface p-1 text-[13px]" value={target} onChange={(e) => setTarget(e.target.value)} />
                        </label>
                        <button type="button" className="btn btn-sm" onClick={() => act({ type: 'ping', from: deviceId, address: target })}>
                            Send
                        </button>
                    </div>
                    {net.lastPing && net.lastPing.from === deviceId && (
                        <p className="text-[13px]" role="status" aria-label="Test request result">
                            {net.lastPing.text}
                        </p>
                    )}
                </div>
            )}
            {!def.forwards && (
                <div className="flex flex-wrap gap-1">
                    <button type="button" className="btn btn-sm" disabled={view.quarantined} onClick={() => act({ type: 'quarantine-device', deviceId })}>
                        Isolate device
                    </button>
                    <button type="button" className="btn btn-sm" disabled={!view.quarantined} onClick={() => act({ type: 'restore-device', deviceId })}>
                        Clean and reconnect
                    </button>
                </div>
            )}
        </div>
    );
}

function ConnectionDetails({ net, connectionId, send }: { net: NetworkState; connectionId: string; send: Send }) {
    const act = useNet(send);
    const conn = getConnection(connectionId);
    const [address, setAddress] = useState('');
    if (!conn || !activeConnections(net).some((c) => c.id === connectionId)) return <p className="text-muted text-[14px]">Select a connection in the table.</p>;
    const st = net.stats[conn.id];
    const config = net.config[conn.id];
    return (
        <div className="space-y-2">
            <p className="text-[13px]">{conn.description}</p>
            <Row label="Source">{deviceName(conn.source)}</Row>
            <Row label="Destination">{deviceName(conn.destination)}</Row>
            <Row label="Protocol">{conn.protocolId ? protocolName(conn.protocolId) : 'Not one catalogue protocol'}</Row>
            <Row label="Approved">{conn.approved ? 'Yes' : 'No'}</Row>
            <Row label="Period">{conn.periodMs} ms</Row>
            {config.address !== null && <Row label="Configured address">{config.address}</Row>}
            {config.deviceName !== null && <Row label="Configured device name">{config.deviceName}</Row>}
            <Row label="State">{CONNECTION_STATE_TEXT[st.state]}</Row>
            <Row label="Messages">{`${st.sent} sent, ${st.ok} answered`}</Row>
            <Row label="Errors">{`${st.errors}, of which timeouts ${st.timeouts}`}</Row>
            <Row label="Last latency">{st.lastLatencyMs === null ? 'none' : `${st.lastLatencyMs} ms`}</Row>
            {conn.byAddress && conn.approved && (
                <div className="flex flex-wrap items-end gap-1">
                    <label className="text-[13px] font-semibold flex-1 min-w-[120px]">
                        New destination address
                        <input className="block w-full rounded-md border border-line bg-surface p-1 text-[13px]" value={address} placeholder={config.address ?? ''} onChange={(e) => setAddress(e.target.value)} />
                    </label>
                    <button type="button" className="btn btn-sm" onClick={() => act({ type: 'set-connection-address', connectionId, address })}>
                        Set
                    </button>
                </div>
            )}
            <div>
                <p className="text-[13px] font-bold">Message history (newest first)</p>
                {st.messages.length === 0 ? (
                    <p className="text-muted text-[13px]">No message yet.</p>
                ) : (
                    <ol className="text-[13px] space-y-0.5 max-h-[200px] overflow-y-auto" aria-label="Message history">
                        {[...st.messages].reverse().map((m) => (
                            <li key={m.seq} className="flex flex-wrap gap-2">
                                <span className="font-mono text-muted">
                                    #{m.seq} {clock(m.atMs)}
                                </span>
                                <span className={m.result === 'ok' ? 'text-good' : 'text-bad'}>
                                    {RESULT_TEXT[m.result]}
                                    {m.control ? `: ${m.control}` : ''}
                                    {m.latencyMs !== null ? ` (${m.latencyMs} ms)` : ''}
                                </span>
                            </li>
                        ))}
                    </ol>
                )}
            </div>
            <p className="text-muted text-[13px]">A connection is reported as failed after {WATCHDOG_MESSAGES} messages in a row without a valid response.</p>
        </div>
    );
}

/* ---------------- Activity card ---------------- */

function ActivityCard({ lab, send }: { lab: LabState; send: Send }) {
    const run = lab.activity!;
    const activity = getActivity(run.activityId)!;
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const questions = activity.questions(lab.net);
    const checks = getSimulationChecks(activity.id, lab.net);
    return (
        <Panel title={`Exercise ${activity.number}: ${activity.title}`} id="activity-title" aside={<span className={`chip ${run.status === 'passed' ? 'bg-good-soft text-good' : run.status === 'failed' ? 'bg-bad-soft text-bad' : 'bg-accent-soft text-accent'}`}>{run.status === 'passed' ? 'Passed' : run.status === 'failed' ? 'Not passed yet' : 'In progress'}</span>}>
            <p className="text-[14px]">
                <span className="font-bold">Objective: </span>
                {activity.objective}
            </p>
            <p className="text-[14px]">
                <span className="font-bold">Initial configuration: </span>
                {activity.initialConfiguration}
            </p>
            <ol className="list-decimal pl-5 text-[14px]">
                {activity.instructions.map((i) => (
                    <li key={i}>{i}</li>
                ))}
            </ol>
            <p className="text-[14px]">
                <span className="font-bold">Expected observations: </span>
                {activity.expectedObservations}
            </p>
            <p className="text-[14px]">
                <span className="font-bold">Evaluation: </span>
                {activity.criteria}
            </p>
            {checks.length > 0 && (
                <ul className="text-[13px] space-y-0.5" aria-label="Simulation checks">
                    {checks.map((c) => (
                        <li key={c.label} className="flex gap-2">
                            <span className={`font-semibold shrink-0 ${c.met ? 'text-good' : 'text-muted'}`}>{c.met ? 'Met' : 'Not yet'}</span>
                            <span>{c.label}</span>
                        </li>
                    ))}
                </ul>
            )}
            {run.status !== 'passed' &&
                questions.map((q) => (
                    <label key={q.id} className="block text-[14px] font-semibold">
                        {q.label}
                        <select className="block w-full rounded-md border border-line bg-surface p-2 text-[14px] font-normal mt-1" value={answers[q.id] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}>
                            <option value="">Choose an answer</option>
                            {q.options.map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                    </label>
                ))}
            {run.result && (
                <div className={`rounded-md p-3 text-[14px] space-y-1 ${run.result.passed ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`} role="status" aria-label="Exercise feedback">
                    <p className="font-bold">{run.result.passed ? 'Passed.' : `Not passed (attempt ${run.attempts}).`}</p>
                    <ul className="list-disc pl-5">
                        {run.result.checks.map((c) => (
                            <li key={c.label}>
                                {c.met ? 'Correct: ' : 'Not correct: '}
                                {run.result!.passed || c.met ? c.label : c.label.replace(/ Expected: .*$/, '')}
                            </li>
                        ))}
                    </ul>
                    {run.result.passed && <p>{run.result.explanation}</p>}
                </div>
            )}
            <div className="flex flex-wrap gap-1">
                {run.status !== 'passed' && (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => send({ type: 'submit-activity', answers })}>
                        Submit for evaluation
                    </button>
                )}
                <button type="button" className="btn btn-sm" onClick={() => send({ type: 'start-activity', activityId: activity.id })}>
                    Restart exercise
                </button>
                <button type="button" className="btn btn-sm" onClick={() => send({ type: 'leave-activity' })}>
                    Leave exercise
                </button>
            </div>
        </Panel>
    );
}

/* ---------------- Notes ---------------- */

function Notes({ topic, open }: { topic: NoteTopic; open: boolean }) {
    return (
        <details className="card p-4" open={open}>
            <summary className="font-extrabold text-[16px] cursor-pointer">Concepts for this section</summary>
            <div className="grid gap-3 md:grid-cols-2 mt-3">
                {getNotes(topic).map((n) => {
                    const terms = n.glossaryTermIds.map(termName).filter((t): t is string => !!t);
                    return (
                        <div key={n.id} className="rounded-md bg-sunk p-3 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[14px]">{n.title}</span>
                                <EvidenceChip label={n.evidence} />
                            </div>
                            <p className="text-[14px]">{n.text}</p>
                            {n.sources.length > 0 && <Sources sources={n.sources} />}
                            {terms.length > 0 && <p className="text-muted text-[13px]">Glossary: {terms.join(', ')}</p>}
                        </div>
                    );
                })}
            </div>
            <div className="mt-3 space-y-1">
                <p className="font-bold text-[14px]">What this simulation is and is not</p>
                <ul className="list-disc pl-5 text-[13px] space-y-0.5">
                    {SIMULATION_LIMITS.map((d) => (
                        <li key={d}>{d}</li>
                    ))}
                </ul>
            </div>
            <div className="mt-3 space-y-1">
                <p className="font-bold text-[14px]">Related modules</p>
                <ul className="grid gap-1 md:grid-cols-2 text-[13px]">
                    {getModuleLinks().map((m) => (
                        <li key={m.id} className="flex flex-wrap items-center gap-2">
                            {m.href ? (
                                <Link href={m.href} className="btn btn-sm">
                                    <Glyph e={m.icon} size={16} /> {m.name}
                                </Link>
                            ) : (
                                <span className="chip bg-sunk text-muted">{m.name}: not built yet</span>
                            )}
                            <span className="text-muted">{m.detail}</span>
                        </li>
                    ))}
                </ul>
                <p className="text-muted text-[13px]">{TUTOR_LIMITS}</p>
            </div>
        </details>
    );
}

/* ---------------- The lab ---------------- */

/** Networks & Protocols Lab (Timeline Task 15): protocol explorer, network simulation, faults and OT security. */
export function NetworksProtocolsLab() {
    const [lab, send] = useReducer(labReducer, undefined, createLab);
    const [sectionChoice, setSection] = useState<Section | null>(null);
    const [deviceId, setDeviceId] = useState<string | null>('plc');
    const [connectionId, setConnectionId] = useState<string | null>('c-plc-robot');
    const [category, setCategory] = useState<EventCategory | 'all'>('all');
    const [faultChoice, setFaultChoice] = useState(FAULTS[0].id);
    const [diagnosis, setDiagnosis] = useState('');
    const [scenarioAnswer, setScenarioAnswer] = useState('');
    const { mode, setTopic } = useModuleShell();
    const act = useNet(send);
    const net = lab.net;
    // The mode chooses the opening section; the learner's own choice then takes over.
    const section: Section = sectionChoice ?? (mode === 'fault-finding' ? 'faults' : mode === 'learn' ? 'protocols' : 'topology');

    // Simulated time.
    useEffect(() => {
        const timer = setInterval(() => send({ type: 'net', action: { type: 'tick', seconds: 0.1 } }), 100);
        return () => clearInterval(timer);
    }, []);

    const tutorTopic = section === 'security' ? 'IEC 62443' : section === 'protocols' ? 'Industrial Ethernet' : 'PROFINET';
    useEffect(() => {
        setTopic(tutorTopic);
        return () => setTopic(null);
    }, [tutorTopic, setTopic]);

    const hidden = isHidden(lab);
    const activity = lab.activity ? getActivity(lab.activity.activityId)! : null;
    const exerciseOpen = lab.activity !== null && lab.activity.status !== 'passed';
    const connections = activeConnections(net);
    const metrics = getMetrics(net);
    const diagnostics = getDiagnostics(net);
    const fault = net.fault ? getNetworkFault(net.fault.faultId)! : null;
    const scenario = net.scenario ? getSecurityScenario(net.scenario.scenarioId)! : null;
    const scenarioStatus = getScenarioStatus(net);
    const events = useMemo(() => [...net.events].reverse().filter((e) => category === 'all' || e.category === category), [net.events, category]);
    const env = ENVIRONMENTS.find((e) => e.id === net.envId)!;
    const status = diagnostics.some((d) => d.severity === 'error') ? 'Communication fault' : diagnostics.length ? 'Attention needed' : metrics.messages === 0 ? 'Starting' : 'All approved communication OK';
    const startActivity = (id: string) => {
        send({ type: 'start-activity', activityId: id });
        setSection(getActivity(id)!.section);
    };

    return (
        <div className="space-y-4">
            <header className="card p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-extrabold text-[22px] flex-1 min-w-[200px]">Networks &amp; Protocols Lab</h1>
                    <PracticeSimulationChip />
                    <button type="button" className="btn btn-sm" onClick={() => act({ type: 'reset' })}>
                        Reset simulation
                    </button>
                </div>
                <div className="flex flex-wrap items-center gap-2" role="status" aria-label="Lab state">
                    <span className="chip bg-sunk text-muted">Environment: {env.name}</span>
                    <span className="chip bg-sunk text-muted">Activity: {activity ? `${activity.number}. ${activity.title}` : fault ? 'Fault practice' : scenario ? 'Security scenario' : 'Free exploration'}</span>
                    <span className={`chip ${status === 'Communication fault' ? 'bg-bad-soft text-bad' : status === 'Attention needed' ? 'bg-warn-soft text-warn' : 'bg-good-soft text-good'}`}>Network: {status}</span>
                    <span className="chip bg-sunk text-muted">{clock(net.clockMs)}</span>
                </div>
                <p className="rounded-md bg-warn-soft text-warn p-3 text-[13px] font-semibold">{NETWORK_NOTICE}</p>
                {lab.notice && (
                    <p className="rounded-md bg-warn-soft text-warn p-3 text-[14px]" role="status" aria-label="Notice">
                        {lab.notice}
                    </p>
                )}
            </header>

            <Notes topic={section} open={mode === 'learn'} />

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)_minmax(0,330px)] items-start">
                {/* Left */}
                <div className="space-y-4 min-w-0">
                    <Panel title="Sections" id="sections-title">
                        <ul className="space-y-1">
                            {SECTIONS.map((s) => (
                                <li key={s.id}>
                                    <button type="button" aria-pressed={section === s.id} onClick={() => setSection(s.id)} className={`w-full text-left rounded-md p-2 bg-sunk ${section === s.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                        <span className="font-bold text-[14px] block">{s.label}</span>
                                        <span className="text-muted text-[13px] block">{s.summary}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <div>
                            <label htmlFor="environment" className="block text-[13px] font-bold">
                                Network environment
                            </label>
                            <select id="environment" className="w-full rounded-md border border-line bg-surface p-2 text-[13px]" value={net.envId} onChange={(e) => act({ type: 'set-environment', envId: e.target.value })}>
                                {ENVIRONMENTS.map((e) => (
                                    <option key={e.id} value={e.id}>
                                        {e.name}
                                    </option>
                                ))}
                            </select>
                            <p className="text-muted text-[13px]">{env.summary}</p>
                        </div>
                    </Panel>
                    <Panel title="Learning activities" id="activities-title">
                        <ol className="space-y-1">
                            {ACTIVITIES.map((a) => (
                                <li key={a.id} className="rounded-md bg-sunk p-2 space-y-1">
                                    <p className="font-bold text-[14px]">
                                        {a.number}. {a.title}
                                    </p>
                                    <p className="text-muted text-[13px]">{a.objective}</p>
                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => startActivity(a.id)}>
                                        Start exercise {a.number}
                                    </button>
                                </li>
                            ))}
                        </ol>
                        <p className="text-muted text-[13px]">Exercise results are kept only while this page is open. They are not a grade or an authorisation.</p>
                    </Panel>
                    {section !== 'protocols' && (
                        <Panel title="Network devices" id="devices-title">
                            <ul className="space-y-1">
                                {visibleDevices(net).map((d) => (
                                    <li key={d.id}>
                                        <button type="button" aria-pressed={deviceId === d.id} onClick={() => setDeviceId(d.id)} className={`w-full text-left rounded-md p-2 bg-sunk flex flex-wrap items-center gap-2 text-[13px] ${deviceId === d.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}>
                                            <span className="font-semibold flex-1 min-w-[100px]">{d.name}</span>
                                            <span className="text-muted tabular-nums">{net.ips[d.id] ?? KIND_TEXT[d.kind]}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </Panel>
                    )}
                </div>

                {/* Centre */}
                <div className="space-y-4 min-w-0 md:col-span-2 xl:col-span-1 md:order-last xl:order-none">
                    {lab.activity && <ActivityCard key={`${lab.activity.activityId}-${net.fault?.injectedAtMs ?? net.scenario?.startedAtMs ?? 0}`} lab={lab} send={send} />}
                    {section === 'protocols' ? (
                        <ProtocolExplorer />
                    ) : (
                        <>
                            <Panel title="Network topology" id="topology-title" aside={<span className="chip bg-sunk text-muted">{metrics.connectionsOk} of {metrics.connectionsTotal} connections OK</span>}>
                                <NetworkDiagram state={net} selectedDevice={deviceId} selectedConnection={connectionId} onSelectDevice={setDeviceId} showZones={net.envId === 'ot'} />
                                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted" aria-label="Legend">
                                    <li>Solid line: link up</li>
                                    <li>Red dashed line: link down</li>
                                    <li>Dotted line: device link</li>
                                    <li>Blue line: route of the selected connection</li>
                                    <li>Dot on a device: green OK, amber degraded, red failed, grey off</li>
                                </ul>
                                <p className="text-muted text-[13px]">Select a device to see its properties and to plug or unplug its cables. Addresses are Practice simulation values.</p>
                            </Panel>
                            <Panel title="Connections" id="connections-title" aside={<PracticeSimulationChip />}>
                                <TableBox label="Connections table">
                                    <table className="w-full text-[13px] min-w-[620px]">
                                        <caption className="sr-only">Communication relationships and their state</caption>
                                        <thead>
                                            <tr className="text-left text-muted">
                                                <th scope="col">Connection</th>
                                                <th scope="col">Protocol</th>
                                                <th scope="col">State</th>
                                                <th scope="col">Messages</th>
                                                <th scope="col">Errors</th>
                                                <th scope="col">Latency</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {connections.map((c) => {
                                                const st = net.stats[c.id];
                                                return (
                                                    <tr key={c.id} className={`cursor-pointer ${connectionId === c.id ? 'bg-accent-soft' : ''}`} onClick={() => setConnectionId(c.id)}>
                                                        <td className="py-1">
                                                            <button type="button" className="text-left font-semibold" aria-pressed={connectionId === c.id} onClick={() => setConnectionId(c.id)}>
                                                                {deviceName(c.source)} &rarr; {deviceName(c.destination)}
                                                            </button>
                                                            {!c.approved && <span className="chip bg-stamp-soft text-stamp ml-1">Not approved</span>}
                                                        </td>
                                                        <td>{c.protocolId ? protocolName(c.protocolId) : 'Other'}</td>
                                                        <td>
                                                            <span className={`chip ${STATE_TONE[st.state]}`}>{CONNECTION_STATE_TEXT[st.state]}</span>
                                                        </td>
                                                        <td className="tabular-nums">{st.sent}</td>
                                                        <td className="tabular-nums">{st.errors}</td>
                                                        <td className="tabular-nums">{st.lastLatencyMs === null ? 'none' : `${st.lastLatencyMs} ms`}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </TableBox>
                            </Panel>
                            {net.envId !== 'plc-rio' && (
                                <Panel title="What the network carries" id="cell-title">
                                    <p className="text-muted text-[13px]">The PLC and the robot are the cell of the Machine Operation and Safety labs, with its own state on this page. The HMI and the robot controller know only what reaches them over the network.</p>
                                    <Row label="Cell status at the PLC">{net.cell.machine.programState === 'running' ? 'Running' : 'Not running'}</Row>
                                    {visibleDevices(net).some((d) => d.id === 'hmi') && <Row label="Shown on the HMI">{net.hmiView ? `${net.hmiView.status}, ${net.hmiView.cycles} cycles (received ${clock(net.hmiView.atMs)})` : 'Nothing received yet'}</Row>}
                                    {visibleDevices(net).some((d) => d.id === 'robot') && <Row label="Robot enable seen by the robot">{net.robotEnableSeen ? 'ON' : 'OFF'}</Row>}
                                    {visibleDevices(net).some((d) => d.id === 'server') && <Row label="Data sets at the monitoring server">{String(net.serverSamples)}</Row>}
                                    {visibleDevices(net).some((d) => d.id === 'hmi') && (
                                        <div className="flex flex-wrap gap-1" role="group" aria-label="HMI commands">
                                            <button type="button" className="btn btn-sm" onClick={() => act({ type: 'hmi-command', command: 'start' })}>
                                                HMI: Start cycle
                                            </button>
                                            <button type="button" className="btn btn-sm" onClick={() => act({ type: 'hmi-command', command: 'stop' })}>
                                                HMI: Stop cycle
                                            </button>
                                            <button type="button" className="btn btn-sm" onClick={() => act({ type: 'hmi-command', command: 'return-home' })}>
                                                HMI: Robot to home
                                            </button>
                                        </div>
                                    )}
                                </Panel>
                            )}
                        </>
                    )}

                    {section === 'faults' && (
                        <Panel title="Fault simulation" id="faults-title" aside={net.fault ? <span className={`chip ${net.fault.recoveredAtMs !== null ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{net.fault.recoveredAtMs !== null ? 'Recovered' : 'Fault present'}</span> : null}>
                            {!exerciseOpen && (
                                <div className="flex flex-wrap items-end gap-2">
                                    <label className="text-[13px] font-semibold flex-1 min-w-[180px]">
                                        Fault scenario
                                        <select className="block w-full rounded-md border border-line bg-surface p-2 text-[13px]" value={faultChoice} onChange={(e) => setFaultChoice(e.target.value)}>
                                            {FAULTS.map((f) => (
                                                <option key={f.id} value={f.id}>
                                                    {f.title}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => { act({ type: 'start-fault', faultId: faultChoice }); setDiagnosis(''); }}>
                                        Introduce fault
                                    </button>
                                    {net.fault && (
                                        <button type="button" className="btn btn-sm" onClick={() => act({ type: 'end-fault' })}>
                                            End fault practice
                                        </button>
                                    )}
                                </div>
                            )}
                            {!net.fault || !fault ? (
                                <p className="text-muted text-[14px]">No fault is present. Introduce one, then find it from the symptoms before you look at its cause.</p>
                            ) : (
                                <>
                                    <Row label="Fault ID">{net.fault.label}</Row>
                                    <Row label="Occurred">{clock(net.fault.injectedAtMs)}</Row>
                                    <Row label="Symptoms">{fault.symptoms}</Row>
                                    <Row label="Recovery">{net.fault.recoveredAtMs !== null ? `Confirmed at ${clock(net.fault.recoveredAtMs)}` : 'Not recovered'}</Row>
                                    {hidden ? (
                                        <p className="text-muted text-[13px]">Category, affected device and cause are not shown during the exercise. Use the diagnostics, the port counters, the message history and test requests.</p>
                                    ) : (
                                        <>
                                            <label className="block text-[13px] font-semibold">
                                                Your diagnosis
                                                <select className="block w-full rounded-md border border-line bg-surface p-2 text-[13px] font-normal" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)}>
                                                    <option value="">Choose the likely cause</option>
                                                    {FAULTS.map((f) => (
                                                        <option key={f.id} value={f.id}>
                                                            {f.cause}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                            <button type="button" className="btn btn-sm" disabled={!diagnosis} onClick={() => act({ type: 'submit-diagnosis', causeId: diagnosis })}>
                                                Record diagnosis
                                            </button>
                                            {net.fault.diagnosis === null ? (
                                                <p className="text-muted text-[13px]">The cause is shown after you record a diagnosis.</p>
                                            ) : (
                                                <div className={`rounded-md p-3 text-[14px] space-y-1 ${net.fault.diagnosis === fault.id ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`} role="status" aria-label="Diagnosis result">
                                                    <p className="font-bold">{net.fault.diagnosis === fault.id ? 'Your diagnosis is correct.' : 'Your diagnosis is not correct.'}</p>
                                                    <p>
                                                        Category: {fault.category}. Affected device: {deviceName(fault.affectedDevice)}. Affected connection: {getConnection(fault.affectedConnection)!.name}.
                                                    </p>
                                                    <p>
                                                        Cause: {fault.cause} {fault.explanation}
                                                    </p>
                                                    <p>Corrective action: {fault.correctiveAction}</p>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </>
                            )}
                        </Panel>
                    )}

                    {section === 'security' && (
                        <>
                            <Panel title="OT security concepts" id="concepts-title">
                                <p className="text-[13px] rounded-md bg-sunk p-2">{SECURITY_SCOPE_NOTE}</p>
                                <div className="grid gap-2 md:grid-cols-2">
                                    {SECURITY_TOPICS.map((t) => (
                                        <div key={t.id} className="rounded-md bg-sunk p-3 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-bold text-[14px]">{t.title}</span>
                                                <EvidenceChip label={t.evidence} />
                                            </div>
                                            <p className="text-[14px]">{t.text}</p>
                                            {t.control && <p className="text-muted text-[13px]">In this lab: {t.control}</p>}
                                        </div>
                                    ))}
                                </div>
                                <ul className="text-[13px] space-y-0.5">
                                    {ZONES.map((z) => (
                                        <li key={z.id}>
                                            <span className="font-semibold">{z.name}: </span>
                                            {z.purpose}
                                        </li>
                                    ))}
                                </ul>
                            </Panel>
                            <Panel title="Security scenarios" id="scenarios-title" aside={scenarioStatus ? <span className={`chip ${scenarioStatus.resolved ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{scenarioStatus.resolved ? 'Resolved' : 'Open'}</span> : null}>
                                {!exerciseOpen && (
                                    <ul className="grid gap-1 sm:grid-cols-2">
                                        {SECURITY_SCENARIOS.map((s, i) => (
                                            <li key={s.id}>
                                                <button type="button" className={`w-full text-left rounded-md p-2 bg-sunk text-[13px] ${scenario?.id === s.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`} onClick={() => { act({ type: 'start-scenario', scenarioId: s.id }); setScenarioAnswer(''); }}>
                                                    <span className="font-bold block">
                                                        {i + 1}. {s.title}
                                                    </span>
                                                    <span className="text-muted">Start scenario</span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {scenario && scenarioStatus && (
                                    <>
                                        <p className="text-[14px]">
                                            <span className="font-bold">Briefing: </span>
                                            {scenario.briefing}
                                        </p>
                                        <ul className="text-[13px] space-y-0.5" aria-label="Scenario checks">
                                            {scenarioStatus.checks.map((c) => (
                                                <li key={c.label} className="flex gap-2">
                                                    <span className={`font-semibold shrink-0 ${c.met ? 'text-good' : 'text-bad'}`}>{c.met ? 'Met' : 'Not met'}</span>
                                                    <span>{c.label}</span>
                                                </li>
                                            ))}
                                        </ul>
                                        {!hidden && (
                                            <>
                                                <label className="block text-[13px] font-semibold">
                                                    {scenario.question.label}
                                                    <select className="block w-full rounded-md border border-line bg-surface p-2 text-[13px] font-normal" value={scenarioAnswer} onChange={(e) => setScenarioAnswer(e.target.value)}>
                                                        <option value="">Choose an answer</option>
                                                        {scenario.question.options.map((o) => (
                                                            <option key={o.id} value={o.id}>
                                                                {o.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </label>
                                                {scenarioAnswer && (
                                                    <p className={`rounded-md p-2 text-[13px] ${scenarioAnswer === scenario.question.correct ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`} role="status">
                                                        {scenarioAnswer === scenario.question.correct ? 'Correct.' : 'Not correct. Inspect the devices and the event log again.'}
                                                    </p>
                                                )}
                                                {scenarioStatus.resolved && scenarioAnswer === scenario.question.correct && (
                                                    <div className="rounded-md bg-good-soft text-good p-3 text-[14px]">
                                                        <p>{scenario.explanation}</p>
                                                        <p className="text-[13px]">Reference Library: {scenario.referenceIds.map(standardName).filter(Boolean).join('; ')}</p>
                                                    </div>
                                                )}
                                                <button type="button" className="btn btn-sm" onClick={() => act({ type: 'end-scenario' })}>
                                                    End scenario
                                                </button>
                                            </>
                                        )}
                                    </>
                                )}
                            </Panel>
                        </>
                    )}
                </div>

                {/* Right */}
                {section !== 'protocols' && (
                    <div className="space-y-4 min-w-0">
                        <Panel title={deviceId ? `Device: ${deviceName(deviceId)}` : 'Device'} id="device-title">
                            {deviceId ? <DeviceDetails key={deviceId} net={net} deviceId={deviceId} send={send} /> : <p className="text-muted text-[14px]">Select a device.</p>}
                        </Panel>
                        <Panel title="Connection" id="connection-title" aside={connectionId && net.stats[connectionId] ? <span className={`chip ${STATE_TONE[net.stats[connectionId].state]}`}>{CONNECTION_STATE_TEXT[net.stats[connectionId].state]}</span> : null}>
                            {connectionId ? <ConnectionDetails key={connectionId} net={net} connectionId={connectionId} send={send} /> : <p className="text-muted text-[14px]">Select a connection.</p>}
                        </Panel>
                        {section === 'security' && (
                            <Panel title="Defensive controls" id="controls-title">
                                <ul className="space-y-1">
                                    {SECURITY_CONTROLS.map((c) => (
                                        <li key={c.id} className="rounded-md bg-sunk p-2 text-[13px] space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-bold flex-1 min-w-[120px]">{c.label}</span>
                                                <button type="button" className={`btn btn-sm ${net.security[c.id] ? 'btn-primary' : ''}`} aria-pressed={net.security[c.id]} aria-label={`${c.label}: ${net.security[c.id] ? 'on' : 'off'}. Change.`} onClick={() => act({ type: 'set-control', control: c.id, on: !net.security[c.id] })}>
                                                    {net.security[c.id] ? 'On' : 'Off'}
                                                </button>
                                            </div>
                                            <p className="text-muted">{c.effect}</p>
                                        </li>
                                    ))}
                                </ul>
                                <p className="text-muted text-[13px]">To isolate a device, select it and use &quot;Isolate device&quot;. To close a port, unplug its cable.</p>
                            </Panel>
                        )}
                        <Panel title="Network diagnostics" id="diagnostics-title" aside={<span className="chip bg-sunk text-muted">{diagnostics.length}</span>}>
                            {diagnostics.length === 0 ? (
                                <p className="text-muted text-[14px]">No diagnostic message.</p>
                            ) : (
                                <ul className="space-y-1 text-[13px]" aria-label="Diagnostic messages">
                                    {diagnostics.map((d, i) => (
                                        <li key={i} className={`rounded-md p-2 ${d.severity === 'error' ? 'bg-bad-soft text-bad' : d.severity === 'security' ? 'bg-stamp-soft text-stamp' : 'bg-warn-soft text-warn'}`}>
                                            <span className="font-bold">{d.subject}: </span>
                                            {d.text}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>
                )}
            </div>

            <Panel title="Monitoring and event log" id="events-title" aside={<PracticeSimulationChip />}>
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2" role="group" aria-label="Network metrics">
                    {[
                        ['Devices on', `${metrics.devicesOnline} of ${metrics.devicesTotal}`],
                        ['Connections OK', `${metrics.connectionsOk} of ${metrics.connectionsTotal}`],
                        ['Messages', String(metrics.messages)],
                        ['Errors', String(metrics.errors)],
                        ['Timeouts', String(metrics.timeouts)],
                        ['Frame loss', metrics.lossPercent === null ? 'No data' : `${metrics.lossPercent} %`],
                        ['Highest latency', metrics.maxLatencyMs === null ? 'No data' : `${metrics.maxLatencyMs} ms`],
                    ].map(([label, value]) => (
                        <div key={label} className="rounded-md bg-sunk p-2">
                            <p className="text-muted text-[12px]">{label}</p>
                            <p className="font-extrabold text-[15px] tabular-nums">{value}</p>
                        </div>
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <label className="text-[13px] font-semibold flex items-center gap-1">
                        Category
                        <select className="rounded-md border border-line bg-surface p-1 text-[13px]" value={category} onChange={(e) => setCategory(e.target.value as EventCategory | 'all')}>
                            <option value="all">All</option>
                            {(Object.keys(CATEGORY_LABEL) as EventCategory[]).map((c) => (
                                <option key={c} value={c}>
                                    {CATEGORY_LABEL[c]}
                                </option>
                            ))}
                        </select>
                    </label>
                    <span className="text-muted text-[13px]">Newest first. Times are simulated. The log records state changes, not every message.</span>
                </div>
                {events.length === 0 ? (
                    <p className="text-muted text-[14px]">No event yet.</p>
                ) : (
                    <ol className="space-y-0.5 text-[13px] max-h-[320px] overflow-y-auto" aria-label="Network events">
                        {events.map((e) => (
                            <li key={e.id} className="flex flex-wrap gap-x-2">
                                <span className="font-mono text-muted">{e.id}</span>
                                <span className="font-mono text-muted">{clock(e.atMs)}</span>
                                <span className={`font-semibold ${CATEGORY_TONE[e.category]}`}>{CATEGORY_LABEL[e.category]}</span>
                                <span className="font-semibold">{e.subject}:</span>
                                <span className="min-w-0">{e.message}</span>
                            </li>
                        ))}
                    </ol>
                )}
                <p className="text-muted text-[13px]">Counters and latencies are Practice simulation values, not measurements of a real network.</p>
            </Panel>
        </div>
    );
}
