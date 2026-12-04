import type { CadProductSpec } from '../../module/cadAssembly';
import { ARM_MODEL } from './arm';
import { buildGroupedAssembly, buildNotesFromModel } from './cadHelper';
import { ARM_ENVIRONMENT } from './environments';

/** Markers drawn to show motion: hidden in Explore, shown in Operate, not listed as product parts. */
const TEACHING_AIDS = ARM_MODEL.parts.filter((p) => p.shape && (/marker/i.test(p.label) || p.id === 'wrist-centre')).map((p) => p.id);

export const ARM_CAD: CadProductSpec = {
    frontAzimuthDeg: 35,
    assembly: buildGroupedAssembly('cad-arm', 'Six-Axis Industrial Robot', ARM_MODEL, (p) => {
        if (p.id.startsWith('j') || p.id.includes('-j')) {
            const m = p.id.match(/j(\d)/);
            if (m) return { groupId: `cad-arm-j${m[1]}`, groupLabel: `Joint ${m[1]} drive train` };
        }
        if (['controller-cabinet', 'controller-cpu', 'drive-amplifier', 'drive-dc-bus', 'drive-inverter', 'drive-board', 'encoder-battery'].includes(p.id)) {
            return { groupId: 'cad-arm-ctrl', groupLabel: 'Controller & servo drives' };
        }
        if (['teach-pendant', 'pendant-screen', 'enabling-device', 'pendant-estop', 'interlock-switch'].includes(p.id)) {
            return { groupId: 'cad-arm-hmi', groupLabel: 'Teach pendant & safety' };
        }
        return { groupId: 'cad-arm-mech', groupLabel: 'Manipulator structure & wrist' };
    }, TEACHING_AIDS),
    connections: [
        { a: 'turntable', b: 'base-plinth', how: 'Rotates about Joint 1 on the base plinth.' },
        { a: 'upper-arm', b: 'shoulder-hub', how: 'Driven by Joint 2 RV reducer and servo motor.' },
        { a: 'forearm', b: 'elbow-hub', how: 'Driven by Joint 3 RV reducer and servo motor.' },
        { a: 'wrist-housing', b: 'forearm', how: 'Driven by Joint 4 through the wrist gear train.' },
        { a: 'flange', b: 'wrist-stem', how: 'Tool mounting flange turned by Joint 6.' },
        { a: 'drive-amplifier', b: 'controller-cpu', how: 'Receives interpolated joint position commands.' },
        { a: 'teach-pendant', b: 'controller-cabinet', how: 'Provides jogging, mode selection, and E-Stop.' },
    ],
    notes: buildNotesFromModel(ARM_MODEL),
    environment: ARM_ENVIRONMENT,
    teachingAids: TEACHING_AIDS,
    unitName: 'model units',
    unitNote: 'Lengths are in the model’s own unit. The model is not drawn to a manufacturer’s dimensions, so measurements compare parts of this model with each other; they are not real sizes.',
    provenanceLabel: 'Platform-created model',
};
