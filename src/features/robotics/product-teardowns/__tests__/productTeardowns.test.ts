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
    assertValidPartsExplorer,
} from '../../parts-explorer/index';
import {
    DEFAULT_PRODUCT_TEARDOWNS_DATASET,
    getAllTeardownMachines,
    getTeardownByMachineId,
    getMachineOverview,
    getMachineArchitecture,
    getMachineSubsystems,
    getMachineComponents,
    getMachineAssemblyHierarchy,
    getSubsystemComponents,
    getComponentInternalParts,
    getMachineOperatingInformation,
    getMachineOperatingModes,
    getMachineFailureScenarios,
    getMachineLearningActivities,
    getMachine3DAssetMetadata,
    getMachineExplodedViewConfiguration,
    getCompleteMachineTeardown,
    searchMachineTeardowns,
    getChildAssemblyNodes,
    getParentAssemblyNode,
    validateProductTeardowns,
    assertValidProductTeardowns,
} from '../index';

describe('Feature 4: Product Teardowns', () => {
    it('1. retrieves all 14 M1-M14 machine teardowns and by machineId', () => {
        const all = getAllTeardownMachines();
        assert.equal(all.length, 14);
        assert.ok(getTeardownByMachineId('M1'));
        assert.ok(getTeardownByMachineId('M14'));
        assert.equal(getTeardownByMachineId('M999'), undefined);
    });

    it('2. retrieves machine overview and architecture', () => {
        const overview = getMachineOverview('M1');
        assert.ok(overview);
        assert.equal(overview.machine.id, 'M1');
        assert.ok(overview.industries.length >= 4);
        assert.ok(overview.systems.length >= 2);

        const arch = getMachineArchitecture('M4');
        assert.ok(arch);
        assert.match(arch.mainAssembly, /AMR chassis/i);
        assert.equal(getMachineArchitecture('M999'), undefined);
    });

    it('3. retrieves machine subsystems', () => {
        const m1Subs = getMachineSubsystems('M1');
        assert.ok(m1Subs.some((s) => s.id === 'manipulator-and-mechanical-structure'));
        assert.ok(m1Subs.some((s) => s.id === 'actuation-and-drive-systems'));
        assert.deepEqual(getMachineSubsystems('M999'), []);
    });

    it('4. retrieves machine components and subsystem components from Parts Explorer', () => {
        const m1Comps = getMachineComponents('M1');
        assert.ok(m1Comps.some((c) => c.id === 'servo-motor'));
        assert.ok(m1Comps.some((c) => c.id === 'absolute-encoder'));

        const safetyComps = getSubsystemComponents('safety-systems');
        assert.ok(safetyComps.some((c) => c.id === 'safety-laser-scanner'));
    });

    it('5. retrieves internal parts for components (e.g. servo-motor)', () => {
        const parts = getComponentInternalParts('servo-motor');
        assert.equal(parts.length, 9);
        assert.ok(parts.some((p) => p.id === 'servo-stator'));
    });

    it('6. traverses Machine -> Subsystem -> Component -> Internal Part assembly hierarchy', () => {
        const hierarchy = getMachineAssemblyHierarchy('M1');
        assert.ok(hierarchy.length > 15);
        assert.equal(hierarchy[0].entityType, 'machine');
        assert.equal(hierarchy[0].entityId, 'M1');

        const children = getChildAssemblyNodes('M1', hierarchy);
        assert.ok(children.every((c) => c.entityType === 'subsystem'));

        const servoNode = hierarchy.find(
            (n) => n.entityType === 'component' && n.entityId === 'servo-motor'
        );
        assert.ok(servoNode);
        const parent = getParentAssemblyNode(servoNode.nodeId, hierarchy);
        assert.equal(parent?.entityType, 'subsystem');
        const internalChildren = getChildAssemblyNodes(servoNode.nodeId, hierarchy);
        assert.equal(internalChildren.length, 9);
    });

    it('7. validates parent-child consistency and detects broken hierarchy', () => {
        const nodes = getMachineAssemblyHierarchy('M1');
        const brokenNodes = nodes.map((n, idx) =>
            idx === 1 ? { ...n, parentNodeId: 'non-existent-parent' } : n
        );
        const report = validateProductTeardowns({
            ...DEFAULT_PRODUCT_TEARDOWNS_DATASET,
            customAssemblyNodes: brokenNodes,
        });
        assert.equal(report.valid, false);
        assert.ok(report.brokenRelationships.some((e) => e.code === 'BROKEN_HIERARCHY'));
    });

    it('8. detects circular hierarchy relationships', () => {
        const nodes = getMachineAssemblyHierarchy('M7');
        const cyclicNodes = [
            { ...nodes[0], parentNodeId: nodes[1].nodeId, childNodeIds: [nodes[1].nodeId] },
            { ...nodes[1], parentNodeId: nodes[0].nodeId, childNodeIds: [nodes[0].nodeId] },
        ];
        const report = validateProductTeardowns({
            ...DEFAULT_PRODUCT_TEARDOWNS_DATASET,
            customAssemblyNodes: cyclicNodes,
        });
        assert.equal(report.valid, false);
        assert.ok(report.errors.some((e) => e.code === 'CIRCULAR_HIERARCHY'));
    });

    it('9. integrates complete component knowledge from Parts Explorer', () => {
        const full = getCompleteMachineTeardown('M1');
        assert.ok(full);
        assert.ok(full.componentKnowledge.some((ck) => ck.component.id === 'servo-motor'));
        assert.ok(full.internalParts.some((ip) => ip.id === 'servo-stator'));
    });

    it('10. retrieves machine operating information', () => {
        const op = getMachineOperatingInformation('M4');
        assert.ok(op);
        assert.ok(op.inputs.includes('SLAM map'));
        assert.ok(op.sensors.some((s) => /scanner/i.test(s)));
        assert.equal(getMachineOperatingInformation('M999'), undefined);
    });

    it('11. retrieves all 7 operating modes for full machines', () => {
        const modes = getMachineOperatingModes('M1');
        assert.equal(modes.length, 7);
        assert.deepEqual(
            modes.map((m) => m.id),
            ['learn', 'explore', 'operate', 'program', 'commission', 'fault-finding', 'optimise']
        );
    });

    it('12. retrieves machine failure mappings', () => {
        const m1Failures = getMachineFailureScenarios('M1');
        assert.ok(m1Failures.some((f) => f.affectedComponentId === 'absolute-encoder'));
        assert.ok(m1Failures.some((f) => f.affectedComponentId === 'holding-brake'));

        const m4Failures = getMachineFailureScenarios('M4');
        assert.ok(m4Failures.some((f) => f.affectedComponentId === 'lidar'));
    });

    it('13. retrieves machine learning activities', () => {
        const m1Activities = getMachineLearningActivities('M1');
        assert.ok(m1Activities.length >= 2);
        const m14Activities = getMachineLearningActivities('M14');
        assert.ok(m14Activities.length >= 1);
    });

    it('14. validates 3D asset metadata', () => {
        const m1Asset = getMachine3DAssetMetadata('M1');
        assert.ok(m1Asset);
        assert.equal(m1Asset.availability, 'Required');

        const badAsset = {
            ...DEFAULT_PRODUCT_TEARDOWNS_DATASET,
            threeDAssets: DEFAULT_PRODUCT_TEARDOWNS_DATASET.threeDAssets.map((a) =>
                a.machineId === 'M1' ? { ...a, assetId: '' } : a
            ),
        };
        const report = validateProductTeardowns(badAsset);
        assert.equal(report.valid, false);
        assert.ok(report.errors.some((e) => e.code === 'INVALID_3D_METADATA'));
    });

    it('15. retrieves and validates exploded-view configuration (pending, no fake coordinates)', () => {
        const ev = getMachineExplodedViewConfiguration('M1');
        assert.ok(ev);
        assert.equal(ev.status, 'pending');
        assert.ok(ev.parts.some((p) => p.partId === 'servo-motor' && p.transformStatus === 'pending'));
        assert.ok(ev.parts.every((p) => p.explodedPosition === undefined));
    });

    it('16. retrieves complete machine teardown bundle and handles missing ID safely', () => {
        const full = getCompleteMachineTeardown('M14');
        assert.ok(full);
        assert.equal(full.overview.machine.id, 'M14');
        assert.ok(full.subsystems.length >= 5);
        assert.ok(full.components.some((c) => c.id === 'vacuum-gripper'));
        assert.equal(getCompleteMachineTeardown('M999'), undefined);
    });

    it('17. searches machine teardowns by ID, name, component, and failure', () => {
        const hits = searchMachineTeardowns('palletising');
        assert.ok(hits.some((h) => h.machine.id === 'M14'));
        const encoderHits = searchMachineTeardowns('absolute-encoder');
        assert.ok(encoderHits.some((h) => h.machine.id === 'M1'));
        assert.deepEqual(searchMachineTeardowns('   '), []);
    });

    it('18. passes full validation while Features 1, 2, and 3 remain unaffected', () => {
        assert.equal(assertValidKnowledgeDataset(DEFAULT_KNOWLEDGE_DATASET).valid, true);
        assert.equal(assertValidIndustryMap(DEFAULT_INDUSTRY_MAP_DATASET, DEFAULT_KNOWLEDGE_DATASET).valid, true);
        assert.equal(assertValidPartsExplorer(DEFAULT_PARTS_EXPLORER_DATASET).valid, true);

        const report = assertValidProductTeardowns();
        assert.equal(report.valid, true);
        assert.equal(report.errors.length, 0);
        assert.equal(report.totals.teardownMachines, 14);
        assert.equal(report.totals.operatingModes, 7);
        assert.ok(report.totals.failureMappings >= 17);
        assert.ok(report.totals.learningActivities >= 14);
    });
});
