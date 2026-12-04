import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { ReferenceLibraryExplorer } from '@/features/robotics/reference-library/ui/ReferenceLibraryExplorer';

export default function ReferencesPage() {
    return (
        <ModuleShell moduleId="reference-library">
            <ReferenceLibraryExplorer />
        </ModuleShell>
    );
}
