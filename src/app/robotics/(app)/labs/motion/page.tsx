import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { TestMeasurementLab } from '@/features/robotics/test-measurement/ui/TestMeasurementLab';

export default function Page() {
    return (
        <ModuleShell moduleId="test-measurement-lab">
            <TestMeasurementLab />
        </ModuleShell>
    );
}
