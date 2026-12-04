'use client';

import { useMemo, useState } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { Block, Chips, EvidenceChip, Field, SelectButton, Sources } from '../../ui/evidence';
import { EmptyState } from '../../ui/states';
import type { FamilyCoverage } from '../schemas/explorer';
import { getRobotFamilyDetail } from '../queries/explorer';
import { getCategoryOfFamily, getClassificationTree, getFamilyCategories, getSubtypeDetail } from '../queries/classification';
import { partLink } from '../queries/factory';
import { familiesForIndustryMapFamily, modelsByFamily, teardownHref } from '../../robot-library/catalogue';
import { CrossLinkList, H2, Intro } from './shared';

const COVERAGE_LABEL: Record<FamilyCoverage, string> = { 'research-detailed': 'Detailed research', 'overview-only': 'Overview only' };

function CoverageChip({ coverage }: { coverage: FamilyCoverage }) {
    return <span className={`chip ${coverage === 'research-detailed' ? 'bg-good-soft text-good' : 'bg-sunk text-muted'}`}>{COVERAGE_LABEL[coverage]}</span>;
}

function SubtypePanel({ familyId, subtype, onBack }: { familyId: string; subtype: string; onBack: () => void }) {
    const d = getSubtypeDetail(familyId, subtype);
    if (!d) return <EmptyState title="Subtype not found">This subtype is not listed for the selected family.</EmptyState>;
    return (
        <div className="card p-5 min-w-0">
            <button type="button" className="text-accent underline text-[13px]" onClick={onBack}>
                Back to {d.family.name}
            </button>
            <div className="text-muted text-[12px] font-semibold mt-3">
                Subtype of family {d.family.number} · {d.category.name}
            </div>
            <h3 className="font-bold text-[20px] leading-tight">{d.subtype}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <CoverageChip coverage={d.robotTypes.length ? 'research-detailed' : 'overview-only'} />
                <EvidenceChip label={d.robotTypes.length ? 'Inferred' : 'Verified'} />
            </div>
            <p className="text-[14px] mt-2">{d.note}</p>
            {d.statement && <p className="card bg-sunk p-3 text-[14px] mt-3">{d.statement}</p>}
            {d.robotTypes.map((t) => (
                <div key={t.id} className="mt-4 border-t border-line pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-[16px]">{t.name}</h4>
                        <EvidenceChip label="Verified" />
                    </div>
                    <p className="text-[14px] mt-1">{t.description}</p>
                    <div className="grid gap-4 md:grid-cols-3">
                        <Block title="Typical applications">
                            <Chips items={t.typicalApplications} />
                        </Block>
                        <Block title="Advantages">
                            <Chips items={t.advantages} tone="bg-good-soft text-good" />
                        </Block>
                        <Block title="Limitations">
                            <Chips items={t.limitations} tone="bg-warn-soft text-warn" />
                        </Block>
                    </div>
                    <Sources sources={t.sources} />
                </div>
            ))}
            {d.machines.length > 0 && (
                <Block title="Research machines of this type">
                    <Chips items={d.machines.map((m) => `${m.id} ${m.name}`)} />
                </Block>
            )}
            <Sources sources={d.family.sources} />
        </div>
    );
}

/** Robots of a family that the 3D factory draws and simulates (generic educational models). */
const FAMILY_3D: Record<string, { id: string; label: string }[]> = {
    'family-industrial-manufacturing': [
        { id: 'arm:M1', label: 'Six-axis robot arm in the robot cell' },
        { id: 'cobot:M2', label: 'Cobot at the assembly station' },
    ],
    'family-ground-mobile': [
        { id: 'amr:M4', label: 'AMR in the logistics area' },
        { id: 'fac-agv', label: 'AGV on its guide tape' },
    ],
};

function FamilyPanel({ familyId, onOpenSubtype, onOpenZone, onShowIn3D }: { familyId: string; onOpenSubtype: (subtype: string) => void; onOpenZone: (zoneId: string) => void; onShowIn3D?: (factoryNodeId: string) => void }) {
    const d = useMemo(() => getRobotFamilyDetail(familyId), [familyId]);
    if (!d) return <EmptyState title="Family not found">Choose a family from the list.</EmptyState>;
    const f = d.family;
    const category = getCategoryOfFamily(f.id)!;
    const detailed = f.coverage === 'research-detailed';
    const libFamilies = familiesForIndustryMapFamily(f.id);
    const parts = d.components.map((c) => partLink(c.id)).filter((x): x is NonNullable<typeof x> => !!x);
    return (
        <div className="card p-5 min-w-0">
            <div className="text-muted text-[12px] font-semibold">
                Family {f.number} · {category.name}
            </div>
            <h3 className="font-bold text-[20px] leading-tight">{f.name}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <CoverageChip coverage={f.coverage} />
            </div>
            <p className="text-muted text-[13px] mt-2">{f.coverageNote}</p>
            {!detailed && (
                <p className="card bg-sunk p-3 text-[14px] mt-3">
                    Overview only. The sources give this family a name, a list of subtypes and a list of typical equipment. Fields the sources do not establish say so and are labelled Generic.
                </p>
            )}
            {f.sectorBoundaryNote && <p className="mt-3 text-[14px] card bg-warn-soft p-3">{f.sectorBoundaryNote}</p>}
            {f.scopeNote && <p className="mt-3 text-[14px] card bg-warn-soft p-3">{f.scopeNote}</p>}
            <Block title={`Subtypes (${f.subtypes.length})`}>
                <ul className="flex flex-wrap gap-2">
                    {f.subtypes.map((s) => (
                        <li key={s}>
                            <button type="button" className="chip bg-accent-soft text-accent underline text-left whitespace-normal h-auto" onClick={() => onOpenSubtype(s)}>
                                {s}
                            </button>
                        </li>
                    ))}
                </ul>
                <p className="text-muted text-[12px] mt-2">Select a subtype to see what is recorded for it.</p>
            </Block>
            <Block title="Supported robot models">
                {onShowIn3D && FAMILY_3D[f.id] ? (
                    <>
                        <ul className="flex flex-wrap gap-2">
                            {FAMILY_3D[f.id].map((x) => (
                                <li key={x.id}>
                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => onShowIn3D(x.id)}>
                                        Show in the 3D factory: {x.label}
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <p className="text-muted text-[12px] mt-1">Generic educational models built by the platform, not manufacturer CAD.</p>
                    </>
                ) : (
                    <p className="text-[14px]">No image or 3D asset is registered for this family.</p>
                )}
                {libFamilies.length > 0 ? (
                    <div className="mt-2 space-y-2">
                        {libFamilies.map((lf) => (
                            <div key={lf.id}>
                                <Link href={teardownHref({ familyId: lf.id })} className="text-accent underline font-semibold text-[14px]">
                                    {lf.name} in Product Teardowns
                                </Link>
                                <ul className="mt-1 flex flex-wrap gap-3 text-[14px]">
                                    {modelsByFamily(lf.id).map((m) => (
                                        <li key={m.id}>
                                            <Link href={teardownHref({ robotId: m.id })} className="text-accent underline">
                                                Open the {m.name} workspace
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-[14px] mt-1">Product Teardowns has no robot model for this family.</p>
                )}
            </Block>
            <div className="mt-2">
                <Field label="Description" e={f.description} />
                <Field label="Research classification (§2.6.1)" e={f.researchTopLevelClass} />
                <Field label="Operating principle" e={f.operatingPrinciple} />
                <Field label="Operating environment" e={f.operatingEnvironment} />
                <Field label="Motion characteristics" e={f.motionCharacteristics} />
                <Field label="Degrees of freedom" e={f.degreesOfFreedom} />
                <Field label="Payload" e={f.payloadCharacteristics} />
                <Field label="Navigation or positioning" e={f.navigationOrPositioning} />
                <Field label="Common sensors" e={f.commonSensors} />
                <Field label="Common actuators" e={f.commonActuators} />
                <Field label="Additional typical equipment" e={f.additionalEquipment} />
                <Field label="Safety standards" e={f.safetyStandards} />
                {detailed && (
                    <>
                        <Field label="Typical applications (from robot types)" e={d.typicalApplications} />
                        <Field label="Advantages (from robot types)" e={d.advantages} />
                        <Field label="Limitations (from robot types)" e={d.limitations} />
                    </>
                )}
            </div>
            {detailed && (
                <>
                    <Block title="Research machines">
                        <Chips items={d.machines.map((m) => `${m.id} ${m.name}`)} />
                    </Block>
                    <Block title="Components in Parts Explorer">
                        <CrossLinkList links={parts} empty="No component recorded." />
                    </Block>
                    <Block title="Industrial applications">
                        <Chips items={d.applications.map((a) => a.name)} />
                    </Block>
                    <Block title="Digital factory zones">
                        <ul className="flex flex-wrap gap-2">
                            {d.zones.map((z) => (
                                <li key={z.id}>
                                    <button type="button" className="chip bg-accent-soft text-accent underline" onClick={() => onOpenZone(z.id)}>
                                        {z.name}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </Block>
                    <Block title="Professional roles">
                        <Chips items={d.roles.map((r) => r.name)} />
                    </Block>
                </>
            )}
            <Sources sources={f.sources} />
        </div>
    );
}

/** Robot classification explorer: category → family → subtype, with search and filters. */
export function FamiliesExplorer({
    familyId,
    subtype,
    onOpenFamily,
    onOpenSubtype,
    onOpenZone,
    onShowIn3D,
}: {
    familyId: string | null;
    subtype: string | null;
    onOpenFamily: (familyId: string | null) => void;
    onOpenSubtype: (familyId: string, subtype: string | null) => void;
    onOpenZone: (zoneId: string) => void;
    onShowIn3D?: (factoryNodeId: string) => void;
}) {
    const [query, setQuery] = useState('');
    const [categoryId, setCategoryId] = useState<string | null>(null);
    const [coverage, setCoverage] = useState<FamilyCoverage | null>(null);
    const categories = getFamilyCategories();
    const tree = getClassificationTree({ query, categoryId, coverage });
    const shown = tree.reduce((n, g) => n + g.families.length, 0);
    const filtered = query.trim() !== '' || categoryId !== null || coverage !== null;
    const clear = () => {
        setQuery('');
        setCategoryId(null);
        setCoverage(null);
    };
    return (
        <section aria-labelledby="sec-families" className="space-y-4">
            <H2 id="sec-families">Robot families and classification</H2>
            <Intro>
                The 12 families and their subtypes come from the team classification reference. They are grouped here under the top-level robot classes of the Sector Research (§2.6.1).
                Categories overlap: an agricultural drone is both aerial and agricultural. Two families are covered in depth by the research, including industrial arms, cobots, AGVs and AMRs,
                and appear in the 3D factory. Aerial robots are listed for completeness but belong to the Aerospace & Drones sector, humanoids are exploration only, and the other eight are
                overview only.
            </Intro>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
                <label className="block sm:w-[280px]">
                    <span className="text-[13px] font-semibold text-muted">Search families and subtypes</span>
                    <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="For example SCARA, AMR, surgical" className="card mt-1 w-full px-3 py-2 text-[14px]" />
                </label>
                <label className="block sm:w-[260px]">
                    <span className="text-[13px] font-semibold text-muted">Category</span>
                    <select className="card mt-1 w-full px-3 py-2 text-[14px]" value={categoryId ?? ''} onChange={(e) => setCategoryId(e.target.value || null)}>
                        <option value="">All categories</option>
                        {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="block sm:w-[200px]">
                    <span className="text-[13px] font-semibold text-muted">Coverage</span>
                    <select className="card mt-1 w-full px-3 py-2 text-[14px]" value={coverage ?? ''} onChange={(e) => setCoverage((e.target.value || null) as FamilyCoverage | null)}>
                        <option value="">All coverage</option>
                        <option value="research-detailed">Detailed research</option>
                        <option value="overview-only">Overview only</option>
                    </select>
                </label>
                {filtered && (
                    <button type="button" className="btn btn-sm" onClick={clear}>
                        Clear filters
                    </button>
                )}
            </div>
            <p className="text-muted text-[13px]" role="status">
                Showing {shown} of 12 families.
            </p>
            <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
                <div className="space-y-4 content-start min-w-0">
                    {tree.length === 0 && (
                        <EmptyState title="No family matches" action={<button type="button" className="btn btn-sm" onClick={clear}>Clear filters</button>}>
                            Try a different word, or clear the filters.
                        </EmptyState>
                    )}
                    {tree.map((g) => (
                        <div key={g.category.id}>
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                <h3 className="text-[13px] font-bold uppercase tracking-[0.06em] text-muted">{g.category.name}</h3>
                                <EvidenceChip label={g.category.definition.evidence} />
                            </div>
                            <p className="text-muted text-[12px] mb-2">{g.category.definition.value}</p>
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                                {g.families.map(({ family: x, matchedSubtypes }) => (
                                    <div key={x.id}>
                                        <SelectButton active={x.id === familyId} onClick={() => onOpenFamily(x.id)}>
                                            <div className="text-muted text-[12px] font-semibold">Family {x.number}</div>
                                            <div className="font-bold text-[14px] leading-tight">{x.name}</div>
                                            <div className="mt-2">
                                                <CoverageChip coverage={x.coverage} />
                                            </div>
                                        </SelectButton>
                                        {matchedSubtypes.length > 0 && (
                                            <ul className="mt-1 ml-3 space-y-1">
                                                {matchedSubtypes.map((s) => (
                                                    <li key={s}>
                                                        <button type="button" className="text-accent underline text-[13px] text-left" onClick={() => onOpenSubtype(x.id, s)}>
                                                            {s}
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
                <div className="min-w-0">
                    {!familyId && <EmptyState title="Select a family">Choose one of the 12 families to see its subtypes, what the research says about it and where it appears in the factory.</EmptyState>}
                    {familyId && subtype && <SubtypePanel familyId={familyId} subtype={subtype} onBack={() => onOpenSubtype(familyId, null)} />}
                    {familyId && !subtype && <FamilyPanel familyId={familyId} onOpenSubtype={(s) => onOpenSubtype(familyId, s)} onOpenZone={onOpenZone} onShowIn3D={onShowIn3D} />}
                </div>
            </div>
        </section>
    );
}
