import type { CadProductSpec } from '../../module/cadAssembly';
import { AMR_MODEL } from './amr';
import { buildGroupedAssembly, buildNotesFromModel } from './cadHelper';
import { AMR_ENVIRONMENT } from './environments';

/** Markers drawn to show motion: hidden in Explore, shown in Operate, not listed as product parts. */
const TEACHING_AIDS = AMR_MODEL.parts.filter((p) => p.shape && (/marker/i.test(p.label) || p.id === 'wrist-centre')).map((p) => p.id);

export const AMR_CAD: CadProductSpec = {
    frontAzimuthDeg: 35,
    assembly: buildGroupedAssembly('cad-amr', 'Autonomous Mobile Robot (AMR)', AMR_MODEL, (p) => {
        if (p.id.startsWith('left-') || p.id.startsWith('right-')) {
            return { groupId: 'cad-amr-drive', groupLabel: 'Differential drive & wheel encoders' };
        }
        if (['lidar', 'lidar-window', 'front-scanner', 'rear-scanner', '3d-camera', 'imu'].includes(p.id)) {
            return { groupId: 'cad-amr-sensors', groupLabel: 'Navigation & safety sensors' };
        }
        if (['battery', 'controller', 'estop', 'charging-dock', 'dock-contacts', 'fleet-manager'].includes(p.id)) {
            return { groupId: 'cad-amr-power', groupLabel: 'Power, controller & dock' };
        }
        return { groupId: 'cad-amr-chassis', groupLabel: 'Chassis, casters & indicators' };
    }, TEACHING_AIDS),
    connections: [
        { a: 'left-gearbox', b: 'left-motor', how: 'Reduces BLDC motor speed to drive the left wheel.' },
        { a: 'left-tyre', b: 'left-gearbox', how: 'Driven by the planetary gearbox output.' },
        { a: 'right-gearbox', b: 'right-motor', how: 'Reduces BLDC motor speed to drive the right wheel.' },
        { a: 'right-tyre', b: 'right-gearbox', how: 'Driven by the planetary gearbox output.' },
        { a: 'lidar', b: 'controller', how: 'Streams 2D scan ranges for localisation checks.' },
        { a: 'front-scanner', b: 'controller', how: 'Triggers protective/warning speed limits.' },
        { a: 'battery', b: 'controller', how: 'Supplies DC power and BMS state of charge.' },
    ],
    notes: buildNotesFromModel(AMR_MODEL),
    environment: AMR_ENVIRONMENT,
    teachingAids: TEACHING_AIDS,
    unitName: 'model units',
    unitNote: 'Lengths are in the model’s own unit. The model is not drawn to a manufacturer’s dimensions, so measurements compare parts of this model with each other; they are not real sizes.',
    provenanceLabel: 'Platform-created model',
};
