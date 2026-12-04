import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { ExamPrep } from '@/features/robotics/exam-prep/ui/ExamPrep';

export default function Page() {
    return (
        <ModuleShell moduleId="exam-prep">
            <ExamPrep />
        </ModuleShell>
    );
}
