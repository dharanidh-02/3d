'use client';

/**
 * Product Teardowns: the robot model library.
 *
 *   all twelve robot families  ->  the models of one family  ->  the engineering workspace
 *
 * The address keeps the place (?family=&robot=&mode=&component=&industry=&group=), so Industry Map,
 * Parts Explorer and the browser history can open any family, robot, mode or component directly.
 */

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { INDUSTRIES } from '../../knowledge/industries/data';
import { ROBOT_FAMILIES as MAP_FAMILIES } from '../../industry-map/data/robotFamilies';
import { useModuleShell } from '../../ui/ModuleShell';
import { familiesForIndustry, familiesForIndustryMapFamily, getFamilies, getFamily, getModel, modelsByFamily, modelsForIndustry, ROBOT_MODELS } from '../catalogue';
import type { RobotFamily, RobotModelDef } from '../types';
import { RobotStill, RobotThumbnailer } from './robotThumbs';
import type { WorkspaceMode } from './Workspace';

const Workspace = dynamic(() => import('./Workspace').then((m) => m.Workspace), {
    ssr: false,
    loading: () => (
        <div className="rounded-sm grid place-items-center h-[480px] lg:h-[calc(100dvh-12.75rem)] text-[14px]" style={{ background: 'rgb(30,31,34)', color: 'rgb(152,158,166)' }} role="status">
            Loading the engineering workspace
        </div>
    ),
});

const ModelPreview = dynamic(() => import('./ModelPreview').then((m) => m.ModelPreview), { ssr: false, loading: () => <div className="h-full w-full bg-sunk animate-pulse" /> });

/* ---------------- Address state ---------------- */

interface Place {
    family: string | null;
    robot: string | null;
    mode: string | null;
    component: string | null;
    industry: string | null;
    group: string | null;
}

const EMPTY: Place = { family: null, robot: null, mode: null, component: null, industry: null, group: null };
let cachedSearch = '';
let cachedPlace: Place = EMPTY;

function readPlace(): Place {
    const s = window.location.search;
    if (s !== cachedSearch) {
        cachedSearch = s;
        const q = new URLSearchParams(s);
        cachedPlace = { family: q.get('family'), robot: q.get('robot'), mode: q.get('mode'), component: q.get('component'), industry: q.get('industry'), group: q.get('group') };
    }
    return cachedPlace;
}

const placeListeners = new Set<() => void>();
function subscribePlace(fn: () => void) {
    placeListeners.add(fn);
    window.addEventListener('popstate', fn);
    return () => {
        placeListeners.delete(fn);
        window.removeEventListener('popstate', fn);
    };
}

/** Writes the place to the address. push adds a history entry (moving between screens); replace does not (mode, component). */
function writePlace(next: Partial<Place>, how: 'push' | 'replace') {
    const cur = readPlace();
    const p = { ...cur, ...next };
    const q = new URLSearchParams();
    for (const k of ['family', 'robot', 'mode', 'component', 'industry', 'group'] as const) if (p[k]) q.set(k, p[k] as string);
    const url = `${window.location.pathname}${q.toString() ? `?${q}` : ''}`;
    if (how === 'push') window.history.pushState(window.history.state, '', url);
    else window.history.replaceState(window.history.state, '', url);
    placeListeners.forEach((l) => l());
}

function usePlace(): Place {
    return useSyncExternalStore(subscribePlace, readPlace, () => EMPTY);
}

/* ---------------- Library ---------------- */

export function RobotLibrary() {
    const place = usePlace();
    const { setTopic } = useModuleShell();
    const model = getModel(place.robot);
    const family = getFamily(place.family) ?? (model ? getFamily(model.familyId) : undefined);
    const industry = INDUSTRIES.find((i) => i.id === place.industry) ?? null;
    const group = MAP_FAMILIES.find((f) => f.id === place.group) ?? null;

    useEffect(() => {
        setTopic(model ? `${model.name} (${family?.name ?? ''})` : family ? family.name : null);
    }, [model, family, setTopic]);

    const openFamily = useCallback((id: string | null) => writePlace({ family: id, robot: null, mode: null, component: null }, 'push'), []);
    const openRobot = useCallback((m: RobotModelDef) => writePlace({ family: m.familyId, robot: m.id, mode: null, component: null }, 'push'), []);
    const closeRobot = useCallback(() => writePlace({ robot: null, mode: null, component: null }, 'push'), []);
    const setMode = useCallback((mode: WorkspaceMode) => writePlace({ mode }, 'replace'), []);
    const setComponent = useCallback((component: string | null) => writePlace({ component }, 'replace'), []);
    const clearFilter = useCallback(() => writePlace({ industry: null, group: null }, 'push'), []);

    if (model) {
        return <Workspace key={model.id} model={model} family={family!} mode={(place.mode as WorkspaceMode) ?? 'explore'} componentId={place.component} onMode={setMode} onComponent={setComponent} onBack={closeRobot} industryName={industry?.name ?? null} />;
    }

    return (
        <div className="space-y-5">
            <RobotThumbnailer />
            <header className="flex flex-wrap items-end gap-3">
                <div className="min-w-0 flex-1">
                    <h1 className="text-[26px] font-extrabold leading-tight">Product Teardowns</h1>
                    <p className="text-[15px] text-muted max-w-3xl">Twelve robot families, each with engineering models you can learn, take apart, assemble, operate, repair and customise. Every model is generic and platform-created: no manufacturer products. Detailed engineering models cover the robots the research describes in depth; educational overview models cover the families it only names, and every mode works on both.</p>
                </div>
                <span className="chip bg-sunk text-muted">
                    {ROBOT_FAMILIES_COUNT} families · {ROBOT_MODELS.length} models
                </span>
            </header>
            {(industry || group) && (
                <div className="card p-3 flex flex-wrap items-center gap-3" role="status">
                    <span className="text-[14px]">
                        From Industry Map: models used in <strong>{industry?.name ?? 'all industries'}</strong>
                        {group ? (
                            <>
                                {' '}
                                within <strong>{group.name}</strong>
                            </>
                        ) : null}
                        .
                    </span>
                    <span className="flex-1" />
                    <Link href="/map" className="btn btn-sm">
                        Back to Industry Map
                    </Link>
                    <button type="button" className="btn btn-sm" onClick={clearFilter}>
                        Show all families
                    </button>
                </div>
            )}
            {family ? <FamilyModels family={family} industryId={industry?.id ?? null} groupId={group?.id ?? null} onBack={() => openFamily(null)} onOpen={openRobot} /> : <Catalogue industryId={industry?.id ?? null} groupId={group?.id ?? null} onOpenFamily={(f) => openFamily(f.id)} onOpenRobot={openRobot} />}
        </div>
    );
}

const ROBOT_FAMILIES_COUNT = getFamilies().length;

/* ---------------- Catalogue: search and filters ---------------- */

const ROBOT_TYPES = [...new Set(ROBOT_MODELS.map((m) => m.robotType))].sort((a, b) => a.localeCompare(b));
const DETAIL_LABEL: Record<RobotModelDef['detail'], string> = { detailed: 'Detailed engineering model', overview: 'Educational overview model' };

function Catalogue({ industryId, groupId, onOpenFamily, onOpenRobot }: { industryId: string | null; groupId: string | null; onOpenFamily: (f: RobotFamily) => void; onOpenRobot: (m: RobotModelDef) => void }) {
    const [q, setQ] = useState('');
    const [fam, setFam] = useState('');
    const [type, setType] = useState('');
    const [detail, setDetail] = useState('');
    const filtering = !!(q.trim() || fam || type || detail);
    const results = useMemo(() => {
        const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
        return ROBOT_MODELS.filter((m) => {
            if (fam && m.familyId !== fam) return false;
            if (type && m.robotType !== type) return false;
            if (detail && m.detail !== detail) return false;
            if (!words.length) return true;
            const f = getFamily(m.familyId);
            const hay = [m.name, m.genericLabel, m.robotType, m.description, f?.name ?? '', ...m.applications, ...m.components.map((c) => c.name)].join(' ').toLowerCase();
            return words.every((w) => hay.includes(w));
        });
    }, [q, fam, type, detail]);
    const field = 'h-9 rounded-sm border border-line bg-surface px-2 text-[14px] min-w-0';
    return (
        <div className="space-y-4">
            <form role="search" aria-label="Search robot models" className="card p-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto] items-end" onSubmit={(e) => e.preventDefault()}>
                <label className="grid gap-1 text-[12px] font-semibold text-muted">
                    Search
                    <input type="search" className={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Robot, application or component" />
                </label>
                <label className="grid gap-1 text-[12px] font-semibold text-muted">
                    Family
                    <select className={field} value={fam} onChange={(e) => setFam(e.target.value)}>
                        <option value="">All families</option>
                        {getFamilies().map((f) => (
                            <option key={f.id} value={f.id}>
                                {f.number}. {f.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="grid gap-1 text-[12px] font-semibold text-muted">
                    Robot type
                    <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
                        <option value="">All robot types</option>
                        {ROBOT_TYPES.map((t) => (
                            <option key={t} value={t}>
                                {t}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="grid gap-1 text-[12px] font-semibold text-muted">
                    Model detail
                    <select className={field} value={detail} onChange={(e) => setDetail(e.target.value)}>
                        <option value="">All models</option>
                        <option value="detailed">{DETAIL_LABEL.detailed}</option>
                        <option value="overview">{DETAIL_LABEL.overview}</option>
                    </select>
                </label>
                <button type="button" className="btn btn-sm h-9" disabled={!filtering} onClick={() => { setQ(''); setFam(''); setType(''); setDetail(''); }}>
                    Clear
                </button>
            </form>
            {filtering ? (
                <section aria-label="Matching robot models" className="space-y-3">
                    <h2 className="text-[16px] font-bold" role="status">
                        {results.length} matching {results.length === 1 ? 'model' : 'models'}
                    </h2>
                    {results.length === 0 ? (
                        <p className="card p-4 text-muted">No robot model matches. Try fewer words or clear a filter.</p>
                    ) : (
                        <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                            {results.map((m) => (
                                <li key={m.id}>
                                    <ModelCard model={m} family={getFamily(m.familyId)!} onOpen={() => onOpenRobot(m)} />
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            ) : (
                <FamilyGrid industryId={industryId} groupId={groupId} onOpen={onOpenFamily} />
            )}
        </div>
    );
}

/* ---------------- Families ---------------- */

function FamilyGrid({ industryId, groupId, onOpen }: { industryId: string | null; groupId: string | null; onOpen: (f: RobotFamily) => void }) {
    const fams = useMemo(() => {
        let list = getFamilies();
        if (industryId) {
            const ids = new Set(familiesForIndustry(industryId).map((f) => f.id));
            list = list.filter((f) => ids.has(f.id));
        }
        if (groupId) {
            const ids = new Set(familiesForIndustryMapFamily(groupId).map((f) => f.id));
            list = list.filter((f) => ids.has(f.id));
        }
        return list;
    }, [industryId, groupId]);
    if (fams.length === 0) return <p className="card p-4 text-muted">No robot model in the library is used in this industry and family yet.</p>;
    return (
        <section aria-label="Robot families">
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {fams.map((f) => {
                    const models = industryId ? modelsForIndustry(industryId, { familyId: f.id }) : modelsByFamily(f.id);
                    const lead = models[0];
                    return (
                        <li key={f.id}>
                            <button type="button" onClick={() => onOpen(f)} className="card card-hover w-full text-left overflow-hidden flex flex-col h-full">
                                {lead && <RobotStill id={lead.id} name={lead.name} className="aspect-[4/3] w-full border-b border-line bg-linear-to-b from-surface to-sunk" />}
                                <span className="p-4 flex flex-col gap-1.5 flex-1">
                                    <span className="flex items-center gap-2">
                                        <span className="text-muted text-[12px] font-semibold">Family {f.number}</span>
                                        <span className={`chip text-[11px] ${f.coverage === 'research-detailed' ? 'bg-good-soft text-good' : 'bg-sunk text-muted'}`}>{f.coverage === 'research-detailed' ? 'Researched in depth' : 'Overview'}</span>
                                    </span>
                                    <span className="font-bold text-[17px] leading-tight">{f.name}</span>
                                    <span className="text-[13.5px] text-muted line-clamp-3">{f.definition.text}</span>
                                    <span className="mt-auto pt-1 text-[13px] font-semibold text-accent">
                                        {models.length} {models.length === 1 ? 'model' : 'models'}
                                    </span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

/* ---------------- Models of one family ---------------- */

function FamilyModels({ family, industryId, groupId, onBack, onOpen }: { family: RobotFamily; industryId: string | null; groupId: string | null; onBack: () => void; onOpen: (m: RobotModelDef) => void }) {
    const models = industryId ? modelsForIndustry(industryId, { familyId: family.id, industryMapFamilyId: groupId ?? undefined }) : modelsByFamily(family.id);
    const list = models.length ? models : modelsByFamily(family.id);
    return (
        <section aria-label={`${family.name} models`} className="space-y-4">
            <div className="flex flex-wrap items-start gap-3">
                <button type="button" className="btn btn-sm" onClick={onBack}>
                    All families
                </button>
                <div className="min-w-0 flex-1">
                    <div className="text-muted text-[12px] font-semibold">
                        Family {family.number} · {family.coverage === 'research-detailed' ? 'Researched in depth' : 'Overview in the research'}
                    </div>
                    <h2 className="text-[22px] font-extrabold leading-tight">{family.name}</h2>
                    <p className="text-[14.5px] max-w-4xl">{family.definition.text}</p>
                    <p className="text-[13px] text-muted max-w-4xl mt-1">{family.coverageNote}</p>
                </div>
            </div>
            <dl className="grid gap-3 sm:grid-cols-3 text-[13.5px]">
                <div className="card p-3">
                    <dt className="text-muted text-[12px] font-semibold">Architecture</dt>
                    <dd>{family.architecture.text}</dd>
                </div>
                <div className="card p-3">
                    <dt className="text-muted text-[12px] font-semibold">Degrees of freedom</dt>
                    <dd>{family.typicalDof.text}</dd>
                </div>
                <div className="card p-3">
                    <dt className="text-muted text-[12px] font-semibold">Typical applications</dt>
                    <dd>{family.typicalApplications.text}</dd>
                </div>
            </dl>
            <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                {list.map((m) => (
                    <li key={m.id}>
                        <ModelCard model={m} family={family} onOpen={() => onOpen(m)} />
                    </li>
                ))}
            </ul>
        </section>
    );
}

function ModelCard({ model, family, onOpen }: { model: RobotModelDef; family: RobotFamily; onOpen: () => void }) {
    const [live, setLive] = useState(false);
    return (
        <article className="card overflow-hidden flex flex-col h-full">
            <div className="relative aspect-[16/10] border-b border-line bg-linear-to-b from-surface to-sunk">
                {live ? <ModelPreview model={model} /> : <RobotStill id={model.id} name={model.name} className="absolute inset-0" />}
                <button type="button" className="chip absolute right-2 top-2 bg-surface/90 text-[11px]" onClick={() => setLive(!live)} aria-pressed={live}>
                    {live ? 'Still image' : 'Rotate in 3D'}
                </button>
                <span className="absolute left-2 top-2 flex flex-col items-start gap-1">
                    <span className="chip bg-surface/90 text-muted text-[11px]" title={model.provenanceNote}>
                        {model.provenance}
                    </span>
                    <span className={`chip text-[11px] ${model.detail === 'detailed' ? 'bg-good-soft text-good' : 'bg-surface/90 text-muted'}`} title={model.detail === 'detailed' ? 'Full interactive engineering model of a robot the research covers in depth' : 'Simpler educational model of a family the research only names; every mode still works'}>
                        {DETAIL_LABEL[model.detail]}
                    </span>
                </span>
            </div>
            <div className="p-4 flex flex-col gap-2 flex-1">
                <div>
                    <div className="text-muted text-[12px] font-semibold">
                        {family.name} · {model.robotType}
                    </div>
                    <h3 className="font-bold text-[18px] leading-tight">{model.name}</h3>
                    <p className="text-[12.5px] text-muted">{model.genericLabel}</p>
                </div>
                <p className="text-[14px]">{model.description}</p>
                <div className="grid gap-2 sm:grid-cols-2 text-[13px]">
                    <div>
                        <div className="text-muted text-[12px] font-semibold">Applications</div>
                        <ul className="list-disc pl-4">
                            {model.applications.map((a) => (
                                <li key={a}>{a}</li>
                            ))}
                        </ul>
                    </div>
                    <div>
                        <div className="text-muted text-[12px] font-semibold">Characteristics</div>
                        <ul className="list-disc pl-4">
                            {model.characteristics.map((a) => (
                                <li key={a}>{a}</li>
                            ))}
                        </ul>
                    </div>
                </div>
                <div className="mt-auto pt-2 flex flex-wrap items-center gap-2">
                    <button type="button" className="btn btn-primary" onClick={onOpen}>
                        Open Robot
                    </button>
                    <span className="text-[12px] text-muted">
                        {model.components.filter((c) => c.category !== 'assembly').length} components · {model.joints.length} joints · {model.repairs.length} repair cases
                    </span>
                </div>
            </div>
        </article>
    );
}
