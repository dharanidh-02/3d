/**
 * Task 2 Industry Map: the robot classification hierarchy and its search and filters.
 * Category (research §2.6.1 class) → family (team reference) → subtype (team reference) →
 * robot type (knowledge base, detailed families only).
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type { FamilyCategory, FamilyCoverage, RobotFamilyRecord } from '../schemas/explorer';
import { INSUFFICIENT_INFORMATION } from '../schemas/explorer';
import { FAMILY_CATEGORIES, SUBTYPE_CLASSIFICATIONS } from '../data/familyCategories';
import { ROBOT_FAMILIES } from '../data/robotFamilies';

const kd = DEFAULT_KNOWLEDGE_DATASET;

export function getFamilyCategories(): FamilyCategory[] {
    return FAMILY_CATEGORIES;
}

export function getCategoryOfFamily(familyId: string): FamilyCategory | undefined {
    return FAMILY_CATEGORIES.find((c) => c.familyIds.includes(familyId));
}

export interface FamilyFilters {
    query?: string;
    categoryId?: string | null;
    coverage?: FamilyCoverage | null;
}

export interface FamilyMatch {
    family: RobotFamilyRecord;
    category: FamilyCategory;
    /** Subtypes that matched the search text (empty when there is no search or the family name matched). */
    matchedSubtypes: string[];
}

/** Families in team-reference order that pass every active filter. */
export function filterFamilies(filters: FamilyFilters = {}): FamilyMatch[] {
    const q = (filters.query ?? '').trim().toLowerCase();
    const out: FamilyMatch[] = [];
    for (const family of [...ROBOT_FAMILIES].sort((a, b) => a.number - b.number)) {
        const category = getCategoryOfFamily(family.id)!;
        if (filters.categoryId && category.id !== filters.categoryId) continue;
        if (filters.coverage && family.coverage !== filters.coverage) continue;
        let matchedSubtypes: string[] = [];
        if (q) {
            matchedSubtypes = family.subtypes.filter((s) => s.toLowerCase().includes(q));
            const typeNames = kd.classifications.filter((c) => family.classificationIds.includes(c.id)).map((c) => c.name.toLowerCase());
            const direct = family.name.toLowerCase().includes(q) || family.description.value.toLowerCase().includes(q) || category.name.toLowerCase().includes(q) || typeNames.some((n) => n.includes(q));
            if (!direct && !matchedSubtypes.length) continue;
        }
        out.push({ family, category, matchedSubtypes });
    }
    return out;
}

/** Category → families → subtypes, for the hierarchy view. Categories with no matching family are dropped. */
export function getClassificationTree(filters: FamilyFilters = {}) {
    const matches = filterFamilies(filters);
    return FAMILY_CATEGORIES.map((category) => ({ category, families: matches.filter((m) => m.category.id === category.id) })).filter((g) => g.families.length > 0);
}

export function getSubtypeDetail(familyId: string, subtype: string) {
    const family = ROBOT_FAMILIES.find((f) => f.id === familyId);
    if (!family || !family.subtypes.includes(subtype)) return undefined;
    const ids = SUBTYPE_CLASSIFICATIONS[familyId]?.[subtype] ?? [];
    const robotTypes = kd.classifications.filter((c) => ids.includes(c.id));
    return {
        family,
        category: getCategoryOfFamily(familyId)!,
        subtype,
        robotTypes,
        machines: kd.machines.filter((m) => m.classificationIds.some((c) => ids.includes(c))),
        /** Shown when the knowledge base holds no record for the subtype. */
        statement: robotTypes.length ? null : INSUFFICIENT_INFORMATION,
        note: robotTypes.length
            ? 'The subtype name comes from the team classification reference. Matching it to the robot types below is an inference.'
            : 'The team classification reference lists this subtype by name only. The Sector Research does not describe it.',
    };
}
