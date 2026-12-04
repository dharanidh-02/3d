'use client';

/**
 * Robot previews for the family cards: one hidden canvas draws each robot's real 3D assembly in
 * turn and keeps a still image, so twelve cards cost one WebGL context. Stills last the session.
 */

import dynamic from 'next/dynamic';
import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Vec3 } from '../../product-teardowns/module/scene';
import type { CameraState } from '../../product-teardowns/module/types';
import { releaseGeometry } from '../../product-teardowns/module/geometry';
import { channelsFor, getModel, homeJoints, sceneFor } from '../catalogue';

const Model3D = dynamic(() => import('../../product-teardowns/module/Model3D'), { ssr: false });

const STORE = 'rl-thumb-v2:';
const W = 400;
const H = 300;
type Thumb = { status: 'ready'; url: string } | { status: 'failed'; reason: string };

const thumbs = new Map<string, Thumb>();
const listeners = new Set<() => void>();
let queue: string[] = [];
let blocked: string | null = null;

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
        listeners.delete(l);
    };
};

function read(id: string): Thumb | null {
    let t = thumbs.get(id);
    if (!t) {
        try {
            const url = sessionStorage.getItem(STORE + id);
            if (url) {
                t = { status: 'ready', url };
                thumbs.set(id, t);
            }
        } catch {
            // Storage blocked: previews are drawn again next time.
        }
    }
    return t ?? null;
}

function finish(id: string, t: Thumb) {
    thumbs.set(id, t);
    if (t.status === 'ready') {
        try {
            sessionStorage.setItem(STORE + id, t.url);
        } catch {
            // Storage full: the preview stays in memory.
        }
    }
    queue = queue.filter((q) => q !== id);
    emit();
}

export function requestRobotThumb(id: string) {
    if (read(id) || queue.includes(id)) return;
    if (blocked) return finish(id, { status: 'failed', reason: blocked });
    queue = [...queue, id];
    emit();
}

export function useRobotThumb(id: string): Thumb | null {
    return useSyncExternalStore(
        subscribe,
        () => read(id),
        () => null,
    );
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    componentDidCatch() {
        blocked = '3D previews need WebGL, which this browser could not start.';
        for (const q of queue) thumbs.set(q, { status: 'failed', reason: blocked });
        queue = [];
        emit();
    }
    render() {
        return this.state.failed ? null : this.props.children;
    }
}

const NO_OVERLAYS: never[] = [];
const NO_NODES: string[] = [];
const NO_SET = new Set<string>();
const ignore = () => {};

/** The hidden renderer. Mount once where robot cards are shown. */
export function RobotThumbnailer() {
    const head = useSyncExternalStore(
        subscribe,
        () => queue[0] ?? null,
        () => null,
    );
    const [framed, setFramed] = useState<{ id: string; target: Vec3; distance: number } | null>(null);
    const wrap = useRef<HTMLDivElement>(null);
    const model = getModel(head);
    const scene = useMemo(() => (model ? sceneFor(model, model.defaultConfig) : null), [model]);
    const channels = useMemo(() => (model ? channelsFor(model, model.defaultConfig, homeJoints(model)) : {}), [model]);
    const camera: CameraState = useMemo(() => ({ azimuthDeg: model?.frontAzimuthDeg ?? 35, elevationDeg: 20, distance: 3, target: [0, 0, 0] }), [model]);

    useEffect(() => {
        if (!head || !framed || framed.id !== head) return;
        let raf = 0;
        let n = 0;
        const tick = () => {
            n += 1;
            if (n < 5) {
                raf = requestAnimationFrame(tick);
                return;
            }
            const canvas = wrap.current?.querySelector('canvas');
            if (!canvas) return finish(head, { status: 'failed', reason: 'The preview canvas was not ready.' });
            try {
                const out = document.createElement('canvas');
                out.width = W;
                out.height = H;
                out.getContext('2d')?.drawImage(canvas, 0, 0, W, H);
                finish(head, { status: 'ready', url: out.toDataURL('image/webp', 0.85) });
            } catch {
                finish(head, { status: 'failed', reason: 'The preview could not be captured.' });
            }
            // The still is kept; the geometry buffers of this robot are no longer needed on the GPU.
            if (scene) releaseGeometry(scene.parts.flatMap((p) => (p.shape ? [p.shape] : [])));
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [head, framed, scene]);

    useEffect(() => {
        if (!head) return;
        const t = window.setTimeout(() => finish(head, { status: 'failed', reason: 'The preview took too long to draw.' }), 20000);
        return () => window.clearTimeout(t);
    }, [head]);

    if (!head || !scene) return null;
    const f = framed && framed.id === head ? framed : null;
    return (
        <div ref={wrap} aria-hidden="true" className="pointer-events-none fixed bottom-0 right-0 opacity-0 -z-10" style={{ width: W, height: H }}>
            <Boundary>
                <Model3D
                    model={scene}
                    channels={channels}
                    overlays={NO_OVERLAYS}
                    explodeFactor={0}
                    hiddenNodeIds={NO_NODES}
                    highlightedNodeIds={NO_SET}
                    selectedPartId={null}
                    onSelectPart={ignore}
                    showNames={false}
                    camera={camera}
                    cameraResetCount={0}
                    focusCount={0}
                    label=""
                    heightClass="h-full"
                    shadows={false}
                    stage="room"
                    viewTarget={f?.target}
                    viewDistance={f?.distance}
                    onBounds={(b) => {
                        const size = [0, 1, 2].map((k) => b.max[k] - b.min[k]);
                        const r = Math.max(0.1, Math.hypot(size[0], size[1], size[2]) / 2);
                        setFramed({ id: head, target: [0, 1, 2].map((k) => (b.max[k] + b.min[k]) / 2) as Vec3, distance: r * 2.6 });
                    }}
                />
            </Boundary>
        </div>
    );
}

/** A still preview of a robot, requested when it scrolls into view. */
export function RobotStill({ id, name, className }: { id: string; name: string; className?: string }) {
    const t = useRobotThumb(id);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (t || !el) return;
        if (typeof IntersectionObserver === 'undefined') return requestRobotThumb(id);
        const io = new IntersectionObserver((e) => {
            if (e.some((x) => x.isIntersecting)) {
                requestRobotThumb(id);
                io.disconnect();
            }
        }, { rootMargin: '200px' });
        io.observe(el);
        return () => io.disconnect();
    }, [id, t]);
    return (
        <div ref={ref} className={`relative overflow-hidden ${className ?? ''}`}>
            {t?.status === 'ready' ? (
                // A data URL drawn in the browser: nothing for the image optimiser to fetch.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.url} alt={`3D model of the ${name}`} className="absolute inset-0 h-full w-full object-contain" draggable={false} />
            ) : t?.status === 'failed' ? (
                <span className="absolute inset-0 grid place-items-center p-3 text-center text-[12px] text-muted">3D preview unavailable. {t.reason}</span>
            ) : (
                <span className="absolute inset-0 grid place-items-center text-[12px] text-muted" role="status">
                    <span className="absolute inset-6 rounded-md bg-line/40 animate-pulse" aria-hidden="true" />
                    <span className="relative">Rendering 3D preview</span>
                </span>
            )}
        </div>
    );
}
