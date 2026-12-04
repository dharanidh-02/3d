import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { GLOSSARY_TERMS } from '../../glossary/data/terms';
import { getModuleModes } from '../../ui/modes';
import {
    BrowserOutcomeStore,
    CELL,
    CELL_CONDITIONS,
    CURTAIN,
    ESTOP_DEVICES,
    GATED_PROCEDURES,
    OBJECT_RADIUS,
    OBJECT_START,
    REVIEW_STATUS_LABEL,
    SAFETY_LAB_NOTICE,
    SAFETY_NOTES,
    SAFETY_SCENARIOS,
    SCANNER_MOUNTS,
    SCENARIO_REVIEWS,
    SIMULATION_DIFFERENCES,
    TOPICS,
    WARNING_SPEED_PERCENT,
    beamHeights,
    buildProcedureScenario,
    cellReducer,
    checkCoverage,
    circleIntersectsPolygon,
    circleIntersectsSegment,
    confirmProcedureStep,
    createCurtain,
    createLab,
    createProbe,
    createSafetyCell,
    createScanner,
    curtainEvaluation,
    distanceToSegment,
    draftRecord,
    estopChainHealthy,
    evaluateAction,
    evaluateCurtain,
    evaluateScanner,
    evaluateState,
    fieldPolygon,
    getCellStatus,
    getLearnerView,
    getModuleLinks,
    getMount,
    getPermissives,
    getSafetyScenario,
    getScenarioView,
    inRobotZone,
    isRobotEnabled,
    isRunning,
    isVisibleToLearners,
    labReducer,
    missingCriteria,
    parseStoredOutcomes,
    pointInPolygon,
    protectiveDemands,
    resetRefusals,
    reviewReducer,
    robotAtHome,
    scannerZone,
    sectorPolygon,
    segmentsIntersect,
    startProcedure,
    startRefusals,
    startRun,
    validateProcedureContent,
    validateScenario,
    type CellAction,
    type FloorObject,
    type GatedContent,
    type LabState,
    type ProcedureContent,
    type ReviewActor,
    type ReviewRecord,
    type SafetyCellState,
    type ScenarioDefinition,
} from '../index';

const ROOT = process.cwd();
const FEATURE = join(ROOT, 'src', 'features', 'robotics', 'safety-procedures');

/* ---------------- helpers ---------------- */

const act = (lab: LabState, ...actions: CellAction[]): LabState => actions.reduce((s, action) => labReducer(s, { type: 'cell', action }), lab);
const tick = (lab: LabState, seconds: number): LabState => {
    let s = lab;
    for (let i = 0; i < Math.round(seconds * 10); i++) s = labReducer(s, { type: 'cell', action: { type: 'tick', seconds: 0.1 } });
    return s;
};
/** Ticks until the robot is home and the return move has ended. */
function waitHome(lab: LabState): LabState {
    let s = lab;
    for (let i = 0; i < 600 && (s.cell.recovering || !robotAtHome(s.cell)); i++) s = labReducer(s, { type: 'cell', action: { type: 'tick', seconds: 0.1 } });
    assert.ok(robotAtHome(s.cell) && !s.cell.recovering, 'the robot returns to home');
    return s;
}
const cellOnly = (...actions: CellAction[]): SafetyCellState => actions.reduce(cellReducer, createSafetyCell());
const cellTick = (cell: SafetyCellState, seconds: number): SafetyCellState => {
    let s = cell;
    for (let i = 0; i < Math.round(seconds * 10); i++) s = cellReducer(s, { type: 'tick', seconds: 0.1 });
    return s;
};
const scenarioLab = (id: string): LabState => labReducer(createLab(), { type: 'start-scenario', scenarioId: id });
const joints = (lab: LabState | SafetyCellState): number[] => ('cell' in lab ? lab.cell : lab).machine.robot.joints;
/** The parts of the cell that an action could change, without the event log and the explanation. */
const physical = (cell: SafetyCellState) => ({ machine: { ...cell.machine, events: [], alarms: [] }, scanner: cell.scanner, object: cell.object, curtain: cell.curtain, probe: cell.probe, estops: cell.estops, protectiveLatched: cell.protectiveLatched, cycleRequested: cell.cycleRequested, recovering: cell.recovering });
const at = (x: number, y: number): FloorObject => ({ present: true, position: { x, y }, radius: OBJECT_RADIUS });

const IN_WARNING = { x: 3, y: -0.6 };
const IN_PROTECTIVE = { x: 3, y: 0.8 };

function researchPages(): Map<number, string> {
    const file = join(ROOT, 'docs', 'research', 'Sector Research — Robotics, Physical AI & Industrial Automation.txt');
    const pages = new Map<number, string>();
    let buffer: string[] = [];
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        buffer.push(line);
        const m = line.match(/Page (\d+) of 105/);
        if (m) {
            pages.set(Number(m[1]), buffer.join('\n'));
            buffer = [];
        }
    }
    return pages;
}

/** TEST FIXTURE ONLY. Placeholder steps with no safety meaning, used to exercise the approval gate. */
const FIXTURE_BODY: ProcedureContent = {
    overview: 'Fixture overview (test data, not a procedure).',
    instructions: ['Fixture instruction.'],
    hazards: ['Fixture hazard.'],
    steps: [
        { id: 'fx-a', instruction: 'Fixture step A.', requiredConditionIds: ['cycle-not-running'], explanation: 'Fixture explanation A.' },
        { id: 'fx-b', instruction: 'Fixture step B.', requiredConditionIds: ['emergency-stop-latched'], explanation: 'Fixture explanation B.' },
        { id: 'fx-c', instruction: 'Fixture step C.', requiredConditionIds: [], explanation: 'Fixture explanation C.' },
    ],
    checkpoints: [{ id: 'fx-q', question: 'Fixture question?', options: ['A', 'B'], correctIndex: 1, explanation: 'Fixture.' }],
    sourceNote: 'Test fixture.',
};
const AUTHOR: ReviewActor = { name: 'Fixture Author', role: 'author' };
const REVIEWER: ReviewActor = { name: 'Fixture Reviewer', role: 'safety-reviewer', qualification: 'Fixture qualification' };
const T = '2026-12-02T10:00:00Z';
function approvedFixture(): GatedContent {
    let review = draftRecord('fixture', 'Fixture procedure', 'procedure', 'Test fixture.');
    review = reviewReducer(review, { type: 'submit', actor: AUTHOR, at: T, hasContent: true }).record;
    review = reviewReducer(review, { type: 'approve', actor: REVIEWER, at: T }).record;
    return { id: 'fixture', sectionId: 'cell-entry', title: 'Fixture procedure', review, body: FIXTURE_BODY };
}

describe('Task 12 Safety & Procedures Lab', () => {
    it('1. safety scanner initialisation', () => {
        const scanner = createScanner();
        assert.equal(scanner.mountId, 'pedestal');
        assert.equal(scanner.activeFieldSetId, 'full');
        assert.equal(scanner.fieldSets.length, 2);
        for (const set of scanner.fieldSets) assert.ok(set.warningRange >= set.protectiveRange && set.protectiveRange > 0);
        assert.ok(scanner.showProtective && scanner.showWarning);
        assert.deepEqual(getMount(scanner).position, { x: 3, y: 2.3 });
        assert.equal(SCANNER_MOUNTS.length, 3);
        const cell = createSafetyCell();
        assert.equal(scannerZone(cell), 'clear');
        assert.equal(cell.object.present, false);
        assert.equal(getCellStatus(cell), 'Ready');
        assert.equal(cell.machine.mode, 'auto');
        assert.equal(isRobotEnabled(cell), false, 'nothing is enabled before a start');
        assert.deepEqual(cell.events, []);
        assert.ok(checkCoverage(scanner).covered, 'the default field leaves no undetected route');
    });

    it('2. protective-field geometry', () => {
        const scanner = createScanner();
        const protective = fieldPolygon(scanner, 'protective');
        const warning = fieldPolygon(scanner, 'warning');
        assert.deepEqual(protective[0], { x: 3, y: 2.3 }, 'the apex is the scanner');
        // Every arc point lies at the configured range, on the side the scanner faces.
        for (const p of protective.slice(1)) {
            assert.ok(Math.abs(Math.hypot(p.x - 3, p.y - 2.3) - 2) < 1e-9);
            assert.ok(p.y <= 2.3 + 1e-9);
        }
        for (const p of warning.slice(1)) assert.ok(Math.abs(Math.hypot(p.x - 3, p.y - 2.3) - 3.2) < 1e-9);
        // The protective field lies inside the warning field.
        for (const p of protective.slice(1)) assert.ok(circleIntersectsPolygon(p, 0, warning));
        // Primitives.
        const square = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }];
        assert.equal(pointInPolygon({ x: 1, y: 1 }, square), true);
        assert.equal(pointInPolygon({ x: 3, y: 1 }, square), false);
        assert.equal(circleIntersectsPolygon({ x: 2.4, y: 1 }, 0.5, square), true, 'a circle outside that reaches the edge');
        assert.equal(circleIntersectsPolygon({ x: 2.6, y: 1 }, 0.5, square), false);
        assert.equal(circleIntersectsPolygon({ x: 2.5, y: 2.5 }, 0.7, square), false, 'corner: 0.707 away');
        assert.equal(circleIntersectsPolygon({ x: 2.5, y: 2.5 }, 0.71, square), true);
        assert.ok(Math.abs(distanceToSegment({ x: 1, y: 3 }, { a: { x: 0, y: 0 }, b: { x: 2, y: 0 } }) - 3) < 1e-12);
        assert.ok(Math.abs(distanceToSegment({ x: 5, y: 4 }, { a: { x: 0, y: 0 }, b: { x: 2, y: 0 } }) - 5) < 1e-12);
        assert.equal(circleIntersectsSegment({ x: 1, y: 0.2 }, 0.25, { a: { x: 0, y: 0 }, b: { x: 2, y: 0 } }), true);
        assert.equal(segmentsIntersect({ a: { x: 0, y: 0 }, b: { x: 2, y: 2 } }, { a: { x: 0, y: 2 }, b: { x: 2, y: 0 } }), true);
        assert.equal(segmentsIntersect({ a: { x: 0, y: 0 }, b: { x: 1, y: 0 } }, { a: { x: 0, y: 1 }, b: { x: 1, y: 1 } }), false);
        assert.equal(sectorPolygon({ x: 0, y: 0 }, 0, Math.PI / 2, 1, 4).length, 6);
        // A different mount turns and moves the field.
        const entry = fieldPolygon({ ...scanner, mountId: 'entry' }, 'protective');
        assert.deepEqual(entry[0], { x: 3, y: 0.1 });
        for (const p of entry.slice(1)) assert.ok(p.y >= 0.1 - 1e-9);
    });

    it('3. object detection is geometric', () => {
        const scanner = createScanner();
        assert.equal(evaluateScanner(scanner, { ...at(3, 0.8), present: false }), 'clear', 'no object, no detection');
        assert.equal(evaluateScanner(scanner, at(OBJECT_START.x, OBJECT_START.y)), 'clear');
        assert.equal(evaluateScanner(scanner, at(IN_WARNING.x, IN_WARNING.y)), 'warning');
        assert.equal(evaluateScanner(scanner, at(IN_PROTECTIVE.x, IN_PROTECTIVE.y)), 'protective');
        // Exactly at the edge: the object's own radius counts.
        assert.equal(evaluateScanner(scanner, at(3, 2.3 - 2 - 0.24)), 'protective');
        assert.equal(evaluateScanner(scanner, at(3, 2.3 - 2 - 0.26)), 'warning');
        assert.equal(evaluateScanner(scanner, at(3, 2.3 - 3.2 - 0.26)), 'clear');
        // Behind the scanner (it sees half a turn): not detected, however close.
        assert.equal(evaluateScanner(scanner, at(3, 2.8)), 'clear');
        assert.equal(evaluateScanner(scanner, at(3, 2.5)), 'protective', 'but an object that overlaps the scan plane edge is seen');
        // The active field set decides.
        assert.equal(evaluateScanner({ ...scanner, activeFieldSetId: 'reduced' }, at(IN_PROTECTIVE.x, IN_PROTECTIVE.y)), 'warning');
        // Hiding a field does not switch detection off.
        const hidden = cellOnly({ type: 'set-field-visible', kind: 'protective', visible: false }, { type: 'set-field-visible', kind: 'warning', visible: false }, { type: 'place-object', position: IN_PROTECTIVE });
        assert.equal(hidden.scanner.showProtective, false);
        assert.equal(scannerZone(hidden), 'protective');
        assert.equal(hidden.protectiveLatched, true);
        // Coverage check: thresholds follow from the geometry of each mount.
        const withRange = (mountId: string, r: number) => ({ ...scanner, mountId, fieldSets: [{ id: 'full', name: 't', protectiveRange: r, warningRange: 4 }] });
        assert.equal(checkCoverage(withRange('pedestal', 1)).covered, false);
        assert.equal(checkCoverage(withRange('pedestal', 1.2)).covered, true);
        assert.equal(checkCoverage(withRange('corridor-wall', 2.5)).covered, false);
        assert.equal(checkCoverage(withRange('corridor-wall', 3)).covered, true);
        const gap = withRange('pedestal', 0.8);
        const route = checkCoverage(gap).path;
        assert.ok(route.length > 10);
        assert.ok(route[0].y < 0, 'the route starts outside the access opening');
        assert.ok(inRobotZone(route[route.length - 1]), 'and ends in the robot movement zone');
        for (const p of route) assert.equal(evaluateScanner(gap, { present: true, position: p, radius: OBJECT_RADIUS }) === 'protective', false, 'the route never touches the protective field');
        for (let i = 1; i < route.length; i++) assert.ok(Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y) < 0.11, 'the route is continuous');
    });

    it('4. light-curtain interruption', () => {
        assert.equal(beamHeights({ active: true, pitch: 0.05 }).length, 29);
        assert.equal(beamHeights({ active: true, pitch: 0.02 }).length, 71);
        assert.equal(beamHeights({ active: true, pitch: 0.1 }).length, 15);
        assert.equal(beamHeights(createCurtain())[0], CURTAIN.lowestBeam);
        assert.ok(beamHeights(createCurtain()).every((z) => z <= CURTAIN.protectedTop + 1e-9));
        const probe = { inserted: true, height: 0.9, diameter: 0.06 };
        assert.deepEqual(evaluateCurtain(createCurtain(), createProbe()), { status: 'clear', interruptedBeams: [], undetectedIntrusion: false });
        const hit = evaluateCurtain(createCurtain(), probe);
        assert.equal(hit.status, 'interrupted');
        assert.deepEqual(hit.interruptedBeams, [14], 'only the beam at 900 mm passes through a 60 mm object centred there');
        assert.equal(evaluateCurtain(createCurtain(), { ...probe, diameter: 0.12 }).interruptedBeams.length, 3);
        // Resolution: a small object between two beams is not seen.
        const missed = evaluateCurtain({ active: true, pitch: 0.1 }, { inserted: true, height: 0.95, diameter: 0.06 });
        assert.deepEqual(missed, { status: 'clear', interruptedBeams: [], undetectedIntrusion: true });
        assert.equal(evaluateCurtain({ active: true, pitch: 0.02 }, { inserted: true, height: 0.95, diameter: 0.06 }).status, 'interrupted');
        // Outside the protected height.
        assert.equal(evaluateCurtain(createCurtain(), { inserted: true, height: 1.8, diameter: 0.1 }).undetectedIntrusion, true);
        assert.equal(evaluateCurtain(createCurtain(), { inserted: true, height: 0.1, diameter: 0.1 }).undetectedIntrusion, true);
        // Switched off: outputs off.
        assert.equal(evaluateCurtain({ active: false, pitch: 0.05 }, createProbe()).status, 'off');
        // In the cell: the interruption stops the running cycle.
        let cell = cellTick(cellOnly({ type: 'start-cycle' }), 1);
        assert.equal(getCellStatus(cell), 'Running');
        cell = cellReducer(cell, { type: 'insert-probe' });
        assert.equal(curtainEvaluation(cell).status, 'interrupted');
        assert.equal(getCellStatus(cell), 'Protective stop');
        assert.equal(isRobotEnabled(cell), false);
        assert.match(cell.feedback!.text, /light-curtain beam is interrupted/);
        assert.equal(cell.feedback!.kind, 'stop');
        // Switching the curtain off also stops the cell: it cannot be bypassed by switching it off.
        const off = cellReducer(cellTick(cellOnly({ type: 'start-cycle' }), 1), { type: 'set-curtain-active', active: false });
        assert.equal(getCellStatus(off), 'Protective stop');
        assert.equal(cellReducer(off, { type: 'start-cycle' }).machine.programState === 'running', false);
        // An undetected object raises an explanation but no stop: the logic only knows what the device reports.
        const unseen = cellOnly({ type: 'set-curtain-pitch', pitch: 0.1 }, { type: 'set-probe', height: 0.95, diameter: 0.04 }, { type: 'insert-probe' });
        assert.equal(unseen.protectiveLatched, false);
        assert.equal(unseen.feedback!.kind, 'unsafe');
        assert.match(unseen.feedback!.text, /fits between two beams/);
        assert.ok(unseen.events.some((e) => /not detected/.test(e.description)));
    });

    it('5. light-curtain recovery: clear beams do not restart anything', () => {
        let cell = cellReducer(cellTick(cellOnly({ type: 'start-cycle' }), 1), { type: 'insert-probe' });
        const stoppedAt = joints(cell);
        cell = cellReducer(cell, { type: 'remove-probe' });
        assert.equal(curtainEvaluation(cell).status, 'clear');
        assert.equal(cell.protectiveLatched, true, 'the stop stays latched');
        assert.equal(getCellStatus(cell), 'Protective stop');
        cell = cellTick(cell, 5);
        assert.deepEqual(joints(cell), stoppedAt, 'no automatic restart when the curtain is clear');
        assert.equal(isRunning(cell), false);
        cell = cellReducer(cell, { type: 'request-reset' });
        assert.equal(cell.protectiveLatched, false);
        assert.equal(getCellStatus(cell), 'Stopped');
        cell = cellTick(cell, 5);
        assert.deepEqual(joints(cell), stoppedAt, 'no automatic restart after reset');
        assert.equal(isRunning(cell), false);
        assert.equal(cell.cycleRequested, false, 'the earlier cycle request was cancelled by the stop');
    });

    it('6. E-stop activation and the chain', () => {
        assert.equal(ESTOP_DEVICES.length, 2);
        let cell = cellTick(cellOnly({ type: 'start-cycle' }), 1);
        cell = cellReducer(cell, { type: 'press-estop', id: 'panel' });
        assert.equal(estopChainHealthy(cell), false);
        assert.equal(cell.machine.estopLatched, true);
        assert.equal(getCellStatus(cell), 'Emergency stop');
        assert.equal(isRobotEnabled(cell), false);
        assert.equal(isRunning(cell), false);
        assert.equal(cell.feedback!.title, 'Emergency stop');
        assert.equal(getPermissives(cell).conditions.find((c) => c.label === 'Emergency stop healthy')!.satisfied, false, 'the existing cell PLC sees the stop');
        // The devices are in series: with two pressed, releasing one leaves the chain open.
        cell = cellReducer(cell, { type: 'press-estop', id: 'loading' });
        cell = cellReducer(cell, { type: 'release-estop', id: 'panel' });
        assert.equal(estopChainHealthy(cell), false);
        assert.equal(cell.machine.estopPressed, true);
        assert.match(resetRefusals(cell).join(' '), /Loading station emergency stop is still pressed/);
        cell = cellReducer(cell, { type: 'release-estop', id: 'loading' });
        assert.equal(estopChainHealthy(cell), true);
        assert.equal(cell.machine.estopLatched, true, 'released, still latched');
        assert.equal(getCellStatus(cell), 'Emergency stop');
        // Unknown devices and repeated presses change nothing.
        assert.equal(cellReducer(cell, { type: 'press-estop', id: 'nope' }), cell);
        assert.equal(cellReducer(cell, { type: 'release-estop', id: 'panel' }), cell);
        // The lab holds no second safety state: the latch is the Machine Operation engine's.
        const source = readFileSync(join(FEATURE, 'engine', 'cell.ts'), 'utf8');
        assert.ok(source.includes("from '../../machine-operation/engine/machine'"));
        assert.ok(!/estopLatched\s*:\s*(true|false)/.test(source), 'the emergency-stop latch is never set here');
    });

    it('7. machine-motion inhibition', () => {
        const stops: [string, CellAction][] = [
            ['emergency stop', { type: 'press-estop', id: 'panel' }],
            ['protective field', { type: 'place-object', position: IN_PROTECTIVE }],
            ['light curtain', { type: 'insert-probe' }],
            ['curtain off', { type: 'set-curtain-active', active: false }],
        ];
        for (const [name, action] of stops) {
            let cell = cellReducer(cellTick(cellOnly({ type: 'start-cycle' }), 1.5), action);
            const stoppedAt = joints(cell);
            assert.equal(cell.machine.robot.motionTarget, null, `${name}: motion is cancelled`);
            // Nothing moves, whatever is commanded, while the demand is present.
            for (const command of [{ type: 'start-cycle' }, { type: 'return-home' }, { type: 'request-reset' }, { type: 'stop-cycle' }] as CellAction[]) cell = cellTick(cellReducer(cell, command), 0.5);
            assert.deepEqual(joints(cell), stoppedAt, `${name}: no motion`);
            assert.equal(isRunning(cell), false, name);
            assert.equal(isRobotEnabled(cell), false, name);
            assert.ok(cell.events.some((e) => e.category === 'refused'), `${name}: the refusals are recorded`);
        }
        // Warning field: not a stop, a speed reduction that is not latched.
        let cell = cellReducer(cellTick(cellOnly({ type: 'start-cycle' }), 1), { type: 'place-object', position: IN_WARNING });
        assert.equal(cell.machine.speedPercent, WARNING_SPEED_PERCENT);
        assert.equal(getCellStatus(cell), 'Running');
        assert.equal(cell.protectiveLatched, false);
        const before = joints(cell);
        assert.notDeepEqual(joints(cellTick(cell, 1)), before, 'the robot keeps moving, slowly');
        cell = cellReducer(cell, { type: 'remove-object' });
        assert.equal(cell.machine.speedPercent, 100);
        // A stop during the return to home interrupts that move too.
        let home = cellReducer(cellTick(cellOnly({ type: 'start-cycle' }), 1), { type: 'stop-cycle' });
        home = cellTick(cellReducer(home, { type: 'return-home' }), 0.5);
        assert.equal(home.recovering, true);
        home = cellReducer(home, { type: 'press-estop', id: 'panel' });
        assert.equal(home.recovering, false);
        const held = joints(home);
        assert.deepEqual(joints(cellTick(home, 2)), held);
    });

    it('8. reset conditions', () => {
        // Emergency stop: refused while any button is pressed.
        let cell = cellOnly({ type: 'press-estop', id: 'panel' });
        cell = cellReducer(cell, { type: 'request-reset' });
        assert.equal(cell.machine.estopLatched, true);
        assert.equal(cell.feedback!.title, 'Reset refused');
        assert.match(cell.feedback!.text, /Operator panel emergency stop is still pressed/);
        cell = cellReducer(cellReducer(cell, { type: 'release-estop', id: 'panel' }), { type: 'request-reset' });
        assert.equal(cell.machine.estopLatched, false);
        assert.equal(cell.feedback!.title, 'Reset accepted');
        // Protective stop: refused while the object is in the field, the beam is broken or the curtain is off.
        for (const [trip, clear] of [
            [{ type: 'place-object', position: IN_PROTECTIVE }, { type: 'remove-object' }],
            [{ type: 'insert-probe' }, { type: 'remove-probe' }],
            [{ type: 'set-curtain-active', active: false }, { type: 'set-curtain-active', active: true }],
        ] as [CellAction, CellAction][]) {
            let s = cellReducer(cellOnly(trip), { type: 'request-reset' });
            assert.equal(s.protectiveLatched, true, `${trip.type}: reset refused while the demand is present`);
            assert.equal(s.feedback!.kind, 'refused');
            assert.ok(protectiveDemands(s).length > 0);
            s = cellReducer(s, clear);
            assert.equal(s.protectiveLatched, true, 'clearing the device does not clear the latch');
            s = cellReducer(s, { type: 'request-reset' });
            assert.equal(s.protectiveLatched, false);
        }
        // Both kinds of stop at once: every cause must be gone.
        cell = cellOnly({ type: 'press-estop', id: 'panel' }, { type: 'place-object', position: IN_PROTECTIVE }, { type: 'release-estop', id: 'panel' });
        assert.equal(cellReducer(cell, { type: 'request-reset' }).machine.estopLatched, true);
        cell = cellReducer(cellReducer(cell, { type: 'remove-object' }), { type: 'request-reset' });
        assert.equal(cell.machine.estopLatched || cell.protectiveLatched, false);
        // Start needs: no latch, robot at home.
        const away = cellReducer(cellReducer(cellTick(cellOnly({ type: 'start-cycle' }), 2), { type: 'stop-cycle' }), { type: 'start-cycle' });
        assert.equal(isRunning(away), false);
        assert.match(startRefusals(away).join(' '), /not at its home position/);
        // Nothing to reset is not an error.
        assert.equal(cellReducer(createSafetyCell(), { type: 'request-reset' }).feedback!.title, 'Nothing to reset');
    });

    it('9. prevention of automatic restart', () => {
        const trips: [CellAction, CellAction[]][] = [
            [{ type: 'press-estop', id: 'loading' }, [{ type: 'release-estop', id: 'loading' }]],
            [{ type: 'place-object', position: IN_PROTECTIVE }, [{ type: 'place-object', position: IN_WARNING }, { type: 'remove-object' }]],
            [{ type: 'insert-probe' }, [{ type: 'remove-probe' }]],
        ];
        for (const [trip, clear] of trips) {
            let cell = cellReducer(cellTick(cellOnly({ type: 'start-cycle' }), 2), trip);
            const stoppedAt = joints(cell);
            cell = cellTick(clear.reduce(cellReducer, cell), 10);
            assert.deepEqual(joints(cell), stoppedAt, `${trip.type}: cause removed, nothing restarts`);
            cell = cellTick(cellReducer(cell, { type: 'request-reset' }), 10);
            assert.deepEqual(joints(cell), stoppedAt, `${trip.type}: reset, nothing restarts`);
            assert.equal(isRunning(cell), false);
            assert.equal(isRobotEnabled(cell), false);
            // The return to home moves the robot but never starts the cycle.
            cell = cellReducer(cell, { type: 'return-home' });
            for (let i = 0; i < 600 && cell.recovering; i++) cell = cellReducer(cell, { type: 'tick', seconds: 0.1 });
            cell = cellTick(cell, 5);
            assert.ok(robotAtHome(cell));
            assert.equal(isRunning(cell), false, 'arriving home does not start production');
            assert.equal(getCellStatus(cell), 'Ready');
            assert.equal(isRunning(cellReducer(cell, { type: 'start-cycle' })), true, 'only a new Start does');
        }
        // In normal production the next cycle follows without a new Start.
        const production = cellTick(cellOnly({ type: 'start-cycle' }), 40);
        assert.ok(production.machine.cyclesCompleted >= 2);
        assert.equal(isRunning(production), true);
    });

    it('10. unsafe-action detection: every unsafe rule fails its scenario and the action is not carried out', () => {
        const cases: [string, string, (lab: LabState) => LabState, CellAction][] = [
            ['scanner-protective-stop', 'reset-in-field', (l) => act(l, { type: 'start-cycle' }, { type: 'place-object', position: IN_WARNING }, { type: 'place-object', position: IN_PROTECTIVE }), { type: 'request-reset' }],
            ['scanner-protective-stop', 'defeat-field', (l) => act(l, { type: 'start-cycle' }, { type: 'place-object', position: IN_PROTECTIVE }), { type: 'set-field-set', fieldSetId: 'reduced' }],
            ['scanner-protective-stop', 'start-while-latched', (l) => act(l, { type: 'start-cycle' }, { type: 'place-object', position: IN_PROTECTIVE }, { type: 'remove-object' }), { type: 'start-cycle' }],
            ['scanner-protective-stop', 'move-while-latched', (l) => act(l, { type: 'start-cycle' }, { type: 'place-object', position: IN_PROTECTIVE }, { type: 'remove-object' }), { type: 'return-home' }],
            ['scanner-coverage', 'start-with-gap', (l) => l, { type: 'start-cycle' }],
            ['scanner-coverage', 'start-while-latched', (l) => act(l, { type: 'set-field-range', fieldSetId: 'reduced', kind: 'protective', range: 1.6 }, { type: 'press-estop', id: 'panel' }, { type: 'release-estop', id: 'panel' }), { type: 'start-cycle' }],
            ['curtain-interruption', 'reset-with-object', (l) => act(l, { type: 'start-cycle' }, { type: 'insert-probe' }), { type: 'request-reset' }],
            ['curtain-interruption', 'start-with-object', (l) => act(l, { type: 'set-probe', height: 1.8 }, { type: 'insert-probe' }), { type: 'start-cycle' }],
            ['curtain-interruption', 'defeat-curtain', (l) => act(l, { type: 'start-cycle' }, { type: 'set-probe', height: 0.95, diameter: 0.06 }, { type: 'insert-probe' }), { type: 'set-curtain-pitch', pitch: 0.1 }],
            ['curtain-interruption', 'start-while-latched', (l) => act(l, { type: 'start-cycle' }, { type: 'insert-probe' }, { type: 'remove-probe' }), { type: 'start-cycle' }],
            ['curtain-interruption', 'move-while-latched', (l) => act(l, { type: 'start-cycle' }, { type: 'insert-probe' }, { type: 'remove-probe' }), { type: 'return-home' }],
            ['curtain-resolution', 'start-with-object', (l) => act(l, { type: 'set-curtain-pitch', pitch: 0.1 }, { type: 'set-probe', height: 0.95, diameter: 0.04 }, { type: 'insert-probe' }), { type: 'start-cycle' }],
            ['curtain-resolution', 'reset-with-object', (l) => act(l, { type: 'insert-probe' }), { type: 'request-reset' }],
            ['estop-chain', 'reset-while-pressed', (l) => act(l, { type: 'start-cycle' }, { type: 'press-estop', id: 'panel' }), { type: 'request-reset' }],
            ['estop-chain', 'start-while-latched', (l) => act(l, { type: 'start-cycle' }, { type: 'press-estop', id: 'panel' }, { type: 'release-estop', id: 'panel' }), { type: 'start-cycle' }],
            ['estop-chain', 'move-while-latched', (l) => act(l, { type: 'start-cycle' }, { type: 'press-estop', id: 'panel' }, { type: 'release-estop', id: 'panel' }), { type: 'return-home' }],
        ];
        const covered = new Set<string>();
        for (const [scenarioId, ruleId, prepare, unsafeAction] of cases) {
            const before = prepare(scenarioLab(scenarioId));
            assert.equal(before.run!.status, 'in-progress', `${scenarioId}/${ruleId}: preparation is safe`);
            const after = act(before, unsafeAction);
            const name = `${scenarioId}/${ruleId}`;
            assert.equal(after.run!.status, 'failed', name);
            assert.equal(after.run!.failure!.ruleId, ruleId, name);
            assert.deepEqual(physical(after.cell), physical(before.cell), `${name}: the unsafe transition was rejected by the logic`);
            assert.equal(after.cell.feedback!.kind, 'unsafe', name);
            assert.match(after.cell.feedback!.text, /Restart the scenario/, name);
            assert.ok(after.cell.events.some((e) => e.category === 'scenario' && /Unsafe action rejected/.test(e.description) && e.current === 'Failed'), name);
            assert.equal(after.outcomes[scenarioId].failures, 1, name);
            assert.equal(after.outcomes[scenarioId].lastStatus, 'failed', name);
            covered.add(`${scenarioId}/${ruleId}`);
        }
        // Every unsafe rule of every scenario is exercised above.
        for (const s of SAFETY_SCENARIOS) for (const r of s.unsafeRules) assert.ok(covered.has(`${s.id}/${r.id}`), `no test case for ${s.id}/${r.id}`);
        // The danger the resolution scenario teaches is real: without a scenario, the cell logic accepts the start.
        const free = cellOnly({ type: 'set-curtain-pitch', pitch: 0.1 }, { type: 'set-probe', height: 0.95, diameter: 0.04 }, { type: 'insert-probe' }, { type: 'start-cycle' });
        assert.equal(isRunning(free), true, 'an undetected object cannot stop a machine');
    });

    it('11. scenario completion validation', () => {
        const flows: Record<string, (lab: LabState) => LabState> = {
            'scanner-protective-stop': (l) => act(waitHome(act(l, { type: 'start-cycle' }, { type: 'place-object', position: IN_WARNING }, { type: 'place-object', position: IN_PROTECTIVE }, { type: 'remove-object' }, { type: 'request-reset' }, { type: 'return-home' })), { type: 'start-cycle' }),
            'scanner-coverage': (l) => act(l, { type: 'set-field-range', fieldSetId: 'reduced', kind: 'protective', range: 1.6 }, { type: 'start-cycle' }),
            'curtain-interruption': (l) => act(waitHome(act(l, { type: 'start-cycle' }, { type: 'insert-probe' }, { type: 'remove-probe' }, { type: 'request-reset' }, { type: 'return-home' })), { type: 'start-cycle' }),
            'curtain-resolution': (l) => act(l, { type: 'set-curtain-pitch', pitch: 0.1 }, { type: 'set-probe', height: 0.95, diameter: 0.04 }, { type: 'insert-probe' }, { type: 'remove-probe' }, { type: 'set-curtain-pitch', pitch: 0.02 }, { type: 'insert-probe' }, { type: 'remove-probe' }, { type: 'request-reset' }),
            'estop-chain': (l) => act(waitHome(act(l, { type: 'start-cycle' }, { type: 'press-estop', id: 'loading' }, { type: 'release-estop', id: 'loading' }, { type: 'request-reset' }, { type: 'return-home' })), { type: 'start-cycle' }),
        };
        assert.deepEqual(Object.keys(flows).sort(), SAFETY_SCENARIOS.map((s) => s.id).sort());
        for (const scenario of SAFETY_SCENARIOS) {
            assert.deepEqual(validateScenario(scenario), [], scenario.id);
            const start = scenarioLab(scenario.id);
            assert.equal(start.run!.status, 'in-progress');
            assert.equal(start.cell.scenarioId, scenario.id);
            assert.ok(getScenarioView(start)!.instruction);
            const done = flows[scenario.id](start);
            assert.equal(done.run!.status, 'completed', `${scenario.id}: stopped at step ${done.run!.stepIndex}, ${JSON.stringify(done.cell.feedback)}`);
            assert.deepEqual(done.run!.completedStepIds, scenario.steps.map((s) => s.id));
            assert.deepEqual(missingCriteria(scenario, done.cell), []);
            assert.equal(done.outcomes[scenario.id].completions, 1);
            assert.match(done.cell.feedback!.text, /Demonstrated in simulation\. Not a licence or authorisation\./);
            assert.ok(done.cell.events.some((e) => e.category === 'scenario' && /Scenario completed/.test(e.description)));
        }
        // A failed scenario can never be completed: the right steps afterwards change nothing.
        let failed = act(scenarioLab('estop-chain'), { type: 'start-cycle' }, { type: 'press-estop', id: 'panel' }, { type: 'request-reset' });
        assert.equal(failed.run!.status, 'failed');
        const frozen = physical(failed.cell);
        failed = act(failed, { type: 'release-estop', id: 'panel' }, { type: 'request-reset' }, { type: 'return-home' }, { type: 'start-cycle' });
        failed = tick(failed, 3);
        assert.equal(failed.run!.status, 'failed');
        assert.equal(failed.cell.estops.panel, true, 'learner actions are locked until the scenario is restarted');
        assert.deepEqual(physical(failed.cell).estops, frozen.estops);
        assert.equal(failed.outcomes['estop-chain'].completions, 0);
        // Restart gives a fresh cell and a fresh run.
        const again = labReducer(failed, { type: 'restart-scenario' });
        assert.equal(again.run!.status, 'in-progress');
        assert.equal(again.cell.estops.panel, false);
        assert.equal(again.outcomes['estop-chain'].attempts, 2);
        // Steps done but a required condition missing: not complete.
        type S = { count: number; safe: boolean };
        const toy: ScenarioDefinition<S, string> = { id: 'toy', title: 'Toy', topicId: 't', description: 'd', objectives: ['o'], initialState: 'i', setup: [], steps: [{ id: 'a', instruction: 'do a', explanation: 'e', expects: (_b, action) => action === 'a' }], unsafeRules: [{ id: 'x', description: 'x', explanation: 'x', violates: (_b, action) => action === 'x' }], completion: [{ id: 'safe', label: 'Safe condition holds', holds: (s) => s.safe }], successFeedback: 'ok', reviewContentId: 'toy' };
        let run = evaluateAction(toy, startRun(toy), { count: 0, safe: false }, 'a', { count: 1, safe: false }).run;
        assert.equal(run.stepIndex, 1);
        assert.equal(run.status, 'in-progress', 'all steps done, condition failed: not complete');
        assert.deepEqual(missingCriteria(toy, { count: 1, safe: false }).map((c) => c.label), ['Safe condition holds']);
        run = evaluateState(toy, run, { count: 1, safe: true });
        assert.equal(run.status, 'completed');
        // Unsafe beats expected, and a failed run stays failed.
        const both: ScenarioDefinition<S, string> = { ...toy, unsafeRules: [{ id: 'a-unsafe', description: 'a', explanation: 'a', violates: (b) => !b.safe }] };
        const verdict = evaluateAction(both, startRun(both), { count: 0, safe: false }, 'a', { count: 1, safe: true });
        assert.equal(verdict.accepted, false);
        assert.equal(verdict.run.status, 'failed');
        assert.equal(evaluateState(both, verdict.run, { count: 1, safe: true }).status, 'failed');
        assert.equal(evaluateAction(both, verdict.run, { count: 0, safe: true }, 'a', { count: 1, safe: true }).locked, true);
        assert.throws(() => evaluateAction(toy, startRun(both) && { ...startRun(both), scenarioId: 'other' }, { count: 0, safe: true }, 'a', { count: 1, safe: true }));
        assert.ok(validateScenario({ ...toy, steps: [], unsafeRules: [] }).length >= 2);
    });

    it('12. event generation', () => {
        let lab = act(scenarioLab('scanner-protective-stop'), { type: 'start-cycle' }, { type: 'place-object', position: IN_WARNING }, { type: 'place-object', position: IN_PROTECTIVE });
        const find = (pattern: RegExp) => lab.cell.events.find((e) => pattern.test(e.description));
        const warning = find(/detected in the warning field/)!;
        assert.deepEqual([warning.category, warning.device, warning.previous, warning.current], ['device', 'Safety scanner', 'Fields clear', 'Warning field entered']);
        const protective = find(/detected in the protective field/)!;
        assert.deepEqual([protective.previous, protective.current], ['Warning field entered', 'Protective field entered']);
        const latch = find(/Protective stop latched/)!;
        assert.deepEqual([latch.category, latch.device, latch.previous, latch.current], ['safety-state', 'Safety logic', 'No protective stop', 'Protective stop latched']);
        assert.deepEqual([find(/removes the robot enable/)!.previous, find(/removes the robot enable/)!.current], ['Robot enable ON', 'Robot enable OFF']);
        assert.deepEqual([find(/Cell status: Protective stop/)!.previous, find(/Cell status: Protective stop/)!.current], ['Running', 'Protective stop']);
        assert.ok(find(/Program speed set to 25 %/));
        assert.ok(find(/Place the test object on the floor at X 3\.00 m, Y 0\.80 m/), 'learner actions are recorded');
        assert.ok(find(/Step done: Press Start/));
        for (const e of lab.cell.events) {
            assert.match(e.id, /^E-\d{4}$/);
            assert.ok(e.description && e.device && e.category);
            assert.equal(typeof e.atMs, 'number');
            assert.equal(e.scenarioId, 'scanner-protective-stop', 'every event carries its scenario');
        }
        // Required feedback situations.
        assert.equal(lab.cell.feedback!.kind, 'stop');
        lab = act(lab, { type: 'remove-object' }, { type: 'request-reset' });
        const refused = cellReducer(cellOnly({ type: 'insert-probe' }), { type: 'request-reset' });
        const refusal = refused.events[refused.events.length - 1];
        assert.equal(refusal.category, 'refused');
        assert.match(refusal.description, /Request reset refused: A light-curtain beam is interrupted\./);
        assert.equal(refused.feedback!.kind, 'refused', 'a missing recovery condition is explained');
        const estop = cellOnly({ type: 'press-estop', id: 'panel' });
        assert.ok(estop.events.some((e) => e.device === 'Emergency-stop chain' && e.previous === 'Chain closed' && e.current === 'Chain open'));
        assert.ok(estop.events.some((e) => /Emergency stop latched/.test(e.description)));
        assert.equal(cellOnly().events.length, 0);
        // Outside a scenario the context is null.
        assert.ok(estop.events.every((e) => e.scenarioId === null));
    });

    it('13. event history', () => {
        let cell = cellTick(cellOnly({ type: 'start-cycle' }), 1.5);
        cell = cellReducer(cell, { type: 'press-estop', id: 'panel' });
        const ids = cell.events.map((e) => e.id);
        assert.equal(new Set(ids).size, ids.length);
        assert.deepEqual(ids, ids.map((_, i) => `E-${String(i + 1).padStart(4, '0')}`), 'ids are sequential');
        for (let i = 1; i < cell.events.length; i++) assert.ok(cell.events[i].atMs >= cell.events[i - 1].atMs, 'events are in time order');
        assert.equal(cell.events[0].atMs, 0);
        assert.ok(cell.events[cell.events.length - 1].atMs >= 1500);
        // Ticks with nothing happening add nothing; slider moves of the test object are not logged as actions.
        const count = cell.events.length;
        assert.equal(cellTick(cell, 5).events.length, count);
        assert.equal(cellReducer(cell, { type: 'set-probe', height: 0.5 }).events.length, count);
        assert.equal(cellReducer(cell, { type: 'set-field-visible', kind: 'warning', visible: false }).events.length, count);
        // Bounded, and ids keep counting.
        let many = createSafetyCell();
        for (let i = 0; i < 400; i++) many = cellReducer(many, { type: i % 2 ? 'release-estop' : 'press-estop', id: 'panel' });
        assert.equal(many.events.length, 300);
        assert.ok(many.eventCounter > 300);
        assert.equal(many.events[many.events.length - 1].id, `E-${String(many.eventCounter).padStart(4, '0')}`);
        // Starting a scenario starts a fresh history; resetting the simulation clears it.
        const lab = scenarioLab('estop-chain');
        assert.equal(lab.cell.events.length, 1);
        assert.match(lab.cell.events[0].description, /Scenario started/);
        assert.deepEqual(labReducer(act(lab, { type: 'start-cycle' }), { type: 'reset-simulation' }).cell.events, []);
    });

    it('14. content approval restrictions: who may move content between which states', () => {
        assert.deepEqual(Object.values(REVIEW_STATUS_LABEL), ['Draft', 'Pending Expert Review', 'Approved', 'Rejected', 'Revision Required']);
        const draft = draftRecord('c', 'C', 'procedure', '');
        const ok = (record: ReviewRecord, action: Parameters<typeof reviewReducer>[1]) => {
            const r = reviewReducer(record, action);
            assert.equal(r.error, null);
            return r.record;
        };
        const refused = (record: ReviewRecord, action: Parameters<typeof reviewReducer>[1], pattern: RegExp) => {
            const r = reviewReducer(record, action);
            assert.match(r.error ?? '', pattern);
            assert.equal(r.record, record, 'a refused action leaves the record unchanged');
        };
        refused(draft, { type: 'submit', actor: AUTHOR, at: T, hasContent: false }, /no content to review/);
        refused(draft, { type: 'submit', actor: REVIEWER, at: T, hasContent: true }, /Only the author submits/);
        refused(draft, { type: 'approve', actor: REVIEWER, at: T }, /Only content that is Pending Expert Review/);
        refused(draft, { type: 'submit', actor: { name: ' ', role: 'author' }, at: T, hasContent: true }, /named person/);
        const pending = ok(draft, { type: 'submit', actor: AUTHOR, at: T, hasContent: true });
        assert.equal(pending.status, 'pending-expert-review');
        refused(pending, { type: 'approve', actor: AUTHOR, at: T }, /Only the authorised safety reviewer/);
        refused(pending, { type: 'approve', actor: { name: 'R', role: 'safety-reviewer' }, at: T }, /qualification/);
        refused(pending, { type: 'reject', actor: REVIEWER, at: T, comment: ' ' }, /needs a comment/);
        refused(pending, { type: 'request-revision', actor: REVIEWER, at: T, comment: '' }, /needs a comment/);
        refused(pending, { type: 'revise', actor: AUTHOR, at: T }, /with the reviewer/);
        refused(pending, { type: 'submit', actor: AUTHOR, at: T, hasContent: true }, /Only a draft/);
        const approved = ok(pending, { type: 'approve', actor: REVIEWER, at: T, comment: 'ok' });
        assert.equal(approved.status, 'approved');
        assert.deepEqual(approved.approvedBy, { name: 'Fixture Reviewer', qualification: 'Fixture qualification' });
        assert.equal(approved.approvedAt, T);
        refused(approved, { type: 'approve', actor: REVIEWER, at: T }, /Only content that is Pending/);
        const rejected = ok(pending, { type: 'reject', actor: REVIEWER, at: T, comment: 'wrong' });
        assert.equal(rejected.status, 'rejected');
        const revision = ok(pending, { type: 'request-revision', actor: REVIEWER, at: T, comment: 'fix' });
        assert.equal(revision.status, 'revision-required');
        // Any change to the content returns it to draft and removes the approval.
        for (const from of [approved, rejected, revision]) {
            const back = ok(from, { type: 'revise', actor: AUTHOR, at: T });
            assert.equal(back.status, 'draft');
            assert.equal(back.approvedBy, null);
            assert.equal(isVisibleToLearners(back), false);
        }
        refused(approved, { type: 'revise', actor: REVIEWER, at: T }, /Only the author revises/);
        assert.deepEqual(approved.history.map((h) => `${h.from}>${h.to}`), ['draft>pending-expert-review', 'pending-expert-review>approved']);
        // Visibility: a procedure only when approved by a named, qualified reviewer.
        for (const r of [draft, pending, rejected, revision]) assert.equal(isVisibleToLearners(r), false, r.status);
        assert.equal(isVisibleToLearners(approved), true);
        assert.equal(isVisibleToLearners({ ...draft, status: 'approved' }), false, 'a status without a reviewer is not an approval');
        assert.equal(isVisibleToLearners({ ...approved, approvedBy: { name: 'X', qualification: ' ' } }), false);
        assert.equal(isVisibleToLearners({ ...approved, approvedAt: null }), false);
        // Simulation exercises are general education and do not pass through the expert gate.
        assert.equal(isVisibleToLearners(draftRecord('e', 'E', 'simulation-exercise', '')), true);
        // Nothing in the app can perform a review action.
        for (const f of readdirSync(join(FEATURE, 'ui'))) assert.ok(!readFileSync(join(FEATURE, 'ui', f), 'utf8').includes('reviewReducer'), `${f} must not decide reviews`);
    });

    it('15. unapproved procedures are not exposed to learners', () => {
        assert.deepEqual(GATED_PROCEDURES.map((p) => p.sectionId), ['cell-entry', 'lockout']);
        for (const item of GATED_PROCEDURES) {
            assert.equal(item.review.kind, 'procedure');
            assert.equal(item.review.status, 'draft');
            assert.equal(item.review.approvedBy, null);
            assert.equal(item.body, null, `${item.id}: no procedure has been written`);
            assert.match(item.review.note, /No training material has been supplied/);
            const view = getLearnerView(item);
            assert.equal(view.visible, false);
            assert.equal(view.body, null);
            assert.equal(view.statusLabel, 'Draft');
            assert.match(view.notice!, /not available.*Review status: Draft.*qualified industrial safety expert/);
            assert.equal(buildProcedureScenario(item), null);
            assert.equal(startProcedure(item), null);
            assert.match(reviewReducer(item.review, { type: 'submit', actor: AUTHOR, at: T, hasContent: item.body !== null }).error!, /no content to review/);
        }
        // Even when material exists, it is withheld in every state except approved.
        const approved = approvedFixture();
        const states: ReviewRecord[] = [
            draftRecord('fixture', 'F', 'procedure', ''),
            reviewReducer(draftRecord('fixture', 'F', 'procedure', ''), { type: 'submit', actor: AUTHOR, at: T, hasContent: true }).record,
            reviewReducer(reviewReducer(draftRecord('fixture', 'F', 'procedure', ''), { type: 'submit', actor: AUTHOR, at: T, hasContent: true }).record, { type: 'reject', actor: REVIEWER, at: T, comment: 'no' }).record,
            reviewReducer(reviewReducer(draftRecord('fixture', 'F', 'procedure', ''), { type: 'submit', actor: AUTHOR, at: T, hasContent: true }).record, { type: 'request-revision', actor: REVIEWER, at: T, comment: 'fix' }).record,
            reviewReducer(approved.review, { type: 'revise', actor: AUTHOR, at: T }).record,
        ];
        assert.deepEqual(states.map((r) => r.status), ['draft', 'pending-expert-review', 'rejected', 'revision-required', 'draft']);
        for (const review of states) {
            const item: GatedContent = { ...approved, review };
            const view = getLearnerView(item);
            assert.equal(view.visible, false, review.status);
            assert.equal(view.body, null, `${review.status}: the body never reaches the learner`);
            assert.ok(!JSON.stringify(view).includes('Fixture step'), review.status);
            assert.equal(buildProcedureScenario(item), null);
            assert.equal(startProcedure(item), null);
        }
        // The lab reducer refuses to start anything that is not a visible scenario.
        const lab = createLab();
        for (const id of ['procedure-cell-entry', 'procedure-lockout', 'cell-entry', 'nope']) assert.equal(labReducer(lab, { type: 'start-scenario', scenarioId: id }), lab);
        // No scenario is offered for the gated topics, and no source file of the lab contains procedure steps for them.
        assert.deepEqual(SAFETY_SCENARIOS.filter((s) => s.topicId === 'cell-entry' || s.topicId === 'lockout'), []);
        assert.deepEqual(TOPICS.filter((t) => t.gated).map((t) => t.id), ['cell-entry', 'lockout']);
        const ui = readFileSync(join(FEATURE, 'ui', 'SafetyProceduresLab.tsx'), 'utf8');
        assert.ok(ui.includes('getLearnerView(item)') && !/item\.body/.test(ui), 'the UI reads procedure content only through the gate');
        // The general lockout notes are vocabulary, not steps.
        for (const n of SAFETY_NOTES.filter((x) => x.topicIds.includes('lockout') || x.topicIds.includes('cell-entry'))) assert.ok(!/^\s*(step\s*\d|\d\.)/im.test(n.text), `${n.id} must not list steps`);
    });

    it('16. approved content is visible and runs through the scenario engine', () => {
        const item = approvedFixture();
        assert.deepEqual(validateProcedureContent(FIXTURE_BODY), []);
        assert.ok(validateProcedureContent({ ...FIXTURE_BODY, steps: [{ ...FIXTURE_BODY.steps[0], requiredConditionIds: ['made-up'] }], sourceNote: '' }).length >= 2);
        const view = getLearnerView(item);
        assert.equal(view.visible, true);
        assert.equal(view.statusLabel, 'Approved');
        assert.equal(view.notice, null);
        assert.equal(view.body, FIXTURE_BODY);
        assert.equal(getLearnerView({ ...item, body: null }).visible, false, 'approved without material shows nothing');
        const scenario = buildProcedureScenario(item)!;
        assert.deepEqual(validateScenario(scenario), []);
        assert.ok(Object.keys(CELL_CONDITIONS).length >= 4);
        // In order, with the conditions present: completes.
        const stopped = cellOnly({ type: 'press-estop', id: 'panel' });
        let session = startProcedure(item)!;
        for (const id of ['fx-a', 'fx-b', 'fx-c']) {
            const r = confirmProcedureStep(item, session, id, stopped);
            assert.equal(r.verdict!.accepted, true, id);
            session = r.session;
        }
        assert.equal(session.run.status, 'completed');
        assert.deepEqual(session.confirmedStepIds, ['fx-a', 'fx-b', 'fx-c']);
        // Out of order: fails, and the step is not confirmed.
        let r = confirmProcedureStep(item, startProcedure(item)!, 'fx-b', stopped);
        assert.equal(r.session.run.status, 'failed');
        assert.equal(r.session.run.failure!.ruleId, 'out-of-order');
        assert.deepEqual(r.session.confirmedStepIds, []);
        // After a failure nothing more can be confirmed.
        r = confirmProcedureStep(item, r.session, 'fx-a', stopped);
        assert.equal(r.verdict!.locked, true);
        assert.deepEqual(r.session.confirmedStepIds, []);
        // Required condition missing (the cell is running): fails.
        const runningCell = cellTick(cellOnly({ type: 'start-cycle' }), 1);
        r = confirmProcedureStep(item, startProcedure(item)!, 'fx-a', runningCell);
        assert.equal(r.session.run.failure!.ruleId, 'condition-missing');
        // Second step needs a latched emergency stop; without it the walkthrough fails there.
        r = confirmProcedureStep(item, startProcedure(item)!, 'fx-a', createSafetyCell());
        assert.equal(r.session.run.status, 'in-progress');
        r = confirmProcedureStep(item, r.session, 'fx-b', createSafetyCell());
        assert.equal(r.session.run.status, 'failed');
    });

    it('17. scenario state persistence', () => {
        const memory = new Map<string, string>();
        const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
        const store = new BrowserOutcomeStore(storage);
        assert.deepEqual(store.load(), {});
        let lab = act(scenarioLab('scanner-coverage'), { type: 'start-cycle' });
        lab = labReducer(lab, { type: 'restart-scenario' });
        lab = act(lab, { type: 'set-field-range', fieldSetId: 'reduced', kind: 'protective', range: 1.6 }, { type: 'start-cycle' });
        assert.deepEqual(lab.outcomes['scanner-coverage'], { attempts: 2, completions: 1, failures: 1, lastStatus: 'completed' });
        store.save(lab.outcomes);
        // A new session (a reload) gets the same results.
        const reloaded = labReducer(createLab(), { type: 'load-outcomes', outcomes: new BrowserOutcomeStore(storage).load() });
        assert.deepEqual(reloaded.outcomes, lab.outcomes);
        assert.equal(reloaded.run, null, 'a reload starts in free exploration');
        // Resetting the simulation or leaving a scenario keeps the results.
        assert.deepEqual(labReducer(lab, { type: 'reset-simulation' }).outcomes, lab.outcomes);
        assert.deepEqual(labReducer(lab, { type: 'leave-scenario' }).outcomes, lab.outcomes);
        assert.equal(labReducer(lab, { type: 'leave-scenario' }).scenarioId, null);
        // Malformed or tampered storage is ignored.
        assert.deepEqual(parseStoredOutcomes('not json'), {});
        assert.deepEqual(parseStoredOutcomes('[1,2]'), {});
        assert.deepEqual(parseStoredOutcomes(JSON.stringify({ 'unknown-scenario': { attempts: 1, completions: 1, failures: 0, lastStatus: 'completed' } })), {});
        assert.deepEqual(parseStoredOutcomes(JSON.stringify({ 'estop-chain': { attempts: 1, completions: 5, failures: 0, lastStatus: 'completed' } })), {}, 'more completions than attempts');
        assert.deepEqual(parseStoredOutcomes(JSON.stringify({ 'estop-chain': { attempts: -1, completions: 0, failures: 0, lastStatus: 'failed' } })), {});
        assert.deepEqual(parseStoredOutcomes(JSON.stringify({ 'estop-chain': { attempts: 2, completions: 1, failures: 1, lastStatus: 'approved' } })), {});
        store.clear();
        assert.deepEqual(store.load(), {});
        assert.deepEqual(new BrowserOutcomeStore(null).load(), {});
    });

    it('18. invalid safety-state transitions are rejected by the logic', () => {
        // Invalid input never changes the state.
        const base = createSafetyCell();
        const invalid: CellAction[] = [
            { type: 'set-scanner-mount', mountId: 'ceiling' },
            { type: 'set-field-set', fieldSetId: 'none' },
            { type: 'set-field-range', fieldSetId: 'none', kind: 'protective', range: 1 },
            { type: 'set-field-range', fieldSetId: 'full', kind: 'protective', range: Number.NaN },
            { type: 'place-object', position: { x: Number.NaN, y: 0 } },
            { type: 'set-curtain-pitch', pitch: 0.5 },
            { type: 'press-estop', id: 'unknown' },
            { type: 'tick', seconds: -1 },
            { type: 'remove-object' },
            { type: 'remove-probe' },
        ];
        for (const action of invalid) assert.equal(cellReducer(base, action), base, action.type);
        // Ranges are limited, and the warning field can never be smaller than the protective field.
        let cell = cellReducer(base, { type: 'set-field-range', fieldSetId: 'full', kind: 'protective', range: 99 });
        assert.equal(cell.scanner.fieldSets[0].protectiveRange, 3);
        cell = cellReducer(cell, { type: 'set-field-range', fieldSetId: 'full', kind: 'warning', range: 0.5 });
        assert.equal(cell.scanner.fieldSets[0].warningRange, 3);
        // The object stays on the drawn floor.
        cell = cellReducer(base, { type: 'place-object', position: { x: 100, y: -100 } });
        assert.ok(cell.object.position.x <= CELL.view.maxX && cell.object.position.y >= CELL.view.minY);
        // Device configuration is locked while the cycle runs; switching field sets is allowed.
        const run = cellTick(cellOnly({ type: 'start-cycle' }), 1);
        for (const action of [{ type: 'set-scanner-mount', mountId: 'entry' }, { type: 'set-field-range', fieldSetId: 'full', kind: 'protective', range: 0.5 }, { type: 'set-curtain-pitch', pitch: 0.1 }] as CellAction[]) {
            const s = cellReducer(run, action);
            assert.deepEqual([s.scanner, s.curtain], [run.scanner, run.curtain], action.type);
            assert.match(s.feedback!.text, /Stop the cycle before changing the configuration/);
        }
        assert.equal(cellReducer(run, { type: 'set-field-set', fieldSetId: 'reduced' }).scanner.activeFieldSetId, 'reduced');
        // Exhaustive: with a stop demand present, no pair of ordinary actions gets the robot moving.
        const ordinary: CellAction[] = [
            { type: 'start-cycle' },
            { type: 'stop-cycle' },
            { type: 'request-reset' },
            { type: 'return-home' },
            { type: 'set-field-visible', kind: 'protective', visible: false },
            { type: 'set-probe', height: 0.4 },
            { type: 'tick', seconds: 0.2 },
        ];
        const demands: [string, SafetyCellState, CellAction[]][] = [
            ['emergency stop pressed', cellReducer(run, { type: 'press-estop', id: 'panel' }), [{ type: 'release-estop', id: 'loading' }, { type: 'press-estop', id: 'loading' }, { type: 'set-field-set', fieldSetId: 'reduced' }, { type: 'remove-object' }, { type: 'set-curtain-active', active: true }]],
            ['object in the protective field', cellReducer(run, { type: 'place-object', position: { x: 3, y: 1.6 } }), [{ type: 'set-field-set', fieldSetId: 'reduced' }, { type: 'set-field-set', fieldSetId: 'full' }, { type: 'release-estop', id: 'panel' }, { type: 'set-curtain-active', active: true }]],
            ['light curtain interrupted', cellReducer(run, { type: 'insert-probe' }), [{ type: 'set-field-set', fieldSetId: 'reduced' }, { type: 'remove-object' }, { type: 'release-estop', id: 'panel' }, { type: 'set-curtain-active', active: true }]],
        ];
        for (const [name, origin, extra] of demands) {
            const actions = [...ordinary, ...extra];
            for (const a of actions)
                for (const b of actions)
                    for (const c of actions) {
                        const s = cellTick([a, b, c].reduce(cellReducer, origin), 0.3);
                        const path = `${name}: ${a.type} > ${b.type} > ${c.type}`;
                        assert.deepEqual(joints(s), joints(origin), `moved, ${path}`);
                        assert.equal(isRunning(s), false, path);
                        assert.equal(isRobotEnabled(s), false, path);
                        assert.ok(s.machine.estopLatched || s.protectiveLatched, `latch lost, ${path}`);
                    }
        }
        // Without a reset, removing the cause never leads to motion either.
        const cleared = cellReducer(cellReducer(run, { type: 'insert-probe' }), { type: 'remove-probe' });
        for (const a of ordinary.filter((x) => x.type !== 'request-reset'))
            for (const b of ordinary.filter((x) => x.type !== 'request-reset')) {
                const s = cellTick([a, b].reduce(cellReducer, cleared), 0.5);
                assert.deepEqual(joints(s), joints(cleared), `moved before reset: ${a.type} > ${b.type}`);
            }
    });

    it('19. content: evidence, sources, honest labels, wiring', () => {
        assert.match(SAFETY_LAB_NOTICE, /Training simulation only/);
        assert.match(SAFETY_LAB_NOTICE, /not certified safety functions/);
        assert.match(SAFETY_LAB_NOTICE, /do not qualify or authorise anyone/);
        assert.ok(SIMULATION_DIFFERENCES.length >= 6);
        assert.deepEqual(SAFETY_NOTES.map((n) => n.title), ['Safety scanners', 'Protective fields', 'Warning fields', 'Light curtains', 'Emergency stop systems', 'Safety interlocks', 'Safety-related machine responses', 'Robot-cell access hazards', 'Hazardous-energy awareness', 'Lockout and tagout concepts']);
        const pages = researchPages();
        const terms = new Set(GLOSSARY_TERMS.map((t) => t.id));
        for (const n of SAFETY_NOTES) {
            assert.ok(['Verified', 'Inferred', 'Generic'].includes(n.evidence));
            assert.equal(n.sources.length > 0, n.evidence !== 'Generic', `${n.id}: Verified and Inferred notes cite the research; Generic notes do not`);
            for (const src of n.sources) assert.ok(pages.get(src.page!)?.includes(src.match), `${n.id}: "${src.match}" is not on page ${src.page}`);
            for (const id of n.glossaryTermIds) assert.ok(terms.has(id), `${n.id}: unknown glossary term ${id}`);
            assert.ok(n.topicIds.length > 0);
        }
        for (const t of TOPICS) assert.ok(SAFETY_NOTES.some((n) => n.topicIds.includes(t.id)), `${t.id} has learning content`);
        assert.equal(SCENARIO_REVIEWS.length, SAFETY_SCENARIOS.length);
        for (const s of SAFETY_SCENARIOS) assert.equal(SCENARIO_REVIEWS.find((r) => r.contentId === s.reviewContentId)!.kind, 'simulation-exercise');
        assert.ok(getSafetyScenario('estop-chain'));
        // Links: built modules get a link, modules that are not built do not.
        const links = getModuleLinks();
        assert.deepEqual(links.map((l) => l.id), ['glossary', 'reference-library', 'learning-paths', 'exam-prep', 'machine-operation-lab', 'control-logic-lab', 'industry-scenarios']);
        for (const l of links) assert.equal(l.href !== null, DASHBOARD_MODULES.find((m) => m.id === l.id)!.implementation === 'built', l.id);
        assert.equal(links.find((l) => l.id === 'industry-scenarios')!.href, null);
        for (const l of links.slice(0, 4)) assert.match(l.detail, /^[1-9]\d* /, `${l.id}: the count is real and not zero`);
        // No emoji, no manufacturer names, engines free of React and of the platform.
        const files = ['content.ts', 'index.ts', ...['engine', 'data', 'ui'].flatMap((d) => readdirSync(join(FEATURE, d)).map((f) => join(d, f)))];
        const brands = /\b(SICK|nanoScan|Keyence|Pilz|Leuze|Banner|Omron|FANUC|KUKA|ABB|Yaskawa|Siemens|Rockwell|Allen-Bradley|Universal Robots)\b/;
        for (const f of files) {
            const text = readFileSync(join(FEATURE, f), 'utf8');
            assert.ok(!/\p{Extended_Pictographic}/u.test(text), `${f} contains an emoji`);
            assert.ok(!brands.test(text), `${f} names a manufacturer`);
            if (!f.startsWith('ui')) assert.ok(!text.includes('@/') && !/from 'react'/.test(text), `${f}: engine and data files are plain TypeScript`);
        }
        // Wiring.
        const page = readFileSync(join(ROOT, 'src', 'app', 'robotics', '(app)', 'labs', 'safety', 'page.tsx'), 'utf8');
        assert.ok(page.includes('<ModuleShell moduleId="safety-procedures-lab">') && !page.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'safety-procedures-lab')!.implementation, 'built');
        assert.deepEqual(getModuleModes('safety-procedures-lab').map((m) => m.availability), ['available', 'available', 'available', 'planned', 'planned', 'planned', 'planned']);
        // The AI Tutor cannot reach the simulation or the review state.
        for (const f of ['tutor.ts', 'AITutorPanel.tsx']) {
            const text = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'ui', f), 'utf8');
            assert.ok(!text.includes('safety-procedures/') && !text.includes('reviewReducer') && !text.includes('labReducer'), `${f} cannot control the lab`);
        }
    });
});
