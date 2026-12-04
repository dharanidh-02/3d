import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    REFERENCE_LIBRARY_CATEGORIES,
    STANDARDS,
    ENGINEERING_TOOLS,
    OPEN_SOURCE_SOFTWARE,
    getAllReferences,
    getReferenceById,
    getReferencesByCategory,
    getStandards,
    getStandardByNumber,
    getStandardsByDomain,
    getEngineeringTools,
    getEngineeringToolById,
    getOpenSourceSoftware,
    getSoftwareById,
    getOfficialResourceUrl,
    getReferencesByModule,
    getRelatedReferences,
    filterReferences,
    searchReferences,
    validateReferenceLibrary,
} from '../index';
import { DASHBOARD_MODULES } from '../../dashboard/registry';

describe('Task 5: Reference Library', () => {
    it('covers all 6 reference library categories and all 4 required standard families', () => {
        assert.equal(REFERENCE_LIBRARY_CATEGORIES.length, 6);
        const families = new Set(getStandards().map((s) => s.family));
        assert.ok(families.has('ISO 10218'));
        assert.ok(families.has('ISO 13849'));
        assert.ok(families.has('IEC 61131'));
        assert.ok(families.has('IEC 62443'));
    });

    it('retrieves standards by number and domain with edition and publisher metadata', () => {
        const iso10218 = getStandardByNumber('ISO 10218-1');
        assert.ok(iso10218);
        assert.ok(iso10218.publisher.includes('ISO'));
        assert.ok(iso10218.editionInfo.includes('2025'));
        assert.ok(iso10218.access.copyrightNotice.length > 0);
        assert.ok(iso10218.access.officialLandingPage.startsWith('https://'));

        const cyberStandards = getStandardsByDomain('cybersecurity');
        assert.ok(cyberStandards.some((s) => s.family === 'IEC 62443'));
    });

    it('validates official resource URLs and prevents fabricated PDF links', () => {
        for (const item of getAllReferences()) {
            const url = getOfficialResourceUrl(item.id);
            assert.ok(url && url.startsWith('https://'), `Missing HTTPS URL for ${item.id}`);
            assert.ok(!url.toLowerCase().endsWith('.pdf'), `Unexpected direct PDF URL for ${item.id}`);
        }
    });

    it('includes engineering tools and open-source software with license classification', () => {
        assert.ok(getEngineeringTools().length >= 8);
        assert.ok(getOpenSourceSoftware().length >= 13);

        const solidworks = getEngineeringToolById('tool-solidworks-cad');
        assert.ok(solidworks);
        assert.equal(solidworks.classification, 'proprietary');

        const ros2 = getSoftwareById('oss-ros2');
        assert.ok(ros2);
        assert.equal(ros2.license, 'Apache-2.0');
    });

    it('supports search, category retrieval, and combined filtering', () => {
        const searchHits = searchReferences('ISO 13849');
        assert.ok(searchHits.length >= 2);
        assert.equal(searchHits[0].item.kind, 'standard');

        const safetyCat = getReferencesByCategory('functional-safety-standards');
        assert.ok(safetyCat.length >= 3);

        const filteredOss = filterReferences({
            category: 'open-source-software',
            license: 'Apache-2.0',
            moduleId: 'ai-vision-lab',
        });
        assert.ok(filteredOss.some((r) => r.id === 'oss-opencv'));

        const emptyResult = filterReferences({
            category: 'engineering-tools',
            standardFamily: 'ISO 10218',
        });
        assert.equal(emptyResult.length, 0);
    });

    it('retrieves item details, related modules, and cross-references', () => {
        const plcStd = getReferenceById('std-iec-61131-3');
        assert.ok(plcStd);
        assert.ok(plcStd.relatedModuleIds.includes('control-logic-lab'));

        const moduleRefs = getReferencesByModule('control-logic-lab');
        assert.ok(moduleRefs.some((r) => r.id === 'std-iec-61131-3'));
        assert.ok(moduleRefs.some((r) => r.id === 'oss-openplc'));

        const related = getRelatedReferences('std-iso-10218-1');
        assert.ok(related.some((r) => r.id === 'std-iso-10218-2'));
    });

    it('handles missing IDs and empty queries gracefully', () => {
        assert.equal(getReferenceById('does-not-exist'), undefined);
        assert.equal(getStandardByNumber('   '), undefined);
        assert.deepEqual(getStandardsByDomain(''), []);
        assert.equal(getOfficialResourceUrl('does-not-exist'), undefined);
        assert.deepEqual(getRelatedReferences('does-not-exist'), []);
        assert.deepEqual(searchReferences('   '), []);
    });

    it('passes validateReferenceLibrary with zero errors and valid evidence labels', () => {
        const report = validateReferenceLibrary();
        assert.equal(report.valid, true, JSON.stringify(report.errors));
        assert.equal(report.errors.length, 0);
        assert.equal(report.totals.standards, STANDARDS.length);
        assert.equal(report.totals.tools, ENGINEERING_TOOLS.length);
        assert.equal(report.totals.software, OPEN_SOURCE_SOFTWARE.length);
        assert.ok(report.totals.verifiedCount > 0);
    });

    it('is wired into sector navigation and dashboard registry', () => {
        const sectorSrc = fs.readFileSync(
            path.resolve(process.cwd(), 'src/features/robotics/sector.ts'),
            'utf8'
        );
        assert.ok(sectorSrc.includes("href: '/references'"), 'Expected /references in sector.ts');
        assert.ok(sectorSrc.includes("label: 'Reference Library'"), 'Expected Reference Library label in sector.ts');

        const regEntry = DASHBOARD_MODULES.find((m) => m.id === 'reference-library');
        assert.ok(regEntry);
        assert.equal(regEntry.href, '/references');
        assert.equal(regEntry.implementation, 'built');
    });
});
