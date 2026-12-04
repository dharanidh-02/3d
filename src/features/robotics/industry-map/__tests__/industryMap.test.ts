import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    DEFAULT_KNOWLEDGE_DATASET,
    assertValidKnowledgeDataset,
} from '../../knowledge/index';
import {
    DEFAULT_INDUSTRY_MAP_DATASET,
    INDUSTRY_MAP_EDGES,
    getIndustryMap,
    getIndustryOverview,
    getDomainsByIndustry,
    getClassificationsByIndustry,
    getSystemsByIndustry,
    getMachinesBySystem,
    getMachinesByIndustry,
    getComponentsByIndustry,
    getWorkflowsByIndustry,
    getLifecycleStages,
    getRolesByIndustry,
    getSkillsByRole,
    getIndustryRelationships,
    getCompleteIndustryPath,
    getSystemEngineeringPath,
    getReverseRelationships,
    searchIndustryMap,
    validateIndustryMap,
    assertValidIndustryMap,
} from '../index';

describe('Feature 2: Industry Map', () => {
    it('1. connects industries to domains via Feature 1', () => {
        const autoDomains = getDomainsByIndustry('automotive-manufacturing');
        assert.ok(autoDomains.some((d) => d.id === 'industrial-manipulation-robotics'));
        assert.ok(autoDomains.some((d) => d.id === 'industrial-automation'));
    });

    it('2. connects domains to classifications for an industry', () => {
        const electronicsCls = getClassificationsByIndustry('electronics-manufacturing');
        assert.ok(electronicsCls.some((c) => c.id === 'scara-robots'));
        assert.ok(electronicsCls.some((c) => c.id === 'delta-parallel-robots'));
    });

    it('3. retrieves industrial systems by industry', () => {
        const autoSystems = getSystemsByIndustry('automotive-manufacturing');
        assert.ok(autoSystems.some((s) => s.id === 'automotive-robotic-welding-cell'));
        assert.ok(autoSystems.some((s) => s.id === 'automated-assembly-line'));
    });

    it('4. retrieves machines by system using Feature 1 M1-M14 records', () => {
        const weldMachines = getMachinesBySystem('automotive-robotic-welding-cell');
        assert.ok(weldMachines.some((m) => m.id === 'M1'));
        assert.ok(weldMachines.some((m) => m.id === 'M10'));
        assert.ok(weldMachines.some((m) => m.id === 'M6'));
    });

    it('5. retrieves machines and components by industry through Feature 1', () => {
        const autoMachines = getMachinesByIndustry('automotive-manufacturing');
        assert.ok(autoMachines.some((m) => m.id === 'M1'));
        const warehouseComponents = getComponentsByIndustry('warehousing-and-logistics');
        assert.ok(warehouseComponents.some((c) => c.id === 'lidar'));
        assert.ok(warehouseComponents.some((c) => c.id === 'imu'));
        assert.ok(warehouseComponents.some((c) => c.id === 'wheel-encoder'));
        assert.ok(warehouseComponents.some((c) => c.id === 'battery-and-bms'));
    });

    it('6. retrieves lifecycle stages (15) and workflows by industry', () => {
        const stages = getLifecycleStages();
        assert.equal(stages.length, 15);
        assert.equal(stages[0].id, 'research');
        assert.equal(stages[14].id, 'decommissioning');

        const warehouseWorkflows = getWorkflowsByIndustry('warehousing-and-logistics');
        assert.ok(warehouseWorkflows.some((w) => w.id === 'amr-deployment'));
    });

    it('7. retrieves professional roles by industry', () => {
        const foodRoles = getRolesByIndustry('food-and-beverage');
        assert.ok(foodRoles.some((r) => r.id === 'automation-plc-engineer'));
        assert.ok(foodRoles.some((r) => r.id === 'manufacturing-process-engineer'));
    });

    it('8. retrieves career skills by role', () => {
        const techSkills = getSkillsByRole('robotics-automation-technician');
        assert.ok(techSkills.some((s) => s.id === 'preventive-maintenance'));
        assert.ok(techSkills.some((s) => s.id === 'fault-diagnosis'));
    });

    it('9. retrieves complete industry path and system engineering path (Queries 1-4)', () => {
        // Query 1: Automotive Manufacturing
        const autoPath = getCompleteIndustryPath('automotive-manufacturing');
        assert.ok(autoPath);
        assert.ok(autoPath.domains.length >= 3);
        assert.ok(autoPath.systems.length >= 2);
        assert.ok(autoPath.thirteenStepMappings.length >= 1);

        // Query 2: Warehousing & Logistics
        const warehouseOverview = getIndustryOverview('warehousing-and-logistics');
        assert.ok(warehouseOverview);
        assert.ok(warehouseOverview.systems.some((s) => s.id === 'amr-warehouse-fleet'));
        assert.ok(warehouseOverview.roles.some((r) => r.id === 'navigation-autonomy-engineer'));

        // Query 3: Food & Beverage
        const foodOverview = getIndustryOverview('food-and-beverage');
        assert.ok(foodOverview);
        assert.ok(foodOverview.systems.some((s) => s.id === 'industrial-palletising-system'));
        assert.ok(foodOverview.machines.some((m) => m.id === 'M14'));
        assert.ok(foodOverview.machines.some((m) => m.id === 'M6'));

        // Query 4: System Engineering Path
        const sysPath = getSystemEngineeringPath('automotive-robotic-welding-cell');
        assert.ok(sysPath);
        assert.ok(sysPath.primaryMachines.some((m) => m.id === 'M1'));
        assert.ok(sysPath.subsystems.length >= 5);
        assert.ok(sysPath.failures.length >= 3);

        // getIndustryMap & getIndustryRelationships
        const fullMap = getIndustryMap();
        assert.equal(fullMap.systems.length, 10);
        assert.ok(getIndustryRelationships('automotive-manufacturing').length >= 5);
    });

    it('10. supports reverse relationship lookup', () => {
        const revPlcSkill = getReverseRelationships('skill', 'plc-programming');
        assert.ok(revPlcSkill.some((e) => e.type === 'ROLE_SKILL' && e.fromId === 'automation-plc-engineer'));
        const revM14 = getReverseRelationships('machine', 'M14');
        assert.ok(revM14.some((e) => e.type === 'SYSTEM_MACHINE' && e.fromId === 'industrial-palletising-system'));
    });

    it('11. supports searchIndustryMap and handles missing IDs safely', () => {
        const hits = searchIndustryMap('palletising');
        assert.ok(hits.length > 0);
        assert.ok(hits.some((h) => h.kind === 'system' && h.id === 'industrial-palletising-system'));
        assert.equal(getIndustryOverview('non-existent'), undefined);
        assert.equal(getSystemEngineeringPath('non-existent'), undefined);
        assert.deepEqual(getSystemsByIndustry('non-existent'), []);
        assert.deepEqual(searchIndustryMap('   '), []);
    });

    it('12. detects duplicate relationship edges', () => {
        const dupEdges = [...INDUSTRY_MAP_EDGES, INDUSTRY_MAP_EDGES[0]];
        const report = validateIndustryMap(
            DEFAULT_INDUSTRY_MAP_DATASET,
            DEFAULT_KNOWLEDGE_DATASET,
            dupEdges
        );
        assert.equal(report.valid, false);
        assert.ok(report.duplicateRecords.some((d) => d.code === 'DUPLICATE_RELATIONSHIP'));
    });

    it('13. detects invalid references and fails assertValidIndustryMap', () => {
        const broken = {
            ...DEFAULT_INDUSTRY_MAP_DATASET,
            systems: DEFAULT_INDUSTRY_MAP_DATASET.systems.map((s) =>
                s.id === 'amr-warehouse-fleet'
                    ? { ...s, machineIds: [...s.machineIds, 'M999' as never] }
                    : s
            ),
        };
        const report = validateIndustryMap(broken, DEFAULT_KNOWLEDGE_DATASET);
        assert.equal(report.valid, false);
        assert.ok(report.invalidReferences.some((r) => r.message.includes('M999')));
        assert.throws(() => assertValidIndustryMap(broken, DEFAULT_KNOWLEDGE_DATASET), /validation failed/i);
    });

    it('14. detects incomplete thirteen-step mappings', () => {
        const brokenMappings = {
            ...DEFAULT_INDUSTRY_MAP_DATASET,
            mappings: DEFAULT_INDUSTRY_MAP_DATASET.mappings.map((m, idx) =>
                idx === 0 ? { ...m, operation: '' } : m
            ),
        };
        const report = validateIndustryMap(brokenMappings, DEFAULT_KNOWLEDGE_DATASET);
        assert.equal(report.valid, false);
        assert.equal(report.totals.incompleteMappingPaths, 1);
    });

    it('15. passes full validation and leaves Feature 1 intact', () => {
        const f1Report = assertValidKnowledgeDataset(DEFAULT_KNOWLEDGE_DATASET);
        assert.equal(f1Report.valid, true);

        const f2Report = assertValidIndustryMap(DEFAULT_INDUSTRY_MAP_DATASET, DEFAULT_KNOWLEDGE_DATASET);
        assert.equal(f2Report.valid, true);
        assert.equal(f2Report.errors.length, 0);
        assert.equal(f2Report.totals.incompleteMappingPaths, 0);
        assert.equal(f2Report.totals.systems, 10);
        assert.equal(f2Report.totals.lifecycleStages, 15);
        assert.equal(f2Report.totals.workflows, 13);
        assert.equal(f2Report.totals.roles, 19);
        assert.equal(f2Report.totals.skills, 17);
        assert.ok(f2Report.totals.relationshipEdges > 150);
    });
});
