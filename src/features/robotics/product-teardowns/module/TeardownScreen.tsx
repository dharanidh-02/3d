'use client';

import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { productProgress, recordInspected, recordTour } from './progress';
import { useTeardownProgress } from './useProgress';
import { SimulationWorkspace } from './SimulationWorkspace';
import { CadWorkspace } from './CadWorkspace';
import { layoutBlocks, projectBlocks } from './schematic';
import { currentStep, exitTour, nextStep, previousStep, startTour, tourProgress } from './tour';
import type { CardItem, Evidence, NodeView, ProductView, StepView, TeardownConfig, TourState, TreeIndex, ViewerAction, ViewerState } from './types';
import { ancestorIds, applyStepView, createViewerState, focusNodeId, isHighlighted, isVisible, reduceViewer } from './viewer';

/* ---------------- Small shared pieces ---------------- */

const EVIDENCE_TONE: Record<Evidence, string> = { Verified: 'bg-good-soft text-good', Inferred: 'bg-warn-soft text-warn', Generic: 'bg-sunk text-muted' };
const EVIDENCE_MEANING: Record<Evidence, string> = {
    Verified: 'Stated in the research or team documents.',
    Inferred: 'Derived from documented information; not stated directly.',
    Generic: 'General engineering knowledge; not established by the project research.',
};
const PRACTICE_MEANING = 'An invented value for practice. It is not a real industrial measurement.';
const STATUS_TONE = { neutral: 'bg-sunk text-muted', warn: 'bg-warn-soft text-warn', good: 'bg-good-soft text-good' };

function Chip({ e }: { e: Evidence }) {
    return (
        <span className={`chip cursor-help ${EVIDENCE_TONE[e]}`} title={EVIDENCE_MEANING[e]} aria-label={`${e}: ${EVIDENCE_MEANING[e]}`}>
            {e}
        </span>
    );
}

function PracticeChip() {
    return (
        <span className="chip cursor-help bg-stamp-soft text-stamp" title={PRACTICE_MEANING} aria-label={`Practice simulation: ${PRACTICE_MEANING}`}>
            Practice simulation
        </span>
    );
}

function Legend() {
    return (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-muted">Evidence:</span>
            {(['Verified', 'Inferred', 'Generic'] as Evidence[]).map((e) => (
                <span key={e} className="flex items-center gap-2">
                    <Chip e={e} />
                    <span className="text-muted">{EVIDENCE_MEANING[e].replace(/\.$/, '').toLowerCase()}</span>
                </span>
            ))}
        </div>
    );
}

function SourceLine({ sources }: { sources: string[] }) {
    if (!sources.length) return null;
    return <p className="text-muted text-[12px] mt-1">Source: {[...new Set(sources)].join('; ')}</p>;
}

function H2({ id, children }: { id: string; children: ReactNode }) {
    return (
        <h2 id={id} className="text-[13px] font-bold tracking-[0.08em] uppercase text-muted mb-3">
            {children}
        </h2>
    );
}

/* ---------------- State ---------------- */

type ScreenAction = ViewerAction | { type: 'apply-view'; view: StepView };

function buildTree(products: ProductView[]): TreeIndex {
    const byProduct = new Map(products.map((p) => [p.id, new Map(p.nodes.map((n) => [n.id, n]))]));
    return {
        hasProduct: (id) => byProduct.has(id),
        node: (pid, nid) => byProduct.get(pid)?.get(nid),
        allIds: (pid) => [...(byProduct.get(pid)?.keys() ?? [])],
    };
}

/* ---------------- Schematic view ---------------- */

const VIEW = { width: 560, height: 340 };
const FACE_FILL = ['var(--surface)', 'var(--sunk)', 'var(--line)'];

function Schematic({ product, tree, state, dispatch, notice }: { product: ProductView; tree: TreeIndex; state: ViewerState; dispatch: (a: ScreenAction) => void; notice: string }) {
    const byId = useMemo(() => new Map(product.nodes.map((n) => [n.id, n])), [product]);
    const focus = byId.get(focusNodeId(tree, state, product.rootId))!;
    const parts = focus.childIds.length ? focus.childIds.map((id) => byId.get(id)!).sort((a, b) => a.order - b.order) : [focus];
    const blocks = layoutBlocks(parts.map((p) => p.name)).map((b, i) => ({ ...b, id: parts[i].id }));
    const projection = projectBlocks(blocks, state.camera, state.explodeFactor, state.hiddenNodeIds, VIEW);
    const number: Record<string, number> = Object.fromEntries(parts.map((p, i) => [p.id, i + 1]));
    const path = [...ancestorIds(tree, product.id, focus.id), focus.id].map((id) => byId.get(id)!);
    const drag = useRef<{ x: number; y: number } | null>(null);

    // A part counts as marked when it, or anything inside it, is highlighted or selected.
    const marked = (n: NodeView): boolean => isHighlighted(state, n.id) || state.selectedNodeId === n.id || n.childIds.some((c) => marked(byId.get(c)!));
    const choose = (id: string) => dispatch({ type: 'select', nodeId: id });

    const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
        drag.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
        if (!drag.current) return;
        const dx = e.clientX - drag.current.x;
        const dy = e.clientY - drag.current.y;
        if (Math.abs(dx) + Math.abs(dy) < 4) return;
        drag.current = { x: e.clientX, y: e.clientY };
        dispatch({ type: 'rotate', azimuthDeltaDeg: dx * 0.6, elevationDeltaDeg: dy * 0.4 });
    };
    const endDrag = () => {
        drag.current = null;
    };

    return (
        <div className="space-y-3 min-w-0">
            <p className="card bg-sunk p-3 text-[13px]">{notice}</p>
            <nav aria-label="Level shown in the schematic" className="min-w-0">
                <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                    {path.map((n, i) => (
                        <li key={n.id} className="flex items-center gap-2 min-w-0">
                            {i > 0 && (
                                <span className="text-muted" aria-hidden>
                                    /
                                </span>
                            )}
                            {i < path.length - 1 ? (
                                <button type="button" className="text-accent underline underline-offset-2 text-left" onClick={() => choose(n.id)}>
                                    {n.name}
                                </button>
                            ) : (
                                <span className="font-semibold" aria-current="location">
                                    {n.name}
                                </span>
                            )}
                        </li>
                    ))}
                </ol>
            </nav>
            <div className="card overflow-hidden">
                <svg
                    viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
                    className="w-full max-w-[640px] mx-auto h-auto block cursor-grab touch-none"
                    role="group"
                    aria-label={`Schematic of ${focus.name}. ${projection.blocks.length} of ${blocks.length} parts shown.`}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={endDrag}
                    onPointerLeave={endDrag}
                >
                    {projection.blocks.map((b) => {
                        const n = byId.get(b.blockId)!;
                        const on = marked(n);
                        return (
                            <g
                                key={b.blockId}
                                role="button"
                                tabIndex={0}
                                aria-label={`${number[b.blockId]}. ${n.name}${n.childIds.length ? `, contains ${n.childIds.length} ${n.childIds.length === 1 ? 'part' : 'parts'}` : ''}`}
                                aria-pressed={on}
                                className="cursor-pointer outline-none focus-visible:[&>polygon]:stroke-[var(--accent)]"
                                onClick={() => choose(b.blockId)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        choose(b.blockId);
                                    }
                                }}
                            >
                                {b.faces.map((f, i) => (
                                    <polygon
                                        key={i}
                                        points={f.points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}
                                        fill={on ? 'var(--accent-soft)' : FACE_FILL[f.kind]}
                                        stroke={on ? 'var(--accent)' : 'var(--muted)'}
                                        strokeWidth={on ? 2 : 1}
                                        strokeLinejoin="round"
                                    />
                                ))}
                                <title>{n.name}</title>
                            </g>
                        );
                    })}
                    {projection.blocks.map((b) => {
                        const on = marked(byId.get(b.blockId)!);
                        return (
                            <g key={`n-${b.blockId}`} pointerEvents="none" aria-hidden>
                                <circle cx={b.x} cy={b.y} r={12} fill={on ? 'var(--accent)' : 'var(--surface)'} stroke={on ? 'var(--accent)' : 'var(--fg)'} strokeWidth={1.5} />
                                <text x={b.x} y={b.y + 1} textAnchor="middle" dominantBaseline="middle" fontSize={13} fontWeight={800} fill={on ? 'var(--on-accent)' : 'var(--fg)'}>
                                    {number[b.blockId]}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </div>
            <ul className="flex flex-wrap gap-2" aria-label="Parts in the schematic">
                {parts.map((p) => (
                    <li key={p.id}>
                        <button
                            type="button"
                            aria-pressed={marked(p)}
                            className={`chip text-left ${marked(p) ? 'bg-accent-soft text-accent' : isVisible(state, p.id) ? 'bg-sunk text-muted' : 'bg-sunk text-muted line-through'}`}
                            onClick={() => choose(p.id)}
                        >
                            {number[p.id]}. {p.name}
                            {p.childIds.length ? ` (${p.childIds.length})` : ''}
                        </button>
                    </li>
                ))}
            </ul>
            <p className="text-muted text-[12px]">
                Select a numbered block or a name to choose that part. A part with a number in brackets contains parts of its own: choosing it opens that level. Drag the drawing, or use the
                view controls, to turn it.
            </p>
        </div>
    );
}

/* ---------------- Hierarchy ---------------- */

function TreeItem({ node, byId, state, dispatch }: { node: NodeView; byId: Map<string, NodeView>; state: ViewerState; dispatch: (a: ScreenAction) => void }) {
    const children = node.childIds.map((id) => byId.get(id)!).sort((a, b) => a.order - b.order);
    const visible = isVisible(state, node.id);
    const selected = state.selectedNodeId === node.id;
    const highlighted = !selected && isHighlighted(state, node.id);
    return (
        <li>
            <div className={`flex items-center gap-2 py-1 px-1 rounded-sm ${selected ? 'bg-accent-soft' : highlighted ? 'bg-sunk' : ''}`}>
                {node.parentId && <input type="checkbox" checked={visible} onChange={() => dispatch({ type: 'toggle-visibility', nodeId: node.id })} aria-label={`Show ${node.name}`} className="shrink-0" />}
                <button
                    type="button"
                    onClick={() => dispatch({ type: 'select', nodeId: node.id })}
                    aria-current={selected ? 'true' : undefined}
                    className={`text-left text-[14px] min-w-0 ${visible ? '' : 'text-muted line-through'} ${selected || highlighted ? 'font-semibold' : ''}`}
                >
                    {node.name}
                    <span className="text-muted text-[11px] ml-2 font-normal">{node.kindLabel}</span>
                </button>
            </div>
            {children.length > 0 && (
                <ul className="pl-4 border-l border-line ml-2">
                    {children.map((c) => (
                        <TreeItem key={c.id} node={c} byId={byId} state={state} dispatch={dispatch} />
                    ))}
                </ul>
            )}
        </li>
    );
}

/* ---------------- Information card ---------------- */

function ItemText({ item, dispatch }: { item: CardItem; dispatch: (a: ScreenAction) => void }) {
    return (
        <>
            {item.nodeId ? (
                <button type="button" className="text-accent underline text-left" onClick={() => dispatch({ type: 'select', nodeId: item.nodeId! })}>
                    {item.text}
                </button>
            ) : (
                item.text
            )}
            {item.evidence && (
                <>
                    {' '}
                    <Chip e={item.evidence} />
                </>
            )}
            {item.practice && (
                <>
                    {' '}
                    <PracticeChip />
                </>
            )}
        </>
    );
}

function InfoCard({ product, node, dispatch, path }: { product: ProductView; node: NodeView; dispatch: (a: ScreenAction) => void; path: NodeView[] }) {
    const card = product.cards[node.id];
    return (
        <div className="card p-5 min-w-0" aria-live="polite">
            <div className="text-muted text-[12px]">{path.map((p) => p.name).join(' › ')}</div>
            <div className="flex flex-wrap items-center gap-2 mt-1">
                <h3 className="font-bold text-[18px] leading-tight">{node.name}</h3>
                <span className="chip bg-sunk text-muted">{node.kindLabel}</span>
                {node.status && <span className={`chip ${STATUS_TONE[node.status.tone]}`}>{node.status.label}</span>}
                <Chip e={node.evidence} />
            </div>
            {node.note && <p className="text-[13px] mt-2 card bg-warn-soft p-2">{node.note}</p>}
            {card?.sections.map((s) => (
                <div key={s.title} className="mt-4">
                    <h4 className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted mb-1">{s.title}</h4>
                    {s.text && <p className="text-[14px]">{s.text}</p>}
                    {s.items && s.items.length > 0 && (
                        <ul className="list-disc pl-5 text-[14px] space-y-1">
                            {s.items.map((it, i) => (
                                <li key={`${it.text}-${i}`}>
                                    <ItemText item={it} dispatch={dispatch} />
                                </li>
                            ))}
                        </ul>
                    )}
                    {s.groups?.map((g) => (
                        <div key={g.title} className="mb-2">
                            <div className="text-[13px] font-semibold">{g.title}</div>
                            <ul className="list-disc pl-5 text-[14px]">
                                {g.items.map((it, i) => (
                                    <li key={`${it.text}-${i}`}>
                                        <ItemText item={it} dispatch={dispatch} />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            ))}
            {card && <SourceLine sources={card.sources} />}
            {card && card.links.length > 0 && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
                    {card.links.map((l) => (
                        <Link key={l.href} href={l.href} className="text-accent underline text-[13px] font-semibold">
                            {l.label}
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ---------------- Screen ---------------- */

export interface TeardownScreenProps {
    config: TeardownConfig;
    /** The shell's current mode: 'learn' puts the guided tour first, anything else is free exploration. */
    mode: string;
    /** From a link such as ?product=…&node=…, applied until the learner acts. */
    linkedProductId?: string | null;
    linkedNodeId?: string | null;
    onTopic?: (topic: string | null) => void;
    /** Renders a real 3D model when the product has one. */
    renderModel?: (args: { productId: string; state: ViewerState; onSelect: (nodeId: string) => void }) => ReactNode;
    /** Switches the shell mode (the engineering workspace's Explore and Operate buttons). */
    onModeChange?: (mode: string) => void;
}

export function TeardownScreen({ config, mode, linkedProductId, linkedNodeId, onTopic, renderModel, onModeChange }: TeardownScreenProps) {
    const { labels, products } = config;
    const tree = useMemo(() => buildTree(products), [products]);
    const reduceScreen = (s: ViewerState, a: ScreenAction): ViewerState => {
        try {
            return a.type === 'apply-view' ? applyStepView(tree, s, a.view) : reduceViewer(tree, s, a);
        } catch {
            // An invalid action (a node that is not in the product) leaves the view unchanged.
            return s;
        }
    };
    const [stored, baseDispatch] = useReducer(reduceScreen, products[0].id, createViewerState);
    const [linkUsed, setLinkUsed] = useState(false);
    const [workspaceOpen, setWorkspaceOpen] = useState<boolean>(false);
    const linkedProduct = !linkUsed && linkedProductId ? products.find((p) => p.id === linkedProductId) : undefined;
    const isWorkspaceActive = workspaceOpen || Boolean(linkedProduct);
    const linkedState = (() => {
        if (!linkedProduct) return null;
        const base = createViewerState(linkedProduct.id);
        return linkedNodeId && tree.node(linkedProduct.id, linkedNodeId) ? reduceScreen(base, { type: 'select', nodeId: linkedNodeId }) : base;
    })();
    const state = linkedState ?? stored;
    const [tour, setTour] = useState<TourState | null>(null);
    const [simCommand, setSimCommand] = useState<{ seq: number; reset: boolean; actions: [string, (boolean | number | string)?][] } | null>(null);
    const { progress, update, reset } = useTeardownProgress(config.progressKey);

    const product = products.find((p) => p.id === state.productId)!;
    const byId = useMemo(() => new Map(product.nodes.map((n) => [n.id, n])), [product]);
    const root = byId.get(product.rootId)!;
    const selected = (state.selectedNodeId && byId.get(state.selectedNodeId)) || root;
    const selectedPath = [...ancestorIds(tree, product.id, selected.id), selected.id].map((id) => byId.get(id)!);
    const step = tour ? currentStep(product.tour, tour) : null;
    const stepInfo = tour ? tourProgress(product.tour, tour) : null;
    const counts = productProgress(progress, product.id, product.nodes.map((n) => n.id));
    const learn = mode === 'learn';

    const dispatch = (action: ScreenAction) => {
        if (linkedState) {
            // The deep link opened the workspace; keep it open once the link is consumed.
            setLinkUsed(true);
            setWorkspaceOpen(true);
            baseDispatch({ type: 'load-product', productId: linkedState.productId });
            if (linkedState.selectedNodeId) baseDispatch({ type: 'select', nodeId: linkedState.selectedNodeId });
        }
        baseDispatch(action);
        if (action.type === 'select' && byId.has(action.nodeId)) update((p) => recordInspected(p, product.id, action.nodeId));
    };

    // The tutor follows the part being read.
    const topic = selected.id === root.id ? product.tutorTopic : selected.name;
    useEffect(() => {
        onTopic?.(topic);
    }, [onTopic, topic]);
    useEffect(() => () => onTopic?.(null), [onTopic]);

    const switchProduct = (id: string) => {
        dispatch({ type: 'load-product', productId: id });
        setTour(null);
        setWorkspaceOpen(true);
    };
    const backToSelection = () => {
        setLinkUsed(true);
        setWorkspaceOpen(false);
        setTour(null);
    };
    const applyTour = (next: TourState) => {
        setTour(next);
        const s = currentStep(product.tour, next);
        if (s && next.active) dispatch({ type: 'apply-view', view: s.view });
        if (s && next.active && (s.simActions || s.simReset)) setSimCommand((c) => ({ seq: (c?.seq ?? 0) + 1, reset: !!s.simReset, actions: s.simActions ?? [] }));
        if (next.completed) update((p) => recordTour(p, product.id));
    };
    const exit = () => {
        if (tour) setTour(exitTour(tour));
    };

    const tourCard = (
        <section aria-labelledby="td-tour">
            <H2 id="td-tour">{labels.tour}</H2>
            <div className={`card p-5 ${learn ? 'border-accent' : ''}`}>
                {!tour?.active || !step || !stepInfo ? (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                            <p className="text-[14px] font-semibold">
                                {product.tour.title}: {product.tour.steps.length} steps
                            </p>
                            <p className="text-muted text-[13px]">{product.tour.steps.map((s) => s.stage).filter((v, i, a) => a.indexOf(v) === i).join(', ')}</p>
                            {counts.tourCompleted && <p className="text-[13px] mt-1 text-good font-semibold">Finished in this browser.</p>}
                        </div>
                        <button type="button" className="btn btn-primary self-start" onClick={() => applyTour(startTour(product.tour))}>
                            {tour ? 'Restart tour' : 'Start tour'}
                        </button>
                    </div>
                ) : (
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-muted text-[12px] font-semibold">
                                Step {stepInfo.step} of {stepInfo.total}
                            </span>
                            <span className="chip bg-accent-soft text-accent">{step.stage}</span>
                        </div>
                        <ol className="flex gap-1 mt-2" aria-label="Tour steps">
                            {product.tour.steps.map((s, i) => (
                                <li key={s.id} className={`h-1.5 flex-1 rounded-sm ${i <= tour.index ? 'bg-accent' : 'bg-sunk'}`} title={`${i + 1}. ${s.title}`}>
                                    <span className="sr-only">
                                        Step {i + 1}: {s.title}
                                        {i === tour.index ? ' (current)' : ''}
                                    </span>
                                </li>
                            ))}
                        </ol>
                        <div className="flex flex-wrap items-center gap-2 mt-3">
                            <h3 className="font-bold text-[18px]">{step.title}</h3>
                            <Chip e={step.evidence} />
                        </div>
                        <p className="text-[14px] mt-2">{step.explanation}</p>
                        <p className="text-[13px] mt-2">
                            <span className="font-semibold">Learning objective:</span> {step.objective}
                        </p>
                        <SourceLine sources={step.sources} />
                        {tour.completed && <p className="text-[13px] mt-2 font-semibold text-good">Tour finished. It is recorded in this browser.</p>}
                        <div className="flex flex-wrap gap-2 mt-4">
                            <button type="button" className="btn btn-sm" disabled={stepInfo.isFirst} onClick={() => applyTour(previousStep(product.tour, tour))}>
                                Previous
                            </button>
                            <button type="button" className="btn btn-sm btn-primary" disabled={stepInfo.isLast && tour.completed} onClick={() => applyTour(nextStep(product.tour, tour))}>
                                {stepInfo.isLast ? 'Finish' : 'Next'}
                            </button>
                            <button type="button" className="btn btn-sm" onClick={() => applyTour(startTour(product.tour))}>
                                Restart
                            </button>
                            <button type="button" className="btn btn-sm" onClick={exit}>
                                Exit tour
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );

    const hasModel = product.asset.available && !!renderModel;
    const has3D = !hasModel && !!product.model && !!product.simulation;
    const hasCad = has3D && !!product.cad;

    if (!isWorkspaceActive) {
        return (
            <div className="space-y-4">
                <header className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-[24px] font-extrabold leading-tight">{labels.title}</h1>
                        <p className="text-muted text-[14px] max-w-[760px] mt-0.5">{labels.intro}</p>
                    </div>
                    <Legend />
                </header>

                <section aria-labelledby="td-catalogue">
                    <h2 id="td-catalogue" className="sr-only">{labels.catalogue}</h2>
                    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                        {products.slice(0, 6).map((p) => {
                            const title = p.card?.title ?? p.name;
                            const img = p.card?.image;
                            const desc = p.card?.summary ?? p.category;
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => switchProduct(p.id)}
                                    className="card card-hover text-left overflow-hidden flex flex-col h-full p-0"
                                >
                                    <div className="relative w-full aspect-[16/10] bg-sunk overflow-hidden border-b border-line">
                                        {img && (
                                            // The module keeps a narrow import list (see the sector-neutrality test), so a plain img is used for these static pictures.
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={img} alt={`${title} (illustration)`} loading="lazy" className="w-full h-full object-cover" />
                                        )}
                                        {img && p.card?.imageNote && (
                                            <span className="absolute left-2 bottom-2 chip bg-surface text-muted text-[10.5px]" title={p.card.imageNote}>
                                                Illustration
                                            </span>
                                        )}
                                    </div>
                                    <div className="p-4 flex flex-col flex-1 justify-between gap-2">
                                        <div>
                                            <div className="flex flex-wrap items-center justify-between gap-1 text-[11.5px] text-muted font-semibold">
                                                <span>{labels.productNumber(p.order)}</span>
                                                <span>{p.category}</span>
                                            </div>
                                            <h3 className="font-bold text-[16px] leading-snug mt-1">{title}</h3>
                                            <p className="text-muted text-[13px] mt-1 line-clamp-2">{desc}</p>
                                        </div>
                                        <div className="flex items-center justify-between pt-2 border-t border-line text-[12px]">
                                            <span className="text-muted">
                                                {p.nodes.length} parts · {p.tour.steps.length} steps
                                            </span>
                                            <span className="font-semibold text-accent">Open workspace →</span>
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    {products.find((p) => p.card?.imageNote)?.card?.imageNote && <p className="text-[12px] text-muted mt-2">Pictures: {products.find((p) => p.card?.imageNote)!.card!.imageNote}</p>}
                </section>
            </div>
        );
    }


    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 card px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <button type="button" className="btn btn-sm" onClick={backToSelection}>
                        ← All 6 products
                    </button>
                    <h1 className="text-[18px] font-extrabold leading-tight truncate">
                        {product.card?.title ?? product.name}
                    </h1>
                    <span className="chip bg-sunk text-muted text-[11px]">{product.category}</span>
                    {product.cad && (
                        <span className="chip bg-sunk text-muted text-[11px]">{product.cad.provenanceLabel}</span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <label htmlFor="td-quick-switch" className="sr-only">Switch product</label>
                    <select
                        id="td-quick-switch"
                        value={product.id}
                        onChange={(e) => switchProduct(e.target.value)}
                        className="rounded-lg border border-line bg-sunk px-2 py-1 text-[12px]"
                    >
                        {products.slice(0, 6).map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.card?.title ?? p.name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {learn && tourCard}

            {/* Workspace */}
            <section aria-labelledby="td-workspace">
                <h2 id="td-workspace" className="sr-only">{labels.workspace(product.name)}</h2>
                {hasCad ? (
                    <div className="space-y-2 min-w-0">
                        <CadWorkspace key={product.id} product={product} tree={tree} state={state} dispatch={dispatch} mode={mode} onModeChange={onModeChange} simCommand={simCommand} />
                    </div>
                ) : (
                    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
                        <div className="card p-4 min-w-0 space-y-3">
                            {hasModel ? (
                                renderModel!({ productId: product.id, state, onSelect: (nodeId) => dispatch({ type: 'select', nodeId }) })
                            ) : (
                                <>
                                    <details className="card bg-warn-soft p-3 text-[14px]">
                                        <summary className="cursor-pointer font-semibold">{product.asset.missingTitle}</summary>
                                        <ul className="list-disc pl-5 mt-2 space-y-1">
                                            {product.asset.requirements.map((r) => (
                                                <li key={r}>{r}</li>
                                            ))}
                                        </ul>
                                        <p className="text-muted text-[12px] mt-2">{product.asset.statusLine}</p>
                                    </details>
                                    {has3D ? (
                                        <SimulationWorkspace key={product.id} product={product} tree={tree} state={state} dispatch={dispatch} mode={mode} simCommand={simCommand} />
                                    ) : (
                                        <Schematic product={product} tree={tree} state={state} dispatch={dispatch} notice={labels.schematicNotice} />
                                    )}
                                </>
                            )}
                        </div>
                        <div className="space-y-4 min-w-0">
                            <div className="card p-4">
                                <div className="text-[13px] font-semibold mb-2">View</div>
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: -30, elevationDeltaDeg: 0 })}>
                                        Rotate left
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: 30, elevationDeltaDeg: 0 })}>
                                        Rotate right
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: 0, elevationDeltaDeg: 15 })}>
                                        Tilt up
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: 0, elevationDeltaDeg: -15 })}>
                                        Tilt down
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'zoom', factor: 1.25 })}>
                                        Zoom in
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'zoom', factor: 0.8 })}>
                                        Zoom out
                                    </button>
                                </div>
                                <button type="button" className="btn btn-sm w-full mt-2" onClick={() => dispatch({ type: 'reset-camera' })}>
                                    Reset view
                                </button>
                                <p className="text-muted text-[12px] mt-2">
                                    {hasModel || has3D ? 'These act on the 3D model.' : 'These act on the schematic drawing.'} Turn {Math.round(state.camera.azimuthDeg)}°, tilt {Math.round(state.camera.elevationDeg)}°, zoom{' '}
                                    {(3 / state.camera.distance).toFixed(2)}×.
                                </p>
                            </div>
                            <div className="card p-4">
                                <div className="text-[13px] font-semibold mb-2">Exploded view</div>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" aria-pressed={state.explodeFactor === 0} className={`btn btn-sm ${state.explodeFactor === 0 ? 'btn-primary' : ''}`} onClick={() => dispatch({ type: 'assemble' })}>
                                        Assembled
                                    </button>
                                    <button type="button" aria-pressed={state.explodeFactor === 1} className={`btn btn-sm ${state.explodeFactor === 1 ? 'btn-primary' : ''}`} onClick={() => dispatch({ type: 'explode' })}>
                                        Exploded
                                    </button>
                                </div>
                                <label className="block mt-3 text-[13px]">
                                    Separation {Math.round(state.explodeFactor * 100)}%
                                    <input
                                        type="range"
                                        min={0}
                                        max={100}
                                        step={5}
                                        value={Math.round(state.explodeFactor * 100)}
                                        onChange={(e) => dispatch({ type: 'set-explode-factor', factor: Number(e.target.value) / 100 })}
                                        className="w-full"
                                    />
                                </label>
                            </div>
                            <div className="card p-4">
                                <div className="text-[13px] font-semibold mb-2">Parts shown</div>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'isolate', nodeId: selected.id })} disabled={!state.selectedNodeId}>
                                        Isolate selected
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'show-all' })} disabled={!state.hiddenNodeIds.length}>
                                        Show all
                                    </button>
                                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'reset-assembly' })}>
                                        Reset
                                    </button>
                                </div>
                                <p className="text-muted text-[12px] mt-2">
                                    {state.hiddenNodeIds.length} of {product.nodes.length - 1} parts hidden.{!state.selectedNodeId ? ' Select a part to isolate it.' : ''}
                                </p>
                            </div>
                        </div>
                    </div>
                )}
            </section>

            {/* Hierarchy and information */}
            <section aria-labelledby="td-hierarchy">
                <H2 id="td-hierarchy">
                    {labels.hierarchy} and {labels.info.toLowerCase()}
                </H2>
                <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
                    <div className="card p-4 min-w-0 overflow-x-auto">
                        <div className="text-[13px] font-semibold mb-2">
                            {labels.hierarchy} ({product.nodes.length} nodes)
                        </div>
                        <ul>
                            <TreeItem node={root} byId={byId} state={state} dispatch={dispatch} />
                        </ul>
                    </div>
                    <InfoCard product={product} node={selected} dispatch={dispatch} path={selectedPath} />
                </div>
            </section>

            {!learn && tourCard}

            {/* Key concepts */}
            {product.concepts.length > 0 && (
                <section aria-labelledby="td-concepts">
                    <H2 id="td-concepts">{labels.concepts}</H2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {product.concepts.map((c) => (
                            <div key={c.id} className="card p-4 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="font-bold text-[15px] leading-tight">{c.title}</h3>
                                    <Chip e={c.evidence} />
                                </div>
                                <p className="text-[14px] mt-2">{c.body}</p>
                                <SourceLine sources={c.sources} />
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Overview */}
            <section aria-labelledby="td-overview">
                <H2 id="td-overview">{labels.overview}</H2>
                <div className="card p-5">
                    <dl className="space-y-4">
                        {product.overview.map((f) => (
                            <div key={f.label} className="min-w-0">
                                <dt className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-muted">
                                    {f.label} <Chip e={f.evidence} />
                                </dt>
                                <dd className="text-[14px] mt-1">
                                    {f.value === null || (Array.isArray(f.value) && !f.value.length) ? (
                                        <span className="text-muted">Public information insufficient to verify this detail.</span>
                                    ) : Array.isArray(f.value) ? (
                                        <ul className="list-disc pl-5 space-y-0.5">
                                            {f.value.map((v) => (
                                                <li key={v}>{v}</li>
                                            ))}
                                        </ul>
                                    ) : (
                                        f.value
                                    )}
                                </dd>
                                <SourceLine sources={f.sources} />
                            </div>
                        ))}
                    </dl>
                    <SourceLine sources={product.sources} />
                </div>
            </section>

            {/* Read-only operating and fault notes */}
            {product.readOnly.length > 0 && (
                <section aria-labelledby="td-readonly">
                    <H2 id="td-readonly">{labels.readOnly}</H2>
                    <div className="space-y-3">
                        {product.readOnly.map((r) => (
                            <details key={r.title} className="card p-4">
                                <summary className="cursor-pointer font-semibold text-[14px]">
                                    {r.title} ({r.items.length})
                                </summary>
                                <div className="flex flex-wrap items-center gap-2 mt-2 text-[13px] text-muted">
                                    <Chip e={r.evidence} /> {r.reason}
                                </div>
                                {r.items.length ? (
                                    <ol className="list-decimal pl-5 text-[14px] space-y-1 mt-2">
                                        {r.items.map((c) => (
                                            <li key={c}>{c}</li>
                                        ))}
                                    </ol>
                                ) : (
                                    <p className="text-[14px] mt-2">Public information insufficient to verify this detail.</p>
                                )}
                            </details>
                        ))}
                    </div>
                </section>
            )}

            {/* Progress */}
            <section aria-labelledby="td-progress">
                <H2 id="td-progress">{labels.progress}</H2>
                <div className="card p-5">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="text-[14px]">
                            <span className="font-semibold">{product.name}:</span> {counts.inspected} of {counts.total} parts opened, tour {counts.tourCompleted ? 'finished' : 'not finished'}.
                        </div>
                        <div className="text-[14px]">
                            <span className="font-semibold">All products:</span> {progress.toursCompleted.filter((id) => products.some((p) => p.id === id)).length} of {products.length} tours finished.
                        </div>
                    </div>
                    <div className="flex flex-col gap-2 mt-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-muted text-[12px]">{labels.progressNote}</p>
                        <button type="button" className="btn btn-sm self-start" onClick={reset} disabled={!progress.inspected.length && !progress.toursCompleted.length}>
                            Clear this record
                        </button>
                    </div>
                </div>
            </section>

            {/* Related */}
            <section aria-labelledby="td-related">
                <H2 id="td-related">{labels.related}</H2>
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {product.related.map((m) => (
                        <li key={m.id}>
                            {m.available && m.href ? (
                                <Link href={m.href} className="card card-hover p-4 flex flex-col gap-2 h-full">
                                    <span className="font-bold text-[15px] leading-tight">{m.label}</span>
                                    <span className="chip self-start bg-good-soft text-good">Available</span>
                                </Link>
                            ) : (
                                <div className="card p-4 flex flex-col gap-2 h-full opacity-80" aria-disabled="true">
                                    <span className="font-bold text-[15px] leading-tight">{m.label}</span>
                                    <span className="chip self-start bg-sunk text-muted">Coming Soon</span>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
