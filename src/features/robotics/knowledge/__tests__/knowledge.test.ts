import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    DEFAULT_KNOWLEDGE_DATASET,
    KNOWLEDGE_RELATIONSHIPS,
    getAllIndustries,
    getIndustryById,
    getIndustriesByClassification,
    getAllDomains,
    getDomainsByIndustry,
    getAllClassifications,
    getClassificationsByDomain,
    getChildClassifications,
    getAllMachines,
    getMachineById,
    getMachinesByIndustry,
    getMachinesByClassification,
    getMachinesByComponent,
    getSubsystemsByMachine,
    getComponentsBySubsystem,
    getComponentsByMachine,
    getComponentById,
    getConnectedComponents,
    getFailuresByComponent,
    getRolesByComponent,
    searchRoboticsKnowledge,
    validateKnowledgeDataset,
    assertValidKnowledgeDataset,
} from '../index';

describe('Robotics Knowledge Foundation', () => {
    it('1. retrieves all 12 industry records and specific industries by ID', () => {
        const industries = getAllIndustries();
        assert.equal(industries.length, 12);
        const auto = getIndustryById('automotive-manufacturing');
        assert.ok(auto);
        assert.equal(auto.name, 'Automotive manufacturing');
        assert.ok(getDomainsByIndustry('automotive-manufacturing').length >= 3);
    });

    it('2. retrieves all 7 domain records and keeps Industrial Automation distinct from Industrial Manipulation', () => {
        const domains = getAllDomains();
        assert.equal(domains.length, 7);
        const ids = new Set(domains.map((d) => d.id));
        assert.ok(ids.has('industrial-manipulation-robotics'));
        assert.ok(ids.has('industrial-automation'));
        assert.notEqual(
            domains.find((d) => d.id === 'industrial-manipulation-robotics')?.name,
            domains.find((d) => d.id === 'industrial-automation')?.name
        );
    });

    it('3. validates classification relationships and parent-child hierarchy', () => {
        const all = getAllClassifications();
        assert.ok(all.length >= 30);
        const manipClassifications = getClassificationsByDomain('industrial-manipulation-robotics');
        assert.equal(manipClassifications.length, 9);
        const cartesianChildren = getChildClassifications('cartesian-robots');
        assert.ok(cartesianChildren.some((c) => c.id === 'gantry-robots'));
        const articulatedMachines = getMachinesByClassification('articulated-robots');
        assert.ok(articulatedMachines.some((m) => m.id === 'M1'));
    });

    it('4. uses exact M1-M14 identifiers from research §3.5', () => {
        const machines = getAllMachines();
        assert.equal(machines.length, 14);
        const expected = [
            'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7',
            'M8', 'M9', 'M10', 'M11', 'M12', 'M13', 'M14',
        ];
        assert.deepEqual(
            machines.map((m) => m.id),
            expected
        );
        assert.match(getMachineById('M1')?.name ?? '', /Industrial articulated robot system/i);
        assert.match(getMachineById('M14')?.name ?? '', /Palletising cell/i);
    });

    it('5. returns correct subsystems for machines (reusable across machines)', () => {
        const m1Subs = getSubsystemsByMachine('M1');
        assert.ok(m1Subs.some((s) => s.id === 'manipulator-and-mechanical-structure'));
        assert.ok(m1Subs.some((s) => s.id === 'actuation-and-drive-systems'));
        assert.ok(m1Subs.some((s) => s.id === 'safety-systems'));
        const m4Subs = getSubsystemsByMachine('M4');
        assert.ok(m4Subs.some((s) => s.id === 'mobile-navigation'));
        assert.ok(m4Subs.some((s) => s.id === 'safety-systems'));
    });

    it('6. returns correct components for subsystems and machines', () => {
        const actuationComponents = getComponentsBySubsystem('actuation-and-drive-systems');
        assert.ok(actuationComponents.some((c) => c.id === 'servo-motor'));
        assert.ok(actuationComponents.some((c) => c.id === 'holding-brake'));

        const amrComponents = getComponentsByMachine('M4');
        assert.ok(amrComponents.some((c) => c.id === 'lidar'));
        assert.ok(amrComponents.some((c) => c.id === 'safety-laser-scanner'));
        assert.ok(amrComponents.some((c) => c.id === 'battery-and-bms'));
    });

    it('7. returns related machines for a component (e.g. absolute encoder)', () => {
        const machines = getMachinesByComponent('absolute-encoder');
        assert.ok(machines.some((m) => m.id === 'M1'));
        assert.ok(machines.some((m) => m.id === 'M2'));
    });

    it('8. retrieves failure knowledge for a component (e.g. servo motor)', () => {
        const servo = getComponentById('servo-motor');
        assert.ok(servo);
        assert.ok(servo.failureKnowledge.commonFailures.length >= 2);
        const failures = getFailuresByComponent('servo-motor');
        assert.ok(failures.some((f) => f.id === 'servo-motor-failure'));
        assert.ok(failures.some((f) => f.id === 'overheating'));
    });

    it('9. supports all 9 example knowledge-graph queries and keyword search', () => {
        // Q1: Which machines are used in automotive manufacturing?
        assert.ok(getMachinesByIndustry('automotive-manufacturing').some((m) => m.id === 'M1'));
        // Q2: Which classifications belong to industrial manipulation robotics?
        assert.ok(
            getClassificationsByDomain('industrial-manipulation-robotics').some(
                (c) => c.id === 'articulated-robots'
            )
        );
        // Q3: Which subsystems are part of an industrial articulated robot?
        assert.ok(getSubsystemsByMachine('M1').length >= 7);
        // Q4: Which components are present in a servo joint / actuation?
        const servoPeers = getConnectedComponents('servo-motor');
        assert.ok(servoPeers.some((c) => c.id === 'absolute-encoder'));
        assert.ok(servoPeers.some((c) => c.id === 'gearbox'));
        // Q5: Which machines use an absolute encoder?
        assert.ok(getMachinesByComponent('absolute-encoder').length >= 2);
        // Q6: What are the common failures of a servo motor?
        assert.ok(getFailuresByComponent('servo-motor').length >= 2);
        // Q7: Which professional roles work with PLC systems?
        assert.ok(getRolesByComponent('plc').some((r) => r.id === 'automation-plc-engineer'));
        // Q8: Which components are used in an AMR?
        assert.ok(getComponentsByMachine('M4').some((c) => c.id === 'mobile-robot-controller'));
        // Q9: Which industries use collaborative robots?
        assert.ok(
            getIndustriesByClassification('power-and-force-limiting').some(
                (i) => i.id === 'automotive-manufacturing'
            )
        );

        // Search
        const searchServo = searchRoboticsKnowledge('servo motor');
        assert.ok(searchServo.length > 0);
        assert.equal(searchServo[0].id, 'servo-motor');

        const searchM14 = searchRoboticsKnowledge('M14');
        assert.ok(searchM14.some((r) => r.kind === 'machine' && r.id === 'M14'));
    });

    it('10. detects invalid/missing references and fails assertValidKnowledgeDataset', () => {
        const broken = {
            ...DEFAULT_KNOWLEDGE_DATASET,
            machines: DEFAULT_KNOWLEDGE_DATASET.machines.map((m) =>
                m.id === 'M1' ? { ...m, subsystemIds: [...m.subsystemIds, 'non-existent-subsystem'] } : m
            ),
        };
        const report = validateKnowledgeDataset(broken);
        assert.equal(report.valid, false);
        assert.ok(report.missingReferences.some((e) => e.message.includes('non-existent-subsystem')));
        assert.throws(() => assertValidKnowledgeDataset(broken), /validation failed/i);
    });

    it('11. detects duplicate IDs', () => {
        const duplicated = {
            ...DEFAULT_KNOWLEDGE_DATASET,
            industries: [
                ...DEFAULT_KNOWLEDGE_DATASET.industries,
                DEFAULT_KNOWLEDGE_DATASET.industries[0],
            ],
        };
        const report = validateKnowledgeDataset(duplicated);
        assert.equal(report.valid, false);
        assert.ok(report.duplicateIds.some((e) => e.entityId === DEFAULT_KNOWLEDGE_DATASET.industries[0].id));
    });

    it('12. handles missing/unknown IDs safely without throwing', () => {
        assert.equal(getIndustryById('unknown-industry'), undefined);
        assert.equal(getMachineById('M999'), undefined);
        assert.equal(getComponentById('unknown-part'), undefined);
        assert.deepEqual(getDomainsByIndustry('unknown-industry'), []);
        assert.deepEqual(getMachinesByIndustry('unknown-industry'), []);
        assert.deepEqual(getSubsystemsByMachine('M999'), []);
        assert.deepEqual(getComponentsBySubsystem('unknown-sub'), []);
        assert.deepEqual(getComponentsByMachine('M999'), []);
        assert.deepEqual(getFailuresByComponent('unknown-part'), []);
        assert.deepEqual(searchRoboticsKnowledge('   '), []);
    });

    it('13. produces a clean ValidationReport with accurate counts on the full dataset', () => {
        const report = assertValidKnowledgeDataset(DEFAULT_KNOWLEDGE_DATASET);
        assert.equal(report.valid, true);
        assert.equal(report.errors.length, 0);
        assert.equal(report.missingReferences.length, 0);
        assert.equal(report.duplicateIds.length, 0);
        assert.equal(report.totals.industries, 12);
        assert.equal(report.totals.domains, 7);
        assert.equal(report.totals.machines, 14);
        assert.equal(report.totals.subsystems, 15);
        assert.equal(report.totals.components, 57);
        assert.equal(report.totals.workflows, 8);
        assert.equal(report.totals.failures, 20);
        assert.equal(report.totals.roles, 22);
        assert.equal(report.totals.relationships, KNOWLEDGE_RELATIONSHIPS.length);
        assert.ok(report.totals.relationships > 100);
    });
});
