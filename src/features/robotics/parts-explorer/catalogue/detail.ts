/**
 * Task 4 Parts Explorer: component detail services.
 *
 * Everything is composed from existing records: Feature 1 (components, failures, machines,
 * subsystems, industries), Feature 3 (specifications, parameters, component failures, internal
 * parts, 3D readiness, learning profiles), Feature 2 (scenarios), Feature 5 (paths, modules,
 * activities, assessments), Feature 6 (experiments, troubleshooting exercises), Task 2 (robot
 * families) and Task 3 (teardown products). Nothing is copied or invented; a section with no
 * data is returned empty so the UI can leave it out.
 */

import type { SourceReference } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../../industry-map/relationships/engine';
import { INSUFFICIENT_INFORMATION, type EvidenceLabel } from '../../industry-map/schemas/explorer';
import { ROBOT_FAMILIES } from '../../industry-map/data/robotFamilies';
import { LEARNING_PATHS } from '../../learning-paths/data/paths';
import { LEARNING_MODULES } from '../../learning-paths/data/modules';
import { LEARNING_TOPICS } from '../../learning-paths/data/topics';
import { LEARNING_ACTIVITIES } from '../../learning-paths/data/activities';
import { ASSESSMENT_MAPPINGS } from '../../learning-paths/data/assessments';
import { EXPERIMENTS, TROUBLESHOOTING_EXERCISES } from '../../robotics-labs/data/index';
import { getProductsByComponent } from '../../product-teardowns/explorer/queries';
import { getProductAsset } from '../../product-teardowns/explorer/assets';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../relationships/engine';
import type { ExplorerComponentRecord } from '../schemas/types';
import { getComponentType } from './classification';
import { getComponentConnections } from './connections';

const pe = DEFAULT_PARTS_EXPLORER_DATASET;
const kd = DEFAULT_KNOWLEDGE_DATASET;
const im = DEFAULT_INDUSTRY_MAP_DATASET;

const find = (componentId: string): ExplorerComponentRecord | undefined => pe.components.find((c) => c.id === componentId);

/** Evidence for a component's descriptive text. */
export function getComponentEvidence(component: ExplorerComponentRecord): { label: EvidenceLabel; note: string } {
    return component.coverageStatus === 'research-verified'
        ? { label: 'Verified', note: 'Component card from the Sector Research.' }
        : { label: 'Generic', note: 'The component is named in the project documents; this description is general engineering knowledge, not a research component card.' };
}

/* ---------------- Technical specifications ---------------- */

export const KNOWN_UNITS = ['bits', 'PPR', 'ms', 's', 'm', 'mm', 'bar', 'kPa', 'Nm', 'N', 'A', 'V', 'W', 'Hz', 'rpm', 'kg', 'degC', 'arcmin', '%', 'mm/s', 'm/s'] as const;

/** A unit is valid when every part of it (split on " / ") is a known unit. */
export function isValidUnit(unit: string): boolean {
    return unit.split(' / ').every((u) => (KNOWN_UNITS as readonly string[]).includes(u.trim()));
}

export type SpecificationDataType = 'number' | 'range' | 'text';

export interface SpecificationRow {
    key: string;
    name: string;
    kind: 'specification' | 'operating-parameter';
    value: string;
    unit: string | null;
    min: number | null;
    max: number | null;
    operatingRange: string | null;
    dataType: SpecificationDataType;
    evidence: EvidenceLabel;
    /** True when the numbers are illustrative teaching values. */
    practiceSimulation: boolean;
    sources: SourceReference[];
}

/** Reads a leading "a–b" or single number from a value string. Never guesses a number. */
export function parseNumericRange(value: string): { min: number | null; max: number | null; dataType: SpecificationDataType } {
    const range = value.match(/^\s*(?:<=?\s*)?(-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)/);
    if (range) return { min: Number(range[1]), max: Number(range[2]), dataType: 'range' };
    const single = value.match(/^\s*(-?\d+(?:\.\d+)?)(?:\s|$|\()/);
    if (single) return { min: Number(single[1]), max: Number(single[1]), dataType: 'number' };
    return { min: null, max: null, dataType: 'text' };
}

/**
 * Structured specification table. Verified rows carry their value; rows the sources cannot
 * establish are returned separately so the UI can state that once instead of listing blanks.
 */
export function getComponentSpecificationTable(componentId: string): { rows: SpecificationRow[]; unverified: { name: string; statement: string }[] } {
    const component = find(componentId);
    if (!component) return { rows: [], unverified: [] };
    const profile = pe.specifications.find((s) => s.componentId === componentId);
    const rows: SpecificationRow[] = [];
    const unverified: { name: string; statement: string }[] = [];
    const baseEvidence = getComponentEvidence(component).label;
    for (const s of profile?.specifications ?? []) {
        if (!s.verified) {
            unverified.push({ name: /^Specification \d+$/.test(s.label) ? 'Ratings and dimensions' : s.label, statement: INSUFFICIENT_INFORMATION });
            continue;
        }
        const parsed = s.unit ? parseNumericRange(s.value) : { min: null, max: null, dataType: 'text' as const };
        rows.push({
            key: s.key,
            name: /^Specification \d+$/.test(s.label) ? 'Characteristic' : s.label,
            kind: 'specification',
            value: s.value,
            unit: s.unit ?? null,
            min: parsed.min,
            max: parsed.max,
            operatingRange: parsed.dataType === 'range' ? `${parsed.min}–${parsed.max}${s.unit ? ` ${s.unit}` : ''}` : null,
            dataType: parsed.dataType,
            evidence: baseEvidence,
            practiceSimulation: false,
            sources: profile?.sources ?? [],
        });
    }
    for (const p of pe.parameters.filter((x) => x.relatedComponentIds.includes(componentId))) {
        rows.push({
            key: p.id,
            name: p.name,
            kind: 'operating-parameter',
            value: p.typicalRange,
            unit: p.unit,
            min: null,
            max: null,
            operatingRange: p.typicalRange,
            dataType: 'text',
            evidence: p.isIllustrative ? 'Generic' : 'Verified',
            practiceSimulation: p.isIllustrative,
            sources: p.sources,
        });
    }
    return { rows, unverified };
}

/* ---------------- Failures and troubleshooting ---------------- */

export type FailureEvidence = 'verified-failure-knowledge' | 'general-engineering' | 'proposed-educational-scenario';

export interface TroubleshootingRecord {
    failureId: string;
    componentId: string;
    name: string;
    description: string;
    symptoms: string[];
    possibleCauses: string[];
    observableParameters: string[];
    diagnosticProcedure: string[];
    correctiveAction: string;
    verificationProcedure: string;
    safetyPrecautions: string[];
    safetyEvidence: EvidenceLabel;
    evidence: FailureEvidence;
    sources: SourceReference[];
    /** Robotics Labs troubleshooting exercises and experiments that practise this failure. */
    relatedExerciseIds: string[];
    relatedExperimentIds: string[];
    /** Industry Scenario records (Feature 2) built on this failure. */
    relatedScenarioIds: string[];
}

function safetyFor(componentId: string, failureIds: string[]): { precautions: string[]; evidence: EvidenceLabel } {
    const exercises = TROUBLESHOOTING_EXERCISES.filter((t) => t.knowledgeLinks.failureIds.some((f) => failureIds.includes(f)) || t.componentIds.includes(componentId));
    const fromExercises = [...new Set(exercises.flatMap((t) => t.safetyConsiderations))];
    if (fromExercises.length) return { precautions: fromExercises, evidence: 'Inferred' };
    const host = kd.machines.find((m) => find(componentId)?.base.connections.compatibleMachineIds.includes(m.id));
    if (host?.safetyRequirements.length) return { precautions: host.safetyRequirements.map((s) => `${host.id}: ${s}`), evidence: 'Inferred' };
    return { precautions: [], evidence: 'Generic' };
}

function linksFor(componentId: string, failureIds: string[], componentFailureIds: string[]) {
    const exercises = TROUBLESHOOTING_EXERCISES.filter((t) => t.knowledgeLinks.failureIds.some((f) => failureIds.includes(f)) || t.knowledgeLinks.componentFailureIds.some((f) => componentFailureIds.includes(f)));
    const exerciseIds = new Set(exercises.map((t) => t.id));
    return {
        relatedExerciseIds: [...exerciseIds],
        relatedExperimentIds: EXPERIMENTS.filter(
            (e) => (e.troubleshootingExerciseId && exerciseIds.has(e.troubleshootingExerciseId)) || e.failureIds.some((f) => failureIds.includes(f) && e.componentIds.includes(componentId)) || e.componentFailureIds.some((f) => componentFailureIds.includes(f))
        ).map((e) => e.id),
        relatedScenarioIds: im.simulations.filter((s) => failureIds.includes(s.failureId)).map((s) => s.id),
    };
}

/** Failure and troubleshooting records for a component, each labelled with its evidence. */
export function getComponentTroubleshooting(componentId: string): TroubleshootingRecord[] {
    const component = find(componentId);
    if (!component) return [];
    const out: TroubleshootingRecord[] = [];
    const coveredF1 = new Set<string>();
    const paramName = (id: string) => pe.parameters.find((p) => p.id === id)?.name ?? id;

    // 1. Feature 3 component failures (verified), enriched from the linked Feature 1 failure.
    for (const f of pe.failures.filter((x) => x.affectedComponentIds.includes(componentId))) {
        const f1 = kd.failures.find((x) => x.id === f.feature1FailureId);
        if (f1) coveredF1.add(f1.id);
        const failureIds = f1 ? [f1.id] : [];
        const safety = safetyFor(componentId, failureIds);
        out.push({
            failureId: f.id,
            componentId,
            name: f.name,
            description: f.description,
            symptoms: f.observableSymptoms,
            possibleCauses: f.possibleCauses,
            observableParameters: [...f.relatedParameterIds.map(paramName), ...(f1?.dataToInspect ?? [])],
            diagnosticProcedure: f.diagnosticMethods,
            correctiveAction: f1?.correctiveAction ?? f.recoveryConsiderations.join(' '),
            verificationProcedure: f1?.verification ?? INSUFFICIENT_INFORMATION,
            safetyPrecautions: safety.precautions,
            safetyEvidence: safety.evidence,
            evidence: 'verified-failure-knowledge',
            sources: f.sources,
            ...linksFor(componentId, failureIds, [f.id]),
        });
    }
    // 2. Feature 1 failures linked from the component record and not already covered.
    for (const id of component.base.failureKnowledge.failureIds) {
        if (coveredF1.has(id)) continue;
        const f1 = kd.failures.find((x) => x.id === id);
        if (!f1) continue;
        coveredF1.add(id);
        const safety = safetyFor(componentId, [id]);
        out.push({
            failureId: f1.id,
            componentId,
            name: f1.name,
            description: `${f1.name} (${f1.type}).`,
            symptoms: f1.symptoms,
            possibleCauses: f1.rootCauses,
            observableParameters: f1.dataToInspect,
            diagnosticProcedure: [f1.diagnosisMethod],
            correctiveAction: f1.correctiveAction,
            verificationProcedure: f1.verification,
            safetyPrecautions: safety.precautions,
            safetyEvidence: safety.evidence,
            evidence: 'verified-failure-knowledge',
            sources: f1.sources,
            ...linksFor(componentId, [id], []),
        });
    }
    // 3. The component's own failure notes. For non-research records these are general engineering.
    const fk = component.base.failureKnowledge;
    if (fk.commonFailures.length) {
        const safety = safetyFor(componentId, []);
        out.push({
            failureId: `cfk-${componentId}`,
            componentId,
            name: `Common ${component.name.toLowerCase()} faults`,
            description: fk.commonFailures.join('; '),
            symptoms: fk.symptoms,
            possibleCauses: fk.possibleCauses,
            observableParameters: [],
            diagnosticProcedure: fk.diagnosticMethods,
            correctiveAction: fk.maintenanceConsiderations.join(' '),
            verificationProcedure: INSUFFICIENT_INFORMATION,
            safetyPrecautions: safety.precautions,
            safetyEvidence: safety.evidence,
            evidence: component.coverageStatus === 'research-verified' ? 'verified-failure-knowledge' : 'general-engineering',
            sources: component.base.sources,
            ...linksFor(componentId, [], []),
        });
    }
    // 4. Proposed educational scenarios from Robotics Labs that involve this component.
    for (const t of TROUBLESHOOTING_EXERCISES.filter((x) => x.evidence === 'proposed-educational-scenario' && x.componentIds.includes(componentId))) {
        out.push({
            failureId: t.id,
            componentId,
            name: t.title,
            description: t.faultDescription,
            symptoms: t.observableSymptoms,
            possibleCauses: t.candidateCauses.map((c) => c.description),
            observableParameters: [],
            diagnosticProcedure: [...t.diagnosticSteps].sort((a, b) => a.order - b.order).map((s) => s.description),
            correctiveAction: t.expectedCorrectiveActions.join(' '),
            verificationProcedure: t.verificationProcedure,
            safetyPrecautions: t.safetyConsiderations,
            safetyEvidence: 'Generic',
            evidence: 'proposed-educational-scenario',
            sources: t.sources,
            relatedExerciseIds: [t.id],
            relatedExperimentIds: EXPERIMENTS.filter((e) => e.troubleshootingExerciseId === t.id).map((e) => e.id),
            relatedScenarioIds: [],
        });
    }
    return out;
}

/** Failure records only (alias kept for the requested API name). */
export function getComponentFailureRecords(componentId: string): TroubleshootingRecord[] {
    return getComponentTroubleshooting(componentId);
}

/* ---------------- Learning integration ---------------- */

export function getComponentLearning(componentId: string) {
    const topics = LEARNING_TOPICS.filter((t) => t.componentIds.includes(componentId));
    const modules = LEARNING_MODULES.filter((m) => m.relatedComponentIds.includes(componentId) || m.requiredKnowledgeEntities.componentIds.includes(componentId) || topics.some((t) => t.moduleId === m.id));
    const moduleIds = new Set(modules.map((m) => m.id));
    const paths = LEARNING_PATHS.filter((p) => p.moduleIds.some((id) => moduleIds.has(id)));
    const activities = LEARNING_ACTIVITIES.filter((a) => a.componentId === componentId || topics.some((t) => t.id === a.topicId && a.componentId === undefined && t.componentIds.length === 1));
    const profile = pe.learningProfiles.find((l) => l.componentId === componentId);
    const experiments = EXPERIMENTS.filter((e) => e.componentIds.includes(componentId) || e.identificationTargets.some((t) => t.entityKind === 'component' && t.entityId === componentId));
    return {
        paths,
        modules,
        activities,
        assessments: ASSESSMENT_MAPPINGS.filter((a) => moduleIds.has(a.moduleId)),
        experiments,
        identificationActivities: (profile?.activities ?? []).filter((a) => a.type === 'identify-component' || a.type === 'identify-internal-parts'),
        workingPrincipleActivities: (profile?.activities ?? []).filter((a) => a.type === 'match-function' || a.type === 'trace-connections' || a.type === 'interpret-parameters'),
        troubleshootingExercises: TROUBLESHOOTING_EXERCISES.filter((t) => t.componentIds.includes(componentId)),
        learningObjectives: find(componentId)?.base.learningInformation.whatToUnderstand ?? [],
    };
}

/** Components taught by a learning path (through its modules and topics). */
export function getComponentsByLearningPath(pathId: string): ExplorerComponentRecord[] {
    const path = LEARNING_PATHS.find((p) => p.id === pathId);
    if (!path) return [];
    const modules = LEARNING_MODULES.filter((m) => path.moduleIds.includes(m.id));
    const ids = new Set([
        ...modules.flatMap((m) => [...m.relatedComponentIds, ...m.requiredKnowledgeEntities.componentIds]),
        ...LEARNING_TOPICS.filter((t) => path.moduleIds.includes(t.moduleId)).flatMap((t) => t.componentIds),
    ]);
    return pe.components.filter((c) => ids.has(c.id));
}

/** Components used by a Robotics Labs experiment. */
export function getComponentsByExperiment(experimentId: string): ExplorerComponentRecord[] {
    const exp = EXPERIMENTS.find((e) => e.id === experimentId);
    if (!exp) return [];
    const ids = new Set([...exp.componentIds, ...exp.identificationTargets.filter((t) => t.entityKind === 'component').map((t) => t.entityId)]);
    return pe.components.filter((c) => ids.has(c.id));
}

/* ---------------- 3D asset status ---------------- */

export interface Component3DStatus {
    available: boolean;
    status: string;
    /** Teardown product whose registered asset shows this component, when one exists. */
    teardownProductId: string | null;
    requirement: string;
}

export function getComponent3DStatus(componentId: string): Component3DStatus {
    const meta = pe.threeDMetadata.find((m) => m.componentId === componentId);
    const product = getProductsByComponent(componentId).find((p) => getProductAsset(p.id)?.availability === 'available');
    const available = !!product || meta?.availability === 'Available';
    return {
        available,
        status: available ? 'Available' : `Unavailable (${meta?.availability ?? 'Not Available'})`,
        teardownProductId: product?.id ?? null,
        requirement: available ? '' : `A GLB (glTF 2.0) model with one named object per part is required${meta?.internalPartIds.length ? ` (${meta.internalPartIds.length} internal parts)` : ''}. No asset path is recorded because no file exists.`,
    };
}

/* ---------------- Traceability ---------------- */

/** Industry → Robot family → Machine → Subsystem → Component → Internal part. */
export function getComponentTraceability(componentId: string) {
    const component = find(componentId);
    if (!component) return undefined;
    const machines = kd.machines.filter((m) => component.base.connections.compatibleMachineIds.includes(m.id) || m.componentIds.includes(componentId));
    const machineIds = new Set<string>(machines.map((m) => m.id));
    return {
        industries: kd.industries.filter((i) => machines.some((m) => m.industryIds.includes(i.id))),
        robotFamilies: ROBOT_FAMILIES.filter((f) => f.relatedComponentIds.includes(componentId) || f.relatedMachineIds.some((m) => machineIds.has(m))),
        machines,
        subsystems: kd.subsystems.filter((s) => component.base.connections.parentSubsystemIds.includes(s.id)),
        component,
        internalParts: pe.internalParts.filter((p) => p.componentId === componentId),
        teardownProducts: getProductsByComponent(componentId),
    };
}

/* ---------------- Composed detail ---------------- */

/** Safety information for a component, from Robotics Labs exercises and host machines. */
export function getComponentSafety(componentId: string): { items: string[]; evidence: EvidenceLabel } {
    const s = safetyFor(componentId, find(componentId)?.base.failureKnowledge.failureIds ?? []);
    return { items: s.precautions, evidence: s.evidence };
}

export function getComponentDetail(componentId: string) {
    const component = find(componentId);
    if (!component) return undefined;
    const base = component.base;
    const trace = getComponentTraceability(componentId)!;
    const specs = getComponentSpecificationTable(componentId);
    return {
        component,
        evidence: getComponentEvidence(component),
        componentType: getComponentType(component),
        category: pe.categories.find((c) => c.id === component.categoryId) ?? null,
        family: pe.families.find((f) => f.id === component.familyId) ?? null,
        overview: base.identity.description,
        alternativeNames: component.alternativeNames,
        engineeringPurpose: { why: base.purpose.whyItExists, functions: base.purpose.mainFunctions },
        workingPrinciple: { mechanism: base.workingPrinciple.operatingMechanism, internalOperation: base.workingPrinciple.internalOperation, principles: base.workingPrinciple.technicalPrinciples },
        internalParts: trace.internalParts,
        inputs: base.technicalInformation.inputSignals,
        outputs: base.technicalInformation.outputSignals,
        operatingParameters: base.technicalInformation.operatingParameters,
        specifications: specs,
        interfaces: base.connections.interfaces,
        connections: getComponentConnections(componentId),
        applications: base.purpose.industrialApplications,
        advantages: base.engineeringKnowledge.advantages,
        limitations: base.engineeringKnowledge.limitations,
        selectionConsiderations: base.engineeringKnowledge.selectionConsiderations,
        troubleshooting: getComponentTroubleshooting(componentId),
        maintenance: base.failureKnowledge.maintenanceConsiderations,
        safety: getComponentSafety(componentId),
        machines: trace.machines,
        subsystems: trace.subsystems,
        industries: trace.industries,
        robotFamilies: trace.robotFamilies,
        teardownProducts: trace.teardownProducts,
        learning: getComponentLearning(componentId),
        threeD: getComponent3DStatus(componentId),
        sources: base.sources,
    };
}

export type ComponentDetail = NonNullable<ReturnType<typeof getComponentDetail>>;
