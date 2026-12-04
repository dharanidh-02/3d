import type { MapStage } from '@/features/modules/industry-map/types';

/** Industry Map content: robot families (hierarchy) and the robot-cell lifecycle (design -> program -> VC -> FAT -> SAT). */
export const MAP_STAGES: MapStage[] = [
    {
        id: 'cell-design',
        evidence: 'inferred',
        kind: 'lifecycle',
        title: 'Cell design',
        summary: 'Engineers choose the robot, gripper, conveyors and safety devices and lay out the cell to meet the cycle time.',
        productIds: ['servo-motor'],
    },
];
