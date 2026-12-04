'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { assemblyPath, connectionsOf, flattenAssembly, isolateParts, partsUnder, setVisibility, visibilityOf, withEnvironment, type CadAssemblyNode, type CadProductSpec } from './cadAssembly';
import { angleAt, cumulativeScale, distance, formatLength, shapeDimensions } from './cadMeasure';
import { logAction, type CadCommand, type CadSnapshot, type CadTool, type CadWorkspaceView } from './cadSession';
import type { ModelBounds, SectionPlane, SurfacePick } from './Model3D';
import type { Overlay, ScenePart, Vec3 } from './scene';
import { SIM_TICK_MS } from './simulation';
import { ControlPanel, FaultPanel, OptimisePanel, Practice, Readouts } from './SimulationWorkspace';
import { CommissionModePanel, ProgramModePanel } from './ModePanels';
import { runProgrammeActions } from './programme';
import type { NodeCard, ProductView, TreeIndex, ViewerAction, ViewerState } from './types';
import { descendantIds } from './viewer';

const Model3D = dynamic(() => import('./Model3D'), { ssr: false, loading: () => <div className="h-full w-full grid place-items-center text-[14px]" style={{ color: 'var(--cad-muted)' }}>Loading the 3D model</div> });

/**
 * Teardown module: the engineering workspace. A browser CAD-style viewer around one product
 * model: toolbar, assembly tree with visibility, the 3D viewport, a camera navigation pad,
 * section, explode and measure tools, and an information panel for the selected part.
 * Explore shows the product's structure; Operate runs its simulation on the same model.
 * The workspace can show the product alone (CAD workspace) or in its working environment.
 */

/* ---------------- Workspace themes ---------------- */

const THEMES = {
    dark: { bg: 'rgb(30,31,34)', bar: 'rgb(43,45,49)', panel: 'rgb(37,39,43)', line: 'rgb(66,70,76)', fg: 'rgb(226,229,233)', muted: 'rgb(152,158,166)', hover: 'rgb(58,61,66)', grid: ['rgb(80,84,90)', 'rgb(52,55,60)'] as [string, string], room: 'rgb(150,158,166)' },
    light: { bg: 'rgb(226,230,235)', bar: 'rgb(250,251,252)', panel: 'rgb(255,255,255)', line: 'rgb(204,209,216)', fg: 'rgb(28,32,38)', muted: 'rgb(92,100,111)', hover: 'rgb(232,236,241)', grid: ['rgb(170,176,184)', 'rgb(205,210,216)'] as [string, string], room: 'rgb(196,203,210)' },
};
const CAD_RED = 'rgb(214,48,44)';

/* ---------------- Icons (simple line drawings) ---------------- */

const ICON_PATHS: Record<string, string> = {
    tree: 'M4 5h4M4 10h4M4 15h4M10 5h6M10 10h6M10 15h6',
    select: 'M5 3l10 6-4 1.5 3 5-2 1-3-5-3 3z',
    inspect: 'M10 3a7 7 0 100 14 7 7 0 000-14zM10 9v5M10 6.5v.5',
    section: 'M4 4h12v12H4zM10 2v16',
    explode: 'M3 7l4-3 4 3-4 3zM9 13l4-3 4 3-4 3zM8 11l2 1',
    measure: 'M3 13l10-10 4 4-10 10zM6 10l1.5 1.5M8.5 7.5L10 9M11 5l1.5 1.5',
    xray: 'M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5zM10 8a2 2 0 100 4 2 2 0 000-4z',
    reset: 'M4 10a6 6 0 106-6H7M7 1L4 4l3 3',
    fullscreen: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4',
    exitFullscreen: 'M7 3v4H3M17 7h-4V3M13 17v-4h4M3 13h4v4',
    up: 'M5 12l5-5 5 5',
    down: 'M5 8l5 5 5-5',
    left: 'M12 5l-5 5 5 5',
    right: 'M8 5l5 5-5 5',
    centre: 'M10 7a3 3 0 100 6 3 3 0 000-6z',
    plus: 'M10 4v12M4 10h12',
    minus: 'M4 10h12',
    sun: 'M10 6a4 4 0 100 8 4 4 0 000-8zM10 1v2M10 17v2M1 10h2M17 10h2',
    focus: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4M10 8a2 2 0 100 4 2 2 0 000-4z',
};
function Icon({ name, size = 16 }: { name: keyof typeof ICON_PATHS; size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={ICON_PATHS[name]} />
        </svg>
    );
}

function ToolButton({ icon, label, active, onClick, title, disabled }: { icon: keyof typeof ICON_PATHS; label: string; active?: boolean; onClick: () => void; title: string; disabled?: boolean }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            title={title}
            aria-pressed={active}
            className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-sm text-[13px] font-semibold whitespace-nowrap disabled:opacity-40 shrink-0"
            style={active ? { background: CAD_RED, color: 'white' } : { color: 'var(--cad-fg)' }}
        >
            <Icon name={icon} />
            <span className="hidden md:inline">{label}</span>
        </button>
    );
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string; title?: string }[]; onChange: (v: T) => void; label: string }) {
    return (
        <div className="inline-flex rounded-sm overflow-hidden shrink-0" role="group" aria-label={label} style={{ border: '1px solid var(--cad-line)' }}>
            {options.map((o) => (
                <button key={o.id} type="button" title={o.title} aria-pressed={value === o.id} onClick={() => onChange(o.id)} className="px-2.5 h-8 text-[12px] font-semibold whitespace-nowrap" style={value === o.id ? { background: CAD_RED, color: 'white' } : { color: 'var(--cad-fg)' }}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

const panelStyle: CSSProperties = { background: 'var(--cad-panel)', border: '1px solid var(--cad-line)', color: 'var(--cad-fg)' };

/* ---------------- Assembly tree ---------------- */

function TreeRow({ node, depth, hidden, expanded, toggleExpand, onVisible, onPick, selectedPartId, activeNodeId }: { node: CadAssemblyNode; depth: number; hidden: Set<string>; expanded: Set<string>; toggleExpand: (id: string) => void; onVisible: (n: CadAssemblyNode, v: boolean) => void; onPick: (n: CadAssemblyNode) => void; selectedPartId: string | null; activeNodeId: string | null }) {
    const vis = visibilityOf(node, hidden);
    const kids = node.children ?? [];
    const open = expanded.has(node.id);
    const isSelected = activeNodeId === node.id || (!kids.length && !!selectedPartId && node.partIds?.includes(selectedPartId));
    return (
        <li>
            <div className="flex items-center gap-1 min-w-0 rounded-sm" style={{ paddingLeft: depth * 14, background: isSelected ? 'var(--cad-hover)' : undefined }}>
                {kids.length ? (
                    <button type="button" onClick={() => toggleExpand(node.id)} aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${node.label}`} className="w-4 h-4 grid place-items-center text-[11px] leading-none shrink-0" style={{ border: '1px solid var(--cad-muted)' }}>
                        {open ? '-' : '+'}
                    </button>
                ) : (
                    <span className="w-4 shrink-0" />
                )}
                <input type="checkbox" className="shrink-0 accent-current" aria-label={`Show ${node.label}`} checked={vis !== 'hidden'} ref={(el) => { if (el) el.indeterminate = vis === 'mixed'; }} onChange={(e) => onVisible(node, e.target.checked)} />
                <button type="button" onClick={() => onPick(node)} className={`text-left text-[12.5px] truncate min-w-0 py-0.5 ${isSelected ? 'font-bold' : ''}`} style={{ color: isSelected ? CAD_RED : vis === 'hidden' ? 'var(--cad-muted)' : 'var(--cad-fg)' }} title={node.label}>
                    {node.label}
                </button>
            </div>
            {kids.length > 0 && open && (
                <ul>
                    {kids.map((k) => (
                        <TreeRow key={k.id} node={k} depth={depth + 1} hidden={hidden} expanded={expanded} toggleExpand={toggleExpand} onVisible={onVisible} onPick={onPick} selectedPartId={selectedPartId} activeNodeId={activeNodeId} />
                    ))}
                </ul>
            )}
        </li>
    );
}

/* ---------------- Information panel ---------------- */

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="text-[11px] font-bold uppercase tracking-[0.05em]" style={{ color: 'var(--cad-muted)' }}>
                {label}
            </dt>
            <dd className="text-[13px] mt-0.5">{children}</dd>
        </div>
    );
}

function EvidenceTag({ e }: { e: 'Verified' | 'Inferred' | 'Generic' }) {
    const tone = e === 'Verified' ? 'bg-good-soft text-good' : e === 'Inferred' ? 'bg-warn-soft text-warn' : 'bg-sunk text-muted';
    const meaning = e === 'Verified' ? 'Stated by a cited source.' : e === 'Inferred' ? 'Reasoned from cited sources.' : 'General engineering practice, not data about this product.';
    return (
        <span className={`chip ${tone}`} title={meaning}>
            {e}
        </span>
    );
}

function Inspector({ part, spec, product, status, unit, onSelect, onFocus, onIsolate, onHide, scale, cards }: { part: ScenePart; spec: CadProductSpec; product: ProductView; status: string | undefined; unit: string; onSelect: (id: string) => void; onFocus: () => void; onIsolate: () => void; onHide: () => void; scale: number; cards: Record<string, NodeCard> }) {
    const note = spec.notes[part.id];
    const path = assemblyPath(spec.assembly, part.id);
    const parent = path.length > 1 ? path[path.length - 2] : null;
    const links = connectionsOf(spec.connections, part.id);
    const node = part.nodeId ? product.nodes.find((n) => n.id === part.nodeId) : undefined;
    const card = part.nodeId ? cards[part.nodeId] : undefined;
    const label = (id: string) => product.model?.parts.find((p) => p.id === id)?.label ?? id;
    const aid = spec.teachingAids.includes(part.id) || part.nodeId === null;
    return (
        <div className="space-y-3" aria-live="polite">
            <div>
                <h3 className="font-bold text-[16px] leading-tight">{part.label}</h3>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                    <span className="chip bg-sunk text-muted">{note?.category ?? part.behaviour}</span>
                    {node && <span className="chip bg-accent-soft text-accent">{node.name}</span>}
                    {aid && <span className="chip bg-warn-soft text-warn">Not a product part</span>}
                </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
                <button type="button" className="px-2 h-7 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }} onClick={onFocus}>
                    Focus
                </button>
                <button type="button" className="px-2 h-7 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }} onClick={onIsolate}>
                    Isolate
                </button>
                <button type="button" className="px-2 h-7 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }} onClick={onHide}>
                    Hide
                </button>
            </div>
            <dl className="space-y-2.5">
                <Field label="Description">{part.role}</Field>
                {note?.purpose && <Field label="Purpose">{note.purpose}</Field>}
                {parent && <Field label="Parent assembly">{path.slice(0, -1).map((n) => n.label).join(' / ')}</Field>}
                {status && (
                    <Field label="Now (simulation)">
                        {status} <Practice />
                    </Field>
                )}
                {note && (
                    <Field label="Material">
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                            {note.material} <EvidenceTag e={note.materialEvidence} />
                        </span>
                    </Field>
                )}
                {note?.principle && <Field label="Operating principle">{note.principle}</Field>}
                {note?.maintenance && (
                    <Field label="Maintenance">
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                            {note.maintenance} <EvidenceTag e="Generic" />
                        </span>
                    </Field>
                )}
                {links.length > 0 && (
                    <Field label={`Connected components (${links.length})`}>
                        <ul className="space-y-1">
                            {links.map((l) => (
                                <li key={l.partId + l.how}>
                                    <button type="button" className="font-semibold underline underline-offset-2 text-left" onClick={() => onSelect(l.partId)}>
                                        {label(l.partId)}
                                    </button>
                                    <span style={{ color: 'var(--cad-muted)' }}> {l.how}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="text-[11px] mt-1" style={{ color: 'var(--cad-muted)' }}>
                            As drawn in this model.
                        </p>
                    </Field>
                )}
                {part.shape && (
                    <Field label={`Model dimensions (${unit})`}>
                        <ul className="grid grid-cols-2 gap-x-3">
                            {shapeDimensions(part.shape, scale).map((d) => (
                                <li key={d.label}>
                                    {d.label}: <span className="font-semibold">{formatLength(d.value, '')}</span>
                                </li>
                            ))}
                        </ul>
                    </Field>
                )}
            </dl>
            {card && (
                <details className="rounded-sm p-2" style={{ border: '1px solid var(--cad-line)' }}>
                    <summary className="cursor-pointer text-[13px] font-semibold">Specifications, failure modes and sources ({node?.name})</summary>
                    <div className="space-y-2 mt-2 text-[13px]">
                        {card.sections.map((s) => (
                            <div key={s.title}>
                                <div className="text-[11px] font-bold uppercase tracking-[0.05em]" style={{ color: 'var(--cad-muted)' }}>
                                    {s.title}
                                </div>
                                {s.text && <p>{s.text}</p>}
                                {s.items && (
                                    <ul className="list-disc pl-4">
                                        {s.items.map((i) => (
                                            <li key={i.text}>
                                                {i.text} {i.evidence && <EvidenceTag e={i.evidence} />}
                                                {i.practice && <Practice />}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {s.groups?.map((g) => (
                                    <div key={g.title} className="mt-1">
                                        <div className="font-semibold">{g.title}</div>
                                        <ul className="list-disc pl-4">
                                            {g.items.map((i) => (
                                                <li key={i.text}>{i.text}</li>
                                            ))}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        ))}
                        {card.sources.length > 0 && <p className="text-[11px]" style={{ color: 'var(--cad-muted)' }}>Sources: {card.sources.join('; ')}</p>}
                    </div>
                </details>
            )}
        </div>
    );
}

/* ---------------- Workspace ---------------- */

type MeasureKind = 'distance' | 'angle' | 'size';
interface Measurement {
    id: number;
    kind: MeasureKind;
    text: string;
    points: Vec3[];
}

export interface CadWorkspaceProps {
    product: ProductView;
    tree: TreeIndex;
    state: ViewerState;
    dispatch: (a: ViewerAction) => void;
    mode: string;
    onModeChange?: (mode: string) => void;
    simCommand: { seq: number; reset: boolean; actions: [string, (boolean | number | string)?][] } | null;
    /** Called with the session snapshot whenever it changes (for a guide or virtual instructor). */
    onSession?: (s: CadSnapshot) => void;
    /** A command from a guide; applied when seq changes. */
    command?: { seq: number; command: CadCommand } | null;
}

const VIEW_PRESETS = [
    { id: 'front', label: 'Front', az: 0, el: 0 },
    { id: 'rear', label: 'Rear', az: 180, el: 0 },
    { id: 'left', label: 'Left', az: 90, el: 0 },
    { id: 'right', label: 'Right', az: -90, el: 0 },
    { id: 'top', label: 'Top', az: 0, el: 85 },
    { id: 'bottom', label: 'Bottom', az: 0, el: -85 },
    { id: 'iso', label: 'Isometric', az: -45, el: 35 },
] as const;

export function CadWorkspace({ product, tree, state, dispatch, mode, onModeChange, simCommand, onSession, command }: CadWorkspaceProps) {
    const model = product.model!;
    const sim = product.simulation!;
    const spec = product.cad!;
    const rootRef = useRef<HTMLDivElement>(null);
    const [simState, setSimState] = useState<unknown>(() => sim.initial());
    const [appliedSeq, setAppliedSeq] = useState<number | null>(null);
    const [appliedCommand, setAppliedCommand] = useState<number | null>(null);
    // Arriving with a part already chosen (for example Parts Explorer's Locate in Product) selects its
    // first drawn part, opens the tree down to it and frames it once the model has been drawn.
    const [linkedPartId] = useState<string | null>(() => (state.selectedNodeId ? (model.parts.find((p) => p.shape && p.nodeId === state.selectedNodeId && assemblyPath(spec.assembly, p.id).length > 0)?.id ?? null) : null));
    const [pendingFocus, setPendingFocus] = useState(linkedPartId !== null);
    const [selectedPartId, setSelectedPartId] = useState<string | null>(linkedPartId);
    const [activeTreeNode, setActiveTreeNode] = useState<string | null>(null);
    const [tool, setTool] = useState<CadTool>('select');
    const [treeOpen, setTreeOpen] = useState(true);
    const [hidden, setHidden] = useState<Set<string>>(() => new Set());
    const [expanded, setExpanded] = useState<Set<string>>(() => new Set([spec.assembly.id, ...(linkedPartId ? assemblyPath(spec.assembly, linkedPartId).slice(0, -1).map((n) => n.id) : [])]));
    const [section, setSection] = useState<SectionPlane | null>(null);
    const [bounds, setBounds] = useState<ModelBounds | null>(null);
    const [measureKind, setMeasureKind] = useState<MeasureKind>('distance');
    const [picks, setPicks] = useState<Vec3[]>([]);
    const [measurements, setMeasurements] = useState<Measurement[]>([]);
    const [measureNote, setMeasureNote] = useState<string | null>(null);
    const [xray, setXray] = useState(false);
    const [view, setView] = useState<CadWorkspaceView>('workspace');
    const [theme, setTheme] = useState<'dark' | 'light'>('dark');
    const [fullscreen, setFullscreen] = useState(false);
    const [hovered, setHovered] = useState<string | null>(null);
    const [focusCount, setFocusCount] = useState(0);
    const [showNames, setShowNames] = useState(false);
    const [viewsOpen, setViewsOpen] = useState(false);
    const [actions, setActions] = useState<CadSnapshot['actions']>([]);
    const [shownExplode, setShownExplode] = useState(state.explodeFactor);
    const explodeNow = useRef(state.explodeFactor);
    const partById = useMemo(() => new Map(model.parts.map((p) => [p.id, p])), [model]);
    const treeNodes = useMemo(() => flattenAssembly(spec.assembly), [spec]);
    const operate = mode === 'operate' || mode === 'fault-finding' || mode === 'optimise';
    const T = THEMES[theme];
    const log = useCallback((text: string) => setActions((a) => logAction(a, text, Date.now())), []);

    // Fixed-tick simulation clock: the product keeps running across tools, views and modes.
    useEffect(() => {
        const id = window.setInterval(() => setSimState((s: unknown) => sim.step(s, SIM_TICK_MS)), SIM_TICK_MS);
        return () => window.clearInterval(id);
    }, [sim]);

    if (simCommand && simCommand.seq !== appliedSeq) {
        setAppliedSeq(simCommand.seq);
        setSimState((s: unknown) => simCommand.actions.reduce((x, [id, v]) => sim.act(x, id, v), simCommand.reset ? sim.initial() : s));
    }

    // Exploding and assembling move smoothly to the requested separation.
    useEffect(() => {
        const target = state.explodeFactor;
        let raf = 0;
        const step = () => {
            const d = target - explodeNow.current;
            explodeNow.current = Math.abs(d) < 0.004 ? target : explodeNow.current + d * 0.16;
            setShownExplode(explodeNow.current);
            if (explodeNow.current !== target) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [state.explodeFactor]);

    // Fullscreen follows the browser, so Escape also leaves it.
    useEffect(() => {
        const on = () => setFullscreen(document.fullscreenElement === rootRef.current);
        document.addEventListener('fullscreenchange', on);
        return () => document.removeEventListener('fullscreenchange', on);
    }, []);

    // Selection stays in step with the product hierarchy (tours and the hierarchy panel select nodes).
    const selectedPart = selectedPartId ? partById.get(selectedPartId) : undefined;
    const partSelected = selectedPart && (selectedPart.nodeId === null || selectedPart.nodeId === state.selectedNodeId) ? selectedPart : undefined;
    const highlightedNodes = useMemo(() => {
        const out = new Set<string>();
        for (const id of state.highlightedNodeIds) {
            if (id === product.rootId) continue;
            out.add(id);
            descendantIds(tree, product.id, id).forEach((d) => out.add(d));
        }
        return out;
    }, [state.highlightedNodeIds, product, tree]);
    const activeNode = activeTreeNode ? treeNodes.find((n) => n.id === activeTreeNode) : undefined;
    const highlightedParts = useMemo(() => new Set(activeNode && !partSelected ? partsUnder(activeNode) : []), [activeNode, partSelected]);

    const selectPart = (id: string | null, focus = false) => {
        setSelectedPartId(id);
        setActiveTreeNode(null);
        const part = id ? partById.get(id) : undefined;
        if (part?.nodeId) dispatch({ type: 'select', nodeId: part.nodeId });
        else if (!id) dispatch({ type: 'clear-selection' });
        if (part) {
            // Open the tree down to the selected part.
            const path = assemblyPath(spec.assembly, part.id);
            if (path.length) setExpanded((e) => new Set([...e, ...path.slice(0, -1).map((n) => n.id)]));
            log(`Selected ${part.label}`);
        }
        if (id && (focus || tool === 'inspect')) setFocusCount((n) => n + 1);
    };

    const pickTreeNode = (n: CadAssemblyNode) => {
        const parts = partsUnder(n);
        if (!n.children?.length && parts.length === 1) return selectPart(parts[0], tool === 'inspect');
        setSelectedPartId(null);
        dispatch({ type: 'clear-selection' });
        setActiveTreeNode(n.id);
        log(`Highlighted ${n.label}`);
    };

    const setView3D = (az: number, el: number) => dispatch({ type: 'rotate', azimuthDeltaDeg: az - state.camera.azimuthDeg, elevationDeltaDeg: el - state.camera.elevationDeg });
    const preset = (id: string) => {
        const p = VIEW_PRESETS.find((v) => v.id === id);
        if (!p) return;
        setView3D(spec.frontAzimuthDeg + p.az, p.el);
        setViewsOpen(false);
        log(`${p.label} view`);
    };

    const resetAll = () => {
        dispatch({ type: 'reset-camera' });
        dispatch({ type: 'assemble' });
        dispatch({ type: 'show-all' });
        dispatch({ type: 'clear-selection' });
        setSelectedPartId(null);
        setActiveTreeNode(null);
        setHidden(new Set());
        setSection(null);
        setPicks([]);
        setMeasurements([]);
        setMeasureNote(null);
        setXray(false);
        setTool('select');
        log('Reset the workspace');
    };

    const chooseTool = (t: CadTool) => {
        const next = tool === t && t !== 'select' ? 'select' : t;
        setTool(next);
        setPicks([]);
        setMeasureNote(null);
        if (next === 'section' && !section && bounds) setSection({ axis: 'z', position: (bounds.min[2] + bounds.max[2]) / 2, flip: false });
        log(`Tool: ${next}`);
    };

    const toggleFullscreen = () => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void rootRef.current?.requestFullscreen?.();
    };

    // Measurement: points picked on the drawn surfaces, or a part's own shape record.
    const onPick = (p: SurfacePick) => {
        const part = partById.get(p.partId);
        if (measureKind === 'size') {
            if (!part?.shape) return;
            const dims = shapeDimensions(part.shape, cumulativeScale(model, part.id));
            setMeasurements((m) => [...m, { id: Date.now(), kind: 'size', text: `${part.label}: ${dims.map((d) => `${d.label} ${formatLength(d.value, '')}`).join(', ')}`, points: [p.point] }]);
            log(`Measured the size of ${part.label}`);
            return;
        }
        const next = [...picks, p.point];
        const need = measureKind === 'distance' ? 2 : 3;
        if (next.length < need) {
            setPicks(next);
            setMeasureNote(measureKind === 'distance' ? 'Pick the second point.' : next.length === 1 ? 'Pick the corner (vertex) of the angle.' : 'Pick the third point.');
            return;
        }
        if (measureKind === 'distance') {
            const d = distance(next[0], next[1]);
            setMeasurements((m) => [...m, { id: Date.now(), kind: 'distance', text: `Distance ${formatLength(d, spec.unitName)}`, points: next }]);
            log(`Measured a distance of ${d.toFixed(3)}`);
        } else {
            const a = angleAt(next[1], next[0], next[2]);
            setMeasurements((m) => [...m, { id: Date.now(), kind: 'angle', text: a === null ? 'Angle: two points were the same' : `Angle ${a.toFixed(1)}°`, points: next }]);
            log(`Measured an angle`);
        }
        setPicks([]);
        setMeasureNote(null);
    };

    const overlays: Overlay[] = useMemo(() => {
        const out: Overlay[] = [];
        for (const m of measurements) {
            out.push({ kind: 'points', id: `m${m.id}p`, points: m.points, tone: 'warn', size: 0.06 });
            if (m.points.length >= 2) out.push({ kind: 'lines', id: `m${m.id}l`, segments: m.points.slice(1).map((p, i) => [m.points[i], p] as [Vec3, Vec3]), tone: 'warn' });
        }
        if (picks.length) out.push({ kind: 'points', id: 'picks', points: picks, tone: 'accent', size: 0.07 });
        return out;
    }, [measurements, picks]);

    const sceneModel = useMemo(() => (view === 'environment' ? withEnvironment(model, spec.environment) : model), [view, model, spec]);
    const hiddenPartIds = useMemo(() => {
        const out = new Set(hidden);
        if (!operate) spec.teachingAids.forEach((p) => out.add(p));
        if (view === 'environment') spec.environment.hideProductParts?.forEach((p) => out.add(p));
        return out;
    }, [hidden, operate, view, spec]);
    const simChannels = sim.channels(simState);
    const channels = useMemo(() => ({ ...simChannels, xray: xray ? 1 : 0, opaque: xray ? 0 : 1 }), [simChannels, xray]);
    const status = sim.partStatus(simState);
    const readouts = sim.readouts(simState);
    const events = sim.events(simState);
    const controls = sim.controls(simState);
    const act = (id: string, v?: boolean | number | string) => {
        setSimState((s: unknown) => sim.act(s, id, v));
        log(`Operated ${id}${v !== undefined ? ` = ${String(v)}` : ''}`);
    };

    // Session snapshot for a guide or virtual instructor.
    const snapshot: CadSnapshot = useMemo(
        () => ({
            productId: product.id,
            productName: product.name,
            mode: operate ? 'operate' : 'explore',
            view,
            tool,
            selectedPartId: partSelected?.id ?? null,
            selectedPartLabel: partSelected?.label ?? null,
            hiddenPartIds: [...hidden],
            explodeFactor: state.explodeFactor,
            section,
            camera: { azimuthDeg: state.camera.azimuthDeg, elevationDeg: state.camera.elevationDeg, distance: state.camera.distance },
            readouts: readouts.map((r) => ({ label: r.label, value: r.value })),
            actions,
        }),
        [product, operate, view, tool, partSelected, hidden, state.explodeFactor, section, state.camera, readouts, actions],
    );
    useEffect(() => {
        onSession?.(snapshot);
    }, [onSession, snapshot]);

    if (command && command.seq !== appliedCommand) {
        setAppliedCommand(command.seq);
        const c = command.command;
        if (c.type === 'select-part' && partById.has(c.partId)) setSelectedPartId(c.partId);
        else if (c.type === 'set-tool') setTool(c.tool);
        else if (c.type === 'set-view') setView(c.view);
        else if (c.type === 'isolate') setHidden(isolateParts(spec.assembly, c.partIds));
        else if (c.type === 'show-all') setHidden(new Set());
    }

    const axisRange = (axis: SectionPlane['axis']): [number, number] => {
        const i = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
        return bounds ? [bounds.min[i], bounds.max[i]] : [-2, 2];
    };
    const hoveredLabel = hovered ? (sceneModel.parts.find((p) => p.id === hovered)?.label ?? null) : null;
    const cssVars = { '--cad-bg': T.bg, '--cad-bar': T.bar, '--cad-panel': T.panel, '--cad-line': T.line, '--cad-fg': T.fg, '--cad-muted': T.muted, '--cad-hover': T.hover } as CSSProperties;
    const viewportHeight = fullscreen ? 'h-full' : 'h-[420px] sm:h-[480px] lg:h-[calc(100dvh-16rem)] lg:min-h-[420px]';

    return (
        <section ref={rootRef} aria-label={`Engineering workspace: ${product.name}`} className={`rounded-sm overflow-hidden min-w-0 ${fullscreen ? 'flex flex-col h-full' : ''}`} style={{ ...cssVars, background: 'var(--cad-bg)', color: 'var(--cad-fg)', border: '1px solid var(--cad-line)' }}>
            {/* Toolbar */}
            <div className="flex items-center gap-1 px-1.5 py-1 overflow-x-auto" role="toolbar" aria-label="Engineering tools" style={{ background: 'var(--cad-bar)', borderBottom: '1px solid var(--cad-line)' }}>
                <ToolButton icon="tree" label="Assembly Tree" active={treeOpen} onClick={() => setTreeOpen(!treeOpen)} title="Show or hide the assembly tree" />
                <span className="w-px h-6 mx-1 shrink-0" style={{ background: 'var(--cad-line)' }} />
                <ToolButton icon="select" label="Select" active={tool === 'select'} onClick={() => chooseTool('select')} title="Click a part to select it" />
                <ToolButton icon="inspect" label="Inspect" active={tool === 'inspect'} onClick={() => chooseTool('inspect')} title="Click a part to select it and frame it; hover shows its name" />
                <ToolButton icon="section" label="Section" active={tool === 'section'} onClick={() => chooseTool('section')} title="Cut the model with a plane to see inside" />
                <ToolButton icon="explode" label="Explode" active={tool === 'explode'} onClick={() => chooseTool('explode')} title="Separate the parts along their assembly directions" />
                <ToolButton icon="measure" label="Measure" active={tool === 'measure'} onClick={() => chooseTool('measure')} title="Measure distances, angles and part sizes on the model" />
                <ToolButton icon="xray" label="X-ray" active={xray} onClick={() => { setXray(!xray); log(`X-ray ${!xray ? 'on' : 'off'}`); }} title="Draw the housing and covers see-through" />
                <ToolButton icon="reset" label="Reset" onClick={resetAll} title="Reset the camera, tools, visibility and selection" />
                <ToolButton icon={fullscreen ? 'exitFullscreen' : 'fullscreen'} label={fullscreen ? 'Exit full screen' : 'Full screen'} active={fullscreen} onClick={toggleFullscreen} title="Use the whole screen for the workspace" />
                <span className="flex-1 min-w-2" />
                <Seg label="Mode" value={operate ? 'operate' : 'explore'} onChange={(m) => onModeChange?.(m)} options={[{ id: 'explore', label: 'Explore', title: 'Product structure and engineering tools' }, { id: 'operate', label: 'Operate', title: 'Run the educational simulation' }]} />
                {spec.environment.parts.length > 0 && <Seg label="Scene" value={view} onChange={(v) => { setView(v); log(v === 'environment' ? `Opened the ${spec.environment.label}` : 'Opened the CAD workspace'); }} options={[{ id: 'workspace', label: 'CAD workspace' }, { id: 'environment', label: spec.environment.label }]} />}
                <button type="button" className="h-8 w-8 grid place-items-center shrink-0" title={`Switch to the ${theme === 'dark' ? 'light' : 'dark'} workspace`} aria-label={`Switch to the ${theme === 'dark' ? 'light' : 'dark'} workspace`} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                    <Icon name="sun" />
                </button>
            </div>

            <div className={`flex flex-col xl:flex-row min-w-0 ${fullscreen ? 'flex-1 min-h-0' : ''}`}>
                {/* Viewport */}
                <div className={`relative flex-1 min-w-0 ${viewportHeight}`}>
                    <Model3D
                        model={sceneModel}
                        channels={channels}
                        overlays={overlays}
                        explodeFactor={shownExplode}
                        hiddenNodeIds={state.hiddenNodeIds}
                        highlightedNodeIds={highlightedNodes}
                        highlightedPartIds={highlightedParts}
                        selectedPartId={partSelected?.id ?? null}
                        onSelectPart={(id) => selectPart(id)}
                        showNames={showNames}
                        camera={state.camera}
                        cameraResetCount={state.cameraResetCount}
                        focusCount={focusCount}
                        label={`3D model of ${product.name}, ${model.parts.filter((p) => p.shape).length} separate parts. Select a part to inspect it.`}
                        heightClass="h-full"
                        hiddenPartIds={hiddenPartIds}
                        section={section}
                        onHoverPart={setHovered}
                        onPickPoint={tool === 'measure' ? onPick : undefined}
                        onBounds={(b) => {
                            setBounds(b);
                            if (pendingFocus) {
                                setPendingFocus(false);
                                setFocusCount((n) => n + 1);
                            }
                        }}
                        stage={view === 'workspace' ? 'studio' : 'room'}
                        background={view === 'workspace' ? T.bg : T.room}
                        gridColours={T.grid}
                        viewDistance={(view === 'environment' ? (spec.environment.viewDistance ?? model.viewDistance) : model.viewDistance) * (1 + 0.6 * state.explodeFactor)}
                        viewTarget={view === 'environment' ? spec.environment.target : undefined}
                    />

                    {/* Assembly tree */}
                    {treeOpen && (
                        <div className="absolute left-2 top-2 w-[min(290px,calc(100%-90px))] max-h-[45%] lg:max-h-[calc(100%-70px)] overflow-auto rounded-sm p-2 shadow-lg" style={panelStyle} aria-label="Assembly tree">
                            <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-[11px] font-bold uppercase tracking-[0.05em]" style={{ color: 'var(--cad-muted)' }}>
                                    Assembly tree
                                </span>
                                <span className="flex gap-1">
                                    <button type="button" className="text-[11px] underline" onClick={() => setExpanded(new Set(treeNodes.filter((n) => n.children?.length).map((n) => n.id)))}>
                                        Expand all
                                    </button>
                                    <button type="button" className="text-[11px] underline" onClick={() => setExpanded(new Set([spec.assembly.id]))}>
                                        Collapse
                                    </button>
                                </span>
                            </div>
                            <ul>
                                <TreeRow
                                    node={spec.assembly}
                                    depth={0}
                                    hidden={hidden}
                                    expanded={expanded}
                                    toggleExpand={(id) => setExpanded((e) => { const n = new Set(e); if (n.has(id)) n.delete(id); else n.add(id); return n; })}
                                    onVisible={(n, v) => { setHidden((h) => setVisibility(h, n, v)); log(`${v ? 'Showed' : 'Hid'} ${n.label}`); }}
                                    onPick={pickTreeNode}
                                    selectedPartId={partSelected?.id ?? null}
                                    activeNodeId={activeTreeNode}
                                />
                            </ul>
                            {(hidden.size > 0 || activeNode) && (
                                <div className="flex flex-wrap gap-1 mt-2">
                                    {activeNode && (
                                        <button type="button" className="px-2 h-7 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }} onClick={() => { setHidden(isolateParts(spec.assembly, partsUnder(activeNode))); log(`Isolated ${activeNode.label}`); }}>
                                            Isolate {activeNode.label}
                                        </button>
                                    )}
                                    {hidden.size > 0 && (
                                        <button type="button" className="px-2 h-7 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }} onClick={() => { setHidden(new Set()); log('Showed every part'); }}>
                                            Show all ({hidden.size} hidden)
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Navigation pad and views */}
                    <div className="absolute right-2 top-2 flex flex-col items-end gap-2">
                        <div className="rounded-md p-1.5 text-white shadow-lg" style={{ background: CAD_RED }} role="group" aria-label="Camera navigation">
                            <div className="grid grid-cols-3 gap-0.5 place-items-center">
                                <span />
                                <button type="button" className="w-7 h-7 grid place-items-center" aria-label="Tilt up" title="Tilt up" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: 0, elevationDeltaDeg: 15 })}><Icon name="up" /></button>
                                <span />
                                <button type="button" className="w-7 h-7 grid place-items-center" aria-label="Rotate left" title="Rotate left" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: -20, elevationDeltaDeg: 0 })}><Icon name="left" /></button>
                                <button type="button" className="w-7 h-7 grid place-items-center" aria-label="Reset view" title="Reset view" onClick={() => { dispatch({ type: 'reset-camera' }); log('Reset view'); }}><Icon name="centre" /></button>
                                <button type="button" className="w-7 h-7 grid place-items-center" aria-label="Rotate right" title="Rotate right" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: 20, elevationDeltaDeg: 0 })}><Icon name="right" /></button>
                                <span />
                                <button type="button" className="w-7 h-7 grid place-items-center" aria-label="Tilt down" title="Tilt down" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: 0, elevationDeltaDeg: -15 })}><Icon name="down" /></button>
                                <span />
                            </div>
                            <div className="flex justify-between mt-1">
                                <button type="button" className="w-9 h-7 grid place-items-center" aria-label="Zoom out" title="Zoom out" onClick={() => dispatch({ type: 'zoom', factor: 0.8 })}><Icon name="minus" /></button>
                                <button type="button" className="w-9 h-7 grid place-items-center" aria-label="Zoom in" title="Zoom in" onClick={() => dispatch({ type: 'zoom', factor: 1.25 })}><Icon name="plus" /></button>
                            </div>
                        </div>
                        <div className="relative">
                            <button type="button" className="px-3 h-7 rounded-md text-[11px] font-bold tracking-[0.06em] text-white shadow" style={{ background: CAD_RED }} aria-expanded={viewsOpen} onClick={() => setViewsOpen(!viewsOpen)}>
                                VIEWS
                            </button>
                            {viewsOpen && (
                                <ul className="absolute right-0 mt-1 w-[130px] rounded-sm py-1 shadow-lg z-10" style={panelStyle}>
                                    {VIEW_PRESETS.map((v) => (
                                        <li key={v.id}>
                                            <button type="button" className="w-full text-left px-3 py-1 text-[12.5px]" onClick={() => preset(v.id)}>
                                                {v.label}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                        <button type="button" className="w-8 h-8 grid place-items-center rounded-md shadow" style={panelStyle} disabled={!partSelected} aria-label="Focus on the selected part" title={partSelected ? 'Focus on the selected part' : 'Select a part first'} onClick={() => setFocusCount((n) => n + 1)}>
                            <Icon name="focus" />
                        </button>
                        <label className="flex items-center gap-1 text-[11px] rounded-sm px-1.5 py-1" style={panelStyle}>
                            <input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.target.checked)} /> Names
                        </label>
                    </div>

                    {/* Tool panels */}
                    {tool === 'section' && (
                        <div className="absolute left-2 bottom-10 w-[min(320px,calc(100%-16px))] rounded-sm p-3 space-y-2 shadow-lg" style={panelStyle} aria-label="Section view">
                            <div className="flex items-center justify-between">
                                <span className="text-[12px] font-bold">Section view</span>
                                <Seg label="Section axis" value={section?.axis ?? 'off'} onChange={(a) => { if (a === 'off') setSection(null); else { const [lo, hi] = axisRange(a); setSection({ axis: a, position: (lo + hi) / 2, flip: section?.flip ?? false }); } log(`Section ${a}`); }} options={[{ id: 'off' as const, label: 'Off' }, { id: 'x' as const, label: 'X' }, { id: 'y' as const, label: 'Y' }, { id: 'z' as const, label: 'Z' }]} />
                            </div>
                            {section && (
                                <>
                                    <label className="block text-[12px]">
                                        Plane position {section.position.toFixed(2)} {spec.unitName}
                                        <input type="range" className="w-full" min={axisRange(section.axis)[0]} max={axisRange(section.axis)[1]} step={0.005} value={section.position} onChange={(e) => setSection({ ...section, position: Number(e.target.value) })} />
                                    </label>
                                    <label className="flex items-center gap-1.5 text-[12px]">
                                        <input type="checkbox" checked={section.flip} onChange={(e) => setSection({ ...section, flip: e.target.checked })} /> Keep the other side
                                    </label>
                                </>
                            )}
                            <p className="text-[11px]" style={{ color: 'var(--cad-muted)' }}>
                                Cut faces are shown by colouring the inside of each closed part; no separate cap surface is computed, so see-through parts show no cut face.
                            </p>
                        </div>
                    )}
                    {tool === 'explode' && (
                        <div className="absolute left-2 bottom-10 w-[min(320px,calc(100%-16px))] rounded-sm p-3 space-y-2 shadow-lg" style={panelStyle} aria-label="Exploded view">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-bold">Exploded view</span>
                                <Seg label="Assembly state" value={state.explodeFactor === 0 ? 'assembled' : state.explodeFactor === 1 ? 'exploded' : 'custom'} onChange={(v) => { dispatch({ type: v === 'exploded' ? 'explode' : 'assemble' }); log(v === 'exploded' ? 'Exploded' : 'Assembled'); }} options={[{ id: 'assembled', label: 'Assembled' }, { id: 'exploded', label: 'Exploded' }]} />
                            </div>
                            <label className="block text-[12px]">
                                Separation {Math.round(state.explodeFactor * 100)}%
                                <input type="range" className="w-full" min={0} max={100} step={1} value={Math.round(state.explodeFactor * 100)} onChange={(e) => dispatch({ type: 'set-explode-factor', factor: Number(e.target.value) / 100 })} />
                            </label>
                            <p className="text-[11px]" style={{ color: 'var(--cad-muted)' }}>
                                Each part moves along its own assembly direction; parts fixed together move together. Select any part while exploded to inspect it.
                            </p>
                        </div>
                    )}
                    {tool === 'measure' && (
                        <div className="absolute left-2 bottom-10 w-[min(340px,calc(100%-16px))] rounded-sm p-3 space-y-2 shadow-lg" style={panelStyle} aria-label="Measure">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-bold">Measure</span>
                                <Seg label="Measurement" value={measureKind} onChange={(k) => { setMeasureKind(k); setPicks([]); setMeasureNote(null); }} options={[{ id: 'distance', label: 'Distance' }, { id: 'angle', label: 'Angle' }, { id: 'size', label: 'Radius and size' }]} />
                            </div>
                            <p className="text-[12px]">
                                {measureNote ?? (measureKind === 'distance' ? 'Click two points on the model.' : measureKind === 'angle' ? 'Click three points: the first end, the corner, then the second end.' : 'Click a part to read its radius, diameter and size from its shape.')}
                            </p>
                            {measurements.length > 0 && (
                                <ol className="text-[12px] space-y-0.5 max-h-[120px] overflow-auto list-decimal pl-4">
                                    {measurements.map((m) => (
                                        <li key={m.id}>{m.text}</li>
                                    ))}
                                </ol>
                            )}
                            <div className="flex gap-2">
                                <button type="button" className="px-2 h-7 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }} disabled={!measurements.length && !picks.length} onClick={() => { setMeasurements([]); setPicks([]); setMeasureNote(null); }}>
                                    Clear
                                </button>
                            </div>
                            <p className="text-[11px]" style={{ color: 'var(--cad-muted)' }}>
                                {spec.unitNote}
                            </p>
                        </div>
                    )}

                    {/* Status line */}
                    <div className="absolute left-0 right-0 bottom-0 flex flex-wrap items-center gap-x-3 gap-y-0.5 px-2 py-1 text-[11.5px]" style={{ background: 'var(--cad-bar)', borderTop: '1px solid var(--cad-line)', color: 'var(--cad-muted)' }}>
                        <span className="font-semibold" style={{ color: 'var(--cad-fg)' }}>
                            {spec.provenanceLabel}
                        </span>
                        <span>{view === 'environment' ? spec.environment.label : 'CAD workspace'}</span>
                        <span>{operate ? 'Operate' : 'Explore'}</span>
                        {hoveredLabel && <span style={{ color: 'var(--cad-fg)' }}>Pointer: {hoveredLabel}</span>}
                        <span className="ml-auto hidden sm:inline">Left drag rotate, right drag pan, wheel zoom</span>
                    </div>
                </div>

                {/* Information panel */}
                <aside className={`xl:w-[340px] shrink-0 p-3 overflow-y-auto space-y-4 ${fullscreen ? 'xl:max-h-full max-h-[40vh]' : 'xl:h-[calc(100dvh-16rem)] xl:min-h-[420px]'}`} style={{ background: 'var(--cad-panel)', borderLeft: '1px solid var(--cad-line)' }} aria-label="Component information">
                    {mode === 'program' && (
                        <div className="pb-3" style={{ borderBottom: '1px solid var(--cad-line)' }}>
                            <ProgramModePanel
                                programme={product.programme}
                                onRun={(actions, what) => {
                                    const result = runProgrammeActions(sim, simState, actions);
                                    setSimState(result.state);
                                    log(result.refused ? `Program: ${what} stopped at ${result.refused.label}` : `Program: ${what}`);
                                    return result.refused;
                                }}
                            />
                        </div>
                    )}
                    {mode === 'commission' && (
                        <div className="pb-3" style={{ borderBottom: '1px solid var(--cad-line)' }}>
                            <CommissionModePanel productName={product.name} />
                        </div>
                    )}
                    {partSelected ? (
                        <Inspector
                            part={partSelected}
                            spec={spec}
                            product={product}
                            status={status[partSelected.id]}
                            unit={spec.unitName}
                            scale={cumulativeScale(model, partSelected.id)}
                            cards={product.cards}
                            onSelect={(id) => selectPart(id, true)}
                            onFocus={() => setFocusCount((n) => n + 1)}
                            onIsolate={() => { setHidden(isolateParts(spec.assembly, [partSelected.id])); log(`Isolated ${partSelected.label}`); }}
                            onHide={() => { setHidden((h) => new Set([...h, partSelected.id])); selectPart(null); }}
                        />
                    ) : activeNode ? (
                        <div className="space-y-2">
                            <h3 className="font-bold text-[16px]">{activeNode.label}</h3>
                            <p className="text-[13px]">{partsUnder(activeNode).length} parts in this assembly, highlighted in the model.</p>
                            <ul className="text-[13px] space-y-0.5">
                                {partsUnder(activeNode).map((id) => (
                                    <li key={id}>
                                        <button type="button" className="underline underline-offset-2 text-left" onClick={() => selectPart(id, true)}>
                                            {partById.get(id)?.label ?? id}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : (
                        <div className="space-y-2 text-[13px]">
                            <h3 className="font-bold text-[16px]">{product.name}</h3>
                            <p>Select a part in the model or in the assembly tree to see what it is, what it is connected to and how it works.</p>
                            <p style={{ color: 'var(--cad-muted)' }}>{model.provenance}</p>
                            {view === 'environment' && <p>{spec.environment.description}</p>}
                        </div>
                    )}
                </aside>
            </div>

            {/* Operate: the educational simulation on the same model */}
            {operate && !fullscreen && (
                <div className="p-3 space-y-3 bg-surface text-fg" aria-label="Simulation">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-[16px]">{sim.title}</h3>
                        <Practice />
                    </div>
                    <p className="text-[13px] text-muted">{sim.disclaimer} A visual animation of an educational model is not a validated physical simulation.</p>
                    <ControlPanel controls={controls} act={act} />
                    <Readouts items={readouts} />
                    {mode === 'fault-finding' && <FaultPanel sim={sim} state={simState} setState={setSimState} selectedPartId={partSelected?.id ?? null} partName={(id) => partById.get(id)?.label ?? id} />}
                    {mode === 'optimise' && <OptimisePanel sim={sim} act={act} />}
                    <details className="card p-3" open>
                        <summary className="cursor-pointer font-semibold text-[14px]">Event history ({events.length})</summary>
                        {events.length ? (
                            <ol className="text-[13px] space-y-0.5 mt-2 max-h-[160px] overflow-y-auto">
                                {[...events].reverse().map((e, i) => (
                                    <li key={`${e.t}-${i}`} className={e.tone === 'bad' ? 'text-bad' : e.tone === 'warn' ? 'text-warn' : e.tone === 'good' ? 'text-good' : ''}>
                                        <span className="text-muted">{(e.t / 1000).toFixed(1)} s</span> {e.text}
                                    </li>
                                ))}
                            </ol>
                        ) : (
                            <p className="text-muted text-[13px] mt-2">Nothing has happened yet.</p>
                        )}
                    </details>
                </div>
            )}
            {!operate && !fullscreen && (
                <div className="p-3 bg-surface text-fg text-[13px] space-y-2">
                    <p>
                        <span className="font-semibold">How the parts act on each other:</span> {sim.relationships.join(' ')}
                    </p>
                    {model.omissions.length > 0 && (
                        <details>
                            <summary className="cursor-pointer font-semibold">Not represented in this model ({model.omissions.length})</summary>
                            <ul className="list-disc pl-5 mt-1 space-y-0.5">
                                {model.omissions.map((o) => (
                                    <li key={o}>{o}</li>
                                ))}
                            </ul>
                        </details>
                    )}
                </div>
            )}
        </section>
    );
}

export default CadWorkspace;
