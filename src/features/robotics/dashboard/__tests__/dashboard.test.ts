import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { LearnerProgressRecord } from '../../learning-paths/schemas/types';
import { LEARNING_PATHS } from '../../learning-paths/data/paths';
import { LEARNING_MODULES } from '../../learning-paths/data/modules';
import type { ExperimentExecutionRecord } from '../../robotics-labs/schemas/types';
import { RoboticsLabsService } from '../../robotics-labs/execution/service';
import { InMemoryLabExecutionRepository, InMemoryLearningProgressProvider } from '../../robotics-labs/execution/repository';
import { DEFAULT_ROBOTICS_LABS_DATASET } from '../../robotics-labs/data/index';
import { DASHBOARD_MODULES, DASHBOARD_CATEGORIES } from '../registry';
import { buildDashboardModel, loadDashboard, GuestDashboardDataSource, LearnerServicesDataSource, RECENT_ACTIVITY_LIMIT, type DashboardInput } from '../service';
import { percent } from '../progress';
import type { DashboardDataSource, DashboardModel } from '../types';

const ROOT = process.cwd();
const APP = join(ROOT, 'src', 'app', 'robotics', '(app)');
const NOW = '2026-12-01T12:00:00.000Z';
const ME = { learnerId: 'learner-1', displayName: 'Asha' };

const TIMELINE_NAMES = [
    'Dashboard', 'Industry Map', 'Product Teardowns', 'Parts Explorer', 'Reference Library', 'Learning Paths', 'Glossary', 'Exam Prep',
    'System Simulation Lab', 'Control Logic Lab', 'Machine Operation Lab', 'Safety & Procedures Lab', 'Test & Measurement Lab',
    'Monitoring & Data Lab', 'Networks & Protocols Lab', 'Build & Repair Bench', 'AI & Vision Lab', 'Design Studio',
    'Safety & Reliability Studio', 'Site & Mission Planner', 'Process & Production Lab', 'Digital Twin', 'Virtual Commissioning',
    'Industry Scenarios', 'Capstone', 'Role Explorer', 'My Progress',
];

function rec(pathId: string, completed: string[], overrides: Partial<LearnerProgressRecord> = {}): LearnerProgressRecord {
    return {
        learnerId: ME.learnerId,
        pathId,
        enrolmentDate: '2026-11-01',
        currentModuleId: null,
        completedModuleIds: completed,
        completedTopicIds: [],
        completedActivityIds: [],
        assessmentResults: [],
        competencyLevel: 'L1',
        completionPercentage: 0,
        lastActivityDate: '2026-11-20',
        status: 'In Progress',
        ...overrides,
    };
}

function execution(experimentId: string, status: ExperimentExecutionRecord['status'], at: string, overrides: Partial<ExperimentExecutionRecord> = {}): ExperimentExecutionRecord {
    const exp = DEFAULT_ROBOTICS_LABS_DATASET.experiments.find((e) => e.id === experimentId)!;
    return {
        id: `x-${experimentId}-${status}`, learnerId: ME.learnerId, experimentId, labId: exp.labId, attemptNumber: 1, status, version: 1,
        stateHistory: [{ from: 'READY', to: 'IN_PROGRESS', trigger: 'begin', at, actorId: ME.learnerId }],
        prerequisitesSatisfiedAtStart: true, completedStages: [], identificationAnswers: [], safetyChecksConfirmed: [], procedureLog: [],
        inputValues: {}, measuredValues: {}, learnerCalculatedValues: {}, calculatedValues: {}, calculationResults: [], observations: [],
        resultComparisons: [], errors: [], warnings: [], safetyViolations: [], evidence: [], createdAt: at, lastUpdatedAt: at, activeDurationSeconds: 0,
        ...overrides,
    };
}

/** These tests exercise the Dashboard rules against the Feature 5 catalogue; the app default is the Task 6 tracks. */
const F5_CATALOGUE = { paths: LEARNING_PATHS, modules: LEARNING_MODULES };

function model(partial: Partial<DashboardInput>): DashboardModel {
    return buildDashboardModel({ session: ME, learningProgress: [], labHistory: [], labAccess: [], now: NOW, catalogue: F5_CATALOGUE, ...partial });
}

const mod = (m: DashboardModel, id: string) => m.modules.find((s) => s.module.id === id)!;

describe('Task 1: Robotics Dashboard', () => {
    it('8. registers all 27 Timeline modules exactly once, in order, with exact names', () => {
        assert.equal(DASHBOARD_MODULES.length, 27);
        assert.deepEqual(DASHBOARD_MODULES.map((m) => m.name), TIMELINE_NAMES);
        assert.deepEqual(DASHBOARD_MODULES.map((m) => m.number), Array.from({ length: 27 }, (_, i) => i + 1));
        assert.equal(new Set(DASHBOARD_MODULES.map((m) => m.id)).size, 27, 'no duplicate ids');
        const hrefs = DASHBOARD_MODULES.flatMap((m) => [m.href, ...m.relatedHrefs]).filter((h): h is string => !!h);
        assert.equal(new Set(hrefs).size, hrefs.length, 'no route registered twice');
        for (const m of DASHBOARD_MODULES) assert.ok((DASHBOARD_CATEGORIES as readonly string[]).includes(m.category));
        for (const m of DASHBOARD_MODULES) {
            if (m.progressSource.kind === 'labs') for (const id of m.progressSource.labIds) assert.ok(DEFAULT_ROBOTICS_LABS_DATASET.labs.some((l) => l.id === id), id);
        }
    });

    it('9–10. availability matches the real route files and every link resolves to an existing page', () => {
        const sector = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'sector.ts'), 'utf8');
        const navHrefs = new Set([...sector.matchAll(/href: '([^']+)'/g)].map((x) => x[1]));
        const fileFor = (href: string) => (href === '/home' ? join(APP, 'page.tsx') : join(APP, ...href.split('/').filter(Boolean), 'page.tsx'));
        for (const m of DASHBOARD_MODULES) {
            if (m.implementation === 'no-route') {
                assert.equal(m.href, null, `${m.name} must not link anywhere`);
                continue;
            }
            assert.ok(m.href, m.name);
            for (const h of [m.href!, ...m.relatedHrefs]) {
                assert.ok(navHrefs.has(h), `${h} is not an existing sector route`);
                assert.ok(existsSync(fileFor(h)), `${fileFor(h)} missing`);
            }
            const isPlaceholder = readFileSync(fileFor(m.href!), 'utf8').includes('ModulePlaceholder');
            assert.equal(m.implementation === 'placeholder', isPlaceholder, `${m.name} implementation flag out of date`);
        }
        const dash = model({ session: null });
        for (const s of dash.modules) {
            if (s.module.implementation !== 'built') assert.equal(s.displayStatus, 'Coming Soon', s.module.name);
            assert.equal(s.navigable, s.module.href !== null);
        }
        assert.equal(mod(dash, 'dashboard').displayStatus, 'Available');
        assert.ok(navHrefs.has(dash.nextStep.href));
    });

    it('14 & 12. unauthenticated access shows no progress, an introductory step and empty activity', async () => {
        const r = await loadDashboard(new GuestDashboardDataSource(), () => new Date(NOW), F5_CATALOGUE);
        assert.equal(r.status, 'ok');
        if (r.status !== 'ok') return;
        const m = r.model;
        assert.equal(m.authenticated, false);
        assert.equal(m.learner, null);
        assert.equal(m.overall.unitProgressPercent, null);
        assert.ok(m.modules.every((s) => s.completionPercent === null), 'no fabricated progress');
        assert.equal(m.moduleStats.completed, 0);
        assert.equal(m.moduleStats.inProgress, 0);
        assert.deepEqual(m.recentActivity, []);
        assert.equal(m.nextStep.kind, 'introductory-unit');
        assert.equal(m.nextStep.unitId, 'mod-fund-anatomy');
        assert.ok(m.notices.some((n) => n.includes('not signed in')));
    });

    it('1–4. progress and module status come from real records with deterministic percentages', () => {
        const m = model({
            learningProgress: [rec('path-robotics-fundamentals', ['mod-fund-anatomy'], { completionPercentage: 99, currentModuleId: 'mod-fund-kinematics-actuation' })],
            labHistory: [
                execution('exp-fund-robot-system-identification', 'COMPLETED', '2026-11-21T10:00:00Z'),
                execution('exp-vc-logic-bug-hunt', 'COMPLETED', '2026-11-22T10:00:00Z'),
            ],
        });
        assert.equal(percent(1, 3), 33);
        assert.equal(m.overall.unitProgressPercent, 33, 'stored 99 % is not trusted');
        assert.equal(m.overall.completedUnits, 1);
        assert.equal(m.overall.pendingUnits, 2);
        const lp = mod(m, 'learning-paths');
        assert.equal(lp.learnerStatus, 'in-progress');
        assert.equal(lp.completedItems, 1);
        assert.equal(lp.totalItems, 15);
        assert.equal(lp.completionPercent, 7);
        const bench = mod(m, 'build-repair-bench');
        assert.equal(bench.totalItems, 5);
        assert.equal(bench.completionPercent, 20);
        assert.equal(bench.learnerStatus, 'in-progress');
        assert.equal(mod(m, 'virtual-commissioning').learnerStatus, 'completed', 'all experiments in the lab completed');
        assert.equal(mod(m, 'virtual-commissioning').displayStatus, 'Coming Soon', 'not built, so never shown as available');
        assert.equal(mod(m, 'control-logic-lab').learnerStatus, 'not-started');
        assert.equal(mod(m, 'glossary').learnerStatus, 'not-tracked');
        const st = m.moduleStats;
        assert.equal(st.totalModules, 27);
        assert.equal(st.trackedModules, 10);
        assert.equal(st.completed, 1);
        assert.equal(st.inProgress, 2);
        assert.equal(st.notStarted, 7);
        assert.equal(st.notTracked, 17);
        assert.equal(st.completed + st.inProgress + st.notStarted + st.notTracked, 27);
        assert.equal(st.overallCompletionPercent, 10);
    });

    it('3. opening a lab or a failed attempt never completes a module', () => {
        const m = model({
            labAccess: [{ labId: 'lab-plc-hmi', lastAccessedAt: '2026-11-25T09:00:00Z' }],
            labHistory: [execution('exp-vc-logic-bug-hunt', 'FAILED', '2026-11-22T10:00:00Z')],
        });
        assert.equal(mod(m, 'control-logic-lab').learnerStatus, 'not-started');
        assert.equal(mod(m, 'virtual-commissioning').learnerStatus, 'in-progress');
        assert.equal(mod(m, 'virtual-commissioning').completionPercent, 0);
    });

    it('5–7. next step: continue, next unit, prerequisites, active path, new path, all complete', () => {
        // Continue the current unit (prerequisites met).
        let m = model({ learningProgress: [rec('path-robotics-fundamentals', ['mod-fund-anatomy'], { currentModuleId: 'mod-fund-kinematics-actuation' })] });
        assert.equal(m.nextStep.kind, 'continue-unit');
        assert.equal(m.nextStep.unitId, 'mod-fund-kinematics-actuation');
        assert.equal(m.nextStep.href, '/paths');
        assert.ok(m.nextStep.prerequisitesMet);
        // Current unit without its prerequisites is not recommended; the eligible entry unit is.
        m = model({ learningProgress: [rec('path-robotics-fundamentals', [], { currentModuleId: 'mod-fund-sensors-safety' })] });
        assert.notEqual(m.nextStep.unitId, 'mod-fund-sensors-safety');
        assert.equal(m.nextStep.unitId, 'mod-fund-anatomy');
        // Next incomplete unit when there is no current unit.
        m = model({ learningProgress: [rec('path-robotics-fundamentals', ['mod-fund-anatomy', 'mod-fund-kinematics-actuation'])] });
        assert.equal(m.nextStep.kind, 'next-unit');
        assert.equal(m.nextStep.unitId, 'mod-fund-sensors-safety');
        // Active path = most recent incomplete record.
        m = model({
            learningProgress: [
                rec('path-robotics-fundamentals', ['mod-fund-anatomy'], { lastActivityDate: '2026-11-01' }),
                rec('path-industrial-automation', [], { lastActivityDate: '2026-11-28' }),
            ],
        });
        assert.equal(m.activePath?.pathId, 'path-industrial-automation');
        assert.equal(m.nextStep.pathId, 'path-industrial-automation');
        // Completed path -> recommend an unlocked path not yet started.
        m = model({ learningProgress: [rec('path-robotics-fundamentals', ['mod-fund-anatomy', 'mod-fund-kinematics-actuation', 'mod-fund-sensors-safety'], { status: 'Completed' })] });
        assert.equal(m.activePath, null);
        assert.deepEqual(m.overall.completedPaths.map((p) => p.id), ['path-robotics-fundamentals']);
        assert.equal(m.nextStep.kind, 'new-path');
        assert.notEqual(m.nextStep.pathId, 'path-robotics-fundamentals');
        // Started experiment takes priority and links to its lab module.
        m = model({
            learningProgress: [rec('path-robotics-fundamentals', ['mod-fund-anatomy'])],
            labHistory: [execution('exp-robot-teach-points', 'PAUSED', '2026-11-29T10:00:00Z')],
        });
        assert.equal(m.nextStep.kind, 'continue-experiment');
        assert.equal(m.nextStep.href, '/labs/robot-arm');
        assert.equal(m.nextStep.progressStatus, 'Paused');
        // Everything complete.
        m = model({ learningProgress: LEARNING_PATHS.map((p) => rec(p.id, p.moduleIds, { status: 'Completed' })) });
        assert.equal(m.nextStep.kind, 'all-complete');
        assert.equal(m.nextStep.href, '/progress');
        assert.equal(mod(m, 'learning-paths').learnerStatus, 'completed');
        // Deterministic.
        assert.deepEqual(model({ learningProgress: [rec('path-robotics-fundamentals', ['mod-fund-anatomy'])] }).nextStep, model({ learningProgress: [rec('path-robotics-fundamentals', ['mod-fund-anatomy'])] }).nextStep);
    });

    it('11. recent activity comes only from real records, newest first, limited', () => {
        assert.deepEqual(model({}).recentActivity, [], 'no fabricated activity');
        const ex = execution('exp-fund-robot-system-identification', 'COMPLETED', '2026-11-21T10:00:00Z', {
            stateHistory: [
                { from: 'READY', to: 'IN_PROGRESS', trigger: 'begin', at: '2026-11-21T10:00:00Z', actorId: ME.learnerId },
                { from: 'IN_PROGRESS', to: 'SUBMITTED', trigger: 'submit', at: '2026-11-21T10:20:00Z', actorId: ME.learnerId },
                { from: 'SUBMITTED', to: 'UNDER_EVALUATION', trigger: 'begin-evaluation', at: '2026-11-21T10:21:00Z', actorId: ME.learnerId },
                { from: 'UNDER_EVALUATION', to: 'COMPLETED', trigger: 'pass', at: '2026-11-21T10:21:00Z', actorId: ME.learnerId },
            ],
        });
        const m = model({
            labHistory: [ex],
            learningProgress: [rec('path-robotics-fundamentals', [], { assessmentResults: [{ assessmentId: 'assess-fund-terminology', passed: true, scorePercent: 85, completedAt: '2026-11-23T08:00:00Z' }] })],
        });
        assert.deepEqual(m.recentActivity.map((a) => a.kind), ['assessment-recorded', 'experiment-completed', 'experiment-submitted', 'experiment-started']);
        assert.equal(m.overall.lastActivityDate, '2026-11-21T10:00:00Z', 'latest of path record date and experiment update');
        const many = Array.from({ length: 12 }, (_, i) => execution('exp-manip-planar-fk', 'IN_PROGRESS', `2026-11-${String(10 + i).padStart(2, '0')}T00:00:00Z`, { id: `x${i}` }));
        assert.equal(model({ labHistory: many }).recentActivity.length, RECENT_ACTIVITY_LIMIT);
    });

    it('12. authenticated learner with no records gets empty states, not zero-filled fakes', () => {
        const m = model({});
        assert.equal(m.authenticated, true);
        assert.equal(m.overall.unitProgressPercent, null);
        assert.equal(m.overall.lastActivityDate, null);
        assert.equal(m.activePath, null);
        assert.equal(m.nextStep.kind, 'introductory-unit');
        assert.equal(m.moduleStats.completed, 0);
        assert.equal(m.moduleStats.notStarted, 10);
    });

    it('13. data-source errors and malformed data produce an error result, never a crash', async () => {
        const failing: DashboardDataSource = {
            getSession: async () => ME,
            getLearningProgress: async () => {
                throw new Error('Progress service unavailable');
            },
            getLabHistory: async () => [],
            getLabAccess: async () => [],
        };
        assert.deepEqual(await loadDashboard(failing), { status: 'error', message: 'Progress service unavailable' });
        const malformed = { ...failing, getLearningProgress: async () => 'nope' as unknown as LearnerProgressRecord[] };
        assert.equal((await loadDashboard(malformed)).status, 'error');
        const badSession = { ...failing, getSession: async () => ({ learnerId: '  ' }) };
        assert.equal((await loadDashboard(badSession)).status, 'error');
    });

    it('15. learner-specific data isolation', async () => {
        const m = model({
            learningProgress: [rec('path-robotics-fundamentals', ['mod-fund-anatomy']), rec('path-industrial-robotics', ['mod-ind-joint-drivetrain'], { learnerId: 'someone-else' })],
            labHistory: [execution('exp-vc-logic-bug-hunt', 'COMPLETED', '2026-11-22T10:00:00Z', { learnerId: 'someone-else' })],
        });
        assert.equal(m.overall.enrolledPathCount, 1);
        assert.equal(mod(m, 'virtual-commissioning').learnerStatus, 'not-started');
        assert.ok(m.notices.some((n) => n.includes('another learner')));

        // End-to-end through the real Feature 5/6 services with access control.
        const learning = new InMemoryLearningProgressProvider();
        learning.set(ME.learnerId, [rec('path-robotics-fundamentals', ['mod-fund-anatomy'])]);
        const labs = new RoboticsLabsService({ repository: new InMemoryLabExecutionRepository(), learningProgress: learning, clock: () => new Date(NOW) });
        labs.startExperiment('exp-fund-robot-system-identification', ME.learnerId, { actorId: ME.learnerId, role: 'learner' });
        labs.startExperiment('exp-fund-robot-system-identification', 'learner-2', { actorId: 'learner-2', role: 'learner' });
        const r = await loadDashboard(new LearnerServicesDataSource(ME, labs, learning), () => new Date(NOW), F5_CATALOGUE);
        assert.equal(r.status, 'ok');
        if (r.status === 'ok') {
            assert.equal(r.model.nextStep.kind, 'continue-experiment');
            assert.equal(mod(r.model, 'build-repair-bench').learnerStatus, 'in-progress');
            assert.ok(r.model.recentActivity.some((a) => a.kind === 'lab-opened'));
        }
        const source = new LearnerServicesDataSource(ME, labs, learning);
        await assert.rejects(() => source.getLabHistory('learner-2'), /Access denied/);
        await assert.rejects(() => source.getLearningProgress('learner-2'), /Access denied/);
    });
});
