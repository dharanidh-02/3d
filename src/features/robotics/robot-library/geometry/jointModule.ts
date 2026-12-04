/**
 * Robotics Model Library: a compact robot joint module of the kind used in collaborative arms,
 * humanoids and legged robots. Built along +Y and centred on its origin: a thin housing, and inside
 * it the frameless torque motor (stator, windings, rotor), strain-wave gear (circular spline,
 * flexspline, wave generator), holding brake, encoder disc and read head, and the joint electronics.
 * Use the section view to see inside.
 */

import type { Vec3 } from '../../product-teardowns/module/scene';
import { RobotBuilder, box, circlePts, cyl, ext, lathe, solidProfile, tube, type P2 } from './kit';

export interface JointModuleIds {
    housing: string;
    motor: string;
    gear: string;
    encoder: string;
    brake?: string;
    electronics?: string;
}

/** Component ids for joint n with a prefix ("j3-housing", "j3-motor", ...). */
export const jointIds = (prefix: string, brake = true, electronics = true): JointModuleIds => ({
    housing: `${prefix}-housing`,
    motor: `${prefix}-motor`,
    gear: `${prefix}-gear`,
    encoder: `${prefix}-encoder`,
    brake: brake ? `${prefix}-brake` : undefined,
    electronics: electronics ? `${prefix}-electronics` : undefined,
});

const ellipse = (a: number, c: number, n = 40): P2[] => Array.from({ length: n }, (_, i) => [a * Math.cos((i / n) * Math.PI * 2), c * Math.sin((i / n) * Math.PI * 2)] as P2);

/** Draws a joint module. shell / ring are the housing and accent materials. Returns the group id. */
export function jointModule(b: RobotBuilder, parent: string, ids: JointModuleIds, o: { at?: Vec3; rot?: Vec3; r: number; len: number; shell?: string; ring?: string; ex?: Vec3; label: string; labelled?: boolean }): string {
    const { r, len } = o;
    const shell = o.shell ?? 'cobot-shell';
    const ring = o.ring ?? 'cobot-ring';
    const g = b.group(b.uid('jm'), parent, { at: o.at, rot: o.rot, ex: o.ex, label: o.label });
    // Housing: shell tube, rear cover and the accent ring at the output side.
    b.part(g, ids.housing, `${o.label} housing`, tube(r, r * 0.9, len * 0.8, 48), shell, { at: [0, -len * 0.05, 0], labelled: o.labelled });
    b.part(g, ids.housing, `${o.label} rear cover`, lathe(solidProfile([[r, 0], [r * 0.96, len * 0.06], [r * 0.6, len * 0.1]]), 40), shell, { at: [0, -len * 0.45, 0], rot: [180, 0, 0] });
    b.part(g, ids.housing, `${o.label} output ring`, tube(r * 1.01, r * 0.5, len * 0.12, 48), ring, { at: [0, len * 0.41, 0] });
    // Motor: stator with windings and rotor.
    b.part(g, ids.motor, `${o.label} motor stator`, tube(r * 0.84, r * 0.62, len * 0.3, 40), 'steel-dark', { at: [0, -len * 0.02, 0], behaviour: 'actuator' });
    b.part(g, ids.motor, `${o.label} motor windings`, tube(r * 0.66, r * 0.6, len * 0.36, 40), 'copper', { at: [0, -len * 0.02, 0], behaviour: 'actuator' });
    b.part(g, ids.motor, `${o.label} motor rotor`, tube(r * 0.56, r * 0.4, len * 0.3, 40), 'steel', { at: [0, -len * 0.02, 0], behaviour: 'rotating' });
    // Strain-wave gear: circular spline, flexspline cup and elliptical wave generator.
    b.part(g, ids.gear, `${o.label} circular spline`, tube(r * 0.84, r * 0.6, len * 0.1, 48), 'reducer', { at: [0, len * 0.25, 0], behaviour: 'rotating' });
    b.part(g, ids.gear, `${o.label} flexspline`, tube(r * 0.59, r * 0.53, len * 0.22, 40), 'steel', { at: [0, len * 0.2, 0], behaviour: 'rotating' });
    b.part(g, ids.gear, `${o.label} wave generator`, ext(ellipse(r * 0.52, r * 0.46), len * 0.06, [circlePts(r * 0.2, 20)]), 'alu', { at: [0, len * 0.2, 0], behaviour: 'rotating' });
    // Brake, encoder and electronics at the rear.
    if (ids.brake) b.part(g, ids.brake, `${o.label} holding brake`, tube(r * 0.7, r * 0.32, len * 0.05, 32), 'brake-band', { at: [0, -len * 0.22, 0], behaviour: 'brake' });
    b.part(g, ids.encoder, `${o.label} encoder disc`, cyl(r * 0.5, len * 0.012, 36), 'glass-clear', { at: [0, -len * 0.29, 0], behaviour: 'sensor' });
    b.part(g, ids.encoder, `${o.label} encoder read head`, box(r * 0.16, len * 0.03, r * 0.12), 'pcb', { at: [r * 0.55, -len * 0.29, 0], behaviour: 'sensor' });
    if (ids.electronics) {
        b.part(g, ids.electronics, `${o.label} joint electronics board`, cyl(r * 0.8, len * 0.015, 32), 'pcb', { at: [0, -len * 0.36, 0], behaviour: 'controller' });
        b.part(g, ids.electronics, `${o.label} power stage`, box(r * 0.5, len * 0.04, r * 0.3), 'motor-black', { at: [0, -len * 0.33, r * 0.2], behaviour: 'controller' });
    }
    return g;
}
