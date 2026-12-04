/**
 * Task 4 Parts Explorer: catalogue cards, search and combined filters.
 *
 * Search builds on the existing Feature 3 searchComponents (name, ID, category, family,
 * description, function, applications, machine, failures) and adds category and type labels,
 * industries, internal parts and technical keywords. Filters reuse filterComponents and add
 * the component type and 3D availability.
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { ComponentFamily } from '../../knowledge/schemas/types';
import type { EvidenceLabel } from '../../industry-map/schemas/explorer';
import { getProductsByComponent } from '../../product-teardowns/explorer/queries';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../relationships/engine';
import type { ComponentCoverageStatus, ExplorerComponentRecord } from '../schemas/types';
import { filterComponents, searchComponents } from '../search/filter';
import { COMPONENT_TYPE_LABEL, getComponentType, type ComponentType } from './classification';
import { getComponent3DStatus, getComponentEvidence } from './detail';

const pe = DEFAULT_PARTS_EXPLORER_DATASET;
const kd = DEFAULT_KNOWLEDGE_DATASET;

export interface ComponentCard {
    id: string;
    name: string;
    categoryId: string;
    categoryName: string;
    familyId: ComponentFamily;
    familyName: string;
    componentType: ComponentType;
    componentTypeLabel: string;
    shortDescription: string;
    coverageStatus: ComponentCoverageStatus;
    evidence: EvidenceLabel;
    /** Record availability shown on the card. */
    availability: 'Research record' | 'General engineering record';
    machineIds: string[];
    machineNames: string[];
    internalPartCount: number;
    has3DAsset: boolean;
    assetStatus: string;
    /** No images or illustrations exist in the repository; never an invented path. */
    illustration: null;
    teardownProductIds: string[];
}

const cardCache = new Map<string, ComponentCard>();

export function toComponentCard(component: ExplorerComponentRecord): ComponentCard {
    const hit = cardCache.get(component.id);
    if (hit) return hit;
    const machines = kd.machines.filter((m) => component.base.connections.compatibleMachineIds.includes(m.id));
    const type = getComponentType(component);
    const threeD = getComponent3DStatus(component.id);
    const card: ComponentCard = {
        id: component.id,
        name: component.name,
        categoryId: component.categoryId,
        categoryName: pe.categories.find((c) => c.id === component.categoryId)?.name ?? component.categoryId,
        familyId: component.familyId,
        familyName: pe.families.find((f) => f.id === component.familyId)?.name ?? component.familyId,
        componentType: type,
        componentTypeLabel: COMPONENT_TYPE_LABEL[type],
        shortDescription: component.base.identity.description,
        coverageStatus: component.coverageStatus,
        evidence: getComponentEvidence(component).label,
        availability: component.coverageStatus === 'research-verified' ? 'Research record' : 'General engineering record',
        machineIds: machines.map((m) => m.id),
        machineNames: machines.map((m) => m.name),
        internalPartCount: pe.internalParts.filter((p) => p.componentId === component.id).length,
        has3DAsset: threeD.available,
        assetStatus: threeD.status,
        illustration: null,
        teardownProductIds: getProductsByComponent(component.id).map((p) => p.id),
    };
    cardCache.set(component.id, card);
    return card;
}

export function getCatalogueCards(): ComponentCard[] {
    return pe.components.map(toComponentCard).sort((a, b) => a.name.localeCompare(b.name));
}

export function getComponentsByType(type: ComponentType): ExplorerComponentRecord[] {
    return pe.components.filter((c) => getComponentType(c) === type);
}

export function getCatalogueCounts() {
    const cards = getCatalogueCards();
    const count = <K extends string>(key: (c: ComponentCard) => K) => cards.reduce<Record<string, number>>((acc, c) => ({ ...acc, [key(c)]: (acc[key(c)] ?? 0) + 1 }), {});
    return {
        total: cards.length,
        byFamily: count((c) => c.familyId),
        byType: count((c) => c.componentType),
        byCategory: count((c) => c.categoryId),
        researchRecords: cards.filter((c) => c.coverageStatus === 'research-verified').length,
        generalEngineeringRecords: cards.filter((c) => c.coverageStatus === 'proposed-extension').length,
        with3DAsset: cards.filter((c) => c.has3DAsset).length,
    };
}

/* ---------------- Search ---------------- */

export interface CatalogueSearchResult {
    card: ComponentCard;
    score: number;
    matchedFields: string[];
}

function extraHaystack(component: ExplorerComponentRecord, card: ComponentCard): Record<string, string> {
    const machines = kd.machines.filter((m) => card.machineIds.includes(m.id));
    const industries = kd.industries.filter((i) => machines.some((m) => m.industryIds.includes(i.id))).map((i) => i.name);
    return {
        category: card.categoryName,
        family: card.familyName,
        type: card.componentTypeLabel,
        application: [...component.base.purpose.industrialApplications, ...industries].join(' '),
        machine: [...card.machineIds, ...card.machineNames].join(' '),
        technical: [
            ...component.base.workingPrinciple.technicalPrinciples,
            component.base.workingPrinciple.operatingMechanism,
            ...component.base.technicalInformation.operatingParameters,
            ...component.base.technicalInformation.inputSignals,
            ...component.base.technicalInformation.outputSignals,
            ...component.base.connections.interfaces,
        ].join(' '),
        internalParts: pe.internalParts.filter((p) => p.componentId === component.id).map((p) => p.name).join(' '),
        alternativeNames: component.alternativeNames.join(' '),
    };
}

/**
 * Searches by name, ID, category, family, type, application, machine name and technical
 * keywords. Multi-word queries must match every word somewhere in the record.
 * An empty or whitespace query returns no results (the catalogue itself is the default view).
 */
export function searchCatalogue(query: string): CatalogueSearchResult[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    const baseScores = new Map(searchComponents(q).map((r) => [r.component.id, r]));
    const results: CatalogueSearchResult[] = [];
    for (const component of pe.components) {
        const card = toComponentCard(component);
        const base = baseScores.get(component.id);
        const extra = extraHaystack(component, card);
        const everything = [component.id, component.name, component.base.identity.description, component.primaryFunction, ...Object.values(extra)].join(' ').toLowerCase();
        if (!tokens.every((t) => everything.includes(t))) continue;
        const matched = new Set(base?.matchedFields ?? []);
        let score = base?.score ?? 0;
        for (const [field, text] of Object.entries(extra)) {
            const lower = text.toLowerCase();
            const hits = tokens.filter((t) => lower.includes(t)).length;
            if (hits) {
                matched.add(field);
                score += hits;
            }
        }
        if (tokens.every((t) => component.name.toLowerCase().includes(t))) score += 10;
        results.push({ card, score, matchedFields: [...matched] });
    }
    return results.sort((a, b) => b.score - a.score || a.card.name.localeCompare(b.card.name));
}

/* ---------------- Combined filters ---------------- */

export interface CatalogueFilters {
    query?: string;
    categoryId?: string;
    familyId?: ComponentFamily;
    componentType?: ComponentType;
    /** Industrial application: an industry ID. */
    industryId?: string;
    machineId?: string;
    /** true = only components with a 3D asset; false = only components without one. */
    has3DAsset?: boolean;
    coverageStatus?: ComponentCoverageStatus;
}

export function hasActiveFilters(filters: CatalogueFilters): boolean {
    return Object.entries(filters).some(([, v]) => (typeof v === 'string' ? v.trim() !== '' : v !== undefined));
}

/** Applies every supplied filter together (logical AND). Search order is kept when a query is given. */
export function filterCatalogue(filters: CatalogueFilters = {}): ComponentCard[] {
    const query = filters.query?.trim() ?? '';
    const pool = filterComponents({
        categoryId: filters.categoryId || undefined,
        familyId: filters.familyId || undefined,
        machineId: (filters.machineId || undefined) as never,
        industryId: filters.industryId || undefined,
        coverageStatus: filters.coverageStatus || undefined,
    });
    const allowed = new Set(pool.map((c) => c.id));
    let cards = query ? searchCatalogue(query).map((r) => r.card) : getCatalogueCards();
    cards = cards.filter((c) => allowed.has(c.id));
    if (filters.componentType) cards = cards.filter((c) => c.componentType === filters.componentType);
    if (filters.has3DAsset !== undefined) cards = cards.filter((c) => c.has3DAsset === filters.has3DAsset);
    return cards;
}

export const EMPTY_FILTERS: CatalogueFilters = {};
