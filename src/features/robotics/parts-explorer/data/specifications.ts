import type { ComponentSpecificationProfile } from '../schemas/types';
import { UNVERIFIED_DETAIL_NOTE } from '../../knowledge/schemas/types';
import { EXPLORER_COMPONENTS } from './components';

const DOC_MAIN = 'Sector Research — Robotics, Physical AI & Industrial Automation';

const DETAILED_SPECS: Record<string, ComponentSpecificationProfile> = {
    'servo-motor': {
        componentId: 'servo-motor',
        specifications: [
            { key: 'architecture', label: 'Motor Type', value: '3-phase AC PMSM', verified: true },
            { key: 'rated_power', label: 'Rated Power', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
            { key: 'rated_voltage', label: 'Rated Voltage', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
            { key: 'rated_current', label: 'Rated Current', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
            { key: 'rated_torque', label: 'Rated Torque', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
            { key: 'peak_torque', label: 'Peak Torque', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
            { key: 'rated_speed', label: 'Rated Speed', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
            { key: 'feedback_type', label: 'Feedback Type', value: 'Absolute multi-turn or incremental encoder', verified: true },
            { key: 'protection_rating', label: 'Protection Rating', value: 'IP54–IP67 (arm/joint dependent)', verified: true },
        ],
        sources: [{ documentName: DOC_MAIN, section: '§2.6.10, §3.1', page: 19, evidenceType: 'finding' }],
    },
    'absolute-encoder': {
        componentId: 'absolute-encoder',
        specifications: [
            { key: 'encoder_type', label: 'Encoder Type', value: 'Optical or magnetic absolute', verified: true },
            { key: 'resolution', label: 'Single-Turn Resolution', value: '20–24 bit (example)', unit: 'bits', verified: true },
            { key: 'position_feedback', label: 'Multi-Turn Retention', value: 'Backup battery or mechanical gearing', verified: true },
            { key: 'interface', label: 'Interface', value: 'Serial feedback link to servo drive', verified: true },
            { key: 'accuracy', label: 'Accuracy', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
            { key: 'supply_voltage', label: 'Supply Voltage', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.1', page: 19, evidenceType: 'finding' }],
    },
    plc: {
        componentId: 'plc',
        specifications: [
            { key: 'processor_type', label: 'Processor Type', value: 'Deterministic cyclic-scan CPU (optional F-CPU)', verified: true },
            { key: 'scan_time', label: 'Typical Scan Time', value: '1–20', unit: 'ms', verified: true },
            { key: 'digital_inputs', label: 'Digital Inputs', value: 'Modular (configuration-dependent)', verified: true },
            { key: 'digital_outputs', label: 'Digital Outputs', value: 'Modular (configuration-dependent)', verified: true },
            { key: 'communication', label: 'Communication Interfaces', value: 'PROFINET, EtherNet/IP, EtherCAT, OPC UA', verified: true },
            { key: 'standards', label: 'Programming Standards', value: 'IEC 61131-3 (LD, ST, FBD, SFC)', verified: true },
            { key: 'memory', label: 'Memory Capacity', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.2, §13', page: 20, evidenceType: 'finding' }],
    },
    'safety-laser-scanner': {
        componentId: 'safety-laser-scanner',
        specifications: [
            { key: 'safety_rating', label: 'Performance Level', value: 'PL d (nanoScan3 example)', verified: true },
            { key: 'protective_field', label: 'Protective Field Range', value: '<= 3.0 (nanoScan3 Pro example)', unit: 'm', verified: true },
            { key: 'warning_field', label: 'Warning Field Range', value: '<= 10.0 (nanoScan3 Pro example)', unit: 'm', verified: true },
            { key: 'outputs', label: 'Safety Outputs', value: 'Dual-channel OSSD', verified: true },
            { key: 'angular_resolution', label: 'Angular Resolution', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.3, §3.5.2–3.5.3', page: 24, evidenceType: 'fact' }],
    },
    'force-torque-sensor': {
        componentId: 'force-torque-sensor',
        specifications: [
            { key: 'axes', label: 'Measured Axes', value: '6-axis (Fx, Fy, Fz, Tx, Ty, Tz)', verified: true },
            { key: 'transducer', label: 'Sensing Element', value: 'Silicon strain gauges on monolithic flexure', verified: true },
            { key: 'overload', label: 'Overload Protection', value: '5–20x rated range', verified: true },
            { key: 'rated_range', label: 'Nominal N/Nm Range', value: 'unspecified', verified: false, note: UNVERIFIED_DETAIL_NOTE },
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.5.1–3.5.3', page: 24, evidenceType: 'fact' }],
    },
    'vacuum-gripper': {
        componentId: 'vacuum-gripper',
        specifications: [
            { key: 'air_supply', label: 'Compressed Air Supply', value: '8 (vendor example)', unit: 'bar', verified: true },
            { key: 'cup_materials', label: 'Suction Cup Materials', value: 'NBR, silicone, polyurethane, FKM', verified: true },
            { key: 'holding_force', label: 'Nominal Holding Force', value: 'Application/cup-area dependent', verified: true },
        ],
        sources: [{ documentName: DOC_MAIN, section: '§2.6.10, §3.5.2', page: 15, evidenceType: 'fact' }],
    },
};

export const COMPONENT_SPECIFICATIONS: ComponentSpecificationProfile[] = EXPLORER_COMPONENTS.map(
    (comp) => {
        if (DETAILED_SPECS[comp.id]) {
            return DETAILED_SPECS[comp.id];
        }
        return {
            componentId: comp.id,
            specifications: comp.base.technicalInformation.specifications.map((spec, idx) => ({
                key: `spec_${idx + 1}`,
                label: `Specification ${idx + 1}`,
                value: spec,
                verified: !spec.includes(UNVERIFIED_DETAIL_NOTE),
                note: spec.includes(UNVERIFIED_DETAIL_NOTE) ? UNVERIFIED_DETAIL_NOTE : undefined,
            })),
            sources: comp.base.sources,
        };
    }
);
