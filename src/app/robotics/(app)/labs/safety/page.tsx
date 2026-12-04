import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { SafetyProceduresLab } from '@/features/robotics/safety-procedures/ui/SafetyProceduresLab';

export default function Page() {
    return (
        <ModuleShell moduleId="safety-procedures-lab">
            <SafetyProceduresLab />
        </ModuleShell>
    );
}
