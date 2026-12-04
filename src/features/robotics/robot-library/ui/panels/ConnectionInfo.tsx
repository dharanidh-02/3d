'use client';

/**
 * How a component connects: where it attaches, what attaches to it, the joint it serves and its
 * mechanical, electrical and signal connections. Derived by the assembly engine from the robot's
 * own assembly records, so Explore, Learn and the assembly activities describe it the same way.
 */

import { useMemo } from 'react';
import { componentMeta } from '../../logic/assemblyEngine';
import type { WsApi } from '../api';
import { SectionTitle, muted } from '../cad';

export function ConnectionInfo({ api, componentId }: { api: WsApi; componentId: string }) {
    const meta = useMemo(() => componentMeta(api.model, api.components, api.steps), [api.model, api.components, api.steps]);
    const m = meta.get(componentId);
    if (!m || m.type === 'assembly') return null;
    const name = (id: string | null) => (id ? (api.byId.get(id)?.name ?? id) : 'the floor or assembly stand');
    const link = (id: string | null) =>
        id ? (
            <button type="button" className="font-semibold hover:underline text-left" onClick={() => api.selectComponent(id, true)}>
                {name(id)}
            </button>
        ) : (
            <span>{name(id)}</span>
        );
    const rows: [string, React.ReactNode][] = [];
    if (m.attachesTo) rows.push(['Attaches to', <span key="a">{link(m.attachesTo.on)}, {m.attachesTo.label}</span>]);
    if (m.installedWith) rows.push(['Installed with', <span key="w">{link(m.installedWith)}</span>]);
    if (m.attachmentPoints.length) rows.push(['Carries', <span key="c">{m.attachmentPoints.map((p, i) => <span key={p.id}>{i ? ', ' : ''}{link(p.accepts)}</span>)}</span>]);
    if (m.joints.length) rows.push(['Joint', m.joints.map((j) => `${j.name} (${j.type}, ${j.dof} DOF)`).join('; ')]);
    if (m.mechanical.length) rows.push(['Mechanical', m.mechanical.join('; ')]);
    if (m.electrical.length) rows.push(['Electrical', m.electrical.join('; ')]);
    if (m.signal.length) rows.push(['Signal', m.signal.join('; ')]);
    if (m.other.length) rows.push(['Pneumatic', m.other.join('; ')]);
    if (!rows.length) return null;
    return (
        <section aria-label="Connections">
            <SectionTitle>Connections</SectionTitle>
            <dl className="text-[13px] grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                {rows.map(([k, v]) => (
                    <div key={k} className="contents">
                        <dt style={muted}>{k}</dt>
                        <dd>{v}</dd>
                    </div>
                ))}
            </dl>
            {m.compatibility.length > 0 && (
                <p className="text-[12px] mt-1" style={muted}>
                    {m.compatibility.join(' ')}
                </p>
            )}
        </section>
    );
}
