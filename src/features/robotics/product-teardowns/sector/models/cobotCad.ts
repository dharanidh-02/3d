import type { CadProductSpec } from '../../module/cadAssembly';
import { COBOT_MODEL } from './cobot';
import { buildGroupedAssembly, buildNotesFromModel } from './cadHelper';
import { COBOT_ENVIRONMENT } from './environments';

/** Markers drawn to show motion: hidden in Explore, shown in Operate, not listed as product parts. */
const TEACHING_AIDS = COBOT_MODEL.parts.filter((p) => p.shape && (/marker/i.test(p.label) || p.id === 'wrist-centre')).map((p) => p.id);

export const COBOT_CAD: CadProductSpec = {
    frontAzimuthDeg: 35,
    assembly: buildGroupedAssembly('cad-cobot', 'Collaborative Robot', COBOT_MODEL, (p) => {
        const m = p.id.match(/^j(\d)-/);
        if (m) return { groupId: `cad-cobot-j${m[1]}`, groupLabel: `Joint ${m[1]} module` };
        if (['ft-sensor', 'gripper-body', 'finger-a', 'finger-b'].includes(p.id)) {
            return { groupId: 'cad-cobot-tool', groupLabel: 'Force-torque sensor & gripper' };
        }
        if (['controller', 'controller-led', 'teach-pendant', 'pendant-screen', 'pendant-estop', 'freedrive-button'].includes(p.id)) {
            return { groupId: 'cad-cobot-ctrl', groupLabel: 'Control box & teach pendant' };
        }
        return { groupId: 'cad-cobot-links', groupLabel: 'Base & tubular links' };
    }, TEACHING_AIDS),
    connections: [
        { a: 'j1-module', b: 'base', how: 'Joint 1 module bolted to the base mount.' },
        { a: 'ft-sensor', b: 'flange', how: 'Mounted between the tool flange and adaptive gripper.' },
        { a: 'gripper-body', b: 'ft-sensor', how: 'Tooling carried on the force-torque sensor.' },
        { a: 'teach-pendant', b: 'controller', how: 'Connects operator programming, E-Stop, and freedrive.' },
    ],
    notes: buildNotesFromModel(COBOT_MODEL),
    environment: COBOT_ENVIRONMENT,
    teachingAids: TEACHING_AIDS,
    unitName: 'model units',
    unitNote: 'Lengths are in the model’s own unit. The model is not drawn to a manufacturer’s dimensions, so measurements compare parts of this model with each other; they are not real sizes.',
    provenanceLabel: 'Platform-created model',
};
