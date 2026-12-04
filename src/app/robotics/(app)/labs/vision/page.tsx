import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { AiVisionLab } from '@/features/robotics/ai-vision/ui/AiVisionLab';

export default function Page() {
    return (
        <ModuleShell moduleId="ai-vision-lab">
            <AiVisionLab />
        </ModuleShell>
    );
}
