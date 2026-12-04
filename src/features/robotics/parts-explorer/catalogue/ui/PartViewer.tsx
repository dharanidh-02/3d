"use client";

/**
 * The Parts Explorer detail viewer: the component's own 3D model (the same model as its card
 * preview) with standard views, zoom, explode, isolate, labels and a list of its parts.
 */

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Link } from "@/features/sector-shell/nav";
import type { ModelBounds } from "../../../product-teardowns/module/Model3D";
import type {
  SceneModel,
  ScenePart,
  Vec3,
} from "../../../product-teardowns/module/scene";
import type { CameraState } from "../../../product-teardowns/module/types";
import type { PartModelEntry } from "../partModels";
import type { ProductLocation } from "../locate";
import { frameBounds } from "./thumbnails";

const Model3D = dynamic(
  () => import("../../../product-teardowns/module/Model3D"),
  {
    ssr: false,
    loading: () => (
      <div className="h-full min-h-[280px] bg-sunk rounded-sm grid place-items-center text-muted text-[14px]">
        Loading 3D model
      </div>
    ),
  },
);

export const VIEW_PRESETS: {
  id: string;
  label: string;
  az: number;
  el: number;
}[] = [
  { id: "iso", label: "Iso", az: 38, el: 24 },
  { id: "front", label: "Front", az: 0, el: 0 },
  { id: "rear", label: "Rear", az: 180, el: 0 },
  { id: "left", label: "Left", az: -90, el: 0 },
  { id: "right", label: "Right", az: 90, el: 0 },
  { id: "top", label: "Top", az: 0, el: 89 },
  { id: "bottom", label: "Bottom", az: 0, el: -89 },
];
const START: CameraState = {
  azimuthDeg: 38,
  elevationDeg: 24,
  distance: 3,
  target: [0, 0, 0],
};
const NO_NODES: string[] = [];
const NO_OVERLAYS: never[] = [];
const NO_CHANNELS: Record<string, number> = {};
const NO_HIGHLIGHT = new Set<string>();
const NO_PARTS = new Set<string>();

interface ListRow {
  part: ScenePart;
  depth: number;
}

/** Drawn parts in assembly order, indented under the groups that carry them. */
function partRows(model: SceneModel): ListRow[] {
  const kids = new Map<string | null, ScenePart[]>();
  for (const p of model.parts)
    kids.set(p.parentId, [...(kids.get(p.parentId) ?? []), p]);
  const rows: ListRow[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const p of kids.get(parent) ?? []) {
      const drawnBelow = p.shape || (kids.get(p.id)?.length ?? 0) > 0;
      if (parent !== null && drawnBelow) rows.push({ part: p, depth });
      walk(p.id, parent === null ? 0 : depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

function descendants(model: SceneModel, id: string): Set<string> {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of model.parts)
      if (p.parentId && out.has(p.parentId) && !out.has(p.id)) {
        out.add(p.id);
        grew = true;
      }
  }
  return out;
}

/** Name labels for the main parts: every drawn part directly under the root or under a top-level group. */
function withLabels(model: SceneModel): SceneModel {
  if (model.parts.filter((p) => p.labelled).length >= 4) return model;
  const roots = new Set(
    model.parts.filter((p) => p.parentId === null).map((p) => p.id),
  );
  const groups = new Set(
    model.parts
      .filter((p) => !p.shape && p.parentId && roots.has(p.parentId))
      .map((p) => p.id),
  );
  return {
    ...model,
    parts: model.parts.map((p) =>
      p.shape &&
      p.parentId &&
      (roots.has(p.parentId) || groups.has(p.parentId)) &&
      !/for reference|teaching aid/i.test(p.label)
        ? { ...p, labelled: true }
        : p,
    ),
  };
}

export function PartViewer({
  name,
  entry,
  location,
  productHref,
}: {
  name: string;
  entry: PartModelEntry;
  location: ProductLocation | null;
  productHref: string | null;
}) {
  const model = useMemo(() => withLabels(entry.model), [entry.model]);
  const rows = useMemo(() => partRows(model), [model]);
  const drawn = useMemo(() => model.parts.filter((p) => p.shape), [model]);
  const [camera, setCamera] = useState<CameraState>(START);
  const [resetCount, setResetCount] = useState(0);
  const [focusCount, setFocusCount] = useState(0);
  const [explode, setExplode] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isolated, setIsolated] = useState<string | null>(null);
  const [labels, setLabels] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [dark, setDark] = useState(true);
  const [frame, setFrame] = useState<{ target: Vec3; distance: number } | null>(
    null,
  );
  const [view, setView] = useState("iso");

  const byId = useMemo(
    () => new Map(model.parts.map((p) => [p.id, p])),
    [model],
  );
  const selected = selectedId ? byId.get(selectedId) : undefined;
  const hovered = hoveredId ? byId.get(hoveredId) : undefined;
  const hiddenParts = useMemo(() => {
    if (!isolated) return NO_PARTS;
    const keep = descendants(model, isolated);
    return new Set(drawn.filter((p) => !keep.has(p.id)).map((p) => p.id));
  }, [isolated, model, drawn]);
  const highlighted = useMemo(
    () => (selectedId ? descendants(model, selectedId) : NO_HIGHLIGHT),
    [selectedId, model],
  );

  if (!drawn.length) {
    return (
      <div className="card bg-sunk p-4 text-[14px]" role="status">
        <p className="font-semibold">3D model unavailable.</p>
        <p className="text-muted mt-1">No 3D geometry is drawn for {name}.</p>
      </div>
    );
  }

  const setPreset = (id: string) => {
    const v = VIEW_PRESETS.find((p) => p.id === id)!;
    setView(id);
    setCamera((c) => ({ ...c, azimuthDeg: v.az, elevationDeg: v.el }));
    setResetCount((n) => n + 1);
  };
  const zoom = (f: number) =>
    setCamera((c) => ({
      ...c,
      distance: Math.min(9, Math.max(0.6, c.distance * f)),
    }));
  const select = (id: string | null, focus: boolean) => {
    setSelectedId(id);
    if (id && focus) setFocusCount((n) => n + 1);
  };
  const fit = () => {
    setCamera(START);
    setView("iso");
    setIsolated(null);
    setExplode(0);
    setSelectedId(null);
    setResetCount((n) => n + 1);
  };
  const btn = "btn btn-sm text-[11.5px] px-2";

  return (
    <div className="flex h-full min-h-0 flex-col rounded-sm border border-line overflow-hidden bg-surface">
      <div
        className="flex flex-wrap items-center gap-1 px-2 py-1.5 bg-sunk border-b border-line text-[12px]"
        role="toolbar"
        aria-label="3D viewer controls"
      >
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label="Standard views"
        >
          {VIEW_PRESETS.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`${btn} ${view === v.id ? "btn-primary" : ""}`}
              aria-pressed={view === v.id}
              onClick={() => setPreset(v.id)}
            >
              {v.label}
            </button>
          ))}
        </div>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <button
          type="button"
          className={btn}
          aria-label="Zoom in"
          onClick={() => zoom(0.8)}
        >
          Zoom +
        </button>
        <button
          type="button"
          className={btn}
          aria-label="Zoom out"
          onClick={() => zoom(1.25)}
        >
          Zoom -
        </button>
        <button
          type="button"
          className={btn}
          onClick={fit}
          title="Frame the whole model and clear isolation, explode and selection"
        >
          Fit
        </button>
        <label className="flex items-center gap-1.5 ml-1">
          <span className="text-muted">Explode</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(explode * 100)}
            onChange={(e) => setExplode(Number(e.target.value) / 100)}
            aria-label="Explode the model"
            className="w-20"
          />
        </label>
        <label className="flex items-center gap-1 ml-1">
          <input
            type="checkbox"
            checked={labels}
            onChange={(e) => setLabels(e.target.checked)}
          />
          <span>Labels</span>
        </label>
        <button
          type="button"
          className={`${btn} ${isolated ? "btn-primary" : ""}`}
          disabled={!selected && !isolated}
          aria-pressed={!!isolated}
          title={
            isolated
              ? "Show every part again"
              : selected
                ? `Show only ${selected.label}`
                : "Select a part first"
          }
          onClick={() => {
            if (isolated) setIsolated(null);
            else if (selectedId) {
              setIsolated(selectedId);
              setFocusCount((n) => n + 1);
            }
          }}
        >
          {isolated ? "Show all" : "Isolate"}
        </button>
        <button
          type="button"
          className={`${btn} ml-auto`}
          aria-pressed={listOpen}
          onClick={() => setListOpen((o) => !o)}
        >
          Parts list
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setDark((d) => !d)}
        >
          {dark ? "Light background" : "Dark background"}
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-h-[300px] min-w-0 flex-1">
          <div className="absolute inset-0">
            <Model3D
              model={model}
              channels={NO_CHANNELS}
              overlays={NO_OVERLAYS}
              explodeFactor={explode}
              hiddenNodeIds={NO_NODES}
              highlightedNodeIds={NO_HIGHLIGHT}
              highlightedPartIds={highlighted}
              hiddenPartIds={hiddenParts}
              selectedPartId={selectedId}
              onSelectPart={(id) => select(id, !!id)}
              onHoverPart={setHoveredId}
              showNames={labels}
              camera={camera}
              cameraResetCount={resetCount}
              focusCount={focusCount}
              label={`3D model of ${name}. Drag to rotate, right-drag to pan, scroll to zoom, click a part to select it.`}
              heightClass="h-full"
              stage="studio"
              viewTarget={frame?.target}
              viewDistance={frame?.distance}
              onBounds={(b: ModelBounds) => {
                if (!frame) setFrame(frameBounds(b));
              }}
              background={dark ? "rgb(30,31,34)" : "rgb(226,230,235)"}
              gridColours={
                dark
                  ? ["rgb(80,84,90)", "rgb(52,55,60)"]
                  : ["rgb(170,176,184)", "rgb(205,210,216)"]
              }
            />
          </div>
          {hovered && hovered.id !== selectedId && (
            <div className="absolute left-2 top-2 rounded bg-surface/90 border border-line px-2 py-1 text-[11.5px] pointer-events-none">
              {hovered.label}
            </div>
          )}
          <div className="absolute bottom-2 left-2 rounded bg-surface/85 border border-line px-2 py-0.5 text-[10.5px] text-muted pointer-events-none">
            Drag: rotate · Right-drag: pan · Scroll: zoom
          </div>
        </div>
        {listOpen && (
          <nav
            aria-label={`Parts of ${name}`}
            className="w-[230px] shrink-0 border-l border-line overflow-y-auto bg-surface text-[12px] max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-10 max-lg:shadow-lg"
          >
            <div className="sticky top-0 bg-sunk border-b border-line px-2 py-1 font-semibold">
              Parts ({drawn.length})
            </div>
            <ul>
              {rows.map(({ part, depth }) => (
                <li key={part.id}>
                  <button
                    type="button"
                    className={`w-full text-left px-2 py-1 truncate hover:bg-sunk ${part.id === selectedId ? "bg-accent-soft text-accent font-semibold" : ""} ${part.shape ? "" : "text-muted"}`}
                    style={{ paddingLeft: 8 + depth * 12 }}
                    title={part.role}
                    aria-pressed={part.id === selectedId}
                    onClick={() =>
                      select(part.id === selectedId ? null : part.id, true)
                    }
                  >
                    {part.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>

      <div className="p-2 bg-sunk border-t border-line flex flex-col gap-2 text-[12px] sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          {selected ? (
            <span>
              <strong>{selected.label}:</strong> {selected.role}
            </span>
          ) : (
            <span className="text-muted">
              <span className="chip bg-accent-soft text-accent mr-1">
                {entry.provenanceLabel}
              </span>
              {entry.model.provenance}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {location && (
            <Link
              href={location.href}
              className="btn btn-sm btn-primary text-[11.5px]"
              title={`Open the ${location.productName} with its ${location.componentName.toLowerCase()} selected`}
            >
              Locate in robot
            </Link>
          )}
          {productHref && (
            <Link href={productHref} className="btn btn-sm text-[11.5px]">
              Open robot workspace
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
