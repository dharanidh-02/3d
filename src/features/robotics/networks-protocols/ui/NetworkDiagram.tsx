'use client';

import { activeConnections, connectionRoute, linkUp, visibleDevices, visibleLinks, type ConnectionState, type NetworkState } from '../engine/network';
import { ZONES, getDevice, type DeviceKind, type ZoneId } from '../engine/topology';

/**
 * The network drawn from the simulation state. A link is solid when it carries traffic and
 * dashed when it does not; a device is dimmed when it is switched off. Nothing here decides
 * a state: it is all read from the engine.
 */

const KIND_LABEL: Record<DeviceKind, string> = { plc: 'PLC', 'robot-controller': 'ROB', hmi: 'HMI', switch: 'SW', workstation: 'ENG', 'remote-io': 'I/O', sensor: 'S', actuator: 'A', gateway: 'GW', server: 'SRV', 'office-pc': 'PC', 'remote-user': 'REM', 'unknown-device': '?' };

const ZONE_BOX: Record<ZoneId, { x: number; y: number; w: number; h: number }> = { external: { x: 1, y: 1, w: 18, h: 14 }, enterprise: { x: 21, y: 1, w: 78, h: 14 }, supervisory: { x: 1, y: 17, w: 98, h: 19 }, cell: { x: 1, y: 38, w: 98, h: 33 } };

const WORST: ConnectionState[] = ['failed', 'degraded', 'blocked', 'ok', 'idle'];

export function NetworkDiagram({ state, selectedDevice, selectedConnection, onSelectDevice, showZones }: { state: NetworkState; selectedDevice: string | null; selectedConnection: string | null; onSelectDevice: (id: string) => void; showZones: boolean }) {
    const devices = visibleDevices(state);
    const links = visibleLinks(state);
    const route = selectedConnection ? connectionRoute(state, selectedConnection) : [];
    const conns = activeConnections(state);
    const zonesShown = ZONES.filter((z) => devices.some((d) => d.zone === z.id));
    const minY = showZones ? 0 : Math.min(...devices.map((d) => d.y)) - 8;
    const height = 72 - minY;
    const summary = `${devices.length} devices, ${links.filter((l) => linkUp(state, l.id)).length} of ${links.length} links up, ${conns.filter((c) => c.approved && state.stats[c.id].state === 'ok').length} of ${conns.filter((c) => c.approved).length} approved connections OK`;
    return (
        <svg viewBox={`0 ${minY} 100 ${height}`} className="w-full rounded-md bg-sunk" style={{ aspectRatio: `100 / ${height}`, maxHeight: 620 }} role="group" aria-label={`Network topology: ${summary}.`}>
            {showZones &&
                zonesShown.map((z) => {
                    const b = ZONE_BOX[z.id];
                    return (
                        <g key={z.id}>
                            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={1.5} fill="var(--surface)" fillOpacity={0.5} stroke="var(--line)" strokeWidth={0.3} strokeDasharray="1.2 0.8" />
                            <text x={b.x + 1.2} y={b.y + 3} fontSize={2.2} fill="var(--muted)" fontWeight={700}>
                                {z.name}
                            </text>
                        </g>
                    );
                })}
            {links.map((l) => {
                const a = getDevice(l.a)!;
                const b = getDevice(l.b)!;
                const up = linkUp(state, l.id);
                const onRoute = route.includes(l.id);
                const errors = state.links[l.id].errors > 0 || state.links[l.id].delayMs > 0;
                return <line key={l.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={!up ? 'var(--bad)' : onRoute ? 'var(--accent)' : errors && state.links[l.id].errors > 0 ? 'var(--warn)' : 'var(--muted)'} strokeWidth={onRoute ? 1 : 0.55} strokeDasharray={up ? (l.medium === 'Device link' ? '0.4 0.6' : undefined) : '1.4 1'} strokeLinecap="round" />;
            })}
            {devices.map((d) => {
                const powered = state.power[d.id];
                const mine = conns.filter((c) => c.source === d.id || c.destination === d.id).map((c) => state.stats[c.id].state);
                const worst = WORST.find((w) => mine.includes(w)) ?? 'idle';
                const flagged = state.quarantined.includes(d.id) || state.compromised.includes(d.id) || !d.inventory;
                const colour = !powered ? 'var(--muted)' : worst === 'failed' ? 'var(--bad)' : worst === 'degraded' ? 'var(--warn)' : 'var(--good)';
                const selected = selectedDevice === d.id;
                const label = `${d.name}. ${powered ? 'On' : 'Off'}. Connections: ${mine.length ? worst : 'none'}.${flagged ? ' Flagged.' : ''}`;
                return (
                    <g key={d.id} role="button" tabIndex={0} aria-label={label} aria-pressed={selected} onClick={() => onSelectDevice(d.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelectDevice(d.id))} style={{ cursor: 'pointer' }}>
                        <rect x={d.x - 5} y={d.y - 3} width={10} height={6} rx={d.forwards ? 3 : 1} fill="var(--surface)" stroke={selected ? 'var(--accent)' : flagged ? 'var(--stamp)' : 'var(--fg)'} strokeWidth={selected ? 0.8 : 0.35} opacity={powered ? 1 : 0.5} />
                        <circle cx={d.x + 3.6} cy={d.y - 1.6} r={0.8} fill={colour} />
                        <text x={d.x - 0.6} y={d.y + 1} fontSize={2.6} textAnchor="middle" fill="var(--fg)" fontWeight={700} opacity={powered ? 1 : 0.5}>
                            {KIND_LABEL[d.kind]}
                        </text>
                        <text x={d.x} y={d.y + 5.6} fontSize={1.9} textAnchor="middle" fill="var(--muted)">
                            {d.name}
                        </text>
                    </g>
                );
            })}
        </svg>
    );
}
