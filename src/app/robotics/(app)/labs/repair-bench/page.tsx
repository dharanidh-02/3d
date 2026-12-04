import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { RoboticsBuildRepairBench } from '@/features/robotics/build-repair-bench/RoboticsBuildRepairBench';

export default function Page() {
    return (
        <ModuleShell moduleId="build-repair-bench">
            <RoboticsBuildRepairBench />
        </ModuleShell>
    );
}
