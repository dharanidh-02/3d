/**
 * Task 1 Dashboard: data aggregation.
 *
 * The Dashboard keeps no records of its own. It reads the learner session, Feature 5
 * learning-path progress and Feature 6 lab history through a DashboardDataSource, then
 * derives everything deterministically. Records that belong to another learner or reference
 * unknown catalogue IDs are dropped (with a notice), never shown.
 */

import type { LearnerProgressRecord } from '../learning-paths/schemas/types';
import { COMPETENCY_LEVELS } from '../learning-paths/data/competencyLevels';
import { DEFAULT_LEARNING_TRACKS_DATASET } from '../learning-paths/tracks/data/tracks';
import type { ExperimentExecutionRecord } from '../robotics-labs/schemas/types';
import { DEFAULT_ROBOTICS_LABS_DATASET } from '../robotics-labs/data/index';
import type { RoboticsLabsService } from '../robotics-labs/execution/service';
import type { LearningProgressProvider } from '../robotics-labs/execution/repository';
import { DASHBOARD_MODULES } from './registry';
import { computeModuleState, computeModuleStatistics, pathCompletionPercent, percent, validCompletedUnits } from './progress';
import { recommendNextStep, selectActivePathRecord } from './recommendation';
import type {
    ActivityKind,
    DashboardDataSource,
    DashboardLoadResult,
    DashboardModel,
    DashboardModuleDefinition,
    ExamActivity,
    LearnerSession,
    LearningCatalogue,
    RecentActivityItem,
} from './types';

export interface DashboardInput {
    session: LearnerSession | null;
    learningProgress: LearnerProgressRecord[];
    labHistory: ExperimentExecutionRecord[];
    labAccess: { labId: string; lastAccessedAt: string }[];
    now: string;
    registry?: DashboardModuleDefinition[];
    /** Defaults to the Task 6 learning tracks. */
    catalogue?: LearningCatalogue;
    /** Completed Exam Prep mock tests. */
    examActivity?: ExamActivity[];
}

/** The Timeline's five learning tracks: the catalogue the Dashboard measures progress against. */
export const TRACK_CATALOGUE: LearningCatalogue = { paths: DEFAULT_LEARNING_TRACKS_DATASET.tracks, modules: DEFAULT_LEARNING_TRACKS_DATASET.units };

export const RECENT_ACTIVITY_LIMIT = 8;

const TRIGGER_KIND: Partial<Record<string, ActivityKind>> = {
    begin: 'experiment-started',
    submit: 'experiment-submitted',
    pass: 'experiment-completed',
    fail: 'experiment-failed',
};

const KIND_VERB: Record<ActivityKind, string> = {
    'experiment-started': 'Started experiment',
    'experiment-submitted': 'Submitted experiment',
    'experiment-completed': 'Completed experiment',
    'experiment-failed': 'Experiment not passed',
    'assessment-recorded': 'Assessment result recorded',
    'lab-opened': 'Opened lab',
};

export function buildRecentActivity(input: DashboardInput, registry: DashboardModuleDefinition[], catalogue: LearningCatalogue = input.catalogue ?? TRACK_CATALOGUE): RecentActivityItem[] {
    const { experiments, labs } = DEFAULT_ROBOTICS_LABS_DATASET;
    const hrefForLab = (labId: string) =>
        registry.find((m) => m.href && m.progressSource.kind === 'labs' && m.progressSource.labIds.includes(labId))?.href ?? null;
    const items: RecentActivityItem[] = [];
    for (const ex of input.labHistory) {
        const exp = experiments.find((e) => e.id === ex.experimentId);
        if (!exp) continue;
        for (const h of ex.stateHistory) {
            const kind = TRIGGER_KIND[h.trigger];
            if (!kind) continue;
            const score = kind === 'experiment-completed' || kind === 'experiment-failed' ? ` Score ${ex.assessment?.totalPercent ?? 0} %.` : '';
            items.push({ kind, at: h.at, title: `${KIND_VERB[kind]}: ${exp.title}`, detail: `Attempt ${ex.attemptNumber}.${score}`, href: hrefForLab(ex.labId) });
        }
    }
    for (const rec of input.learningProgress) {
        for (const r of rec.assessmentResults) {
            const unit = catalogue.modules.find((m) => m.assessmentIds.includes(r.assessmentId));
            items.push({
                kind: 'assessment-recorded',
                at: r.completedAt,
                title: `${KIND_VERB['assessment-recorded']}${unit ? `: ${unit.title}` : ''}`,
                detail: `${r.passed ? 'Passed' : 'Not passed'} with ${r.scorePercent} %.`,
                href: '/paths',
            });
        }
    }
    const examHref = registry.find((m) => m.id === 'exam-prep')?.href ?? null;
    for (const e of input.examActivity ?? []) items.push({ kind: 'assessment-recorded', at: e.at, title: e.title, detail: e.detail, href: examHref });
    for (const a of input.labAccess) {
        const lab = labs.find((l) => l.id === a.labId);
        if (!lab) continue;
        items.push({ kind: 'lab-opened', at: a.lastAccessedAt, title: `${KIND_VERB['lab-opened']}: ${lab.name}`, detail: 'Opening a lab does not count as progress.', href: hrefForLab(a.labId) });
    }
    return items.sort((a, b) => b.at.localeCompare(a.at) || a.title.localeCompare(b.title)).slice(0, RECENT_ACTIVITY_LIMIT);
}

/** Drops records that do not belong to the learner or reference unknown catalogue entries. */
export function sanitiseInput(input: DashboardInput): { input: DashboardInput; notices: string[] } {
    const notices: string[] = [];
    const learnerId = input.session?.learnerId;
    if (!learnerId) return { input: { ...input, learningProgress: [], labHistory: [], labAccess: [], examActivity: [] }, notices };
    const pathIds = new Set((input.catalogue ?? TRACK_CATALOGUE).paths.map((p) => p.id));
    const expIds = new Set(DEFAULT_ROBOTICS_LABS_DATASET.experiments.map((e) => e.id));
    const learningProgress = input.learningProgress.filter((r) => r.learnerId === learnerId && pathIds.has(r.pathId));
    const labHistory = input.labHistory.filter((r) => r.learnerId === learnerId && expIds.has(r.experimentId));
    const dropped = input.learningProgress.length - learningProgress.length + input.labHistory.length - labHistory.length;
    if (dropped > 0) notices.push(`${dropped} record(s) were ignored because they belong to another learner or reference unknown content.`);
    // Keep one record per path (the most recent) so a path is never counted twice.
    const byPath = new Map<string, LearnerProgressRecord>();
    for (const r of learningProgress) {
        const prev = byPath.get(r.pathId);
        if (!prev || r.lastActivityDate > prev.lastActivityDate) byPath.set(r.pathId, r);
    }
    if (byPath.size < learningProgress.length) notices.push('Duplicate learning-path records were merged to the most recent one.');
    return { input: { ...input, learningProgress: [...byPath.values()], labHistory }, notices };
}

export function buildDashboardModel(raw: DashboardInput): DashboardModel {
    const registry = raw.registry ?? DASHBOARD_MODULES;
    const { input, notices } = sanitiseInput(raw);
    const authenticated = !!input.session;
    const { labs, experiments } = DEFAULT_ROBOTICS_LABS_DATASET;
    const catalogue = raw.catalogue ?? TRACK_CATALOGUE;
    const paths = catalogue.paths;

    const ctx = { authenticated, paths, progress: input.learningProgress, labs, experiments, executions: input.labHistory };
    const modules = registry.map((m) => computeModuleState(m, ctx));
    const moduleStats = computeModuleStatistics(modules);

    let completedUnits = 0;
    let totalUnits = 0;
    const completedPaths: { id: string; title: string }[] = [];
    for (const rec of input.learningProgress) {
        const path = paths.find((p) => p.id === rec.pathId)!;
        completedUnits += validCompletedUnits(path, rec).length;
        totalUnits += path.moduleIds.length;
        if (pathCompletionPercent(path, rec) === 100) completedPaths.push({ id: path.id, title: path.title });
    }

    const activeRec = selectActivePathRecord(paths, input.learningProgress);
    let activePath: DashboardModel['activePath'] = null;
    if (activeRec) {
        const path = paths.find((p) => p.id === activeRec.pathId)!;
        const done = new Set(validCompletedUnits(path, activeRec));
        const unit = (id: string) => ({ id, title: catalogue.modules.find((m) => m.id === id)?.title ?? id });
        const level = COMPETENCY_LEVELS.find((l) => l.code === activeRec.competencyLevel);
        activePath = {
            pathId: path.id,
            title: path.title,
            completionPercent: pathCompletionPercent(path, activeRec),
            completedUnits: path.moduleIds.filter((id) => done.has(id)).map(unit),
            pendingUnits: path.moduleIds.filter((id) => !done.has(id)).map(unit),
            competencyLevel: activeRec.competencyLevel,
            competencyName: level?.name ?? activeRec.competencyLevel,
            lastActivityDate: activeRec.lastActivityDate,
        };
    }

    const nextStep = recommendNextStep({ paths, modules: catalogue.modules, progress: input.learningProgress, experiments, executions: input.labHistory, registry });
    const recentActivity = buildRecentActivity(input, registry, catalogue);

    const skillsPractised = new Set<string>();
    const skillsDemonstrated = new Set<string>();
    for (const ex of input.labHistory) {
        for (const ev of ex.assessment?.competencyEvidence ?? []) {
            skillsPractised.add(ev.careerSkillId);
            if (ev.demonstrated) skillsDemonstrated.add(ev.careerSkillId);
        }
    }

    const dates = [
        ...input.learningProgress.map((r) => r.lastActivityDate),
        ...input.labHistory.map((x) => x.lastUpdatedAt),
        ...input.labAccess.map((a) => a.lastAccessedAt),
    ].sort();

    if (input.session?.storageNote) notices.push(input.session.storageNote);
    if (!authenticated) notices.push('You are not signed in. The platform has no sign-in yet, so no learner progress can be shown or saved.');

    return {
        learner: input.session,
        authenticated,
        generatedAt: input.now,
        overall: {
            unitProgressPercent: input.learningProgress.length ? percent(completedUnits, totalUnits) : null,
            completedUnits,
            pendingUnits: totalUnits - completedUnits,
            completedPaths,
            enrolledPathCount: input.learningProgress.length,
            lastActivityDate: dates.length ? dates[dates.length - 1] : null,
        },
        moduleStats,
        activePath,
        nextStep,
        modules,
        recentActivity,
        competency: {
            paths: input.learningProgress.map((r) => ({
                pathId: r.pathId,
                title: paths.find((p) => p.id === r.pathId)!.title,
                level: r.competencyLevel,
                levelName: COMPETENCY_LEVELS.find((l) => l.code === r.competencyLevel)?.name ?? r.competencyLevel,
            })),
            skillsDemonstrated: [...skillsDemonstrated].sort(),
            skillsPractised: [...skillsPractised].sort(),
        },
        notices,
    };
}

/** Loads all inputs through the data source and builds the model. Never throws. */
export async function loadDashboard(source: DashboardDataSource, now: () => Date = () => new Date(), catalogue?: LearningCatalogue): Promise<DashboardLoadResult> {
    try {
        const session = await source.getSession();
        if (session && !session.learnerId?.trim()) return { status: 'error', message: 'The learner session is invalid.' };
        const [learningProgress, labHistory, labAccess] = session
            ? await Promise.all([source.getLearningProgress(session.learnerId), source.getLabHistory(session.learnerId), source.getLabAccess(session.learnerId)])
            : [[], [], []];
        const examActivity = session && source.getExamActivity ? await source.getExamActivity(session.learnerId) : [];
        if (!Array.isArray(learningProgress) || !Array.isArray(labHistory) || !Array.isArray(labAccess) || !Array.isArray(examActivity)) {
            return { status: 'error', message: 'Progress data was returned in an unexpected format.' };
        }
        return { status: 'ok', model: buildDashboardModel({ session, learningProgress, labHistory, labAccess, now: now().toISOString(), catalogue, examActivity }) };
    } catch (e) {
        return { status: 'error', message: e instanceof Error ? e.message : 'Progress data could not be loaded.' };
    }
}

/**
 * The data source the app uses today. The platform has no authentication or learner store
 * yet (lead-owned), so there is no session: the Dashboard shows modules and an introductory
 * step, and no progress. Replace with a platform-backed source when sign-in exists.
 */
export class GuestDashboardDataSource implements DashboardDataSource {
    async getSession(): Promise<LearnerSession | null> {
        return null;
    }
    async getLearningProgress(): Promise<LearnerProgressRecord[]> {
        return [];
    }
    async getLabHistory(): Promise<ExperimentExecutionRecord[]> {
        return [];
    }
    async getLabAccess(): Promise<{ labId: string; lastAccessedAt: string }[]> {
        return [];
    }
}

/**
 * Adapter over the existing Feature 5 progress provider and Feature 6 lab service. Access
 * control is enforced by RoboticsLabsService (the learner may only read their own records).
 */
export class LearnerServicesDataSource implements DashboardDataSource {
    constructor(
        private readonly session: LearnerSession | null,
        private readonly labs: RoboticsLabsService,
        private readonly learning: LearningProgressProvider
    ) {}
    async getSession() {
        return this.session;
    }
    private actor(learnerId: string) {
        if (!this.session || this.session.learnerId !== learnerId) throw new Error('Access denied: a learner may only load their own dashboard.');
        return { actorId: this.session.learnerId, role: 'learner' as const };
    }
    async getLearningProgress(learnerId: string) {
        this.actor(learnerId);
        return this.learning.getProgress(learnerId);
    }
    async getLabHistory(learnerId: string) {
        return this.labs.getLearnerLabHistory(learnerId, this.actor(learnerId));
    }
    async getLabAccess(learnerId: string) {
        return this.labs.getLearnerExperimentProgress(learnerId, this.actor(learnerId)).labsAccessed.map((l) => ({ labId: l.labId, lastAccessedAt: l.lastAccessedAt }));
    }
}

/**
 * The data source the app uses until the platform has sign-in: learning-path progress saved
 * in this browser by Learning Paths (Task 6). Robotics Labs has no screen yet, so there is
 * no lab history to read.
 */
export class DeviceDashboardDataSource implements DashboardDataSource {
    constructor(
        private readonly learning: LearningProgressProvider,
        private readonly session: LearnerSession,
        /** Reads the learner's completed Exam Prep mock tests from the Exam Prep record. */
        private readonly exams?: (learnerId: string) => ExamActivity[]
    ) {}
    async getSession(): Promise<LearnerSession | null> {
        return this.session;
    }
    async getExamActivity(learnerId: string): Promise<ExamActivity[]> {
        return this.exams ? this.exams(learnerId) : [];
    }
    async getLearningProgress(learnerId: string): Promise<LearnerProgressRecord[]> {
        return this.learning.getProgress(learnerId);
    }
    async getLabHistory(): Promise<ExperimentExecutionRecord[]> {
        return [];
    }
    async getLabAccess(): Promise<{ labId: string; lastAccessedAt: string }[]> {
        return [];
    }
}
