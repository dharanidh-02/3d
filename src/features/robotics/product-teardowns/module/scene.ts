/**
 * Teardown module: 3D scene description and the component behaviour contract.
 *
 * A product's model is a tree of ScenePart records. Each part has its own geometry, position,
 * orientation, material and parent, and may name the hierarchy node it represents. Movement is
 * never animated on its own: a part's motion reads a named channel, and channels are produced
 * by the product's simulation from its state. So "the shaft turns" means the simulation's
 * shaft angle changed, and every part bound to that angle turns with it.
 *
 * Units are scene units. Y is up. Angles in motions are radians; static rotations are degrees.
 */

export type Vec3 = [number, number, number];

export type Shape =
    | { kind: 'box'; size: Vec3 }
    | { kind: 'cylinder'; radius: number; length: number; radiusTop?: number; segments?: number }
    /** Hollow cylinder (a tube), axis along Y before rotation. */
    | { kind: 'tube'; outer: number; inner: number; length: number; segments?: number }
    | { kind: 'torus'; radius: number; tube: number }
    | { kind: 'sphere'; radius: number }
    /** A round bar between two points in the part's own frame. */
    | { kind: 'rod'; from: Vec3; to: Vec3; radius: number }
    /** A turned part: the profile is a list of (radius, y) points revolved about the Y axis. */
    | { kind: 'lathe'; profile: [number, number][]; segments?: number }
    /**
     * A prism: a closed outline in the part's X-Z plane (with optional holes), extruded along Y
     * and centred on Y = 0. Bevel rounds the edges by that amount; the total length stays depth.
     */
    /** A round tube swept along a smooth curve through the points (cables, hoses), in the part's own frame. */
    | { kind: 'sweep'; points: Vec3[]; radius: number; segments?: number; radialSegments?: number }
    | { kind: 'extrude'; outline: [number, number][]; holes?: [number, number][][]; depth: number; bevel?: number; curveSegments?: number };

export interface MaterialSpec {
    /** CSS colour value for the base colour. */
    color: string;
    metalness?: number;
    roughness?: number;
    opacity?: number;
}

/** What kind of component this is, for the behaviour contract and the information card. */
export type BehaviourKind = 'fixed' | 'rotating' | 'translating' | 'pivot' | 'sensor' | 'actuator' | 'brake' | 'controller' | 'indicator' | 'structure' | 'equipment';

export type Motion =
    /** Rotate about a local axis by channel × scale radians. */
    | { kind: 'rotate'; axis: 'x' | 'y' | 'z'; channel: string; scale?: number; offset?: number }
    /** Move along a local axis by channel × scale units. */
    | { kind: 'translate'; axis: 'x' | 'y' | 'z'; channel: string; scale?: number };

export interface ScenePart {
    id: string;
    /** Scene parent; its transform and motion carry this part. */
    parentId: string | null;
    label: string;
    /** Hierarchy node this part represents. Null for practice equipment that is not part of the product. */
    nodeId: string | null;
    behaviour: BehaviourKind;
    /** One sentence: what this part does in the model. */
    role: string;
    /** No shape: a group that only carries children. */
    shape?: Shape;
    material?: string;
    position?: Vec3;
    /** Euler XYZ, degrees. */
    rotation?: Vec3;
    /** Uniform scale applied to this part and everything it carries. Default 1. */
    scale?: number;
    /** Offset at full explode, in the parent's frame. */
    explode?: Vec3;
    motions?: Motion[];
    /** Emissive glow 0..1 from a channel, coloured by glowMaterial (or the part's own colour). */
    glow?: { channel: string; material?: string };
    /** Part is drawn only while the channel is above 0.5. */
    visibleWhen?: string;
    /** Material chosen by a channel value: index into the list (rounded, clamped). */
    materialBy?: { channel: string; materials: string[] };
    /** Shows a name label when "Show names" is on. */
    labelled?: boolean;
}

/** Drawn in world coordinates on top of the model, from the simulation state. */
export type Overlay =
    | { kind: 'floor-polygon'; id: string; points: [number, number][]; tone: 'warn' | 'bad' | 'good' | 'accent' | 'muted'; opacity?: number; height?: number }
    | { kind: 'lines'; id: string; segments: [Vec3, Vec3][]; tone: 'warn' | 'bad' | 'good' | 'accent' | 'muted' }
    | { kind: 'points'; id: string; points: Vec3[]; tone: 'warn' | 'bad' | 'good' | 'accent' | 'muted'; size?: number };

export interface SceneModel {
    parts: ScenePart[];
    materials: Record<string, MaterialSpec>;
    /** Camera distance that frames the whole model. */
    viewDistance: number;
    /** Where the camera looks by default. */
    target: Vec3;
    /** How the geometry was made, shown above the viewer. */
    provenance: string;
    /** Model-level note on what is not represented. */
    omissions: string[];
}

/* ---------------- Pure helpers (tested without a renderer) ---------------- */

export function childrenOf(model: SceneModel, parentId: string | null): ScenePart[] {
    return model.parts.filter((p) => p.parentId === parentId);
}

/** Every part bound to a hierarchy node or one of its descendants. */
export function partsForNodes(model: SceneModel, nodeIds: Set<string>): ScenePart[] {
    return model.parts.filter((p) => p.nodeId !== null && nodeIds.has(p.nodeId));
}

/** Local offset of a part at an explode factor of 0 (assembled) to 1 (fully exploded). */
export function partOffset(part: ScenePart, explodeFactor: number): Vec3 {
    const f = Math.min(1, Math.max(0, explodeFactor));
    const p = part.position ?? [0, 0, 0];
    const e = part.explode ?? [0, 0, 0];
    return [p[0] + e[0] * f, p[1] + e[1] * f, p[2] + e[2] * f];
}

/** The values a part's motions take from the channels. Missing channels count as 0. */
export function motionValues(part: ScenePart, channels: Record<string, number>): number[] {
    return (part.motions ?? []).map((m) => (channels[m.channel] ?? 0) * (m.scale ?? 1) + (m.kind === 'rotate' ? (m.offset ?? 0) : 0));
}

/** Channels read by the model, for checking that a simulation supplies them all. */
export function channelsUsed(model: SceneModel): string[] {
    const out = new Set<string>();
    for (const p of model.parts) {
        p.motions?.forEach((m) => out.add(m.channel));
        if (p.glow) out.add(p.glow.channel);
        if (p.visibleWhen) out.add(p.visibleWhen);
        if (p.materialBy) out.add(p.materialBy.channel);
    }
    return [...out].sort();
}

/** Problems with a model: duplicate IDs, missing parents or materials, cycles. Empty when valid. */
export function validateScene(model: SceneModel): string[] {
    const errors: string[] = [];
    const ids = new Set<string>();
    for (const p of model.parts) {
        if (ids.has(p.id)) errors.push(`Duplicate part ${p.id}`);
        ids.add(p.id);
    }
    for (const p of model.parts) {
        if (p.parentId !== null && !ids.has(p.parentId)) errors.push(`${p.id}: unknown parent ${p.parentId}`);
        for (const m of [p.material, p.glow?.material, ...(p.materialBy?.materials ?? [])]) if (m && !model.materials[m]) errors.push(`${p.id}: unknown material ${m}`);
        if (p.shape && !p.material && !p.materialBy) errors.push(`${p.id}: shape without material`);
        let cur: ScenePart | undefined = p;
        const seen = new Set<string>();
        while (cur?.parentId) {
            if (seen.has(cur.id)) {
                errors.push(`${p.id}: parent cycle`);
                break;
            }
            seen.add(cur.id);
            cur = model.parts.find((x) => x.id === cur!.parentId);
        }
    }
    return errors;
}
