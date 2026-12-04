'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../../knowledge/relationships/graph';
import type { ComponentFamily } from '../../../knowledge/schemas/types';
import { DASHBOARD_MODULES } from '../../../dashboard/registry';
import { Block, Chips, EvidenceChip, EvidenceLegend, PracticeSimulationChip, Sources } from '../../../ui/evidence';
import { useQueryParam } from '../../../ui/deepLink';
import { getModel, teardownHref } from '../../../robot-library/catalogue';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../relationships/engine';
import { COMPONENT_TYPE_LABEL, type ComponentType } from '../classification';
import { CONNECTION_TYPE_LABEL, findConnectionPath, type ConnectionType } from '../connections';
import { getComponentDetail, type ComponentDetail, type FailureEvidence } from '../detail';
import { locateInRobot, robotLocations, robotNames } from '../locate';
import { getPartModel } from '../partModels';
import { filterCatalogue, getCatalogueCards, getCatalogueCounts, hasActiveFilters, type CatalogueFilters, type ComponentCard } from '../search';
import { PartPreview, Thumbnailer } from './thumbnails';

// The viewer brings in the 3D engine, so it loads only when a component is opened.
const PartViewer = dynamic(() => import('./PartViewer').then((m) => m.PartViewer), {
    ssr: false,
    loading: () => <div className="h-full min-h-[300px] bg-sunk rounded-sm grid place-items-center text-muted text-[14px]">Loading 3D model</div>,
});

const pe = DEFAULT_PARTS_EXPLORER_DATASET;
const kd = DEFAULT_KNOWLEDGE_DATASET;

const FAILURE_LABEL: Record<FailureEvidence, string> = {
    'verified-failure-knowledge': 'Verified failure knowledge',
    'general-engineering': 'General engineering',
    'proposed-educational-scenario': 'Proposed educational scenario',
};
const FAILURE_TONE: Record<FailureEvidence, string> = {
    'verified-failure-knowledge': 'bg-good-soft text-good',
    'general-engineering': 'bg-sunk text-muted',
    'proposed-educational-scenario': 'bg-warn-soft text-warn',
};

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="py-4 border-b border-line last:border-b-0">
            <h3 className="font-bold text-[15px] mb-2">{title}</h3>
            {children}
        </section>
    );
}

function BulletList({ items }: { items: string[] }) {
    return (
        <ul className="list-disc pl-5 text-[14px] space-y-0.5">
            {items.map((i) => (
                <li key={i}>{i}</li>
            ))}
        </ul>
    );
}

/** Height that fills the rest of the scrolling page area on large screens, so the page itself does not scroll. */
function useFitHeight() {
    const ref = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState<number | null>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        let scroller: HTMLElement | null = el.parentElement;
        while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
        const measure = () => {
            if (window.innerWidth < 1024) return setHeight(null);
            const boxTop = scroller ? scroller.getBoundingClientRect().top : 0;
            const top = el.getBoundingClientRect().top - boxTop + (scroller ? scroller.scrollTop : window.scrollY);
            const room = (scroller ? scroller.clientHeight : window.innerHeight) - top - 16;
            setHeight(Math.max(560, Math.round(room)));
        };
        const raf = requestAnimationFrame(measure);
        window.addEventListener('resize', measure);
        const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        if (scroller) ro?.observe(scroller);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', measure);
            ro?.disconnect();
        };
    }, []);
    return { ref, height };
}

/* ---------------- Connection explorer ---------------- */

function ConnectionExplorer({ detail, onOpen }: { detail: ComponentDetail; onOpen: (id: string) => void }) {
    const [target, setTarget] = useState('');
    const path = useMemo(() => (target ? findConnectionPath(detail.component.id, target) : []), [detail.component.id, target]);
    const types = [...new Set(detail.connections.map((c) => c.type))] as ConnectionType[];
    return (
        <div className="space-y-3">
            <p className="text-muted text-[13px]">Which components are connected comes from the component records. The kind of connection is inferred from what each component does.</p>
            {types.map((t) => (
                <div key={t}>
                    <div className="flex items-center gap-2 text-[13px] font-semibold">
                        {CONNECTION_TYPE_LABEL[t]} <EvidenceChip label="Inferred" />
                    </div>
                    <div className="flex flex-wrap gap-2 mt-1">
                        {detail.connections
                            .filter((c) => c.type === t)
                            .map((c) => (
                                <button key={c.toId} type="button" title={c.rule} className="chip bg-accent-soft text-accent" onClick={() => onOpen(c.toId)}>
                                    {c.toName}
                                </button>
                            ))}
                    </div>
                </div>
            ))}
            <label className="block text-[13px]">
                <span className="font-semibold">Trace a chain to another component</span>
                <select className="card mt-1 w-full px-3 py-2 text-[14px]" value={target} onChange={(e) => setTarget(e.target.value)}>
                    <option value="">Choose a component</option>
                    {getCatalogueCards()
                        .filter((c) => c.id !== detail.component.id)
                        .map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                </select>
            </label>
            {target &&
                (path.length ? (
                    <ol className="space-y-1 text-[14px]">
                        <li className="font-semibold">{detail.component.name}</li>
                        {path.map((e) => (
                            <li key={`${e.fromId}-${e.toId}`} className="pl-3 border-l-2 border-line">
                                <span className="text-muted text-[12px]">{CONNECTION_TYPE_LABEL[e.type]}: </span>
                                <button type="button" className="text-accent underline" onClick={() => onOpen(e.toId)}>
                                    {e.toName}
                                </button>
                            </li>
                        ))}
                    </ol>
                ) : (
                    <p className="text-muted text-[14px]">No chain of recorded connections links these two components.</p>
                ))}
        </div>
    );
}

/* ---------------- Component detail: information tabs ---------------- */

type InfoTab = 'overview' | 'specs' | 'connections' | 'applications' | 'faults' | 'learning';
const INFO_TABS: { id: InfoTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'specs', label: 'Specifications' },
    { id: 'connections', label: 'Connections' },
    { id: 'applications', label: 'Applications' },
    { id: 'faults', label: 'Faults and maintenance' },
    { id: 'learning', label: 'Learning and sources' },
];

/** The robot models in Product Teardowns that contain this part, with links that select it there. */
function RobotUsage({ partId }: { partId: string }) {
    const locs = robotLocations(partId);
    if (!locs.length) return null;
    return (
        <Section title="In Product Teardowns robots">
            <ul className="text-[14px] space-y-1">
                {locs.map((l) => (
                    <li key={`${l.productId}-${l.nodeId}`}>
                        <Link href={l.href} className="text-accent underline">
                            {l.productName}
                        </Link>
                        <span className="text-muted">: {l.componentName}</span>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

function OverviewTab({ d }: { d: ComponentDetail }) {
    return (
        <>
            <Section title="1. Overview">
                <p className="text-[14px]">{d.overview}</p>
            </Section>
            <RobotUsage partId={d.component.id} />
            <Section title="2. Engineering purpose">
                <p className="text-[14px]">{d.engineeringPurpose.why}</p>
                {d.engineeringPurpose.functions.length > 0 && (
                    <div className="mt-2">
                        <BulletList items={d.engineeringPurpose.functions} />
                    </div>
                )}
            </Section>
            <Section title="3. Working principle">
                <p className="text-[14px]">{d.workingPrinciple.mechanism}</p>
                {d.workingPrinciple.internalOperation && <p className="text-[14px] mt-1">{d.workingPrinciple.internalOperation}</p>}
                {d.workingPrinciple.principles.length > 0 && (
                    <div className="mt-2">
                        <Chips items={d.workingPrinciple.principles} />
                    </div>
                )}
            </Section>
            {d.internalParts.length > 0 && (
                <Section title="4. Internal construction">
                    <ul className="space-y-2 text-[14px]">
                        {d.internalParts.map((p) => (
                            <li key={p.id}>
                                <span className="font-semibold">{p.name}.</span> {p.function} <span className="text-muted">Location: {p.location}</span>
                            </li>
                        ))}
                    </ul>
                    {d.internalParts[0].designVariabilityNote && <p className="text-[13px] card bg-warn-soft p-2 mt-2">{d.internalParts[0].designVariabilityNote}</p>}
                </Section>
            )}
            {(d.inputs.length > 0 || d.outputs.length > 0) && (
                <Section title="5. Inputs and outputs">
                    <div className="grid gap-3 sm:grid-cols-2">
                        {d.inputs.length > 0 && (
                            <div>
                                <div className="text-[13px] font-semibold mb-1">Inputs</div>
                                <BulletList items={d.inputs} />
                            </div>
                        )}
                        {d.outputs.length > 0 && (
                            <div>
                                <div className="text-[13px] font-semibold mb-1">Outputs</div>
                                <BulletList items={d.outputs} />
                            </div>
                        )}
                    </div>
                </Section>
            )}
        </>
    );
}

function SpecsTab({ d }: { d: ComponentDetail }) {
    const spec = d.specifications;
    if (!(spec.rows.length > 0 || spec.unverified.length > 0 || d.operatingParameters.length > 0)) return <p className="text-muted text-[14px] py-4">No specifications are recorded for this component.</p>;
    return (
        <Section title="6. Technical specifications">
            {spec.rows.length > 0 && (
                <div className="overflow-x-auto">
                    <table className="w-full text-[14px] min-w-[480px]">
                        <thead>
                            <tr className="text-left text-muted text-[12px]">
                                <th className="py-2 pr-3">Parameter</th>
                                <th className="py-2 pr-3">Value or range</th>
                                <th className="py-2 pr-3">Unit</th>
                                <th className="py-2">Evidence</th>
                            </tr>
                        </thead>
                        <tbody>
                            {spec.rows.map((r) => (
                                <tr key={r.key} className="border-t border-line align-top">
                                    <td className="py-2 pr-3 font-semibold">{r.name}</td>
                                    <td className="py-2 pr-3">{r.value}</td>
                                    <td className="py-2 pr-3">{r.unit ?? ''}</td>
                                    <td className="py-2">
                                        <span className="inline-flex flex-wrap gap-1">
                                            <EvidenceChip label={r.evidence} />
                                            {r.practiceSimulation && <PracticeSimulationChip />}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {d.operatingParameters.length > 0 && (
                <div className="mt-3">
                    <div className="text-[13px] font-semibold mb-1">Operating parameters to watch</div>
                    <Chips items={d.operatingParameters} />
                </div>
            )}
            {spec.unverified.length > 0 && (
                <p className="text-[13px] card bg-sunk p-2 mt-3">
                    {spec.unverified.map((u) => u.name).join(', ')}: {spec.unverified[0].statement}
                </p>
            )}
        </Section>
    );
}

function ConnectionsTab({ d, onOpen }: { d: ComponentDetail; onOpen: (id: string) => void }) {
    if (!(d.connections.length > 0 || d.interfaces.length > 0)) return <p className="text-muted text-[14px] py-4">No connections are recorded for this component.</p>;
    return (
        <>
            <Section title="7. Connections and interfaces">
                {d.interfaces.length > 0 && (
                    <div className="mb-3">
                        <div className="text-[13px] font-semibold mb-1">Interfaces</div>
                        <Chips items={d.interfaces} />
                    </div>
                )}
                {d.connections.length > 0 && <ConnectionExplorer key={d.component.id} detail={d} onOpen={onOpen} />}
            </Section>
            {d.connections.length > 0 && (
                <Section title="14. Related components">
                    <div className="flex flex-wrap gap-2">
                        {d.connections.map((c) => (
                            <button key={c.toId} type="button" className="chip bg-accent-soft text-accent" onClick={() => onOpen(c.toId)}>
                                {c.toName}
                            </button>
                        ))}
                    </div>
                </Section>
            )}
        </>
    );
}

function ApplicationsTab({ d }: { d: ComponentDetail }) {
    return (
        <>
            {d.applications.length > 0 && (
                <Section title="8. Applications">
                    <BulletList items={d.applications} />
                </Section>
            )}
            {(d.advantages.length > 0 || d.limitations.length > 0) && (
                <Section title="9. Advantages and limitations">
                    <div className="grid gap-3 sm:grid-cols-2">
                        {d.advantages.length > 0 && (
                            <div>
                                <div className="text-[13px] font-semibold mb-1">Advantages</div>
                                <BulletList items={d.advantages} />
                            </div>
                        )}
                        {d.limitations.length > 0 && (
                            <div>
                                <div className="text-[13px] font-semibold mb-1">Limitations</div>
                                <BulletList items={d.limitations} />
                            </div>
                        )}
                    </div>
                </Section>
            )}
            {d.machines.length > 0 && (
                <Section title="15. Related machines">
                    <Chips items={d.machines.map((m) => `${m.id} ${m.name}`)} />
                    <Block title="Subsystems">
                        <Chips items={d.subsystems.map((s) => s.name)} />
                    </Block>
                    <Block title="Industries and robot families">
                        <Chips items={[...d.industries.map((i) => i.name), ...d.robotFamilies.map((f) => f.name)]} />
                    </Block>
                </Section>
            )}
            {d.applications.length === 0 && d.advantages.length === 0 && d.limitations.length === 0 && d.machines.length === 0 && <p className="text-muted text-[14px] py-4">No applications are recorded for this component.</p>}
        </>
    );
}

function FaultsTab({ d }: { d: ComponentDetail }) {
    return (
        <>
            {d.troubleshooting.length > 0 && (
                <Section title="10–11. Failure modes and troubleshooting">
                    <div className="space-y-2">
                        {d.troubleshooting.map((t) => (
                            <details key={t.failureId} className="card bg-sunk p-3">
                                <summary className="cursor-pointer text-[14px]">
                                    <span className="font-semibold mr-2">{t.name}</span>
                                    <span className={`chip ${FAILURE_TONE[t.evidence]}`}>{FAILURE_LABEL[t.evidence]}</span>
                                </summary>
                                <div className="mt-2 space-y-2 text-[14px]">
                                    <p>{t.description}</p>
                                    {t.symptoms.length > 0 && (
                                        <p>
                                            <span className="font-semibold">Symptoms:</span> {t.symptoms.join('; ')}
                                        </p>
                                    )}
                                    {t.possibleCauses.length > 0 && (
                                        <p>
                                            <span className="font-semibold">Possible causes:</span> {t.possibleCauses.join('; ')}
                                        </p>
                                    )}
                                    {t.observableParameters.length > 0 && (
                                        <p>
                                            <span className="font-semibold">What to observe:</span> {t.observableParameters.join('; ')}
                                        </p>
                                    )}
                                    {t.diagnosticProcedure.length > 0 && (
                                        <div>
                                            <span className="font-semibold">Diagnosis:</span>
                                            <ol className="list-decimal pl-5">
                                                {t.diagnosticProcedure.map((s) => (
                                                    <li key={s}>{s}</li>
                                                ))}
                                            </ol>
                                        </div>
                                    )}
                                    {t.correctiveAction && (
                                        <p>
                                            <span className="font-semibold">Corrective action:</span> {t.correctiveAction}
                                        </p>
                                    )}
                                    <p>
                                        <span className="font-semibold">Verification:</span> {t.verificationProcedure}
                                    </p>
                                    {t.safetyPrecautions.length > 0 && (
                                        <div>
                                            <span className="font-semibold">Safety precautions</span> <EvidenceChip label={t.safetyEvidence} />
                                            <BulletList items={t.safetyPrecautions} />
                                        </div>
                                    )}
                                    {(t.relatedExperimentIds.length > 0 || t.relatedScenarioIds.length > 0) && (
                                        <p className="text-muted text-[13px]">
                                            Practised in {t.relatedExperimentIds.length} lab experiment(s) and {t.relatedScenarioIds.length} industry scenario(s).
                                        </p>
                                    )}
                                    <Sources sources={t.sources} />
                                </div>
                            </details>
                        ))}
                    </div>
                </Section>
            )}
            {d.maintenance.length > 0 && (
                <Section title="12. Maintenance">
                    <BulletList items={d.maintenance} />
                </Section>
            )}
            {d.safety.items.length > 0 && (
                <Section title="13. Safety information">
                    <div className="mb-1">
                        <EvidenceChip label={d.safety.evidence} />
                    </div>
                    <BulletList items={d.safety.items} />
                </Section>
            )}
            {d.troubleshooting.length === 0 && d.maintenance.length === 0 && d.safety.items.length === 0 && <p className="text-muted text-[14px] py-4">No fault, maintenance or safety records exist for this component.</p>}
        </>
    );
}

function LearningTab({ d }: { d: ComponentDetail }) {
    const labRoutes = DASHBOARD_MODULES.filter((m) => m.href && m.progressSource.kind === 'labs' && m.progressSource.labIds.some((l) => d.learning.experiments.some((e) => e.labId === l)));
    return (
        <>
            {(d.learning.paths.length > 0 || d.learning.experiments.length > 0 || d.learning.learningObjectives.length > 0) && (
                <Section title="Related learning">
                    {d.learning.learningObjectives.length > 0 && (
                        <div className="mb-3">
                            <div className="text-[13px] font-semibold mb-1">Learning objectives</div>
                            <BulletList items={d.learning.learningObjectives} />
                        </div>
                    )}
                    {d.learning.paths.length > 0 && (
                        <div className="mb-3">
                            <div className="text-[13px] font-semibold mb-1">Learning paths and units</div>
                            <Chips items={[...d.learning.paths.map((p) => p.title), ...d.learning.modules.map((m) => m.title)]} />
                            <Link href="/paths" className="text-accent underline text-[13px] inline-block mt-2">
                                Open Learning Paths
                            </Link>
                        </div>
                    )}
                    {d.learning.experiments.length > 0 && (
                        <div className="mb-3">
                            <div className="text-[13px] font-semibold mb-1">Lab experiments</div>
                            <BulletList items={d.learning.experiments.map((e) => e.title)} />
                            <div className="flex flex-wrap gap-3 mt-2">
                                {labRoutes.map((m) => (
                                    <Link key={m.id} href={m.href!} className="text-accent underline text-[13px]">
                                        {m.name}
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                    {(d.learning.identificationActivities.length > 0 || d.learning.workingPrincipleActivities.length > 0 || d.learning.troubleshootingExercises.length > 0 || d.learning.assessments.length > 0) && (
                        <p className="text-muted text-[13px]">
                            {d.learning.identificationActivities.length} identification activities, {d.learning.workingPrincipleActivities.length} working-principle activities, {d.learning.troubleshootingExercises.length}{' '}
                            troubleshooting exercises and {d.learning.assessments.length} related assessments.
                        </p>
                    )}
                </Section>
            )}
            <div className="pt-3">
                <Sources sources={d.sources} />
            </div>
        </>
    );
}

/* ---------------- Component detail workspace ---------------- */

function ComponentWorkspace({ id, onOpen, onClose, prevId, nextId }: { id: string; onOpen: (id: string) => void; onClose: () => void; prevId: string | null; nextId: string | null }) {
    const d = useMemo(() => getComponentDetail(id), [id]);
    const [tab, setTab] = useState<InfoTab>('overview');
    const from = { robotId: useQueryParam('robot'), componentId: useQueryParam('component') };
    const entry = useMemo(() => (d ? getPartModel(d.component.id, d.component.name, d.component.familyId) : null), [d]);
    if (!d || !entry) {
        return (
            <div className="card p-5" role="alert">
                <p className="font-semibold">This component could not be found.</p>
                <button type="button" className="btn btn-sm mt-3" onClick={onClose}>
                    Back to the catalogue
                </button>
            </div>
        );
    }
    const location = locateInRobot(d.component.id, from);
    const productHref = location ? teardownHref({ robotId: location.productId }) : null;
    const hasGeometry = entry.model.parts.some((p) => p.shape);

    return (
        <div className="flex h-full min-h-0 flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                    <button type="button" className="btn btn-sm shrink-0" onClick={onClose}>
                        Back to catalogue
                    </button>
                    <div className="min-w-0">
                        <div className="text-muted text-[12px]">
                            {d.family?.name} › {d.category?.name}
                        </div>
                        <h2 className="text-[22px] font-extrabold leading-tight">{d.component.name}</h2>
                        {d.alternativeNames.length > 0 && <p className="text-muted text-[13px]">Also called: {d.alternativeNames.join(', ')}</p>}
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span className="chip bg-accent-soft text-accent">{COMPONENT_TYPE_LABEL[d.componentType]}</span>
                    <EvidenceChip label={d.evidence.label} />
                    <span className="chip bg-sunk text-muted">ID {d.component.id}</span>
                    <button type="button" className="btn btn-sm" disabled={!prevId} onClick={() => prevId && onOpen(prevId)} aria-label="Previous component">
                        Previous
                    </button>
                    <button type="button" className="btn btn-sm" disabled={!nextId} onClick={() => nextId && onOpen(nextId)} aria-label="Next component">
                        Next
                    </button>
                </div>
            </div>

            <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(360px,1fr)] lg:grid-rows-[minmax(0,1fr)]">
                <section aria-label="Interactive 3D part model" className="h-[460px] sm:h-[520px] lg:h-auto lg:min-h-0 min-w-0">
                    {hasGeometry ? (
                        <PartViewer key={d.component.id} name={d.component.name} entry={entry} location={location} productHref={productHref} />
                    ) : (
                        <div className="card bg-sunk p-4 text-[14px]" role="status">
                            <p className="font-semibold">3D model unavailable.</p>
                            <p className="text-muted mt-1">{d.threeD.requirement}</p>
                        </div>
                    )}
                </section>
                <article className="card min-w-0 flex min-h-[420px] lg:min-h-0 flex-col overflow-hidden" aria-label={`${d.component.name} details`}>
                    <div className="border-b border-line px-3 pt-2">
                        <p className="text-muted text-[12px]">{d.evidence.note}</p>
                        <div className="flex flex-wrap gap-x-1 mt-1" role="tablist" aria-label="Component information">
                            {INFO_TABS.map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === t.id}
                                    className={`shrink-0 whitespace-nowrap px-2.5 py-1.5 text-[13px] border-b-2 ${tab === t.id ? 'border-accent text-accent font-semibold' : 'border-transparent text-muted hover:text-fg'}`}
                                    onClick={() => setTab(t.id)}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto px-4" role="tabpanel" aria-label={INFO_TABS.find((t) => t.id === tab)!.label}>
                        {tab === 'overview' && <OverviewTab d={d} />}
                        {tab === 'specs' && <SpecsTab d={d} />}
                        {tab === 'connections' && <ConnectionsTab d={d} onOpen={onOpen} />}
                        {tab === 'applications' && <ApplicationsTab d={d} />}
                        {tab === 'faults' && <FaultsTab d={d} />}
                        {tab === 'learning' && <LearningTab d={d} />}
                    </div>
                </article>
            </div>
        </div>
    );
}

/* ---------------- Catalogue ---------------- */

function parentLine(card: ComponentCard): string {
    const robots = robotNames(card.id);
    if (robots.length) return `Found in: ${robots.join(', ')}`;
    if (card.machineNames.length) return `Used in: ${card.machineNames.slice(0, 2).join(', ')}${card.machineNames.length > 2 ? ` and ${card.machineNames.length - 2} more` : ''}`;
    return 'Not recorded in a product or machine';
}

function CatalogueCard({ card, onOpen }: { card: ComponentCard; onOpen: () => void }) {
    const location = locateInRobot(card.id);
    return (
        <article className="card card-hover flex min-w-0 flex-col" aria-label={card.name}>
            <PartPreview id={card.id} name={card.name} family={card.familyId} onOpen={onOpen} />
            <div className="flex flex-1 flex-col gap-1.5 p-3">
                <h3 className="font-bold text-[15px] leading-tight">{card.name}</h3>
                <div className="text-muted text-[12px] truncate">
                    {card.familyName} › {card.categoryName}
                </div>
                <p className="text-[13px] line-clamp-2">{card.shortDescription}</p>
                <p className="text-muted text-[12px] line-clamp-1" title={parentLine(card)}>
                    {parentLine(card)}
                </p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                    <span className="chip bg-accent-soft text-accent">{card.componentTypeLabel}</span>
                    <span className={`chip ${card.coverageStatus === 'research-verified' ? 'bg-good-soft text-good' : 'bg-sunk text-muted'}`}>{card.availability}</span>
                    {card.internalPartCount > 0 && <span className="chip bg-sunk text-muted">{card.internalPartCount} internal parts</span>}
                </div>
                <div className="mt-auto flex gap-2 pt-2">
                    <button type="button" className="btn btn-sm btn-primary flex-1" onClick={onOpen}>
                        View 3D
                    </button>
                    {location && (
                        <Link href={location.href} className="btn btn-sm flex-1 text-center" title={`Open the ${location.productName} with its ${location.componentName.toLowerCase()} selected`}>
                            Locate in robot
                        </Link>
                    )}
                </div>
            </div>
        </article>
    );
}

const PAGE_SIZE = 24;

export function PartsExplorer() {
    const [filters, setFilters] = useState<CatalogueFilters>({});
    // A link such as /parts?part=servo-motor opens that component until the learner chooses another or closes it.
    const linkedPart = useQueryParam('part');
    const [chosenId, setSelectedId] = useState<string | null | undefined>(undefined);
    const selectedId = chosenId !== undefined ? chosenId : linkedPart && getComponentDetail(linkedPart) ? linkedPart : null;
    // Arriving from a Product Teardowns robot component (?robot=…&component=…) shows the way back to it.
    const fromRobot = useQueryParam('robot');
    const fromComponent = useQueryParam('component');
    const returnRobot = getModel(fromRobot);
    const returnComponent = returnRobot && fromComponent ? returnRobot.components.find((c) => c.id === fromComponent) : undefined;
    const [shown, setShown] = useState(PAGE_SIZE);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const counts = useMemo(() => getCatalogueCounts(), []);
    const cards = useMemo(() => filterCatalogue(filters), [filters]);
    const active = hasActiveFilters(filters);
    const { ref: fitRef, height } = useFitHeight();

    const update = (patch: Partial<CatalogueFilters>) => {
        setFilters((f) => ({ ...f, ...patch }));
        setShown(PAGE_SIZE);
    };
    const clear = () => {
        setFilters({});
        setShown(PAGE_SIZE);
    };
    const open = (id: string | null) => setSelectedId(id);
    const selectClass = 'card px-3 py-2 text-[14px] w-full';
    const order = cards.length && selectedId && cards.some((c) => c.id === selectedId) ? cards : getCatalogueCards();
    const at = selectedId ? order.findIndex((c) => c.id === selectedId) : -1;

    return (
        <div ref={fitRef} className="flex min-h-0 flex-col gap-3" style={height ? { height } : undefined}>
            <Thumbnailer />
            {returnRobot && (
                <p className="card bg-accent-soft px-3 py-2 text-[14px] shrink-0">
                    <Link href={teardownHref({ robotId: returnRobot.id, mode: 'explore', componentId: returnComponent?.id })} className="text-accent underline font-semibold">
                        Back to the {returnRobot.name}{returnComponent ? `: ${returnComponent.name}` : ''}
                    </Link>
                </p>
            )}

            {selectedId ? (
                <div className="min-h-0 flex-1">
                    <ComponentWorkspace id={selectedId} onOpen={open} onClose={() => open(null)} prevId={at > 0 ? order[at - 1].id : null} nextId={at >= 0 && at < order.length - 1 ? order[at + 1].id : null} />
                </div>
            ) : (
                <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[272px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
                    <aside className="min-w-0 lg:min-h-0 lg:overflow-y-auto">
                        <div className="lg:hidden">
                            <button type="button" className="btn btn-sm w-full" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
                                {filtersOpen ? 'Hide search and filters' : 'Show search and filters'}
                            </button>
                        </div>
                        <section aria-label="Search and filters" className={`card p-3 space-y-3 mt-2 lg:mt-0 ${filtersOpen ? 'block' : 'hidden lg:block'}`}>
                            <label className="block">
                                <span className="text-[13px] font-semibold">Search</span>
                                <input
                                    type="search"
                                    value={filters.query ?? ''}
                                    onChange={(e) => update({ query: e.target.value })}
                                    placeholder="Name, ID, category, application, machine or keyword"
                                    className="card mt-1 w-full px-3 py-2 text-[14px]"
                                />
                            </label>
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                                <label className="block text-[13px]">
                                    <span className="font-semibold">Family</span>
                                    <select className={selectClass} value={filters.familyId ?? ''} onChange={(e) => update({ familyId: (e.target.value || undefined) as ComponentFamily | undefined })}>
                                        <option value="">All families</option>
                                        {pe.families.map((f) => (
                                            <option key={f.id} value={f.id}>
                                                {f.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="block text-[13px]">
                                    <span className="font-semibold">Category</span>
                                    <select className={selectClass} value={filters.categoryId ?? ''} onChange={(e) => update({ categoryId: e.target.value || undefined })}>
                                        <option value="">All categories</option>
                                        {pe.categories
                                            .filter((c) => !filters.familyId || c.familyId === filters.familyId)
                                            .map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    {c.name}
                                                </option>
                                            ))}
                                    </select>
                                </label>
                                <label className="block text-[13px]">
                                    <span className="font-semibold">Component type</span>
                                    <select className={selectClass} value={filters.componentType ?? ''} onChange={(e) => update({ componentType: (e.target.value || undefined) as ComponentType | undefined })}>
                                        <option value="">All types</option>
                                        {(Object.keys(COMPONENT_TYPE_LABEL) as ComponentType[]).map((t) => (
                                            <option key={t} value={t}>
                                                {COMPONENT_TYPE_LABEL[t]} ({counts.byType[t] ?? 0})
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="block text-[13px]">
                                    <span className="font-semibold">Industrial application</span>
                                    <select className={selectClass} value={filters.industryId ?? ''} onChange={(e) => update({ industryId: e.target.value || undefined })}>
                                        <option value="">All industries</option>
                                        {kd.industries.map((i) => (
                                            <option key={i.id} value={i.id}>
                                                {i.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="block text-[13px]">
                                    <span className="font-semibold">Related machine</span>
                                    <select className={selectClass} value={filters.machineId ?? ''} onChange={(e) => update({ machineId: e.target.value || undefined })}>
                                        <option value="">All machines</option>
                                        {kd.machines.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.id} {m.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="block text-[13px]">
                                    <span className="font-semibold">Manufacturer CAD file</span>
                                    <select className={selectClass} value={filters.has3DAsset === undefined ? '' : String(filters.has3DAsset)} onChange={(e) => update({ has3DAsset: e.target.value === '' ? undefined : e.target.value === 'true' })}>
                                        <option value="">Any</option>
                                        <option value="true">Manufacturer CAD file available ({counts.with3DAsset})</option>
                                        <option value="false">No manufacturer CAD file</option>
                                    </select>
                                </label>
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <p className="text-[13px] text-muted" role="status">
                                    {cards.length} of {counts.total} components
                                </p>
                                <button type="button" className="btn btn-sm self-start" onClick={clear} disabled={!active}>
                                    Clear filters
                                </button>
                            </div>
                            <details className="text-[13px]">
                                <summary className="cursor-pointer font-semibold">About this catalogue and its 3D models</summary>
                                <div className="mt-2 space-y-2">
                                    <p className="text-muted">
                                        {counts.total} robotics and automation components: what each does, how it works, what it connects to and how it fails. {counts.researchRecords} are research component cards;{' '}
                                        {counts.generalEngineeringRecords} are named in the project documents and described from general engineering knowledge.
                                    </p>
                                    <p className="text-muted">
                                        Every component has its own platform-created 3D model, built for this catalogue to show how a component of that kind is constructed. The models are not manufacturer CAD and are not drawn to any manufacturer’s
                                        dimensions. No manufacturer CAD file is held for any component. The card picture is drawn from the same model the viewer opens.
                                    </p>
                                    <EvidenceLegend />
                                </div>
                            </details>
                        </section>
                    </aside>

                    <section aria-label="Component catalogue" className="min-w-0 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
                        {cards.length === 0 ? (
                            <div className="card p-5 text-[14px]">
                                <p className="font-semibold">No components match.</p>
                                <p className="text-muted mt-1">Try a different search term or remove a filter.</p>
                                <button type="button" className="btn btn-sm mt-3" onClick={clear}>
                                    Clear filters
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                                    {cards.slice(0, shown).map((c) => (
                                        <CatalogueCard key={c.id} card={c} onOpen={() => open(c.id)} />
                                    ))}
                                </div>
                                {cards.length > shown && (
                                    <div className="py-4 text-center">
                                        <button type="button" className="btn btn-sm" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                                            Show more ({cards.length - shown} remaining)
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
}
