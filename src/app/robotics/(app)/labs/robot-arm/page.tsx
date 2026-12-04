import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { MachineOperationLab } from '@/features/robotics/machine-operation/ui/MachineOperationLab';

export default function Page() {
    return (
        <ModuleShell moduleId="machine-operation-lab">
            <MachineOperationLab />
        </ModuleShell>
    );
}
