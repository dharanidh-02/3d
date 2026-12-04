/**
 * Task 2 Industry Map: the AMR intralogistics mission sequence from research §9.3 (project P5).
 *
 * Research text: "Order → assign robot → drive → dock → transfer → return → charge", with
 * faults "lost localisation, blocked aisle, low battery, Wi-Fi drop" and KPIs "on-time rate, no
 * zone violations". The step names are the research words. Where each step happens on the
 * factory plan is an illustration drawn by the platform (Inferred). It is not a fleet simulation.
 */

import type { Evidenced } from '../schemas/explorer';
import { SRC, verified } from './explorerSources';

export interface MissionStep {
    id: string;
    order: number;
    /** Step as written in the research. */
    name: string;
    /** Waypoint on the factory plan (see engine/factoryPlan.ts) where the step is illustrated. */
    waypointId: string;
}

export const AMR_MISSION_STEPS: MissionStep[] = [
    { id: 'ms-order', order: 1, name: 'Order', waypointId: 'wp-fleet' },
    { id: 'ms-assign', order: 2, name: 'Assign robot', waypointId: 'wp-fleet' },
    { id: 'ms-drive', order: 3, name: 'Drive', waypointId: 'wp-aisle' },
    { id: 'ms-dock', order: 4, name: 'Dock', waypointId: 'wp-line-side' },
    { id: 'ms-transfer', order: 5, name: 'Transfer', waypointId: 'wp-line-side' },
    { id: 'ms-return', order: 6, name: 'Return', waypointId: 'wp-aisle' },
    { id: 'ms-charge', order: 7, name: 'Charge', waypointId: 'wp-charger' },
];

export const AMR_MISSION_FACTS: { label: string; e: Evidenced<string[]> }[] = [
    { label: 'Inputs', e: verified(['Transport orders', 'Map'], SRC.intralogistics) },
    { label: 'Equipment', e: verified(['AMRs', 'Chargers', 'Fleet manager', 'Shelves/carts'], SRC.intralogistics) },
    { label: 'Parameters', e: verified(['Speeds per zone', 'Mission logic', 'Battery thresholds'], SRC.intralogistics) },
    { label: 'Faults to practise', e: verified(['Lost localisation', 'Blocked aisle', 'Low battery', 'Wi-Fi drop'], SRC.intralogistics) },
    { label: 'Success measures', e: verified(['On-time rate', 'No zone violations'], SRC.intralogistics) },
];
