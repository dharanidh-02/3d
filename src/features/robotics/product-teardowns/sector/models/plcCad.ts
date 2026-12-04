import type { CadProductSpec } from '../../module/cadAssembly';
import { PLC_MODEL } from './plc';
import { buildGroupedAssembly, buildNotesFromModel } from './cadHelper';
import { PLC_ENVIRONMENT } from './environments';

/** Markers drawn to show motion: hidden in Explore, shown in Operate, not listed as product parts. */
const TEACHING_AIDS = PLC_MODEL.parts.filter((p) => p.shape && (/marker/i.test(p.label) || p.id === 'wrist-centre')).map((p) => p.id);

export const PLC_CAD: CadProductSpec = {
    frontAzimuthDeg: 25,
    assembly: buildGroupedAssembly('cad-plc', 'PLC Automation Cell', PLC_MODEL, (p) => {
        if (p.id.startsWith('plc-') || p.id.startsWith('cpu-') || p.id.startsWith('di-') || p.id.startsWith('do-') || p.id === 'pac') {
            return { groupId: 'cad-plc-ctrl', groupLabel: 'PLC & PAC controllers' };
        }
        if (p.id.startsWith('safety-') || p.id === 'estop') {
            return { groupId: 'cad-plc-safety', groupLabel: 'Safety PLC & emergency stop' };
        }
        if (p.id.startsWith('hmi-')) {
            return { groupId: 'cad-plc-hmi', groupLabel: 'Operator HMI panel' };
        }
        return { groupId: 'cad-plc-io', groupLabel: 'Ethernet switch, remote I/O & IO-Link' };
    }, TEACHING_AIDS),
    connections: [
        { a: 'plc-cpu', b: 'di-module', how: 'Reads digital input image each scan cycle.' },
        { a: 'plc-cpu', b: 'do-module', how: 'Writes digital output image to conveyor and stack light.' },
        { a: 'net-switch', b: 'plc-cpu', how: 'Connects PLC, PAC, HMI, and remote I/O over Ethernet.' },
        { a: 'remote-io', b: 'net-switch', how: 'Exchanges field sensor states with the PLC.' },
        { a: 'io-link-master', b: 'remote-io', how: 'Passes IO-Link photo-eye diagnostics.' },
        { a: 'estop', b: 'safety-plc', how: 'Hardwired safety input to drop motor contactor power.' },
    ],
    notes: buildNotesFromModel(PLC_MODEL),
    environment: PLC_ENVIRONMENT,
    teachingAids: TEACHING_AIDS,
    unitName: 'model units',
    unitNote: 'Lengths are in the model’s own unit. The model is not drawn to a manufacturer’s dimensions, so measurements compare parts of this model with each other; they are not real sizes.',
    provenanceLabel: 'Platform-created model',
};
