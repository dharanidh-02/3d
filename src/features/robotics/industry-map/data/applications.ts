/**
 * Task 2 Industry Map: industrial applications.
 *
 * Application classes and codes are the IFR industrial robot application classes in research
 * §2.6.8 [Fact]. Mobile material transport is not an IFR industrial class; it comes from the
 * research AMR intralogistics process (§9.3 P5). Links to industries, families, machines and
 * systems are Inferred from Features 1–2. No application is presented as a specific
 * manufacturer's deployment.
 */

import type { IndustrialApplication } from '../schemas/explorer';
import { SRC, inferred, research, verified } from './explorerSources';

const IFR = SRC.applications;

export const INDUSTRIAL_APPLICATIONS: IndustrialApplication[] = [
    {
        id: 'app-machine-tending', name: 'Machine tending', ifrCodes: ['110', '111', '112', '113', '114', '115'], ifrClass: 'Handling operations / machine tending',
        description: verified('Loading and unloading machines: metal casting, plastic moulding, stamping/forging/bending and machine tools.', IFR),
        industryIds: ['automotive-manufacturing', 'metal-fabrication', 'general-manufacturing'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['articulated-robots', 'cartesian-robots', 'power-and-force-limiting'],
        machineIds: ['M1', 'M2', 'M12'], componentIds: ['parallel-gripper', 'robot-controller', 'safety-laser-scanner'], systemIds: ['cobot-machine-tending-workstation'],
        operationalRequirements: inferred(['Cycle time matched to the machine', 'Interlocked machine door and robot handshake signals'], research('§2.6.2', 12)),
        safetyConsiderations: verified(['Collaborative methods (PFL, SSM) or fenced cell with interlocked guards', 'Risk assessment per ISO 12100'], SRC.safetyCategories),
        learningPathIds: ['path-industrial-robotics', 'path-robotics-fundamentals'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-inspection-testing', name: 'Measurement, inspection and testing', ifrCodes: ['116'], ifrClass: 'Handling operations / machine tending',
        description: verified('Measurement, inspection and testing handled by robots (IFR subclass 116).', IFR),
        industryIds: ['electronics-manufacturing', 'automotive-manufacturing', 'food-and-beverage'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['scara-robots', 'delta-parallel-robots', 'articulated-robots'],
        machineIds: ['M9', 'M3'], componentIds: ['2d-camera', '3d-camera', 'industrial-lighting', 'vision-controller'], systemIds: ['vision-based-inspection-system'],
        operationalRequirements: verified(['Controlled lighting and calibration', 'False accept and false reject rates tracked as inspection quality'], research('§2.6.13', 17)),
        safetyConsiderations: inferred(['Guarded robot cell; high-intensity lighting exposure'], SRC.objectTable),
        learningPathIds: ['path-physical-ai', 'path-industrial-automation'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-palletising', name: 'Palletising', ifrCodes: ['117'], ifrClass: 'Handling operations / machine tending',
        description: verified('Stacking cases onto pallets in a pattern (IFR subclass 117).', IFR),
        industryIds: ['food-and-beverage', 'warehousing-and-logistics', 'general-manufacturing'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['articulated-robots', 'cartesian-robots', 'gantry-robots'],
        machineIds: ['M14', 'M1', 'M11'], componentIds: ['vacuum-gripper', 'conveyor', 'photoelectric-sensor', 'light-curtain'], systemIds: ['industrial-palletising-system'],
        operationalRequirements: verified(['Payload including gripper within robot rating', 'Reach covers the pallet pattern', 'Picks per minute meet throughput'], research('§14', 83)),
        safetyConsiderations: inferred(['Light curtains or scanners at pallet exchange', 'Dropped-case hazard'], research('§3.5.3 (M14)', 28)),
        learningPathIds: ['path-industrial-robotics', 'path-industrial-automation'], zoneIds: ['zone-production-line'], sources: [IFR, research('§14', 83)],
    },
    {
        id: 'app-packaging-picking-placing', name: 'Packaging, picking and placing', ifrCodes: ['118'], ifrClass: 'Handling operations / machine tending',
        description: verified('Packaging and pick-and-place operations (IFR subclass 118).', IFR),
        industryIds: ['food-and-beverage', 'pharmaceuticals-and-laboratories', 'electronics-manufacturing'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['delta-parallel-robots', 'scara-robots'],
        machineIds: ['M3', 'M9', 'M11'], componentIds: ['vacuum-gripper', '2d-camera', 'conveyor'], systemIds: ['robotic-pick-and-place-system', 'robotic-packaging-system'],
        operationalRequirements: verified(['Very high speed (delta) or fast planar pick-and-place (SCARA)'], SRC.structure),
        safetyConsiderations: inferred(['Guarded high-speed cell'], SRC.structure),
        learningPathIds: ['path-industrial-robotics', 'path-physical-ai'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-material-handling', name: 'Material handling', ifrCodes: ['119'], ifrClass: 'Handling operations / machine tending',
        description: verified('Material handling not elsewhere classified (IFR subclass 119).', IFR),
        industryIds: ['general-manufacturing', 'automotive-manufacturing', 'warehousing-and-logistics'],
        robotFamilyIds: ['family-industrial-manufacturing', 'family-ground-mobile'], classificationIds: ['articulated-robots', 'mobile-manipulators'],
        machineIds: ['M1', 'M2', 'M12'], componentIds: ['parallel-gripper', 'vacuum-gripper', 'robot-controller'], systemIds: ['conveyor-based-sorting-system'],
        operationalRequirements: inferred(['Gripper matched to part geometry and mass'], SRC.eoat),
        safetyConsiderations: inferred(['Payload setting must match the real load (verified failure: wrong payload configuration)'], research('§10', 76)),
        learningPathIds: ['path-robotics-fundamentals', 'path-industrial-robotics'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-arc-welding', name: 'Arc welding', ifrCodes: ['161'], ifrClass: 'Welding and soldering',
        description: verified('Robotic arc welding (IFR subclass 161).', IFR),
        industryIds: ['automotive-manufacturing', 'metal-fabrication'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['articulated-robots'],
        machineIds: ['M10'], componentIds: ['welding-torch', 'robot-controller'], systemIds: ['automotive-robotic-welding-cell'],
        operationalRequirements: verified(['Accurate TCP; weld seam tracking'], SRC.sensing, SRC.structure),
        safetyConsiderations: inferred(['Fenced cell with interlocked doors', 'Arc light and fume hazards'], research('§3.5.3 (M10)', 27)),
        learningPathIds: ['path-industrial-robotics'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-spot-welding', name: 'Spot welding', ifrCodes: ['162'], ifrClass: 'Welding and soldering',
        description: verified('Robotic spot welding (IFR subclass 162).', IFR),
        industryIds: ['automotive-manufacturing'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['articulated-robots'],
        machineIds: ['M1'], componentIds: ['robot-controller'], systemIds: ['automotive-robotic-welding-cell'],
        operationalRequirements: verified(['Spot-weld gun as process tool'], SRC.eoat),
        safetyConsiderations: inferred(['Fenced cell with interlocked guards'], SRC.safetyCategories),
        learningPathIds: ['path-industrial-robotics'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-painting', name: 'Painting and enamelling', ifrCodes: ['171'], ifrClass: 'Dispensing',
        description: verified('Painting and enamelling (IFR subclass 171).', IFR),
        industryIds: ['automotive-manufacturing'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['articulated-robots'],
        machineIds: ['M1'], componentIds: ['dispensing-tool'], systemIds: [],
        operationalRequirements: verified(['Spray gun as process tool'], SRC.eoat),
        safetyConsiderations: inferred(['Enclosed booth; flammable atmosphere considerations'], SRC.eoat),
        learningPathIds: ['path-industrial-robotics'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-adhesive-sealing', name: 'Adhesive and sealing', ifrCodes: ['172'], ifrClass: 'Dispensing',
        description: verified('Applying adhesive and sealant (IFR subclass 172).', IFR),
        industryIds: ['automotive-manufacturing', 'electronics-manufacturing'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['articulated-robots', 'cartesian-robots'],
        machineIds: ['M1', 'M3'], componentIds: ['dispensing-tool'], systemIds: [],
        operationalRequirements: verified(['Dispensing valve as process tool; bead quality as process quality'], SRC.eoat, research('§2.6.13', 17)),
        safetyConsiderations: inferred(['Guarded cell'], SRC.safetyCategories),
        learningPathIds: ['path-industrial-robotics'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-machining-finishing', name: 'Cutting, grinding, deburring and polishing', ifrCodes: ['191', '192', '193'], ifrClass: 'Processing',
        description: verified('Laser, water-jet and mechanical cutting, grinding, deburring, milling and polishing (IFR class 190).', IFR),
        industryIds: ['metal-fabrication', 'aerospace'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['articulated-robots'],
        machineIds: ['M1', 'M13'], componentIds: ['spindle-tool', 'force-torque-sensor'], systemIds: [],
        operationalRequirements: verified(['Spindle or laser head as process tool; force/torque sensing on the tool'], SRC.eoat),
        safetyConsiderations: inferred(['Guarded cell; flying debris'], SRC.eoat),
        learningPathIds: ['path-industrial-robotics'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-assembly', name: 'Assembling', ifrCodes: ['201'], ifrClass: 'Assembling and disassembling',
        description: verified('Robotic assembly (IFR subclass 201).', IFR),
        industryIds: ['electronics-manufacturing', 'automotive-manufacturing', 'aerospace'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['scara-robots', 'power-and-force-limiting', 'dual-arm-robots'],
        machineIds: ['M2', 'M3', 'M12', 'M13'], componentIds: ['parallel-gripper', 'force-torque-sensor', 'screwdriver-tool'], systemIds: ['automated-assembly-line'],
        operationalRequirements: verified(['Electronics assembly and small parts suit SCARA; assembly R&D suits dual-arm robots'], SRC.structure),
        safetyConsiderations: verified(['Collaborative contact checked by force/pressure measurement against body-region limits (ISO/TS 15066)'], research('§2.6.12', 17, 'fact')),
        learningPathIds: ['path-industrial-robotics', 'path-industrial-automation'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-disassembly', name: 'Disassembling', ifrCodes: ['203'], ifrClass: 'Assembling and disassembling',
        description: verified('Robotic disassembly (IFR subclass 203).', IFR),
        industryIds: ['general-manufacturing'],
        robotFamilyIds: ['family-industrial-manufacturing'], classificationIds: ['articulated-robots'],
        machineIds: ['M1'], componentIds: ['screwdriver-tool'], systemIds: [],
        operationalRequirements: inferred(['Process tools such as screwdrivers'], SRC.eoat),
        safetyConsiderations: inferred(['Guarded cell'], SRC.safetyCategories),
        learningPathIds: ['path-industrial-robotics'], zoneIds: ['zone-production-line'], sources: [IFR],
    },
    {
        id: 'app-mobile-material-transport', name: 'Mobile material transport (AMR intralogistics)', ifrCodes: [], ifrClass: null,
        description: verified('Transport orders assigned to AMRs that drive, dock, transfer loads at line side, return and charge.', SRC.intralogistics),
        industryIds: ['warehousing-and-logistics', 'automotive-manufacturing', 'healthcare-and-medical-automation'],
        robotFamilyIds: ['family-ground-mobile'], classificationIds: ['amr', 'agv', 'autonomous-forklifts'],
        machineIds: ['M4', 'M5', 'M7'], componentIds: ['lidar', 'fleet-manager', 'battery-and-bms', 'charging-dock', 'safety-laser-scanner'], systemIds: ['amr-warehouse-fleet'],
        operationalRequirements: verified(['Speeds per zone', 'Mission logic', 'Battery thresholds', 'On-time delivery with no zone violations'], SRC.intralogistics),
        safetyConsiderations: verified(['ISO 3691-4 and ANSI/A3 R15.08 for mobile robots', 'Protective fields stay active'], SRC.standards),
        learningPathIds: ['path-mobile-robotics'], zoneIds: ['zone-logistics-area', 'zone-production-line'], sources: [SRC.intralogistics],
    },
];
