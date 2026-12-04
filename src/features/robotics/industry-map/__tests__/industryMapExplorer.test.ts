import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { assertValidKnowledgeDataset, DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/index';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { LEARNING_PATHS } from '../../learning-paths/data/paths';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import {
    assertValidIndustryMap,
    DEFAULT_INDUSTRY_MAP_EXPLORER_DATASET,
    INSUFFICIENT_INFORMATION,
    getAllRobotFamilies,
    getRobotFamilyById,
    getRobotFamiliesByIndustry,
    getRobotFamilyDetail,
    getRobotClassification,
    getDigitalFactoryZones,
    getDigitalFactoryZoneById,
    getZoneLinks,
    getRobotLifecycle,
    getRobotCellLifecycle,
    getLifecycleStageDetail,
    getIndustrialApplications,
    getApplicationsByIndustry,
    getApplicationsByRobotFamily,
    getRobotsByApplication,
    getApplicationChain,
    getIndustryRoles,
    getIndustryProfile,
    searchIndustryKnowledge,
    validateIndustryMapExplorer,
    assertValidIndustryMapExplorer,
    type Evidenced,
    type IndustryMapExplorerDataset,
} from '../index';

const ROOT = process.cwd();
/** All Industry Map screen files: the module was split into one file per section. */
const readUi = () => {
    const dir = join(ROOT, 'src', 'features', 'robotics', 'industry-map', 'ui');
    return readdirSync(dir).filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(join(dir, f), 'utf8')).join(' ');
};
const ds = DEFAULT_INDUSTRY_MAP_EXPLORER_DATASET;

/** Family names exactly as in the team classification reference §1. */
const TEAM_FAMILY_NAMES = [
    'Industrial and manufacturing robots',
    'Ground mobile robots',
    'Aerial robots',
    'Aquatic and underwater robots',
    'Medical and healthcare robots',
    'Agricultural and forestry robots',
    'Service, domestic and personal robots',
    'Humanoid and social robots',
    'Educational, research and hobby robots',
    'Soft, continuum and bio-inspired robots',
    'Wearable and human-assist robots',
    'Special-purpose and extreme-environment robots',
];

/** Stage names exactly as in research §6.0.1 and §6.0.2. */
const ROBOT_STAGES = ['Research', 'Requirements', 'Design', 'Modelling and simulation', 'Prototyping', 'Verification and type testing', 'Industrialisation', 'Manufacturing', 'Launch and sales', 'Service', 'End of life'];
/** Research §1, p. 5: "Lifecycle of a robot cell". */
const CELL_STAGES = [
    'Business case', 'Requirements', 'Concept and layout', 'Robot and tooling selection', 'Mechanical and electrical design', 'Controls and robot programming',
    'Simulation and virtual commissioning', 'Risk assessment and safety design', 'Build and factory acceptance test (FAT)', 'Installation and site acceptance test (SAT)', 'Ramp-up',
    'Operation, monitoring and maintenance', 'Continuous improvement', 'Redeployment or decommissioning',
];

function allEvidenced(d: IndustryMapExplorerDataset): Evidenced<unknown>[] {
    const out: Evidenced<unknown>[] = [];
    const isEv = (v: unknown): v is Evidenced<unknown> => !!v && typeof v === 'object' && 'evidence' in v && 'value' in v && 'sources' in v;
    const walk = (o: unknown) => {
        if (Array.isArray(o)) o.forEach(walk);
        else if (o && typeof o === 'object') {
            if (isEv(o)) out.push(o);
            else Object.values(o).forEach(walk);
        }
    };
    walk(d);
    return out;
}

const clone = (d: IndustryMapExplorerDataset): IndustryMapExplorerDataset => JSON.parse(JSON.stringify(d));

describe('Task 2: Industry Map', () => {
    it('1. industry catalogue reuses Feature 1 industries and composes a profile for each', () => {
        for (const i of DEFAULT_KNOWLEDGE_DATASET.industries) {
            const p = getIndustryProfile(i.id)!;
            assert.equal(p.industry.id, i.id);
            assert.equal(p.evidence, 'Verified');
            assert.equal(p.operationalEnvironments.value, INSUFFICIENT_INFORMATION, 'no invented environment data');
            assert.equal(p.operationalEnvironments.evidence, 'Generic');
        }
        assert.equal(getIndustryProfile('no-such-industry'), undefined);
        const auto = getIndustryProfile('automotive-manufacturing')!;
        assert.ok(auto.applications.some((a) => a.id === 'app-spot-welding'));
        assert.ok(auto.robotFamilies.some((f) => f.id === 'family-industrial-manufacturing'));
        assert.ok(auto.machines.length && auto.workflows.length && auto.roles.length && auto.systems.length);
        assert.ok(getIndustryRoles('automotive-manufacturing').some((r) => r.id === 'robot-programmer'));
        assert.deepEqual(getIndustryRoles('nope'), []);
    });

    it('2. all 12 robot families use the exact team names, numbering and honest coverage', () => {
        const families = getAllRobotFamilies();
        assert.deepEqual(families.map((f) => f.name), TEAM_FAMILY_NAMES);
        assert.deepEqual(families.map((f) => f.number), Array.from({ length: 12 }, (_, i) => i + 1));
        assert.deepEqual(families.filter((f) => f.coverage === 'research-detailed').map((f) => f.id), ['family-industrial-manufacturing', 'family-ground-mobile']);
        for (const f of families.filter((x) => x.coverage === 'overview-only')) {
            assert.equal(f.relatedMachineIds.length, 0, `${f.id} must not claim research machines`);
            assert.equal(f.payloadCharacteristics.value, INSUFFICIENT_INFORMATION, `${f.id} payload must not be invented`);
        }
        assert.ok(getRobotFamilyById('family-aerial')!.sectorBoundaryNote?.includes('Aerospace'));
        assert.ok(getRobotFamilyById('family-industrial-manufacturing')!.subtypes.includes('Collaborative robots (cobots)'));
        assert.equal(getRobotFamilyById('nope'), undefined);
    });

    it('3. classification hierarchy links families to Feature 1 robot types, machines, applications and systems', () => {
        const tree = getRobotClassification();
        assert.equal(tree.length, 12);
        const industrial = tree.find((t) => t.familyId === 'family-industrial-manufacturing')!;
        const articulated = industrial.types.find((t) => t.classificationId === 'articulated-robots')!;
        assert.ok(articulated.machineIds.includes('M1'));
        assert.ok(articulated.applicationIds.includes('app-arc-welding'));
        assert.ok(articulated.systemIds.length > 0);
        assert.equal(industrial.types.find((t) => t.classificationId === 'gantry-robots')!.parentId, 'cartesian-robots');
        const mobile = tree.find((t) => t.familyId === 'family-ground-mobile')!;
        assert.ok(mobile.types.some((t) => t.classificationId === 'amr' && t.machineIds.includes('M4')));
        const classIds = new Set(DEFAULT_KNOWLEDGE_DATASET.classifications.map((c) => c.id));
        for (const t of tree) for (const ty of t.types) assert.ok(classIds.has(ty.classificationId));
        assert.ok(getRobotFamiliesByIndustry('warehousing-and-logistics').some((f) => f.id === 'family-ground-mobile'));
    });

    it('4–5. four research zones with complete, two-ended communication relationships', () => {
        const zones = getDigitalFactoryZones();
        assert.deepEqual(zones.map((z) => z.name), ['Production line with robot cells', 'Logistics area with AMRs', 'Engineering bay', 'Control room']);
        assert.equal(getDigitalFactoryZoneById('zone-control-room')!.order, 4);
        assert.equal(getDigitalFactoryZoneById('zone-x'), undefined);
        for (const z of zones) {
            assert.ok(getZoneLinks(z.id).length > 0, `${z.id} has no links`);
            assert.ok(z.equipment.length > 0);
            assert.ok(z.description.sources.some((s) => s.section?.startsWith('§7')));
        }
        const ids = new Set(zones.map((z) => z.id));
        for (const l of getZoneLinks()) {
            assert.ok(ids.has(l.fromZoneId) && ids.has(l.toZoneId) && l.fromZoneId !== l.toZoneId);
        }
        const lineToControl = getZoneLinks().find((l) => l.id === 'zl-line-to-control')!;
        assert.equal(lineToControl.evidence, 'Verified');
        assert.ok(lineToControl.via.includes('OPC UA/MQTT gateways'), 'research terminology preserved');
    });

    it('6–7. robot and cell lifecycles follow the research order and are linked', () => {
        assert.deepEqual(getRobotLifecycle().map((s) => s.name), ROBOT_STAGES);
        assert.deepEqual(getRobotCellLifecycle().map((s) => s.name), CELL_STAGES);
        assert.deepEqual(getRobotLifecycle().map((s) => s.order), ROBOT_STAGES.map((_, i) => i + 1));
        const fat = getLifecycleStageDetail('cl-build-fat')!;
        assert.equal(fat.previous?.id, 'cl-risk-safety-design');
        assert.equal(fat.next?.id, 'cl-installation-sat');
        assert.deepEqual(fat.inputs.value, ['Built cell'], 'inputs from the research §6.1 delivery table');
        assert.equal(fat.inputs.evidence, 'Verified');
        assert.deepEqual(fat.stage.tableRows, ['Build', 'FAT'], 'the §6.0.2 rows the stage covers');
        const op = getLifecycleStageDetail('cl-operation-maintenance')!;
        assert.deepEqual(op.inputs.value, ['Stable production'], 'without a §6.1 row, inputs are the previous stage outputs');
        assert.equal(op.inputs.evidence, 'Inferred');
        assert.equal(getLifecycleStageDetail('rl-research')!.inputs.value, INSUFFICIENT_INFORMATION);
        const eol = getLifecycleStageDetail('rl-end-of-life')!;
        assert.ok(eol.linkedStages.some((l) => l.stage.id === 'cl-redeployment-decommissioning' && l.link.evidence === 'Verified'));
        assert.notDeepEqual(getRobotLifecycle().map((s) => s.id), getRobotCellLifecycle().map((s) => s.id), 'distinct lifecycles');
    });

    it('8. applications use IFR classes and are connected to families and robots both ways', () => {
        const apps = getIndustrialApplications();
        assert.equal(apps.length, 13);
        assert.deepEqual(apps.find((a) => a.id === 'app-palletising')!.ifrCodes, ['117']);
        assert.equal(apps.find((a) => a.id === 'app-mobile-material-transport')!.ifrClass, null, 'not presented as an IFR class');
        assert.ok(getApplicationsByRobotFamily('family-ground-mobile').some((a) => a.id === 'app-mobile-material-transport'));
        assert.equal(getApplicationsByRobotFamily('family-aerial').length, 0);
        assert.ok(getApplicationsByIndustry('food-and-beverage').some((a) => a.id === 'app-palletising'));
        const robots = getRobotsByApplication('app-arc-welding');
        assert.deepEqual(robots.map((r) => r.machine.id), ['M10']);
        assert.deepEqual(getRobotsByApplication('nope'), []);
        for (const a of apps) for (const f of a.robotFamilyIds) assert.ok(getRobotFamilyById(f)!.applicationIds.includes(a.id));
    });

    it('9. machines and components integrate with Features 1, 3 and 4', () => {
        const d = getRobotFamilyDetail('family-industrial-manufacturing')!;
        assert.ok(d.machines.some((m) => m.id === 'M1'));
        assert.ok(d.teardownMachineIds.includes('M1'), 'teardown availability from Feature 4');
        assert.ok(d.components.some((c) => c.id === 'servo-motor'));
        assert.equal(d.advantages.evidence, 'Inferred');
        const partIds = new Set(DEFAULT_PARTS_EXPLORER_DATASET.components.map((c) => c.id));
        for (const f of ds.families) for (const c of f.relatedComponentIds) assert.ok(partIds.has(c), c);
        const chain = getApplicationChain('app-palletising')!;
        assert.ok(chain.machines.some((m) => m.id === 'M14'));
        assert.ok(chain.subsystems.length > 0 && chain.components.length > 0 && chain.roles.length > 0 && chain.workflows.length > 0);
        assert.ok(chain.operations[0].operatingProcess.length > 0);
        const aerial = getRobotFamilyDetail('family-aerial')!;
        assert.deepEqual(aerial.advantages.value, [INSUFFICIENT_INFORMATION]);
    });

    it('10. learning path integration', () => {
        const pathIds = new Set(LEARNING_PATHS.map((p) => p.id));
        for (const a of ds.applications) {
            assert.ok(a.learningPathIds.length > 0, a.id);
            for (const p of a.learningPathIds) assert.ok(pathIds.has(p));
        }
        assert.ok(getApplicationChain('app-mobile-material-transport')!.learningPaths.some((p) => p.id === 'path-mobile-robotics'));
        assert.ok(getIndustryProfile('warehousing-and-logistics')!.learningObjectives.value.length > 0);
    });

    it('11. search finds families, zones, stages and applications deterministically', () => {
        assert.ok(searchIndustryKnowledge('palletising').some((r) => r.kind === 'application' && r.id === 'app-palletising'));
        assert.equal(searchIndustryKnowledge('Control room')[0].id, 'zone-control-room');
        assert.ok(searchIndustryKnowledge('FAT').some((r) => r.id === 'cl-build-fat'));
        assert.ok(searchIndustryKnowledge('exoskeleton').some((r) => r.id === 'family-wearable-human-assist'));
        assert.deepEqual(searchIndustryKnowledge('a'), []);
        assert.deepEqual(searchIndustryKnowledge('zzzz-nothing'), []);
        assert.deepEqual(searchIndustryKnowledge('robot'), searchIndustryKnowledge('robot'));
    });

    it('12. the validator detects missing, duplicate and one-way relationships', () => {
        assert.deepEqual(validateIndustryMapExplorer().errors, []);
        const broken = clone(ds);
        broken.families[0].relatedMachineIds.push('M99' as never);
        broken.applications[0].robotFamilyIds = ['family-ghost'];
        broken.zones.push({ ...broken.zones[0] });
        broken.families[2].applicationIds.push('app-palletising');
        broken.cellLifecycle[0].order = 99;
        const r = validateIndustryMapExplorer(broken);
        const codes = new Set(r.errors.map((e) => e.code));
        for (const c of ['MISSING_REFERENCE', 'DUPLICATE_ID', 'ONE_WAY_RELATIONSHIP', 'ZONE_COUNT', 'LIFECYCLE_ORDER']) assert.ok(codes.has(c), c);
        const fewer = clone(ds);
        fewer.families.pop();
        assert.ok(validateIndustryMapExplorer(fewer).errors.some((e) => e.code === 'FAMILY_COUNT'));
    });

    it('13. evidence metadata: every Verified/Inferred value cites a sectioned source; unverified details stay Generic', () => {
        const all = allEvidenced(ds);
        assert.ok(all.length > 150);
        for (const e of all) {
            if (e.evidence === 'Generic') assert.equal(e.sources.length, 0);
            else {
                assert.ok(e.sources.length > 0);
                for (const s of e.sources) assert.ok(s.section && s.documentName);
            }
            if (JSON.stringify(e.value).includes(INSUFFICIENT_INFORMATION)) assert.equal(e.evidence, 'Generic');
        }
        const breakEvidence = clone(ds);
        breakEvidence.families[3].operatingPrinciple.evidence = 'Verified';
        assert.ok(validateIndustryMapExplorer(breakEvidence).errors.some((e) => e.code === 'UNVERIFIED_LABELLED_VERIFIED'));
    });

    it('14. route validation: /map renders the module and related links use real routes', () => {
        const page = join(ROOT, 'src', 'app', 'robotics', '(app)', 'map', 'page.tsx');
        assert.ok(existsSync(page));
        const src = readFileSync(page, 'utf8');
        assert.ok(src.includes('IndustryMapExplorer') && !src.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'industry-map')!.implementation, 'built');
        const ui = readUi();
        const ids = [...ui.match(/RELATED_MODULE_IDS = \[([^\]]+)\]/)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
        for (const id of ids) {
            const m = DASHBOARD_MODULES.find((x) => x.id === id);
            assert.ok(m, `${id} not in the module registry`);
            if (m.href) {
                const file = join(ROOT, 'src', 'app', 'robotics', '(app)', ...m.href.split('/').filter(Boolean), 'page.tsx');
                assert.ok(existsSync(file), `${m.href} route missing`);
            }
        }
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'reference-library')!.href, '/references', 'Reference Library route (added after Task 2)');
        for (const href of ui.matchAll(/href="([^"]+)"/g)) {
            const file = join(ROOT, 'src', 'app', 'robotics', '(app)', ...href[1].split('/').filter(Boolean), 'page.tsx');
            assert.ok(existsSync(file), `hard-coded link ${href[1]} has no page`);
        }
    });

    it('15. responsive layout markers and no emoji (static source check, not a browser render)', () => {
        const ui = readUi();
        for (const marker of ['sm:grid-cols-2', 'lg:grid-cols-[', 'overflow-x-auto', 'min-w-0', 'sm:flex-row']) assert.ok(ui.includes(marker), marker);
        assert.ok(!/\bw-\[\d{4,}px\]/.test(ui), 'no fixed widths wider than a phone');
        const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
        assert.ok(!emoji.test(ui), 'no emoji in UI');
        assert.ok(!emoji.test(JSON.stringify(ds)), 'no emoji in data');
    });

    it('existing Features 1–2 remain valid and the explorer dataset asserts clean', () => {
        assert.doesNotThrow(() => assertValidKnowledgeDataset());
        assert.doesNotThrow(() => assertValidIndustryMap());
        assert.doesNotThrow(() => assertValidIndustryMapExplorer());
    });
});
