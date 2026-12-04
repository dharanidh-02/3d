'use client';

import dynamic from 'next/dynamic';
import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from '@/features/sector-shell/nav';
import type { Overlay, Vec3 } from '../../product-teardowns/module/scene';
import { SIM_TICK_MS } from '../../product-teardowns/module/simulation';
import type { CameraState } from '../../product-teardowns/module/types';
import { ControlPanel, Readouts } from '../../product-teardowns/module/SimulationWorkspace';
import { EvidenceChip, PracticeSimulationChip } from '../../ui/evidence';
import { AREA_RECTS, OVERVIEW, ZONE_RECTS, frameForRect, type ViewFrame } from '../factory3d/layout';
import { FACTORY_SCENE } from '../factory3d/scene';
import type { FactoryNode } from '../factory3d/nodes';
import { NODE_BY_ID, ROOT_ID, ancestorsOf, childrenOf, hiddenForIsolate, highlightIds, isDrawn, nodeCentre, nodeOfPart, PARTS_BY_NODE, searchNodes } from '../factory3d/hierarchy';
import { FACTORY_PRACTICE, SUB_SIMS, actFactory, activeAlarms, facReadouts, factoryChannels, factoryOverlays, getSub, initialFactory, stepFactory, type FactoryState } from '../factory3d/simulation';
import { buildScreen, type ScreenView } from '../factory3d/screens';
import {
    INTERACTION_CODES,
    INTERACTION_NAMES,
    activeFaultOf,
    availability,
    controlsFor,
    disconnectionsFor,
    faultsFor,
    injectFault,
    linksFor,
    locationOf,
    machineOf,
    replaceableFaults,
    simulateFor,
    testsFor,
    type InteractionCode,
    type NodeFault,
    type TestResult,
} from '../factory3d/interactions';
import { moduleLink, partLink, productLink, termLink } from '../queries/factory';

const Model3D = dynamic(() => import('../../product-teardowns/module/Model3D'), {
    ssr: false,
    loading: () => (
        <div className="h-[360px] sm:h-[460px] lg:h-[540px] bg-sunk rounded-sm grid place-items-center text-muted text-[14px]" role="status">
            Loading the 3D factory
        </div>
    ),
});

/* ---------------- Error boundary for the WebGL view ---------------- */

class ViewBoundary extends Component<{ children: ReactNode }, { failed: string | null }> {
    state = { failed: null as string | null };
    static getDerivedStateFromError(e: unknown) {
        return { failed: e instanceof Error ? e.message : 'Unknown error' };
    }
    render() {
        if (this.state.failed)
            return (
                <div className="card bg-sunk p-4 text-[14px]" role="alert">
                    <p className="font-semibold">The 3D view could not start in this browser.</p>
                    <p className="text-muted mt-1">
                        WebGL may be turned off or unavailable. The hierarchy, the simulation, the screens and the tests below still work, and the plan view shows the same zones in 2D.
                    </p>
                    <button type="button" className="btn btn-sm mt-2" onClick={() => this.setState({ failed: null })}>
                        Try again
                    </button>
                </div>
            );
        return this.props.children;
    }
}

/* ---------------- Constants ---------------- */

const ZONE_TABS = [
    { id: ROOT_ID, label: 'Overview' },
    { id: 'zone-production-line', label: 'Production line' },
    { id: 'zone-logistics-area', label: 'Logistics' },
    { id: 'zone-engineering-bay', label: 'Engineering bay' },
    { id: 'zone-control-room', label: 'Control room' },
];

const DEFAULT_CAMERA: CameraState = { azimuthDeg: 35, elevationDeg: 38, distance: 3, target: [0, 0, 0] };

const LABS: Record<string, string[]> = {
    arm: ['machine-operation-lab', 'system-simulation-lab', 'safety-procedures-lab'],
    plc: ['control-logic-lab', 'networks-protocols-lab'],
    cobot: ['safety-procedures-lab', 'machine-operation-lab'],
    tc: ['test-measurement-lab', 'safety-procedures-lab'],
    amr: ['site-mission-planner', 'system-simulation-lab'],
    scanner: ['safety-procedures-lab'],
    servo: ['build-repair-bench', 'test-measurement-lab'],
    screen: ['monitoring-data-lab', 'networks-protocols-lab'],
    cabinet: ['build-repair-bench', 'control-logic-lab'],
};

type Filter = 'all' | 'simulated' | 'drawn' | 'screens';
type Tab = 'inspect' | 'configure' | 'test' | 'troubleshoot';

const TONE: Record<string, string> = { good: 'text-good', warn: 'text-warn', bad: 'text-bad', muted: 'text-muted' };

function frameFor(node: FactoryNode, channels: Record<string, number>): ViewFrame {
    if (node.kind === 'factory') return OVERVIEW;
    if (node.kind === 'zone' && ZONE_RECTS[node.id]) return frameForRect(ZONE_RECTS[node.id]);
    if (node.kind === 'area' && AREA_RECTS[node.id]) return frameForRect(AREA_RECTS[node.id]);
    let centre: Vec3 | null = nodeCentre(node.id, channels);
    // An item that is not drawn is framed at its nearest drawn ancestor.
    if (!centre) for (const a of [...ancestorsOf(node.id)].reverse()) if ((centre = nodeCentre(a.id, channels))) break;
    return { target: centre ?? OVERVIEW.target, distance: node.frame ?? 3 };
}

function matchesFilter(n: FactoryNode, f: Filter): boolean {
    if (f === 'all') return true;
    if (f === 'screens') return !!n.screenId;
    if (f === 'simulated') return !!n.sim;
    return isDrawn(n.id);
}

/* ---------------- Hierarchy tree ---------------- */

function TreeRow({ node, depth, selectedId, expanded, toggle, select, filter }: { node: FactoryNode; depth: number; selectedId: string; expanded: Set<string>; toggle: (id: string) => void; select: (id: string) => void; filter: Filter }) {
    const kids = childrenOf(node.id);
    const open = expanded.has(node.id);
    const on = node.id === selectedId;
    const visible = matchesFilter(node, filter) || kids.length > 0;
    if (!visible) return null;
    return (
        <li>
            <div className="flex items-center gap-1" style={{ paddingLeft: depth * 12 }}>
                {kids.length ? (
                    <button type="button" className="w-6 h-6 shrink-0 text-muted text-[12px] rounded-sm hover:bg-sunk" aria-label={`${open ? 'Collapse' : 'Expand'} ${node.name}`} aria-expanded={open} onClick={() => toggle(node.id)}>
                        {open ? '-' : '+'}
                    </button>
                ) : (
                    <span className="w-6 shrink-0" aria-hidden />
                )}
                <button
                    type="button"
                    aria-current={on ? 'true' : undefined}
                    className={`text-left text-[13px] leading-tight py-1 px-1 rounded-sm min-w-0 ${on ? 'bg-accent-soft text-accent font-bold' : 'hover:bg-sunk'} ${matchesFilter(node, filter) ? '' : 'text-muted'}`}
                    onClick={() => select(node.id)}
                >
                    {node.name}
                    {node.geometry === 'none' && <span className="text-muted text-[11px]"> (not drawn)</span>}
                </button>
            </div>
            {open && kids.length > 0 && (
                <ul>
                    {kids.map((k) => (
                        <TreeRow key={k.id} node={k} depth={depth + 1} selectedId={selectedId} expanded={expanded} toggle={toggle} select={select} filter={filter} />
                    ))}
                </ul>
            )}
        </li>
    );
}

/* ---------------- Screen panel ---------------- */

function ScreenPanel({ view, select }: { view: ScreenView; select: (id: string) => void }) {
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-bold text-[16px]">{view.title}</h4>
                <span className="chip bg-sunk text-muted">{view.kind}</span>
                {view.practice && <PracticeSimulationChip />}
            </div>
            <p className="text-[14px]">{view.intro}</p>
            {view.sections.map((s) => (
                <div key={s.heading} className="card bg-sunk p-3 min-w-0">
                    <h5 className="font-bold text-[13px] uppercase tracking-[0.04em] text-muted">{s.heading}</h5>
                    {s.rows.length ? (
                        <table className="w-full text-[13px] mt-1">
                            <tbody>
                                {s.rows.map((r, i) => (
                                    <tr key={`${r.label}-${i}`} className="border-t border-line first:border-t-0 align-top">
                                        <th scope="row" className="text-left font-semibold py-1 pr-3 w-1/2">
                                            {r.nodeId ? (
                                                <button type="button" className="text-accent underline text-left" onClick={() => select(r.nodeId!)}>
                                                    {r.label}
                                                </button>
                                            ) : (
                                                r.label
                                            )}
                                        </th>
                                        <td className={`py-1 break-words ${r.tone ? TONE[r.tone] : ''}`}>{r.value}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <p className="text-[13px] text-muted mt-1">Nothing to show.</p>
                    )}
                </div>
            ))}
            <p className="text-muted text-[12px]">{view.note}</p>
        </div>
    );
}

/* ---------------- Main component ---------------- */

export interface Factory3DProps {
    /** Zone selected in the Industry Map navigation; the 3D view follows it. */
    zoneId: string | null;
    /** Node to select when the page opens on it (from a scene-graph or object link). */
    focusNodeId: string | null;
    onZone: (zoneId: string | null) => void;
    onOpenSceneNode: (sceneNodeId: string) => void;
    onShowPlanObject: (zoneId: string, objectId: string) => void;
    /** Reports the selected item's name (for the AI Tutor topic); null at the factory overview. */
    onTopic?: (name: string | null) => void;
}

export function Factory3D({ zoneId, focusNodeId, onZone, onOpenSceneNode, onShowPlanObject, onTopic }: Factory3DProps) {
    const [sim, setSim] = useState<FactoryState>(initialFactory);
    const [playing, setPlaying] = useState(true);
    const initialId = (focusNodeId && NODE_BY_ID.has(focusNodeId) ? focusNodeId : null) ?? (zoneId && NODE_BY_ID.has(zoneId) ? zoneId : ROOT_ID);
    const [selectedId, setSelectedId] = useState<string>(initialId);
    const [frame, setFrame] = useState<ViewFrame>(() => frameFor(NODE_BY_ID.get(initialId)!, factoryChannels(initialFactory())));
    const [camera, setCamera] = useState<CameraState>(DEFAULT_CAMERA);
    const [resetCount, setResetCount] = useState(0);
    const [isolateId, setIsolateId] = useState<string | null>(null);
    const [explode, setExplode] = useState(0);
    const [showNames, setShowNames] = useState(true);
    const [showLinks, setShowLinks] = useState(false);
    const [clickedPart, setClickedPart] = useState<string | null>(null);
    const [tab, setTab] = useState<Tab>('inspect');
    const [message, setMessage] = useState<string | null>(null);
    const [results, setResults] = useState<TestResult[]>([]);
    const [hidden, setHidden] = useState<{ fault: NodeFault; revealed: boolean } | null>(null);
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [expanded, setExpanded] = useState<Set<string>>(() => new Set([ROOT_ID, ...ZONE_TABS.map((z) => z.id), ...ancestorsOf(initialId).map((a) => a.id)]));
    const [prevZone, setPrevZone] = useState(zoneId);
    const [prevFocus, setPrevFocus] = useState(focusNodeId);

    const node = NODE_BY_ID.get(selectedId) ?? NODE_BY_ID.get(ROOT_ID)!;
    const topicName = node.kind === 'factory' ? null : node.name;
    useEffect(() => {
        onTopic?.(topicName);
    }, [topicName, onTopic]);
    const channels = factoryChannels(sim);

    // Fixed-tick factory clock. The simulation always advances in 50 ms steps; when drawing is slow
    // (a weak GPU or software WebGL) several steps run per update so simulated time keeps up with
    // the wall clock, up to half a second at once. It pauses while the tab is hidden.
    useEffect(() => {
        if (!playing) return;
        let last = performance.now();
        const id = window.setInterval(() => {
            const now = performance.now();
            if (document.hidden || now - last > 2000) {
                last = now;
                return;
            }
            const n = Math.min(10, Math.floor((now - last) / SIM_TICK_MS));
            if (n < 1) return;
            last += n * SIM_TICK_MS;
            if (now - last > 500) last = now;
            setSim((s) => {
                let x = s;
                for (let i = 0; i < n; i++) x = stepFactory(x, SIM_TICK_MS);
                return x;
            });
        }, SIM_TICK_MS);
        return () => window.clearInterval(id);
    }, [playing]);

    const select = (id: string, opts: { keepView?: boolean; fromNav?: boolean } = {}) => {
        const n = NODE_BY_ID.get(id);
        if (!n) return;
        setSelectedId(id);
        setClickedPart(null);
        setResults([]);
        setTab('inspect');
        setMessage(null);
        setExpanded((e) => new Set([...e, ...ancestorsOf(id).map((a) => a.id)]));
        if (isolateId && !highlightIds(isolateId).includes(id)) {
            setIsolateId(null);
            setExplode(0);
        }
        if (!opts.keepView) {
            setFrame(frameFor(n, factoryChannels(sim)));
            setCamera(DEFAULT_CAMERA);
            setResetCount((c) => c + 1);
        }
        // The Industry Map navigation follows the zone the selection is in.
        if (!opts.fromNav && n.zoneId !== zoneId && (n.kind === 'zone' || n.kind === 'factory' || n.zoneId)) onZone(n.kind === 'factory' ? null : n.zoneId);
    };

    // Navigation from outside (zone cards, plan, links) moves the 3D view.
    if (zoneId !== prevZone) {
        setPrevZone(zoneId);
        const target = zoneId ?? ROOT_ID;
        if (NODE_BY_ID.get(selectedId)?.zoneId !== zoneId || NODE_BY_ID.get(selectedId)?.kind === 'factory') select(target, { fromNav: true });
    }
    if (focusNodeId !== prevFocus) {
        setPrevFocus(focusNodeId);
        if (focusNodeId && NODE_BY_ID.has(focusNodeId)) select(focusNodeId, { fromNav: true });
    }

    const lit = useMemo(() => (['factory', 'zone', 'area'].includes(node.kind) ? new Set<string>() : new Set(highlightIds(node.id))), [node]);
    const hiddenIds = useMemo(() => (isolateId ? hiddenForIsolate(highlightIds(isolateId)) : []), [isolateId]);
    const avail = availability(node, sim);
    const links = linksFor(node.id);
    const linkOverlay = useMemo<Overlay[]>(() => {
        if (!showLinks) return [];
        const ch = factoryChannels(sim);
        const segs = links
            .map((l) => [nodeCentre(l.from, ch), nodeCentre(l.to, ch)] as const)
            .filter((p): p is readonly [Vec3, Vec3] => !!p[0] && !!p[1])
            .map(([a, b]): [Vec3, Vec3] => [
                [a[0], a[1] + 0.05, a[2]],
                [b[0], b[1] + 0.05, b[2]],
            ]);
        return segs.length ? [{ kind: 'lines', id: 'factory-links', segments: segs, tone: 'accent' }] : [];
        // Connection lines are computed when shown or when the selection changes, not on every tick.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showLinks, node.id]);
    const overlays = [...factoryOverlays(sim), ...linkOverlay];
    const alarms = activeAlarms(sim);
    const sub = machineOf(node);
    const screen = node.screenId ? buildScreen(node.screenId, sim) : null;

    const act = (id: string, v?: boolean | number | string) => setSim((s) => actFactory(s, sub ?? 'fac', id, v));

    const run = (code: InteractionCode) => {
        const a = avail[code];
        if (!a.enabled) return;
        switch (code) {
            case 'V':
                setFrame(frameFor(node, channels));
                setCamera(DEFAULT_CAMERA);
                setResetCount((c) => c + 1);
                return setMessage(`Framed on ${node.name}.`);
            case 'R':
                setCamera((c) => ({ ...c, azimuthDeg: (c.azimuthDeg + 45) % 360 }));
                return setMessage('Turned the view 45 degrees. Drag in the view to turn it freely.');
            case 'Z':
                setCamera((c) => ({ ...c, distance: Math.max(0.4, c.distance / 1.5) }));
                return setMessage('Zoomed in. Use Zoom out or scroll to go back.');
            case 'I':
                if (isolateId === node.id) {
                    setIsolateId(null);
                    setExplode(0);
                    return setMessage('Showing the whole factory again.');
                }
                setIsolateId(node.id);
                setFrame(frameFor(node, channels));
                setResetCount((c) => c + 1);
                return setMessage(`Isolated ${node.name}: everything else is hidden.`);
            case 'E':
                if (explode > 0) {
                    setExplode(0);
                    return setMessage('Parts put back together.');
                }
                setIsolateId(node.id);
                setExplode(1);
                setFrame(frameFor(node, channels));
                setResetCount((c) => c + 1);
                return setMessage(`Exploded ${node.name}, shown on its own.`);
            case 'In':
                return setTab('inspect');
            case 'C':
                return setTab('configure');
            case 'Co': {
                const disc = disconnectionsFor(node.id).filter((d) => d.isDisconnected(sim));
                if (disc.length) setSim((s) => disc.reduce((x, d) => d.reconnect(x), s));
                setShowLinks(true);
                return setMessage(disc.length ? `Reconnected: ${disc.map((d) => d.label).join('; ')}. Connections shown as lines.` : `${links.length} connection${links.length === 1 ? '' : 's'} shown as lines in the 3D view.`);
            }
            case 'D': {
                const disc = disconnectionsFor(node.id).filter((d) => !d.isDisconnected(sim));
                setSim((s) => disc.reduce((x, d) => d.disconnect(x), s));
                return setMessage(`Disconnected: ${disc.map((d) => `${d.label}. ${d.effect}`).join(' ')} Use Connect to restore.`);
            }
            case 'Rp': {
                const rep = replaceableFaults(node, sim);
                setSim((s) => rep.reduce((x, f) => injectFault(x, f.target, null), s));
                if (hidden) setHidden(null);
                return setMessage(`Replaced or repaired: ${rep.map((f) => f.name).join('; ')}. ${rep.map((f) => f.remedy).join(' ')}`);
            }
            case 'T':
                return setTab('test');
            case 'S': {
                const s = simulateFor(node, sim);
                if (!s) return;
                setSim((x) => s.apply(x));
                setPlaying(true);
                return setMessage(`${s.label}. The factory clock is running.`);
            }
            case 'Tr':
                return setTab('troubleshoot');
        }
    };

    // Readouts and live part state for the selected item.
    const readouts = [...(sub ? SUB_SIMS[sub].readouts(getSub(sim, sub)) : []), ...facReadouts(sim, node.id)];
    const status = sub ? SUB_SIMS[sub].partStatus(getSub(sim, sub)) : {};
    const nowLines = (PARTS_BY_NODE.get(node.id) ?? [])
        .map((p) => status[p.slice(p.indexOf('/') + 1)])
        .filter((x): x is string => !!x)
        .slice(0, 4);
    const nodeLabs = [...new Set([...(sub ? LABS[sub] : []), ...(node.screenId ? LABS.screen : []), ...(node.id.startsWith('fac-cabinet') || node.id === 'fac-electrical-cabinet' ? LABS.cabinet : [])])].map(moduleLink).filter((m): m is NonNullable<typeof m> => !!m);
    const product = node.teardownProductId ? productLink(node.teardownProductId) : null;
    const parts = [...new Set(node.componentIds ?? [])].map(partLink).filter((x): x is NonNullable<typeof x> => !!x);
    const terms = [...new Set(node.glossaryIds ?? [])].map(termLink).filter((x): x is NonNullable<typeof x> => !!x);
    const controls = controlsFor(node, sim);
    const faults = faultsFor(node);
    const activeHere = faults.filter((f) => activeFaultOf(sim, f.target) === f.id);
    const tests = testsFor(node.id);
    const searchHits = searchNodes(query);
    const crumbs = [...ancestorsOf(node.id), node];

    return (
        <div className="space-y-3 min-w-0">
            <p className="card bg-sunk p-3 text-[13px]">
                {FACTORY_SCENE.provenance} <span className="whitespace-nowrap"><PracticeSimulationChip /></span>
            </p>

            {/* Zone navigation */}
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Factory zones">
                {ZONE_TABS.map((z) => (
                    <button key={z.id} type="button" aria-pressed={node.id === z.id || node.zoneId === z.id} className={`btn btn-sm ${node.id === z.id || (z.id !== ROOT_ID && node.zoneId === z.id) ? 'btn-primary' : ''}`} onClick={() => select(z.id)}>
                        {z.label}
                    </button>
                ))}
                {node.zoneId === 'zone-engineering-bay' &&
                    childrenOf('zone-engineering-bay')
                        .filter((a) => a.kind === 'area')
                        .map((a) => (
                            <button key={a.id} type="button" aria-pressed={node.id === a.id} className={`btn btn-sm ${node.id === a.id ? 'btn-primary' : ''}`} onClick={() => select(a.id)}>
                                {a.name}
                            </button>
                        ))}
            </div>

            {/* Breadcrumbs */}
            <nav aria-label="Location in the 3D factory">
                <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                    {crumbs.map((c, i) => (
                        <li key={c.id} className="flex items-center gap-2">
                            {i > 0 && <span className="text-muted" aria-hidden>/</span>}
                            {i < crumbs.length - 1 ? (
                                <button type="button" className="text-accent underline underline-offset-2" onClick={() => select(c.id)}>
                                    {c.name}
                                </button>
                            ) : (
                                <span className="font-semibold" aria-current="location">
                                    {c.name}
                                </span>
                            )}
                        </li>
                    ))}
                </ol>
            </nav>

            {/* Simulation bar */}
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Factory simulation">
                <button type="button" className="btn btn-sm btn-primary" onClick={() => { setSim((s) => actFactory(s, 'fac', 'start-all')); setPlaying(true); setMessage('Every machine was started with its normal operating sequence.'); }}>
                    Start the factory
                </button>
                <button type="button" aria-pressed={playing} className="btn btn-sm" onClick={() => setPlaying(!playing)}>
                    {playing ? 'Pause' : 'Play'}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => { setSim(initialFactory()); setHidden(null); setResults([]); setMessage('Factory reset: every machine is off and the counters are zero.'); }}>
                    Reset the factory
                </button>
                <span className="text-[13px] text-muted" aria-live="off">
                    Time {(sim.t / 1000).toFixed(1)} s · placed {sim.placed} · {alarms.length ? <span className="text-bad font-semibold">{alarms.length} alarm{alarms.length > 1 ? 's' : ''}</span> : 'no alarms'}
                </span>
            </div>

            <div className="grid gap-3 lg:grid-cols-[290px_minmax(0,1fr)] min-w-0">
                {/* Hierarchy */}
                <aside className="card p-3 min-w-0 order-2 lg:order-1" aria-label="Factory hierarchy">
                    <label className="block text-[12px] font-semibold text-muted" htmlFor="f3d-search">
                        Search the factory
                    </label>
                    <input id="f3d-search" type="search" className="card w-full px-3 py-2 text-[14px] mt-1 min-w-0" placeholder="For example: encoder, light curtain, MES" value={query} onChange={(e) => setQuery(e.target.value)} />
                    <div className="flex flex-wrap gap-1 mt-2" role="group" aria-label="Filter the hierarchy">
                        {(
                            [
                                ['all', 'All'],
                                ['drawn', 'In 3D'],
                                ['simulated', 'Simulated'],
                                ['screens', 'Screens'],
                            ] as [Filter, string][]
                        ).map(([f, l]) => (
                            <button key={f} type="button" aria-pressed={filter === f} className={`btn btn-sm ${filter === f ? 'btn-primary' : ''}`} onClick={() => setFilter(f)}>
                                {l}
                            </button>
                        ))}
                    </div>
                    {query.trim().length >= 2 ? (
                        <ul className="mt-2 space-y-1 max-h-[480px] overflow-y-auto" aria-label="Search results">
                            {searchHits.filter((n) => matchesFilter(n, filter)).map((n) => (
                                <li key={n.id}>
                                    <button type="button" className={`text-left text-[13px] w-full rounded-sm px-1 py-1 ${n.id === selectedId ? 'bg-accent-soft text-accent font-bold' : 'hover:bg-sunk'}`} onClick={() => select(n.id)}>
                                        {n.name}
                                        <span className="block text-muted text-[11px]">{locationOf(n.id)}</span>
                                    </button>
                                </li>
                            ))}
                            {!searchHits.length && <li className="text-[13px] text-muted">Nothing in the factory matches.</li>}
                        </ul>
                    ) : (
                        <ul className="mt-2 max-h-[480px] overflow-y-auto">
                            <TreeRow node={NODE_BY_ID.get(ROOT_ID)!} depth={0} selectedId={selectedId} expanded={expanded} toggle={(id) => setExpanded((e) => { const n = new Set(e); if (n.has(id)) n.delete(id); else n.add(id); return n; })} select={select} filter={filter} />
                        </ul>
                    )}
                </aside>

                <div className="space-y-3 min-w-0 order-1 lg:order-2">
                    {/* View bar */}
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="3D view">
                        <button type="button" className="btn btn-sm" onClick={() => select(ROOT_ID)}>
                            Return to overview
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => { setIsolateId(null); setExplode(0); setShowLinks(false); setFrame(frameFor(node, channels)); setCamera(DEFAULT_CAMERA); setResetCount((c) => c + 1); }}>
                            Reset view
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => setCamera((c) => ({ ...c, distance: Math.min(12, c.distance * 1.5) }))}>
                            Zoom out
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => setCamera((c) => ({ ...c, elevationDeg: c.elevationDeg > 70 ? 38 : 85 }))}>
                            {camera.elevationDeg > 70 ? 'Angled view' : 'Top view'}
                        </button>
                        <button type="button" aria-pressed={showNames} className={`btn btn-sm ${showNames ? 'btn-primary' : ''}`} onClick={() => setShowNames(!showNames)}>
                            Show names
                        </button>
                        {showLinks && (
                            <button type="button" className="btn btn-sm" onClick={() => setShowLinks(false)}>
                                Hide connections
                            </button>
                        )}
                        {isolateId && (
                            <button type="button" className="btn btn-sm" onClick={() => { setIsolateId(null); setExplode(0); }}>
                                Show the whole factory
                            </button>
                        )}
                    </div>

                    <ViewBoundary>
                        <Model3D
                            model={FACTORY_SCENE}
                            channels={channels}
                            overlays={overlays}
                            explodeFactor={explode}
                            hiddenNodeIds={hiddenIds}
                            highlightedNodeIds={lit}
                            selectedPartId={clickedPart && nodeOfPart(clickedPart) === selectedId ? clickedPart : null}
                            onSelectPart={(pid) => {
                                if (!pid) return;
                                const nid = nodeOfPart(pid);
                                if (!nid) return;
                                select(nid, { keepView: true });
                                setClickedPart(pid);
                            }}
                            showNames={showNames}
                            camera={camera}
                            cameraResetCount={resetCount}
                            focusCount={0}
                            viewTarget={frame.target}
                            viewDistance={frame.distance}
                            heightClass="h-[360px] sm:h-[460px] lg:h-[540px]"
                            shadows={false}
                            far={300}
                            frameloop="demand"
                            label={`3D digital factory, ${FACTORY_SCENE.parts.filter((p) => p.shape).length} parts. Selected: ${node.name}. Select an item in the view or in the hierarchy.`}
                        />
                    </ViewBoundary>
                    <p className="text-muted text-[12px]">Drag to turn, scroll or pinch to zoom, right-drag or two-finger drag to move. Select an item in the view or in the hierarchy; both stay in step.</p>

                    {/* Interaction toolbar */}
                    <div className="card p-3 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-[16px] leading-tight">{node.name}</h3>
                            <span className="chip bg-sunk text-muted">{node.category}</span>
                            <EvidenceChip label={node.evidence} />
                        </div>
                        <p className="text-muted text-[12px] mt-1">
                            {locationOf(node.id)}
                            {node.parentId && NODE_BY_ID.get(node.parentId) ? ` · in ${NODE_BY_ID.get(node.parentId)!.name}` : ''}
                        </p>
                        <ul className="flex flex-wrap gap-1 mt-2" aria-label="Interactions">
                            {INTERACTION_CODES.map((c) => (
                                <li key={c}>
                                    <button type="button" className="btn btn-sm" disabled={!avail[c].enabled} title={avail[c].note} aria-label={`${INTERACTION_NAMES[c]}: ${avail[c].note}`} onClick={() => run(c)}>
                                        <span className="font-mono font-bold mr-1">{c}</span>
                                        {INTERACTION_NAMES[c]}
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <details className="mt-2">
                            <summary className="cursor-pointer text-[12px] text-muted">What each interaction does here</summary>
                            <ul className="text-[12px] mt-1 space-y-1">
                                {INTERACTION_CODES.map((c) => (
                                    <li key={c}>
                                        <span className="font-semibold">
                                            {c} {INTERACTION_NAMES[c]}
                                        </span>
                                        {avail[c].enabled ? '' : ' (unavailable)'}: {avail[c].note}
                                    </li>
                                ))}
                            </ul>
                        </details>
                        {message && (
                            <p className="card bg-sunk p-2 text-[13px] mt-2" role="status">
                                {message}
                            </p>
                        )}
                    </div>

                    {/* Panel tabs */}
                    <div className="card p-4 min-w-0">
                        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Item panels">
                            {(
                                [
                                    ['inspect', node.screenId ? 'Screen' : 'Inspect', true],
                                    ['configure', 'Configure', avail.C.enabled],
                                    ['test', 'Test', avail.T.enabled],
                                    ['troubleshoot', 'Troubleshoot', avail.Tr.enabled],
                                ] as [Tab, string, boolean][]
                            ).map(([t, l, ok]) => (
                                <button key={t} type="button" role="tab" aria-selected={tab === t} disabled={!ok} className={`btn btn-sm ${tab === t ? 'btn-primary' : ''}`} onClick={() => setTab(t)}>
                                    {l}
                                </button>
                            ))}
                        </div>

                        <div className="mt-3" role="tabpanel">
                            {tab === 'inspect' && (
                                <div className="space-y-3">
                                    {screen && <ScreenPanel view={screen} select={select} />}
                                    <p className="text-[14px]">{node.does}</p>
                                    {nowLines.length > 0 && (
                                        <ul className="text-[14px] space-y-1">
                                            {nowLines.map((l) => (
                                                <li key={l}>
                                                    <span className="font-semibold">Now:</span> {l}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    {readouts.length > 0 && <Readouts items={readouts} />}
                                    <dl className="grid gap-2 sm:grid-cols-2 text-[13px]">
                                        <div>
                                            <dt className="font-semibold">Evidence</dt>
                                            <dd>{node.evidenceNote}</dd>
                                        </div>
                                        <div>
                                            <dt className="font-semibold">In the 3D factory</dt>
                                            <dd>
                                                {node.geometry === 'none'
                                                    ? 'Not drawn: listed in the product hierarchy only.'
                                                    : node.geometry === 'product-model'
                                                      ? 'Drawn by the Product Teardowns model (generic educational model, not manufacturer CAD).'
                                                      : 'Drawn by the platform from simple shapes (generic educational model).'}
                                            </dd>
                                        </div>
                                    </dl>
                                    {childrenOf(node.id).length > 0 && (
                                        <div>
                                            <h4 className="font-semibold text-[13px]">Contains</h4>
                                            <ul className="flex flex-wrap gap-1 mt-1">
                                                {childrenOf(node.id).map((k) => (
                                                    <li key={k.id}>
                                                        <button type="button" className="chip bg-sunk text-fg underline" onClick={() => select(k.id)}>
                                                            {k.name}
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                    {links.length > 0 && (
                                        <div>
                                            <h4 className="font-semibold text-[13px]">Connections (practice)</h4>
                                            <ul className="text-[13px] mt-1 space-y-1">
                                                {links.map((l) => (
                                                    <li key={l.id}>
                                                        <span className="chip bg-sunk text-muted mr-1">{l.kind}</span>
                                                        {l.label}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                                        {product && (
                                            <Link href={product.href} className="text-accent underline font-semibold">
                                                Open the {product.label} teardown
                                            </Link>
                                        )}
                                        {parts.map((p) => (
                                            <Link key={p.id} href={p.href} className="text-accent underline">
                                                {p.label} in Parts Explorer
                                            </Link>
                                        ))}
                                        {terms.map((t) => (
                                            <Link key={t.id} href={t.href} className="text-accent underline">
                                                Glossary: {t.label}
                                            </Link>
                                        ))}
                                        {node.sceneGraphId && (
                                            <button type="button" className="text-accent underline" onClick={() => onOpenSceneNode(node.sceneGraphId!)}>
                                                Open in the research scene graph
                                            </button>
                                        )}
                                        {node.objectId && node.zoneId && (
                                            <button type="button" className="text-accent underline" onClick={() => onShowPlanObject(node.zoneId!, node.objectId!)}>
                                                Research object table entry
                                            </button>
                                        )}
                                        {nodeLabs.map((m) =>
                                            m.built && m.href ? (
                                                <Link key={m.id} href={m.href} className="text-accent underline">
                                                    Practise in the {m.name}
                                                </Link>
                                            ) : (
                                                <span key={m.id} className="text-muted">
                                                    {m.name} (not built yet)
                                                </span>
                                            ),
                                        )}
                                    </div>
                                </div>
                            )}

                            {tab === 'configure' && (controls.length ? <ControlPanel controls={controls} act={act} /> : <p className="text-[14px] text-muted">{avail.C.note}</p>)}

                            {tab === 'test' && (
                                <div className="space-y-3">
                                    <p className="text-[13px] text-muted">Each test runs the simulation on a fresh copy of the factory and reports what it measured. The live factory is not changed. Results are Practice simulation values.</p>
                                    <div className="flex flex-wrap gap-2">
                                        {tests.map((t) => (
                                            <button key={t.id} type="button" className="btn btn-sm" onClick={() => setResults((r) => [t.run(sim), ...r.filter((x) => x.id !== t.id)])}>
                                                Run: {t.title}
                                            </button>
                                        ))}
                                        {tests.length > 1 && (
                                            <button type="button" className="btn btn-sm btn-primary" onClick={() => setResults(tests.map((t) => t.run(sim)))}>
                                                Run all {tests.length}
                                            </button>
                                        )}
                                    </div>
                                    {results.map((r) => {
                                        const ok = r.checks.every((c) => c.pass);
                                        return (
                                            <div key={r.id} className="card bg-sunk p-3 min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h4 className="font-bold text-[14px]">{r.title}</h4>
                                                    <span className={`chip ${ok ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{ok ? 'All checks passed' : 'A check failed'}</span>
                                                    <PracticeSimulationChip />
                                                </div>
                                                <p className="text-[12px] text-muted mt-1">{r.method}</p>
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-[13px] mt-1 min-w-[420px]">
                                                        <thead>
                                                            <tr className="text-left text-muted">
                                                                <th className="pr-3 font-semibold">Check</th>
                                                                <th className="pr-3 font-semibold">Expected</th>
                                                                <th className="pr-3 font-semibold">Observed</th>
                                                                <th className="font-semibold">Result</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {r.checks.map((c) => (
                                                                <tr key={c.label} className="border-t border-line align-top">
                                                                    <td className="pr-3 py-1">{c.label}</td>
                                                                    <td className="pr-3 py-1">{c.expected}</td>
                                                                    <td className="pr-3 py-1 font-semibold">{c.observed}</td>
                                                                    <td className={`py-1 font-bold ${c.pass ? 'text-good' : 'text-bad'}`}>{c.pass ? 'Pass' : 'Fail'}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {tab === 'troubleshoot' && (
                                <div className="space-y-3">
                                    {hidden && activeFaultOf(sim, hidden.fault.target) === hidden.fault.id ? (
                                        <div className="card bg-sunk p-3 text-[14px] space-y-2">
                                            <p className="font-semibold">{hidden.revealed ? `Active fault: ${hidden.fault.name}` : 'A hidden fault is active in this equipment.'}</p>
                                            <p>
                                                <span className="font-semibold">What you should observe:</span> {hidden.revealed ? hidden.fault.symptoms : 'Run the equipment, read the screens and readouts, and compare with normal operation.'}
                                            </p>
                                            <p>Select the item you suspect in the hierarchy or the view, then use Rp Replace. Replace is only offered where the failed part is.</p>
                                            {!hidden.revealed && (
                                                <button type="button" className="btn btn-sm" onClick={() => setHidden({ ...hidden, revealed: true })}>
                                                    Reveal the fault
                                                </button>
                                            )}
                                            {hidden.revealed && (
                                                <>
                                                    <ol className="list-decimal pl-5 space-y-1">
                                                        {hidden.fault.diagnosis.map((d) => (
                                                            <li key={d}>{d}</li>
                                                        ))}
                                                    </ol>
                                                    <p>
                                                        <span className="font-semibold">Remedy:</span> {hidden.fault.remedy}
                                                    </p>
                                                </>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                className="btn btn-sm btn-primary"
                                                onClick={() => {
                                                    const f = faults[Math.floor(sim.t / SIM_TICK_MS) % faults.length];
                                                    setSim((s) => injectFault(s, f.target, f.id));
                                                    setHidden({ fault: f, revealed: false });
                                                    setMessage('A hidden fault was introduced. Find it from the symptoms.');
                                                }}
                                            >
                                                Introduce a hidden fault
                                            </button>
                                            {faults.map((f) => (
                                                <button
                                                    key={`${f.target}-${f.id}`}
                                                    type="button"
                                                    className="btn btn-sm whitespace-normal h-auto"
                                                    disabled={activeFaultOf(sim, f.target) === f.id}
                                                    onClick={() => {
                                                        setSim((s) => injectFault(s, f.target, f.id));
                                                        setHidden({ fault: f, revealed: true });
                                                    }}
                                                >
                                                    Introduce: {f.name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    {activeHere.length > 0 && !hidden && (
                                        <ul className="text-[14px] space-y-2">
                                            {activeHere.map((f) => (
                                                <li key={f.id} className="card bg-sunk p-3">
                                                    <p className="font-semibold">Active: {f.name}</p>
                                                    <p>{f.symptoms}</p>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    <p className="text-muted text-[12px]">
                                        Faults are Generic teaching scenarios from the simulation. The research object table names the failure cues (alarm light, error code, abnormal reading, lost signal) and gives them Tr.
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    {node.id === 'zone-logistics-area' || node.id === 'fac-agv' ? (
                        <p className="text-muted text-[12px]">
                            AGV practice values: {FACTORY_PRACTICE.agvSpeed} m/s on the tape, stops {FACTORY_PRACTICE.agvStopDistance} m before an obstacle, waits {FACTORY_PRACTICE.agvDwellMs / 1000} s at each station. The AMR
                            uses the Product Teardowns practice navigation: no SLAM and no fleet manager beyond its practice mission.
                        </p>
                    ) : null}
                </div>
            </div>
        </div>
    );
}

export default Factory3D;
