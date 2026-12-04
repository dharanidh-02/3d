/**
 * Feature 6, Module 5: calculation catalogue.
 *
 * Each calculation binds a deterministic formula (engineering/formulas.ts) to concrete
 * engineering parameter IDs. Calculations may consume outputs of earlier calculations
 * (chaining), which the engine resolves in experiment order.
 */

import type { CalculationDefinition, FormulaKey, SourceReference } from '../schemas/types';

const DOC_MAIN = 'Sector Research — Robotics, Physical AI & Industrial Automation';

const STANDARD_FORMULA: SourceReference = {
    documentName: DOC_MAIN,
    section: '§9.1, §9.2',
    evidenceType: 'platform',
    note: 'Standard engineering relationship used by the simulation layer; not vendor-specific.',
};

function calc(
    id: string,
    name: string,
    formulaKey: FormulaKey,
    formula: string,
    inputParameterIds: string[],
    outputParameterId: string,
    assumptions: string[],
    description: string,
    sources: SourceReference[] = [STANDARD_FORMULA]
): CalculationDefinition {
    return { id, name, formulaKey, formula, description, inputParameterIds, outputParameterId, assumptions, sources };
}

export const CALCULATIONS: CalculationDefinition[] = [
    calc('calc-angular-velocity', 'Angular velocity from shaft speed', 'rpm-to-rad-per-s', 'ω = 2πn / 60', ['ep-motor-speed-rpm'], 'ep-angular-velocity', ['Steady speed'], 'Converts rotational speed in rpm to angular velocity in rad/s.'),
    calc('calc-mechanical-power', 'Mechanical shaft power', 'mechanical-power', 'P = T · ω', ['ep-motor-torque', 'ep-angular-velocity'], 'ep-mechanical-power', ['Steady-state operating point', 'Electrical and thermal losses are not included'], 'Mechanical power delivered at the motor shaft.'),
    calc('calc-gear-output-speed', 'Reducer output speed', 'gear-output-speed', 'n_out = n_in / i', ['ep-motor-speed-rpm', 'ep-gear-ratio'], 'ep-output-speed-rpm', ['No slip in the reducer'], 'Output speed of a speed-reducing gear stage.'),
    calc('calc-gear-output-torque', 'Reducer output torque', 'gear-output-torque', 'T_out = T_in · i · η', ['ep-motor-torque', 'ep-gear-ratio', 'ep-gear-efficiency'], 'ep-output-torque', ['Constant efficiency at this operating point'], 'Torque multiplication through a reducer including efficiency loss.'),

    calc('calc-fk-x', 'Planar 2R forward kinematics (x)', 'planar-2r-fk-x', 'x = L1·cos θ1 + L2·cos(θ1 + θ2)', ['ep-link1-length', 'ep-link2-length', 'ep-joint1-angle', 'ep-joint2-angle'], 'ep-tcp-x', ['Rigid links', 'Planar arm (two revolute joints)'], 'TCP x coordinate of a planar two-link arm.', [{ documentName: DOC_MAIN, section: '§9.2, §15 (project 4)', evidenceType: 'finding' }]),
    calc('calc-fk-y', 'Planar 2R forward kinematics (y)', 'planar-2r-fk-y', 'y = L1·sin θ1 + L2·sin(θ1 + θ2)', ['ep-link1-length', 'ep-link2-length', 'ep-joint1-angle', 'ep-joint2-angle'], 'ep-tcp-y', ['Rigid links', 'Planar arm (two revolute joints)'], 'TCP y coordinate of a planar two-link arm.', [{ documentName: DOC_MAIN, section: '§9.2, §15 (project 4)', evidenceType: 'finding' }]),
    calc('calc-max-reach', 'Maximum planar reach', 'sum', 'r_max = L1 + L2', ['ep-link1-length', 'ep-link2-length'], 'ep-max-reach', ['Joint limits ignored'], 'Outer workspace radius; reached only in the stretched (singular) configuration.'),

    calc('calc-total-payload', 'Total payload including gripper', 'sum', 'm_total = m_part + m_grip', ['ep-part-mass', 'ep-gripper-mass'], 'ep-total-payload', ['Cables and dress pack excluded'], 'Payload seen by the robot including the EOAT.', [{ documentName: DOC_MAIN, section: '§14 (robot selection task)', evidenceType: 'finding' }]),
    calc('calc-payload-margin', 'Payload margin', 'difference', 'Δm = m_rated − m_total', ['ep-rated-payload', 'ep-total-payload'], 'ep-payload-margin', ['Rated payload taken from the verified model datasheet', 'Inertia and centre-of-gravity offset checked separately'], 'Remaining payload capacity.'),
    calc('calc-static-joint-torque', 'Static gravity torque at a joint', 'static-gravity-torque', 'T_g = m · g · d', ['ep-total-payload', 'ep-gravity', 'ep-horizontal-distance'], 'ep-static-joint-torque', ['Static case (no acceleration)', 'Link self-weight excluded'], 'Holding torque required at the joint for the payload alone.'),

    calc('calc-percent-overshoot', 'Percent overshoot', 'percent-overshoot', 'M_p = (y_peak − r) / |r| · 100', ['ep-step-setpoint', 'ep-step-peak'], 'ep-percent-overshoot', ['Step from zero initial position'], 'Overshoot of a position step response.', [{ documentName: DOC_MAIN, section: '§5.2, §9.2, §15 (project 5)', evidenceType: 'finding' }]),
    calc('calc-steady-state-error', 'Steady-state error', 'difference', 'e_ss = r − y_ss', ['ep-step-setpoint', 'ep-step-final'], 'ep-steady-state-error', ['Response has settled'], 'Remaining position error after settling.'),

    calc('calc-position-error', 'Positional error magnitude', 'euclidean-3d', 'e_p = √(Δx² + Δy² + Δz²)', ['ep-deviation-x', 'ep-deviation-y', 'ep-deviation-z'], 'ep-position-error', ['Deviations measured in one common frame'], 'Euclidean distance between measured and reference TCP position.', [{ documentName: DOC_MAIN, section: '§14 (tool and user frames task)', evidenceType: 'finding' }]),

    calc('calc-cycle-time-reduction', 'Cycle-time reduction', 'percent-reduction', 'Δt% = (t_0 − t_1) / t_0 · 100', ['ep-baseline-cycle-time', 'ep-optimised-cycle-time'], 'ep-cycle-time-reduction', ['Same part mix and safety settings in both runs'], 'Relative cycle-time improvement.', [{ documentName: DOC_MAIN, section: '§14 (cycle-time task)', evidenceType: 'finding' }]),

    calc('calc-backlash-change', 'Backlash change from baseline', 'relative-change-percent', 'Δb% = (b − b_0) / b_0 · 100', ['ep-baseline-backlash', 'ep-measured-backlash'], 'ep-backlash-change', ['Same measurement method as at baseline'], 'Trend of reducer lost motion against the healthy baseline.'),
    calc('calc-backlash-margin', 'Backlash margin', 'difference', 'Δb = b_max − b', ['ep-backlash-limit', 'ep-measured-backlash'], 'ep-backlash-margin', ['Limit taken from manufacturer documentation'], 'Remaining margin before reducer replacement.'),

    calc('calc-coverage', 'Coverage', 'ratio-percent', 'C% = k / N · 100', ['ep-items-checked', 'ep-items-total'], 'ep-coverage-percent', [], 'Share of in-scope items verified.'),
    calc('calc-success-rate', 'Success rate', 'ratio-percent', 'SR = s / n · 100', ['ep-successful-trials', 'ep-total-trials'], 'ep-success-rate', ['Trials are independent and drawn from the same test set'], 'Share of successful trials.'),
    calc('calc-success-rate-improvement', 'Success-rate improvement', 'difference', 'ΔSR = SR − SR_0', ['ep-success-rate', 'ep-baseline-success-rate'], 'ep-success-rate-improvement', ['Baseline measured on the same held-out set'], 'Improvement in percentage points.'),

    calc('calc-oee', 'Overall equipment effectiveness', 'oee-percent', 'OEE = A · P · Q', ['ep-availability-percent', 'ep-performance-percent', 'ep-quality-percent'], 'ep-oee-percent', [], 'OEE from its three loss factors.', [{ documentName: DOC_MAIN, section: '§9.2 (conveyor line), §14 (bottleneck task)', evidenceType: 'finding' }]),
    calc('calc-oee-improvement', 'OEE improvement', 'difference', 'ΔOEE = OEE − OEE_0', ['ep-oee-percent', 'ep-baseline-oee-percent'], 'ep-oee-improvement', [], 'Improvement in percentage points.'),

    calc('calc-part-transit-time', 'Part transit time to diverter', 'travel-time', 't_d = d_s / v_c', ['ep-sensor-to-actuator-distance', 'ep-conveyor-speed'], 'ep-part-transit-time', ['No belt slip', 'Constant belt speed'], 'Delay between photo-eye detection and the part reaching the diverter.'),

    calc('calc-safety-distance', 'Minimum safety distance', 'safety-distance', 'S = K · T + C', ['ep-approach-speed-k', 'ep-stopping-time', 'ep-intrusion-allowance-c'], 'ep-safety-distance', ['K and C taken from the licensed standard text', 'T includes sensor response, logic and machine stopping time'], 'Generic minimum safety distance structure.', [{ documentName: DOC_MAIN, section: '§13, §14 (scanner field task)', evidenceType: 'finding', note: 'Standard constants are not embedded: licensing open point.' }]),
    calc('calc-safety-distance-margin', 'Safety distance margin', 'difference', 'ΔS = S_cfg − S', ['ep-configured-field-distance', 'ep-safety-distance'], 'ep-safety-distance-margin', [], 'Configured distance minus required distance.'),
    calc('calc-stopping-time-margin', 'Stopping time margin', 'difference', 'ΔT = T − T_meas', ['ep-stopping-time', 'ep-measured-stopping-time'], 'ep-stopping-time-margin', [], 'Assumed minus measured stopping time.', [{ documentName: DOC_MAIN, section: '§14 (E-stop and interlock validation)', evidenceType: 'finding' }]),

    calc('calc-precision', 'Detection precision', 'precision-percent', 'Pr = TP / (TP + FP) · 100', ['ep-true-positives', 'ep-false-positives'], 'ep-precision-percent', [], 'Share of detections that are correct.'),
    calc('calc-recall', 'Detection recall', 'recall-percent', 'Re = TP / (TP + FN) · 100', ['ep-true-positives', 'ep-false-negatives'], 'ep-recall-percent', [], 'Share of valid parts that are detected.'),
    calc('calc-recall-margin', 'Recall margin', 'difference', 'ΔRe = Re − Re_target', ['ep-recall-percent', 'ep-target-recall-percent'], 'ep-recall-margin', [], 'Recall above or below the application target.'),

    calc('calc-encoder-cpr', 'Absolute encoder counts per revolution', 'encoder-counts-per-rev', 'CPR = 2^b', ['ep-encoder-bits'], 'ep-encoder-cpr', ['Single-turn absolute encoder'], 'Counts per revolution from bit resolution.'),
    calc('calc-angular-resolution', 'Encoder angular resolution', 'angular-resolution-deg', 'Δθ = 360 / CPR', ['ep-encoder-cpr'], 'ep-angular-resolution', [], 'Smallest resolvable shaft rotation.'),
    calc('calc-shaft-angle', 'Shaft angle from counts', 'counts-to-angle-deg', 'θ = c / CPR · 360', ['ep-encoder-count-reading', 'ep-encoder-cpr'], 'ep-shaft-angle', ['Count zero aligned to angle zero'], 'Converts raw counts to shaft angle.'),

    calc('calc-odometry-distance', 'Wheel odometry distance', 'wheel-odometry-distance', 'd = N_t / CPR · π · D', ['ep-wheel-encoder-ticks', 'ep-encoder-cpr', 'ep-wheel-diameter'], 'ep-odometry-distance', ['No wheel slip', 'Encoder on the wheel shaft (no gear between)'], 'Distance travelled by one wheel.'),
    calc('calc-wheel-linear-velocity', 'Wheel linear velocity', 'tangential-velocity', 'v = ω · r', ['ep-wheel-angular-velocity', 'ep-wheel-radius'], 'ep-wheel-linear-velocity', ['No wheel slip'], 'Ground speed of a rolling wheel.'),

    calc('calc-screw-linear-velocity', 'Ball-screw carriage velocity', 'screw-linear-velocity', 'v = n · l / 60', ['ep-motor-speed-rpm', 'ep-screw-lead'], 'ep-linear-velocity', ['Direct drive (no belt or gear between motor and screw)'], 'Converts screw rotation to linear carriage speed.'),

    calc('calc-vacuum-hold-force', 'Theoretical vacuum holding force', 'vacuum-hold-force', 'F_v = Δp · π(d/2)² · n', ['ep-vacuum-level', 'ep-cup-diameter', 'ep-cup-count'], 'ep-vacuum-hold-force', ['Cups perfectly sealed', 'Effective diameter equals nominal diameter'], 'Upper-bound holding force of a vacuum gripper.', [{ documentName: DOC_MAIN, section: '§14 (vacuum gripper design task)', evidenceType: 'finding' }]),
    calc('calc-required-hold-force', 'Required lifting force', 'required-lift-force', 'F_req = m · (g + a) · S_f', ['ep-part-mass', 'ep-gravity', 'ep-acceleration', 'ep-safety-factor'], 'ep-required-hold-force', ['Vertical lift with cup face horizontal'], 'Force the gripper must hold including dynamics and safety factor.', [{ documentName: DOC_MAIN, section: '§14 (vacuum gripper design task)', evidenceType: 'finding' }]),
    calc('calc-hold-force-margin', 'Holding force margin', 'difference', 'ΔF = F_v − F_req', ['ep-vacuum-hold-force', 'ep-required-hold-force'], 'ep-hold-force-margin', [], 'Available minus required vacuum force.'),

    calc('calc-cylinder-force', 'Theoretical piston force', 'pneumatic-cylinder-force', 'F_p = p · π(D_b/2)²', ['ep-supply-pressure', 'ep-cylinder-bore'], 'ep-cylinder-force', ['Friction and spring return ignored', 'Each finger receives the full piston force (mechanical advantage 1): teaching approximation'], 'Force produced by the gripper piston.'),
    calc('calc-required-grip-force', 'Required per-finger grip force', 'friction-grip-required-force', 'F_g = m(g + a) · S_f / (μ · n_f)', ['ep-part-mass', 'ep-gravity', 'ep-acceleration', 'ep-safety-factor', 'ep-friction-coefficient', 'ep-finger-count'], 'ep-required-grip-force', ['Friction grip (no form fit)', 'Load shared equally between fingers'], 'Normal force each finger must apply to hold the part by friction.'),
    calc('calc-grip-force-margin', 'Grip force margin', 'difference', 'ΔF_g = F_p − F_g', ['ep-cylinder-force', 'ep-required-grip-force'], 'ep-grip-force-margin', [], 'Available minus required per-finger force.'),

    calc('calc-duty-cycle', 'Axis duty cycle', 'ratio-percent', 'DC = t_on / t_cyc · 100', ['ep-motion-time', 'ep-cycle-period'], 'ep-duty-cycle', [], 'Share of the cycle the axis is loaded; high duty cycle is a verified overheating cause.'),
    calc('calc-battery-voltage-margin', 'Battery voltage margin', 'difference', 'ΔU = U_bat − U_min', ['ep-battery-voltage', 'ep-battery-alarm-threshold'], 'ep-battery-voltage-margin', ['Threshold from manufacturer documentation'], 'Margin of the encoder backup battery above its alarm threshold.'),
];
