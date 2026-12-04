/**
 * Task 3 Product Teardowns: the six products of the Timeline Plan.
 *
 * 1 Servo Motor (proof of concept) = Feature 3 component "servo-motor" and its internal parts.
 * 2–6 = Feature 1/4 machines M1, M2, M4, M7, M6.
 *
 * "researchExampleModel" names the model the research used as its worked example (§3.6).
 * It is context only: no 3D content or internal construction is claimed for that model.
 */

import { research, verified } from '../../industry-map/data/explorerSources';
import type { PartStatus, TeardownProductDefinition } from './types';

export const TEARDOWN_PRODUCTS: TeardownProductDefinition[] = [
    {
        id: 'product-servo-motor',
        order: 1,
        name: 'Servo Motor',
        category: 'Actuator (proof of concept)',
        kind: 'component-assembly',
        machineId: null,
        rootComponentId: 'servo-motor',
        robotFamilyId: 'family-industrial-manufacturing',
        researchExampleModel: verified(null, research('§3.1', 19)),
        modelSpecificityNote:
            'No specific manufacturer model is selected. Parts shown are the common construction of a 3-phase permanent-magnet servo motor; internal construction varies by manufacturer and series, and rated specifications are unverified.',
        tourEntityOrder: ['servo-housing', 'servo-stator', 'servo-windings', 'servo-rotor', 'servo-magnets', 'servo-shaft', 'servo-bearings', 'servo-encoder-unit', 'servo-brake-assembly'],
        relatedLabIds: ['lab-servo-motion', 'lab-robotics-fundamentals'],
        sources: [research('§3.1', 19), { documentName: 'Robotics_Physical_AI_Project_PoC_and_Modules.docx', evidenceType: 'platform', section: 'PoC', note: 'Team proof of concept: servo motor exploration' }],
    },
    {
        id: 'product-robot-arm',
        order: 2,
        name: 'Robot Arm',
        category: 'Industrial articulated robot system',
        kind: 'machine',
        machineId: 'M1',
        rootComponentId: null,
        robotFamilyId: 'family-industrial-manufacturing',
        researchExampleModel: verified('ABB IRC5 with FlexPendant (research worked example)', research('§3.6.1', 28)),
        modelSpecificityNote: 'General architecture of a 6-axis industrial robot with controller and teach pendant. Link dimensions, joint reducer types per axis and controller layout are model-specific.',
        relatedLabIds: ['lab-industrial-robot', 'lab-robotic-manipulator', 'lab-servo-motion'],
        sources: [research('§3.5, §3.6.1', 28)],
    },
    {
        id: 'product-cobot',
        order: 3,
        name: 'Collaborative Robot (Cobot)',
        category: 'Collaborative robot arm',
        kind: 'machine',
        machineId: 'M2',
        rootComponentId: null,
        robotFamilyId: 'family-industrial-manufacturing',
        researchExampleModel: verified('Universal Robots UR5e with PolyScope 5 (research worked example)', research('§3.6.2', 31)),
        modelSpecificityNote: 'General power-and-force-limiting cobot architecture with drives inside each joint. Safety-function counts, force limits and joint construction are model-specific.',
        relatedLabIds: ['lab-industrial-robot', 'lab-robotic-manipulator', 'lab-physical-ai'],
        sources: [research('§3.5, §3.6.2', 31)],
    },
    {
        id: 'product-amr',
        order: 4,
        name: 'Autonomous Mobile Robot (AMR)',
        category: 'Mobile robot',
        kind: 'machine',
        machineId: 'M4',
        rootComponentId: null,
        robotFamilyId: 'family-ground-mobile',
        researchExampleModel: verified('MiR250 (research worked example)', research('§3.6.3', 32)),
        modelSpecificityNote: 'General differential-drive AMR architecture. Sensor layout, battery capacity and payload interface are model-specific.',
        relatedLabIds: ['lab-mobile-robotics', 'lab-autonomous-navigation'],
        sources: [research('§2.3, §3.4, §3.6.3', 32)],
    },
    {
        id: 'product-safety-scanner',
        order: 5,
        name: 'Safety Scanner',
        category: 'Safety device',
        kind: 'machine',
        machineId: 'M7',
        rootComponentId: null,
        robotFamilyId: null,
        researchExampleModel: verified('SICK nanoScan3 (research worked example)', research('§3.6.5', 34)),
        modelSpecificityNote: 'General safety laser scanner architecture. Optics, field counts, response time and outputs are model-specific and must come from the manufacturer documentation.',
        relatedLabIds: ['lab-machine-safety'],
        sources: [research('§3.5, §3.6.5', 34)],
    },
    {
        id: 'product-plc-cell',
        order: 6,
        name: 'PLC Cell',
        category: 'Cell control system',
        kind: 'system',
        machineId: 'M6',
        rootComponentId: null,
        robotFamilyId: null,
        researchExampleModel: verified('Siemens S7-1500 with TIA Portal (research worked example)', research('§3.6.4', 33)),
        modelSpecificityNote: 'A PLC cell is a system of separate equipment (controller rack, I/O, network, HMI, safety devices), not one physical product. It is shown as a system-level assembly with no invented internal construction.',
        relatedLabIds: ['lab-plc-hmi', 'lab-production-line', 'lab-virtual-commissioning'],
        sources: [research('§3.5, §3.6.4', 33)],
    },
];

/** Robot catalogue entries are the machine records linked to a researched robot family. */
export function getRobotModelProducts(): TeardownProductDefinition[] {
    return TEARDOWN_PRODUCTS
        .filter((product) => product.kind === 'machine' && product.machineId !== null && product.robotFamilyId !== null)
        .sort((a, b) => a.order - b.order);
}

export function getRobotModelProductsByFamily(familyId: string): TeardownProductDefinition[] {
    return getRobotModelProducts().filter((product) => product.robotFamilyId === familyId);
}

/**
 * Servo motor internal structure. Parent placement is Inferred from the Feature 3 part
 * "location" text (windings are wound inside the stator slots; magnets are mounted in the
 * rotor core). Order is outside-in, matching the documented part locations.
 */
export const SERVO_PART_STRUCTURE: Record<string, { parentPartId: string | null; assemblyOrder: number; status: PartStatus; note?: string }> = {
    'servo-housing': { parentPartId: null, assemblyOrder: 1, status: 'common' },
    'servo-encoder-unit': { parentPartId: null, assemblyOrder: 2, status: 'varies-by-model', note: 'Encoder type varies: optical or magnetic, absolute or incremental.' },
    'servo-brake-assembly': { parentPartId: null, assemblyOrder: 3, status: 'varies-by-model', note: 'Fitted only on braked motor variants (for example vertical axes).' },
    'servo-bearings': { parentPartId: null, assemblyOrder: 4, status: 'common' },
    'servo-shaft': { parentPartId: null, assemblyOrder: 5, status: 'common' },
    'servo-rotor': { parentPartId: null, assemblyOrder: 6, status: 'common' },
    'servo-magnets': { parentPartId: 'servo-rotor', assemblyOrder: 1, status: 'varies-by-model', note: 'Surface-mounted or interior-embedded depending on design.' },
    'servo-stator': { parentPartId: null, assemblyOrder: 7, status: 'common' },
    'servo-windings': { parentPartId: 'servo-stator', assemblyOrder: 1, status: 'common' },
};
