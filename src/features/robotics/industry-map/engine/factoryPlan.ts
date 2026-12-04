/**
 * Task 2 Industry Map: geometry of the factory plan drawing.
 *
 * The research names four zones but gives no floor plan. This layout is drawn by the platform
 * so the zones, their equipment and the links between them can be selected. Positions and
 * sizes are a drawing, not a real factory layout, and no dimension is shown.
 */

export const PLAN_SIZE = { width: 720, height: 460 };

export interface PlanRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export const ZONE_RECTS: Record<string, PlanRect> = {
    'zone-production-line': { x: 16, y: 16, width: 448, height: 250 },
    'zone-logistics-area': { x: 16, y: 282, width: 448, height: 162 },
    'zone-engineering-bay': { x: 480, y: 16, width: 224, height: 250 },
    'zone-control-room': { x: 480, y: 282, width: 224, height: 162 },
};

/** Named areas of the engineering bay (research §7), drawn inside its rectangle. */
export const AREA_RECTS: Record<string, PlanRect> = {
    'area-workbench': { x: 490, y: 58, width: 98, height: 94 },
    'area-cabinet-room': { x: 596, y: 58, width: 98, height: 94 },
    'area-test-cell': { x: 490, y: 160, width: 98, height: 94 },
    'area-workstations': { x: 596, y: 160, width: 98, height: 94 },
};

/** Marker centre for each object-table row. */
export const OBJECT_MARKERS: Record<string, { x: number; y: number }> = {
    'obj-facility': { x: 60, y: 76 },
    'obj-robot-arm': { x: 150, y: 120 },
    'obj-joint-module': { x: 200, y: 86 },
    'obj-controller-cabinet': { x: 96, y: 170 },
    'obj-teach-pendant': { x: 150, y: 180 },
    'obj-end-effectors': { x: 208, y: 140 },
    'obj-plc-rack': { x: 312, y: 86 },
    'obj-conveyor': { x: 300, y: 222 },
    'obj-camera': { x: 262, y: 170 },
    'obj-force-torque': { x: 250, y: 108 },
    'obj-safety': { x: 372, y: 150 },
    'obj-pneumatics': { x: 60, y: 222 },
    'obj-network': { x: 420, y: 86 },
    'obj-amr-fleet': { x: 120, y: 372 },
    'obj-engineering-laptop': { x: 645, y: 216 },
    'obj-electrical-cabinet': { x: 645, y: 114 },
    'obj-maintenance-bay': { x: 539, y: 114 },
    'obj-hmi-scada': { x: 548, y: 368 },
    'obj-mes-screen': { x: 640, y: 368 },
};

/** Conveyor band across the production line. */
export const CONVEYOR_RECT: PlanRect = { x: 40, y: 236, width: 400, height: 14 };

/** Where the AMR mission steps are illustrated. */
export const WAYPOINTS: Record<string, { x: number; y: number; label: string; labelDx: number; labelDy: number }> = {
    'wp-fleet': { x: 120, y: 410, label: 'Fleet and docks', labelDx: 12, labelDy: 18 },
    'wp-aisle': { x: 290, y: 330, label: 'Aisle', labelDx: 12, labelDy: 18 },
    'wp-line-side': { x: 400, y: 274, label: 'Line side', labelDx: -72, labelDy: 30 },
    'wp-charger': { x: 40, y: 330, label: 'Charger', labelDx: -8, labelDy: -12 },
};

/** The illustrated route, in waypoint order. */
export const ROUTE: string[] = ['wp-charger', 'wp-fleet', 'wp-aisle', 'wp-line-side'];

export function rectCentre(r: PlanRect): { x: number; y: number } {
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

export function inside(p: { x: number; y: number }, r: PlanRect): boolean {
    return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
}

const INSET = 22;

/**
 * A straight link between two zones. It starts and ends a little inside each rectangle so the
 * arrow is long enough to see. `offset` separates links that join the same pair of zones.
 */
export function zoneLinkLine(fromZoneId: string, toZoneId: string, offset = 0): { x1: number; y1: number; x2: number; y2: number } | null {
    const a = ZONE_RECTS[fromZoneId];
    const b = ZONE_RECTS[toZoneId];
    if (!a || !b) return null;
    const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    if (overlapY > 2 * INSET) {
        const y = Math.max(a.y, b.y) + overlapY / 2 + offset;
        return b.x > a.x ? { x1: a.x + a.width - INSET, y1: y, x2: b.x + INSET, y2: y } : { x1: a.x + INSET, y1: y, x2: b.x + b.width - INSET, y2: y };
    }
    if (overlapX > 2 * INSET) {
        const x = Math.max(a.x, b.x) + overlapX / 2 + offset;
        return b.y > a.y ? { x1: x, y1: a.y + a.height - INSET, x2: x, y2: b.y + INSET } : { x1: x, y1: a.y + INSET, x2: x, y2: b.y + b.height - INSET };
    }
    const ax = b.x > a.x ? a.x + a.width - INSET : a.x + INSET;
    const ay = b.y > a.y ? a.y + a.height - INSET : a.y + INSET;
    const bx = b.x > a.x ? b.x + INSET : b.x + b.width - INSET;
    const by = b.y > a.y ? b.y + INSET : b.y + b.height - INSET;
    return { x1: ax + offset, y1: ay - offset, x2: bx + offset, y2: by - offset };
}
