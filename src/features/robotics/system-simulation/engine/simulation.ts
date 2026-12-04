/**
 * Task 9 System Simulation Lab: simulation state. A pure reducer; time enters only through
 * the `tick` action, so motion is deterministic and testable.
 *
 * Motion is joint-space: every joint moves toward its target at no more than the model's
 * nominal joint speed times the speed factor, and never outside its limits.
 */

import { checkReachability, clampToLimits, type InverseKinematicsResult } from './kinematics';
import { clamp, type Vec3 } from './math';
import { GENERIC_SIX_AXIS, POSE_PRESETS, getRobotModel, type RobotModel } from './robot';

export type SimulationStatus = 'idle' | 'playing' | 'paused' | 'completed';

export interface SimulationState {
    modelId: string;
    joints: number[];
    /** Joint values the arm is moving toward, or null when no motion is pending. */
    motionTarget: number[] | null;
    status: SimulationStatus;
    /** Speed factor applied to the nominal joint speed. */
    speed: number;
    /** Target tool position entered by the learner (metres). */
    target: Vec3 | null;
    /** Result of the last reachability check for `target`. */
    reach: InverseKinematicsResult | null;
    presetId: string | null;
}

export const SPEED_MIN = 0.25;
export const SPEED_MAX = 2;
/** A frame longer than this is treated as this long, so a stalled tab cannot cause a jump. */
const MAX_TICK_SECONDS = 0.1;
const ARRIVED = 1e-6;

export type SimulationAction =
    | { type: 'set-joint'; index: number; value: number }
    | { type: 'reset-joint'; index: number }
    | { type: 'go-to-preset'; presetId: string }
    /** Sets every joint at once (clamped to the limits). Cancels any motion. Used by the Machine Operation Lab for jogging. */
    | { type: 'set-joints'; joints: number[] }
    /** Starts a joint-space move to the given configuration. Used by the Machine Operation Lab for program steps. */
    | { type: 'move-to-joints'; joints: number[] }
    | { type: 'set-target'; target: Vec3 | null }
    | { type: 'check-target' }
    | { type: 'move-to-target' }
    | { type: 'play' }
    | { type: 'pause' }
    | { type: 'reset' }
    | { type: 'set-speed'; speed: number }
    | { type: 'tick'; seconds: number };

export function createSimulation(model: RobotModel = GENERIC_SIX_AXIS): SimulationState {
    return { modelId: model.id, joints: [...model.home], motionTarget: null, status: 'idle', speed: 1, target: null, reach: null, presetId: 'home' };
}

const sameJoints = (a: number[], b: number[]): boolean => a.every((v, i) => Math.abs(v - b[i]) <= ARRIVED);

export function simulationReducer(state: SimulationState, action: SimulationAction): SimulationState {
    const model = getRobotModel(state.modelId);
    if (!model) return state;
    switch (action.type) {
        case 'set-joint': {
            const joint = model.joints[action.index];
            if (!joint || !Number.isFinite(action.value)) return state;
            const joints = [...state.joints];
            joints[action.index] = clamp(action.value, joint.min, joint.max);
            // Moving a joint by hand cancels any motion in progress.
            return { ...state, joints, motionTarget: null, status: 'idle', presetId: null };
        }
        case 'reset-joint': {
            if (!model.joints[action.index]) return state;
            const joints = [...state.joints];
            joints[action.index] = model.home[action.index];
            return { ...state, joints, motionTarget: null, status: 'idle', presetId: null };
        }
        case 'set-joints':
            if (action.joints.length !== model.joints.length || !action.joints.every(Number.isFinite)) return state;
            return { ...state, joints: clampToLimits(model, action.joints), motionTarget: null, status: 'idle', presetId: null };
        case 'move-to-joints': {
            if (action.joints.length !== model.joints.length || !action.joints.every(Number.isFinite)) return state;
            const motionTarget = clampToLimits(model, action.joints);
            return sameJoints(state.joints, motionTarget) ? { ...state, motionTarget: null, status: 'completed', presetId: null } : { ...state, motionTarget, status: 'playing', presetId: null };
        }
        case 'go-to-preset': {
            const preset = POSE_PRESETS.find((p) => p.id === action.presetId);
            if (!preset) return state;
            const motionTarget = clampToLimits(model, preset.joints);
            return sameJoints(state.joints, motionTarget) ? { ...state, presetId: preset.id, motionTarget: null, status: 'completed' } : { ...state, presetId: preset.id, motionTarget, status: 'playing' };
        }
        case 'set-target':
            return { ...state, target: action.target, reach: null };
        case 'check-target':
            return state.target ? { ...state, reach: checkReachability(model, state.target, state.joints) } : state;
        case 'move-to-target': {
            if (!state.target) return state;
            const reach = checkReachability(model, state.target, state.joints);
            // An unreachable target never moves the arm.
            if (!reach.reachable) return { ...state, reach, motionTarget: null, status: state.status === 'playing' ? 'idle' : state.status };
            return sameJoints(state.joints, reach.joints) ? { ...state, reach, motionTarget: null, status: 'completed', presetId: null } : { ...state, reach, motionTarget: reach.joints, status: 'playing', presetId: null };
        }
        case 'play':
            return state.motionTarget && state.status !== 'playing' ? { ...state, status: 'playing' } : state;
        case 'pause':
            return state.status === 'playing' ? { ...state, status: 'paused' } : state;
        case 'reset':
            return { ...createSimulation(model), speed: state.speed };
        case 'set-speed':
            return Number.isFinite(action.speed) ? { ...state, speed: clamp(action.speed, SPEED_MIN, SPEED_MAX) } : state;
        case 'tick': {
            if (state.status !== 'playing' || !state.motionTarget || !(action.seconds > 0)) return state;
            const step = model.nominalJointSpeed * state.speed * Math.min(action.seconds, MAX_TICK_SECONDS);
            const joints = clampToLimits(
                model,
                state.joints.map((q, i) => {
                    const delta = state.motionTarget![i] - q;
                    return Math.abs(delta) <= step ? state.motionTarget![i] : q + Math.sign(delta) * step;
                })
            );
            return sameJoints(joints, state.motionTarget) ? { ...state, joints, motionTarget: null, status: 'completed' } : { ...state, joints };
        }
    }
}

export const STATUS_LABEL: Record<SimulationStatus, string> = {
    idle: 'Idle',
    playing: 'Moving',
    paused: 'Paused',
    completed: 'Motion complete',
};
