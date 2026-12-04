'use client';

import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { motionValues, partOffset, type MaterialSpec, type Overlay, type SceneModel, type ScenePart, type Shape, type Vec3 } from './scene';
import type { CameraState } from './types';
import { geometryFor } from './geometry';

/**
 * Teardown module: the 3D renderer. It draws exactly what the scene model and the simulation
 * channels describe: each part at its own transform, moved only by its motions. It computes no
 * behaviour. Rotate, zoom and pan with the mouse or touch; the camera also follows the view
 * state (preset views, rotate and zoom buttons, reset).
 *
 * Optional engineering-viewer features: a section plane (parts are clipped and the cut faces are
 * drawn by colouring the inside of each closed part), per-part hiding, hover highlight, surface
 * picking for measurement, bounds reporting and a studio stage with soft reflections, a contact
 * shadow and a grid.
 */

export interface SectionPlane {
    axis: 'x' | 'y' | 'z';
    /** Position of the cutting plane along the axis, in scene units. */
    position: number;
    /** False keeps the negative side of the plane; true keeps the positive side. */
    flip: boolean;
}

export interface SurfacePick {
    partId: string;
    point: Vec3;
    normal: Vec3;
}

export interface ModelBounds {
    min: Vec3;
    max: Vec3;
}

export interface Model3DProps {
    model: SceneModel;
    channels: Record<string, number>;
    overlays: Overlay[];
    explodeFactor: number;
    hiddenNodeIds: string[];
    highlightedNodeIds: Set<string>;
    selectedPartId: string | null;
    onSelectPart: (partId: string | null) => void;
    showNames: boolean;
    camera: CameraState;
    cameraResetCount: number;
    /** Changing this number moves the orbit centre to the selected part and frames it. */
    focusCount: number;
    label: string;
    /** Where the camera looks and how far away it frames, when the screen moves between areas of a large scene. Defaults to the model's own target and distance. */
    viewTarget?: Vec3;
    viewDistance?: number;
    /** Height classes of the canvas box. Defaults to the product viewer heights. */
    heightClass?: string;
    /** Shadow casting. Large scenes turn it off to keep the frame rate. Default on. */
    shadows?: boolean;
    /** Far clipping distance. Default 200. */
    far?: number;
    /** 'demand' draws a frame only when something changed (large scenes). Default 'always'. */
    frameloop?: 'always' | 'demand';
    /** Parts lit as highlighted, in addition to the highlighted nodes. */
    highlightedPartIds?: Set<string>;
    /** Parts whose own mesh is hidden (what they carry stays visible). */
    hiddenPartIds?: Set<string>;
    /** Cutting plane, or null for no section. */
    section?: SectionPlane | null;
    /** Highlights the part under the pointer and reports it. */
    onHoverPart?: (partId: string | null) => void;
    /** When given, a click reports the surface point under the pointer instead of selecting a part. */
    onPickPoint?: (pick: SurfacePick) => void;
    /** Bounds of the drawn parts that belong to the product (parts with a node), reported once drawn. */
    onBounds?: (bounds: ModelBounds) => void;
    /** 'studio' adds soft reflections, a contact shadow and a floor grid; 'room' adds soft reflections only. Default 'plain'. */
    stage?: 'plain' | 'studio' | 'room';
    /** Canvas background colour. Default: the page shows through. */
    background?: string;
    /** Colours of the studio grid lines. */
    gridColours?: [string, string];
    /**
     * Parts of these nodes can be dragged in 3D (assembly practice). The viewer reports how far the
     * pointer has moved the grab point, in world units, on a plane facing the camera.
     */
    drag?: ModelDrag | null;
    /** Fit the view distance to the width as well as the height (wide scenes in narrow viewports). */
    fitWidth?: boolean;
    /** Show the selected part's name over it. Default true. */
    selectedName?: boolean;
}

export interface ModelDrag {
    nodeIds: Set<string>;
    /** view: the camera's viewing direction, so a drop can be judged as the learner sees it. */
    onDrag: (nodeId: string, phase: 'start' | 'move' | 'end', delta: Vec3, view: Vec3) => void;
}

/* ---------------- Theme colours (follow light and dark mode) ---------------- */

const TONES = ['--accent', '--good', '--warn', '--bad', '--muted', '--fg'] as const;
let paletteRaw = '';
let palette: Record<string, string> = {};
function readPalette(): Record<string, string> {
    // Theme tokens are defined on the platform root element, not on <html>.
    const css = getComputedStyle(document.querySelector('.le-root') ?? document.documentElement);
    const raw = TONES.map((t) => css.getPropertyValue(t).trim()).join('|');
    if (raw !== paletteRaw) {
        paletteRaw = raw;
        palette = Object.fromEntries(TONES.map((t, i) => [t.slice(2), raw.split('|')[i] || 'gray']));
    }
    return palette;
}
const subscribeTheme = (fn: () => void) => {
    const obs = new MutationObserver(fn);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    return () => obs.disconnect();
};
const SERVER_PALETTE: Record<string, string> = {};

/* ---------------- Geometry ---------------- */

const Y = new THREE.Vector3(0, 1, 0);

/** Placement of a rod between its two points. */
function rodTransform(shape: Extract<Shape, { kind: 'rod' }>): { position: [number, number, number]; quaternion: THREE.Quaternion } {
    const a = new THREE.Vector3(...shape.from);
    const b = new THREE.Vector3(...shape.to);
    const dir = b.clone().sub(a);
    const q = new THREE.Quaternion();
    if (dir.lengthSq() > 1e-12) q.setFromUnitVectors(Y, dir.normalize());
    const m = a.add(b).multiplyScalar(0.5);
    return { position: [m.x, m.y, m.z], quaternion: q };
}

/** Cut faces are drawn darker than the part's own colour, so a section reads as solid material. */
const CAP_COLOUR = new Map<string, string>();
function capColour(color: string): string {
    let c = CAP_COLOUR.get(color);
    if (!c) {
        c = `#${new THREE.Color(color).multiplyScalar(0.55).getHexString()}`;
        CAP_COLOUR.set(color, c);
    }
    return c;
}

/* ---------------- Parts ---------------- */

/**
 * Per-model index, built once: the children of every part, and the channels read anywhere in each
 * part's subtree. A part re-renders only when one of its subtree channels changes, so a large scene
 * (the Industry Map factory has about 850 parts) does not re-render every part on every tick.
 */
interface ModelIndex {
    kids: Map<string | null, ScenePart[]>;
    subtreeChannels: Map<string, string[]>;
}
const INDEX = new WeakMap<SceneModel, ModelIndex>();
function modelIndex(model: SceneModel): ModelIndex {
    const hit = INDEX.get(model);
    if (hit) return hit;
    const kids = new Map<string | null, ScenePart[]>();
    for (const p of model.parts) {
        if (!kids.has(p.parentId)) kids.set(p.parentId, []);
        kids.get(p.parentId)!.push(p);
    }
    const subtreeChannels = new Map<string, string[]>();
    const walk = (p: ScenePart): Set<string> => {
        const out = new Set<string>();
        p.motions?.forEach((m) => out.add(m.channel));
        if (p.glow) out.add(p.glow.channel);
        if (p.visibleWhen) out.add(p.visibleWhen);
        if (p.materialBy) out.add(p.materialBy.channel);
        for (const k of kids.get(p.id) ?? []) walk(k).forEach((c) => out.add(c));
        subtreeChannels.set(p.id, [...out]);
        return out;
    };
    for (const root of kids.get(null) ?? []) walk(root);
    const idx = { kids, subtreeChannels };
    INDEX.set(model, idx);
    return idx;
}

interface PartContext {
    model: SceneModel;
    index: ModelIndex;
    explodeFactor: number;
    hidden: Set<string>;
    isolating: boolean;
    hiddenParts: Set<string>;
    highlighted: Set<string>;
    highlightedParts: Set<string>;
    selectedPartId: string | null;
    hoveredPartId: string | null;
    onSelectPart: (id: string) => void;
    onHover: ((id: string | null) => void) | null;
    onPick: ((pick: SurfacePick) => void) | null;
    clipPlanes: THREE.Plane[];
    colours: Record<string, string>;
    registry: Map<string, THREE.Object3D>;
    dragNodes: Set<string> | null;
    startDrag: (nodeId: string, point: THREE.Vector3) => void;
}

const deg = (v: number) => (v * Math.PI) / 180;
const NO_PARTS = new Set<string>();
const NO_PLANES: THREE.Plane[] = [];

function materialFor(part: ScenePart, ctx: PartContext, channels: Record<string, number>): MaterialSpec {
    if (part.materialBy) {
        const list = part.materialBy.materials;
        const i = Math.min(list.length - 1, Math.max(0, Math.round(channels[part.materialBy.channel] ?? 0)));
        return ctx.model.materials[list[i]];
    }
    return ctx.model.materials[part.material ?? ''] ?? { color: 'gray' };
}

/** True when a point lies on the side of the section that is cut away. */
const clippedAway = (planes: THREE.Plane[], p: THREE.Vector3) => planes.some((pl) => pl.distanceToPoint(p) < 0);

function PartMesh({ part, ctx, channels }: { part: ScenePart; ctx: PartContext; channels: Record<string, number> }) {
    const shape = part.shape!;
    const geometry = geometryFor(shape);
    const spec = materialFor(part, ctx, channels);
    const selected = ctx.selectedPartId === part.id;
    const hovered = ctx.hoveredPartId === part.id;
    const lit = selected || ctx.highlightedParts.has(part.id) || (part.nodeId !== null && ctx.highlighted.has(part.nodeId));
    const glow = part.glow ? Math.min(1, Math.max(0, channels[part.glow.channel] ?? 0)) : 0;
    const glowColour = part.glow?.material ? ctx.model.materials[part.glow.material]?.color : spec.color;
    const emissive = lit || hovered ? (ctx.colours.accent ?? 'royalblue') : glow > 0 ? (glowColour ?? spec.color) : 'black';
    const intensity = lit ? (selected ? 0.75 : 0.45) : hovered ? 0.16 : glow;
    const opacity = spec.opacity ?? 1;
    const rod = shape.kind === 'rod' ? rodTransform(shape) : null;
    const clipping = ctx.clipPlanes.length > 0;
    const draggable = !!(ctx.dragNodes && part.nodeId && ctx.dragNodes.has(part.nodeId));
    const onClick = (e: ThreeEvent<MouseEvent>) => {
        // A hit on geometry the section has cut away passes on to whatever is behind it.
        if (clipping && clippedAway(ctx.clipPlanes, e.point)) return;
        e.stopPropagation();
        if (ctx.onPick) {
            const n = e.face ? e.face.normal.clone().transformDirection(e.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
            ctx.onPick({ partId: part.id, point: [e.point.x, e.point.y, e.point.z], normal: [n.x, n.y, n.z] });
            return;
        }
        ctx.onSelectPart(part.id);
    };
    return (
        <>
            <mesh
                geometry={geometry}
                dispose={null}
                position={rod?.position}
                quaternion={rod?.quaternion}
                onClick={onClick}
                onPointerDown={
                    draggable
                        ? (e) => {
                              if (e.button !== 0) return;
                              e.stopPropagation();
                              ctx.startDrag(part.nodeId!, e.point.clone());
                          }
                        : undefined
                }
                onPointerOver={(e) => {
                    if (clipping && clippedAway(ctx.clipPlanes, e.point)) return;
                    e.stopPropagation();
                    document.body.style.cursor = draggable ? 'grab' : ctx.onPick ? 'crosshair' : 'pointer';
                    ctx.onHover?.(part.id);
                }}
                onPointerOut={() => {
                    document.body.style.cursor = '';
                    ctx.onHover?.(null);
                }}
                castShadow={opacity >= 1}
                receiveShadow
            >
                <meshStandardMaterial
                    color={spec.color}
                    metalness={spec.metalness ?? 0.2}
                    roughness={spec.roughness ?? 0.6}
                    transparent={opacity < 1 && !lit}
                    opacity={lit ? Math.max(opacity, 0.85) : opacity}
                    depthWrite={opacity >= 1 || lit}
                    emissive={emissive}
                    emissiveIntensity={intensity}
                    side={opacity < 1 ? THREE.DoubleSide : THREE.FrontSide}
                    clippingPlanes={ctx.clipPlanes}
                />
            </mesh>
            {clipping && opacity >= 1 && (
                // Cut face: the inside of the closed part, seen only where the plane has opened it.
                <mesh geometry={geometry} dispose={null} position={rod?.position} quaternion={rod?.quaternion} raycast={() => null}>
                    <meshBasicMaterial color={lit ? (ctx.colours.accent ?? 'royalblue') : capColour(spec.color)} side={THREE.BackSide} clippingPlanes={ctx.clipPlanes} />
                </mesh>
            )}
        </>
    );
}

function Motions({ part, channels, children }: { part: ScenePart; channels: Record<string, number>; children: ReactNode }) {
    const values = motionValues(part, channels);
    return (part.motions ?? []).reduceRight<ReactNode>((inner, m, i) => {
        const v = values[i];
        const vec: [number, number, number] = [m.axis === 'x' ? v : 0, m.axis === 'y' ? v : 0, m.axis === 'z' ? v : 0];
        return m.kind === 'rotate' ? (
            <group key={i} rotation={vec}>
                {inner}
            </group>
        ) : (
            <group key={i} position={vec}>
                {inner}
            </group>
        );
    }, children);
}

interface PartNodeProps {
    part: ScenePart;
    ctx: PartContext;
    channels: Record<string, number>;
}

/** Same part, same context and no change in any channel read in the part's subtree: skip. */
function samePartNode(a: PartNodeProps, b: PartNodeProps): boolean {
    if (a.part !== b.part || a.ctx !== b.ctx) return false;
    if (a.channels === b.channels) return true;
    for (const c of b.ctx.index.subtreeChannels.get(b.part.id) ?? []) if (a.channels[c] !== b.channels[c]) return false;
    return true;
}

const PartNode = memo(function PartNode({ part, ctx, channels }: PartNodeProps) {
    const hiddenByNode = part.nodeId !== null ? ctx.hidden.has(part.nodeId) : ctx.isolating;
    const hiddenByChannel = part.visibleWhen ? (channels[part.visibleWhen] ?? 0) <= 0.5 : false;
    const kids = ctx.index.kids.get(part.id) ?? [];
    return (
        <group position={partOffset(part, ctx.explodeFactor)} rotation={part.rotation ? [deg(part.rotation[0]), deg(part.rotation[1]), deg(part.rotation[2])] : undefined} scale={part.scale}>
            <Motions part={part} channels={channels}>
                <group
                    ref={(o) => {
                        if (o) ctx.registry.set(part.id, o);
                        else ctx.registry.delete(part.id);
                    }}
                >
                    {part.shape && !hiddenByNode && !hiddenByChannel && !ctx.hiddenParts.has(part.id) && <PartMesh part={part} ctx={ctx} channels={channels} />}
                </group>
                {!hiddenByChannel && kids.map((k) => <PartNode key={k.id} part={k} ctx={ctx} channels={channels} />)}
            </Motions>
        </group>
    );
}, samePartNode);

/* ---------------- Overlays ---------------- */

function OverlayItem({ o, colours }: { o: Overlay; colours: Record<string, string> }) {
    const colour = colours[o.tone] ?? 'gray';
    const geometry = useMemo(() => {
        if (o.kind === 'floor-polygon') {
            const shape = new THREE.Shape(o.points.map(([x, y]) => new THREE.Vector2(x, y)));
            return new THREE.ShapeGeometry(shape);
        }
        const g = new THREE.BufferGeometry();
        const flat = o.kind === 'lines' ? o.segments.flatMap(([a, b]) => [...a, ...b]) : o.points.flat();
        g.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
        return g;
    }, [o]);
    useEffect(() => () => geometry.dispose(), [geometry]);
    if (o.kind === 'floor-polygon')
        return (
            // Floor polygons are given as (x, z) on the floor, drawn just above it.
            <mesh geometry={geometry} rotation={[Math.PI / 2, 0, 0]} position={[0, o.height ?? 0.005, 0]} renderOrder={1}>
                <meshBasicMaterial color={colour} transparent opacity={o.opacity ?? 0.25} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
        );
    if (o.kind === 'lines')
        return (
            <lineSegments geometry={geometry} renderOrder={2}>
                <lineBasicMaterial color={colour} depthTest={false} />
            </lineSegments>
        );
    return (
        <points geometry={geometry} renderOrder={2}>
            <pointsMaterial color={colour} size={o.size ?? 0.05} depthTest={false} />
        </points>
    );
}

/* ---------------- Part name labels ---------------- */

// Labels are plain elements in one overlay above the canvas, placed each frame by LabelProjector.
// They are not drei Html labels: each of those is its own React root, and replacing a model
// unmounted many roots at once, which made React DOM throw a removeChild error.

/** Moves one label element over a part on screen, or hides it when the part is not drawn or is behind the camera. */
function placeLabel(el: HTMLElement, o: THREE.Object3D | undefined, camera: THREE.Camera, width: number, height: number, v: THREE.Vector3): void {
    if (o) {
        o.getWorldPosition(v).project(camera);
        if (v.z > -1 && v.z < 1) {
            el.style.display = '';
            el.style.transform = `translate(${((v.x + 1) / 2) * width}px, ${((1 - v.y) / 2) * height - 18}px) translate(-50%, -50%)`;
            return;
        }
    }
    el.style.display = 'none';
}

/** Places every label element over its part, or hides it. Runs only when a frame is drawn. */
function LabelProjector({ shown, selectedPartId, registry, spans, selectedSpan }: { shown: Set<string>; selectedPartId: string | null; registry: Map<string, THREE.Object3D>; spans: Map<string, HTMLSpanElement>; selectedSpan: RefObject<HTMLSpanElement | null> }) {
    const { camera, size, invalidate } = useThree();
    const v = useMemo(() => new THREE.Vector3(), []);
    // A change in which labels show needs a frame even when nothing in the scene moved.
    useEffect(() => invalidate(), [shown, selectedPartId, invalidate]);
    useFrame(() => {
        for (const [id, el] of spans) placeLabel(el, shown.has(id) ? registry.get(id) : undefined, camera, size.width, size.height, v);
        if (selectedSpan.current) placeLabel(selectedSpan.current, selectedPartId ? registry.get(selectedPartId) : undefined, camera, size.width, size.height, v);
    });
    return null;
}

/* ---------------- Bounds ---------------- */

/** Measures the drawn product parts once the model is on screen, and reports the box. */
function BoundsReporter({ model, registry, onBounds }: { model: SceneModel; registry: Map<string, THREE.Object3D>; onBounds: (b: ModelBounds) => void }) {
    const scene = useThree((s) => s.scene);
    useEffect(() => {
        const id = requestAnimationFrame(() => {
            scene.updateMatrixWorld(true);
            const box = new THREE.Box3();
            for (const p of model.parts) {
                if (!p.shape || p.nodeId === null) continue;
                const o = registry.get(p.id);
                if (o) box.expandByObject(o);
            }
            if (!box.isEmpty()) onBounds({ min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] });
        });
        return () => cancelAnimationFrame(id);
    }, [model, registry, scene, onBounds]);
    return null;
}

/* ---------------- Stage ---------------- */

/** Soft studio reflections built from light panels in the scene itself (no image is downloaded). */
function StudioReflections({ warm }: { warm: boolean }) {
    return (
        <Environment resolution={128} frames={1}>
            <Lightformer intensity={2} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} color={warm ? 'oldlace' : 'white'} />
            <Lightformer intensity={1.2} position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[10, 2, 1]} />
            <Lightformer intensity={1.2} position={[5, 1, 1]} rotation-y={-Math.PI / 2} scale={[10, 2, 1]} />
            <Lightformer intensity={0.6} position={[0, 1, 5]} scale={[10, 2, 1]} />
        </Environment>
    );
}

/* ---------------- Camera ---------------- */

function CameraRig({ camera, resetCount, focusCount, selectedPartId, registry, viewTarget, viewDistance, fitWidth }: { camera: CameraState; resetCount: number; focusCount: number; selectedPartId: string | null; registry: Map<string, THREE.Object3D>; viewTarget: Vec3; viewDistance: number; fitWidth?: boolean }) {
    const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
    const cam = useThree((st) => st.camera);
    const invalidate = useThree((st) => st.invalidate);
    const aspect = useThree((st) => st.size.width / Math.max(1, st.size.height));
    const target = useRef(new THREE.Vector3(...viewTarget));
    const fit = useRef<number | null>(null);
    const [tx, ty, tz] = viewTarget;
    // Reset (or a new view target) returns the orbit centre to the target.
    useEffect(() => {
        target.current.set(tx, ty, tz);
        fit.current = null;
    }, [resetCount, tx, ty, tz]);
    // Focus moves the orbit centre to the selected part and frames it.
    useEffect(() => {
        if (!focusCount || !selectedPartId) return;
        const o = registry.get(selectedPartId);
        if (!o) return;
        const box = new THREE.Box3().setFromObject(o);
        if (box.isEmpty()) {
            o.getWorldPosition(target.current);
            return;
        }
        box.getCenter(target.current);
        const size = box.getSize(new THREE.Vector3()).length();
        fit.current = Math.max(size * 1.8, 0.3);
    }, [focusCount, selectedPartId, registry]);
    // The view state (preset, rotate and zoom buttons) places the camera on a sphere around the centre.
    useEffect(() => {
        const az = deg(camera.azimuthDeg);
        const el = deg(camera.elevationDeg);
        // A narrow viewport sees less across than up and down: step back so the width fits too.
        const base = fit.current ?? viewDistance * (fitWidth ? Math.max(1, 1.45 / aspect) : 1);
        const d = base * (camera.distance / 3);
        const t = target.current;
        cam.position.set(t.x + d * Math.cos(el) * Math.sin(az), t.y + d * Math.sin(el), t.z + d * Math.cos(el) * Math.cos(az));
        cam.lookAt(t);
        if (controls.current) {
            controls.current.target.copy(t);
            controls.current.update();
        }
        invalidate();
    }, [camera, resetCount, focusCount, cam, invalidate, viewDistance, tx, ty, tz, fitWidth, aspect]);
    return <OrbitControls ref={controls} makeDefault enableDamping={false} maxDistance={viewDistance * 4} />;
}

/* ---------------- Dragging parts ---------------- */

/**
 * Moves a grabbed part with the pointer on a plane through the grab point that faces the camera.
 * Orbiting is paused while a part is held. Window listeners follow the pointer outside the canvas.
 */
function DragController({ startRef, dragRef }: { startRef: RefObject<(nodeId: string, point: THREE.Vector3) => void>; dragRef: RefObject<ModelDrag | null | undefined> }) {
    const camera = useThree((s) => s.camera);
    const gl = useThree((s) => s.gl);
    const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
    const invalidate = useThree((s) => s.invalidate);
    useEffect(() => {
        startRef.current = (nodeId, point) => {
            const drag = dragRef.current;
            if (!drag) return;
            const normal = camera.getWorldDirection(new THREE.Vector3()).negate();
            const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
            const ray = new THREE.Raycaster();
            const hit = new THREE.Vector3();
            let last: Vec3 = [0, 0, 0];
            if (controls) controls.enabled = false;
            document.body.style.cursor = 'grabbing';
            const view = (): Vec3 => {
                const d = camera.getWorldDirection(new THREE.Vector3());
                return [d.x, d.y, d.z];
            };
            drag.onDrag(nodeId, 'start', last, view());
            const move = (ev: PointerEvent) => {
                const r = gl.domElement.getBoundingClientRect();
                ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera);
                if (!ray.ray.intersectPlane(plane, hit)) return;
                last = [hit.x - point.x, hit.y - point.y, hit.z - point.z];
                dragRef.current?.onDrag(nodeId, 'move', last, view());
                invalidate();
            };
            const up = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
                window.removeEventListener('pointercancel', up);
                if (controls) controls.enabled = true;
                document.body.style.cursor = '';
                dragRef.current?.onDrag(nodeId, 'end', last, view());
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
            window.addEventListener('pointercancel', up);
        };
    }, [camera, gl, controls, invalidate, startRef, dragRef]);
    return null;
}

/* ---------------- Viewer ---------------- */

const AXIS_NORMAL: Record<SectionPlane['axis'], Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

export function Model3D(props: Model3DProps) {
    const { model, channels, overlays, explodeFactor, hiddenNodeIds, highlightedNodeIds, selectedPartId, onSelectPart, showNames, section, onHoverPart, onPickPoint, onBounds } = props;
    const colours = useSyncExternalStore(subscribeTheme, readPalette, () => SERVER_PALETTE);
    const registry = useMemo(() => new Map<string, THREE.Object3D>(), []);
    // The latest callbacks, so a new callback each render does not invalidate every part.
    const selectRef = useRef(onSelectPart);
    const hoverRef = useRef(onHoverPart);
    const pickRef = useRef(onPickPoint);
    const boundsRef = useRef(onBounds);
    useEffect(() => {
        selectRef.current = onSelectPart;
        hoverRef.current = onHoverPart;
        pickRef.current = onPickPoint;
        boundsRef.current = onBounds;
    }, [onSelectPart, onHoverPart, onPickPoint, onBounds]);
    const dragRef = useRef(props.drag);
    useEffect(() => {
        dragRef.current = props.drag;
    }, [props.drag]);
    const dragStart = useRef<(nodeId: string, point: THREE.Vector3) => void>(() => {});
    const dragKey = props.drag ? [...props.drag.nodeIds].sort().join('|') : '';
    const dragNodes = useMemo(() => (dragKey ? new Set(dragKey.split('|')) : null), [dragKey]);
    const [hovered, setHovered] = useState<string | null>(null);
    const [floorY, setFloorY] = useState<number | null>(null);
    const hoverOn = !!onHoverPart;
    const picking = !!onPickPoint;
    const roots = modelIndex(model).kids.get(null) ?? [];
    const hiddenKey = hiddenNodeIds.join('|');
    const hiddenSet = useMemo(() => new Set(hiddenKey ? hiddenKey.split('|') : []), [hiddenKey]);
    const hiddenParts = props.hiddenPartIds ?? NO_PARTS;
    const sectionAxis = section?.axis ?? null;
    const sectionPos = section?.position ?? 0;
    const sectionFlip = section?.flip ?? false;
    const clipPlanes = useMemo(() => {
        if (!sectionAxis) return NO_PLANES;
        const n = new THREE.Vector3(...AXIS_NORMAL[sectionAxis]);
        // Keep n·p + c >= 0. Unflipped keeps the negative side: normal -axis, constant +position.
        return sectionFlip ? [new THREE.Plane(n, -sectionPos)] : [new THREE.Plane(n.negate(), sectionPos)];
    }, [sectionAxis, sectionPos, sectionFlip]);
    const ctx: PartContext = useMemo(
        () => ({
            model,
            index: modelIndex(model),
            explodeFactor,
            hidden: hiddenSet,
            isolating: hiddenKey.length > 0,
            hiddenParts,
            highlighted: highlightedNodeIds,
            highlightedParts: props.highlightedPartIds ?? NO_PARTS,
            selectedPartId,
            hoveredPartId: hoverOn ? hovered : null,
            onSelectPart: (id: string) => selectRef.current(id),
            onHover: hoverOn
                ? (id: string | null) => {
                      setHovered(id);
                      hoverRef.current?.(id);
                  }
                : null,
            onPick: picking ? (p: SurfacePick) => pickRef.current?.(p) : null,
            clipPlanes,
            colours,
            registry,
            dragNodes,
            startDrag: (nodeId: string, point: THREE.Vector3) => dragStart.current(nodeId, point),
        }),
        [model, explodeFactor, hiddenSet, hiddenKey, hiddenParts, highlightedNodeIds, props.highlightedPartIds, selectedPartId, hoverOn, hovered, picking, clipPlanes, colours, registry, dragNodes],
    );
    const reportBounds = useMemo(
        () => (b: ModelBounds) => {
            setFloorY(b.min[1]);
            boundsRef.current?.(b);
        },
        [],
    );
    // Name labels: which labelled parts show now (names on, not selected, not hidden).
    const labelled = useMemo(() => model.parts.filter((p) => p.labelled), [model]);
    const spans = useMemo(() => new Map<string, HTMLSpanElement>(), []);
    const selectedSpan = useRef<HTMLSpanElement>(null);
    const shownKey = showNames
        ? labelled
              .filter((p) => p.id !== selectedPartId && !hiddenParts.has(p.id) && !(p.nodeId !== null ? hiddenSet.has(p.nodeId) : hiddenKey.length > 0) && !(p.visibleWhen && (channels[p.visibleWhen] ?? 0) <= 0.5))
              .map((p) => p.id)
              .join('\n')
        : '';
    const shown = useMemo(() => new Set(shownKey ? shownKey.split('\n') : []), [shownKey]);
    const selectedLabel = selectedPartId ? (model.parts.find((p) => p.id === selectedPartId)?.label ?? '') : '';
    const stage = props.stage ?? 'plain';
    const shadows = props.shadows ?? true;
    const distance = props.viewDistance ?? model.viewDistance;
    return (
        <div className={`relative isolate w-full ${props.heightClass ?? 'h-[340px] sm:h-[420px] lg:h-[460px]'} ${props.background ? '' : 'bg-sunk'} rounded-sm overflow-hidden touch-none`} role="img" aria-label={props.label}>
            <Canvas
                frameloop={props.frameloop ?? 'always'}
                shadows={shadows}
                camera={{ fov: 40, near: 0.05, far: props.far ?? 200, position: [3, 2, 4] }}
                onPointerMissed={() => {
                    if (!picking) selectRef.current(null);
                }}
                onCreated={({ gl }) => {
                    gl.localClippingEnabled = true;
                }}
                gl={{ preserveDrawingBuffer: true }}
            >
                {props.background && <color attach="background" args={[props.background]} />}
                <ambientLight intensity={stage === 'plain' ? 0.55 : 0.3} />
                <hemisphereLight args={['white', 'slategray', stage === 'plain' ? 0.5 : 0.35]} />
                <directionalLight position={[4, 6, 5]} intensity={stage === 'plain' ? 1.1 : 1.4} castShadow={shadows} shadow-mapSize={[1024, 1024]} />
                <directionalLight position={[-5, 3, -4]} intensity={0.35} />
                {stage !== 'plain' && <StudioReflections warm={stage === 'room'} />}
                {roots.map((p) => (
                    <PartNode key={p.id} part={p} ctx={ctx} channels={channels} />
                ))}
                {overlays.map((o) => (
                    <OverlayItem key={o.id} o={o} colours={colours} />
                ))}
                {stage === 'studio' && floorY !== null && (
                    <>
                        <ContactShadows position={[0, floorY - 0.01, 0]} scale={distance * 2.5} blur={2.4} opacity={0.55} far={distance} resolution={512} />
                        <gridHelper args={[distance * 4, 40, props.gridColours?.[0] ?? 'dimgray', props.gridColours?.[1] ?? 'dimgray']} position={[0, floorY - 0.012, 0]} />
                    </>
                )}
                {(onBounds || stage === 'studio') && <BoundsReporter model={model} registry={registry} onBounds={reportBounds} />}
                {dragNodes && <DragController startRef={dragStart} dragRef={dragRef} />}
                <LabelProjector shown={shown} selectedPartId={props.selectedName === false ? null : selectedPartId} registry={registry} spans={spans} selectedSpan={selectedSpan} />
                <CameraRig camera={props.camera} resetCount={props.cameraResetCount} focusCount={props.focusCount} selectedPartId={selectedPartId} registry={registry} viewTarget={props.viewTarget ?? model.target} viewDistance={distance} fitWidth={props.fitWidth} />
            </Canvas>
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                {labelled.map((p) => (
                    <span
                        key={p.id}
                        ref={(el) => {
                            if (el) spans.set(p.id, el);
                            else spans.delete(p.id);
                        }}
                        className="chip absolute left-0 top-0 whitespace-nowrap bg-surface text-muted"
                        style={{ display: 'none' }}
                    >
                        {p.label}
                    </span>
                ))}
                <span ref={selectedSpan} className="chip absolute left-0 top-0 whitespace-nowrap bg-accent-soft text-accent" style={{ display: 'none' }}>
                    {selectedLabel}
                </span>
            </div>
        </div>
    );
}

export default Model3D;
