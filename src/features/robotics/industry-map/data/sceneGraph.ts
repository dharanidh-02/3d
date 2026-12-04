/**
 * Task 2 Industry Map: the research §7 scene graph (drill-down).
 *
 * Research text: "Factory → production line → robot cell → robot arm → joint 2 → servo motor /
 * strain-wave gearbox / absolute encoder / brake → robot controller cabinet → servo drive →
 * safety board → PLC rack → I/O modules → conveyor → photo-eye → camera + light → safety laser
 * scanner → light curtain → interlocked door → HMI → Ethernet switch → MES screen." [Platform]
 *
 * The research gives one drill-down sequence. Names and order are taken from it unchanged.
 * It states the nesting only for the first chain (factory to the four joint parts). Where the
 * object table lists a part inside an object (drives and safety board in the cabinet, modules
 * in the PLC rack, photo-eyes on the conveyor) that nesting is also Verified. Every other
 * parent below is an inference and is labelled Inferred.
 */

import type { SceneNode } from '../schemas/explorer';

const CHAIN = 'Stated by the research drill-down sequence.';
const TABLE = 'The research object table lists this part inside its parent object.';
const CELL = 'The research gives only the sequence. Placing this equipment in the robot cell is an inference.';

export const SCENE_NODES: SceneNode[] = [
    { id: 'sg-factory', order: 1, name: 'Factory', parentId: null, parentEvidence: 'Verified', parentNote: 'Root of the research scene graph.', objectId: 'obj-facility', zoneId: 'zone-production-line', componentIds: [], glossaryIds: ['industrial-automation'] },
    { id: 'sg-production-line', order: 2, name: 'Production line', parentId: 'sg-factory', parentEvidence: 'Verified', parentNote: CHAIN, objectId: 'obj-facility', zoneId: 'zone-production-line', componentIds: [], glossaryIds: ['industrial-automation', 'oee'] },
    { id: 'sg-robot-cell', order: 3, name: 'Robot cell', parentId: 'sg-production-line', parentEvidence: 'Verified', parentNote: CHAIN, objectId: 'obj-facility', zoneId: 'zone-production-line', componentIds: [], glossaryIds: ['robot-cell'] },
    { id: 'sg-robot-arm', order: 4, name: 'Robot arm', parentId: 'sg-robot-cell', parentEvidence: 'Verified', parentNote: CHAIN, objectId: 'obj-robot-arm', zoneId: 'zone-production-line', componentIds: [], glossaryIds: ['industrial-robot', 'degrees-of-freedom'], machineId: 'M1', teardownProductId: 'product-robot-arm' },
    { id: 'sg-joint-2', order: 5, name: 'Joint 2', parentId: 'sg-robot-arm', parentEvidence: 'Verified', parentNote: CHAIN, objectId: 'obj-joint-module', zoneId: 'zone-production-line', componentIds: [], glossaryIds: ['reducer'] },
    { id: 'sg-servo-motor', order: 6, name: 'Servo motor', parentId: 'sg-joint-2', parentEvidence: 'Verified', parentNote: CHAIN, objectId: 'obj-joint-module', zoneId: 'zone-production-line', componentIds: ['servo-motor'], glossaryIds: ['servo-motor'], teardownProductId: 'product-servo-motor' },
    { id: 'sg-strain-wave-gearbox', order: 7, name: 'Strain-wave gearbox', parentId: 'sg-joint-2', parentEvidence: 'Verified', parentNote: CHAIN, objectId: 'obj-joint-module', zoneId: 'zone-production-line', componentIds: ['harmonic-drive'], glossaryIds: ['strain-wave-gear'] },
    { id: 'sg-absolute-encoder', order: 8, name: 'Absolute encoder', parentId: 'sg-joint-2', parentEvidence: 'Verified', parentNote: CHAIN, objectId: 'obj-joint-module', zoneId: 'zone-production-line', componentIds: ['absolute-encoder'], glossaryIds: ['encoder'] },
    { id: 'sg-brake', order: 9, name: 'Brake', parentId: 'sg-joint-2', parentEvidence: 'Verified', parentNote: CHAIN, objectId: 'obj-joint-module', zoneId: 'zone-production-line', componentIds: ['holding-brake'], glossaryIds: ['holding-brake'] },
    { id: 'sg-controller-cabinet', order: 10, name: 'Robot controller cabinet', parentId: 'sg-robot-cell', parentEvidence: 'Inferred', parentNote: CELL, objectId: 'obj-controller-cabinet', zoneId: 'zone-production-line', componentIds: ['robot-controller'], glossaryIds: ['robot-controller'] },
    { id: 'sg-servo-drive', order: 11, name: 'Servo drive', parentId: 'sg-controller-cabinet', parentEvidence: 'Verified', parentNote: TABLE, objectId: 'obj-controller-cabinet', zoneId: 'zone-production-line', componentIds: ['servo-drive-amplifier'], glossaryIds: ['servo-drive'] },
    { id: 'sg-safety-board', order: 12, name: 'Safety board', parentId: 'sg-controller-cabinet', parentEvidence: 'Verified', parentNote: TABLE, objectId: 'obj-controller-cabinet', zoneId: 'zone-production-line', componentIds: [], glossaryIds: ['stop-category', 'performance-level'] },
    { id: 'sg-plc-rack', order: 13, name: 'PLC rack', parentId: 'sg-robot-cell', parentEvidence: 'Inferred', parentNote: CELL, objectId: 'obj-plc-rack', zoneId: 'zone-production-line', componentIds: ['plc'], glossaryIds: ['plc', 'scan-cycle'], machineId: 'M6', teardownProductId: 'product-plc-cell' },
    { id: 'sg-io-modules', order: 14, name: 'I/O modules', parentId: 'sg-plc-rack', parentEvidence: 'Verified', parentNote: TABLE, objectId: 'obj-plc-rack', zoneId: 'zone-production-line', componentIds: ['remote-io', 'digital-io-module', 'analog-io-module'], glossaryIds: ['input-output'] },
    { id: 'sg-conveyor', order: 15, name: 'Conveyor', parentId: 'sg-robot-cell', parentEvidence: 'Inferred', parentNote: CELL, objectId: 'obj-conveyor', zoneId: 'zone-production-line', componentIds: ['conveyor', 'variable-frequency-drive'], glossaryIds: ['variable-frequency-drive'] },
    { id: 'sg-photo-eye', order: 16, name: 'Photo-eye', parentId: 'sg-conveyor', parentEvidence: 'Verified', parentNote: TABLE, objectId: 'obj-conveyor', zoneId: 'zone-production-line', componentIds: ['photoelectric-sensor'], glossaryIds: ['photoelectric-sensor'] },
    { id: 'sg-camera-light', order: 17, name: 'Camera + light', parentId: 'sg-robot-cell', parentEvidence: 'Inferred', parentNote: CELL, objectId: 'obj-camera', zoneId: 'zone-production-line', componentIds: ['2d-camera', 'industrial-lighting'], glossaryIds: ['machine-vision'], machineId: 'M9' },
    { id: 'sg-safety-laser-scanner', order: 18, name: 'Safety laser scanner', parentId: 'sg-robot-cell', parentEvidence: 'Inferred', parentNote: CELL, objectId: 'obj-safety', zoneId: 'zone-production-line', componentIds: ['safety-laser-scanner'], glossaryIds: ['safety-laser-scanner'], machineId: 'M7', teardownProductId: 'product-safety-scanner' },
    { id: 'sg-light-curtain', order: 19, name: 'Light curtain', parentId: 'sg-robot-cell', parentEvidence: 'Inferred', parentNote: CELL, objectId: 'obj-safety', zoneId: 'zone-production-line', componentIds: ['light-curtain'], glossaryIds: ['light-curtain', 'safety-distance'], machineId: 'M8' },
    { id: 'sg-interlocked-door', order: 20, name: 'Interlocked door', parentId: 'sg-robot-cell', parentEvidence: 'Inferred', parentNote: CELL, objectId: 'obj-safety', zoneId: 'zone-production-line', componentIds: ['safety-interlock'], glossaryIds: ['interlock'], machineId: 'M8' },
    { id: 'sg-hmi', order: 21, name: 'HMI', parentId: 'sg-robot-cell', parentEvidence: 'Inferred', parentNote: CELL, objectId: 'obj-hmi-scada', zoneId: 'zone-production-line', componentIds: ['hmi-panel'], glossaryIds: ['hmi'], machineId: 'M6' },
    { id: 'sg-ethernet-switch', order: 22, name: 'Ethernet switch', parentId: 'sg-robot-cell', parentEvidence: 'Inferred', parentNote: CELL, objectId: 'obj-network', zoneId: 'zone-production-line', componentIds: ['industrial-ethernet-switch'], glossaryIds: ['industrial-ethernet'] },
    { id: 'sg-mes-screen', order: 23, name: 'MES screen', parentId: 'sg-factory', parentEvidence: 'Inferred', parentNote: 'The research gives only the sequence. The object table names the row "Control room / MES screen", so the MES screen is placed under the factory, in the control room.', objectId: 'obj-mes-screen', zoneId: 'zone-control-room', componentIds: [], glossaryIds: ['mes'] },
];

/** The sequence exactly as the research prints it, for display and for the source check. */
export const SCENE_GRAPH_SEQUENCE_TEXT =
    'Factory → production line → robot cell → robot arm → joint 2 → servo motor / strain-wave gearbox / absolute encoder / brake → robot controller cabinet → servo drive → safety board → PLC rack → I/O modules → conveyor → photo-eye → camera + light → safety laser scanner → light curtain → interlocked door → HMI → Ethernet switch → MES screen.';
