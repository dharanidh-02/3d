/**
 * Task 1 Dashboard: types. Pure data, no React.
 */

import type { CompetencyLevelCode, LearnerProgressRecord, LearningModuleRecord, LearningPathRecord } from '../learning-paths/schemas/types';
import type { ExperimentExecutionRecord } from '../robotics-labs/schemas/types';

export type DashboardCategory =
    | 'Start here'
    | 'Knowledge and Reference'
    | 'Learning and Assessment'
    | 'Robotics Engineering'
    | 'Industrial Automation'
    | 'Simulation and Digital Twin'
    | 'Physical AI and Intelligent Robotics'
    | 'Projects and Career Development';

/**
 * built: the route renders the real module.
 * placeholder: the route exists but renders the shared ModulePlaceholder page.
 * no-route: no page exists yet; the entry is never linked.
 */
export type NavGroup = 'Main Navigation' | 'Engineering Laboratories' | 'Engineering Studios' | 'Learning & Career';

export type ModuleImplementation = 'built' | 'placeholder' | 'no-route';

/** Where a module's learner progress comes from (existing Feature 5 and Feature 6 records). */
export type ProgressSource =
    | { kind: 'none' }
    | { kind: 'learning-paths' }
    | { kind: 'labs'; labIds: string[] };

export interface DashboardModuleDefinition {
    /** Timeline Plan number, 1–27. */
    number: number;
    id: string;
    /** Exact Timeline Plan name. */
    name: string;
    description: string;
    category: DashboardCategory;
    /** Sidebar group (the same four groups as the left navigation). */
    navGroup: NavGroup;
    /** Sector-relative route (navigated with the sector Link helper), or null when no page exists. */
    href: string | null;
    /** Other existing routes that belong to this module. */
    relatedHrefs: string[];
    implementation: ModuleImplementation;
    icon: string;
    progressSource: ProgressSource;
    /** How the Timeline name was matched to the existing navigation. */
    mappingNote: string;
}

export type ModuleDisplayStatus = 'Available' | 'In Progress' | 'Completed' | 'Coming Soon' | 'Locked';
export type LearnerModuleStatus = 'not-started' | 'in-progress' | 'completed' | 'not-tracked';

export interface DashboardModuleState {
    module: DashboardModuleDefinition;
    displayStatus: ModuleDisplayStatus;
    learnerStatus: LearnerModuleStatus;
    /** null when the module does not track progress or no learner is signed in. */
    completionPercent: number | null;
    completedItems: number;
    totalItems: number;
    /** Whether the entry may be clicked (it has a real route). */
    navigable: boolean;
    statusReason: string;
}

export interface ModuleStatistics {
    totalModules: number;
    trackedModules: number;
    completed: number;
    inProgress: number;
    notStarted: number;
    notTracked: number;
    /** completed / trackedModules × 100, rounded. 0 when nothing is tracked. */
    overallCompletionPercent: number;
}

export interface LearnerSession {
    learnerId: string;
    displayName?: string;
    /** Shown as a notice, for example when progress is kept in this browser only. */
    storageNote?: string;
}

/** The learning-path catalogue progress is measured against. */
export interface LearningCatalogue {
    paths: LearningPathRecord[];
    modules: LearningModuleRecord[];
}

export interface ActivePathSummary {
    pathId: string;
    title: string;
    completionPercent: number;
    completedUnits: { id: string; title: string }[];
    pendingUnits: { id: string; title: string }[];
    competencyLevel: CompetencyLevelCode;
    competencyName: string;
    lastActivityDate: string;
}

export interface NextStepRecommendation {
    kind: 'continue-experiment' | 'continue-unit' | 'next-unit' | 'introductory-unit' | 'new-path' | 'all-complete';
    title: string;
    pathId?: string;
    pathTitle?: string;
    moduleName: string;
    unitId?: string;
    experimentId?: string;
    difficulty?: CompetencyLevelCode;
    estimatedMinutes?: number;
    reason: string;
    prerequisitesMet: boolean;
    prerequisiteNote: string;
    /** Sector-relative destination, always an existing route. */
    href: string;
    progressStatus: string;
}

export type ActivityKind =
    | 'experiment-started'
    | 'experiment-submitted'
    | 'experiment-completed'
    | 'experiment-failed'
    | 'assessment-recorded'
    | 'lab-opened';

export interface RecentActivityItem {
    kind: ActivityKind;
    at: string;
    title: string;
    detail: string;
    href: string | null;
}

export interface CompetencySummary {
    paths: { pathId: string; title: string; level: CompetencyLevelCode; levelName: string }[];
    skillsDemonstrated: string[];
    skillsPractised: string[];
}

export interface DashboardModel {
    learner: LearnerSession | null;
    authenticated: boolean;
    generatedAt: string;
    overall: {
        /** Completed units / units in enrolled paths × 100. null when not enrolled. */
        unitProgressPercent: number | null;
        completedUnits: number;
        pendingUnits: number;
        completedPaths: { id: string; title: string }[];
        enrolledPathCount: number;
        lastActivityDate: string | null;
    };
    moduleStats: ModuleStatistics;
    activePath: ActivePathSummary | null;
    nextStep: NextStepRecommendation;
    modules: DashboardModuleState[];
    recentActivity: RecentActivityItem[];
    competency: CompetencySummary;
    notices: string[];
}

/** Port the Dashboard reads through. Implementations wrap the platform's learner services. */
export interface DashboardDataSource {
    getSession(): Promise<LearnerSession | null>;
    getLearningProgress(learnerId: string): Promise<LearnerProgressRecord[]>;
    getLabHistory(learnerId: string): Promise<ExperimentExecutionRecord[]>;
    getLabAccess(learnerId: string): Promise<{ labId: string; lastAccessedAt: string }[]>;
    /** Completed Exam Prep mock tests (Task 8). Optional: sources without Exam Prep omit it. */
    getExamActivity?(learnerId: string): Promise<ExamActivity[]>;
}

export interface ExamActivity {
    at: string;
    title: string;
    detail: string;
}

export type DashboardLoadResult =
    | { status: 'ok'; model: DashboardModel }
    | { status: 'error'; message: string };
