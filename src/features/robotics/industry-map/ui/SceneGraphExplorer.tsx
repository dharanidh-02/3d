'use client';

import { useMemo } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { Block, Chips, EvidenceChip } from '../../ui/evidence';
import { EmptyState } from '../../ui/states';
import { SCENE_GRAPH_SEQUENCE_TEXT } from '../data/sceneGraph';
import { partHref } from '../engine/hrefs';
import { getSceneNodeDetail, getSceneTree } from '../queries/factory';
import { ObjectViewer } from './ObjectViewer';
import { CrossLinkList, H2, Intro } from './shared';

/** Scene graph drill-down: tree, parent and child navigation, model and details for each item. */
export function SceneGraphExplorer({
    nodeId,
    onOpenNode,
    onOpenObject,
    factoryNodeId = null,
    onShowIn3D,
}: {
    nodeId: string;
    onOpenNode: (nodeId: string) => void;
    onOpenObject: (zoneId: string, objectId: string) => void;
    /** The 3D factory item that stands for this scene graph item, when the 3D factory has it. */
    factoryNodeId?: string | null;
    onShowIn3D?: (factoryNodeId: string) => void;
}) {
    const tree = useMemo(() => getSceneTree(), []);
    const d = useMemo(() => getSceneNodeDetail(nodeId), [nodeId]);
    return (
        <section aria-labelledby="sec-scene" className="space-y-4">
            <H2 id="sec-scene">Scene graph drill-down</H2>
            <Intro>The research gives one drill-down path through the factory, from the whole building to the parts inside one robot joint and on through the cell equipment. Select any item to see its parent, its children and what is recorded for it.</Intro>
            <div className="card bg-sunk p-3 text-[13px]">
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                    Research sequence <EvidenceChip label="Verified" />
                </div>
                <p className="mt-1">{SCENE_GRAPH_SEQUENCE_TEXT}</p>
                <p className="text-muted text-[12px] mt-1">Source: Sector Research §7, p. 58</p>
            </div>
            <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
                <nav aria-label="Scene graph tree" className="card p-3 min-w-0 self-start overflow-x-auto">
                    <ul className="min-w-[250px]">
                        {tree.map(({ node, depth, childCount }) => {
                            const on = node.id === nodeId;
                            return (
                                <li key={node.id} style={{ paddingLeft: `${depth * 14}px` }}>
                                    <button
                                        type="button"
                                        aria-current={on ? 'true' : undefined}
                                        onClick={() => onOpenNode(node.id)}
                                        className={`w-full text-left px-2 py-1.5 text-[13px] rounded-sm flex items-center gap-2 ${on ? 'bg-accent-soft text-accent font-bold' : 'hover:bg-sunk'}`}
                                    >
                                        <span className="text-muted text-[11px] w-5 shrink-0">{node.order}</span>
                                        <span className="min-w-0">{node.name}</span>
                                        {childCount > 0 && <span className="text-muted text-[11px] ml-auto shrink-0">{childCount}</span>}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="text-muted text-[12px] mt-2 px-2">The left number is the position in the research sequence. The right number is how many items sit inside.</p>
                </nav>
                {!d ? (
                    <EmptyState title="Item not found">Choose an item from the tree.</EmptyState>
                ) : (
                    <div className="card p-5 min-w-0">
                        <div className="text-muted text-[12px] font-semibold">
                            Item {d.node.order} of {tree.length} · {d.zone.name}
                        </div>
                        <h3 className="font-bold text-[20px] leading-tight">{d.node.name}</h3>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            {d.parent ? (
                                <button type="button" className="btn btn-sm" onClick={() => onOpenNode(d.parent!.id)}>
                                    Up to {d.parent.name}
                                </button>
                            ) : (
                                <span className="chip bg-sunk text-muted">Top of the scene graph</span>
                            )}
                            <span className="flex flex-wrap items-center gap-2 text-[13px]">
                                <EvidenceChip label={d.node.parentEvidence} /> {d.node.parentNote}
                            </span>
                        </div>
                        <div className="mt-3">
                            {factoryNodeId && onShowIn3D ? (
                                <button type="button" className="btn btn-sm btn-primary" onClick={() => onShowIn3D(factoryNodeId)}>
                                    Show in the 3D factory
                                </button>
                            ) : (
                                <p className="text-muted text-[13px]">The 3D factory has no separate item for this level of the scene graph.</p>
                            )}
                        </div>
                        <Block title={`Inside ${d.node.name} (${d.children.length})`}>
                            {d.children.length ? (
                                <ul className="flex flex-wrap gap-2">
                                    {d.children.map((c) => (
                                        <li key={c.id}>
                                            <button type="button" className="btn btn-sm" onClick={() => onOpenNode(c.id)}>
                                                {c.name}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-muted text-[14px]">The research scene graph does not go further down from here.</p>
                            )}
                        </Block>
                        {d.machine && (
                            <Block title="Research machine">
                                <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
                                    {d.machine.id} {d.machine.name} <EvidenceChip label="Verified" />
                                </div>
                                <p className="text-[14px] mt-1">{d.machine.description}</p>
                            </Block>
                        )}
                        {d.components.map((c) => (
                            <Block key={c.component.id} title={`Component: ${c.component.name}`}>
                                <div className="flex flex-wrap items-center gap-2">
                                    <EvidenceChip label={c.evidence.label} />
                                    <span className="text-muted text-[12px]">{c.evidence.note}</span>
                                </div>
                                <p className="text-[14px] mt-1">{c.overview}</p>
                                <dl className="mt-2 grid gap-3 sm:grid-cols-2 text-[14px]">
                                    <div>
                                        <dt className="font-semibold">Function</dt>
                                        <dd>{c.component.primaryFunction}</dd>
                                    </div>
                                    <div>
                                        <dt className="font-semibold">Why it matters</dt>
                                        <dd>{c.component.systemImportance}</dd>
                                    </div>
                                    <div className="sm:col-span-2">
                                        <dt className="font-semibold">If it fails or is removed</dt>
                                        <dd>{c.component.removalOrFailureImpact}</dd>
                                    </div>
                                </dl>
                                {c.operatingParameters.length > 0 && (
                                    <div className="mt-2">
                                        <div className="font-semibold text-[14px] mb-1">Operating parameters</div>
                                        <Chips items={c.operatingParameters} />
                                    </div>
                                )}
                                <Link href={partHref(c.component.id)} className="text-accent underline font-semibold text-[14px] inline-block mt-2">
                                    Open {c.component.name} in Parts Explorer
                                </Link>
                            </Block>
                        ))}
                        {!d.machine && d.components.length === 0 && (
                            <Block title="What is recorded">
                                <p className="text-[14px]">
                                    Object table row: {d.object.object}. What the learner sees: {d.object.whatLearnerSees}.
                                </p>
                                <p className="text-muted text-[13px] mt-1">Parts Explorer has no separate record for this item. No specification is stated for it.</p>
                            </Block>
                        )}
                        <Block title="Interactive model">
                            <p className="text-muted text-[13px] mb-2">
                                Interactions are those the research lists for the object-table row &quot;{d.object.object}&quot;.
                            </p>
                            <ObjectViewer key={d.node.id} objectKey={d.node.id} objectId={d.node.objectId} title={d.node.name} parts={d.parts} onOpenSceneNode={onOpenNode} />
                        </Block>
                        <div className="grid gap-4 md:grid-cols-2">
                            <Block title="Glossary terms">
                                <CrossLinkList links={d.terms} empty="No glossary term recorded." />
                            </Block>
                            <Block title="Elsewhere on the map">
                                <ul className="space-y-1 text-[14px]">
                                    <li>
                                        <button type="button" className="text-accent underline font-semibold text-left" onClick={() => onOpenObject(d.object.zoneId, d.object.id)}>
                                            {d.object.object} in the digital factory
                                        </button>
                                    </li>
                                    {d.product && (
                                        <li>
                                            <Link href={d.product.href} className="text-accent underline font-semibold">
                                                {d.product.label} teardown
                                            </Link>
                                        </li>
                                    )}
                                </ul>
                            </Block>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
