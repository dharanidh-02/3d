/**
 * Robotics Model Library: the catalogue. One registry of robot families and robot models, with
 * the queries every screen uses (Product Teardowns, Parts Explorer, Industry Map). A model's
 * configuration decides which optional components exist; everything here filters by it, so the
 * Explore tree, the assembly steps, the repairs and the 3D view always agree.
 */

import type { SceneModel } from '../product-teardowns/module/scene';
import { ROBOT_FAMILIES } from './families';
import { makeIndustrialArm } from './models/industrialArm';
import { makeArm7 } from './models/arm7';
import { makeCobot } from './models/cobot';
import { makeScara } from './models/scara';
import { makeDelta } from './models/delta';
import { makeCartesian, makeGantry } from './models/linear';
import { makePalletiser } from './models/palletiser';
import { makeAmr, makeForkliftAgv, makeMobileManipulator, makeTracked } from './models/mobile';
import { makeHumanoid, makeQuadruped } from './models/legged';
import { makeCylindrical, makePolar } from './models/cylindricalPolar';
import { makeFieldRobot, makeRobotVacuum } from './models/fieldService';
import { makeEducationalArm, makeRehabRobot } from './models/medicalEducational';
import { makeQuadcopter, makeRov } from './models/aerialMarine';
import type { AssemblyStep, ComponentDef, JointDef, RepairScenario, RobotConfig, RobotFamily, RobotModelDef, RobotModelSource } from './types';

/**
 * Where each model sits in the catalogue: its family, its robot type and how detailed it is.
 * One table, so family membership is decided in one place for every module.
 */
const PLACEMENT: Record<string, { familyId: string; robotType: string; detail: RobotModelDef['detail'] }> = {
    'art-6axis-medium': { familyId: 'fam-articulated', robotType: 'Six-axis industrial robot', detail: 'detailed' },
    'art-7axis-redundant': { familyId: 'fam-articulated', robotType: 'Seven-axis redundant robot', detail: 'detailed' },
    'heavy-6axis': { familyId: 'fam-articulated', robotType: 'Heavy-payload robot', detail: 'detailed' },
    'palletiser-4axis': { familyId: 'fam-articulated', robotType: 'Palletising robot', detail: 'detailed' },
    'amr-lift': { familyId: 'fam-industrial-mobile', robotType: 'AMR', detail: 'detailed' },
    'agv-pallet-stacker': { familyId: 'fam-industrial-mobile', robotType: 'AGV', detail: 'detailed' },
    'mobile-manipulator': { familyId: 'fam-industrial-mobile', robotType: 'Mobile manipulator', detail: 'detailed' },
    'tracked-inspection': { familyId: 'fam-professional-service', robotType: 'Inspection robot', detail: 'overview' },
    'quadruped-12dof': { familyId: 'fam-humanoid-legged', robotType: 'Quadruped robot', detail: 'overview' },
    'humanoid-biped': { familyId: 'fam-humanoid-legged', robotType: 'Humanoid robot', detail: 'overview' },
    'cobot-6axis-pfl': { familyId: 'fam-cobot', robotType: 'Collaborative robot', detail: 'detailed' },
    'scara-4axis': { familyId: 'fam-specialised-industrial', robotType: 'SCARA robot', detail: 'detailed' },
    'cartesian-3axis': { familyId: 'fam-specialised-industrial', robotType: 'Cartesian robot', detail: 'detailed' },
    'gantry-portal': { familyId: 'fam-specialised-industrial', robotType: 'Gantry robot', detail: 'detailed' },
    'delta-4axis': { familyId: 'fam-specialised-industrial', robotType: 'Delta robot', detail: 'detailed' },
    'cylindrical-robot': { familyId: 'fam-specialised-industrial', robotType: 'Cylindrical robot', detail: 'detailed' },
    'field-weeding-robot': { familyId: 'fam-agri-forestry', robotType: 'Field robot', detail: 'overview' },
    'robot-vacuum-cleaner': { familyId: 'fam-service-domestic', robotType: 'Floor-cleaning robot', detail: 'overview' },
    'upper-limb-rehab-robot': { familyId: 'fam-medical', robotType: 'Rehabilitation robot', detail: 'overview' },
    'educational-desktop-arm': { familyId: 'fam-educational-research', robotType: 'Educational robot arm', detail: 'overview' },
    'multirotor-inspection-uav': { familyId: 'fam-aerospace-defence', robotType: 'Multirotor UAV', detail: 'overview' },
    'inspection-rov': { familyId: 'fam-underwater-marine', robotType: 'ROV', detail: 'overview' },
    'polar-robot': { familyId: 'fam-specialised-industrial', robotType: 'Spherical (polar) robot', detail: 'detailed' },
};

const SOURCES: RobotModelSource[] = [
    makeIndustrialArm({ id: 'art-6axis-medium', familyId: 'fam-articulated', name: 'Six-Axis Industrial Robot Arm', heavy: false }),
    makeArm7(),
    makeIndustrialArm({ id: 'heavy-6axis', familyId: 'fam-articulated', name: 'Heavy-Payload Six-Axis Robot', heavy: true }),
    makePalletiser(),
    makeAmr(),
    makeForkliftAgv(),
    makeMobileManipulator(),
    makeTracked(),
    makeQuadruped(),
    makeHumanoid(),
    makeCobot(),
    makeScara(),
    makeCartesian(),
    makeGantry(),
    makeDelta(),
    makeCylindrical(),
    makePolar(),
    makeFieldRobot(),
    makeRobotVacuum(),
    makeRehabRobot(),
    makeEducationalArm(),
    makeQuadcopter(),
    makeRov(),
];

export const ROBOT_MODELS: RobotModelDef[] = SOURCES.map((m) => {
    const p = PLACEMENT[m.id];
    if (!p && (!m.robotType || !m.detail)) throw new Error(`Robot model ${m.id} has no catalogue placement`);
    return { ...m, ...(p ?? {}), robotType: p?.robotType ?? m.robotType!, detail: p?.detail ?? m.detail! } as RobotModelDef;
});

const MODEL_BY_ID = new Map(ROBOT_MODELS.map((m) => [m.id, m]));
const FAMILY_BY_ID = new Map(ROBOT_FAMILIES.map((f) => [f.id, f]));

export function getFamilies(): RobotFamily[] {
    return [...ROBOT_FAMILIES].sort((a, b) => a.number - b.number);
}

export function getFamily(id: string | null | undefined): RobotFamily | undefined {
    return id ? FAMILY_BY_ID.get(id) : undefined;
}

export function getModel(id: string | null | undefined): RobotModelDef | undefined {
    return id ? MODEL_BY_ID.get(id) : undefined;
}

export function modelsByFamily(familyId: string): RobotModelDef[] {
    return ROBOT_MODELS.filter((m) => m.familyId === familyId);
}

/** Library families that belong to an Industry Map family (by the family's industryMapFamilyIds). */
export function familiesForIndustryMapFamily(industryMapFamilyId: string): RobotFamily[] {
    return getFamilies().filter((f) => f.industryMapFamilyIds.includes(industryMapFamilyId));
}

/** Robot models used in an industry, optionally limited to one Industry Map family or one library family. */
export function modelsForIndustry(industryId: string, o: { industryMapFamilyId?: string; familyId?: string } = {}): RobotModelDef[] {
    const fams = o.industryMapFamilyId ? new Set(familiesForIndustryMapFamily(o.industryMapFamilyId).map((f) => f.id)) : null;
    return ROBOT_MODELS.filter((m) => m.industryIds.includes(industryId) && (!fams || fams.has(m.familyId)) && (!o.familyId || m.familyId === o.familyId));
}

/** Families that have at least one model used in the industry. */
export function familiesForIndustry(industryId: string): RobotFamily[] {
    const ids = new Set(ROBOT_MODELS.filter((m) => m.industryIds.includes(industryId)).map((m) => m.familyId));
    return getFamilies().filter((f) => ids.has(f.id));
}

/** Product Teardowns link for a family or robot, keeping the industry filter when given. */
export function teardownHref(o: { familyId?: string; robotId?: string; industryId?: string; mode?: string; componentId?: string }): string {
    const q = new URLSearchParams();
    const model = getModel(o.robotId);
    const familyId = o.familyId ?? model?.familyId;
    if (familyId) q.set('family', familyId);
    if (model) q.set('robot', model.id);
    if (o.industryId) q.set('industry', o.industryId);
    if (o.mode) q.set('mode', o.mode);
    if (o.componentId) q.set('component', o.componentId);
    const s = q.toString();
    return s ? `/products?${s}` : '/products';
}

/** Parts Explorer link for a robot component's shared part, with the way back to the robot. */
export function partsExplorerLink(partRef: string, robotId: string, componentId: string): string {
    const q = new URLSearchParams({ part: partRef, robot: robotId, component: componentId });
    return `/parts?${q.toString()}`;
}

/* ---------------- Configuration ---------------- */

export function configWithDefaults(model: RobotModelDef, cfg: RobotConfig | null | undefined): RobotConfig {
    const out: RobotConfig = { ...model.defaultConfig };
    if (!cfg) return out;
    for (const g of model.customGroups) {
        const v = cfg[g.id];
        if (v === undefined) continue;
        if (g.multi) out[g.id] = (Array.isArray(v) ? v : [v]).filter((id) => g.options.some((o) => o.id === id));
        else if (typeof v === 'string' && g.options.some((o) => o.id === v)) out[g.id] = v;
    }
    return out;
}

const sceneCache = new Map<string, SceneModel>();

/** The 3D assembly for a configuration (cached: Explore, Assemble and Repair share one build). */
export function sceneFor(model: RobotModelDef, cfg: RobotConfig): SceneModel {
    const key = `${model.id}|${JSON.stringify(cfg)}`;
    let s = sceneCache.get(key);
    if (!s) {
        s = model.build(cfg);
        if (sceneCache.size > 40) sceneCache.clear();
        sceneCache.set(key, s);
    }
    return s;
}

/** Component ids that have geometry in a scene. */
export function drawnComponentIds(scene: SceneModel): Set<string> {
    const out = new Set<string>();
    for (const p of scene.parts) if (p.shape && p.nodeId) out.add(p.nodeId);
    return out;
}

/** Components present in this configuration: drawn parts, and the assemblies that contain them. */
export function activeComponents(model: RobotModelDef, cfg: RobotConfig): ComponentDef[] {
    const all = model.componentsFor ? model.componentsFor(cfg) : model.components;
    const drawn = drawnComponentIds(sceneFor(model, cfg));
    const keep = new Set<string>();
    const byId = new Map(all.map((c) => [c.id, c]));
    for (const c of all) {
        if (c.category === 'assembly' || !drawn.has(c.id)) continue;
        let cur: ComponentDef | undefined = c;
        while (cur && !keep.has(cur.id)) {
            keep.add(cur.id);
            cur = cur.parentId ? byId.get(cur.parentId) : undefined;
        }
    }
    return all.filter((c) => keep.has(c.id));
}

/** Children lists for the assembly tree. */
export function componentTree(components: ComponentDef[]): { roots: ComponentDef[]; kids: Map<string, ComponentDef[]> } {
    const ids = new Set(components.map((c) => c.id));
    const kids = new Map<string, ComponentDef[]>();
    const roots: ComponentDef[] = [];
    for (const c of components) {
        if (c.parentId && ids.has(c.parentId)) {
            const list = kids.get(c.parentId) ?? [];
            list.push(c);
            kids.set(c.parentId, list);
        } else roots.push(c);
    }
    return { roots, kids };
}

/** All component ids under (and including) a component. */
export function subtreeIds(components: ComponentDef[], id: string): string[] {
    const { kids } = componentTree(components);
    const out: string[] = [];
    const walk = (x: string) => {
        out.push(x);
        for (const k of kids.get(x) ?? []) walk(k.id);
    };
    walk(id);
    return out;
}

/** Assembly steps for the components present in this configuration (fixtures are pre-placed). */
export function activeSteps(model: RobotModelDef, cfg: RobotConfig): AssemblyStep[] {
    const ids = new Set(activeComponents(model, cfg).map((c) => c.id));
    return model.assembly
        .filter((s) => ids.has(s.componentId))
        .map((s) => ({ ...s, alsoInstalls: s.alsoInstalls?.filter((a) => ids.has(a)), mountOn: s.mountOn && ids.has(s.mountOn) ? s.mountOn : s.mountOn && !ids.has(s.mountOn) ? null : s.mountOn }));
}

/** Repairs whose faulty component is present in this configuration. */
export function activeRepairs(model: RobotModelDef, cfg: RobotConfig): RepairScenario[] {
    const ids = new Set(activeComponents(model, cfg).map((c) => c.id));
    return model.repairs.filter((r) => ids.has(r.faultyComponentId));
}

/** Fixture components (tables, pallets, site): always present, never assembled or repaired. */
export function fixtureIds(model: RobotModelDef, cfg: RobotConfig): string[] {
    return activeComponents(model, cfg)
        .filter((c) => c.fixture)
        .map((c) => c.id);
}

/* ---------------- Joints and channels ---------------- */

export function homeJoints(model: RobotModelDef): Record<string, number> {
    return Object.fromEntries(model.joints.map((j) => [j.id, j.home]));
}

export function jointToChannel(j: JointDef, value: number): number {
    return j.type === 'prismatic' ? value / 1000 : (value * Math.PI) / 180;
}

/** 3D channel values from joint values (degrees / millimetres) and the tool state (0 to 1). */
export function channelsFor(model: RobotModelDef, cfg: RobotConfig, joints: Record<string, number>, tool = 0): Record<string, number> {
    const ch: Record<string, number> = {};
    for (const j of model.joints) ch[j.channel] = jointToChannel(j, joints[j.id] ?? j.home);
    ch.tool = tool;
    ch.toolSpin = tool * Math.PI * 4;
    if (model.extraChannels) Object.assign(ch, model.extraChannels(ch, cfg));
    return ch;
}

/* ---------------- Shared parts ---------------- */

export interface PartUsage {
    model: RobotModelDef;
    component: ComponentDef;
}

/** Every robot component that uses a Parts Explorer part (default configurations, plus optional parts). */
export function robotsUsingPart(partRef: string): PartUsage[] {
    const out: PartUsage[] = [];
    for (const model of ROBOT_MODELS) {
        const comps = model.componentsFor ? model.componentsFor(model.defaultConfig) : model.components;
        const seen = new Set<string>();
        for (const c of [...comps, ...model.components]) {
            if (c.partRef !== partRef || seen.has(c.id)) continue;
            seen.add(c.id);
            out.push({ model, component: c });
        }
    }
    return out;
}

/** Robot models that use a part (one entry per model). */
export function modelsUsingPart(partRef: string): RobotModelDef[] {
    const ids = new Set(robotsUsingPart(partRef).map((u) => u.model.id));
    return ROBOT_MODELS.filter((m) => ids.has(m.id));
}

/** Every Parts Explorer id the library refers to. */
export function allPartRefs(): string[] {
    const s = new Set<string>();
    for (const m of ROBOT_MODELS) for (const c of [...m.components, ...(m.componentsFor ? m.componentsFor(m.defaultConfig) : [])]) if (c.partRef) s.add(c.partRef);
    return [...s].sort();
}
