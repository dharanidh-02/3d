import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { AiVisionLab } from '@/features/robotics/ai-vision/ui/AiVisionLab';

/** The Physical AI Lab is the second half of the AI & Vision Lab: the same module, opened on its grasping section. */
export default function Page() {
    return (
        <ModuleShell moduleId="ai-vision-lab">
            <AiVisionLab initialTab="physical-ai" />
        </ModuleShell>
    );
}
