/**
 * Task 4 Parts Explorer: component types and connection roles.
 *
 * The research families (§3.1–3.4) stay the source of truth for "family". The Timeline's
 * coverage groups (drives, encoders and feedback, PLC modules, sensors, safety devices, end
 * effectors) are provided as a second, derived classification called the component TYPE, so
 * there is one catalogue and no conflicting family system.
 */

import type { ExplorerComponentRecord } from '../schemas/types';

export type ComponentType =
    | 'motion-drive'
    | 'feedback-measurement'
    | 'industrial-control'
    | 'industrial-sensor'
    | 'safety'
    | 'end-effector'
    | 'power-network'
    | 'material-flow'
    | 'mobile-platform';

export const COMPONENT_TYPE_LABEL: Record<ComponentType, string> = {
    'motion-drive': 'Motion and drive',
    'feedback-measurement': 'Feedback and measurement',
    'industrial-control': 'Industrial control',
    'industrial-sensor': 'Industrial sensors',
    safety: 'Safety',
    'end-effector': 'End effectors and manipulation',
    'power-network': 'Power and networks',
    'material-flow': 'Material flow',
    'mobile-platform': 'Mobile platform',
};

/** The six Timeline coverage groups (A–F). The other three hold components outside them. */
export const TIMELINE_TYPES: ComponentType[] = ['motion-drive', 'feedback-measurement', 'industrial-control', 'industrial-sensor', 'safety', 'end-effector'];

const TYPE_BY_CATEGORY: Record<string, ComponentType> = {
    'rotary-motors': 'motion-drive',
    'linear-motion-and-couplings': 'motion-drive',
    'precision-gearboxes': 'motion-drive',
    'mechanical-transmission-elements': 'motion-drive',
    'position-encoders': 'feedback-measurement',
    'motion-drives-and-controllers': 'industrial-control',
    'plc-and-io': 'industrial-control',
    'conveyors-and-pneumatics': 'material-flow',
    'discrete-presence-sensors': 'industrial-sensor',
    'industrial-networks-and-hmi': 'industrial-control',
    'vision-and-lighting': 'industrial-sensor',
    'ranging-and-inertial-sensors': 'industrial-sensor',
    'force-and-tactile-sensors': 'feedback-measurement',
    'safety-sensing': 'safety',
    'safety-control-and-interlocks': 'safety',
    'mobile-power-and-charging': 'mobile-platform',
    'mobile-autonomy-and-fleet': 'mobile-platform',
    'mechanical-grippers': 'end-effector',
    'vacuum-and-magnetic-eoat': 'end-effector',
    'process-eoat-and-changers': 'end-effector',
    'power-distribution-and-protection': 'power-network',
};

const TYPE_OVERRIDE: Record<string, ComponentType> = {
    'servo-drive-amplifier': 'motion-drive',
    'joint-electronics': 'motion-drive',
    'motor-current-sensor': 'feedback-measurement',
    'variable-frequency-drive': 'industrial-control',
    'industrial-ethernet-switch': 'power-network',
    'edge-ipc-gateway': 'power-network',
    'wheel-encoder': 'feedback-measurement',
    'navigation-sensors': 'industrial-sensor',
};

export function getComponentType(component: Pick<ExplorerComponentRecord, 'id' | 'categoryId'>): ComponentType {
    return TYPE_OVERRIDE[component.id] ?? TYPE_BY_CATEGORY[component.categoryId] ?? 'industrial-control';
}

/* ---------------- Connection roles ---------------- */

/** Functional role used to infer what kind of connection two components share. */
export type ConnectionRole = 'actuator' | 'transmission' | 'feedback' | 'drive' | 'controller' | 'io' | 'sensor' | 'safety-device' | 'safety-logic' | 'network' | 'hmi' | 'power' | 'tool' | 'valve' | 'structure' | 'cabling';

const ROLE_BY_ID: Record<string, ConnectionRole> = {
    // actuators
    'servo-motor': 'actuator', 'bldc-motor': 'actuator', 'frameless-torque-motor': 'actuator', 'stepper-motor': 'actuator', 'induction-motor': 'actuator', 'linear-motor': 'actuator', 'pneumatic-cylinder': 'actuator', 'linear-actuator': 'actuator', 'holding-brake': 'actuator',
    // transmissions and mechanical elements
    gearbox: 'transmission', 'harmonic-drive': 'transmission', 'cycloidal-rv-reducer': 'transmission', 'planetary-gearbox': 'transmission', 'ball-screw': 'transmission', 'mechanical-couplings': 'transmission', 'rolling-bearing': 'transmission', 'timing-belt-drive': 'transmission',
    // feedback
    'absolute-encoder': 'feedback', 'incremental-encoder': 'feedback', 'wheel-encoder': 'feedback', resolver: 'feedback', 'linear-encoder': 'feedback', 'motor-current-sensor': 'feedback', 'joint-torque-sensor': 'feedback', 'force-torque-sensor': 'feedback', 'load-cell': 'feedback', imu: 'feedback',
    // drives
    'servo-drive-amplifier': 'drive', 'variable-frequency-drive': 'drive', 'joint-electronics': 'drive',
    // controllers
    'robot-controller': 'controller', plc: 'controller', pac: 'controller', 'mobile-robot-controller': 'controller', 'vision-controller': 'controller', 'fleet-manager': 'controller',
    // I/O
    'remote-io': 'io', 'io-link-master': 'io', 'digital-io-module': 'io', 'analog-io-module': 'io',
    // networks
    'industrial-ethernet-switch': 'network', 'communication-module': 'network', 'edge-ipc-gateway': 'network',
    // HMI
    'hmi-panel': 'hmi', 'teach-pendant': 'hmi',
    // power
    'power-supply-24v': 'power', 'main-disconnect': 'power', 'circuit-breaker': 'power', contactor: 'power', 'battery-and-bms': 'power', 'dc-dc-converter': 'power', 'charging-dock': 'power', 'frl-unit': 'power',
    // valves
    'pneumatic-valve': 'valve',
    // safety
    'safety-plc': 'safety-logic', 'safety-relay': 'safety-logic',
    'safety-laser-scanner': 'safety-device', 'light-curtain': 'safety-device', 'safety-mat': 'safety-device', 'emergency-stop': 'safety-device', 'safety-interlock': 'safety-device', 'enabling-switch': 'safety-device', 'reset-device': 'safety-device', 'muting-sensor': 'safety-device', 'bumper-switch': 'safety-device', 'perimeter-guarding': 'structure',
    // structure and material flow
    conveyor: 'structure', 'fixture-clamp': 'structure', 'parts-feeder': 'structure', 'conveyor-stopper': 'structure', 'dress-pack': 'cabling', 'calibration-target': 'structure', 'camera-lens': 'structure', 'industrial-lighting': 'structure',
};

const ROLE_BY_TYPE: Record<ComponentType, ConnectionRole> = {
    'motion-drive': 'transmission',
    'feedback-measurement': 'feedback',
    'industrial-control': 'controller',
    'industrial-sensor': 'sensor',
    safety: 'safety-device',
    'end-effector': 'tool',
    'power-network': 'power',
    'material-flow': 'structure',
    'mobile-platform': 'controller',
};

export function getConnectionRole(component: Pick<ExplorerComponentRecord, 'id' | 'categoryId'>): ConnectionRole {
    return ROLE_BY_ID[component.id] ?? ROLE_BY_TYPE[getComponentType(component)];
}
