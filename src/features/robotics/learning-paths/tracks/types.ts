/**
 * Task 6 Learning Paths: the five role tracks of the Timeline Plan.
 *
 * A track IS a Feature 5 LearningPathRecord and a unit IS a Feature 5 LearningModuleRecord
 * (with extra fields), so the existing prerequisite engine, completion rules, learner
 * progress record and Dashboard work on them unchanged. Nothing here re-implements them.
 */

import type { SourceReference, MachineId } from '../../knowledge/schemas/types';
import type { EvidenceLabel } from '../../industry-map/schemas/explorer';
import type { AssessmentResultRecord, CompetencyLevelCode, LearnerProgressRecord, LearningModuleRecord, LearningPathRecord } from '../schemas/types';

export type TrackCategory = 'robotics-engineer' | 'automation' | 'perception' | 'physical-ai' | 'technician';

/** research-sequence: the step is named in research §5.1. proposed: added by the curriculum, not in the research sequence. */
export type CurriculumOrigin = 'research-sequence' | 'proposed';

export type AvailabilityStatus = 'available' | 'coming-soon';

export interface LearningTrackRecord extends LearningPathRecord {
    trackCategory: TrackCategory;
    /** The pathway exactly as the research states it. */
    researchPathway: string;
    availability: AvailabilityStatus;
    /** Evidence for the unit ORDER of this track. */
    sequenceEvidence: EvidenceLabel;
    sequenceNote: string;
    competencyIds: string[];
    /** Deterministic order used when suggesting another track. */
    suggestedNextTrackIds: string[];
}

export interface LearningUnitRecord extends LearningModuleRecord {
    sequence: number;
    origin: CurriculumOrigin;
    /** Research §5.1 step names this unit covers (empty for proposed units). */
    researchSteps: string[];
    evidence: EvidenceLabel;
    competencyIds: string[];
    /** Dashboard registry module ids this unit links to. */
    relatedPlatformModuleIds: string[];
    /** Existing Feature 5 modules whose content this unit draws on. */
    sourceModuleIds: string[];
    referenceIds: string[];
    completionCriteria: string[];
}

export interface UnitTopicRecord {
    id: string;
    unitId: string;
    title: string;
    explanation: string;
    learningOutcomes: string[];
    optional: boolean;
    componentIds: string[];
    machineIds: MachineId[];
    /** Reference Library ids. */
    referenceIds: string[];
    experimentIds: string[];
    prerequisiteTopicIds: string[];
    /** Existing Feature 5 topic holding the detailed content, when one exists. */
    contentTopicId: string | null;
    evidence: EvidenceLabel;
    sources: SourceReference[];
}

export type UnitActivityType =
    | 'knowledge-exploration'
    | 'component-identification'
    | 'product-teardown-exploration'
    | 'engineering-calculation'
    | 'kinematics-exercise'
    | 'plc-programming-exercise'
    | 'sensor-experiment'
    | 'machine-operation-exercise'
    | 'safety-exercise'
    | 'fault-diagnosis'
    | 'simulation-activity'
    | 'physical-ai-experiment';

/**
 * self-declared: the learner confirms the activity. It counts toward unit completion but is
 *   never competency evidence.
 * lab-result: completed only by a passed Robotics Labs experiment (existing Feature 6 record).
 */
export type ActivityCompletionMode = 'self-declared' | 'lab-result';

export interface UnitActivityRecord {
    id: string;
    unitId: string;
    name: string;
    description: string;
    activityType: UnitActivityType;
    /** Dashboard registry module the activity happens in. */
    platformModuleId: string;
    /** Existing Robotics Labs experiment (never duplicated here). */
    experimentId: string | null;
    required: boolean;
    completionMode: ActivityCompletionMode;
    prerequisites: string[];
    instructions: string[];
    expectedOutcomes: string[];
    assessmentCriteria: string[];
    completionRequirement: string;
}

export interface KnowledgeQuestion {
    id: string;
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    evidence: EvidenceLabel;
    sources: SourceReference[];
}

export interface UnitAssessmentRecord {
    id: string;
    unitId: string;
    title: string;
    kind: 'knowledge-check';
    questions: KnowledgeQuestion[];
    passPercent: number;
    competencyIds: string[];
    /** Practical assessment: existing lab experiments, scored by the Robotics Labs assessment engine. */
    practicalExperimentIds: string[];
    /** Existing Feature 5 assessment mappings that describe the practical criteria. */
    practicalAssessmentIds: string[];
}

export interface CompetencyRecord {
    id: string;
    name: string;
    description: string;
    /** Existing Industry Map career skill ids. */
    careerSkillIds: string[];
}

export interface LearningTracksDataset {
    tracks: LearningTrackRecord[];
    units: LearningUnitRecord[];
    topics: UnitTopicRecord[];
    activities: UnitActivityRecord[];
    assessments: UnitAssessmentRecord[];
    competencies: CompetencyRecord[];
}

/* ---------------- Learner state ---------------- */

export type LearningEventKind = 'enrolled' | 'active-path-set' | 'unit-started' | 'topic-completed' | 'activity-completed' | 'assessment-attempt' | 'unit-completed' | 'path-completed';

export interface LearningEvent {
    at: string;
    kind: LearningEventKind;
    pathId: string;
    unitId?: string;
    itemId?: string;
    detail: string;
}

/** One learner's learning state. Records use the existing Feature 5 LearnerProgressRecord. */
export interface LearnerLearningState {
    learnerId: string;
    activePathId: string | null;
    records: LearnerProgressRecord[];
    /** Units the learner explicitly started. */
    startedUnitIds: string[];
    /** Append-only. Never rewritten when the curriculum changes. */
    history: LearningEvent[];
}

export type UnitStatus = 'completed' | 'in-progress' | 'available' | 'locked';

export interface UnitProgressView {
    unit: LearningUnitRecord;
    status: UnitStatus;
    reason: string;
    missingPrerequisiteIds: string[];
    topicsDone: number;
    topicsRequired: number;
    activitiesDone: number;
    activitiesRequired: number;
    assessmentPassed: boolean;
    bestScorePercent: number | null;
    attempts: number;
    missingRequirements: string[];
}

export interface PathProgressView {
    pathId: string;
    enrolled: boolean;
    active: boolean;
    completionPercent: number;
    completedUnits: number;
    inProgressUnits: number;
    availableUnits: number;
    lockedUnits: number;
    remainingUnits: number;
    totalUnits: number;
    completedTopics: number;
    completedActivities: number;
    totalActivities: number;
    assessmentsPassed: number;
    /** Sum of the ESTIMATED minutes of completed units. Time is not measured. */
    estimatedMinutesCompleted: number;
    lastActivityDate: string | null;
    status: LearnerProgressRecord['status'] | 'Not Enrolled';
}

export type CompetencyStatus = 'Not evidenced' | 'Developing' | 'Demonstrated';

export interface CompetencyProgress {
    competency: CompetencyRecord;
    status: CompetencyStatus;
    /** Units whose knowledge check the learner passed. */
    knowledgeEvidenceUnitIds: string[];
    /** Passed lab experiments mapped to this competency. */
    practicalEvidenceExperimentIds: string[];
    mappedUnitIds: string[];
    note: string;
}

export interface LearningRecommendation {
    kind: 'continue-unit' | 'next-unit' | 'prerequisite-unit' | 'practical-activity' | 'supplementary' | 'new-path' | 'enrol' | 'all-complete';
    activityTitle: string;
    pathId: string | null;
    pathTitle: string | null;
    unitId: string | null;
    unitTitle: string | null;
    reason: string;
    prerequisitesMet: boolean;
    prerequisiteStatus: string;
    estimatedMinutes: number | null;
    difficulty: CompetencyLevelCode | null;
    /** Sector-relative route that exists today. */
    href: string;
}

export interface AssessmentAttemptResult {
    result: AssessmentResultRecord;
    correct: number;
    total: number;
    perQuestion: { questionId: string; correct: boolean; explanation: string }[];
}

export const SIMULATION_DISCLAIMER = 'Demonstrated in simulation. Not a licence or authorisation.';
