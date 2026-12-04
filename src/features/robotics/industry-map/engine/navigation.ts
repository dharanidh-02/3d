/**
 * Task 2 Industry Map: one navigation state for every section, so moving between sections keeps
 * what the learner had selected, and breadcrumbs can be built from it.
 */

export type MapSection = 'overview' | 'families' | 'factory' | 'scene-graph' | 'robot-lifecycle' | 'cell-lifecycle' | 'applications' | 'related';

export const MAP_SECTIONS: { id: MapSection; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'families', label: 'Robot families' },
    { id: 'factory', label: 'Digital factory' },
    { id: 'scene-graph', label: 'Scene graph' },
    { id: 'robot-lifecycle', label: 'Robot lifecycle' },
    { id: 'cell-lifecycle', label: 'Robot cell lifecycle' },
    { id: 'applications', label: 'Applications' },
    { id: 'related', label: 'Related learning' },
];

export interface MapNavState {
    section: MapSection;
    familyId: string | null;
    subtype: string | null;
    zoneId: string | null;
    objectId: string | null;
    /** Item selected in the 3D factory when it was opened from a link (scene graph, search, URL). */
    factoryNodeId: string | null;
    sceneNodeId: string;
    robotStageId: string;
    cellStageId: string;
    applicationId: string | null;
}

export type MapNavAction =
    | { type: 'section'; section: MapSection }
    | { type: 'family'; familyId: string | null }
    | { type: 'subtype'; familyId: string; subtype: string | null }
    | { type: 'zone'; zoneId: string | null }
    | { type: 'object'; zoneId: string; objectId: string | null }
    | { type: 'scene-node'; nodeId: string }
    | { type: 'factory-node'; nodeId: string; zoneId: string | null }
    | { type: 'stage'; stageId: string }
    | { type: 'application'; applicationId: string };

export interface MapNavDefaults {
    sceneRootId: string;
    firstRobotStageId: string;
    firstCellStageId: string;
}

export function createMapNav(defaults: MapNavDefaults): MapNavState {
    return { section: 'overview', familyId: null, subtype: null, zoneId: null, objectId: null, factoryNodeId: null, sceneNodeId: defaults.sceneRootId, robotStageId: defaults.firstRobotStageId, cellStageId: defaults.firstCellStageId, applicationId: null };
}

export function mapNavReducer(state: MapNavState, action: MapNavAction): MapNavState {
    switch (action.type) {
        case 'section':
            return { ...state, section: action.section };
        case 'family':
            return { ...state, section: 'families', familyId: action.familyId, subtype: null };
        case 'subtype':
            return { ...state, section: 'families', familyId: action.familyId, subtype: action.subtype };
        case 'zone':
            return { ...state, section: 'factory', zoneId: action.zoneId, objectId: null, factoryNodeId: null };
        case 'object':
            return { ...state, section: 'factory', zoneId: action.zoneId, objectId: action.objectId, factoryNodeId: null };
        case 'factory-node':
            return { ...state, section: 'factory', zoneId: action.zoneId, objectId: null, factoryNodeId: action.nodeId };
        case 'scene-node':
            return { ...state, section: 'scene-graph', sceneNodeId: action.nodeId };
        case 'stage':
            return action.stageId.startsWith('rl-') ? { ...state, section: 'robot-lifecycle', robotStageId: action.stageId } : { ...state, section: 'cell-lifecycle', cellStageId: action.stageId };
        case 'application':
            return { ...state, section: 'applications', applicationId: action.applicationId };
    }
}

export interface Crumb {
    label: string;
    /** Action that returns to this level. null for the current (last) crumb. */
    action: MapNavAction | null;
}

export interface CrumbNames {
    family: (id: string) => string;
    zone: (id: string) => string;
    object: (id: string) => string;
    scenePath: (id: string) => { id: string; name: string }[];
    stage: (id: string) => string;
    application: (id: string) => string;
}

/** Industry Map → section → selected item → sub-item. The last crumb is the current place. */
export function getBreadcrumbs(state: MapNavState, names: CrumbNames): Crumb[] {
    const crumbs: Crumb[] = [{ label: 'Industry Map', action: { type: 'section', section: 'overview' } }];
    const sectionLabel = MAP_SECTIONS.find((s) => s.id === state.section)!.label;
    switch (state.section) {
        case 'overview':
            break;
        case 'families':
            crumbs.push({ label: sectionLabel, action: { type: 'family', familyId: null } });
            if (state.familyId) {
                crumbs.push({ label: names.family(state.familyId), action: { type: 'family', familyId: state.familyId } });
                if (state.subtype) crumbs.push({ label: state.subtype, action: null });
            }
            break;
        case 'factory':
            crumbs.push({ label: sectionLabel, action: { type: 'zone', zoneId: null } });
            if (state.zoneId) {
                crumbs.push({ label: names.zone(state.zoneId), action: { type: 'zone', zoneId: state.zoneId } });
                if (state.objectId) crumbs.push({ label: names.object(state.objectId), action: null });
            }
            break;
        case 'scene-graph':
            crumbs.push({ label: sectionLabel, action: { type: 'section', section: 'scene-graph' } });
            for (const n of names.scenePath(state.sceneNodeId)) crumbs.push({ label: n.name, action: { type: 'scene-node', nodeId: n.id } });
            break;
        case 'robot-lifecycle':
            crumbs.push({ label: sectionLabel, action: { type: 'section', section: 'robot-lifecycle' } }, { label: names.stage(state.robotStageId), action: null });
            break;
        case 'cell-lifecycle':
            crumbs.push({ label: sectionLabel, action: { type: 'section', section: 'cell-lifecycle' } }, { label: names.stage(state.cellStageId), action: null });
            break;
        case 'applications':
            crumbs.push({ label: sectionLabel, action: { type: 'section', section: 'applications' } });
            if (state.applicationId) crumbs.push({ label: names.application(state.applicationId), action: null });
            break;
        case 'related':
            crumbs.push({ label: sectionLabel, action: null });
            break;
    }
    crumbs[crumbs.length - 1] = { ...crumbs[crumbs.length - 1], action: null };
    return crumbs;
}

/** The key under which the current selection is recorded as explored, or null. */
export function visitKey(state: MapNavState): string | null {
    switch (state.section) {
        case 'families':
            return state.familyId ? `family:${state.familyId}` : null;
        case 'factory':
            return state.zoneId ? `zone:${state.zoneId}` : null;
        case 'scene-graph':
            return `scene:${state.sceneNodeId}`;
        case 'robot-lifecycle':
            return `stage:${state.robotStageId}`;
        case 'cell-lifecycle':
            return `stage:${state.cellStageId}`;
        default:
            return null;
    }
}
