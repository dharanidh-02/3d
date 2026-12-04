'use client';

/** Learn mode: what the robot is and how it works, with the research reference for each statement. */

import { useMemo } from 'react';
import type { ComponentDef, SourcedText } from '../../types';
import type { WsApi } from '../api';
import { CAD_ACCENT, Evidence, PBtn, SectionTitle, muted } from '../cad';
import { ConnectionInfo } from './ConnectionInfo';

function Sourced({ title, t }: { title: string; t: SourcedText }) {
    return (
        <section className="space-y-1">
            <SectionTitle>{title}</SectionTitle>
            <p className="text-[13.5px] leading-relaxed">
                {t.text} <Evidence e={t.evidence} />
            </p>
            {t.sources.length > 0 && (
                <p className="text-[11px]" style={muted}>
                    {t.sources.join('; ')}
                </p>
            )}
        </section>
    );
}

function List({ title, items }: { title: string; items: string[] }) {
    return (
        <section>
            <SectionTitle>{title}</SectionTitle>
            <ul className="list-disc pl-4 text-[13.5px] space-y-0.5">
                {items.map((i) => (
                    <li key={i}>{i}</li>
                ))}
            </ul>
        </section>
    );
}

/** Component groups of the Learn content list, by what the parts do. */
const COMPONENT_GROUPS: { title: string; categories: ComponentDef['category'][] }[] = [
    { title: 'Structure, links and bearings', categories: ['structure', 'bearing'] },
    { title: 'Motors, gearboxes and brakes', categories: ['actuator', 'transmission', 'brake'] },
    { title: 'Encoders and sensors', categories: ['sensor'] },
    { title: 'Controllers and electrical', categories: ['controller', 'power', 'cabling'] },
    { title: 'End effectors and tools', categories: ['end-effector'] },
    { title: 'Wheels, tracks and drives', categories: ['mobility'] },
    { title: 'Safety', categories: ['safety'] },
];

/** How each kind of component works in general (Generic knowledge, not specific to this model). */
const PRINCIPLE: Record<ComponentDef['category'], string> = {
    assembly: 'A group of parts that is built and serviced as one unit.',
    structure: 'Carries loads and holds other parts in position; its stiffness decides how accurately the robot can place its tool.',
    actuator: 'Turns electrical (or fluid) energy into motion, under closed-loop control of position, speed or torque.',
    transmission: 'Changes speed and torque between a motor and what it drives: a gear ratio trades speed for torque and stiffness.',
    sensor: 'Measures a physical quantity (position, force, distance, light) and sends it to the controller as a signal.',
    bearing: 'Lets one part turn or slide on another with low friction while carrying the load between them.',
    brake: 'Holds an axis still when power is off or in an emergency: spring-applied, released electrically.',
    controller: 'Computes what every actuator should do from the program and the sensor signals, many times a second.',
    power: 'Stores, converts or distributes electrical energy to the drives and electronics.',
    cabling: 'Carries power and signals between moving and fixed parts without breaking or interfering.',
    'end-effector': 'The part that works on the object: grips, holds, sucks or processes it.',
    mobility: 'Moves the whole robot over the ground: wheels, tracks or legs driven by motors.',
    safety: 'Detects a hazard or a request to stop and brings the robot to a safe state.',
};

function ComponentCard({ api, c }: { api: WsApi; c: ComponentDef }) {
    const parent = c.parentId ? api.byId.get(c.parentId) : undefined;
    const joints = api.model.joints.filter((j) => j.componentIds.includes(c.id));
    return (
        <section aria-label={`Selected component: ${c.name}`} className="rounded-sm p-2.5 space-y-2" style={{ border: `1px solid ${CAD_ACCENT}` }}>
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold" style={muted}>
                        Selected component · {c.category}
                    </div>
                    <h3 className="text-[15px] font-bold leading-tight">{c.name}</h3>
                </div>
                <PBtn onClick={() => api.selectComponent(null)}>Close</PBtn>
            </div>
            <dl className="text-[13px] grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt style={muted}>What it is</dt>
                <dd>{c.role}</dd>
                <dt style={muted}>Function</dt>
                <dd>{joints.length ? joints.map((j) => `${j.name}: ${j.description}`).join(' ') : parent ? `Part of the ${parent.name.toLowerCase()}.` : 'Top-level assembly.'}</dd>
                {c.category !== 'assembly' && (
                    <>
                        <dt style={muted}>Material</dt>
                        <dd>
                            {c.material} <Evidence e={c.materialEvidence} />
                        </dd>
                    </>
                )}
                <dt style={muted}>Principle</dt>
                <dd>
                    {PRINCIPLE[c.category]} <Evidence e="Generic" />
                </dd>
                {c.maintenance && (
                    <>
                        <dt style={muted}>Maintenance</dt>
                        <dd>{c.maintenance}</dd>
                    </>
                )}
            </dl>
            <ConnectionInfo api={api} componentId={c.id} />
        </section>
    );
}

export function LearnPanel({ api }: { api: WsApi }) {
    const { model, family } = api;
    const L = model.learn;
    const groups = useMemo(
        () =>
            COMPONENT_GROUPS.map((g) => ({ title: g.title, items: api.components.filter((c) => !c.fixture && g.categories.includes(c.category)) })).filter((g) => g.items.length > 0),
        [api.components],
    );
    const selected = api.selectedComponentId ? api.byId.get(api.selectedComponentId) : undefined;
    return (
        <div className="space-y-4">
            <header>
                <h2 className="text-[16px] font-bold leading-tight">{model.name}</h2>
                <p className="text-[12px]" style={muted}>
                    {family.name} · {family.coverage === 'research-detailed' ? 'researched in depth' : 'overview level in the research'}
                </p>
                {family.coverage === 'overview-only' && <p className="text-[12px] mt-1 rounded-sm px-2 py-1" style={{ background: 'var(--cad-hover)' }}>{family.coverageNote}</p>}
            </header>
            {selected && <ComponentCard api={api} c={selected} />}
            <Sourced title="Definition" t={L.definition} />
            <Sourced title="Purpose" t={L.purpose} />
            <section>
                <SectionTitle>Industrial applications</SectionTitle>
                <ul className="list-disc pl-4 text-[13.5px]">
                    {model.applications.map((a) => (
                        <li key={a}>{a}</li>
                    ))}
                </ul>
                <p className="text-[13px] mt-1">
                    {L.industrialUsage.text} <Evidence e={L.industrialUsage.evidence} />
                </p>
            </section>
            <Sourced title="Working principle" t={L.workingPrinciple} />
            <Sourced title="Mechanical architecture" t={L.architecture} />
            <Sourced title="Degrees of freedom" t={L.dof} />
            <section>
                <SectionTitle>Joints in this model</SectionTitle>
                <ul className="text-[13px] space-y-0.5">
                    {model.joints.map((j) => (
                        <li key={j.id}>
                            <strong>{j.name}</strong> ({j.type === 'prismatic' ? 'linear' : 'rotary'}, {j.min} to {j.max} {j.type === 'prismatic' ? 'mm' : 'degrees'}): {j.description}
                        </li>
                    ))}
                </ul>
            </section>
            <section>
                <SectionTitle>Components by function</SectionTitle>
                <p className="text-[12px] mb-1.5" style={muted}>
                    Select a component to light it up in the view and read what it is, what it does, how it works and what it connects to.
                </p>
                <div className="space-y-1.5">
                    {groups.map((g, gi) => (
                        <details key={g.title} open={gi === 0} className="rounded-sm px-2 py-1" style={{ border: '1px solid var(--cad-line)' }}>
                            <summary className="text-[12.5px] font-semibold cursor-pointer">
                                {g.title} ({g.items.length})
                            </summary>
                            <ul className="text-[13px] space-y-1 mt-1">
                                {g.items.map((c) => (
                                    <li key={c.id}>
                                        <button type="button" className="font-semibold underline-offset-2 hover:underline text-left" style={c.id === api.selectedComponentId ? { color: CAD_ACCENT } : undefined} onClick={() => api.selectComponent(c.id, true)}>
                                            {c.name}
                                        </button>
                                        <span style={muted}>: {c.role}</span>
                                    </li>
                                ))}
                            </ul>
                        </details>
                    ))}
                </div>
            </section>
            <Sourced title="Materials" t={L.materials} />
            <Sourced title="Actuation" t={L.actuation} />
            <Sourced title="Sensors" t={L.sensors} />
            <Sourced title="Controller" t={L.controller} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <List title="Advantages" items={L.advantages} />
                <List title="Limitations" items={L.limitations} />
            </div>
            <List title="Maintenance" items={L.maintenance} />
            <List title="Common faults" items={L.commonFaults} />
            <section>
                <SectionTitle>Practice simulation ratings</SectionTitle>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]">
                    <dt style={muted}>Payload</dt>
                    <dd>{model.sim.payloadKg} kg</dd>
                    {model.sim.reachMm > 0 && (
                        <>
                            <dt style={muted}>Reach or stroke</dt>
                            <dd>{model.sim.reachMm} mm</dd>
                        </>
                    )}
                    {model.sim.repeatabilityMm !== undefined && (
                        <>
                            <dt style={muted}>Repeatability</dt>
                            <dd>{model.sim.repeatabilityMm} mm</dd>
                        </>
                    )}
                    <dt style={muted}>Mass</dt>
                    <dd>{model.sim.massKg} kg</dd>
                </dl>
                <p className="text-[11.5px] mt-1" style={muted}>
                    {model.sim.speedNote} Values are Practice simulation figures for this generic model, not manufacturer data.
                </p>
            </section>
            <section>
                <SectionTitle>About this 3D model</SectionTitle>
                <p className="text-[12.5px]">
                    <strong>{model.provenance}.</strong> {model.provenanceNote}
                </p>
            </section>
        </div>
    );
}
