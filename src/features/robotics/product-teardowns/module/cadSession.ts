/**
 * Teardown module: the CAD workspace session, as one plain object.
 *
 * The workspace reports what the learner is doing (product, selection, tool, camera, simulation
 * state, recent actions) and accepts a small set of commands. A later guide or virtual instructor
 * can read the snapshot and send commands through these two types without knowing the
 * workspace's internals. Nothing here runs an instructor.
 */

export type CadTool = 'select' | 'inspect' | 'section' | 'explode' | 'measure';
export type CadWorkspaceView = 'workspace' | 'environment';

export interface CadSnapshot {
    productId: string;
    productName: string;
    mode: 'explore' | 'operate';
    view: CadWorkspaceView;
    tool: CadTool;
    selectedPartId: string | null;
    selectedPartLabel: string | null;
    hiddenPartIds: string[];
    explodeFactor: number;
    section: { axis: 'x' | 'y' | 'z'; position: number; flip: boolean } | null;
    camera: { azimuthDeg: number; elevationDeg: number; distance: number };
    /** The simulation's readouts as label and value pairs. */
    readouts: { label: string; value: string }[];
    /** The latest learner actions, newest last. */
    actions: { t: number; text: string }[];
}

export type CadCommand =
    | { type: 'select-part'; partId: string }
    | { type: 'highlight-parts'; partIds: string[] }
    | { type: 'set-tool'; tool: CadTool }
    | { type: 'set-view'; view: CadWorkspaceView }
    | { type: 'camera-preset'; preset: string }
    | { type: 'isolate'; partIds: string[] }
    | { type: 'show-all' };

/** Adds a learner action to the log, keeping the latest 30. */
export function logAction(actions: CadSnapshot['actions'], text: string, t: number): CadSnapshot['actions'] {
    return [...actions, { t, text }].slice(-30);
}
