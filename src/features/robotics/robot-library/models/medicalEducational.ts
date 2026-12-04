/**
 * Robotics Model Library: two overview models outside industrial automation.
 *
 * 1. Upper-limb rehabilitation robot (medical family): an end-effector type device. A wheeled base
 *    with locking castors carries a height-adjustable column (motor and lead screw), a two-link
 *    planar arm (shoulder and elbow, each with a precision motor, encoder and brake) and a patient
 *    handle on a six-axis force/torque sensor, with a clinician touchscreen and a patient display.
 * 2. Educational desktop robot arm (educational and research family): a four-axis hobby-servo arm
 *    kit with a micro-servo gripper, a microcontroller board and a servo driver board.
 *
 * Both are Simplified educational models created by the platform: no manufacturer data, every
 * number a Practice simulation value, and no clinical claims of any kind.
 */

import type { SceneModel, Vec3 } from '../../product-teardowns/module/scene';
import { ALONG, RobotBuilder, block, box, cableRun, camera, castor, cyl, ext, ftSensor, lathe, linkOutline, reducer, roundedRect, servoMotor, solidProfile, sphere, torus, tube } from '../geometry/kit';
import { MAT, SRC, assembly, cableFault, comp, compM, encoderFault, generic, inferred, linearAxisWear, practice, reducerWear, steps, typical, verified } from '../content';
import type { ComponentDef, CustomGroup, RepairScenario, RobotConfig, RobotModelSource } from '../types';

const sel = (cfg: RobotConfig, g: string, d: string) => (typeof cfg[g] === 'string' ? (cfg[g] as string) : d);
const multi = (cfg: RobotConfig, g: string) => (Array.isArray(cfg[g]) ? (cfg[g] as string[]) : []);

/** Equipment list of the medical and healthcare family in the robot classification reference. */
const FAMILY_EQUIPMENT = 'Robot Classification reference §3 Additional Equipment by Robot Category';

const PROVENANCE_NOTE =
    'Platform-created educational overview model, not manufacturer data. It does not represent any manufacturer product; dimensions, ratings and loads are Practice simulation values.';

/* =========================================================================================
 * 1. Upper-limb rehabilitation robot
 * ========================================================================================= */

const L1 = 0.34;
const L2 = 0.3;

export function buildRehabRobot(cfg: RobotConfig): SceneModel {
    const onCastors = sel(cfg, 'base', 'castors') === 'castors';
    const handle = sel(cfg, 'handle', 'grip');
    const withCamera = multi(cfg, 'sensors').includes('camera');
    const b = new RobotBuilder('Upper-limb rehabilitation robot');

    // ---- Fixtures: therapy table and patient chair (in front of the robot, +Z) ----
    b.part('root', 'therapy-table', 'Therapy table top', box(0.9, 0.03, 0.6), 'plastic-light', { at: [0, 0.725, 0.62] });
    for (const [x, z] of [[-0.4, 0.36], [0.4, 0.36], [-0.4, 0.88], [0.4, 0.88]] as [number, number][]) b.part('root', 'therapy-table', 'Therapy table leg', box(0.04, 0.71, 0.04), 'alu', { at: [x, 0.355, z] });
    b.part('root', 'patient-chair', 'Patient chair seat', box(0.46, 0.05, 0.45), 'paint-blue', { at: [0, 0.46, 1.2] });
    for (const [x, z] of [[-0.2, 1.0], [0.2, 1.0], [-0.2, 1.4], [0.2, 1.4]] as [number, number][]) b.part('root', 'patient-chair', 'Patient chair leg', box(0.035, 0.435, 0.035), 'steel-dark', { at: [x, 0.2175, z] });
    b.part('root', 'patient-chair', 'Patient chair backrest', box(0.46, 0.45, 0.04), 'paint-blue', { at: [0, 0.73, 1.43] });

    // ---- Base: locking castors (or fixed floor plate), frame, covers, controller, power supply ----
    if (onCastors) {
        for (const [x, z] of [[-0.28, -0.22], [0.28, -0.22], [-0.28, 0.22], [0.28, 0.22]] as [number, number][]) {
            castor(b, 'root', 'castors', { at: [x, 0, z], r: 0.04 });
            b.part('root', 'castors', 'Castor locking pedal', box(0.04, 0.01, 0.04), 'estop-red', { at: [x, 0.055, z + Math.sign(z) * 0.05] });
        }
    } else {
        b.part('root', 'floor-mount', 'Floor mounting plate', box(0.76, 0.012, 0.64), 'floor-plate', { at: [0, 0.006, 0] });
        for (const [x, z] of [[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.25], [0.3, 0.25]] as [number, number][]) {
            b.part('root', 'floor-mount', 'Levelling foot', cyl(0.02, 0.073, 20), 'steel', { at: [x, 0.0485, z] });
            b.part('root', 'floor-mount', 'Floor anchor bolt', cyl(0.008, 0.01, 10), 'black-oxide', { at: [x + 0.05, 0.017, z] });
        }
    }
    b.part('root', 'base-frame', 'Welded base frame', box(0.66, 0.03, 0.56), 'steel-dark', { at: [0, 0.1, 0] });
    block(b, 'root', 'covers', 'Cleanable base cover', 0.72, 0.11, 0.6, 'paint-white', { at: [0, 0.17, 0], radius: 0.05, ex: [0, 0.4, 0.3] });
    block(b, 'root', 'controller', 'Rehabilitation robot controller', 0.26, 0.08, 0.3, 'alu-dark', { at: [0.15, 0.16, 0.05], behaviour: 'controller', ex: [0.4, 0.2, 0.3], radius: 0.01 });
    b.part('root', 'controller', 'Controller status LED', box(0.02, 0.006, 0.004), 'led-green', { at: [0.15, 0.18, 0.202], behaviour: 'indicator', ex: [0.4, 0.2, 0.3] });
    b.part('root', 'power-supply', 'Medical-grade power supply unit', box(0.16, 0.07, 0.2), 'plastic-grey', { at: [-0.17, 0.155, 0.05], behaviour: 'controller', ex: [-0.4, 0.2, 0.3] });
    b.part('root', 'power-supply', 'Mains inlet and fuse holder', box(0.05, 0.03, 0.02), 'connector', { at: [-0.2, 0.17, -0.305] });
    b.part('root', 'power-supply', 'Mains power switch', box(0.02, 0.02, 0.01), 'plastic-black', { at: [-0.13, 0.17, -0.304] });

    // ---- Column: fixed outer column with lift motor, lead screw and guides ----
    b.part('root', 'column', 'Outer column housing', box(0.2, 0.395, 0.22), 'paint-white', { at: [0, 0.4225, -0.14], labelled: true });
    for (const x of [-0.085, 0.085]) b.part('root', 'column', 'Column linear guide rail', box(0.01, 0.36, 0.02), 'rail-steel', { at: [x, 0.42, -0.1] });
    b.part('root', 'column', 'Lead screw top bearing block', box(0.04, 0.02, 0.03), 'alu-dark', { at: [0, 0.61, -0.205] });
    b.part('root', 'covers', 'Cleanable column front panel', box(0.17, 0.33, 0.006), 'plastic-light', { at: [0, 0.42, -0.026], ex: [0, 0, 0.25] });
    servoMotor(b, 'root', { motor: 'column-motor' }, { at: [0, 0.3, -0.205], rot: ALONG['-y'], size: 0.05, length: 0.075, ex: [0, -0.1, -0.3], labelPrefix: 'Column lift' });
    b.part('root', 'column-motor', 'Lift motor shaft coupling', cyl(0.012, 0.02, 16), 'alu', { at: [0, 0.31, -0.205] });
    b.part('root', 'column-screw', 'Column lead screw', cyl(0.008, 0.29, 20), 'steel', { at: [0, 0.465, -0.205], ex: [0, 0, -0.25] });

    // ---- Lift carriage (prismatic: column height) ----
    const L = b.group('lift', 'root', { at: [0, 0.62, -0.1], ex: [0, 0.2, 0], motions: [{ kind: 'translate', axis: 'y', channel: 'zLift' }], label: 'Column height axis' });
    b.part(L, 'lift-carriage', 'Inner lifting column', box(0.14, 0.4, 0.12), 'paint-white', { at: [0, -0.1, 0], behaviour: 'translating', labelled: true });
    for (const x of [-0.075, 0.075]) b.part(L, 'lift-carriage', 'Lift carriage guide block', box(0.02, 0.04, 0.03), 'steel-dark', { at: [x, -0.25, 0] });
    b.part(L, 'lift-carriage', 'Lead screw nut bracket', box(0.02, 0.015, 0.045), 'alu-dark', { at: [0, -0.25, -0.0825] });
    b.part(L, 'column-screw', 'Lead screw nut', cyl(0.016, 0.03, 20), 'brass', { at: [0, -0.25, -0.105] });
    cableRun(b, L, 'cable-harness', 'Column cable chain', [[0.04, -0.28, -0.068], [0.04, 0.0, -0.068], [0.04, 0.12, -0.105]], 0.008, 'cable-grey');

    // ---- Shoulder drive ----
    block(b, L, 'shoulder-housing', 'Shoulder drive housing', 0.2, 0.1, 0.2, 'paint-white', { at: [0, 0.15, 0], radius: 0.04, ex: [0, 0.1, 0] });
    servoMotor(b, L, { motor: 'shoulder-motor', encoder: 'shoulder-encoder', brake: 'shoulder-brake' }, { at: [0, 0.1, 0], rot: ALONG['-y'], size: 0.08, length: 0.17, ex: [0.3, -0.1, 0], labelPrefix: 'Shoulder' });
    reducer(b, L, 'shoulder-reducer', 'Shoulder planetary reducer', { at: [0, 0.22, 0], r: 0.065, h: 0.04, bolts: 8, ex: [0, 0.15, 0] });
    b.part(L, 'brake-release', 'Brake release lever pivot', cyl(0.012, 0.012, 16), 'steel-dark', { at: [0.106, 0.15, -0.01], rot: ALONG['+x'] });
    b.part(L, 'brake-release', 'Mechanical brake release lever', box(0.012, 0.012, 0.09), 'safety-yellow', { at: [0.114, 0.15, 0.03] });

    // ---- Shoulder joint and link 1 (elbow motor and belt on link 1) ----
    const j1 = b.group('shoulder', L, { at: [0, 0.24, 0], ex: [0, 0.25, 0.1], motions: [{ kind: 'rotate', axis: 'y', channel: 'qS' }], label: 'Shoulder joint' });
    b.part(j1, 'link-1', 'Rehab arm link 1 casting', ext(linkOutline([[0, 0, 0.085], [0, L1, 0.06]]), 0.05, [], 0.006), 'paint-white', { at: [0, 0.025, 0], labelled: true });
    b.part(j1, 'link-1', 'Elbow motor spacer', cyl(0.03, 0.02, 24), 'alu-dark', { at: [0, 0.06, 0.12] });
    servoMotor(b, j1, { motor: 'elbow-motor', encoder: 'elbow-encoder', brake: 'elbow-brake' }, { at: [0, 0.07, 0.12], size: 0.065, length: 0.14, ex: [0, 0.2, 0], labelPrefix: 'Elbow' });
    b.part(j1, 'elbow-belt', 'Elbow drive timing belt', ext(linkOutline([[0, 0.12, 0.02], [0, L1, 0.032]]), 0.01, [linkOutline([[0, 0.12, 0.015], [0, L1, 0.027]])]), 'belt-black', { at: [0, 0.058, 0], ex: [0, 0.15, 0] });
    b.part(j1, 'elbow-belt', 'Elbow motor pulley', cyl(0.02, 0.014, 24), 'alu', { at: [0, 0.058, 0.12], ex: [0, 0.15, 0] });
    b.part(j1, 'elbow-belt', 'Elbow output pulley', cyl(0.032, 0.014, 28), 'alu', { at: [0, 0.058, L1], ex: [0, 0.15, 0] });
    b.part(j1, 'covers', 'Cleanable link 1 cover', ext(linkOutline([[0, 0.2, 0.05], [0, L1, 0.065]]), 0.03, [], 0.006), 'plastic-light', { at: [0, 0.08, 0], ex: [0, 0.3, 0] });
    b.part(j1, 'covers', 'Cleanable shoulder cap', cyl(0.06, 0.02, 32), 'plastic-light', { at: [0, 0.06, 0], ex: [0, 0.3, 0] });
    b.part(j1, 'elbow-bearing', 'Elbow bearing housing', cyl(0.045, 0.04, 32), 'alu-dark', { at: [0, -0.02, L1] });
    b.part(j1, 'elbow-bearing', 'Elbow crossed-roller bearing ring', tube(0.047, 0.03, 0.008), 'steel', { at: [0, -0.044, L1] });
    cableRun(b, j1, 'cable-harness', 'Elbow motor cable', [[0.035, 0.12, 0.12], [0.04, 0.11, 0.04], [0.03, 0.09, -0.04], [0.0, 0.07, -0.06]], 0.006, 'cable-grey');

    // ---- Elbow joint and link 2 (below link 1) ----
    const j2 = b.group('elbow', j1, { at: [0, -0.048, L1], ex: [0, -0.1, 0.15], motions: [{ kind: 'rotate', axis: 'y', channel: 'qE' }], label: 'Elbow joint' });
    b.part(j2, 'link-2', 'Rehab arm link 2 casting', ext(linkOutline([[0, 0, 0.06], [0, L2, 0.05]]), 0.04, [], 0.005), 'paint-white', { at: [0, -0.02, 0], labelled: true });
    for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        b.part(j2, 'link-2', 'Link 2 hub screw', cyl(0.004, 0.006, 10), 'black-oxide', { at: [0.04 * Math.cos(a), -0.043, 0.04 * Math.sin(a)] });
    }
    b.part(j2, 'covers', 'Cleanable link 2 cover', ext(linkOutline([[0, 0.06, 0.04], [0, L2 - 0.06, 0.035]]), 0.012, [], 0.004), 'plastic-light', { at: [0, 0.006, 0], ex: [0, 0.12, 0] });

    // ---- End effector: force/torque sensor and patient handle (handle roll is measured) ----
    const fg = b.group('ft-mount', j2, { at: [0, 0, L2], label: 'Force/torque sensor mount' });
    const ftH = ftSensor(b, fg, 'ft-sensor', 1);
    const H = b.group('handle-roll', j2, { at: [0, ftH, L2], ex: [0, 0.18, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'qH' }], label: 'Handle roll' });
    b.part(H, 'handle-encoder', 'Handle roll encoder ring', tube(0.042, 0.036, 0.012), 'encoder-cap', { at: [0, 0.006, 0], behaviour: 'sensor' });
    b.part(H, 'handle', 'Patient handle flange', cyl(0.035, 0.012, 32), 'alu', { at: [0, 0.006, 0] });
    b.part(H, 'handle', 'Patient handle grip (cleanable)', lathe(solidProfile([[0.016, 0], [0.02, 0.02], [0.022, 0.06], [0.019, 0.1], [0.024, 0.115], [0.012, 0.125]]), 32), 'plastic-light', { at: [0, 0.012, 0], labelled: true });
    b.part(H, 'handle', 'Handle top cap', cyl(0.014, 0.006, 20), 'cobot-accent', { at: [0, 0.138, 0] });
    if (handle === 'forearm') {
        b.part(H, 'handle', 'Forearm support arm', box(0.04, 0.008, 0.05), 'alu', { at: [0, 0.03, 0.03] });
        b.part(H, 'handle', 'Forearm cradle base (cleanable)', box(0.1, 0.008, 0.24), 'plastic-light', { at: [0, 0.03, 0.15] });
        for (const x of [-0.05, 0.05]) b.part(H, 'handle', 'Forearm cradle side wall', box(0.008, 0.045, 0.24), 'plastic-light', { at: [x, 0.05, 0.15] });
        b.part(H, 'handle', 'Forearm hook-and-loop strap', box(0.108, 0.006, 0.04), 'cobot-accent', { at: [0, 0.075, 0.18] });
    }

    // ---- Clinician console (touchscreen and emergency stop) ----
    b.part('root', 'clinician-ui', 'Clinician console pole', cyl(0.02, 0.9, 24), 'alu', { at: [-0.3, 0.675, -0.24] });
    b.part('root', 'clinician-ui', 'Clinician console swivel arm', box(0.24, 0.03, 0.03), 'alu-dark', { at: [-0.42, 1.11, -0.24] });
    b.part('root', 'clinician-ui', 'Clinician touchscreen housing', box(0.035, 0.24, 0.34), 'plastic-black', { at: [-0.56, 1.17, -0.24], labelled: true });
    b.part('root', 'clinician-ui', 'Clinician touchscreen display', box(0.004, 0.2, 0.3), 'screen-blue', { at: [-0.58, 1.17, -0.24], behaviour: 'indicator' });
    b.part('root', 'emergency-stop', 'Console emergency stop collar', cyl(0.025, 0.014, 20), 'safety-yellow', { at: [-0.56, 1.297, -0.15] });
    b.part('root', 'emergency-stop', 'Console emergency stop button', lathe(solidProfile([[0.02, 0], [0.02, 0.012], [0.012, 0.02]]), 20), 'estop-red', { at: [-0.56, 1.302, -0.15], behaviour: 'controller' });
    b.part('root', 'emergency-stop', 'Base emergency stop collar', cyl(0.028, 0.014, 20), 'safety-yellow', { at: [0.3, 0.232, 0.25] });
    b.part('root', 'emergency-stop', 'Base emergency stop button', lathe(solidProfile([[0.022, 0], [0.022, 0.012], [0.013, 0.02]]), 20), 'estop-red', { at: [0.3, 0.238, 0.25], behaviour: 'controller' });

    // ---- Patient display (and optional camera) ----
    b.part('root', 'patient-display', 'Patient display mast', cyl(0.02, 1.2, 24), 'alu', { at: [0.3, 0.825, -0.24] });
    b.part('root', 'patient-display', 'Patient display mounting bracket', box(0.08, 0.08, 0.02), 'alu-dark', { at: [0.3, 1.28, -0.215] });
    b.part('root', 'patient-display', 'Patient display housing', box(0.52, 0.32, 0.035), 'plastic-black', { at: [0.3, 1.28, -0.1875], labelled: true });
    b.part('root', 'patient-display', 'Patient exercise display screen', box(0.48, 0.28, 0.004), 'screen-blue', { at: [0.3, 1.28, -0.168], behaviour: 'indicator' });
    if (withCamera) camera(b, 'root', 'camera', 'Patient-facing camera', { at: [0.3, 1.47, -0.19], s: 0.04 });

    // ---- Cables from the base to the console and display ----
    cableRun(b, 'root', 'cable-harness', 'Console cable', [[-0.27, 0.23, -0.27], [-0.275, 0.6, -0.27], [-0.28, 1.08, -0.265]], 0.007, 'cable-grey');
    cableRun(b, 'root', 'cable-harness', 'Display cable', [[0.27, 0.23, -0.27], [0.275, 0.8, -0.27], [0.28, 1.25, -0.25]], 0.007, 'cable-grey');

    return b.model({
        viewDistance: 3.4,
        target: [0, 0.75, 0.35],
        provenance:
            'Simplified educational model created by the platform: a generic end-effector upper-limb rehabilitation robot. Layout and components follow the equipment the research lists for medical robots; dimensions and finishes are illustrative, not manufacturer data.',
        omissions: [
            'Internal wiring, medical-grade isolation and the safety electronics inside the base are simplified.',
            'Therapy software, patient records and medical-device traceability records are not modelled.',
            'The handle roll is drawn as a measured (passive) axis.',
        ],
    });
}

const MED_SAFETY =
    'Educational simulation only: this is not an authorised medical-device service procedure. A real medical robot is serviced only by trained, authorised personnel following the manufacturer service documentation, and every intervention is recorded in the device safety and traceability records. In the simulation: no patient on the device, switch off and disconnect the mains, lock the castors and support the arm before removing parts.';

function ftSensorDrift(): RepairScenario {
    return {
        id: 'r-ft-sensor',
        title: 'Handle force/torque sensor: arm drifts when nobody holds the handle',
        difficulty: 'Independent',
        faultyComponentId: 'ft-sensor',
        symptoms: ['In an assist-as-needed exercise the arm creeps slowly in one direction with the handle released.', 'The interface shows a force of several newtons with no hand on the handle.', 'The offset remains after the sensor is re-zeroed at start-up.'],
        inspections: [
            { id: 'i1', label: 'Read the force/torque values with the handle unloaded', finding: 'Constant offset on one force axis that drifts with time.', relevant: true },
            { id: 'i2', label: 'Check the service log for impacts or overloads', finding: 'An overload event was recorded when the handle was knocked.', relevant: true },
            { id: 'i3', label: 'Check the elbow and shoulder encoders', finding: 'Both encoders read consistently against the calibration marks.', relevant: false },
            { id: 'i4', label: 'Check the belt tension', finding: 'Belt tension within the specified range.', relevant: false },
        ],
        causes: [
            { id: 'c1', text: 'Force/torque sensor damaged by an overload (strain-gauge zero shift)', correct: true, feedback: 'Correct: a drifting offset that re-zeroing cannot remove, after a logged overload, points to the sensing element.' },
            { id: 'c2', text: 'Encoder fault on the elbow', correct: false, feedback: 'The encoders read consistently; an encoder fault would show as a position error, not as a force with no hand on the handle.' },
            { id: 'c3', text: 'Slack elbow belt', correct: false, feedback: 'The belt tension is within range, and a slack belt causes backlash, not a measured force.' },
        ],
        removeOrder: ['handle', 'ft-sensor'],
        replacements: [
            { id: 'r1', label: 'Force/torque sensor of the same range, interface and calibration certificate', compatible: true, reason: 'Same measuring range and interface; its calibration data are loaded and the change is recorded.' },
            { id: 'r2', label: 'Sensor with a much larger force range', compatible: false, reason: 'Too coarse for the small forces of the exercise, so the control would feel rough.' },
            { id: 'r3', label: 'Single-axis load cell', compatible: false, reason: 'Measures one force only; the control needs all six force and torque components.' },
        ],
        reconnect: ['Fit the sensor on its locating pin and torque the screws', 'Reconnect the sensor cable and check the strain relief', 'Load the calibration data and zero the sensor with the handle unloaded', 'Refit the handle'],
        testJointId: 'elbow',
        testDescription: 'With the handle released, the force reading must stay at zero and the arm must not drift; a known reference weight must read correctly.',
        safetyNote: MED_SAFETY,
    };
}

export function makeRehabRobot(): RobotModelSource {
    const comps: ComponentDef[] = [
        assembly('robot', 'Upper-limb rehabilitation robot system', null, 'Mobile base, height-adjustable column, planar arm with patient handle, and the clinician and patient interfaces.'),
        assembly('base-asm', 'Mobile base', 'robot', 'Frame, castors, controller and power supply.'),
        compM('base-frame', 'Base frame', 'structure', 'base-asm', 'Welded frame that carries the column and keeps the robot stable while the patient pushes and pulls on the handle.', MAT.chassis, { specs: [practice('Footprint', '720 x 600 mm')] }),
        comp('castors', 'Locking castors', 'mobility', 'base-asm', 'Let staff move the robot between rooms; the locking pedals hold it still during therapy.', { material: 'Steel fork and plate with a plastic or polyurethane wheel and a foot-operated lock.', specs: [practice('Wheel diameter', '80 mm')], maintenance: 'Check that every lock holds the robot still before each session.' }),
        comp('floor-mount', 'Fixed floor plate', 'structure', 'base-asm', 'Alternative to castors: the base stands on a floor plate with levelling feet and anchor bolts.', { material: 'Steel plate with threaded levelling feet.' }),
        compM('controller', 'Robot controller', 'controller', 'base-asm', 'Runs the joint control loops, the force control from the handle sensor and the exercise programs.', MAT.electronics, { partRef: 'robot-controller', specs: [practice('Force control loop', '1 kHz')] }),
        compM('power-supply', 'Power supply unit', 'power', 'base-asm', 'Converts mains to the low-voltage supplies for the drives and electronics, with mains inlet, fuse and switch.', MAT.electronics, { partRef: 'power-supply-24v', specs: [practice('Output', '24 V and 48 V DC')] }),
        assembly('column-asm', 'Height-adjustable column', 'robot', 'Outer column, lift motor, lead screw and lift carriage.'),
        compM('column', 'Outer column with linear guides', 'structure', 'column-asm', 'Fixed column on the base; its guide rails steer the lift carriage.', MAT.profile),
        compM('column-motor', 'Column lift motor', 'actuator', 'column-asm', 'Turns the lead screw to set the arm height for the patient and the table.', MAT.motor, { partRef: 'bldc-motor', specs: [practice('Lift speed', '20 mm/s')] }),
        comp('column-screw', 'Lead screw and nut', 'transmission', 'column-asm', 'Converts the motor rotation into vertical travel; a lead screw of this kind is self-locking, so the carriage stays put when the motor stops.', { material: 'Rolled steel screw with a bronze or polymer nut.', specs: [practice('Lead', '4 mm per turn'), practice('Stroke', '200 mm')] }),
        compM('lift-carriage', 'Lift carriage (inner column)', 'structure', 'column-asm', 'Moves up and down inside the outer column and carries the shoulder drive.', MAT.machinedLink),
        assembly('arm-asm', 'Planar arm', 'robot', 'Shoulder and elbow drives, two links, force/torque sensor and handle.'),
        compM('shoulder-housing', 'Shoulder drive housing', 'structure', 'arm-asm', 'Carries the shoulder motor and reducer on top of the lift carriage.', MAT.machinedLink),
        compM('shoulder-motor', 'Shoulder precision motor', 'actuator', 'arm-asm', 'Drives the shoulder joint; its torque is limited so the arm can only assist or resist gently.', MAT.motor, { partRef: 'servo-motor', specs: [practice('Rated torque', '1.2 N m')] }),
        compM('shoulder-encoder', 'Shoulder encoder', 'sensor', 'shoulder-motor', 'Measures the shoulder angle for position control and for recording the movement.', MAT.encoder, { partRef: 'absolute-encoder', specs: [practice('Resolution', '19 bit')] }),
        compM('shoulder-brake', 'Shoulder brake', 'brake', 'shoulder-motor', 'Holds the shoulder when the drive is off or after an emergency stop.', MAT.brake, { partRef: 'holding-brake' }),
        compM('shoulder-reducer', 'Shoulder planetary reducer', 'transmission', 'arm-asm', 'Low-backlash reduction between the shoulder motor and link 1; a low ratio keeps the arm easy to back-drive.', MAT.gear, { partRef: 'planetary-gearbox', specs: [practice('Ratio', '1:10')] }),
        comp('brake-release', 'Mechanical brake release', 'safety', 'arm-asm', 'Lets staff release the brakes by hand so the arm can be moved away and the patient freed when power is off.', { material: 'Steel lever with a yellow plastic grip.', evidence: 'Inferred' }),
        compM('link-1', 'Link 1 (upper link)', 'structure', 'arm-asm', 'Shoulder-to-elbow link; carries the elbow motor near the shoulder so the moving mass at the handle stays low.', MAT.machinedLink, { specs: [practice('Length', '340 mm')] }),
        compM('elbow-motor', 'Elbow precision motor', 'actuator', 'arm-asm', 'Drives the elbow through the belt from its seat on link 1.', MAT.motor, { partRef: 'servo-motor', specs: [practice('Rated torque', '0.8 N m')] }),
        compM('elbow-encoder', 'Elbow encoder', 'sensor', 'elbow-motor', 'Measures the elbow motor angle.', MAT.encoder, { partRef: 'absolute-encoder' }),
        compM('elbow-brake', 'Elbow brake', 'brake', 'elbow-motor', 'Holds the elbow when the drive is off.', MAT.brake, { partRef: 'holding-brake' }),
        comp('elbow-belt', 'Elbow timing belt and pulleys', 'transmission', 'arm-asm', 'Carries the elbow motor torque along link 1 to the elbow pulley with a small reduction.', { material: 'Reinforced polyurethane toothed belt on aluminium pulleys.', partRef: 'timing-belt-drive', specs: [practice('Belt ratio', '1:1.6')] }),
        comp('elbow-bearing', 'Elbow bearing', 'bearing', 'arm-asm', 'Crossed-roller bearing that carries link 2 stiffly under the handle forces.', { material: 'Hardened bearing steel in an aluminium housing.', partRef: 'rolling-bearing' }),
        compM('link-2', 'Link 2 (forearm link)', 'structure', 'arm-asm', 'Elbow-to-handle link that moves the handle across the table.', MAT.machinedLink, { specs: [practice('Length', '300 mm')] }),
        comp('ft-sensor', 'Six-axis force/torque sensor', 'sensor', 'arm-asm', 'Measures the force the patient applies to the handle so the controller can assist, resist or follow the movement.', { material: 'Aluminium or steel body with strain gauges.', evidence: 'Generic', partRef: 'force-torque-sensor', specs: [practice('Force range', '±200 N'), practice('Resolution', '0.1 N')] }),
        comp('handle', 'Patient handle', 'end-effector', 'arm-asm', 'Patient-contact component: the hand grip (or forearm support) the patient holds; smooth and cleanable between patients.', { material: 'Smooth, cleanable plastic grip on an aluminium flange.', evidence: 'Inferred', maintenance: 'Clean and disinfect between patients with an approved agent.' }),
        compM('handle-encoder', 'Handle roll encoder', 'sensor', 'handle', 'Measures the free rotation of the handle so the forearm posture can be recorded.', MAT.encoder, { partRef: 'incremental-encoder' }),
        assembly('interfaces', 'Interfaces and safety', 'robot', 'Clinician and patient interfaces, emergency stops, camera and cabling.'),
        comp('clinician-ui', 'Clinician touchscreen', 'controller', 'interfaces', 'Clinician/user interface: choose the exercise, set the assistance level and the workspace limits, and review the recorded movement.', { material: 'Plastic housing with a cleanable glass touchscreen on an aluminium pole.', partRef: 'hmi-panel' }),
        comp('patient-display', 'Patient display', 'controller', 'interfaces', 'Shows the exercise as a simple game or target path, so the patient sees where to move the handle.', { material: 'Plastic monitor housing on an aluminium mast.' }),
        comp('emergency-stop', 'Emergency stop buttons', 'safety', 'interfaces', 'Stop the arm at once and apply the brakes; one on the clinician console and one on the base.', { material: 'Plastic push buttons with positive-opening contacts.', partRef: 'emergency-stop' }),
        comp('camera', 'Patient-facing camera', 'sensor', 'interfaces', 'Imaging or camera interface: lets the clinician see the patient posture beside the recorded movement.', { material: 'Aluminium housing with glass lens.', partRef: '2d-camera' }),
        compM('cable-harness', 'Internal cable harness', 'cabling', 'interfaces', 'Power, encoder, sensor and display cables from the base through the column to the arm and the interfaces.', MAT.cable),
        comp('covers', 'Cleanable covers', 'structure', 'robot', 'Smooth, closed covers over the base, column and links: no pinch gaps and easy to wipe clean.', { material: 'Smooth moulded plastic or painted panels suitable for wipe cleaning.', evidence: 'Inferred' }),
        comp('therapy-table', 'Therapy table', 'structure', 'robot', 'Height-set table the arm moves over (room equipment, not part of the robot).', { material: 'Laminated table top on aluminium legs.', fixture: true }),
        comp('patient-chair', 'Patient chair', 'structure', 'robot', 'Chair the patient sits on in front of the table (room equipment, not part of the robot).', { material: 'Upholstered seat on a steel frame.', fixture: true }),
    ];

    const groups: CustomGroup[] = [
        {
            id: 'base',
            label: 'Base',
            kind: 'base',
            options: [
                { id: 'castors', label: 'Locking castors', description: 'Moves between therapy rooms; all four castors lock during therapy.', note: 'Lock every castor before a session: an unlocked base would move when the patient pushes on the handle.' },
                { id: 'fixed', label: 'Fixed floor plate', description: 'Stays in one room on levelling feet and anchor bolts.' },
            ],
        },
        {
            id: 'handle',
            label: 'Patient handle',
            kind: 'end-effector',
            options: [
                { id: 'grip', label: 'Vertical hand grip', description: 'Cylindrical grip for patients who can hold a handle.', loadKg: 0.3 },
                { id: 'forearm', label: 'Forearm support with grip', description: 'Cradle with a strap that supports the forearm as well as the hand.', loadKg: 0.8 },
            ],
        },
        {
            id: 'drive',
            label: 'Joint drives',
            kind: 'drive',
            options: [
                { id: 'standard', label: 'Standard shoulder and elbow motors', description: 'Practice simulation support capacity for the arm and handle.', capacityKg: 5 },
                { id: 'high', label: 'Higher-torque motors', description: 'More assistance for heavier limbs; the controller torque limits are set accordingly.', capacityKg: 8, note: 'Higher torque needs the force limits and the workspace limits checked again in the risk assessment.' },
            ],
        },
        { id: 'sensors', label: 'Additional sensors', kind: 'sensors', multi: true, options: [{ id: 'camera', label: 'Patient-facing camera', description: 'Camera on the display mast for posture observation.', loadKg: 0 }] },
        {
            id: 'patient',
            label: 'Supported limb (practice)',
            kind: 'module',
            options: [
                { id: 'light', label: 'Light limb, 1.5 kg', description: 'Practice simulation load on the handle.', loadKg: 1.5 },
                { id: 'medium', label: 'Medium limb, 3 kg', description: 'Practice simulation load on the handle.', loadKg: 3 },
                { id: 'heavy', label: 'Heavy limb, 6 kg', description: 'Practice simulation load on the handle.', loadKg: 6 },
            ],
        },
    ];
    const defaultConfig: RobotConfig = { base: 'castors', handle: 'grip', drive: 'standard', sensors: [], patient: 'medium' };

    return {
        id: 'upper-limb-rehab-robot',
        familyId: 'fam-medical',
        robotType: 'Rehabilitation robot (upper limb)',
        detail: 'overview',
        name: 'Upper-Limb Rehabilitation Robot',
        genericLabel: 'Generic end-effector upper-limb rehabilitation robot',
        description:
            'Educational overview model of an end-effector rehabilitation robot: the patient holds a handle at the end of a two-link planar arm that can guide, assist or resist movements across a table. It makes no clinical or efficacy claims.',
        applications: ['Upper-limb rehabilitation and therapy exercises (supervised by a clinician)', 'Recording movement for therapy review'],
        characteristics: ['End-effector type: the patient holds a handle', 'Column height axis plus a two-link planar arm (shoulder, elbow)', 'Six-axis force/torque sensor under the handle', 'Practice simulation support capacity 5 kg'],
        provenance: 'Simplified educational model',
        provenanceNote: PROVENANCE_NOTE,
        industryIds: ['healthcare-and-medical-automation'],
        applicationIds: [],
        classificationId: '',
        components: comps,
        componentsFor: (cfg) => {
            const castors = sel(cfg, 'base', 'castors') === 'castors';
            const cam = multi(cfg, 'sensors').includes('camera');
            const forearm = sel(cfg, 'handle', 'grip') === 'forearm';
            return comps
                .filter((c) => (c.id === 'castors' ? castors : c.id === 'floor-mount' ? !castors : c.id === 'camera' ? cam : true))
                .map((c) => (c.id === 'handle' && forearm ? { ...c, name: 'Patient handle with forearm support' } : c));
        },
        joints: [
            { id: 'lift', name: 'Column height', type: 'prismatic', channel: 'zLift', min: -50, max: 150, home: 0, componentIds: ['column-motor', 'column-screw', 'lift-carriage'], description: 'Raises or lowers the whole arm to suit the patient and the table height.' },
            { id: 'shoulder', name: 'Shoulder', type: 'revolute', channel: 'qS', min: -100, max: 100, home: 0, componentIds: ['shoulder-motor', 'shoulder-reducer', 'link-1'], description: 'Swings link 1 in the horizontal plane.' },
            { id: 'elbow', name: 'Elbow', type: 'revolute', channel: 'qE', min: -140, max: 140, home: 0, componentIds: ['elbow-motor', 'elbow-belt', 'elbow-bearing', 'link-2'], description: 'Swings link 2 so the handle can reach any point of the table workspace.' },
            { id: 'handle', name: 'Handle roll', type: 'revolute', channel: 'qH', min: -90, max: 90, home: 0, componentIds: ['handle', 'handle-encoder'], description: 'Free rotation of the handle, measured by its encoder.' },
        ],
        sequences: [
            {
                id: 'reach-exercise',
                name: 'Reach-and-return exercise (demo)',
                description: 'A demonstration of a planar reaching exercise: out to targets and back to the centre. Practice simulation, not a therapy prescription.',
                poses: [
                    { label: 'Centre', joints: { lift: 0, shoulder: -35, elbow: 70, handle: 0 } },
                    { label: 'Reach forward', joints: { lift: 0, shoulder: -12, elbow: 25, handle: 0 } },
                    { label: 'Back to centre', joints: { lift: 0, shoulder: -35, elbow: 70, handle: 0 } },
                    { label: 'Reach left', joints: { lift: 0, shoulder: 30, elbow: 45, handle: -20 } },
                    { label: 'Back to centre', joints: { lift: 0, shoulder: -35, elbow: 70, handle: 0 } },
                    { label: 'Reach right', joints: { lift: 0, shoulder: -60, elbow: 40, handle: 20 } },
                    { label: 'Back to centre', joints: { lift: 0, shoulder: -35, elbow: 70, handle: 0 } },
                ],
            },
            {
                id: 'circle-exercise',
                name: 'Circle tracing (demo)',
                description: 'The handle traces a loop over the table, as in a coordination exercise shown on the patient display.',
                poses: [
                    { label: 'Start', joints: { lift: 0, shoulder: -20, elbow: 50 } },
                    { label: 'Quarter', joints: { lift: 0, shoulder: 10, elbow: 40 } },
                    { label: 'Half', joints: { lift: 0, shoulder: 15, elbow: 80 } },
                    { label: 'Three quarters', joints: { lift: 0, shoulder: -25, elbow: 95 } },
                    { label: 'Start', joints: { lift: 0, shoulder: -20, elbow: 50 } },
                ],
            },
            {
                id: 'joint-check',
                name: 'Joint check (start-up test)',
                description: 'Moves the column and each arm joint a little each way, as in a start-up check with no patient on the device.',
                poses: [
                    { label: 'Home', joints: { lift: 0, shoulder: 0, elbow: 0, handle: 0 } },
                    { label: 'Column up', joints: { lift: 120, shoulder: 0, elbow: 0, handle: 0 } },
                    { label: 'Column down', joints: { lift: -40, shoulder: 0, elbow: 0, handle: 0 } },
                    { label: 'Shoulder left', joints: { lift: 0, shoulder: 60, elbow: 0, handle: 0 } },
                    { label: 'Shoulder right', joints: { lift: 0, shoulder: -60, elbow: 0, handle: 0 } },
                    { label: 'Elbow in', joints: { lift: 0, shoulder: 0, elbow: 110, handle: 0 } },
                    { label: 'Elbow out', joints: { lift: 0, shoulder: 0, elbow: -110, handle: 0 } },
                    { label: 'Handle roll', joints: { lift: 0, shoulder: 0, elbow: 0, handle: 70 } },
                    { label: 'Home', joints: { lift: 0, shoulder: 0, elbow: 0, handle: 0 } },
                ],
            },
        ],
        sim: { payloadKg: 5, reachMm: 640, repeatabilityMm: 1, speedNote: 'Practice simulation: slow, smooth movements; handle speed is limited by the controller to suit the exercise.', massKg: 120, moveSeconds: 2.5 },
        learn: {
            definition: verified('Medical robots are a separate ISO category in IFR statistics; one of their subclasses is rehabilitation and non-invasive therapy. This is an educational overview model of an upper-limb rehabilitation robot of the end-effector type.', SRC.classes),
            purpose: generic('Lets a clinician set up repeatable, measured arm movement exercises in which the robot guides, assists or resists the patient through the handle. This educational model makes no claim about clinical effectiveness.'),
            workingPrinciple: generic('The force/torque sensor under the handle measures how the patient pushes. The controller turns that force into joint commands for the shoulder and elbow motors: it can follow the patient freely, add assistance towards a target, or add resistance, all within torque, speed and workspace limits set by the clinician.'),
            architecture: verified('A purpose-specific mechanism with precision actuators, encoders, force/torque sensors, a clinician/user interface, patient-contact components, cleanable covers, an emergency stop and mechanical release, and medical-device safety and traceability records.', FAMILY_EQUIPMENT),
            dof: generic('Column height (prismatic) for set-up, two planar joints (shoulder and elbow) that move the handle across the table, and a measured handle roll.'),
            materials: inferred('Machined aluminium links and a steel base frame under smooth, cleanable covers; the patient-contact handle is a cleanable plastic grip.', FAMILY_EQUIPMENT, SRC.materials),
            actuation: verified('Precision actuators: here a motor with planetary reducer at the shoulder, a belt-driven elbow motor and a lead-screw column lift.', FAMILY_EQUIPMENT),
            sensors: verified('Encoders, force/torque sensors and an imaging or camera interface.', FAMILY_EQUIPMENT),
            controller: inferred('Controller in the base with a clinician touchscreen for exercise set-up and a patient display that shows the task.', FAMILY_EQUIPMENT),
            advantages: ['Repeatable, measurable movements', 'Assistance and resistance can be set per exercise', 'Movement data can be recorded for the clinician to review'],
            limitations: ['Works in a horizontal plane only (plus height set-up)', 'Needs clinician set-up and supervision', 'Patient-contact parts must be cleaned between patients', 'Educational overview model: real devices follow medical-device regulation and their own documentation'],
            maintenance: ['Clean and disinfect the handle and covers between patients', 'Check that the emergency stops and the mechanical brake release work before use', 'Check the force/torque sensor zero with the handle unloaded', 'Check the castor locks', 'Keep the safety and traceability records up to date'],
            commonFaults: ['Force/torque sensor offset after an overload', 'Encoder or cable faults on the arm', 'Lead screw wear on the column', 'Reducer wear at the shoulder'],
            industrialUsage: verified('Medical robots cover surgery, rehabilitation and non-invasive therapy, and diagnostics and lab analysis.', SRC.classes),
        },
        assembly: steps(comps, [
            { component: 'base-frame', on: null, point: 'Floor of the assembly area', orient: ['Column seat at the back, open side towards the table', 'Column seat at the front'], connect: [['mechanical', 'Check the frame is flat and the column seat is square']], explain: 'The frame carries everything; the column stands at the back so the arm reaches forward over the table.', hint: 'Start with the frame.' },
            { component: 'castors', on: 'base-frame', point: 'Four corner plates under the frame', orient: ['Locking pedals pointing outwards', 'Pedals pointing under the frame'], connect: [['mechanical', 'Bolt each castor to its corner plate'], ['mechanical', 'Check each lock holds the robot still']], explain: 'The castors let staff move the robot; the locks keep it still while the patient pushes on the handle.', hint: 'Under the four corners.' },
            { component: 'floor-mount', on: 'base-frame', point: 'Under the frame', orient: ['Levelling feet at the corners', 'Feet in the middle'], connect: [['mechanical', 'Fit the levelling feet and level the frame'], ['mechanical', 'Anchor the plate to the floor']], explain: 'A fixed installation stands on levelling feet and is anchored.', hint: 'Under the frame.' },
            { component: 'power-supply', on: 'base-frame', point: 'Left bay of the base', orient: ['Mains inlet at the back', 'Mains inlet facing the patient'], connect: [['electrical', 'Connect the protective earth first'], ['electrical', 'Connect the mains inlet and fuse holder']], explain: 'The power supply turns mains into low-voltage supplies; the mains inlet faces away from the patient side.', hint: 'In the base, beside the controller.' },
            { component: 'controller', on: 'base-frame', point: 'Right bay of the base', orient: ['Status LED towards the front', 'Upside down'], connect: [['electrical', 'Connect the DC supply from the power supply'], ['electrical', 'Wire the emergency stop circuit to the safety inputs']], explain: 'The controller runs the force control and the joint loops.', hint: 'In the base.' },
            { component: 'column', on: 'base-frame', point: 'Column seat at the back of the frame', orient: ['Guide rails facing the lift carriage', 'Rotated 90 degrees'], connect: [['mechanical', 'Bolt the column to the frame and check it is vertical']], explain: 'The outer column holds the guide rails for the height axis.', hint: 'At the back of the frame.' },
            { component: 'column-motor', on: 'column', point: 'Bottom of the column', orient: ['Shaft up towards the lead screw', 'Shaft down'], connect: [['mechanical', 'Fit the motor and the shaft coupling'], ['electrical', 'Connect the motor cable to the controller']], explain: 'The lift motor turns the lead screw.', hint: 'Below the screw.' },
            { component: 'column-screw', on: 'column-motor', point: 'Coupling to the top bearing block', orient: ['Vertical, nut on the screw', 'Nut fitted the wrong way round'], connect: [['mechanical', 'Fit the screw in the coupling and the top bearing'], ['mechanical', 'Grease the screw as specified']], explain: 'The lead screw converts rotation into height and holds the load when the motor stops.', hint: 'Between the motor and the top bearing.' },
            { component: 'lift-carriage', on: 'column', point: 'Inside the outer column, on the guide rails', orient: ['Nut bracket at the back over the screw', 'Nut bracket at the front'], connect: [['mechanical', 'Slide the guide blocks onto the rails'], ['mechanical', 'Bolt the nut bracket to the lead screw nut']], explain: 'The carriage rides on the rails and is lifted by the nut.', hint: 'Inside the column.' },
            { component: 'shoulder-housing', on: 'lift-carriage', point: 'Top of the lift carriage', orient: ['Brake release lever on the right side', 'Lever facing the column'], connect: [['mechanical', 'Bolt the housing to the carriage']], explain: 'The shoulder housing carries the shoulder drive.', hint: 'On top of the carriage.' },
            { component: 'shoulder-motor', with: ['shoulder-encoder', 'shoulder-brake'], on: 'shoulder-housing', point: 'Under the housing, inside the carriage', orient: ['Shaft up into the reducer', 'Shaft down'], connect: [['mechanical', 'Fit the motor to the reducer input'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'The shoulder motor arrives with its brake and encoder fitted.', hint: 'It hangs under the shoulder housing.' },
            { component: 'shoulder-reducer', on: 'shoulder-housing', point: 'Top of the shoulder housing', orient: ['Output flange up', 'Output flange down'], connect: [['mechanical', 'Fit the reducer on the motor shaft and torque the bolts in a cross pattern']], explain: 'A low-ratio, low-backlash reducer keeps the arm smooth and easy to back-drive.', hint: 'On top of the housing.' },
            { component: 'brake-release', on: 'shoulder-housing', point: 'Right side of the shoulder housing', orient: ['Lever reachable from the clinician side', 'Lever behind the column'], connect: [['mechanical', 'Fit the lever and its cables to both brakes'], ['mechanical', 'Check both brakes release and re-apply']], explain: 'The mechanical release lets staff move the arm by hand with the power off, for example to free the patient.', hint: 'On the shoulder housing.', wrong: [['mechanical', 'Connect the release cable to the shoulder brake only'], ['electrical', 'Wire the release to a standard (non-safety) input instead of a mechanical link']] },
            { component: 'link-1', on: 'shoulder-reducer', point: 'Shoulder reducer output', orient: ['Link pointing forward over the table', 'Link pointing back'], connect: [['mechanical', 'Bolt link 1 to the reducer output']], explain: 'Link 1 swings with the shoulder.', hint: 'On the reducer output.' },
            { component: 'elbow-motor', with: ['elbow-encoder', 'elbow-brake'], on: 'link-1', point: 'Motor seat near the shoulder end of link 1', orient: ['Shaft down to the belt pulley', 'Shaft up'], connect: [['mechanical', 'Fit the motor and its pulley'], ['electrical', 'Connect motor power and brake'], ['feedback', 'Connect the encoder']], explain: 'Placing the elbow motor near the shoulder keeps the moving mass at the handle low, which makes the arm feel light to the patient.', hint: 'Near the shoulder, on link 1.' },
            { component: 'elbow-bearing', on: 'link-1', point: 'Elbow bore at the far end of link 1', orient: ['Bearing ring on the underside', 'Ring on the top side'], connect: [['mechanical', 'Press in the bearing and fit the housing screws']], explain: 'The elbow bearing carries link 2 under the handle forces.', hint: 'Far end of link 1.' },
            { component: 'link-2', on: 'elbow-bearing', point: 'Under the elbow bearing', orient: ['Link under link 1, handle end forward', 'Link above link 1'], connect: [['mechanical', 'Bolt link 2 to the bearing and the elbow pulley']], explain: 'Link 2 runs under link 1 and carries the handle.', hint: 'On the elbow bearing.' },
            { component: 'elbow-belt', on: 'elbow-motor', point: 'Elbow motor pulley to the elbow pulley', orient: ['Teeth inwards on both pulleys', 'Twisted'], connect: [['mechanical', 'Fit the belt and set the specified tension']], explain: 'The belt carries the elbow torque along link 1; correct tension prevents tooth jumping and lost position.', hint: 'Along link 1.' },
            { component: 'ft-sensor', on: 'link-2', point: 'Handle end of link 2', orient: ['Cable exit towards the elbow', 'Cable exit trapped under the handle'], connect: [['mechanical', 'Bolt the sensor on its locating pin'], ['data', 'Connect the sensor cable to the controller']], explain: 'The force/torque sensor measures every push and twist from the patient; it must sit directly under the handle.', hint: 'At the end of link 2.' },
            { component: 'handle', with: ['handle-encoder'], on: 'ft-sensor', point: 'Top of the force/torque sensor', orient: ['Grip upright', 'Grip tilted'], connect: [['mechanical', 'Fit the handle flange and its roll encoder'], ['feedback', 'Connect the roll encoder']], explain: 'The handle is the patient-contact component: smooth, cleanable and rounded.', hint: 'On the sensor.' },
            { component: 'cable-harness', on: 'controller', point: 'Controller to the column, arm, console and display', orient: ['Through the column cable chain with a service loop', 'Pulled tight over the joints'], connect: [['electrical', 'Connect motor, brake and encoder cables'], ['data', 'Connect the sensor, console and display cables']], explain: 'Cables need slack through the moving column and the shoulder, or they will fatigue.', hint: 'From the controller.' },
            { component: 'clinician-ui', on: 'base-frame', point: 'Console pole at the back left of the base', orient: ['Screen facing the clinician side', 'Screen facing the wall'], connect: [['mechanical', 'Fit the pole, swivel arm and touchscreen'], ['data', 'Connect the touchscreen to the controller']], explain: 'The clinician touchscreen sets the exercise and the limits.', hint: 'On its pole beside the column.' },
            { component: 'emergency-stop', on: 'clinician-ui', point: 'Top of the clinician console and front of the base', orient: ['Red button on a yellow collar, easy to reach', 'Behind the screen'], connect: [['electrical', 'Wire both buttons in the safety circuit'], ['electrical', 'Test that each button stops the arm and applies the brakes']], explain: 'Emergency stops must be easy to reach for the clinician; the stop function is tested before use.', hint: 'On the console and the base.' },
            { component: 'patient-display', on: 'base-frame', point: 'Display mast at the back right of the base', orient: ['Screen facing the patient chair', 'Screen facing the clinician'], connect: [['mechanical', 'Fit the mast and the monitor bracket'], ['data', 'Connect the display cable']], explain: 'The patient display shows the target path or game.', hint: 'Facing the patient.' },
            { component: 'camera', on: 'patient-display', point: 'Top of the patient display', orient: ['Looking at the patient', 'Looking at the ceiling'], connect: [['mechanical', 'Clamp the camera to the display'], ['data', 'Connect the camera cable']], explain: 'The camera gives the clinician a view of the patient posture.', hint: 'On top of the display.' },
            { component: 'covers', on: 'base-frame', point: 'Over the base, column and links', orient: ['Smooth side outwards, no gaps at the joints', 'Covers left loose'], connect: [['mechanical', 'Fit and screw every cover'], ['mechanical', 'Check there are no pinch points between covers']], explain: 'Covers are fitted last, after the checks, so the device can be wiped clean and fingers cannot reach moving parts.', hint: 'Last step.' },
        ]),
        repairs: [
            { ...encoderFault({ id: 'r-elbow-encoder', joint: 'Elbow', faulty: 'elbow-encoder', motor: 'elbow-motor', removeOrder: ['covers'], testJointId: 'elbow' }), safetyNote: MED_SAFETY },
            ftSensorDrift(),
            { ...linearAxisWear({ id: 'r-column-screw', joint: 'Column height axis', faulty: 'column-screw', drive: 'lead screw', removeOrder: ['covers'], testJointId: 'lift' }), safetyNote: MED_SAFETY },
            { ...reducerWear({ id: 'r-shoulder-reducer', joint: 'Shoulder', faulty: 'shoulder-reducer', removeOrder: ['covers', 'link-1'], testJointId: 'shoulder' }), safetyNote: MED_SAFETY },
            { ...cableFault({ id: 'r-cable-harness', joint: 'Column and arm', faulty: 'cable-harness', cable: 'internal cable harness', removeOrder: ['covers'], testJointId: 'lift' }), safetyNote: MED_SAFETY },
        ],
        customGroups: groups,
        defaultConfig,
        build: buildRehabRobot,
        frontAzimuthDeg: 35,
    };
}

/* =========================================================================================
 * 2. Educational desktop robot arm (hobby-servo kit)
 * ========================================================================================= */

type Axis = 'x' | 'y' | 'z';
const unit = (a: Axis, s = 1): Vec3 => [a === 'x' ? s : 0, a === 'y' ? s : 0, a === 'z' ? s : 0];
const add = (...vs: Vec3[]): Vec3 => vs.reduce((o, v) => [o[0] + v[0], o[1] + v[1], o[2] + v[2]], [0, 0, 0] as Vec3);
const mul = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
const CYL_ROT: Record<Axis, Vec3> = { x: ALONG['+x'], y: [0, 0, 0], z: ALONG['+z'] };

/** Box size with the given extents along the shaft, length and width axes. */
function sized(shaft: Axis, along: Axis, h: number, l: number, w: number): Vec3 {
    const out: Vec3 = [w, w, w];
    const idx = { x: 0, y: 1, z: 2 };
    out[idx[shaft]] = h;
    out[idx[along]] = l;
    return out;
}

/**
 * Hobby servo drawn axis-aligned: `at` is the output spline on the top face, `shaft` the output
 * direction (+axis), `along` the direction from the spline towards the body centre.
 */
function hobbyServo(b: RobotBuilder, parent: string, component: string, label: string, o: { at: Vec3; shaft: Axis; along: [Axis, 1 | -1]; s?: number; case?: string }): void {
    const s = o.s ?? 1;
    const H = 0.038 * s;
    const Lx = 0.04 * s;
    const W = 0.02 * s;
    const sd = unit(o.shaft);
    const ad = unit(o.along[0], o.along[1]);
    const centre = add(o.at, mul(sd, -H / 2), mul(ad, 0.01 * s));
    b.part(parent, component, `${label} case`, box(...sized(o.shaft, o.along[0], H, Lx, W)), o.case ?? 'plastic-black', { at: centre, behaviour: 'actuator', labelled: s >= 1 });
    const tabC = add(o.at, mul(sd, -0.008 * s), mul(ad, 0.01 * s));
    b.part(parent, component, `${label} mounting tabs`, box(...sized(o.shaft, o.along[0], 0.0025 * s, 0.054 * s, W)), o.case ?? 'plastic-black', { at: tabC });
    for (const k of [-1, 1]) b.part(parent, component, `${label} tab screw`, cyl(0.0015 * s, 0.006 * s, 8), 'steel', { at: add(tabC, mul(ad, k * 0.024 * s)), rot: CYL_ROT[o.shaft] });
    b.part(parent, component, `${label} output spline`, cyl(0.003 * s, 0.005 * s, 12), 'brass', { at: add(o.at, mul(sd, 0.0025 * s)), rot: CYL_ROT[o.shaft] });
    b.part(parent, component, `${label} gear cover dome`, cyl(0.007 * s, 0.003 * s, 16), o.case ?? 'plastic-black', { at: add(o.at, mul(sd, -0.0015 * s)), rot: CYL_ROT[o.shaft] });
}

/** Round servo horn with its centre screw, on the output spline. */
function servoHorn(b: RobotBuilder, parent: string, component: string, label: string, at: Vec3, shaft: Axis): void {
    b.part(parent, component, `${label} round servo horn`, cyl(0.011, 0.003, 24), 'plastic-light', { at, rot: CYL_ROT[shaft] });
    b.part(parent, component, `${label} horn screw`, cyl(0.0018, 0.003, 8), 'steel', { at: add(at, mul(unit(shaft), 0.002)), rot: CYL_ROT[shaft] });
}

export function buildEducationalArm(cfg: RobotConfig): SceneModel {
    const tool = sel(cfg, 'tool', 'gripper');
    const sensors = multi(cfg, 'sensors');
    const battery = sel(cfg, 'power', 'adapter') === 'battery';
    const metal = sel(cfg, 'drive', 'standard') === 'metal';
    const servoCase = metal ? 'paint-blue' : 'plastic-black';
    const b = new RobotBuilder('Educational desktop robot arm');

    // ---- Fixture: work mat with practice blocks ----
    b.part('root', 'work-mat', 'Printed work mat', box(0.5, 0.002, 0.45), 'plastic-grey', { at: [0, -0.001, 0.05] });
    b.part('root', 'work-mat', 'Practice block (red)', box(0.025, 0.025, 0.025), 'paint-red', { at: [0.1, 0.0125, 0.2] });
    b.part('root', 'work-mat', 'Practice block (yellow)', box(0.025, 0.025, 0.025), 'paint-yellow', { at: [-0.12, 0.0125, 0.18] });
    b.part('root', 'work-mat', 'Practice block (teal)', box(0.025, 0.025, 0.025), 'paint-teal', { at: [0.0, 0.0125, 0.25] });

    // ---- Base plate and feet ----
    for (const [x, z] of [[-0.115, -0.1], [0.115, -0.1], [-0.115, 0.06], [0.115, 0.06]] as [number, number][]) b.part('root', 'rubber-feet', 'Rubber foot', cyl(0.008, 0.006, 16), 'rubber', { at: [x, 0.003, z] });
    b.part('root', 'base-plate', 'Kit base plate', ext(roundedRect(0.26, 0.2, 0.012), 0.006, [], 0.001), 'alu-dark', { at: [0, 0.009, -0.02], labelled: true });
    for (const [x, z] of [[-0.115, -0.1], [0.115, -0.1], [-0.115, 0.06], [0.115, 0.06]] as [number, number][]) b.part('root', 'base-plate', 'Base plate screw', cyl(0.003, 0.002, 10), 'black-oxide', { at: [x, 0.013, z] });

    // ---- Base servo housing, base servo and turntable bearing ----
    for (const x of [-0.033, 0.033]) b.part('root', 'base-housing', 'Base servo housing side plate', box(0.004, 0.045, 0.05), 'alu-anodised', { at: [x, 0.0345, 0] });
    b.part('root', 'base-housing', 'Base servo housing top plate', ext(roundedRect(0.074, 0.06, 0.006), 0.004), 'alu-anodised', { at: [0, 0.059, 0] });
    for (const [x, z] of [[-0.03, -0.022], [0.03, -0.022], [-0.03, 0.022], [0.03, 0.022]] as [number, number][]) b.part('root', 'base-housing', 'Housing top plate screw', cyl(0.0025, 0.002, 8), 'black-oxide', { at: [x, 0.062, z] });
    hobbyServo(b, 'root', 'base-servo', 'Base rotation servo', { at: [0, 0.05, 0], shaft: 'y', along: ['x', -1], case: servoCase });
    b.part('root', 'turntable-bearing', 'Turntable bearing outer ring', tube(0.04, 0.03, 0.006), 'steel', { at: [0, 0.064, 0] });
    b.part('root', 'turntable-bearing', 'Turntable bearing ball race', torus(0.035, 0.0025), 'steel-dark', { at: [0, 0.064, 0], rot: [90, 0, 0] });

    // ---- J1 base rotation ----
    const T = b.group('kit-base-turn', 'root', { at: [0, 0.067, 0], ex: [0, 0.05, 0], motions: [{ kind: 'rotate', axis: 'y', channel: 'q1' }], label: 'Base rotation' });
    servoHorn(b, T, 'base-horn', 'Base', [0, -0.004, 0], 'y');
    b.part(T, 'turntable-plate', 'Turntable plate', cyl(0.048, 0.004, 40), 'alu-anodised', { at: [0, 0.002, 0] });
    for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        b.part(T, 'turntable-plate', 'Turntable plate screw', cyl(0.002, 0.002, 8), 'black-oxide', { at: [0.03 * Math.cos(a), 0.005, 0.03 * Math.sin(a)] });
    }
    b.part(T, 'shoulder-mount', 'Shoulder servo mount base', box(0.05, 0.003, 0.034), 'alu', { at: [0, 0.0055, 0] });
    for (const z of [-0.0115, 0.0115]) b.part(T, 'shoulder-mount', 'Shoulder servo clamp plate', box(0.03, 0.03, 0.003), 'alu', { at: [0, 0.022, z] });
    hobbyServo(b, T, 'shoulder-servo', 'Shoulder servo', { at: [0.019, 0.038, 0], shaft: 'x', along: ['y', -1], case: servoCase });
    cableRun(b, T, 'wiring-harness', 'Shoulder servo lead (through the turntable)', [[-0.012, 0.012, -0.011], [-0.03, 0.002, -0.03], [-0.045, -0.02, -0.04]], 0.0015, 'cable-orange');

    // ---- J2 shoulder ----
    const S = b.group('kit-shoulder', T, { at: [0, 0.038, 0], ex: [0, 0.05, 0.05], motions: [{ kind: 'rotate', axis: 'x', channel: 'q2' }], label: 'Shoulder' });
    servoHorn(b, S, 'shoulder-horn', 'Shoulder', [0.0235, 0, 0], 'x');
    b.part(S, 'shoulder-horn', 'Shoulder back pivot bearing', cyl(0.005, 0.004, 16), 'steel', { at: [-0.0225, 0, 0], rot: ALONG['+x'] });
    for (const x of [-0.026, 0.026]) b.part(S, 'upper-link', 'Shoulder U-bracket leg', box(0.002, 0.045, 0.026), 'alu', { at: [x, 0.012, 0] });
    b.part(S, 'upper-link', 'Shoulder U-bracket base', box(0.054, 0.002, 0.026), 'alu', { at: [0, 0.035, 0] });
    for (const x of [-0.026, 0.026]) b.part(S, 'upper-link', 'Upper arm side plate', box(0.002, 0.08, 0.026), 'alu', { at: [x, 0.075, 0], labelled: x > 0 });
    b.part(S, 'upper-link', 'Upper arm cross spacer', box(0.05, 0.004, 0.026), 'alu', { at: [0, 0.113, 0] });
    for (const z of [-0.0115, 0.0115]) b.part(S, 'upper-link', 'Elbow servo clamp plate', box(0.03, 0.035, 0.002), 'alu', { at: [0, 0.125, z] });
    for (const x of [-0.0275, 0.0275]) for (const y of [0.05, 0.1]) for (const z of [-0.008, 0.008]) b.part(S, 'upper-link', 'Upper arm bracket screw', cyl(0.0015, 0.003, 8), 'black-oxide', { at: [x, y, z], rot: ALONG['+x'] });
    hobbyServo(b, S, 'elbow-servo', 'Elbow servo', { at: [0.019, 0.14, 0], shaft: 'x', along: ['y', -1], case: servoCase });
    cableRun(b, S, 'wiring-harness', 'Upper arm servo leads', [[0, 0.04, -0.016], [0, 0.08, -0.017], [0, 0.12, -0.016]], 0.0015, 'cable-orange', true);

    // ---- J3 elbow ----
    const E = b.group('kit-elbow', S, { at: [0, 0.14, 0], ex: [0, 0.05, 0.05], motions: [{ kind: 'rotate', axis: 'x', channel: 'q3' }], label: 'Elbow' });
    servoHorn(b, E, 'elbow-horn', 'Elbow', [0.0235, 0, 0], 'x');
    b.part(E, 'elbow-horn', 'Elbow back pivot bearing', cyl(0.005, 0.004, 16), 'steel', { at: [-0.0225, 0, 0], rot: ALONG['+x'] });
    for (const x of [-0.026, 0.026]) b.part(E, 'forearm-link', 'Elbow U-bracket leg', box(0.002, 0.026, 0.045), 'alu', { at: [x, 0, 0.012] });
    b.part(E, 'forearm-link', 'Elbow U-bracket base', box(0.054, 0.026, 0.002), 'alu', { at: [0, 0, 0.035] });
    for (const x of [-0.026, 0.026]) b.part(E, 'forearm-link', 'Forearm side plate', box(0.002, 0.026, 0.06), 'alu', { at: [x, 0, 0.065], labelled: x > 0 });
    b.part(E, 'forearm-link', 'Forearm cross spacer', box(0.05, 0.026, 0.004), 'alu', { at: [0, 0, 0.097] });
    for (const y of [-0.0115, 0.0115]) b.part(E, 'forearm-link', 'Wrist servo clamp plate', box(0.03, 0.002, 0.035), 'alu', { at: [0, y, 0.1175] });
    for (const x of [-0.0275, 0.0275]) for (const z of [0.05, 0.08]) b.part(E, 'forearm-link', 'Forearm bracket screw', cyl(0.0015, 0.003, 8), 'black-oxide', { at: [x, 0, z], rot: ALONG['+x'] });
    hobbyServo(b, E, 'wrist-servo', 'Wrist servo', { at: [0.019, 0, 0.13], shaft: 'x', along: ['z', -1], case: servoCase });

    // ---- J4 wrist and tool ----
    const W = b.group('kit-wrist', E, { at: [0, 0, 0.13], ex: [0, 0, 0.06], motions: [{ kind: 'rotate', axis: 'x', channel: 'q4' }], label: 'Wrist' });
    servoHorn(b, W, 'wrist-horn', 'Wrist', [0.0235, 0, 0], 'x');
    b.part(W, 'wrist-horn', 'Wrist back pivot bearing', cyl(0.005, 0.004, 16), 'steel', { at: [-0.0225, 0, 0], rot: ALONG['+x'] });
    for (const x of [-0.026, 0.026]) b.part(W, 'wrist-bracket', 'Wrist U-bracket leg', box(0.002, 0.026, 0.04), 'alu', { at: [x, 0, 0.01] });
    b.part(W, 'wrist-bracket', 'Wrist U-bracket base', box(0.054, 0.026, 0.002), 'alu', { at: [0, 0, 0.031] });
    if (tool === 'pen') {
        b.part(W, 'gripper', 'Pen holder clamp block', box(0.03, 0.03, 0.02), 'plastic-light', { at: [0, 0, 0.042] });
        b.part(W, 'gripper', 'Pen holder thumb screw', cyl(0.004, 0.01, 12), 'steel', { at: [0.02, 0, 0.042], rot: ALONG['+x'] });
        b.part(W, 'gripper', 'Drawing pen', cyl(0.005, 0.12, 16), 'paint-blue', { at: [0, 0, 0.07], rot: ALONG['+z'] });
        b.part(W, 'gripper', 'Drawing pen tip', cyl(0.0015, 0.01, 8, 0.005), 'plastic-black', { at: [0, 0, 0.135], rot: ALONG['+z'] });
    } else {
        b.part(W, 'gripper', 'Kit gripper base plate', box(0.05, 0.03, 0.003), 'plastic-light', { at: [0, 0, 0.034] });
        b.part(W, 'gripper', 'Kit gripper body plate', box(0.05, 0.006, 0.045), 'plastic-light', { at: [0, 0, 0.058] });
        for (const x of [-0.009, 0.009]) b.part(W, 'gripper', 'Gripper jaw gear', cyl(0.009, 0.003, 20), 'plastic-light', { at: [x, 0.0045, 0.072] });
        hobbyServo(b, W, 'gripper-servo', 'Gripper micro servo', { at: [0, 0.027, 0.05], shaft: 'y', along: ['z', -1], s: 0.6, case: 'paint-blue' });
        for (const side of [1, -1]) {
            const fg = b.group(b.uid('kit-jaw'), W, { at: [side * 0.012, 0, 0.08], label: 'Gripper jaw', motions: [{ kind: 'translate', axis: 'x', channel: 'tool', scale: -side * 0.008 }] });
            b.part(fg, 'gripper', 'Kit gripper jaw finger', box(0.004, 0.018, 0.045), 'plastic-light', { at: [0, 0, 0.0225], behaviour: 'translating' });
            b.part(fg, 'gripper', 'Kit gripper jaw pad', box(0.002, 0.014, 0.03), 'rubber', { at: [-side * 0.003, 0, 0.03] });
        }
    }

    // ---- Electronics on the base plate ----
    for (const [x, z] of [[-0.095, -0.107], [-0.035, -0.107], [-0.095, -0.063], [-0.035, -0.063]] as [number, number][]) b.part('root', 'microcontroller', 'Microcontroller board standoff', cyl(0.0025, 0.008, 8), 'brass', { at: [x, 0.016, z] });
    b.part('root', 'microcontroller', 'Microcontroller board', box(0.068, 0.0016, 0.053), 'pcb', { at: [-0.065, 0.0208, -0.085], behaviour: 'controller', labelled: true });
    b.part('root', 'microcontroller', 'Microcontroller chip', box(0.018, 0.002, 0.008), 'plastic-black', { at: [-0.06, 0.0226, -0.08] });
    b.part('root', 'microcontroller', 'Board USB socket', box(0.012, 0.011, 0.016), 'steel', { at: [-0.095, 0.027, -0.1] });
    b.part('root', 'microcontroller', 'Board DC barrel jack', box(0.014, 0.011, 0.009), 'plastic-black', { at: [-0.093, 0.027, -0.07] });
    for (const z of [-0.11, -0.06]) b.part('root', 'microcontroller', 'Board pin header strip', box(0.05, 0.008, 0.0025), 'plastic-black', { at: [-0.06, 0.0256, z] });
    b.part('root', 'microcontroller', 'Board power LED', box(0.003, 0.0015, 0.002), 'led-green', { at: [-0.04, 0.0224, -0.09], behaviour: 'indicator' });
    b.part('root', 'microcontroller', 'Board reset button', cyl(0.002, 0.002, 10), 'plastic-light', { at: [-0.045, 0.0228, -0.075] });
    for (const [x, z] of [[0.038, -0.094], [0.092, -0.094], [0.038, -0.076], [0.092, -0.076]] as [number, number][]) b.part('root', 'servo-driver', 'Servo driver standoff', cyl(0.0025, 0.008, 8), 'brass', { at: [x, 0.016, z] });
    b.part('root', 'servo-driver', 'Servo driver board', box(0.062, 0.0016, 0.025), 'pcb', { at: [0.065, 0.0208, -0.085], behaviour: 'controller', labelled: true });
    b.part('root', 'servo-driver', 'PWM driver chip', box(0.01, 0.002, 0.008), 'plastic-black', { at: [0.07, 0.0226, -0.085] });
    for (let i = 0; i < 4; i += 1) b.part('root', 'servo-driver', 'Servo output header', box(0.0026, 0.009, 0.008), 'plastic-black', { at: [0.042 + i * 0.006, 0.026, -0.08] });
    b.part('root', 'servo-driver', 'Servo power terminal block', box(0.01, 0.009, 0.008), 'paint-blue', { at: [0.09, 0.026, -0.093] });
    b.part('root', 'servo-driver', 'Smoothing capacitor', cyl(0.004, 0.01, 12), 'alu', { at: [0.08, 0.027, -0.078] });

    // ---- Power, USB and harness ----
    if (battery) {
        b.part('root', 'power-supply', 'Rechargeable battery pack', box(0.07, 0.03, 0.05), 'battery-pack', { at: [0.2, 0.015, -0.08] });
        b.part('root', 'power-supply', 'Battery pack switch', box(0.012, 0.006, 0.008), 'plastic-black', { at: [0.2, 0.033, -0.07] });
    } else {
        b.part('root', 'power-supply', 'DC power adapter', box(0.07, 0.035, 0.05), 'plastic-black', { at: [0.2, 0.0175, -0.08] });
        cableRun(b, 'root', 'power-supply', 'Adapter mains cord', [[0.235, 0.017, -0.08], [0.26, 0.008, -0.11], [0.27, 0.003, -0.16]], 0.002, 'cable-black');
    }
    cableRun(b, 'root', 'power-supply', 'DC supply lead', [[0.165, 0.02, -0.08], [0.13, 0.016, -0.1], [0.095, 0.03, -0.093]], 0.0018, 'cable-black');
    b.part('root', 'usb-cable', 'USB cable plug', box(0.012, 0.008, 0.02), 'plastic-grey', { at: [-0.107, 0.027, -0.1] });
    cableRun(b, 'root', 'usb-cable', 'USB cable', [[-0.113, 0.027, -0.1], [-0.14, 0.02, -0.12], [-0.2, 0.004, -0.17]], 0.0022, 'cable-grey');
    cableRun(b, 'root', 'wiring-harness', 'Base servo lead', [[-0.031, 0.02, 0.0], [-0.04, 0.016, -0.04], [0.0, 0.016, -0.06], [0.045, 0.028, -0.08]], 0.0015, 'cable-orange');
    cableRun(b, 'root', 'wiring-harness', 'Board-to-driver jumper wires', [[-0.035, 0.026, -0.09], [0.0, 0.035, -0.09], [0.035, 0.026, -0.09]], 0.0012, 'cable-grey');

    // ---- Optional sensors ----
    if (sensors.includes('ultrasonic')) {
        b.part('root', 'ultrasonic', 'Ultrasonic sensor bracket', box(0.045, 0.003, 0.015), 'alu', { at: [0, 0.0135, 0.07] });
        b.part('root', 'ultrasonic', 'Ultrasonic sensor board', box(0.045, 0.02, 0.0016), 'pcb', { at: [0, 0.025, 0.077] });
        for (const x of [-0.013, 0.013]) b.part('root', 'ultrasonic', 'Ultrasonic transducer', cyl(0.008, 0.012, 20), 'alu', { at: [x, 0.025, 0.084], rot: ALONG['+z'] });
    }
    if (sensors.includes('camera')) {
        b.part('root', 'camera', 'Camera mast', cyl(0.005, 0.25, 12), 'alu', { at: [0.115, 0.137, -0.03] });
        b.part('root', 'camera', 'Camera mast clamp', box(0.016, 0.012, 0.016), 'plastic-black', { at: [0.115, 0.018, -0.03] });
        camera(b, 'root', 'camera', 'Kit overhead camera', { at: [0.115, 0.27, -0.015], rot: [60, 0, 0], s: 0.025 });
    }
    // Small cable tie marker spheres on the harness near the driver.
    b.part('root', 'wiring-harness', 'Harness cable tie', sphere(0.003), 'plastic-black', { at: [0.0, 0.016, -0.06] });

    return b.model({
        viewDistance: 0.95,
        target: [0, 0.12, 0.02],
        provenance:
            'Simplified educational model created by the platform: a generic four-axis hobby-servo desktop arm kit. Proportions are typical of such kits; they are not any kit maker’s dimensions.',
        omissions: ['Servo internals (motor, gear train and position potentiometer) are not drawn.', 'Board components are reduced to the main chips and connectors.', 'Individual servo extension wires are drawn as bundles.'],
    });
}

const KIT_SAFETY = 'Unplug the power supply and the USB cable before touching the wiring or the servos. The voltages are low, but a powered servo can pinch fingers and a short circuit can overheat wires.';

function kitRepair(r: Omit<RepairScenario, 'safetyNote'>): RepairScenario {
    return { ...r, safetyNote: KIT_SAFETY };
}

export function makeEducationalArm(): RobotModelSource {
    const servoMat = 'Plastic case with a small DC motor, a plastic or metal gear train and a position potentiometer.';
    const bracketMat = 'Bent aluminium sheet bracket with machine screws.';
    const comps: ComponentDef[] = [
        assembly('robot', 'Educational desktop arm kit', null, 'Arm, electronics and power for a four-axis hobby-servo arm.'),
        assembly('kit-base', 'Base', 'robot', 'Base plate, feet, base servo and turntable.'),
        comp('base-plate', 'Base plate', 'structure', 'kit-base', 'Flat plate that carries the arm and the boards.', { material: 'Anodised aluminium or acrylic plate.', specs: [practice('Size', '260 x 200 mm')] }),
        comp('rubber-feet', 'Rubber feet', 'structure', 'kit-base', 'Stop the arm sliding on the desk when it moves fast.', { material: 'Self-adhesive rubber pads.' }),
        comp('base-housing', 'Base servo housing', 'structure', 'kit-base', 'Holds the base servo upright under the turntable.', { material: bracketMat }),
        comp('base-servo', 'Base rotation servo', 'actuator', 'kit-base', 'Turns the whole arm about the vertical axis.', { material: servoMat, specs: [practice('Stall torque', '1.0 N m at 6 V'), typical('Travel', 'about 180 degrees')] }),
        comp('base-horn', 'Base servo horn', 'transmission', 'kit-base', 'Round horn that couples the base servo spline to the turntable plate.', { material: 'Plastic or aluminium horn with a centre screw.' }),
        comp('turntable-bearing', 'Turntable bearing', 'bearing', 'kit-base', 'Ball bearing ring that carries the arm weight so the base servo only has to turn it.', { material: 'Steel rings with steel balls.', partRef: 'rolling-bearing' }),
        comp('turntable-plate', 'Turntable plate', 'structure', 'kit-base', 'Rotating plate that carries the shoulder.', { material: 'Aluminium disc.' }),
        assembly('kit-arm', 'Arm', 'robot', 'Shoulder, elbow and wrist servos with their brackets and the gripper.'),
        comp('shoulder-mount', 'Shoulder servo mount', 'structure', 'kit-arm', 'Clamps the shoulder servo to the turntable.', { material: bracketMat }),
        comp('shoulder-servo', 'Shoulder servo', 'actuator', 'kit-arm', 'Lifts and lowers the whole arm: the joint with the highest load.', { material: servoMat, specs: [practice('Stall torque', '1.5 N m at 6 V')] }),
        comp('shoulder-horn', 'Shoulder servo horn', 'transmission', 'kit-arm', 'Couples the shoulder servo spline to the upper arm bracket.', { material: 'Plastic or aluminium horn with a centre screw.' }),
        comp('upper-link', 'Upper arm (U-brackets and plates)', 'structure', 'kit-arm', 'Aluminium U-brackets and side plates between shoulder and elbow.', { material: bracketMat, specs: [practice('Length', '140 mm')] }),
        comp('elbow-servo', 'Elbow servo', 'actuator', 'kit-arm', 'Bends the forearm.', { material: servoMat, specs: [practice('Stall torque', '1.0 N m at 6 V')] }),
        comp('elbow-horn', 'Elbow servo horn', 'transmission', 'kit-arm', 'Couples the elbow servo spline to the forearm bracket.', { material: 'Plastic or aluminium horn with a centre screw.' }),
        comp('forearm-link', 'Forearm (U-bracket and plates)', 'structure', 'kit-arm', 'Brackets between elbow and wrist; carries the wrist servo.', { material: bracketMat, specs: [practice('Length', '130 mm')] }),
        comp('wrist-servo', 'Wrist servo', 'actuator', 'kit-arm', 'Tilts the gripper up and down.', { material: servoMat, specs: [practice('Stall torque', '0.6 N m at 6 V')] }),
        comp('wrist-horn', 'Wrist servo horn', 'transmission', 'kit-arm', 'Couples the wrist servo spline to the wrist bracket.', { material: 'Plastic or aluminium horn with a centre screw.' }),
        comp('wrist-bracket', 'Wrist bracket', 'structure', 'kit-arm', 'U-bracket that carries the gripper.', { material: bracketMat }),
        comp('gripper', 'Two-jaw gripper', 'end-effector', 'kit-arm', 'Geared jaws that close on light objects such as foam or wooden blocks.', { material: 'Plastic or aluminium jaws with rubber pads.', partRef: 'parallel-gripper', specs: [practice('Opening', '30 mm')] }),
        comp('gripper-servo', 'Gripper micro servo', 'actuator', 'gripper', 'Small servo that turns the jaw gears to open and close the gripper.', { material: servoMat, specs: [practice('Stall torque', '0.15 N m at 5 V')] }),
        assembly('kit-electronics', 'Electronics and power', 'robot', 'Boards, power supply, cables and optional sensors.'),
        comp('microcontroller', 'Microcontroller board', 'controller', 'kit-electronics', 'Runs the student program: reads inputs and sends position commands to the servo driver.', { material: 'Printed circuit board with a microcontroller, USB socket, DC jack and pin headers.', specs: [practice('Logic voltage', '5 V')] }),
        comp('servo-driver', 'Servo driver board', 'controller', 'kit-electronics', 'Generates the pulse signal for each servo and distributes the servo power from its terminal block.', { material: 'Printed circuit board with a PWM driver chip, servo headers and a screw terminal.', specs: [practice('Channels', '16')] }),
        comp('power-supply', 'Power supply (DC adapter)', 'power', 'kit-electronics', 'Supplies the servos through the driver board; it must deliver the peak current of several servos moving at once.', { material: 'Plastic-cased DC adapter with a barrel plug lead.', specs: [practice('Output', '6 V, 5 A')] }),
        comp('usb-cable', 'USB cable', 'cabling', 'kit-electronics', 'Connects the microcontroller to the computer for programming and power to the logic.', { material: 'Shielded USB cable with moulded plugs.' }),
        comp('wiring-harness', 'Servo wiring harness', 'cabling', 'kit-electronics', 'Three-wire servo leads (ground, power, signal) and jumper wires between the boards.', { material: 'Thin stranded copper wires with plug connectors and cable ties.' }),
        comp('ultrasonic', 'Ultrasonic distance sensor', 'sensor', 'kit-electronics', 'Measures the distance to an object in front of the arm.', { material: 'Circuit board with two ultrasonic transducers.', partRef: 'ultrasonic-sensor' }),
        comp('camera', 'Overhead camera', 'sensor', 'kit-electronics', 'Looks down on the work mat so a program can find coloured blocks.', { material: 'Small camera module on an aluminium mast.', partRef: '2d-camera' }),
        comp('work-mat', 'Work mat with practice blocks', 'structure', 'robot', 'Desk mat and blocks used in the exercises (not part of the arm).', { material: 'Printed plastic mat and painted wooden blocks.', fixture: true }),
    ];

    const groups: CustomGroup[] = [
        {
            id: 'tool',
            label: 'Tool',
            kind: 'end-effector',
            options: [
                { id: 'gripper', label: 'Two-jaw gripper', description: 'Micro-servo gripper for blocks.', loadKg: 0.03 },
                { id: 'pen', label: 'Pen holder', description: 'Holds a pen for drawing exercises; no gripper servo.', loadKg: 0.015 },
            ],
        },
        {
            id: 'drive',
            label: 'Servos',
            kind: 'drive',
            options: [
                { id: 'standard', label: 'Standard plastic-gear servos', description: 'Low-cost servos for light blocks.', capacityKg: 0.15 },
                { id: 'metal', label: 'Metal-gear servos', description: 'Stronger gears that survive stalls better.', capacityKg: 0.3, note: 'Metal-gear servos draw more current: check the power supply rating.' },
            ],
        },
        {
            id: 'sensors',
            label: 'Sensors',
            kind: 'sensors',
            multi: true,
            options: [
                { id: 'ultrasonic', label: 'Ultrasonic distance sensor', description: 'On the front of the base plate.', loadKg: 0 },
                { id: 'camera', label: 'Overhead camera', description: 'On a mast beside the arm.', loadKg: 0 },
            ],
        },
        {
            id: 'power',
            label: 'Power supply',
            kind: 'power',
            options: [
                { id: 'adapter', label: 'Mains DC adapter', description: 'Steady supply for the desk.' },
                { id: 'battery', label: 'Rechargeable battery pack', description: 'Portable; the voltage falls as it discharges.', note: 'Servo speed and torque fall as the battery discharges.' },
            ],
        },
        {
            id: 'payload',
            label: 'Object to handle',
            kind: 'module',
            options: [
                { id: 'p20', label: 'Foam cube, 20 g', description: 'Practice simulation object.', loadKg: 0.02 },
                { id: 'p50', label: 'Wooden block, 50 g', description: 'Practice simulation object.', loadKg: 0.05 },
                { id: 'p150', label: 'Metal part, 150 g', description: 'Practice simulation object.', loadKg: 0.15 },
            ],
        },
    ];
    const defaultConfig: RobotConfig = { tool: 'gripper', drive: 'standard', sensors: [], power: 'adapter', payload: 'p20' };

    return {
        id: 'educational-desktop-arm',
        familyId: 'fam-educational-research',
        robotType: 'Educational desktop robot arm',
        detail: 'overview',
        name: 'Educational Desktop Robot Arm',
        genericLabel: 'Generic four-axis educational desktop arm kit',
        description: 'Small four-axis arm kit built from hobby servos, aluminium brackets and a microcontroller board: used to learn kinematics, programming and basic control.',
        applications: ['Teaching robot kinematics and programming', 'Pick-and-place and drawing exercises', 'Prototyping simple control ideas'],
        characteristics: ['4 axes plus a micro-servo gripper', 'Hobby servos with aluminium U-brackets', 'Microcontroller board and servo driver board', 'Practice simulation payload 0.15 kg'],
        provenance: 'Simplified educational model',
        provenanceNote: PROVENANCE_NOTE,
        industryIds: ['research-and-development'],
        applicationIds: [],
        classificationId: 'articulated-robots',
        components: comps,
        componentsFor: (cfg) => {
            const s = multi(cfg, 'sensors');
            const pen = sel(cfg, 'tool', 'gripper') === 'pen';
            const battery = sel(cfg, 'power', 'adapter') === 'battery';
            return comps
                .filter((c) => (c.id === 'ultrasonic' ? s.includes('ultrasonic') : c.id === 'camera' ? s.includes('camera') : c.id === 'gripper-servo' ? !pen : true))
                .map((c) => {
                    if (c.id === 'gripper' && pen) return { ...c, name: 'Pen holder', role: 'Clamps a pen so the arm can draw.', partRef: undefined };
                    if (c.id === 'power-supply' && battery) return { ...c, name: 'Power supply (battery pack)', material: 'Rechargeable battery pack in a plastic case.' };
                    return c;
                });
        },
        joints: [
            { id: 'base', name: 'J1 base rotation', type: 'revolute', channel: 'q1', min: -90, max: 90, home: 0, componentIds: ['base-servo', 'base-horn', 'turntable-plate'], description: 'Turns the arm left and right.' },
            { id: 'shoulder', name: 'J2 shoulder', type: 'revolute', channel: 'q2', min: -60, max: 60, home: 0, componentIds: ['shoulder-servo', 'shoulder-horn', 'upper-link'], description: 'Leans the upper arm forward and back.' },
            { id: 'elbow', name: 'J3 elbow', type: 'revolute', channel: 'q3', min: -60, max: 90, home: 0, componentIds: ['elbow-servo', 'elbow-horn', 'forearm-link'], description: 'Raises and lowers the forearm.' },
            { id: 'wrist', name: 'J4 wrist pitch', type: 'revolute', channel: 'q4', min: -90, max: 90, home: 0, componentIds: ['wrist-servo', 'wrist-horn', 'wrist-bracket'], description: 'Tilts the gripper.' },
        ],
        sequences: [
            {
                id: 'block-pick',
                name: 'Pick up a block and move it',
                description: 'Picks a practice block in front of the arm and places it to the side.',
                poses: [
                    { label: 'Home', joints: { base: 0, shoulder: 0, elbow: 0, wrist: 0 }, tool: 0 },
                    { label: 'Above block', joints: { base: 0, shoulder: 30, elbow: 40, wrist: 20 }, tool: 0 },
                    { label: 'Down to block', joints: { base: 0, shoulder: 45, elbow: 50, wrist: 35 }, tool: 0 },
                    { label: 'Close gripper', joints: { base: 0, shoulder: 45, elbow: 50, wrist: 35 }, tool: 1 },
                    { label: 'Lift', joints: { base: 0, shoulder: 20, elbow: 30, wrist: 10 }, tool: 1 },
                    { label: 'Turn', joints: { base: 70, shoulder: 20, elbow: 30, wrist: 10 }, tool: 1 },
                    { label: 'Place', joints: { base: 70, shoulder: 45, elbow: 50, wrist: 35 }, tool: 0 },
                    { label: 'Home', joints: { base: 0, shoulder: 0, elbow: 0, wrist: 0 }, tool: 0 },
                ],
            },
            {
                id: 'servo-check',
                name: 'Servo check (one joint at a time)',
                description: 'Moves each servo a little each way and back to centre, as students do after assembling the kit.',
                poses: [
                    { label: 'Centre', joints: { base: 0, shoulder: 0, elbow: 0, wrist: 0 }, tool: 0 },
                    { label: 'Base left', joints: { base: 60, shoulder: 0, elbow: 0, wrist: 0 }, tool: 0 },
                    { label: 'Base right', joints: { base: -60, shoulder: 0, elbow: 0, wrist: 0 }, tool: 0 },
                    { label: 'Shoulder forward', joints: { base: 0, shoulder: 40, elbow: 0, wrist: 0 }, tool: 0 },
                    { label: 'Shoulder back', joints: { base: 0, shoulder: -40, elbow: 0, wrist: 0 }, tool: 0 },
                    { label: 'Elbow down', joints: { base: 0, shoulder: 0, elbow: 60, wrist: 0 }, tool: 0 },
                    { label: 'Elbow up', joints: { base: 0, shoulder: 0, elbow: -40, wrist: 0 }, tool: 0 },
                    { label: 'Wrist down', joints: { base: 0, shoulder: 0, elbow: 0, wrist: 60 }, tool: 0 },
                    { label: 'Wrist up', joints: { base: 0, shoulder: 0, elbow: 0, wrist: -60 }, tool: 0 },
                    { label: 'Gripper close', joints: { base: 0, shoulder: 0, elbow: 0, wrist: 0 }, tool: 1 },
                    { label: 'Gripper open', joints: { base: 0, shoulder: 0, elbow: 0, wrist: 0 }, tool: 0 },
                ],
            },
        ],
        toolAction: { on: 'Close gripper', off: 'Open gripper' },
        sim: { payloadKg: 0.15, reachMm: 300, repeatabilityMm: 2, speedNote: 'Practice simulation: hobby servos move about 60 degrees in a few tenths of a second with no load.', massKg: 1.2, moveSeconds: 1 },
        learn: {
            definition: generic('A small desktop arm built from a kit of hobby servos, aluminium brackets and a microcontroller board, used to learn how robot arms are built and programmed.'),
            purpose: generic('Teaches kinematics, programming, wiring and basic control on a safe, low-cost arm.'),
            workingPrinciple: generic('Each hobby servo contains a DC motor, a gear train and a potentiometer: it turns its output to the angle given by the width of a control pulse. The program on the microcontroller computes the angles and the servo driver board sends the pulses.'),
            architecture: generic('Serial arm: base rotation, shoulder, elbow and wrist pitch, plus a micro-servo gripper. Servos are joined by U-brackets and servo horns.'),
            dof: generic('Four axes (base, shoulder, elbow, wrist pitch) plus the gripper.'),
            materials: generic('Bent aluminium brackets, an aluminium or acrylic base plate, plastic servo cases and horns, rubber feet and jaw pads.'),
            actuation: generic('Hobby servos (DC motor, gears and potentiometer feedback in one case) with a smaller micro servo for the gripper.'),
            sensors: generic('Position feedback is inside each servo and not read by the program; an ultrasonic sensor or a camera can be added for exercises.'),
            controller: generic('Microcontroller board programmed over USB, with a servo driver board for the pulse signals and the servo power.'),
            advantages: ['Low cost and safe to handle', 'Every part can be seen, changed and reprogrammed', 'Good for learning kinematics step by step'],
            limitations: ['Small payload and limited accuracy', 'Servo positions are not reported back to the program', 'Servos overheat if held against a load for long'],
            maintenance: ['Check that every horn screw is tight', 'Check the servo leads for pinching at the joints', 'Do not hold a servo stalled against an obstacle'],
            commonFaults: ['Servo stall and overheating', 'Loose servo horn or stripped spline', 'Power supply too weak: board resets when several servos move', 'Damaged servo lead'],
            industrialUsage: generic('Used in schools, universities and research labs for teaching and early prototypes; the same principles scale up to industrial arms.'),
        },
        assembly: steps(comps, [
            { component: 'base-plate', on: null, point: 'Desk or work mat', orient: ['Board mounting holes at the back', 'Board holes at the front'], connect: [['mechanical', 'Lay the plate flat on the desk']], explain: 'Everything mounts on the base plate; the boards sit at the back, away from the arm.', hint: 'Start with the plate.' },
            { component: 'rubber-feet', on: 'base-plate', point: 'Four corners underneath', orient: ['Under the plate corners', 'On top of the plate'], connect: [['mechanical', 'Stick a foot under each corner']], explain: 'Feet stop the arm walking across the desk when it moves fast.', hint: 'Under the corners.' },
            { component: 'base-housing', on: 'base-plate', point: 'Centre front of the plate', orient: ['Top plate hole over the servo spline', 'Rotated 90 degrees'], connect: [['mechanical', 'Screw the side plates to the base plate']], explain: 'The housing holds the base servo and carries the turntable bearing.', hint: 'In front of the boards.', wrong: [['mechanical', 'Fasten the housing with one screw only'], ['electrical', 'Route the servo lead between the housing and the plate']] },
            { component: 'base-servo', on: 'base-housing', point: 'Inside the housing, spline up', orient: ['Spline up, centred under the turntable', 'Spline down'], connect: [['mechanical', 'Screw the servo tabs to the housing'], ['electrical', 'Plug the lead into channel 0 of the driver board']], explain: 'The output spline must sit on the turntable axis.', hint: 'Spline up through the top plate.', wrong: [['electrical', 'Plug the servo lead in reversed (signal on ground)'], ['mechanical', 'Mount the servo with the spline off the turntable axis']] },
            { component: 'turntable-bearing', on: 'base-housing', point: 'Top plate of the housing', orient: ['Flat on the top plate, centred', 'Tilted'], connect: [['mechanical', 'Centre the bearing on the top plate']], explain: 'The bearing carries the arm weight, so the base servo only has to turn it.', hint: 'On top of the housing.' },
            { component: 'base-horn', on: 'base-servo', point: 'Base servo spline', orient: ['Fitted with the servo at its centre position', 'Fitted at an end stop'], connect: [['mechanical', 'Centre the servo with a test program, then press the horn on and fit the screw']], explain: 'Centre every servo before fitting its horn, or the joint will not reach both directions.', hint: 'On the base servo spline.', wrong: [['mechanical', 'Press the horn on without the centre screw'], ['mechanical', 'Fit the horn without centring the servo first']] },
            { component: 'turntable-plate', on: 'turntable-bearing', point: 'On the bearing, screwed to the base horn', orient: ['Screw holes over the horn holes', 'Holes not aligned'], connect: [['mechanical', 'Screw the plate to the horn through the bearing']], explain: 'The plate turns on the bearing and is driven through the horn.', hint: 'On the bearing.' },
            { component: 'shoulder-mount', on: 'turntable-plate', point: 'Centre of the turntable plate', orient: ['Clamp plates front and back', 'Clamp plates left and right'], connect: [['mechanical', 'Screw the mount to the turntable plate']], explain: 'The mount clamps the shoulder servo with its spline to the side.', hint: 'On the turntable.' },
            { component: 'shoulder-servo', on: 'shoulder-mount', point: 'In the mount, spline to the right', orient: ['Spline at the top, facing right', 'Spline at the bottom'], connect: [['mechanical', 'Clamp the servo in the mount'], ['electrical', 'Plug the lead into channel 1']], explain: 'The shoulder carries the most load, so it gets the strongest servo.', hint: 'In the shoulder mount.' },
            { component: 'shoulder-horn', on: 'shoulder-servo', point: 'Shoulder servo spline', orient: ['Fitted at the centre position', 'Fitted at an end stop'], connect: [['mechanical', 'Centre the servo, press the horn on and fit the screw']], explain: 'With the servo centred the upper arm should stand upright.', hint: 'On the shoulder spline.' },
            { component: 'upper-link', on: 'shoulder-horn', point: 'Shoulder horn and back pivot', orient: ['Upper arm vertical at centre', 'Upper arm horizontal at centre'], connect: [['mechanical', 'Screw the U-bracket to the horn'], ['mechanical', 'Fit the back pivot screw']], explain: 'The U-bracket is held at both sides: by the horn and by the pivot on the back of the servo.', hint: 'Over the shoulder servo.' },
            { component: 'elbow-servo', on: 'upper-link', point: 'Top of the upper arm', orient: ['Spline at the top, facing right', 'Spline facing left'], connect: [['mechanical', 'Clamp the servo between the plates'], ['electrical', 'Plug the lead into channel 2']], explain: 'The elbow servo sits at the top of the upper arm.', hint: 'Top of the upper arm.' },
            { component: 'elbow-horn', on: 'elbow-servo', point: 'Elbow servo spline', orient: ['Fitted at the centre position', 'Fitted at an end stop'], connect: [['mechanical', 'Centre the servo, press the horn on and fit the screw']], explain: 'Centred, the forearm should point straight forward.', hint: 'On the elbow spline.' },
            { component: 'forearm-link', on: 'elbow-horn', point: 'Elbow horn and back pivot', orient: ['Forearm forward at centre', 'Forearm up at centre'], connect: [['mechanical', 'Screw the U-bracket to the horn'], ['mechanical', 'Fit the back pivot screw']], explain: 'The forearm brackets carry the wrist servo.', hint: 'On the elbow.' },
            { component: 'wrist-servo', on: 'forearm-link', point: 'End of the forearm', orient: ['Spline facing right', 'Spline facing left'], connect: [['mechanical', 'Clamp the servo in the forearm end'], ['electrical', 'Plug the lead into channel 3']], explain: 'The wrist servo tilts the gripper.', hint: 'End of the forearm.' },
            { component: 'wrist-horn', on: 'wrist-servo', point: 'Wrist servo spline', orient: ['Fitted at the centre position', 'Fitted at an end stop'], connect: [['mechanical', 'Centre the servo, press the horn on and fit the screw']], explain: 'Centred, the gripper should point along the forearm.', hint: 'On the wrist spline.' },
            { component: 'wrist-bracket', on: 'wrist-horn', point: 'Wrist horn and back pivot', orient: ['Open side forward', 'Open side back'], connect: [['mechanical', 'Screw the bracket to the horn and fit the pivot']], explain: 'The wrist bracket carries the tool.', hint: 'On the wrist.' },
            { component: 'gripper', on: 'wrist-bracket', point: 'Front of the wrist bracket', orient: ['Jaws pointing forward', 'Jaws pointing back'], connect: [['mechanical', 'Screw the gripper base to the bracket']], explain: 'The gripper jaws are geared together so one servo moves both.', hint: 'On the wrist bracket.' },
            { component: 'gripper-servo', on: 'gripper', point: 'Top of the gripper body', orient: ['Spline meshing with the jaw gear', 'Spline away from the gears'], connect: [['mechanical', 'Screw the micro servo on and mesh its gear'], ['electrical', 'Plug the lead into channel 4']], explain: 'Set the micro servo to the open position before meshing the gears.', hint: 'On the gripper.' },
            { component: 'microcontroller', on: 'base-plate', point: 'Back left standoffs', orient: ['USB socket at the left edge', 'Board upside down'], connect: [['mechanical', 'Screw the board onto its standoffs']], explain: 'Standoffs keep the board solder joints off the metal plate.', hint: 'Back left of the plate.', wrong: [['mechanical', 'Lay the board directly on the metal plate'], ['electrical', 'Power the servos from the board 5 V pin']] },
            { component: 'servo-driver', on: 'base-plate', point: 'Back right standoffs', orient: ['Servo headers towards the arm', 'Headers towards the edge'], connect: [['mechanical', 'Screw the board onto its standoffs']], explain: 'The driver board makes the servo pulses and distributes servo power.', hint: 'Back right of the plate.', wrong: [['mechanical', 'Lay the board directly on the metal plate'], ['electrical', 'Feed servo power through the logic header']] },
            { component: 'wiring-harness', on: 'servo-driver', point: 'Driver headers, servo leads and board jumpers', orient: ['Leads tied along the brackets with slack at each joint', 'Leads pulled tight across the joints'], connect: [['electrical', 'Plug each servo lead into its channel, ground pin to ground'], ['data', 'Connect the jumper wires from the microcontroller to the driver']], explain: 'Leave a loop at every joint so the leads do not pull out or break as the arm moves.', hint: 'From the driver to every servo.', wrong: [['electrical', 'Plug a servo lead in reversed'], ['electrical', 'Run a lead through the gap of a moving U-bracket']] },
            { component: 'power-supply', on: 'servo-driver', point: 'Driver power terminal', orient: ['Positive to +, negative to -', 'Polarity reversed'], connect: [['electrical', 'Screw the supply leads into the terminal block']], explain: 'Servos take their current from this supply, not from the USB port.', hint: 'Into the terminal block.', wrong: [['electrical', 'Connect the supply with the polarity reversed'], ['electrical', 'Use a supply rated well below the servo peak current']] },
            { component: 'usb-cable', on: 'microcontroller', point: 'Board USB socket', orient: ['Plug fully home', 'Plug half inserted'], connect: [['data', 'Plug the cable into the board and the computer']], explain: 'The USB cable is used to upload programs.', hint: 'Into the microcontroller board.' },
            { component: 'ultrasonic', on: 'base-plate', point: 'Front edge of the plate', orient: ['Transducers facing forward', 'Facing the arm'], connect: [['mechanical', 'Screw the bracket to the plate'], ['data', 'Connect trigger and echo pins to the microcontroller']], explain: 'The sensor measures the distance to objects in front of the arm.', hint: 'At the front.' },
            { component: 'camera', on: 'base-plate', point: 'Mast clamp beside the arm', orient: ['Looking down at the mat', 'Looking at the ceiling'], connect: [['mechanical', 'Clamp the mast and fit the camera'], ['data', 'Connect the camera to the computer']], explain: 'The camera sees the blocks on the mat for colour-sorting exercises.', hint: 'On the mast.' },
        ]),
        repairs: [
            kitRepair({
                id: 'r-shoulder-servo',
                title: 'Shoulder servo: buzzing, hot and sagging',
                difficulty: 'Guided',
                faultyComponentId: 'shoulder-servo',
                symptoms: ['The shoulder buzzes when the arm is stretched out.', 'The shoulder servo case is hot to the touch.', 'The arm sags below the commanded angle and jerks.'],
                inspections: [
                    { id: 'i1', label: 'Turn the shoulder by hand with the power off', finding: 'Rough, notchy feel with a slip point.', relevant: true },
                    { id: 'i2', label: 'Compare the load with the servo rating', finding: 'The arm was left holding a heavy part stretched out for a long time.', relevant: true },
                    { id: 'i3', label: 'Check the horn screw', finding: 'Horn screw tight.', relevant: false },
                    { id: 'i4', label: 'Measure the supply voltage while moving', finding: 'Voltage steady.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Stripped gears inside the shoulder servo after a long stall', correct: true, feedback: 'Correct: a stalled servo draws high current, heats up and can strip its gears; the notchy feel confirms it.' },
                    { id: 'c2', text: 'Loose horn', correct: false, feedback: 'The horn screw is tight.' },
                    { id: 'c3', text: 'Weak power supply', correct: false, feedback: 'The supply voltage stays steady.' },
                ],
                removeOrder: ['shoulder-horn', 'shoulder-servo'],
                replacements: [
                    { id: 'r1', label: 'Servo of the same size with equal or higher torque (metal gears preferred)', compatible: true, reason: 'Fits the mount and the horn spline and copes with the shoulder load.' },
                    { id: 'r2', label: 'Micro servo', compatible: false, reason: 'Far too weak for the shoulder and does not fit the mount.' },
                    { id: 'r3', label: 'Continuous-rotation servo', compatible: false, reason: 'It cannot hold an angle, so the arm would not stay in position.' },
                ],
                reconnect: ['Fit the servo in the mount', 'Centre it with a test program, then fit the horn and the upper arm', 'Plug the lead into its channel', 'Avoid holding loads stretched out for long periods'],
                testJointId: 'shoulder',
                testDescription: 'Run the servo check: the shoulder must move smoothly both ways and stay cool.',
            }),
            kitRepair({
                id: 'r-elbow-horn',
                title: 'Elbow: forearm wobbles and slips while the servo turns',
                difficulty: 'Guided',
                faultyComponentId: 'elbow-horn',
                symptoms: ['The forearm wobbles at the elbow.', 'The servo turns but the forearm lags or slips.', 'The elbow position changes after a bump.'],
                inspections: [
                    { id: 'i1', label: 'Hold the servo case and twist the forearm gently', finding: 'The horn moves on the spline.', relevant: true },
                    { id: 'i2', label: 'Check the horn centre screw', finding: 'Screw loose and the horn splines worn.', relevant: true },
                    { id: 'i3', label: 'Check the elbow servo lead', finding: 'Lead intact.', relevant: false },
                    { id: 'i4', label: 'Check the power supply', finding: 'Supply normal.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Loose horn with worn splines', correct: true, feedback: 'Correct: the horn slips on the spline, so the servo turns without moving the forearm.' },
                    { id: 'c2', text: 'Failed elbow servo', correct: false, feedback: 'The servo still turns correctly; the movement is lost between spline and horn.' },
                    { id: 'c3', text: 'Weak power supply', correct: false, feedback: 'The supply is normal.' },
                ],
                removeOrder: ['elbow-horn'],
                replacements: [
                    { id: 'r1', label: 'Horn with the same spline count, fitted with its centre screw', compatible: true, reason: 'Matches the servo spline and grips it fully.' },
                    { id: 'r2', label: 'Horn with a different spline count', compatible: false, reason: 'It will not seat on the spline and will slip again.' },
                    { id: 'r3', label: 'Same horn glued without the screw', compatible: false, reason: 'Glue does not hold under the joint load and stops future servicing.' },
                ],
                reconnect: ['Centre the elbow servo with a test program', 'Fit the new horn with the forearm straight forward', 'Tighten the centre screw', 'Screw the forearm bracket back to the horn'],
                testJointId: 'elbow',
                testDescription: 'Move the elbow through its range: the forearm must follow the servo with no play.',
            }),
            kitRepair({
                id: 'r-power-supply',
                title: 'Arm resets when several servos move together',
                difficulty: 'Independent',
                faultyComponentId: 'power-supply',
                symptoms: ['The microcontroller restarts in the middle of a sequence.', 'Single joints move fine; fast multi-joint moves fail.', 'Servos twitch at start-up.'],
                inspections: [
                    { id: 'i1', label: 'Measure the servo supply voltage during a multi-joint move', finding: 'Voltage drops well below the rating.', relevant: true },
                    { id: 'i2', label: 'Read the adapter rating', finding: 'Rated current far below the total of the servo peak currents.', relevant: true },
                    { id: 'i3', label: 'Check each servo by moving it alone', finding: 'Each servo works alone.', relevant: false },
                    { id: 'i4', label: 'Check the USB cable', finding: 'USB connection stable.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Power supply too weak for the servo peak current', correct: true, feedback: 'Correct: when several servos start together the voltage collapses and the board resets.' },
                    { id: 'c2', text: 'Faulty servo', correct: false, feedback: 'Each servo works when it moves alone.' },
                    { id: 'c3', text: 'Bad USB cable', correct: false, feedback: 'The USB connection is stable and only powers the logic.' },
                ],
                removeOrder: ['power-supply'],
                replacements: [
                    { id: 'r1', label: 'Supply of the same voltage with enough current for all servos together', compatible: true, reason: 'Keeps the voltage up during multi-joint moves.' },
                    { id: 'r2', label: 'Higher-voltage supply', compatible: false, reason: 'Above the servo voltage rating; it can damage the servos.' },
                    { id: 'r3', label: 'Powering the servos from the USB port', compatible: false, reason: 'A USB port cannot supply servo currents.' },
                ],
                reconnect: ['Connect the new supply to the terminal block with the correct polarity', 'Check the voltage with no load', 'Power the logic over USB', 'Run the demo sequence'],
                testDescription: 'Run the block pick sequence at full speed: the board must not reset and the supply voltage must stay within limits.',
            }),
            kitRepair({
                id: 'r-harness',
                title: 'Wrist servo jitters at certain arm positions',
                difficulty: 'Independent',
                faultyComponentId: 'wiring-harness',
                symptoms: ['The wrist twitches when the shoulder leans far back.', 'Sometimes the wrist stops responding.', 'Moving the lead by hand makes it twitch.'],
                inspections: [
                    { id: 'i1', label: 'Move the arm slowly and watch the wrist', finding: 'Jitter only near one end of the shoulder range.', relevant: true },
                    { id: 'i2', label: 'Inspect the servo leads at the joints', finding: 'Lead pinched in a U-bracket and the insulation cut.', relevant: true },
                    { id: 'i3', label: 'Swap the wrist servo to another channel', finding: 'The fault stays with the lead, not the channel.', relevant: false },
                    { id: 'i4', label: 'Check the power supply', finding: 'Supply normal.', relevant: false },
                ],
                causes: [
                    { id: 'c1', text: 'Damaged servo lead (pinched at a joint)', correct: true, feedback: 'Correct: the fault depends on the arm position, and the lead is cut where it is pinched.' },
                    { id: 'c2', text: 'Faulty driver channel', correct: false, feedback: 'The fault does not change when the channel is changed.' },
                    { id: 'c3', text: 'Weak power supply', correct: false, feedback: 'The supply is normal.' },
                ],
                removeOrder: ['wiring-harness'],
                replacements: [
                    { id: 'r1', label: 'Servo extension lead of the same connector type and enough length for a loop at each joint', compatible: true, reason: 'Fits the servo and the header and leaves slack at the joints.' },
                    { id: 'r2', label: 'Shorter lead pulled tight', compatible: false, reason: 'It would be pulled at full reach and fail again.' },
                    { id: 'r3', label: 'Lead taped over the cut', compatible: false, reason: 'The damaged conductor would keep breaking.' },
                ],
                reconnect: ['Fit the new lead away from the U-bracket gaps', 'Leave a loop at each joint and fit cable ties', 'Plug in with the ground wire on the ground pin', 'Run the servo check'],
                testJointId: 'wrist',
                testDescription: 'Run the servo check while moving the shoulder through its range: the wrist must not jitter.',
            }),
        ],
        customGroups: groups,
        defaultConfig,
        build: buildEducationalArm,
        frontAzimuthDeg: 30,
    };
}
