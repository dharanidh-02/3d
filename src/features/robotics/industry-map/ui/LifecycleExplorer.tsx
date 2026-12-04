'use client';

import { useMemo } from 'react';
import { Block, Chips, EvidenceChip, Field, SelectButton, Sources } from '../../ui/evidence';
import { EmptyState } from '../../ui/states';
import type { LifecycleStage } from '../schemas/explorer';
import { LIFECYCLE_SAFETY_NOTE } from '../data/lifecycles';
import { getLifecycleStageDetail } from '../queries/explorer';
import { partLink, termLink } from '../queries/factory';
import { CrossLinkList, H2, Intro, ModuleLinkList } from './shared';
import { NODE_BY_ID } from '../factory3d/hierarchy';

const present = <T,>(xs: (T | null)[]): T[] => xs.filter((x): x is T => x !== null);

/**
 * One lifecycle as a navigable workflow. Used twice, once for the robot product lifecycle and
 * once for the robot cell lifecycle: the two are never merged into one sequence.
 */
export function LifecycleExplorer({
    id,
    title,
    intro,
    owner,
    stages,
    stageId,
    explored,
    onOpenStage,
    onShowIn3D,
}: {
    id: string;
    title: string;
    intro: string;
    owner: string;
    stages: LifecycleStage[];
    stageId: string;
    explored: string[];
    onOpenStage: (stageId: string) => void;
    /** Opens an item in the 3D factory. */
    onShowIn3D?: (factoryNodeId: string) => void;
}) {
    const d = useMemo(() => getLifecycleStageDetail(stageId), [stageId]);
    const seen = (sid: string) => explored.includes(`stage:${sid}`);
    return (
        <section aria-labelledby={id} className="space-y-4">
            <H2 id={id}>{title}</H2>
            <Intro>{intro}</Intro>
            <p className="text-[13px]">
                <span className="font-semibold">Run by:</span> {owner}
            </p>
            <div className="overflow-x-auto pb-1">
                <ol className="flex min-w-max items-center gap-1" aria-label={`${title} stages in order`}>
                    {stages.map((s, i) => (
                        <li key={s.id} className="flex items-center gap-1">
                            {i > 0 && (
                                <span className="text-muted" aria-hidden>
                                    &rarr;
                                </span>
                            )}
                            <button
                                type="button"
                                aria-current={s.id === stageId ? 'step' : undefined}
                                onClick={() => onOpenStage(s.id)}
                                className={`btn btn-sm ${s.id === stageId ? 'btn-primary' : ''}`}
                                title={seen(s.id) ? 'Opened' : 'Not opened yet'}
                            >
                                {s.order}. {s.name}
                            </button>
                        </li>
                    ))}
                </ol>
            </div>
            <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
                <ol className="space-y-2 hidden lg:block" aria-label={`${title} stage list`}>
                    {stages.map((s) => (
                        <li key={s.id}>
                            <SelectButton active={s.id === stageId} onClick={() => onOpenStage(s.id)}>
                                <span className="text-muted text-[12px] font-semibold mr-2">{s.order}</span>
                                <span className="font-bold text-[14px]">{s.name}</span>
                                {seen(s.id) && <span className="chip bg-good-soft text-good ml-2">Opened</span>}
                            </SelectButton>
                        </li>
                    ))}
                </ol>
                {!d ? (
                    <EmptyState title="Stage not found">Choose a stage from the sequence.</EmptyState>
                ) : (
                    <div className="card p-5 min-w-0">
                        <div className="text-muted text-[12px] font-semibold">
                            Stage {d.stage.order} of {stages.length}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-[20px]">{d.stage.name}</h3>
                            <EvidenceChip label="Verified" />
                        </div>
                        <Block title="Purpose and activities">
                            <ul className="list-disc pl-5 text-[14px] space-y-0.5">
                                {d.stage.activities.map((a) => (
                                    <li key={a}>{a}</li>
                                ))}
                            </ul>
                            <p className="text-muted text-[12px] mt-1">The research tables give the detailed operations of each stage. They do not state a separate purpose.</p>
                            {d.stage.tableRows && d.stage.tableRows.length > 0 && (
                                <p className="text-muted text-[12px] mt-1 flex flex-wrap items-center gap-2">
                                    <EvidenceChip label="Inferred" /> Operations from the §6.0.2 table rows: {d.stage.tableRows.join('; ')}.
                                </p>
                            )}
                        </Block>
                        {d.stage.delivery && (
                            <Block title={`Delivery detail (research §6.1: ${d.stage.delivery.tableStage})`}>
                                <dl className="grid gap-3 sm:grid-cols-2 text-[14px]">
                                    {(
                                        [
                                            ['Who', d.stage.delivery.who],
                                            ['Tools', d.stage.delivery.tools],
                                            ['Key decisions', d.stage.delivery.decisions],
                                            ['Outputs', d.stage.delivery.outputs],
                                            ['Validation', d.stage.delivery.validation],
                                            ['Common mistakes', d.stage.delivery.mistakes],
                                            ['Failure points', d.stage.delivery.failurePoints],
                                        ] as [string, string[]][]
                                    ).map(([k, v]) => (
                                        <div key={k}>
                                            <dt className="font-semibold">{k}</dt>
                                            <dd>{v.join('; ')}</dd>
                                        </div>
                                    ))}
                                </dl>
                                <p className="text-muted text-[12px] mt-2 flex flex-wrap items-center gap-2">
                                    <EvidenceChip label="Verified" /> Source: Sector Research §6.1, p. {d.stage.delivery.page}
                                </p>
                            </Block>
                        )}
                        <div className="grid gap-4 md:grid-cols-2">
                            <Block title="Main roles (as in the research)">
                                <Chips items={d.stage.roleNames} />
                                {d.roles.length > 0 && (
                                    <p className="text-muted text-[12px] mt-2 flex flex-wrap items-center gap-2">
                                        <EvidenceChip label="Inferred" /> Platform roles: {d.roles.map((r) => r.name).join(', ')}
                                    </p>
                                )}
                            </Block>
                            <Block title="Key outputs">
                                <Chips items={d.stage.keyOutputs} tone="bg-good-soft text-good" />
                            </Block>
                        </div>
                        <Field label={d.stage.delivery ? 'Inputs (research §6.1)' : 'Inputs (outputs of the previous stage)'} e={d.inputs} />
                        <Field label="Validation requirements" e={d.stage.validationRequirements} />
                        <Field label="Safety" e={LIFECYCLE_SAFETY_NOTE} />
                        <Block title="Related equipment and systems">
                            {d.machines.length > 0 && <Chips items={d.machines.map((m) => `${m.id} ${m.name}`)} />}
                            <div className={d.machines.length ? 'mt-3' : ''}>
                                <CrossLinkList links={present(d.components.map((c) => partLink(c.id)))} empty={d.machines.length ? 'No component recorded for this stage.' : 'No equipment recorded for this stage.'} />
                            </div>
                            {(d.machines.length > 0 || d.components.length > 0) && (
                                <p className="text-muted text-[12px] mt-2 flex flex-wrap items-center gap-2">
                                    <EvidenceChip label="Inferred" /> Matching the stage to platform machines and components.
                                </p>
                            )}
                        </Block>
                        {onShowIn3D && d.stage.factoryNodeIds && d.stage.factoryNodeIds.length > 0 && (
                            <Block title="See it in the 3D factory">
                                <ul className="flex flex-wrap gap-2">
                                    {d.stage.factoryNodeIds
                                        .filter((fid) => NODE_BY_ID.has(fid))
                                        .map((fid) => (
                                            <li key={fid}>
                                                <button type="button" className="btn btn-sm whitespace-normal h-auto" onClick={() => onShowIn3D(fid)}>
                                                    {NODE_BY_ID.get(fid)!.name}
                                                </button>
                                            </li>
                                        ))}
                                </ul>
                                <p className="text-muted text-[12px] mt-2 flex flex-wrap items-center gap-2">
                                    <EvidenceChip label="Inferred" /> Matching the stage to items of the practice factory is a platform mapping. The factory is an educational simulation, not a real cell project.
                                </p>
                            </Block>
                        )}
                        <Block title="Related learning modules">
                            <ModuleLinkList moduleIds={d.links.moduleIds} />
                        </Block>
                        {d.links.glossaryIds.length > 0 && (
                            <Block title="Glossary terms">
                                <CrossLinkList links={present(d.links.glossaryIds.map(termLink))} empty="No glossary term recorded." />
                            </Block>
                        )}
                        {d.linkedStages.length > 0 && (
                            <Block title="Linked stages in the other lifecycle">
                                <ul className="space-y-2">
                                    {d.linkedStages.map(({ link, stage }) => (
                                        <li key={link.id} className="text-[14px]">
                                            <button type="button" className="text-accent underline font-semibold text-left" onClick={() => onOpenStage(stage.id)}>
                                                {stage.lifecycle === 'robot-product' ? 'Robot lifecycle' : 'Robot cell lifecycle'}: {stage.name}
                                            </button>{' '}
                                            <EvidenceChip label={link.evidence} />
                                            <p className="text-muted text-[13px]">{link.relationship}</p>
                                        </li>
                                    ))}
                                </ul>
                            </Block>
                        )}
                        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                            <button type="button" className="btn btn-sm whitespace-normal h-auto" disabled={!d.previous} onClick={() => d.previous && onOpenStage(d.previous.id)}>
                                {d.previous ? `Previous: ${d.previous.name}` : 'First stage'}
                            </button>
                            <button type="button" className="btn btn-sm whitespace-normal h-auto" disabled={!d.next} onClick={() => d.next && onOpenStage(d.next.id)}>
                                {d.next ? `Next: ${d.next.name}` : 'Last stage'}
                            </button>
                        </div>
                        <Sources sources={d.stage.sources} />
                    </div>
                )}
            </div>
        </section>
    );
}
