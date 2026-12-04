/**
 * Industry Map 3D factory: floor layout.
 *
 * The research names the four zones and the engineering-bay areas (§7) but gives no floor plan
 * and no dimensions. Every size and position here is a Practice simulation layout drawn by the
 * platform, in metres, with Y up. Equipment that must work together is placed from the
 * kinematics rather than by eye: the conveyor exit is put where the robot gripper is at its
 * pick pose (see conveyorMount), so the robot really picks the part the photo-eye sees.
 */

import type { Vec3 } from '../../product-teardowns/module/scene';
import { ARM_MODEL, ARM_PROGRAM, ARM_SIM } from '../../product-teardowns/sector/models/arm';
import { PLC_PRACTICE } from '../../product-teardowns/sector/models/plc';
import { worldPoint, type Mount } from './compose';

export interface Rect {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
}

export const rectCentre = (r: Rect): Vec3 => [(r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2];
export const rectSize = (r: Rect): [number, number] => [r.x1 - r.x0, r.z1 - r.z0];
export const insideRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** Factory hall, 36 m by 24 m (Practice simulation). */
export const HALL: Rect = { x0: -18, x1: 18, z0: -12, z1: 12 };
export const WALL_HEIGHT = 4;

/** The four research zones (§7). */
export const ZONE_RECTS: Record<string, Rect> = {
    'zone-production-line': { x0: -18, x1: 2, z0: -12, z1: 0 },
    'zone-logistics-area': { x0: -18, x1: 2, z0: 0, z1: 12 },
    'zone-engineering-bay': { x0: 2, x1: 18, z0: -12, z1: 0 },
    'zone-control-room': { x0: 2, x1: 18, z0: 0, z1: 12 },
};

/** The four named engineering-bay areas (§7). */
export const AREA_RECTS: Record<string, Rect> = {
    'area-workbench': { x0: 2, x1: 10, z0: -12, z1: -6 },
    'area-cabinet-room': { x0: 10, x1: 18, z0: -12, z1: -6 },
    'area-test-cell': { x0: 2, x1: 10, z0: -6, z1: 0 },
    'area-workstations': { x0: 10, x1: 18, z0: -6, z1: 0 },
};

/* ---------------- Robot cell: placed from the arm kinematics ---------------- */

/** Robot arm base on the floor. */
export const ARM_BASE: Vec3 = [-6, 0, -5];

const DEG = Math.PI / 180;
const PICK_INDEX = ARM_PROGRAM.findIndex((p) => p.grip === 'close');
const PLACE_INDEX = ARM_PROGRAM.findIndex((p) => p.grip === 'open');
/** Index of the waypoint above the pick, where the robot waits for a part. */
export const ARM_WAIT_INDEX = PICK_INDEX - 1;
export const ARM_PICK_INDEX = PICK_INDEX;

/** Where the carried part is, in the arm's own frame, at a program waypoint. */
function carriedAt(index: number): Vec3 {
    const s = { ...ARM_SIM.initial(), q: ARM_PROGRAM[index].joints.map((d) => d * DEG), carrying: true };
    return worldPoint(ARM_MODEL.parts, 'carried-part', ARM_SIM.channels(s));
}

/** Gripper (carried part centre) at the pick and place poses, in factory coordinates. */
export const ARM_PICK_POINT: Vec3 = (() => {
    const p = carriedAt(PICK_INDEX);
    return [p[0] + ARM_BASE[0], p[1] + ARM_BASE[1], p[2] + ARM_BASE[2]];
})();
export const ARM_PLACE_POINT: Vec3 = (() => {
    const p = carriedAt(PLACE_INDEX);
    return [p[0] + ARM_BASE[0], p[1] + ARM_BASE[1], p[2] + ARM_BASE[2]];
})();

/**
 * The PLC cell is turned half round so its cabinet, HMI and remote I/O stand outside the robot's
 * reach, and moved so the part stopped at the exit photo-eye is under the gripper at the pick pose.
 */
export const PLC_YAW = 180;
export const PLC_MOUNT: Mount = (() => {
    const exitLocal = PLC_PRACTICE.sensorX;
    // A yaw of 180 degrees maps local (x, z) to (-x, -z).
    return { position: [ARM_PICK_POINT[0] + exitLocal, 0, ARM_PICK_POINT[2]], yawDeg: PLC_YAW };
})();

/** Conveyor x position (local to the PLC cell) of the inspection camera, upstream of the cell. */
export const CAMERA_LOCAL_X = -0.3;

/** Cell fence, in factory coordinates. The gate line is the arm model's own gate. */
export const CELL_FENCE: Rect = { x0: ARM_BASE[0] - 0.45, x1: ARM_BASE[0] + 1.4, z0: ARM_BASE[2] - 0.8, z1: ARM_BASE[2] + 1.1 };
export const FENCE_HEIGHT = 1.8;

/* ---------------- Other mounts ---------------- */

export const MOUNTS = {
    arm: { position: ARM_BASE } as Mount,
    plc: PLC_MOUNT,
    cobot: { position: [-14, 0, -8.5], yawDeg: 0 } as Mount,
    scanner: { position: [-14.5, 0, -2.6], yawDeg: 0 } as Mount,
    amr: { position: [-8, 0, 4.2], yawDeg: 0 } as Mount,
    tc: { position: [6.2, 0, -3.2], yawDeg: 0 } as Mount,
    servo: { position: [4.6, 1.02, -9], yawDeg: 0, scale: 0.12 } as Mount,
};

/** AGV magnetic tape loop (practice), in factory coordinates, clockwise. */
export const AGV_PATH: [number, number][] = [
    [-16.8, 8.2],
    [-2, 8.2],
    [-2, 11],
    [-16.8, 11],
];
/** Stations on the AGV loop: distance along the path where the AGV stops. */
export const AGV_STATIONS = [
    { id: 'receiving', name: 'Receiving dock', at: [-9, 11] as [number, number] },
    { id: 'rack', name: 'Storage rack transfer point', at: [-16.8, 9.6] as [number, number] },
];

/* ---------------- Camera framing ---------------- */

export interface ViewFrame {
    target: Vec3;
    distance: number;
}

export const OVERVIEW: ViewFrame = { target: [0, 0, 0], distance: 40 };

export function frameForRect(r: Rect): ViewFrame {
    const [w, d] = rectSize(r);
    return { target: rectCentre(r), distance: Math.max(w, d) * 1.05 };
}
