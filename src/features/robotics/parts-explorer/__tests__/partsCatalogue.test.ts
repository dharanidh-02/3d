import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { INSUFFICIENT_INFORMATION } from '../../industry-map/schemas/explorer';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { findNodeByEntity } from '../../product-teardowns/explorer/hierarchy';
import { DEFAULT_PARTS_EXPLORER_DATASET, RESEARCH_NAMED_COMPONENTS, assertValidPartsExplorer, getAllComponents, getComponentById, getComponentsByCategory, getComponentsByFamily, getComponentsByMachine, getComponentInternalParts } from '../index';
import {
    COMPONENT_TYPE_LABEL,
    TIMELINE_TYPES,
    getComponentType,
    getComponentsByType,
    getCatalogueCards,
    getCatalogueCounts,
    searchCatalogue,
    filterCatalogue,
    hasActiveFilters,
    getComponentDetail,
    getComponentSpecificationTable,
    parseNumericRange,
    isValidUnit,
    getComponentConnections,
    getRelatedComponents,
    findConnectionPath,
    classifyConnection,
    getComponentTroubleshooting,
    getComponentLearning,
    getComponentsByLearningPath,
    getComponentsByExperiment,
    getComponent3DStatus,
    getComponentTraceability,
    validatePartsCatalogue,
    type ComponentType,
} from '../catalogue/index';

const ROOT = process.cwd();
const pe = DEFAULT_PARTS_EXPLORER_DATASET;
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('Task 4: Parts Explorer', () => {
    it('1–2. catalogue retrieval: 100 research-aligned components, categorised', () => {
        const cards = getCatalogueCards();
        assert.equal(cards.length, 100);
        assert.equal(getAllComponents().length, 100);
        const counts = getCatalogueCounts();
        assert.deepEqual([counts.total, counts.researchRecords, counts.generalEngineeringRecords], [100, 57, 43]);
        assert.equal(Object.keys(counts.byFamily).length, 6);
        assert.equal(Object.keys(counts.byCategory).length, 21);
        for (const t of TIMELINE_TYPES) assert.ok((counts.byType[t] ?? 0) >= 10, `${COMPONENT_TYPE_LABEL[t]} has ${counts.byType[t]}`);
        assert.equal(Object.values(counts.byType).reduce((a, b) => a + b, 0), 100, 'every component has exactly one type');
        for (const c of cards) {
            assert.ok(c.name && c.categoryName && c.familyName && c.shortDescription && c.componentTypeLabel, c.id);
            assert.equal(c.illustration, null, 'no invented image path');
        }
        // Timeline examples resolve to records: drives, encoders, gearboxes, PLC modules, sensors, safety devices, end effectors.
        for (const id of ['servo-drive-amplifier', 'absolute-encoder', 'gearbox', 'digital-io-module', 'photoelectric-sensor', 'safety-laser-scanner', 'parallel-gripper']) assert.ok(getComponentById(id), id);
        assert.equal(getComponentType(getComponentById('servo-drive-amplifier')!), 'motion-drive');
        assert.equal(getComponentType(getComponentById('resolver')!), 'feedback-measurement');
        assert.ok(ids(getComponentsByType('safety')).includes('enabling-switch'));
        assert.ok(ids(getComponentsByCategory('plc-and-io')).includes('analog-io-module'));
        assert.ok(ids(getComponentsByFamily('end-effector')).includes('spot-weld-gun'));
    });

    it('3. no duplicate component IDs; new records do not repeat existing parts', () => {
        const all = ids(getAllComponents());
        assert.equal(new Set(all).size, all.length);
        assert.equal(RESEARCH_NAMED_COMPONENTS.length, 36);
        const internalPartIds = new Set(ids(pe.internalParts));
        for (const c of RESEARCH_NAMED_COMPONENTS) {
            assert.ok(!internalPartIds.has(c.id), `${c.id} duplicates an internal part`);
            assert.ok(c.sources.length > 0 && c.sources.every((s) => s.section && s.note), `${c.id} must cite where it is named`);
            assert.ok(c.technicalInformation.specifications.every((s) => s.includes(INSUFFICIENT_INFORMATION)), `${c.id} must not state ratings`);
        }
        const duplicated = { ...pe, components: [...pe.components, pe.components[0]] };
        assert.ok(validatePartsCatalogue(duplicated).errors.some((e) => e.code === 'DUPLICATE_ID'));
        assert.deepEqual(validatePartsCatalogue().errors, []);
        assert.doesNotThrow(() => assertValidPartsExplorer());
    });

    it('4. search by name, ID, category, family, type, application, machine and technical keyword', () => {
        assert.equal(searchCatalogue('servo drive')[0].card.id, 'servo-drive-amplifier');
        assert.equal(searchCatalogue('plc')[0].card.id, 'plc');
        assert.ok(searchCatalogue('gearbox').some((r) => r.card.id === 'planetary-gearbox'));
        assert.ok(searchCatalogue('safety').some((r) => r.card.id === 'light-curtain'));
        assert.ok(searchCatalogue('end effectors').some((r) => r.card.familyId === 'end-effector'), 'type label');
        assert.ok(searchCatalogue('palletising').length > 0, 'application');
        assert.ok(searchCatalogue('autonomous mobile robot').some((r) => r.card.id === 'lidar'), 'machine name');
        assert.ok(searchCatalogue('M4').some((r) => r.card.machineIds.includes('M4')), 'machine ID');
        assert.ok(searchCatalogue('strain gauges').some((r) => r.card.id === 'load-cell'), 'technical keyword');
        assert.ok(searchCatalogue('stator').some((r) => r.card.id === 'servo-motor'), 'internal part name');
        assert.deepEqual(searchCatalogue(''), []);
        assert.deepEqual(searchCatalogue('   '), []);
        assert.deepEqual(searchCatalogue('zzqx-nothing'), []);
        const a = searchCatalogue('encoder');
        assert.deepEqual(a.map((r) => r.card.id), searchCatalogue('encoder').map((r) => r.card.id), 'deterministic order');
        assert.ok(a[0].score >= a[a.length - 1].score);
    });

    it('5. combined filters apply together and can be cleared', () => {
        assert.equal(filterCatalogue({}).length, 100);
        const safetyOnRobot = filterCatalogue({ componentType: 'safety', machineId: 'M1' });
        assert.ok(safetyOnRobot.length > 0 && safetyOnRobot.every((c) => c.componentType === 'safety' && c.machineIds.includes('M1')));
        const narrowed = filterCatalogue({ familyId: 'manipulator-and-motion', categoryId: 'position-encoders' });
        assert.deepEqual(narrowed.map((c) => c.id).sort(), ['absolute-encoder', 'incremental-encoder', 'linear-encoder', 'resolver']);
        const withQuery = filterCatalogue({ query: 'encoder', componentType: 'feedback-measurement' });
        assert.ok(withQuery.length > 0 && withQuery.every((c) => c.componentType === 'feedback-measurement'));
        const byIndustry = filterCatalogue({ industryId: 'warehousing-and-logistics', familyId: 'mobile-robotics' });
        assert.ok(byIndustry.some((c) => c.id === 'battery-and-bms') && byIndustry.every((c) => c.familyId === 'mobile-robotics'));
        assert.deepEqual(filterCatalogue({ familyId: 'safety', categoryId: 'rotary-motors' }), [], 'contradictory filters give nothing');
        assert.equal(filterCatalogue({ query: 'zzqx-nothing' }).length, 0);
        assert.equal(hasActiveFilters({}), false);
        assert.equal(hasActiveFilters({ query: '  ' }), false);
        assert.equal(hasActiveFilters({ has3DAsset: false }), true);
        assert.equal(filterCatalogue({ coverageStatus: 'research-verified' }).length, 57);
    });

    it('6. component detail returns the record sections, and nothing for unknown IDs', () => {
        const d = getComponentDetail('servo-motor')!;
        assert.equal(d.evidence.label, 'Verified');
        assert.ok(d.overview && d.engineeringPurpose.why && d.workingPrinciple.mechanism);
        assert.ok(d.inputs.length && d.outputs.length && d.applications.length && d.advantages.length && d.limitations.length && d.maintenance.length);
        assert.ok(d.machines.some((m) => m.id === 'M1') && d.subsystems.length && d.industries.length && d.robotFamilies.length);
        assert.equal(d.internalParts.length, 9);
        assert.equal(getComponentDetail('no-such-part'), undefined);
        const general = getComponentDetail('resolver')!;
        assert.equal(general.evidence.label, 'Generic');
        assert.ok(general.evidence.note.includes('general engineering'));
        assert.equal(general.internalParts.length, 0, 'no internal parts are invented');
        for (const c of getAllComponents()) assert.ok(getComponentDetail(c.id), c.id);
    });

    it('7–8. technical specifications: structured, sourced, valid units, nothing fabricated', () => {
        const plc = getComponentSpecificationTable('plc');
        const scan = plc.rows.find((r) => r.key === 'scan_time')!;
        assert.deepEqual([scan.min, scan.max, scan.unit, scan.dataType, scan.operatingRange], [1, 20, 'ms', 'range', '1–20 ms']);
        assert.equal(scan.evidence, 'Verified');
        assert.ok(scan.sources.length > 0);
        assert.ok(plc.unverified.some((u) => u.statement === INSUFFICIENT_INFORMATION), 'unverified items are stated, not filled in');
        const servo = getComponentSpecificationTable('servo-motor');
        assert.ok(servo.unverified.some((u) => u.name === 'Rated Torque'));
        assert.ok(!servo.rows.some((r) => r.name === 'Rated Torque'), 'an unverified rating never appears as a value');
        const torque = servo.rows.find((r) => r.key === 'param-joint-torque')!;
        assert.ok(torque.practiceSimulation && torque.evidence === 'Generic', 'illustrative values are labelled Practice simulation');
        const resolver = getComponentSpecificationTable('resolver');
        assert.equal(resolver.rows.filter((r) => r.kind === 'specification').length, 0);
        assert.equal(resolver.unverified.length, 1);
        assert.deepEqual(parseNumericRange('1–20'), { min: 1, max: 20, dataType: 'range' });
        assert.deepEqual(parseNumericRange('8 (vendor example)'), { min: 8, max: 8, dataType: 'number' });
        assert.deepEqual(parseNumericRange('Optical or magnetic absolute'), { min: null, max: null, dataType: 'text' });
        assert.ok(isValidUnit('ms') && isValidUnit('bits / PPR') && isValidUnit('kPa / ms') && isValidUnit('mm/s'));
        assert.ok(!isValidUnit('furlongs') && !isValidUnit('ms / parsec'));
        for (const c of getAllComponents()) {
            for (const r of getComponentSpecificationTable(c.id).rows) {
                assert.ok(r.value.trim().length > 0, `${c.id}: empty spec`);
                if (r.unit) assert.ok(isValidUnit(r.unit), `${c.id}: ${r.unit}`);
                assert.ok(!r.value.includes(INSUFFICIENT_INFORMATION), `${c.id}: unverified text shown as a value`);
            }
        }
        assert.equal(getComponentSpecificationTable('nope').rows.length, 0);
    });

    it('9. component relationships are valid and typed; the servo feedback chain holds link by link', () => {
        const allIds = new Set(ids(getAllComponents()));
        for (const c of getAllComponents()) for (const e of getComponentConnections(c.id)) assert.ok(allIds.has(e.toId) && e.toId !== c.id);
        const link = (a: string, b: string) => getComponentConnections(a).find((e) => e.toId === b);
        // Servo Motor → Encoder → Servo Drive → Robot Controller, validated against the records.
        assert.equal(link('servo-motor', 'absolute-encoder')!.type, 'mechanical');
        assert.equal(link('absolute-encoder', 'servo-drive-amplifier')!.type, 'feedback');
        assert.equal(link('servo-drive-amplifier', 'robot-controller')!.type, 'control');
        assert.equal(link('servo-motor', 'servo-drive-amplifier')!.type, 'power');
        assert.equal(link('servo-motor', 'servo-drive-amplifier')!.linkEvidence, 'Verified');
        assert.equal(link('servo-motor', 'servo-drive-amplifier')!.typeEvidence, 'Inferred');
        assert.equal(link('photoelectric-sensor', 'plc')!.type, 'signal');
        assert.equal(link('plc', 'remote-io')!.type, 'communication');
        assert.equal(link('dress-pack', 'servo-motor')!.type, 'electrical');
        assert.equal(link('resolver', 'servo-motor')!.linkEvidence, 'Generic', 'links listed only by a general record are not called Verified');
        assert.equal(classifyConnection('actuator', 'drive').type, classifyConnection('drive', 'actuator').type, 'order-independent');
        const path = findConnectionPath('servo-motor', 'plc');
        assert.ok(path.length > 0);
        assert.equal(path[0].fromId, 'servo-motor');
        assert.equal(path[path.length - 1].toId, 'plc');
        for (let i = 1; i < path.length; i++) assert.equal(path[i].fromId, path[i - 1].toId, 'chain is contiguous');
        assert.deepEqual(findConnectionPath('servo-motor', 'servo-motor'), []);
        assert.deepEqual(findConnectionPath('servo-motor', 'ghost'), []);
        assert.ok(ids(getRelatedComponents('servo-motor')).includes('gearbox'));
        assert.deepEqual(getComponentConnections('ghost'), []);
        const broken = { ...pe, components: pe.components.map((c, i) => (i === 0 ? { ...c, base: { ...c.base, connections: { ...c.base.connections, connectedComponentIds: ['ghost-part'] } } } : c)) };
        assert.ok(validatePartsCatalogue(broken).errors.some((e) => e.code === 'MISSING_REFERENCE' && e.message.includes('ghost-part')));
    });

    it('10 & 12. internal parts reuse existing IDs and connect to Product Teardowns', () => {
        const parts = getComponentInternalParts('servo-motor');
        assert.equal(parts.length, 9);
        for (const p of parts) assert.ok(findNodeByEntity('product-servo-motor', p.id), `${p.id} is the same record in the teardown`);
        assert.ok(parts.every((p) => p.designVariabilityNote), 'construction is not assumed identical across models');
        const d = getComponentDetail('servo-motor')!;
        assert.deepEqual(d.teardownProducts.map((p) => p.id), ['product-servo-motor', 'product-robot-arm']);
        assert.deepEqual(getCatalogueCards().find((c) => c.id === 'lidar')!.teardownProductIds, ['product-amr']);
        assert.equal(getCatalogueCards().find((c) => c.id === 'resolver')!.teardownProductIds.length, 0);
        const trace = getComponentTraceability('servo-motor')!;
        assert.ok(trace.industries.length && trace.robotFamilies.length && trace.machines.length && trace.subsystems.length && trace.internalParts.length === 9);
        assert.equal(getComponentTraceability('ghost'), undefined);
        assert.ok(getComponentsByMachine('M1').some((c) => c.id === 'servo-motor'));
    });

    it('11. failure records are linked to their component and labelled by evidence', () => {
        const servo = getComponentTroubleshooting('servo-motor');
        const overheating = servo.find((t) => t.failureId === 'cf-servo-overheating')!;
        assert.equal(overheating.evidence, 'verified-failure-knowledge');
        assert.ok(overheating.symptoms.length && overheating.possibleCauses.length && overheating.diagnosticProcedure.length && overheating.correctiveAction && overheating.verificationProcedure);
        assert.ok(overheating.relatedExerciseIds.includes('tsx-servo-overheating'));
        assert.ok(overheating.relatedExperimentIds.includes('exp-servo-overheating-diagnosis'));
        assert.ok(overheating.safetyPrecautions.length > 0);
        assert.equal(servo.find((t) => t.failureId === 'tsx-incorrect-direction')!.evidence, 'proposed-educational-scenario');
        const encoder = getComponentTroubleshooting('absolute-encoder');
        assert.ok(encoder.some((t) => t.relatedScenarioIds.includes('sim-encoder-battery-loss')), 'linked to an industry scenario');
        const resolver = getComponentTroubleshooting('resolver');
        assert.ok(resolver.some((t) => t.evidence === 'general-engineering' && t.verificationProcedure === INSUFFICIENT_INFORMATION));
        for (const c of getAllComponents()) {
            const records = getComponentTroubleshooting(c.id);
            assert.ok(records.length > 0, `${c.id} has no failure information`);
            assert.equal(new Set(records.map((r) => r.failureId)).size, records.length);
            for (const r of records) assert.equal(r.componentId, c.id);
        }
        assert.deepEqual(getComponentTroubleshooting('ghost'), []);
    });

    it('13. 3D assets: none available, clearly marked, no invented paths', () => {
        assert.equal(getCatalogueCounts().with3DAsset, 0);
        for (const c of getCatalogueCards()) {
            assert.equal(c.has3DAsset, false);
            assert.ok(c.assetStatus.startsWith('Unavailable'));
        }
        const s = getComponent3DStatus('servo-motor');
        assert.deepEqual([s.available, s.teardownProductId], [false, null]);
        assert.ok(s.requirement.includes('GLB') && s.requirement.includes('No asset path'));
        assert.equal(filterCatalogue({ has3DAsset: true }).length, 0);
        assert.equal(filterCatalogue({ has3DAsset: false }).length, 100);
        assert.ok(!JSON.stringify(getCatalogueCards()).includes('/models/'));
    });

    it('14. related learning: paths, units, experiments and valid navigation', () => {
        const l = getComponentLearning('servo-motor');
        assert.ok(l.paths.length && l.modules.length && l.experiments.length && l.learningObjectives.length);
        assert.ok(l.experiments.some((e) => e.id === 'exp-servo-internal-identification'));
        assert.ok(l.troubleshootingExercises.some((t) => t.id === 'tsx-servo-overheating'));
        assert.ok(ids(getComponentsByLearningPath('path-mobile-robotics')).includes('lidar'));
        assert.deepEqual(getComponentsByLearningPath('nope'), []);
        assert.ok(ids(getComponentsByExperiment('exp-servo-internal-identification')).includes('servo-motor'));
        assert.deepEqual(getComponentsByExperiment('nope'), []);
        const route = (href: string) => join(ROOT, 'src', 'app', 'robotics', '(app)', ...href.split('/').filter(Boolean), 'page.tsx');
        const ui = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'parts-explorer', 'catalogue', 'ui', 'PartsExplorer.tsx'), 'utf8');
        for (const m of ui.matchAll(/href="([^"]+)"/g)) assert.ok(existsSync(route(m[1])), `${m[1]} has no page`);
        for (const mod of DASHBOARD_MODULES.filter((x) => x.href && x.progressSource.kind === 'labs')) assert.ok(existsSync(route(mod.href!)));
        const page = readFileSync(route('/parts'), 'utf8');
        assert.ok(page.includes('PartsExplorer') && !page.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'parts-explorer')!.implementation, 'built');
    });

    it('15–17. responsive, theme, empty and error states (static source check, not a browser render)', () => {
        const ui = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'parts-explorer', 'catalogue', 'ui', 'PartsExplorer.tsx'), 'utf8');
        for (const marker of ['sm:grid-cols-2', 'lg:grid-cols-[', 'overflow-x-auto', 'min-w-0', 'sm:flex-row', 'hidden lg:block']) assert.ok(ui.includes(marker), marker);
        assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(ui), 'theme tokens only, no hard-coded colours');
        assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(ui), 'no emoji');
        assert.ok(ui.includes('No components match') && ui.includes('Clear filters'), 'empty state');
        assert.ok(ui.includes('could not be found') && ui.includes('role="alert"'), 'error state');
        assert.ok(ui.includes('3D model unavailable') && ui.includes('Loading 3D model'), '3D fallback and loading state');
        assert.ok(ui.includes('aria-label') && ui.includes('<label'), 'labelled controls');
        const types: ComponentType[] = Object.keys(COMPONENT_TYPE_LABEL) as ComponentType[];
        assert.equal(types.length, 9);
        assert.ok(DEFAULT_KNOWLEDGE_DATASET.machines.length === 14);
    });
});
