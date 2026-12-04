import { ModuleShell } from '@/features/robotics/ui/ModuleShell';
import { ProductTeardowns } from '@/features/robotics/product-teardowns/explorer/ui/ProductTeardowns';

export default function Page() {
    return (
        <ModuleShell moduleId="product-teardowns">
            <ProductTeardowns />
        </ModuleShell>
    );
}
