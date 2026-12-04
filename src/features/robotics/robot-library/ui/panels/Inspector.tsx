'use client';

/**
 * Explore mode: the selected component. Its role, material, specifications and place in the
 * assembly, and the shared Parts Library record: the same part model, data and compatible robots
 * that Parts Explorer shows, with links both ways.
 */

import { useMemo } from 'react';
import { Link, useRouter } from '@/features/sector-shell/nav';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../../../parts-explorer/relationships/engine';
import { PartPreview } from '../../../parts-explorer/catalogue/ui/thumbnails';
import { componentTree, modelsUsingPart, partsExplorerLink, teardownHref } from '../../catalogue';
import type { WsApi } from '../api';
import { Evidence, SectionTitle, muted } from '../cad';
import { ConnectionInfo } from './ConnectionInfo';

const PART_BY_ID = new Map(DEFAULT_PARTS_EXPLORER_DATASET.components.map((c) => [c.id, c]));

const CATEGORY: Record<string, string> = {
    assembly: 'Assembly',
    structure: 'Structure',
    actuator: 'Actuator',
    transmission: 'Transmission',
    sensor: 'Sensor',
    bearing: 'Bearing',
    brake: 'Brake',
    controller: 'Control electronics',
    power: 'Power',
    cabling: 'Cabling',
    'end-effector': 'End effector',
    mobility: 'Mobility',
    safety: 'Safety',
};

export function Inspector({ api, selectedPartLabel }: { api: WsApi; selectedPartLabel: string | null }) {
    const router = useRouter();
    const c = api.selectedComponentId ? api.byId.get(api.selectedComponentId) : undefined;
    const { kids } = useMemo(() => componentTree(api.components), [api.components]);
    if (!c) {
        return (
            <div className="space-y-3">
                <h2 className="text-[15px] font-bold">Explore the assembly</h2>
                <p className="text-[13px]">Select a part in the 3D view or in the assembly tree to inspect it. Use Explode, Section, Isolate and the camera presets in the toolbar to see inside.</p>
                <SectionTitle>Main assemblies</SectionTitle>
                <ul className="text-[13px] space-y-1">
                    {api.components
                        .filter((x) => x.category === 'assembly')
                        .map((x) => (
                            <li key={x.id}>
                                <button type="button" className="font-semibold hover:underline text-left" onClick={() => api.selectComponent(x.id, true)}>
                                    {x.name}
                                </button>
                                <span style={muted}> {x.role}</span>
                            </li>
                        ))}
                </ul>
            </div>
        );
    }
    const parent = c.parentId ? api.byId.get(c.parentId) : undefined;
    const children = kids.get(c.id) ?? [];
    const joints = api.model.joints.filter((j) => j.componentIds.includes(c.id));
    const part = c.partRef ? PART_BY_ID.get(c.partRef) : undefined;
    const compatible = c.partRef ? modelsUsingPart(c.partRef) : [];
    return (
        <div className="space-y-4">
            <header>
                <div className="text-[11px] font-semibold" style={muted}>
                    {CATEGORY[c.category] ?? c.category}
                    {c.fixture ? ' · work cell (not part of the robot)' : ''}
                </div>
                <h2 className="text-[16px] font-bold leading-tight">{c.name}</h2>
                {selectedPartLabel && (
                    <p className="text-[12px]" style={muted}>
                        Picked part: {selectedPartLabel}
                    </p>
                )}
                <div className="flex flex-wrap gap-1.5 mt-2">
                    <button type="button" className="px-2 h-7 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }} onClick={() => api.selectComponent(c.id, true)}>
                        Focus
                    </button>
                    {parent && (
                        <button type="button" className="px-2 h-7 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }} onClick={() => api.selectComponent(parent.id, true)}>
                            Select parent
                        </button>
                    )}
                    <button type="button" className="px-2 h-7 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }} onClick={() => api.selectComponent(null)}>
                        Clear selection
                    </button>
                </div>
            </header>
            <section>
                <SectionTitle>Role in the robot</SectionTitle>
                <p className="text-[13.5px]">{c.role}</p>
            </section>
            {c.category !== 'assembly' && (
                <section>
                    <SectionTitle>Material</SectionTitle>
                    <p className="text-[13.5px]">
                        {c.material} <Evidence e={c.materialEvidence} />
                    </p>
                </section>
            )}
            {c.specs && c.specs.length > 0 && (
                <section>
                    <SectionTitle>Specifications</SectionTitle>
                    <dl className="text-[13px] grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                        {c.specs.map((s) => (
                            <div key={s.label} className="contents">
                                <dt style={muted}>{s.label}</dt>
                                <dd>
                                    {s.value} <span className="text-[11px]" style={muted}>({s.kind === 'practice-simulation' ? 'Practice simulation' : s.kind === 'typical-range' ? 'typical range' : 'description'})</span>
                                </dd>
                            </div>
                        ))}
                    </dl>
                </section>
            )}
            {c.maintenance && (
                <section>
                    <SectionTitle>Maintenance</SectionTitle>
                    <p className="text-[13.5px]">{c.maintenance}</p>
                </section>
            )}
            {joints.length > 0 && (
                <section>
                    <SectionTitle>Moves with</SectionTitle>
                    <ul className="text-[13px]">
                        {joints.map((j) => (
                            <li key={j.id}>
                                {j.name}: {j.description}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <section>
                <SectionTitle>Place in the assembly</SectionTitle>
                <p className="text-[13px]">
                    Parent:{' '}
                    {parent ? (
                        <button type="button" className="font-semibold hover:underline" onClick={() => api.selectComponent(parent.id, true)}>
                            {parent.name}
                        </button>
                    ) : (
                        'none (top level)'
                    )}
                </p>
                {children.length > 0 && (
                    <ul className="text-[13px] mt-1 space-y-0.5">
                        {children.map((k) => (
                            <li key={k.id}>
                                <button type="button" className="hover:underline text-left" onClick={() => api.selectComponent(k.id, true)}>
                                    {k.name}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <ConnectionInfo api={api} componentId={c.id} />
            {c.partRef && (
                <section className="rounded-sm p-2 space-y-2" style={{ border: '1px solid var(--cad-line)' }} aria-label="Parts Library">
                    <SectionTitle>Parts Library</SectionTitle>
                    {part ? (
                        <>
                            <div className="rounded-sm overflow-hidden bg-white/5">
                                <PartPreview id={part.id} name={part.name} family={part.familyId} onOpen={() => router.push(partsExplorerLink(part.id, api.model.id, c.id))} />
                            </div>
                            <p className="text-[13.5px] font-semibold">{part.name}</p>
                            <p className="text-[13px]">{part.primaryFunction}</p>
                            {part.base.technicalInformation.specifications.length > 0 && (
                                <ul className="list-disc pl-4 text-[12.5px]">
                                    {part.base.technicalInformation.specifications.slice(0, 4).map((s) => (
                                        <li key={s}>{s}</li>
                                    ))}
                                </ul>
                            )}
                            {part.base.failureKnowledge.commonFailures.length > 0 && (
                                <p className="text-[12.5px]">
                                    <span style={muted}>Common failures: </span>
                                    {part.base.failureKnowledge.commonFailures.slice(0, 3).join('; ')}
                                </p>
                            )}
                            <Link href={partsExplorerLink(part.id, api.model.id, c.id)} className="inline-block px-2 py-1 rounded-sm text-[12px] font-semibold" style={{ border: '1px solid var(--cad-line)' }}>
                                Open in Parts Explorer
                            </Link>
                        </>
                    ) : (
                        <p className="text-[12.5px]" style={muted}>
                            This part is not in the Parts Explorer catalogue yet.
                        </p>
                    )}
                    {compatible.length > 0 && (
                        <div>
                            <div className="text-[11px] font-semibold mt-1" style={muted}>
                                Used in these robot models
                            </div>
                            <ul className="text-[12.5px] space-y-0.5">
                                {compatible.map((m) => (
                                    <li key={m.id}>
                                        {m.id === api.model.id ? (
                                            <span className="font-semibold">{m.name} (this robot)</span>
                                        ) : (
                                            <Link href={teardownHref({ robotId: m.id, mode: 'explore' })} className="hover:underline">
                                                {m.name}
                                            </Link>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </section>
            )}
        </div>
    );
}
