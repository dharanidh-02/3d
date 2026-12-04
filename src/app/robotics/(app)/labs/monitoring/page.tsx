import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { MonitoringDataLab } from '@/features/robotics/monitoring-data/ui/MonitoringDataLab';

export default function Page() {
    return (
        <ModuleShell moduleId="monitoring-data-lab">
            <MonitoringDataLab />
        </ModuleShell>
    );
}
