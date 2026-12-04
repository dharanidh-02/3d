import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { LearningPaths } from '@/features/robotics/learning-paths/tracks/ui/LearningPaths';

export default function Page() {
    return (
        <ModuleShell moduleId="learning-paths">
            <LearningPaths />
        </ModuleShell>
    );
}
