import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { RobotLibrary } from '@/features/robotics/robot-library/ui/RobotLibrary';

export default function Page() {
    return (
        <ModuleShell moduleId="product-teardowns" modeBar={false} related={false}>
            <RobotLibrary />
        </ModuleShell>
    );
}
