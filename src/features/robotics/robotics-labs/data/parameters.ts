/**
 * Feature 6, Module 5: reusable engineering parameter definitions.
 *
 * Bounds are physical-validity bounds (e.g. speed cannot be negative), never manufacturer
 * limits. Defaults are either physical constants or "Practice simulation" teaching values.
 * Model-specific quantities (rated payload, rated torque, standard constants K and C,
 * battery alarm thresholds, backlash limits) are `configurable` and have no default: they
 * must be supplied from a verified, model-specific datasheet or a licensed standard text.
 */

import type { EngineeringParameterDefinition, ParameterValueBasis, ParameterClassification } from '../schemas/types';

interface NumericParamInput {
    id: string;
    name: string;
    symbol: string;
    unit: string;
    classification: ParameterClassification;
    description: string;
    min?: number;
    max?: number;
    exclusiveMin?: boolean;
    integer?: boolean;
    defaultValue?: number;
    valueBasis?: ParameterValueBasis;
    relatedComponentIds?: string[];
    partsExplorerParameterId?: string;
}

function num(p: NumericParamInput): EngineeringParameterDefinition {
    const valueBasis: ParameterValueBasis =
        p.valueBasis ?? (p.defaultValue === undefined ? 'configurable' : 'practice-simulation');
    return {
        id: p.id,
        name: p.name,
        symbol: p.symbol,
        unit: p.unit,
        dataType: p.integer ? 'integer' : 'number',
        min: p.min,
        max: p.max,
        defaultValue: p.defaultValue,
        valueBasis,
        validation: {
            required: true,
            integer: p.integer ?? false,
            exclusiveMin: p.exclusiveMin ?? false,
        },
        classification: p.classification,
        relatedComponentIds: p.relatedComponentIds ?? [],
        partsExplorerParameterId: p.partsExplorerParameterId,
        description: p.description,
    };
}

const MOTORS = ['servo-motor', 'bldc-motor', 'frameless-torque-motor'];
const REDUCERS = ['gearbox', 'harmonic-drive', 'cycloidal-rv-reducer', 'planetary-gearbox'];
const ENCODERS = ['absolute-encoder', 'incremental-encoder', 'wheel-encoder'];

export const ENGINEERING_PARAMETERS: EngineeringParameterDefinition[] = [
    /* Rotational motion, torque and power */
    num({ id: 'ep-motor-speed-rpm', name: 'Motor shaft speed', symbol: 'n', unit: 'rpm', classification: 'input', min: 0, max: 100000, defaultValue: 3000, relatedComponentIds: [...MOTORS, 'ball-screw'], description: 'Rotational speed of the motor shaft. Default is a practice simulation value, not a rated speed.' }),
    num({ id: 'ep-angular-velocity', name: 'Angular velocity', symbol: 'ω', unit: 'rad/s', classification: 'output', min: 0, max: 20000, relatedComponentIds: MOTORS, description: 'ω = 2πn/60.' }),
    num({ id: 'ep-motor-torque', name: 'Motor shaft torque', symbol: 'T', unit: 'N·m', classification: 'input', min: 0, max: 100000, defaultValue: 1.27, relatedComponentIds: MOTORS, partsExplorerParameterId: 'param-joint-torque', description: 'Torque delivered at the motor shaft. Default is a practice simulation value; rated torque is model-specific and unverified in Feature 3.' }),
    num({ id: 'ep-mechanical-power', name: 'Mechanical shaft power', symbol: 'P', unit: 'W', classification: 'output', min: 0, max: 1e7, relatedComponentIds: MOTORS, description: 'P = T·ω.' }),
    num({ id: 'ep-gear-ratio', name: 'Gear reduction ratio', symbol: 'i', unit: '-', classification: 'input', min: 0, exclusiveMin: true, max: 10000, defaultValue: 100, relatedComponentIds: REDUCERS, description: 'i = n_in / n_out. Practice simulation value; strain-wave and RV reducers commonly use high ratios.' }),
    num({ id: 'ep-gear-efficiency', name: 'Gear efficiency', symbol: 'η', unit: '%', classification: 'input', min: 0, exclusiveMin: true, max: 100, defaultValue: 80, relatedComponentIds: REDUCERS, description: 'Mechanical efficiency of the reducer. Model- and load-dependent; default is a practice simulation value.' }),
    num({ id: 'ep-output-speed-rpm', name: 'Reducer output speed', symbol: 'n_out', unit: 'rpm', classification: 'output', min: 0, max: 100000, relatedComponentIds: REDUCERS, description: 'n_out = n_in / i.' }),
    num({ id: 'ep-output-torque', name: 'Reducer output torque', symbol: 'T_out', unit: 'N·m', classification: 'output', min: 0, max: 1e7, relatedComponentIds: REDUCERS, partsExplorerParameterId: 'param-joint-torque', description: 'T_out = T_in·i·η.' }),

    /* Kinematics */
    num({ id: 'ep-link1-length', name: 'Link 1 length', symbol: 'L1', unit: 'm', classification: 'input', min: 0, exclusiveMin: true, max: 10, defaultValue: 0.4, description: 'Length of the first planar link (joint 1 to joint 2). Practice simulation value.' }),
    num({ id: 'ep-link2-length', name: 'Link 2 length', symbol: 'L2', unit: 'm', classification: 'input', min: 0, exclusiveMin: true, max: 10, defaultValue: 0.3, description: 'Length of the second planar link (joint 2 to TCP). Practice simulation value.' }),
    num({ id: 'ep-joint1-angle', name: 'Joint 1 angle', symbol: 'θ1', unit: 'deg', classification: 'input', min: -360, max: 360, defaultValue: 30, description: 'Joint 1 rotation measured from the base x-axis.' }),
    num({ id: 'ep-joint2-angle', name: 'Joint 2 angle', symbol: 'θ2', unit: 'deg', classification: 'input', min: -360, max: 360, defaultValue: 45, description: 'Joint 2 rotation relative to link 1.' }),
    num({ id: 'ep-tcp-x', name: 'TCP x position', symbol: 'x', unit: 'm', classification: 'output', min: -20, max: 20, description: 'x = L1·cosθ1 + L2·cos(θ1+θ2).' }),
    num({ id: 'ep-tcp-y', name: 'TCP y position', symbol: 'y', unit: 'm', classification: 'output', min: -20, max: 20, description: 'y = L1·sinθ1 + L2·sin(θ1+θ2).' }),
    num({ id: 'ep-max-reach', name: 'Maximum planar reach', symbol: 'r_max', unit: 'm', classification: 'output', min: 0, max: 20, description: 'r_max = L1 + L2 (fully stretched: singular configuration).' }),

    /* Payload and static joint load */
    num({ id: 'ep-part-mass', name: 'Part mass', symbol: 'm_part', unit: 'kg', classification: 'input', min: 0, max: 5000, defaultValue: 20, description: 'Mass of the handled part. 20 kg cases are the research palletising task example (§14).' }),
    num({ id: 'ep-gripper-mass', name: 'Gripper (EOAT) mass', symbol: 'm_grip', unit: 'kg', classification: 'input', min: 0, max: 5000, defaultValue: 8, relatedComponentIds: ['vacuum-gripper', 'parallel-gripper'], description: 'Mass of the end-of-arm tool, which counts against payload. Practice simulation value.' }),
    num({ id: 'ep-total-payload', name: 'Total payload', symbol: 'm_total', unit: 'kg', classification: 'output', min: 0, max: 10000, description: 'Part mass plus gripper mass.' }),
    num({ id: 'ep-rated-payload', name: 'Rated robot payload', symbol: 'm_rated', unit: 'kg', classification: 'input', min: 0, exclusiveMin: true, max: 10000, relatedComponentIds: ['robot-controller'], description: 'Model-specific rated payload. Configurable: must be taken from the verified datasheet of the selected robot model.' }),
    num({ id: 'ep-payload-margin', name: 'Payload margin', symbol: 'Δm', unit: 'kg', classification: 'output', min: -10000, max: 10000, description: 'Rated payload minus total payload. Negative means the robot is overloaded.' }),
    num({ id: 'ep-gravity', name: 'Gravitational acceleration', symbol: 'g', unit: 'm/s²', classification: 'input', min: 0, exclusiveMin: true, max: 30, defaultValue: 9.80665, valueBasis: 'physical-constant', description: 'Standard gravity (9.80665 m/s²).' }),
    num({ id: 'ep-horizontal-distance', name: 'Horizontal lever arm', symbol: 'd', unit: 'm', classification: 'input', min: 0, max: 10, defaultValue: 0.6, description: 'Horizontal distance from the joint axis to the load centre of gravity. Practice simulation value.' }),
    num({ id: 'ep-static-joint-torque', name: 'Static gravity torque at joint', symbol: 'T_g', unit: 'N·m', classification: 'output', min: 0, max: 1e7, partsExplorerParameterId: 'param-joint-torque', description: 'T = m·g·d (load only; link self-weight and dynamics excluded).' }),

    /* Servo tuning */
    num({ id: 'ep-step-setpoint', name: 'Step setpoint', symbol: 'r', unit: 'deg', classification: 'input', min: -3600, max: 3600, defaultValue: 10, description: 'Commanded position step amplitude (from zero).' }),
    num({ id: 'ep-step-peak', name: 'Step response peak', symbol: 'y_peak', unit: 'deg', classification: 'input', min: -3600, max: 3600, description: 'Peak value read from the step response trace.' }),
    num({ id: 'ep-step-final', name: 'Step response final value', symbol: 'y_ss', unit: 'deg', classification: 'input', min: -3600, max: 3600, description: 'Settled value read from the step response trace.' }),
    num({ id: 'ep-percent-overshoot', name: 'Percent overshoot', symbol: 'M_p', unit: '%', classification: 'output', min: 0, max: 1000, description: '(peak − setpoint)/|setpoint|·100. The research skill example targets overshoot < 5 % (§5.2).' }),
    num({ id: 'ep-steady-state-error', name: 'Steady-state error', symbol: 'e_ss', unit: 'deg', classification: 'output', min: -3600, max: 3600, description: 'Setpoint minus settled value.' }),

    /* Calibration */
    num({ id: 'ep-deviation-x', name: 'Position deviation x', symbol: 'Δx', unit: 'mm', classification: 'input', min: -1000, max: 1000, description: 'Measured minus reference x at the worst test point.' }),
    num({ id: 'ep-deviation-y', name: 'Position deviation y', symbol: 'Δy', unit: 'mm', classification: 'input', min: -1000, max: 1000, description: 'Measured minus reference y at the worst test point.' }),
    num({ id: 'ep-deviation-z', name: 'Position deviation z', symbol: 'Δz', unit: 'mm', classification: 'input', min: -1000, max: 1000, description: 'Measured minus reference z at the worst test point.' }),
    num({ id: 'ep-position-error', name: 'Positional error magnitude', symbol: 'e_p', unit: 'mm', classification: 'output', min: 0, max: 2000, description: '√(Δx²+Δy²+Δz²). Research TCP task requires ≤ 0.5 mm (§14).' }),

    /* Cycle time */
    num({ id: 'ep-baseline-cycle-time', name: 'Baseline cycle time', symbol: 't_0', unit: 's', classification: 'input', min: 0, exclusiveMin: true, max: 3600, defaultValue: 6.6, description: 'Cycle time before optimisation (6.6 s in the research task, §14).' }),
    num({ id: 'ep-optimised-cycle-time', name: 'Optimised cycle time', symbol: 't_1', unit: 's', classification: 'input-output', min: 0, max: 3600, description: 'Measured cycle time after optimisation.' }),
    num({ id: 'ep-cycle-time-reduction', name: 'Cycle-time reduction', symbol: 'Δt%', unit: '%', classification: 'output', min: -10000, max: 100, description: '(t_0 − t_1)/t_0·100.' }),

    /* Gearbox maintenance */
    num({ id: 'ep-baseline-backlash', name: 'Baseline backlash', symbol: 'b_0', unit: 'arcmin', classification: 'input', min: 0, exclusiveMin: true, max: 600, defaultValue: 1, relatedComponentIds: REDUCERS, partsExplorerParameterId: 'param-gear-backlash', description: 'Healthy-baseline lost motion recorded at commissioning. Practice simulation value.' }),
    num({ id: 'ep-measured-backlash', name: 'Measured backlash', symbol: 'b', unit: 'arcmin', classification: 'input-output', min: 0, max: 600, relatedComponentIds: REDUCERS, partsExplorerParameterId: 'param-gear-backlash', description: 'Lost motion measured during maintenance.' }),
    num({ id: 'ep-backlash-change', name: 'Backlash change from baseline', symbol: 'Δb%', unit: '%', classification: 'output', min: -100, max: 100000, description: '(b − b_0)/b_0·100.' }),
    num({ id: 'ep-backlash-limit', name: 'Backlash acceptance limit', symbol: 'b_max', unit: 'arcmin', classification: 'input', min: 0, exclusiveMin: true, max: 600, relatedComponentIds: REDUCERS, description: 'Model-specific maintenance limit. Configurable: take from the reducer manufacturer documentation.' }),
    num({ id: 'ep-backlash-margin', name: 'Backlash margin', symbol: 'Δb', unit: 'arcmin', classification: 'output', min: -600, max: 600, description: 'Limit minus measured backlash. Negative means the reducer needs replacement.' }),

    /* Manual-mode TCP speed */
    num({ id: 'ep-tcp-speed-manual', name: 'TCP speed in manual mode', symbol: 'v_T1', unit: 'mm/s', classification: 'input-output', min: 0, max: 10000, relatedComponentIds: ['robot-controller', 'teach-pendant'], partsExplorerParameterId: 'param-tcp-speed', description: 'Measured TCP speed while jogging in manual reduced speed. Research: ≤ 250 mm/s [Fact].' }),

    /* Generic counts and rates */
    num({ id: 'ep-items-checked', name: 'Items verified', symbol: 'k', unit: 'count', classification: 'input', min: 0, max: 100000, integer: true, description: 'Number of items (I/O points, bugs, taught points, safety functions) successfully verified.' }),
    num({ id: 'ep-items-total', name: 'Items in scope', symbol: 'N', unit: 'count', classification: 'input', min: 0, exclusiveMin: true, max: 100000, integer: true, description: 'Number of items in scope for the check.' }),
    num({ id: 'ep-coverage-percent', name: 'Coverage', symbol: 'C%', unit: '%', classification: 'output', min: 0, max: 100, description: 'k/N·100.' }),
    num({ id: 'ep-successful-trials', name: 'Successful trials', symbol: 's', unit: 'count', classification: 'input', min: 0, max: 1000000, integer: true, description: 'Number of successful trials (picks, missions, sequence cycles, parts detected).' }),
    num({ id: 'ep-total-trials', name: 'Total trials', symbol: 'n', unit: 'count', classification: 'input', min: 0, exclusiveMin: true, max: 1000000, integer: true, description: 'Number of trials attempted.' }),
    num({ id: 'ep-success-rate', name: 'Success rate', symbol: 'SR', unit: '%', classification: 'output', min: 0, max: 100, description: 's/n·100.' }),
    num({ id: 'ep-baseline-success-rate', name: 'Baseline success rate', symbol: 'SR_0', unit: '%', classification: 'input', min: 0, max: 100, description: 'Success rate before the change, measured in the same test set.' }),
    num({ id: 'ep-success-rate-improvement', name: 'Success-rate improvement', symbol: 'ΔSR', unit: 'percentage points', classification: 'output', min: -100, max: 100, description: 'SR − SR_0.' }),

    /* Production line */
    num({ id: 'ep-availability-percent', name: 'Availability', symbol: 'A', unit: '%', classification: 'input', min: 0, max: 100, description: 'Run time / planned production time.' }),
    num({ id: 'ep-performance-percent', name: 'Performance', symbol: 'P', unit: '%', classification: 'input', min: 0, max: 100, description: 'Ideal cycle time × count / run time.' }),
    num({ id: 'ep-quality-percent', name: 'Quality', symbol: 'Q', unit: '%', classification: 'input', min: 0, max: 100, description: 'Good count / total count.' }),
    num({ id: 'ep-oee-percent', name: 'Overall equipment effectiveness', symbol: 'OEE', unit: '%', classification: 'output', min: 0, max: 100, description: 'OEE = A·P·Q.' }),
    num({ id: 'ep-baseline-oee-percent', name: 'Baseline OEE', symbol: 'OEE_0', unit: '%', classification: 'input', min: 0, max: 100, defaultValue: 62, description: 'OEE before improvement (62 % in the research task, §14).' }),
    num({ id: 'ep-oee-improvement', name: 'OEE improvement', symbol: 'ΔOEE', unit: 'percentage points', classification: 'output', min: -100, max: 100, description: 'OEE − OEE_0.' }),

    /* Conveyor and PLC */
    num({ id: 'ep-conveyor-speed', name: 'Conveyor belt speed', symbol: 'v_c', unit: 'm/s', classification: 'input', min: 0, exclusiveMin: true, max: 20, defaultValue: 0.5, relatedComponentIds: ['conveyor', 'variable-frequency-drive'], description: 'Belt surface speed. Practice simulation value.' }),
    num({ id: 'ep-sensor-to-actuator-distance', name: 'Sensor-to-diverter distance', symbol: 'd_s', unit: 'm', classification: 'input', min: 0, max: 100, defaultValue: 0.75, relatedComponentIds: ['photoelectric-sensor', 'pneumatic-cylinder'], description: 'Belt distance between the detecting photo-eye and the diverter. Practice simulation value.' }),
    num({ id: 'ep-part-transit-time', name: 'Part transit time', symbol: 't_d', unit: 's', classification: 'output', min: 0, max: 100000, description: 'Delay the PLC must apply before firing the diverter: t = d / v.' }),

    /* Safety */
    num({ id: 'ep-approach-speed-k', name: 'Approach speed constant K', symbol: 'K', unit: 'mm/s', classification: 'input', min: 0, exclusiveMin: true, max: 10000, relatedComponentIds: ['safety-laser-scanner', 'light-curtain'], partsExplorerParameterId: 'param-safety-distance', description: 'Body/hand approach speed constant. Configurable: must be taken from the licensed safety-distance standard text; not embedded in this platform.' }),
    num({ id: 'ep-stopping-time', name: 'Overall system stopping time', symbol: 'T', unit: 's', classification: 'input', min: 0, max: 60, relatedComponentIds: ['safety-laser-scanner', 'light-curtain', 'safety-plc', 'robot-controller'], description: 'Sensor response + safety logic + machine stopping time, from measured or datasheet values.' }),
    num({ id: 'ep-intrusion-allowance-c', name: 'Intrusion allowance C', symbol: 'C', unit: 'mm', classification: 'input', min: 0, max: 5000, relatedComponentIds: ['safety-laser-scanner', 'light-curtain'], description: 'Additional distance for reach-through/detection capability. Configurable: from the licensed standard and device resolution.' }),
    num({ id: 'ep-safety-distance', name: 'Minimum safety distance', symbol: 'S', unit: 'mm', classification: 'output', min: 0, max: 100000, partsExplorerParameterId: 'param-safety-distance', description: 'S = K·T + C.' }),
    num({ id: 'ep-configured-field-distance', name: 'Configured protective field distance', symbol: 'S_cfg', unit: 'mm', classification: 'input', min: 0, max: 100000, relatedComponentIds: ['safety-laser-scanner'], description: 'Distance from the hazard to the configured protective field edge in the simulation.' }),
    num({ id: 'ep-safety-distance-margin', name: 'Safety distance margin', symbol: 'ΔS', unit: 'mm', classification: 'output', min: -100000, max: 100000, description: 'S_cfg − S. Negative is an unsafe configuration.' }),
    num({ id: 'ep-measured-stopping-time', name: 'Measured stopping time', symbol: 'T_meas', unit: 's', classification: 'input', min: 0, max: 60, description: 'Stopping time measured during functional validation.' }),
    num({ id: 'ep-stopping-time-margin', name: 'Stopping time margin', symbol: 'ΔT', unit: 's', classification: 'output', min: -60, max: 60, description: 'Assumed stopping time minus measured stopping time. Negative invalidates the safety distance.' }),

    /* Vision */
    num({ id: 'ep-true-positives', name: 'True positives', symbol: 'TP', unit: 'count', classification: 'input', min: 0, max: 1000000, integer: true, description: 'Correct detections.' }),
    num({ id: 'ep-false-positives', name: 'False positives', symbol: 'FP', unit: 'count', classification: 'input', min: 0, max: 1000000, integer: true, description: 'Detections where no valid part is present.' }),
    num({ id: 'ep-false-negatives', name: 'False negatives', symbol: 'FN', unit: 'count', classification: 'input', min: 0, max: 1000000, integer: true, description: 'Valid parts that were not detected (false rejects).' }),
    num({ id: 'ep-precision-percent', name: 'Precision', symbol: 'Pr', unit: '%', classification: 'output', min: 0, max: 100, description: 'TP/(TP+FP)·100.' }),
    num({ id: 'ep-recall-percent', name: 'Recall', symbol: 'Re', unit: '%', classification: 'output', min: 0, max: 100, description: 'TP/(TP+FN)·100.' }),
    num({ id: 'ep-target-recall-percent', name: 'Target recall', symbol: 'Re_target', unit: '%', classification: 'input', min: 0, max: 100, description: 'Application-specific recall target. Configurable: set by the inspection requirement.' }),
    num({ id: 'ep-recall-margin', name: 'Recall margin', symbol: 'ΔRe', unit: 'percentage points', classification: 'output', min: -100, max: 100, description: 'Re − Re_target.' }),

    /* Encoders and odometry */
    num({ id: 'ep-encoder-bits', name: 'Absolute encoder resolution', symbol: 'b', unit: 'bits', classification: 'input', min: 1, max: 32, integer: true, defaultValue: 20, relatedComponentIds: ['absolute-encoder'], partsExplorerParameterId: 'param-encoder-resolution', description: 'Single-turn resolution. 20–24 bit is the Feature 3 verified example range.' }),
    num({ id: 'ep-encoder-cpr', name: 'Counts per revolution', symbol: 'CPR', unit: 'counts/rev', classification: 'input-output', min: 0, exclusiveMin: true, max: 4294967296, relatedComponentIds: ENCODERS, partsExplorerParameterId: 'param-encoder-resolution', description: 'Counts per shaft revolution (2^bits for absolute; 4 × PPR for quadrature incremental).' }),
    num({ id: 'ep-angular-resolution', name: 'Angular resolution', symbol: 'Δθ', unit: 'deg', classification: 'output', min: 0, max: 360, description: '360 / CPR.' }),
    num({ id: 'ep-encoder-count-reading', name: 'Encoder count reading', symbol: 'c', unit: 'counts', classification: 'input', min: -4294967296, max: 4294967296, integer: true, relatedComponentIds: ENCODERS, description: 'Raw count read from the encoder.' }),
    num({ id: 'ep-shaft-angle', name: 'Shaft angle', symbol: 'θ', unit: 'deg', classification: 'output', min: -1e9, max: 1e9, description: 'c / CPR · 360.' }),
    num({ id: 'ep-wheel-encoder-ticks', name: 'Wheel encoder ticks', symbol: 'N_t', unit: 'counts', classification: 'input', min: -1e9, max: 1e9, integer: true, relatedComponentIds: ['wheel-encoder'], description: 'Ticks counted during the drive segment.' }),
    num({ id: 'ep-wheel-diameter', name: 'Wheel diameter', symbol: 'D', unit: 'm', classification: 'input', min: 0, exclusiveMin: true, max: 5, defaultValue: 0.2, relatedComponentIds: ['wheel-encoder'], description: 'Effective rolling diameter. Practice simulation value; tyre wear changes it in reality.' }),
    num({ id: 'ep-odometry-distance', name: 'Odometry distance', symbol: 'd_odo', unit: 'm', classification: 'output', min: -1e6, max: 1e6, description: 'N_t / CPR · π · D.' }),
    num({ id: 'ep-wheel-angular-velocity', name: 'Wheel angular velocity', symbol: 'ω_w', unit: 'rad/s', classification: 'input', min: -1000, max: 1000, defaultValue: 10, description: 'Wheel angular velocity. Practice simulation value.' }),
    num({ id: 'ep-wheel-radius', name: 'Wheel radius', symbol: 'r_w', unit: 'm', classification: 'input', min: 0, exclusiveMin: true, max: 2.5, defaultValue: 0.1, description: 'Effective wheel radius (D/2).' }),
    num({ id: 'ep-wheel-linear-velocity', name: 'Wheel linear velocity', symbol: 'v_w', unit: 'm/s', classification: 'output', min: -2500, max: 2500, description: 'v = ω·r.' }),

    /* Linear actuation */
    num({ id: 'ep-screw-lead', name: 'Ball-screw lead', symbol: 'l', unit: 'mm/rev', classification: 'input', min: 0, exclusiveMin: true, max: 200, defaultValue: 10, relatedComponentIds: ['ball-screw', 'linear-actuator'], description: 'Linear travel per screw revolution. Practice simulation value.' }),
    num({ id: 'ep-linear-velocity', name: 'Carriage linear velocity', symbol: 'v', unit: 'mm/s', classification: 'output', min: 0, max: 1e6, relatedComponentIds: ['ball-screw', 'linear-actuator'], description: 'v = n·l/60.' }),

    /* Grippers */
    num({ id: 'ep-vacuum-level', name: 'Vacuum level (gauge)', symbol: 'Δp', unit: 'kPa', classification: 'input', min: 0, max: 101.325, defaultValue: 60, relatedComponentIds: ['vacuum-gripper'], partsExplorerParameterId: 'param-vacuum-level', description: 'Pressure difference below atmosphere at the cup. Cannot exceed atmospheric pressure. Practice simulation value.' }),
    num({ id: 'ep-cup-diameter', name: 'Suction cup diameter', symbol: 'd_cup', unit: 'mm', classification: 'input', min: 0, exclusiveMin: true, max: 1000, defaultValue: 50, relatedComponentIds: ['vacuum-gripper'], description: 'Effective sealing diameter. Practice simulation value.' }),
    num({ id: 'ep-cup-count', name: 'Number of cups', symbol: 'n_cup', unit: 'count', classification: 'input', min: 1, max: 1000, integer: true, defaultValue: 4, relatedComponentIds: ['vacuum-gripper'], description: 'Cups sharing the load.' }),
    num({ id: 'ep-acceleration', name: 'Vertical acceleration', symbol: 'a', unit: 'm/s²', classification: 'input', min: 0, max: 200, defaultValue: 5, description: 'Peak vertical acceleration of the move. Practice simulation value.' }),
    num({ id: 'ep-safety-factor', name: 'Safety factor', symbol: 'S_f', unit: '-', classification: 'input', min: 1, max: 20, defaultValue: 2, description: 'Design safety factor chosen by the engineer (≥ 1).' }),
    num({ id: 'ep-vacuum-hold-force', name: 'Theoretical vacuum holding force', symbol: 'F_v', unit: 'N', classification: 'output', min: 0, max: 1e7, description: 'F = Δp·A·n (leakage and cup deformation ignored).' }),
    num({ id: 'ep-required-hold-force', name: 'Required holding force', symbol: 'F_req', unit: 'N', classification: 'output', min: 0, max: 1e8, description: 'F = m(g + a)·S_f.' }),
    num({ id: 'ep-hold-force-margin', name: 'Holding force margin', symbol: 'ΔF', unit: 'N', classification: 'output', min: -1e8, max: 1e8, description: 'Available minus required force. Negative predicts a drop.' }),
    num({ id: 'ep-supply-pressure', name: 'Pneumatic supply pressure', symbol: 'p', unit: 'bar', classification: 'input', min: 0, max: 16, defaultValue: 6, relatedComponentIds: ['pneumatic-valve', 'pneumatic-cylinder', 'parallel-gripper'], description: 'Gauge supply pressure at the gripper. Practice simulation value.' }),
    num({ id: 'ep-cylinder-bore', name: 'Gripper piston bore', symbol: 'D_b', unit: 'mm', classification: 'input', min: 0, exclusiveMin: true, max: 500, defaultValue: 20, relatedComponentIds: ['pneumatic-cylinder', 'parallel-gripper'], description: 'Piston bore diameter. Practice simulation value.' }),
    num({ id: 'ep-cylinder-force', name: 'Theoretical piston force', symbol: 'F_p', unit: 'N', classification: 'output', min: 0, max: 1e7, description: 'F = p·A.' }),
    num({ id: 'ep-friction-coefficient', name: 'Finger-part friction coefficient', symbol: 'μ', unit: '-', classification: 'input', min: 0, exclusiveMin: true, max: 2, defaultValue: 0.3, description: 'Static friction between finger pad and part. Practice simulation value.' }),
    num({ id: 'ep-finger-count', name: 'Number of fingers', symbol: 'n_f', unit: 'count', classification: 'input', min: 1, max: 10, integer: true, defaultValue: 2, relatedComponentIds: ['parallel-gripper', 'three-finger-gripper'], description: 'Fingers in contact with the part.' }),
    num({ id: 'ep-required-grip-force', name: 'Required per-finger grip force', symbol: 'F_g', unit: 'N', classification: 'output', min: 0, max: 1e8, description: 'F = m(g + a)·S_f / (μ·n_f).' }),
    num({ id: 'ep-grip-force-margin', name: 'Grip force margin', symbol: 'ΔF_g', unit: 'N', classification: 'output', min: -1e8, max: 1e8, description: 'Available per-finger force minus required per-finger force.' }),

    /* Diagnostics */
    num({ id: 'ep-winding-temperature', name: 'Motor winding temperature', symbol: 'ϑ_w', unit: '°C', classification: 'input', min: -50, max: 300, relatedComponentIds: ['servo-motor', 'servo-drive-amplifier'], partsExplorerParameterId: 'param-winding-temperature', description: 'Temperature read from the drive thermal model or sensor.' }),
    num({ id: 'ep-motor-current', name: 'Motor phase current (Iq)', symbol: 'I_q', unit: 'A', classification: 'input', min: 0, max: 5000, relatedComponentIds: ['servo-motor', 'servo-drive-amplifier'], partsExplorerParameterId: 'param-motor-current', description: 'Torque-producing current read from drive diagnostics.' }),
    num({ id: 'ep-motion-time', name: 'Motion time per cycle', symbol: 't_on', unit: 's', classification: 'input', min: 0, max: 86400, description: 'Time the axis is accelerating or moving in one cycle.' }),
    num({ id: 'ep-cycle-period', name: 'Cycle period', symbol: 't_cyc', unit: 's', classification: 'input', min: 0, exclusiveMin: true, max: 86400, description: 'Total cycle period.' }),
    num({ id: 'ep-duty-cycle', name: 'Axis duty cycle', symbol: 'DC', unit: '%', classification: 'output', min: 0, max: 100, description: 't_on/t_cyc·100.' }),
    num({ id: 'ep-battery-voltage', name: 'Encoder backup battery voltage', symbol: 'U_bat', unit: 'V', classification: 'input', min: 0, max: 60, relatedComponentIds: ['absolute-encoder'], description: 'Measured backup battery voltage.' }),
    num({ id: 'ep-battery-alarm-threshold', name: 'Battery low-voltage threshold', symbol: 'U_min', unit: 'V', classification: 'input', min: 0, exclusiveMin: true, max: 60, relatedComponentIds: ['absolute-encoder'], description: 'Model-specific alarm threshold. Configurable: from the controller manufacturer documentation.' }),
    num({ id: 'ep-battery-voltage-margin', name: 'Battery voltage margin', symbol: 'ΔU', unit: 'V', classification: 'output', min: -60, max: 60, description: 'U_bat − U_min. Negative means multi-turn data is at risk.' }),

    /* Enumerated direction check */
    {
        id: 'ep-commanded-direction',
        name: 'Commanded jog direction',
        symbol: 'dir_cmd',
        unit: '-',
        dataType: 'enum',
        valueBasis: 'practice-simulation',
        defaultValue: 'positive',
        validation: { required: true, enumValues: ['positive', 'negative'] },
        classification: 'input',
        relatedComponentIds: ['teach-pendant', 'servo-motor'],
        description: 'Direction commanded from the pendant jog key.',
    },
    {
        id: 'ep-observed-direction',
        name: 'Observed joint direction',
        symbol: 'dir_obs',
        unit: '-',
        dataType: 'enum',
        valueBasis: 'configurable',
        validation: { required: true, enumValues: ['positive', 'negative', 'no-motion'] },
        classification: 'input',
        relatedComponentIds: ['servo-motor', 'absolute-encoder'],
        description: 'Direction the joint actually moved, read from the encoder position trend.',
    },
];
