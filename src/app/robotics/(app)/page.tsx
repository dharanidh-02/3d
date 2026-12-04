import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { RoboticsDashboard } from '@/features/robotics/dashboard/RoboticsDashboard';

export default function DashboardPage() {
    return (
        <ModuleShell moduleId="dashboard">
            <RoboticsDashboard />
        </ModuleShell>
    );
}
