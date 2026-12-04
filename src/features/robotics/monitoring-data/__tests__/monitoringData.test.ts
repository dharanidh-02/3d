import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    CELL_ID,
    DEFAULT_FILTERS,
    EXERCISE_OEE_INPUT,
    IDEAL_CYCLE_MS,
    buildExports,
    calculateOee,
    createProduction,
    evaluateExercise,
    getAnswerKey,
    getMonitoringView,
    getPracticeRun,
    percent,
    productionReducer,
    timelineIn,
} from '../index';
import { DASHBOARD_MODULES } from '../../dashboard/registry';

describe('Task 14: Monitoring & Data Lab', () => {
    const practice = getPracticeRun();

    it('1. loads monitoring dashboard data for both empty live session and practice run', () => {
        const empty = createProduction();
        const emptyView = getMonitoringView(empty, DEFAULT_FILTERS);
        assert.equal(emptyView.hasProduction, false);
        assert.equal(emptyView.oee.oee, null);

        const view = getMonitoringView(practice, DEFAULT_FILTERS);
        assert.equal(view.cellKnown, true);
        assert.equal(view.hasProduction, true);
        assert.ok(view.cycles.length > 0);
        assert.ok(view.alarmRows.length > 0);
        assert.ok(view.timeline.length > 0);
    });

    it('2-5. calculates Availability, Performance, Quality, and OEE accurately', () => {
        const r = calculateOee({
            plannedTimeMs: 100000,
            downtimeMs: 20000,
            idealCycleMs: 4000,
            totalUnits: 16,
            goodUnits: 12,
        });
        assert.equal(r.operatingTimeMs, 80000);
        assert.equal(r.rejectedUnits, 4);
        assert.ok(Math.abs((r.availability ?? 0) - 0.8) < 1e-9);
        assert.ok(Math.abs((r.performance ?? 0) - 0.8) < 1e-9);
        assert.ok(Math.abs((r.quality ?? 0) - 0.75) < 1e-9);
        assert.ok(Math.abs((r.oee ?? 0) - 0.48) < 1e-9);
        assert.equal(percent(r.oee), '48.0 %');
    });

    it('6. handles missing and inconsistent OEE data without fabricating numbers', () => {
        const zeroPlan = calculateOee({ plannedTimeMs: 0, downtimeMs: 0, idealCycleMs: 5000, totalUnits: 0, goodUnits: 0 });
        assert.equal(zeroPlan.availability, null);
        assert.equal(zeroPlan.performance, null);
        assert.equal(zeroPlan.quality, null);
        assert.equal(zeroPlan.oee, null);
        assert.equal(percent(zeroPlan.oee), 'No data');

        const inconsistent = calculateOee({ plannedTimeMs: 1000, downtimeMs: 2000, idealCycleMs: 500, totalUnits: 1, goodUnits: 1 });
        assert.equal(inconsistent.oee, null);
        assert.ok(inconsistent.notes.length > 0);

        const unknownCell = getMonitoringView(practice, { ...DEFAULT_FILTERS, cellId: 'cell-2' });
        assert.equal(unknownCell.cellKnown, false);
        assert.equal(unknownCell.oee.oee, null);
        assert.equal(unknownCell.alarmRows.length, 0);
        assert.equal(unknownCell.cycles.length, 0);
    });

    it('7-10. filters alarms and computes severity, status, and frequency groupings', () => {
        const view = getMonitoringView(practice, DEFAULT_FILTERS);
        const statusSum =
            view.alarms.byStatus.active +
            view.alarms.byStatus.acknowledged +
            view.alarms.byStatus.cleared +
            view.alarms.byStatus.historical;
        assert.equal(statusSum, view.alarms.total);

        const sevSum = view.alarms.bySeverity.reduce((sum, s) => sum + s.count, 0);
        assert.equal(sevSum, view.alarms.total);
        assert.ok(view.alarms.byTitle.length > 0);
        assert.ok(view.alarms.frequency.length > 0);

        const safetyCritical = getMonitoringView(practice, {
            ...DEFAULT_FILTERS,
            category: 'Safety',
            severity: 'critical',
        });
        assert.ok(safetyCritical.alarmRows.length > 0);
        assert.ok(safetyCritical.alarmRows.every((r) => r.category === 'Safety' && r.record.severity === 'critical'));
    });

    it('11-14. calculates cycle durations, average, min, max, and filters by cycle status', () => {
        const view = getMonitoringView(practice, DEFAULT_FILTERS);
        for (const c of view.cycles) {
            assert.equal(c.durationMs, c.endMs - c.startMs);
            assert.equal(c.cellId, CELL_ID);
        }
        const stats = view.cycleStats;
        assert.ok(stats.count > 0);
        assert.ok(stats.averageMs !== null && stats.minMs !== null && stats.maxMs !== null);
        assert.ok(stats.minMs <= stats.averageMs && stats.averageMs <= stats.maxMs);
        assert.ok(IDEAL_CYCLE_MS > 0);

        const stoppedOnly = getMonitoringView(practice, { ...DEFAULT_FILTERS, cycleStatus: 'stopped' });
        assert.ok(stoppedOnly.cycles.every((c) => c.status === 'stopped'));
        assert.equal(stoppedOnly.cycleStats.count, 0);
    });

    it('15-17. maintains chronological event ordering and respects time-range + combined filters', () => {
        const fullTimeline = timelineIn(practice, { fromMs: 0, toMs: practice.cell.machine.clockMs });
        for (let i = 1; i < fullTimeline.length; i++) {
            assert.ok(fullTimeline[i].atMs >= fullTimeline[i - 1].atMs);
        }

        const lastMin = getMonitoringView(practice, { ...DEFAULT_FILTERS, rangeId: 'last-1', severity: 'high' });
        assert.ok(lastMin.alarmRows.every((r) => r.record.raisedAtMs >= lastMin.window.fromMs && r.record.severity === 'high'));
        assert.ok(lastMin.timeline.every((e) => e.atMs >= lastMin.window.fromMs && e.atMs <= lastMin.window.toMs));
    });

    it('18. builds filtered CSV exports and evaluates guided exercises', () => {
        const filtered = getMonitoringView(practice, { ...DEFAULT_FILTERS, rangeId: 'last-2' });
        const exports = buildExports(filtered);
        assert.equal(exports.alarms.filename, 'alarm-log.csv');
        assert.equal(exports.alarms.rows, filtered.alarmRows.length);
        assert.equal(exports.cycles.rows, filtered.cycles.length);
        assert.equal(exports.events.rows, filtered.timeline.length);
        assert.ok(exports.oee.content.includes('Overall') || exports.oee.content.includes('OEE'));

        const oeeKey = getAnswerKey('ex-oee', practice);
        const oeeEval = evaluateExercise('ex-oee', practice, {
            availability: String(oeeKey.availability.expected),
            performance: String(oeeKey.performance.expected),
            quality: String(oeeKey.quality.expected),
            oee: String(oeeKey.oee.expected),
        });
        assert.ok(oeeEval?.evaluated && oeeEval.passed);
        assert.ok(EXERCISE_OEE_INPUT.plannedTimeMs > 0);
    });

    it('supports live simulation reducer actions and is wired in navigation & registry', () => {
        let s = createProduction();
        s = productionReducer(s, { type: 'cell', action: { type: 'start-cycle' } });
        s = productionReducer(s, { type: 'advance', seconds: 10 });
        assert.ok(s.startedAtMs !== null);

        const mod = DASHBOARD_MODULES.find((m) => m.id === 'monitoring-data-lab');
        assert.ok(mod);
        assert.equal(mod.href, '/labs/monitoring');
        assert.equal(mod.implementation, 'built');

        const sectorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/features/robotics/sector.ts'), 'utf8');
        assert.ok(sectorSrc.includes("code: 'features/robotics/monitoring-data/ui'"));
    });
});
