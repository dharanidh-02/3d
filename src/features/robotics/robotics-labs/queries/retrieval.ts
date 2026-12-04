/**
 * Feature 6: catalogue retrieval, equipment integration (Module 4) and traceability.
 *
 * Read-only queries over static data. Component, machine and failure knowledge is resolved
 * from Features 1, 3 and 4 by ID (no duplication).
 */

import type {
    ExperimentRecord,
    ExperimentWorkflow,
    LabCategory,
    LabRecord,
    RoboticsLabsDataset,
    TroubleshootingExercise,
} from '../schemas/types';
import { DEFAULT_ROBOTICS_LABS_DATASET } from '../data/index';
import { buildExperimentWorkflow } from '../workflow/stateMachine';
import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { PartsExplorerDataset } from '../../parts-explorer/schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import {
    getComponentById as getExplorerComponent,
    getComponentFailures,
    getComponentInternalParts,
    getComponentParameters,
    getComponentSpecifications,
} from '../../parts-explorer/queries/retrieval';
import type { ProductTeardownsDataset } from '../../product-teardowns/schemas/types';
import { DEFAULT_PRODUCT_TEARDOWNS_DATASET } from '../../product-teardowns/queries/retrieval';
import type { LearningPathsDataset } from '../../learning-paths/schemas/types';
import { DEFAULT_LEARNING_PATHS_DATASET } from '../../learning-paths/queries/retrieval';

const ds = DEFAULT_ROBOTICS_LABS_DATASET;

export function getAllLabs(dataset: RoboticsLabsDataset = ds): LabRecord[] {
    return dataset.labs;
}

export function getLabById(labId: string, dataset: RoboticsLabsDataset = ds): LabRecord | undefined {
    return dataset.labs.find((l) => l.id === labId);
}

export function getLabsByCategory(category: LabCategory, dataset: RoboticsLabsDataset = ds): LabRecord[] {
    return dataset.labs.filter((l) => l.category === category);
}

export function getLabsByDomain(domainId: string, dataset: RoboticsLabsDataset = ds): LabRecord[] {
    return dataset.labs.filter((l) => l.domainIds.includes(domainId));
}

export function getLabsByIndustry(industryId: string, dataset: RoboticsLabsDataset = ds): LabRecord[] {
    return dataset.labs.filter((l) => l.industryIds.includes(industryId));
}

export function getLabsByMachine(machineId: string, dataset: RoboticsLabsDataset = ds): LabRecord[] {
    return dataset.labs.filter(
        (l) => (l.machineIds as string[]).includes(machineId) || dataset.experiments.some((e) => e.labId === l.id && (e.machineIds as string[]).includes(machineId))
    );
}

export function getLabsByVerificationStatus(status: LabRecord['verificationStatus'], dataset: RoboticsLabsDataset = ds): LabRecord[] {
    return dataset.labs.filter((l) => l.verificationStatus === status);
}

export function getExperimentsByLab(labId: string, dataset: RoboticsLabsDataset = ds): ExperimentRecord[] {
    return dataset.experiments.filter((e) => e.labId === labId);
}

export function getExperimentById(experimentId: string, dataset: RoboticsLabsDataset = ds): ExperimentRecord | undefined {
    return dataset.experiments.find((e) => e.id === experimentId);
}

export function getExperimentsByComponent(componentId: string, dataset: RoboticsLabsDataset = ds): ExperimentRecord[] {
    return dataset.experiments.filter(
        (e) => e.componentIds.includes(componentId) || e.identificationTargets.some((t) => t.entityKind === 'component' && t.entityId === componentId)
    );
}

export function getExperimentsByMachine(machineId: string, dataset: RoboticsLabsDataset = ds): ExperimentRecord[] {
    return dataset.experiments.filter((e) => (e.machineIds as string[]).includes(machineId));
}

export function getExperimentsByFailure(failureId: string, dataset: RoboticsLabsDataset = ds): ExperimentRecord[] {
    return dataset.experiments.filter((e) => e.failureIds.includes(failureId) || e.componentFailureIds.includes(failureId));
}

export function getExperimentsByType(type: ExperimentRecord['experimentType'], dataset: RoboticsLabsDataset = ds): ExperimentRecord[] {
    return dataset.experiments.filter((e) => e.experimentType === type);
}

export function getExperimentsByLearningModule(moduleId: string, dataset: RoboticsLabsDataset = ds): ExperimentRecord[] {
    return dataset.experiments.filter((e) => e.learning.learningModuleIds.includes(moduleId));
}

export function getExperimentsByLearningPath(
    pathId: string,
    dataset: RoboticsLabsDataset = ds,
    lpDataset: LearningPathsDataset = DEFAULT_LEARNING_PATHS_DATASET
): ExperimentRecord[] {
    const path = lpDataset.paths.find((p) => p.id === pathId);
    if (!path) return [];
    const modules = new Set(path.moduleIds);
    return dataset.experiments.filter((e) => e.learning.learningModuleIds.some((m) => modules.has(m)));
}

export function getLabsByLearningPath(pathId: string, dataset: RoboticsLabsDataset = ds): LabRecord[] {
    return dataset.labs.filter((l) => l.relatedLearningPathIds.includes(pathId));
}

export function getExperimentWorkflow(experimentId: string, dataset: RoboticsLabsDataset = ds): ExperimentWorkflow | undefined {
    const exp = getExperimentById(experimentId, dataset);
    return exp ? buildExperimentWorkflow(exp) : undefined;
}

export function getTroubleshootingExercise(id: string, dataset: RoboticsLabsDataset = ds): TroubleshootingExercise | undefined {
    return dataset.troubleshootingExercises.find((t) => t.id === id);
}

/** Exercise with linked Feature 1 / 3 / 4 failure records resolved. Root cause is withheld unless requested. */
export function getTroubleshootingExerciseDetail(
    id: string,
    options: { revealRootCause?: boolean } = {},
    dataset: RoboticsLabsDataset = ds,
    kd: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET,
    pd: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET,
    td: ProductTeardownsDataset = DEFAULT_PRODUCT_TEARDOWNS_DATASET
) {
    const ex = getTroubleshootingExercise(id, dataset);
    if (!ex) return undefined;
    const exercise: TroubleshootingExercise = options.revealRootCause
        ? ex
        : { ...ex, candidateCauses: ex.candidateCauses.map((c) => ({ ...c, isRootCause: false })), justifiedPartReplacements: [] };
    return {
        exercise,
        rootCauseHidden: !options.revealRootCause,
        failures: kd.failures.filter((f) => ex.knowledgeLinks.failureIds.includes(f.id)),
        componentFailures: pd.failures.filter((f) => ex.knowledgeLinks.componentFailureIds.includes(f.id)),
        machineFailureMappings: td.failureMappings.filter((m) => ex.knowledgeLinks.machineFailureMappingIds.includes(m.id)),
        experiments: dataset.experiments.filter((e) => e.troubleshootingExerciseId === id).map((e) => e.id),
    };
}

/**
 * Module 4: structured equipment and component information for an experiment, resolved from
 * Feature 3 (Parts Explorer) and Feature 4 (Product Teardowns). Unverified specifications are
 * returned flagged, never filled in.
 */
export function getExperimentEquipment(
    experimentId: string,
    dataset: RoboticsLabsDataset = ds,
    pd: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET,
    td: ProductTeardownsDataset = DEFAULT_PRODUCT_TEARDOWNS_DATASET,
    kd: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET
) {
    const exp = getExperimentById(experimentId, dataset);
    if (!exp) return undefined;
    const componentIds = [...new Set([...exp.componentIds, ...exp.identificationTargets.filter((t) => t.entityKind === 'component').map((t) => t.entityId)])];
    const components = componentIds.map((cid) => {
        const c = getExplorerComponent(cid, pd);
        if (!c) return { componentId: cid, found: false as const };
        const spec = getComponentSpecifications(cid, pd);
        const internalParts = getComponentInternalParts(cid, pd).filter((p) => exp.internalPartIds.length === 0 || exp.internalPartIds.includes(p.id));
        return {
            componentId: cid,
            found: true as const,
            name: c.name,
            coverageStatus: c.coverageStatus,
            purpose: c.primaryFunction,
            workingPrinciple: c.base.workingPrinciple.operatingMechanism,
            inputs: c.base.technicalInformation.inputSignals,
            outputs: c.base.technicalInformation.outputSignals,
            interfaces: {
                mechanical: c.mechanicalInterfaces,
                electrical: c.electricalConnections,
                communication: c.communicationInterfaces,
            },
            operatingParameters: getComponentParameters(cid, pd),
            verifiedSpecifications: spec?.specifications.filter((s) => s.verified) ?? [],
            unverifiedSpecifications: spec?.specifications.filter((s) => !s.verified) ?? [],
            failureModes: getComponentFailures(cid, pd),
            knowledgeFailureIds: c.base.failureKnowledge.failureIds,
            diagnostics: c.base.failureKnowledge.diagnosticMethods,
            maintenance: c.base.failureKnowledge.maintenanceConsiderations,
            internalParts: internalParts.map((p) => ({
                id: p.id,
                name: p.name,
                function: p.function,
                location: p.location,
                workingPrinciple: p.workingPrinciple,
                failurePossibilities: p.failurePossibilities,
                designVariabilityNote: p.designVariabilityNote,
                optionalInThisExperiment: exp.identificationTargets.find((t) => t.entityId === p.id)?.optional ?? false,
            })),
        };
    });
    const machines = exp.machineIds.map((mid) => {
        const m = kd.machines.find((x) => x.id === mid);
        const teardown = td.machines.find((x) => x.machineId === mid);
        return {
            machineId: mid,
            name: m?.name,
            subsystemMappings: teardown?.subsystemMappings.filter((s) => s.componentIds.some((c) => componentIds.includes(c))) ?? [],
            safetyRequirements: m?.safetyRequirements ?? [],
            failureScenarios: td.failureMappings.filter((f) => f.machineId === mid && componentIds.includes(f.affectedComponentId)),
        };
    });
    return { experimentId, components, machines, tools: exp.requiredTools };
}

/**
 * Traceability: Industry -> Domain -> Machine -> Subsystem -> Component -> Lab -> Experiment.
 * (Execution -> Observation -> Assessment -> Competency is added by the service per learner.)
 */
export function getExperimentTraceability(experimentId: string, dataset: RoboticsLabsDataset = ds, kd: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET) {
    const exp = getExperimentById(experimentId, dataset);
    if (!exp) return undefined;
    const lab = getLabById(exp.labId, dataset);
    const machines = kd.machines.filter((m) => (exp.machineIds as string[]).includes(m.id));
    const components = kd.components.filter((c) => exp.componentIds.includes(c.id));
    const subsystemIds = new Set(components.flatMap((c) => c.connections.parentSubsystemIds));
    const subsystems = kd.subsystems.filter((s) => subsystemIds.has(s.id) && s.parentMachineIds.some((m) => (exp.machineIds as string[]).includes(m)));
    const industries = kd.industries.filter((i) => lab?.industryIds.includes(i.id));
    const domains = kd.domains.filter((d) => lab?.domainIds.includes(d.id));
    return {
        industries: industries.map((i) => i.id),
        domains: domains.map((d) => d.id),
        machines: machines.map((m) => m.id),
        subsystems: subsystems.map((s) => s.id),
        components: components.map((c) => c.id),
        lab: lab?.id,
        experiment: exp.id,
        competencies: exp.competencies.map((c) => c.careerSkillId),
    };
}

export function searchLabsAndExperiments(query: string, dataset: RoboticsLabsDataset = ds) {
    const q = query.trim().toLowerCase();
    if (!q) return { labs: [] as LabRecord[], experiments: [] as ExperimentRecord[] };
    const hit = (...fields: string[]) => fields.some((f) => f.toLowerCase().includes(q));
    return {
        labs: dataset.labs.filter((l) => hit(l.name, l.description, l.category, ...l.componentIds)),
        experiments: dataset.experiments.filter((e) => hit(e.title, e.objective, e.experimentType, ...e.componentIds, ...e.failureIds)),
    };
}
