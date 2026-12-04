'use client';

/**
 * Customise mode: choose the robot's options (mounting, link lengths, drives, sensors, tools,
 * modules), preview them on the 3D assembly, validate capacity against load and the option rules,
 * apply the design to the workspace and save it in the browser.
 */

import { useEffect, useMemo, useState } from 'react';
import { activeComponents, configWithDefaults } from '../../catalogue';
import { chooseOption, deleteDesign, evaluateDesign, loadDesigns, saveDesign } from '../../logic/customise';
import type { RobotConfig, SavedDesign } from '../../types';
import type { WsApi } from '../api';
import { CAD_ACCENT, CAD_GOOD, CAD_WARN, Message, PBtn, SectionTitle, muted } from '../cad';

const KIND: Record<string, string> = { base: 'Base', mounting: 'Mounting', links: 'Links and joints', drive: 'Motors and gearboxes', sensors: 'Sensors and encoders', 'end-effector': 'End effector', module: 'Module and load', power: 'Power' };

export function CustomisePanel({ api }: { api: WsApi }) {
    const { model } = api;
    const [draft, setDraft] = useState<RobotConfig>(api.cfg);
    const [name, setName] = useState('');
    // The workspace is client-only and remounts for each robot, so the saved list is read once here.
    const [saved, setSaved] = useState<SavedDesign[]>(() => loadDesigns(model.id));
    const [note, setNote] = useState<string | null>(null);
    const preview = api.previewConfig;
    useEffect(() => {
        preview(draft);
    }, [draft, preview]);
    useEffect(() => () => preview(null), [preview]);
    const ev = evaluateDesign(model, draft);
    const changed = JSON.stringify(draft) !== JSON.stringify(api.cfg);
    const pct = Math.min(1.2, ev.utilisation);
    return (
        <div className="space-y-4">
            <header>
                <h2 className="text-[15px] font-bold">Customise the {model.name}</h2>
                <p className="text-[12.5px]" style={muted}>
                    The 3D view shows the design as you change it. Ratings are Practice simulation values.
                </p>
            </header>
            {model.customGroups.map((g) => (
                <fieldset key={g.id} className="space-y-1">
                    <legend className="text-[11px] font-bold uppercase tracking-[0.06em] mb-1" style={muted}>
                        {g.label} <span className="normal-case font-normal">({KIND[g.kind] ?? g.kind}{g.multi ? ', choose any' : ''})</span>
                    </legend>
                    {g.options.map((o) => {
                        const v = draft[g.id];
                        const on = Array.isArray(v) ? v.includes(o.id) : v === o.id;
                        return (
                            <label key={o.id} className="flex items-start gap-2 text-[12.5px] cursor-pointer rounded-sm px-1.5 py-1" style={on ? { background: 'var(--cad-hover)' } : undefined}>
                                <input type={g.multi ? 'checkbox' : 'radio'} name={`${model.id}-${g.id}`} className="mt-0.5" style={{ accentColor: CAD_ACCENT }} checked={on} onChange={() => setDraft(chooseOption(model, draft, g.id, o.id))} />
                                <span>
                                    <span className="font-semibold">{o.label}</span>
                                    <span className="block" style={muted}>
                                        {o.description}
                                        {o.capacityKg ? ` Capacity ${o.capacityKg > 0 ? '' : 'change '}${o.capacityKg} kg.` : ''}
                                        {o.loadKg ? ` Adds ${o.loadKg} kg.` : ''}
                                        {o.reachMm ? ` Reach ${o.reachMm > 0 ? '+' : ''}${o.reachMm} mm.` : ''}
                                    </span>
                                </span>
                            </label>
                        );
                    })}
                </fieldset>
            ))}
            <section className="rounded-sm p-2 space-y-2" style={{ border: '1px solid var(--cad-line)' }} aria-label="Design check">
                <SectionTitle>Design check (Practice simulation)</SectionTitle>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[12.5px]">
                    <dt style={muted}>Rated capacity</dt>
                    <dd>{Math.round(ev.capacityKg * 10) / 10} kg</dd>
                    <dt style={muted}>Load (tool, sensors, workpiece)</dt>
                    <dd>{Math.round(ev.loadKg * 10) / 10} kg</dd>
                    {ev.reachMm > 0 && (
                        <>
                            <dt style={muted}>Reach or stroke</dt>
                            <dd>{ev.reachMm} mm</dd>
                        </>
                    )}
                </dl>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--cad-hover)' }} aria-label={`Capacity used: ${Math.round(ev.utilisation * 100)} percent`}>
                    <div className="h-full" style={{ width: `${Math.min(100, (pct / 1.2) * 100)}%`, background: ev.utilisation > 1 ? CAD_ACCENT : ev.utilisation > 0.85 ? CAD_WARN : CAD_GOOD }} />
                </div>
                {ev.issues.length === 0 ? (
                    <Message tone="good">The design is valid.</Message>
                ) : (
                    ev.issues.map((i) => (
                        <Message key={i.text} tone={i.level === 'error' ? 'bad' : 'info'}>
                            {i.level === 'error' ? 'Error: ' : i.level === 'warning' ? 'Warning: ' : ''}
                            {i.text}
                        </Message>
                    ))
                )}
                <div className="flex flex-wrap gap-2">
                    <PBtn
                        primary
                        disabled={!ev.ok || !changed}
                        onClick={() => {
                            api.applyConfig(draft);
                            setNote('Applied: Learn, Explore, Assemble and Repair now use this design.');
                        }}
                    >
                        Apply to the workspace
                    </PBtn>
                    <PBtn onClick={() => setDraft(configWithDefaults(model, null))}>Default design</PBtn>
                    <PBtn onClick={() => setDraft(api.cfg)} disabled={!changed}>
                        Undo changes
                    </PBtn>
                </div>
            </section>
            <section className="space-y-2">
                <SectionTitle>Saved designs</SectionTitle>
                <div className="flex gap-2">
                    <input aria-label="Design name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Design name" className="flex-1 min-w-0 h-7 px-2 rounded-sm text-[12.5px] bg-transparent" style={{ border: '1px solid var(--cad-line)' }} />
                    <PBtn
                        disabled={!ev.ok}
                        onClick={() => {
                            const d = saveDesign(model.id, name, draft);
                            setSaved(loadDesigns(model.id));
                            setName('');
                            setNote(`Saved "${d.name}" in this browser.`);
                        }}
                    >
                        Save
                    </PBtn>
                </div>
                {saved.length === 0 ? (
                    <p className="text-[12px]" style={muted}>
                        No saved designs for this robot yet. Designs are kept in this browser only.
                    </p>
                ) : (
                    <ul className="space-y-1">
                        {saved.map((d) => (
                            <li key={d.id} className="flex items-center gap-2 text-[12.5px]">
                                <span className="flex-1 min-w-0 truncate" title={new Date(d.savedAt).toLocaleString()}>
                                    {d.name}
                                </span>
                                <PBtn onClick={() => setDraft(configWithDefaults(model, d.config))}>Load</PBtn>
                                <PBtn
                                    onClick={() => {
                                        deleteDesign(d.id);
                                        setSaved(loadDesigns(model.id));
                                    }}
                                >
                                    Delete
                                </PBtn>
                            </li>
                        ))}
                    </ul>
                )}
                {note && <Message tone="info">{note}</Message>}
            </section>
            <Compare api={api} draft={draft} saved={saved} onShow={setDraft} />
        </div>
    );
}

/* ---------------- Compare configurations ---------------- */

function Compare({ api, draft, saved, onShow }: { api: WsApi; draft: RobotConfig; saved: SavedDesign[]; onShow: (c: RobotConfig) => void }) {
    const { model } = api;
    const choices = useMemo(
        () => [
            { id: 'draft', label: 'Design being edited', config: draft },
            { id: 'applied', label: 'Applied design', config: api.cfg },
            { id: 'default', label: 'Default design', config: configWithDefaults(model, null) },
            ...saved.map((d) => ({ id: d.id, label: `Saved: ${d.name}`, config: configWithDefaults(model, d.config) })),
        ],
        [draft, api.cfg, model, saved],
    );
    const [a, setA] = useState('draft');
    const [b, setB] = useState('default');
    const A = choices.find((c) => c.id === a) ?? choices[0];
    const B = choices.find((c) => c.id === b) ?? choices[2];
    const label = (cfg: RobotConfig, gid: string) => {
        const g = model.customGroups.find((x) => x.id === gid)!;
        const v = cfg[gid];
        const ids = Array.isArray(v) ? v : v ? [v] : [];
        return ids.map((id) => g.options.find((o) => o.id === id)?.label ?? id).join(', ') || 'None';
    };
    const eA = evaluateDesign(model, A.config);
    const eB = evaluateDesign(model, B.config);
    const nA = activeComponents(model, A.config).filter((c) => c.category !== 'assembly').length;
    const nB = activeComponents(model, B.config).filter((c) => c.category !== 'assembly').length;
    const r1 = (v: number) => String(Math.round(v * 10) / 10);
    const rows: [string, string, string][] = [
        ...model.customGroups.map((g) => [g.label, label(A.config, g.id), label(B.config, g.id)] as [string, string, string]),
        ['Rated capacity (kg)', r1(eA.capacityKg), r1(eB.capacityKg)],
        ['Load (kg)', r1(eA.loadKg), r1(eB.loadKg)],
        ['Capacity used', `${Math.round(eA.utilisation * 100)} %`, `${Math.round(eB.utilisation * 100)} %`],
        ...(eA.reachMm > 0 || eB.reachMm > 0 ? [['Reach or stroke (mm)', String(eA.reachMm), String(eB.reachMm)] as [string, string, string]] : []),
        ['Components', String(nA), String(nB)],
        ['Design check', eA.ok ? 'Valid' : `${eA.issues.filter((i) => i.level === 'error').length} errors`, eB.ok ? 'Valid' : `${eB.issues.filter((i) => i.level === 'error').length} errors`],
    ];
    const pick = (v: string, set: (x: string) => void, l: string) => (
        <select aria-label={l} value={v} onChange={(e) => set(e.target.value)} className="min-w-0 w-full h-7 px-1 rounded-sm text-[12px] bg-transparent" style={{ border: '1px solid var(--cad-line)' }}>
            {choices.map((c) => (
                <option key={c.id} value={c.id}>
                    {c.label}
                </option>
            ))}
        </select>
    );
    const diff = rows.filter((r) => r[1] !== r[2]).length;
    return (
        <section className="space-y-2" aria-label="Compare configurations">
            <SectionTitle>Compare configurations</SectionTitle>
            <div className="grid grid-cols-2 gap-2">
                {pick(a, setA, 'First design')}
                {pick(b, setB, 'Second design')}
            </div>
            <table className="w-full text-[12px] border-collapse">
                <thead>
                    <tr style={muted}>
                        <th className="text-left font-semibold py-0.5">Item</th>
                        <th className="text-left font-semibold py-0.5">{A.label}</th>
                        <th className="text-left font-semibold py-0.5">{B.label}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([k, x, y]) => (
                        <tr key={k} style={{ borderTop: '1px solid var(--cad-line)', ...(x !== y ? { background: 'var(--cad-hover)' } : {}) }}>
                            <th scope="row" className="text-left font-normal py-0.5 pr-2" style={muted}>
                                {k}
                            </th>
                            <td className="py-0.5 pr-2" style={x !== y ? { fontWeight: 600 } : undefined}>
                                {x}
                            </td>
                            <td className="py-0.5" style={x !== y ? { fontWeight: 600 } : undefined}>
                                {y}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p className="text-[11.5px]" style={muted}>
                {diff === 0 ? 'The two designs are the same.' : `${diff} differences, highlighted.`} Ratings are Practice simulation values.
            </p>
            <div className="flex flex-wrap gap-1.5">
                <PBtn onClick={() => onShow(A.config)}>Show the first in 3D</PBtn>
                <PBtn onClick={() => onShow(B.config)}>Show the second in 3D</PBtn>
            </div>
        </section>
    );
}
