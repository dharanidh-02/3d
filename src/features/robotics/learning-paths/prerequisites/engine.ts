import type {
    LearningModuleRecord,
    LearnerProgressRecord,
    PrerequisiteCheckResult,
    LearningSequenceStep,
} from '../schemas/types';

/**
 * Checks whether mandatory, optional, and alternative prerequisites for a module
 * are satisfied by a learner's progress record.
 */
export function checkModulePrerequisites(
    module: LearningModuleRecord,
    progress?: Pick<LearnerProgressRecord, 'completedModuleIds'>
): PrerequisiteCheckResult {
    const completed = new Set(progress?.completedModuleIds ?? []);

    const missingModuleIds = module.prerequisiteModuleIds.filter((id) => !completed.has(id));

    const missingAlternativeGroups: string[][] = [];
    for (const group of module.alternativePrerequisiteGroups ?? []) {
        if (group.length > 0 && !group.some((id) => completed.has(id))) {
            missingAlternativeGroups.push(group);
        }
    }

    const satisfiedOptionalModuleIds = (module.optionalPrerequisiteModuleIds ?? []).filter((id) =>
        completed.has(id)
    );

    const satisfied = missingModuleIds.length === 0 && missingAlternativeGroups.length === 0;
    const reason = satisfied
        ? 'All mandatory and alternative prerequisites are satisfied.'
        : `Missing mandatory prerequisites: ${missingModuleIds.join(', ') || 'none'}${
              missingAlternativeGroups.length > 0
                  ? `; missing alternative group(s): ${missingAlternativeGroups.map((g) => g.join(' OR ')).join('; ')}`
                  : ''
          }.`;

    return {
        satisfied,
        missingModuleIds,
        missingAlternativeGroups,
        satisfiedOptionalModuleIds,
        reason,
    };
}

/**
 * Detects circular dependencies across module prerequisite graphs using DFS.
 */
export function detectCircularDependencies(modules: LearningModuleRecord[]): string[][] {
    const modMap = new Map(modules.map((m) => [m.id, m]));
    const state = new Map<string, 'visiting' | 'visited'>();
    const cycles: string[][] = [];

    const dfs = (id: string, stack: string[]) => {
        const currState = state.get(id);
        if (currState === 'visited') return;
        if (currState === 'visiting') {
            const idx = stack.indexOf(id);
            cycles.push(stack.slice(idx).concat(id));
            return;
        }

        state.set(id, 'visiting');
        const mod = modMap.get(id);
        if (mod) {
            for (const prereqId of mod.prerequisiteModuleIds) {
                if (modMap.has(prereqId)) {
                    dfs(prereqId, [...stack, id]);
                }
            }
        }
        state.set(id, 'visited');
    };

    for (const m of modules) {
        if (!state.has(m.id)) {
            dfs(m.id, []);
        }
    }

    return cycles;
}

/**
 * Generates an ordered learning sequence for a Learning Path using Kahn's topological sort,
 * respecting intra-path module prerequisites and learner completion state.
 */
export function generateLearningSequence(
    pathId: string,
    allModules: LearningModuleRecord[],
    progress?: Pick<LearnerProgressRecord, 'completedModuleIds'>
): LearningSequenceStep[] {
    const pathModules = allModules.filter((m) => m.pathId === pathId);
    if (pathModules.length === 0) return [];

    const cycles = detectCircularDependencies(pathModules);
    if (cycles.length > 0) {
        throw new Error(`Cannot generate learning sequence: circular dependency detected (${cycles[0].join(' -> ')})`);
    }

    const pathModIds = new Set(pathModules.map((m) => m.id));
    const inDegree = new Map<string, number>();
    const dependents = new Map<string, string[]>();

    for (const m of pathModules) {
        const intraPrereqs = m.prerequisiteModuleIds.filter((p) => pathModIds.has(p));
        inDegree.set(m.id, intraPrereqs.length);
        for (const p of intraPrereqs) {
            const list = dependents.get(p) ?? [];
            list.push(m.id);
            dependents.set(p, list);
        }
    }

    const modMap = new Map(pathModules.map((m) => [m.id, m]));
    const queue: LearningModuleRecord[] = pathModules.filter((m) => (inDegree.get(m.id) ?? 0) === 0);
    const ordered: LearningModuleRecord[] = [];

    while (queue.length > 0) {
        const current = queue.shift()!;
        ordered.push(current);
        for (const depId of dependents.get(current.id) ?? []) {
            const nextDeg = (inDegree.get(depId) ?? 1) - 1;
            inDegree.set(depId, nextDeg);
            if (nextDeg === 0) {
                const depMod = modMap.get(depId);
                if (depMod) queue.push(depMod);
            }
        }
    }

    const completedSet = new Set(progress?.completedModuleIds ?? []);

    return ordered.map((module, index) => {
        if (completedSet.has(module.id)) {
            return {
                order: index + 1,
                module,
                status: 'completed',
                reason: 'Module already completed by learner.',
            };
        }
        const check = checkModulePrerequisites(module, progress);
        return {
            order: index + 1,
            module,
            status: check.satisfied ? 'available' : 'locked',
            reason: check.satisfied
                ? module.prerequisiteModuleIds.length === 0
                    ? 'Entry module with no unmet prerequisites.'
                    : 'All prerequisites satisfied; ready to start.'
                : check.reason,
        };
    });
}
