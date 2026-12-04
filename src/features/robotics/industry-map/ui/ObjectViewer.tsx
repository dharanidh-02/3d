'use client';

import { useMemo, useReducer, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { EvidenceChip } from '../../ui/evidence';
import { layoutBlocks, projectBlocks } from '../engine/blockModel';
import { createObjectView, hiddenPartIds, objectViewReducer } from '../engine/objectView';
import { partHref } from '../engine/hrefs';
import { getFactoryObject, getInteractionAvailability, type InteractionAvailability, type ModelPart } from '../queries/factory';

const VIEW = { width: 560, height: 340 };
const FACE_FILL = ['var(--surface)', 'var(--sunk)', 'var(--line)'];

function ControlButton({ a, label, onClick, pressed }: { a: InteractionAvailability; label: string; onClick: () => void; pressed?: boolean }) {
    return (
        <button type="button" className={`btn btn-sm ${pressed ? 'btn-primary' : ''}`} disabled={!a.available} aria-pressed={pressed} title={a.available ? a.does : a.reason} onClick={onClick}>
            {label}
        </button>
    );
}

/**
 * Interactive block model of one factory object, with the 13 research interactions.
 * V, R, Z, I, E and In act on the model. C, Co, D, Rp, T, S and Tr open the module that carries
 * them out. An interaction the research does not list for the object, or that no built module
 * supports, is disabled and says why.
 */
export function ObjectViewer({ objectKey, objectId, title, parts, onOpenSceneNode }: { objectKey: string; objectId: string; title: string; parts: ModelPart[]; onOpenSceneNode?: (nodeId: string) => void }) {
    const object = getFactoryObject(objectId);
    const blocks = useMemo(() => layoutBlocks(parts.map((p) => p.label)), [parts]);
    const availability = useMemo(() => getInteractionAvailability(objectId, parts.length), [objectId, parts.length]);
    const by = (code: string) => availability.find((a) => a.code === code)!;
    const [state, dispatch] = useReducer(objectViewReducer, null, () =>
        createObjectView(
            objectKey,
            blocks.map((b) => b.id),
            object?.interactions ?? [],
        ),
    );
    const camera = state.base.camera;
    const projection = useMemo(() => projectBlocks(blocks, camera, state.base.explodeFactor, hiddenPartIds(state), VIEW), [blocks, camera, state]);
    const drag = useRef<{ x: number; y: number } | null>(null);
    const canRotate = by('R').available;
    const selectedIndex = state.selectedPartId ? blocks.findIndex((b) => b.id === state.selectedPartId) : -1;
    const selectedPart = selectedIndex >= 0 ? parts[selectedIndex] : null;
    const moduleActions = availability.filter((a) => a.handledBy === 'module');
    const explodePercent = Math.round(state.base.explodeFactor * 100);
    const partNumber: Record<string, number> = Object.fromEntries(blocks.map((b, i) => [b.id, i + 1]));

    const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
        if (!canRotate) return;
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

    if (!object || !parts.length) return <p className="text-muted text-[14px]">No model can be drawn for this item.</p>;

    return (
        <div className="space-y-3">
            <p className="card bg-sunk p-3 text-[13px]">
                Block model drawn by the platform. No 3D asset exists for this object, so each block stands for one listed part. Shapes, sizes and positions are a schematic, not the real
                equipment.
            </p>
            <div className="card overflow-hidden">
                <svg
                    viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
                    className={`w-full max-w-[640px] mx-auto h-auto block ${canRotate ? 'cursor-grab touch-none' : ''}`}
                    role="group"
                    aria-label={`Block model of ${title}. ${projection.blocks.length} of ${blocks.length} parts shown.`}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={endDrag}
                    onPointerLeave={endDrag}
                >
                    {projection.blocks.map((b) => {
                        const selected = b.blockId === state.selectedPartId;
                        return (
                            <g
                                key={b.blockId}
                                role="button"
                                tabIndex={0}
                                aria-label={b.label}
                                aria-pressed={selected}
                                className="cursor-pointer outline-none focus-visible:[&>polygon]:stroke-[var(--accent)]"
                                onClick={() => dispatch({ type: 'select-part', partId: selected ? null : b.blockId })}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        dispatch({ type: 'select-part', partId: selected ? null : b.blockId });
                                    }
                                }}
                            >
                                {b.faces.map((f, i) => (
                                    <polygon
                                        key={i}
                                        points={f.points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}
                                        fill={selected ? 'var(--accent-soft)' : FACE_FILL[f.kind]}
                                        stroke={selected ? 'var(--accent)' : 'var(--muted)'}
                                        strokeWidth={selected ? 2 : 1}
                                        strokeLinejoin="round"
                                    />
                                ))}
                                <title>{b.label}</title>
                            </g>
                        );
                    })}
                    {projection.blocks.map((b) => {
                        const selected = b.blockId === state.selectedPartId;
                        return (
                            <g key={`n-${b.blockId}`} pointerEvents="none" aria-hidden>
                                <circle cx={b.x} cy={b.y} r={12} fill={selected ? 'var(--accent)' : 'var(--surface)'} stroke={selected ? 'var(--accent)' : 'var(--fg)'} strokeWidth={1.5} />
                                <text x={b.x} y={b.y + 1} textAnchor="middle" dominantBaseline="middle" fontSize={13} fontWeight={800} fill={selected ? 'var(--on-accent)' : 'var(--fg)'}>
                                    {partNumber[b.blockId]}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </div>
            <p className="text-muted text-[12px]">{canRotate ? 'Each numbered block is one part in the list below. Select a block or a part name to choose it. Drag the model, or use the buttons, to rotate it.' : 'Each numbered block is one part in the list below. Select a block or a part name to choose it.'}</p>

            <div className="space-y-3" role="group" aria-label={`Interactions for ${object.object}`}>
                <div>
                    <h5 className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted mb-2">On this model</h5>
                    <div className="flex flex-wrap gap-2">
                        <ControlButton a={by('V')} label="V View (reset)" onClick={() => dispatch({ type: 'view' })} />
                        <ControlButton a={by('R')} label="R Left" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: -30, elevationDeltaDeg: 0 })} />
                        <ControlButton a={by('R')} label="R Right" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: 30, elevationDeltaDeg: 0 })} />
                        <ControlButton a={by('R')} label="R Up" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: 0, elevationDeltaDeg: 15 })} />
                        <ControlButton a={by('R')} label="R Down" onClick={() => dispatch({ type: 'rotate', azimuthDeltaDeg: 0, elevationDeltaDeg: -15 })} />
                        <ControlButton a={by('Z')} label="Z Zoom in" onClick={() => dispatch({ type: 'zoom', factor: 1.25 })} />
                        <ControlButton a={by('Z')} label="Z Zoom out" onClick={() => dispatch({ type: 'zoom', factor: 0.8 })} />
                        <ControlButton a={by('I')} label={state.isolated ? 'I Show all parts' : 'I Isolate selected'} pressed={state.isolated} onClick={() => dispatch({ type: state.isolated ? 'show-all' : 'isolate' })} />
                        <ControlButton
                            a={by('E')}
                            label={explodePercent > 0 ? 'E Assemble' : 'E Explode'}
                            pressed={explodePercent > 0}
                            onClick={() => dispatch({ type: 'set-explode', factor: explodePercent > 0 ? 0 : 1 })}
                        />
                        <ControlButton a={by('In')} label={state.inspecting ? 'In Close inspection' : 'In Inspect'} pressed={state.inspecting} onClick={() => dispatch({ type: 'inspect', on: !state.inspecting })} />
                    </div>
                    {by('E').available && (
                        <label className="mt-3 flex flex-wrap items-center gap-3 text-[13px]">
                            <span className="font-semibold">Explode amount</span>
                            <input type="range" min={0} max={100} step={5} value={explodePercent} onChange={(e) => dispatch({ type: 'set-explode', factor: Number(e.target.value) / 100 })} className="w-[180px] max-w-full" />
                            <span className="text-muted">{explodePercent}%</span>
                        </label>
                    )}
                    {state.refusal && (
                        <p className="mt-2 text-[13px] text-warn" role="status">
                            {state.refusal}
                        </p>
                    )}
                    <ul className="mt-2 text-muted text-[12px] space-y-0.5">
                        {availability
                            .filter((a) => a.handledBy === 'viewer' && !a.available)
                            .map((a) => (
                                <li key={a.code}>
                                    {a.code} {a.name} is off: {a.reason}
                                </li>
                            ))}
                    </ul>
                </div>

                <div>
                    <h5 className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted mb-2">Hands-on, in another module</h5>
                    <ul className="grid gap-2 sm:grid-cols-2">
                        {moduleActions.map((a) => (
                            <li key={a.code} className="card p-3 text-[13px] min-w-0">
                                <div className="font-semibold">
                                    {a.code} {a.name}
                                </div>
                                {a.available && a.route ? (
                                    <>
                                        <p className="text-muted mt-1">{a.route.what}</p>
                                        <Link href={a.route.href} className="text-accent underline font-semibold inline-block mt-1">
                                            Open {a.route.module.name}
                                        </Link>
                                    </>
                                ) : (
                                    <p className="text-muted mt-1">Not available. {a.reason}</p>
                                )}
                            </li>
                        ))}
                    </ul>
                    <p className="text-muted text-[12px] mt-2 flex flex-wrap items-center gap-2">
                        <EvidenceChip label="Verified" /> Which interactions an object has (research §7 object table, p. {object.page}).
                        <EvidenceChip label="Inferred" /> Which module carries one out.
                    </p>
                </div>
            </div>

            <div>
                <h5 className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted mb-2">Parts in this model</h5>
                <ul className="flex flex-wrap gap-2">
                    {blocks.map((b) => (
                        <li key={b.id}>
                            <button type="button" aria-pressed={b.id === state.selectedPartId} className={`chip ${b.id === state.selectedPartId ? 'bg-accent-soft text-accent' : 'bg-sunk text-muted'}`} onClick={() => dispatch({ type: 'select-part', partId: b.id === state.selectedPartId ? null : b.id })}>
                                {partNumber[b.id]}. {b.label}
                            </button>
                        </li>
                    ))}
                </ul>
            </div>

            {state.inspecting && (
                <div className="card bg-sunk p-4" role="region" aria-label="Inspection">
                    {selectedPart ? (
                        <>
                            <div className="font-bold text-[15px]">{selectedPart.label}</div>
                            <p className="text-[14px] mt-1">{selectedPart.detail}</p>
                            <p className="text-muted text-[12px] mt-1">From: {selectedPart.origin}</p>
                            <div className="mt-2 flex flex-wrap gap-3 text-[13px]">
                                {selectedPart.sceneNodeId && onOpenSceneNode && (
                                    <button type="button" className="text-accent underline font-semibold" onClick={() => onOpenSceneNode(selectedPart.sceneNodeId!)}>
                                        Drill down into {selectedPart.label}
                                    </button>
                                )}
                                {selectedPart.partId && (
                                    <Link href={partHref(selectedPart.partId)} className="text-accent underline font-semibold">
                                        Open in Parts Explorer
                                    </Link>
                                )}
                            </div>
                        </>
                    ) : (
                        <p className="text-[14px]">Select a part in the model or in the list to inspect it.</p>
                    )}
                </div>
            )}
        </div>
    );
}
