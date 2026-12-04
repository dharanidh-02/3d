import type {
    StandardRecord,
    EngineeringToolRecord,
    OpenSourceSoftwareRecord,
    UnifiedReferenceItem,
    ReferenceCategory,
    ReferenceFilterCriteria,
    ReferenceSearchResult,
} from '../schemas/types';
import { STANDARDS } from '../data/standards';
import { ENGINEERING_TOOLS } from '../data/tools';
import { OPEN_SOURCE_SOFTWARE } from '../data/software';

export const REFERENCE_LIBRARY_CATEGORIES: Array<{
    id: ReferenceCategory;
    label: string;
    description: string;
}> = [
    {
        id: 'industrial-robotics-standards',
        label: 'Industrial Robotics Standards',
        description: 'ISO 10218-1 and ISO 10218-2 safety requirements for industrial robots and robot cells.',
    },
    {
        id: 'functional-safety-standards',
        label: 'Functional Safety Standards',
        description: 'ISO 13849-1/-2 and ISO 13855 control-system performance levels and safeguard positioning.',
    },
    {
        id: 'plc-and-industrial-control-standards',
        label: 'PLC & Industrial Control Standards',
        description: 'IEC 61131-3 programmable controller programming languages (LD, FBD, ST, SFC).',
    },
    {
        id: 'industrial-cybersecurity-standards',
        label: 'Industrial Cybersecurity Standards',
        description: 'IEC 62443 OT risk assessment, zones, conduits, and system security levels.',
    },
    {
        id: 'engineering-tools',
        label: 'Engineering Tools',
        description: 'CAD, electrical design, OLP/virtual commissioning, control, PLC IDEs, and diagnostics.',
    },
    {
        id: 'open-source-software',
        label: 'Open-Source Software',
        description: 'Verified open-source middleware, simulators, planners, vision, OPC UA, and AI frameworks.',
    },
];

export function getAllReferences(): UnifiedReferenceItem[] {
    return [...STANDARDS, ...ENGINEERING_TOOLS, ...OPEN_SOURCE_SOFTWARE];
}

export function getReferenceById(referenceId: string): UnifiedReferenceItem | undefined {
    return getAllReferences().find((r) => r.id === referenceId);
}

export function getReferencesByCategory(category: ReferenceCategory): UnifiedReferenceItem[] {
    return getAllReferences().filter((r) => r.category === category);
}

export function getStandards(): StandardRecord[] {
    return STANDARDS;
}

export function getStandardByNumber(standardNumber: string): StandardRecord | undefined {
    const q = standardNumber.trim().toLowerCase();
    if (!q) return undefined;
    return STANDARDS.find(
        (s) => s.standardNumber.toLowerCase() === q || s.standardNumber.toLowerCase().includes(q)
    );
}

export function getStandardsByDomain(domain: string): StandardRecord[] {
    const q = domain.trim().toLowerCase();
    if (!q) return [];
    return STANDARDS.filter((s) => s.technicalDomain.toLowerCase().includes(q));
}

export function getEngineeringTools(): EngineeringToolRecord[] {
    return ENGINEERING_TOOLS;
}

export function getEngineeringToolById(toolId: string): EngineeringToolRecord | undefined {
    return ENGINEERING_TOOLS.find((t) => t.id === toolId);
}

export function getOpenSourceSoftware(): OpenSourceSoftwareRecord[] {
    return OPEN_SOURCE_SOFTWARE;
}

export function getSoftwareById(softwareId: string): OpenSourceSoftwareRecord | undefined {
    return OPEN_SOURCE_SOFTWARE.find((s) => s.id === softwareId);
}

export function getOfficialResourceUrl(resourceId: string): string | undefined {
    const item = getReferenceById(resourceId);
    if (!item) return undefined;
    if (item.kind === 'standard') return item.officialUrl;
    if (item.kind === 'tool') return item.officialWebsite;
    return item.repositoryUrl;
}

export function getReferencesByModule(moduleId: string): UnifiedReferenceItem[] {
    return getAllReferences().filter((r) => r.relatedModuleIds.includes(moduleId));
}

export function getRelatedReferences(resourceId: string): UnifiedReferenceItem[] {
    const item = getReferenceById(resourceId);
    if (!item) return [];

    const relatedIds = new Set<string>();

    if (item.kind === 'standard') {
        for (const t of ENGINEERING_TOOLS) {
            if (t.relatedStandardIds.includes(item.id)) relatedIds.add(t.id);
        }
        for (const sw of OPEN_SOURCE_SOFTWARE) {
            if (sw.relatedStandardIds.includes(item.id)) relatedIds.add(sw.id);
        }
        for (const other of STANDARDS) {
            if (other.id !== item.id && other.family === item.family) relatedIds.add(other.id);
        }
    } else if (item.kind === 'tool') {
        for (const sid of item.relatedStandardIds) relatedIds.add(sid);
        for (const swid of item.relatedSoftwareIds) relatedIds.add(swid);
    } else {
        for (const sid of item.relatedStandardIds) relatedIds.add(sid);
        for (const t of ENGINEERING_TOOLS) {
            if (t.relatedSoftwareIds.includes(item.id)) relatedIds.add(t.id);
        }
    }

    return getAllReferences().filter((r) => relatedIds.has(r.id));
}

export function filterReferences(criteria: ReferenceFilterCriteria): UnifiedReferenceItem[] {
    let pool = getAllReferences();

    if (criteria.category) {
        pool = pool.filter((r) => r.category === criteria.category);
    }
    if (criteria.standardFamily) {
        pool = pool.filter((r) => r.kind === 'standard' && r.family === criteria.standardFamily);
    }
    if (criteria.technicalDomain?.trim()) {
        const dom = criteria.technicalDomain.trim().toLowerCase();
        pool = pool.filter((r) => {
            if (r.kind === 'standard') return r.technicalDomain.toLowerCase().includes(dom);
            if (r.kind === 'tool') return r.toolCategory.toLowerCase().includes(dom);
            return r.softwareCategory.toLowerCase().includes(dom);
        });
    }
    if (criteria.classification) {
        pool = pool.filter((r) => {
            if (r.kind === 'tool') return r.classification === criteria.classification;
            if (r.kind === 'software') return criteria.classification === 'open-source';
            return false;
        });
    }
    if (criteria.license?.trim()) {
        const lic = criteria.license.trim().toLowerCase();
        pool = pool.filter((r) => {
            if (r.kind === 'software') return r.license.toLowerCase().includes(lic);
            if (r.kind === 'tool') return r.licensingInfo.toLowerCase().includes(lic);
            return false;
        });
    }
    if (criteria.availability) {
        pool = pool.filter((r) => {
            if (r.kind === 'standard') return r.access.availabilityStatus === criteria.availability;
            if (r.kind === 'software') return criteria.availability === 'Open Source';
            return r.classification === 'open-source'
                ? criteria.availability === 'Open Source'
                : criteria.availability === 'Commercial / Paywalled';
        });
    }
    if (criteria.moduleId) {
        pool = pool.filter((r) => r.relatedModuleIds.includes(criteria.moduleId!));
    }

    return pool;
}

export function searchReferences(query: string): ReferenceSearchResult[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const results: ReferenceSearchResult[] = [];

    for (const item of getAllReferences()) {
        let score = 0;
        const matchedFields: string[] = [];

        if (item.id.toLowerCase() === q || item.name.toLowerCase() === q) {
            score += 15;
            matchedFields.push('name');
        } else if (item.name.toLowerCase().includes(q)) {
            score += 8;
            matchedFields.push('name');
        }

        if (item.kind === 'standard') {
            if (item.standardNumber.toLowerCase().includes(q)) {
                score += 12;
                matchedFields.push('standardNumber');
            }
            if (item.publisher.toLowerCase().includes(q)) {
                score += 4;
                matchedFields.push('publisher');
            }
            if (
                item.technicalDomain.toLowerCase().includes(q) ||
                item.keyConcepts.some((c) => c.toLowerCase().includes(q))
            ) {
                score += 4;
                matchedFields.push('domain/concepts');
            }
        } else if (item.kind === 'tool') {
            if (item.toolCategory.toLowerCase().includes(q)) {
                score += 5;
                matchedFields.push('category');
            }
            if (item.keyCapabilities.some((c) => c.toLowerCase().includes(q))) {
                score += 3;
                matchedFields.push('capabilities');
            }
        } else {
            if (item.softwareCategory.toLowerCase().includes(q)) {
                score += 5;
                matchedFields.push('category');
            }
            if (item.license.toLowerCase().includes(q)) {
                score += 4;
                matchedFields.push('license');
            }
            if (item.mainFeatures.some((f) => f.toLowerCase().includes(q))) {
                score += 3;
                matchedFields.push('features');
            }
        }

        if (item.description.toLowerCase().includes(q)) {
            score += 3;
            matchedFields.push('description');
        }

        if (item.relatedModuleIds.some((m) => m.toLowerCase().includes(q))) {
            score += 3;
            matchedFields.push('relatedModule');
        }

        if (score > 0) {
            results.push({ item, matchedFields, score });
        }
    }

    return results.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
}
