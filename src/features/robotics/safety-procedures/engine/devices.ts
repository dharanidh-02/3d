/**
 * Task 12 Safety & Procedures Lab: generic safety-device models and the practice cell they
 * are installed in. Pure data and geometry; the machine response is in cell.ts.
 *
 * EDUCATIONAL MODELS. Every dimension, range and beam spacing here is a Practice simulation
 * value. Nothing here is a certified protective field, a safety-distance calculation or a
 * design for a real installation. No manufacturer's device is reproduced.
 *
 * Not modelled: occlusion (shadows behind objects), reflectivity, response time, stopping
 * distance, muting and blanking.
 */

import { type Point, type Segment, circleIntersectsPolygon, circleIntersectsSegment, distance, sectorPolygon, segmentsIntersect } from './geometry';

/* ---------------- The practice cell (floor plan, metres) ---------------- */

export const CELL = {
    name: 'Practice robot cell 1',
    width: 6,
    depth: 5,
    /** Robot base on the floor plan. */
    robotBase: { x: 3, y: 3.3 } as Point,
    /** Radius of the area the robot arm can sweep. */
    robotZoneRadius: 1.3,
    /** The floor area outside the fence that the plan also shows. */
    view: { minX: -0.6, maxX: 6.6, minY: -1.6, maxY: 5.4 },
} as const;

const seg = (ax: number, ay: number, bx: number, by: number): Segment => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });

/**
 * Fixed fence panels. The front has an open access corridor (X 1.5 to 4.5) watched by the
 * scanner; the left side has a loading opening (Y 1.6 to 2.8) watched by the light curtain.
 */
export const FENCES: Segment[] = [
    seg(0, 5, 6, 5),
    seg(6, 0, 6, 5),
    seg(0, 0, 0, 1.6),
    seg(0, 2.8, 0, 5),
    seg(0, 0, 1.5, 0),
    seg(4.5, 0, 6, 0),
    // Corridor walls that lead from the access opening into the cell.
    seg(1.5, 0, 1.5, 2.3),
    seg(4.5, 0, 4.5, 2.3),
];

export const ACCESS_OPENING: Segment = seg(1.5, 0, 4.5, 0);
export const LOADING_OPENING: Segment = seg(0, 1.6, 0, 2.8);

/* ---------------- Safety scanner ---------------- */

export type FieldKind = 'protective' | 'warning';
export type ScannerZone = 'clear' | 'warning' | 'protective';

export interface ScannerMount {
    id: string;
    name: string;
    position: Point;
    /** Direction the scanner faces, radians from the +X axis. */
    heading: number;
}

export const SCANNER_MOUNTS: ScannerMount[] = [
    { id: 'pedestal', name: 'Robot pedestal, facing the access corridor', position: { x: 3, y: 2.3 }, heading: -Math.PI / 2 },
    { id: 'entry', name: 'Centre of the access opening, facing into the cell', position: { x: 3, y: 0.1 }, heading: Math.PI / 2 },
    { id: 'corridor-wall', name: 'Left corridor wall, facing across the corridor', position: { x: 1.6, y: 1.2 }, heading: 0 },
];

/** The scanner sees half a turn in front of it. */
export const SCAN_HALF_ANGLE = Math.PI / 2;
export const RANGE_LIMITS: Record<FieldKind, { min: number; max: number }> = { protective: { min: 0.5, max: 3 }, warning: { min: 0.5, max: 4.5 } };

export interface FieldSet {
    id: string;
    name: string;
    protectiveRange: number;
    warningRange: number;
}

export interface ScannerState {
    mountId: string;
    activeFieldSetId: string;
    fieldSets: FieldSet[];
    showProtective: boolean;
    showWarning: boolean;
}

export function createScanner(): ScannerState {
    return {
        mountId: 'pedestal',
        activeFieldSetId: 'full',
        fieldSets: [
            { id: 'full', name: 'Field set A: full corridor', protectiveRange: 2, warningRange: 3.2 },
            { id: 'reduced', name: 'Field set B: reduced', protectiveRange: 1.2, warningRange: 2.2 },
        ],
        showProtective: true,
        showWarning: true,
    };
}

export const getMount = (scanner: ScannerState): ScannerMount => SCANNER_MOUNTS.find((m) => m.id === scanner.mountId) ?? SCANNER_MOUNTS[0];
export const getActiveFieldSet = (scanner: ScannerState): FieldSet => scanner.fieldSets.find((f) => f.id === scanner.activeFieldSetId) ?? scanner.fieldSets[0];

export function fieldPolygon(scanner: ScannerState, kind: FieldKind): Point[] {
    const mount = getMount(scanner);
    const set = getActiveFieldSet(scanner);
    return sectorPolygon(mount.position, mount.heading, SCAN_HALF_ANGLE, kind === 'protective' ? set.protectiveRange : set.warningRange);
}

/** The object on the floor that the learner places: a round test object seen from above. */
export interface FloorObject {
    present: boolean;
    position: Point;
    radius: number;
}

export const OBJECT_RADIUS = 0.25;
export const OBJECT_START: Point = { x: 3, y: -1.3 };

/** Which field the object is in. Whether a field is drawn has no effect on detection. */
export function evaluateScanner(scanner: ScannerState, object: FloorObject): ScannerZone {
    if (!object.present) return 'clear';
    if (circleIntersectsPolygon(object.position, object.radius, fieldPolygon(scanner, 'protective'))) return 'protective';
    if (circleIntersectsPolygon(object.position, object.radius, fieldPolygon(scanner, 'warning'))) return 'warning';
    return 'clear';
}

export const inRobotZone = (p: Point, radius = 0): boolean => distance(p, CELL.robotBase) <= CELL.robotZoneRadius + radius;

/* ---------------- Coverage check ---------------- */

const GRID = 0.1;

export interface CoverageResult {
    /** True when the test object cannot reach the robot zone without entering the protective field. */
    covered: boolean;
    /** A route that reaches the robot zone undetected, when there is one. */
    path: Point[];
}

/**
 * Can the round test object walk from outside the access opening to the robot zone without
 * touching the protective field? A breadth-first search over a 0.1 m grid of the floor;
 * fences block the way. A teaching check only: it is not a validation of a real field.
 */
export function checkCoverage(scanner: ScannerState, radius = OBJECT_RADIUS): CoverageResult {
    const polygon = fieldPolygon(scanner, 'protective');
    const cols = Math.round((CELL.view.maxX - CELL.view.minX) / GRID) + 1;
    const rows = Math.round((CELL.view.maxY - CELL.view.minY) / GRID) + 1;
    const at = (c: number, r: number): Point => ({ x: CELL.view.minX + c * GRID, y: CELL.view.minY + r * GRID });
    const detected = new Map<number, boolean>();
    const isDetected = (index: number, p: Point) => {
        let d = detected.get(index);
        if (d === undefined) {
            d = circleIntersectsPolygon(p, radius, polygon);
            detected.set(index, d);
        }
        return d;
    };
    const previous = new Map<number, number>();
    const queue: number[] = [];
    // Start anywhere on the floor in front of the access opening.
    for (let c = 0; c < cols; c++) {
        const p = at(c, 2);
        const index = 2 * cols + c;
        if (p.x > ACCESS_OPENING.a.x && p.x < ACCESS_OPENING.b.x && !isDetected(index, p)) {
            previous.set(index, -1);
            queue.push(index);
        }
    }
    for (let head = 0; head < queue.length; head++) {
        const index = queue[head];
        const c = index % cols;
        const r = Math.floor(index / cols);
        const p = at(c, r);
        if (inRobotZone(p)) {
            const path: Point[] = [];
            for (let i = index; i !== -1; i = previous.get(i)!) path.unshift(at(i % cols, Math.floor(i / cols)));
            return { covered: false, path };
        }
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nc = c + dc;
            const nr = r + dr;
            if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
            const next = nr * cols + nc;
            if (previous.has(next)) continue;
            const q = at(nc, nr);
            const step: Segment = { a: p, b: q };
            if (FENCES.some((f) => segmentsIntersect(step, f))) continue;
            // The light-curtain opening is not a way in for this check: it has its own device.
            if (segmentsIntersect(step, LOADING_OPENING)) continue;
            if (isDetected(next, q)) continue;
            previous.set(next, index);
            queue.push(next);
        }
    }
    return { covered: true, path: [] };
}

/* ---------------- Light curtain (front view of the loading opening) ---------------- */

export const CURTAIN = {
    /** Width of the loading opening. */
    width: 1.2,
    /** Height of the lowest beam above the floor. */
    lowestBeam: 0.2,
    /** The beams stop at or below this height. */
    protectedTop: 1.6,
    /** Full height of the opening shown in the front view. */
    openingHeight: 1.9,
    /** Beam spacings the learner can choose. */
    pitches: [0.02, 0.05, 0.1],
} as const;

export interface CurtainState {
    active: boolean;
    /** Distance between neighbouring beams. */
    pitch: number;
}

/** The test object pushed into the opening: a round bar seen end-on. */
export interface CurtainProbe {
    inserted: boolean;
    /** Height of its centre above the floor. */
    height: number;
    diameter: number;
}

export const PROBE_LIMITS = { height: { min: 0.05, max: 1.85 }, diameter: { min: 0.01, max: 0.2 } } as const;

export const createCurtain = (): CurtainState => ({ active: true, pitch: 0.05 });
export const createProbe = (): CurtainProbe => ({ inserted: false, height: 0.9, diameter: 0.06 });

export function beamHeights(curtain: CurtainState): number[] {
    const count = Math.floor((CURTAIN.protectedTop - CURTAIN.lowestBeam) / curtain.pitch + 1e-9) + 1;
    return Array.from({ length: count }, (_, i) => Math.round((CURTAIN.lowestBeam + i * curtain.pitch) * 1000) / 1000);
}

export type CurtainStatus = 'off' | 'clear' | 'interrupted';

export interface CurtainEvaluation {
    status: CurtainStatus;
    /** Indexes of the interrupted beams, lowest beam first. */
    interruptedBeams: number[];
    /** True when the object is in the opening but no beam sees it. */
    undetectedIntrusion: boolean;
}

/** A beam is interrupted when it passes through the round test object. */
export function evaluateCurtain(curtain: CurtainState, probe: CurtainProbe): CurtainEvaluation {
    if (!curtain.active) return { status: 'off', interruptedBeams: [], undetectedIntrusion: probe.inserted };
    if (!probe.inserted) return { status: 'clear', interruptedBeams: [], undetectedIntrusion: false };
    const interruptedBeams: number[] = [];
    beamHeights(curtain).forEach((z, i) => {
        const beam: Segment = { a: { x: 0, y: z }, b: { x: CURTAIN.width, y: z } };
        // Strictly inside: a beam that only grazes the edge is not blocked.
        if (circleIntersectsSegment({ x: CURTAIN.width / 2, y: probe.height }, probe.diameter / 2 - 1e-9, beam)) interruptedBeams.push(i);
    });
    return { status: interruptedBeams.length ? 'interrupted' : 'clear', interruptedBeams, undetectedIntrusion: interruptedBeams.length === 0 };
}

/* ---------------- Emergency stop devices ---------------- */

export interface EStopDevice {
    id: string;
    name: string;
    /** Position on the floor plan. */
    position: Point;
}

/** The emergency-stop devices of the cell. They form one chain: any one of them opens it. */
export const ESTOP_DEVICES: EStopDevice[] = [
    { id: 'panel', name: 'Operator panel emergency stop', position: { x: 5.2, y: -0.4 } },
    { id: 'loading', name: 'Loading station emergency stop', position: { x: -0.35, y: 1.2 } },
];
