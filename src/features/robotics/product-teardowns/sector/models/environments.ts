/**
 * Task 3 Product Teardowns: the industrial environments of the CAD workspace, for the arm, cobot,
 * AMR, safety scanner and PLC cell. (The servo's test bench is in servoCad.ts.)
 *
 * Each environment is drawn equipment around the same interactive product: floor, guarding,
 * tables, racking, cabinets. It is placed from the product model's own measured positions (floor
 * level, pick and place points, existing fence and gate). Only parts that name a simulation
 * channel move; everything else is drawn and not simulated, and its role says so.
 */

import type { CadEnvironment } from '../../module/cadAssembly';
import type { MaterialSpec, ScenePart, Vec3 } from '../../module/scene';

const MATERIALS: Record<string, MaterialSpec> = {
    'env-floor': { color: '#6a6e72', metalness: 0.05, roughness: 0.92 },
    'env-wall': { color: '#9aa1a8', metalness: 0.05, roughness: 0.9 },
    'env-mesh': { color: '#2b2f33', metalness: 0.6, roughness: 0.5, opacity: 0.35 },
    'env-post': { color: '#e0b000', metalness: 0.3, roughness: 0.55 },
    'env-hazard': { color: '#f2c200', metalness: 0.2, roughness: 0.6 },
    'env-steel': { color: '#7d858d', metalness: 0.75, roughness: 0.35 },
    'env-frame': { color: '#3d4a5a', metalness: 0.55, roughness: 0.45 },
    'env-table-top': { color: '#8a8f94', metalness: 0.5, roughness: 0.5 },
    'env-rack-upright': { color: '#2f5b8a', metalness: 0.5, roughness: 0.45 },
    'env-rack-beam': { color: '#e07a1f', metalness: 0.4, roughness: 0.5 },
    'env-pallet': { color: '#a07a4a', metalness: 0, roughness: 0.85 },
    'env-carton': { color: '#b08a5a', metalness: 0, roughness: 0.9 },
    'env-cabinet': { color: '#c9cdd1', metalness: 0.3, roughness: 0.5 },
    'env-lamp-red': { color: '#b3261e', metalness: 0.1, roughness: 0.4 },
    'env-lamp-amber': { color: '#d98a1a', metalness: 0.1, roughness: 0.4 },
    'env-lamp-green': { color: '#2e8a43', metalness: 0.1, roughness: 0.4 },
    'env-person': { color: '#5b7fa6', metalness: 0, roughness: 0.8 },
    'env-rubber': { color: '#2a2a2a', metalness: 0, roughness: 0.9 },
};

/* ---------------- Kit ---------------- */

type Part = Omit<ScenePart, 'nodeId' | 'behaviour'> & { behaviour?: ScenePart['behaviour'] };
const E = (p: Part): ScenePart => ({ behaviour: 'equipment', nodeId: null, ...p });
const DRAWN = 'Drawn equipment; not simulated.';

const root = (id: string, label: string): ScenePart => E({ id, parentId: null, label, role: `Equipment around the product. ${DRAWN}` });

/** A floor slab whose top face is at y. */
const floor = (id: string, parent: string, centre: [number, number], size: [number, number], y: number, label = 'Floor'): ScenePart =>
    E({ id, parentId: parent, label, role: `Floor of the area. ${DRAWN}`, shape: { kind: 'box', size: [size[0], 0.04, size[1]] }, material: 'env-floor', position: [centre[0], y - 0.02, centre[1]] });

/** Angle about Y that turns local +X towards the direction (dx, dz). */
const heading = (dx: number, dz: number) => (Math.atan2(-dz, dx) * 180) / Math.PI;

/** A painted floor line from a to b. */
const stripe = (id: string, parent: string, a: [number, number], b: [number, number], y: number, label = 'Floor marking'): ScenePart => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    return E({ id, parentId: parent, label, role: `Painted line marking a walkway or hazard boundary. ${DRAWN}`, shape: { kind: 'box', size: [Math.hypot(dx, dz), 0.006, 0.07] }, material: 'env-hazard', position: [(a[0] + b[0]) / 2, y + 0.003, (a[1] + b[1]) / 2], rotation: [0, heading(dx, dz), 0] });
};

/** Mesh guard fence from a to b: posts at most 1.2 apart, mesh panels and a top rail. */
function fence(id: string, parent: string, a: [number, number], b: [number, number], y: number, height: number): ScenePart[] {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(length / 1.2));
    const rot: Vec3 = [0, heading(dx, dz), 0];
    const at = (t: number): [number, number] => [a[0] + dx * t, a[1] + dz * t];
    const out: ScenePart[] = [];
    for (let i = 0; i <= n; i += 1) {
        const [x, z] = at(i / n);
        out.push(E({ id: `${id}-post-${i}`, parentId: parent, label: 'Guard fence post', role: `Steel post holding the mesh panels. ${DRAWN}`, shape: { kind: 'box', size: [0.05, height, 0.05] }, material: 'env-post', position: [x, y + height / 2, z] }));
    }
    for (let i = 0; i < n; i += 1) {
        const [x, z] = at((i + 0.5) / n);
        const w = length / n - 0.06;
        out.push(E({ id: `${id}-panel-${i}`, parentId: parent, label: 'Guard fence mesh panel', role: `Welded mesh panel that keeps people out of the hazard zone. ${DRAWN}`, shape: { kind: 'box', size: [w, height - 0.16, 0.012] }, material: 'env-mesh', position: [x, y + 0.08 + (height - 0.16) / 2, z], rotation: rot }));
        out.push(E({ id: `${id}-rail-${i}`, parentId: parent, label: 'Guard fence top rail', role: `Top frame of the mesh panel. ${DRAWN}`, shape: { kind: 'box', size: [w, 0.03, 0.03] }, material: 'env-post', position: [x, y + height - 0.06, z], rotation: rot }));
    }
    return out;
}

/** Table with its top face at topY and legs to the floor at floorY. */
function table(id: string, parent: string, label: string, role: string, centre: [number, number], size: [number, number], topY: number, floorY: number): ScenePart[] {
    const legH = topY - 0.04 - floorY;
    const [cx, cz] = centre;
    const legs: [number, number][] = [
        [cx - size[0] / 2 + 0.04, cz - size[1] / 2 + 0.04],
        [cx + size[0] / 2 - 0.04, cz - size[1] / 2 + 0.04],
        [cx - size[0] / 2 + 0.04, cz + size[1] / 2 - 0.04],
        [cx + size[0] / 2 - 0.04, cz + size[1] / 2 - 0.04],
    ];
    return [
        E({ id: `${id}-top`, parentId: parent, label, role: `${role} ${DRAWN}`, shape: { kind: 'box', size: [size[0], 0.04, size[1]] }, material: 'env-table-top', position: [cx, topY - 0.02, cz] }),
        ...legs.map(([x, z], i) => E({ id: `${id}-leg-${i + 1}`, parentId: parent, label: `${label} leg`, role: `Table leg. ${DRAWN}`, shape: { kind: 'box', size: [0.05, legH, 0.05] }, material: 'env-frame', position: [x, floorY + legH / 2, z] })),
    ];
}

/** A carton standing on a surface whose top is at y. */
const carton = (id: string, parent: string, at: [number, number], size: Vec3, y: number): ScenePart =>
    E({ id, parentId: parent, label: 'Carton', role: `Stored goods. ${DRAWN}`, shape: { kind: 'box', size }, material: 'env-carton', position: [at[0], y + size[1] / 2, at[1]] });

/** Pallet racking along X: uprights, beams at each level and loaded pallets. */
function racking(id: string, parent: string, x0: number, x1: number, z: number, depth: number, levels: number[], floorY: number): ScenePart[] {
    const out: ScenePart[] = [];
    const bays = Math.max(1, Math.round((x1 - x0) / 2.4));
    const bay = (x1 - x0) / bays;
    const top = levels[levels.length - 1] + 0.9;
    for (let i = 0; i <= bays; i += 1) {
        const x = x0 + i * bay;
        for (const side of [-1, 1]) out.push(E({ id: `${id}-upright-${i}-${side < 0 ? 'b' : 'f'}`, parentId: parent, label: 'Rack upright', role: `Upright frame of the pallet racking. ${DRAWN}`, shape: { kind: 'box', size: [0.08, top, 0.08] }, material: 'env-rack-upright', position: [x, floorY + top / 2, z + (side * depth) / 2] }));
    }
    for (let i = 0; i < bays; i += 1) {
        const x = x0 + (i + 0.5) * bay;
        levels.forEach((h, k) => {
            for (const side of [-1, 1]) out.push(E({ id: `${id}-beam-${i}-${k}-${side < 0 ? 'b' : 'f'}`, parentId: parent, label: 'Rack beam', role: `Load beam that carries the pallets. ${DRAWN}`, shape: { kind: 'box', size: [bay - 0.08, 0.1, 0.05] }, material: 'env-rack-beam', position: [x, floorY + h - 0.05, z + (side * depth) / 2] }));
            const pallet = floorY + h;
            out.push(E({ id: `${id}-pallet-${i}-${k}`, parentId: parent, label: 'Pallet', role: `Wooden pallet on the racking. ${DRAWN}`, shape: { kind: 'box', size: [bay * 0.7, 0.14, depth * 0.85] }, material: 'env-pallet', position: [x, pallet + 0.07, z] }));
            out.push(carton(`${id}-load-${i}-${k}`, parent, [x, z], [bay * 0.6, 0.55, depth * 0.75], pallet + 0.14));
        });
    }
    return out;
}

/** Signal tower: pole and three lamp segments. Drawn only. */
function signalTower(id: string, parent: string, at: [number, number], floorY: number, height: number): ScenePart[] {
    return [
        E({ id: `${id}-pole`, parentId: parent, label: 'Signal tower pole', role: `Pole of the signal tower. ${DRAWN}`, shape: { kind: 'cylinder', radius: 0.02, length: height }, material: 'env-steel', position: [at[0], floorY + height / 2, at[1]] }),
        ...(['env-lamp-green', 'env-lamp-amber', 'env-lamp-red'] as const).map((m, i) =>
            E({ id: `${id}-lamp-${i + 1}`, parentId: parent, label: 'Signal tower lamp', role: `Lamp segment of the signal tower. Drawn only: it does not light with the simulation.`, shape: { kind: 'cylinder', radius: 0.045, length: 0.09, segments: 24 }, material: m, position: [at[0], floorY + height + 0.05 + i * 0.095, at[1]] }),
        ),
    ];
}

/* ---------------- Six-axis robot: guarded robot cell ---------------- */

const ARM_FLOOR = 0;
const ARM_PARTS: ScenePart[] = [
    root('env-cell', 'Guarded robot cell'),
    floor('env-cell-floor', 'env-cell', [-0.1, 0.2], [6, 5.2], ARM_FLOOR, 'Cell floor'),
    // Fence: the product model already draws the gate (x 0.03 to 0.61 on z -0.8) and its post at x 0.62.
    ...fence('env-fence-rear-a', 'env-cell', [-1.35, -0.8], [0, -0.8], ARM_FLOOR, 0.9),
    ...fence('env-fence-rear-b', 'env-cell', [0.66, -0.8], [1.15, -0.8], ARM_FLOOR, 0.9),
    ...fence('env-fence-east', 'env-cell', [1.15, -0.8], [1.15, 1.2], ARM_FLOOR, 0.9),
    ...fence('env-fence-front', 'env-cell', [1.15, 1.2], [-1.35, 1.2], ARM_FLOOR, 0.9),
    ...fence('env-fence-west', 'env-cell', [-1.35, 1.2], [-1.35, -0.8], ARM_FLOOR, 0.9),
    // Pick and place tables at the measured pick (0.55, 0.67) and place (0.5, -0.71) points of the cycle.
    ...table('env-infeed', 'env-cell', 'Infeed table', 'Parts wait here for the robot to pick them.', [0.6, 0.62], [0.42, 0.42], 0.8, ARM_FLOOR),
    carton('env-infeed-part-1', 'env-cell', [0.72, 0.52], [0.1, 0.08, 0.1], 0.8),
    carton('env-infeed-part-2', 'env-cell', [0.72, 0.74], [0.1, 0.08, 0.1], 0.8),
    ...table('env-outfeed', 'env-cell', 'Outfeed table', 'The robot places finished parts here.', [0.5, -0.58], [0.4, 0.34], 0.8, ARM_FLOOR),
    stripe('env-cell-line-front', 'env-cell', [1.3, 1.35], [-1.5, 1.35], ARM_FLOOR, 'Walkway line'),
    stripe('env-cell-line-east', 'env-cell', [1.3, -0.95], [1.3, 1.35], ARM_FLOOR, 'Walkway line'),
    stripe('env-cell-line-west', 'env-cell', [-1.5, -0.95], [-1.5, 1.35], ARM_FLOOR, 'Walkway line'),
    stripe('env-cell-line-rear', 'env-cell', [-1.5, -0.95], [1.3, -0.95], ARM_FLOOR, 'Walkway line'),
    ...signalTower('env-cell-tower', 'env-cell', [0.95, -1.05], ARM_FLOOR, 1.3),
];

export const ARM_ENVIRONMENT: CadEnvironment = {
    label: 'Guarded robot cell',
    description:
        'The same interactive arm inside a mesh-fenced cell, with an infeed table at its pick point and an outfeed table at its place point. The gate and its interlock belong to the product model and act on the simulation; the fence, tables and signal tower are drawn and not simulated. The controller cabinet is drawn by the product model inside the fence line; a real installation puts it outside the guarding.',
    parts: ARM_PARTS,
    materials: MATERIALS,
    viewDistance: 4.6,
    target: [-0.1, 0.5, 0.2],
};

/* ---------------- Collaborative robot: workstation ---------------- */

/** Pick and place happen at about y -0.06 in the cobot cycle, so the station tops are at -0.09. */
const COBOT_TOP = -0.09;
const COBOT_FLOOR = COBOT_TOP - 0.8;
const COBOT_PARTS: ScenePart[] = [
    root('env-station', 'Collaborative workstation'),
    floor('env-station-floor', 'env-station', [-0.6, 0], [6.5, 4.5], COBOT_FLOOR, 'Workshop floor'),
    E({ id: 'env-pedestal', parentId: 'env-station', label: 'Robot pedestal', role: `Steel column the robot base is bolted to. ${DRAWN}`, shape: { kind: 'box', size: [0.22, -COBOT_FLOOR - 0.03, 0.22] }, material: 'env-frame', position: [0, (COBOT_FLOOR - 0.03) / 2, 0] }),
    E({ id: 'env-pedestal-plate', parentId: 'env-station', label: 'Pedestal top plate', role: `Machined plate under the robot base. ${DRAWN}`, shape: { kind: 'box', size: [0.3, 0.03, 0.3] }, material: 'env-steel', position: [0, -0.015, 0] }),
    E({ id: 'env-pedestal-foot', parentId: 'env-station', label: 'Pedestal foot plate', role: `Anchored to the floor. ${DRAWN}`, shape: { kind: 'box', size: [0.5, 0.03, 0.5] }, material: 'env-steel', position: [0, COBOT_FLOOR + 0.015, 0] }),
    ...table('env-pick-station', 'env-station', 'Pick station', 'Tray of parts the robot picks from.', [-0.6, -0.33], [0.34, 0.3], COBOT_TOP, COBOT_FLOOR),
    E({ id: 'env-pick-tray', parentId: 'env-station', label: 'Parts tray', role: `Shallow tray holding the parts. ${DRAWN}`, shape: { kind: 'box', size: [0.26, 0.02, 0.22] }, material: 'env-rubber', position: [-0.6, COBOT_TOP + 0.01, -0.33] }),
    ...table('env-place-station', 'env-station', 'Place station', 'Fixture where the robot puts the parts down.', [-0.42, 0.5], [0.34, 0.3], COBOT_TOP, COBOT_FLOOR),
    E({ id: 'env-place-fixture', parentId: 'env-station', label: 'Place fixture', role: `Locating fixture for the placed part. ${DRAWN}`, shape: { kind: 'box', size: [0.14, 0.02, 0.14] }, material: 'env-steel', position: [-0.42, COBOT_TOP + 0.01, 0.5] }),
    E({ id: 'env-controller-stand', parentId: 'env-station', label: 'Control box stand', role: `Stand that holds the control box at working height. ${DRAWN}`, shape: { kind: 'box', size: [0.36, -COBOT_FLOOR, 0.5] }, material: 'env-frame', position: [0.45, COBOT_FLOOR / 2, -0.55] }),
    // A person standing on this floor, moved by the same channel as the product's practice figure.
    E({ id: 'env-person', parentId: 'env-station', label: 'Person (practice)', role: 'A person approaching the robot. It moves with the simulated person distance.', motions: [{ kind: 'translate', axis: 'x', channel: 'personX' }], position: [0, COBOT_FLOOR, 0] }),
    E({ id: 'env-person-body', parentId: 'env-person', label: 'Person (practice)', role: 'Practice figure.', shape: { kind: 'cylinder', radius: 0.16, length: 1.48 }, material: 'env-person', position: [0, 0.74, 0] }),
    E({ id: 'env-person-head', parentId: 'env-person', label: 'Person (practice)', role: 'Practice figure.', shape: { kind: 'sphere', radius: 0.11 }, material: 'env-person', position: [0, 1.62, 0] }),
    stripe('env-zone-1', 'env-station', [-1.05, -0.95], [0.95, -0.95], COBOT_FLOOR, 'Collaborative zone marking'),
    stripe('env-zone-2', 'env-station', [0.95, -0.95], [0.95, 0.95], COBOT_FLOOR, 'Collaborative zone marking'),
    stripe('env-zone-3', 'env-station', [0.95, 0.95], [-1.05, 0.95], COBOT_FLOOR, 'Collaborative zone marking'),
    stripe('env-zone-4', 'env-station', [-1.05, 0.95], [-1.05, -0.95], COBOT_FLOOR, 'Collaborative zone marking'),
];

export const COBOT_ENVIRONMENT: CadEnvironment = {
    label: 'Cobot workstation',
    description:
        'The same interactive cobot on a pedestal between a pick station and a place station, with its control box on a stand and a marked collaborative zone. The person moves with the simulated person distance; the pedestal, stations and markings are drawn and not simulated. No fence: the robot relies on its own force and speed limits.',
    parts: COBOT_PARTS,
    materials: MATERIALS,
    viewDistance: 4.4,
    target: [-0.5, 0.0, 0],
    hideProductParts: ['person-body', 'person-head'],
};

/* ---------------- AMR: warehouse ---------------- */

const AMR_PARTS: ScenePart[] = [
    root('env-warehouse', 'Warehouse'),
    floor('env-warehouse-floor', 'env-warehouse', [0, 0], [18, 12], -0.005, 'Warehouse floor'),
    ...racking('env-rack-north', 'env-warehouse', -3.6, 3.6, -3.4, 1.0, [0, 1.0, 2.0], 0),
    ...racking('env-rack-south', 'env-warehouse', -3.6, 3.6, 3.4, 1.0, [0], 0),
    stripe('env-aisle-north', 'env-warehouse', [-4.2, -2.75], [4.2, -2.75], 0, 'Aisle marking'),
    stripe('env-aisle-south', 'env-warehouse', [-4.2, 2.75], [4.2, 2.75], 0, 'Aisle marking'),
    E({ id: 'env-wall-west', parentId: 'env-warehouse', label: 'Building wall', role: `End wall behind the charging dock. ${DRAWN}`, shape: { kind: 'box', size: [0.15, 3.2, 9] }, material: 'env-wall', position: [-4.7, 1.6, 0] }),
    E({ id: 'env-door-frame', parentId: 'env-warehouse', label: 'Loading door frame', role: `Frame of the loading door at the far end. ${DRAWN}`, shape: { kind: 'box', size: [0.15, 2.6, 2.4] }, material: 'env-frame', position: [4.75, 1.3, 0] }),
    E({ id: 'env-door', parentId: 'env-warehouse', label: 'Roller door', role: `Closed roller door. ${DRAWN}`, shape: { kind: 'box', size: [0.06, 2.4, 2.2] }, material: 'env-cabinet', position: [4.72, 1.2, 0] }),
    ...signalTower('env-dock-tower', 'env-warehouse', [-4.45, -0.7], 0, 1.4),
];

export const AMR_ENVIRONMENT: CadEnvironment = {
    label: 'Warehouse aisle',
    description:
        'The same interactive robot and practice floor inside a warehouse: high pallet racking on one side and a floor-level pallet row on the other, aisle markings, the end wall behind the charging dock and a loading door. The robot, its route, the shelf island, the walker and the pallet belong to the product model; the warehouse is drawn and not simulated.',
    parts: AMR_PARTS,
    materials: MATERIALS,
    viewDistance: 14,
    target: [0, 0.6, 0],
};

/* ---------------- Safety laser scanner: guarded machine ---------------- */

const SCANNER_PARTS: ScenePart[] = [
    root('env-machine-area', 'Guarded machine area'),
    floor('env-machine-floor', 'env-machine-area', [0.8, 0], [9, 6.5], 0, 'Shop floor'),
    // The machine is guarded by fence on three sides; the open side faces the scanner.
    ...fence('env-guard-rear', 'env-machine-area', [-2.0, -0.8], [-2.0, 0.8], 0, 1.4),
    ...fence('env-guard-north', 'env-machine-area', [-2.0, -0.8], [-0.35, -0.8], 0, 1.4),
    ...fence('env-guard-south', 'env-machine-area', [-2.0, 0.8], [-0.35, 0.8], 0, 1.4),
    E({ id: 'env-cabinet-plinth', parentId: 'env-machine-area', label: 'Control cabinet plinth', role: `Base of the control cabinet. ${DRAWN}`, shape: { kind: 'box', size: [0.9, 0.55, 0.3] }, material: 'env-frame', position: [-1.45, 0.275, 1.05] }),
    E({ id: 'env-cabinet-body', parentId: 'env-machine-area', label: 'Control cabinet enclosure', role: `Steel enclosure behind the mounting plate that carries the safety PLC and relay (door removed to show the plate). ${DRAWN}`, shape: { kind: 'box', size: [0.9, 0.95, 0.28] }, material: 'env-cabinet', position: [-1.45, 1.0, 1.06] }),
    stripe('env-approach-1', 'env-machine-area', [-0.35, -0.8], [3.9, -0.8], 0, 'Approach lane marking'),
    stripe('env-approach-2', 'env-machine-area', [-0.35, 0.8], [3.9, 0.8], 0, 'Approach lane marking'),
    ...signalTower('env-machine-tower', 'env-machine-area', [-2.2, -1.2], 0, 1.6),
];

export const SCANNER_ENVIRONMENT: CadEnvironment = {
    label: 'Guarded machine',
    description:
        'The same interactive scanner guarding the open side of a fenced machine, with the control cabinet that holds the safety PLC and relay, and a marked approach lane. The machine, the scanner, its fields and the test object belong to the product model and its simulation; the fence, cabinet enclosure and markings are drawn and not simulated. The scanner is drawn larger than real size, as in the product model.',
    parts: SCANNER_PARTS,
    materials: MATERIALS,
    viewDistance: 8,
    target: [0.6, 0.6, 0.2],
};

/* ---------------- PLC automation cell ---------------- */

const PLC_PARTS: ScenePart[] = [
    root('env-plc-area', 'Conveyor cell'),
    floor('env-plc-floor', 'env-plc-area', [0, -0.2], [8, 5.5], 0, 'Shop floor'),
    E({ id: 'env-plc-wall', parentId: 'env-plc-area', label: 'Back wall', role: `Wall behind the cabinet. ${DRAWN}`, shape: { kind: 'box', size: [8, 3, 0.12] }, material: 'env-wall', position: [0, 1.5, -1.62] }),
    // Enclosure round the product's mounting plate (x -1.85 to -0.55, y 0.55 to 1.45, z -1.0).
    E({ id: 'env-encl-back', parentId: 'env-plc-area', label: 'Cabinet back wall', role: `Back of the control cabinet enclosure. ${DRAWN}`, shape: { kind: 'box', size: [1.42, 1.02, 0.03] }, material: 'env-cabinet', position: [-1.2, 1.0, -1.25] }),
    E({ id: 'env-encl-left', parentId: 'env-plc-area', label: 'Cabinet side wall', role: `Side of the enclosure. ${DRAWN}`, shape: { kind: 'box', size: [0.03, 1.02, 0.3] }, material: 'env-cabinet', position: [-1.9, 1.0, -1.1] }),
    E({ id: 'env-encl-right', parentId: 'env-plc-area', label: 'Cabinet side wall', role: `Side of the enclosure. ${DRAWN}`, shape: { kind: 'box', size: [0.03, 1.02, 0.3] }, material: 'env-cabinet', position: [-0.5, 1.0, -1.1] }),
    E({ id: 'env-encl-top', parentId: 'env-plc-area', label: 'Cabinet roof', role: `Top of the enclosure. ${DRAWN}`, shape: { kind: 'box', size: [1.42, 0.03, 0.3] }, material: 'env-cabinet', position: [-1.2, 1.5, -1.1] }),
    E({ id: 'env-encl-bottom', parentId: 'env-plc-area', label: 'Cabinet gland plate', role: `Bottom plate where the cables enter. ${DRAWN}`, shape: { kind: 'box', size: [1.42, 0.03, 0.3] }, material: 'env-cabinet', position: [-1.2, 0.5, -1.1] }),
    E({ id: 'env-encl-door', parentId: 'env-plc-area', label: 'Cabinet door (open)', role: `Door swung open to the left so the panel can be seen. ${DRAWN}`, shape: { kind: 'box', size: [1.38, 1.0, 0.025] }, material: 'env-cabinet', position: [-2.6, 1.0, -0.95] }),
    E({ id: 'env-encl-plinth', parentId: 'env-plc-area', label: 'Cabinet plinth', role: `Base the cabinet stands on. ${DRAWN}`, shape: { kind: 'box', size: [1.42, 0.48, 0.3] }, material: 'env-frame', position: [-1.2, 0.24, -1.1] }),
    ...table('env-infeed', 'env-plc-area', 'Infeed table', 'Parts are loaded onto the conveyor from here.', [-1.95, 0.25], [0.5, 0.5], 0.75, 0),
    carton('env-infeed-tote', 'env-plc-area', [-1.95, 0.25], [0.36, 0.14, 0.3], 0.75),
    E({ id: 'env-bin', parentId: 'env-plc-area', label: 'Outfeed bin', role: `Parts drop into this bin at the end of the belt. ${DRAWN}`, shape: { kind: 'tube', outer: 0.3, inner: 0.27, length: 0.5, segments: 4 }, material: 'env-rack-upright', position: [1.85, 0.25, 0], rotation: [0, 45, 0] }),
    E({ id: 'env-bin-floor', parentId: 'env-plc-area', label: 'Outfeed bin floor', role: `Bottom of the bin. ${DRAWN}`, shape: { kind: 'box', size: [0.4, 0.02, 0.4] }, material: 'env-rack-upright', position: [1.85, 0.01, 0] }),
    E({ id: 'env-operator-mat', parentId: 'env-plc-area', label: 'Operator mat', role: `Anti-fatigue mat where the operator stands at the HMI. ${DRAWN}`, shape: { kind: 'box', size: [0.9, 0.015, 0.38] }, material: 'env-rubber', position: [0.2, 0.008, -0.62] }),
    stripe('env-walkway', 'env-plc-area', [-2.6, 0.95], [2.6, 0.95], 0, 'Walkway line'),
];

export const PLC_ENVIRONMENT: CadEnvironment = {
    label: 'Conveyor cell',
    description:
        'The same interactive cell with its control cabinet enclosure (door open), an infeed table, an outfeed bin, the operator mat at the HMI and the back wall. The PLC, I/O, HMI, conveyor, parts and guard belong to the product model and its simulation; the enclosure, tables, bin and markings are drawn and not simulated.',
    parts: PLC_PARTS,
    materials: MATERIALS,
    viewDistance: 7.2,
    target: [-0.2, 0.7, -0.2],
};
