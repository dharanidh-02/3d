'use client';

/** Live 3D preview on a model card: the robot's own assembly, slowly turning, playing its first sequence. */

import { useEffect, useMemo, useState } from 'react';
import Model3D from '../../product-teardowns/module/Model3D';
import { releaseGeometry } from '../../product-teardowns/module/geometry';
import { channelsFor, sceneFor } from '../catalogue';
import { poseAt, sequenceDuration } from '../logic/motion';
import type { RobotModelDef } from '../types';

const NO_OVERLAYS: never[] = [];
const NO_NODES: string[] = [];
const NO_SET = new Set<string>();
const ignore = () => {};

export function ModelPreview({ model }: { model: RobotModelDef }) {
    const scene = useMemo(() => sceneFor(model, model.defaultConfig), [model]);
    const [t, setT] = useState(0);
    useEffect(() => {
        let raf = 0;
        let last = 0;
        const start = performance.now();
        const tick = (now: number) => {
            if (now - last > 40) {
                last = now;
                setT((now - start) / 1000);
            }
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, []);
    useEffect(() => () => void releaseGeometry(scene.parts.flatMap((p) => (p.shape ? [p.shape] : []))), [scene]);
    const seq = model.sequences[0];
    const total = seq ? sequenceDuration(model, seq) + 1 : 1;
    const pose = seq ? poseAt(model, seq, t % total) : { joints: {}, tool: 0 };
    const channels = channelsFor(model, model.defaultConfig, pose.joints, pose.tool);
    const camera = useMemo(() => ({ azimuthDeg: model.frontAzimuthDeg + Math.floor(t * 8) * 1, elevationDeg: 20, distance: 3, target: [0, 0, 0] as [number, number, number] }), [model.frontAzimuthDeg, t]);
    return (
        <Model3D
            model={scene}
            channels={channels}
            overlays={NO_OVERLAYS}
            explodeFactor={0}
            hiddenNodeIds={NO_NODES}
            highlightedNodeIds={NO_SET}
            selectedPartId={null}
            onSelectPart={ignore}
            showNames={false}
            camera={camera}
            cameraResetCount={0}
            focusCount={0}
            label={`3D preview of the ${model.name}`}
            heightClass="absolute inset-0 h-full"
            shadows={false}
            stage="room"
        />
    );
}
