import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { PartsExplorer } from '@/features/robotics/parts-explorer/catalogue/ui/PartsExplorer';

export default function Page() {
    return (
        <ModuleShell moduleId="parts-explorer">
            <PartsExplorer />
        </ModuleShell>
    );
}
