/** What the workspace gives its mode panels: the robot, its present components, selection, motion and the view overlay. */

import type { Overlay, Vec3 } from '../../product-teardowns/module/scene';
import type { AssemblyRig, UnitPose, ViewFrame } from '../logic/assemblyRig';
import type { MotionSequence, RobotConfig, RobotFamily, RobotModelDef, ComponentDef, AssemblyStep, RepairScenario } from '../types';

export interface ViewOverlay {
    /** Components hidden by the mode (not installed yet, removed for repair). */
    hidden: string[];
    /** Components lit by the mode (the part being installed, the faulty part). */
    highlight: string[];
}

/** Assembly practice in the viewport: the robot drawn from unit poses, with parts the learner can drag. */
export interface AssemblyView {
    poses: Record<string, UnitPose>;
    /** Units the learner can drag now. */
    draggable: string[];
    /** Attachment-point markers and guide lines. */
    markers: Overlay[];
    onDrag: (unitId: string, phase: 'start' | 'move' | 'end', delta: Vec3, view: Vec3) => void;
    /** Hide component names (assembly tree, labels, status line) for identification and reconstruction. */
    conceal?: boolean;
    /** What the camera frames when it is not the robot alone (staged or tray parts beside it). */
    frame?: ViewFrame | null;
}

export interface WsApi {
    model: RobotModelDef;
    family: RobotFamily;
    cfg: RobotConfig;
    components: ComponentDef[];
    byId: Map<string, ComponentDef>;
    steps: AssemblyStep[];
    repairs: RepairScenario[];
    fixtures: string[];
    selectedComponentId: string | null;
    selectComponent: (id: string | null, focus?: boolean) => void;
    joints: Record<string, number>;
    tool: number;
    setJoint: (id: string, v: number) => void;
    setTool: (v: number) => void;
    goHome: () => void;
    play: (seq: MotionSequence, onDone?: () => void) => void;
    stop: () => void;
    playing: { id: string; label: string; progress: number } | null;
    setOverlay: (o: ViewOverlay | null) => void;
    /** Apply a configuration to the whole workspace (Customise). */
    applyConfig: (cfg: RobotConfig) => void;
    /** Show a configuration in the viewport without applying it (Customise preview). */
    previewConfig: (cfg: RobotConfig | null) => void;
    log: (text: string) => void;
    /** The assembly rig of the shown configuration (Operate & Assemble and Reverse Engineering only). */
    rig: AssemblyRig | null;
    setAssemblyView: (v: AssemblyView | null) => void;
}
