'use client';

import { useEffect, useMemo } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { mapMeshesToNodes } from '../assets';
import { cameraPosition } from '../engine';
import type { CameraState, ProductAssetRecord, ViewerState } from '../types';

/**
 * 3D viewer for a REGISTERED asset (GLB/glTF). It is mounted only when a product has an
 * available asset; no product has one yet, so this component is not rendered today.
 *
 * - Parts are found by the asset's componentMapping (mesh name → entity ID).
 * - Explode directions come from the model's own geometry: each part moves away from the
 *   model centre along the line through its own centre. No coordinates are authored.
 * - Rotate, zoom and pan use OrbitControls (mouse and touch). The engine camera state drives
 *   the button controls and "reset camera".
 */

interface PartBinding {
    object: THREE.Object3D;
    nodeId: string;
    home: THREE.Vector3;
    direction: THREE.Vector3;
    materials: THREE.MeshStandardMaterial[];
}

/**
 * three.js scene objects are mutable by design. These two functions are the only place the
 * viewer writes to them: visibility, exploded position and highlight per part, and the camera.
 */
function applyPartState(parts: PartBinding[], size: number, hiddenNodeIds: string[], explodeFactor: number, highlightedNodeIds: string[], highlightColour: string): void {
    for (const p of parts) {
        p.object.visible = !hiddenNodeIds.includes(p.nodeId);
        p.object.position.copy(p.home).addScaledVector(p.direction, explodeFactor * size * 0.6);
        const on = highlightedNodeIds.includes(p.nodeId);
        for (const m of p.materials) {
            m.emissive.set(on ? highlightColour : '#000000');
            m.emissiveIntensity = on ? 0.6 : 0;
        }
    }
}

function applyCamera(camera: THREE.Camera, controls: unknown, cameraState: CameraState, size: number): void {
    const [x, y, z] = cameraPosition({ ...cameraState, distance: cameraState.distance * size * 0.5 });
    camera.position.set(x, y, z);
    const target = new THREE.Vector3(...cameraState.target);
    const orbit = controls as { target: THREE.Vector3; update: () => void } | null;
    if (orbit) {
        orbit.target.copy(target);
        orbit.update();
    } else camera.lookAt(target);
}

function Model({ asset, state, onSelect }: { asset: ProductAssetRecord; state: ViewerState; onSelect: (nodeId: string) => void }) {
    const gltf = useGLTF(asset.location as string);
    const { camera, controls, gl } = useThree();
    // Highlight uses the theme accent colour (light or dark), read from the page styles.
    const highlightColour = useMemo(() => getComputedStyle(gl.domElement).getPropertyValue('--accent').trim() || '#2563eb', [gl]);

    const { scene, parts, size } = useMemo(() => {
        const root = gltf.scene.clone(true);
        const box = new THREE.Box3().setFromObject(root);
        const centre = box.getCenter(new THREE.Vector3());
        const extent = box.getSize(new THREE.Vector3()).length() || 1;
        const named: THREE.Object3D[] = [];
        root.traverse((o) => {
            if (o.name && asset.componentMapping && o.name in asset.componentMapping) named.push(o);
        });
        const { byMesh } = mapMeshesToNodes(asset.productId, named.map((o) => o.name), asset.componentMapping ?? {});
        const bindings: PartBinding[] = named
            .filter((o) => byMesh[o.name])
            .map((o) => {
                const partCentre = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
                const direction = partCentre.clone().sub(centre);
                if (direction.lengthSq() < 1e-10) direction.set(0, 0, 0);
                else direction.normalize();
                const materials: THREE.MeshStandardMaterial[] = [];
                o.traverse((child) => {
                    const mesh = child as THREE.Mesh;
                    if (!mesh.isMesh) return;
                    // Clone materials so highlighting one part never tints another.
                    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                    const cloned = list.map((m) => m.clone());
                    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
                    for (const m of cloned) if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) materials.push(m as THREE.MeshStandardMaterial);
                });
                return { object: o, nodeId: byMesh[o.name], home: o.position.clone(), direction, materials };
            });
        return { scene: root, parts: bindings, size: extent };
    }, [gltf, asset]);

    useEffect(() => {
        applyPartState(parts, size, state.hiddenNodeIds, state.explodeFactor, state.highlightedNodeIds, highlightColour);
    }, [parts, size, state.hiddenNodeIds, state.explodeFactor, state.highlightedNodeIds, highlightColour]);

    useEffect(() => {
        applyCamera(camera, controls, state.camera, size);
    }, [camera, controls, size, state.camera, state.cameraResetCount]);

    const handleClick = (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        let cur: THREE.Object3D | null = e.object;
        while (cur) {
            const hit = parts.find((p) => p.object === cur);
            if (hit) {
                onSelect(hit.nodeId);
                return;
            }
            cur = cur.parent;
        }
    };

    return <primitive object={scene} onClick={handleClick} />;
}

export default function ModelViewer({ asset, state, onSelect }: { asset: ProductAssetRecord; state: ViewerState; onSelect: (nodeId: string) => void }) {
    if (asset.availability !== 'available' || !asset.location) return null;
    return (
        <div className="h-[420px] w-full rounded-sm overflow-hidden bg-sunk" style={{ touchAction: 'none' }}>
            <Canvas camera={{ fov: 45, near: 0.01, far: 1000 }} dpr={[1, 2]}>
                <ambientLight intensity={0.7} />
                <directionalLight position={[4, 6, 5]} intensity={1.1} />
                <Model asset={asset} state={state} onSelect={onSelect} />
                <OrbitControls makeDefault enablePan enableZoom enableRotate />
            </Canvas>
        </div>
    );
}
