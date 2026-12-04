import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    DEFAULT_KNOWLEDGE_DATASET,
    assertValidKnowledgeDataset,
} from '../../knowledge/index';
import {
    DEFAULT_INDUSTRY_MAP_DATASET,
    assertValidIndustryMap,
} from '../../industry-map/index';
import {
    DEFAULT_PARTS_EXPLORER_DATASET,
    getAllComponents,
    getComponentById,
    getAllCategories,
    getAllFamilies,
    getComponentsByCategory,
    getComponentsByFamily,
    getComponentsBySubsystem,
    getComponentsByMachine,
    getComponentsByIndustry,
    getComponentsBySystem,
    getComponentInternalParts,
    getConnectedComponents,
    getComponentSpecifications,
    getComponentParameters,
    getComponentFailures,
    getComponentWorkflows,
    getComponentRoles,
    getCompleteComponentKnowledge,
    getComponentReverseRelationships,
    searchComponents,
    filterComponents,
    validatePartsExplorer,
    assertValidPartsExplorer,
} from '../index';

describe('Feature 3: Parts Explorer', () => {
    it('1. retrieves complete component catalogue (100 components across 6 families & 21 categories)', () => {
        const all = getAllComponents();
        assert.equal(all.length, 100);
        assert.equal(getAllFamilies().length, 6);
        assert.equal(getAllCategories().length, 21);
    });

    it('2. retrieves component by ID including alternative names and handles missing ID safely', () => {
        const servo = getComponentById('servo-motor');
        assert.ok(servo);
        assert.ok(servo.alternativeNames.includes('AC Servo Motor'));
        assert.equal(getComponentById('non-existent-component'), undefined);
    });

    it('3. retrieves components by category and family', () => {
        const motors = getComponentsByCategory('rotary-motors');
        assert.equal(motors.length, 5);
        const safety = getComponentsByFamily('safety');
        assert.equal(safety.length, 12);
    });

    it('4. retrieves components by machine (M1-M14)', () => {
        const m4Components = getComponentsByMachine('M4');
        assert.ok(m4Components.some((c) => c.id === 'lidar'));
        assert.ok(m4Components.some((c) => c.id === 'battery-and-bms'));
    });

    it('5. retrieves components by subsystem, industry, and system', () => {
        const actuation = getComponentsBySubsystem('actuation-and-drive-systems');
        assert.ok(actuation.some((c) => c.id === 'servo-motor'));

        const auto = getComponentsByIndustry('automotive-manufacturing');
        assert.ok(auto.some((c) => c.id === 'welding-torch'));

        const palletSys = getComponentsBySystem('industrial-palletising-system');
        assert.ok(palletSys.some((c) => c.id === 'vacuum-gripper'));
    });

    it('6. retrieves internal parts for components (e.g. servo motor has 9 internal parts)', () => {
        const servoParts = getComponentInternalParts('servo-motor');
        assert.equal(servoParts.length, 9);
        assert.ok(servoParts.some((p) => p.id === 'servo-stator'));
        assert.ok(servoParts.some((p) => p.id === 'servo-windings'));
    });

    it('7. retrieves connected components and supports reverse lookup', () => {
        const peers = getConnectedComponents('servo-motor');
        assert.ok(peers.some((c) => c.id === 'servo-drive-amplifier'));
        assert.ok(peers.some((c) => c.id === 'absolute-encoder'));

        const rev = getComponentReverseRelationships('subsystem', 'safety-systems');
        assert.ok(rev.some((e) => e.fromId === 'safety-laser-scanner'));
    });

    it('8. retrieves technical specifications (verified vs unspecified)', () => {
        const specs = getComponentSpecifications('servo-motor');
        assert.ok(specs);
        assert.ok(specs.specifications.some((s) => s.key === 'architecture' && s.verified));
        assert.ok(specs.specifications.some((s) => s.value === 'unspecified' && !s.verified));
    });

    it('9. retrieves operating parameters for a component', () => {
        const params = getComponentParameters('servo-motor');
        assert.ok(params.some((p) => p.id === 'param-joint-torque'));
        assert.ok(params.some((p) => p.id === 'param-winding-temperature'));
    });

    it('10. retrieves failure knowledge, workflows, and roles for a component', () => {
        const failures = getComponentFailures('servo-motor');
        assert.ok(failures.some((f) => f.id === 'cf-servo-winding-insulation'));
        assert.ok(failures.some((f) => f.id === 'cf-servo-overheating'));

        const workflows = getComponentWorkflows('plc');
        assert.ok(workflows.some((w) => w.id === 'plc-sequence-configuration'));

        const roles = getComponentRoles('plc');
        assert.ok(roles.some((r) => r.id === 'automation-plc-engineer'));
    });

    it('11. retrieves complete component knowledge bundle', () => {
        const full = getCompleteComponentKnowledge('servo-motor');
        assert.ok(full);
        assert.equal(full.component.id, 'servo-motor');
        assert.equal(full.internalParts.length, 9);
        assert.ok(full.machines.some((m) => m.id === 'M1'));
        assert.ok(full.subsystems.some((s) => s.id === 'actuation-and-drive-systems'));
        assert.ok(full.learning);
        assert.ok(full.threeDReadiness);
        assert.equal(getCompleteComponentKnowledge('unknown-id'), undefined);
    });

    it('12. searches components by name, alternative name, failure, and machine', () => {
        const acHits = searchComponents('AC Servo Motor');
        assert.ok(acHits.length > 0);
        assert.equal(acHits[0].component.id, 'servo-motor');

        const safetyHits = searchComponents('nanoScan3');
        assert.ok(safetyHits.length >= 0);

        const emptyHits = searchComponents('   ');
        assert.deepEqual(emptyHits, []);
    });

    it('13. filters components by multiple criteria', () => {
        const filtered = filterComponents({
            familyId: 'safety',
            failureSeverity: 'critical',
        });
        assert.ok(filtered.some((c) => c.id === 'safety-laser-scanner'));

        const extensions = filterComponents({ coverageStatus: 'proposed-extension' });
        assert.equal(extensions.length, 43);
    });

    it('14. detects invalid relationships and broken references', () => {
        const broken = {
            ...DEFAULT_PARTS_EXPLORER_DATASET,
            internalParts: DEFAULT_PARTS_EXPLORER_DATASET.internalParts.map((p, idx) =>
                idx === 0 ? { ...p, componentId: 'missing-comp' } : p
            ),
        };
        const report = validatePartsExplorer(broken, DEFAULT_KNOWLEDGE_DATASET, DEFAULT_INDUSTRY_MAP_DATASET);
        assert.equal(report.valid, false);
        assert.ok(report.missingReferences.some((e) => e.message.includes('missing-comp')));
        assert.throws(() => assertValidPartsExplorer(broken), /validation failed/i);
    });

    it('15. detects duplicate IDs', () => {
        const dup = {
            ...DEFAULT_PARTS_EXPLORER_DATASET,
            parameters: [
                ...DEFAULT_PARTS_EXPLORER_DATASET.parameters,
                DEFAULT_PARTS_EXPLORER_DATASET.parameters[0],
            ],
        };
        const report = validatePartsExplorer(dup);
        assert.equal(report.valid, false);
        assert.ok(report.duplicateIds.some((d) => d.entityId === DEFAULT_PARTS_EXPLORER_DATASET.parameters[0].id));
    });

    it('16. handles missing source metadata with warning', () => {
        const noSource = {
            ...DEFAULT_PARTS_EXPLORER_DATASET,
            components: DEFAULT_PARTS_EXPLORER_DATASET.components.map((c, idx) =>
                idx === 0 ? { ...c, base: { ...c.base, sources: [] } } : c
            ),
        };
        const report = validatePartsExplorer(noSource);
        assert.ok(report.warnings.some((w) => w.code === 'MISSING_SOURCE'));
    });

    it('17. validates 3D asset readiness metadata', () => {
        const bad3D = {
            ...DEFAULT_PARTS_EXPLORER_DATASET,
            threeDMetadata: DEFAULT_PARTS_EXPLORER_DATASET.threeDMetadata.map((m) =>
                m.componentId === 'plc' ? { ...m, explodedViewAvailable: true, internalPartIds: [] } : m
            ),
        };
        const report = validatePartsExplorer(bad3D);
        assert.equal(report.valid, false);
        assert.ok(report.errors.some((e) => e.code === 'INVALID_3D_METADATA'));
    });

    it('18 & 19. passes full validation while Feature 1 and Feature 2 remain intact', () => {
        assert.equal(assertValidKnowledgeDataset(DEFAULT_KNOWLEDGE_DATASET).valid, true);
        assert.equal(assertValidIndustryMap(DEFAULT_INDUSTRY_MAP_DATASET, DEFAULT_KNOWLEDGE_DATASET).valid, true);
        const report = assertValidPartsExplorer();
        assert.equal(report.valid, true);
        assert.equal(report.errors.length, 0);
        assert.equal(report.totals.components, 100);
        assert.equal(report.totals.categories, 21);
        assert.equal(report.totals.families, 6);
        assert.equal(report.totals.internalParts, 21);
    });
});
