/**
 * Task 3 Product Teardowns: the robotics configuration for the sector-neutral teardown module.
 *
 * Everything the learner reads is composed here from existing records: the product definitions
 * and hierarchies (explorer/), Parts Explorer components and internal parts, the Feature 4
 * machine teardowns, and Sector Research §3.5/§3.6 for the key concepts. Nothing is invented:
 * a value that is not in those records is shown as "Public information insufficient to verify
 * this detail."
 */

import type { SourceReference } from '../../knowledge/schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { INSUFFICIENT_INFORMATION } from '../../industry-map/schemas/explorer';
import { getRequiredMeshNames } from '../explorer/assets';
import { getAssemblySequence, getRootNode } from '../explorer/hierarchy';
import { getAllProducts, getNodeConnections, getNodeInfo, getProductDetail } from '../explorer/queries';
import type { ConnectionKind, Evidenced, PartStatus, TeardownNode } from '../explorer/types';
import type { CardItem, CardSection, KeyConcept, ModuleLink, NodeCard, NodeView, OverviewField, ProductView, ReadOnlySection, TeardownConfig, TourStepView, TourView } from '../module/types';
import { PRODUCT_CONCEPTS, PRODUCT_NOTICES } from './concepts';
import { partsExplorerHref } from './hrefs';
import { PRODUCT_MODELS } from './models';
import { PRODUCT_CARDS, PRODUCT_PROGRAMMES } from './productExtras';

export { partsExplorerHref, teardownReturnHref } from './hrefs';

const pe = DEFAULT_PARTS_EXPLORER_DATASET;

/** Modules every teardown links to. Lab modules for the product are added after these. */
export const RELATED_MODULE_IDS = ['parts-explorer', 'industry-map', 'learning-paths', 'reference-library', 'industry-scenarios'];

export const TEARDOWN_PROGRESS_KEY = 'robotics.product-teardowns.v1';

const TYPE_LABEL: Record<TeardownNode['entityType'], string> = { product: 'Product', subsystem: 'Subsystem', component: 'Component', 'internal-part': 'Internal part' };
const STATUS: Record<PartStatus, { label: string; tone: 'neutral' | 'warn' | 'good' }> = {
    common: { label: 'Common construction', tone: 'neutral' },
    'varies-by-model': { label: 'Varies by model', tone: 'warn' },
    'confirmed-for-model': { label: 'Confirmed for model', tone: 'good' },
};
const CONNECTION_LABEL: Record<ConnectionKind, string> = { mechanical: 'Mechanical', electrical: 'Electrical', 'data-feedback': 'Data and feedback', physical: 'Connected parts' };

export function sourceLabel(s: SourceReference): string {
    const doc = s.documentName.startsWith('Sector Research') ? 'Sector Research' : s.documentName.startsWith('Robot_Classification') ? 'Robot Classification reference' : s.documentName;
    return `${doc} ${s.section ?? ''}${s.page ? `, p. ${s.page}` : ''}`.trim();
}
const labels = (sources: SourceReference[]) => [...new Set(sources.map(sourceLabel))];

/* ---------------- Nodes and cards ---------------- */

function nodeView(n: TeardownNode): NodeView {
    return {
        id: n.nodeId,
        parentId: n.parentNodeId,
        childIds: n.childNodeIds,
        name: n.name,
        kindLabel: TYPE_LABEL[n.entityType],
        depth: n.depth,
        order: n.assemblyOrder,
        evidence: n.placementEvidence,
        status: n.entityType === 'internal-part' ? STATUS[n.partStatus] : undefined,
        note: n.variabilityNote,
    };
}

function nodeCard(productId: string, n: TeardownNode): NodeCard {
    const info = getNodeInfo(productId, n.nodeId)!;
    const sections: CardSection[] = [{ title: 'Function', text: info.function || info.description || INSUFFICIENT_INFORMATION }];
    if (info.workingPrinciple) sections.push({ title: 'Working principle', text: info.workingPrinciple });
    const position: CardItem[] = [];
    if (info.parent) position.push({ text: `Part of: ${info.parent.name}`, nodeId: info.parent.nodeId });
    for (const c of info.children) position.push({ text: `Contains: ${c.name}`, nodeId: c.nodeId });
    sections.push({ title: 'Position in the assembly', text: info.position, items: position });
    const groups = (['mechanical', 'electrical', 'data-feedback', 'physical'] as ConnectionKind[])
        .map((k) => ({ title: CONNECTION_LABEL[k], items: info.connections.filter((c) => c.kind === k).map((c): CardItem => ({ text: c.description, nodeId: c.toNodeId })) }))
        .filter((g) => g.items.length);
    if (groups.length) sections.push({ title: 'Connections', groups });
    if (info.parameters.length)
        sections.push({ title: 'Operating parameters', items: info.parameters.map((p): CardItem => ({ text: `${p.name} (${p.unit}): ${p.typicalRange}`, practice: p.isIllustrative })) });
    if (info.specifications.length)
        sections.push({
            title: 'Specifications',
            items: info.specifications.map((s): CardItem => ({ text: `${s.label}: ${s.verified ? `${s.value}${s.unit ? ` ${s.unit}` : ''}` : INSUFFICIENT_INFORMATION}`, evidence: s.verified ? 'Verified' : 'Generic' })),
        });
    const failures: CardItem[] = [
        ...info.failureModes.map((f): CardItem => ({ text: f })),
        ...info.componentFailures.map((f): CardItem => ({ text: `${f.name}. Symptoms: ${f.observableSymptoms.join(', ')}. Diagnose: ${f.diagnosticMethods.join(', ')}.` })),
    ];
    if (failures.length) sections.push({ title: 'Failure modes', items: failures });
    const href = partsExplorerHref(productId, n);
    return { sections, sources: labels(info.sources), links: href ? [{ label: 'Open in Parts Explorer', href }] : [] };
}

/* ---------------- Tours ---------------- */

const join = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/**
 * The guided tour: introduction, construction, one step per key component (from the shared
 * component tour), relationships, the assembled structure and a working-principle summary.
 * Each step sets the schematic: which level is shown, what is highlighted, how far it is
 * exploded and from which side it is drawn.
 */
export function buildGuidedTour(productId: string): TourView | undefined {
    const detail = getProductDetail(productId);
    const root = getRootNode(productId);
    if (!detail || !root) return undefined;
    const name = detail.product.name;
    const nodes = getAssemblySequence(productId);
    const byId = new Map(nodes.map((n) => [n.nodeId, n]));
    const top = root.childNodeIds.map((id) => byId.get(id)!).sort((a, b) => a.assemblyOrder - b.assemblyOrder);
    const arch = detail.architecture;
    const steps: TourStepView[] = [];
    const add = (s: Omit<TourStepView, 'id'>) => steps.push({ ...s, id: `tour-${productId}-${steps.length + 1}` });

    add({
        stage: 'Introduction',
        title: `What the ${name.toLowerCase()} is`,
        explanation: `${detail.description.value} ${detail.engineeringPurpose.value}`.trim(),
        evidence: detail.description.evidence,
        objective: `Say what the ${name.toLowerCase()} is for and where it is used.`,
        view: { focusNodeId: root.nodeId, highlightNodeIds: [], explodeFactor: 0, azimuthDeg: 35, elevationDeg: 20 },
        sources: labels(detail.description.sources),
    });

    add({
        stage: 'Construction',
        title: 'How it is built',
        explanation: `The hierarchy groups the ${name.toLowerCase()} into ${top.length} main ${top.length === 1 ? 'part' : 'parts'}: ${join(top.map((t) => t.name))}.${arch ? ` ${arch.mainAssembly}` : ''}`,
        evidence: arch ? 'Verified' : 'Inferred',
        objective: 'Name the main parts and the order they are grouped in.',
        view: { focusNodeId: root.nodeId, highlightNodeIds: top.map((t) => t.nodeId), explodeFactor: 0.7, azimuthDeg: 60, elevationDeg: 30 },
        sources: labels(detail.product.sources),
    });

    detail.tour.steps.forEach((s, i) => {
        const node = byId.get(s.highlightNodeId)!;
        const parent = node.parentNodeId ? byId.get(node.parentNodeId) : undefined;
        add({
            stage: node.entityType === 'internal-part' ? 'Internal part' : 'Component',
            title: s.title,
            explanation: `${s.explanation}${parent && parent.nodeId !== root.nodeId ? ` It is part of the ${parent.name.toLowerCase()}.` : ''}`,
            evidence: s.explanationEvidence,
            objective: s.learningObjective,
            view: { focusNodeId: node.nodeId, highlightNodeIds: [node.nodeId], explodeFactor: 0.6, azimuthDeg: 35 + (i + 1) * 25, elevationDeg: 25 },
            sources: labels(s.sources),
        });
    });

    // Relationships: recorded connections between parts of this product.
    const links: { from: TeardownNode; to: TeardownNode }[] = [];
    for (const n of nodes) {
        for (const c of getNodeConnections(productId, n.nodeId)) {
            const to = c.toNodeId ? byId.get(c.toNodeId) : undefined;
            if (to && !links.some((l) => (l.from === to && l.to === n) || (l.from === n && l.to === to))) links.push({ from: n, to });
        }
    }
    const shown = links.slice(0, 6);
    const relText = shown.length
        ? `Recorded connections: ${shown.map((l) => `${l.from.name} to ${l.to.name}`).join('; ')}.${links.length > shown.length ? ` ${links.length - shown.length} more are listed in the information cards.` : ''}`
        : '';
    const archText = arch ? ` Control: ${arch.controlSystem} Communication: ${arch.communicationSystem}` : '';
    add({
        stage: 'Relationships',
        title: 'How the parts work together',
        explanation: (relText + archText).trim() || INSUFFICIENT_INFORMATION,
        evidence: relText || arch ? 'Verified' : 'Generic',
        objective: 'Trace how power, motion and signals pass between the parts.',
        view: { focusNodeId: root.nodeId, highlightNodeIds: [...new Set(shown.flatMap((l) => [l.from.nodeId, l.to.nodeId]))].filter((id) => byId.has(id)), explodeFactor: 0.4, azimuthDeg: 120, elevationDeg: 35 },
        sources: labels(detail.product.sources),
    });

    const entry = PRODUCT_MODELS[productId];
    if (entry) {
        const sim = entry.simulation;
        add({
            stage: 'Operating sequence',
            title: 'Watch it work',
            explanation: `The simulation is now running the product. ${sim.relationships.join(' ')}`,
            evidence: 'Inferred',
            objective: 'Follow one command through the parts it passes, in order.',
            view: { focusNodeId: root.nodeId, highlightNodeIds: [], explodeFactor: 0, azimuthDeg: 30, elevationDeg: 20 },
            sources: labels(detail.operatingPrinciple.sources),
            simReset: true,
            simActions: entry.tourActions,
        });
        add({
            stage: 'Failure concepts',
            title: 'What can go wrong',
            explanation: sim.faults.map((f) => `${f.name}: ${f.symptoms}`).join(' '),
            evidence: sim.faults.every((f) => f.evidence === 'Verified') ? 'Verified' : 'Inferred',
            objective: 'Link each failure to the symptom it causes and the part to inspect.',
            view: { focusNodeId: root.nodeId, highlightNodeIds: [], explodeFactor: 0.5, azimuthDeg: 60, elevationDeg: 25 },
            sources: [...new Set(sim.faults.map((f) => f.source).filter((x): x is string => !!x))],
        });
    }

    const positions = top
        .map((t) => ({ t, p: getNodeInfo(productId, t.nodeId)?.position }))
        .filter((x) => x.t.entityType === 'internal-part' && x.p)
        .slice(0, 5)
        .map((x) => `${x.t.name}: ${x.p}`);
    add({
        stage: 'Assembled structure',
        title: 'Put back together',
        explanation: arch ? `${arch.mechanicalStructure} ${arch.safetySystem ? `Safety: ${arch.safetySystem}` : ''}`.trim() : positions.length ? `Where each part sits. ${positions.join('. ')}.` : INSUFFICIENT_INFORMATION,
        evidence: arch || positions.length ? 'Verified' : 'Generic',
        objective: 'Describe where the main parts sit when the product is assembled.',
        view: { focusNodeId: root.nodeId, highlightNodeIds: [], explodeFactor: 0, azimuthDeg: 35, elevationDeg: 20 },
        sources: labels(detail.product.sources),
    });

    add({
        stage: 'Working principle',
        title: 'Summary: how it works',
        explanation: detail.operatingPrinciple.value || INSUFFICIENT_INFORMATION,
        evidence: detail.operatingPrinciple.evidence,
        objective: `Explain in your own words how the ${name.toLowerCase()} works, from input to output.`,
        view: { focusNodeId: root.nodeId, highlightNodeIds: [], explodeFactor: 0, azimuthDeg: 35, elevationDeg: 20 },
        sources: labels(detail.operatingPrinciple.sources),
    });

    return { id: `guided-${productId}`, title: `Guided tour: ${name}`, steps };
}

/* ---------------- Product ---------------- */

function field(label: string, e: Evidenced<string | string[] | null>): OverviewField {
    return { label, value: e.value, evidence: e.evidence, sources: labels(e.sources) };
}

/** Concepts for a product made from one component: taken from its Parts Explorer record. */
function componentConcepts(componentId: string | null): KeyConcept[] {
    const c = componentId ? pe.components.find((x) => x.id === componentId) : undefined;
    if (!c) return [];
    const src = labels(c.base.sources);
    const out: KeyConcept[] = [];
    if (c.operationalSequence.length) out.push({ id: `${c.id}-sequence`, title: 'Operating sequence', body: c.operationalSequence.join(' Then: '), evidence: 'Verified', sources: src });
    if (c.systemImportance) out.push({ id: `${c.id}-importance`, title: 'Why it matters in the system', body: c.systemImportance, evidence: 'Verified', sources: src });
    if (c.removalOrFailureImpact) out.push({ id: `${c.id}-impact`, title: 'If it fails or is removed', body: c.removalOrFailureImpact, evidence: 'Verified', sources: src });
    if (c.secondaryFunctions.length) out.push({ id: `${c.id}-secondary`, title: 'Other functions', body: c.secondaryFunctions.join('. '), evidence: 'Verified', sources: src });
    return out;
}

function relatedModules(relatedLabIds: string[]): ModuleLink[] {
    const labModules = DASHBOARD_MODULES.filter((m) => m.progressSource.kind === 'labs' && m.progressSource.labIds.some((l) => relatedLabIds.includes(l)));
    return [...RELATED_MODULE_IDS.map((id) => DASHBOARD_MODULES.find((m) => m.id === id)!), ...labModules].map((m) => ({ id: m.id, label: m.name, href: m.href, available: m.implementation === 'built' && !!m.href }));
}

export function buildProductView(productId: string): ProductView | undefined {
    const detail = getProductDetail(productId);
    const tour = buildGuidedTour(productId);
    if (!detail || !tour) return undefined;
    const p = detail.product;
    const nodes = getAssemblySequence(productId);
    const meshes = getRequiredMeshNames(productId);
    // The recorded operating sequence and failure modes stay readable next to the simulation.
    const readOnly: ReadOnlySection[] = detail.modes
        .filter((m) => (m.modeId === 'operate' || m.modeId === 'fault-finding') && m.content.length)
        .map((m) => ({
            title: m.modeId === 'operate' ? 'Recorded operating sequence and controls' : 'Recorded failures and symptoms',
            reason: m.modeId === 'operate' ? 'From the research records. The simulation above is a simplified practice model of this sequence.' : 'From the failure records. The simulation shows only some of these, as practice faults.',
            items: m.content,
            evidence: m.contentEvidence,
        }));
    return {
        id: p.id,
        order: p.order,
        name: p.name,
        category: p.category,
        badge: p.order === 1 ? 'Proof of concept' : null,
        rootId: getRootNode(productId)!.nodeId,
        nodes: nodes.map(nodeView),
        cards: Object.fromEntries(nodes.map((n) => [n.nodeId, nodeCard(productId, n)])),
        tour,
        overview: [
            { label: 'Model specificity', value: p.modelSpecificityNote, evidence: 'Inferred', sources: [] },
            field('Research example model', p.researchExampleModel),
            field('Description', detail.description),
            field('Engineering purpose', detail.engineeringPurpose),
            field('Operating principle', detail.operatingPrinciple),
            field('Industrial applications', detail.industrialApplications),
            field('Operating parameters', detail.operatingParameters),
            field('Common failure modes', detail.commonFailureModes),
            field('Safety information', detail.safetyInformation),
            field('Learning objectives', detail.learningObjectives),
            { label: 'Related industries', value: detail.industries.map((i) => i.name), evidence: 'Verified', sources: [] },
            { label: 'Robot family and machine category', value: [detail.robotFamily?.name, detail.machineCategory].filter((x): x is string => !!x), evidence: 'Verified', sources: [] },
            ...(detail.architecture
                ? ([
                      ['Mechanical structure', detail.architecture.mechanicalStructure],
                      ['Electrical system', detail.architecture.electricalSystem],
                      ['Electronics', detail.architecture.electronicSystem],
                      ['Actuation', detail.architecture.actuationSystem],
                      ['Sensing', detail.architecture.sensingSystem],
                      ['Control', detail.architecture.controlSystem],
                      ['Communication', detail.architecture.communicationSystem],
                      ['Safety system', detail.architecture.safetySystem],
                  ] as [string, string][]).map(([label, value]): OverviewField => ({ label: `Architecture: ${label.toLowerCase()}`, value, evidence: 'Verified', sources: labels(p.sources) }))
                : []),
        ],
        concepts: PRODUCT_CONCEPTS[productId] ?? componentConcepts(p.rootComponentId),
        notices: PRODUCT_NOTICES[productId] ?? [],
        asset: {
            available: detail.asset.availability === 'available',
            missingTitle: PRODUCT_MODELS[productId]
                ? `No manufacturer or CAD model (GLB or glTF) is registered for the ${p.name.toLowerCase()}; the 3D view below is built by the platform. What a real model needs`
                : `No 3D model is registered for the ${p.name.toLowerCase()}. What would enable one`,
            requirements: [
                ...detail.asset.requirements,
                `${meshes.length} named parts are needed, one per hierarchy node, for example ${meshes.slice(0, 3).map((m) => m.meshName).join(', ')}.`,
                'GLB or glTF loads in the browser. STEP, STL, OBJ, URDF and USD must be converted to GLB first, keeping one named mesh per part.',
            ],
            statusLine: `Asset ID ${detail.asset.assetId}. Status: ${detail.asset.source}`,
        },
        readOnly,
        related: relatedModules(p.relatedLabIds),
        sources: labels(p.sources),
        tutorTopic: p.name,
        model: PRODUCT_MODELS[productId]?.model,
        simulation: PRODUCT_MODELS[productId]?.simulation,
        cad: PRODUCT_MODELS[productId]?.cad,
        card: PRODUCT_CARDS[productId],
        programme: PRODUCT_PROGRAMMES[productId],
    };
}

export const ROBOTICS_TEARDOWNS: TeardownConfig = {
    progressKey: TEARDOWN_PROGRESS_KEY,
    labels: {
        title: 'Product Teardowns',
        intro: 'Open a product, take it apart level by level, and read what each part does and what it connects to. The servo motor is the proof of concept; the robot arm, cobot, AMR, safety scanner and PLC cell use the same tools.',
        catalogue: 'Products',
        productNumber: (order) => `Product ${order}`,
        workspace: (name) => `Exploration workspace: ${name}`,
        schematicNotice:
            'Schematic drawn by the platform. No 3D model exists yet, so each numbered block stands for one part at the level shown. Block shapes, sizes and positions are a layout, not real dimensions.',
        hierarchy: 'Assembly hierarchy',
        info: 'Part information',
        tour: 'Guided tour',
        concepts: 'Key concepts',
        overview: 'Product overview and engineering information',
        readOnly: 'Operating and fault notes (read only)',
        related: 'Related learning',
        progress: 'Your teardown record',
        progressNote: 'Kept in this browser only. It counts parts you opened and tours you finished; it is not a score and is not sent to My Progress.',
        learnHint: 'Learn mode: the guided tour comes first. Each step sets the view for you, and the operating step runs the simulation.',
        exploreHint: 'Explore mode: choose any part in the 3D view or the hierarchy. The guided tour is further down the page.',
        simHint: 'Operate, Fault finding and Optimise use the product simulation under the 3D view. Every number it shows is a Practice simulation value.',
    },
    products: getAllProducts().map((p) => buildProductView(p.id)!),
};
