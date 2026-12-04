import type { Component3DReadinessMetadata, ThreeDAssetAvailability } from '../schemas/types';
import { EXPLORER_COMPONENTS } from './components';
import { INTERNAL_PARTS } from './internalParts';

/**
 * High-priority 3D assets identified in research §3.5 / robotics-brief.md §3:
 * arms, AMR, reducers, motors, encoders, grippers, scanners, controller cabinet, PLC rack.
 */
const HIGH_PRIORITY_3D_IDS = new Set([
    'servo-motor',
    'frameless-torque-motor',
    'gearbox',
    'harmonic-drive',
    'cycloidal-rv-reducer',
    'absolute-encoder',
    'holding-brake',
    'servo-drive-amplifier',
    'robot-controller',
    'teach-pendant',
    'plc',
    'hmi-panel',
    '2d-camera',
    '3d-camera',
    'lidar',
    'safety-laser-scanner',
    'light-curtain',
    'vacuum-gripper',
    'parallel-gripper',
    'force-torque-sensor',
]);

export const THREE_D_READINESS_METADATA: Component3DReadinessMetadata[] = EXPLORER_COMPONENTS.map(
    (comp) => {
        const parts = INTERNAL_PARTS.filter((p) => p.componentId === comp.id);
        const isHighPriority = HIGH_PRIORITY_3D_IDS.has(comp.id);
        const availability: ThreeDAssetAvailability =
            parts.length > 0 ? 'Required' : isHighPriority ? 'Under Research' : 'Not Available';

        return {
            modelId: `model-${comp.id}`,
            componentId: comp.id,
            availability,
            assetSource: 'Generic unbranded CAD / procedural R3F / glTF asset (pending 3D asset pipeline)',
            supportedFormats: ['glTF', 'URDF'],
            internalPartIds: parts.map((p) => p.id),
            explodedViewAvailable: parts.length > 0,
            partLabels: parts.length > 0 ? parts.map((p) => p.name) : [comp.name],
            modelHierarchy:
                parts.length > 0
                    ? [comp.id, ...parts.map((p) => `${comp.id}/${p.id}`)]
                    : [comp.id],
            visualisationNotes:
                parts.length > 0
                    ? `Supports exploded cutaway of ${parts.length} internal parts for learning and fault inspection.`
                    : 'Modular functional-fidelity representation planned; no 3D mesh asset bundled yet.',
        };
    }
);
