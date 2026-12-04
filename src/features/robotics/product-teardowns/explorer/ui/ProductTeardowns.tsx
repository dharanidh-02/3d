'use client';

import dynamic from 'next/dynamic';
import { Component, type ReactNode } from 'react';
import { useModuleShell } from '../../../ui/ModuleShell';
import { useQueryParam } from '../../../ui/deepLink';
import { TeardownScreen } from '../../module/TeardownScreen';
import { ROBOTICS_TEARDOWNS } from '../../sector/teardownConfig';
import { getProductAsset } from '../assets';

const ModelViewer = dynamic(() => import('./ModelViewer'), { ssr: false, loading: () => <div className="card p-5 text-muted text-[14px]">Loading 3D model</div> });

/** If a registered model fails to load, say so instead of leaving a blank panel. */
class ModelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    render() {
        if (this.state.failed)
            return (
                <div className="card bg-warn-soft p-4 text-[14px]" role="alert">
                    The 3D model could not be loaded. The hierarchy, information cards and tour still work. Check the asset file and its licence record.
                </div>
            );
        return this.props.children;
    }
}

/**
 * Robotics Product Teardowns: the sector-neutral teardown screen with the robotics configuration.
 * Links such as /products?product=product-amr&node=… open a product and part.
 */
export function ProductTeardowns() {
    const { mode, setTopic, selectMode } = useModuleShell();
    const linkedProduct = useQueryParam('product');
    const linkedNode = useQueryParam('node');
    return (
        <TeardownScreen
            config={ROBOTICS_TEARDOWNS}
            mode={mode}
            onModeChange={selectMode}
            linkedProductId={linkedProduct}
            linkedNodeId={linkedNode}
            onTopic={setTopic}
            renderModel={({ productId, state, onSelect }) => {
                const asset = getProductAsset(productId);
                return asset ? (
                    <ModelBoundary key={productId}>
                        <ModelViewer asset={asset} state={state} onSelect={onSelect} />
                    </ModelBoundary>
                ) : null;
            }}
        />
    );
}
