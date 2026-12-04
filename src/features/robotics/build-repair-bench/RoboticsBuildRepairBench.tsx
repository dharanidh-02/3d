'use client';

import { useEffect } from 'react';
import { DASHBOARD_MODULES } from '../dashboard/registry';
import { useModuleShell } from '../ui/ModuleShell';
import { BuildRepairBench, type BenchLink } from './module/BuildRepairBench';
import { ROBOTICS_BENCH } from './sector/benchConfig';

/**
 * The Robotics binding of the Build & Repair Bench: it hands the sector-neutral screen the
 * Robotics configuration, the links to this sector's other modules and the state of the
 * shared module template (mode and tutor topic). Nothing else is sector-specific.
 */

const LINKS: Record<string, string> = {
    'product-teardowns': 'How whole machines are put together',
    'parts-explorer': 'Details of the components used on this bench',
    'learning-paths': 'Units that this bench supports',
    'safety-procedures-lab': 'Safety devices and why procedures are reviewed',
    'my-progress': 'Will show the activities completed here',
};

const BENCH_LINKS: BenchLink[] = Object.entries(LINKS).flatMap(([id, detail]) => {
    const mod = DASHBOARD_MODULES.find((m) => m.id === id);
    return mod ? [{ label: mod.name, href: mod.implementation === 'built' && mod.href ? mod.href : null, detail }] : [];
});

export const BENCH_STORAGE_KEY = 'robotics.build-repair-bench.v1.progress';

export function RoboticsBuildRepairBench() {
    const { mode, setTopic } = useModuleShell();
    useEffect(() => {
        setTopic('End effector');
        return () => setTopic(null);
    }, [setTopic]);
    return <BuildRepairBench config={ROBOTICS_BENCH} storageKey={BENCH_STORAGE_KEY} openNotes={mode === 'learn'} links={BENCH_LINKS} />;
}
