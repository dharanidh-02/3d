import type { ComponentRecord, ComponentFamily } from '../../knowledge/schemas/types';
import { COMPONENTS as F1_COMPONENTS } from '../../knowledge/components/index';
import type { ExplorerComponentRecord } from '../schemas/types';
import { COMPONENT_CATEGORIES } from './categories';
import { RESEARCH_NAMED_COMPONENTS } from './researchNamedComponents';

const DOC_MAIN = 'Sector Research — Robotics, Physical AI & Industrial Automation';

/** Map componentId -> categoryId from COMPONENT_CATEGORIES */
const CATEGORY_BY_COMPONENT = new Map<string, string>();
for (const cat of COMPONENT_CATEGORIES) {
    for (const compId of cat.componentIds) {
        CATEGORY_BY_COMPONENT.set(compId, cat.id);
    }
}

const ALTERNATIVE_NAMES: Record<string, string[]> = {
    'servo-motor': ['AC Servo Motor', 'PMSM Servo Motor'],
    'harmonic-drive': ['Strain-Wave Gear', 'Strain-Wave Reducer'],
    'cycloidal-rv-reducer': ['RV Reducer', 'Cycloidal Gearbox'],
    'photoelectric-sensor': ['Photo-eye', 'Optical Presence Sensor'],
    'battery-and-bms': ['Robot Battery', 'Battery Management System', 'BMS'],
    'emergency-stop': ['E-Stop', 'Emergency Stop Pushbutton'],
    'safety-interlock': ['Guard Door Switch', 'Interlocked Door Switch'],
    'automatic-tool-changer': ['ATC', 'Quick-Change Wrist Coupling'],
    'servo-drive-amplifier': ['Servo Drive', 'Servo Amplifier'],
    'mobile-robot-controller': ['Navigation PC', 'AMR Autonomy Computer'],
};

/** 7 Additional research-backed / proposed extension components from Feature 3 §4 */
const EXTENSION_BASE_COMPONENTS: ComponentRecord[] = [
    {
        id: 'ball-screw',
        identity: {
            id: 'ball-screw',
            name: 'Ball Screw',
            category: 'manipulator-and-motion',
            description: 'High-efficiency recirculating ball leadscrew converting rotary servo motion into precise linear translation.',
        },
        purpose: {
            whyItExists: 'SCARA Z-quills, Cartesian/gantry axes, and electric linear actuators require low-friction, low-backlash rotary-to-linear conversion.',
            mainFunctions: ['Convert rotary motor torque into axial thrust', 'Provide repeatable linear positioning'],
            industrialApplications: ['SCARA Z-spline (M3)', 'Cartesian/gantry axes', 'Electric press/linear stages'],
        },
        workingPrinciple: {
            operatingMechanism: 'Hardened steel balls recirculate inside helical grooves between a threaded screw shaft and nut.',
            internalOperation: 'Rolling contact reduces sliding friction dramatically compared to acme leadscrews.',
            technicalPrinciples: ['Lead pitch (mm/rev) linear scaling', 'Preloaded double-nut backlash elimination'],
        },
        technicalInformation: {
            specifications: ['Ground or rolled precision ball screw', 'Lead pitch & dynamic load rating: Public information insufficient to verify this detail.'],
            operatingParameters: ['Linear speed (mm/s)', 'Axial thrust (N)', 'Screw critical RPM'],
            inputSignals: ['Rotary shaft torque from servo/stepper motor'],
            outputSignals: ['Linear nut translation'],
        },
        connections: {
            parentSubsystemIds: ['manipulator-and-mechanical-structure'],
            compatibleMachineIds: ['M3'],
            connectedComponentIds: ['servo-motor', 'stepper-motor', 'mechanical-couplings'],
            interfaces: ['Coupling hub', 'Angular-contact support bearings', 'Nut flange'],
        },
        engineeringKnowledge: {
            selectionConsiderations: ['Critical whirling speed for long spans', 'Preload class vs friction heat'],
            advantages: ['High mechanical efficiency (~90%)', 'Low backlash with preloaded nut'],
            limitations: ['Exposed screw threads require bellows/covers against dust and weld spatter'],
            integrationConsiderations: ['Align support bearings accurately to avoid binding'],
        },
        failureKnowledge: {
            commonFailures: ['Ball track brinelling', 'Dry lubrication wear', 'Backlash growth'],
            symptoms: ['Rough axial motion', 'Metallic grinding', 'Position repeatability loss'],
            possibleCauses: ['Missed lubrication', 'Overload impact'],
            diagnosticMethods: ['Measure axial lost motion with dial indicator'],
            maintenanceConsiderations: ['Re-lubricate ball nut per OEM schedule and inspect wiper seals'],
            failureIds: ['gearbox-wear-backlash'],
        },
        learningInformation: {
            whatToUnderstand: ['How screw lead pitch trades linear speed for axial thrust'],
            whatToObserve: ['Ball recirculation return tube and preload nut'],
            whatToInvestigate: ['Why vertical ball-screw axes need holding brakes'],
            practicalEngineeringActivities: ['Calculate linear speed and thrust from motor RPM, torque, and screw lead'],
        },
        relatedRoleIds: ['mechanical-design-engineer', 'robotics-automation-technician'],
        sources: [{ documentName: DOC_MAIN, section: '§2.6.3, §3.5.1', page: 13, evidenceType: 'finding' }],
    },
    {
        id: 'linear-actuator',
        identity: {
            id: 'linear-actuator',
            name: 'Linear Actuator (Electric Rod/Belt)',
            category: 'manipulator-and-motion',
            description: 'Packaged electric linear slide or rod actuator combining guide rails, ball-screw or belt drive, and motor mount.',
        },
        purpose: {
            whyItExists: 'Provides ready-to-bolt programmable linear motion for 7th-axis robot tracks, gantries, and electric press/feeder axes.',
            mainFunctions: ['Provide guided linear stroke', 'Replace pneumatic cylinders where mid-stroke positioning is required'],
            industrialApplications: ['7th-axis robot transfer tracks (M1)', 'Cartesian/gantry axes', 'Precision feeders'],
        },
        workingPrinciple: {
            operatingMechanism: 'A servo or stepper motor drives an internal ball-screw or timing belt riding on linear profile rails.',
            internalOperation: 'End-of-travel limit/home sensors and optional holding brakes bound travel safely.',
            technicalPrinciples: ['Belt-driven (high speed, long stroke) vs ball-screw (high thrust, high precision)'],
        },
        technicalInformation: {
            specifications: ['Belt or ball-screw electric linear module', 'Stroke & thrust rating: Public information insufficient to verify this detail.'],
            operatingParameters: ['Stroke length (mm)', 'Max speed & acceleration', 'Repeatability'],
            inputSignals: ['Motor drive power', 'Home/limit switch inputs'],
            outputSignals: ['Guided linear carriage/rod motion'],
        },
        connections: {
            parentSubsystemIds: ['actuation-and-drive-systems'],
            compatibleMachineIds: ['M1', 'M3'],
            connectedComponentIds: ['servo-motor', 'ball-screw', 'servo-drive-amplifier', 'proximity-sensor'],
            interfaces: ['Motor adapter flange', 'Carriage T-slot mounting plate'],
        },
        engineeringKnowledge: {
            selectionConsiderations: ['Moment loads (pitch/roll/yaw) on linear bearing carriage'],
            advantages: ['Programmable multi-point positioning and quiet operation vs pneumatics'],
            limitations: ['Higher upfront cost than pneumatic cylinders'],
            integrationConsiderations: ['Configure hardware over-travel limit switches outside software soft-limits'],
        },
        failureKnowledge: {
            commonFailures: ['Belt stretch/wear', 'Linear rail contamination'],
            symptoms: ['Tracking error', 'Squealing guide carriage'],
            possibleCauses: ['Debris under rail wipers', 'Loose belt tension'],
            diagnosticMethods: ['Inspect belt tension and rail lubrication film'],
            maintenanceConsiderations: ['Lubricate linear rail carriages and inspect belt teeth'],
            failureIds: ['gearbox-wear-backlash'],
        },
        learningInformation: {
            whatToUnderstand: ['When to choose belt-driven vs ball-screw linear actuators'],
            whatToObserve: ['Carriage moment load limits and limit switch placement'],
            whatToInvestigate: ['Why 7th-axis tracks extend articulated robot reach without a larger arm'],
            practicalEngineeringActivities: ['Select belt vs ball-screw actuator for a 2 m transfer track'],
        },
        relatedRoleIds: ['mechanical-design-engineer', 'automation-plc-engineer'],
        sources: [{ documentName: DOC_MAIN, section: '§2.6.3, §2.6.4', page: 13, evidenceType: 'finding' }],
    },
    {
        id: 'industrial-ethernet-switch',
        identity: {
            id: 'industrial-ethernet-switch',
            name: 'Industrial Ethernet Switch',
            category: 'automation-and-material-flow',
            description: 'Managed DIN-rail industrial switch carrying deterministic real-time fieldbus, safety bus, and non-real-time HMI/MES traffic.',
        },
        purpose: {
            whyItExists: 'Robot cells rely on Ethernet-based fieldbuses (PROFINET, EtherNet/IP, EtherCAT) and OPC UA/MES links that need deterministic, diagnosable switching.',
            mainFunctions: ['Forward real-time control and safety frames', 'Isolate traffic via VLANs and QoS', 'Report port link status and error counters'],
            industrialApplications: ['All networked robot cells (M1, M6, M14)', 'Plant OT backbones'],
        },
        workingPrinciple: {
            operatingMechanism: 'Stores-and-forwards or cut-through switches Ethernet frames across 24 V DC hardened ports with VLAN/QoS prioritisation.',
            internalOperation: 'Managed diagnostics (SNMP, PROFINET DCP/LLDP) expose port CRC errors, link drops, and topology maps.',
            technicalPrinciples: ['IEEE 802.1Q VLANs & QoS priority', 'LLDP neighbourhood topology discovery'],
        },
        technicalInformation: {
            specifications: ['24 V DC redundant power input', 'DIN-rail IP20/IP30', 'Port count & SFP uplinks: Public information insufficient to verify this detail.'],
            operatingParameters: ['Port link speed (100M/1G)', 'Packet error/drop counters', 'VLAN IDs'],
            inputSignals: ['Ethernet frames from PLC, robot, drives, vision, HMI'],
            outputSignals: ['Switched Ethernet frames', 'Port diagnostics / SNMP traps'],
        },
        connections: {
            parentSubsystemIds: ['communication-and-industrial-networks'],
            compatibleMachineIds: ['M1', 'M2', 'M6', 'M9', 'M14'],
            connectedComponentIds: ['plc', 'pac', 'robot-controller', 'hmi-panel', '2d-camera', 'remote-io'],
            interfaces: ['RJ45 / M12 X-coded / SFP fiber ports', '24 V DC power'],
        },
        engineeringKnowledge: {
            selectionConsiderations: ['Managed vs unmanaged (managed required for PROFINET/diagnostics/VLANs)', 'Never use office switches in control cabinets'],
            advantages: ['Per-port fault isolation and topology visibility'],
            limitations: ['Misconfigured VLANs or broadcast storms can drop fieldbus watchdogs'],
            integrationConsiderations: ['Disable unused switch ports per IEC 62443 OT cybersecurity'],
        },
        failureKnowledge: {
            commonFailures: ['Link loss on damaged patch cable', 'Broadcast storm', 'Duplicate IP / misnamed device'],
            symptoms: ['Fieldbus watchdog timeout', 'Intermittent device offline'],
            possibleCauses: ['Unshielded cable near VFD', 'Accidental network loop without RSTP'],
            diagnosticMethods: ['Inspect port link LEDs, CRC error counters, and Wireshark packet capture'],
            maintenanceConsiderations: ['Verify redundant 24 V supply LEDs and strain-relieved patch cables'],
            failureIds: ['network-loss'],
        },
        learningInformation: {
            whatToUnderstand: ['Why managed switches and VLANs are critical in OT cells'],
            whatToObserve: ['Port link LEDs and CRC/drop counters during a cable fault'],
            whatToInvestigate: ['How an accidental Ethernet loop causes a broadcast storm'],
            practicalEngineeringActivities: ['Isolate a link-loss fault and configure a cell VLAN'],
        },
        relatedRoleIds: ['integration-engineer', 'ot-cybersecurity-engineer', 'automation-plc-engineer'],
        sources: [{ documentName: DOC_MAIN, section: '§3.3', page: 21, evidenceType: 'finding' }],
    },
    {
        id: 'vision-controller',
        identity: {
            id: 'vision-controller',
            name: 'Vision Controller (Industrial Vision PC)',
            category: 'perception-and-vision',
            description: 'Dedicated industrial fanless PC or embedded vision processor executing 2D/3D image processing, calibration, and robot comms.',
        },
        purpose: {
            whyItExists: 'Multi-camera inspection and 3D point-cloud bin picking exceed smart-camera CPU budgets and require dedicated GPU/CPU compute.',
            mainFunctions: ['Acquire images/point clouds from GigE/USB3 cameras', 'Run OpenCV/Open3D/DL inference', 'Send poses and pass/fail over Ethernet'],
            industrialApplications: ['3D bin picking (M9)', 'Multi-camera inspection lines'],
        },
        workingPrinciple: {
            operatingMechanism: 'Captures raw frames over GigE Vision / GenICam, executes calibrated vision pipelines, and outputs results to robot/PLC.',
            internalOperation: 'Manages inspection recipes, image archiving for traceability, and strobe timing.',
            technicalPrinciples: ['GenICam / GigE Vision acquisition', 'Deterministic trigger-to-result latency'],
        },
        technicalInformation: {
            specifications: ['Industrial fanless IPC', 'CPU/GPU & RAM: Public information insufficient to verify this detail.'],
            operatingParameters: ['Processing time per part (ms)', 'Active recipe', 'Storage usage'],
            inputSignals: ['Camera GigE/USB3 streams', 'PLC trigger/recipe'],
            outputSignals: ['6-DOF poses / pass-fail', 'Archived inspection images'],
        },
        connections: {
            parentSubsystemIds: ['perception-and-vision'],
            compatibleMachineIds: ['M9', 'M3', 'M1'],
            connectedComponentIds: ['2d-camera', '3d-camera', 'industrial-lighting', 'robot-controller', 'plc'],
            interfaces: ['GigE PoE ports', 'PROFINET / EtherNet/IP / TCP socket'],
        },
        engineeringKnowledge: {
            selectionConsiderations: ['Image storage retention without filling SSD', 'Dedicated NIC for GigE cameras'],
            advantages: ['Supports multiple high-resolution 2D/3D cameras and deep-learning models'],
            limitations: ['Higher cost and OS maintenance than standalone smart cameras'],
            integrationConsiderations: ['Configure auto-purge on archived defect images'],
        },
        failureKnowledge: {
            commonFailures: ['Full disk halting logging', 'GigE packet drops', 'Inference timeout'],
            symptoms: ['Vision result timeout at PLC', 'Dropped camera frames'],
            possibleCauses: ['Jumbo frames not enabled on NIC', 'Unbounded image logging'],
            diagnosticMethods: ['Check GigE packet-loss stats and CPU/disk usage'],
            maintenanceConsiderations: ['Verify disk free space and back up calibrated vision jobs'],
            failureIds: ['vision-degradation', 'network-loss'],
        },
        learningInformation: {
            whatToUnderstand: ['When to use a smart camera vs a dedicated vision controller'],
            whatToObserve: ['Trigger-to-result cycle time vs conveyor speed'],
            whatToInvestigate: ['Why GigE Vision requires jumbo frames and dedicated NICs'],
            practicalEngineeringActivities: ['Trace a camera -> vision controller -> robot coordinate handshake'],
        },
        relatedRoleIds: ['perception-vision-engineer', 'integration-engineer'],
        sources: [{ documentName: DOC_MAIN, section: '§3.3, §3.5.1', page: 21, evidenceType: 'finding' }],
    },
    {
        id: 'safety-mat',
        identity: {
            id: 'safety-mat',
            name: 'Safety Mat',
            category: 'safety',
            description: 'Pressure-sensitive floor mat detecting human presence inside a hazard zone when stepped on.',
        },
        purpose: {
            whyItExists: 'Provides presence-sensing safeguarding in areas where overhead light curtains or scanners may be occluded by tooling or steam.',
            mainFunctions: ['Detect foot pressure above actuation threshold', 'Open dual-channel safety circuit on step-in'],
            industrialApplications: ['Legacy robot load zones', 'Presses and hazardous floor zones'],
        },
        workingPrinciple: {
            operatingMechanism: 'Stepping on the mat compresses internal conductive plates, shorting a monitored 4-wire loop that a safety relay detects.',
            internalOperation: '4-wire cross-monitoring detects both mat actuation and open-wire faults.',
            technicalPrinciples: ['4-wire monitored pressure-sensitive switch', 'ISO 13855 approach distance'],
        },
        technicalInformation: {
            specifications: ['4-wire cross-monitored mat', 'Actuation force (N): Public information insufficient to verify this detail.'],
            operatingParameters: ['Response time', 'Monitored loop resistance'],
            inputSignals: ['Human footstep pressure'],
            outputSignals: ['4-wire state to safety relay / safety PLC'],
        },
        connections: {
            parentSubsystemIds: ['safety-systems'],
            compatibleMachineIds: ['M1', 'M8'],
            connectedComponentIds: ['safety-relay', 'safety-plc'],
            interfaces: ['4-wire safety cable with perimeter trim'],
        },
        engineeringKnowledge: {
            selectionConsiderations: ['Must be anchored to floor so it cannot be slid out of position', 'Avoid heavy forklift traffic over mats'],
            advantages: ['Unaffected by optical dust, steam, or weld flash'],
            limitations: ['Mechanical wear from carts/heavy boots; harder to reconfigure than laser scanners'],
            integrationConsiderations: ['Require manual reset outside hazard zone after mat actuation'],
        },
        failureKnowledge: {
            commonFailures: ['Internal plate fatigue from heavy carts', 'Edge seal water ingress'],
            symptoms: ['Constant safety trip even when unoccupied'],
            possibleCauses: ['Heavy pallet jack rolled over mat'],
            diagnosticMethods: ['Measure 4-wire loop resistance against safety relay manual'],
            maintenanceConsiderations: ['Inspect mat surface and perimeter anchoring'],
            failureIds: ['person-enters-cell-auto'],
        },
        learningInformation: {
            whatToUnderstand: ['How 4-wire safety mats distinguish a person stepping on them from a broken wire'],
            whatToObserve: ['Safety relay trip and manual reset requirement'],
            whatToInvestigate: ['Why safety laser scanners have largely replaced mats in modern cells'],
            practicalEngineeringActivities: ['Compare safety mat vs safety laser scanner for a dusty weld cell'],
        },
        relatedRoleIds: ['robot-safety-engineer', 'electrical-controls-engineer'],
        sources: [{ documentName: DOC_MAIN, section: '§2.6.6', page: 14, evidenceType: 'finding' }],
    },
    {
        id: 'screwdriver-tool',
        identity: {
            id: 'screwdriver-tool',
            name: 'Robotic Screwdriver Tool',
            category: 'end-effector',
            description: 'Torque- and angle-controlled electric nutrunner/screwdriver EOAT with vacuum/blow-feed screw presentation.',
        },
        purpose: {
            whyItExists: 'Automated assembly requires repeatable fastener torque and angle verification to prevent cross-threading or stripped joints.',
            mainFunctions: ['Feed and drive screws to target torque/angle', 'Verify rundown quality (OK/NOK) per fastener'],
            industrialApplications: ['Electronics assembly (M3)', 'Automotive powertrain & interior assembly'],
        },
        workingPrinciple: {
            operatingMechanism: 'Brushless servo spindle rotates the bit under closed-loop current/torque and angle control while a compliant spring sleeve tracks Z-advance.',
            internalOperation: 'Controller logs torque-angle curve and flags floating screws or cross-threads.',
            technicalPrinciples: ['Torque-to-angle rundown signature', 'Compliance bit stroke'],
        },
        technicalInformation: {
            specifications: ['Servo nutrunner + feeder', 'Torque Nm range: Public information insufficient to verify this detail.'],
            operatingParameters: ['Target torque (Nm)', 'Target turns/angle (deg)', 'Bit RPM'],
            inputSignals: ['Screw-start command & program number', 'Blow-fed screw'],
            outputSignals: ['Rundown OK/NOK', 'Final torque and angle trace'],
        },
        connections: {
            parentSubsystemIds: ['end-effector-systems'],
            compatibleMachineIds: ['M1', 'M2', 'M3'],
            connectedComponentIds: ['robot-controller', 'plc', 'automatic-tool-changer'],
            interfaces: ['ISO 9409 flange', 'Nutrunner controller fieldbus & feed tube'],
        },
        engineeringKnowledge: {
            selectionConsiderations: ['Reaction torque on cobot wrist', 'Bit wear and magnetic/vacuum screw retention'],
            advantages: ['100% torque/angle traceability per fastener'],
            limitations: ['Screw jam in blow-feeder causes micro-stops'],
            integrationConsiderations: ['Add bit-jam recovery routine and rundown NOK retry limit'],
        },
        failureKnowledge: {
            commonFailures: ['Cross-threading', 'Blow-feed tube jam', 'Worn driver bit'],
            symptoms: ['High torque at low angle (cross-thread)', 'No screw present'],
            possibleCauses: ['Part hole misaligned', 'Burr on screw head'],
            diagnosticMethods: ['Inspect torque-vs-angle curve and check feeder escapement'],
            maintenanceConsiderations: ['Replace driver bits on cycle count schedule'],
            failureIds: ['calibration-error'],
        },
        learningInformation: {
            whatToUnderstand: ['How torque + angle curves detect cross-threading vs stripped threads'],
            whatToObserve: ['Normal vs cross-thread torque-angle signature'],
            whatToInvestigate: ['Why robot Z-feed must match screw pitch during rundown'],
            practicalEngineeringActivities: ['Interpret OK, cross-threaded, and stripped rundown traces'],
        },
        relatedRoleIds: ['robot-programmer', 'manufacturing-process-engineer'],
        sources: [{ documentName: DOC_MAIN, section: '§2.2, §2.6.7', page: 8, evidenceType: 'finding' }],
    },
    {
        id: 'spindle-tool',
        identity: {
            id: 'spindle-tool',
            name: 'Robotic Machining / Deburring Spindle Tool',
            category: 'end-effector',
            description: 'High-speed electric or pneumatic rotary spindle EOAT for robotic deburring, grinding, polishing, and light milling.',
        },
        purpose: {
            whyItExists: 'Casting flash removal, deburring, and surface finishing expose human operators to vibration and dust hazards.',
            mainFunctions: ['Spin cutting/abrasive media at controlled RPM', 'Maintain compliant contact against part edges (often with F/T sensor)'],
            industrialApplications: ['Metal fabrication deburring/polishing (M1, M13)', 'Aerospace composite trimming'],
        },
        workingPrinciple: {
            operatingMechanism: 'High-frequency electric motor or air turbine spins a collet chuck; passive radial compliance or active 6-axis F/T control regulates contact force.',
            internalOperation: 'Spindle drive monitors load current to detect dull abrasives or heavy burrs.',
            technicalPrinciples: ['Constant contact-force material removal', 'Spindle speed vs surface finish'],
        },
        technicalInformation: {
            specifications: ['High-speed electric or pneumatic spindle', 'RPM & kW rating: Public information insufficient to verify this detail.'],
            operatingParameters: ['Spindle RPM', 'Contact force (N)', 'Feed rate (mm/s)'],
            inputSignals: ['Spindle run & RPM command', 'Robot path'],
            outputSignals: ['Spindle speed/load feedback'],
        },
        connections: {
            parentSubsystemIds: ['end-effector-systems'],
            compatibleMachineIds: ['M1', 'M13'],
            connectedComponentIds: ['force-torque-sensor', 'robot-controller', 'automatic-tool-changer'],
            interfaces: ['ISO 9409 flange / F/T mount', 'Spindle power/air & dust extraction'],
        },
        engineeringKnowledge: {
            selectionConsiderations: ['Robot arm stiffness is lower than CNC machines; use compliance or F/T control'],
            advantages: ['Consistent finish on complex 3D contours'],
            limitations: ['Chatter/vibration if feed rate or stiffness is poorly matched'],
            integrationConsiderations: ['Ensure dust extraction and sealed bearings for abrasive grit'],
        },
        failureKnowledge: {
            commonFailures: ['Worn abrasive media', 'Spindle bearing chatter', 'Chipped cutter'],
            symptoms: ['Poor surface finish', 'Rising F/T vibration'],
            possibleCauses: ['Excessive feed rate', 'Skipped media change'],
            diagnosticMethods: ['Check spindle current and F/T force trace'],
            maintenanceConsiderations: ['Replace abrasive media on cycle schedule and check collet runout'],
            failureIds: ['collision-with-fixture'],
        },
        learningInformation: {
            whatToUnderstand: ['Why robotic deburring needs radial compliance or active F/T force control'],
            whatToObserve: ['Contact force spikes when hitting a heavy casting burr'],
            whatToInvestigate: ['How abrasive wear changes required pass force'],
            practicalEngineeringActivities: ['Tune contact force and feed rate for a simulated deburring path'],
        },
        relatedRoleIds: ['robot-controls-engineer', 'manufacturing-process-engineer'],
        sources: [{ documentName: DOC_MAIN, section: '§2.6.7, §2.6.8', page: 15, evidenceType: 'finding' }],
    },
];

function wrapComponent(
    base: ComponentRecord,
    coverageStatus: ExplorerComponentRecord['coverageStatus']
): ExplorerComponentRecord {
    const categoryId = CATEGORY_BY_COMPONENT.get(base.id) ?? 'motion-drives-and-controllers';
    const familyId: ComponentFamily = base.identity.category;
    return {
        id: base.id,
        name: base.identity.name,
        alternativeNames: ALTERNATIVE_NAMES[base.id] ?? [],
        categoryId,
        familyId,
        coverageStatus,
        primaryFunction: base.purpose.mainFunctions[0] ?? base.identity.description,
        secondaryFunctions: base.purpose.mainFunctions.slice(1),
        systemImportance: base.purpose.whyItExists,
        removalOrFailureImpact:
            base.failureKnowledge.symptoms.length > 0
                ? `If failed or removed: ${base.failureKnowledge.symptoms.join('; ')}.`
                : 'Loss of subsystem function and cell stop.',
        operationalSequence: [
            `Receives: ${base.technicalInformation.inputSignals.join(', ') || 'power/control input'}`,
            `Mechanism: ${base.workingPrinciple.operatingMechanism}`,
            `Produces: ${base.technicalInformation.outputSignals.join(', ') || 'mechanical/signal output'}`,
        ],
        mechanicalInterfaces: base.connections.interfaces,
        electricalConnections: base.technicalInformation.inputSignals,
        communicationInterfaces: base.connections.interfaces,
        powerRequirements:
            base.technicalInformation.operatingParameters.find((p) => /v|voltage|bar|power/i.test(p)) ??
            'Public information insufficient to verify this detail.',
        dataExchange: base.technicalInformation.outputSignals,
        base,
    };
}

export const EXPLORER_COMPONENTS: ExplorerComponentRecord[] = [
    ...F1_COMPONENTS.map((c) => wrapComponent(c, 'research-verified')),
    ...EXTENSION_BASE_COMPONENTS.map((c) => wrapComponent(c, 'proposed-extension')),
    /* Task 4: components named in the research and team documents (general engineering descriptions). */
    ...RESEARCH_NAMED_COMPONENTS.map((c) => wrapComponent(c, 'proposed-extension')),
];
