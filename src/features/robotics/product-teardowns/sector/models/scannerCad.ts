import type { CadProductSpec } from '../../module/cadAssembly';
import { SCANNER_MODEL } from './scanner';
import { buildGroupedAssembly, buildNotesFromModel } from './cadHelper';
import { SCANNER_ENVIRONMENT } from './environments';

/** Markers drawn to show motion: hidden in Explore, shown in Operate, not listed as product parts. */
const TEACHING_AIDS = SCANNER_MODEL.parts.filter((p) => p.shape && (/marker/i.test(p.label) || p.id === 'wrist-centre')).map((p) => p.id);

export const SCANNER_CAD: CadProductSpec = {
    frontAzimuthDeg: 35,
    assembly: buildGroupedAssembly('cad-scanner', 'Industrial Safety Laser Scanner', SCANNER_MODEL, (p) => {
        if (['safety-plc', 'plc-in1', 'plc-in2', 'plc-out', 'plc-fault'].includes(p.id)) {
            return { groupId: 'cad-scanner-plc', groupLabel: 'Safety PLC' };
        }
        if (['safety-relay', 'relay-k1', 'relay-k2'].includes(p.id)) {
            return { groupId: 'cad-scanner-relay', groupLabel: 'Safety relay' };
        }
        if (['optics-cover', 'mirror', 'mirror-motor', 'laser-emitter', 'receiver'].includes(p.id)) {
            return { groupId: 'cad-scanner-optics', groupLabel: 'Optics & rotating mirror' };
        }
        return { groupId: 'cad-scanner-eval', groupLabel: 'Housing, dual-channel evaluation & OSSD' };
    }, TEACHING_AIDS),
    connections: [
        { a: 'laser-emitter', b: 'mirror', how: 'Directs infrared pulses onto the rotating mirror.' },
        { a: 'receiver', b: 'mirror', how: 'Receives reflected pulses to measure time of flight.' },
        { a: 'eval-a', b: 'receiver', how: 'Channel A evaluates scan distances against field contours.' },
        { a: 'eval-b', b: 'receiver', how: 'Channel B cross-checks Channel A.' },
        { a: 'ossd-driver', b: 'safety-plc', how: 'Sends dual OSSD1/OSSD2 safety outputs to the safety PLC.' },
        { a: 'safety-plc', b: 'safety-relay', how: 'Drives force-guided contacts K1 and K2.' },
    ],
    notes: buildNotesFromModel(SCANNER_MODEL),
    environment: SCANNER_ENVIRONMENT,
    teachingAids: TEACHING_AIDS,
    unitName: 'model units',
    unitNote: 'Lengths are in the model’s own unit. The model is not drawn to a manufacturer’s dimensions, so measurements compare parts of this model with each other; they are not real sizes. The scanner is also drawn at about three times real size so its internals can be seen.',
    provenanceLabel: 'Platform-created model',
};
