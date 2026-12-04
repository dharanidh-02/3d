/**
 * Task 6 Learning Paths: builds units, topics, activities and knowledge checks from compact
 * definitions. Lab activities take their name and description from the existing Robotics
 * Labs experiment, and topics that point at a Feature 5 topic take its sources, so nothing
 * is restated or duplicated.
 */

import type { MachineId, SourceReference } from '../../../knowledge/schemas/types';
import type { EvidenceLabel } from '../../../industry-map/schemas/explorer';
import { research } from '../../../industry-map/data/explorerSources';
import { EXPERIMENTS } from '../../../robotics-labs/data/index';
import { DASHBOARD_MODULES } from '../../../dashboard/registry';
import { LEARNING_TOPICS } from '../../data/topics';
import type { CompetencyLevelCode } from '../../schemas/types';
import type { KnowledgeQuestion, LearningUnitRecord, UnitActivityRecord, UnitActivityType, UnitAssessmentRecord, UnitTopicRecord } from '../types';

export const PASS_PERCENT = 80;

/** Research §5.1: example linear pathway and branch pathways. */
export const SRC_PATHWAY = research('§5.1', 50, 'finding', 'Example linear pathway (Robotics Engineer) and branch pathways');
/** Research §5.1: Foundation → Intermediate → Advanced → Professional skills table. */
export const SRC_LEVELS = research('§5.1', 49, 'finding', 'Foundation to Professional skill areas');
/** Research §5.2: Skill → Role → Responsibility → Practical task. */
export const SRC_TASKS = research('§5.2', 51, 'finding', 'Skill, role, responsibility and practical task');

export interface TopicDef {
    title: string;
    explanation: string;
    outcomes: string[];
    optional?: boolean;
    components?: string[];
    machines?: MachineId[];
    refs?: string[];
    experiments?: string[];
    /** Existing Feature 5 topic id holding the detailed content. */
    content?: string;
    sources?: SourceReference[];
}

export interface ActivityDef {
    kind: 'explore' | 'lab';
    type: UnitActivityType;
    name?: string;
    moduleId?: string;
    instructions?: string[];
    outcome?: string;
    experimentId?: string;
}

export type QuestionDef = [prompt: string, options: string[], correctIndex: number, explanation: string, source?: SourceReference];

export interface UnitDef {
    title: string;
    /** Research §5.1 step names. Empty means the unit is proposed, not in the research sequence. */
    steps: string[];
    level: CompetencyLevelCode;
    minutes: number;
    description: string;
    objectives: string[];
    topics: TopicDef[];
    activities: ActivityDef[];
    questions: QuestionDef[];
    competencies: string[];
    modules: string[];
    sourceModules?: string[];
    practicalAssessments?: string[];
    /** Recommended (not blocking) units from other tracks. */
    recommendedUnits?: string[];
}

export const t = (title: string, explanation: string, outcomes: string[], extra: Omit<TopicDef, 'title' | 'explanation' | 'outcomes'> = {}): TopicDef => ({ title, explanation, outcomes, ...extra });

/** A self-declared exploration activity in a module that is built today. */
export const explore = (type: UnitActivityType, moduleId: string, name: string, instructions: string[], outcome: string): ActivityDef => ({ kind: 'explore', type, moduleId, name, instructions, outcome });

/** A reference to an existing Robotics Labs experiment. */
export const lab = (experimentId: string, type: UnitActivityType): ActivityDef => ({ kind: 'lab', type, experimentId });

export const q = (prompt: string, options: string[], correctIndex: number, explanation: string, source?: SourceReference): QuestionDef => [prompt, options, correctIndex, explanation, source];

export interface BuiltTrack {
    units: LearningUnitRecord[];
    topics: UnitTopicRecord[];
    activities: UnitActivityRecord[];
    assessments: UnitAssessmentRecord[];
}

const uniq = <T>(xs: T[]): T[] => [...new Set(xs)];

function labModuleId(labId: string): string {
    const owner = DASHBOARD_MODULES.find((m) => m.progressSource.kind === 'labs' && m.progressSource.labIds.includes(labId));
    if (!owner) throw new Error(`No platform module owns lab "${labId}".`);
    return owner.id;
}

export function buildTrack(prefix: string, pathId: string, defs: UnitDef[]): BuiltTrack {
    const out: BuiltTrack = { units: [], topics: [], activities: [], assessments: [] };
    const unitId = (i: number) => `${prefix}-u${String(i + 1).padStart(2, '0')}`;

    defs.forEach((def, i) => {
        const id = unitId(i);
        const proposed = def.steps.length === 0;

        // A topic needs the nearest earlier REQUIRED topic, so skipping an optional topic never blocks.
        const previousRequired = (k: number): string[] => {
            for (let j = k - 1; j >= 0; j--) if (!def.topics[j].optional) return [`${id}-t${j + 1}`];
            return [];
        };
        const topics: UnitTopicRecord[] = def.topics.map((td, k) => {
            const content = td.content ? LEARNING_TOPICS.find((x) => x.id === td.content) : undefined;
            if (td.content && !content) throw new Error(`Unit ${id}: unknown Feature 5 topic "${td.content}".`);
            const sources = [...(td.sources ?? []), ...(content?.sources ?? [])];
            const evidence: EvidenceLabel = sources.length ? 'Verified' : 'Generic';
            return {
                id: `${id}-t${k + 1}`,
                unitId: id,
                title: td.title,
                explanation: td.explanation,
                learningOutcomes: td.outcomes,
                optional: td.optional ?? false,
                componentIds: td.components ?? [],
                machineIds: td.machines ?? [],
                referenceIds: td.refs ?? [],
                experimentIds: td.experiments ?? [],
                prerequisiteTopicIds: previousRequired(k),
                contentTopicId: td.content ?? null,
                evidence,
                sources,
            };
        });

        const activities: UnitActivityRecord[] = def.activities.map((ad, k) => {
            const aid = `${id}-a${k + 1}`;
            if (ad.kind === 'lab') {
                const exp = EXPERIMENTS.find((e) => e.id === ad.experimentId);
                if (!exp) throw new Error(`Unit ${id}: unknown experiment "${ad.experimentId}".`);
                return {
                    id: aid,
                    unitId: id,
                    name: exp.title,
                    description: exp.objective,
                    activityType: ad.type,
                    platformModuleId: labModuleId(exp.labId),
                    experimentId: exp.id,
                    required: false,
                    completionMode: 'lab-result',
                    prerequisites: [`Start the unit "${def.title}".`],
                    instructions: [`Run the existing Robotics Labs experiment "${exp.title}" and follow its procedure and safety checks.`],
                    expectedOutcomes: [exp.objective],
                    assessmentCriteria: ['Scored by the Robotics Labs assessment for this experiment.'],
                    completionRequirement: 'A passed attempt of the experiment in Robotics Labs. Optional for unit completion; it is the practical evidence for this unit.',
                };
            }
            return {
                id: aid,
                unitId: id,
                name: ad.name!,
                description: ad.outcome!,
                activityType: ad.type,
                platformModuleId: ad.moduleId!,
                experimentId: null,
                required: true,
                completionMode: 'self-declared',
                prerequisites: [`Start the unit "${def.title}".`],
                instructions: ad.instructions!,
                expectedOutcomes: [ad.outcome!],
                assessmentCriteria: ['You confirm you carried out every instruction. A confirmation is not competency evidence.'],
                completionRequirement: 'Confirm the activity after carrying it out. Required for unit completion.',
            };
        });

        const questions: KnowledgeQuestion[] = def.questions.map(([prompt, options, correctIndex, explanation, source], k) => ({
            id: `${id}-q${k + 1}`,
            prompt,
            options,
            correctIndex,
            explanation,
            evidence: source ? 'Verified' : 'Generic',
            sources: source ? [source] : [],
        }));

        const practicalExperimentIds = activities.filter((a) => a.experimentId).map((a) => a.experimentId!);
        const assessment: UnitAssessmentRecord = {
            id: `${id}-check`,
            unitId: id,
            title: `Knowledge check: ${def.title}`,
            kind: 'knowledge-check',
            questions,
            passPercent: PASS_PERCENT,
            competencyIds: def.competencies,
            practicalExperimentIds,
            practicalAssessmentIds: def.practicalAssessments ?? [],
        };

        const requiredTopicIds = topics.filter((x) => !x.optional).map((x) => x.id);
        const requiredActivityIds = activities.filter((a) => a.required).map((a) => a.id);
        const componentIds = uniq(topics.flatMap((x) => x.componentIds));
        const machineIds = uniq(topics.flatMap((x) => x.machineIds));

        out.units.push({
            id,
            pathId,
            title: def.title,
            description: def.description,
            learningObjectives: def.objectives,
            topicIds: topics.map((x) => x.id),
            // Each track is a linear sequence: a unit needs the unit before it.
            prerequisiteModuleIds: i === 0 ? [] : [unitId(i - 1)],
            optionalPrerequisiteModuleIds: def.recommendedUnits ?? [],
            requiredKnowledgeEntities: { machineIds, subsystemIds: [], componentIds },
            relatedMachineIds: machineIds,
            relatedComponentIds: componentIds,
            relatedWorkingPrinciples: [],
            activityIds: activities.map((a) => a.id),
            assessmentIds: [assessment.id],
            difficultyLevel: def.level,
            estimatedDurationMinutes: def.minutes,
            completionConditions: { requiredTopicIds, requiredActivityIds, requiredAssessmentIds: [assessment.id] },
            sources: proposed ? [] : [SRC_PATHWAY],
            sequence: i + 1,
            origin: proposed ? 'proposed' : 'research-sequence',
            researchSteps: def.steps,
            evidence: proposed ? 'Generic' : 'Verified',
            competencyIds: def.competencies,
            relatedPlatformModuleIds: uniq([...def.modules, ...activities.map((a) => a.platformModuleId)]),
            sourceModuleIds: def.sourceModules ?? [],
            referenceIds: uniq(topics.flatMap((x) => x.referenceIds)),
            completionCriteria: [
                `Study the ${requiredTopicIds.length} required topic(s).`,
                `Confirm the ${requiredActivityIds.length} required activit${requiredActivityIds.length === 1 ? 'y' : 'ies'}.`,
                `Pass the knowledge check with at least ${PASS_PERCENT} %.`,
            ],
        });
        out.topics.push(...topics);
        out.activities.push(...activities);
        out.assessments.push(assessment);
    });
    return out;
}
