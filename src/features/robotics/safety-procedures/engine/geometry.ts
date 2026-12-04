/**
 * Task 12 Safety & Procedures Lab: plane geometry for the safety-device models.
 * Pure functions, metres and radians, cell floor coordinates (X to the right, Y to the back).
 */

export interface Point {
    x: number;
    y: number;
}

export interface Segment {
    a: Point;
    b: Point;
}

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** A circular sector as a polygon: the apex, then points along the arc. */
export function sectorPolygon(apex: Point, heading: number, halfAngle: number, range: number, arcSegments = 36): Point[] {
    const points: Point[] = [{ x: apex.x, y: apex.y }];
    for (let i = 0; i <= arcSegments; i++) {
        const angle = heading - halfAngle + (2 * halfAngle * i) / arcSegments;
        points.push({ x: apex.x + range * Math.cos(angle), y: apex.y + range * Math.sin(angle) });
    }
    return points;
}

/** Even-odd rule. A point exactly on an edge may be reported either way; callers add a radius. */
export function pointInPolygon(p: Point, polygon: Point[]): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const a = polygon[i];
        const b = polygon[j];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
}

export function distanceToSegment(p: Point, s: Segment): number {
    const dx = s.b.x - s.a.x;
    const dy = s.b.y - s.a.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared === 0) return distance(p, s.a);
    const t = Math.min(1, Math.max(0, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / lengthSquared));
    return distance(p, { x: s.a.x + t * dx, y: s.a.y + t * dy });
}

export function polygonEdges(polygon: Point[]): Segment[] {
    return polygon.map((a, i) => ({ a, b: polygon[(i + 1) % polygon.length] }));
}

/** True when any part of the circle lies inside or touches the polygon. */
export function circleIntersectsPolygon(centre: Point, radius: number, polygon: Point[]): boolean {
    if (polygon.length < 3) return false;
    if (pointInPolygon(centre, polygon)) return true;
    return polygonEdges(polygon).some((edge) => distanceToSegment(centre, edge) <= radius);
}

export function circleIntersectsSegment(centre: Point, radius: number, segment: Segment): boolean {
    return distanceToSegment(centre, segment) <= radius;
}

/** Proper crossing or touching of two segments. */
export function segmentsIntersect(p: Segment, q: Segment): boolean {
    const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const d1 = cross(q.a, q.b, p.a);
    const d2 = cross(q.a, q.b, p.b);
    const d3 = cross(p.a, p.b, q.a);
    const d4 = cross(p.a, p.b, q.b);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
    const on = (a: Point, b: Point, c: Point) => Math.min(a.x, b.x) <= c.x && c.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= c.y && c.y <= Math.max(a.y, b.y);
    return (d1 === 0 && on(q.a, q.b, p.a)) || (d2 === 0 && on(q.a, q.b, p.b)) || (d3 === 0 && on(p.a, p.b, q.a)) || (d4 === 0 && on(p.a, p.b, q.b));
}
