/**
 * Task 2 Industry Map: the research §7 interaction legend and where each interaction is carried
 * out on this platform.
 *
 * Research legend (verbatim): "V view · R rotate · Z zoom · I isolate · E explode · In inspect ·
 * C configure · Co connect · D disconnect · Rp replace · T test · S simulate · Tr troubleshoot."
 *
 * Which interactions an object has comes from the research object table (Verified).
 * How this platform carries one out is a platform decision (Inferred):
 *  - V, R, Z, I, E and In act on the block model in the Industry Map itself.
 *  - C, Co, D, Rp, T, S and Tr are hands-on actions. They open the module that implements them
 *    for that object. Where no built module does, the action is unavailable and says why.
 */

import type { InteractionCode } from '../schemas/explorer';

export interface InteractionDefinition {
    code: InteractionCode;
    /** Name as written in the research legend. */
    name: string;
    handledBy: 'viewer' | 'module';
    /** What the action does here. */
    does: string;
}

export const INTERACTION_LEGEND: InteractionDefinition[] = [
    { code: 'V', name: 'View', handledBy: 'viewer', does: 'Frames the whole model and resets the camera.' },
    { code: 'R', name: 'Rotate', handledBy: 'viewer', does: 'Turns the model left, right, up or down.' },
    { code: 'Z', name: 'Zoom', handledBy: 'viewer', does: 'Moves the camera closer or further away.' },
    { code: 'I', name: 'Isolate', handledBy: 'viewer', does: 'Shows only the selected part and hides the rest.' },
    { code: 'E', name: 'Explode', handledBy: 'viewer', does: 'Moves the parts apart so each one can be seen.' },
    { code: 'In', name: 'Inspect', handledBy: 'viewer', does: 'Opens the information recorded for the selected part.' },
    { code: 'C', name: 'Configure', handledBy: 'module', does: 'Opens the module where this object is configured.' },
    { code: 'Co', name: 'Connect', handledBy: 'module', does: 'Opens the module where this object is connected.' },
    { code: 'D', name: 'Disconnect', handledBy: 'module', does: 'Opens the module where this object is disconnected.' },
    { code: 'Rp', name: 'Replace', handledBy: 'module', does: 'Opens the module where this object is replaced.' },
    { code: 'T', name: 'Test', handledBy: 'module', does: 'Opens the module where this object is tested.' },
    { code: 'S', name: 'Simulate', handledBy: 'module', does: 'Opens the module where this object is simulated.' },
    { code: 'Tr', name: 'Troubleshoot', handledBy: 'module', does: 'Opens the module where faults on this object are found.' },
];

export const VIEWER_CODES: InteractionCode[] = ['V', 'R', 'Z', 'I', 'E', 'In'];
export const MODULE_CODES: InteractionCode[] = ['C', 'Co', 'D', 'Rp', 'T', 'S', 'Tr'];

export interface InteractionRoute {
    /** Dashboard module ID that carries out the action. */
    moduleId: string;
    /** Parts Explorer record to open, when the module is the Parts Explorer. */
    partId?: string;
    /** What the learner does there. */
    what: string;
}

type Routes = Partial<Record<InteractionCode, InteractionRoute>>;

const r = (moduleId: string, what: string, partId?: string): InteractionRoute => ({ moduleId, what, partId });
const partFaults = (partId: string, name: string): InteractionRoute => r('parts-explorer', `Read the failure and troubleshooting records for the ${name}.`, partId);

/**
 * Module routes per object-table row. A code that the research lists for a row but that has no
 * entry here has no built module yet: the UI shows it as unavailable with that reason.
 */
export const INTERACTION_ROUTES: Record<string, Routes> = {
    'obj-facility': {
        S: r('monitoring-data-lab', 'Run the practice robot cell and watch its production data.'),
    },
    'obj-robot-arm': {
        C: r('machine-operation-lab', 'Set the operating mode, jog the robot and choose a program.'),
        S: r('system-simulation-lab', 'Move the simulated robot arm joint by joint.'),
        T: r('test-measurement-lab', 'Carry out the I/O checkout of the practice robot cell.'),
        Tr: r('machine-operation-lab', 'Read the active alarm and clear what blocks the robot.'),
    },
    'obj-joint-module': {
        Rp: r('build-repair-bench', 'Follow the motor swap workflow on the bench.'),
        T: r('system-simulation-lab', 'Tune a servo loop and read its step response.'),
        Tr: partFaults('servo-motor', 'servo motor'),
    },
    'obj-controller-cabinet': {
        T: r('test-measurement-lab', 'Measure supply and signal voltages on the practice bench.'),
        Tr: partFaults('robot-controller', 'robot controller'),
    },
    'obj-teach-pendant': {
        C: r('machine-operation-lab', 'Select the mode and jog settings on the practice pendant.'),
        S: r('machine-operation-lab', 'Jog and run the simulated robot from the practice pendant.'),
        T: r('machine-operation-lab', 'Check the enabling switch and emergency stop responses.'),
    },
    'obj-end-effectors': {
        C: r('build-repair-bench', 'Work through the customisation workflow for tooling.'),
        Rp: r('build-repair-bench', 'Follow the gripper change workflow on the bench.'),
        T: r('ai-vision-lab', 'Try grasp points and see whether the grasp holds.'),
        Tr: partFaults('vacuum-gripper', 'vacuum gripper'),
    },
    'obj-plc-rack': {
        C: r('control-logic-lab', 'Write and run PLC logic against simulated I/O.'),
        Co: r('networks-protocols-lab', 'Connect the PLC and remote I/O in the practice network.'),
        D: r('networks-protocols-lab', 'Disconnect a link and watch the watchdog respond.'),
        T: r('test-measurement-lab', 'Check each input and output point in the I/O checkout.'),
        Tr: r('test-measurement-lab', 'Find the injected I/O fault with the meter and the signal list.'),
    },
    'obj-conveyor': {
        C: r('control-logic-lab', 'Edit the logic that starts and stops the conveyor.'),
        S: r('control-logic-lab', 'Run the logic and watch the simulated conveyor I/O.'),
        T: r('test-measurement-lab', 'Check the conveyor sensor and motor signals.'),
        Tr: partFaults('conveyor', 'conveyor'),
    },
    'obj-camera': {
        C: r('ai-vision-lab', 'Build the image-processing pipeline and set its threshold.'),
        S: r('ai-vision-lab', 'Run the pipeline on the practice images.'),
        T: r('ai-vision-lab', 'Compare detections with the known answer for each image.'),
        Tr: r('ai-vision-lab', 'Work on the practice images where detection fails and find the cause.'),
    },
    'obj-force-torque': {},
    'obj-safety': {
        C: r('safety-procedures-lab', 'Set the scanner mounting, field set and field ranges.'),
        S: r('safety-procedures-lab', 'Place a person or object and watch the cell respond.'),
        T: r('safety-procedures-lab', 'Trip each device and check the stop and the reset.'),
        Tr: r('safety-procedures-lab', 'Find out why the cell will not reset.'),
    },
    'obj-pneumatics': {
        Tr: partFaults('pneumatic-valve', 'pneumatic valve'),
    },
    'obj-network': {
        C: r('networks-protocols-lab', 'Set addresses, names and security controls.'),
        Co: r('networks-protocols-lab', 'Send messages between devices across the zones.'),
        D: r('networks-protocols-lab', 'Inject a cable or device fault.'),
        T: r('networks-protocols-lab', 'Ping devices and read the message log.'),
        Tr: r('networks-protocols-lab', 'Trace the network fault to its cause.'),
    },
    'obj-amr-fleet': {
        Tr: partFaults('mobile-robot-controller', 'mobile robot controller'),
    },
    'obj-engineering-laptop': {
        C: r('control-logic-lab', 'Write ladder and Structured Text in the practice PLC editor.'),
        S: r('system-simulation-lab', 'Move the simulated robot without real hardware.'),
        T: r('control-logic-lab', 'Run the program and check the result against the expected I/O.'),
    },
    'obj-electrical-cabinet': {
        T: r('test-measurement-lab', 'Measure the supply and continuity on the practice circuit.'),
        Tr: r('test-measurement-lab', 'Find an open circuit or a wrong voltage with the meter.'),
    },
    'obj-maintenance-bay': {
        T: r('build-repair-bench', 'Complete the checks that close a bench workflow.'),
    },
    'obj-hmi-scada': {
        C: r('monitoring-data-lab', 'Choose the time range and filters for the dashboard.'),
        S: r('monitoring-data-lab', 'Run the practice production run and watch the KPIs.'),
        Tr: r('monitoring-data-lab', 'Use alarms and downtime to find the main loss.'),
    },
    'obj-mes-screen': {},
};

/** Why a module-handled interaction has no route. */
export const NO_ROUTE_REASON: Record<string, Partial<Record<InteractionCode, string>>> = {
    'obj-amr-fleet': {
        C: 'The Site and Mission Planner is not built yet.',
        S: 'The Site and Mission Planner is not built yet. The mission steps below are an illustration, not a fleet simulation.',
        T: 'The Site and Mission Planner is not built yet.',
    },
    'obj-mes-screen': {
        C: 'No built module includes an MES screen to configure.',
    },
};

export const DEFAULT_NO_ROUTE_REASON = 'No built module carries out this action for this object yet.';
