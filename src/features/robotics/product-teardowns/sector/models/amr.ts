/**
 * Task 3 Product Teardowns: Autonomous Mobile Robot (AMR), 3D model and operating simulation.
 *
 * A generic differential-drive AMR on a practice floor map. The parts are the AMR components in
 * the product hierarchy: hub BLDC motors with planetary gearboxes and wheel encoders, navigation
 * lidar, IMU, 3D camera, safety laser scanners, controller, battery with BMS, emergency stop,
 * charging dock and fleet manager. The operating panel follows the research worked example:
 * mode key Autonomous / Manual / Locked, start-up in a protective stop released with Resume, and
 * status light colours where the research records them (Sector Research §3.6.3, pp. 32-33).
 *
 * What is simulated: differential-drive kinematics; wheel-encoder odometry; lidar ranges by ray
 * casting against the practice map; protective and warning fields built with the Safety
 * Procedures Lab geometry, enlarged with speed (field switching); battery use and docking.
 * Localisation here is only a check: the scan expected at the odometry pose is compared with the
 * measured scan. This is not SLAM, there is no path replanning and no obstacle avoidance: the
 * robot follows fixed waypoints and stops or slows for what its fields detect. Every speed,
 * distance, field size and battery rate is a Practice simulation value.
 */

import type { Overlay, SceneModel, ScenePart, Vec3 } from '../../module/scene';
import { SIM_TICK_MS, clamp, pushEvent, type ControlView, type FaultScenario, type ProductSimulation, type Readout, type SimEvent } from '../../module/simulation';
import { circleIntersectsPolygon, sectorPolygon, type Point, type Segment } from '../../../safety-procedures/engine/geometry';
import { RANGE_LIMITS } from '../../../safety-procedures/engine/devices';
import { MATERIALS, R, nodeOf } from './shared';

const P = 'product-amr';
const N = {
    root: nodeOf(P, 'M4'),
    drive: nodeOf(P, 'actuation-and-drive-systems'),
    motor: nodeOf(P, 'bldc-motor'),
    gearbox: nodeOf(P, 'planetary-gearbox'),
    wheelEncoder: nodeOf(P, 'wheel-encoder'),
    lidar: nodeOf(P, 'lidar'),
    imu: nodeOf(P, 'imu'),
    controller: nodeOf(P, 'mobile-robot-controller'),
    camera: nodeOf(P, '3d-camera'),
    scanner: nodeOf(P, 'safety-laser-scanner'),
    estop: nodeOf(P, 'emergency-stop'),
    battery: nodeOf(P, 'battery-and-bms'),
    dock: nodeOf(P, 'charging-dock'),
    fleet: nodeOf(P, 'fleet-manager'),
};

/* ---------------- Practice map and constants ---------------- */

export const AMR_PRACTICE = {
    wheelRadius: 0.1,
    track: 0.5,
    robotRadius: 0.45,
    maxSpeed: 1.0,
    warningSpeed: 0.3,
    maxTurn: 1.5,
    /** Protective field length = base + gain × speed, clamped to the Safety Lab range limits. */
    fieldBase: 0.5,
    fieldGain: 0.6,
    warningExtra: 1.0,
    /** Battery use: percent per metre driven and per second powered. */
    batteryPerMetre: 0.12,
    batteryPerSecond: 0.01,
    chargePerSecond: 1.5,
    lowBattery: 20,
    criticalBattery: 8,
    encoderScaleFault: 0.97,
    lostThreshold: 0.25,
    blockedAlertMs: 5000,
    lidarRays: 24,
    lidarRange: 6,
};

const ARENA = { minX: -4, maxX: 4, minY: -2.5, maxY: 2.5 };
const ISLAND = { minX: -1.6, maxX: 1.6, minY: -0.6, maxY: 0.6 };
const rect = (r: typeof ARENA): Segment[] => {
    const a = { x: r.minX, y: r.minY }, b = { x: r.maxX, y: r.minY }, c = { x: r.maxX, y: r.maxY }, d = { x: r.minX, y: r.maxY };
    return [{ a, b }, { a: b, b: c }, { a: c, b: d }, { a: d, b: a }];
};
export const MAP_SEGMENTS: Segment[] = [...rect(ARENA), ...rect(ISLAND)];

export const STATIONS = {
    pick: { x: -2.5, y: -1.6 },
    drop: { x: 2.5, y: 1.6 },
    dock: { x: -3.2, y: 0, heading: Math.PI },
};
export const ROUTE: { x: number; y: number; name: string; task?: 'load' | 'unload' }[] = [
    { x: STATIONS.pick.x, y: STATIONS.pick.y, name: 'Pick station', task: 'load' },
    { x: 2.5, y: -1.6, name: 'Aisle corner' },
    { x: STATIONS.drop.x, y: STATIONS.drop.y, name: 'Drop station', task: 'unload' },
    { x: -2.5, y: 1.6, name: 'Aisle corner' },
];
const DOCK_APPROACH = { x: -2.5, y: 0 };

/** Practice obstacles that the learner can place. */
export const OBSTACLES = {
    pallet: { x: 0, y: -1.6, r: 0.3 },
    person: { x: 2.5, y: 0, r: 0.25 },
};

/* ---------------- 3D model ---------------- */

const wheel = (side: 'left' | 'right'): ScenePart[] => {
    const z = side === 'left' ? -0.27 : 0.27;
    const id = (s: string) => `${side}-${s}`;
    const ch = side === 'left' ? 'wheelL' : 'wheelR';
    return [
        { id: id('wheel'), parentId: 'amr', label: `${side === 'left' ? 'Left' : 'Right'} drive wheel`, nodeId: N.drive, behaviour: 'rotating', role: 'Driven by its hub motor; the two wheel speeds set the robot speed and turn rate.', position: [0, AMR_PRACTICE.wheelRadius, z], rotation: [90, 0, 0], motions: [{ kind: 'rotate', axis: 'y', channel: ch, scale: -1 }], explode: [0, 0, side === 'left' ? -0.3 : 0.3] },
        { id: id('tyre'), parentId: id('wheel'), label: `${side === 'left' ? 'Left' : 'Right'} drive wheel`, nodeId: N.drive, behaviour: 'rotating', role: 'Tyre.', shape: { kind: 'cylinder', radius: AMR_PRACTICE.wheelRadius, length: 0.05 }, material: 'rubber' },
        { id: id('spoke'), parentId: id('wheel'), label: 'Wheel marker', nodeId: N.drive, behaviour: 'rotating', role: 'Shows the wheel turning.', shape: { kind: 'box', size: [0.15, 0.052, 0.02] }, material: 'marker' },
        { id: id('gearbox'), parentId: 'amr', label: `${side === 'left' ? 'Left' : 'Right'} planetary gearbox`, nodeId: N.gearbox, behaviour: 'rotating', role: 'Reduces the motor speed and raises the torque at the wheel.', shape: { kind: 'cylinder', radius: 0.05, length: 0.05 }, material: 'steel', position: [0, AMR_PRACTICE.wheelRadius, z * 0.78], rotation: [90, 0, 0], explode: [0, 0, side === 'left' ? -0.2 : 0.2] },
        { id: id('motor'), parentId: 'amr', label: `${side === 'left' ? 'Left' : 'Right'} BLDC drive motor`, nodeId: N.motor, behaviour: 'actuator', role: 'Brushless motor that drives the wheel through the gearbox.', shape: { kind: 'cylinder', radius: 0.055, length: 0.08 }, material: 'dark', position: [0, AMR_PRACTICE.wheelRadius, z * 0.55], rotation: [90, 0, 0], glow: { channel: side === 'left' ? 'motorL' : 'motorR', material: 'energised' }, explode: [0, 0, side === 'left' ? -0.12 : 0.12], labelled: side === 'left' },
        { id: id('encoder'), parentId: 'amr', label: `${side === 'left' ? 'Left' : 'Right'} wheel encoder`, nodeId: N.wheelEncoder, behaviour: 'sensor', role: 'Counts the wheel rotation for odometry.', shape: { kind: 'cylinder', radius: 0.035, length: 0.02 }, materialBy: { channel: side === 'left' ? 'encL' : 'encR', materials: ['led-bad', 'encoder-glass'] }, position: [0, AMR_PRACTICE.wheelRadius, z * 0.36], rotation: [90, 0, 0], explode: [0, 0.1, side === 'left' ? -0.06 : 0.06] },
    ];
};

const caster = (x: number, z: number, k: number): ScenePart => ({ id: `caster-${k}`, parentId: 'amr', label: 'Caster wheel', nodeId: N.root, behaviour: 'rotating', role: 'Free swivel wheel that supports the chassis.', shape: { kind: 'sphere', radius: 0.04 }, material: 'rubber', position: [x, 0.04, z] });

const wall = (id: string, x: number, z: number, sx: number, sz: number, h = 0.6): ScenePart => ({ id, parentId: 'floor', label: 'Wall (practice map)', nodeId: null, behaviour: 'equipment', role: 'Part of the practice floor map.', shape: { kind: 'box', size: [sx, h, sz] }, material: 'cover-see-through', position: [x, h / 2, z] });

/** Scene position of a map point: scene X = map X, scene Z = -map Y. */
const toScene = (p: Point, h = 0): Vec3 => [p.x, h, -p.y];

export const AMR_MODEL: SceneModel = {
    materials: MATERIALS,
    viewDistance: 8.5,
    target: [0, 0, 0],
    provenance:
        'Platform-built 3D geometry: the AMR chassis is drawn see-through, with each drive, sensor, battery and controller as a separate part. The robot moves on a practice floor map. Shapes, sizes and positions are simplified Practice simulation values; this is not a manufacturer CAD model.',
    omissions: [
        'Proximity sensors, the top module and the wiring are not drawn.',
        'The floor map, shelves, pallet and person are practice equipment.',
        'Localisation is only a check of the scan against the map; there is no SLAM, no path replanning and no obstacle avoidance.',
        'The scanner fields react to the pallet and the person only, not to the walls; a real installation shapes its fields to the site.',
    ],
    parts: [
        { id: 'floor', parentId: null, label: 'Practice floor map', nodeId: null, behaviour: 'equipment', role: 'Walls and shelves the robot drives around.' },
        wall('wall-south', 0, 2.5, 8, 0.05),
        wall('wall-north', 0, -2.5, 8, 0.05),
        wall('wall-west', -4, 0, 0.05, 5),
        wall('wall-east', 4, 0, 0.05, 5),
        { ...wall('shelf-island', 0, 0, 3.2, 1.2, 1.0), label: 'Shelving (practice map)', material: 'cabinet-paint' },
        { id: 'pallet', parentId: 'floor', label: 'Pallet in the aisle (practice)', nodeId: null, behaviour: 'equipment', role: 'Blocks the path when placed.', shape: { kind: 'cylinder', radius: OBSTACLES.pallet.r, length: 0.4 }, material: 'carton', position: toScene(OBSTACLES.pallet, 0.2), visibleWhen: 'blocked' },
        { id: 'walker', parentId: 'floor', label: 'Person in the aisle (practice)', nodeId: null, behaviour: 'equipment', role: 'A person standing in the aisle.', shape: { kind: 'cylinder', radius: OBSTACLES.person.r, length: 1.6 }, material: 'person', position: toScene(OBSTACLES.person, 0.8), visibleWhen: 'person' },
        { id: 'pick-mark', parentId: 'floor', label: 'Pick station (practice)', nodeId: null, behaviour: 'equipment', role: 'Where the robot is loaded.', shape: { kind: 'box', size: [0.7, 0.01, 0.7] }, material: 'safety-yellow', position: toScene(STATIONS.pick, 0.005) },
        { id: 'drop-mark', parentId: 'floor', label: 'Drop station (practice)', nodeId: null, behaviour: 'equipment', role: 'Where the robot is unloaded.', shape: { kind: 'box', size: [0.7, 0.01, 0.7] }, material: 'safety-yellow', position: toScene(STATIONS.drop, 0.005) },
        { id: 'charging-dock', parentId: 'floor', label: 'Charging dock', nodeId: N.dock, behaviour: 'equipment', role: 'The robot docks here to charge its battery.', shape: { kind: 'box', size: [0.15, 0.4, 0.6] }, material: 'module', position: [STATIONS.dock.x - 0.62, 0.2, 0], labelled: true },
        { id: 'dock-contacts', parentId: 'charging-dock', label: 'Charging contacts', nodeId: N.dock, behaviour: 'indicator', role: 'Pass charging current when the robot is docked.', shape: { kind: 'box', size: [0.03, 0.05, 0.3] }, material: 'copper', position: [0.09, -0.1, 0], glow: { channel: 'charging', material: 'led-good' } },
        { id: 'fleet-manager', parentId: 'floor', label: 'Fleet manager', nodeId: N.fleet, behaviour: 'controller', role: 'Sends missions to the robot over the network.', shape: { kind: 'box', size: [0.3, 0.5, 0.2] }, material: 'module', position: [3.6, 1.2, -2.3], glow: { channel: 'fleetActive', material: 'screen-on' }, labelled: true },
        // The robot: moves on the floor by its pose channels.
        { id: 'amr', parentId: 'floor', label: 'Autonomous mobile robot', nodeId: N.root, behaviour: 'structure', role: 'Moves by the differential-drive kinematics of its two wheels.', motions: [{ kind: 'translate', axis: 'x', channel: 'posX' }, { kind: 'translate', axis: 'z', channel: 'posZ' }, { kind: 'rotate', axis: 'y', channel: 'heading' }] },
        { id: 'chassis', parentId: 'amr', label: 'Chassis', nodeId: N.root, behaviour: 'structure', role: 'Carries every component; drawn see-through.', shape: { kind: 'box', size: [0.9, 0.24, 0.6] }, material: 'cover-see-through', position: [0, 0.22, 0], labelled: true },
        { id: 'status-strip', parentId: 'amr', label: 'Status lights', nodeId: N.root, behaviour: 'indicator', role: 'Light strip whose colour shows the robot state.', shape: { kind: 'box', size: [0.92, 0.03, 0.62] }, materialBy: { channel: 'statusLight', materials: ['led-off', 'screen-on', 'led-warn', 'led-bad', 'led-good'] }, position: [0, 0.12, 0] },
        ...wheel('left'),
        ...wheel('right'),
        caster(0.36, -0.22, 1),
        caster(0.36, 0.22, 2),
        caster(-0.36, -0.22, 3),
        caster(-0.36, 0.22, 4),
        { id: 'battery', parentId: 'amr', label: 'Battery and BMS', nodeId: N.battery, behaviour: 'equipment', role: 'Stores the energy; its management system reports the charge and protects the cells.', shape: { kind: 'box', size: [0.34, 0.12, 0.3] }, materialBy: { channel: 'batteryLevel', materials: ['led-bad', 'led-warn', 'battery'] }, position: [-0.18, 0.2, 0], explode: [-0.3, 0.3, 0], labelled: true },
        { id: 'controller', parentId: 'amr', label: 'Robot controller', nodeId: N.controller, behaviour: 'controller', role: 'Follows the mission, computes the wheel speeds and checks the localisation.', shape: { kind: 'box', size: [0.2, 0.04, 0.2] }, material: 'pcb', position: [0.18, 0.18, 0], glow: { channel: 'powerOn', material: 'led-good' }, explode: [0.1, 0.35, 0], labelled: true },
        { id: 'imu', parentId: 'amr', label: 'IMU', nodeId: N.imu, behaviour: 'sensor', role: 'Measures the turn rate and acceleration.', shape: { kind: 'box', size: [0.05, 0.02, 0.05] }, material: 'module', position: [0.18, 0.21, 0.13], explode: [0.1, 0.45, 0.1] },
        { id: 'lidar', parentId: 'amr', label: 'Navigation lidar', nodeId: N.lidar, behaviour: 'sensor', role: 'Spinning range sensor; its ranges are compared with the map.', shape: { kind: 'cylinder', radius: 0.06, length: 0.06 }, material: 'dark', position: [0.2, 0.37, 0], explode: [0, 0.3, 0], labelled: true },
        { id: 'lidar-head', parentId: 'lidar', label: 'Lidar rotating head', nodeId: N.lidar, behaviour: 'rotating', role: 'Turns to sweep the laser around.', position: [0, 0.045, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'lidarAngle' }] },
        { id: 'lidar-window', parentId: 'lidar-head', label: 'Lidar rotating head', nodeId: N.lidar, behaviour: 'rotating', role: 'Turns to sweep the laser around.', shape: { kind: 'box', size: [0.1, 0.03, 0.03] }, material: 'encoder-glass' },
        { id: 'front-scanner', parentId: 'amr', label: 'Front safety laser scanner', nodeId: N.scanner, behaviour: 'sensor', role: 'Watches the protective and warning fields ahead; an object in the protective field stops the robot.', shape: { kind: 'cylinder', radius: 0.05, length: 0.08 }, materialBy: { channel: 'scannerState', materials: ['led-good', 'led-warn', 'led-bad'] }, position: [0.44, 0.15, 0], explode: [0.25, 0, 0], labelled: true },
        { id: 'rear-scanner', parentId: 'amr', label: 'Rear safety laser scanner', nodeId: N.scanner, behaviour: 'sensor', role: 'Watches behind the robot.', shape: { kind: 'cylinder', radius: 0.05, length: 0.08 }, material: 'led-good', position: [-0.44, 0.15, 0], explode: [-0.25, 0, 0] },
        { id: '3d-camera', parentId: 'amr', label: '3D camera', nodeId: N.camera, behaviour: 'sensor', role: 'Sees obstacles above the scanner plane; glows when something is in view ahead.', shape: { kind: 'box', size: [0.04, 0.04, 0.12] }, material: 'dark', position: [0.44, 0.3, 0], rotation: [0, 0, -15], glow: { channel: 'cameraSees', material: 'led-warn' }, explode: [0.2, 0.15, 0] },
        { id: 'estop', parentId: 'amr', label: 'Emergency stop', nodeId: N.estop, behaviour: 'controller', role: 'Cuts drive and top-module power.', shape: { kind: 'cylinder', radius: 0.03, length: 0.03 }, material: 'estop-red', position: [-0.38, 0.36, 0.24], motions: [{ kind: 'translate', axis: 'y', channel: 'estopPressed', scale: 0.01 }], explode: [0, 0.2, 0] },
        { id: 'load', parentId: 'amr', label: 'Carried load (practice)', nodeId: null, behaviour: 'equipment', role: 'Practice load carried from pick to drop.', shape: { kind: 'box', size: [0.4, 0.25, 0.35] }, material: 'carton', position: [0, 0.47, 0], visibleWhen: 'carrying' },
    ],
};

/* ---------------- Simulation ---------------- */

export type AmrFault = 'wheel-encoder' | 'scanner-dirty';
type Pose = { x: number; y: number; th: number };

export interface AmrState {
    t: number;
    power: boolean;
    mode: 'autonomous' | 'manual' | 'locked';
    /** Protective stop reason; null when released. */
    protective: string | null;
    estop: boolean;
    pose: Pose;
    /** Pose from wheel odometry. */
    odom: Pose;
    v: number;
    w: number;
    wheelL: number;
    wheelR: number;
    battery: number;
    mission: boolean;
    routeIndex: number;
    /** Heading to the dock to charge. */
    toDock: 'no' | 'approach' | 'dock' | 'charging';
    carrying: boolean;
    blockedMs: number;
    blockedAlerted: boolean;
    pallet: boolean;
    person: boolean;
    manualV: number;
    manualW: number;
    lost: boolean;
    fault: AmrFault | null;
    /** Share of the true rotation a faulty encoder reports. */
    encoderScale: number;
    maxSpeed: number;
    distance: number;
    deliveries: number;
    events: SimEvent[];
}

const ev = (s: AmrState, text: string, tone?: SimEvent['tone']): AmrState => ({ ...s, events: pushEvent(s.events, s.t, text, tone) });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Protective and warning field ranges for a speed (field switching), within the Safety Lab range limits. */
export function fieldRanges(speed: number): { protective: number; warning: number } {
    const protective = clamp(AMR_PRACTICE.fieldBase + AMR_PRACTICE.fieldGain * Math.abs(speed), RANGE_LIMITS.protective.min, RANGE_LIMITS.protective.max);
    const warning = clamp(protective + AMR_PRACTICE.warningExtra, RANGE_LIMITS.warning.min, RANGE_LIMITS.warning.max);
    return { protective, warning };
}

const scannerApex = (p: Pose): Point => ({ x: p.x + 0.44 * Math.cos(p.th), y: p.y + 0.44 * Math.sin(p.th) });
/** Field polygons ahead of the front scanner (half angle 60°, practice). */
export function fieldPolygons(p: Pose, speed: number) {
    const r = fieldRanges(speed);
    const apex = scannerApex(p);
    return { protective: sectorPolygon(apex, p.th, Math.PI / 3, r.protective, 16), warning: sectorPolygon(apex, p.th, Math.PI / 3, r.warning, 16) };
}

function obstacles(s: AmrState) {
    return [...(s.pallet ? [OBSTACLES.pallet] : []), ...(s.person ? [OBSTACLES.person] : [])];
}

/** Distance along a ray to the first map segment or obstacle circle. */
function castRay(o: Point, angle: number, circles: { x: number; y: number; r: number }[]): number {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let best = AMR_PRACTICE.lidarRange;
    for (const sg of MAP_SEGMENTS) {
        const ex = sg.b.x - sg.a.x, ey = sg.b.y - sg.a.y;
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-12) continue;
        const t = ((sg.a.x - o.x) * ey - (sg.a.y - o.y) * ex) / den;
        const u = ((sg.a.x - o.x) * dy - (sg.a.y - o.y) * dx) / den;
        if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
    }
    for (const c of circles) {
        const fx = o.x - c.x, fy = o.y - c.y;
        const b = fx * dx + fy * dy;
        const disc = b * b - (fx * fx + fy * fy - c.r * c.r);
        if (disc >= 0) {
            const t = -b - Math.sqrt(disc);
            if (t > 0) best = Math.min(best, t);
        }
    }
    return best;
}

const rayAngles = (p: Pose) => Array.from({ length: AMR_PRACTICE.lidarRays }, (_, k) => p.th + (k / AMR_PRACTICE.lidarRays) * 2 * Math.PI);

/** Measured scan (true pose, map plus obstacles) and the scan expected at the odometry pose (map only). Mean range difference. */
export function scanMismatch(s: AmrState): number {
    const measured = rayAngles(s.pose).map((a) => castRay(s.pose, a, []));
    const expected = rayAngles(s.odom).map((a) => castRay(s.odom, a, []));
    return measured.reduce((sum, m, k) => sum + Math.abs(m - expected[k]), 0) / measured.length;
}

function fieldState(s: AmrState): 'clear' | 'warning' | 'protective' {
    const f = fieldPolygons(s.pose, s.v);
    const obs = obstacles(s).map((o) => ({ c: { x: o.x, y: o.y }, r: o.r }));
    if (s.fault === 'scanner-dirty') return 'protective';
    if (obs.some((o) => circleIntersectsPolygon(o.c, o.r, f.protective))) return 'protective';
    if (obs.some((o) => circleIntersectsPolygon(o.c, o.r, f.warning))) return 'warning';
    return 'clear';
}

const canDrive = (s: AmrState) => s.power && !s.estop && !s.protective && !s.lost && s.mode !== 'locked' && s.battery > 0;

function currentGoal(s: AmrState): Point | null {
    if (s.toDock === 'approach') return DOCK_APPROACH;
    if (s.toDock === 'dock') return STATIONS.dock;
    if (s.toDock === 'charging') return null;
    return s.mission ? ROUTE[s.routeIndex] : null;
}

function amrStep(s0: AmrState, dt: number): AmrState {
    const sec = dt / 1000;
    let s: AmrState = { ...s0, t: s0.t + dt };
    if (!s.power) return s;
    // Battery: idle use always, charging at the dock.
    if (s.toDock === 'charging') {
        const b = Math.min(100, s.battery + AMR_PRACTICE.chargePerSecond * sec);
        s = { ...s, battery: b };
        if (b >= 90) s = ev({ ...s, toDock: 'no' }, 'Battery charged to 90%: leaving the dock and resuming the mission.', 'good');
        return { ...s, v: 0, w: 0 };
    }
    s = { ...s, battery: Math.max(0, s.battery - AMR_PRACTICE.batteryPerSecond * sec) };
    // Command.
    let v = 0;
    let w = 0;
    let arrived = false;
    if (canDrive(s)) {
        if (s.mode === 'manual') {
            v = s.manualV;
            w = s.manualW;
        } else {
            const goal = currentGoal(s);
            if (goal) {
                const dx = goal.x - s.odom.x, dy = goal.y - s.odom.y;
                const dist = Math.hypot(dx, dy);
                if (dist < 0.08) arrived = true;
                else {
                    const err = wrap(Math.atan2(dy, dx) - s.odom.th);
                    w = clamp(2.5 * err, -AMR_PRACTICE.maxTurn, AMR_PRACTICE.maxTurn);
                    v = s.maxSpeed * Math.max(0, Math.cos(err)) ** 3 * Math.min(1, dist / 0.4 + 0.15);
                }
            }
        }
        // Field response: warning slows, protective stops.
        const field = fieldState({ ...s, v });
        if (field === 'warning') v = Math.min(v, AMR_PRACTICE.warningSpeed);
        if (field === 'protective' && v > 0) {
            // The robot stops and waits while the protective field is occupied; it drives on when it clears.
            v = 0;
            w = 0;
            s = { ...s, blockedMs: s.blockedMs + dt };
            if (s.blockedMs >= AMR_PRACTICE.blockedAlertMs && !s.blockedAlerted) s = ev({ ...s, blockedAlerted: true }, 'Path blocked for 5 s: the robot waits and the fleet manager alerts staff (no replanning in this simulation).', 'warn');
        } else if (s.blockedMs > 0) s = ev({ ...s, blockedMs: 0, blockedAlerted: false }, 'Path clear: driving on.', 'good');
    }
    // Wheel speeds (rad/s) from the differential-drive kinematics.
    const wl = (v - (w * AMR_PRACTICE.track) / 2) / AMR_PRACTICE.wheelRadius;
    const wr = (v + (w * AMR_PRACTICE.track) / 2) / AMR_PRACTICE.wheelRadius;
    const pose = { x: s.pose.x + v * Math.cos(s.pose.th) * sec, y: s.pose.y + v * Math.sin(s.pose.th) * sec, th: wrap(s.pose.th + w * sec) };
    // Odometry from the encoder readings; a faulty right encoder under-counts.
    const encR = wr * (s.fault === 'wheel-encoder' ? s.encoderScale : 1);
    const vo = ((wl + encR) / 2) * AMR_PRACTICE.wheelRadius;
    const wo = ((encR - wl) * AMR_PRACTICE.wheelRadius) / AMR_PRACTICE.track;
    const odom = { x: s.odom.x + vo * Math.cos(s.odom.th) * sec, y: s.odom.y + vo * Math.sin(s.odom.th) * sec, th: wrap(s.odom.th + wo * sec) };
    const moved = Math.abs(v) * sec;
    s = { ...s, v, w, pose, odom, wheelL: s.wheelL + wl * sec, wheelR: s.wheelR + wr * sec, distance: s.distance + moved, battery: Math.max(0, s.battery - AMR_PRACTICE.batteryPerMetre * moved) };
    // Localisation check.
    if (!s.lost && scanMismatch(s) > AMR_PRACTICE.lostThreshold) s = ev({ ...s, lost: true, v: 0, w: 0 }, 'Localisation lost: the scan no longer matches the map at the odometry position. Robot stopped, staff alerted.', 'bad');
    // Arrivals.
    if (arrived && s.mode === 'autonomous') {
        if (s.toDock === 'approach') s = { ...s, toDock: 'dock' };
        else if (s.toDock === 'dock') s = ev({ ...s, toDock: 'charging', pose: { ...s.pose, th: STATIONS.dock.heading }, odom: { ...s.odom, th: STATIONS.dock.heading } }, 'Docked: charging.', 'good');
        else if (s.mission) {
            const wp = ROUTE[s.routeIndex];
            if (wp.task === 'load' && !s.carrying) s = ev({ ...s, carrying: true }, 'Loaded at the pick station.');
            if (wp.task === 'unload' && s.carrying) s = ev({ ...s, carrying: false, deliveries: s.deliveries + 1 }, 'Unloaded at the drop station.', 'good');
            s = { ...s, routeIndex: (s.routeIndex + 1) % ROUTE.length };
            if (s.battery < AMR_PRACTICE.lowBattery && !s.carrying) s = ev({ ...s, toDock: 'approach' }, `Battery ${s.battery.toFixed(0)}%: going to the charging dock.`, 'warn');
        }
    }
    if (s.battery <= 0 && s0.battery > 0) s = ev(s, 'Battery empty: the robot stopped.', 'bad');
    return s;
}

function amrAct(s: AmrState, id: string, value?: boolean | number | string): AmrState {
    switch (id) {
        case 'power': {
            const on = value === undefined ? !s.power : !!value;
            if (on === s.power) return s;
            return on ? ev({ ...s, power: true, protective: 'start-up' }, 'Power on: the robot starts in a protective stop. Press Resume.', 'warn') : ev({ ...s, power: false, v: 0, w: 0, mission: false }, 'Power off.');
        }
        case 'mode': {
            const m = value === 'manual' ? 'manual' : value === 'locked' ? 'locked' : 'autonomous';
            return m === s.mode ? s : ev({ ...s, mode: m, manualV: 0, manualW: 0 }, `Mode key: ${m === 'autonomous' ? 'Autonomous' : m === 'manual' ? 'Manual' : 'Locked'}.`);
        }
        case 'resume':
            if (!s.power || s.estop || !s.protective) return s;
            return ev({ ...s, protective: null }, 'Resume pressed: protective stop released.', 'good');
        case 'stop':
            return s.power && !s.protective ? ev({ ...s, protective: 'manual stop' }, 'Stop pressed: protective stop. Press Resume to continue.', 'warn') : s;
        case 'mission': {
            const on = value === undefined ? !s.mission : !!value;
            if (on === s.mission) return s;
            if (on && s.mode !== 'autonomous') return ev(s, 'Missions run in Autonomous mode.', 'warn');
            return ev({ ...s, mission: on }, on ? 'Mission from the fleet manager: pick station to drop station, repeated.' : 'Mission paused.');
        }
        case 'manual-v':
            return { ...s, manualV: clamp(Number(value) || 0, -0.3, 0.5) };
        case 'manual-w':
            return { ...s, manualW: clamp(Number(value) || 0, -1, 1) };
        case 'pallet':
            return ev({ ...s, pallet: value === undefined ? !s.pallet : !!value }, value ? 'A pallet was left in the lower aisle.' : 'Pallet removed.');
        case 'person':
            return ev({ ...s, person: value === undefined ? !s.person : !!value }, value ? 'A person stepped into the right aisle.' : 'Person left the aisle.');
        case 'max-speed':
            return { ...s, maxSpeed: clamp(Number(value) || AMR_PRACTICE.maxSpeed, 0.3, 1.2) };
        case 'encoder-error':
            return { ...s, encoderScale: clamp(Number(value) || AMR_PRACTICE.encoderScaleFault, 0.8, 1) };
        case 'battery':
            return { ...s, battery: clamp(Number(value) || 0, 1, 100) };
        case 'relocalise':
            return s.lost ? ev({ ...s, lost: false, odom: { ...s.pose } }, 'Position set on the map by the operator: localisation restored.', 'good') : s;
        case 'estop':
            return s.estop ? s : ev({ ...s, estop: true, v: 0, w: 0 }, 'Emergency stop: drive and top-module power cut.', 'bad');
        case 'estop-release':
            return s.estop ? ev({ ...s, estop: false, protective: 'emergency stop released' }, 'Emergency stop released: press Resume.', 'warn') : s;
        default:
            return s;
    }
}

const FAULTS: FaultScenario[] = [
    {
        id: 'wheel-encoder',
        name: 'Right wheel encoder under-counting',
        symptoms: 'The robot drifts off its route; after a while it reports that it is lost and stops.',
        causePartIds: ['right-encoder'],
        diagnosis: ['Compare the odometry position with where the robot really is.', 'Drive straight in manual mode: does the robot believe it is turning?', 'Check both wheel encoders and their cables.', 'Repair, then set the robot position on the map.'],
        remedy: 'Repair the right wheel encoder, then set the position on the map (Relocalise).',
        evidence: 'Inferred',
        source: `${R('3.6.3', 33)} (robot lost, Try/Catch missions)`,
    },
    {
        id: 'scanner-dirty',
        name: 'Front scanner window dirty',
        symptoms: 'The robot will not drive forward although nothing is in front of it.',
        causePartIds: ['front-scanner'],
        diagnosis: ['Look at the scanner status: protective field occupied with nothing there.', 'Inspect and clean the scanner window.', 'Test the field with a test object afterwards.'],
        remedy: 'Clean the scanner window and test the protective field.',
        evidence: 'Generic',
    },
];

function stateName(s: AmrState): string {
    if (!s.power) return 'Off';
    if (s.estop) return 'Emergency stop';
    if (s.protective) return `Protective stop (${s.protective})`;
    if (s.lost) return 'Lost: localisation failed';
    if (s.battery <= 0) return 'Battery empty';
    if (s.mode === 'locked') return 'Locked';
    if (s.toDock === 'charging') return 'Charging';
    if (s.toDock !== 'no') return 'Going to charge';
    if (s.blockedMs > 0) return 'Waiting: path blocked';
    if (s.mode === 'manual') return 'Manual drive';
    return s.mission ? 'Driving mission' : 'Ready';
}

function controls(s: AmrState): ControlView[] {
    return [
        { id: 'power', label: 'Power', kind: 'toggle', group: 'Top panel', value: s.power, disabledReason: null },
        { id: 'mode', label: 'Mode key', kind: 'choice', group: 'Top panel', value: s.mode, options: [{ id: 'autonomous', label: 'Autonomous' }, { id: 'locked', label: 'Locked' }, { id: 'manual', label: 'Manual' }], disabledReason: null },
        { id: 'resume', label: 'Resume', kind: 'button', group: 'Top panel', disabledReason: !s.power ? 'Switch the power on first.' : s.estop ? 'Release the emergency stop.' : s.protective ? null : 'Not stopped.' },
        { id: 'stop', label: 'Stop', kind: 'button', group: 'Top panel', disabledReason: s.power && !s.protective ? null : 'Already stopped.' },
        { id: 'mission', label: 'Mission running', kind: 'toggle', group: 'Fleet manager', value: s.mission, disabledReason: s.mode !== 'autonomous' ? 'Select Autonomous.' : null },
        { id: 'manual-v', label: 'Joystick speed', kind: 'slider', group: 'Manual drive', value: s.manualV, min: -0.3, max: 0.5, step: 0.05, unit: 'm/s', disabledReason: s.mode === 'manual' ? null : 'Select Manual.', practice: true },
        { id: 'manual-w', label: 'Joystick turn', kind: 'slider', group: 'Manual drive', value: s.manualW, min: -1, max: 1, step: 0.1, unit: 'rad/s', disabledReason: s.mode === 'manual' ? null : 'Select Manual.', practice: true },
        { id: 'max-speed', label: 'Maximum speed', kind: 'slider', group: 'Fleet manager', value: s.maxSpeed, min: 0.3, max: 1.2, step: 0.05, unit: 'm/s', disabledReason: null, practice: true },
        { id: 'pallet', label: 'Pallet in the aisle', kind: 'toggle', group: 'Floor', value: s.pallet, disabledReason: null },
        { id: 'person', label: 'Person in the aisle', kind: 'toggle', group: 'Floor', value: s.person, disabledReason: null },
        { id: 'battery', label: 'Set battery level', kind: 'slider', group: 'Floor', value: Math.round(s.battery), min: 1, max: 100, step: 1, unit: '%', disabledReason: null, practice: true },
        { id: 'relocalise', label: 'Set position on the map', kind: 'button', group: 'Safety', disabledReason: s.lost ? null : 'Localisation is fine.' },
        { id: 'estop', label: 'Emergency stop', kind: 'button', group: 'Safety', danger: true, disabledReason: s.estop ? 'Already pressed.' : null },
        { id: 'estop-release', label: 'Release emergency stop', kind: 'button', group: 'Safety', disabledReason: s.estop ? null : 'Not pressed.' },
    ];
}

function readouts(s: AmrState): Readout[] {
    const f = fieldRanges(s.v);
    const field = s.power ? fieldState(s) : 'clear';
    const drift = Math.hypot(s.pose.x - s.odom.x, s.pose.y - s.odom.y);
    const name = stateName(s);
    return [
        { label: 'Operating state', value: name, tone: s.estop || s.lost || s.protective ? 'bad' : name.startsWith('Waiting') || name.includes('charge') ? 'warn' : s.power ? 'good' : undefined },
        { label: 'Speed and turn rate', value: `${s.v.toFixed(2)} m/s, ${s.w.toFixed(2)} rad/s`, practice: true },
        { label: 'Wheel speeds (left, right)', value: `${((s.v - (s.w * AMR_PRACTICE.track) / 2) / AMR_PRACTICE.wheelRadius).toFixed(1)}, ${((s.v + (s.w * AMR_PRACTICE.track) / 2) / AMR_PRACTICE.wheelRadius).toFixed(1)} rad/s`, practice: true },
        { label: 'Scanner fields', value: `Protective ${f.protective.toFixed(2)} m, warning ${f.warning.toFixed(2)} m`, practice: true },
        { label: 'Field status', value: field === 'protective' ? 'Protective field occupied' : field === 'warning' ? 'Warning field occupied' : 'Clear', tone: field === 'protective' ? 'bad' : field === 'warning' ? 'warn' : 'good' },
        { label: 'Battery', value: `${s.battery.toFixed(0)}%${s.toDock === 'charging' ? ', charging' : ''}`, tone: s.battery < AMR_PRACTICE.criticalBattery ? 'bad' : s.battery < AMR_PRACTICE.lowBattery ? 'warn' : 'good', practice: true },
        { label: 'Odometry error', value: `${(drift * 100).toFixed(0)} cm (scan mismatch ${(scanMismatch(s) * 100).toFixed(0)} cm)`, tone: s.lost ? 'bad' : drift > 0.1 ? 'warn' : undefined, practice: true },
        { label: 'Mission', value: s.mission ? `Next: ${ROUTE[s.routeIndex].name}${s.carrying ? ', loaded' : ''}` : 'None' },
        { label: 'Deliveries, distance', value: `${s.deliveries}, ${s.distance.toFixed(1)} m`, practice: true },
    ];
}

/** Status light index: 0 off, 1 blue, 2 yellow, 3 red, 4 green. Blue, yellow and red follow the research example. */
function statusLight(s: AmrState): number {
    if (!s.power) return 0;
    if (s.estop || s.protective || s.lost) return 3;
    if (s.battery < AMR_PRACTICE.criticalBattery) return Math.floor(s.t / 500) % 2 ? 3 : 0;
    if (s.mode === 'manual') return 1;
    if (s.blockedMs > 0) return 2;
    return 4;
}

function channels(s: AmrState): Record<string, number> {
    const field = s.power ? fieldState(s) : 'clear';
    return {
        posX: s.pose.x,
        posZ: -s.pose.y,
        heading: s.pose.th,
        wheelL: s.wheelL,
        wheelR: s.wheelR,
        motorL: s.power && Math.abs(s.v - (s.w * AMR_PRACTICE.track) / 2) > 0.01 ? 0.7 : 0,
        motorR: s.power && Math.abs(s.v + (s.w * AMR_PRACTICE.track) / 2) > 0.01 ? 0.7 : 0,
        encL: 1,
        encR: s.fault === 'wheel-encoder' ? 0 : 1,
        lidarAngle: s.power ? (s.t / 1000) * 2 * Math.PI : 0,
        powerOn: s.power ? 1 : 0,
        statusLight: statusLight(s),
        batteryLevel: s.battery < AMR_PRACTICE.criticalBattery ? 0 : s.battery < AMR_PRACTICE.lowBattery ? 1 : 2,
        charging: s.toDock === 'charging' ? 1 : 0,
        fleetActive: s.mission ? 0.8 : 0,
        scannerState: field === 'protective' ? 2 : field === 'warning' ? 1 : 0,
        cameraSees: field !== 'clear' ? 0.8 : 0,
        estopPressed: s.estop ? -1 : 0,
        blocked: s.pallet ? 1 : 0,
        person: s.person ? 1 : 0,
        carrying: s.carrying ? 1 : 0,
    };
}

function overlays(s: AmrState): Overlay[] {
    if (!s.power) return [];
    const f = fieldPolygons(s.pose, s.v);
    const floor = (pts: Point[]): [number, number][] => pts.map((p) => [p.x, -p.y]);
    const obs = obstacles(s);
    const rays = rayAngles(s.pose).map((a): [Vec3, Vec3] => {
        const d = castRay(s.pose, a, obs);
        return [toScene(s.pose, 0.4), toScene({ x: s.pose.x + d * Math.cos(a), y: s.pose.y + d * Math.sin(a) }, 0.4)];
    });
    const route = ROUTE.map((p) => toScene(p, 0.02));
    return [
        { kind: 'floor-polygon', id: 'warning-field', points: floor(f.warning), tone: 'warn', opacity: 0.18, height: 0.01 },
        { kind: 'floor-polygon', id: 'protective-field', points: floor(f.protective), tone: 'bad', opacity: 0.25, height: 0.015 },
        { kind: 'lines', id: 'lidar', segments: rays, tone: 'accent' },
        { kind: 'lines', id: 'route', segments: route.map((p, k): [Vec3, Vec3] => [p, route[(k + 1) % route.length]]), tone: 'muted' },
        ...(Math.hypot(s.pose.x - s.odom.x, s.pose.y - s.odom.y) > 0.05 ? [{ kind: 'points' as const, id: 'odometry', points: [toScene(s.odom, 0.5)], tone: 'warn' as const, size: 0.12 }] : []),
    ];
}

function partStatus(s: AmrState): Record<string, string> {
    const wl = (s.v - (s.w * AMR_PRACTICE.track) / 2) / AMR_PRACTICE.wheelRadius;
    const wr = (s.v + (s.w * AMR_PRACTICE.track) / 2) / AMR_PRACTICE.wheelRadius;
    const field = s.power ? fieldState(s) : 'clear';
    return {
        'left-motor': `Wheel speed ${wl.toFixed(1)} rad/s.`,
        'right-motor': `Wheel speed ${wr.toFixed(1)} rad/s.`,
        'left-encoder': 'Counting correctly.',
        'right-encoder': s.fault === 'wheel-encoder' ? `Under-counting: reports ${(s.encoderScale * 100).toFixed(0)}% of the real rotation.` : 'Counting correctly.',
        'front-scanner': s.fault === 'scanner-dirty' ? 'Window dirty: protective field reported occupied.' : field === 'protective' ? 'Object in the protective field.' : field === 'warning' ? 'Object in the warning field.' : 'Fields clear.',
        lidar: s.power ? `Scanning ${AMR_PRACTICE.lidarRays} directions; mismatch with the map ${(scanMismatch(s) * 100).toFixed(0)} cm.` : 'Off.',
        battery: `${s.battery.toFixed(0)}%${s.toDock === 'charging' ? ', charging' : ''}.`,
        controller: stateName(s),
        'charging-dock': s.toDock === 'charging' ? 'Charging the robot.' : 'Idle.',
        'fleet-manager': s.mission ? 'Mission assigned.' : 'No mission.',
        imu: `Turn rate ${s.w.toFixed(2)} rad/s.`,
    };
}

/** Distance the robot drives before it reports itself lost, with the encoder fault at a given scale. */
export function measureDriftDistance(scale: number): number {
    let s = AMR_SIM.injectFault(AMR_SIM.act(AMR_SIM.initial(), 'encoder-error', scale), 'wheel-encoder');
    for (const [id, v] of [['power', true], ['resume'], ['mission', true]] as [string, boolean | undefined][]) s = AMR_SIM.act(s, id, v);
    for (let t = 0; t < 300000 && !s.lost; t += SIM_TICK_MS) s = AMR_SIM.step(s, SIM_TICK_MS);
    return s.lost ? s.distance : Infinity;
}

/** Time for one delivery loop at a given maximum speed. */
export function measureAmrLoop(maxSpeed: number): number {
    let s = AMR_SIM.act(AMR_SIM.initial(), 'max-speed', maxSpeed);
    for (const [id, v] of [['power', true], ['resume'], ['mission', true]] as [string, boolean | undefined][]) s = AMR_SIM.act(s, id, v);
    let firstAt: number | null = null;
    for (let t = 0; t < 600000; t += SIM_TICK_MS) {
        s = AMR_SIM.step(s, SIM_TICK_MS);
        if (s.deliveries === 1 && firstAt === null) firstAt = s.t;
        if (s.deliveries === 2 && firstAt !== null) return s.t - firstAt;
    }
    return Infinity;
}

export const AMR_SIM: ProductSimulation<AmrState> = {
    id: 'amr',
    title: 'AMR operating simulation',
    disclaimer:
        'Educational simulation on a practice map. Differential-drive kinematics, wheel odometry, lidar ray casting and speed-dependent scanner fields are computed; the protective field is an educational demonstration, not a safety validation. There is no SLAM, no path replanning and no obstacle avoidance. All speeds, distances, field sizes and battery figures are Practice simulation values.',
    initial: () => ({
        t: 0,
        power: false,
        mode: 'autonomous',
        protective: null,
        estop: false,
        pose: { x: STATIONS.pick.x, y: STATIONS.pick.y, th: 0 },
        odom: { x: STATIONS.pick.x, y: STATIONS.pick.y, th: 0 },
        v: 0,
        w: 0,
        wheelL: 0,
        wheelR: 0,
        battery: 60,
        mission: false,
        routeIndex: 1,
        toDock: 'no',
        carrying: true,
        blockedMs: 0,
        blockedAlerted: false,
        pallet: false,
        person: false,
        manualV: 0,
        manualW: 0,
        lost: false,
        fault: null,
        encoderScale: AMR_PRACTICE.encoderScaleFault,
        maxSpeed: AMR_PRACTICE.maxSpeed,
        distance: 0,
        deliveries: 0,
        events: [],
    }),
    step: amrStep,
    act: amrAct,
    controls,
    readouts,
    channels,
    overlays,
    events: (s) => s.events,
    partStatus,
    faults: FAULTS,
    injectFault: (s, id) => {
        const f = (FAULTS.find((x) => x.id === id)?.id ?? null) as AmrFault | null;
        return ev({ ...s, fault: f }, f ? 'A fault was introduced.' : 'Fault repaired.', f ? 'warn' : 'good');
    },
    activeFault: (s) => s.fault,
    optimise: [
        {
            id: 'max-speed',
            title: 'Maximum speed and loop time',
            question: 'How much faster is a delivery loop at a higher maximum speed, and how do the scanner fields change?',
            controlId: 'max-speed',
            unit: 'm/s maximum',
            values: [0.5, 0.75, 1.0],
            run: (v) => [
                { label: 'Loop time', value: `${(measureAmrLoop(v) / 1000).toFixed(1)} s` },
                { label: 'Protective field at that speed', value: `${fieldRanges(v).protective.toFixed(2)} m` },
            ],
        },
        {
            id: 'encoder-error',
            title: 'Encoder error and getting lost',
            question: 'How far can the robot drive before a wheel-encoder error makes it lost?',
            controlId: 'encoder-error',
            unit: 'share of true count',
            values: [0.99, 0.97, 0.94],
            run: (v) => {
                const d = measureDriftDistance(v);
                return [{ label: 'Distance before lost', value: Number.isFinite(d) ? `${d.toFixed(1)} m` : 'Not lost within 5 min' }];
            },
        },
    ],
    relationships: [
        'Each hub motor turns its wheel through a planetary gearbox; equal wheel speeds drive straight, different speeds turn the robot.',
        'The wheel encoders count the rotation; odometry turns the counts into a position estimate.',
        'The lidar ranges are compared with the map at the odometry position; a large mismatch means the robot is lost and stops.',
        'The front scanner fields grow with speed. An object in the warning field slows the robot; in the protective field it stops and waits.',
        'Driving and idling use battery; below the low level the robot goes to the dock after its current stop and charges.',
        'The mode key selects Autonomous, Locked or Manual; after power-on or an emergency stop the robot waits in a protective stop until Resume.',
    ],
};
