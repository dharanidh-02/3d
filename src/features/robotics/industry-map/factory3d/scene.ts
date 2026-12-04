/**
 * Industry Map 3D factory: the scene.
 *
 * Builds one SceneModel for the whole factory and the hierarchy that goes with it:
 *  - the hall, the four research zones and the engineering-bay areas,
 *  - platform-built equipment (fencing, light curtain, camera, racks, AGV, cabinet, workbench,
 *    test cell, workstations, control room),
 *  - the Product Teardowns models of the robot arm, PLC cell, cobots, AMR, safety scanner and
 *    servo motor, embedded with their own hierarchy below their factory node.
 *
 * Geometry is platform-built from simple shapes. It is a generic educational representation,
 * not manufacturer CAD, and every size is a Practice simulation value.
 */

import type { MaterialSpec, SceneModel, ScenePart, Shape, Vec3 } from '../../product-teardowns/module/scene';
import { getProductHierarchy, getRootNode } from '../../product-teardowns/explorer/hierarchy';
import { ENGINEERING_MATERIALS, MATERIALS } from '../../product-teardowns/sector/models/shared';
import { ARM_MODEL } from '../../product-teardowns/sector/models/arm';
import { PLC_MODEL } from '../../product-teardowns/sector/models/plc';
import { COBOT_MODEL, HAND_POSITION } from '../../product-teardowns/sector/models/cobot';
import { AMR_MODEL } from '../../product-teardowns/sector/models/amr';
import { SCANNER_MODEL } from '../../product-teardowns/sector/models/scanner';
import { SERVO_MODEL } from '../../product-teardowns/sector/models/servo';
import { ch, embedParts, mergeMaterials, nid, pid } from './compose';
import { AGV_PATH, AGV_STATIONS, AREA_RECTS, ARM_BASE, ARM_PLACE_POINT, CAMERA_LOCAL_X, CELL_FENCE, HALL, MOUNTS, PLC_MOUNT, WALL_HEIGHT, ZONE_RECTS, rectCentre, rectSize, type Rect } from './layout';
import { F, FACTORY_BASE_NODES, PRODUCT_ROOTS, type FactoryNode, type SimId } from './nodes';
import { FACTORY_PRACTICE, agvPose } from './simulation';

const C = (k: string) => ch('fac', k);
const id = (k: string) => `fac/${k}`;

/* ---------------- Materials ---------------- */

const FACTORY_MATERIALS: Record<string, MaterialSpec> = {
    'f-concrete': { color: '#a7adb3', metalness: 0.05, roughness: 0.9 },
    'f-zone-line': { color: '#c3d3e4', metalness: 0, roughness: 0.9 },
    'f-zone-log': { color: '#cfe0c4', metalness: 0, roughness: 0.9 },
    'f-zone-eng': { color: '#e3d6bf', metalness: 0, roughness: 0.9 },
    'f-zone-ctrl': { color: '#d3cce3', metalness: 0, roughness: 0.9 },
    'f-area': { color: '#efe6d3', metalness: 0, roughness: 0.9 },
    'f-wall': { color: '#cfd5dc', metalness: 0.1, roughness: 0.8, opacity: 0.28 },
    'f-partition': { color: '#bfc6ce', metalness: 0.1, roughness: 0.7, opacity: 0.45 },
    'f-glass': { color: '#9cc3dd', metalness: 0.2, roughness: 0.1, opacity: 0.22 },
    'f-column': { color: '#5f6b78', metalness: 0.6, roughness: 0.4 },
    'f-lamp': { color: '#fff4cf', metalness: 0.1, roughness: 0.3 },
    'f-line-yellow': { color: '#e0b100', metalness: 0, roughness: 0.8 },
    'f-line-green': { color: '#3c9a5f', metalness: 0, roughness: 0.8 },
    'f-tape': { color: '#2563eb', metalness: 0, roughness: 0.7 },
    'f-rack': { color: '#2f5d9e', metalness: 0.5, roughness: 0.5 },
    'f-rack-beam': { color: '#e07b22', metalness: 0.4, roughness: 0.5 },
    'f-tote': { color: '#2b6cb0', metalness: 0.1, roughness: 0.6 },
    'f-pallet': { color: '#b08850', metalness: 0, roughness: 0.9 },
    'f-desk': { color: '#7d838b', metalness: 0.4, roughness: 0.5 },
    'f-desk-top': { color: '#d9d3c4', metalness: 0, roughness: 0.7 },
    'f-bench-top': { color: '#c8a675', metalness: 0, roughness: 0.8 },
    'f-monitor': { color: '#23272c', metalness: 0.3, roughness: 0.5 },
    'f-screen': { color: '#2a7ea8', metalness: 0.1, roughness: 0.3 },
    'f-screen-alarm': { color: '#c0392b', metalness: 0.1, roughness: 0.3 },
    'f-agv': { color: '#e5a50a', metalness: 0.3, roughness: 0.5 },
    'f-tool-red': { color: '#c0392b', metalness: 0.2, roughness: 0.5 },
    'f-beam-clear': { color: '#ef4444', metalness: 0, roughness: 0.5, opacity: 0.35 },
    'f-beam-broken': { color: '#f59e0b', metalness: 0, roughness: 0.5 },
    'f-plate': { color: '#d4a64a', metalness: 0.5, roughness: 0.5 },
    'f-duct': { color: '#9aa0a6', metalness: 0.1, roughness: 0.7 },
    'f-door': { color: '#c3c8ce', metalness: 0.4, roughness: 0.5, opacity: 0.85 },
    'f-flash': { color: '#ffffff', metalness: 0, roughness: 0.2 },
    'f-dock': { color: '#59626c', metalness: 0.5, roughness: 0.5 },
};

/* ---------------- Part helpers ---------------- */

type Extra = Partial<ScenePart>;

function part(key: string, parent: string | null, nodeId: string, label: string, shape: Shape | undefined, material: string | undefined, position: Vec3, extra: Extra = {}): ScenePart {
    return {
        id: id(key),
        parentId: parent,
        label,
        nodeId,
        behaviour: 'equipment',
        role: extra.role ?? label,
        shape,
        material,
        position,
        ...extra,
    };
}
const box = (key: string, parent: string | null, nodeId: string, label: string, size: Vec3, position: Vec3, material: string, extra: Extra = {}) => part(key, parent, nodeId, label, { kind: 'box', size }, material, position, extra);
const cyl = (key: string, parent: string | null, nodeId: string, label: string, radius: number, length: number, position: Vec3, material: string, extra: Extra = {}) =>
    part(key, parent, nodeId, label, { kind: 'cylinder', radius, length }, material, position, extra);
const group = (key: string, parent: string | null, nodeId: string, label: string, position: Vec3, extra: Extra = {}) => part(key, parent, nodeId, label, undefined, undefined, position, extra);

/** A flat floor patch for a rectangle (x, z). */
const floorPatch = (key: string, r: Rect, nodeId: string, label: string, material: string, y: number, extra: Extra = {}) => {
    const [w, d] = rectSize(r);
    const c = rectCentre(r);
    return box(key, null, nodeId, label, [w, 0.02, d], [c[0], y, c[2]], material, extra);
};

/** A thin line on the floor from a to b (x, z). */
function floorLine(key: string, a: [number, number], b: [number, number], nodeId: string, label: string, material: string, width = 0.1): ScenePart {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const yaw = (Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI;
    return box(key, null, nodeId, label, [len, 0.012, width], [(a[0] + b[0]) / 2, 0.025, (a[1] + b[1]) / 2], material, { rotation: [0, yaw, 0] });
}

/** A straight wall or panel run from a to b (x, z). */
function panel(key: string, a: [number, number], b: [number, number], height: number, thick: number, nodeId: string, label: string, material: string, y0 = 0): ScenePart {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const yaw = (Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI;
    return box(key, null, nodeId, label, [len, height, thick], [(a[0] + b[0]) / 2, y0 + height / 2, (a[1] + b[1]) / 2], material, { rotation: [0, yaw, 0] });
}

/* ---------------- Building ---------------- */

function building(): ScenePart[] {
    const out: ScenePart[] = [];
    const [w, d] = rectSize(HALL);
    out.push(box('floor', null, F.building, 'Factory floor', [w + 1, 0.1, d + 1], [0, -0.05, 0], 'f-concrete', { role: 'Concrete floor slab of the hall.' }));
    const zoneMat: Record<string, string> = { [F.line]: 'f-zone-line', [F.logistics]: 'f-zone-log', [F.engineering]: 'f-zone-eng', [F.control]: 'f-zone-ctrl' };
    const zoneLabel: Record<string, string> = { [F.line]: '1. Production line', [F.logistics]: '2. Logistics area', [F.engineering]: '3. Engineering bay', [F.control]: '4. Control room' };
    for (const [zid, r] of Object.entries(ZONE_RECTS)) out.push(floorPatch(`zone-${zid}`, r, zid, zoneLabel[zid], zoneMat[zid], 0.005, { labelled: true, role: 'Zone floor. Select it to select the zone.' }));
    const areaNames: Record<string, string> = { 'area-workbench': 'Workbench', 'area-cabinet-room': 'Cabinet room', 'area-test-cell': 'Test cell', 'area-workstations': 'Workstations' };
    for (const [aid, r] of Object.entries(AREA_RECTS)) out.push(floorPatch(`area-${aid}`, { x0: r.x0 + 0.15, x1: r.x1 - 0.15, z0: r.z0 + 0.15, z1: r.z1 - 0.15 }, aid, areaNames[aid], 'f-area', 0.012, { labelled: true, role: 'Area floor. Select it to select the area.' }));
    // Perimeter walls, cut low and see-through so the inside stays visible.
    const H = WALL_HEIGHT;
    out.push(panel('wall-n', [HALL.x0, HALL.z1], [HALL.x1, HALL.z1], H, 0.2, F.building, 'Hall wall', 'f-wall'));
    out.push(panel('wall-s', [HALL.x0, HALL.z0], [HALL.x1, HALL.z0], H, 0.2, F.building, 'Hall wall', 'f-wall'));
    out.push(panel('wall-w', [HALL.x0, HALL.z0], [HALL.x0, HALL.z1], H, 0.2, F.building, 'Hall wall', 'f-wall'));
    out.push(panel('wall-e', [HALL.x1, HALL.z0], [HALL.x1, HALL.z1], H, 0.2, F.building, 'Hall wall', 'f-wall'));
    // Columns along the walls.
    let k = 0;
    for (let x = HALL.x0; x <= HALL.x1; x += 6)
        for (const z of [HALL.z0, HALL.z1]) out.push(box(`col-${k++}`, null, F.building, 'Steel column', [0.3, H, 0.3], [x, H / 2, z], 'f-column'));
    for (const z of [-6, 0, 6]) for (const x of [HALL.x0, HALL.x1]) out.push(box(`col-${k++}`, null, F.building, 'Steel column', [0.3, H, 0.3], [x, H / 2, z], 'f-column'));
    // Partitions: engineering bay wall, glass control room.
    out.push(panel('part-eng-w1', [2, -12], [2, -7.5], 2.6, 0.12, F.engineering, 'Engineering bay partition', 'f-partition'));
    out.push(panel('part-eng-w2', [2, -5.5], [2, -0.2], 2.6, 0.12, F.engineering, 'Engineering bay partition', 'f-partition'));
    out.push(panel('part-eng-n1', [2.2, 0], [9.2, 0], 2.6, 0.12, F.engineering, 'Engineering bay partition', 'f-partition'));
    out.push(panel('part-eng-n2', [10.8, 0], [18, 0], 2.6, 0.12, F.engineering, 'Engineering bay partition', 'f-partition'));
    out.push(panel('part-eng-mid', [10, -12], [10, -6.8], 2.2, 0.08, F.cabinetRoom, 'Cabinet room wall', 'f-partition'));
    out.push(panel('glass-cr-w1', [2, 0.2], [2, 5], 2.8, 0.06, F.control, 'Control room glazing', 'f-glass'));
    out.push(panel('glass-cr-w2', [2, 6.6], [2, 12], 2.8, 0.06, F.control, 'Control room glazing', 'f-glass'));
    // High-bay lights, four per zone, suspended from the roof structure (roof not drawn).
    let l = 0;
    for (const r of Object.values(ZONE_RECTS)) {
        const [cx, , cz] = rectCentre(r);
        const [zw, zd] = rectSize(r);
        for (const fx of [-0.25, 0.25])
            for (const fz of [-0.25, 0.25])
                out.push(cyl(`lamp-${l++}`, null, F.building, 'High-bay light', 0.35, 0.12, [cx + fx * zw, H - 0.2, cz + fz * zd], 'f-lamp', { glow: { channel: C('screensOn'), material: 'f-lamp' }, role: 'Industrial high-bay light.' }));
    }
    return out;
}

/* ---------------- Production line ---------------- */

function robotCell(): ScenePart[] {
    const out: ScenePart[] = [];
    const f = CELL_FENCE;
    const H = 1.4;
    const gateX0 = ARM_BASE[0] + 0.02;
    const gateX1 = ARM_BASE[0] + 0.64;
    const convZ = PLC_MOUNT.position[2];
    const openZ0 = convZ - 0.29;
    const openZ1 = convZ + 0.29;
    const fence = (k: string, a: [number, number], b: [number, number]) => panel(k, a, b, H, 0.03, F.cellFence, 'Cell fence panel', 'fence', 0.05);
    out.push(fence('fence-s1', [f.x0, f.z0], [gateX0, f.z0]), fence('fence-s2', [gateX1, f.z0], [f.x1, f.z0]));
    out.push(fence('fence-w', [f.x0, f.z0], [f.x0, f.z1]), fence('fence-n', [f.x0, f.z1], [f.x1, f.z1]));
    out.push(fence('fence-e1', [f.x1, f.z0], [f.x1, openZ0]), fence('fence-e2', [f.x1, openZ1], [f.x1, f.z1]));
    let k = 0;
    for (const [x, z] of [
        [f.x0, f.z0],
        [f.x0, f.z1],
        [f.x1, f.z1],
        [f.x1, f.z0],
    ])
        out.push(box(`fence-post-${k++}`, null, F.cellFence, 'Fence post', [0.05, H + 0.05, 0.05], [x, (H + 0.05) / 2, z], 'safety-yellow'));
    // Light curtain across the conveyor opening.
    const cx = f.x1;
    out.push(box('curtain-emitter', null, F.lightCurtain, 'Light curtain emitter', [0.05, 1.9, 0.05], [cx, 0.95, openZ0], 'dark', { behaviour: 'sensor', role: 'Sends the light beams across the opening.', labelled: true }));
    out.push(box('curtain-receiver', null, F.lightCurtain, 'Light curtain receiver', [0.05, 1.9, 0.05], [cx, 0.95, openZ1], 'dark', { behaviour: 'sensor', role: 'Receives every beam; a missing beam opens its safety outputs.' }));
    out.push(box('curtain-receiver-led', id('curtain-receiver'), F.lightCurtain, 'Receiver status LED', [0.06, 0.05, 0.03], [0, 0.97, 0], 'led-off', { behaviour: 'indicator', materialBy: { channel: C('curtainClear'), materials: ['led-bad', 'led-good'] }, role: 'Green while every beam is received, red when one is broken.' }));
    for (let b = 0; b < 8; b++)
        out.push(
            part(`curtain-beam-${b}`, null, F.lightCurtain, 'Light curtain beam', { kind: 'rod', from: [0, 0, openZ0 + 0.03], to: [0, 0, openZ1 - 0.03], radius: 0.006 }, undefined, [cx, 0.98 + b * 0.12, 0], {
                materialBy: { channel: C('curtainClear'), materials: ['f-beam-broken', 'f-beam-clear'] },
                behaviour: 'sensor',
                role: 'One light beam. Drawn so it can be seen; real beams are infrared and invisible.',
            }),
        );
    // Inspection camera with ring light on a gantry over the conveyor, upstream of the cell.
    const camX = PLC_MOUNT.position[0] - CAMERA_LOCAL_X;
    out.push(box('camera-post', null, F.camera, 'Camera mounting post', [0.06, 1.7, 0.06], [camX, 0.85, convZ - 0.45], 'aluminium'));
    out.push(box('camera-arm', null, F.camera, 'Camera mounting arm', [0.05, 0.05, 0.5], [camX, 1.68, convZ - 0.22], 'aluminium'));
    out.push(box('camera-body', null, F.camera, 'Industrial camera', [0.08, 0.1, 0.08], [camX, 1.6, convZ], 'dark', { behaviour: 'sensor', role: 'Takes an image when a part passes under it.', labelled: true, glow: { channel: C('cameraPower'), material: 'led-good' } }));
    out.push(cyl('camera-lens', id('camera-body'), F.camera, 'Lens', 0.025, 0.05, [0, -0.07, 0], 'steel', { behaviour: 'sensor', role: 'Focuses the image of the belt.' }));
    out.push(part('ring-light', id('camera-body'), F.camera, 'Ring light', { kind: 'torus', radius: 0.06, tube: 0.012 }, 'dark', [0, -0.11, 0], { rotation: [90, 0, 0], behaviour: 'indicator', glow: { channel: C('flash'), material: 'f-flash' }, role: 'Flashes to light the part for each image.' }));
    // Outfeed tote where the robot places parts.
    const [px, py, pz] = ARM_PLACE_POINT;
    const toteBottom = py - 0.12;
    out.push(box('tote-stand', null, F.outfeed, 'Tote stand', [0.32, toteBottom, 0.14], [px, toteBottom / 2, pz], 'f-desk'));
    out.push(box('tote', null, F.outfeed, 'Outfeed tote', [0.3, 0.1, 0.14], [px, toteBottom + 0.05, pz], 'f-tote', { labelled: true, role: 'Collects the placed parts.' }));
    for (let t = 1; t <= 4; t++) out.push(box(`tote-part-${t}`, null, F.outfeed, 'Placed part', [0.045, 0.045, 0.045], [px - 0.1 + (t - 1) * 0.065, toteBottom + 0.075, pz], 'carton', { visibleWhen: C(`tote${t}`) }));
    // Pneumatics outside the west fence.
    const pnX = f.x0 - 0.35;
    const pnZ = f.z1 - 0.4;
    out.push(box('frl-plate', null, F.pneumatics, 'Pneumatics panel', [0.04, 0.6, 0.7], [pnX, 1.1, pnZ], 'cabinet-paint', { labelled: true }));
    out.push(cyl('frl-filter', null, F.pneumatics, 'Filter bowl (FRL unit)', 0.035, 0.14, [pnX - 0.05, 1.1, pnZ - 0.2], 'cover-see-through'));
    out.push(cyl('frl-regulator', null, F.pneumatics, 'Regulator with gauge (FRL unit)', 0.03, 0.06, [pnX - 0.05, 1.2, pnZ - 0.08], 'steel'));
    out.push(box('valve-island', null, F.pneumatics, 'Valve island', [0.06, 0.08, 0.3], [pnX - 0.05, 1.1, pnZ + 0.15], 'module'));
    // Safety board, power supply and fan added inside the arm's controller cabinet (research object table).
    const cab = pid('arm', 'controller-cabinet');
    out.push(box('arm-safety-board', cab, F.safetyBoard, 'Safety board', [0.12, 0.03, 0.1], [-0.06, 0.06, -0.15], 'pcb', { behaviour: 'controller', role: 'Watches the E-stops, the gate interlock and the light curtain; removes motor power when one opens.', glow: { channel: C('safetyOk'), material: 'led-good' } }));
    out.push(box('arm-psu', cab, F.cabinetPsu, 'Power supply', [0.08, 0.04, 0.1], [0.07, 0.06, -0.15], 'module', { behaviour: 'controller', role: '24 V supply for the controller electronics.', glow: { channel: C('armPower'), material: 'led-good' } }));
    out.push(cyl('arm-fan', cab, F.cabinetFan, 'Cabinet fan housing', 0.06, 0.02, [0, 0, 0.345], 'dark', { rotation: [90, 0, 0] }));
    out.push(box('arm-fan-blade', id('arm-fan'), F.cabinetFan, 'Fan blades', [0.1, 0.022, 0.02], [0, 0, 0], 'steel', { behaviour: 'rotating', motions: [{ kind: 'rotate', axis: 'y', channel: C('armFan') }], role: 'Turns while the controller is on.' }));
    return out;
}

function lineStations(): ScenePart[] {
    const out: ScenePart[] = [];
    const mark = (k: string, r: Rect, nodeId: string, label: string) => [
        floorLine(`${k}-a`, [r.x0, r.z0], [r.x1, r.z0], nodeId, label, 'f-line-yellow'),
        floorLine(`${k}-b`, [r.x1, r.z0], [r.x1, r.z1], nodeId, label, 'f-line-yellow'),
        floorLine(`${k}-c`, [r.x1, r.z1], [r.x0, r.z1], nodeId, label, 'f-line-yellow'),
        floorLine(`${k}-d`, [r.x0, r.z1], [r.x0, r.z0], nodeId, label, 'f-line-yellow'),
    ];
    const co = MOUNTS.cobot.position;
    out.push(...mark('cobot-mark', { x0: co[0] - 2.2, x1: co[0] + 1.6, z0: co[2] - 1.8, z1: co[2] + 1.8 }, F.cobotStation, 'Cobot station floor marking'));
    const sc = MOUNTS.scanner.position;
    out.push(...mark('scanner-mark', { x0: sc[0] - 2.6, x1: sc[0] + 1, z0: sc[2] - 1.4, z1: sc[2] + 1.8 }, F.scannerStation, 'Machine station floor marking'));
    // Main walkway along the line.
    out.push(floorLine('aisle-1', [-17.6, -1.5], [1.6, -1.5], F.lineAisles, 'Walkway marking', 'f-line-yellow'));
    out.push(floorLine('aisle-2', [-17.6, -0.4], [1.6, -0.4], F.lineAisles, 'Walkway marking', 'f-line-yellow'));
    out.push(floorLine('aisle-3', [-9.5, -11.6], [-9.5, -1.5], F.lineAisles, 'Walkway marking', 'f-line-yellow'));
    return out;
}

/* ---------------- Logistics area ---------------- */

function logistics(): ScenePart[] {
    const out: ScenePart[] = [];
    // Storage racking along the west wall, three bays and three levels.
    const rx0 = -17.7;
    const rx1 = -16.6;
    const zs = [1.2, 3.2, 5.2, 7.2];
    let k = 0;
    for (const z of zs) for (const x of [rx0, rx1]) out.push(box(`rack-up-${k++}`, null, F.racks, 'Rack upright', [0.08, 3, 0.08], [x, 1.5, z], 'f-rack'));
    out[out.length - 1] = { ...out[out.length - 1], labelled: true, label: 'Storage racks' };
    for (const y of [0.15, 1.15, 2.15])
        for (const x of [rx0, rx1]) out.push(box(`rack-beam-${k++}`, null, F.racks, 'Rack beam', [0.06, 0.1, zs[3] - zs[0]], [x, y, (zs[0] + zs[3]) / 2], 'f-rack-beam'));
    for (let bay = 0; bay < 3; bay++)
        for (const y of [0.2, 1.2, 2.2]) {
            const z = (zs[bay] + zs[bay + 1]) / 2;
            out.push(box(`pallet-${k++}`, null, F.racks, 'Pallet', [1.0, 0.12, 1.2], [(rx0 + rx1) / 2, y + 0.06, z], 'f-pallet'));
            if (!(bay === 1 && y > 2)) out.push(box(`tote-${k++}`, null, F.containers, 'Workpiece container', [0.8, 0.4, 1.0], [(rx0 + rx1) / 2, y + 0.32, z], 'f-tote', { role: 'Tote of parts waiting for a transport order.' }));
        }
    // Receiving dock on the north wall.
    out.push(box('dock-post-a', null, F.receiving, 'Dock door frame', [0.2, 3.2, 0.3], [-10.6, 1.6, 11.85], 'f-dock'));
    out.push(box('dock-post-b', null, F.receiving, 'Dock door frame', [0.2, 3.2, 0.3], [-7.4, 1.6, 11.85], 'f-dock'));
    out.push(box('dock-header', null, F.receiving, 'Dock door header', [3.4, 0.3, 0.3], [-9, 3.3, 11.85], 'f-dock'));
    out.push(box('dock-door', null, F.receiving, 'Roller door (half open)', [3, 1.4, 0.06], [-9, 2.45, 11.95], 'steel', { labelled: true, label: 'Receiving dock' }));
    out.push(box('dock-leveller', null, F.receiving, 'Dock leveller', [2.6, 0.05, 1.2], [-9, 0.03, 11.35], 'steel'));
    out.push(box('dock-bumper-a', null, F.receiving, 'Dock bumper', [0.3, 0.3, 0.15], [-10.3, 0.6, 11.75], 'rubber'));
    out.push(box('dock-bumper-b', null, F.receiving, 'Dock bumper', [0.3, 0.3, 0.15], [-7.7, 0.6, 11.75], 'rubber'));
    // AGV guide tape loop and charging contacts.
    AGV_PATH.forEach((a, i) => out.push(floorLine(`agv-tape-${i}`, a, AGV_PATH[(i + 1) % AGV_PATH.length], F.agvPath, 'AGV magnetic guide tape', 'f-tape', 0.06)));
    const rack = AGV_STATIONS.find((s) => s.id === 'rack')!.at;
    out.push(box('agv-charger', null, F.agvCharger, 'AGV charging contacts', [0.5, 0.03, 0.3], [rack[0], 0.03, rack[1]], 'copper', { glow: { channel: C('agvCharging'), material: 'energised' }, role: 'Charge the AGV while it waits at the rack station.' }));
    // AGV, carried by its pose channels.
    out.push(group('agv', null, F.agv, 'Automated guided vehicle', [0, 0, 0], { motions: [{ kind: 'translate', axis: 'x', channel: C('agvX') }, { kind: 'translate', axis: 'z', channel: C('agvZ') }, { kind: 'rotate', axis: 'y', channel: C('agvYaw') }], labelled: true, label: 'AGV' }));
    const agv = id('agv');
    out.push(box('agv-chassis', agv, F.agv, 'AGV chassis', [1.2, 0.28, 0.7], [0, 0.2, 0], 'f-agv', { role: 'Carries the drive, battery and load deck.' }));
    out.push(box('agv-deck', agv, F.agv, 'Load deck', [1.0, 0.04, 0.6], [0, 0.36, 0], 'steel'));
    out.push(box('agv-load', agv, F.agv, 'Load (practice)', [0.8, 0.35, 0.5], [0, 0.56, 0], 'carton', { visibleWhen: C('agvLoaded') }));
    for (const [k2, z] of [
        ['l', 0.37],
        ['r', -0.37],
    ] as const)
        out.push(cyl(`agv-wheel-${k2}`, agv, F.agv, 'Drive wheel', 0.1, 0.06, [0, 0.1, z], 'rubber', { rotation: [90, 0, 0], behaviour: 'rotating', motions: [{ kind: 'rotate', axis: 'y', channel: C('agvWheel'), scale: z > 0 ? -1 : 1 }], role: 'Driven wheel; turns as the AGV moves.' }));
    out.push(box('agv-guide-sensor', agv, F.agv, 'Guide sensor', [0.1, 0.03, 0.4], [0.5, 0.05, 0], 'dark', { behaviour: 'sensor', role: 'Senses the magnetic tape under the front of the AGV and steers it along.' }));
    out.push(box('agv-bumper', agv, F.agv, 'Front bumper', [0.05, 0.12, 0.72], [0.63, 0.15, 0], 'safety-yellow', { behaviour: 'sensor', role: 'Contact bumper: stops the AGV if it touches something.' }));
    out.push(cyl('agv-scanner', agv, F.agv, 'Safety scanner', 0.05, 0.08, [0.55, 0.38, 0.28], 'dark', { behaviour: 'sensor', role: 'Watches the path ahead; an obstacle on the tape stops the AGV.' }));
    out.push(box('agv-battery', agv, F.agv, 'Battery', [0.4, 0.12, 0.4], [-0.35, 0.18, 0], 'battery'));
    out.push(cyl('agv-light', agv, F.agv, 'Status light', 0.03, 0.12, [-0.5, 0.42, 0.28], 'led-off', { materialBy: { channel: C('agvLight'), materials: ['led-off', 'led-good', 'led-warn'] }, behaviour: 'indicator', role: 'Off when stopped, green when driving, amber when waiting for an obstacle.' }));
    const ob = agvPose(FACTORY_PRACTICE.agvObstacleAt);
    out.push(box('agv-obstacle', null, F.agvPath, 'Box on the guide tape (practice)', [0.5, 0.4, 0.5], [ob.x, 0.2, ob.z], 'carton', { visibleWhen: C('agvObstacle') }));
    // Line-side transfer stand and the marked material path to the conveyor infeed.
    const infeedX = PLC_MOUNT.position[0] + 1.5;
    const infeedZ = PLC_MOUNT.position[2];
    out.push(box('transfer-stand', null, F.transfer, 'Line-side transfer stand', [0.8, 0.7, 0.6], [-2.4, 0.35, 1.3], 'f-desk', { labelled: true, label: 'Line-side transfer' }));
    out.push(box('transfer-top', null, F.transfer, 'Roller top', [0.8, 0.04, 0.6], [-2.4, 0.72, 1.3], 'steel'));
    const unload = [MOUNTS.amr.position[0] + 2.5, MOUNTS.amr.position[2] - 1.6] as [number, number];
    out.push(floorLine('flow-1', unload, [-2.4, unload[1]], F.logisticsPaths, 'Material flow path', 'f-line-green', 0.12));
    out.push(floorLine('flow-2', [-2.4, unload[1]], [-2.4, 1.0], F.logisticsPaths, 'Material flow path', 'f-line-green', 0.12));
    out.push(floorLine('flow-3', [-2.4, 1.0], [-2.4, infeedZ + 0.6], F.logisticsPaths, 'Material flow path to the conveyor infeed', 'f-line-green', 0.12));
    out.push(floorLine('flow-4', [-2.4, infeedZ + 0.6], [infeedX, infeedZ + 0.6], F.logisticsPaths, 'Material flow path to the conveyor infeed', 'f-line-green', 0.12));
    return out;
}

/* ---------------- Engineering bay ---------------- */

function desk(k: string, nodeId: string, x: number, z: number, label: string): ScenePart[] {
    return [
        box(`${k}-top`, null, nodeId, label, [1.6, 0.04, 0.8], [x, 0.74, z], 'f-desk-top', { labelled: true }),
        box(`${k}-frame`, null, nodeId, 'Desk frame', [1.5, 0.7, 0.05], [x, 0.36, z - 0.3], 'f-desk'),
        box(`${k}-chair`, null, nodeId, 'Chair', [0.5, 0.06, 0.5], [x, 0.46, z + 0.7], 'dark'),
        box(`${k}-chair-back`, null, nodeId, 'Chair back', [0.5, 0.55, 0.06], [x, 0.75, z + 0.95], 'dark'),
    ];
}

/** A monitor on a desk; the screen is its own node so selecting it opens the screen. */
function monitor(k: string, deskNode: string, screenNode: string, x: number, y: number, z: number, label: string, yawDeg = 0, w = 0.6, h = 0.36): ScenePart[] {
    return [
        box(`${k}-stand`, null, deskNode, 'Monitor stand', [0.05, 0.25, 0.05], [x, y + 0.12, z], 'f-monitor'),
        box(`${k}-bezel`, null, screenNode, label, [w + 0.04, h + 0.04, 0.03], [x, y + 0.25 + h / 2, z], 'f-monitor', { rotation: [0, yawDeg, 0], role: `${label}. Select it to open the screen.` }),
        box(`${k}-screen`, null, screenNode, label, [w, h, 0.01], [x, y + 0.25 + h / 2, z + 0.02], 'f-screen', { rotation: [0, yawDeg, 0], glow: { channel: C('screensOn'), material: 'f-screen' }, behaviour: 'indicator', role: `${label}. Select it to open the screen.` }),
    ];
}

function engineering(): ScenePart[] {
    const out: ScenePart[] = [];
    // Workbench.
    const bx = 5.2;
    const bz = -9;
    const top = 0.975;
    out.push(box('bench-top', null, F.bench, 'Inspection workbench', [2.6, 0.05, 0.9], [bx, top - 0.025, bz], 'f-bench-top', { labelled: true }));
    for (const [dx, dz] of [
        [-1.2, -0.38],
        [1.2, -0.38],
        [-1.2, 0.38],
        [1.2, 0.38],
    ])
        out.push(box(`bench-leg-${dx}-${dz}`, null, F.bench, 'Bench leg', [0.06, top - 0.05, 0.06], [bx + dx, (top - 0.05) / 2, bz + dz], 'f-desk'));
    // Strain-wave gear set and encoder on one vertical input shaft.
    const gx = bx + 0.4;
    out.push(box('gear-stand', null, F.benchGear, 'Gear set stand', [0.22, 0.03, 0.22], [gx, top + 0.015, bz], 'steel'));
    out.push(part('gear-shaft', null, F.benchGear, 'Input shaft', { kind: 'rod', from: [0, 0, 0], to: [0, 0.24, 0], radius: 0.008 }, 'steel', [gx, top + 0.03, bz]));
    out.push(group('gear-input', null, F.benchGear, 'Input (wave generator side)', [gx, top + 0.16, bz], { motions: [{ kind: 'rotate', axis: 'y', channel: C('benchIn') }] }));
    out.push(box('wave-generator', id('gear-input'), F.benchGear, 'Elliptical wave generator', [0.11, 0.025, 0.07], [0, 0, 0], 'steel', { behaviour: 'rotating', role: 'Turned by the input; its ellipse pushes the flexspline teeth into mesh at two points.' }));
    out.push(group('gear-output', null, F.benchGear, 'Output (flexspline)', [gx, top + 0.16, bz], { motions: [{ kind: 'rotate', axis: 'y', channel: C('benchOut') }] }));
    out.push(part('flexspline', id('gear-output'), F.benchGear, 'Flexspline', { kind: 'tube', outer: 0.072, inner: 0.062, length: 0.05 }, 'aluminium', [0, 0, 0], { behaviour: 'rotating', role: 'Thin flexible cup with two fewer teeth than the circular spline; it turns slowly backwards: the output.' }));
    out.push(box('flexspline-mark', id('gear-output'), F.benchGear, 'Output marker', [0.03, 0.055, 0.012], [0.072, 0, 0], 'marker', { behaviour: 'rotating', role: 'Shows the slow output rotation.' }));
    out.push(part('circular-spline', null, F.benchGear, 'Circular spline (fixed)', { kind: 'tube', outer: 0.09, inner: 0.074, length: 0.03 }, 'joint-cap', [gx, top + 0.16, bz], { behaviour: 'fixed', role: 'Rigid ring gear, held fixed in this demonstration.' }));
    out.push(group('enc-input', null, F.benchEncoder, 'Encoder shaft', [gx, top + 0.07, bz], { motions: [{ kind: 'rotate', axis: 'y', channel: C('benchIn') }] }));
    out.push(cyl('enc-disc', id('enc-input'), F.benchEncoder, 'Encoder code disc', 0.065, 0.004, [0, 0, 0], 'encoder-glass', { behaviour: 'sensor', role: 'Turns with the input shaft; the read head counts its pattern.' }));
    out.push(box('enc-disc-mark', id('enc-input'), F.benchEncoder, 'Code disc marker', [0.04, 0.006, 0.008], [0.04, 0, 0], 'marker'));
    out.push(box('enc-head', null, F.benchEncoder, 'Read head', [0.03, 0.03, 0.03], [gx + 0.085, top + 0.07, bz], 'pcb', { behaviour: 'sensor', role: 'Reads the code disc and outputs the angle.' }));
    out.push(box('enc-counter', null, F.benchEncoder, 'Counter display', [0.14, 0.08, 0.03], [gx + 0.25, top + 0.04, bz - 0.25], 'screen-on', { glow: { channel: C('screensOn') }, role: 'Shows the encoder count.' }));
    // Bearings, tools, multimeter, sensors.
    for (let b = 0; b < 3; b++) out.push(part(`bearing-${b}`, null, F.benchBearings, 'Ball bearing', { kind: 'torus', radius: 0.035 + b * 0.008, tube: 0.012 }, 'steel', [bx + 0.85, top + 0.012, bz - 0.2 + b * 0.17], { rotation: [90, 0, 0] }));
    out.push(part('torque-wrench', null, F.benchTools, 'Torque wrench', { kind: 'rod', from: [0, 0, 0], to: [0.42, 0, 0.05], radius: 0.012 }, 'steel', [bx - 1.05, top + 0.015, bz + 0.25]));
    out.push(box('torque-head', null, F.benchTools, 'Torque wrench head', [0.05, 0.03, 0.05], [bx - 1.05, top + 0.015, bz + 0.25], 'steel'));
    out.push(part('screwdriver', null, F.benchTools, 'Screwdriver', { kind: 'rod', from: [0, 0, 0], to: [0.2, 0, 0], radius: 0.004 }, 'steel', [bx - 1.0, top + 0.012, bz - 0.05]));
    out.push(cyl('screwdriver-handle', null, F.benchTools, 'Screwdriver handle', 0.014, 0.1, [bx - 1.05, top + 0.014, bz - 0.05], 'f-tool-red', { rotation: [0, 0, 90] }));
    out.push(box('hex-keys', null, F.benchTools, 'Hex key set', [0.12, 0.02, 0.06], [bx - 0.75, top + 0.01, bz - 0.3], 'dark'));
    out.push(box('multimeter', null, F.benchMeter, 'Multimeter', [0.1, 0.04, 0.18], [bx + 0.95, top + 0.02, bz + 0.3], 'safety-yellow', { behaviour: 'equipment' }));
    out.push(box('multimeter-display', id('multimeter'), F.benchMeter, 'Multimeter display', [0.07, 0.005, 0.05], [0, 0.022, -0.04], 'screen-on'));
    out.push(cyl('prox-sensor', null, F.benchSensors, 'Inductive proximity sensor', 0.012, 0.08, [bx + 0.65, top + 0.012, bz + 0.3], 'steel', { rotation: [0, 0, 90] }));
    out.push(box('pe-sensor', null, F.benchSensors, 'Photoelectric sensor', [0.04, 0.05, 0.03], [bx + 0.65, top + 0.025, bz + 0.15], 'dark'));
    // Lockout station, spare parts shelf, CMMS terminal.
    out.push(box('loto-board', null, F.loto, 'Lockout/tagout board', [1.2, 0.9, 0.05], [3.4, 1.35, -11.85], 'safety-yellow', { labelled: true, label: 'LOTO station' }));
    for (let p = 0; p < 5; p++) out.push(box(`padlock-${p}`, null, F.loto, 'Safety padlock', [0.05, 0.07, 0.03], [2.95 + p * 0.22, 1.45, -11.8], 'f-tool-red'));
    for (let p = 0; p < 5; p++) out.push(box(`tag-${p}`, null, F.loto, 'Danger tag', [0.07, 0.12, 0.01], [2.95 + p * 0.22, 1.2, -11.81], 'connector'));
    out.push(box('spares-shelf', null, F.spares, 'Spare parts shelf', [1.6, 1.8, 0.5], [8.4, 0.9, -11.6], 'f-rack', { labelled: true, label: 'Spare parts' }));
    for (let p = 0; p < 6; p++) out.push(box(`spare-${p}`, null, F.spares, 'Boxed spare part', [0.3, 0.2, 0.3], [7.85 + (p % 3) * 0.55, 0.55 + Math.floor(p / 3) * 0.7, -11.55], 'carton'));
    out.push(box('cmms-post', null, F.cmms, 'Terminal stand', [0.1, 1.1, 0.1], [9.2, 0.55, -7], 'f-desk'));
    out.push(...monitor('cmms', F.cmms, F.cmms, 9.2, 1.0, -7, 'CMMS terminal', 0, 0.5, 0.32));
    // Electrical cabinet in the cabinet room.
    out.push(...cabinet());
    // Test cell.
    out.push(...testCell());
    // Workstations.
    out.push(...desk('ws1', F.ws1, 11.6, -3.2, 'Robot programming desk'));
    out.push(...monitor('ws1-m', F.ws1, F.scrRobotProg, 11.6, 0.76, -3.45, 'Robot programming screen'));
    out.push(...desk('ws2', F.ws2, 14, -3.2, 'PLC programming desk'));
    out.push(...monitor('ws2-m1', F.ws2, F.scrPlcProg, 13.65, 0.76, -3.45, 'PLC programming screen'));
    out.push(...monitor('ws2-m2', F.ws2, F.scrDiag, 14.35, 0.76, -3.45, 'Diagnostics screen'));
    out.push(...desk('ws3', F.ws3, 16.4, -3.2, 'Design and simulation desk'));
    out.push(...monitor('ws3-m1', F.ws3, F.scrCad, 16.05, 0.76, -3.45, 'Layout and design screen'));
    out.push(...monitor('ws3-m2', F.ws3, F.scrSim, 16.75, 0.76, -3.45, 'Simulation screen'));
    return out;
}

function cabinet(): ScenePart[] {
    const out: ScenePart[] = [];
    const root = id('cabinet');
    out.push(group('cabinet', null, F.cabinet, 'Electrical control cabinet', [14, 0, -11.2], { labelled: true }));
    const W = 1.2;
    const Hc = 2.0;
    const D = 0.5;
    const shell = (k: string, size: Vec3, pos: Vec3) => box(k, root, F.cabinet, 'Cabinet enclosure', size, pos, 'cabinet-paint');
    out.push(box('cab-plinth', root, F.cabinet, 'Cabinet plinth', [W, 0.1, D], [0, 0.05, 0], 'dark'));
    out.push(shell('cab-back', [W, Hc, 0.03], [0, 0.1 + Hc / 2, -D / 2]));
    out.push(shell('cab-left', [0.03, Hc, D], [-W / 2, 0.1 + Hc / 2, 0]));
    out.push(shell('cab-right', [0.03, Hc, D], [W / 2, 0.1 + Hc / 2, 0]));
    out.push(shell('cab-top', [W, 0.03, D], [0, 0.1 + Hc, 0]));
    // Door on a hinge at the left front edge; opens with the door channel.
    out.push(group('cab-hinge', root, F.cabDoor, 'Door hinge', [-W / 2, 0.1 + Hc / 2, D / 2], { motions: [{ kind: 'rotate', axis: 'y', channel: C('cabDoor'), scale: 1.75 }], behaviour: 'pivot' }));
    out.push(box('cab-door', id('cab-hinge'), F.cabDoor, 'Cabinet door', [W, Hc, 0.03], [W / 2, 0, 0.015], 'f-door', { role: 'Closes the cabinet; interlocked with the main switch.' }));
    out.push(box('cab-handle', id('cab-hinge'), F.cabDoor, 'Door handle', [0.03, 0.18, 0.04], [W - 0.08, 0, 0.05], 'dark'));
    // Main switch on the right side.
    out.push(group('cab-main', root, F.cabMain, 'Main switch', [W / 2 + 0.03, 1.5, 0.1], { motions: [{ kind: 'rotate', axis: 'x', channel: C('cabMain'), scale: Math.PI / 2 }] }));
    out.push(box('cab-main-handle', id('cab-main'), F.cabMain, 'Main switch handle', [0.04, 0.2, 0.05], [0.02, 0, 0], 'estop-red', { role: 'Turned to ON (horizontal) or OFF (vertical).', labelled: true }));
    out.push(box('cab-main-plate', root, F.cabMain, 'Main switch plate', [0.01, 0.16, 0.16], [W / 2 + 0.02, 1.5, 0.1], 'safety-yellow'));
    // Side filter fan.
    out.push(box('cab-fan-grille', root, F.cabCooling, 'Filter fan grille', [0.02, 0.22, 0.22], [W / 2 + 0.02, 0.5, 0.05], 'f-duct'));
    out.push(group('cab-fan-rotor', root, F.cabCooling, 'Fan rotor', [W / 2 + 0.035, 0.5, 0.05], { motions: [{ kind: 'rotate', axis: 'x', channel: C('cabFan') }] }));
    out.push(box('cab-fan-blade', id('cab-fan-rotor'), F.cabCooling, 'Fan blades', [0.01, 0.2, 0.03], [0, 0, 0], 'dark', { behaviour: 'rotating', role: 'Turns while the cabinet is on.' }));
    // Mounting plate, DIN rails and ducts.
    const z = -D / 2 + 0.03;
    out.push(box('cab-plate', root, F.cabWiring, 'Mounting plate', [W - 0.1, Hc - 0.15, 0.015], [0, 0.1 + Hc / 2, z], 'f-plate'));
    const rails = [1.75, 1.25, 0.75, 0.32];
    rails.forEach((y, i) => out.push(box(`cab-rail-${i}`, root, F.cabWiring, 'DIN rail', [W - 0.2, 0.035, 0.01], [0, y, z + 0.015], 'din-rail')));
    [2.0, 1.5, 1.0, 0.55].forEach((y, i) => out.push(box(`cab-duct-${i}`, root, F.cabWiring, 'Wiring duct', [W - 0.2, 0.06, 0.06], [0, y, z + 0.04], 'f-duct')));
    out.push(box('cab-duct-l', root, F.cabWiring, 'Wiring duct', [0.06, 1.55, 0.06], [-W / 2 + 0.08, 1.2, z + 0.04], 'f-duct'));
    out.push(box('cab-duct-r', root, F.cabWiring, 'Wiring duct', [0.06, 1.55, 0.06], [W / 2 - 0.08, 1.2, z + 0.04], 'f-duct'));
    out.push(box('cab-terminals', root, F.cabWiring, 'Terminal blocks', [W - 0.25, 0.08, 0.05], [0, rails[3], z + 0.04], 'connector', { role: 'Field wiring lands here before going to the modules.' }));
    const zm = z + 0.06;
    const led = (k: string, parent: string, node: string, pos: Vec3, channel: string, label: string) => box(k, parent, node, label, [0.015, 0.015, 0.01], pos, 'led-off', { materialBy: { channel, materials: ['led-off', 'led-good'] }, behaviour: 'indicator' });
    // Top rail: breakers and contactors.
    for (let b = 0; b < 5; b++) out.push(box(`cab-breaker-${b}`, root, F.cabBreakers, 'Circuit breaker', [0.05, 0.09, 0.07], [-0.38 + b * 0.065, rails[0], zm], 'module'));
    for (let b = 0; b < 2; b++) out.push(box(`cab-contactor-${b}`, root, F.cabBreakers, 'Contactor', [0.06, 0.09, 0.09], [0.12 + b * 0.09, rails[0], zm + 0.01], 'dark'));
    // Middle rail: PSU, CPU, I/O and comms.
    out.push(box('cab-psu', root, F.cabPsu, '24 V power supply', [0.14, 0.13, 0.11], [-0.36, rails[1], zm + 0.01], 'module', { labelled: true }));
    out.push(led('cab-psu-led', id('cab-psu'), F.cabPsu, [0.05, 0.05, 0.06], C('cabMain'), 'DC OK LED'));
    out.push(box('cab-cpu', root, F.cabCpu, 'PLC CPU', [0.1, 0.13, 0.1], [-0.2, rails[1], zm + 0.01], 'dark', { labelled: true }));
    out.push(led('cab-cpu-run', id('cab-cpu'), F.cabCpu, [-0.03, 0.04, 0.055], C('cabMain'), 'RUN LED'));
    for (let m = 0; m < 4; m++) {
        out.push(box(`cab-io-${m}`, root, F.cabIo, m < 2 ? 'Digital input module' : m === 2 ? 'Digital output module' : 'Analogue input module', [0.035, 0.13, 0.1], [-0.12 + m * 0.04, rails[1], zm + 0.01], 'module'));
        out.push(led(`cab-io-led-${m}`, id(`cab-io-${m}`), F.cabIo, [0, 0.04, 0.055], C('cabBlink'), 'I/O status LED'));
    }
    out.push(box('cab-comms', root, F.cabComms, 'Communication module', [0.05, 0.13, 0.1], [0.08, rails[1], zm + 0.01], 'module'));
    out.push(led('cab-comms-led', id('cab-comms'), F.cabComms, [0, 0.04, 0.055], C('cabBlink'), 'Network activity LED'));
    out.push(box('cab-switch', root, F.cabComms, 'Ethernet switch', [0.12, 0.13, 0.08], [0.22, rails[1], zm], 'dark'));
    // Lower rail: servo drives and safety relay.
    for (let d = 0; d < 3; d++) {
        out.push(box(`cab-drive-${d}`, root, F.cabDrives, 'Servo drive', [0.09, 0.3, 0.18], [-0.32 + d * 0.11, rails[2] + 0.06, zm + 0.05], 'module', { labelled: d === 0, label: d === 0 ? 'Servo drives' : 'Servo drive' }));
        out.push(led(`cab-drive-led-${d}`, id(`cab-drive-${d}`), F.cabDrives, [0, 0.12, 0.095], C('cabMain'), 'Drive ready LED'));
    }
    out.push(box('cab-safety', root, F.cabSafety, 'Safety relay', [0.05, 0.12, 0.1], [0.1, rails[2], zm + 0.01], 'safety-yellow', { labelled: true }));
    out.push(led('cab-safety-led', id('cab-safety'), F.cabSafety, [0, 0.04, 0.055], C('cabMain'), 'Safety relay LED'));
    // A few visible wires from modules to the ducts.
    for (const [k, x] of [
        ['w1', -0.36],
        ['w2', -0.2],
        ['w3', -0.1],
        ['w4', 0.08],
    ] as const)
        out.push(part(`cab-${k}`, root, F.cabWiring, 'Wire', { kind: 'rod', from: [0, 0, 0], to: [0, 0.2, 0], radius: 0.004 }, 'copper', [x, rails[1] + 0.06, zm + 0.03]));
    return out;
}

function testCell(): ScenePart[] {
    const out: ScenePart[] = [];
    const r: Rect = { x0: 3.4, x1: 9.4, z0: -5.6, z1: -0.7 };
    const fence = (k: string, a: [number, number], b: [number, number]) => panel(k, a, b, 1.4, 0.03, F.testFence, 'Test cell fence', 'fence', 0.05);
    out.push(fence('tc-f1', [r.x0, r.z0], [r.x1, r.z0]), fence('tc-f2', [r.x1, r.z0], [r.x1, r.z1]), fence('tc-f3', [r.x0, r.z1], [7.4, r.z1]), fence('tc-f4', [r.x0, r.z0], [r.x0, r.z1]));
    // Measuring device where the practice hand is (cobot frame is Z-up, rotated into the scene).
    const tc = MOUNTS.tc.position;
    const hx = tc[0] + HAND_POSITION[0];
    const hz = tc[2] - HAND_POSITION[1];
    out.push(box('tc-fixture', null, F.testFixture, 'Test fixture', [0.32, 0.04, 0.32], [hx, 0.02, hz], 'steel'));
    out.push(box('tc-gauge', null, F.forceGauge, 'Force measuring device (practice)', [0.1, 0.05, 0.1], [hx, 0.065, hz], 'safety-yellow', { glow: { channel: ch('tc', 'ftLoad'), material: 'led-warn' }, behaviour: 'sensor', role: 'Glows with the contact force the simulation computes.', labelled: true }));
    out.push(...desk('tc-desk', F.daq, 8.4, -1.6, 'Test bench desk'));
    out.push(box('tc-daq', null, F.daq, 'Data acquisition unit', [0.3, 0.1, 0.22], [8.9, 0.81, -1.75], 'module'));
    out.push(...monitor('tc-pc', F.testPc, F.testPc, 8.1, 0.76, -1.85, 'Test control PC'));
    return out;
}

/* ---------------- Control room ---------------- */

function controlRoom(): ScenePart[] {
    const out: ScenePart[] = [];
    out.push(box('wall-frame', null, F.videoWall, 'Video wall frame', [9.2, 2.7, 0.12], [10, 1.95, 11.75], 'f-monitor', { labelled: true, label: 'Monitoring video wall' }));
    const screens: [string, string, number, number][] = [
        [F.scrScada, 'SCADA overview', 6.85, 2.6],
        [F.scrAlarms, 'Alarm list', 8.95, 2.6],
        [F.scrRobots, 'Robot status', 11.05, 2.6],
        [F.scrPlc, 'PLC monitoring', 13.15, 2.6],
        [F.scrProduction, 'Production', 7.9, 1.32],
        [F.scrNetwork, 'Network', 10.0, 1.32],
        [F.scrMes, 'MES: orders, counts, quality', 12.1, 1.32],
    ];
    screens.forEach(([node, label, x, y], i) =>
        out.push(
            box(`vw-${i}`, null, node, label, [2.0, 1.15, 0.03], [x, y, 11.67], 'f-screen', {
                labelled: true,
                role: `${label}. Select it to open the screen.`,
                behaviour: 'indicator',
                ...(node === F.scrAlarms ? { materialBy: { channel: C('alarm'), materials: ['f-screen', 'f-screen-alarm'] } } : { glow: { channel: C('screensOn'), material: 'f-screen' } }),
            }),
        ),
    );
    // Operator desk with three monitors facing the wall.
    for (const [k, x] of [
        ['a', 8.2],
        ['b', 10],
        ['c', 11.8],
    ] as const) {
        out.push(box(`cr-desk-${k}`, null, F.crDesk, 'Operator desk', [1.8, 0.04, 0.8], [x, 0.74, 7.8], 'f-desk-top', { labelled: k === 'b', label: 'Operator desk' }));
        out.push(box(`cr-desk-frame-${k}`, null, F.crDesk, 'Desk frame', [1.7, 0.7, 0.05], [x, 0.36, 8.15], 'f-desk'));
        out.push(box(`cr-mon-${k}`, null, F.crDesk, 'Operator monitor', [0.6, 0.36, 0.03], [x, 1.08, 8.05], 'f-monitor'));
        out.push(box(`cr-chair-${k}`, null, F.crDesk, 'Chair', [0.5, 0.06, 0.5], [x, 0.46, 7.1], 'dark'));
    }
    out.push(box('cr-hmi-post', null, F.crHmi, 'HMI stand', [0.08, 1.1, 0.08], [4.2, 0.55, 6], 'f-desk'));
    out.push(...monitor('cr-hmi', F.crHmi, F.crHmi, 4.2, 1.0, 6, 'Control-room HMI', 90, 0.45, 0.3));
    return out;
}

/* ---------------- Embedded products ---------------- */

interface Embed {
    sim: Exclude<SimId, 'fac'>;
    model: SceneModel;
    practiceNodeId: string;
    practiceName: string;
    /** Product part id → factory node, for parts the factory names itself (joint 2, conveyor, stations). */
    overrides?: (partId: string) => string | undefined;
    drop?: string[];
    /** Product part ids that carry the equipment name label in the factory. */
    labelParts?: Record<string, string>;
}

const J2: Record<string, string> = {
    'j2-drive': F.joint2,
    'j2-coupling': F.joint2,
    'j2-reducer': F.j2Gear,
    'j2-motor': F.j2Motor,
    'j2-rotor': F.j2Motor,
    'j2-rotor-core': F.j2Motor,
    'j2-rotor-mark': F.j2Motor,
    'j2-brake': F.j2Brake,
    'j2-encoder': F.j2Encoder,
};

const plcConveyorIds = new Set<string>();
for (const p of PLC_MODEL.parts) {
    let cur: ScenePart | undefined = p;
    while (cur && cur.id !== 'conveyor') cur = PLC_MODEL.parts.find((x) => x.id === cur!.parentId);
    if (cur) plcConveyorIds.add(p.id);
}

const EMBEDS: Embed[] = [
    {
        sim: 'arm',
        model: ARM_MODEL,
        practiceNodeId: F.armPractice,
        practiceName: 'Practice gripper and carried part',
        overrides: (p) => J2[p] ?? (['fence-post', 'gate-hinge', 'gate'].includes(p) ? F.door : undefined),
        labelParts: { robot: 'Robot arm', 'controller-cabinet': 'Robot controller cabinet', 'teach-pendant': 'Teach pendant', 'j2-motor': 'Joint 2' },
    },
    {
        sim: 'plc',
        model: PLC_MODEL,
        practiceNodeId: F.plcPractice,
        practiceName: 'PLC cell cabinet panel and operator post (practice)',
        overrides: (p) => (p === 'photo-eye' || p === 'reflector' ? F.photoEye : plcConveyorIds.has(p) ? F.conveyor : undefined),
        labelParts: { cabinet: 'PLC cabinet', 'hmi-panel': 'Cell HMI', conveyor: 'Conveyor', 'remote-io': 'Remote I/O' },
    },
    { sim: 'cobot', model: COBOT_MODEL, practiceNodeId: F.cobotPractice, practiceName: 'Practice person, hand and gripper', labelParts: { robot: 'Collaborative robot' } },
    { sim: 'scanner', model: SCANNER_MODEL, practiceNodeId: F.scannerPractice, practiceName: 'Practice machine and test object', labelParts: { scanner: 'Safety laser scanner', 'machine-base': 'Guarded machine' } },
    {
        sim: 'amr',
        model: AMR_MODEL,
        practiceNodeId: F.amrMap,
        practiceName: 'AMR practice floor',
        overrides: (p) => (p === 'pick-mark' ? F.loadStation : p === 'drop-mark' ? F.unloadStation : p === 'shelf-island' ? F.amrShelves : undefined),
        labelParts: { amr: 'AMR', 'charging-dock': 'Charging station', 'fleet-manager': 'Fleet manager', 'pick-mark': 'Loading station', 'drop-mark': 'Unloading station (line side)' },
    },
    { sim: 'tc', model: COBOT_MODEL, practiceNodeId: F.testCobotPractice, practiceName: 'Practice hand and gripper (test cell)', labelParts: { robot: 'Cobot under test' } },
    { sim: 'servo', model: SERVO_MODEL, practiceNodeId: F.benchServo, practiceName: 'Output pointer (practice marker)', labelParts: { 'motor-frame': 'Servo motor' } },
];

function embedded(): ScenePart[] {
    const out: ScenePart[] = [];
    for (const e of EMBEDS) {
        const m = MOUNTS[e.sim];
        const mountId = `mount/${e.sim}`;
        const root = PRODUCT_ROOTS.find((r) => r.sim === e.sim)!;
        const rootNode = getRootNode(root.productId)!.nodeId;
        out.push({ id: mountId, parentId: null, label: root.name, nodeId: nid(e.sim, rootNode), behaviour: 'structure', role: `Places the ${root.name.toLowerCase()} in the factory.`, position: m.position, rotation: m.yawDeg ? [0, m.yawDeg, 0] : undefined, scale: m.scale });
        const parts = embedParts(e.model, { prefix: e.sim, mountPartId: mountId, practiceNodeId: e.practiceNodeId, dropPartIds: e.drop });
        for (const p of parts) {
            const local = p.id.slice(e.sim.length + 1);
            const over = e.overrides?.(local);
            const label = e.labelParts?.[local];
            out.push({ ...p, nodeId: over ?? p.nodeId, ...(label ? { labelled: true, label } : {}) });
        }
    }
    return out;
}

/* ---------------- Model and hierarchy ---------------- */

export const FACTORY_SCENE: SceneModel = {
    parts: [...building(), ...robotCell(), ...lineStations(), ...logistics(), ...engineering(), ...controlRoom(), ...embedded()],
    materials: mergeMaterials(MATERIALS, ENGINEERING_MATERIALS, FACTORY_MATERIALS),
    viewDistance: 40,
    target: [0, 0, 0],
    provenance:
        'Platform-built 3D factory: the hall, zones and equipment are drawn from simple shapes, and the robot arm, PLC cell, cobots, AMR, safety scanner and servo motor are the same models used in Product Teardowns. It is a generic educational representation, not manufacturer CAD and not a digital twin of a real factory. All dimensions, positions and timings are Practice simulation values.',
    omissions: [
        'No roof, cable trays, utilities or fire protection are drawn.',
        'Equipment is placed for teaching; the layout is not a validated factory or cell design.',
        'No collision checking: the simulation does not check machines or people against each other.',
        'The AMR uses the Product Teardowns practice navigation; there is no SLAM and no fleet manager beyond the practice mission.',
        'The camera counts images; no image processing or defect detection is modelled.',
        'Air, power and network cables are not drawn; network links are shown on the network screen.',
    ],
};

/* Product hierarchy nodes below each embedded product. */
function productNodes(): FactoryNode[] {
    const out: FactoryNode[] = [];
    const modelled = new Set(FACTORY_SCENE.parts.map((p) => p.nodeId).filter((x): x is string => !!x));
    for (const r of PRODUCT_ROOTS) {
        const nodes = getProductHierarchy(r.productId);
        const e = EMBEDS.find((x) => x.sim === r.sim)!;
        const roles = new Map<string, string>();
        for (const p of e.model.parts) if (p.nodeId && !roles.has(p.nodeId)) roles.set(p.nodeId, p.role);
        for (const n of nodes) {
            const isRoot = n.parentNodeId === null;
            const fid = nid(r.sim, n.nodeId);
            out.push({
                id: fid,
                name: isRoot ? r.name : n.name,
                parentId: isRoot ? r.parentId : nid(r.sim, n.parentNodeId!),
                kind: isRoot ? 'equipment' : n.childNodeIds.length ? 'assembly' : 'component',
                zoneId: null,
                category: isRoot ? 'Machine' : n.entityType.replace(/-/g, ' '),
                does: roles.get(n.nodeId) ?? (isRoot ? `The ${r.name.toLowerCase()} from Product Teardowns.` : `Part of the ${r.name.toLowerCase()}.`),
                evidence: isRoot ? r.evidence : n.placementEvidence,
                evidenceNote: isRoot ? r.evidenceNote : 'Placement in the product hierarchy, as recorded in Product Teardowns.',
                geometry: modelled.has(fid) ? 'product-model' : 'none',
                objectId: isRoot ? r.objectId : undefined,
                sceneGraphId: isRoot ? r.sceneGraphId : undefined,
                teardownProductId: r.productId,
                productNodeId: n.nodeId,
                componentIds: n.entityType === 'component' ? [n.entityId] : [],
                sim: r.sim,
                frame: isRoot ? r.frame : Math.max(1, r.frame * 0.4),
            });
        }
        out.push({ id: e.practiceNodeId, name: e.practiceName, parentId: nid(r.sim, getRootNode(r.productId)!.nodeId), kind: 'practice', zoneId: null, category: 'Practice equipment', does: 'Practice items the simulation needs that are not part of the product.', evidence: 'Generic', evidenceNote: 'Practice simulation equipment.', geometry: 'platform-built', sim: r.sim, frame: r.frame });
    }
    return out;
}

const ARM_ROOT = nid('arm', getRootNode('product-robot-arm')!.nodeId);
const ARM_CONTROLLER = nid('arm', 'M1::robot-control-systems::robot-controller');
const PARENT_FIX: Record<string, string> = { [F.joint2]: ARM_ROOT, [F.safetyBoard]: ARM_CONTROLLER, [F.cabinetPsu]: ARM_CONTROLLER, [F.cabinetFan]: ARM_CONTROLLER };

export const FACTORY_NODES: FactoryNode[] = (() => {
    const base = FACTORY_BASE_NODES.map((n) => (PARENT_FIX[n.id] ? { ...n, parentId: PARENT_FIX[n.id] } : n));
    // Practice nodes already defined in the base list (AMR floor) are not repeated.
    const ids = new Set(base.map((n) => n.id));
    const all = [...base, ...productNodes().filter((n) => !ids.has(n.id))];
    // Zone of every node from its ancestors.
    const byId = new Map(all.map((n) => [n.id, n]));
    const zoneOf = (n: FactoryNode): string | null => {
        let cur: FactoryNode | undefined = n;
        while (cur) {
            if (cur.kind === 'zone') return cur.id;
            cur = cur.parentId ? byId.get(cur.parentId) : undefined;
        }
        return null;
    };
    return all.map((n) => ({ ...n, zoneId: n.zoneId ?? zoneOf(n) }));
})();

/**
 * Nodes that stand for one instance of a product part type. Selecting the product's
 * part type (for example the arm's servo motors) also lights the instance (the J2 motor).
 */
export const LINKED_NODES: Record<string, string[]> = {
    [nid('arm', 'M1::actuation-and-drive-systems::servo-motor')]: [F.j2Motor],
    [nid('arm', 'M1::manipulator-and-mechanical-structure::cycloidal-rv-reducer')]: [F.j2Gear],
    [nid('arm', 'M1::sensing-and-instrumentation::absolute-encoder')]: [F.j2Encoder],
    [nid('arm', 'M1::actuation-and-drive-systems::holding-brake')]: [F.j2Brake],
    [nid('arm', 'M1::safety-systems::safety-interlock')]: [F.door],
};
