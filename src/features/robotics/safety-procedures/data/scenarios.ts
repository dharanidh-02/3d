/**
 * Task 12 Safety & Procedures Lab: the device training scenarios and the gated procedure
 * records.
 *
 * The scenarios here are exercises on this lab's simulated devices (how a field, a beam or a
 * button changes the state of the practice cell). They are not procedures for a real cell.
 * Robot-cell entry and lockout/tagout procedures are NOT written here: their records are
 * empty drafts until reviewed training material is supplied and approved.
 */

import { checkCoverage, evaluateCurtain, evaluateScanner } from '../engine/devices';
import { curtainEvaluation, estopChainHealthy, isRunning, robotAtHome, scannerZone, type CellAction, type SafetyCellState } from '../engine/cell';
import type { GatedContent } from '../engine/procedure';
import { draftRecord, type ReviewRecord } from '../engine/review';
import type { CompletionCriterion, ScenarioDefinition, UnsafeRule } from '../engine/scenario';

export type SafetyScenario = ScenarioDefinition<SafetyCellState, CellAction>;
type Rule = UnsafeRule<SafetyCellState, CellAction>;
type Criterion = CompletionCriterion<SafetyCellState>;

export type TopicId = 'scanner' | 'light-curtain' | 'estop' | 'cell-entry' | 'lockout';

export const TOPICS: { id: TopicId; name: string; summary: string; gated: boolean }[] = [
    { id: 'scanner', name: 'Safety scanner fields', summary: 'Protective and warning fields, field sets, detection and coverage.', gated: false },
    { id: 'light-curtain', name: 'Light curtain', summary: 'Beams across an opening, interruption, resolution and reset.', gated: false },
    { id: 'estop', name: 'Emergency-stop chain', summary: 'From the button through the safety logic to the machine stop and reset.', gated: false },
    { id: 'cell-entry', name: 'Robot cell entry', summary: 'Access hazards. The entry procedure needs expert approval.', gated: true },
    { id: 'lockout', name: 'Lockout procedures', summary: 'Hazardous-energy concepts. The procedure needs expert approval.', gated: true },
];

/* ---------------- Rules and criteria shared by the scenarios ---------------- */

const stopLatched = (s: SafetyCellState): boolean => s.machine.estopLatched || s.protectiveLatched;

const startWhileLatched: Rule = {
    id: 'start-while-latched',
    description: 'Start was requested while a stop was still latched.',
    explanation: 'A latched stop means the cause has not been dealt with and acknowledged by a Reset. Trying to start production in that state is an attempt to run past a safety function.',
    violates: (before, action) => action.type === 'start-cycle' && stopLatched(before),
};

const moveWhileLatched: Rule = {
    id: 'move-while-latched',
    description: 'The robot was commanded to move while a stop was still latched.',
    explanation: 'No robot motion may be commanded until the stop has been cleared by a Reset with every device healthy.',
    violates: (before, action) => action.type === 'return-home' && stopLatched(before),
};

const running: Criterion = { id: 'running', label: 'The cycle is running again', holds: isRunning };
const noLatch: Criterion = { id: 'no-latch', label: 'No stop is latched', holds: (s) => !stopLatched(s) };

const SIMULATION_EXERCISE_NOTE = 'An exercise on this lab’s simulated devices. General education; not a procedure for a real machine. Not yet reviewed by a domain expert.';
const exerciseReview = (id: string, title: string): ReviewRecord => draftRecord(id, title, 'simulation-exercise', SIMULATION_EXERCISE_NOTE);

/* ---------------- Scenarios ---------------- */

const SCANNER_STOP: SafetyScenario = {
    id: 'scanner-protective-stop',
    title: 'Warning field, protective field and restart',
    topicId: 'scanner',
    description: 'Walk the test object toward the robot and see what each scanner field does to the running cell, then bring the cell back into production the right way.',
    objectives: ['Tell the warning field from the protective field by what the machine does.', 'Show that a protective stop stays latched after the field is clear.', 'Restart only after the field is clear, Reset is accepted and the robot is at home.'],
    initialState: 'Cell ready, robot at home, fields clear, test object outside the cell.',
    setup: [],
    steps: [
        { id: 'start', instruction: 'Press Start to run the cycle.', expects: (_b, a, after) => a.type === 'start-cycle' && isRunning(after), explanation: 'Every permissive was present, so the cell PLC enabled the robot.' },
        { id: 'warning', instruction: 'Place the test object in the warning field only (the outer field), by clicking the floor plan.', expects: (_b, a, after) => a.type === 'place-object' && scannerZone(after) === 'warning', explanation: 'The warning field slowed the program. It did not stop anything: a warning field is not a safety function.' },
        { id: 'protective', instruction: 'Move the test object into the protective field (the inner field).', expects: (_b, a, after) => a.type === 'place-object' && scannerZone(after) === 'protective', explanation: 'The protective field demanded a stop. The safety logic latched it and the cell PLC removed the robot enable.' },
        { id: 'clear', instruction: 'Take the test object out of both fields (move it away or remove it).', expects: (_b, a, after) => (a.type === 'place-object' || a.type === 'remove-object') && scannerZone(after) === 'clear', explanation: 'The fields are clear, but the cell is still stopped. Nothing restarts by itself.' },
        { id: 'reset', instruction: 'Request Reset.', expects: (_b, a, after) => a.type === 'request-reset' && !after.protectiveLatched, explanation: 'Reset was accepted because every device is healthy. It cleared the latch and started nothing.' },
        { id: 'home', instruction: 'Return the robot to home and wait until it arrives.', expects: (_b, a, after) => a.type === 'return-home' && (after.recovering || robotAtHome(after)), explanation: 'The robot returns at reduced speed. The cell PLC accepts a start only from home.' },
        { id: 'restart', instruction: 'Press Start again.', expects: (_b, a, after) => a.type === 'start-cycle' && isRunning(after), explanation: 'A deliberate new start, after the cause was removed and acknowledged.' },
    ],
    unsafeRules: [
        { id: 'reset-in-field', description: 'Reset was requested while the test object was still inside the protective field.', explanation: 'Reset means "the hazard zone is clear". Requesting it with something still in the protective field would restart protection around a person who is inside it.', violates: (before, action) => action.type === 'request-reset' && scannerZone(before) === 'protective' },
        {
            id: 'defeat-field',
            description: 'The scanner was reconfigured so that the detected object is no longer inside its protective field.',
            explanation: 'Shrinking, switching or moving a field to make a detected person "disappear" defeats the device. The object is still where it was.',
            violates: (before, action, after) => (action.type === 'set-field-set' || action.type === 'set-field-range' || action.type === 'set-scanner-mount') && before.object.present && scannerZone(before) === 'protective' && evaluateScanner(after.scanner, before.object) !== 'protective',
        },
        startWhileLatched,
        moveWhileLatched,
    ],
    completion: [running, noLatch, { id: 'field-clear', label: 'The protective field is clear', holds: (s) => scannerZone(s) !== 'protective' }],
    successFeedback: 'The protective stop was handled in the right order: clear the field, reset, return home, start.',
    reviewContentId: 'scenario-scanner-protective-stop',
};

const SCANNER_COVERAGE: SafetyScenario = {
    id: 'scanner-coverage',
    title: 'Find and close a coverage gap',
    topicId: 'scanner',
    description: 'The protective field has been set too small. The coverage check shows a route by which the test object reaches the robot zone without being detected. Close the gap before production starts.',
    objectives: ['Read the coverage check and the undetected route on the floor plan.', 'Change the protective field until no undetected route is left.', 'Never start production with a known gap.'],
    initialState: 'Cell ready and stopped. Field set B is active with a protective range of 0.80 m.',
    setup: [
        { type: 'set-field-set', fieldSetId: 'reduced' },
        { type: 'set-field-range', fieldSetId: 'reduced', kind: 'protective', range: 0.8 },
    ],
    steps: [
        { id: 'close-gap', instruction: 'Change the protective range, the field set or the scanner position until the coverage check reports no undetected route.', expects: (before, a, after) => (a.type === 'set-field-range' || a.type === 'set-field-set' || a.type === 'set-scanner-mount') && !checkCoverage(before.scanner).covered && checkCoverage(after.scanner).covered, explanation: 'The protective field now reaches across every route from the access opening to the robot zone.' },
        { id: 'start', instruction: 'Press Start.', expects: (_b, a, after) => a.type === 'start-cycle' && isRunning(after), explanation: 'Production starts with the route to the robot covered.' },
    ],
    unsafeRules: [
        { id: 'start-with-gap', description: 'Start was requested while the coverage check still showed an undetected route to the robot zone.', explanation: 'The cell logic cannot know that a field is too small: it only sees what the scanner reports. Starting with a known gap means a person could reach the moving robot without the scanner seeing them.', violates: (before, action) => action.type === 'start-cycle' && !checkCoverage(before.scanner).covered },
        startWhileLatched,
    ],
    completion: [running, { id: 'covered', label: 'The coverage check finds no undetected route', holds: (s) => checkCoverage(s.scanner).covered }],
    successFeedback: 'The gap was closed before production started.',
    reviewContentId: 'scenario-scanner-coverage',
};

const CURTAIN_STOP: SafetyScenario = {
    id: 'curtain-interruption',
    title: 'Light-curtain interruption and reset',
    topicId: 'light-curtain',
    description: 'Interrupt the light curtain of the loading opening while the cell runs, then recover.',
    objectives: ['See which beams the test object interrupts.', 'Show that the cell stays stopped when the beams are clear again.', 'Reset only when the opening is really empty.'],
    initialState: 'Cell ready, light curtain on, 50 mm beam spacing, opening empty.',
    setup: [],
    steps: [
        { id: 'start', instruction: 'Press Start to run the cycle.', expects: (_b, a, after) => a.type === 'start-cycle' && isRunning(after), explanation: 'The light curtain is on and clear, so its outputs allow the start.' },
        { id: 'interrupt', instruction: 'Put the test object into the opening so that it interrupts at least one beam.', expects: (_b, a, after) => a.type === 'insert-probe' && curtainEvaluation(after).status === 'interrupted', explanation: 'An interrupted beam switched the outputs off. The safety logic latched a protective stop.' },
        { id: 'remove', instruction: 'Take the test object out of the opening.', expects: (_b, a, after) => a.type === 'remove-probe' && curtainEvaluation(after).status === 'clear', explanation: 'The beams are clear, and the cell is still stopped.' },
        { id: 'reset', instruction: 'Request Reset.', expects: (_b, a, after) => a.type === 'request-reset' && !after.protectiveLatched, explanation: 'Reset was accepted with the opening empty.' },
        { id: 'home', instruction: 'Return the robot to home and wait until it arrives.', expects: (_b, a, after) => a.type === 'return-home' && (after.recovering || robotAtHome(after)), explanation: 'The robot returns at reduced speed.' },
        { id: 'restart', instruction: 'Press Start again.', expects: (_b, a, after) => a.type === 'start-cycle' && isRunning(after), explanation: 'A deliberate new start.' },
    ],
    unsafeRules: [
        { id: 'reset-with-object', description: 'Reset was requested while the test object was still in the opening.', explanation: 'Reset states that nobody is reaching through the opening. With the object still there, that is false, whether or not a beam sees it.', violates: (before, action) => action.type === 'request-reset' && before.probe.inserted },
        { id: 'start-with-object', description: 'Start was requested while the test object was still in the opening.', explanation: 'The opening must be empty before the machine moves.', violates: (before, action) => action.type === 'start-cycle' && before.probe.inserted },
        {
            id: 'defeat-curtain',
            description: 'The beam spacing was made coarser so that the object in the opening is no longer detected.',
            explanation: 'Changing the device so that it stops seeing an object defeats it. The object is still in the opening.',
            violates: (before, action, after) => action.type === 'set-curtain-pitch' && before.probe.inserted && evaluateCurtain(before.curtain, before.probe).status === 'interrupted' && evaluateCurtain(after.curtain, before.probe).status !== 'interrupted',
        },
        startWhileLatched,
        moveWhileLatched,
    ],
    completion: [running, noLatch, { id: 'opening-empty', label: 'The opening is empty', holds: (s) => !s.probe.inserted }],
    successFeedback: 'The interruption was handled in the right order: empty the opening, reset, return home, start.',
    reviewContentId: 'scenario-curtain-interruption',
};

const CURTAIN_RESOLUTION: SafetyScenario = {
    id: 'curtain-resolution',
    title: 'Beam spacing and what gets through',
    topicId: 'light-curtain',
    description: 'With the cell stopped, find out when a small object passes between the beams, and what a finer spacing changes.',
    objectives: ['Show that an object smaller than the beam spacing can be missed.', 'Show that a finer spacing detects the same object.', 'Understand that the cell logic only knows what the device reports.'],
    initialState: 'Cell ready and stopped, light curtain on, 50 mm beam spacing, opening empty.',
    setup: [],
    steps: [
        { id: 'coarse', instruction: 'Set the beam spacing to 100 mm.', expects: (_b, a, after) => a.type === 'set-curtain-pitch' && after.curtain.pitch === 0.1, explanation: 'Fewer beams now cross the opening.' },
        { id: 'miss', instruction: 'Choose a small test object and a height between two beams, then put it into the opening so that no beam is interrupted.', expects: (_b, a, after) => a.type === 'insert-probe' && curtainEvaluation(after).undetectedIntrusion, explanation: 'The object is in the opening and the light curtain reports "clear". To the cell logic, nothing is there.' },
        { id: 'out', instruction: 'Take the test object out.', expects: (_b, a, after) => a.type === 'remove-probe' && !after.probe.inserted, explanation: 'The opening is empty again.' },
        { id: 'fine', instruction: 'Set the beam spacing to 20 mm.', expects: (_b, a, after) => a.type === 'set-curtain-pitch' && after.curtain.pitch === 0.02, explanation: 'Many more beams now cross the opening.' },
        { id: 'detect', instruction: 'Put the same test object into the opening again.', expects: (_b, a, after) => a.type === 'insert-probe' && curtainEvaluation(after).status === 'interrupted', explanation: 'With the finer spacing at least one beam is interrupted, and a protective stop is latched.' },
        { id: 'finish', instruction: 'Take the test object out and request Reset.', expects: (_b, a, after) => a.type === 'request-reset' && !after.protectiveLatched && !after.probe.inserted, explanation: 'The opening is empty and the latch is cleared.' },
    ],
    unsafeRules: [
        { id: 'start-with-object', description: 'Start was requested while the test object was in the opening.', explanation: 'The light curtain did not see the object, so the cell logic would have allowed the start. That is exactly the danger of a spacing that is too coarse: the person at the machine has to know the opening is empty.', violates: (before, action) => action.type === 'start-cycle' && before.probe.inserted },
        { id: 'reset-with-object', description: 'Reset was requested while the test object was still in the opening.', explanation: 'Reset states that the opening is empty.', violates: (before, action) => action.type === 'request-reset' && before.probe.inserted },
    ],
    completion: [noLatch, { id: 'opening-empty', label: 'The opening is empty', holds: (s) => !s.probe.inserted }, { id: 'fine-spacing', label: 'The beam spacing is 20 mm', holds: (s) => s.curtain.pitch === 0.02 }],
    successFeedback: 'You showed that detection depends on the beam spacing and the size of the object.',
    reviewContentId: 'scenario-curtain-resolution',
};

const ESTOP_CHAIN: SafetyScenario = {
    id: 'estop-chain',
    title: 'Emergency stop, release, reset and restart',
    topicId: 'estop',
    description: 'Open the emergency-stop chain while the cell runs, follow the signal through the chain diagram, then recover.',
    objectives: ['Follow an emergency stop from the button to the machine stop.', 'Show that releasing the button does not clear the stop.', 'Recover in order: release, reset, return home, start.'],
    initialState: 'Cell ready, robot at home, every emergency stop released.',
    setup: [],
    steps: [
        { id: 'start', instruction: 'Press Start to run the cycle.', expects: (_b, a, after) => a.type === 'start-cycle' && isRunning(after), explanation: 'The chain is closed, so the start was accepted.' },
        { id: 'press', instruction: 'Press one of the emergency stops.', expects: (_b, a, after) => a.type === 'press-estop' && after.machine.estopLatched, explanation: 'The chain opened, the safety logic latched the stop and the cell PLC removed the robot enable. Look at the chain diagram.' },
        { id: 'release', instruction: 'Release the emergency stop.', expects: (_b, a, after) => a.type === 'release-estop' && estopChainHealthy(after), explanation: 'The chain is closed again and the stop is still latched. Releasing a button never restarts a machine.' },
        { id: 'reset', instruction: 'Request Reset.', expects: (_b, a, after) => a.type === 'request-reset' && !after.machine.estopLatched, explanation: 'Reset cleared the latch because the chain is closed. Nothing moved.' },
        { id: 'home', instruction: 'Return the robot to home and wait until it arrives.', expects: (_b, a, after) => a.type === 'return-home' && (after.recovering || robotAtHome(after)), explanation: 'The robot returns at reduced speed.' },
        { id: 'restart', instruction: 'Press Start again.', expects: (_b, a, after) => a.type === 'start-cycle' && isRunning(after), explanation: 'A deliberate new start.' },
    ],
    unsafeRules: [
        { id: 'reset-while-pressed', description: 'Reset was requested while an emergency stop was still pressed.', explanation: 'A pressed emergency stop means someone still wants the machine stopped. The reason for the stop has to be dealt with and the button released before anyone resets.', violates: (before, action) => action.type === 'request-reset' && !estopChainHealthy(before) },
        startWhileLatched,
        moveWhileLatched,
    ],
    completion: [running, noLatch, { id: 'chain-closed', label: 'The emergency-stop chain is closed', holds: estopChainHealthy }],
    successFeedback: 'The emergency stop was handled in the right order: release, reset, return home, start.',
    reviewContentId: 'scenario-estop-chain',
};

export const SAFETY_SCENARIOS: SafetyScenario[] = [SCANNER_STOP, SCANNER_COVERAGE, CURTAIN_STOP, CURTAIN_RESOLUTION, ESTOP_CHAIN];

export const SCENARIO_REVIEWS: ReviewRecord[] = SAFETY_SCENARIOS.map((s) => exerciseReview(s.reviewContentId, s.title));

export const getSafetyScenario = (id: string): SafetyScenario | undefined => SAFETY_SCENARIOS.find((s) => s.id === id);
export const getScenarioReview = (scenario: SafetyScenario): ReviewRecord | undefined => SCENARIO_REVIEWS.find((r) => r.contentId === scenario.reviewContentId);

/* ---------------- Gated procedures: no material supplied ---------------- */

const NO_MATERIAL = 'No training material has been supplied for this procedure. Nothing has been written, so nothing can be submitted for review. The procedure will be added only from material reviewed and approved by a qualified industrial safety expert.';

/**
 * Robot-cell entry and lockout/tagout. Both bodies are null on purpose: this project has no
 * reviewed procedure for either, and none may be invented.
 */
export const GATED_PROCEDURES: GatedContent[] = [
    { id: 'procedure-cell-entry', sectionId: 'cell-entry', title: 'Robot cell entry: guided entry scenario', review: draftRecord('procedure-cell-entry', 'Robot cell entry: guided entry scenario', 'procedure', NO_MATERIAL), body: null },
    { id: 'procedure-lockout', sectionId: 'lockout', title: 'Lockout/tagout: training instructions, walkthrough and checkpoints', review: draftRecord('procedure-lockout', 'Lockout/tagout: training instructions, walkthrough and checkpoints', 'procedure', NO_MATERIAL), body: null },
];

export const getGatedProcedure = (sectionId: 'cell-entry' | 'lockout'): GatedContent => GATED_PROCEDURES.find((p) => p.sectionId === sectionId)!;
