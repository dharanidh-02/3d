/**
 * Task 3 Product Teardowns: the 3D model and simulation of each product, by product id.
 * tourActions is what the guided tour's operating-sequence step does to the simulation.
 */

import type { CadProductSpec } from '../../module/cadAssembly';
import type { SceneModel } from '../../module/scene';
import type { ProductSimulation } from '../../module/simulation';
import { AMR_MODEL, AMR_SIM } from './amr';
import { AMR_CAD } from './amrCad';
import { ARM_MODEL, ARM_SIM } from './arm';
import { ARM_CAD } from './armCad';
import { COBOT_MODEL, COBOT_SIM } from './cobot';
import { COBOT_CAD } from './cobotCad';
import { PLC_MODEL, PLC_SIM } from './plc';
import { PLC_CAD } from './plcCad';
import { SCANNER_MODEL, SCANNER_SIM } from './scanner';
import { SCANNER_CAD } from './scannerCad';
import { SERVO_MODEL, SERVO_SIM } from './servo';
import { SERVO_CAD } from './servoCad';

export interface ProductModelEntry {
    model: SceneModel;
    simulation: ProductSimulation<unknown>;
    /** Engineering (CAD-style) description: assembly tree, connections, environment. */
    cad?: CadProductSpec;
    tourActions: [string, (boolean | number | string)?][];
}

export const PRODUCT_MODELS: Record<string, ProductModelEntry> = {
    'product-servo-motor': {
        model: SERVO_MODEL,
        simulation: SERVO_SIM as ProductSimulation<unknown>,
        cad: SERVO_CAD,
        tourActions: [
            ['power', true],
            ['brake', true],
            ['enable', true],
            ['speed', 600],
            ['start'],
        ],
    },
    'product-robot-arm': {
        model: ARM_MODEL,
        simulation: ARM_SIM as ProductSimulation<unknown>,
        cad: ARM_CAD,
        tourActions: [['power', true], ['mode', 'auto'], ['motors', true], ['cycle-start']],
    },
    'product-cobot': {
        model: COBOT_MODEL,
        simulation: COBOT_SIM as ProductSimulation<unknown>,
        cad: COBOT_CAD,
        tourActions: [['power', true], ['motors', true], ['run']],
    },
    'product-amr': {
        model: AMR_MODEL,
        simulation: AMR_SIM as ProductSimulation<unknown>,
        cad: AMR_CAD,
        tourActions: [['power', true], ['resume'], ['mission', true]],
    },
    'product-safety-scanner': {
        model: SCANNER_MODEL,
        simulation: SCANNER_SIM as ProductSimulation<unknown>,
        cad: SCANNER_CAD,
        tourActions: [['power', true], ['reset'], ['machine-run', true], ['object', true], ['walk']],
    },
    'product-plc-cell': {
        model: PLC_MODEL,
        simulation: PLC_SIM as ProductSimulation<unknown>,
        cad: PLC_CAD,
        tourActions: [['power', true], ['cpu-mode', 'run'], ['start']],
    },
};
