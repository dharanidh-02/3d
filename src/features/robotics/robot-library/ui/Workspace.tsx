'use client';

/**
 * Product Teardowns: the engineering workspace of one robot model. A CAD-style frame around the 3D
 * viewport: title and mode bar, view tools, the assembly tree on the left, the mode panel on the
 * right and a status line. Learn, Explore, Operate and assemble, Repair and Customise all draw the
 * same assembly from the same records. On large screens the workspace fills the window height and
 * only its panels scroll.
 */

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { ModelBounds, ModelDrag, SectionPlane } from '../../product-teardowns/module/Model3D';
import type { CameraState } from '../../product-teardowns/module/types';
import { releaseGeometry } from '../../product-teardowns/module/geometry';
import { Thumbnailer as PartThumbnailer } from '../../parts-explorer/catalogue/ui/thumbnails';
import { activeComponents, activeRepairs, activeSteps, channelsFor, componentTree, configWithDefaults, fixtureIds, homeJoints, sceneFor, subtreeIds } from '../catalogue';
import { buildAssemblyRig, rigChannels } from '../logic/assemblyRig';
import { clampJoint, poseAt, sequenceDuration } from '../logic/motion';
import type { ComponentDef, MotionSequence, RobotConfig, RobotFamily, RobotModelDef } from '../types';
import type { AssemblyView, ViewOverlay, WsApi } from './api';
import { CAD_ACCENT, CAD_THEMES, Seg, ToolBtn, cadVars, lineBorder, muted, panelStyle, type CadTheme } from './cad';
import { LearnPanel } from './panels/LearnPanel';
import { Inspector } from './panels/Inspector';
import { AssemblePanel } from './panels/AssemblePanel';
import { RepairPanel } from './panels/RepairPanel';
import { CustomisePanel } from './panels/CustomisePanel';
import { ReversePanel } from './panels/ReversePanel';

const Model3D = dynamic(() => import('../../product-teardowns/module/Model3D'), {
    ssr: false,
    loading: () => (
        <div className="h-full w-full grid place-items-center text-[14px]" style={muted} role="status">
            Loading the 3D model
        </div>
    ),
});

export type WorkspaceMode = 'learn' | 'explore' | 'operate' | 'reverse' | 'repair' | 'customise';

export const WORKSPACE_MODES: { id: WorkspaceMode; label: string; title: string }[] = [
    { id: 'learn', label: 'Learn', title: 'What the robot is, how it works, its components and maintenance' },
    { id: 'explore', label: 'Explore', title: 'Assembly tree, inspection, section, exploded view and the parts library' },
    { id: 'operate', label: 'Operate & Assemble', title: 'Guided and independent assembly in 3D, and robot testing' },
    { id: 'reverse', label: 'Reverse Engineering', title: 'Disassemble the robot, identify unknown components and reconstruct it' },
    { id: 'repair', label: 'Repair', title: 'Diagnose a fault, replace the part and test the robot' },
    { id: 'customise', label: 'Customise', title: 'Choose bases, drives, sensors and tools; validate and save the design' },
];

const NO_OVERLAYS: never[] = [];

type ViewPreset = 'front' | 'rear' | 'left' | 'right' | 'top' | 'bottom' | 'iso';
/** Standard engineering views, relative to the robot's front. */
const VIEW_PRESETS: { id: ViewPreset; label: string; az: number; el: number }[] = [
    { id: 'front', label: 'Front', az: 0, el: 6 },
    { id: 'rear', label: 'Rear', az: 180, el: 6 },
    { id: 'left', label: 'Left', az: -90, el: 6 },
    { id: 'right', label: 'Right', az: 90, el: 6 },
    { id: 'top', label: 'Top', az: 0, el: 88 },
    { id: 'bottom', label: 'Bottom', az: 0, el: -88 },
    { id: 'iso', label: 'Isometric', az: 45, el: 30 },
];

/* ---------------- Theme persistence ---------------- */

const THEME_KEY = 'robotics.robot-library.cad-theme';
const themeListeners = new Set<() => void>();
function readTheme(): CadTheme {
    try {
        return window.localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
        return 'dark';
    }
}
function useCadTheme(): [CadTheme, (t: CadTheme) => void] {
    const theme = useSyncExternalStore(
        (fn) => {
            themeListeners.add(fn);
            return () => themeListeners.delete(fn);
        },
        readTheme,
        () => 'dark' as CadTheme,
    );
    const set = useCallback((t: CadTheme) => {
        try {
            window.localStorage.setItem(THEME_KEY, t);
        } catch {
            // Storage blocked: the choice lasts until reload.
        }
        themeListeners.forEach((l) => l());
    }, []);
    return [theme, set];
}

/* ---------------- Workspace ---------------- */

export function Workspace({
    model,
    family,
    mode,
    componentId,
    onMode,
    onComponent,
    onBack,
    industryName,
}: {
    model: RobotModelDef;
    family: RobotFamily;
    mode: WorkspaceMode;
    componentId: string | null;
    onMode: (m: WorkspaceMode) => void;
    onComponent: (id: string | null) => void;
    onBack: () => void;
    industryName: string | null;
}) {
    const [theme, setTheme] = useCadTheme();
    const T = CAD_THEMES[theme];
    const activeMode: WorkspaceMode = WORKSPACE_MODES.some((m) => m.id === mode) ? mode : 'explore';

    /* Configuration: applied (every mode) and a Customise preview. */
    const [cfg, setCfg] = useState<RobotConfig>(() => configWithDefaults(model, null));
    const [previewCfg, setPreviewCfg] = useState<RobotConfig | null>(null);
    const shownCfg = activeMode === 'customise' && previewCfg ? previewCfg : cfg;
    const scene = useMemo(() => sceneFor(model, shownCfg), [model, shownCfg]);
    const components = useMemo(() => activeComponents(model, shownCfg), [model, shownCfg]);
    const byId = useMemo(() => new Map(components.map((c) => [c.id, c])), [components]);
    const steps = useMemo(() => activeSteps(model, cfg), [model, cfg]);
    const repairs = useMemo(() => activeRepairs(model, cfg), [model, cfg]);
    const fixtures = useMemo(() => fixtureIds(model, cfg), [model, cfg]);
    const rigOn = activeMode === 'operate' || activeMode === 'reverse';
    const rig = useMemo(() => (rigOn ? buildAssemblyRig(scene, steps, channelsFor(model, shownCfg, homeJoints(model), 0)) : null), [rigOn, scene, steps, model, shownCfg]);
    const [assemblyView, setAssemblyView] = useState<AssemblyView | null>(null);
    const assembling = !!(assemblyView && rig);
    const viewScene = assembling ? rig!.scene : scene;

    // Free GPU buffers of an assembly the workspace no longer shows.
    const prevScene = useRef(scene);
    useEffect(() => {
        const old = prevScene.current;
        prevScene.current = scene;
        if (old !== scene) releaseGeometry(old.parts.flatMap((p) => (p.shape ? [p.shape] : [])));
    }, [scene]);
    useEffect(() => () => void releaseGeometry(prevScene.current.parts.flatMap((p) => (p.shape ? [p.shape] : []))), []);

    /* Selection. */
    const selectedComponentId = componentId && byId.has(componentId) ? componentId : null;
    const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
    const [focusCount, setFocusCount] = useState(0);
    const firstPartOf = useCallback(
        (id: string) => {
            const ids = new Set(subtreeIds(components, id));
            return scene.parts.find((p) => p.shape && p.nodeId && ids.has(p.nodeId))?.id ?? null;
        },
        [components, scene],
    );
    const selectComponent = useCallback(
        (id: string | null, focus = false) => {
            onComponent(id);
            setSelectedPartId(id ? firstPartOf(id) : null);
            if (focus && id) setFocusCount((n) => n + 1);
        },
        [onComponent, firstPartOf],
    );
    const onSelectPart = useCallback(
        (partId: string | null) => {
            setSelectedPartId(partId);
            const p = partId ? viewScene.parts.find((x) => x.id === partId) : null;
            onComponent(p?.nodeId ?? null);
        },
        [viewScene, onComponent],
    );
    const partForView = selectedPartId && scene.parts.some((p) => p.id === selectedPartId) ? selectedPartId : selectedComponentId ? firstPartOf(selectedComponentId) : null;

    /* View tools. */
    const [treeOpen, setTreeOpen] = useState(true);
    const [userHidden, setUserHidden] = useState<string[]>([]);
    const [explode, setExplode] = useState(0);
    const [section, setSection] = useState<SectionPlane | null>(null);
    const [labels, setLabels] = useState(false);
    const [bounds, setBounds] = useState<ModelBounds | null>(null);
    const [hovered, setHovered] = useState<string | null>(null);
    const [camera, setCamera] = useState<CameraState>({ azimuthDeg: model.frontAzimuthDeg, elevationDeg: 22, distance: 3, target: [0, 0, 0] });
    const [resetCount, setResetCount] = useState(0);
    const [overlay, setOverlay] = useState<ViewOverlay | null>(null);
    const [logLines, setLogLines] = useState<string[]>([]);
    const log = useCallback((text: string) => setLogLines((l) => [text, ...l].slice(0, 30)), []);

    /* Motion. */
    const [joints, setJoints] = useState<Record<string, number>>(() => homeJoints(model));
    const [tool, setTool] = useState(0);
    const [playing, setPlaying] = useState<{ seq: MotionSequence; start: number; onDone?: () => void; progress: number; label: string } | null>(null);
    const playRef = useRef(playing);
    useEffect(() => {
        playRef.current = playing;
    }, [playing]);
    useEffect(() => {
        if (!playing) return;
        let raf = 0;
        const tick = () => {
            const p = playRef.current;
            if (!p) return;
            const t = (performance.now() - p.start) / 1000;
            const r = poseAt(model, p.seq, t);
            setJoints(r.joints);
            setTool(r.tool);
            const total = Math.max(0.001, sequenceDuration(model, p.seq));
            if (r.done) {
                setPlaying(null);
                p.onDone?.();
                return;
            }
            setPlaying((cur) => (cur && cur.seq === p.seq ? { ...cur, progress: Math.min(1, t / total), label: r.label } : cur));
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
        // Restart the loop only when a new sequence starts.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playing?.seq, playing?.start, model]);

    const play = useCallback((seq: MotionSequence, onDone?: () => void) => setPlaying({ seq, start: performance.now(), onDone, progress: 0, label: seq.poses[0]?.label ?? '' }), []);
    const stop = useCallback(() => setPlaying(null), []);
    const setJoint = useCallback(
        (id: string, v: number) => {
            const j = model.joints.find((x) => x.id === id);
            if (!j) return;
            setPlaying(null);
            setJoints((cur) => ({ ...cur, [id]: clampJoint(j, v) }));
        },
        [model],
    );
    const goHome = useCallback(() => {
        setPlaying(null);
        setJoints(homeJoints(model));
        setTool(0);
    }, [model]);
    const jointChannels = useMemo(() => channelsFor(model, shownCfg, joints, tool), [model, shownCfg, joints, tool]);
    const assemblyPoses = assemblyView?.poses;
    const channels = useMemo(() => (assembling && assemblyPoses ? { ...jointChannels, ...rigChannels(rig!, assemblyPoses) } : jointChannels), [assembling, assemblyPoses, jointChannels, rig]);
    const dragUnits = assembling ? assemblyView!.draggable.join('|') : '';
    const dragRef = useRef(assemblyView);
    useEffect(() => {
        dragRef.current = assemblyView;
    }, [assemblyView]);
    const drag = useMemo<ModelDrag | null>(() => {
        if (!dragUnits || !rig) return null;
        const nodeIds = new Set(dragUnits.split('|').flatMap((u) => rig.units.get(u)?.nodeIds ?? []));
        return { nodeIds, onDrag: (nodeId, phase, d, view) => { const u = rig.nodeToUnit.get(nodeId); if (u) dragRef.current?.onDrag(u, phase, d, view); } };
    }, [dragUnits, rig]);
    const conceal = assembling && !!assemblyView!.conceal;
    const viewFrame = assembling ? (assemblyView!.frame ?? null) : null;

    /* Mode changes clear mode overlays and stop motion. */
    const switchMode = (m: WorkspaceMode) => {
        if (m === activeMode) return;
        setOverlay(null);
        setAssemblyView(null);
        setPreviewCfg(null);
        setPlaying(null);
        onMode(m);
    };

    const api: WsApi = {
        model,
        family,
        cfg,
        components,
        byId,
        steps,
        repairs,
        fixtures,
        selectedComponentId,
        selectComponent,
        joints,
        tool,
        setJoint,
        setTool,
        goHome,
        play,
        stop,
        playing: playing ? { id: playing.seq.id, label: playing.label, progress: playing.progress } : null,
        setOverlay,
        applyConfig: (c) => {
            setCfg(c);
            setPreviewCfg(null);
            setUserHidden([]);
            log('Applied the customised design to the workspace');
        },
        previewConfig: setPreviewCfg,
        log,
        rig,
        setAssemblyView,
    };

    /* What the viewport hides and highlights. */
    const hiddenNodeIds = useMemo(() => {
        const s = new Set(userHidden.filter((id) => byId.has(id)));
        for (const id of overlay?.hidden ?? []) s.add(id);
        return [...s].sort();
    }, [userHidden, overlay, byId]);
    const highlighted = useMemo(() => {
        if (overlay?.highlight.length) return new Set(overlay.highlight.flatMap((id) => subtreeIds(components, id)));
        return selectedComponentId ? new Set(subtreeIds(components, selectedComponentId)) : new Set<string>();
    }, [overlay, selectedComponentId, components]);

    const isolate = () => {
        if (!selectedComponentId) return;
        const keep = new Set(subtreeIds(components, selectedComponentId));
        setUserHidden(components.filter((c) => !keep.has(c.id) && c.category !== 'assembly').map((c) => c.id));
        setFocusCount((n) => n + 1);
        log(`Isolated ${byId.get(selectedComponentId)?.name}`);
    };
    const hideSelected = () => {
        if (!selectedComponentId) return;
        const ids = subtreeIds(components, selectedComponentId);
        setUserHidden((h) => [...new Set([...h, ...ids])]);
        log(`Hid ${byId.get(selectedComponentId)?.name}`);
    };
    const resetView = () => {
        setUserHidden([]);
        setExplode(0);
        setSection(null);
        setCamera({ azimuthDeg: model.frontAzimuthDeg, elevationDeg: 22, distance: 3, target: [0, 0, 0] });
        setResetCount((n) => n + 1);
        log('View reset');
    };
    const preset = (p: ViewPreset) => {
        const a = model.frontAzimuthDeg;
        const v = VIEW_PRESETS.find((x) => x.id === p)!;
        setCamera((c) => ({ ...c, azimuthDeg: a + v.az, elevationDeg: v.el, distance: 3 }));
        setResetCount((n) => n + 1);
        log(`${v.label} view`);
    };
    const axisRange = (axis: SectionPlane['axis']): [number, number] => {
        const i = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
        return bounds ? [bounds.min[i], bounds.max[i]] : [-2, 2];
    };
    const hoveredLabel = hovered && !conceal ? viewScene.parts.find((p) => p.id === hovered) : null;
    const selectedPart = partForView ? viewScene.parts.find((p) => p.id === partForView) : null;
    const selectedComponent = selectedComponentId ? byId.get(selectedComponentId) : undefined;

    return (
        <section aria-label={`Engineering workspace: ${model.name}`} className="rounded-sm overflow-hidden min-w-0 flex flex-col lg:h-[calc(100dvh-12.75rem)] lg:min-h-[560px]" style={{ ...cadVars(theme), background: 'var(--cad-bg)', color: 'var(--cad-fg)', ...lineBorder }}>
            <PartThumbnailer />
            {/* Title and mode bar */}
            <div className="flex flex-wrap items-center gap-2 px-2 py-1.5" style={{ background: 'var(--cad-bar)', borderBottom: '1px solid var(--cad-line)' }}>
                <button type="button" className="h-8 px-2.5 rounded-sm text-[12px] font-semibold shrink-0" style={lineBorder} onClick={onBack} title={`Back to the ${family.name} models`}>
                    {family.shortName} models
                </button>
                <div className="min-w-0 flex-1">
                    <div className="text-[11px] truncate" style={muted}>
                        Family {family.number}: {family.name}
                        {industryName ? ` · ${industryName}` : ''}
                    </div>
                    <h1 className="text-[15px] font-bold leading-tight truncate">{model.name}</h1>
                </div>
                <span className="text-[11px] font-semibold px-2 py-1 rounded-sm shrink-0" style={lineBorder} title={model.provenanceNote}>
                    {model.provenance}
                </span>
                <nav aria-label="Workspace modes" className="flex gap-1 overflow-x-auto max-w-full">
                    {WORKSPACE_MODES.map((m) => (
                        <ToolBtn key={m.id} label={m.label} title={m.title} active={activeMode === m.id} onClick={() => switchMode(m.id)} />
                    ))}
                </nav>
                <button type="button" className="h-8 px-2 rounded-sm text-[12px] font-semibold shrink-0" style={lineBorder} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={`Switch to the ${theme === 'dark' ? 'light' : 'dark'} workspace`}>
                    {theme === 'dark' ? 'Light' : 'Dark'}
                </button>
            </div>

            {/* View tools */}
            <div className="flex items-center gap-1 px-1.5 py-1 overflow-x-auto" role="toolbar" aria-label="View tools" style={{ background: 'var(--cad-bar)', borderBottom: '1px solid var(--cad-line)' }}>
                <ToolBtn label="Assembly tree" active={treeOpen} onClick={() => setTreeOpen(!treeOpen)} />
                <Divider />
                <ToolBtn label="Explode" active={explode > 0} onClick={() => setExplode(explode > 0 ? 0 : 0.6)} title="Separate the parts along their assembly directions" />
                {explode > 0 && <input aria-label="Explode distance" type="range" min={0.05} max={1.2} step={0.05} value={explode} onChange={(e) => setExplode(Number(e.target.value))} className="w-24 shrink-0" style={{ accentColor: CAD_ACCENT }} />}
                <ToolBtn label="Section" active={!!section} onClick={() => setSection(section ? null : { axis: 'z', position: bounds ? (bounds.min[2] + bounds.max[2]) / 2 : 0, flip: false })} title="Cut the model with a plane to see inside" />
                {section && (
                    <>
                        <Seg label="Section axis" value={section.axis} onChange={(axis) => { const [lo, hi] = axisRange(axis); setSection({ ...section, axis, position: (lo + hi) / 2 }); }} options={[{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }, { id: 'z', label: 'Z' }]} />
                        <input aria-label="Section position" type="range" min={axisRange(section.axis)[0]} max={axisRange(section.axis)[1]} step={0.005} value={section.position} onChange={(e) => setSection({ ...section, position: Number(e.target.value) })} className="w-24 shrink-0" style={{ accentColor: CAD_ACCENT }} />
                        <ToolBtn label="Flip" onClick={() => setSection({ ...section, flip: !section.flip })} />
                    </>
                )}
                <ToolBtn label="Labels" active={labels} onClick={() => setLabels(!labels)} title="Show part names" />
                <Divider />
                <ToolBtn label="Focus" disabled={!selectedComponentId} onClick={() => setFocusCount((n) => n + 1)} title="Frame the selected part" />
                <ToolBtn label="Isolate" disabled={!selectedComponentId} onClick={isolate} title="Show only the selected part and what it contains" />
                <ToolBtn label="Hide" disabled={!selectedComponentId} onClick={hideSelected} title="Hide the selected part" />
                <ToolBtn label="Show all" disabled={userHidden.length === 0} onClick={() => setUserHidden([])} />
                <Divider />
                {VIEW_PRESETS.map((v) => (
                    <ToolBtn key={v.id} label={v.label} onClick={() => preset(v.id)} title={`${v.label} view`} />
                ))}
                <ToolBtn label="Rotate left" onClick={() => setCamera((c) => ({ ...c, azimuthDeg: c.azimuthDeg - 20 }))} />
                <ToolBtn label="Rotate right" onClick={() => setCamera((c) => ({ ...c, azimuthDeg: c.azimuthDeg + 20 }))} />
                <ToolBtn label="Zoom in" onClick={() => setCamera((c) => ({ ...c, distance: Math.max(0.4, c.distance * 0.8) }))} />
                <ToolBtn label="Zoom out" onClick={() => setCamera((c) => ({ ...c, distance: Math.min(9, c.distance * 1.25) }))} />
                <ToolBtn label="Reset" onClick={resetView} title="Reset the camera, visibility, section and explode" />
            </div>

            {/* Body */}
            <div className="flex flex-col lg:flex-row flex-1 min-h-0">
                {treeOpen && (
                    <aside aria-label="Assembly tree" className="lg:w-64 xl:w-72 shrink-0 max-h-64 lg:max-h-none overflow-y-auto p-2 order-2 lg:order-1" style={{ ...panelStyle, borderRight: '1px solid var(--cad-line)' }}>
                        {conceal ? (
                            <p className="text-[12.5px]" style={muted}>
                                The assembly tree and part names are hidden for this activity. Rotate, zoom and click the model to inspect it.
                            </p>
                        ) : (
                        <AssemblyTree components={components} selectedId={selectedComponentId} hidden={hiddenNodeIds} onSelect={(id) => selectComponent(id, false)} onToggle={(id) => {
                            const ids = subtreeIds(components, id);
                            const allHidden = ids.every((x) => userHidden.includes(x) || byId.get(x)?.category === 'assembly');
                            setUserHidden((h) => (allHidden ? h.filter((x) => !ids.includes(x)) : [...new Set([...h, ...ids])]));
                        }} />
                        )}
                    </aside>
                )}
                <div className="relative flex-none lg:flex-1 min-w-0 h-[52vh] min-h-[320px] lg:h-auto order-1 lg:order-2">
                    <Model3D
                        model={viewScene}
                        channels={channels}
                        overlays={assembling ? assemblyView!.markers : NO_OVERLAYS}
                        drag={drag}
                        viewTarget={viewFrame?.target}
                        viewDistance={viewFrame?.distance}
                        fitWidth={!!viewFrame}
                        explodeFactor={explode}
                        hiddenNodeIds={hiddenNodeIds}
                        highlightedNodeIds={highlighted}
                        selectedPartId={partForView}
                        onSelectPart={onSelectPart}
                        showNames={labels && !conceal}
                        selectedName={!conceal}
                        camera={camera}
                        cameraResetCount={resetCount}
                        focusCount={focusCount}
                        label={`3D model of the ${model.name}`}
                        heightClass="h-full"
                        stage="studio"
                        background={T.view}
                        gridColours={T.grid}
                        section={section}
                        onHoverPart={setHovered}
                        onBounds={setBounds}
                    />
                    <div className="pointer-events-none absolute left-2 bottom-2 right-2 flex flex-wrap items-end gap-2 text-[12px]">
                        {hoveredLabel && (
                            <span className="px-2 py-1 rounded-sm" style={{ background: 'var(--cad-panel)', ...lineBorder }}>
                                {hoveredLabel.label}
                            </span>
                        )}
                        {api.playing && (
                            <span className="px-2 py-1 rounded-sm" style={{ background: 'var(--cad-panel)', ...lineBorder }}>
                                Playing: {api.playing.label} ({Math.round(api.playing.progress * 100)} %)
                            </span>
                        )}
                        {activeMode === 'customise' && previewCfg && (
                            <span className="px-2 py-1 rounded-sm" style={{ background: CAD_ACCENT, color: 'white' }}>
                                Preview of the customised design
                            </span>
                        )}
                    </div>
                </div>
                <aside aria-label={`${WORKSPACE_MODES.find((m) => m.id === activeMode)?.label} panel`} className="lg:w-[360px] xl:w-[400px] shrink-0 overflow-y-auto p-3 order-3 lg:max-h-none" style={{ ...panelStyle, borderLeft: '1px solid var(--cad-line)' }}>
                    {activeMode === 'learn' && <LearnPanel api={api} />}
                    {activeMode === 'explore' && <Inspector api={api} selectedPartLabel={selectedPart?.label ?? null} />}
                    {activeMode === 'operate' && <AssemblePanel api={api} />}
                    {activeMode === 'reverse' && <ReversePanel api={api} />}
                    {activeMode === 'repair' && <RepairPanel api={api} />}
                    {activeMode === 'customise' && <CustomisePanel api={api} />}
                </aside>
            </div>

            {/* Status line */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 py-1 text-[11.5px]" style={{ background: 'var(--cad-bar)', borderTop: '1px solid var(--cad-line)', ...muted }}>
                <span>{selectedComponent ? (conceal ? 'A part is selected (names hidden for this activity).' : `Selected: ${selectedComponent.name}${selectedPart ? ` (${selectedPart.label})` : ''}`) : 'Click a part to select it. Drag to rotate, scroll to zoom, right-drag to pan.'}</span>
                <span>
                    {components.filter((c) => c.category !== 'assembly').length} components · {scene.parts.filter((p) => p.shape).length} parts
                </span>
                {logLines[0] && <span className="truncate max-w-[40ch]">Last action: {logLines[0]}</span>}
                <span className="ml-auto truncate max-w-full" title={scene.provenance}>
                    {model.provenance}. Dimensions and ratings are Practice simulation values.
                </span>
            </div>
        </section>
    );
}

function Divider() {
    return <span className="w-px h-6 mx-1 shrink-0" style={{ background: 'var(--cad-line)' }} />;
}

/* ---------------- Assembly tree ---------------- */

function AssemblyTree({ components, selectedId, hidden, onSelect, onToggle }: { components: ComponentDef[]; selectedId: string | null; hidden: string[]; onSelect: (id: string) => void; onToggle: (id: string) => void }) {
    const { roots, kids } = useMemo(() => componentTree(components), [components]);
    const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
    const hiddenSet = useMemo(() => new Set(hidden), [hidden]);
    const rows: ReactNode[] = [];
    const walk = (c: ComponentDef, depth: number) => {
        const children = kids.get(c.id) ?? [];
        const open = !collapsed.has(c.id);
        const isHidden = c.category === 'assembly' ? subtreeAll(c.id) : hiddenSet.has(c.id);
        rows.push(
            <li key={c.id}>
                <div className="flex items-center gap-1 rounded-sm" style={{ paddingLeft: depth * 12, background: c.id === selectedId ? 'var(--cad-hover)' : undefined }}>
                    {children.length > 0 ? (
                        <button
                            type="button"
                            className="w-4 h-4 grid place-items-center text-[10px] leading-none shrink-0"
                            style={{ border: '1px solid var(--cad-muted)' }}
                            aria-expanded={open}
                            aria-label={`${open ? 'Collapse' : 'Expand'} ${c.name}`}
                            onClick={() =>
                                setCollapsed((s) => {
                                    const n = new Set(s);
                                    if (n.has(c.id)) n.delete(c.id);
                                    else n.add(c.id);
                                    return n;
                                })
                            }
                        >
                            {open ? '-' : '+'}
                        </button>
                    ) : (
                        <span className="w-4 shrink-0" />
                    )}
                    <button type="button" onClick={() => onSelect(c.id)} className={`flex-1 min-w-0 text-left text-[12.5px] truncate py-0.5 ${c.id === selectedId ? 'font-bold' : c.category === 'assembly' ? 'font-semibold' : ''}`} style={{ color: c.id === selectedId ? CAD_ACCENT : isHidden ? 'var(--cad-muted)' : 'var(--cad-fg)' }} title={`${c.name}: ${c.role}`}>
                        {c.name}
                    </button>
                    {!c.fixture && (
                        <button type="button" onClick={() => onToggle(c.id)} className="text-[10.5px] px-1 shrink-0" style={muted} aria-label={`${isHidden ? 'Show' : 'Hide'} ${c.name}`}>
                            {isHidden ? 'show' : 'hide'}
                        </button>
                    )}
                </div>
            </li>,
        );
        if (open) for (const k of children) walk(k, depth + 1);
    };
    function subtreeAll(id: string): boolean {
        const ch = kids.get(id) ?? [];
        const self = components.find((x) => x.id === id);
        const selfHidden = self?.category === 'assembly' ? true : hiddenSet.has(id);
        return selfHidden && ch.every((k) => subtreeAll(k.id));
    }
    for (const r of roots) walk(r, 0);
    return (
        <div>
            <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] mb-1.5" style={muted}>
                Assembly tree
            </h2>
            <ul className="space-y-0.5">{rows}</ul>
        </div>
    );
}
