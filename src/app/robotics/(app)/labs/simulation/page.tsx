import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { SystemSimulationLab } from '@/features/robotics/system-simulation/ui/SystemSimulationLab';

export default function Page() {
    return (
        <ModuleShell moduleId="system-simulation-lab">
            <SystemSimulationLab />
        </ModuleShell>
    );
}
