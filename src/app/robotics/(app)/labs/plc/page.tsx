import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { ControlLogicLab } from '@/features/robotics/control-logic/ui/ControlLogicLab';

export default function Page() {
    return (
        <ModuleShell moduleId="control-logic-lab">
            <ControlLogicLab />
        </ModuleShell>
    );
}
