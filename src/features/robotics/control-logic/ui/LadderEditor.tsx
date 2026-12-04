'use client';

import type { ReactNode } from 'react';
import { addBranch, addElement, addGroup, addOutput, addRung, contactChoices, describeRung, moveElement, moveRung, removeBranch, removeElement, removeOutput, removeRung, setRungComment, updateElement, updateOutput, type LadderOutput, type LadderProgram, type LadderRung, type RungTrace } from '../engine/ladder';
import type { VariableDeclaration } from '../engine/program';

/**
 * Ladder Logic editor. It only edits the LadderProgram model through the engine's edit
 * operations and shows the power flow the engine traced; the model is what gets compiled and
 * executed. Editing is available while the PLC is stopped.
 */

const ON = 'border-good text-good';
const OFF = 'border-line text-muted';

function Wire({ on }: { on: boolean }) {
    return <span aria-hidden className={`self-center shrink-0 w-4 border-t-2 ${on ? 'border-good' : 'border-line'}`} />;
}

function Pick({ label, value, options, onChange, disabled }: { label: string; value: string; options: string[]; onChange: (v: string) => void; disabled: boolean }) {
    return (
        <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="w-full rounded border border-line bg-surface px-1 py-0.5 text-[12px]">
            <option value="">Choose</option>
            {options.map((o) => (
                <option key={o} value={o}>
                    {o}
                </option>
            ))}
        </select>
    );
}

function Tiny({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
    return (
        <button type="button" aria-label={label} title={label} onClick={onClick} className="rounded border border-line px-1.5 text-[12px] leading-5 hover:bg-sunk">
            {children}
        </button>
    );
}

const OUTPUT_SYMBOL: Record<LadderOutput['kind'], string> = { coil: '-( )-', set: '-(S)-', reset: '-(R)-', TON: 'TON', TOF: 'TOF', CTU: 'CTU' };
const OUTPUT_KINDS: LadderOutput['kind'][] = ['coil', 'set', 'reset', 'TON', 'TOF', 'CTU'];

function Rung({ rung, index, count, ladder, variables, trace, energised, editable, hasError, onChange }: { rung: LadderRung; index: number; count: number; ladder: LadderProgram; variables: VariableDeclaration[]; trace: RungTrace | null; energised: (o: LadderOutput) => boolean; editable: boolean; hasError: boolean; onChange: (l: LadderProgram) => void }) {
    const contacts = contactChoices(variables);
    const bools = variables.filter((v) => v.type === 'BOOL' && v.kind !== 'input').map((v) => v.name);
    const instances = (type: string) => variables.filter((v) => v.type === type).map((v) => v.name);
    const power = trace?.power ?? false;
    return (
        <div className={`card p-3 space-y-2 ${hasError ? 'border-bad' : ''}`} aria-label={`Rung ${index + 1}: ${describeRung(rung)}`}>
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[14px]">Rung {index + 1}</span>
                <span className={`chip ${trace ? (power ? 'bg-good-soft text-good' : 'bg-sunk text-muted') : 'bg-sunk text-muted'}`}>{trace ? (power ? 'Power' : 'No power') : 'Not run'}</span>
                <input aria-label={`Comment for rung ${index + 1}`} value={rung.comment} disabled={!editable} onChange={(e) => onChange(setRungComment(ladder, rung.id, e.target.value))} placeholder="Comment" className="flex-1 min-w-0 basis-40 bg-transparent text-muted text-[13px] border-b border-line px-1" />
                {editable && (
                    <span className="flex gap-1">
                        {index > 0 && (
                            <Tiny label={`Move rung ${index + 1} up`} onClick={() => onChange(moveRung(ladder, rung.id, -1))}>
                                Up
                            </Tiny>
                        )}
                        {index < count - 1 && (
                            <Tiny label={`Move rung ${index + 1} down`} onClick={() => onChange(moveRung(ladder, rung.id, 1))}>
                                Down
                            </Tiny>
                        )}
                        <Tiny label={`Remove rung ${index + 1}`} onClick={() => onChange(removeRung(ladder, rung.id))}>
                            Remove
                        </Tiny>
                    </span>
                )}
            </div>

            <div className="overflow-x-auto relative">
                <div className="flex items-stretch min-w-max py-1">
                    <span aria-hidden className="w-1 bg-accent rounded shrink-0" />
                    <Wire on={!!trace} />
                    {rung.groups.map((group, gi) => {
                        const gt = trace?.groups[gi];
                        return (
                            <div key={group.id} className="flex items-stretch">
                                <div className={`flex flex-col justify-center gap-1 px-1 ${group.branches.length > 1 ? 'border-x-2 border-line rounded' : ''}`}>
                                    {group.branches.map((branch, bi) => {
                                        const bt = gt?.branches[bi];
                                        return (
                                            <div key={branch.id} className="flex items-center">
                                                {branch.elements.length === 0 && <span className={`w-10 border-t-2 ${trace ? 'border-good' : 'border-line'}`} aria-label="Wire" />}
                                                {branch.elements.map((el, ei) => {
                                                    const on = bt?.elements[ei] ?? false;
                                                    return (
                                                        <div key={el.id} className="flex items-center">
                                                            <div className={`w-[132px] rounded border-2 px-1.5 py-1 text-center ${trace && on ? ON : OFF}`}>
                                                                <div className="font-mono text-[13px] font-bold" aria-hidden>
                                                                    {el.kind === 'compare' ? '-[ ]-' : el.negated ? '-|/|-' : '-| |-'}
                                                                </div>
                                                                {el.kind === 'contact' ? (
                                                                    <Pick label="Contact variable" value={el.variable} options={contacts} disabled={!editable} onChange={(v) => onChange(updateElement(ladder, rung.id, el.id, { variable: v }))} />
                                                                ) : (
                                                                    <input aria-label="Comparison" value={el.expression} disabled={!editable} onChange={(e) => onChange(updateElement(ladder, rung.id, el.id, { expression: e.target.value }))} placeholder="C1.CV >= 5" className="w-full rounded border border-line bg-surface px-1 py-0.5 text-[12px] font-mono" />
                                                                )}
                                                                {editable && (
                                                                    <div className="flex justify-center gap-1 mt-1">
                                                                        {el.kind === 'contact' && (
                                                                            <Tiny label={el.negated ? 'Make normally open' : 'Make normally closed'} onClick={() => onChange(updateElement(ladder, rung.id, el.id, { negated: !el.negated }))}>
                                                                                {el.negated ? 'NO' : 'NC'}
                                                                            </Tiny>
                                                                        )}
                                                                        <Tiny label="Move left" onClick={() => onChange(moveElement(ladder, rung.id, el.id, -1))}>
                                                                            &lt;
                                                                        </Tiny>
                                                                        <Tiny label="Move right" onClick={() => onChange(moveElement(ladder, rung.id, el.id, 1))}>
                                                                            &gt;
                                                                        </Tiny>
                                                                        <Tiny label="Remove element" onClick={() => onChange(removeElement(ladder, rung.id, el.id))}>
                                                                            x
                                                                        </Tiny>
                                                                    </div>
                                                                )}
                                                            </div>
                                                            {ei < branch.elements.length - 1 && <Wire on={!!trace && bt!.elements.slice(0, ei + 1).every(Boolean)} />}
                                                        </div>
                                                    );
                                                })}
                                                {editable && (
                                                    <span className="flex flex-col gap-1 ml-1">
                                                        <Tiny label="Add a contact to this branch" onClick={() => onChange(addElement(ladder, rung.id, branch.id, 'contact'))}>
                                                            + Contact
                                                        </Tiny>
                                                        <Tiny label="Add a comparison to this branch" onClick={() => onChange(addElement(ladder, rung.id, branch.id, 'compare'))}>
                                                            + Compare
                                                        </Tiny>
                                                        {(group.branches.length > 1 || rung.groups.length > 1) && (
                                                            <Tiny label="Remove this branch" onClick={() => onChange(removeBranch(ladder, rung.id, branch.id))}>
                                                                Remove branch
                                                            </Tiny>
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })}
                                    {editable && (
                                        <Tiny label="Add a parallel branch (OR)" onClick={() => onChange(addBranch(ladder, rung.id, group.id))}>
                                            + Parallel branch
                                        </Tiny>
                                    )}
                                </div>
                                <Wire on={gt?.power ?? false} />
                            </div>
                        );
                    })}
                    {editable && (
                        <span className="self-center mr-2">
                            <Tiny label="Add a series group (AND)" onClick={() => onChange(addGroup(ladder, rung.id))}>
                                + Series
                            </Tiny>
                        </span>
                    )}
                    <div className="flex flex-col justify-center gap-1">
                        {rung.outputs.map((o) => {
                            const on = !!trace && energised(o);
                            return (
                                <div key={o.id} className={`w-[168px] rounded border-2 px-1.5 py-1 text-center ${on ? ON : OFF}`}>
                                    <div className="font-mono text-[13px] font-bold" aria-hidden>
                                        {OUTPUT_SYMBOL[o.kind]}
                                    </div>
                                    {'variable' in o ? (
                                        <Pick label="Coil variable" value={o.variable} options={bools} disabled={!editable} onChange={(v) => onChange(updateOutput(ladder, rung.id, o.id, { variable: v }))} />
                                    ) : (
                                        <>
                                            <Pick label={`${o.kind} instance`} value={o.instance} options={instances(o.kind)} disabled={!editable} onChange={(v) => onChange(updateOutput(ladder, rung.id, o.id, { instance: v }))} />
                                            <label className="flex items-center justify-between gap-1 text-[12px] mt-1">
                                                {o.kind === 'CTU' ? 'Preset' : 'Preset (ms)'}
                                                <input type="number" min={0} value={o.kind === 'CTU' ? o.preset : o.presetMs} disabled={!editable} onChange={(e) => onChange(updateOutput(ladder, rung.id, o.id, o.kind === 'CTU' ? { preset: Number(e.target.value) } : { presetMs: Number(e.target.value) }))} className="w-20 rounded border border-line bg-surface px-1 py-0.5 text-[12px]" />
                                            </label>
                                            {o.kind === 'CTU' && <Pick label="Counter reset variable" value={o.resetVariable ?? ''} options={variables.filter((v) => v.type === 'BOOL').map((v) => v.name)} disabled={!editable} onChange={(v) => onChange(updateOutput(ladder, rung.id, o.id, { resetVariable: v || null }))} />}
                                        </>
                                    )}
                                    {editable && (
                                        <div className="mt-1">
                                            <Tiny label="Remove output" onClick={() => onChange(removeOutput(ladder, rung.id, o.id))}>
                                                x
                                            </Tiny>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        {rung.outputs.length === 0 && <span className="text-bad text-[12px]">No output</span>}
                    </div>
                    <Wire on={false} />
                    <span aria-hidden className="w-1 bg-accent rounded shrink-0" />
                </div>
            </div>

            {editable && (
                <div className="flex flex-wrap items-center gap-1 text-[12px]">
                    <span className="text-muted">Add output:</span>
                    {OUTPUT_KINDS.map((k) => (
                        <Tiny key={k} label={`Add ${k === 'coil' ? 'an output coil' : k === 'set' ? 'a set coil' : k === 'reset' ? 'a reset coil' : `a ${k}`}`} onClick={() => onChange(addOutput(ladder, rung.id, k))}>
                            {OUTPUT_SYMBOL[k]}
                        </Tiny>
                    ))}
                </div>
            )}
        </div>
    );
}

export function LadderEditor({ ladder, variables, traces, energised, editable, errorRungIds, onChange }: { ladder: LadderProgram; variables: VariableDeclaration[]; traces: Record<string, RungTrace> | null; energised: (o: LadderOutput) => boolean; editable: boolean; errorRungIds: string[]; onChange: (l: LadderProgram) => void }) {
    return (
        <div className="space-y-3">
            {ladder.rungs.length === 0 && <p className="text-muted text-[14px]">The program has no rungs. Add one to begin.</p>}
            {ladder.rungs.map((rung, i) => (
                <Rung key={rung.id} rung={rung} index={i} count={ladder.rungs.length} ladder={ladder} variables={variables} trace={traces?.[rung.id] ?? null} energised={energised} editable={editable} hasError={errorRungIds.includes(rung.id)} onChange={onChange} />
            ))}
            {editable ? (
                <button type="button" className="btn btn-sm" onClick={() => onChange(addRung(ladder))}>
                    Add rung
                </button>
            ) : (
                <p className="text-muted text-[13px]">Stop the PLC to edit the program.</p>
            )}
            <p className="text-muted text-[12px]">Green: the contact passes power or the coil is energised, from the PLC memory after the last scan. Contacts in a row are AND; branches stacked in a box are OR.</p>
        </div>
    );
}
