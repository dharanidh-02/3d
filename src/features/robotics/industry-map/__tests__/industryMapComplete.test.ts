import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { getAllGlossaryTerms } from '../../glossary/queries';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../parts-explorer/relationships/engine';
import { TEARDOWN_PRODUCTS } from '../../product-teardowns/explorer/products';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/index';
import { INSUFFICIENT_INFORMATION, type InteractionCode } from '../schemas/explorer';
import { DIGITAL_FACTORY_ZONES, FAILURE_STATE_CUES, ZONE_LINKS } from '../data/digitalFactory';
import { FAMILY_CATEGORIES, SUBTYPE_CLASSIFICATIONS } from '../data/familyCategories';
import { INTERACTION_LEGEND, INTERACTION_ROUTES, MODULE_CODES, NO_ROUTE_REASON, VIEWER_CODES } from '../data/interactions';
import { AMR_MISSION_STEPS } from '../data/logistics';
import { ROBOT_FAMILIES } from '../data/robotFamilies';
import { SCENE_GRAPH_SEQUENCE_TEXT, SCENE_NODES } from '../data/sceneGraph';
import { STAGE_LINKS } from '../data/stageLinks';
import { canExplode, explodedCentre, layoutBlocks, projectBlocks } from '../engine/blockModel';
import { AREA_RECTS, OBJECT_MARKERS, ROUTE, WAYPOINTS, ZONE_RECTS, inside, zoneLinkLine } from '../engine/factoryPlan';
import { glossaryHref, partHref } from '../engine/hrefs';
import { activeComponents, configWithDefaults, getModel, teardownHref } from '../../robot-library/catalogue';
import { createMapNav, getBreadcrumbs, mapNavReducer, visitKey, type CrumbNames, type MapNavState } from '../engine/navigation';
import { createObjectView, hiddenPartIds, objectViewReducer } from '../engine/objectView';
import { addExplored, parseExplored, summariseProgress } from '../engine/progress';
import { filterFamilies, getCategoryOfFamily, getClassificationTree, getSubtypeDetail } from '../queries/classification';
import { getLifecycleStageDetail, getRobotCellLifecycle, getRobotLifecycle, searchIndustryKnowledge } from '../queries/explorer';
import {
    FACTORY_TEARDOWN_TARGETS,
    getFactoryObject,
    getFactoryObjects,
    getInteractionAvailability,
    getObjectLinks,
    getObjectParts,
    getSceneChildren,
    getSceneNodeDetail,
    getSceneNodeParts,
    getScenePath,
    getSceneRoot,
    getSceneTree,
    moduleLink,
} from '../queries/factory';

const ROOT = process.cwd();
const RESEARCH_LINES = readFileSync(join(ROOT, 'docs', 'research', 'Sector Research — Robotics, Physical AI & Industrial Automation.txt'), 'utf8').split(/\r?\n/);
const RESEARCH_FLAT = RESEARCH_LINES.join(' ').replace(/\s+/g, ' ');
const UI_DIR = join(ROOT, 'src', 'features', 'robotics', 'industry-map', 'ui');
const UI_SOURCE = readdirSync(UI_DIR)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => readFileSync(join(UI_DIR, f), 'utf8'))
    .join('\n');

const CODES: InteractionCode[] = ['V', 'R', 'Z', 'I', 'E', 'In', 'C', 'Co', 'D', 'Rp', 'T', 'S', 'Tr'];
const CODE_CELL = /^(V|R|Z|I|E|In|C|Co|D|Rp|T|S|Tr)( ?(V|R|Z|I|E|In|C|Co|D|Rp|T|S|Tr))*$/;
const partIds = new Set(DEFAULT_PARTS_EXPLORER_DATASET.components.map((c) => c.id));
const termIds = new Set(getAllGlossaryTerms().map((t) => t.id));
const productIds = new Set(TEARDOWN_PRODUCTS.map((p) => p.id));
const moduleIds = new Set(DASHBOARD_MODULES.map((m) => m.id));
const pageExists = (href: string) => existsSync(join(ROOT, 'src', 'app', 'robotics', '(app)', ...href.split('?')[0].split('/').filter(Boolean), 'page.tsx'));

/** The Interactions column of the research object table for the row that starts with `objectStart`. */
function researchInteractions(objectStart: string): string {
    const i = RESEARCH_LINES.findIndex((l, n) => n > 3390 && n < 3520 && l.includes(objectStart));
    assert.ok(i >= 0, `research row "${objectStart}" not found`);
    const lastCell = (line: string) => line.trim().split(/\s{2,}/).at(-1) ?? '';
    let out = lastCell(RESEARCH_LINES[i]);
    assert.match(out, CODE_CELL, `row "${objectStart}" has no interactions cell`);
    const next = lastCell(RESEARCH_LINES[i + 1]);
    if (CODE_CELL.test(next) && RESEARCH_LINES[i + 1].trim().split(/\s{2,}/).length > 1) out += next;
    return out.replace(/\s+/g, '');
}

describe('Industry Map: completion of Task 2', () => {
    it('1. robot families: 12 families, each in exactly one research category', () => {
        assert.equal(ROBOT_FAMILIES.length, 12);
        const placed = FAMILY_CATEGORIES.flatMap((c) => c.familyIds);
        assert.equal(placed.length, 12);
        assert.equal(new Set(placed).size, 12);
        for (const f of ROBOT_FAMILIES) assert.ok(getCategoryOfFamily(f.id), `${f.name} has no category`);
        // The six classed categories are the research §2.6.1 classes; the seventh is labelled as not classed and is Generic.
        assert.equal(FAMILY_CATEGORIES.length, 7);
        for (const word of ['Industrial robot', 'Medical robot', 'Dynamically', 'Professional', 'Consumer']) assert.ok(RESEARCH_FLAT.includes(word), word);
        const notClassed = FAMILY_CATEGORIES.find((c) => c.id === 'cat-not-classed')!;
        assert.equal(notClassed.definition.evidence, 'Generic');
        for (const c of FAMILY_CATEGORIES.filter((x) => x.id !== 'cat-not-classed')) {
            assert.equal(c.definition.evidence, 'Verified');
            assert.ok(c.definition.sources.some((s) => s.section === '§2.6.1'));
        }
        // A family the research does not class must not sit under a research class.
        for (const id of notClassed.familyIds) assert.equal(ROBOT_FAMILIES.find((f) => f.id === id)!.researchTopLevelClass.value, null);
    });

    it('2. search and category filtering', () => {
        assert.equal(filterFamilies().length, 12);
        assert.deepEqual(filterFamilies().map((m) => m.family.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
        const scara = filterFamilies({ query: 'scara' });
        assert.deepEqual(scara.map((m) => m.family.id), ['family-industrial-manufacturing']);
        assert.deepEqual(scara[0].matchedSubtypes, ['SCARA']);
        assert.deepEqual(filterFamilies({ query: 'surgical' }).map((m) => m.family.id), ['family-medical-healthcare']);
        assert.equal(filterFamilies({ coverage: 'research-detailed' }).length, 2);
        assert.equal(filterFamilies({ coverage: 'overview-only' }).length, 10);
        assert.deepEqual(filterFamilies({ categoryId: 'cat-medical-robot' }).map((m) => m.family.id), ['family-medical-healthcare']);
        assert.equal(filterFamilies({ categoryId: 'cat-medical-robot', coverage: 'research-detailed' }).length, 0);
        assert.equal(filterFamilies({ query: 'zzzz-no-such-robot' }).length, 0);
        assert.equal(getClassificationTree({ query: 'zzzz-no-such-robot' }).length, 0);
        const tree = getClassificationTree();
        assert.equal(tree.length, 7);
        assert.equal(tree.reduce((n, g) => n + g.families.length, 0), 12);
    });

    it('3. subtype drill-down: detailed subtypes reuse knowledge-base robot types, overview subtypes invent nothing', () => {
        for (const [familyId, map] of Object.entries(SUBTYPE_CLASSIFICATIONS)) {
            const family = ROBOT_FAMILIES.find((f) => f.id === familyId)!;
            assert.equal(family.coverage, 'research-detailed', 'only detailed families are matched to robot types');
            for (const [subtype, ids] of Object.entries(map)) {
                assert.ok(family.subtypes.includes(subtype), `${subtype} is not a team-reference subtype`);
                for (const id of ids) assert.ok(family.classificationIds.includes(id), `${id} not in family ${familyId}`);
            }
        }
        const cobots = getSubtypeDetail('family-industrial-manufacturing', 'Collaborative robots (cobots)')!;
        assert.ok(cobots.robotTypes.length >= 1);
        assert.equal(cobots.statement, null);
        for (const f of ROBOT_FAMILIES.filter((x) => x.coverage === 'overview-only')) {
            for (const s of f.subtypes) {
                const d = getSubtypeDetail(f.id, s)!;
                assert.equal(d.robotTypes.length, 0, `${s} must not carry invented detail`);
                assert.equal(d.statement, INSUFFICIENT_INFORMATION);
            }
        }
        assert.equal(getSubtypeDetail('family-aerial', 'SCARA'), undefined);
        assert.equal(getSubtypeDetail('no-such-family', 'SCARA'), undefined);
    });

    it('4. four zones, their areas and every object-table row with the research interactions', () => {
        assert.deepEqual(DIGITAL_FACTORY_ZONES.map((z) => z.id), ['zone-production-line', 'zone-logistics-area', 'zone-engineering-bay', 'zone-control-room']);
        const objects = getFactoryObjects();
        assert.equal(objects.length, 19, 'the research object table has 19 object rows plus the failure-states row');
        assert.equal(new Set(objects.map((o) => o.id)).size, 19);
        const first: Record<string, string> = { 'obj-facility': 'Factory hall, line, cell', 'obj-safety': 'Fence, door switch, light', 'obj-camera': 'Camera, lens, ring light,', 'obj-conveyor': 'Conveyor with VFD and', 'obj-hmi-scada': 'HMI, SCADA, OEE', 'obj-maintenance-bay': 'Maintenance bay, LOTO' };
        for (const o of objects) {
            assert.equal(researchInteractions(first[o.id] ?? o.object), o.interactions.join(''), `interactions of "${o.object}"`);
            for (const c of o.interactions) assert.ok(CODES.includes(c));
            assert.ok(o.parts.length >= 1);
            for (const id of o.componentIds) assert.ok(partIds.has(id), `${o.id}: part ${id}`);
            for (const id of o.glossaryIds) assert.ok(termIds.has(id), `${o.id}: term ${id}`);
            if (o.teardownProductId) assert.ok(productIds.has(o.teardownProductId));
            assert.ok(inside(OBJECT_MARKERS[o.id], ZONE_RECTS[o.zoneId]), `${o.id} marker is outside its zone`);
        }
        assert.equal(researchInteractions('Red halos, alarm codes,'), FAILURE_STATE_CUES.interactions.join(''));
        const bay = DIGITAL_FACTORY_ZONES.find((z) => z.id === 'zone-engineering-bay')!;
        assert.deepEqual(bay.areas.map((a) => a.name), ['Workbench', 'Cabinet room', 'Test cell', 'Workstations']);
        assert.ok(RESEARCH_FLAT.includes('an engineering bay (workbench, cabinet room, test cell, workstations) and a control room'));
        for (const a of bay.areas) assert.ok(inside({ x: AREA_RECTS[a.id].x, y: AREA_RECTS[a.id].y }, ZONE_RECTS[bay.id]));
        for (const e of bay.equipment) {
            assert.ok(e.areaId && bay.areas.some((a) => a.id === e.areaId));
            assert.ok(inside(OBJECT_MARKERS[e.id], AREA_RECTS[e.areaId!]), `${e.id} marker is outside its area`);
        }
        assert.equal(bay.equipment.filter((e) => e.areaId === 'area-test-cell').length, 0, 'the research lists no object for the test cell');
        for (const l of ZONE_LINKS) {
            const line = zoneLinkLine(l.fromZoneId, l.toZoneId, 9)!;
            assert.ok(line && (line.x1 !== line.x2 || line.y1 !== line.y2), l.id);
            assert.ok(inside({ x: line.x1, y: line.y1 }, ZONE_RECTS[l.fromZoneId]) && inside({ x: line.x2, y: line.y2 }, ZONE_RECTS[l.toZoneId]), `${l.id} must start and end in its zones`);
        }
    });

    it('5. scene graph: research names and order, one root, valid parents and honest nesting labels', () => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').toLowerCase();
        assert.ok(norm(RESEARCH_FLAT).includes(norm(SCENE_GRAPH_SEQUENCE_TEXT)), 'the sequence text must be the research text');
        assert.equal(SCENE_NODES.length, 23);
        assert.deepEqual(SCENE_NODES.map((n) => n.order), Array.from({ length: 23 }, (_, i) => i + 1));
        let cursor = 0;
        for (const n of SCENE_NODES) {
            const at = SCENE_GRAPH_SEQUENCE_TEXT.toLowerCase().indexOf(n.name.toLowerCase(), cursor);
            assert.ok(at >= cursor, `${n.name} is out of the research order`);
            cursor = at + n.name.length;
        }
        assert.equal(SCENE_NODES.filter((n) => n.parentId === null).length, 1);
        assert.equal(getSceneRoot().name, 'Factory');
        for (const n of SCENE_NODES) {
            if (n.parentId) assert.ok(SCENE_NODES.some((p) => p.id === n.parentId && p.order < n.order), `${n.id} parent`);
            assert.ok(getFactoryObject(n.objectId), `${n.id} object row`);
            assert.ok(DIGITAL_FACTORY_ZONES.some((z) => z.id === n.zoneId));
            for (const id of n.componentIds) assert.ok(partIds.has(id), `${n.id}: part ${id}`);
            for (const id of n.glossaryIds) assert.ok(termIds.has(id), `${n.id}: term ${id}`);
            if (n.teardownProductId) assert.ok(productIds.has(n.teardownProductId));
            if (n.machineId) assert.ok(DEFAULT_KNOWLEDGE_DATASET.machines.some((m) => m.id === n.machineId));
            assert.ok(n.parentNote.length > 10);
            if (n.parentEvidence === 'Inferred') assert.match(n.parentNote, /inference|placed/i);
        }
        assert.deepEqual(getScenePath('sg-servo-motor').map((n) => n.name), ['Factory', 'Production line', 'Robot cell', 'Robot arm', 'Joint 2', 'Servo motor']);
        assert.deepEqual(getSceneChildren('sg-joint-2').map((n) => n.name), ['Servo motor', 'Strain-wave gearbox', 'Absolute encoder', 'Brake']);
        assert.deepEqual(getSceneChildren('sg-controller-cabinet').map((n) => n.name), ['Servo drive', 'Safety board']);
        const tree = getSceneTree();
        assert.equal(tree.length, 23);
        assert.equal(tree[0].depth, 0);
        assert.equal(tree.find((r) => r.node.id === 'sg-servo-motor')!.depth, 5);
        // The first chain is stated by the research; the cell equipment nesting is inferred.
        for (const id of ['sg-production-line', 'sg-robot-cell', 'sg-robot-arm', 'sg-joint-2', 'sg-brake']) assert.equal(SCENE_NODES.find((n) => n.id === id)!.parentEvidence, 'Verified');
        for (const id of ['sg-plc-rack', 'sg-conveyor', 'sg-hmi', 'sg-mes-screen']) assert.equal(SCENE_NODES.find((n) => n.id === id)!.parentEvidence, 'Inferred');
    });

    it('6. scene node detail reuses Parts Explorer, the knowledge base, the Glossary and Product Teardowns', () => {
        const servo = getSceneNodeDetail('sg-servo-motor')!;
        assert.equal(servo.parent!.id, 'sg-joint-2');
        assert.equal(servo.components[0].component.id, 'servo-motor');
        assert.equal(servo.product!.href, teardownHref({ robotId: 'art-6axis-medium', componentId: 'j2-motor', mode: 'explore' }));
        for (const [pid, t] of Object.entries(FACTORY_TEARDOWN_TARGETS)) {
            assert.ok(productIds.has(pid));
            const m = getModel(t.robotId);
            assert.ok(m, t.robotId);
            if (t.componentId) assert.ok(activeComponents(m, configWithDefaults(m, null)).some((c) => c.id === t.componentId), t.componentId);
        }
        assert.ok(servo.parts.length > 1, 'a leaf component shows its Parts Explorer internal parts');
        assert.ok(servo.parts.every((p) => p.origin === 'Parts Explorer internal parts'));
        const arm = getSceneNodeDetail('sg-robot-arm')!;
        assert.equal(arm.machine!.id, 'M1');
        assert.deepEqual(arm.parts.map((p) => p.sceneNodeId), ['sg-joint-2']);
        const joint = getSceneNodeDetail('sg-joint-2')!;
        assert.deepEqual(joint.parts.map((p) => p.label), ['Servo motor', 'Strain-wave gearbox', 'Absolute encoder', 'Brake']);
        const board = getSceneNodeDetail('sg-safety-board')!;
        assert.equal(board.components.length, 0, 'no Parts Explorer record exists for the safety board, so none is claimed');
        assert.equal(getSceneNodeParts('sg-safety-board').length, 1);
        assert.equal(getSceneNodeDetail('nope'), undefined);
        assert.equal(partHref('servo-motor'), '/parts?part=servo-motor');
        assert.equal(glossaryHref('robot-cell'), '/terms?term=robot-cell');
        const links = getObjectLinks(getFactoryObject('obj-robot-arm')!);
        assert.ok(links.parts.some((p) => p.id === 'servo-motor' && p.href === '/parts?part=servo-motor'));
        assert.equal(links.product!.id, 'product-robot-arm');
        assert.ok(pageExists('/parts') && pageExists('/terms') && pageExists('/products'));
    });

    it('7. interaction legend and availability: only research-listed, supported actions are enabled', () => {
        assert.deepEqual(INTERACTION_LEGEND.map((d) => d.code), CODES);
        assert.ok(RESEARCH_FLAT.includes('V view · R rotate · Z zoom · I isolate · E explode · In inspect · C configure · Co connect · D disconnect · Rp replace · T test · S simulate · Tr troubleshoot'));
        assert.deepEqual(INTERACTION_LEGEND.map((d) => d.name.toLowerCase()), ['view', 'rotate', 'zoom', 'isolate', 'explode', 'inspect', 'configure', 'connect', 'disconnect', 'replace', 'test', 'simulate', 'troubleshoot']);
        assert.deepEqual([...VIEWER_CODES, ...MODULE_CODES], CODES);
        for (const o of getFactoryObjects()) {
            const routes = INTERACTION_ROUTES[o.id];
            assert.ok(routes, `${o.id} has no route table`);
            for (const [code, route] of Object.entries(routes)) {
                assert.ok(o.interactions.includes(code as InteractionCode), `${o.id}: route for ${code}, which the research does not list`);
                assert.ok(MODULE_CODES.includes(code as InteractionCode));
                const mod = moduleLink(route!.moduleId)!;
                assert.ok(mod && mod.built && mod.href && pageExists(mod.href), `${o.id} ${code}: ${route!.moduleId} is not a built module with a page`);
                if (route!.partId) assert.ok(partIds.has(route!.partId));
            }
            for (const [code] of Object.entries(NO_ROUTE_REASON[o.id] ?? {})) assert.ok(o.interactions.includes(code as InteractionCode) && !routes[code as InteractionCode]);
            const availability = getInteractionAvailability(o.id, o.parts.length);
            assert.equal(availability.length, 13);
            for (const a of availability) {
                assert.equal(a.listed, o.interactions.includes(a.code));
                if (!a.listed) assert.equal(a.available, false);
                if (!a.available) assert.ok(a.reason.length > 10, `${o.id} ${a.code} is disabled without a reason`);
                if (a.available && a.handledBy === 'module') assert.ok(a.route && a.route.module.built && pageExists(a.route.href));
                if (a.handledBy === 'viewer') assert.equal(a.route, null);
            }
        }
        const pendant = getInteractionAvailability('obj-teach-pendant', 4);
        for (const code of ['V', 'R', 'Z', 'I', 'E']) assert.equal(pendant.find((a) => a.code === code)!.available, false, `teach pendant ${code}`);
        assert.equal(pendant.find((a) => a.code === 'In')!.available, true);
        const amr = getInteractionAvailability('obj-amr-fleet', 5);
        assert.equal(amr.find((a) => a.code === 'S')!.available, false);
        assert.match(amr.find((a) => a.code === 'S')!.reason, /not built yet/);
        assert.equal(amr.find((a) => a.code === 'Tr')!.route!.href, '/parts?part=mobile-robot-controller');
        // One part: explode and isolate have nothing to separate.
        const ft = getInteractionAvailability('obj-force-torque', 1);
        assert.equal(ft.find((a) => a.code === 'In')!.available, true);
        const single = getInteractionAvailability('obj-joint-module', 1);
        assert.equal(single.find((a) => a.code === 'E')!.available, false);
        assert.equal(getInteractionAvailability('obj-joint-module', 4).find((a) => a.code === 'E')!.available, true);
        assert.ok(getInteractionAvailability('no-such-object', 3).every((a) => !a.available));
    });

    it('8. viewer reducer: every control changes the model, and unlisted interactions are refused', () => {
        const ids = ['part-1', 'part-2', 'part-3', 'part-4'];
        let s = createObjectView('obj-robot-arm', ids, getFactoryObject('obj-robot-arm')!.interactions);
        const az = s.base.camera.azimuthDeg;
        s = objectViewReducer(s, { type: 'rotate', azimuthDeltaDeg: 30, elevationDeltaDeg: 15 });
        assert.equal(s.base.camera.azimuthDeg, az + 30);
        const d0 = s.base.camera.distance;
        s = objectViewReducer(s, { type: 'zoom', factor: 1.25 });
        assert.ok(s.base.camera.distance < d0);
        for (let i = 0; i < 40; i++) s = objectViewReducer(s, { type: 'zoom', factor: 1.25 });
        assert.ok(s.base.camera.distance >= 0.5, 'zoom is limited');
        const refused = objectViewReducer(s, { type: 'isolate' });
        assert.match(refused.refusal ?? '', /Select a part first/);
        assert.equal(refused.isolated, false);
        s = objectViewReducer(s, { type: 'select-part', partId: 'part-2' });
        s = objectViewReducer(s, { type: 'isolate' });
        assert.deepEqual(hiddenPartIds(s), ['part-1', 'part-3', 'part-4']);
        s = objectViewReducer(s, { type: 'show-all' });
        assert.deepEqual(hiddenPartIds(s), []);
        s = objectViewReducer(s, { type: 'set-explode', factor: 0.6 });
        assert.equal(s.base.explodeFactor, 0.6);
        s = objectViewReducer(s, { type: 'set-explode', factor: 7 });
        assert.equal(s.base.explodeFactor, 1);
        s = objectViewReducer(s, { type: 'inspect', on: true });
        assert.equal(s.inspecting, true);
        s = objectViewReducer(s, { type: 'view' });
        assert.equal(s.base.explodeFactor, 0);
        assert.equal(s.base.camera.azimuthDeg, az);
        assert.equal(objectViewReducer(s, { type: 'select-part', partId: 'part-99' }).selectedPartId, s.selectedPartId);
        // Teach pendant: the research lists In, C, S and T only.
        const p = createObjectView('obj-teach-pendant', ids, getFactoryObject('obj-teach-pendant')!.interactions);
        const r = objectViewReducer(p, { type: 'rotate', azimuthDeltaDeg: 30, elevationDeltaDeg: 0 });
        assert.equal(r.base.camera.azimuthDeg, p.base.camera.azimuthDeg);
        assert.match(r.refusal ?? '', /does not list/);
        assert.match(objectViewReducer(p, { type: 'set-explode', factor: 1 }).refusal ?? '', /does not list/);
        assert.equal(objectViewReducer(p, { type: 'inspect', on: true }).inspecting, true);
        // One part cannot be exploded or isolated.
        let one = createObjectView('x', ['part-1'], CODES);
        assert.match(objectViewReducer(one, { type: 'set-explode', factor: 1 }).refusal ?? '', /one part/);
        one = objectViewReducer(one, { type: 'select-part', partId: 'part-1' });
        assert.match(objectViewReducer(one, { type: 'isolate' }).refusal ?? '', /one part/);
    });

    it('9. block model: rotate, zoom, explode and isolate change the projection', () => {
        const blocks = layoutBlocks(getObjectParts('obj-joint-module').map((p) => p.label));
        assert.equal(blocks.length, 6);
        assert.equal(new Set(blocks.map((b) => b.centre.join(','))).size, 6, 'no two blocks share a position');
        assert.ok(canExplode(blocks) && !canExplode(layoutBlocks(['One'])));
        assert.deepEqual(layoutBlocks([]), []);
        const view = { width: 560, height: 340 };
        const cam = { azimuthDeg: 35, elevationDeg: 20, distance: 3 };
        const base = projectBlocks(blocks, cam, 0, [], view);
        assert.equal(base.blocks.length, 6);
        for (let i = 1; i < base.blocks.length; i++) assert.ok(base.blocks[i - 1].depth <= base.blocks[i].depth, 'blocks are drawn back to front');
        for (const b of base.blocks) assert.equal(b.faces.length, 3, 'three faces of a box face the camera');
        const pos = (p: typeof base, id: string) => p.blocks.find((b) => b.blockId === id)!;
        const rotated = projectBlocks(blocks, { ...cam, azimuthDeg: 125 }, 0, [], view);
        assert.notEqual(pos(rotated, 'part-1').x.toFixed(2), pos(base, 'part-1').x.toFixed(2));
        const spread = (p: typeof base) => Math.max(...p.blocks.map((b) => b.x)) - Math.min(...p.blocks.map((b) => b.x));
        assert.ok(spread(projectBlocks(blocks, { ...cam, distance: 1.5 }, 0, [], view)) > spread(base) * 1.9, 'halving the distance doubles the picture');
        assert.ok(spread(projectBlocks(blocks, cam, 1, [], view)) > spread(base) * 1.5, 'explode moves the parts apart');
        assert.deepEqual(explodedCentre(blocks[0], 0, 0), blocks[0].centre);
        const isolated = projectBlocks(blocks, cam, 0, ['part-1', 'part-2', 'part-3', 'part-4', 'part-5'], view);
        assert.deepEqual(isolated.blocks.map((b) => b.blockId), ['part-6']);
        const top = projectBlocks(blocks, { ...cam, elevationDeg: 85 }, 0, [], view);
        assert.ok(top.blocks.every((b) => b.faces.some((f) => f.kind === 0)));
    });

    it('10. the two lifecycles stay separate, in research order, with inputs, outputs, roles and module links', () => {
        const robot = getRobotLifecycle();
        const cell = getRobotCellLifecycle();
        assert.equal(robot.length, 11);
        assert.equal(cell.length, 14);
        assert.ok(robot.every((s) => s.lifecycle === 'robot-product' && s.id.startsWith('rl-')));
        assert.ok(cell.every((s) => s.lifecycle === 'robot-cell' && s.id.startsWith('cl-')));
        assert.equal(new Set([...robot, ...cell].map((s) => s.id)).size, 25);
        assert.deepEqual(robot.map((s) => s.order), Array.from({ length: 11 }, (_, i) => i + 1));
        assert.deepEqual(cell.map((s) => s.order), Array.from({ length: 14 }, (_, i) => i + 1));
        assert.equal(robot[0].name, 'Research');
        assert.equal(robot[10].name, 'End of life');
        assert.equal(cell[0].name, 'Business case');
        assert.equal(cell[8].name, 'Build and factory acceptance test (FAT)');
        assert.equal(cell[13].name, 'Redeployment or decommissioning');
        assert.deepEqual(Object.keys(STAGE_LINKS).sort(), [...robot, ...cell].map((s) => s.id).sort());
        for (const s of [...robot, ...cell]) {
            const d = getLifecycleStageDetail(s.id)!;
            assert.ok(s.activities.length && s.roleNames.length && s.keyOutputs.length, `${s.id} is missing research columns`);
            assert.ok(d.links.moduleIds.length >= 1, `${s.id} has no related module`);
            for (const id of d.links.moduleIds) assert.ok(moduleIds.has(id), `${s.id}: module ${id}`);
            for (const id of d.links.glossaryIds) assert.ok(termIds.has(id), `${s.id}: term ${id}`);
            for (const c of d.components) assert.ok(partIds.has(c.id));
            if (s.order === 1) assert.equal(d.previous, null);
            else {
                assert.equal(d.previous!.lifecycle, s.lifecycle, 'previous stage is in the same lifecycle');
                // A stage in the §6.1 delivery table has its own research inputs; others take the previous outputs.
                if (s.delivery) {
                    assert.deepEqual(d.inputs.value, s.delivery.inputs);
                    assert.equal(d.inputs.evidence, 'Verified');
                } else {
                    assert.deepEqual(d.inputs.value, d.previous!.keyOutputs);
                    assert.equal(d.inputs.evidence, 'Inferred');
                }
            }
            if (d.next) assert.equal(d.next.lifecycle, s.lifecycle);
            for (const { stage } of d.linkedStages) assert.notEqual(stage.lifecycle, s.lifecycle, 'a link always points at the other lifecycle');
        }
        assert.equal(getLifecycleStageDetail(robot[10].id)!.next, null);
        assert.equal(getLifecycleStageDetail(cell[13].id)!.next, null);
    });

    it('11. navigation keeps context between sections and builds breadcrumbs', () => {
        const names: CrumbNames = { family: (id) => `F:${id}`, zone: (id) => `Z:${id}`, object: (id) => `O:${id}`, scenePath: (id) => getScenePath(id).map((n) => ({ id: n.id, name: n.name })), stage: (id) => `S:${id}`, application: (id) => `A:${id}` };
        let s: MapNavState = createMapNav({ sceneRootId: 'sg-factory', firstRobotStageId: 'rl-research', firstCellStageId: 'cl-business-case' });
        assert.deepEqual(getBreadcrumbs(s, names).map((c) => c.label), ['Industry Map']);
        assert.equal(visitKey(s), null);
        s = mapNavReducer(s, { type: 'subtype', familyId: 'family-ground-mobile', subtype: 'AMR: map-based and SLAM-based' });
        let crumbs = getBreadcrumbs(s, names);
        assert.deepEqual(crumbs.map((c) => c.label), ['Industry Map', 'Robot families', 'F:family-ground-mobile', 'AMR: map-based and SLAM-based']);
        assert.equal(crumbs.at(-1)!.action, null);
        assert.equal(visitKey(s), 'family:family-ground-mobile');
        // Going up one crumb keeps the family and clears only the subtype.
        s = mapNavReducer(s, crumbs[2].action!);
        assert.equal(s.familyId, 'family-ground-mobile');
        assert.equal(s.subtype, null);
        s = mapNavReducer(s, { type: 'object', zoneId: 'zone-production-line', objectId: 'obj-robot-arm' });
        assert.deepEqual(getBreadcrumbs(s, names).map((c) => c.label), ['Industry Map', 'Digital factory', 'Z:zone-production-line', 'O:obj-robot-arm']);
        s = mapNavReducer(s, { type: 'scene-node', nodeId: 'sg-brake' });
        crumbs = getBreadcrumbs(s, names);
        assert.deepEqual(crumbs.map((c) => c.label), ['Industry Map', 'Scene graph', 'Factory', 'Production line', 'Robot cell', 'Robot arm', 'Joint 2', 'Brake']);
        assert.deepEqual(crumbs[6].action, { type: 'scene-node', nodeId: 'sg-joint-2' });
        assert.equal(visitKey(s), 'scene:sg-brake');
        s = mapNavReducer(s, { type: 'stage', stageId: 'cl-build-fat' });
        assert.equal(s.section, 'cell-lifecycle');
        assert.equal(s.robotStageId, 'rl-research', 'opening a cell stage does not move the robot lifecycle');
        s = mapNavReducer(s, { type: 'stage', stageId: 'rl-design' });
        assert.equal(s.section, 'robot-lifecycle');
        assert.equal(s.cellStageId, 'cl-build-fat');
        // Everything chosen earlier is still there when the learner returns.
        s = mapNavReducer(s, { type: 'section', section: 'families' });
        assert.equal(s.familyId, 'family-ground-mobile');
        s = mapNavReducer(s, { type: 'section', section: 'factory' });
        assert.equal(s.objectId, 'obj-robot-arm');
        s = mapNavReducer(s, { type: 'section', section: 'scene-graph' });
        assert.equal(s.sceneNodeId, 'sg-brake');
        s = mapNavReducer(s, { type: 'zone', zoneId: 'zone-control-room' });
        assert.equal(s.objectId, null, 'changing zone closes the open object');
        assert.equal(visitKey(s), 'zone:zone-control-room');
    });

    it('12. explored record: safe parsing, no duplicates, honest totals', () => {
        assert.deepEqual(parseExplored(null), []);
        assert.deepEqual(parseExplored('not json'), []);
        assert.deepEqual(parseExplored('{"a":1}'), []);
        assert.deepEqual(parseExplored('["family:a","family:a",3]'), ['family:a']);
        const a = ['family:x'];
        assert.equal(addExplored(a, 'family:x'), a);
        assert.deepEqual(addExplored(a, 'zone:y'), ['family:x', 'zone:y']);
        const totals = { families: 12, zones: 4, sceneNodes: 23, robotStages: 11, cellStages: 14 };
        const none = summariseProgress([], totals);
        assert.equal(none.done, 0);
        assert.equal(none.total, 64);
        assert.equal(none.percent, 0);
        const some = summariseProgress(['family:a', 'zone:b', 'scene:c', 'stage:rl-research', 'stage:cl-build-fat', 'stage:cl-ramp-up'], totals);
        assert.deepEqual(some.rows.map((r) => r.done), [1, 1, 1, 1, 2]);
        assert.equal(some.done, 6);
    });

    it('13. search reaches equipment, scene-graph items and subtypes with their owners', () => {
        const hit = (q: string, kind: string) => searchIndustryKnowledge(q).find((r) => r.kind === kind);
        assert.equal(hit('teach pendant', 'equipment')!.parentId, 'zone-production-line');
        assert.equal(hit('MES screen', 'equipment')!.parentId, 'zone-control-room');
        assert.equal(hit('strain-wave', 'scene-node')!.id, 'sg-strain-wave-gearbox');
        assert.equal(hit('scara', 'subtype')!.parentId, 'family-industrial-manufacturing');
        assert.equal(hit('cabinet room', 'zone')!.id, 'zone-engineering-bay');
        assert.ok(hit('virtual commissioning', 'lifecycle-stage'));
        assert.deepEqual(searchIndustryKnowledge('x'), []);
        assert.deepEqual(searchIndustryKnowledge('qqqqzzzz'), []);
    });

    it('14. AMR mission illustration uses the research step sequence', () => {
        assert.ok(RESEARCH_FLAT.includes('P5 AMR'));
        assert.deepEqual(AMR_MISSION_STEPS.map((s) => s.name), ['Order', 'Assign robot', 'Drive', 'Dock', 'Transfer', 'Return', 'Charge']);
        assert.deepEqual(AMR_MISSION_STEPS.map((s) => s.order), [1, 2, 3, 4, 5, 6, 7]);
        for (const s of AMR_MISSION_STEPS) assert.ok(WAYPOINTS[s.waypointId], s.waypointId);
        for (const id of ROUTE) assert.ok(WAYPOINTS[id]);
        assert.ok(inside(WAYPOINTS['wp-fleet'], ZONE_RECTS['zone-logistics-area']));
        assert.ok(inside(WAYPOINTS['wp-charger'], ZONE_RECTS['zone-logistics-area']));
        assert.match(UI_SOURCE, /not a fleet simulation/);
    });

    it('15. screens: honest labels, sector navigation, no emoji, responsive markers', () => {
        assert.match(UI_SOURCE, /Block model drawn by the platform/);
        assert.match(UI_SOURCE, /Plan drawn by the platform/);
        assert.match(UI_SOURCE, /No image or 3D asset is registered/);
        assert.match(UI_SOURCE, /Kept in this browser only/);
        assert.ok(!/from 'next\/link'|from 'next\/navigation'/.test(UI_SOURCE), 'screens use the sector navigation helpers');
        assert.ok(!/\bw-\[\d{4,}px\]/.test(UI_SOURCE));
        const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
        assert.ok(!emoji.test(UI_SOURCE));
        assert.ok(!emoji.test(JSON.stringify([SCENE_NODES, INTERACTION_ROUTES, FAMILY_CATEGORIES, STAGE_LINKS, AMR_MISSION_STEPS])));
        for (const f of ['FamiliesExplorer.tsx', 'FactoryExplorer.tsx', 'SceneGraphExplorer.tsx', 'LifecycleExplorer.tsx', 'ObjectViewer.tsx', 'IndustryMapExplorer.tsx']) assert.ok(existsSync(join(UI_DIR, f)), f);
        for (const id of ['family', 'factory', 'scene-graph', 'robot-lifecycle', 'cell-lifecycle']) assert.ok(UI_SOURCE.includes(`'${id}'`));
        // Deep links exist in the modules the map links to.
        const read = (...p: string[]) => readFileSync(join(ROOT, 'src', 'features', 'robotics', ...p), 'utf8');
        assert.match(read('parts-explorer', 'catalogue', 'ui', 'PartsExplorer.tsx'), /useQueryParam\('part'\)/);
        assert.match(read('glossary', 'ui', 'Glossary.tsx'), /useQueryParam\('term'\)/);
        assert.match(read('robot-library', 'ui', 'RobotLibrary.tsx'), /q\.get\('robot'\)/);
    });
});
