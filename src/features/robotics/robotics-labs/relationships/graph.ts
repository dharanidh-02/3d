/**
 * Feature 6: relationship graph for labs and experiments (static catalogue only).
 */

import type { LabEntityKind, LabRelationshipEdge, LabRelationshipType, RoboticsLabsDataset } from '../schemas/types';
import { DEFAULT_ROBOTICS_LABS_DATASET } from '../data/index';

export function buildLabRelationships(dataset: RoboticsLabsDataset = DEFAULT_ROBOTICS_LABS_DATASET): LabRelationshipEdge[] {
    const edges: LabRelationshipEdge[] = [];
    const seen = new Set<string>();
    const add = (type: LabRelationshipType, fromKind: LabEntityKind, fromId: string, toKind: LabEntityKind, toId: string) => {
        const id = `${type}:${fromId}->${toId}`;
        if (seen.has(id)) return;
        seen.add(id);
        edges.push({ id, type, fromKind, fromId, toKind, toId });
    };
    for (const l of dataset.labs) {
        l.industryIds.forEach((i) => add('LAB_SERVES_INDUSTRY', 'lab', l.id, 'industry', i));
        l.domainIds.forEach((d) => add('LAB_IN_DOMAIN', 'lab', l.id, 'domain', d));
        l.machineIds.forEach((m) => add('LAB_USES_MACHINE', 'lab', l.id, 'machine', m));
        l.componentIds.forEach((c) => add('LAB_USES_COMPONENT', 'lab', l.id, 'component', c));
        l.experimentIds.forEach((e) => add('LAB_HAS_EXPERIMENT', 'lab', l.id, 'experiment', e));
        l.relatedLearningPathIds.forEach((p) => add('LAB_SUPPORTS_PATH', 'lab', l.id, 'learning-path', p));
    }
    const calcById = new Map(dataset.calculations.map((c) => [c.id, c]));
    for (const e of dataset.experiments) {
        e.machineIds.forEach((m) => add('EXPERIMENT_USES_MACHINE', 'experiment', e.id, 'machine', m));
        e.componentIds.forEach((c) => add('EXPERIMENT_USES_COMPONENT', 'experiment', e.id, 'component', c));
        e.internalPartIds.forEach((p) => add('EXPERIMENT_USES_INTERNAL_PART', 'experiment', e.id, 'internal-part', p));
        e.failureIds.forEach((f) => add('EXPERIMENT_COVERS_FAILURE', 'experiment', e.id, 'failure', f));
        e.componentFailureIds.forEach((f) => add('EXPERIMENT_COVERS_COMPONENT_FAILURE', 'experiment', e.id, 'component-failure', f));
        for (const u of [...e.inputParameters, ...e.outputParameters]) add('EXPERIMENT_USES_PARAMETER', 'experiment', e.id, 'parameter', u.parameterId);
        for (const c of e.calculations) if (calcById.has(c.calculationId)) add('EXPERIMENT_USES_CALCULATION', 'experiment', e.id, 'calculation', c.calculationId);
        add('EXPERIMENT_ASSESSED_BY', 'experiment', e.id, 'assessment-criterion', e.assessmentProfileId);
        e.learning.learningModuleIds.forEach((m) => add('EXPERIMENT_PRACTISES_MODULE', 'experiment', e.id, 'learning-module', m));
        e.learning.fulfilsActivityIds.forEach((a) => add('EXPERIMENT_FULFILS_ACTIVITY', 'experiment', e.id, 'learning-activity', a));
        e.learning.evidenceForAssessmentIds.forEach((a) => add('EXPERIMENT_EVIDENCES_ASSESSMENT', 'experiment', e.id, 'assessment-mapping', a));
        if (e.troubleshootingExerciseId) add('EXPERIMENT_HAS_TROUBLESHOOTING', 'experiment', e.id, 'troubleshooting-exercise', e.troubleshootingExerciseId);
        e.prerequisites.experimentIds.forEach((p) => add('EXPERIMENT_REQUIRES_EXPERIMENT', 'experiment', e.id, 'experiment', p));
        e.prerequisites.learningModuleIds.forEach((m) => add('EXPERIMENT_REQUIRES_MODULE', 'experiment', e.id, 'learning-module', m));
        e.competencies.forEach((c) => add('EXPERIMENT_DEVELOPS_SKILL', 'experiment', e.id, 'career-skill', c.careerSkillId));
    }
    for (const t of dataset.troubleshootingExercises) {
        [...t.knowledgeLinks.failureIds].forEach((f) => add('TROUBLESHOOTING_LINKS_FAILURE', 'troubleshooting-exercise', t.id, 'failure', f));
        t.knowledgeLinks.componentFailureIds.forEach((f) => add('TROUBLESHOOTING_LINKS_FAILURE', 'troubleshooting-exercise', t.id, 'component-failure', f));
        t.knowledgeLinks.machineFailureMappingIds.forEach((m) => add('TROUBLESHOOTING_LINKS_MACHINE_FAILURE', 'troubleshooting-exercise', t.id, 'machine-failure-mapping', m));
    }
    return edges;
}

export const LAB_RELATIONSHIPS: LabRelationshipEdge[] = buildLabRelationships();

export function getLabRelationshipsForEntity(entityId: string, edges: LabRelationshipEdge[] = LAB_RELATIONSHIPS): LabRelationshipEdge[] {
    return edges.filter((e) => e.fromId === entityId || e.toId === entityId);
}
