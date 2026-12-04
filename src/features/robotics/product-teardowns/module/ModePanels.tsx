'use client';

/**
 * Teardown module: the Program and Commission panels of the CAD workspace.
 *
 * Program runs the product's practice programme (supplied by the sector) through the simulation's
 * own controls, so an interlock refuses a step exactly as the control panel would. Commission is a
 * general pre-start checklist; ticking it records the learner's own checks and tests nothing.
 */

import { useState } from 'react';
import type { Programme, ProgrammeAction, ProgrammeRefusal } from './programme';

const box = { border: '1px solid var(--cad-line)', background: 'var(--cad-bg)' };
const boxActive = { border: '1px solid rgb(214,48,44)', background: 'var(--cad-bg)' };
const muted = { color: 'var(--cad-muted)' };
const button = { border: '1px solid var(--cad-line)', background: 'var(--cad-bar)', color: 'var(--cad-fg)' };

export function ProgramModePanel({ programme, onRun }: { programme: Programme | undefined; onRun: (actions: ProgrammeAction[], what: string) => ProgrammeRefusal | null }) {
    const [activeStepId, setActiveStepId] = useState<string | null>(null);
    const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);

    if (!programme) return <p className="text-[13px]" style={muted}>No practice programme is defined for this product. Use the controls in Operate mode.</p>;

    const run = (actions: ProgrammeAction[], what: string) => {
        const refused = onRun(actions, what);
        setOutcome(refused ? { ok: false, text: `Stopped at "${refused.label}": ${refused.reason}` } : { ok: true, text: `${what}: done.` });
    };

    return (
        <div className="space-y-3 text-[13px]">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <div className="font-bold text-[15px]">{programme.title}</div>
                    <div className="text-[12px]" style={muted}>
                        {programme.style}
                    </div>
                </div>
                <button type="button" className="rounded px-2 py-1 text-[12px] font-semibold" style={button} onClick={() => run(programme.steps.flatMap((s) => s.actions), 'Full sequence')}>
                    Run full sequence
                </button>
            </div>
            <ol className="space-y-2">
                {programme.steps.map((step) => (
                    <li key={step.id} className="rounded p-2.5" style={activeStepId === step.id ? boxActive : box}>
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{step.label}</span>
                            <button
                                type="button"
                                className="rounded px-2 py-0.5 text-[11px] font-semibold"
                                style={button}
                                onClick={() => {
                                    setActiveStepId(step.id);
                                    run(step.actions, step.label);
                                }}
                            >
                                Run step
                            </button>
                        </div>
                        <p className="text-[12px] mt-1" style={muted}>
                            {step.detail}
                        </p>
                    </li>
                ))}
            </ol>
            {outcome && (
                <p role="status" className="text-[12px] font-semibold" style={{ color: outcome.ok ? 'var(--cad-fg)' : 'rgb(214,48,44)' }}>
                    {outcome.text}
                </p>
            )}
            <p className="text-[11.5px]" style={muted}>
                Each step goes through the same controls as Operate mode, so an interlock stops it in the same way. Values are a Practice simulation.
            </p>
        </div>
    );
}

const COMMISSION_CHECKS: { id: string; label: string; detail: string }[] = [
    { id: 'mech', label: 'Mechanical mounting and fasteners', detail: 'Mounting, alignment, guards and clearances are checked against the installation instructions.' },
    { id: 'power', label: 'Supply and protective earth', detail: 'Supply voltage, polarity, control supply and the protective earth connection are verified.' },
    { id: 'safety', label: 'Emergency stop and interlocks', detail: 'Each emergency stop and interlock is tested, including that a reset is needed afterwards.' },
    { id: 'io', label: 'Sensors, feedback and I/O', detail: 'Every input and feedback signal is checked for the right state and direction.' },
    { id: 'dryrun', label: 'Reduced-speed first run and sign-off', detail: 'The first movement is made at reduced speed before normal operation is released.' },
];

export function CommissionModePanel({ productName }: { productName: string }) {
    const [checked, setChecked] = useState<Record<string, boolean>>({});
    const doneCount = COMMISSION_CHECKS.filter((c) => checked[c.id]).length;

    return (
        <div className="space-y-3 text-[13px]">
            <div className="flex items-start justify-between gap-2">
                <div>
                    <div className="font-bold text-[15px]">Commissioning checklist: {productName}</div>
                    <div className="text-[12px]" style={muted}>
                        {doneCount} of {COMMISSION_CHECKS.length} checks ticked
                    </div>
                </div>
                <button type="button" className="rounded px-2 py-0.5 text-[11px] font-semibold" style={button} onClick={() => setChecked({})}>
                    Clear
                </button>
            </div>
            <ul className="space-y-2">
                {COMMISSION_CHECKS.map((item) => (
                    <li key={item.id} className="rounded p-2.5" style={box}>
                        <label className="flex items-start gap-2.5 cursor-pointer">
                            <input type="checkbox" checked={!!checked[item.id]} onChange={(e) => setChecked({ ...checked, [item.id]: e.target.checked })} className="mt-0.5" />
                            <span>
                                <span className="font-semibold block">{item.label}</span>
                                <span className="text-[12px] block" style={muted}>
                                    {item.detail}
                                </span>
                            </span>
                        </label>
                    </li>
                ))}
            </ul>
            <p className="text-[11.5px]" style={muted}>
                A general checklist for learning the order of commissioning. Ticking a box records your own check; it does not test the model.
            </p>
        </div>
    );
}
