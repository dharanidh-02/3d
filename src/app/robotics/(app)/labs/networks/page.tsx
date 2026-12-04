import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { NetworksProtocolsLab } from '@/features/robotics/networks-protocols/ui/NetworksProtocolsLab';

export default function Page() {
    return (
        <ModuleShell moduleId="networks-protocols-lab">
            <NetworksProtocolsLab />
        </ModuleShell>
    );
}
