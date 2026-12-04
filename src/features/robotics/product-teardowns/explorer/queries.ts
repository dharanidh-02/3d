/**
 * Task 3 Product Teardowns: retrieval services.
 *
 * Product details and component cards are composed from Feature 1 (machines, subsystems),
 * Feature 3 (Parts Explorer components, internal parts, parameters, failures, specifications)
 * and Feature 4 (teardown architecture, operating information, failure mappings, modes).
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { getComponentFailures, getComponentParameters, getComponentSpecifications } from '../../parts-explorer/queries/retrieval';
import { inferred, unverifiedList, unverifiedText, verified } from '../../industry-map/data/explorerSources';
import { ROBOT_FAMILIES } from '../../industry-map/data/robotFamilies';
import { LABS } from '../../robotics-labs/data/index';
import { MACHINE_TEARDOWNS } from '../data/machines';
import { MACHINE_FAILURE_MAPPINGS } from '../data/machineFailures';
import { MACHINE_LEARNING_ACTIVITIES } from '../data/learningActivities';
import { OPERATING_MODES } from '../data/operatingModes';
import type { OperatingModeId } from '../schemas/types';
import { getProductAsset } from './assets';
import { getAncestors, getChildren, getNode, getProductHierarchy } from './hierarchy';
import { TEARDOWN_PRODUCTS } from './products';
import { buildProductTour } from './tour';
import type { Evidenced, ModeCapability, NodeConnection, ProductModeState, TeardownNode, TeardownProductDefinition } from './types';

const kd = DEFAULT_KNOWLEDGE_DATASET;
const pe = DEFAULT_PARTS_EXPLORER_DATASET;

export function getAllProducts(): TeardownProductDefinition[] {
    return [...TEARDOWN_PRODUCTS].sort((a, b) => a.order - b.order);
}

export function getProductById(productId: string): TeardownProductDefinition | undefined {
    return TEARDOWN_PRODUCTS.find((p) => p.id === productId);
}

/** Catalogue record for a product, with every field resolved from existing knowledge. */
export function getProductDetail(productId: string) {
    const product = getProductById(productId);
    if (!product) return undefined;
    const nodes = getProductHierarchy(productId);
    const machine = product.machineId ? kd.machines.find((m) => m.id === product.machineId) : undefined;
    const teardown = product.machineId ? MACHINE_TEARDOWNS.find((t) => t.machineId === product.machineId) : undefined;
    const component = product.rootComponentId ? pe.components.find((c) => c.id === product.rootComponentId) : undefined;
    const componentIds = [...new Set(nodes.filter((n) => n.entityType === 'component').map((n) => n.entityId))];
    const machineIds = machine ? [machine.id] : (component?.base.connections.compatibleMachineIds ?? []);
    const industryIds = machine ? machine.industryIds : [...new Set(kd.machines.filter((m) => (machineIds as string[]).includes(m.id)).flatMap((m) => m.industryIds))];
    const src = machine?.sources ?? component?.base.sources ?? product.sources;

    let description: Evidenced<string>;
    let engineeringPurpose: Evidenced<string>;
    let operatingPrinciple: Evidenced<string>;
    let industrialApplications: Evidenced<string[]>;
    let safetyInformation: Evidenced<string[]>;
    let learningObjectives: Evidenced<string[]>;
    let operatingParameters: Evidenced<string[]>;
    let commonFailureModes: Evidenced<string[]>;

    if (machine) {
        description = verified(machine.description, ...src);
        engineeringPurpose = verified(machine.purpose, ...src);
        operatingPrinciple = verified(machine.workingPrinciple, ...src);
        industrialApplications = verified(machine.applications, ...src);
        safetyInformation = verified(machine.safetyRequirements, ...src);
        operatingParameters = verified(machine.operatingParameters, ...src);
        commonFailureModes = verified(machine.commonFailures, ...src);
        const objectives = MACHINE_LEARNING_ACTIVITIES.filter((a) => a.machineId === machine.id).map((a) => a.learningObjective);
        learningObjectives = objectives.length ? inferred(objectives, ...src) : unverifiedList();
    } else if (component) {
        description = verified(component.base.identity.description, ...src);
        engineeringPurpose = verified(component.primaryFunction, ...src);
        operatingPrinciple = verified(component.base.workingPrinciple.operatingMechanism, ...src);
        industrialApplications = verified(component.base.purpose.industrialApplications, ...src);
        const hostMachines = kd.machines.filter((m) => (machineIds as string[]).includes(m.id));
        safetyInformation = hostMachines.length
            ? inferred([`Safety is defined at machine level. This component is used in: ${hostMachines.map((m) => `${m.id} ${m.name}`).join('; ')}.`, 'Apply lockout/tagout before maintenance on any machine containing it.'], ...src)
            : unverifiedList();
        operatingParameters = verified(getComponentParameters(component.id).map((p) => `${p.name} (${p.unit})${p.isIllustrative ? ': Practice simulation values' : ''}`), ...src);
        commonFailureModes = verified(getComponentFailures(component.id).map((f) => f.name), ...src);
        learningObjectives = inferred(component.base.learningInformation.whatToUnderstand, ...src);
    } else {
        description = engineeringPurpose = operatingPrinciple = unverifiedText();
        industrialApplications = safetyInformation = learningObjectives = operatingParameters = commonFailureModes = unverifiedList();
    }

    return {
        product,
        description,
        engineeringPurpose,
        operatingPrinciple,
        industrialApplications,
        industryIds,
        industries: kd.industries.filter((i) => industryIds.includes(i.id)),
        robotFamily: ROBOT_FAMILIES.find((f) => f.id === product.robotFamilyId) ?? null,
        machineCategory: machine?.category ?? (component ? `Component used in ${machineIds.join(', ')}` : null),
        machine: machine ?? null,
        architecture: teardown?.architecture ?? null,
        subsystems: nodes.filter((n) => n.entityType === 'subsystem'),
        componentIds,
        internalPartIds: nodes.filter((n) => n.entityType === 'internal-part').map((n) => n.entityId),
        operatingParameters,
        commonFailureModes,
        safetyInformation,
        learningObjectives,
        modes: getProductModes(productId),
        asset: getProductAsset(productId)!,
        tour: buildProductTour(productId)!,
        relatedLabs: LABS.filter((l) => product.relatedLabIds.includes(l.id)),
        nodeCount: nodes.length,
        evidence: 'Verified' as const,
    };
}

/** Connections of a node, from Feature 3 part and component connection data. */
export function getNodeConnections(productId: string, nodeId: string): NodeConnection[] {
    const node = getNode(productId, nodeId);
    if (!node) return [];
    const nodes = getProductHierarchy(productId);
    const out: NodeConnection[] = [];
    if (node.entityType === 'internal-part') {
        const part = pe.internalParts.find((p) => p.id === node.entityId);
        for (const other of part?.connectionsToOtherParts ?? []) {
            const target = nodes.find((n) => n.entityId === other);
            const name = pe.internalParts.find((p) => p.id === other)?.name ?? other;
            out.push({ kind: 'physical', description: `Connects to ${name}`, toNodeId: target?.nodeId, evidence: 'Verified' });
        }
    }
    if (node.entityType === 'component') {
        const c = pe.components.find((x) => x.id === node.entityId);
        if (c) {
            c.mechanicalInterfaces.forEach((d) => out.push({ kind: 'mechanical', description: d, evidence: 'Verified' }));
            c.electricalConnections.forEach((d) => out.push({ kind: 'electrical', description: d, evidence: 'Verified' }));
            [...c.communicationInterfaces, ...c.dataExchange].forEach((d) => out.push({ kind: 'data-feedback', description: d, evidence: 'Verified' }));
            for (const other of c.base.connections.connectedComponentIds) {
                const target = nodes.find((n) => n.entityId === other);
                if (target) out.push({ kind: 'physical', description: `Connected component: ${target.name}`, toNodeId: target.nodeId, evidence: 'Verified' });
            }
        }
    }
    return out;
}

/** Component information card for any hierarchy node. */
export function getNodeInfo(productId: string, nodeId: string) {
    const node = getNode(productId, nodeId);
    if (!node) return undefined;
    const base = {
        node,
        parent: node.parentNodeId ? (getNode(productId, node.parentNodeId) ?? null) : null,
        children: getChildren(productId, nodeId),
        path: [...getAncestors(productId, nodeId), node],
        connections: getNodeConnections(productId, nodeId),
        partsExplorerHref: node.entityType === 'component' || node.entityType === 'internal-part' ? '/parts' : null,
    };
    if (node.entityType === 'internal-part') {
        const part = pe.internalParts.find((p) => p.id === node.entityId)!;
        const owner = pe.components.find((c) => c.id === part.componentId);
        return {
            ...base,
            kind: 'internal-part' as const,
            description: part.function,
            function: part.function,
            workingPrinciple: part.workingPrinciple,
            position: part.location,
            parameters: owner ? getComponentParameters(owner.id) : [],
            failureModes: part.failurePossibilities,
            componentFailures: owner ? getComponentFailures(owner.id) : [],
            specifications: [],
            sources: part.sources,
        };
    }
    if (node.entityType === 'component') {
        const c = pe.components.find((x) => x.id === node.entityId)!;
        const spec = getComponentSpecifications(c.id);
        return {
            ...base,
            kind: 'component' as const,
            description: c.base.identity.description,
            function: c.primaryFunction,
            workingPrinciple: c.base.workingPrinciple.operatingMechanism,
            position: c.systemImportance,
            parameters: getComponentParameters(c.id),
            failureModes: c.base.failureKnowledge.commonFailures,
            componentFailures: getComponentFailures(c.id),
            specifications: spec?.specifications ?? [],
            sources: c.base.sources,
        };
    }
    if (node.entityType === 'subsystem') {
        const s = kd.subsystems.find((x) => x.id === node.entityId);
        const mapping = MACHINE_TEARDOWNS.find((t) => t.machineId === getProductById(productId)?.machineId)?.subsystemMappings.find((m) => m.subsystemId === node.entityId);
        return {
            ...base,
            kind: 'subsystem' as const,
            description: s?.description ?? node.name,
            function: mapping?.roleInMachine ?? s?.purpose ?? '',
            workingPrinciple: s?.workingPrinciple ?? '',
            position: 'Subsystem of the product',
            parameters: [],
            failureModes: s?.failureConditions ?? [],
            componentFailures: [],
            specifications: [],
            sources: s?.sources ?? node.sources,
        };
    }
    const d = getProductDetail(productId)!;
    return {
        ...base,
        kind: 'product' as const,
        description: d.description.value,
        function: d.engineeringPurpose.value,
        workingPrinciple: d.operatingPrinciple.value,
        position: 'Top of the assembly',
        parameters: [],
        failureModes: d.commonFailureModes.value,
        componentFailures: [],
        specifications: [],
        sources: node.sources,
    };
}

export type NodeInfo = NonNullable<ReturnType<typeof getNodeInfo>>;

/* ---------------- Modes ---------------- */

const MODE_CAPABILITY: Record<OperatingModeId, { capability: ModeCapability; reason: string }> = {
    learn: { capability: 'available', reason: 'Guided tour of the product.' },
    explore: { capability: 'available', reason: '3D model with separate parts, assembly hierarchy, exploded view and component cards.' },
    operate: { capability: 'available', reason: 'Operate the product simulation from its control panel and watch the internal parts respond. Practice simulation.' },
    program: { capability: 'unavailable', reason: 'Programming is not part of a teardown. It belongs to the robot and PLC labs.' },
    commission: { capability: 'unavailable', reason: 'Commissioning is not part of a teardown. It belongs to Virtual Commissioning and the labs.' },
    'fault-finding': { capability: 'available', reason: 'Introduce a fault into the simulation, observe the symptoms and find the faulty part. Recorded failure modes are listed too.' },
    optimise: { capability: 'available', reason: 'Compare settings by running the simulation and reading the measured results. Practice simulation, not a score.' },
};

export function getProductModes(productId: string): ProductModeState[] {
    const product = getProductById(productId);
    if (!product) return [];
    const teardown = product.machineId ? MACHINE_TEARDOWNS.find((t) => t.machineId === product.machineId) : undefined;
    const component = product.rootComponentId ? pe.components.find((c) => c.id === product.rootComponentId) : undefined;
    const nodes = getProductHierarchy(productId);
    const tour = buildProductTour(productId);
    return OPERATING_MODES.map((mode) => {
        const { capability, reason } = MODE_CAPABILITY[mode.id];
        let content: string[] = [];
        if (mode.id === 'learn') content = [`${tour?.steps.length ?? 0} tour steps`];
        if (mode.id === 'explore') content = [`${nodes.filter((n) => n.entityType === 'component').length} components`, `${nodes.filter((n) => n.entityType === 'internal-part').length} internal parts`];
        if (mode.id === 'operate') content = teardown ? [...teardown.operatingInformation.operatingSequence, ...teardown.operatingInformation.controls.map((c) => `Control: ${c}`)] : (component?.operationalSequence ?? []);
        if (mode.id === 'fault-finding') {
            content = teardown
                ? MACHINE_FAILURE_MAPPINGS.filter((f) => f.machineId === teardown.machineId).map((f) => `${f.failureName}: ${f.observableSymptoms.join(', ')}`)
                : component
                  ? getComponentFailures(component.id).map((f) => `${f.name}: ${f.observableSymptoms.join(', ')}`)
                  : [];
        }
        return { modeId: mode.id, name: mode.name, capability, reason, content, contentEvidence: content.length ? 'Verified' : 'Generic' };
    });
}

/** Products that contain a given Parts Explorer component (reverse lookup for Parts Explorer). */
export function getProductsByComponent(componentId: string): TeardownProductDefinition[] {
    return getAllProducts().filter((p) => getProductHierarchy(p.id).some((n: TeardownNode) => n.entityId === componentId));
}
