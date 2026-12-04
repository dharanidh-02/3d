/**
 * One 3D model per Parts Explorer component id. The catalogue card preview and the detail viewer
 * both call getComponentModel, so they always draw the same asset.
 */

import type { SceneModel } from '../../../product-teardowns/module/scene';
import * as A from './automation';
import * as E from './endEffectors';
import * as M from './motion';
import * as S from './mobileSafety';
import * as V from './perception';

export const COMPONENT_MODEL_BUILDERS: Record<string, () => SceneModel> = {
    /* manipulator and motion */
    'absolute-encoder': M.absoluteEncoder,
    'incremental-encoder': M.incrementalEncoder,
    resolver: M.resolver,
    'linear-encoder': M.linearEncoder,
    'induction-motor': M.inductionMotor,
    'bldc-motor': M.bldcMotor,
    'servo-motor': M.servoMotor,
    'stepper-motor': M.steppersMotor,
    'frameless-torque-motor': M.framelessTorqueMotor,
    'linear-motor': M.linearMotor,
    'holding-brake': M.holdingBrake,
    gearbox: M.gearbox,
    'planetary-gearbox': M.planetaryGearbox,
    'harmonic-drive': M.harmonicDrive,
    'cycloidal-rv-reducer': M.cycloidalReducer,
    'rolling-bearing': M.rollingBearing,
    'ball-screw': M.ballScrew,
    'linear-actuator': M.linearActuator,
    'mechanical-couplings': M.mechanicalCoupling,
    'timing-belt-drive': M.timingBeltDrive,
    'servo-drive-amplifier': M.servoDrive,
    'motor-current-sensor': M.motorCurrentSensor,
    'joint-electronics': M.jointElectronics,
    'robot-controller': M.robotController,
    'teach-pendant': M.teachPendant,
    'dress-pack': M.dressPack,
    /* automation and material flow */
    'power-supply-24v': A.powerSupply24v,
    'circuit-breaker': A.circuitBreaker,
    contactor: A.contactor,
    'main-disconnect': A.mainDisconnect,
    plc: A.plc,
    pac: A.pac,
    'digital-io-module': A.digitalIoModule,
    'analog-io-module': A.analogIoModule,
    'remote-io': A.remoteIo,
    'io-link-master': A.ioLinkMaster,
    'communication-module': A.communicationModule,
    'industrial-ethernet-switch': A.industrialEthernetSwitch,
    'edge-ipc-gateway': A.edgeIpcGateway,
    'hmi-panel': A.hmiPanel,
    'variable-frequency-drive': A.variableFrequencyDrive,
    'proximity-sensor': A.proximitySensor,
    'photoelectric-sensor': A.photoelectricSensor,
    'limit-switch': A.limitSwitch,
    'pneumatic-cylinder': A.pneumaticCylinder,
    'pneumatic-valve': A.pneumaticValve,
    'frl-unit': A.frlUnit,
    'fixture-clamp': A.fixtureClamp,
    conveyor: A.conveyor,
    'conveyor-stopper': A.conveyorStopper,
    'parts-feeder': A.partsFeeder,
    /* perception and vision */
    '2d-camera': V.camera2d,
    '3d-camera': V.camera3d,
    'camera-lens': V.cameraLens,
    'industrial-lighting': V.industrialLighting,
    'barcode-reader': V.barcodeReader,
    'vision-controller': V.visionController,
    'calibration-target': V.calibrationTarget,
    lidar: V.lidar,
    'ultrasonic-sensor': V.ultrasonicSensor,
    imu: V.imu,
    'load-cell': V.loadCell,
    'force-torque-sensor': V.forceTorqueSensor,
    'joint-torque-sensor': V.jointTorqueSensor,
    'tactile-sensor': V.tactileSensor,
    /* end effectors */
    'parallel-gripper': E.parallelGripper,
    'angular-gripper': E.angularGripper,
    'three-finger-gripper': E.threeFingerGripper,
    'adaptive-gripper': E.adaptiveGripper,
    'gripper-fingers': E.gripperFingers,
    'soft-gripper': E.softGripper,
    'vacuum-gripper': E.vacuumGripper,
    'magnetic-gripper': E.magneticGripper,
    'automatic-tool-changer': E.automaticToolChanger,
    'compliance-unit': E.complianceUnit,
    'spindle-tool': E.spindleTool,
    'screwdriver-tool': E.screwdriverTool,
    'spot-weld-gun': E.spotWeldGun,
    'welding-torch': E.weldingTorch,
    'dispensing-tool': E.dispensingTool,
    'spray-gun': E.sprayGun,
    /* mobile robotics */
    'battery-and-bms': S.batteryAndBms,
    'charging-dock': S.chargingDock,
    'dc-dc-converter': S.dcDcConverter,
    'fleet-manager': S.fleetManager,
    'mobile-robot-controller': S.mobileRobotController,
    'navigation-sensors': S.navigationSensors,
    'wheel-encoder': M.wheelEncoder,
    /* safety */
    'emergency-stop': S.emergencyStop,
    'enabling-switch': S.enablingSwitch,
    'safety-interlock': S.safetyInterlock,
    'safety-laser-scanner': S.safetyLaserScanner,
    'light-curtain': S.lightCurtain,
    'muting-sensor': S.mutingSensor,
    'safety-mat': S.safetyMat,
    'bumper-switch': S.bumperSwitch,
    'perimeter-guarding': S.perimeterGuarding,
    'safety-relay': S.safetyRelay,
    'safety-plc': S.safetyPlc,
    'reset-device': S.resetDevice,
};

/** Older ids that other screens still pass; each maps to the component it names. */
export const COMPONENT_MODEL_ALIASES: Record<string, string> = {
    encoder: 'absolute-encoder',
    'vision-camera': '2d-camera',
    'safety-light-curtain': 'light-curtain',
};

const cache = new Map<string, SceneModel>();

/** The model for a component id (built once, then shared), or null when there is none. */
export function getComponentModel(componentId: string): SceneModel | null {
    const id = COMPONENT_MODEL_ALIASES[componentId] ?? componentId;
    const build = COMPONENT_MODEL_BUILDERS[id];
    if (!build) return null;
    let model = cache.get(id);
    if (!model) {
        model = build();
        cache.set(id, model);
    }
    return model;
}
