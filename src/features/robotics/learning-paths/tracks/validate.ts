/**
 * Task 6 Learning Paths: referential integrity and content validation of the tracks.
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { INDUSTRY_ROLES } from '../../industry-map/data/roles';
import { CAREER_SKILLS } from '../../industry-map/data/skills';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { getReferenceById } from '../../reference-library/queries/retrieval';
import { EXPERIMENTS } from '../../robotics-labs/data/index';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import type { DashboardModuleDefinition } from '../../dashboard/types';
import { ASSESSMENT_MAPPINGS } from '../data/assessments';
import { LEARNING_MODULES } from '../data/modules';
import { detectCircularDependencies } from '../prerequisites/engine';
import { DEFAULT_LEARNING_TRACKS_DATASET } from './data/tracks';
import type { LearningTracksDataset } from './types';

export interface TrackIssue {
    code: string;
    entityId: string;
    message: string;
}

export interface TracksValidationReport {
    valid: boolean;
    totals: { tracks: number; units: number; topics: number; activities: number; assessments: number; questions: number; competencies: number; proposedUnits: number };
    circularDependencies: string[][];
    errors: TrackIssue[];
}

/** Cycles in topic prerequisites (depth-first search). */
export function detectTopicCycles(topics: { id: string; prerequisiteTopicIds: string[] }[]): string[][] {
    const byId = new Map(topics.map((t) => [t.id, t]));
    const state = new Map<string, 1 | 2>();
    const cycles: string[][] = [];
    const visit = (id: string, stack: string[]) => {
        if (state.get(id) === 2) return;
        if (state.get(id) === 1) {
            cycles.push([...stack.slice(stack.indexOf(id)), id]);
            return;
        }
        state.set(id, 1);
        for (const p of byId.get(id)?.prerequisiteTopicIds ?? []) if (byId.has(p)) visit(p, [...stack, id]);
        state.set(id, 2);
    };
    for (const t of topics) visit(t.id, []);
    return cycles;
}

export function validateLearningTracks(ds: LearningTracksDataset = DEFAULT_LEARNING_TRACKS_DATASET, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): TracksValidationReport {
    const errors: TrackIssue[] = [];
    const err = (code: string, entityId: string, message: string) => errors.push({ code, entityId, message });

    const duplicates = (ids: string[], kind: string) => {
        const seen = new Set<string>();
        for (const id of ids) {
            if (seen.has(id)) err('DUPLICATE_ID', id, `Duplicate ${kind} id.`);
            seen.add(id);
        }
        return seen;
    };
    const trackIds = duplicates(ds.tracks.map((t) => t.id), 'track');
    const unitIds = duplicates(ds.units.map((u) => u.id), 'unit');
    const topicIds = duplicates(ds.topics.map((t) => t.id), 'topic');
    const activityIds = duplicates(ds.activities.map((a) => a.id), 'activity');
    const assessmentIds = duplicates(ds.assessments.map((a) => a.id), 'assessment');
    const competencyIds = duplicates(ds.competencies.map((c) => c.id), 'competency');
    duplicates(ds.assessments.flatMap((a) => a.questions.map((q) => q.id)), 'question');

    const knowledge = DEFAULT_KNOWLEDGE_DATASET;
    const machines = new Set<string>(knowledge.machines.map((m) => m.id));
    const industries = new Set(knowledge.industries.map((i) => i.id));
    const domains = new Set(knowledge.domains.map((d) => d.id));
    const roles = new Set(INDUSTRY_ROLES.map((r) => r.id));
    const skills = new Set(CAREER_SKILLS.map((s) => s.id));
    const components = new Set(DEFAULT_PARTS_EXPLORER_DATASET.components.map((c) => c.id));
    const experiments = new Set(EXPERIMENTS.map((e) => e.id));
    const f5Modules = new Set(LEARNING_MODULES.map((m) => m.id));
    const f5Assessments = new Set(ASSESSMENT_MAPPINGS.map((a) => a.id));
    const modules = new Map(registry.map((m) => [m.id, m]));

    for (const t of ds.tracks) {
        if (!t.title.trim() || !t.description.trim() || !t.targetLearner.trim()) err('INCOMPLETE', t.id, 'Title, description and target learner are required.');
        if (!t.moduleIds.length) err('EMPTY_PATH', t.id, 'A path needs at least one unit.');
        if (!t.sources.length) err('MISSING_SOURCES', t.id, 'A path needs a source reference.');
        if (!t.learningObjectives.length) err('INCOMPLETE', t.id, 'Learning objectives are required.');
        for (const id of t.moduleIds) if (ds.units.find((u) => u.id === id)?.pathId !== t.id) err('MISSING_REFERENCE', t.id, `Unit "${id}" is not a unit of this path.`);
        for (const id of t.prerequisitePathIds) if (!trackIds.has(id) || id === t.id) err('MISSING_REFERENCE', t.id, `Invalid prerequisite path "${id}".`);
        for (const id of t.suggestedNextTrackIds) if (!trackIds.has(id) || id === t.id) err('MISSING_REFERENCE', t.id, `Invalid suggested path "${id}".`);
        for (const id of t.roleIds) if (!roles.has(id)) err('MISSING_REFERENCE', t.id, `Unknown role "${id}".`);
        for (const id of t.industryIds) if (!industries.has(id)) err('MISSING_REFERENCE', t.id, `Unknown industry "${id}".`);
        for (const id of t.domainIds) if (!domains.has(id)) err('MISSING_REFERENCE', t.id, `Unknown domain "${id}".`);
        for (const id of t.competencyIds) if (!competencyIds.has(id)) err('MISSING_REFERENCE', t.id, `Unknown competency "${id}".`);
    }

    for (const u of ds.units) {
        if (!trackIds.has(u.pathId)) err('MISSING_REFERENCE', u.id, `Unknown path "${u.pathId}".`);
        if (!u.title.trim() || !u.description.trim() || !u.learningObjectives.length) err('INCOMPLETE', u.id, 'Title, description and objectives are required.');
        if (u.estimatedDurationMinutes <= 0) err('INCOMPLETE', u.id, 'Estimated duration is required.');
        for (const id of [...u.prerequisiteModuleIds, ...(u.optionalPrerequisiteModuleIds ?? [])]) {
            if (!unitIds.has(id)) err('MISSING_REFERENCE', u.id, `Prerequisite unit "${id}" does not exist.`);
            if (id === u.id) err('SELF_PREREQUISITE', u.id, 'A unit cannot require itself.');
        }
        if (!u.topicIds.length) err('NO_TOPICS', u.id, 'A unit needs at least one topic.');
        for (const id of u.topicIds) if (!topicIds.has(id)) err('MISSING_REFERENCE', u.id, `Unknown topic "${id}".`);
        for (const id of u.activityIds) if (!activityIds.has(id)) err('MISSING_REFERENCE', u.id, `Unknown activity "${id}".`);
        for (const id of u.assessmentIds) if (!assessmentIds.has(id)) err('MISSING_REFERENCE', u.id, `Unknown assessment "${id}".`);
        if (!u.completionConditions.requiredTopicIds.length || !u.completionConditions.requiredAssessmentIds.length) err('NO_COMPLETION_CRITERIA', u.id, 'A unit needs required topics and a required assessment.');
        for (const id of u.completionConditions.requiredTopicIds) if (!u.topicIds.includes(id)) err('MISSING_REFERENCE', u.id, `Required topic "${id}" is not a topic of the unit.`);
        for (const id of u.completionConditions.requiredActivityIds) if (!u.activityIds.includes(id)) err('MISSING_REFERENCE', u.id, `Required activity "${id}" is not an activity of the unit.`);
        for (const id of u.competencyIds) if (!competencyIds.has(id)) err('MISSING_REFERENCE', u.id, `Unknown competency "${id}".`);
        if (!u.competencyIds.length) err('NO_COMPETENCY', u.id, 'A unit must map to at least one competency.');
        for (const id of u.relatedPlatformModuleIds) if (!modules.has(id)) err('MISSING_REFERENCE', u.id, `Unknown platform module "${id}".`);
        for (const id of u.sourceModuleIds) if (!f5Modules.has(id)) err('MISSING_REFERENCE', u.id, `Unknown Feature 5 module "${id}".`);
        for (const id of u.relatedComponentIds) if (!components.has(id)) err('MISSING_REFERENCE', u.id, `Unknown component "${id}".`);
        for (const id of u.relatedMachineIds) if (!machines.has(id)) err('MISSING_REFERENCE', u.id, `Unknown machine "${id}".`);
        if (u.origin === 'research-sequence' && (!u.researchSteps.length || !u.sources.length || u.evidence !== 'Verified')) err('EVIDENCE', u.id, 'A research-sequence unit needs its research steps and a source.');
        if (u.origin === 'proposed' && (u.researchSteps.length || u.evidence === 'Verified')) err('EVIDENCE', u.id, 'A proposed unit must not be labelled as research-derived.');
    }

    for (const t of ds.topics) {
        if (!unitIds.has(t.unitId)) err('MISSING_REFERENCE', t.id, `Unknown unit "${t.unitId}".`);
        if (!t.title.trim() || !t.explanation.trim() || !t.learningOutcomes.length) err('INCOMPLETE', t.id, 'Title, explanation and outcomes are required.');
        for (const id of t.componentIds) if (!components.has(id)) err('MISSING_REFERENCE', t.id, `Unknown component "${id}".`);
        for (const id of t.machineIds) if (!machines.has(id)) err('MISSING_REFERENCE', t.id, `Unknown machine "${id}".`);
        for (const id of t.referenceIds) if (!getReferenceById(id)) err('MISSING_REFERENCE', t.id, `Unknown reference "${id}".`);
        for (const id of t.experimentIds) if (!experiments.has(id)) err('MISSING_REFERENCE', t.id, `Unknown experiment "${id}".`);
        for (const id of t.prerequisiteTopicIds) if (ds.topics.find((x) => x.id === id)?.unitId !== t.unitId) err('MISSING_REFERENCE', t.id, `Prerequisite topic "${id}" is not in the same unit.`);
        if ((t.evidence === 'Verified') !== t.sources.length > 0) err('EVIDENCE', t.id, 'Verified topics need sources; topics without sources must be Generic.');
        for (const s of t.sources) if (!s.documentName || !s.section) err('EVIDENCE', t.id, 'A source needs a document and section.');
    }

    for (const a of ds.activities) {
        if (!unitIds.has(a.unitId)) err('MISSING_REFERENCE', a.id, `Unknown unit "${a.unitId}".`);
        const mod = modules.get(a.platformModuleId);
        if (!mod) err('MISSING_REFERENCE', a.id, `Unknown platform module "${a.platformModuleId}".`);
        if (!a.name.trim() || !a.instructions.length || !a.expectedOutcomes.length) err('INCOMPLETE', a.id, 'Name, instructions and expected outcome are required.');
        if (a.completionMode === 'lab-result') {
            if (!a.experimentId || !experiments.has(a.experimentId)) err('MISSING_REFERENCE', a.id, `Unknown experiment "${a.experimentId}".`);
            if (a.required) err('UNREACHABLE_REQUIREMENT', a.id, 'A lab activity cannot be required while it can only be completed by a lab result.');
        } else {
            // A required self-declared activity must be possible today.
            if (mod && (mod.implementation !== 'built' || !mod.href)) err('UNREACHABLE_REQUIREMENT', a.id, `Required activity points at "${mod.name}", which is not built.`);
        }
    }

    for (const a of ds.assessments) {
        if (!unitIds.has(a.unitId)) err('MISSING_REFERENCE', a.id, `Unknown unit "${a.unitId}".`);
        if (a.questions.length < 3) err('TOO_FEW_QUESTIONS', a.id, 'A knowledge check needs at least three questions.');
        if (a.passPercent <= 0 || a.passPercent > 100) err('INVALID_PASS_MARK', a.id, 'Pass mark must be between 1 and 100.');
        for (const id of a.competencyIds) if (!competencyIds.has(id)) err('MISSING_REFERENCE', a.id, `Unknown competency "${id}".`);
        for (const id of a.practicalExperimentIds) if (!experiments.has(id)) err('MISSING_REFERENCE', a.id, `Unknown experiment "${id}".`);
        for (const id of a.practicalAssessmentIds) if (!f5Assessments.has(id)) err('MISSING_REFERENCE', a.id, `Unknown Feature 5 assessment "${id}".`);
        for (const q of a.questions) {
            if (!q.prompt.trim() || !q.explanation.trim()) err('INCOMPLETE', q.id, 'Prompt and explanation are required.');
            if (q.options.length !== 4 || new Set(q.options).size !== 4) err('INVALID_OPTIONS', q.id, 'A question needs four distinct options.');
            if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= q.options.length) err('INVALID_ANSWER', q.id, 'The correct answer must be one of the options.');
            if ((q.evidence === 'Verified') !== q.sources.length > 0) err('EVIDENCE', q.id, 'Verified questions need a source.');
            if (/\d/.test(q.prompt) && /\b\d+(\.\d+)?\s?(N|m|V|A|W|kg|bar|rpm|mm)\b/.test(q.prompt) && !q.prompt.startsWith('Practice simulation:')) err('UNLABELLED_NUMBER', q.id, 'A question with invented values must start with "Practice simulation:".');
        }
    }

    for (const c of ds.competencies) for (const id of c.careerSkillIds) if (!skills.has(id)) err('MISSING_REFERENCE', c.id, `Unknown career skill "${id}".`);
    for (const c of ds.competencies) if (!ds.units.some((u) => u.competencyIds.includes(c.id))) err('UNUSED_COMPETENCY', c.id, 'No unit maps to this competency.');

    const circularDependencies = [...detectCircularDependencies(ds.units), ...detectTopicCycles(ds.topics)];
    for (const cycle of circularDependencies) err('CIRCULAR_DEPENDENCY', cycle[0], `Circular dependency: ${cycle.join(' -> ')}.`);

    return {
        valid: errors.length === 0,
        totals: {
            tracks: ds.tracks.length,
            units: ds.units.length,
            topics: ds.topics.length,
            activities: ds.activities.length,
            assessments: ds.assessments.length,
            questions: ds.assessments.reduce((s, a) => s + a.questions.length, 0),
            competencies: ds.competencies.length,
            proposedUnits: ds.units.filter((u) => u.origin === 'proposed').length,
        },
        circularDependencies,
        errors,
    };
}
