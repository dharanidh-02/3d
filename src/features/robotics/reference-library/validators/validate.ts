import { DASHBOARD_MODULES } from '../../dashboard/registry';
import type {
    UnifiedReferenceItem,
    ReferenceValidationIssue,
    ReferenceValidationReport,
} from '../schemas/types';
import {
    getAllReferences,
    getStandards,
    getEngineeringTools,
    getOpenSourceSoftware,
} from '../queries/retrieval';

const VALID_MODULE_IDS = new Set(DASHBOARD_MODULES.map((m) => m.id));

function isValidHttpsUrl(url: string | undefined): boolean {
    if (!url) return false;
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

export function validateReferenceLibrary(
    items: UnifiedReferenceItem[] = getAllReferences()
): ReferenceValidationReport {
    const errors: ReferenceValidationIssue[] = [];
    const warnings: ReferenceValidationIssue[] = [];

    const addError = (code: string, entityId: string, message: string) =>
        errors.push({ severity: 'error', code, entityId, message });

    const seenIds = new Set<string>();
    let verifiedCount = 0;

    for (const item of items) {
        if (!item.id?.trim()) {
            addError('MISSING_ID', item.id ?? '', 'Reference item is missing id.');
            continue;
        }
        if (seenIds.has(item.id)) {
            addError('DUPLICATE_ID', item.id, `Duplicate reference id "${item.id}".`);
        }
        seenIds.add(item.id);

        if (item.evidence === 'Verified') verifiedCount++;

        if (!item.sources || item.sources.length === 0) {
            warnings.push({
                severity: 'warning',
                code: 'MISSING_SOURCE',
                entityId: item.id,
                message: `Reference "${item.id}" has no source metadata.`,
            });
        }

        for (const modId of item.relatedModuleIds) {
            if (!VALID_MODULE_IDS.has(modId)) {
                addError(
                    'INVALID_MODULE_REF',
                    item.id,
                    `Reference "${item.id}" links to unknown module "${modId}".`
                );
            }
        }

        if (item.kind === 'standard') {
            if (!isValidHttpsUrl(item.officialUrl)) {
                addError('INVALID_URL', item.id, `Standard "${item.id}" has invalid officialUrl.`);
            }
            if (!item.access.copyrightNotice?.trim()) {
                addError('MISSING_COPYRIGHT', item.id, `Standard "${item.id}" lacks copyrightNotice.`);
            }
        } else if (item.kind === 'tool') {
            if (!isValidHttpsUrl(item.officialWebsite) || !isValidHttpsUrl(item.documentationUrl)) {
                addError('INVALID_URL', item.id, `Tool "${item.id}" has invalid website or docs URL.`);
            }
            if (!item.licensingInfo?.trim()) {
                addError('MISSING_LICENSE', item.id, `Tool "${item.id}" is missing licensingInfo.`);
            }
        } else {
            if (!isValidHttpsUrl(item.repositoryUrl) || !isValidHttpsUrl(item.documentationUrl)) {
                addError('INVALID_URL', item.id, `Software "${item.id}" has invalid repo or docs URL.`);
            }
            if (!item.license?.trim()) {
                addError('MISSING_LICENSE', item.id, `Software "${item.id}" is missing license.`);
            }
        }
    }

    return {
        valid: errors.length === 0,
        totals: {
            standards: getStandards().length,
            tools: getEngineeringTools().length,
            software: getOpenSourceSoftware().length,
            totalReferences: items.length,
            verifiedCount,
        },
        errors,
        warnings,
    };
}
