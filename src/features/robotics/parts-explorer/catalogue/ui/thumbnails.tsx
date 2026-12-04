'use client';

/**
 * Catalogue card previews, rendered from each component's own 3D model.
 *
 * One hidden 3D canvas works through a queue of the cards on screen: it draws the component's
 * model (the same model the detail viewer opens), frames it from its measured bounds, and keeps
 * a small still image. Images are kept for the browser session, so a card is drawn once.
 */

import dynamic from 'next/dynamic';
import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { ComponentFamily } from '../../../knowledge/schemas/types';
import type { ModelBounds } from '../../../product-teardowns/module/Model3D';
import type { Vec3 } from '../../../product-teardowns/module/scene';
import type { CameraState } from '../../../product-teardowns/module/types';
import { getPartModel } from '../partModels';

const Model3D = dynamic(() => import('../../../product-teardowns/module/Model3D'), { ssr: false });

export interface ThumbRequest {
    id: string;
    name: string;
    family: ComponentFamily;
}
export type Thumb = { status: 'ready'; url: string } | { status: 'failed'; reason: string };

const STORE_KEY = 'pe-thumb-v3:';
const WIDTH = 360;
const HEIGHT = 270;
/** Camera distance for a bounding sphere of radius 1 at the 40 degree field of view used by the viewer. */
export const FIT_PER_RADIUS = 2.9;

const thumbs = new Map<string, Thumb>();
const listeners = new Set<() => void>();
let queue: ThumbRequest[] = [];
let unavailable: string | null = null;

function emit() {
    listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
    listeners.add(l);
    return () => {
        listeners.delete(l);
    };
}
function readThumb(id: string): Thumb | null {
    let t = thumbs.get(id);
    if (!t) {
        try {
            const url = sessionStorage.getItem(STORE_KEY + id);
            if (url) {
                t = { status: 'ready', url };
                thumbs.set(id, t);
            }
        } catch {
            // Storage blocked: previews are simply drawn again next time.
        }
    }
    return t ?? null;
}
function finish(id: string, t: Thumb) {
    thumbs.set(id, t);
    if (t.status === 'ready') {
        try {
            sessionStorage.setItem(STORE_KEY + id, t.url);
        } catch {
            // Storage full: the preview stays in memory for this page.
        }
    }
    queue = queue.filter((q) => q.id !== id);
    emit();
}

export function requestThumbnail(req: ThumbRequest) {
    if (readThumb(req.id) || queue.some((q) => q.id === req.id)) return;
    if (unavailable) return finish(req.id, { status: 'failed', reason: unavailable });
    queue = [...queue, req];
    emit();
}

function failAll(reason: string) {
    unavailable = reason;
    for (const q of queue) thumbs.set(q.id, { status: 'failed', reason });
    queue = [];
    emit();
}

export function useThumbnail(id: string): Thumb | null {
    return useSyncExternalStore(
        subscribe,
        () => readThumb(id),
        () => null,
    );
}

/** Camera target and distance that frame measured bounds. */
export function frameBounds(b: ModelBounds): { target: Vec3; distance: number } {
    const size = [0, 1, 2].map((k) => b.max[k] - b.min[k]);
    const radius = Math.max(0.05, Math.hypot(size[0], size[1], size[2]) / 2);
    return { target: [0, 1, 2].map((k) => (b.max[k] + b.min[k]) / 2) as Vec3, distance: radius * FIT_PER_RADIUS };
}

class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    componentDidCatch() {
        failAll('3D previews need WebGL, which this browser could not start.');
    }
    render() {
        return this.state.failed ? null : this.props.children;
    }
}

const THUMB_CAMERA: CameraState = { azimuthDeg: 38, elevationDeg: 22, distance: 3, target: [0, 0, 0] };
const NO_CHANNELS: Record<string, number> = {};
const NO_OVERLAYS: never[] = [];
const NO_NODES: string[] = [];
const NO_HIGHLIGHT = new Set<string>();
const ignore = () => {};

function hasWebGL(): boolean {
    try {
        const c = document.createElement('canvas');
        return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
        return false;
    }
}

/** The hidden renderer. Mount once on the catalogue page. */
export function Thumbnailer() {
    const head = useSyncExternalStore(
        subscribe,
        () => queue[0] ?? null,
        () => null,
    );
    const [frame, setFrame] = useState<{ id: string; target: Vec3; distance: number } | null>(null);
    const wrap = useRef<HTMLDivElement>(null);
    const model = useMemo(() => (head ? getPartModel(head.id, head.name, head.family).model : null), [head]);

    useEffect(() => {
        if (!hasWebGL()) failAll('3D previews need WebGL, which this browser does not provide.');
    }, []);

    // Once the model is framed, wait a few frames for the picture to settle, then keep a still.
    useEffect(() => {
        if (!head || !frame || frame.id !== head.id) return;
        let raf = 0;
        let n = 0;
        const tick = () => {
            n += 1;
            if (n < 4) {
                raf = requestAnimationFrame(tick);
                return;
            }
            const canvas = wrap.current?.querySelector('canvas');
            if (!canvas) return finish(head.id, { status: 'failed', reason: 'The preview canvas was not ready.' });
            try {
                const out = document.createElement('canvas');
                out.width = WIDTH;
                out.height = HEIGHT;
                out.getContext('2d')?.drawImage(canvas, 0, 0, WIDTH, HEIGHT);
                finish(head.id, { status: 'ready', url: out.toDataURL('image/webp', 0.82) });
            } catch {
                finish(head.id, { status: 'failed', reason: 'The preview could not be captured.' });
            }
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [head, frame]);

    // A model that never reports its bounds is skipped rather than holding up the queue.
    useEffect(() => {
        if (!head) return;
        const t = window.setTimeout(() => finish(head.id, { status: 'failed', reason: 'The preview took too long to draw.' }), 20000);
        return () => window.clearTimeout(t);
    }, [head]);

    if (!head || !model) return null;
    const framed = frame && frame.id === head.id ? frame : null;
    return (
        <div ref={wrap} aria-hidden="true" className="pointer-events-none fixed bottom-0 right-0 opacity-0 -z-10" style={{ width: WIDTH, height: HEIGHT }}>
            <CanvasBoundary>
                <Model3D
                    model={model}
                    channels={NO_CHANNELS}
                    overlays={NO_OVERLAYS}
                    explodeFactor={0}
                    hiddenNodeIds={NO_NODES}
                    highlightedNodeIds={NO_HIGHLIGHT}
                    selectedPartId={null}
                    onSelectPart={ignore}
                    showNames={false}
                    camera={THUMB_CAMERA}
                    cameraResetCount={0}
                    focusCount={0}
                    label=""
                    heightClass="h-full"
                    shadows={false}
                    stage="room"
                    viewTarget={framed?.target}
                    viewDistance={framed?.distance}
                    onBounds={(b) => setFrame({ id: head.id, ...frameBounds(b) })}
                />
            </CanvasBoundary>
        </div>
    );
}

/** A card preview: the component's own model as a still, drawn when the card comes into view. */
export function PartPreview({ id, name, family, onOpen }: { id: string; name: string; family: ComponentFamily; onOpen: () => void }) {
    const thumb = useThumbnail(id);
    const ref = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (thumb || !el) return;
        if (typeof IntersectionObserver === 'undefined') return requestThumbnail({ id, name, family });
        const io = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    requestThumbnail({ id, name, family });
                    io.disconnect();
                }
            },
            { rootMargin: '240px' },
        );
        io.observe(el);
        return () => io.disconnect();
    }, [id, name, family, thumb]);
    return (
        <button
            ref={ref}
            type="button"
            onClick={onOpen}
            aria-label={`Open the 3D model of ${name}`}
            className="group relative block w-full aspect-[4/3] overflow-hidden rounded-t-[8px] border-b border-line bg-linear-to-b from-surface to-sunk"
        >
            {thumb?.status === 'ready' ? (
                // A data URL rendered in the browser: there is nothing for the image optimiser to fetch.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumb.url} alt={`3D model of ${name}`} className="absolute inset-0 h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.04]" draggable={false} />
            ) : thumb?.status === 'failed' ? (
                <span className="absolute inset-0 grid place-items-center p-3 text-center text-[12px] text-muted">3D preview unavailable. {thumb.reason}</span>
            ) : (
                <span className="absolute inset-0 grid place-items-center text-[12px] text-muted" role="status">
                    <span className="absolute inset-6 rounded-md bg-line/40 animate-pulse" aria-hidden="true" />
                    <span className="relative">Rendering 3D preview</span>
                </span>
            )}
            <span className="pointer-events-none absolute right-2 top-2 chip bg-surface/90 text-muted text-[10.5px] opacity-0 transition-opacity group-hover:opacity-100">View 3D</span>
        </button>
    );
}
