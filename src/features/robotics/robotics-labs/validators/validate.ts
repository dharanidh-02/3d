/**
 * Feature 6: referential integrity and consistency validation against Features 1–5.
 */

import type { LabsValidationIssue, LabsValidationReport, RoboticsLabsDataset } from '../schemas/types';
import { DEFAULT_ROBOTICS_LABS_DATASET } from '../data/index';
import { FORMULAS } from '../engineering/formulas';
import { validateParameterValue } from '../engineering/engine';
import { validateAssessmentProfile } from '../assessment/engine';
import { buildLabRelationships } from '../relationships/graph';
import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { PartsExplorerDataset } from '../../parts-explorer/schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import type { ProductTeardownsDataset } from '../../product-teardowns/schemas/types';
import { DEFAULT_PRODUCT_TEARDOWNS_DATASET } from '../../product-teardowns/queries/retrieval';
import type { LearningPathsDataset } from '../../learning-paths/schemas/types';
import { DEFAULT_LEARNING_PATHS_DATASET } from '../../learning-paths/queries/retrieval';
import type { IndustryMapDataset } from '../../industry-map/schemas/types';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../../industry-map/relationships/engine';

export function validateRoboticsLabs(
    dataset: RoboticsLabsDataset = DEFAULT_ROBOTICS_LABS_DATASET,
    kd: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    pd: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET,
    td: ProductTeardownsDataset = DEFAULT_PRODUCT_TEARDOWNS_DATASET,
    lp: LearningPathsDataset = DEFAULT_LEARNING_PATHS_DATASET,
    im: IndustryMapDataset = DEFAULT_INDUSTRY_MAP_DATASET
): LabsValidationReport {
    const errors: LabsValidationIssue[] = [];
    const warnings: LabsValidationIssue[] = [];
    const missingReferences: LabsValidationIssue[] = [];
    const duplicateIds: LabsValidationIssue[] = [];
    const orphans: LabsValidationIssue[] = [];

    const err = (code: string, entityType: string, entityId: string, message: string) => {
        const issue: LabsValidationIssue = { severity: 'error', code, entityType, entityId, message };
        errors.push(issue);
        if (code === 'MISSING_REFERENCE') missingReferences.push(issue);
        if (code === 'DUPLICATE_ID') duplicateIds.push(issue);
        if (code === 'ORPHAN') orphans.push(issue);
    };
    const warn = (code: string, entityType: string, entityId: string, message: string) => warnings.push({ severity: 'warning', code, entityType, entityId, message });

    const unique = <T extends { id: string }>(type: string, items: T[]) => {
        const s = new Set<string>();
        for (const i of items) {
            if (!i.id?.trim()) err('MISSING_REQUIRED_FIELD', type, i.id, `${type} has an empty id.`);
            if (s.has(i.id)) err('DUPLICATE_ID', type, i.id, `Duplicate ${type} id "${i.id}".`);
            s.add(i.id);
        }
        return s;
    };

    const labIds = unique('lab', dataset.labs);
    const expIds = unique('experiment', dataset.experiments);
    const paramIds = unique('parameter', dataset.parameters);
    unique('calculation', dataset.calculations);
    const tsxIds = unique('troubleshooting-exercise', dataset.troubleshootingExercises);
    const profIds = unique('assessment-profile', dataset.assessmentProfiles);

    const industries = new Set(kd.industries.map((x) => x.id));
    const domains = new Set(kd.domains.map((x) => x.id));
    const machines = new Set<string>(kd.machines.map((x) => x.id));
    const components = new Set(pd.components.map((x) => x.id));
    const internalParts = new Map(pd.internalParts.map((x) => [x.id, x]));
    const f1Failures = new Set(kd.failures.map((x) => x.id));
    const f3Failures = new Set(pd.failures.map((x) => x.id));
    const f4Mappings = new Set(td.failureMappings.map((x) => x.id));
    const f3Params = new Set(pd.parameters.map((x) => x.id));
    const paths = new Set(lp.paths.map((x) => x.id));
    const modules = new Set(lp.modules.map((x) => x.id));
    const topicModule = new Map(lp.topics.map((t) => [t.id, t.moduleId]));
    const activityModule = new Map(lp.activities.map((a) => [a.id, topicModule.get(a.topicId)]));
    const assessmentModule = new Map(lp.assessments.map((a) => [a.id, a.moduleId]));
    const skills = new Set(im.skills.map((s) => s.id));
    const calcById = new Map(dataset.calculations.map((c) => [c.id, c]));
    const paramById = new Map(dataset.parameters.map((p) => [p.id, p]));

    const ref = (ok: boolean, type: string, id: string, what: string) => {
        if (!ok) err('MISSING_REFERENCE', type, id, `${type} "${id}" references unknown ${what}.`);
    };

    /* Parameters */
    for (const p of dataset.parameters) {
        p.relatedComponentIds.forEach((c) => ref(components.has(c), 'parameter', p.id, `component "${c}"`));
        if (p.partsExplorerParameterId) ref(f3Params.has(p.partsExplorerParameterId), 'parameter', p.id, `Feature 3 parameter "${p.partsExplorerParameterId}"`);
        if (p.min !== undefined && p.max !== undefined && p.min > p.max) err('INVALID_RANGE', 'parameter', p.id, 'min > max.');
        if (p.defaultValue !== undefined && validateParameterValue(p, p.defaultValue).length) err('INVALID_DEFAULT', 'parameter', p.id, 'Default value violates its own rules.');
        if (p.valueBasis === 'configurable' && p.defaultValue !== undefined) err('CONFIGURABLE_HAS_DEFAULT', 'parameter', p.id, 'Configurable (model-specific) parameters must not carry a default.');
    }

    /* Calculations */
    for (const c of dataset.calculations) {
        const f = FORMULAS[c.formulaKey];
        if (!f) err('MISSING_REFERENCE', 'calculation', c.id, `Unknown formula "${c.formulaKey}".`);
        else if (f.arity !== c.inputParameterIds.length) err('ARITY_MISMATCH', 'calculation', c.id, `Formula expects ${f.arity} inputs.`);
        [...c.inputParameterIds, c.outputParameterId].forEach((pid) => ref(paramIds.has(pid), 'calculation', c.id, `parameter "${pid}"`));
        const out = paramById.get(c.outputParameterId);
        if (out && out.classification === 'input') err('INVALID_OUTPUT', 'calculation', c.id, `Output "${out.id}" is classified input-only.`);
    }

    /* Labs */
    for (const l of dataset.labs) {
        l.industryIds.forEach((i) => ref(industries.has(i), 'lab', l.id, `industry "${i}"`));
        l.domainIds.forEach((d) => ref(domains.has(d), 'lab', l.id, `domain "${d}"`));
        l.machineIds.forEach((m) => ref(machines.has(m), 'lab', l.id, `machine "${m}"`));
        l.componentIds.forEach((c) => ref(components.has(c), 'lab', l.id, `component "${c}"`));
        l.prerequisiteModuleIds.forEach((m) => ref(modules.has(m), 'lab', l.id, `learning module "${m}"`));
        l.relatedLearningPathIds.forEach((p) => ref(paths.has(p), 'lab', l.id, `learning path "${p}"`));
        if (l.experimentIds.length === 0) err('ORPHAN', 'lab', l.id, 'Lab has no experiments.');
        if (!l.sources.length) err('MISSING_SOURCES', 'lab', l.id, 'Lab must cite sources.');
        if (l.verificationStatus === 'research-verified' && l.implementationStatus.route === 'no-route') warn('VERIFIED_WITHOUT_ROUTE', 'lab', l.id, 'Research-verified lab has no route.');
    }

    /* Troubleshooting */
    const usedTsx = new Set(dataset.experiments.map((e) => e.troubleshootingExerciseId).filter(Boolean));
    for (const t of dataset.troubleshootingExercises) {
        t.machineIds.forEach((m) => ref(machines.has(m), 'troubleshooting-exercise', t.id, `machine "${m}"`));
        t.componentIds.forEach((c) => ref(components.has(c), 'troubleshooting-exercise', t.id, `component "${c}"`));
        t.knowledgeLinks.failureIds.forEach((f) => ref(f1Failures.has(f), 'troubleshooting-exercise', t.id, `Feature 1 failure "${f}"`));
        t.knowledgeLinks.componentFailureIds.forEach((f) => ref(f3Failures.has(f), 'troubleshooting-exercise', t.id, `Feature 3 failure "${f}"`));
        t.knowledgeLinks.machineFailureMappingIds.forEach((f) => ref(f4Mappings.has(f), 'troubleshooting-exercise', t.id, `Feature 4 mapping "${f}"`));
        t.relevantParameterIds.forEach((p) => ref(paramIds.has(p), 'troubleshooting-exercise', t.id, `parameter "${p}"`));
        t.diagnosticSteps.forEach((s) => s.relevantParameterIds.forEach((p) => ref(paramIds.has(p), 'troubleshooting-exercise', t.id, `parameter "${p}"`)));
        const roots = t.candidateCauses.filter((c) => c.isRootCause).length;
        if (roots !== 1) err('ROOT_CAUSE_COUNT', 'troubleshooting-exercise', t.id, `Exactly one root cause required (found ${roots}).`);
        t.justifiedPartReplacements.forEach((p) => {
            if (!t.replaceableParts.includes(p)) err('MISSING_REFERENCE', 'troubleshooting-exercise', t.id, `Justified part "${p}" not in replaceable parts.`);
        });
        const linked = t.knowledgeLinks.failureIds.length + t.knowledgeLinks.componentFailureIds.length + t.knowledgeLinks.machineFailureMappingIds.length;
        if (t.evidence === 'confirmed-knowledge' && linked === 0) err('UNSUPPORTED_CONFIRMATION', 'troubleshooting-exercise', t.id, 'Confirmed exercise must link verified failure knowledge.');
        if (!usedTsx.has(t.id)) err('ORPHAN', 'troubleshooting-exercise', t.id, 'Exercise is not used by any experiment.');
    }

    /* Assessment profiles */
    for (const p of dataset.assessmentProfiles) validateAssessmentProfile(p).forEach((m) => err('INVALID_PROFILE', 'assessment-profile', p.id, m));

    /* Experiments */
    for (const e of dataset.experiments) {
        const type = 'experiment';
        ref(labIds.has(e.labId), type, e.id, `lab "${e.labId}"`);
        e.machineIds.forEach((m) => ref(machines.has(m), type, e.id, `machine "${m}"`));
        e.componentIds.forEach((c) => ref(components.has(c), type, e.id, `component "${c}"`));
        e.internalPartIds.forEach((p) => {
            const ip = internalParts.get(p);
            ref(!!ip, type, e.id, `internal part "${p}"`);
            if (ip && !e.componentIds.includes(ip.componentId)) err('INCONSISTENT_RELATIONSHIP', type, e.id, `Internal part "${p}" belongs to "${ip.componentId}", which is not an experiment component.`);
        });
        e.identificationTargets.forEach((t) =>
            ref(t.entityKind === 'component' ? components.has(t.entityId) : internalParts.has(t.entityId), type, e.id, `${t.entityKind} "${t.entityId}"`)
        );
        e.failureIds.forEach((f) => ref(f1Failures.has(f), type, e.id, `Feature 1 failure "${f}"`));
        e.componentFailureIds.forEach((f) => ref(f3Failures.has(f), type, e.id, `Feature 3 failure "${f}"`));
        e.prerequisites.learningModuleIds.forEach((m) => ref(modules.has(m), type, e.id, `learning module "${m}"`));
        e.prerequisites.experimentIds.forEach((x) => ref(expIds.has(x) && x !== e.id, type, e.id, `prerequisite experiment "${x}"`));
        e.learning.learningModuleIds.forEach((m) => ref(modules.has(m), type, e.id, `learning module "${m}"`));
        e.learning.fulfilsActivityIds.forEach((a) => {
            ref(activityModule.has(a), type, e.id, `learning activity "${a}"`);
            const m = activityModule.get(a);
            if (m && !e.learning.learningModuleIds.includes(m)) err('INCONSISTENT_RELATIONSHIP', type, e.id, `Activity "${a}" belongs to module "${m}" not linked by the experiment.`);
        });
        e.learning.evidenceForAssessmentIds.forEach((a) => {
            ref(assessmentModule.has(a), type, e.id, `assessment mapping "${a}"`);
            const m = assessmentModule.get(a);
            if (m && !e.learning.learningModuleIds.includes(m)) err('INCONSISTENT_RELATIONSHIP', type, e.id, `Assessment "${a}" belongs to module "${m}" not linked by the experiment.`);
        });
        e.competencies.forEach((c) => ref(skills.has(c.careerSkillId), type, e.id, `career skill "${c.careerSkillId}"`));
        ref(profIds.has(e.assessmentProfileId), type, e.id, `assessment profile "${e.assessmentProfileId}"`);
        if (e.troubleshootingExerciseId) ref(tsxIds.has(e.troubleshootingExerciseId), type, e.id, `exercise "${e.troubleshootingExerciseId}"`);
        if (e.experimentType === 'fault-diagnosis' && !e.troubleshootingExerciseId) err('MISSING_EXERCISE', type, e.id, 'Fault-diagnosis experiments need a troubleshooting exercise.');
        if (!e.procedure.length) err('MISSING_PROCEDURE', type, e.id, 'Procedure is empty.');
        if (!e.safetyChecks.length) err('MISSING_SAFETY', type, e.id, 'At least one safety check is required.');
        if (!e.learningOutcomes.length || !e.objective.trim()) err('MISSING_OUTCOME', type, e.id, 'Objective and measurable learning outcomes are required.');
        if (!e.sources.length) err('MISSING_SOURCES', type, e.id, 'Experiment must cite sources.');
        if (e.calculations.length === 0 && e.acceptanceCriteria.length === 0 && e.identificationTargets.length === 0 && !e.troubleshootingExerciseId && !e.sequenceTask) {
            err('NOT_MEASURABLE', type, e.id, 'Experiment has no measurable outcome.');
        }
        const stepIds = new Set<string>();
        e.procedure.forEach((s) => {
            if (stepIds.has(s.id)) err('DUPLICATE_ID', type, e.id, `Duplicate step "${s.id}".`);
            stepIds.add(s.id);
        });
        // Parameter and calculation chain consistency.
        const available = new Set(e.inputParameters.map((u) => u.parameterId));
        e.inputParameters.forEach((u) => {
            ref(paramIds.has(u.parameterId), type, e.id, `parameter "${u.parameterId}"`);
            const def = paramById.get(u.parameterId);
            if (def && u.practiceValue !== undefined && validateParameterValue(def, u.practiceValue, u).length) err('INVALID_DEFAULT', type, e.id, `Practice value for "${u.parameterId}" is invalid.`);
            if (def && def.classification === 'output') err('INVALID_INPUT', type, e.id, `"${u.parameterId}" is output-only.`);
        });
        for (const cu of e.calculations) {
            const c = calcById.get(cu.calculationId);
            if (!c) {
                ref(false, type, e.id, `calculation "${cu.calculationId}"`);
                continue;
            }
            for (const pid of c.inputParameterIds) if (!available.has(pid)) err('UNBOUND_INPUT', type, e.id, `Calculation "${c.id}" needs "${pid}" which is neither an input nor an earlier output.`);
            available.add(c.outputParameterId);
            if (cu.tolerancePercent <= 0) err('INVALID_TOLERANCE', type, e.id, `Tolerance for "${c.id}" must be positive.`);
        }
        const outputs = new Set(e.outputParameters.map((o) => o.parameterId));
        e.measuredParameterIds.forEach((m) => {
            if (!outputs.has(m)) err('INVALID_MEASUREMENT', type, e.id, `Measured "${m}" is not a calculated output.`);
        });
        e.acceptanceCriteria.forEach((a) => {
            const pool = a.source === 'input' ? new Set(e.inputParameters.map((u) => u.parameterId)) : a.source === 'measured' ? new Set(e.measuredParameterIds) : outputs;
            if (!pool.has(a.parameterId)) err('INVALID_ACCEPTANCE', type, e.id, `Acceptance "${a.id}" references "${a.parameterId}" not available as ${a.source}.`);
        });
        if (e.sequenceTask) {
            const known = new Set([...e.internalPartIds, ...e.componentIds, ...e.procedure.map((s) => s.id)]);
            e.sequenceTask.expectedOrder.forEach((x) => {
                if (!known.has(x)) err('MISSING_REFERENCE', type, e.id, `Sequence item "${x}" not declared by the experiment.`);
            });
        }
        if (e.usesPracticeSimulationValues && !e.verificationNote) warn('PRACTICE_LABEL', type, e.id, 'Practice values without note.');
    }

    /* Prerequisite cycles */
    const graph = new Map(dataset.experiments.map((e) => [e.id, e.prerequisites.experimentIds]));
    const state = new Map<string, 1 | 2>();
    const visit = (id: string, stack: string[]) => {
        if (state.get(id) === 2) return;
        if (state.get(id) === 1) {
            err('CIRCULAR_DEPENDENCY', 'experiment', id, `Prerequisite cycle: ${[...stack, id].join(' -> ')}`);
            return;
        }
        state.set(id, 1);
        for (const n of graph.get(id) ?? []) visit(n, [...stack, id]);
        state.set(id, 2);
    };
    for (const id of graph.keys()) visit(id, []);

    const relationships = buildLabRelationships(dataset);
    const count = <T>(xs: T[], f: (x: T) => boolean) => xs.filter(f).length;
    return {
        valid: errors.length === 0,
        totals: {
            labs: dataset.labs.length,
            researchVerifiedLabs: count(dataset.labs, (l) => l.verificationStatus === 'research-verified'),
            proposedLabs: count(dataset.labs, (l) => l.verificationStatus === 'proposed'),
            experiments: dataset.experiments.length,
            researchVerifiedExperiments: count(dataset.experiments, (e) => e.verificationStatus === 'research-verified'),
            proposedExperiments: count(dataset.experiments, (e) => e.verificationStatus === 'proposed'),
            parameters: dataset.parameters.length,
            calculations: dataset.calculations.length,
            troubleshootingExercises: dataset.troubleshootingExercises.length,
            confirmedTroubleshootingExercises: count(dataset.troubleshootingExercises, (t) => t.evidence === 'confirmed-knowledge'),
            proposedTroubleshootingExercises: count(dataset.troubleshootingExercises, (t) => t.evidence === 'proposed-educational-scenario'),
            assessmentProfiles: dataset.assessmentProfiles.length,
            relationships: relationships.length,
        },
        missingReferences,
        duplicateIds,
        orphans,
        errors,
        warnings,
    };
}

export function assertValidRoboticsLabs(dataset: RoboticsLabsDataset = DEFAULT_ROBOTICS_LABS_DATASET): LabsValidationReport {
    const report = validateRoboticsLabs(dataset);
    if (!report.valid) {
        throw new Error(`Robotics Labs validation failed:\n${report.errors.map((e) => `[${e.code}] ${e.entityType}:${e.entityId} ${e.message}`).join('\n')}`);
    }
    return report;
}
