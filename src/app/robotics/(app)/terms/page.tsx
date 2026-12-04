import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { Glossary } from '@/features/robotics/glossary/ui/Glossary';

export default function Page() {
    return (
        <ModuleShell moduleId="glossary">
            <Glossary />
        </ModuleShell>
    );
}
