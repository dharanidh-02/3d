'use client';

import { useMemo, useState } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { DEFAULT_INDUSTRY_MAP_DATASET } from '../relationships/engine';
import { Block, Chips, EvidenceChip, Field, SelectButton, Sources } from '../../ui/evidence';
import { EmptyState } from '../../ui/states';
import type { DigitalFactoryZone, FactoryEquipmentItem } from '../schemas/explorer';
import { INSUFFICIENT_INFORMATION } from '../schemas/explorer';
import { FAILURE_STATE_CUES } from '../data/digitalFactory';
import { AMR_MISSION_FACTS, AMR_MISSION_STEPS } from '../data/logistics';
import { AREA_RECTS, CONVEYOR_RECT, OBJECT_MARKERS, PLAN_SIZE, ROUTE, WAYPOINTS, ZONE_RECTS, zoneLinkLine } from '../engine/factoryPlan';
import { getDigitalFactoryZones, getZoneLinks } from '../queries/explorer';
import { getObjectLinks, getObjectParts, getSceneNodes, moduleLink } from '../queries/factory';
import { ObjectViewer } from './ObjectViewer';
import { Factory3D } from './Factory3D';
import { FACTORY_NODES } from '../factory3d/scene';
import { isDrawn } from '../factory3d/hierarchy';
import { CrossLinkList, H2, Intro } from './shared';

const kd = DEFAULT_KNOWLEDGE_DATASET;

/** The 3D factory item that stands for a research object table entry (the first one drawn). */
export function factoryNodeForObject(objectId: string): string | null {
    const all = FACTORY_NODES.filter((n) => n.objectId === objectId);
    return (all.find((n) => isDrawn(n.id)) ?? all[0])?.id ?? null;
}
const machineName = (id: string) => kd.machines.find((m) => m.id === id)?.name ?? id;

const LINK_COLOUR: Record<string, string> = { information: 'var(--accent)', instruction: 'var(--stamp)', material: 'var(--good)', maintenance: 'var(--warn)' };
const LINK_DASH: Record<string, string | undefined> = { information: undefined, instruction: '8 4', material: '2 4', maintenance: '10 4 2 4' };

/** Short zone label for the plan. The full research name is in the zone list and the detail panel. */
const PLAN_LABEL: Record<string, string> = {
    'zone-production-line': 'Production line',
    'zone-logistics-area': 'Logistics area',
    'zone-engineering-bay': 'Engineering bay',
    'zone-control-room': 'Control room',
};

function FactoryPlan({
    zones,
    zoneId,
    objectId,
    missionStep,
    numbers,
    onZone,
    onObject,
}: {
    zones: DigitalFactoryZone[];
    zoneId: string | null;
    objectId: string | null;
    missionStep: number;
    numbers: Record<string, number>;
    onZone: (zoneId: string) => void;
    onObject: (zoneId: string, objectId: string) => void;
}) {
    const links = getZoneLinks();
    const pairCount: Record<string, number> = {};
    const amr = WAYPOINTS[AMR_MISSION_STEPS[missionStep].waypointId];
    const key = (fn: () => void) => (e: { key: string; preventDefault: () => void }) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fn();
        }
    };
    return (
        <div className="card overflow-hidden">
            <svg viewBox={`0 0 ${PLAN_SIZE.width} ${PLAN_SIZE.height}`} className="w-full h-auto block" role="group" aria-label="Plan of the four-zone digital factory">
                <defs>
                    {Object.entries(LINK_COLOUR).map(([kind, colour]) => (
                        <marker key={kind} id={`im-arrow-${kind}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                            <path d="M0 0 L10 5 L0 10 z" fill={colour} />
                        </marker>
                    ))}
                </defs>
                <rect x={4} y={4} width={PLAN_SIZE.width - 8} height={PLAN_SIZE.height - 8} fill="var(--sunk)" stroke="var(--line)" rx={6} />
                {zones.map((z) => {
                    const r = ZONE_RECTS[z.id];
                    const on = z.id === zoneId;
                    return (
                        <g key={z.id} role="button" tabIndex={0} aria-label={`Zone ${z.order}: ${z.name}`} aria-pressed={on} className="cursor-pointer outline-none focus-visible:[&>rect]:stroke-[var(--fg)]" onClick={() => onZone(z.id)} onKeyDown={key(() => onZone(z.id))}>
                            <rect x={r.x} y={r.y} width={r.width} height={r.height} rx={4} fill={on ? 'var(--accent-soft)' : 'var(--surface)'} stroke={on ? 'var(--accent)' : 'var(--muted)'} strokeWidth={on ? 3 : 1.5} />
                            <text x={r.x + 12} y={r.y + 26} fontSize={18} fontWeight={800} fill="var(--fg)">
                                {z.order}. {PLAN_LABEL[z.id]}
                            </text>
                        </g>
                    );
                })}
                <rect x={CONVEYOR_RECT.x} y={CONVEYOR_RECT.y} width={CONVEYOR_RECT.width} height={CONVEYOR_RECT.height} fill="var(--line)" stroke="var(--muted)" pointerEvents="none" />
                {Object.entries(AREA_RECTS).map(([id, r]) => {
                    const area = zones.flatMap((z) => z.areas).find((a) => a.id === id);
                    return (
                        <g key={id} pointerEvents="none">
                            <rect x={r.x} y={r.y} width={r.width} height={r.height} fill="none" stroke="var(--muted)" strokeDasharray="4 3" />
                            <text x={r.x + 6} y={r.y + 16} fontSize={12} fontWeight={600} fill="var(--muted)">
                                {area?.name}
                            </text>
                        </g>
                    );
                })}
                <polyline points={ROUTE.map((id) => `${WAYPOINTS[id].x},${WAYPOINTS[id].y}`).join(' ')} fill="none" stroke="var(--good)" strokeWidth={3} strokeDasharray="2 6" strokeLinecap="round" pointerEvents="none" />
                {Object.entries(WAYPOINTS).map(([id, w]) => (
                    <g key={id} pointerEvents="none">
                        <circle cx={w.x} cy={w.y} r={5} fill="var(--surface)" stroke="var(--good)" strokeWidth={2} />
                        <text x={w.x + w.labelDx} y={w.y + w.labelDy} fontSize={12} fill="var(--muted)">
                            {w.label}
                        </text>
                    </g>
                ))}
                {links.map((l) => {
                    const pair = [l.fromZoneId, l.toZoneId].sort().join('|');
                    const n = (pairCount[pair] = (pairCount[pair] ?? 0) + 1);
                    const line = zoneLinkLine(l.fromZoneId, l.toZoneId, n === 1 ? -9 : 9);
                    if (!line) return null;
                    const active = !zoneId || l.fromZoneId === zoneId || l.toZoneId === zoneId;
                    return <line key={l.id} {...line} stroke={LINK_COLOUR[l.kind]} strokeWidth={2.5} strokeDasharray={LINK_DASH[l.kind]} markerEnd={`url(#im-arrow-${l.kind})`} opacity={active ? 1 : 0.25} pointerEvents="none" />;
                })}
                {zones.flatMap((z) =>
                    z.equipment.map((e) => {
                        const m = OBJECT_MARKERS[e.id];
                        const on = e.id === objectId;
                        return (
                            <g key={e.id} role="button" tabIndex={0} aria-label={`${numbers[e.id]}. ${e.object}`} aria-pressed={on} className="cursor-pointer outline-none focus-visible:[&>circle]:stroke-[var(--fg)]" onClick={() => onObject(z.id, e.id)} onKeyDown={key(() => onObject(z.id, e.id))}>
                                <circle cx={m.x} cy={m.y} r={15} fill={on ? 'var(--accent)' : 'var(--surface)'} stroke={on ? 'var(--accent)' : 'var(--fg)'} strokeWidth={2} />
                                <text x={m.x} y={m.y + 1} textAnchor="middle" dominantBaseline="middle" fontSize={14} fontWeight={800} fill={on ? 'var(--on-accent)' : 'var(--fg)'}>
                                    {numbers[e.id]}
                                </text>
                            </g>
                        );
                    }),
                )}
                <g pointerEvents="none" aria-hidden>
                    <rect x={amr.x - 13} y={amr.y - 9} width={26} height={18} rx={4} fill="var(--good)" stroke="var(--fg)" strokeWidth={1.5} />
                    <text x={amr.x} y={amr.y + 1} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight={800} fill="var(--surface)">
                        AMR
                    </text>
                </g>
            </svg>
        </div>
    );
}

function PlanLegend() {
    return (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted" aria-label="Plan legend">
            {Object.keys(LINK_COLOUR).map((kind) => (
                <li key={kind} className="flex items-center gap-2">
                    <svg width="34" height="8" aria-hidden>
                        <line x1="1" y1="4" x2="33" y2="4" stroke={LINK_COLOUR[kind]} strokeWidth="2.5" strokeDasharray={LINK_DASH[kind]} />
                    </svg>
                    {kind} flow
                </li>
            ))}
            <li className="flex items-center gap-2">
                <svg width="34" height="8" aria-hidden>
                    <line x1="1" y1="4" x2="33" y2="4" stroke="var(--good)" strokeWidth="3" strokeDasharray="2 6" strokeLinecap="round" />
                </svg>
                illustrated AMR route
            </li>
            <li>Numbered circles are equipment.</li>
        </ul>
    );
}

function MissionPanel({ step, setStep }: { step: number; setStep: (n: number) => void }) {
    const planner = moduleLink('site-mission-planner');
    return (
        <Block title="AMR transport mission (research §9.3, project P5)">
            <p className="text-[14px]">
                Step through the mission. The AMR marker on the plan moves to where each step is illustrated. This is a drawing of the research sequence, not a fleet simulation: no route is
                planned and nothing is timed.
            </p>
            <ol className="mt-3 flex flex-wrap gap-2" aria-label="Mission steps">
                {AMR_MISSION_STEPS.map((s, i) => (
                    <li key={s.id}>
                        <button type="button" aria-pressed={i === step} aria-current={i === step ? 'step' : undefined} className={`btn btn-sm ${i === step ? 'btn-primary' : ''}`} onClick={() => setStep(i)}>
                            {s.order}. {s.name}
                        </button>
                    </li>
                ))}
            </ol>
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-sm" disabled={step === 0} onClick={() => setStep(step - 1)}>
                    Previous step
                </button>
                <button type="button" className="btn btn-sm" disabled={step === AMR_MISSION_STEPS.length - 1} onClick={() => setStep(step + 1)}>
                    Next step
                </button>
                <span className="text-[13px]" role="status">
                    Step {step + 1} of {AMR_MISSION_STEPS.length}: {AMR_MISSION_STEPS[step].name}, shown at {WAYPOINTS[AMR_MISSION_STEPS[step].waypointId].label.toLowerCase()}.
                </span>
            </div>
            <p className="text-muted text-[12px] mt-2 flex flex-wrap items-center gap-2">
                <EvidenceChip label="Verified" /> Step names and order. <EvidenceChip label="Inferred" /> Where each step is drawn on the plan.
            </p>
            <div className="mt-2">
                {AMR_MISSION_FACTS.map((f) => (
                    <Field key={f.label} label={f.label} e={f.e} />
                ))}
            </div>
            {planner && !planner.built && <p className="text-muted text-[13px] mt-2">Route planning and fleet behaviour belong to the {planner.name}, which is not built yet.</p>}
        </Block>
    );
}

function ObjectPanel({ zone, object, number, onBack, onOpenSceneNode }: { zone: DigitalFactoryZone; object: FactoryEquipmentItem; number: number; onBack: () => void; onOpenSceneNode: (nodeId: string) => void }) {
    const links = getObjectLinks(object);
    const parts = useMemo(() => getObjectParts(object.id), [object.id]);
    const sceneNodes = getSceneNodes().filter((n) => n.objectId === object.id);
    const area = zone.areas.find((a) => a.id === object.areaId);
    return (
        <div className="card p-5 min-w-0">
            <button type="button" className="text-accent underline text-[13px]" onClick={onBack}>
                Back to {zone.name}
            </button>
            <div className="text-muted text-[12px] font-semibold mt-3">
                Equipment {number} · {object.category}
                {area ? ` · ${area.name}` : ''}
            </div>
            <h3 className="font-bold text-[20px] leading-tight">{object.object}</h3>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2 text-[14px]">
                <div>
                    <dt className="font-semibold flex flex-wrap items-center gap-2">
                        What the learner sees <EvidenceChip label="Verified" />
                    </dt>
                    <dd className="mt-1">{object.whatLearnerSees}</dd>
                </div>
                <div>
                    <dt className="font-semibold flex flex-wrap items-center gap-2">
                        Placed in this zone <EvidenceChip label={object.zoneAssignment} />
                    </dt>
                    <dd className="mt-1">{object.zoneAssignment === 'Verified' ? 'The research scene graph or the object name places it here.' : 'The research lists the object but not its zone. This placement is an inference.'}</dd>
                </div>
            </dl>
            <p className="text-muted text-[12px] mt-2">Source: Sector Research §7 (object table), p. {object.page}</p>
            <Block title="Interactive model">
                <ObjectViewer key={object.id} objectKey={object.id} objectId={object.id} title={object.object} parts={parts} />
            </Block>
            <div className="grid gap-4 md:grid-cols-2">
                <Block title="Components in Parts Explorer">
                    <CrossLinkList links={links.parts} empty="Parts Explorer has no record for this object." />
                </Block>
                <Block title="Glossary terms">
                    <CrossLinkList links={links.terms} empty="No glossary term recorded." />
                </Block>
            </div>
            {links.product && (
                <Block title="Product teardown">
                    <Link href={links.product.href} className="text-accent underline font-semibold text-[14px]">
                        Open the {links.product.label} teardown
                    </Link>
                </Block>
            )}
            {sceneNodes.length > 0 && (
                <Block title="In the scene graph">
                    <ul className="flex flex-wrap gap-2">
                        {sceneNodes.map((n) => (
                            <li key={n.id}>
                                <button type="button" className="chip bg-accent-soft text-accent underline" onClick={() => onOpenSceneNode(n.id)}>
                                    {n.name}
                                </button>
                            </li>
                        ))}
                    </ul>
                </Block>
            )}
        </div>
    );
}

function ZonePanel({
    zone,
    numbers,
    missionStep,
    setMissionStep,
    onObject,
    onZone,
}: {
    zone: DigitalFactoryZone;
    numbers: Record<string, number>;
    missionStep: number;
    setMissionStep: (n: number) => void;
    onObject: (objectId: string) => void;
    onZone: (zoneId: string) => void;
}) {
    const links = getZoneLinks(zone.id);
    const zoneName = (id: string) => getDigitalFactoryZones().find((z) => z.id === id)?.name ?? id;
    const networks = moduleLink('networks-protocols-lab');
    const monitoring = moduleLink('monitoring-data-lab');
    const unplaced = zone.equipment.filter((e) => !e.areaId);
    const equipmentButton = (e: FactoryEquipmentItem) => (
        <li key={e.id}>
            <SelectButton active={false} onClick={() => onObject(e.id)}>
                <div className="flex items-start gap-3">
                    <span className="chip bg-sunk text-fg font-bold shrink-0">{numbers[e.id]}</span>
                    <span className="min-w-0">
                        <span className="block font-bold text-[14px] leading-tight">{e.object}</span>
                        <span className="block text-muted text-[12px] mt-1">
                            {e.category} · {e.interactions.join(' ')}
                        </span>
                    </span>
                </div>
            </SelectButton>
        </li>
    );
    return (
        <div className="card p-5 min-w-0">
            <div className="text-muted text-[12px] font-semibold">Zone {zone.order} of 4</div>
            <h3 className="font-bold text-[20px] leading-tight">{zone.name}</h3>
            <Field label="Description" e={zone.description} />
            <Field label="Responsibilities" e={zone.responsibilities} />
            {zone.areas.length > 0 ? (
                <Block title="Areas and equipment">
                    <div className="grid gap-3 sm:grid-cols-2">
                        {zone.areas.map((a) => {
                            const items = zone.equipment.filter((e) => e.areaId === a.id);
                            return (
                                <div key={a.id} className="card bg-sunk p-3 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h4 className="font-bold text-[15px]">{a.name}</h4>
                                        <EvidenceChip label={a.note.evidence} />
                                    </div>
                                    <p className="text-muted text-[12px] mt-1">{a.note.value}</p>
                                    {items.length ? <ul className="mt-2 space-y-2">{items.map(equipmentButton)}</ul> : <p className="text-[13px] mt-2">No equipment listed. {INSUFFICIENT_INFORMATION}</p>}
                                </div>
                            );
                        })}
                    </div>
                    {unplaced.length > 0 && <ul className="mt-3 grid gap-2 sm:grid-cols-2">{unplaced.map(equipmentButton)}</ul>}
                </Block>
            ) : (
                <Block title={`Equipment (${zone.equipment.length})`}>
                    <ul className="grid gap-2 sm:grid-cols-2">{zone.equipment.map(equipmentButton)}</ul>
                    <p className="text-muted text-[12px] mt-2">Select equipment to open its model and details. The letters are the interactions the research lists for it.</p>
                </Block>
            )}
            {zone.id === 'zone-logistics-area' && <MissionPanel step={missionStep} setStep={setMissionStep} />}
            {zone.id === 'zone-control-room' && (
                <Block title="Monitoring and networks in practice">
                    <ul className="space-y-1 text-[14px]">
                        {monitoring?.built && monitoring.href && (
                            <li>
                                <Link href={monitoring.href} className="text-accent underline font-semibold">
                                    {monitoring.name}
                                </Link>{' '}
                                <span className="text-muted">— OEE, alarms and trends from the practice robot cell.</span>
                            </li>
                        )}
                        {networks?.built && networks.href && (
                            <li>
                                <Link href={networks.href} className="text-accent underline font-semibold">
                                    {networks.name}
                                </Link>{' '}
                                <span className="text-muted">— the practice network of the cell and the levels above it.</span>
                            </li>
                        )}
                    </ul>
                    <p className="text-muted text-[13px] mt-2">
                The research lists the MES screen as showing orders, counts and quality. In the 3D factory the control room video wall has an MES screen driven by the factory simulation
                (Practice simulation counts; no quality grading is modelled). No separate MES module is built.
            </p>
                </Block>
            )}
            <Field label="Sensors and actuators" e={zone.sensorsAndActuators} />
            <Field label="Data inputs" e={zone.dataInputs} />
            <Field label="Data outputs" e={zone.dataOutputs} />
            <Block title="Research machines in this zone">
                <Chips items={zone.machineIds.map((m) => `${m} ${machineName(m)}`)} />
            </Block>
            {zone.systemIds.length > 0 && (
                <Block title="Automation systems">
                    <Chips items={zone.systemIds.map((s) => DEFAULT_INDUSTRY_MAP_DATASET.systems.find((x) => x.id === s)?.name ?? s)} />
                </Block>
            )}
            <Block title="Flows to and from this zone">
                <ul className="space-y-2">
                    {links.map((l) => {
                        const other = l.fromZoneId === zone.id ? l.toZoneId : l.fromZoneId;
                        return (
                            <li key={l.id} className="card bg-sunk p-3 text-[14px]">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold">
                                        {zoneName(l.fromZoneId)} to {zoneName(l.toZoneId)}
                                    </span>
                                    <span className="chip bg-surface text-muted">{l.kind}</span>
                                    <EvidenceChip label={l.evidence} />
                                </div>
                                <p className="mt-1">{l.carries}</p>
                                {l.via.length > 0 && <p className="text-muted text-[13px]">Via: {l.via.join(', ')}</p>}
                                <button type="button" className="text-accent underline text-[13px] mt-1" onClick={() => onZone(other)}>
                                    Go to {zoneName(other)}
                                </button>
                                <Sources sources={l.sources} />
                            </li>
                        );
                    })}
                </ul>
            </Block>
            <Sources sources={zone.sources} />
        </div>
    );
}

/** Four-zone digital factory: selectable plan, zone details, equipment models and links. */
export function FactoryExplorer({
    zoneId,
    objectId,
    factoryNodeId = null,
    onTopic,
    onZone,
    onObject,
    onOpenSceneNode,
}: {
    zoneId: string | null;
    objectId: string | null;
    /** 3D factory item to open on (from a scene-graph link or a URL). */
    factoryNodeId?: string | null;
    onTopic?: (name: string | null) => void;
    onZone: (zoneId: string | null) => void;
    onObject: (zoneId: string, objectId: string | null) => void;
    onOpenSceneNode: (nodeId: string) => void;
}) {
    const zones = getDigitalFactoryZones();
    const [missionStep, setMissionStep] = useState(0);
    const [mode, setMode] = useState<'3d' | 'plan'>('3d');
    const focusNodeId = factoryNodeId ?? (objectId ? factoryNodeForObject(objectId) : null);
    const numbers = useMemo(() => {
        const out: Record<string, number> = {};
        zones.flatMap((z) => z.equipment).forEach((e, i) => (out[e.id] = i + 1));
        return out;
    }, [zones]);
    const zone = zones.find((z) => z.id === zoneId) ?? null;
    const object = zone?.equipment.find((e) => e.id === objectId) ?? null;
    return (
        <section aria-labelledby="sec-factory" className="space-y-4">
            <H2 id="sec-factory">Four-zone digital factory</H2>
            <Intro>
                The research defines the virtual factory as four zones: a production line with robot cells, a logistics area with AMRs, an engineering bay (workbench, cabinet room, test cell,
                workstations) and a control room. Explore it in 3D, run its machines and screens, or switch to the plan view.
            </Intro>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Factory view">
                <button type="button" aria-pressed={mode === '3d'} className={`btn btn-sm ${mode === '3d' ? 'btn-primary' : ''}`} onClick={() => setMode('3d')}>
                    3D factory
                </button>
                <button type="button" aria-pressed={mode === 'plan'} className={`btn btn-sm ${mode === 'plan' ? 'btn-primary' : ''}`} onClick={() => setMode('plan')}>
                    Plan view
                </button>
            </div>
            {mode === '3d' ? (
                <Factory3D
                    zoneId={zoneId}
                    focusNodeId={focusNodeId}
                    onZone={onZone}
                    onOpenSceneNode={onOpenSceneNode}
                    onTopic={onTopic}
                    onShowPlanObject={(z, o) => {
                        setMode('plan');
                        onObject(z, o);
                    }}
                />
            ) : (
                <>
                    <p className="card bg-sunk p-3 text-[13px]">
                        Plan drawn by the platform. The research names the zones and lists the equipment but gives no floor plan. Positions and sizes are a drawing, not a real layout; the 3D
                        factory uses its own practice layout.
                    </p>
                    <FactoryPlan zones={zones} zoneId={zoneId} objectId={objectId} missionStep={missionStep} numbers={numbers} onZone={onZone} onObject={onObject} />
                    <PlanLegend />
                </>
            )}
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4" role="group" aria-label="Digital factory zones">
                {zones.map((x) => (
                    <SelectButton key={x.id} active={x.id === zoneId} onClick={() => onZone(x.id)}>
                        <div className="text-muted text-[12px] font-semibold">Zone {x.order}</div>
                        <div className="font-bold text-[15px] leading-tight">{x.name}</div>
                        <div className="text-muted text-[12px] mt-1">
                            {x.equipment.length} equipment {x.equipment.length === 1 ? 'object' : 'objects'}
                        </div>
                    </SelectButton>
                ))}
            </div>
            {!zone && (
                <EmptyState title="Select a zone">
                    Choose one of the four zones to see what it does, the equipment in it and what it exchanges with the other zones.
                </EmptyState>
            )}
            {zone && object && mode === 'plan' && <ObjectPanel zone={zone} object={object} number={numbers[object.id]} onBack={() => onObject(zone.id, null)} onOpenSceneNode={onOpenSceneNode} />}
            {zone && (!object || mode === '3d') && <ZonePanel zone={zone} numbers={numbers} missionStep={missionStep} setMissionStep={setMissionStep} onObject={(id) => onObject(zone.id, id)} onZone={onZone} />}
            <div className="card p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-[15px]">{FAILURE_STATE_CUES.category}</h3>
                    <EvidenceChip label="Verified" />
                </div>
                <p className="text-[14px] mt-1">
                    The research object table ends with the cues that show a failure: {FAILURE_STATE_CUES.cues.join(', ').toLowerCase()}. It gives them one interaction, Tr (troubleshoot). On this
                    platform, troubleshooting is practised with Tr in the 3D factory (introduce a fault, find it, replace the failed part) and in the labs linked from each piece of equipment.
                </p>
                <p className="text-muted text-[12px] mt-1">Source: Sector Research §7 (object table), p. {FAILURE_STATE_CUES.page}</p>
            </div>
        </section>
    );
}
