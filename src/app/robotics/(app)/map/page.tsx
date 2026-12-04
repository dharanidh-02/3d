import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { IndustryMapExplorer } from '@/features/robotics/industry-map/ui/IndustryMapExplorer';

export default function Page() {
    return (
        <ModuleShell moduleId="industry-map">
            <IndustryMapExplorer />
        </ModuleShell>
    );
}
