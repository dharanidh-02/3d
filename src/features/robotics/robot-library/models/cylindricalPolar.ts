/**
 * Robotics Model Library: cylindrical and spherical (polar) robots.
 *
 * Cylindrical robot: base rotation (J1), a vertical lift on a column (J2, ball screw or belt),
 * a horizontal telescoping radial arm (J3, ball screw in a hollow ram) and a wrist roll (J4) with a
 * gripper. Its axes form a cylindrical coordinate system.
 *
 * Spherical (polar) robot: base rotation (J1), shoulder elevation (J2), a telescoping boom (J3,
 * ball screw) and a two-axis wrist (bend J4, roll J5) with a gripper: rotary + rotary + prismatic.
 *
 * Both are generic platform-created models; every rating is a Practice simulation value.
 */

import type { SceneModel, Vec3 } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, TOOL_NAME, TOOL_PART_REF, block, box, cabinet, cableRun, connector, cyl, endEffector, ext, lathe, pendant, platformProvenance, reducer, roundedRect, servoMotor, tube, type P2, type ToolKind } from '../geometry/kit';
import { MAT, SRC, assembly, brakeFault, cableFault, comp, compM, encoderFault, inferred, linearAxisWear, practice, reducerWear, steps, verified } from '../content';
import type { ComponentDef, CustomGroup, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);

const PROVENANCE_NOTE = 'Generic engineering model built by the platform. It does not represent any manufacturer product; dimensions and ratings are Practice simulation values.';

/**
 * Energy chain drawn as separate links along a polyline in the X-Y plane at depth z.
 * Each link is a short box laid along its segment.
 */
function energyChain(b: RobotBuilder, parent: string, component: string, label: string, pts: P2[], z: number, o: { pitch?: number; h?: number; w?: number } = {}): void {
    const pitch = o.pitch ?? 0.034;
    const h = o.h ?? 0.03;
    const w = o.w ?? 0.045;
    const link = box(pitch * 0.94, h, w);
    for (let i = 0; i < pts.length - 1; i += 1) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[i + 1];
        const len = Math.hypot(x1 - x0, y1 - y0);
        const n = Math.max(1, Math.round(len / pitch));
        const a = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
        for (let k = 0; k < n; k += 1) {
            const t = (k + 0.5) / n;
            b.part(parent, component, `${label} link`, link, 'plastic-black', { at: [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z], rot: [0, 0, a], behaviour: 'equipment' });
        }
    }
}

/** Points on a half-circle arc (for the loop of an energy chain), from angle a0 to a1 in degrees. */
function arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 6): P2[] {
    return Array.from({ length: n + 1 }, (_, i) => {
        const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
        return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as P2;
    });
}

/** Free-standing emergency stop station: floor plate, post, enclosure, mushroom button. */
function estopStation(b: RobotBuilder, component: string, label: string, at: Vec3): void {
    const g = b.group(b.uid('estop'), 'root', { at, label, ex: [0, 0, 0.3] });
    b.part(g, component, `${label} floor plate`, box(0.26, 0.02, 0.26), 'paint-dark', { at: [0, 0.01, 0] });
    b.part(g, component, `${label} post`, box(0.05, 1.0, 0.05), 'safety-yellow', { at: [0, 0.52, 0] });
    b.part(g, component, `${label} enclosure`, box(0.12, 0.12, 0.1), 'safety-yellow', { at: [0, 1.08, 0] });
    b.part(g, component, `${label} button collar`, cyl(0.03, 0.012, 24), 'safety-yellow', { at: [0, 1.146, 0] });
    b.part(g, component, `${label} mushroom button`, lathe([[0, 0], [0.034, 0], [0.034, 0.012], [0.02, 0.024], [0, 0.026]], 28), 'estop-red', { at: [0, 1.152, 0], behaviour: 'controller' });
    b.part(g, component, `${label} reset key`, cyl(0.01, 0.015, 12), 'plastic-black', { at: [0, 1.08, 0.055], rot: [90, 0, 0] });
}

/* ================= Cylindrical robot ================= */

export function buildCylindrical(cfg: RobotConfig): SceneModel {
    const tool = sel(cfg, 'tool', 'parallel-gripper') as ToolKind;
    const long = sel(cfg, 'ram', 'standard') === 'long';
    const belt = sel(cfg, 'liftDrive', 'screw') === 'belt';
    const partSensor = multi(cfg, 'sensors').includes('part-sensor');
    const ext0 = long ? 0.2 : 0;
    const b = new RobotBuilder('Cylindrical robot');

    /* ---- Base (fixed) ---- */
    block(b, 'root', 'base', 'Cylindrical robot floor plate', 0.62, 0.04, 0.62, 'paint-dark', { at: [0, 0.02, 0], radius: 0.04 });
    for (const [x, z] of [[0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25]] as P2[]) b.part('root', 'base', 'Floor anchor bolt', cyl(0.014, 0.03, 12), 'steel-dark', { at: [x, 0.05, z] });
    b.part('root', 'base', 'Cylindrical robot base housing', tube(0.22, 0.19, 0.36), 'paint-blue', { at: [0, 0.22, 0], labelled: true });
    b.part('root', 'base', 'Base housing top flange', tube(0.235, 0.15, 0.02), 'paint-blue', { at: [0, 0.39, 0] });
    b.part('root', 'base', 'Base access cover', box(0.16, 0.2, 0.012), 'paint-dark', { at: [0, 0.2, 0.226], ex: [0, 0, 0.2] });
    b.part('root', 'base', 'Base connector plate', box(0.012, 0.12, 0.14), 'paint-dark', { at: [-0.226, 0.15, 0] });
    connector(b, 'root', 'base', 'Base power connector', { at: [-0.232, 0.15, 0.035], rot: ALONG['-x'], size: 0.022 });
    connector(b, 'root', 'base', 'Base signal connector', { at: [-0.232, 0.15, -0.035], rot: ALONG['-x'], size: 0.018 });
    servoMotor(b, 'root', { motor: 'j1-motor', brake: 'j1-brake', encoder: 'j1-encoder' }, { at: [0, 0.37, 0], rot: ALONG['-y'], size: 0.11, length: 0.24, ex: [0, -0.3, 0.35], labelPrefix: 'Base rotation' });
    reducer(b, 'root', 'j1-reducer', 'Base rotation cycloidal reducer', { at: [0, 0.42, 0], r: 0.15, h: 0.05, bolts: 12, ex: [0, 0.15, 0] });

    /* ---- J1: turntable and column ---- */
    const j1 = b.group('j1', 'root', { at: [0, 0.45, 0], ex: [0, 0.35, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q1' }], label: 'Base rotation' });
    b.part(j1, 'turntable', 'Cylindrical robot turntable', cyl(0.2, 0.05, 48), 'paint-blue', { at: [0, 0.025, 0], labelled: true });
    for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        b.part(j1, 'turntable', 'Turntable stiffening rib', box(0.08, 0.07, 0.014), 'paint-blue', { at: [0.13 * Math.cos(a), 0.085, 0.13 * Math.sin(a)], rot: [0, (-a * 180) / Math.PI, 0] });
    }
    block(b, j1, 'column', 'Column foot flange', 0.3, 0.03, 0.3, 'paint-blue', { at: [0, 0.065, 0], radius: 0.03 });
    block(b, j1, 'column', 'Vertical column', 0.18, 1.1, 0.18, 'paint-blue', { at: [0, 0.63, 0], radius: 0.02, labelled: true });
    b.part(j1, 'column', 'Column top plate', box(0.3, 0.03, 0.22), 'paint-dark', { at: [0.05, 1.195, 0] });
    b.part(j1, 'column', 'Column rear service cover', box(0.012, 0.8, 0.12), 'paint-dark', { at: [-0.096, 0.63, 0], ex: [-0.15, 0, 0] });
    for (const z of [-0.055, 0.055]) b.part(j1, 'lift-guides', 'Column linear guide rail', box(0.02, 1.0, 0.022), 'rail-steel', { at: [0.1, 0.63, z] });
    for (const y of [0.105, 1.155]) b.part(j1, 'column', 'Column lift end stop', box(0.03, 0.03, 0.03), 'rubber', { at: [0.1, y, 0.085] });
    if (belt) {
        b.part(j1, 'lift-belt', 'Lift toothed belt (front run)', box(0.008, 1.0, 0.04), 'belt-black', { at: [0.165, 0.63, 0] });
        b.part(j1, 'lift-belt', 'Lift toothed belt (rear run)', box(0.008, 1.0, 0.04), 'belt-black', { at: [0.105, 0.63, 0] });
        for (const y of [0.13, 1.13]) b.part(j1, 'lift-belt', 'Lift belt pulley', cyl(0.032, 0.05, 24), 'alu', { at: [0.135, y, 0], rot: [90, 0, 0], behaviour: 'rotating' });
        b.part(j1, 'lift-belt', 'Lift belt tensioner block', box(0.06, 0.05, 0.07), 'steel-dark', { at: [0.135, 0.085, 0] });
        b.part(j1, 'lift-belt', 'Lift belt gear head', box(0.06, 0.03, 0.07), 'steel-dark', { at: [0.135, 1.165, 0] });
    } else {
        b.part(j1, 'lift-screw', 'Lift ball screw', cyl(0.016, 1.0, 20), 'chrome', { at: [0.125, 0.63, 0], labelled: true });
        b.part(j1, 'lift-screw', 'Lift screw lower bearing block', box(0.06, 0.05, 0.07), 'steel-dark', { at: [0.125, 0.11, 0] });
        b.part(j1, 'lift-screw', 'Lift screw upper bearing block', box(0.06, 0.05, 0.07), 'steel-dark', { at: [0.125, 1.155, 0] });
    }
    b.part(j1, 'lift-motor', 'Lift shaft coupling', cyl(0.024, 0.04, 20), 'alu', { at: [0.125, 1.2, 0] });
    servoMotor(b, j1, { motor: 'lift-motor', brake: 'lift-brake', encoder: 'lift-encoder' }, { at: [0.125, 1.21, 0], size: 0.09, length: 0.22, ex: [0, 0.3, 0], labelPrefix: 'Column lift' });

    /* ---- Cable chain on the column side (static at the home pose) ---- */
    const chainPts: P2[] = [[-0.035, 0.76], [-0.035, 0.24], ...arc(0, 0.24, 0.035, 180, 360).slice(1), [0.035, 0.58]];
    energyChain(b, j1, 'cable-chain', 'Column energy chain', chainPts, -0.17);
    b.part(j1, 'cable-chain', 'Energy chain fixed-end bracket', box(0.05, 0.04, 0.09), 'steel-dark', { at: [-0.035, 0.78, -0.135] });
    b.part(j1, 'cable-chain', 'Energy chain moving-end bracket', box(0.04, 0.03, 0.05), 'steel-dark', { at: [0.05, 0.6, -0.155] });

    /* ---- J2: lift carriage, radial housing and drive ---- */
    const lift = b.group('lift', j1, { at: [0, 0.6, 0], ex: [0.3, 0, 0], motions: [{ kind: 'translate', axis: 'y', channel: 'z2' }], label: 'Lift carriage' });
    for (const y of [-0.09, 0.09]) for (const z of [-0.055, 0.055]) b.part(lift, 'lift-guides', 'Column guide carriage block', box(0.035, 0.06, 0.045), 'steel-dark', { at: [0.1275, y, z] });
    if (belt) b.part(lift, 'lift-belt', 'Lift belt clamp', box(0.05, 0.08, 0.05), 'steel-dark', { at: [0.14, 0, 0] });
    else b.part(lift, 'lift-screw', 'Lift ball nut', cyl(0.032, 0.09, 24), 'steel-dark', { at: [0.125, 0, 0] });
    b.part(lift, 'lift-carriage', 'Lift carriage plate', box(0.03, 0.32, 0.26), 'paint-blue', { at: [0.16, 0, 0], labelled: true });
    for (const z of [-0.1375, 0.1375]) b.part(lift, 'lift-carriage', 'Lift carriage side cheek', box(0.12, 0.32, 0.015), 'paint-blue', { at: [0.1, 0, z] });
    b.part(lift, 'radial-belt', 'Radial drive belt cover', box(0.03, 0.17, 0.11), 'paint-dark', { at: [0.19, -0.03, 0], ex: [-0.1, 0, 0.15] });
    const LH = 0.68;
    const hEnd = 0.205 + LH;
    b.part(lift, 'radial-housing', 'Radial arm housing', ext(roundedRect(0.13, 0.16, 0.015), LH, [roundedRect(0.1, 0.13, 0.01)], 0.003), 'paint-blue', { at: [0.205 + LH / 2, 0.03, 0], rot: ALONG['+x'], labelled: true });
    b.part(lift, 'radial-housing', 'Radial housing nose cap', ext(roundedRect(0.15, 0.18, 0.02), 0.02, [roundedRect(0.078, 0.078, 0.01)], 0.003), 'paint-dark', { at: [hEnd + 0.01, 0.03, 0], rot: ALONG['+x'] });
    b.part(lift, 'radial-housing', 'Radial housing top cover', box(0.5, 0.008, 0.1), 'paint-dark', { at: [0.55, 0.099, 0], ex: [0, 0.15, 0] });
    b.part(lift, 'radial-screw', 'Radial ball screw', cyl(0.011, LH - 0.04, 16), 'chrome', { at: [0.205 + LH / 2, 0.03, 0], rot: ALONG['+x'] });
    b.part(lift, 'radial-screw', 'Radial screw rear bearing', box(0.03, 0.05, 0.05), 'steel-dark', { at: [0.225, 0.03, 0] });
    b.part(lift, 'radial-guides', 'Radial guide rail', box(LH - 0.06, 0.012, 0.02), 'rail-steel', { at: [0.205 + LH / 2, -0.022, 0] });
    servoMotor(b, lift, { motor: 'radial-motor', brake: 'radial-brake', encoder: 'radial-encoder' }, { at: [0.205, -0.075, 0], rot: ALONG['+x'], size: 0.07, length: 0.17, ex: [0, -0.15, 0], labelPrefix: 'Radial arm' });
    cableRun(b, lift, 'arm-cable', 'Radial arm cable', [[0.19, 0.07, 0.07], [0.4, 0.13, 0.07], [0.7, 0.13, 0.07], [hEnd - 0.02, 0.11, 0.07]], 0.012, 'cable-grey', true);

    /* ---- J3: telescoping ram and wrist ---- */
    const xF = hEnd + 0.085;
    const LR = 0.6;
    const r0 = xF - LR;
    const ram = b.group('ram', lift, { at: [0, 0.03, 0], ex: [0.25, 0, 0], motions: [{ kind: 'translate', axis: 'x', channel: 'r3' }], label: 'Radial ram' });
    b.part(ram, 'radial-ram', 'Telescoping radial ram', ext(roundedRect(0.07, 0.07, 0.008), LR, [roundedRect(0.05, 0.05, 0.006)], 0.002), 'alu', { at: [r0 + LR / 2, 0, 0], rot: ALONG['+x'], labelled: true, behaviour: 'translating' });
    b.part(ram, 'radial-screw', 'Radial ball nut', cyl(0.026, 0.05, 20), 'steel-dark', { at: [r0 + 0.03, 0, 0], rot: ALONG['+x'] });
    for (const x of [0.06, 0.2]) b.part(ram, 'radial-guides', 'Radial guide carriage block', box(0.05, 0.014, 0.03), 'steel-dark', { at: [r0 + x, -0.042, 0] });
    let xw = xF;
    if (ext0 > 0) {
        b.part(ram, 'radial-ram', 'Ram extension tube', ext(roundedRect(0.07, 0.07, 0.008), ext0, [roundedRect(0.05, 0.05, 0.006)], 0.002), 'alu-anodised', { at: [xF + ext0 / 2, 0, 0], rot: ALONG['+x'] });
        xw = xF + ext0;
    }
    b.part(ram, 'radial-ram', 'Ram front flange', box(0.02, 0.1, 0.1), 'alu-dark', { at: [xw + 0.01, 0, 0] });
    const wx = xw + 0.08;
    block(b, ram, 'wrist-housing', 'Wrist roll housing', 0.12, 0.1, 0.1, 'paint-blue', { at: [wx, -0.02, 0], radius: 0.015 });
    servoMotor(b, ram, { motor: 'wrist-motor', brake: 'wrist-brake', encoder: 'wrist-encoder' }, { at: [wx, 0.03, 0], size: 0.055, length: 0.12, ex: [0, 0.15, 0], labelPrefix: 'Wrist roll' });
    reducer(b, ram, 'wrist-reducer', 'Wrist roll strain-wave gear', { at: [wx, -0.09, 0], rot: ALONG['-y'], r: 0.04, h: 0.04, bolts: 8, ex: [0, -0.06, 0] });
    cableRun(b, ram, 'arm-cable', 'Wrist motor cable loop', [[xw - 0.05, 0.04, 0.045], [xw + 0.02, 0.1, 0.05], [wx + 0.02, 0.12, 0.035]], 0.009, 'cable-grey');
    const roll = b.group('roll', ram, { at: [wx, -0.115, 0], ex: [0, -0.1, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q4' }], label: 'Wrist roll' });
    b.part(roll, 'tool-flange', 'Wrist roll tool flange', cyl(0.04, 0.015, 32), 'steel', { at: [0, -0.0075, 0] });
    if (partSensor) {
        b.part(roll, 'part-sensor', 'Part-present sensor bracket', box(0.04, 0.01, 0.02), 'steel-dark', { at: [0.05, -0.02, 0] });
        b.part(roll, 'part-sensor', 'Part-present proximity sensor', cyl(0.009, 0.06, 14), 'brass', { at: [0.065, -0.05, 0], behaviour: 'sensor' });
    }
    const tf = b.group('tool-frame', roll, { at: [0, -0.015, 0], rot: [180, 0, 0], label: 'Tool frame' });
    endEffector(b, tf, 'tool', tool, 1.0);

    /* ---- Controls ---- */
    const cab = cabinet(b, 'root', { cabinet: 'controller', drives: 'servo-drives', cpu: 'controller', safety: 'safety-controller', power: 'cabinet-power' }, { at: [-1.3, 0, 0], rot: [0, 90, 0], w: 0.6, h: 1.2, d: 0.45, ex: [-0.4, 0, 0], paint: 'paint-grey' });
    pendant(b, cab, { pendant: 'teach-pendant', estop: 'pendant-estop', enabling: 'enabling-switch' }, { at: [0.335, 0.75, 0], rot: [0, 90, 0] });
    b.part(cab, 'teach-pendant', 'Pendant holder hook', box(0.03, 0.03, 0.08), 'plastic-black', { at: [0.32, 0.62, 0] });
    cableRun(b, cab, 'teach-pendant', 'Pendant cable', [[0.33, 0.62, 0.08], [0.37, 0.45, 0.12], [0.31, 0.25, 0.15]], 0.006, 'cable-black');
    cableRun(b, 'root', 'robot-cables', 'Cylindrical robot motor and signal cables', [[-1.08, 0.08, 0.1], [-0.8, 0.035, 0.12], [-0.45, 0.035, 0.06], [-0.25, 0.13, 0.0]], 0.016, 'cable-grey');
    estopStation(b, 'estop-station', 'Cell emergency stop station', [-1.1, 0, 1.5]);
    cableRun(b, 'root', 'estop-station', 'Emergency stop station cable', [[-1.1, 0.03, 1.4], [-1.25, 0.03, 0.9], [-1.3, 0.06, 0.28]], 0.008, 'cable-black');

    /* ---- Fixtures: machine tool (+X) and infeed table (-Z) ---- */
    const mx = ext0;
    b.part('root', 'machine-tool', 'Machine tool base', box(0.8, 0.7, 1.0), 'paint-grey', { at: [1.6 + mx, 0.35, 0] });
    b.part('root', 'machine-tool', 'Machine work table', box(0.5, 0.05, 0.6), 'steel-dark', { at: [1.5 + mx, 0.725, 0] });
    b.part('root', 'machine-tool', 'Machine vice body', box(0.16, 0.08, 0.12), 'paint-blue', { at: [1.45 + mx, 0.79, 0] });
    for (const z of [-0.045, 0.045]) b.part('root', 'machine-tool', 'Machine vice jaw', box(0.16, 0.05, 0.015), 'steel', { at: [1.45 + mx, 0.855, z] });
    b.part('root', 'machine-tool', 'Workpiece in vice', box(0.06, 0.05, 0.06), 'steel', { at: [1.45 + mx, 0.855, 0] });
    b.part('root', 'machine-tool', 'Machine column', box(0.3, 1.2, 0.6), 'paint-grey', { at: [1.85 + mx, 1.3, 0] });
    b.part('root', 'machine-tool', 'Spindle head', box(0.3, 0.3, 0.3), 'paint-dark', { at: [1.6 + mx, 1.6, 0] });
    b.part('root', 'machine-tool', 'Machine spindle', cyl(0.04, 0.2, 24), 'steel', { at: [1.55 + mx, 1.35, 0] });
    for (const z of [-0.5, 0.5]) b.part('root', 'machine-tool', 'Machine guard side panel', box(0.8, 1.2, 0.02), 'glass-clear', { at: [1.6 + mx, 1.3, z] });
    b.part('root', 'machine-tool', 'Machine guard roof', box(0.8, 0.02, 1.02), 'paint-grey', { at: [1.6 + mx, 1.91, 0] });
    b.part('root', 'machine-tool', 'Machine control panel', box(0.04, 0.3, 0.25), 'screen-blue', { at: [1.2 + mx, 1.2, 0.55] });
    b.part('root', 'machine-tool', 'Infeed table top', box(0.6, 0.04, 0.5), 'alu-anodised', { at: [0, 0.6, -1.05 - mx] });
    for (const [x, z] of [[-0.27, -0.83], [0.27, -0.83], [-0.27, -1.27], [0.27, -1.27]] as P2[]) b.part('root', 'machine-tool', 'Infeed table leg', box(0.04, 0.58, 0.04), 'alu', { at: [x, 0.29, z - mx] });
    for (let i = 0; i < 3; i += 1) b.part('root', 'machine-tool', 'Raw workpiece blank', box(0.06, 0.08, 0.06), 'steel-dark', { at: [-0.15 + i * 0.15, 0.66, -1.05 - mx] });

    return b.model({
        viewDistance: 4.2,
        target: [0.3, 0.9, -0.1],
        provenance: platformProvenance('cylindrical robot (base rotation, vertical lift, radial extension, wrist roll)'),
        omissions: ['The column energy chain is drawn at the home position and does not follow the lift carriage.', 'Ball nuts, screw supports and guide carriages are simplified blocks.', 'The cabinet door is drawn closed; the drives are inside.', 'The machine tool and infeed table are cell equipment, drawn simply.'],
    });
}

export function makeCylindrical(): RobotModelSource {
    const comps: ComponentDef[] = [
        assembly('robot', 'Cylindrical robot system', null, 'Manipulator, tooling, controller cabinet and operator devices.'),
        assembly('manipulator', 'Manipulator', 'robot', 'Base, column, radial arm and wrist.'),
        assembly('axis1', 'Base and J1 rotation', 'manipulator', 'Fixed base with the base rotation drive.'),
        compM('base', 'Base housing', 'structure', 'axis1', 'Bolted to the floor; houses the J1 motor and carries the base reducer.', MAT.castLink, { specs: [practice('Footprint', '620 x 620 mm')] }),
        compM('j1-motor', 'J1 servo motor', 'actuator', 'axis1', 'Turns the column and arm about the vertical axis through the base reducer.', MAT.motor, { partRef: 'servo-motor', specs: [practice('Rated power', '1.5 kW')] }),
        compM('j1-brake', 'J1 holding brake', 'brake', 'j1-motor', 'Holds the column still when the motors are switched off.', MAT.brake, { partRef: 'holding-brake' }),
        compM('j1-encoder', 'J1 encoder', 'sensor', 'j1-motor', 'Measures the J1 motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('j1-reducer', 'J1 cycloidal reducer', 'transmission', 'axis1', 'Reduces the motor speed and carries the turntable with low backlash.', MAT.gear, { partRef: 'cycloidal-rv-reducer', specs: [practice('Ratio', '121:1')], maintenance: 'Change the reducer lubricant at the service interval.' }),
        compM('turntable', 'Turntable', 'structure', 'axis1', 'Rotating plate on the reducer output that carries the column.', MAT.castLink),
        assembly('axis2', 'Column and J2 lift', 'manipulator', 'Vertical column with the lift drive and carriage.'),
        compM('column', 'Vertical column', 'structure', 'axis2', 'Stiff vertical column that carries the lift guides, screw and motor.', { material: 'Welded steel or cast column, painted.', evidence: 'Generic' }, { specs: [practice('Height', '1150 mm')] }),
        comp('lift-guides', 'Lift linear guides', 'bearing', 'axis2', 'Two profile rails with carriage blocks that guide the lift carriage up and down the column.', { material: 'Hardened steel rails and recirculating-ball carriage blocks.', evidence: 'Generic', maintenance: 'Lubricate the carriage blocks; check the wipers.' }),
        comp('lift-screw', 'Lift ball screw', 'transmission', 'axis2', 'Turns the lift motor rotation into vertical travel of the carriage.', { material: 'Hardened, ground steel screw with a preloaded ball nut.', evidence: 'Generic', partRef: 'ball-screw', specs: [practice('Lead', '10 mm per revolution'), practice('Stroke', '600 mm')], maintenance: 'Grease the ball nut; check for axial play.' }),
        comp('lift-belt', 'Lift toothed belt', 'transmission', 'axis2', 'Belt drive for a faster, lighter lift axis (selected in Customise).', { material: 'Steel-reinforced polyurethane toothed belt with aluminium pulleys.', evidence: 'Generic', partRef: 'timing-belt-drive', specs: [practice('Stroke', '600 mm')], maintenance: 'Check the belt tension and the tooth condition.' }),
        compM('lift-motor', 'J2 lift servo motor', 'actuator', 'axis2', 'Drives the lift screw (or belt) from the top of the column.', MAT.motor, { partRef: 'servo-motor', specs: [practice('Rated power', '0.75 kW')] }),
        compM('lift-brake', 'J2 lift holding brake', 'brake', 'lift-motor', 'Stops the carriage and arm falling under gravity when power is off: the most safety-relevant brake on this robot.', MAT.brake, { partRef: 'holding-brake' }),
        compM('lift-encoder', 'J2 lift encoder', 'sensor', 'lift-motor', 'Measures the lift motor angle, and so the carriage height.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('lift-carriage', 'Lift carriage', 'structure', 'axis2', 'Rides on the column guides and carries the radial arm.', MAT.machinedLink),
        assembly('axis3', 'Radial arm and J3 extension', 'manipulator', 'Horizontal housing with a telescoping ram.'),
        compM('radial-housing', 'Radial arm housing', 'structure', 'axis3', 'Horizontal hollow housing bolted to the carriage; guides the ram.', MAT.profile),
        comp('radial-guides', 'Radial linear guide', 'bearing', 'axis3', 'Guide rail and carriage blocks that carry the ram inside the housing.', { material: 'Hardened steel rail and carriage blocks.', evidence: 'Generic' }),
        comp('radial-screw', 'Radial ball screw', 'transmission', 'axis3', 'Screw inside the hollow ram; the ball nut at the ram end pushes it in and out.', { material: 'Hardened, ground steel screw with a ball nut.', evidence: 'Generic', partRef: 'ball-screw', specs: [practice('Stroke', '400 mm'), practice('Lead', '20 mm per revolution')] }),
        comp('radial-belt', 'Radial drive belt', 'transmission', 'axis3', 'Toothed belt that connects the folded-back radial motor to the screw.', { material: 'Reinforced polyurethane toothed belt under a sheet-metal cover.', evidence: 'Generic', partRef: 'timing-belt-drive' }),
        compM('radial-motor', 'J3 radial servo motor', 'actuator', 'axis3', 'Drives the radial screw through the belt; mounted under the housing to keep the arm short.', MAT.motor, { partRef: 'servo-motor' }),
        compM('radial-brake', 'J3 radial holding brake', 'brake', 'radial-motor', 'Holds the ram position when the motors are off.', MAT.brake, { partRef: 'holding-brake' }),
        compM('radial-encoder', 'J3 radial encoder', 'sensor', 'radial-motor', 'Measures the radial motor angle, and so the ram extension.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('radial-ram', 'Telescoping ram', 'structure', 'axis3', 'Hollow square ram that slides out of the housing and carries the wrist.', { material: 'Aluminium or steel square tube.', evidence: 'Generic' }),
        assembly('wrist', 'Wrist roll (J4)', 'manipulator', 'Wrist housing with the roll drive and tool flange.'),
        compM('wrist-housing', 'Wrist housing', 'structure', 'wrist', 'Carries the roll motor and gear at the end of the ram.', MAT.machinedLink),
        compM('wrist-motor', 'J4 wrist roll servo motor', 'actuator', 'wrist', 'Turns the tool about the vertical axis.', MAT.motor, { partRef: 'servo-motor' }),
        compM('wrist-brake', 'J4 wrist holding brake', 'brake', 'wrist-motor', 'Holds the tool orientation when the power is off.', MAT.brake, { partRef: 'holding-brake' }),
        compM('wrist-encoder', 'J4 wrist encoder', 'sensor', 'wrist-motor', 'Measures the wrist motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('wrist-reducer', 'J4 strain-wave gear', 'transmission', 'wrist', 'Compact low-backlash gear for the roll axis.', MAT.gear, { partRef: 'harmonic-drive' }),
        compM('tool-flange', 'Tool flange', 'structure', 'wrist', 'Standard bolt pattern where the end effector mounts.', { material: 'Machined steel flange.', evidence: 'Generic' }),
        assembly('tooling', 'Tooling', 'robot', 'End effector and tool sensors.'),
        comp('tool', 'End effector', 'end-effector', 'tooling', 'Gripper that picks and places the workpiece (selected in Customise).', { material: MAT.fingers.material, evidence: 'Inferred', partRef: 'parallel-gripper' }),
        compM('part-sensor', 'Part-present sensor', 'sensor', 'tooling', 'Inductive proximity sensor that confirms a part is in the gripper.', { material: 'Brass or stainless steel threaded body.', evidence: 'Generic' }, { partRef: 'proximity-sensor' }),
        assembly('cabling', 'Cabling', 'robot', 'Energy chain, arm cables and the robot cable set.'),
        compM('cable-chain', 'Column energy chain', 'cabling', 'cabling', 'Guides the moving cables to the lift carriage at a safe bend radius.', { material: 'Glass-fibre reinforced plastic chain links carrying flex-rated cables.', evidence: 'Generic' }, { maintenance: 'Inspect the links and the cable fill; replace broken links.' }),
        compM('arm-cable', 'Radial arm cables', 'cabling', 'cabling', 'Carry power, encoder signals and air from the carriage to the wrist and gripper.', MAT.cable, { partRef: 'dress-pack' }),
        compM('robot-cables', 'Robot cable set', 'cabling', 'cabling', 'Motor power and signal cables from the cabinet to the base.', MAT.cable),
        assembly('control', 'Controller and operator devices', 'robot', 'Cabinet, drives, safety and the teach pendant.'),
        compM('controller', 'Robot controller', 'controller', 'control', 'Runs the program and converts cylindrical coordinates (angle, height, radius) into axis commands.', MAT.electronics, { partRef: 'robot-controller' }),
        compM('servo-drives', 'Servo drive modules', 'controller', 'control', 'One drive per axis: turn position commands into motor currents.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        compM('safety-controller', 'Safety controller', 'safety', 'control', 'Monitors the emergency stops and the enabling switch; removes motor power safely.', MAT.electronics, { partRef: 'safety-plc' }),
        compM('cabinet-power', 'Power supply and contactors', 'power', 'control', 'Main switch, 24 V supply and motor contactors.', MAT.electronics, { partRef: 'power-supply-24v' }),
        comp('teach-pendant', 'Teach pendant', 'controller', 'control', 'Hand-held unit for jogging, teaching points and selecting modes.', { material: 'Plastic housing with touch screen.', partRef: 'teach-pendant' }),
        comp('pendant-estop', 'Pendant emergency stop', 'safety', 'teach-pendant', 'Stops the robot and removes motor power.', { material: 'Plastic push button with positive-opening contacts.', partRef: 'emergency-stop' }),
        comp('enabling-switch', 'Enabling switch', 'safety', 'teach-pendant', 'Three-position switch: manual motion only while held in the middle position.', { material: 'Plastic three-position switch.', partRef: 'enabling-switch' }),
        comp('estop-station', 'Cell emergency stop station', 'safety', 'control', 'Free-standing emergency stop at the cell entrance, wired into the safety circuit.', { material: 'Painted steel post with a plastic enclosure and mushroom button.', partRef: 'emergency-stop' }),
        comp('machine-tool', 'Machine tool and infeed table', 'structure', 'robot', 'Cell equipment the robot loads: a machine tool with a vice, and a table of raw blanks.', { material: 'Painted steel machine, aluminium table.', fixture: true }),
    ];

    const customGroups: CustomGroup[] = [
        { id: 'ram', label: 'Radial ram', kind: 'links', options: [{ id: 'standard', label: 'Standard ram', description: 'Ram as drawn: 400 mm radial stroke.' }, { id: 'long', label: 'Ram with 200 mm extension tube', description: 'Reaches 200 mm further into the machine at the cost of payload.', reachMm: 200, capacityKg: -2, note: 'The longer ram bends more under load: check the positioning accuracy at full extension (Practice simulation).' }] },
        { id: 'drive', label: 'Drives', kind: 'drive', options: [{ id: 'standard', label: 'Standard motors', description: 'Standard axis motors and reducers.', capacityKg: 10 }, { id: 'heavy', label: 'High-torque lift and radial motors', description: 'Larger lift and radial motors with stronger brakes.', capacityKg: 20 }] },
        { id: 'liftDrive', label: 'Lift drive', kind: 'module', options: [{ id: 'screw', label: 'Ball-screw lift', description: 'Stiff, accurate and self-supporting under the brake.' }, { id: 'belt', label: 'Toothed-belt lift', description: 'Faster and lighter lift; less stiff than a screw.', note: 'A belt lift relies fully on the motor brake to hold the arm: the brake test interval is shorter (Practice simulation).' }] },
        { id: 'sensors', label: 'Sensors', kind: 'sensors', multi: true, options: [{ id: 'part-sensor', label: 'Part-present sensor', description: 'Proximity sensor on the wrist confirms the part is gripped.', loadKg: 0.1 }] },
        { id: 'tool', label: 'End effector', kind: 'end-effector', options: [{ id: 'parallel-gripper', label: TOOL_NAME['parallel-gripper'], description: 'Grips machined parts by their sides.', loadKg: 1.5 }, { id: 'vacuum-gripper', label: TOOL_NAME['vacuum-gripper'], description: 'Picks flat blanks and sheet parts.', loadKg: 1 }, { id: 'magnetic-gripper', label: TOOL_NAME['magnetic-gripper'], description: 'Holds ferrous blanks.', loadKg: 2 }] },
        { id: 'payload', label: 'Workpiece', kind: 'module', options: [{ id: 'p2', label: 'Small blank, 2 kg', description: 'Practice simulation workpiece.', loadKg: 2 }, { id: 'p5', label: 'Shaft, 5 kg', description: 'Practice simulation workpiece.', loadKg: 5 }, { id: 'p12', label: 'Flange casting, 12 kg', description: 'Practice simulation workpiece.', loadKg: 12 }] },
    ];
    const defaultConfig: RobotConfig = { ram: 'standard', drive: 'standard', liftDrive: 'screw', sensors: [], tool: 'parallel-gripper', payload: 'p2' };

    return {
        id: 'cylindrical-robot',
        familyId: 'fam-specialised-industrial',
        robotType: 'Cylindrical robot',
        detail: 'detailed',
        name: 'Cylindrical Robot',
        genericLabel: 'Generic four-axis cylindrical robot (rotation, lift, radial extension, wrist roll)',
        description: 'A rotating column with a lift carriage and a horizontal telescoping arm: its axes form a cylindrical coordinate system (angle, height, radius). Simple and compact, used for legacy handling and machine loading.',
        applications: ['Machine loading and unloading', 'Legacy part handling', 'Transfer between a table and a machine'],
        characteristics: ['4 axes: base rotation, vertical lift, radial extension, wrist roll', 'Ball-screw lift and radial axes', 'Cylindrical workspace around the column', 'Practice simulation payload 10 kg'],
        provenance: 'Platform-created model',
        provenanceNote: PROVENANCE_NOTE,
        industryIds: ['metal-fabrication', 'general-manufacturing', 'automotive-manufacturing'],
        applicationIds: ['app-machine-tending', 'app-material-handling'],
        classificationId: 'cylindrical-robots',
        components: comps,
        componentsFor: (cfg) => {
            const t = sel(cfg, 'tool', 'parallel-gripper') as Exclude<ToolKind, 'none'>;
            const belt = sel(cfg, 'liftDrive', 'screw') === 'belt';
            const sensor = multi(cfg, 'sensors').includes('part-sensor');
            return comps
                .filter((c) => (c.id === 'lift-screw' ? !belt : c.id === 'lift-belt' ? belt : c.id === 'part-sensor' ? sensor : true))
                .map((c) => (c.id === 'tool' ? { ...c, name: TOOL_NAME[t], partRef: TOOL_PART_REF[t] } : c));
        },
        joints: [
            { id: 'j1', name: 'J1 base rotation', type: 'revolute', channel: 'q1', min: -150, max: 150, home: 0, componentIds: ['j1-motor', 'j1-reducer', 'turntable'], description: 'Turns the column and arm about the vertical axis: the angle coordinate.' },
            { id: 'j2', name: 'J2 vertical lift', type: 'prismatic', channel: 'z2', min: -300, max: 300, home: 0, componentIds: ['lift-motor', 'lift-screw', 'lift-belt', 'lift-carriage'], description: 'Moves the carriage and arm up and down the column: the height coordinate.' },
            { id: 'j3', name: 'J3 radial extension', type: 'prismatic', channel: 'r3', min: 0, max: 400, home: 0, componentIds: ['radial-motor', 'radial-screw', 'radial-ram'], description: 'Pushes the ram out of the housing: the radius coordinate.' },
            { id: 'j4', name: 'J4 wrist roll', type: 'revolute', channel: 'q4', min: -180, max: 180, home: 0, componentIds: ['wrist-motor', 'wrist-reducer', 'tool-flange'], description: 'Turns the gripper to line it up with the part.' },
        ],
        sequences: [
            {
                id: 'machine-load',
                name: 'Machine loading cycle',
                description: 'Picks a blank from the infeed table, swings to the machine, extends into it and places the part in the vice.',
                poses: [
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0 }, tool: 0 },
                    { label: 'Over the infeed table', joints: { j1: 90, j2: 100, j3: 0, j4: 0 }, tool: 0 },
                    { label: 'Lower to the blank', joints: { j1: 90, j2: -60, j3: 0, j4: 0 }, tool: 0 },
                    { label: 'Grip', joints: { j1: 90, j2: -60, j3: 0, j4: 0 }, tool: 1 },
                    { label: 'Lift', joints: { j1: 90, j2: 150, j3: 0, j4: 0 }, tool: 1 },
                    { label: 'Swing to the machine', joints: { j1: 0, j2: 150, j3: 0, j4: 90 }, tool: 1 },
                    { label: 'Extend into the machine', joints: { j1: 0, j2: 150, j3: 380, j4: 90 }, tool: 1 },
                    { label: 'Lower into the vice', joints: { j1: 0, j2: 100, j3: 380, j4: 90 }, tool: 0 },
                    { label: 'Retract', joints: { j1: 0, j2: 150, j3: 0, j4: 0 }, tool: 0 },
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0 }, tool: 0 },
                ],
            },
            {
                id: 'axis-tour',
                name: 'Cylindrical coordinates tour',
                description: 'Moves one axis at a time to show angle, height and radius.',
                poses: [
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0 } },
                    { label: 'Angle: turn J1', joints: { j1: 120, j2: 0, j3: 0, j4: 0 } },
                    { label: 'Angle: turn back', joints: { j1: -120, j2: 0, j3: 0, j4: 0 } },
                    { label: 'Height: lift up', joints: { j1: 0, j2: 280, j3: 0, j4: 0 } },
                    { label: 'Height: lower', joints: { j1: 0, j2: -280, j3: 0, j4: 0 } },
                    { label: 'Radius: extend', joints: { j1: 0, j2: 0, j3: 400, j4: 0 } },
                    { label: 'Wrist roll', joints: { j1: 0, j2: 0, j3: 400, j4: 180 } },
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0 } },
                ],
            },
        ],
        toolAction: { on: 'Close gripper / activate tool', off: 'Open gripper / release tool' },
        sim: { payloadKg: 10, reachMm: 1050, repeatabilityMm: 0.05, speedNote: 'Practice simulation: a table-to-machine transfer takes a few seconds.', massKg: 320, moveSeconds: 1.6 },
        learn: {
            definition: verified('A cylindrical robot is a manipulator whose axes form a cylindrical coordinate system.', SRC.structure),
            purpose: verified('Simple, compact handling: legacy handling and machine loading.', SRC.structure),
            workingPrinciple: inferred('Each position is an angle (base rotation), a height (lift along the column) and a radius (ram extension). The controller converts a target point into these three values directly, so the kinematics are simple; a wrist roll lines the gripper up with the part.', SRC.structure, SRC.control),
            architecture: inferred('Fixed base with a rotary J1 drive, a vertical column with a ball-screw lift carriage, a horizontal housing with a telescoping ram, and a wrist roll at the ram end.', SRC.structure),
            dof: verified('Typically 3 to 5 axes; this model has 4 (rotation, lift, radial extension, wrist roll).', SRC.structure),
            materials: inferred('Welded or cast steel base and column, aluminium ram and housings, hardened steel screws and rails.', SRC.materials),
            actuation: inferred('AC servo motors on every axis: a cycloidal reducer on the base, ball screws for the lift and radial axes (a toothed belt is an option for the lift), and a strain-wave gear on the wrist.', SRC.actuation),
            sensors: inferred('Absolute encoders on every motor; optional part-present sensor at the gripper.', SRC.sensing),
            controller: inferred('Robot controller with servo drives in a cabinet, programmed with a teach pendant, often signalling a machine-tool controller.', SRC.control),
            advantages: ['Simple kinematics: angle, height and radius', 'Compact footprint for its reach', 'Stiff vertical lift for loading parts into machines', 'Easy to understand and maintain'],
            limitations: ['Cannot reach over or around obstacles', 'Cannot reach close to its own column', 'Tool orientation limited to a wrist roll', 'Largely replaced by articulated arms in new cells'],
            maintenance: ['Grease the lift and radial ball screws and guide blocks', 'Run the lift brake test', 'Inspect the column energy chain and arm cables', 'Change the base reducer lubricant at the service interval', 'Replace the encoder backup batteries'],
            commonFaults: ['Lift axis drops when the brake wears', 'Ball-screw wear causing noise and position error', 'Cable breaks in the energy chain', 'Encoder position loss'],
            industrialUsage: verified('Legacy handling and machine loading.', SRC.structure),
        },
        assembly: steps(comps, [
            { component: 'base', on: null, point: 'Floor anchors in front of the machine', orient: ['Connector plate facing the cabinet', 'Connector plate facing the machine'], connect: [['mechanical', 'Anchor the floor plate and level the base']], explain: 'The base must be level and rigidly anchored: any tilt of the column moves the gripper position at full height and reach.', hint: 'It stands on the floor.' },
            { component: 'j1-motor', with: ['j1-brake', 'j1-encoder'], on: 'base', point: 'Inside the base housing, shaft up', orient: ['Shaft up into the reducer', 'Shaft down'], connect: [['mechanical', 'Fit the motor to the base mounting ring'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'The J1 motor sits in the base, below the reducer, so the turntable can carry the whole column.', hint: 'Under the base reducer.' },
            { component: 'j1-reducer', on: 'base', point: 'Top flange of the base housing', orient: ['Output flange up', 'Output flange down'], connect: [['mechanical', 'Fit the reducer on the motor shaft and bolt the housing to the base flange']], explain: 'The cycloidal reducer carries the tilting load of the column and arm with low backlash.', hint: 'Top of the base.' },
            { component: 'turntable', on: 'j1-reducer', point: 'Reducer output flange', orient: ['Rib side up', 'Upside down'], connect: [['mechanical', 'Bolt the turntable to the reducer output in a cross pattern']], explain: 'The turntable turns with J1 and carries the column.', hint: 'On the reducer output.' },
            { component: 'column', on: 'turntable', point: 'Turntable centre', orient: ['Guide face pointing along the arm direction', 'Guide face pointing backwards'], connect: [['mechanical', 'Bolt the column foot flange and check it is plumb']], explain: 'The column must be plumb: it sets the vertical lift direction.', hint: 'On the turntable.' },
            { component: 'lift-guides', on: 'column', point: 'Front face of the column', orient: ['Rails parallel, reference edges aligned', 'Rails skewed'], connect: [['mechanical', 'Bolt the rails against the reference edge and fit the carriage blocks']], explain: 'Parallel rails let the carriage run without binding.', hint: 'Front face of the column.' },
            { component: 'lift-screw', on: 'column', point: 'Between the column rails', orient: ['Fixed bearing at the top, floating at the bottom', 'Both ends fixed'], connect: [['mechanical', 'Fit the screw bearing blocks and align the screw with the rails']], explain: 'One end is fixed, the other floats, so the screw can expand with heat without bending.', hint: 'Between the rails.' },
            { component: 'lift-belt', on: 'column', point: 'Between the column rails', orient: ['Teeth inwards on the pulleys', 'Belt twisted'], connect: [['mechanical', 'Fit the pulleys and belt and tension it to the specified frequency']], explain: 'A belt lift is faster but less stiff; the brake must hold the full arm weight.', hint: 'Between the rails.' },
            { component: 'lift-carriage', on: 'lift-guides', point: 'Guide carriage blocks and ball nut', orient: ['Arm mounting face forward', 'Arm mounting face backward'], connect: [['mechanical', 'Bolt the carriage to the guide blocks and to the ball nut (or belt clamp)']], explain: 'The carriage is bolted to the guide blocks first, then to the nut, so the screw is not bent.', hint: 'On the guide blocks.' },
            { component: 'lift-motor', with: ['lift-brake', 'lift-encoder'], on: 'column', point: 'Column top plate', orient: ['Shaft down into the coupling', 'Shaft up'], connect: [['mechanical', 'Fit the motor and tighten the coupling'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'The lift motor has the most important brake: without power the carriage and arm would fall.', hint: 'Top of the column.' },
            { component: 'radial-housing', on: 'lift-carriage', point: 'Front face of the lift carriage', orient: ['Horizontal, nose away from the column', 'Nose towards the column'], connect: [['mechanical', 'Bolt the housing to the carriage and check it is square to the column']], explain: 'The housing must be square to the column so radial moves stay horizontal.', hint: 'On the carriage.' },
            { component: 'radial-guides', on: 'radial-housing', point: 'Inside floor of the housing', orient: ['Rail along the housing axis', 'Rail across'], connect: [['mechanical', 'Bolt the rail inside the housing and fit the carriage blocks']], explain: 'The guide carries the ram weight; the screw only pushes.', hint: 'Inside the housing.' },
            { component: 'radial-screw', on: 'radial-housing', point: 'Housing axis, rear bearing', orient: ['Bearing end at the carriage', 'Bearing end at the nose'], connect: [['mechanical', 'Fit the screw in the rear bearing']], explain: 'The screw runs inside the hollow ram.', hint: 'Along the housing axis.' },
            { component: 'radial-ram', on: 'radial-guides', point: 'Guide carriage blocks, over the screw', orient: ['Flange end out of the nose', 'Flange end inside'], connect: [['mechanical', 'Slide the ram over the screw, bolt it to the guide blocks and the ball nut']], explain: 'The ram slides on the guide and is pushed by the nut at its rear end.', hint: 'Into the housing.' },
            { component: 'radial-motor', with: ['radial-brake', 'radial-encoder'], on: 'radial-housing', point: 'Under the rear of the housing', orient: ['Folded back, parallel to the screw', 'In line behind the screw'], connect: [['mechanical', 'Fit the motor and its pulley'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'Folding the motor under the housing keeps the arm short behind the column.', hint: 'Under the housing.' },
            { component: 'radial-belt', on: 'radial-motor', point: 'Motor pulley to screw pulley', orient: ['Teeth inwards on the pulleys', 'Twisted'], connect: [['mechanical', 'Fit and tension the belt, then fit the cover']], explain: 'Correct tension stops tooth jumping and position loss.', hint: 'Between the motor and the screw.' },
            { component: 'wrist-housing', on: 'radial-ram', point: 'Ram front flange', orient: ['Roll axis vertical, flange down', 'Flange up'], connect: [['mechanical', 'Bolt the wrist housing to the ram flange']], explain: 'The wrist housing carries the roll drive at the end of the ram.', hint: 'End of the ram.' },
            { component: 'wrist-reducer', on: 'wrist-housing', point: 'Bottom bore of the wrist housing', orient: ['Output down', 'Output up'], connect: [['mechanical', 'Fit the strain-wave gear with the specified grease']], explain: 'The strain-wave gear gives a compact, low-backlash roll axis.', hint: 'Under the wrist housing.' },
            { component: 'wrist-motor', with: ['wrist-brake', 'wrist-encoder'], on: 'wrist-housing', point: 'Top of the wrist housing', orient: ['Shaft down into the gear', 'Shaft up'], connect: [['mechanical', 'Fit the motor'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'The roll motor drives the gear from above.', hint: 'On top of the wrist.' },
            { component: 'tool-flange', on: 'wrist-reducer', point: 'Gear output', orient: ['Locating pin aligned with the zero mark', 'Rotated'], connect: [['mechanical', 'Bolt the flange to the gear output']], explain: 'The pin sets the tool orientation at the zero position.', hint: 'Under the gear.' },
            { component: 'tool', on: 'tool-flange', point: 'Tool flange', orient: ['Pointing down', 'Pointing up'], connect: [['mechanical', 'Fit the gripper with its dowel pin'], ['pneumatic', 'Connect the air lines']], explain: 'The gripper reaches down to the parts and into the machine vice.', hint: 'On the flange.' },
            { component: 'part-sensor', on: 'tool-flange', point: 'Bracket beside the gripper', orient: ['Sensing face towards the part', 'Facing away'], connect: [['mechanical', 'Fit the bracket and set the sensing gap'], ['electrical', 'Connect the sensor to an input']], explain: 'The sensor confirms the part is in the gripper before the robot moves on.', hint: 'Beside the gripper.' },
            { component: 'cable-chain', on: 'column', point: 'Column side to the carriage', orient: ['Loop at the bottom, bending in the travel direction', 'Bending sideways'], connect: [['electrical', 'Lay the motor and encoder cables in the chain'], ['pneumatic', 'Lay the air hose']], explain: 'The energy chain keeps moving cables at a safe bend radius over the whole lift stroke.', hint: 'Beside the column.' },
            { component: 'arm-cable', on: 'radial-housing', point: 'Along the housing to the wrist', orient: ['Clamped with a slack loop at the ram end', 'Pulled tight'], connect: [['electrical', 'Connect the wrist motor cables'], ['pneumatic', 'Connect the gripper air lines']], explain: 'The loop at the ram end gives slack for the full radial stroke.', hint: 'Along the arm.' },
            { component: 'controller', on: null, point: 'Cabinet position outside the working area', orient: ['Door facing the operator aisle', 'Door to the wall'], connect: [['electrical', 'Connect mains and protective earth']], explain: 'The cabinet stands outside the robot reach.', hint: 'Beside the cell.' },
            { component: 'cabinet-power', on: 'controller', point: 'Cabinet mounting plate', orient: ['Main switch on the door', 'Inside only'], connect: [['electrical', 'Wire the main switch, 24 V supply and contactors']], explain: 'Power and contactors are wired first so everything else can be tested safely.', hint: 'In the cabinet.' },
            { component: 'servo-drives', on: 'controller', point: 'Drive rail in the cabinet', orient: ['J1 to J4 from left to right', 'Any order'], connect: [['electrical', 'Connect each drive to its motor cable'], ['data', 'Connect the drive bus']], explain: 'One servo drive per axis.', hint: 'In the cabinet.' },
            { component: 'safety-controller', on: 'controller', point: 'Cabinet safety rail', orient: ['Upright on the rail', 'Sideways'], connect: [['electrical', 'Wire the emergency stops and enabling switch on two channels'], ['electrical', 'Wire the safe torque off to the drives']], explain: 'The safety controller removes motor power when a stop is pressed.', hint: 'In the cabinet.' },
            { component: 'robot-cables', on: 'controller', point: 'Cabinet to the base connector plate', orient: ['Along the floor in a cable duct', 'Loose across the walkway'], connect: [['electrical', 'Connect the power and signal cables at both ends']], explain: 'Links the cabinet to the robot base.', hint: 'Cabinet to base.' },
            { component: 'teach-pendant', with: ['pendant-estop', 'enabling-switch'], on: 'controller', point: 'Pendant connector and holder on the cabinet', orient: ['Hung on its holder', 'Left on the floor'], connect: [['data', 'Plug in the pendant cable'], ['electrical', 'Confirm the pendant emergency stop is in the safety circuit']], explain: 'The pendant is used to jog and teach; its emergency stop and enabling switch are part of the safety circuit.', hint: 'It plugs into the cabinet.' },
            { component: 'estop-station', on: 'safety-controller', point: 'Floor at the cell entrance, wired to the safety controller', orient: ['Button at hand height, facing the aisle', 'Behind the machine'], connect: [['electrical', 'Wire the button on two channels to the safety controller'], ['mechanical', 'Anchor the post']], explain: 'A cell emergency stop must be reachable from the operator position.', hint: 'At the cell entrance.' },
        ]),
        repairs: [
            brakeFault({ id: 'r-lift-brake', joint: 'J2 vertical lift', faulty: 'lift-brake', testJointId: 'j2' }),
            linearAxisWear({ id: 'r-lift-screw', joint: 'J2 vertical lift', faulty: 'lift-screw', drive: 'ball screw', removeOrder: ['lift-motor'], testJointId: 'j2' }),
            encoderFault({ id: 'r-radial-encoder', joint: 'J3 radial extension', faulty: 'radial-encoder', motor: 'radial-motor', testJointId: 'j3' }),
            reducerWear({ id: 'r-j1-reducer', joint: 'J1 base rotation', faulty: 'j1-reducer', removeOrder: ['j1-motor'], testJointId: 'j1' }),
            cableFault({ id: 'r-chain', joint: 'J2 lift and J3 radial', faulty: 'cable-chain', cable: 'column energy chain cables', testJointId: 'j2' }),
        ],
        customGroups,
        defaultConfig,
        build: buildCylindrical,
        frontAzimuthDeg: 35,
    };
}

/* ================= Spherical (polar) robot ================= */

export function buildPolar(cfg: RobotConfig): SceneModel {
    const tool = sel(cfg, 'tool', 'parallel-gripper') as ToolKind;
    const long = sel(cfg, 'boom', 'standard') === 'long';
    const dual = sel(cfg, 'shoulderBrake', 'motor') === 'dual';
    const ext0 = long ? 0.2 : 0;
    const b = new RobotBuilder('Spherical (polar) robot');

    /* ---- Base ---- */
    block(b, 'root', 'base', 'Polar robot floor plate', 0.7, 0.04, 0.7, 'paint-dark', { at: [0, 0.02, 0], radius: 0.05 });
    for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        b.part('root', 'base', 'Polar base anchor bolt', cyl(0.016, 0.03, 12), 'steel-dark', { at: [0.3 * Math.cos(a), 0.05, 0.3 * Math.sin(a)] });
    }
    b.part('root', 'base', 'Polar robot pedestal casting', lathe([[0.17, 0.04], [0.26, 0.04], [0.26, 0.1], [0.2, 0.16], [0.2, 0.42], [0.23, 0.445], [0.17, 0.445], [0.17, 0.04]], 56), 'paint-yellow', { labelled: true });
    b.part('root', 'base', 'Pedestal inspection cover', box(0.14, 0.16, 0.012), 'paint-dark', { at: [0, 0.29, 0.205], ex: [0, 0, 0.2] });
    b.part('root', 'base', 'Pedestal connector plate', box(0.012, 0.12, 0.16), 'paint-dark', { at: [-0.205, 0.26, 0] });
    connector(b, 'root', 'base', 'Pedestal power connector', { at: [-0.211, 0.26, 0.04], rot: ALONG['-x'], size: 0.024 });
    connector(b, 'root', 'base', 'Pedestal signal connector', { at: [-0.211, 0.26, -0.04], rot: ALONG['-x'], size: 0.018 });
    servoMotor(b, 'root', { motor: 'j1-motor', brake: 'j1-brake', encoder: 'j1-encoder' }, { at: [0, 0.44, 0], rot: ALONG['-y'], size: 0.12, length: 0.26, ex: [0, -0.3, 0.4], labelPrefix: 'Polar base' });
    reducer(b, 'root', 'j1-reducer', 'Polar base cycloidal reducer', { at: [0, 0.47, 0], r: 0.17, h: 0.05, bolts: 12, ex: [0, 0.15, 0] });

    /* ---- J1: turret and yoke ---- */
    const j1 = b.group('j1', 'root', { at: [0, 0.5, 0], ex: [0, 0.35, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q1' }], label: 'Base rotation' });
    b.part(j1, 'turret', 'Turret plate', cyl(0.22, 0.05, 48), 'paint-yellow', { at: [0, 0.025, 0], labelled: true });
    for (const z of [-0.17, 0.17]) b.part(j1, 'turret', 'Shoulder yoke cheek', ext(roundedRect(0.3, 0.04, 0.012), 0.5, [], 0.004), 'paint-yellow', { at: [0, 0.3, z] });
    b.part(j1, 'turret', 'Yoke rear web', box(0.06, 0.15, 0.3), 'paint-yellow', { at: [-0.13, 0.125, 0] });
    b.part(j1, 'turret', 'Shoulder bearing cap', cyl(0.08, 0.03, 32), 'steel-dark', { at: [0, 0.45, -0.205], rot: [90, 0, 0] });
    reducer(b, j1, 'shoulder-reducer', 'Shoulder cycloidal reducer', { at: [0, 0.45, 0.215], rot: ALONG['+z'], r: 0.1, h: 0.05, bolts: 10, ex: [0, 0, 0.15] });
    servoMotor(b, j1, { motor: 'shoulder-motor', brake: 'shoulder-brake', encoder: 'shoulder-encoder' }, { at: [0, 0.45, 0.25], rot: ALONG['+z'], size: 0.1, length: 0.22, ex: [0, 0, 0.35], labelPrefix: 'Shoulder elevation' });
    if (dual) {
        b.part(j1, 'shoulder-disc-brake', 'Shoulder external brake disc', cyl(0.12, 0.012, 40), 'steel', { at: [0, 0.45, -0.235], rot: [90, 0, 0] });
        b.part(j1, 'shoulder-disc-brake', 'Shoulder brake caliper', box(0.06, 0.08, 0.05), 'paint-red', { at: [-0.1, 0.53, -0.235] });
    }
    cableRun(b, j1, 'boom-cable', 'Turret to boom cable loop', [[-0.16, 0.2, 0], [-0.26, 0.42, 0], [-0.2, 0.6, 0]], 0.016, 'cable-grey');

    /* ---- J2: shoulder elevation, boom housing ---- */
    const j2 = b.group('j2', j1, { at: [0, 0.45, 0], ex: [0, 0.3, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'q2' }], label: 'Shoulder elevation' });
    const H0 = -0.35;
    const H1 = 0.65;
    const HL = H1 - H0;
    b.part(j2, 'boom-housing', 'Boom housing', ext(roundedRect(0.18, 0.22, 0.02), HL, [roundedRect(0.13, 0.17, 0.012)], 0.004), 'paint-yellow', { at: [(H0 + H1) / 2, 0, 0], rot: ALONG['+x'], labelled: true });
    for (const z of [-0.13, 0.13]) b.part(j2, 'boom-housing', 'Shoulder trunnion pin', cyl(0.05, 0.08, 28), 'steel-dark', { at: [0, 0, z], rot: [90, 0, 0] });
    b.part(j2, 'boom-housing', 'Boom housing rear plate', box(0.01, 0.18, 0.22), 'paint-dark', { at: [H0, 0, 0] });
    b.part(j2, 'boom-housing', 'Boom housing nose bush', ext(roundedRect(0.2, 0.24, 0.02), 0.03, [roundedRect(0.105, 0.125, 0.01)], 0.003), 'paint-dark', { at: [H1 + 0.015, 0, 0], rot: ALONG['+x'] });
    b.part(j2, 'boom-screw', 'Boom ball screw', cyl(0.014, HL - 0.06, 18), 'chrome', { at: [(H0 + H1) / 2, 0, 0], rot: ALONG['+x'] });
    b.part(j2, 'boom-screw', 'Boom screw fixed bearing', box(0.04, 0.06, 0.06), 'steel-dark', { at: [H0 + 0.03, 0, 0] });
    b.part(j2, 'boom-guides', 'Boom guide rail (lower)', box(HL - 0.08, 0.012, 0.022), 'rail-steel', { at: [(H0 + H1) / 2, -0.059, 0] });
    b.part(j2, 'boom-guides', 'Boom guide rail (upper)', box(HL - 0.08, 0.012, 0.022), 'rail-steel', { at: [(H0 + H1) / 2, 0.059, 0] });
    servoMotor(b, j2, { motor: 'boom-motor', brake: 'boom-brake', encoder: 'boom-encoder' }, { at: [H0 - 0.005, 0, 0], rot: ALONG['-x'], size: 0.09, length: 0.2, ex: [-0.25, 0, 0], labelPrefix: 'Boom extension' });
    const chain: P2[] = [[0.0, 0.105], [0.5, 0.105], ...arc(0.5, 0.145, 0.04, -90, 90).slice(1), [0.25, 0.185]];
    energyChain(b, j2, 'cable-chain', 'Boom energy chain', chain, -0.06, { w: 0.06 });
    b.part(j2, 'cable-chain', 'Boom chain support tray', box(0.62, 0.006, 0.08), 'alu', { at: [0.25, 0.092, -0.06] });
    cableRun(b, j2, 'boom-cable', 'Boom dress cable', [[-0.3, 0.1, 0.07], [0.0, 0.11, 0.07], [0.4, 0.11, 0.07], [0.62, 0.1, 0.07]], 0.012, 'cable-grey', true);

    /* ---- J3: telescoping boom ---- */
    const xF = H1 + 0.1;
    const LR = 0.75;
    const r0 = xF - LR;
    const boom = b.group('boom', j2, { ex: [0.3, 0, 0], motions: [{ kind: 'translate', axis: 'x', channel: 'r3' }], label: 'Telescoping boom' });
    b.part(boom, 'boom-ram', 'Telescoping boom tube', ext(roundedRect(0.1, 0.12, 0.012), LR, [roundedRect(0.08, 0.1, 0.008)], 0.003), 'alu', { at: [r0 + LR / 2, 0, 0], rot: ALONG['+x'], labelled: true, behaviour: 'translating' });
    b.part(boom, 'boom-screw', 'Boom ball nut', cyl(0.034, 0.06, 22), 'steel-dark', { at: [r0 + 0.04, 0, 0], rot: ALONG['+x'] });
    for (const x of [0.06, 0.24]) for (const y of [-0.05, 0.05]) b.part(boom, 'boom-guides', 'Boom guide carriage block', box(0.06, 0.012, 0.03), 'steel-dark', { at: [r0 + x, y, 0] });
    let xw = xF;
    if (ext0 > 0) {
        b.part(boom, 'boom-ram', 'Boom nose extension', ext(roundedRect(0.1, 0.12, 0.012), ext0, [roundedRect(0.08, 0.1, 0.008)], 0.003), 'alu-anodised', { at: [xF + ext0 / 2, 0, 0], rot: ALONG['+x'] });
        xw = xF + ext0;
    }
    b.part(boom, 'boom-ram', 'Boom front flange', box(0.02, 0.13, 0.15), 'alu-dark', { at: [xw + 0.01, 0, 0] });

    /* ---- Wrist: bend (J4) and roll (J5) ---- */
    for (const z of [-0.06, 0.06]) b.part(boom, 'wrist-yoke', 'Wrist bend yoke plate', box(0.12, 0.1, 0.015), 'paint-yellow', { at: [xw + 0.08, 0, z] });
    reducer(b, boom, 'bend-reducer', 'Wrist bend strain-wave gear', { at: [xw + 0.1, 0, 0.0825], rot: ALONG['+z'], r: 0.045, h: 0.03, bolts: 8, ex: [0, 0, 0.08] });
    servoMotor(b, boom, { motor: 'bend-motor', brake: 'bend-brake', encoder: 'bend-encoder' }, { at: [xw + 0.1, 0, 0.1], rot: ALONG['+z'], size: 0.06, length: 0.13, ex: [0, 0, 0.18], labelPrefix: 'Wrist bend' });
    const j4 = b.group('j4', boom, { at: [xw + 0.1, 0, 0], ex: [0.15, 0, 0], motions: [{ kind: 'rotate', axis: 'z', channel: 'q4' }], label: 'Wrist bend' });
    b.part(j4, 'roll-housing', 'Wrist roll housing', cyl(0.045, 0.09, 32), 'paint-yellow', { at: [0.03, 0, 0], rot: ALONG['+x'] });
    servoMotor(b, j4, { motor: 'roll-motor', brake: 'roll-brake', encoder: 'roll-encoder' }, { at: [0.03, 0.045, 0], size: 0.045, length: 0.1, ex: [0, 0.15, 0], labelPrefix: 'Wrist roll' });
    reducer(b, j4, 'roll-reducer', 'Wrist roll strain-wave gear', { at: [0.09, 0, 0], rot: ALONG['+x'], r: 0.04, h: 0.03, bolts: 8, ex: [0.06, 0, 0] });
    const j5 = b.group('j5', j4, { at: [0.11, 0, 0], ex: [0.1, 0, 0], motions: [{ kind: 'rotate', axis: 'x', channel: 'q5' }], label: 'Wrist roll' });
    b.part(j5, 'tool-flange', 'Polar wrist tool flange', cyl(0.04, 0.015, 32), 'steel', { at: [0.0075, 0, 0], rot: ALONG['+x'] });
    const tf = b.group('tool-frame', j5, { at: [0.015, 0, 0], rot: ALONG['+x'], label: 'Tool frame' });
    endEffector(b, tf, 'tool', tool, 1.2);

    /* ---- Controls ---- */
    const cab = cabinet(b, 'root', { cabinet: 'controller', drives: 'servo-drives', cpu: 'controller', safety: 'safety-controller', power: 'cabinet-power' }, { at: [-1.5, 0, 0], rot: [0, 90, 0], w: 0.7, h: 1.4, d: 0.5, ex: [-0.4, 0, 0], paint: 'paint-grey' });
    pendant(b, cab, { pendant: 'teach-pendant', estop: 'pendant-estop', enabling: 'enabling-switch' }, { at: [0.385, 0.85, 0], rot: [0, 90, 0] });
    b.part(cab, 'teach-pendant', 'Pendant holder hook', box(0.03, 0.03, 0.08), 'plastic-black', { at: [0.37, 0.72, 0] });
    cableRun(b, cab, 'teach-pendant', 'Pendant cable', [[0.38, 0.72, 0.08], [0.42, 0.5, 0.12], [0.36, 0.28, 0.16]], 0.006, 'cable-black');
    cableRun(b, 'root', 'robot-cables', 'Polar robot motor and signal cables', [[-1.25, 0.08, 0.1], [-0.9, 0.035, 0.1], [-0.5, 0.035, 0.05], [-0.22, 0.24, 0.0]], 0.017, 'cable-grey');
    estopStation(b, 'estop-station', 'Die-casting cell emergency stop', [-1.1, 0, 1.7]);
    cableRun(b, 'root', 'estop-station', 'Emergency stop station cable', [[-1.1, 0.03, 1.6], [-1.3, 0.03, 1.0], [-1.45, 0.06, 0.33]], 0.008, 'cable-black');

    /* ---- Fixtures: die-casting machine (+X) and take-out conveyor (-Z) ---- */
    const mx = 1.75 + ext0;
    b.part('root', 'die-casting-cell', 'Die-casting machine bed', box(0.9, 0.6, 2.2), 'paint-blue', { at: [mx, 0.3, 0] });
    for (const z of [-0.35, 0.35]) b.part('root', 'die-casting-cell', z < 0 ? 'Fixed platen' : 'Moving platen', box(0.9, 1.0, 0.12), 'cast-grey', { at: [mx, 1.1, z] });
    for (const z of [-0.24, 0.24]) b.part('root', 'die-casting-cell', 'Die half', box(0.4, 0.4, 0.1), 'steel-dark', { at: [mx, 1.1, z] });
    for (const x of [-0.35, 0.35]) for (const y of [0.7, 1.5]) b.part('root', 'die-casting-cell', 'Tie bar', cyl(0.04, 1.7, 24), 'chrome', { at: [mx + x, y, 0], rot: [90, 0, 0] });
    b.part('root', 'die-casting-cell', 'Clamping unit', box(0.9, 0.8, 0.35), 'paint-blue', { at: [mx, 1.1, 0.7] });
    b.part('root', 'die-casting-cell', 'Shot cylinder', cyl(0.12, 0.6, 32), 'steel', { at: [mx, 1.0, -0.71], rot: [90, 0, 0] });
    b.part('root', 'die-casting-cell', 'Casting on the moving die', box(0.2, 0.15, 0.04), 'alu-dark', { at: [mx - 0.1, 1.0, 0.17] });
    b.part('root', 'die-casting-cell', 'Take-out conveyor belt', box(1.4, 0.02, 0.4), 'belt-black', { at: [0.3, 0.76, -1.25 - ext0] });
    for (const z of [-1.05, -1.45]) b.part('root', 'die-casting-cell', 'Conveyor side frame', box(1.5, 0.08, 0.03), 'alu-anodised', { at: [0.3, 0.73, z - ext0] });
    for (const x of [-0.4, 1.0]) b.part('root', 'die-casting-cell', 'Conveyor end roller', cyl(0.035, 0.4, 20), 'steel', { at: [x, 0.735, -1.25 - ext0], rot: [90, 0, 0] });
    for (const x of [-0.35, 0.95]) for (const z of [-1.05, -1.45]) b.part('root', 'die-casting-cell', 'Conveyor leg', box(0.04, 0.69, 0.04), 'alu', { at: [x, 0.345, z - ext0] });
    b.part('root', 'die-casting-cell', 'Cooled casting on conveyor', box(0.2, 0.06, 0.15), 'alu-dark', { at: [0.6, 0.8, -1.25 - ext0] });

    return b.model({
        viewDistance: 5.0,
        target: [0.4, 0.9, -0.1],
        provenance: platformProvenance('spherical (polar) robot (base rotation, shoulder elevation, telescoping boom, two-axis wrist)'),
        omissions: ['The boom energy chain is drawn at the home position and does not follow the boom.', 'Ball nut, guide blocks and screw supports are simplified blocks.', 'The wrist roll motor drives the roll gear through a bevel stage that is not drawn.', 'The die-casting machine and conveyor are cell equipment, drawn simply.'],
    });
}

export function makePolar(): RobotModelSource {
    const comps: ComponentDef[] = [
        assembly('robot', 'Spherical (polar) robot system', null, 'Manipulator, tooling, controller cabinet and operator devices.'),
        assembly('manipulator', 'Manipulator', 'robot', 'Pedestal, turret, boom and wrist.'),
        assembly('axis1', 'Pedestal and J1 rotation', 'manipulator', 'Fixed pedestal with the base rotation drive.'),
        compM('base', 'Pedestal', 'structure', 'axis1', 'Cast pedestal bolted to the floor; houses the J1 motor.', MAT.castLink, { specs: [practice('Footprint', '700 x 700 mm')] }),
        compM('j1-motor', 'J1 servo motor', 'actuator', 'axis1', 'Turns the turret about the vertical axis through the base reducer.', MAT.motor, { partRef: 'servo-motor', specs: [practice('Rated power', '2 kW')] }),
        compM('j1-brake', 'J1 holding brake', 'brake', 'j1-motor', 'Holds the turret still when the motors are off.', MAT.brake, { partRef: 'holding-brake' }),
        compM('j1-encoder', 'J1 encoder', 'sensor', 'j1-motor', 'Measures the J1 motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('j1-reducer', 'J1 cycloidal reducer', 'transmission', 'axis1', 'Reduces the motor speed and carries the tilting load of the boom.', MAT.gear, { partRef: 'cycloidal-rv-reducer', specs: [practice('Ratio', '141:1')] }),
        compM('turret', 'Turret and shoulder yoke', 'structure', 'axis1', 'Rotates on J1 and holds the shoulder axis between two cheeks.', MAT.castLink),
        assembly('axis2', 'Shoulder elevation (J2)', 'manipulator', 'Shoulder drive and the pivoting boom housing.'),
        compM('shoulder-reducer', 'J2 cycloidal reducer', 'transmission', 'axis2', 'Carries the boom and payload moment at the shoulder.', MAT.gear, { partRef: 'cycloidal-rv-reducer', specs: [practice('Ratio', '161:1')], maintenance: 'Change the lubricant at the service interval.' }),
        compM('shoulder-motor', 'J2 shoulder servo motor', 'actuator', 'axis2', 'Tilts the boom up and down (elevation).', MAT.motor, { partRef: 'servo-motor', specs: [practice('Rated power', '2 kW')] }),
        compM('shoulder-brake', 'J2 shoulder holding brake', 'brake', 'shoulder-motor', 'Holds the boom against gravity when the power is off.', MAT.brake, { partRef: 'holding-brake' }),
        compM('shoulder-encoder', 'J2 shoulder encoder', 'sensor', 'shoulder-motor', 'Measures the shoulder motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('shoulder-disc-brake', 'J2 external disc brake', 'brake', 'axis2', 'Second, independent brake on the shoulder output (selected in Customise) for heavy or hot loads.', { material: 'Steel disc with a spring-applied caliper.', evidence: 'Generic' }),
        compM('boom-housing', 'Boom housing', 'structure', 'axis2', 'Pivoting hollow housing on the shoulder trunnions; guides the telescoping boom.', MAT.castLink),
        assembly('axis3', 'Telescoping boom (J3)', 'manipulator', 'Prismatic boom, its screw drive and guides.'),
        comp('boom-guides', 'Boom linear guides', 'bearing', 'axis3', 'Upper and lower guide rails with carriage blocks that carry the boom tube.', { material: 'Hardened steel rails and recirculating-ball carriage blocks.', evidence: 'Generic', maintenance: 'Lubricate the carriage blocks; the casting environment needs frequent wiper checks.' }),
        comp('boom-screw', 'Boom ball screw', 'transmission', 'axis3', 'Pushes the boom in and out through the ball nut at its rear end.', { material: 'Hardened, ground steel screw with a preloaded ball nut.', evidence: 'Generic', partRef: 'ball-screw', specs: [practice('Stroke', '500 mm'), practice('Lead', '20 mm per revolution')] }),
        compM('boom-motor', 'J3 boom servo motor', 'actuator', 'axis3', 'Drives the boom screw from the rear of the housing, where it also balances the boom.', MAT.motor, { partRef: 'servo-motor' }),
        compM('boom-brake', 'J3 boom holding brake', 'brake', 'boom-motor', 'Holds the boom extension when the power is off and the boom is tilted.', MAT.brake, { partRef: 'holding-brake' }),
        compM('boom-encoder', 'J3 boom encoder', 'sensor', 'boom-motor', 'Measures the boom motor angle, and so the extension.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('boom-ram', 'Telescoping boom tube', 'structure', 'axis3', 'Rectangular tube that slides out of the housing and carries the wrist.', { material: 'Aluminium or steel rectangular tube.', evidence: 'Generic' }),
        assembly('wrist', 'Wrist bend (J4) and roll (J5)', 'manipulator', 'Two-axis wrist at the boom nose.'),
        compM('wrist-yoke', 'Wrist yoke', 'structure', 'wrist', 'Two plates at the boom nose that carry the bend axis.', MAT.machinedLink),
        compM('bend-reducer', 'J4 strain-wave gear', 'transmission', 'wrist', 'Low-backlash gear for the wrist bend.', MAT.gear, { partRef: 'harmonic-drive' }),
        compM('bend-motor', 'J4 wrist bend servo motor', 'actuator', 'wrist', 'Tilts the wrist up and down.', MAT.motor, { partRef: 'servo-motor' }),
        compM('bend-brake', 'J4 wrist bend holding brake', 'brake', 'bend-motor', 'Stops the wrist dropping when the power is off.', MAT.brake, { partRef: 'holding-brake' }),
        compM('bend-encoder', 'J4 wrist bend encoder', 'sensor', 'bend-motor', 'Measures the bend motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('roll-housing', 'Wrist roll housing', 'structure', 'wrist', 'Bends with J4 and carries the roll drive.', MAT.machinedLink),
        compM('roll-motor', 'J5 wrist roll servo motor', 'actuator', 'wrist', 'Turns the tool about the wrist axis.', MAT.motor, { partRef: 'servo-motor' }),
        compM('roll-brake', 'J5 wrist roll holding brake', 'brake', 'roll-motor', 'Holds the tool orientation when the power is off.', MAT.brake, { partRef: 'holding-brake' }),
        compM('roll-encoder', 'J5 wrist roll encoder', 'sensor', 'roll-motor', 'Measures the roll motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('roll-reducer', 'J5 strain-wave gear', 'transmission', 'wrist', 'Compact gear for the roll axis.', MAT.gear, { partRef: 'harmonic-drive' }),
        compM('tool-flange', 'Tool flange', 'structure', 'wrist', 'Standard bolt pattern where the end effector mounts.', { material: 'Machined steel flange.', evidence: 'Generic' }),
        assembly('tooling', 'Tooling', 'robot', 'End effector.'),
        comp('tool', 'End effector', 'end-effector', 'tooling', 'Gripper that takes the casting out of the die (selected in Customise).', { material: 'Steel jaws with heat-resistant pads for hot castings.', evidence: 'Inferred', partRef: 'parallel-gripper' }),
        assembly('cabling', 'Cabling', 'robot', 'Boom energy chain, boom cables and the robot cable set.'),
        compM('cable-chain', 'Boom energy chain', 'cabling', 'cabling', 'Carries the wrist cables to the moving boom at a safe bend radius.', { material: 'Glass-fibre reinforced plastic chain links with flex-rated cables.', evidence: 'Generic' }, { maintenance: 'Inspect the links and the cable fill; clean off casting spatter.' }),
        compM('boom-cable', 'Boom dress cable', 'cabling', 'cabling', 'Carries power, signals and air from the turret over the shoulder to the boom.', MAT.cable, { partRef: 'dress-pack' }),
        compM('robot-cables', 'Robot cable set', 'cabling', 'cabling', 'Motor power and signal cables from the cabinet to the pedestal.', MAT.cable),
        assembly('control', 'Controller and operator devices', 'robot', 'Cabinet, drives, safety and the teach pendant.'),
        compM('controller', 'Robot controller', 'controller', 'control', 'Runs the program and converts target points into angle, elevation and extension; exchanges signals with the die-casting machine.', MAT.electronics, { partRef: 'robot-controller' }),
        compM('servo-drives', 'Servo drive modules', 'controller', 'control', 'One drive per axis.', MAT.electronics, { partRef: 'servo-drive-amplifier' }),
        compM('safety-controller', 'Safety controller', 'safety', 'control', 'Monitors the emergency stops and enabling switch; removes motor power safely.', MAT.electronics, { partRef: 'safety-plc' }),
        compM('cabinet-power', 'Power supply and contactors', 'power', 'control', 'Main switch, 24 V supply and motor contactors.', MAT.electronics, { partRef: 'power-supply-24v' }),
        comp('teach-pendant', 'Teach pendant', 'controller', 'control', 'Hand-held unit for jogging, teaching points and selecting modes.', { material: 'Plastic housing with touch screen.', partRef: 'teach-pendant' }),
        comp('pendant-estop', 'Pendant emergency stop', 'safety', 'teach-pendant', 'Stops the robot and removes motor power.', { material: 'Plastic push button with positive-opening contacts.', partRef: 'emergency-stop' }),
        comp('enabling-switch', 'Enabling switch', 'safety', 'teach-pendant', 'Three-position switch: manual motion only while held in the middle position.', { material: 'Plastic three-position switch.', partRef: 'enabling-switch' }),
        comp('estop-station', 'Cell emergency stop station', 'safety', 'control', 'Free-standing emergency stop at the cell entrance, wired into the safety circuit.', { material: 'Painted steel post with a plastic enclosure and mushroom button.', partRef: 'emergency-stop' }),
        comp('die-casting-cell', 'Die-casting machine and take-out conveyor', 'structure', 'robot', 'Cell equipment: the machine the robot unloads and the conveyor it places castings on.', { material: 'Painted steel machine, aluminium conveyor.', fixture: true }),
    ];

    const customGroups: CustomGroup[] = [
        { id: 'boom', label: 'Boom', kind: 'links', options: [{ id: 'standard', label: 'Standard boom', description: 'Boom as drawn: 500 mm stroke.' }, { id: 'long', label: 'Boom with 200 mm nose extension', description: 'Reaches deeper into the die area at the cost of payload.', reachMm: 200, capacityKg: -5 }] },
        { id: 'drive', label: 'Drives', kind: 'drive', options: [{ id: 'standard', label: 'Standard motors', description: 'Standard axis motors and reducers.', capacityKg: 25 }, { id: 'heavy', label: 'High-torque shoulder and boom drives', description: 'Larger shoulder reducer and boom motor.', capacityKg: 40 }] },
        { id: 'shoulderBrake', label: 'Shoulder brake', kind: 'module', options: [{ id: 'motor', label: 'Motor holding brake only', description: 'Spring-applied brake in the shoulder motor.' }, { id: 'dual', label: 'Motor brake plus external disc brake', description: 'A second, independent brake on the shoulder output.', note: 'The external brake is tested separately from the motor brake (Practice simulation).' }] },
        { id: 'tool', label: 'End effector', kind: 'end-effector', options: [{ id: 'parallel-gripper', label: TOOL_NAME['parallel-gripper'], description: 'Grips the casting by its runner or biscuit.', loadKg: 3 }, { id: 'vacuum-gripper', label: TOOL_NAME['vacuum-gripper'], description: 'For cooled, flat parts only.', loadKg: 2, note: 'Suction cups are not suitable for hot castings straight from the die.' }, { id: 'magnetic-gripper', label: TOOL_NAME['magnetic-gripper'], description: 'For ferrous parts only.', loadKg: 4, note: 'Aluminium and zinc castings are not magnetic.' }] },
        { id: 'payload', label: 'Casting', kind: 'module', options: [{ id: 'p5', label: 'Small casting, 5 kg', description: 'Practice simulation workpiece.', loadKg: 5 }, { id: 'p12', label: 'Housing casting, 12 kg', description: 'Practice simulation workpiece.', loadKg: 12 }, { id: 'p30', label: 'Large casting with runner, 30 kg', description: 'Practice simulation workpiece.', loadKg: 30 }] },
    ];
    const defaultConfig: RobotConfig = { boom: 'standard', drive: 'standard', shoulderBrake: 'motor', tool: 'parallel-gripper', payload: 'p5' };

    return {
        id: 'polar-robot',
        familyId: 'fam-specialised-industrial',
        robotType: 'Spherical (polar) robot',
        detail: 'detailed',
        name: 'Spherical (Polar) Robot',
        genericLabel: 'Generic five-axis spherical (polar) robot with telescoping boom',
        description: 'A turret that rotates, a shoulder that tilts and a boom that telescopes: rotary + rotary + prismatic, giving reach from a fixed base. Used in legacy cells and for die casting.',
        applications: ['Die-casting take-out', 'Legacy machine loading', 'Part transfer to a conveyor'],
        characteristics: ['5 axes: base rotation, shoulder elevation, boom extension, wrist bend, wrist roll', 'Ball-screw telescoping boom', 'Spherical workspace around the pedestal', 'Practice simulation payload 25 kg'],
        provenance: 'Platform-created model',
        provenanceNote: PROVENANCE_NOTE,
        industryIds: ['metal-fabrication', 'automotive-manufacturing', 'general-manufacturing'],
        applicationIds: ['app-machine-tending', 'app-material-handling'],
        classificationId: 'spherical-polar-robots',
        components: comps,
        componentsFor: (cfg) => {
            const t = sel(cfg, 'tool', 'parallel-gripper') as Exclude<ToolKind, 'none'>;
            const dual = sel(cfg, 'shoulderBrake', 'motor') === 'dual';
            return comps.filter((c) => c.id !== 'shoulder-disc-brake' || dual).map((c) => (c.id === 'tool' ? { ...c, name: TOOL_NAME[t], partRef: TOOL_PART_REF[t] } : c));
        },
        joints: [
            { id: 'j1', name: 'J1 base rotation', type: 'revolute', channel: 'q1', min: -160, max: 160, home: 0, componentIds: ['j1-motor', 'j1-reducer', 'turret'], description: 'Turns the turret and boom about the vertical axis.' },
            { id: 'j2', name: 'J2 shoulder elevation', type: 'revolute', channel: 'q2', min: -25, max: 35, home: 0, componentIds: ['shoulder-motor', 'shoulder-reducer', 'boom-housing'], description: 'Tilts the boom up and down about the horizontal shoulder axis.' },
            { id: 'j3', name: 'J3 boom extension', type: 'prismatic', channel: 'r3', min: 0, max: 500, home: 0, componentIds: ['boom-motor', 'boom-screw', 'boom-ram'], description: 'Telescopes the boom out of the housing.' },
            { id: 'j4', name: 'J4 wrist bend', type: 'revolute', channel: 'q4', min: -90, max: 90, home: 0, componentIds: ['bend-motor', 'bend-reducer', 'roll-housing'], description: 'Tilts the wrist up and down.' },
            { id: 'j5', name: 'J5 wrist roll', type: 'revolute', channel: 'q5', min: -180, max: 180, home: 0, componentIds: ['roll-motor', 'roll-reducer', 'tool-flange'], description: 'Turns the gripper about the wrist axis.' },
        ],
        sequences: [
            {
                id: 'die-take-out',
                name: 'Die-casting take-out cycle',
                description: 'Reaches between the open dies, grips the casting, withdraws, swings to the conveyor and sets the casting down.',
                poses: [
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0, j5: 0 }, tool: 0 },
                    { label: 'Reach between the dies', joints: { j1: 0, j2: 3, j3: 420, j4: 0, j5: 0 }, tool: 0 },
                    { label: 'Grip the casting', joints: { j1: 0, j2: 3, j3: 420, j4: 0, j5: 0 }, tool: 1 },
                    { label: 'Withdraw', joints: { j1: 0, j2: 5, j3: 0, j4: 0, j5: 0 }, tool: 1 },
                    { label: 'Swing to the conveyor', joints: { j1: 90, j2: 5, j3: 150, j4: 0, j5: 90 }, tool: 1 },
                    { label: 'Tilt down over the belt', joints: { j1: 90, j2: -10, j3: 150, j4: -60, j5: 90 }, tool: 1 },
                    { label: 'Release', joints: { j1: 90, j2: -10, j3: 150, j4: -60, j5: 90 }, tool: 0 },
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0, j5: 0 }, tool: 0 },
                ],
            },
            {
                id: 'axis-tour',
                name: 'Polar coordinates tour',
                description: 'Moves one axis at a time: rotation, elevation, extension, then the wrist.',
                poses: [
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0, j5: 0 } },
                    { label: 'Rotate the turret', joints: { j1: 120, j2: 0, j3: 0, j4: 0, j5: 0 } },
                    { label: 'Rotate back', joints: { j1: -120, j2: 0, j3: 0, j4: 0, j5: 0 } },
                    { label: 'Elevate the boom', joints: { j1: 0, j2: 30, j3: 0, j4: 0, j5: 0 } },
                    { label: 'Lower the boom', joints: { j1: 0, j2: -20, j3: 0, j4: 0, j5: 0 } },
                    { label: 'Extend the boom', joints: { j1: 0, j2: 0, j3: 500, j4: 0, j5: 0 } },
                    { label: 'Bend the wrist', joints: { j1: 0, j2: 0, j3: 500, j4: -80, j5: 0 } },
                    { label: 'Roll the wrist', joints: { j1: 0, j2: 0, j3: 500, j4: -80, j5: 180 } },
                    { label: 'Home', joints: { j1: 0, j2: 0, j3: 0, j4: 0, j5: 0 } },
                ],
            },
        ],
        toolAction: { on: 'Close gripper / activate tool', off: 'Open gripper / release tool' },
        sim: { payloadKg: 25, reachMm: 1450, repeatabilityMm: 0.1, speedNote: 'Practice simulation: a take-out cycle takes several seconds.', massKg: 650, moveSeconds: 2.0 },
        learn: {
            definition: verified('A spherical (polar) robot has a rotary + rotary + prismatic joint arrangement.', SRC.structure),
            purpose: verified('Reach from a fixed base: used in legacy cells and for die casting.', SRC.structure),
            workingPrinciple: inferred('Base rotation and shoulder elevation point the boom, and the prismatic boom sets the distance, so the wrist position is given in spherical coordinates (angle, elevation, radius). A two-axis wrist then orients the gripper.', SRC.structure, SRC.control),
            architecture: inferred('Pedestal with a rotating turret, a shoulder yoke with a pivoting boom housing, a ball-screw telescoping boom, and a bend-and-roll wrist at the boom nose.', SRC.structure),
            dof: verified('Typically 3 to 5 axes; this model has 5 (rotation, elevation, extension, wrist bend, wrist roll).', SRC.structure),
            materials: inferred('Cast pedestal and turret, steel or aluminium boom tube, hardened steel screw and rails; heat-resistant gripper pads for castings.', SRC.materials),
            actuation: inferred('AC servo motors on every axis: cycloidal reducers on the base and shoulder, a ball screw for the boom, strain-wave gears in the wrist.', SRC.actuation),
            sensors: inferred('Absolute encoders on every motor; signals from the die-casting machine (die open, ejector forward).', SRC.sensing),
            controller: inferred('Robot controller with servo drives in a cabinet, programmed with a teach pendant, exchanging handshake signals with the machine.', SRC.control),
            advantages: ['Long reach from a single fixed base', 'Can reach into a machine between tie bars', 'Rear-mounted boom motor helps balance the boom', 'Simple joint arrangement'],
            limitations: ['Cannot reach close to its own pedestal', 'Boom guides wear in dirty, hot environments', 'The boom tilts with the shoulder, so the tool height changes as it extends', 'Largely replaced by articulated arms in new cells'],
            maintenance: ['Grease the boom ball screw and guide blocks', 'Run the shoulder brake test', 'Clean casting spatter off the boom and energy chain', 'Change the shoulder reducer lubricant at the service interval', 'Replace the encoder backup batteries'],
            commonFaults: ['Shoulder brake wear lets the boom sag', 'Boom screw and guide wear from contamination', 'Wrist encoder or cable faults from heat', 'Shoulder reducer wear'],
            industrialUsage: verified('Legacy cells and die casting.', SRC.structure),
        },
        assembly: steps(comps, [
            { component: 'base', on: null, point: 'Floor anchors beside the die-casting machine', orient: ['Connector plate facing the cabinet', 'Connector plate facing the machine'], connect: [['mechanical', 'Anchor the pedestal and level it']], explain: 'The pedestal carries the full boom moment: it must be level and rigidly anchored.', hint: 'It stands on the floor.' },
            { component: 'j1-motor', with: ['j1-brake', 'j1-encoder'], on: 'base', point: 'Inside the pedestal, shaft up', orient: ['Shaft up into the reducer', 'Shaft down'], connect: [['mechanical', 'Fit the motor to the pedestal ring'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'The J1 motor sits inside the pedestal under the reducer.', hint: 'Under the base reducer.' },
            { component: 'j1-reducer', on: 'base', point: 'Top of the pedestal', orient: ['Output flange up', 'Output flange down'], connect: [['mechanical', 'Fit the reducer and bolt it to the pedestal']], explain: 'The cycloidal reducer carries the tilting load of the boom.', hint: 'Top of the pedestal.' },
            { component: 'turret', on: 'j1-reducer', point: 'Reducer output flange', orient: ['Yoke opening forward', 'Yoke opening backward'], connect: [['mechanical', 'Bolt the turret to the reducer output in a cross pattern']], explain: 'The turret carries the shoulder axis between its two cheeks.', hint: 'On the base reducer.' },
            { component: 'boom-housing', on: 'turret', point: 'Between the yoke cheeks, on the trunnion pins', orient: ['Nose forward, motor end at the rear', 'Nose backward'], connect: [['mechanical', 'Fit the trunnion pins and bearings and support the housing']], explain: 'The boom housing pivots on the shoulder axis; support it until the shoulder drive and brake are fitted.', hint: 'In the yoke.' },
            { component: 'shoulder-reducer', on: 'turret', point: 'Outside of the right yoke cheek', orient: ['Output to the trunnion', 'Output outward'], connect: [['mechanical', 'Fit the reducer to the cheek and bolt the output to the trunnion']], explain: 'The shoulder reducer takes the full boom and payload moment.', hint: 'On the side of the yoke.' },
            { component: 'shoulder-motor', with: ['shoulder-brake', 'shoulder-encoder'], on: 'shoulder-reducer', point: 'Reducer input', orient: ['Shaft into the reducer', 'Shaft outward'], connect: [['mechanical', 'Fit the motor to the reducer input'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'Only once the brake is connected and tested may the housing support be removed.', hint: 'Outside the reducer.' },
            { component: 'shoulder-disc-brake', on: 'turret', point: 'Left yoke cheek, on the shoulder shaft', orient: ['Caliper over the disc edge', 'Caliper clear of the disc'], connect: [['mechanical', 'Fit the disc and caliper and set the air gap'], ['electrical', 'Wire the brake release to the safety controller']], explain: 'A second, independent brake keeps the boom safe if the motor brake fails.', hint: 'Opposite side to the motor.' },
            { component: 'boom-guides', on: 'boom-housing', point: 'Inside the housing, top and bottom', orient: ['Rails parallel to the housing axis', 'Skewed'], connect: [['mechanical', 'Bolt the rails against their reference edges']], explain: 'Upper and lower rails carry the boom weight and moment.', hint: 'Inside the housing.' },
            { component: 'boom-screw', on: 'boom-housing', point: 'Housing axis, rear fixed bearing', orient: ['Fixed bearing at the motor end', 'Fixed bearing at the nose'], connect: [['mechanical', 'Fit the screw in its fixed bearing and align it']], explain: 'The screw runs inside the boom tube.', hint: 'Along the housing axis.' },
            { component: 'boom-ram', on: 'boom-guides', point: 'Guide carriage blocks, over the screw', orient: ['Flange end out of the nose', 'Flange end inside'], connect: [['mechanical', 'Slide the boom tube in, bolt it to the guide blocks and to the ball nut']], explain: 'The boom slides on the guides and is pushed by the nut at its rear.', hint: 'Into the housing.' },
            { component: 'boom-motor', with: ['boom-brake', 'boom-encoder'], on: 'boom-housing', point: 'Rear plate of the housing', orient: ['In line with the screw, pointing back', 'Pointing forward'], connect: [['mechanical', 'Fit the coupling between the motor and the screw'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'The rear motor also acts as a partial counterweight for the boom.', hint: 'Rear of the housing.' },
            { component: 'wrist-yoke', on: 'boom-ram', point: 'Boom front flange', orient: ['Plates either side of the bend axis', 'Rotated 90 degrees'], connect: [['mechanical', 'Bolt the yoke plates to the boom flange']], explain: 'The yoke carries the wrist bend axis.', hint: 'Nose of the boom.' },
            { component: 'roll-housing', on: 'wrist-yoke', point: 'Between the yoke plates on the bend axis', orient: ['Roll axis along the boom', 'Roll axis across'], connect: [['mechanical', 'Fit the roll housing on the bend bearings']], explain: 'The roll housing bends with J4.', hint: 'Inside the wrist yoke.' },
            { component: 'bend-reducer', on: 'wrist-yoke', point: 'Outside of the right yoke plate', orient: ['Output to the roll housing', 'Output outward'], connect: [['mechanical', 'Fit the gear and bolt the output to the roll housing']], explain: 'The strain-wave gear gives a compact bend axis.', hint: 'Side of the wrist.' },
            { component: 'bend-motor', with: ['bend-brake', 'bend-encoder'], on: 'bend-reducer', point: 'Gear input', orient: ['Shaft into the gear', 'Shaft outward'], connect: [['mechanical', 'Fit the motor'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'The bend brake stops the wrist dropping with the casting.', hint: 'Outside the bend gear.' },
            { component: 'roll-reducer', on: 'roll-housing', point: 'Front of the roll housing', orient: ['Output forward', 'Output backward'], connect: [['mechanical', 'Fit the roll gear with the specified grease']], explain: 'The roll gear turns the tool flange.', hint: 'Front of the wrist.' },
            { component: 'roll-motor', with: ['roll-brake', 'roll-encoder'], on: 'roll-housing', point: 'Top of the roll housing', orient: ['Shaft down into the bevel stage', 'Shaft up'], connect: [['mechanical', 'Fit the motor and set the bevel gear mesh'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'The roll motor drives the roll gear through a bevel stage.', hint: 'On top of the wrist.' },
            { component: 'tool-flange', on: 'roll-reducer', point: 'Roll gear output', orient: ['Locating pin at the zero mark', 'Rotated'], connect: [['mechanical', 'Bolt the flange to the gear output']], explain: 'The pin sets the tool orientation at zero.', hint: 'Front of the roll gear.' },
            { component: 'tool', on: 'tool-flange', point: 'Tool flange', orient: ['Jaws pointing forward', 'Jaws pointing back'], connect: [['mechanical', 'Fit the gripper with its dowel pin'], ['pneumatic', 'Connect the air lines']], explain: 'The gripper takes the casting from between the dies.', hint: 'On the flange.' },
            { component: 'cable-chain', on: 'boom-housing', point: 'Top of the boom housing to the boom', orient: ['Loop at the front, bending in the travel direction', 'Bending sideways'], connect: [['electrical', 'Lay the wrist motor cables in the chain'], ['pneumatic', 'Lay the gripper air hoses']], explain: 'The chain follows the boom over the full stroke.', hint: 'On top of the housing.' },
            { component: 'boom-cable', on: 'turret', point: 'Turret over the shoulder to the boom housing', orient: ['Loop round the shoulder axis with slack', 'Pulled tight'], connect: [['electrical', 'Connect the boom and wrist motor cables'], ['pneumatic', 'Connect the air supply']], explain: 'The loop must allow the full shoulder elevation without strain.', hint: 'Over the shoulder.' },
            { component: 'controller', on: null, point: 'Cabinet position outside the cell', orient: ['Door facing the operator aisle', 'Inside the cell'], connect: [['electrical', 'Connect mains and protective earth']], explain: 'The cabinet stands outside the robot reach and away from the casting heat.', hint: 'Beside the cell.' },
            { component: 'cabinet-power', on: 'controller', point: 'Cabinet mounting plate', orient: ['Main switch on the door', 'Inside only'], connect: [['electrical', 'Wire the main switch, 24 V supply and contactors']], explain: 'Power and contactors are wired first.', hint: 'In the cabinet.' },
            { component: 'servo-drives', on: 'controller', point: 'Drive rail in the cabinet', orient: ['J1 to J5 from left to right', 'Any order'], connect: [['electrical', 'Connect each drive to its motor cable'], ['data', 'Connect the drive bus']], explain: 'One servo drive per axis.', hint: 'In the cabinet.' },
            { component: 'safety-controller', on: 'controller', point: 'Cabinet safety rail', orient: ['Upright on the rail', 'Sideways'], connect: [['electrical', 'Wire the emergency stops and enabling switch on two channels'], ['electrical', 'Wire the safe torque off to the drives']], explain: 'The safety controller removes motor power when a stop is pressed.', hint: 'In the cabinet.' },
            { component: 'robot-cables', on: 'controller', point: 'Cabinet to the pedestal connector plate', orient: ['In a floor cable duct', 'Loose across the walkway'], connect: [['electrical', 'Connect the power and signal cables at both ends']], explain: 'Links the cabinet to the robot.', hint: 'Cabinet to pedestal.' },
            { component: 'teach-pendant', with: ['pendant-estop', 'enabling-switch'], on: 'controller', point: 'Pendant connector and holder on the cabinet', orient: ['Hung on its holder', 'Left on the floor'], connect: [['data', 'Plug in the pendant cable'], ['electrical', 'Confirm the pendant emergency stop is in the safety circuit']], explain: 'The pendant is used to jog and teach; its emergency stop and enabling switch are part of the safety circuit.', hint: 'It plugs into the cabinet.' },
            { component: 'estop-station', on: 'safety-controller', point: 'Floor at the cell entrance, wired to the safety controller', orient: ['Button at hand height, facing the aisle', 'Behind the machine'], connect: [['electrical', 'Wire the button on two channels to the safety controller'], ['mechanical', 'Anchor the post']], explain: 'A cell emergency stop must be reachable from the operator position.', hint: 'At the cell entrance.' },
        ]),
        repairs: [
            brakeFault({ id: 'r-shoulder-brake', joint: 'J2 shoulder elevation', faulty: 'shoulder-brake', testJointId: 'j2' }),
            reducerWear({ id: 'r-shoulder-reducer', joint: 'J2 shoulder elevation', faulty: 'shoulder-reducer', removeOrder: ['shoulder-motor'], testJointId: 'j2' }),
            linearAxisWear({ id: 'r-boom-screw', joint: 'J3 boom extension', faulty: 'boom-screw', drive: 'ball screw', removeOrder: ['boom-motor'], testJointId: 'j3' }),
            encoderFault({ id: 'r-bend-encoder', joint: 'J4 wrist bend', faulty: 'bend-encoder', motor: 'bend-motor', testJointId: 'j4' }),
            cableFault({ id: 'r-boom-chain', joint: 'J3 boom and wrist', faulty: 'cable-chain', cable: 'boom energy chain cables', testJointId: 'j3' }),
        ],
        customGroups,
        defaultConfig,
        build: buildPolar,
        frontAzimuthDeg: 35,
    };
}
