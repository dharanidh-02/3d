/**
 * Industry Map 3D factory: the factory hierarchy (scene graph of the 3D model).
 *
 * Every selectable thing in the 3D factory is a FactoryNode. Nodes built by the platform are
 * listed here. The robot arm, cobots, AMR, safety scanner, PLC cell and servo motor bring their
 * own Product Teardowns hierarchy, which scene.ts attaches below their factory node, so the tree
 * runs from the factory down to a single part inside a joint.
 *
 * Evidence: zone and area names are Verified (research §7). Which zone or area a piece of
 * equipment stands in is Verified where the research scene graph or the object table name says
 * so, otherwise Inferred (the same rule as the Industry Map plan). Geometry is platform-built and
 * Generic: shapes and sizes are Practice simulation values, not manufacturer CAD.
 */

import type { EvidenceLabel } from '../schemas/explorer';

export type FactoryNodeKind = 'factory' | 'zone' | 'area' | 'equipment' | 'assembly' | 'component' | 'screen' | 'practice';

/** Which simulation drives the node: an embedded product simulation, or the factory's own. */
export type SimId = 'arm' | 'plc' | 'cobot' | 'tc' | 'amr' | 'scanner' | 'servo' | 'fac';

export interface FactoryNode {
    id: string;
    name: string;
    parentId: string | null;
    kind: FactoryNodeKind;
    /** Research zone the node is in (null for the factory itself). */
    zoneId: string | null;
    areaId?: string;
    category: string;
    /** What it does, in one or two sentences. */
    does: string;
    /** Evidence for what is said about it and for its place in the factory. */
    evidence: EvidenceLabel;
    evidenceNote: string;
    /** How the 3D geometry was made. */
    geometry: 'platform-built' | 'product-model' | 'none';
    /** Research §7 object-table row. */
    objectId?: string;
    /** Research §7 scene-graph node. */
    sceneGraphId?: string;
    teardownProductId?: string;
    /** Product Teardowns hierarchy node, for nodes that come from a product. */
    productNodeId?: string;
    componentIds?: string[];
    glossaryIds?: string[];
    /** Simulation that drives this node. */
    sim?: SimId;
    /** Camera distance that frames the node when it is viewed. */
    frame?: number;
    /** Monitoring or engineering screen shown when the node is opened. */
    screenId?: ScreenId;
}

export type ScreenId = 'scada' | 'alarms' | 'robot-status' | 'plc-monitor' | 'production' | 'network' | 'mes' | 'robot-programming' | 'plc-programming' | 'cad' | 'simulation' | 'diagnostics' | 'test-bench' | 'cmms';

const V = (note: string) => ({ evidence: 'Verified' as const, evidenceNote: note });
const I = (note: string) => ({ evidence: 'Inferred' as const, evidenceNote: note });
const G = (note: string) => ({ evidence: 'Generic' as const, evidenceNote: note });

const PLACED = 'The research §7 lists this object but not its zone; placing it here is an inference.';
const TABLE = 'Named in the research §7 object table.';
const GENERIC = 'Typical industrial equipment added to make the area usable; the research does not list it.';

type N = Omit<FactoryNode, 'geometry'> & { geometry?: FactoryNode['geometry'] };
const n = (x: N): FactoryNode => ({ geometry: 'platform-built', ...x });

/* Node ids used by the scene. */
export const F = {
    factory: 'fac-factory',
    building: 'fac-building',
    // Zones
    line: 'zone-production-line',
    logistics: 'zone-logistics-area',
    engineering: 'zone-engineering-bay',
    control: 'zone-control-room',
    // Production line
    robotCell: 'fac-robot-cell',
    cellFence: 'fac-cell-fence',
    door: 'fac-interlocked-door',
    joint2: 'fac-joint-2',
    j2Motor: 'fac-j2-motor',
    j2Gear: 'fac-j2-gearbox',
    j2Encoder: 'fac-j2-encoder',
    j2Brake: 'fac-j2-brake',
    safetyBoard: 'fac-safety-board',
    cabinetPsu: 'fac-arm-cabinet-psu',
    cabinetFan: 'fac-arm-cabinet-fan',
    conveyor: 'fac-conveyor',
    photoEye: 'fac-photo-eye',
    camera: 'fac-camera-light',
    lightCurtain: 'fac-light-curtain',
    outfeed: 'fac-outfeed-tote',
    pneumatics: 'fac-pneumatics',
    plcPractice: 'fac-plc-mounting',
    armPractice: 'fac-arm-practice',
    cobotStation: 'fac-cobot-station',
    cobotPractice: 'fac-cobot-practice',
    scannerStation: 'fac-scanner-station',
    scannerPractice: 'fac-scanner-machine',
    lineAisles: 'fac-line-aisles',
    // Logistics
    amrMap: 'fac-amr-floor',
    loadStation: 'fac-load-station',
    unloadStation: 'fac-unload-station',
    amrShelves: 'fac-amr-shelves',
    racks: 'fac-storage-racks',
    containers: 'fac-containers',
    receiving: 'fac-receiving-dock',
    agv: 'fac-agv',
    agvPath: 'fac-agv-path',
    agvCharger: 'fac-agv-charger',
    transfer: 'fac-transfer-point',
    logisticsPaths: 'fac-logistics-paths',
    // Engineering bay
    workbenchArea: 'area-workbench',
    cabinetRoom: 'area-cabinet-room',
    testCellArea: 'area-test-cell',
    workstationsArea: 'area-workstations',
    bench: 'fac-workbench',
    benchServo: 'fac-bench-servo',
    benchGear: 'fac-bench-gearbox',
    benchEncoder: 'fac-bench-encoder',
    benchBearings: 'fac-bench-bearings',
    benchTools: 'fac-bench-tools',
    benchMeter: 'fac-bench-meter',
    benchSensors: 'fac-bench-sensors',
    loto: 'fac-loto-station',
    spares: 'fac-spare-parts',
    cmms: 'fac-cmms-terminal',
    cabinet: 'fac-electrical-cabinet',
    cabDoor: 'fac-cabinet-door',
    cabMain: 'fac-cabinet-main-switch',
    cabPsu: 'fac-cabinet-psu',
    cabCpu: 'fac-cabinet-plc-cpu',
    cabIo: 'fac-cabinet-io',
    cabDrives: 'fac-cabinet-drives',
    cabSafety: 'fac-cabinet-safety',
    cabComms: 'fac-cabinet-comms',
    cabBreakers: 'fac-cabinet-breakers',
    cabWiring: 'fac-cabinet-wiring',
    cabCooling: 'fac-cabinet-cooling',
    testCell: 'fac-test-cell',
    testCobotPractice: 'fac-test-cobot-practice',
    testFixture: 'fac-test-fixture',
    forceGauge: 'fac-force-gauge',
    daq: 'fac-daq',
    testFence: 'fac-test-fence',
    testPc: 'fac-test-pc',
    ws1: 'fac-ws-robot',
    ws2: 'fac-ws-plc',
    ws3: 'fac-ws-design',
    // Control room
    crDesk: 'fac-cr-desk',
    videoWall: 'fac-video-wall',
    crHmi: 'fac-cr-hmi',
    scrScada: 'fac-scr-scada',
    scrAlarms: 'fac-scr-alarms',
    scrRobots: 'fac-scr-robots',
    scrPlc: 'fac-scr-plc',
    scrProduction: 'fac-scr-production',
    scrNetwork: 'fac-scr-network',
    scrMes: 'fac-scr-mes',
    scrRobotProg: 'fac-scr-robot-prog',
    scrPlcProg: 'fac-scr-plc-prog',
    scrCad: 'fac-scr-cad',
    scrSim: 'fac-scr-sim',
    scrDiag: 'fac-scr-diag',
    scrTest: 'fac-scr-test',
    scrCmms: 'fac-scr-cmms',
} as const;

/** Embedded product root nodes (their Product Teardowns hierarchy hangs below). */
export const PRODUCT_ROOTS: { sim: Exclude<SimId, 'fac'>; productId: string; parentId: string; name: string; frame: number; sceneGraphId?: string; objectId?: string; evidence: EvidenceLabel; evidenceNote: string }[] = [
    { sim: 'arm', productId: 'product-robot-arm', parentId: F.robotCell, name: 'Six-axis industrial robot arm', frame: 4.5, sceneGraphId: 'sg-robot-arm', objectId: 'obj-robot-arm', ...V('The research scene graph places the robot arm in the robot cell on the production line.') },
    { sim: 'plc', productId: 'product-plc-cell', parentId: F.robotCell, name: 'PLC cell: PLC rack, remote I/O, HMI and network', frame: 6, sceneGraphId: 'sg-plc-rack', objectId: 'obj-plc-rack', ...I('The research scene graph lists the PLC rack after the controller cabinet; placing it in this robot cell is an inference.') },
    { sim: 'cobot', productId: 'product-cobot', parentId: F.cobotStation, name: 'Collaborative robot (assembly station)', frame: 5, ...I(PLACED) },
    { sim: 'scanner', productId: 'product-safety-scanner', parentId: F.scannerStation, name: 'Safety laser scanner system', frame: 7, sceneGraphId: 'sg-safety-laser-scanner', objectId: 'obj-safety', ...I('The research scene graph lists the safety laser scanner; guarding a machine station on the line with it is an inference.') },
    { sim: 'amr', productId: 'product-amr', parentId: F.logistics, name: 'Autonomous mobile robot (AMR)', frame: 10, objectId: 'obj-amr-fleet', ...V('The research names the logistics area "with AMRs".') },
    { sim: 'tc', productId: 'product-cobot', parentId: F.testCell, name: 'Cobot under test (test cell)', frame: 5, ...I('The research names a test cell but gives no contents; a cobot contact-force test is an inference.') },
    { sim: 'servo', productId: 'product-servo-motor', parentId: F.bench, name: 'Servo motor on the workbench', frame: 1.6, ...I('The research workbench has no equipment list; a servo motor for inspection is an inference.') },
];

/** The research scene graph node each factory node stands for, where the 3D factory has it. */
export const SCENE_GRAPH_TO_FACTORY: Record<string, string> = {
    'sg-factory': F.factory,
    'sg-production-line': F.line,
    'sg-robot-cell': F.robotCell,
    'sg-joint-2': F.joint2,
    'sg-servo-motor': F.j2Motor,
    'sg-strain-wave-gearbox': F.j2Gear,
    'sg-absolute-encoder': F.j2Encoder,
    'sg-brake': F.j2Brake,
    'sg-safety-board': F.safetyBoard,
    'sg-conveyor': F.conveyor,
    'sg-photo-eye': F.photoEye,
    'sg-camera-light': F.camera,
    'sg-light-curtain': F.lightCurtain,
    'sg-interlocked-door': F.door,
    'sg-mes-screen': F.scrMes,
};

export const FACTORY_BASE_NODES: FactoryNode[] = [
    n({ id: F.factory, name: 'Digital factory', parentId: null, kind: 'factory', zoneId: null, category: 'Facility', does: 'The whole practice factory: four zones joined by material, instruction and information flows.', ...V('The four-zone digital factory is defined in research §7.'), sceneGraphId: 'sg-factory', objectId: 'obj-facility', frame: 40 }),
    n({ id: F.building, name: 'Factory hall: floor, walls, columns and lighting', parentId: F.factory, kind: 'practice', zoneId: null, category: 'Facility', does: 'Concrete floor, perimeter walls cut away for viewing, steel columns and high-bay lights.', ...G('Practice simulation building; the research gives no building dimensions.'), objectId: 'obj-facility', frame: 40 }),

    /* ---------------- Zone 1: production line ---------------- */
    n({ id: F.line, name: 'Production line with robot cells', parentId: F.factory, kind: 'zone', zoneId: F.line, category: 'Zone', does: 'Robot cells that produce parts, conveyors between them, guarding and safety devices, and data sent to factory systems.', ...V('Zone 1 of the research §7 digital factory.'), sceneGraphId: 'sg-production-line', frame: 22 }),
    n({ id: F.robotCell, name: 'Robot cell', parentId: F.line, kind: 'area', zoneId: F.line, category: 'Robot cell', does: 'A guarded cell in which the robot picks each part the conveyor brings to the exit photo-eye and places it in the outfeed tote.', ...V('The research scene graph: factory → production line → robot cell.'), sceneGraphId: 'sg-robot-cell', glossaryIds: ['robot-cell'], frame: 7 }),
    n({ id: F.joint2, name: 'Joint 2 (shoulder)', parentId: '', kind: 'assembly', zoneId: F.line, category: 'Joint module', does: 'Raises and lowers the upper arm. Its motor drives the joint through the reducer; the brake holds it with power off; the encoder reports its angle.', ...V('The research scene graph: robot arm → joint 2 → servo motor / strain-wave gearbox / absolute encoder / brake.'), sceneGraphId: 'sg-joint-2', objectId: 'obj-joint-module', teardownProductId: 'product-robot-arm', sim: 'arm', frame: 1.6 }),
    n({ id: F.j2Motor, name: 'J2 servo motor', parentId: F.joint2, kind: 'component', zoneId: F.line, category: 'Actuator', does: 'Turns many times faster than the joint; its rotor marker shows it turning whenever joint 2 moves.', ...V('Named by the research scene graph.'), sceneGraphId: 'sg-servo-motor', teardownProductId: 'product-servo-motor', componentIds: ['servo-motor'], glossaryIds: ['servo-motor'], sim: 'arm', frame: 1 }),
    n({
        id: F.j2Gear,
        name: 'J2 reducer (research: strain-wave gearbox)',
        parentId: F.joint2,
        kind: 'component',
        zoneId: F.line,
        category: 'Reducer',
        does: 'Turns the fast motor rotation into a slow, strong joint rotation. The research scene graph names a strain-wave gearbox at joint 2. The platform arm, like many large arms, uses an RV (cycloidal) reducer on joints 1 to 3 and strain-wave gears on joints 4 to 6, so this part is drawn as an RV reducer. Strain-wave gears can be inspected on the cobot joints and on the workbench.',
        ...I('The research names a strain-wave gearbox; which reducer a given arm uses at joint 2 varies by model.'),
        sceneGraphId: 'sg-strain-wave-gearbox',
        componentIds: ['harmonic-drive', 'cycloidal-rv-reducer'],
        glossaryIds: ['strain-wave-gear', 'reducer'],
        sim: 'arm',
        frame: 1,
    }),
    n({ id: F.j2Encoder, name: 'J2 absolute encoder', parentId: F.joint2, kind: 'component', zoneId: F.line, category: 'Sensor', does: 'Reports the motor angle, from which the controller knows the angle of joint 2.', ...V('Named by the research scene graph.'), sceneGraphId: 'sg-absolute-encoder', componentIds: ['absolute-encoder'], glossaryIds: ['encoder'], sim: 'arm', frame: 1 }),
    n({ id: F.j2Brake, name: 'J2 holding brake', parentId: F.joint2, kind: 'component', zoneId: F.line, category: 'Brake', does: 'Holds joint 2 when the motors are off; released while the motors are on. Its colour shows engaged or released.', ...V('Named by the research scene graph.'), sceneGraphId: 'sg-brake', componentIds: ['holding-brake'], glossaryIds: ['holding-brake'], sim: 'arm', frame: 1 }),
    n({ id: F.safetyBoard, name: 'Safety board (in the robot controller cabinet)', parentId: '', kind: 'component', zoneId: F.line, category: 'Safety controller', does: 'Monitors the emergency stops, the gate interlock and the light curtain, and removes motor power when one of them opens. Lit while the safety circuit is closed.', ...V(TABLE + ' The research lists CPU, drives, safety board, PSU, fans, wiring and fault LEDs inside the robot controller cabinet.'), sceneGraphId: 'sg-safety-board', objectId: 'obj-controller-cabinet', glossaryIds: ['stop-category'], sim: 'arm', frame: 1.5 }),
    n({ id: F.cabinetPsu, name: 'Power supply (robot controller cabinet)', parentId: '', kind: 'component', zoneId: F.line, category: 'Power', does: 'Supplies 24 V to the controller electronics while the controller is on.', ...V(TABLE), objectId: 'obj-controller-cabinet', componentIds: ['power-supply-24v'], sim: 'arm', frame: 1.5 }),
    n({ id: F.cabinetFan, name: 'Cabinet fan (robot controller cabinet)', parentId: '', kind: 'component', zoneId: F.line, category: 'Cooling', does: 'Turns while the controller is on to carry heat out of the cabinet.', ...V(TABLE), objectId: 'obj-controller-cabinet', sim: 'arm', frame: 1.5 }),
    n({ id: F.cellFence, name: 'Cell fencing', parentId: F.robotCell, kind: 'equipment', zoneId: F.line, category: 'Safeguard', does: 'Perimeter guarding that keeps people out of the robot working space except through the interlocked door or past the light curtain.', ...V('The research object table lists fence, door switch, light curtain, laser scanner, E-stops and safety PLC.'), objectId: 'obj-safety', componentIds: ['perimeter-guarding'], glossaryIds: ['interlock'], frame: 6 }),
    n({ id: F.door, name: 'Interlocked door', parentId: F.robotCell, kind: 'equipment', zoneId: F.line, category: 'Safeguard', does: 'The cell gate. Its interlock switch tells the robot controller whether it is closed; opening it in automatic mode stops the robot.', ...I('The research scene graph lists the interlocked door; placing it on this cell is an inference.'), sceneGraphId: 'sg-interlocked-door', objectId: 'obj-safety', componentIds: ['safety-interlock'], glossaryIds: ['interlock'], sim: 'arm', frame: 2.5 }),
    n({ id: F.conveyor, name: 'Conveyor', parentId: F.robotCell, kind: 'equipment', zoneId: F.line, category: 'Material handling', does: 'Carries parts to the robot. The belt moves only while the PLC output ConveyorMotor is on; parts move with the belt.', ...I('The research scene graph lists the conveyor after the PLC rack; placing it in this cell is an inference.'), sceneGraphId: 'sg-conveyor', objectId: 'obj-conveyor', componentIds: ['conveyor', 'variable-frequency-drive'], glossaryIds: ['variable-frequency-drive'], sim: 'plc', frame: 5 }),
    n({ id: F.photoEye, name: 'Exit photo-eye', parentId: F.conveyor, kind: 'component', zoneId: F.line, category: 'Sensor', does: 'Sees a part at the conveyor exit (PLC input PartAtExit). The PLC stops the belt and the robot is told a part is ready to pick.', ...V('The research object table lists photo-eyes on the conveyor.'), sceneGraphId: 'sg-photo-eye', objectId: 'obj-conveyor', componentIds: ['photoelectric-sensor'], glossaryIds: ['photoelectric-sensor'], sim: 'plc', frame: 1.5 }),
    n({ id: F.camera, name: 'Inspection camera and ring light', parentId: F.robotCell, kind: 'equipment', zoneId: F.line, category: 'Machine vision', does: 'Looks down at the conveyor upstream of the cell. The light flashes and an image is counted each time a part passes under the camera. No defect detection is modelled.', ...I('The research scene graph lists camera + light; its position over this conveyor is an inference.'), sceneGraphId: 'sg-camera-light', objectId: 'obj-camera', componentIds: ['2d-camera', 'industrial-lighting'], glossaryIds: ['machine-vision'], sim: 'fac', frame: 2.5 }),
    n({ id: F.lightCurtain, name: 'Light curtain at the conveyor opening', parentId: F.robotCell, kind: 'equipment', zoneId: F.line, category: 'Safeguard', does: 'An array of light beams across the opening where the conveyor enters the cell. Breaking a beam opens the safety circuit, which stops the robot in automatic mode.', ...I('The research scene graph lists the light curtain; guarding the conveyor opening with it is an inference.'), sceneGraphId: 'sg-light-curtain', objectId: 'obj-safety', componentIds: ['light-curtain'], glossaryIds: ['light-curtain', 'safety-distance'], sim: 'fac', frame: 3 }),
    n({ id: F.outfeed, name: 'Outfeed tote', parentId: F.robotCell, kind: 'practice', zoneId: F.line, category: 'Material handling', does: 'Where the robot places each part. Its counter is the cell output.', ...G(GENERIC), sim: 'fac', frame: 2 }),
    n({ id: F.pneumatics, name: 'Pneumatics: FRL unit and valve island', parentId: F.robotCell, kind: 'equipment', zoneId: F.line, category: 'Utilities', does: 'Filters and regulates the compressed air and switches it to the gripper. Shown for identification only; air flow is not simulated.', ...I(PLACED), objectId: 'obj-pneumatics', componentIds: ['frl-unit', 'pneumatic-valve'], glossaryIds: ['pneumatics'], frame: 2.5 }),
    n({ id: F.cobotStation, name: 'Collaborative assembly station', parentId: F.line, kind: 'area', zoneId: F.line, category: 'Robot workstation', does: 'A cobot works next to a person without a fence, using power and force limiting and speed and separation monitoring.', ...I(PLACED), glossaryIds: ['collaborative-robot'], frame: 7 }),
    n({ id: F.scannerStation, name: 'Machine station guarded by a safety laser scanner', parentId: F.line, kind: 'area', zoneId: F.line, category: 'Safeguarded machine', does: 'A practice machine whose approach is watched by a safety laser scanner. A person entering the protective field stops the machine through the safety PLC and safety relay.', ...I(PLACED), objectId: 'obj-safety', frame: 9 }),
    n({ id: F.lineAisles, name: 'Line aisles and floor markings', parentId: F.line, kind: 'practice', zoneId: F.line, category: 'Facility', does: 'Walkways and material-flow lanes marked on the floor.', ...V('The research object table lists the factory hall, line, cell fencing and aisles.'), objectId: 'obj-facility', frame: 20 }),

    /* ---------------- Zone 2: logistics area ---------------- */
    n({ id: F.logistics, name: 'Logistics area with AMRs', parentId: F.factory, kind: 'zone', zoneId: F.logistics, category: 'Zone', does: 'Receives transport orders, moves material between storage and the line with mobile robots, and charges them.', ...V('Zone 2 of the research §7 digital factory.'), frame: 22 }),
    n({ id: F.amrMap, name: 'AMR practice floor (barriers and shelving)', parentId: F.logistics, kind: 'practice', zoneId: F.logistics, category: 'Facility', does: 'The area the AMR drives in. Its barriers and the central shelving are what the LiDAR sees.', ...G('The practice map of the Product Teardowns AMR simulation.'), sim: 'amr', frame: 10 }),
    n({ id: F.loadStation, name: 'Loading station (pick)', parentId: F.logistics, kind: 'equipment', zoneId: F.logistics, category: 'Transfer point', does: 'Where the AMR is loaded with material from storage.', ...V('The research §9.3 mission includes dock and transfer.'), sim: 'amr', frame: 3 }),
    n({ id: F.unloadStation, name: 'Unloading station (line side)', parentId: F.logistics, kind: 'equipment', zoneId: F.logistics, category: 'Transfer point', does: 'Where the AMR delivers material beside the production line.', ...V('The research: "materials delivered at line side" by AMRs.'), sim: 'amr', frame: 3 }),
    n({ id: F.amrShelves, name: 'Central shelving', parentId: F.logistics, kind: 'practice', zoneId: F.logistics, category: 'Storage', does: 'Shelving in the middle of the AMR area; the robot drives round it.', ...G(GENERIC), sim: 'amr', frame: 5 }),
    n({ id: F.racks, name: 'Storage racks with workpiece containers', parentId: F.logistics, kind: 'equipment', zoneId: F.logistics, category: 'Storage', does: 'Pallet racking that holds containers of parts until a transport order calls for them.', ...I('The research lists shelves/carts as AMR mission equipment; racking is an inference.'), frame: 8 }),
    n({ id: F.containers, name: 'Workpiece containers', parentId: F.racks, kind: 'component', zoneId: F.logistics, category: 'Container', does: 'Totes that carry parts between storage and the line.', ...G(GENERIC), frame: 3 }),
    n({ id: F.receiving, name: 'Receiving dock', parentId: F.logistics, kind: 'equipment', zoneId: F.logistics, category: 'Loading and unloading', does: 'Dock door and leveller where goods arrive and leave the factory. The AGV collects from here.', ...G(GENERIC), frame: 6 }),
    n({ id: F.agv, name: 'Automated guided vehicle (AGV)', parentId: F.logistics, kind: 'equipment', zoneId: F.logistics, category: 'Mobile robot', does: 'Follows a fixed magnetic tape between the receiving dock and the storage racks. Unlike the AMR it cannot leave its path; an obstacle on the tape makes it stop and wait.', ...I('The research classes AGVs with ground mobile robots; this AGV is an illustration.'), componentIds: ['wheel-encoder'], glossaryIds: ['agv'], sim: 'fac', frame: 4 }),
    n({ id: F.agvPath, name: 'AGV guide tape', parentId: F.logistics, kind: 'practice', zoneId: F.logistics, category: 'Pathway', does: 'The magnetic tape the AGV guide sensor follows.', ...G(GENERIC), sim: 'fac', frame: 18 }),
    n({ id: F.agvCharger, name: 'AGV charging contacts', parentId: F.logistics, kind: 'equipment', zoneId: F.logistics, category: 'Charging station', does: 'Floor contacts at the rack station that charge the AGV while it waits.', ...G(GENERIC), sim: 'fac', frame: 3 }),
    n({ id: F.transfer, name: 'Line-side transfer stand', parentId: F.logistics, kind: 'equipment', zoneId: F.logistics, category: 'Transfer point', does: 'Where parts delivered at line side are put onto the conveyor infeed. Shown for the material flow only; the transfer itself is not simulated.', ...G(GENERIC), frame: 3 }),
    n({ id: F.logisticsPaths, name: 'Logistics pathways', parentId: F.logistics, kind: 'practice', zoneId: F.logistics, category: 'Pathway', does: 'Marked transport lanes for mobile robots and the material flow to the line.', ...G(GENERIC), frame: 20 }),

    /* ---------------- Zone 3: engineering bay ---------------- */
    n({ id: F.engineering, name: 'Engineering bay', parentId: F.factory, kind: 'zone', zoneId: F.engineering, category: 'Zone', does: 'Where programs are written and simulated, cabinets and sub-assemblies are built and tested, and equipment is maintained.', ...V('Zone 3 of the research §7 digital factory: workbench, cabinet room, test cell and workstations.'), frame: 18 }),
    n({ id: F.workbenchArea, name: 'Workbench', parentId: F.engineering, kind: 'area', zoneId: F.engineering, areaId: 'area-workbench', category: 'Area', does: 'Maintenance and repair bench with components laid out for inspection, a lockout station and spare parts.', ...V('Named in research §7.'), frame: 7 }),
    n({ id: F.bench, name: 'Inspection workbench', parentId: F.workbenchArea, kind: 'equipment', zoneId: F.engineering, areaId: 'area-workbench', category: 'Workbench', does: 'A bench with a servo motor, a strain-wave gear set, an encoder, bearings, sensors and tools.', ...I('The research names the workbench but not what is on it.'), objectId: 'obj-maintenance-bay', sim: 'fac', frame: 3.5 }),
    n({ id: F.benchGear, name: 'Strain-wave gear set (cut away)', parentId: F.bench, kind: 'assembly', zoneId: F.engineering, areaId: 'area-workbench', category: 'Reducer', does: 'Turn the input and watch it work: the elliptical wave generator turns fast, the flexspline turns slowly the other way, the circular spline stays fixed.', ...G('How a strain-wave gear works is general engineering knowledge; the ratio is a Practice simulation value.'), componentIds: ['harmonic-drive'], glossaryIds: ['strain-wave-gear'], sim: 'fac', frame: 1 }),
    n({ id: F.benchEncoder, name: 'Encoder code disc and read head', parentId: F.bench, kind: 'component', zoneId: F.engineering, areaId: 'area-workbench', category: 'Sensor', does: 'The code disc is on the same input shaft as the wave generator; the counter on the bench reads its angle.', ...G(GENERIC), componentIds: ['absolute-encoder'], glossaryIds: ['encoder'], sim: 'fac', frame: 1 }),
    n({ id: F.benchBearings, name: 'Bearings', parentId: F.bench, kind: 'component', zoneId: F.engineering, areaId: 'area-workbench', category: 'Mechanical', does: 'Spare ball bearings for inspection.', ...G(GENERIC), componentIds: ['rolling-bearing'], frame: 1 }),
    n({ id: F.benchTools, name: 'Hand tools', parentId: F.bench, kind: 'component', zoneId: F.engineering, areaId: 'area-workbench', category: 'Tools', does: 'Torque wrench, screwdriver and hex keys used for joint and motor work.', ...G(GENERIC), frame: 1.2 }),
    n({ id: F.benchMeter, name: 'Multimeter', parentId: F.bench, kind: 'component', zoneId: F.engineering, areaId: 'area-workbench', category: 'Measurement', does: 'Measures voltage, current and resistance during electrical checks.', ...G(GENERIC), frame: 1 }),
    n({ id: F.benchSensors, name: 'Industrial sensors (photoelectric and inductive)', parentId: F.bench, kind: 'component', zoneId: F.engineering, areaId: 'area-workbench', category: 'Sensor', does: 'Sensors set out for wiring and testing.', ...G(GENERIC), componentIds: ['photoelectric-sensor', 'inductive-proximity-sensor'], frame: 1 }),
    n({ id: F.loto, name: 'Lockout/tagout station', parentId: F.workbenchArea, kind: 'equipment', zoneId: F.engineering, areaId: 'area-workbench', category: 'Safety', does: 'Padlocks and tags used to isolate energy before maintenance.', ...I('The research lists a maintenance bay and LOTO station; placing them at the workbench is an inference.'), objectId: 'obj-maintenance-bay', glossaryIds: ['lockout-tagout'], frame: 2.5 }),
    n({ id: F.spares, name: 'Spare parts shelf', parentId: F.workbenchArea, kind: 'equipment', zoneId: F.engineering, areaId: 'area-workbench', category: 'Storage', does: 'Spare motors, encoders and modules for repairs.', ...I('Listed in the research object table (maintenance bay, spare parts).'), objectId: 'obj-maintenance-bay', frame: 3 }),
    n({ id: F.cmms, name: 'CMMS terminal', parentId: F.workbenchArea, kind: 'equipment', zoneId: F.engineering, areaId: 'area-workbench', category: 'Maintenance system', does: 'Shows the maintenance work orders raised from faults in the factory.', ...I('Listed in the research object table (CMMS terminal); placing it here is an inference.'), objectId: 'obj-maintenance-bay', screenId: 'cmms', frame: 2 }),
    n({ id: F.cabinetRoom, name: 'Cabinet room', parentId: F.engineering, kind: 'area', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Area', does: 'Where control cabinets are built and inspected.', ...V('Named in research §7.'), frame: 7 }),
    n({ id: F.cabinet, name: 'Electrical control cabinet', parentId: F.cabinetRoom, kind: 'equipment', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Control cabinet', does: 'Open the door to explore the equipment inside. The door can be opened only with the main switch off.', ...I('The research lists an electrical cabinet; placing it in the cabinet room is an inference.'), objectId: 'obj-electrical-cabinet', componentIds: ['circuit-breaker', 'power-supply-24v', 'contactor', 'main-disconnect'], sim: 'fac', frame: 3.5 }),
    n({ id: F.cabDoor, name: 'Cabinet door', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Enclosure', does: 'Hinged door. Its handle is interlocked with the main switch.', ...G(GENERIC), sim: 'fac', frame: 2.5 }),
    n({ id: F.cabMain, name: 'Main disconnect switch', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Power', does: 'Switches the whole cabinet on and off; it must be off before the door opens.', ...V(TABLE + ' (electrical cabinet: breakers, PSUs, contactors, terminals).'), componentIds: ['main-disconnect'], sim: 'fac', frame: 1.5 }),
    n({ id: F.cabBreakers, name: 'Circuit breakers and contactors', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Power', does: 'Protect each circuit from overcurrent and switch the motor power.', ...V(TABLE), componentIds: ['circuit-breaker', 'contactor'], sim: 'fac', frame: 1.5 }),
    n({ id: F.cabPsu, name: '24 V power supply', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Power', does: 'Turns mains into 24 V DC for the PLC, I/O and sensors. Its LED is lit while it is on.', ...V(TABLE), componentIds: ['power-supply-24v'], sim: 'fac', frame: 1.2 }),
    n({ id: F.cabCpu, name: 'PLC CPU', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Controller', does: 'Runs the control program. RUN LED lit while the cabinet is on.', ...I('A PLC CPU in this cabinet is an inference.'), componentIds: ['plc'], glossaryIds: ['plc'], sim: 'fac', frame: 1.2 }),
    n({ id: F.cabIo, name: 'I/O modules', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Input/output', does: 'Digital and analogue input and output modules wired to the field devices.', ...I('I/O modules in this cabinet are an inference.'), componentIds: ['digital-io-module', 'analog-io-module'], glossaryIds: ['input-output'], sim: 'fac', frame: 1.2 }),
    n({ id: F.cabDrives, name: 'Servo drives', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Drive', does: 'Three servo drive modules on a common DC bus. Ready LEDs lit while the cabinet is on.', ...I('Servo drives in this cabinet are an inference.'), componentIds: ['servo-drive-amplifier'], glossaryIds: ['servo-drive'], sim: 'fac', frame: 1.2 }),
    n({ id: F.cabSafety, name: 'Safety relay (safety board)', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Safety controller', does: 'Monitors the emergency stop circuit and switches the safe outputs.', ...I('A safety relay in this cabinet is an inference.'), componentIds: ['safety-plc'], sim: 'fac', frame: 1.2 }),
    n({ id: F.cabComms, name: 'Communication module and Ethernet switch', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Network', does: 'Connects the PLC to the plant network. Activity LED blinks while the cabinet is on.', ...I('A communication module in this cabinet is an inference.'), componentIds: ['communication-module', 'industrial-ethernet-switch'], glossaryIds: ['industrial-ethernet'], sim: 'fac', frame: 1.2 }),
    n({ id: F.cabWiring, name: 'Wiring ducts and terminal blocks', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Wiring', does: 'Slotted ducts carry the wires; terminal blocks connect field wiring to the modules.', ...V(TABLE), sim: 'fac', frame: 1.5 }),
    n({ id: F.cabCooling, name: 'Cooling fan and filter', parentId: F.cabinet, kind: 'component', zoneId: F.engineering, areaId: 'area-cabinet-room', category: 'Cooling', does: 'Turns while the cabinet is on to keep the electronics within temperature.', ...G(GENERIC), sim: 'fac', frame: 1.2 }),
    n({ id: F.testCellArea, name: 'Test cell', parentId: F.engineering, kind: 'area', zoneId: F.engineering, areaId: 'area-test-cell', category: 'Area', does: 'A fenced cell for testing equipment before it goes to the line.', ...V('Named in research §7. The research object table has no row for the test cell.'), frame: 7 }),
    n({ id: F.testCell, name: 'Cobot contact-force test setup', parentId: F.testCellArea, kind: 'equipment', zoneId: F.engineering, areaId: 'area-test-cell', category: 'Test setup', does: 'A practice setup to see how the contact force of a cobot grows with its speed. It is an educational demonstration, not a validated test facility and not a collaborative-operation validation.', ...I('The research gives no test-cell contents; this setup is an inference.'), sim: 'tc', frame: 5 }),
    n({ id: F.testFixture, name: 'Test fixture', parentId: F.testCell, kind: 'component', zoneId: F.engineering, areaId: 'area-test-cell', category: 'Fixture', does: 'Rigid table that holds the measuring device in the robot path.', ...G(GENERIC), frame: 2 }),
    n({ id: F.forceGauge, name: 'Force measuring device (practice)', parentId: F.testCell, kind: 'component', zoneId: F.engineering, areaId: 'area-test-cell', category: 'Measurement', does: 'Stands where the practice hand is; the test reads the peak contact force the simulation computes.', ...G(GENERIC), sim: 'tc', frame: 1.5 }),
    n({ id: F.daq, name: 'Data acquisition unit', parentId: F.testCell, kind: 'component', zoneId: F.engineering, areaId: 'area-test-cell', category: 'Measurement', does: 'Records the measured force for the test report.', ...G(GENERIC), frame: 1.5 }),
    n({ id: F.testPc, name: 'Test control PC', parentId: F.testCell, kind: 'screen', zoneId: F.engineering, areaId: 'area-test-cell', category: 'Control interface', does: 'Runs the contact-force test and shows the results.', ...G(GENERIC), screenId: 'test-bench', sim: 'tc', frame: 2 }),
    n({ id: F.testFence, name: 'Test cell fence', parentId: F.testCell, kind: 'component', zoneId: F.engineering, areaId: 'area-test-cell', category: 'Safeguard', does: 'Keeps people out of the test area while a test runs.', ...G(GENERIC), frame: 5 }),
    n({ id: F.workstationsArea, name: 'Workstations', parentId: F.engineering, kind: 'area', zoneId: F.engineering, areaId: 'area-workstations', category: 'Area', does: 'Engineering desks for robot and PLC programming, design and simulation.', ...V('Named in research §7. The research object table lists the engineering laptop: PLC IDE, robot OLP, ROS 2 terminal, notebook.'), objectId: 'obj-engineering-laptop', frame: 7 }),
    n({ id: F.ws1, name: 'Robot programming workstation', parentId: F.workstationsArea, kind: 'equipment', zoneId: F.engineering, areaId: 'area-workstations', category: 'Workstation', does: 'Robot offline programming: the robot cell program and its waypoints.', ...I('The research lists a robot OLP on the engineering laptop.'), objectId: 'obj-engineering-laptop', frame: 2.5 }),
    n({ id: F.ws2, name: 'PLC programming workstation', parentId: F.workstationsArea, kind: 'equipment', zoneId: F.engineering, areaId: 'area-workstations', category: 'Workstation', does: 'PLC IDE: the conveyor ladder program, live.', ...I('The research lists a PLC IDE on the engineering laptop.'), objectId: 'obj-engineering-laptop', frame: 2.5 }),
    n({ id: F.ws3, name: 'Design and simulation workstation', parentId: F.workstationsArea, kind: 'equipment', zoneId: F.engineering, areaId: 'area-workstations', category: 'Workstation', does: 'Layout and design data, the simulation clock and diagnostics.', ...I('The research lists simulation and design tools for engineers; this desk is an inference.'), objectId: 'obj-engineering-laptop', frame: 2.5 }),
    n({ id: F.scrRobotProg, name: 'Screen: robot programming', parentId: F.ws1, kind: 'screen', zoneId: F.engineering, areaId: 'area-workstations', category: 'Engineering interface', does: 'The robot cell program, its waypoints and which one the robot is at now.', ...I('Robot OLP (research object table).'), screenId: 'robot-programming', sim: 'arm', frame: 1.5 }),
    n({ id: F.scrPlcProg, name: 'Screen: PLC programming', parentId: F.ws2, kind: 'screen', zoneId: F.engineering, areaId: 'area-workstations', category: 'Engineering interface', does: 'The conveyor ladder program from the Control Logic Lab with the live state of each variable.', ...I('PLC IDE (research object table).'), screenId: 'plc-programming', sim: 'plc', frame: 1.5 }),
    n({ id: F.scrCad, name: 'Screen: layout and design', parentId: F.ws3, kind: 'screen', zoneId: F.engineering, areaId: 'area-workstations', category: 'Engineering interface', does: 'The cell layout and the placements computed from the robot kinematics.', ...G(GENERIC), screenId: 'cad', frame: 1.5 }),
    n({ id: F.scrSim, name: 'Screen: simulation', parentId: F.ws3, kind: 'screen', zoneId: F.engineering, areaId: 'area-workstations', category: 'Engineering interface', does: 'The factory simulation clock and the state of every simulated machine.', ...G(GENERIC), screenId: 'simulation', frame: 1.5 }),
    n({ id: F.scrDiag, name: 'Screen: diagnostics', parentId: F.ws2, kind: 'screen', zoneId: F.engineering, areaId: 'area-workstations', category: 'Engineering interface', does: 'Active faults and the recent event log of every machine.', ...G(GENERIC), screenId: 'diagnostics', frame: 1.5 }),

    /* ---------------- Zone 4: control room ---------------- */
    n({ id: F.control, name: 'Control room', parentId: F.factory, kind: 'zone', zoneId: F.control, category: 'Zone', does: 'Monitors live states, counts and alarms, and releases orders.', ...V('Zone 4 of the research §7 digital factory, with HMI, SCADA, OEE dashboard, alarm list and the MES screen.'), objectId: 'obj-hmi-scada', frame: 18 }),
    n({ id: F.crDesk, name: 'Operator desk', parentId: F.control, kind: 'equipment', zoneId: F.control, category: 'Furniture', does: 'Desk and chairs facing the video wall.', ...G(GENERIC), frame: 5 }),
    n({ id: F.videoWall, name: 'Monitoring video wall', parentId: F.control, kind: 'equipment', zoneId: F.control, category: 'Monitoring', does: 'Seven screens. Select one to open it.', ...I('The research lists HMI, SCADA, OEE dashboard and alarm list; arranging them on a wall is an inference.'), objectId: 'obj-hmi-scada', glossaryIds: ['scada', 'hmi'], frame: 9 }),
    n({ id: F.crHmi, name: 'Control-room HMI', parentId: F.control, kind: 'screen', zoneId: F.control, category: 'HMI', does: 'Operator panel showing the robot cell state, with the same values as the cell HMI.', ...I('The research lists an HMI in the control room row.'), objectId: 'obj-hmi-scada', screenId: 'robot-status', componentIds: ['hmi-panel'], glossaryIds: ['hmi'], frame: 2 }),
    n({ id: F.scrScada, name: 'Screen: SCADA overview', parentId: F.videoWall, kind: 'screen', zoneId: F.control, category: 'Monitoring', does: 'The state of every machine in the factory at a glance.', ...V('SCADA is listed in the research control room row.'), objectId: 'obj-hmi-scada', screenId: 'scada', glossaryIds: ['scada'], frame: 3 }),
    n({ id: F.scrAlarms, name: 'Screen: alarm list', parentId: F.videoWall, kind: 'screen', zoneId: F.control, category: 'Monitoring', does: 'Active alarms from every machine.', ...V('The alarm list is in the research control room row.'), objectId: 'obj-hmi-scada', screenId: 'alarms', frame: 3 }),
    n({ id: F.scrRobots, name: 'Screen: robot status', parentId: F.videoWall, kind: 'screen', zoneId: F.control, category: 'Monitoring', does: 'Mode, motion, cycles and faults of the robot arm, cobots and mobile robots.', ...I('Robot status is an inference from the research control room row.'), screenId: 'robot-status', frame: 3 }),
    n({ id: F.scrPlc, name: 'Screen: PLC monitoring', parentId: F.videoWall, kind: 'screen', zoneId: F.control, category: 'Monitoring', does: 'The PLC mode and its live inputs and outputs.', ...I('PLC monitoring is an inference from the research control room row.'), screenId: 'plc-monitor', frame: 3 }),
    n({ id: F.scrProduction, name: 'Screen: production', parentId: F.videoWall, kind: 'screen', zoneId: F.control, category: 'Monitoring', does: 'Counts from the simulation: parts fed, inspected, picked and placed, and AMR deliveries.', ...V('Production counts are a research data output of the line.'), screenId: 'production', glossaryIds: ['oee'], frame: 3 }),
    n({ id: F.scrNetwork, name: 'Screen: network', parentId: F.videoWall, kind: 'screen', zoneId: F.control, category: 'Monitoring', does: 'Which devices are reachable on the practice network.', ...I('The research object table lists the industrial network with a topology overlay.'), objectId: 'obj-network', screenId: 'network', glossaryIds: ['industrial-ethernet'], frame: 3 }),
    n({ id: F.scrMes, name: 'Screen: MES (orders, counts, quality)', parentId: F.videoWall, kind: 'screen', zoneId: F.control, category: 'Control interface', does: 'A practice production order with its count and the inspection record.', ...V('The research object table: Control room / MES screen showing orders, counts and quality.'), sceneGraphId: 'sg-mes-screen', objectId: 'obj-mes-screen', screenId: 'mes', glossaryIds: ['mes'], frame: 3 }),
];
