/**
 * Task 6 Learning Paths: read-only catalogue queries.
 */

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import type { DashboardModuleDefinition } from '../../dashboard/types';
import { DEFAULT_LEARNING_TRACKS_DATASET } from './data/tracks';
import type { LearningTrackRecord, LearningTracksDataset, LearningUnitRecord, TrackCategory, UnitActivityRecord, UnitAssessmentRecord, UnitTopicRecord } from './types';

const DS = DEFAULT_LEARNING_TRACKS_DATASET;

export function getAllLearningPaths(ds: LearningTracksDataset = DS): LearningTrackRecord[] {
    return ds.tracks;
}

export function getLearningPathById(pathId: string, ds: LearningTracksDataset = DS): LearningTrackRecord | undefined {
    return ds.tracks.find((p) => p.id === pathId);
}

export function getLearningPathsByCategory(category: TrackCategory, ds: LearningTracksDataset = DS): LearningTrackRecord[] {
    return ds.tracks.filter((p) => p.trackCategory === category);
}

export function getLearningPathsByRole(roleId: string, ds: LearningTracksDataset = DS): LearningTrackRecord[] {
    return ds.tracks.filter((p) => p.roleIds.includes(roleId));
}

export function getLearningPathsByIndustry(industryId: string, ds: LearningTracksDataset = DS): LearningTrackRecord[] {
    return ds.tracks.filter((p) => p.industryIds.includes(industryId));
}

export function getLearningPathsByDomain(domainId: string, ds: LearningTracksDataset = DS): LearningTrackRecord[] {
    return ds.tracks.filter((p) => p.domainIds.includes(domainId));
}

/** Units of a path in their sequence order. */
export function getLearningUnits(pathId: string, ds: LearningTracksDataset = DS): LearningUnitRecord[] {
    return ds.units.filter((u) => u.pathId === pathId).sort((a, b) => a.sequence - b.sequence);
}

export function getLearningUnitById(unitId: string, ds: LearningTracksDataset = DS): LearningUnitRecord | undefined {
    return ds.units.find((u) => u.id === unitId);
}

export function getTopicsByUnit(unitId: string, ds: LearningTracksDataset = DS): UnitTopicRecord[] {
    return ds.topics.filter((t) => t.unitId === unitId);
}

export function getLearningActivities(unitId: string, ds: LearningTracksDataset = DS): UnitActivityRecord[] {
    return ds.activities.filter((a) => a.unitId === unitId);
}

export function getLearningAssessments(unitId: string, ds: LearningTracksDataset = DS): UnitAssessmentRecord[] {
    return ds.assessments.filter((a) => a.unitId === unitId);
}

/** Paths that must be complete before a path may be started (none are required today). */
export function getLearningPathPrerequisites(pathId: string, ds: LearningTracksDataset = DS): LearningTrackRecord[] {
    const path = getLearningPathById(pathId, ds);
    return path ? ds.tracks.filter((p) => path.prerequisitePathIds.includes(p.id)) : [];
}

export function getUnitsByComponent(componentId: string, ds: LearningTracksDataset = DS): LearningUnitRecord[] {
    return ds.units.filter((u) => u.relatedComponentIds.includes(componentId));
}

export function getUnitsByMachine(machineId: string, ds: LearningTracksDataset = DS): LearningUnitRecord[] {
    return ds.units.filter((u) => u.relatedMachineIds.some((m) => m === machineId));
}

export function getUnitsByExperiment(experimentId: string, ds: LearningTracksDataset = DS): LearningUnitRecord[] {
    const unitIds = new Set(ds.activities.filter((a) => a.experimentId === experimentId).map((a) => a.unitId));
    return ds.units.filter((u) => unitIds.has(u.id));
}

export interface RelatedPlatformModule {
    module: DashboardModuleDefinition;
    /** True when the module's page is built; only then is it linked. */
    built: boolean;
    href: string | null;
}

/** Platform modules a unit links to, with their real build state from the Dashboard registry. */
export function getRelatedPlatformModules(unitId: string, ds: LearningTracksDataset = DS, registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): RelatedPlatformModule[] {
    const unit = getLearningUnitById(unitId, ds);
    if (!unit) return [];
    return unit.relatedPlatformModuleIds
        .map((id) => registry.find((m) => m.id === id))
        .filter((m): m is DashboardModuleDefinition => !!m)
        .map((module) => ({ module, built: module.implementation === 'built', href: module.implementation === 'built' ? module.href : null }));
}

export function getCatalogueTotals(ds: LearningTracksDataset = DS) {
    return {
        paths: ds.tracks.length,
        units: ds.units.length,
        topics: ds.topics.length,
        activities: ds.activities.length,
        questions: ds.assessments.reduce((s, a) => s + a.questions.length, 0),
        estimatedHours: Math.round(ds.tracks.reduce((s, p) => s + p.estimatedDurationHours, 0) * 10) / 10,
        proposedUnits: ds.units.filter((u) => u.origin === 'proposed').length,
    };
}
