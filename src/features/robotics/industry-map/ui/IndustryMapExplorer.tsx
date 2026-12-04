'use client';

import { useEffect, useMemo, useReducer, useState } from 'react';
import { Glyph } from '@/platform/ui/Glyph';
import { Link } from '@/features/sector-shell/nav';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { DASHBOARD_MODULES } from '../../dashboard/registry';
import { Block, Chips, EvidenceChip, EvidenceLegend, Field, SelectButton, Sources } from '../../ui/evidence';
import { useModuleShell } from '../../ui/ModuleShell';
import { ProgressIndicator } from '../../ui/states';
import { useQueryParam } from '../../ui/deepLink';
import type { ExplorerSearchResult } from '../schemas/explorer';
import { MAP_SECTIONS, createMapNav, getBreadcrumbs, mapNavReducer, visitKey, type MapNavAction, type MapNavState, type MapSection } from '../engine/navigation';
import { summariseProgress } from '../engine/progress';
import {
    getAllRobotFamilies,
    getApplicationChain,
    getDigitalFactoryZones,
    getIndustrialApplications,
    getIndustryProfile,
    getLifecycleStageById,
    getRobotCellLifecycle,
    getRobotFamilyById,
    getRobotLifecycle,
    searchIndustryKnowledge,
} from '../queries/explorer';
import { getFactoryObject, getSceneNode, getSceneNodes, getScenePath, getSceneRoot } from '../queries/factory';
import { FamiliesExplorer } from './FamiliesExplorer';
import { modelsForIndustry, teardownHref } from '../../robot-library/catalogue';
import { FactoryExplorer } from './FactoryExplorer';
import { FACTORY_NODES } from '../factory3d/scene';
import { SCENE_GRAPH_TO_FACTORY } from '../factory3d/nodes';
import { SceneGraphExplorer } from './SceneGraphExplorer';
import { LifecycleExplorer } from './LifecycleExplorer';
import { H2, Intro, MapCrumbs, useExplored } from './shared';

const kd = DEFAULT_KNOWLEDGE_DATASET;

/* ---------------- Industry profile (part of the overview) ---------------- */

/** Industry plus family leads to the matching robot models in Product Teardowns. */
function TeardownModels({ industryId, familyIds }: { industryId: string; familyIds: string[] }) {
    const rows = familyIds.map((fid) => ({ fid, name: getRobotFamilyById(fid)?.name ?? fid, models: modelsForIndustry(industryId, { industryMapFamilyId: fid }) })).filter((r) => r.models.length > 0);
    if (rows.length === 0) return <p className="text-muted text-[14px]">Product Teardowns has no robot model recorded for this industry yet.</p>;
    return (
        <ul className="space-y-2 text-[14px]">
            {rows.map((r) => (
                <li key={r.fid}>
                    <Link href={`/products?${new URLSearchParams({ industry: industryId, group: r.fid }).toString()}`} className="font-semibold text-accent underline">
                        {r.name}
                    </Link>
                    <span className="text-muted">: </span>
                    {r.models.map((m, i) => (
                        <span key={m.id}>
                            {i > 0 && ', '}
                            <Link href={teardownHref({ robotId: m.id, industryId })} className="text-accent underline">
                                {m.name}
                            </Link>
                        </span>
                    ))}
                </li>
            ))}
        </ul>
    );
}

function IndustryProfile({ onOpenFamily }: { onOpenFamily: (id: string) => void }) {
    const [industryId, setIndustryId] = useState(kd.industries[0].id);
    const p = useMemo(() => getIndustryProfile(industryId)!, [industryId]);
    return (
        <section aria-labelledby="sec-industries" className="space-y-4">
            <H2 id="sec-industries">Industries that use robots</H2>
            <label className="block max-w-[420px]">
                <span className="text-[13px] font-semibold text-muted">Industry</span>
                <select className="card mt-1 w-full px-3 py-2 text-[14px]" value={industryId} onChange={(e) => setIndustryId(e.target.value)}>
                    {kd.industries.map((i) => (
                        <option key={i.id} value={i.id}>
                            {i.name}
                        </option>
                    ))}
                </select>
            </label>
            <div className="card p-5">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-[18px]">{p.industry.name}</h3>
                    <EvidenceChip label="Verified" />
                    {p.industry.isicReference && <span className="chip bg-sunk text-muted">{p.industry.isicReference}</span>}
                </div>
                <p className="mt-2 text-[15px]">{p.industry.description}</p>
                <Sources sources={p.industry.sources} />
                <Block title="Main robotics applications">
                    <Chips items={p.industry.mainApplications} />
                </Block>
                <Block title="Robot families">
                    <div className="flex flex-wrap gap-2">
                        {p.robotFamilies.map((f) => (
                            <button key={f.id} type="button" className="chip bg-accent-soft text-accent underline" onClick={() => onOpenFamily(f.id)}>
                                {f.number}. {f.name}
                            </button>
                        ))}
                        {!p.robotFamilies.length && <p className="text-muted text-[14px]">None recorded.</p>}
                    </div>
                </Block>
                <Block title="Robot models in Product Teardowns">
                    <TeardownModels industryId={industryId} familyIds={p.robotFamilies.map((f) => f.id)} />
                </Block>
                <Block title="Industrial applications (IFR classes)">
                    <Chips items={p.applications.map((a) => a.name)} />
                </Block>
                <div className="grid gap-4 md:grid-cols-2">
                    <Block title="Machines">
                        <Chips items={p.machines.map((m) => `${m.id} ${m.name}`)} />
                    </Block>
                    <Block title="Industrial systems">
                        <Chips items={p.systems.map((s) => s.name)} />
                    </Block>
                    <Block title="Workflows">
                        <Chips items={p.workflows.map((w) => w.name)} />
                    </Block>
                    <Block title="Professional roles">
                        <Chips items={p.roles.map((r) => r.name)} />
                    </Block>
                    <Block title="Digital factory zones">
                        <Chips items={p.zones.map((z) => z.name)} />
                    </Block>
                    <Block title="Learning paths">
                        <Chips items={p.learningPaths.map((l) => l.title)} />
                    </Block>
                </div>
                <div className="mt-4">
                    <Field label="Learning objectives (from linked learning paths)" e={p.learningObjectives} />
                    <Field label="Operational environments" e={p.operationalEnvironments} />
                    <Field label="Automation requirements" e={p.automationRequirements} />
                </div>
            </div>
        </section>
    );
}

/* ---------------- Applications ---------------- */

function ApplicationsSection({ appId, setAppId, onOpenFamily }: { appId: string; setAppId: (id: string) => void; onOpenFamily: (id: string) => void }) {
    const [familyFilter, setFamilyFilter] = useState('all');
    const [industry, setIndustry] = useState('all');
    const apps = getIndustrialApplications().filter((a) => (familyFilter === 'all' || a.robotFamilyIds.includes(familyFilter)) && (industry === 'all' || a.industryIds.includes(industry)));
    const chain = useMemo(() => getApplicationChain(appId)!, [appId]);
    const families = getAllRobotFamilies();
    return (
        <section aria-labelledby="sec-apps" className="space-y-4">
            <H2 id="sec-apps">Industrial applications</H2>
            <p className="text-muted text-[14px] max-w-[860px]">IFR industrial robot application classes (research §2.6.8) and AMR intralogistics (§9.3). These are application classes, not specific manufacturer deployments.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
                <select aria-label="Filter by robot family" className="card px-3 py-2 text-[14px]" value={familyFilter} onChange={(e) => setFamilyFilter(e.target.value)}>
                    <option value="all">All robot families</option>
                    {families.map((f) => (
                        <option key={f.id} value={f.id}>
                            {f.number}. {f.name}
                        </option>
                    ))}
                </select>
                <select aria-label="Filter by industry" className="card px-3 py-2 text-[14px]" value={industry} onChange={(e) => setIndustry(e.target.value)}>
                    <option value="all">All industries</option>
                    {kd.industries.map((i) => (
                        <option key={i.id} value={i.id}>
                            {i.name}
                        </option>
                    ))}
                </select>
            </div>
            <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
                <div className="space-y-2">
                    {apps.length === 0 && <p className="text-muted text-[14px]">No applications match these filters. Overview-only families have no research application mapping.</p>}
                    {apps.map((a) => (
                        <SelectButton key={a.id} active={a.id === appId} onClick={() => setAppId(a.id)}>
                            <div className="font-bold text-[14px]">{a.name}</div>
                            <div className="text-muted text-[12px]">{a.ifrCodes.length ? `IFR ${a.ifrCodes.join(', ')}` : 'Not an IFR industrial class'}</div>
                        </SelectButton>
                    ))}
                </div>
                <div className="card p-5 min-w-0">
                    <h3 className="font-bold text-[20px]">{chain.application.name}</h3>
                    {chain.application.ifrClass && <p className="text-muted text-[13px]">IFR class: {chain.application.ifrClass}</p>}
                    <Field label="Description" e={chain.application.description} />
                    <Field label="Operational requirements" e={chain.application.operationalRequirements} />
                    <Field label="Safety considerations" e={chain.application.safetyConsiderations} />
                    <p className="text-muted text-[12px] mt-3">The links below connect existing platform records and are Inferred.</p>
                    <Block title="Industry → application → family → robot type">
                        <Chips items={chain.industries.map((i) => i.name)} />
                        <ul className="mt-2 flex flex-wrap gap-2">
                            {chain.families.map((f) => (
                                <li key={f.id}>
                                    <button type="button" className="chip bg-accent-soft text-accent underline text-left whitespace-normal h-auto" onClick={() => onOpenFamily(f.id)}>
                                        {f.name}
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <div className="mt-2">
                            <Chips items={chain.robotTypes.map((c) => c.name)} />
                        </div>
                    </Block>
                    <Block title="Machines and components">
                        <Chips items={chain.machines.map((m) => `${m.id} ${m.name}`)} />
                        <div className="mt-2">
                            <Chips items={chain.components.map((c) => c.identity.name)} />
                        </div>
                    </Block>
                    <Block title="Typical workflow (from the linked industrial system)">
                        {chain.operations.length ? (
                            chain.operations.map((o) => (
                                <p key={o.systemId} className="text-[14px]">
                                    {o.operatingProcess}
                                </p>
                            ))
                        ) : (
                            <p className="text-muted text-[14px]">No industrial system mapped for this application yet.</p>
                        )}
                    </Block>
                    <Block title="Workflows and roles">
                        <Chips items={chain.workflows.map((w) => w.name)} />
                        <div className="mt-2">
                            <Chips items={chain.roles.map((r) => r.name)} />
                        </div>
                    </Block>
                    <Block title="Learning paths">
                        <Chips items={chain.learningPaths.map((p) => p.title)} tone="bg-good-soft text-good" />
                    </Block>
                    <Sources sources={chain.application.sources} />
                </div>
            </div>
        </section>
    );
}

/* ---------------- Related learning ---------------- */

const RELATED_MODULE_IDS = ['product-teardowns', 'parts-explorer', 'glossary', 'learning-paths', 'reference-library', 'exam-prep', 'system-simulation-lab', 'machine-operation-lab', 'control-logic-lab', 'safety-procedures-lab', 'test-measurement-lab', 'monitoring-data-lab', 'networks-protocols-lab', 'build-repair-bench', 'ai-vision-lab', 'role-explorer', 'site-mission-planner', 'process-production-lab', 'virtual-commissioning'];

function RelatedSection() {
    const modules = RELATED_MODULE_IDS.map((id) => DASHBOARD_MODULES.find((m) => m.id === id)!).filter(Boolean);
    return (
        <section aria-labelledby="sec-related" className="space-y-4">
            <H2 id="sec-related">Related learning</H2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {modules.map((m) => {
                    const body = (
                        <>
                            <div className="flex items-center gap-3">
                                <Glyph e={m.icon} size={32} tile />
                                <div className="font-bold text-[15px] leading-tight">{m.name}</div>
                            </div>
                            <p className="text-muted text-[13px]">{m.description}</p>
                            <span className={`chip self-start ${m.implementation === 'built' ? 'bg-good-soft text-good' : 'bg-sunk text-muted'}`}>
                                {m.implementation === 'built' ? 'Available' : 'Coming Soon'}
                            </span>
                        </>
                    );
                    return m.href ? (
                        <Link key={m.id} href={m.href} className="card card-hover p-4 flex flex-col gap-2">
                            {body}
                        </Link>
                    ) : (
                        <div key={m.id} className="card p-4 flex flex-col gap-2 opacity-80" aria-disabled="true">
                            {body}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

/* ---------------- Overview ---------------- */

const SECTION_CARDS: { section: MapSection; title: string; text: string; progressId?: 'families' | 'zones' | 'scene' | 'robot-lifecycle' | 'cell-lifecycle' }[] = [
    { section: 'families', title: 'Robot families', text: 'The 12 families and their subtypes, grouped under the research robot classes, with search and filters.', progressId: 'families' },
    { section: 'factory', title: 'Digital factory', text: 'The four zones on a plan: select a zone or a piece of equipment and open its model.', progressId: 'zones' },
    { section: 'scene-graph', title: 'Scene graph', text: 'Drill down from the factory to the parts inside one robot joint, and back up.', progressId: 'scene' },
    { section: 'robot-lifecycle', title: 'Robot lifecycle', text: 'How a robot maker takes a robot from research to end of life, in 11 stages.', progressId: 'robot-lifecycle' },
    { section: 'cell-lifecycle', title: 'Robot cell lifecycle', text: 'How an integrator and end user take a robot cell from need to decommissioning, in 14 stages.', progressId: 'cell-lifecycle' },
    { section: 'applications', title: 'Applications', text: 'IFR application classes linked to industries, families, machines and roles.' },
];

function OverviewSection({ explored, onReset, go }: { explored: string[]; onReset: () => void; go: (action: MapNavAction) => void }) {
    const progress = useMemo(
        () => summariseProgress(explored, { families: getAllRobotFamilies().length, zones: getDigitalFactoryZones().length, sceneNodes: getSceneNodes().length, robotStages: getRobotLifecycle().length, cellStages: getRobotCellLifecycle().length }),
        [explored],
    );
    return (
        <div className="space-y-8">
            <section aria-labelledby="sec-overview" className="space-y-4">
                <H2 id="sec-overview">Industry Map overview</H2>
                <Intro>Start with any part of the map. Each part links to the others, and your place is shown in the location line above.</Intro>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {SECTION_CARDS.map((c) => {
                        const row = progress.rows.find((r) => r.id === c.progressId);
                        return (
                            <div key={c.section} className="card p-4 flex flex-col gap-2 min-w-0">
                                <h3 className="font-bold text-[16px]">{c.title}</h3>
                                <p className="text-muted text-[13px] flex-1">{c.text}</p>
                                {row && (
                                    <p className="text-[13px]">
                                        {row.done} of {row.total} opened
                                    </p>
                                )}
                                <button type="button" className="btn btn-sm btn-primary self-start" onClick={() => go({ type: 'section', section: c.section })}>
                                    Open {c.title.toLowerCase()}
                                </button>
                            </div>
                        );
                    })}
                </div>
                <div className="card p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-bold text-[15px]">Explored so far</h3>
                        <span className="text-[13px]">
                            {progress.done} of {progress.total} items ({progress.percent}%)
                        </span>
                    </div>
                    <ProgressIndicator value={progress.percent} label="Industry Map items opened" />
                    <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-[13px] text-muted">
                        {progress.rows.map((r) => (
                            <li key={r.id}>
                                {r.label}: {r.done} of {r.total}
                            </li>
                        ))}
                    </ul>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-muted text-[12px]">Kept in this browser only. It is a record of what you opened, not a score, and it does not reach the Dashboard or My Progress yet.</p>
                        <button type="button" className="btn btn-sm self-start" disabled={progress.done === 0} onClick={onReset}>
                            Clear record
                        </button>
                    </div>
                </div>
            </section>
            <IndustryProfile onOpenFamily={(id) => go({ type: 'family', familyId: id })} />
        </div>
    );
}

/* ---------------- Search ---------------- */

const KIND_LABEL: Record<ExplorerSearchResult['kind'], string> = {
    industry: 'Industry',
    family: 'Robot family',
    subtype: 'Subtype',
    classification: 'Robot type',
    zone: 'Factory zone',
    equipment: 'Equipment',
    'scene-node': 'Scene graph',
    'lifecycle-stage': 'Lifecycle stage',
    application: 'Application',
    machine: 'Machine',
    system: 'System',
};

/** The navigation action a search result opens, or null when the map has no page for it. */
function resultAction(r: ExplorerSearchResult): MapNavAction | null {
    switch (r.kind) {
        case 'family':
            return { type: 'family', familyId: r.id };
        case 'subtype':
            return r.parentId ? { type: 'subtype', familyId: r.parentId, subtype: r.id } : null;
        case 'zone':
            return { type: 'zone', zoneId: r.id };
        case 'equipment':
            return r.parentId ? { type: 'object', zoneId: r.parentId, objectId: r.id } : null;
        case 'scene-node':
            return { type: 'scene-node', nodeId: r.id };
        case 'lifecycle-stage':
            return { type: 'stage', stageId: r.id };
        case 'application':
            return { type: 'application', applicationId: r.id };
        default:
            return null;
    }
}

const SEARCHABLE_KINDS: ExplorerSearchResult['kind'][] = ['family', 'subtype', 'zone', 'equipment', 'scene-node', 'lifecycle-stage', 'application'];

function MapSearch({ go }: { go: (action: MapNavAction) => void }) {
    const [query, setQuery] = useState('');
    const [kind, setKind] = useState<ExplorerSearchResult['kind'] | 'all'>('all');
    const all = useMemo(() => searchIndustryKnowledge(query).filter((r) => SEARCHABLE_KINDS.includes(r.kind)), [query]);
    const results = all.filter((r) => kind === 'all' || r.kind === kind).slice(0, 10);
    const active = query.trim().length >= 2;
    return (
        <div className="max-w-[640px]" role="search">
            <div className="flex flex-col gap-2 sm:flex-row">
                <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search families, zones, equipment, stages, applications"
                    aria-label="Search the Industry Map"
                    className="card w-full px-3 py-2 text-[14px] min-w-0"
                />
                <select aria-label="Limit search to one kind" className="card px-3 py-2 text-[14px]" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                    <option value="all">All kinds</option>
                    {SEARCHABLE_KINDS.map((k) => (
                        <option key={k} value={k}>
                            {KIND_LABEL[k]}
                        </option>
                    ))}
                </select>
            </div>
            {active && (
                <ul className="card mt-1 divide-y divide-[var(--line)] text-[14px]" aria-label="Search results">
                    {results.length === 0 && <li className="p-3 text-muted">No matches. Try a shorter word, or set the kind to All kinds.</li>}
                    {results.map((r) => {
                        const action = resultAction(r);
                        return (
                            <li key={`${r.kind}-${r.parentId ?? ''}-${r.id}`}>
                                <button
                                    type="button"
                                    className="w-full text-left p-3 hover:bg-sunk"
                                    onClick={() => {
                                        if (!action) return;
                                        setQuery('');
                                        go(action);
                                    }}
                                >
                                    <span className="chip bg-sunk text-muted mr-2">{KIND_LABEL[r.kind]}</span>
                                    {r.name}
                                </button>
                            </li>
                        );
                    })}
                    {all.length > results.length && kind === 'all' && <li className="p-3 text-muted text-[13px]">Showing the first {results.length} of {all.length} matches. Choose a kind to narrow the list.</li>}
                </ul>
            )}
        </div>
    );
}

/* ---------------- Page ---------------- */

const SECTION_IDS = MAP_SECTIONS.map((s) => s.id) as string[];

/** Applies an incoming link such as /map?view=scene-graph&item=sg-joint-2 to the starting state. */
function applyLink(state: MapNavState, view: string | null, item: string | null): MapNavState {
    if (!view || !SECTION_IDS.includes(view)) return state;
    const section = view as MapSection;
    const base = mapNavReducer(state, { type: 'section', section });
    if (!item) return base;
    if (section === 'families' && getRobotFamilyById(item)) return mapNavReducer(base, { type: 'family', familyId: item });
    if (section === 'factory') {
        if (getDigitalFactoryZones().some((z) => z.id === item)) return mapNavReducer(base, { type: 'zone', zoneId: item });
        const object = getFactoryObject(item);
        if (object) return mapNavReducer(base, { type: 'object', zoneId: object.zoneId, objectId: object.id });
        const fnode = FACTORY_NODES.find((n) => n.id === item);
        if (fnode) return mapNavReducer(base, { type: 'factory-node', nodeId: fnode.id, zoneId: fnode.zoneId });
    }
    if (section === 'scene-graph' && getSceneNode(item)) return mapNavReducer(base, { type: 'scene-node', nodeId: item });
    if ((section === 'robot-lifecycle' || section === 'cell-lifecycle') && getLifecycleStageById(item)) return mapNavReducer(base, { type: 'stage', stageId: item });
    return base;
}

type ShellAction = MapNavAction | { type: 'restore'; state: MapNavState };
const shellReducer = (state: MapNavState, action: ShellAction): MapNavState => (action.type === 'restore' ? action.state : mapNavReducer(state, action));

export function IndustryMapExplorer() {
    const robotStages = getRobotLifecycle();
    const cellStages = getRobotCellLifecycle();
    const [stored, dispatch] = useReducer(shellReducer, null, () => createMapNav({ sceneRootId: getSceneRoot().id, firstRobotStageId: robotStages[0].id, firstCellStageId: cellStages[0].id }));
    const [touched, setTouched] = useState(false);
    const view = useQueryParam('view');
    const item = useQueryParam('item');
    // Until the learner navigates, an incoming link decides the starting place.
    const nav = useMemo(() => (touched ? stored : applyLink(stored, view, item)), [touched, stored, view, item]);
    const { explored, mark, reset } = useExplored();
    const { setTopic } = useModuleShell();

    const go = (action: MapNavAction) => {
        const next = mapNavReducer(nav, action);
        if (!touched) setTouched(true);
        dispatch({ type: 'restore', state: next });
        const key = visitKey(next);
        if (key) mark(key);
    };

    const crumbs = getBreadcrumbs(nav, {
        family: (id) => getRobotFamilyById(id)?.name ?? id,
        zone: (id) => getDigitalFactoryZones().find((z) => z.id === id)?.name ?? id,
        object: (id) => getFactoryObject(id)?.object ?? id,
        scenePath: (id) => getScenePath(id).map((n) => ({ id: n.id, name: n.name })),
        stage: (id) => getLifecycleStageById(id)?.name ?? id,
        application: (id) => getIndustrialApplications().find((a) => a.id === id)?.name ?? id,
    });
    // In the 3D factory the AI Tutor follows the selected item.
    const [factoryTopic, setFactoryTopic] = useState<string | null>(null);
    const topic = nav.section === 'factory' && factoryTopic ? factoryTopic : crumbs.length > 1 ? crumbs[crumbs.length - 1].label : null;
    useEffect(() => {
        setTopic(topic);
        return () => setTopic(null);
    }, [topic, setTopic]);

    const applicationId = nav.applicationId ?? getIndustrialApplications()[0].id;

    return (
        <div className="space-y-6">
            <header className="space-y-3">
                <div className="flex items-center gap-3">
                    <Glyph e="nav-map" size={44} tile />
                    <h1 className="text-[28px] font-extrabold leading-tight">Industry Map</h1>
                </div>
                <p className="text-muted text-[15px] max-w-[880px]">
                    How the robotics industry fits together: the 12 robot families, the four-zone digital factory and its equipment, and the two separate lifecycles of a robot and of a robot
                    cell.
                </p>
                <EvidenceLegend />
                <MapSearch go={go} />
            </header>

            <nav aria-label="Industry Map sections" className="overflow-x-auto">
                <div role="tablist" className="flex gap-2 min-w-max pb-1">
                    {MAP_SECTIONS.map((s) => (
                        <button key={s.id} type="button" role="tab" aria-selected={nav.section === s.id} onClick={() => go({ type: 'section', section: s.id })} className={`btn btn-sm ${nav.section === s.id ? 'btn-primary' : ''}`}>
                            {s.label}
                        </button>
                    ))}
                </div>
            </nav>

            <MapCrumbs crumbs={crumbs} go={go} />

            <div role="tabpanel" aria-label={MAP_SECTIONS.find((s) => s.id === nav.section)!.label}>
                {nav.section === 'overview' && <OverviewSection explored={explored} onReset={reset} go={go} />}
                {nav.section === 'families' && (
                    <FamiliesExplorer
                        familyId={nav.familyId}
                        subtype={nav.subtype}
                        onOpenFamily={(familyId) => go({ type: 'family', familyId })}
                        onOpenSubtype={(familyId, subtype) => go({ type: 'subtype', familyId, subtype })}
                        onOpenZone={(zoneId) => go({ type: 'zone', zoneId })}
                        onShowIn3D={(fid) => go({ type: 'factory-node', nodeId: fid, zoneId: FACTORY_NODES.find((n) => n.id === fid)?.zoneId ?? null })}
                    />
                )}
                {nav.section === 'factory' && (
                    <FactoryExplorer
                        zoneId={nav.zoneId}
                        objectId={nav.objectId}
                        factoryNodeId={nav.factoryNodeId}
                        onTopic={setFactoryTopic}
                        onZone={(zoneId) => go({ type: 'zone', zoneId })}
                        onObject={(zoneId, objectId) => go({ type: 'object', zoneId, objectId })}
                        onOpenSceneNode={(nodeId) => go({ type: 'scene-node', nodeId })}
                    />
                )}
                {nav.section === 'scene-graph' && (
                    <SceneGraphExplorer
                        nodeId={nav.sceneNodeId}
                        onOpenNode={(nodeId) => go({ type: 'scene-node', nodeId })}
                        onOpenObject={(zoneId, objectId) => go({ type: 'object', zoneId, objectId })}
                        factoryNodeId={SCENE_GRAPH_TO_FACTORY[nav.sceneNodeId] ?? null}
                        onShowIn3D={(fid) => go({ type: 'factory-node', nodeId: fid, zoneId: FACTORY_NODES.find((n) => n.id === fid)?.zoneId ?? null })}
                    />
                )}
                {nav.section === 'robot-lifecycle' && (
                    <LifecycleExplorer
                        id="sec-robot-lc"
                        title="Robot product lifecycle"
                        owner="Robot and component makers (OEM)."
                        intro="The 11 stages a robot goes through at its maker, from research to end of life (research §6.0.1). It is linked to the robot cell lifecycle but is a separate sequence."
                        stages={robotStages}
                        stageId={nav.robotStageId}
                        explored={explored}
                        onOpenStage={(stageId) => go({ type: 'stage', stageId })}
                    />
                )}
                {nav.section === 'cell-lifecycle' && (
                    <LifecycleExplorer
                        id="sec-cell-lc"
                        title="Robot cell (application) lifecycle"
                        owner="Integrators and end users."
                        intro="The 14 stages of a robot cell, from the business case through design, programming, virtual commissioning, safety design, FAT, SAT and ramp-up to operation, improvement and redeployment (research §1). Delivery detail comes from the integrator project table (§6.1) and operations from the cell lifecycle table (§6.0.2). The research notes this is where most jobs sit."
                        stages={cellStages}
                        stageId={nav.cellStageId}
                        explored={explored}
                        onOpenStage={(stageId) => go({ type: 'stage', stageId })}
                        onShowIn3D={(fid) => go({ type: 'factory-node', nodeId: fid, zoneId: FACTORY_NODES.find((n) => n.id === fid)?.zoneId ?? null })}
                    />
                )}
                {nav.section === 'applications' && <ApplicationsSection appId={applicationId} setAppId={(id) => go({ type: 'application', applicationId: id })} onOpenFamily={(id) => go({ type: 'family', familyId: id })} />}
                {nav.section === 'related' && <RelatedSection />}
            </div>
        </div>
    );
}
