'use client';

import { useMemo, useState } from 'react';
import { Link } from '@/features/sector-shell/nav';
import { Glyph } from '@/platform/ui/Glyph';
import { DASHBOARD_MODULES } from '@/features/robotics/dashboard/registry';
import { EvidenceChip, EvidenceLegend, Block, Chips, SelectButton } from '@/features/robotics/ui/evidence';
import {
    REFERENCE_LIBRARY_CATEGORIES,
    getAllReferences,
    filterReferences,
    searchReferences,
    getRelatedReferences,
    getOfficialResourceUrl,
} from '../queries/retrieval';
import type {
    ReferenceCategory,
    ReferenceFilterCriteria,
    ResourceAvailability,
    StandardRecord,
    UnifiedReferenceItem,
} from '../schemas/types';

type CategoryTab = 'all' | ReferenceCategory;

const KIND_LABELS: Record<UnifiedReferenceItem['kind'], string> = {
    standard: 'Standard',
    tool: 'Engineering Tool',
    software: 'Open-Source Software',
};

const STANDARD_FAMILIES: StandardRecord['family'][] = [
    'ISO 10218',
    'ISO 13849',
    'IEC 61131',
    'IEC 62443',
    'Related Safety & Machinery',
];

const AVAILABILITY_OPTIONS: ResourceAvailability[] = [
    'Commercial / Paywalled',
    'Open Source',
    'Free / Open Access',
    'Freemium / Academic',
];

const CLASSIFICATION_OPTIONS: Array<{ value: 'open-source' | 'proprietary' | 'mixed'; label: string }> = [
    { value: 'open-source', label: 'Open-Source' },
    { value: 'proprietary', label: 'Proprietary / Commercial' },
    { value: 'mixed', label: 'Mixed / Academic' },
];

function kindGlyph(item: UnifiedReferenceItem): 'nav-glossary' | 'robo-safety' | 'robo-plc' | 'robo-signal' | 'robo-line' | 'robo-ai' {
    if (item.kind === 'standard') {
        if (item.category === 'functional-safety-standards') return 'robo-safety';
        if (item.category === 'plc-and-industrial-control-standards') return 'robo-plc';
        if (item.category === 'industrial-cybersecurity-standards') return 'robo-signal';
        return 'nav-glossary';
    }
    if (item.kind === 'tool') return 'robo-line';
    return 'robo-ai';
}

function itemSummaryBadge(item: UnifiedReferenceItem): string {
    if (item.kind === 'standard') return `${item.standardNumber} (${item.editionInfo})`;
    if (item.kind === 'tool') return item.licensingInfo;
    return item.license;
}

export function ReferenceLibraryExplorer() {
    const allReferences = useMemo(() => getAllReferences(), []);
    const [activeCategory, setActiveCategory] = useState<CategoryTab>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [standardFamily, setStandardFamily] = useState<string>('');
    const [classification, setClassification] = useState<string>('');
    const [availability, setAvailability] = useState<string>('');
    const [moduleId, setModuleId] = useState<string>('');
    const [selectedId, setSelectedId] = useState<string>(allReferences[0]?.id ?? '');

    const moduleOptions = useMemo(() => {
        const usedIds = new Set(allReferences.flatMap((r) => r.relatedModuleIds));
        return DASHBOARD_MODULES.filter((m) => usedIds.has(m.id));
    }, [allReferences]);

    const filteredItems = useMemo(() => {
        const criteria: ReferenceFilterCriteria = {};
        if (activeCategory !== 'all') criteria.category = activeCategory;
        if (standardFamily) criteria.standardFamily = standardFamily as StandardRecord['family'];
        if (classification) criteria.classification = classification as 'open-source' | 'proprietary' | 'mixed';
        if (availability) criteria.availability = availability as ResourceAvailability;
        if (moduleId) criteria.moduleId = moduleId;

        const filteredPool = filterReferences(criteria);
        const q = searchQuery.trim();
        if (!q) return filteredPool;

        const filteredIds = new Set(filteredPool.map((item) => item.id));
        return searchReferences(q)
            .map((res) => res.item)
            .filter((item) => filteredIds.has(item.id));
    }, [activeCategory, standardFamily, classification, availability, moduleId, searchQuery]);

    const activeItem = useMemo(() => {
        return filteredItems.find((r) => r.id === selectedId) ?? filteredItems[0] ?? null;
    }, [filteredItems, selectedId]);

    const relatedReferences = useMemo(() => {
        return activeItem ? getRelatedReferences(activeItem.id) : [];
    }, [activeItem]);

    const relatedModules = useMemo(() => {
        if (!activeItem) return [];
        const byId = new Map(DASHBOARD_MODULES.map((m) => [m.id, m]));
        return activeItem.relatedModuleIds
            .map((id) => byId.get(id))
            .filter((m): m is NonNullable<typeof m> => Boolean(m));
    }, [activeItem]);

    const hasActiveFilters =
        activeCategory !== 'all' ||
        Boolean(searchQuery.trim()) ||
        Boolean(standardFamily) ||
        Boolean(classification) ||
        Boolean(availability) ||
        Boolean(moduleId);

    const clearFilters = () => {
        setActiveCategory('all');
        setSearchQuery('');
        setStandardFamily('');
        setClassification('');
        setAvailability('');
        setModuleId('');
    };

    const counts = useMemo(() => {
        const standards = allReferences.filter((r) => r.kind === 'standard').length;
        const tools = allReferences.filter((r) => r.kind === 'tool').length;
        const software = allReferences.filter((r) => r.kind === 'software').length;
        return { total: allReferences.length, standards, tools, software };
    }, [allReferences]);

    return (
        <div className="space-y-6">
            {/* Header */}
            <section className="card p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5 max-w-3xl">
                        <div className="flex items-center gap-2 text-[13px] text-muted">
                            <Glyph e="nav-glossary" size={16} />
                            <span>Knowledge &amp; Reference</span>
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight">Reference Library</h1>
                        <p className="text-sm text-muted">
                            Central engineering repository for robotics and industrial automation standards (ISO 10218,
                            ISO 13849, IEC 61131, IEC 62443), engineering design &amp; simulation tools, and verified
                            open-source software.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                        <span className="chip bg-sunk">{counts.total} Total Resources</span>
                        <span className="chip bg-sunk">{counts.standards} Standards</span>
                        <span className="chip bg-sunk">{counts.tools} Engineering Tools</span>
                        <span className="chip bg-sunk">{counts.software} Open-Source</span>
                    </div>
                </div>
                <EvidenceLegend />
            </section>

            {/* Category Tabs + Search & Combined Filters */}
            <section className="card p-5 space-y-4">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Reference Library Categories">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeCategory === 'all'}
                        onClick={() => setActiveCategory('all')}
                        className={`btn text-xs ${activeCategory === 'all' ? 'border-accent bg-accent-soft font-semibold' : ''}`}
                    >
                        All ({counts.total})
                    </button>
                    {REFERENCE_LIBRARY_CATEGORIES.map((cat) => {
                        const catCount = allReferences.filter((r) => r.category === cat.id).length;
                        const active = activeCategory === cat.id;
                        return (
                            <button
                                key={cat.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setActiveCategory(cat.id)}
                                className={`btn text-xs ${active ? 'border-accent bg-accent-soft font-semibold' : ''}`}
                            >
                                {cat.label} ({catCount})
                            </button>
                        );
                    })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="lg:col-span-2">
                        <label htmlFor="ref-search" className="block text-xs font-medium text-muted mb-1">
                            Search standards, tools, licenses, or domains
                        </label>
                        <div className="relative">
                            <input
                                id="ref-search"
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="e.g. ISO 10218, PLr, IEC 61131, Apache-2.0, ROS 2..."
                                className="w-full rounded-lg border border-line bg-sunk px-3 py-2 text-sm focus:outline-none focus:border-accent"
                            />
                        </div>
                    </div>

                    <div>
                        <label htmlFor="filter-family" className="block text-xs font-medium text-muted mb-1">
                            Standard Family
                        </label>
                        <select
                            id="filter-family"
                            value={standardFamily}
                            onChange={(e) => setStandardFamily(e.target.value)}
                            className="w-full rounded-lg border border-line bg-sunk px-2.5 py-2 text-sm focus:outline-none focus:border-accent"
                        >
                            <option value="">All families</option>
                            {STANDARD_FAMILIES.map((fam) => (
                                <option key={fam} value={fam}>
                                    {fam}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label htmlFor="filter-classification" className="block text-xs font-medium text-muted mb-1">
                            Classification
                        </label>
                        <select
                            id="filter-classification"
                            value={classification}
                            onChange={(e) => setClassification(e.target.value)}
                            className="w-full rounded-lg border border-line bg-sunk px-2.5 py-2 text-sm focus:outline-none focus:border-accent"
                        >
                            <option value="">All classifications</option>
                            {CLASSIFICATION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label htmlFor="filter-availability" className="block text-xs font-medium text-muted mb-1">
                            Availability
                        </label>
                        <select
                            id="filter-availability"
                            value={availability}
                            onChange={(e) => setAvailability(e.target.value)}
                            className="w-full rounded-lg border border-line bg-sunk px-2.5 py-2 text-sm focus:outline-none focus:border-accent"
                        >
                            <option value="">All availability</option>
                            {AVAILABILITY_OPTIONS.map((av) => (
                                <option key={av} value={av}>
                                    {av}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-3">
                        <label htmlFor="filter-module" className="text-xs font-medium text-muted">
                            Related Module:
                        </label>
                        <select
                            id="filter-module"
                            value={moduleId}
                            onChange={(e) => setModuleId(e.target.value)}
                            className="rounded-lg border border-line bg-sunk px-2.5 py-1.5 text-xs focus:outline-none focus:border-accent"
                        >
                            <option value="">All modules</option>
                            {moduleOptions.map((mod) => (
                                <option key={mod.id} value={mod.id}>
                                    {mod.name}
                                </option>
                            ))}
                        </select>
                        <span className="text-xs text-muted">
                            Showing {filteredItems.length} of {allReferences.length} resources
                        </span>
                    </div>

                    {hasActiveFilters && (
                        <button type="button" onClick={clearFilters} className="btn text-xs">
                            Clear filters
                        </button>
                    )}
                </div>
            </section>

            {/* Master-Detail Grid */}
            {filteredItems.length === 0 ? (
                <section className="card p-8 text-center space-y-3">
                    <p className="text-base font-semibold">No matching references found</p>
                    <p className="text-sm text-muted">
                        Try broadening your search query or clearing one or more active filters.
                    </p>
                    <div>
                        <button type="button" onClick={clearFilters} className="btn text-sm">
                            Reset all filters
                        </button>
                    </div>
                </section>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* Resource List */}
                    <div className="lg:col-span-5 space-y-2.5">
                        {filteredItems.map((item) => {
                            const selected = activeItem?.id === item.id;
                            return (
                                <SelectButton
                                    key={item.id}
                                    active={selected}
                                    onClick={() => setSelectedId(item.id)}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <Glyph e={kindGlyph(item)} size={16} />
                                            <span className="font-semibold text-sm">{item.name}</span>
                                        </div>
                                        <EvidenceChip label={item.evidence} />
                                    </div>
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                        <span className="chip bg-sunk text-xs">{KIND_LABELS[item.kind]}</span>
                                        <span className="chip bg-sunk text-xs">{itemSummaryBadge(item)}</span>
                                    </div>
                                    <p className="mt-2 text-xs text-muted line-clamp-2">{item.description}</p>
                                </SelectButton>
                            );
                        })}
                    </div>

                    {/* Resource Detail Panel */}
                    {activeItem && (
                        <div className="lg:col-span-7 card p-6 space-y-5">
                            <div className="space-y-2 border-b border-line pb-4">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="chip bg-sunk">{KIND_LABELS[activeItem.kind]}</span>
                                    <EvidenceChip label={activeItem.evidence} />
                                    {activeItem.kind === 'standard' && (
                                        <span className="chip bg-sunk">{activeItem.family}</span>
                                    )}
                                    {activeItem.kind === 'tool' && activeItem.isProposedAddition && (
                                        <span className="chip bg-warn-soft text-warn">Proposed platform addition</span>
                                    )}
                                </div>
                                <h2 className="text-xl font-bold">{activeItem.name}</h2>
                                <p className="text-sm text-muted">{activeItem.description}</p>
                            </div>

                            {/* Official Resource Access */}
                            <Block title="Official Resource Access">
                                {activeItem.kind === 'standard' ? (
                                    <div className="space-y-3 text-sm">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                            <div className="rounded-lg border border-line bg-sunk p-2.5">
                                                <div className="text-muted">Publisher</div>
                                                <div className="font-medium mt-0.5">{activeItem.access.publisher}</div>
                                            </div>
                                            <div className="rounded-lg border border-line bg-sunk p-2.5">
                                                <div className="text-muted">Edition &amp; Date</div>
                                                <div className="font-medium mt-0.5">
                                                    {activeItem.access.editionOrVersion} ({activeItem.access.publicationDate})
                                                </div>
                                            </div>
                                            <div className="rounded-lg border border-line bg-sunk p-2.5">
                                                <div className="text-muted">Availability</div>
                                                <div className="font-medium mt-0.5">{activeItem.access.availabilityStatus}</div>
                                            </div>
                                            <div className="rounded-lg border border-line bg-sunk p-2.5">
                                                <div className="text-muted">Access Type</div>
                                                <div className="font-medium mt-0.5">{activeItem.access.accessType}</div>
                                            </div>
                                        </div>

                                        <div className="rounded-lg border border-line bg-sunk p-3 text-xs space-y-1">
                                            <div className="font-semibold">Educational Summary &amp; Copyright Notice</div>
                                            <p className="text-muted">{activeItem.access.summary}</p>
                                            <p className="text-muted">{activeItem.access.copyrightNotice}</p>
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            <a
                                                href={activeItem.access.officialLandingPage}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn text-xs"
                                            >
                                                Open official publisher page (external website)
                                            </a>
                                        </div>
                                    </div>
                                ) : activeItem.kind === 'tool' ? (
                                    <div className="space-y-3 text-sm">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                            <div className="rounded-lg border border-line bg-sunk p-2.5">
                                                <div className="text-muted">Licensing</div>
                                                <div className="font-medium mt-0.5">{activeItem.licensingInfo}</div>
                                            </div>
                                            <div className="rounded-lg border border-line bg-sunk p-2.5">
                                                <div className="text-muted">Classification</div>
                                                <div className="font-medium mt-0.5 capitalize">{activeItem.classification}</div>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <a
                                                href={activeItem.officialWebsite}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn text-xs"
                                            >
                                                Official website (external)
                                            </a>
                                            <a
                                                href={activeItem.documentationUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn text-xs"
                                            >
                                                Official documentation (external)
                                            </a>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-3 text-sm">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                            <div className="rounded-lg border border-line bg-sunk p-2.5">
                                                <div className="text-muted">License</div>
                                                <div className="font-medium mt-0.5">{activeItem.license}</div>
                                            </div>
                                            <div className="rounded-lg border border-line bg-sunk p-2.5">
                                                <div className="text-muted">Maintenance Status</div>
                                                <div className="font-medium mt-0.5">{activeItem.maintenanceStatus}</div>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <a
                                                href={activeItem.repositoryUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn text-xs"
                                            >
                                                Official repository (external)
                                            </a>
                                            <a
                                                href={activeItem.documentationUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn text-xs"
                                            >
                                                Official documentation (external)
                                            </a>
                                        </div>
                                    </div>
                                )}
                                {getOfficialResourceUrl(activeItem.id) && (
                                    <p className="mt-2 text-[11px] text-muted break-all">
                                        Verified URL: {getOfficialResourceUrl(activeItem.id)}
                                    </p>
                                )}
                            </Block>

                            {/* Kind-specific Technical Details */}
                            {activeItem.kind === 'standard' && (
                                <>
                                    <Block title="Technical Scope & Purpose">
                                        <div className="space-y-2 text-sm">
                                            <p>
                                                <span className="font-semibold">Technical Domain: </span>
                                                {activeItem.technicalDomain}
                                            </p>
                                            <p>
                                                <span className="font-semibold">Scope: </span>
                                                {activeItem.scope}
                                            </p>
                                            <p>
                                                <span className="font-semibold">Main Purpose: </span>
                                                {activeItem.mainPurpose}
                                            </p>
                                        </div>
                                    </Block>
                                    <Block title="Key Concepts">
                                        <Chips items={activeItem.keyConcepts} />
                                    </Block>
                                    <Block title="Relevant Applications">
                                        <Chips items={activeItem.relevantApplications} />
                                    </Block>
                                </>
                            )}

                            {activeItem.kind === 'tool' && (
                                <>
                                    <Block title="Engineering Purpose & Capabilities">
                                        <p className="text-sm mb-2">{activeItem.mainPurpose}</p>
                                        <Chips items={activeItem.keyCapabilities} />
                                    </Block>
                                    <Block title="Platforms & File Formats">
                                        <div className="space-y-2">
                                            <div>
                                                <div className="text-xs text-muted mb-1">Supported Platforms</div>
                                                <Chips items={activeItem.supportedPlatforms} />
                                            </div>
                                            <div>
                                                <div className="text-xs text-muted mb-1">Supported File Formats</div>
                                                <Chips items={activeItem.supportedFileFormats} />
                                            </div>
                                        </div>
                                    </Block>
                                </>
                            )}

                            {activeItem.kind === 'software' && (
                                <>
                                    <Block title="Primary Use Case & Features">
                                        <p className="text-sm mb-2">{activeItem.primaryUseCase}</p>
                                        <Chips items={activeItem.mainFeatures} />
                                    </Block>
                                    <Block title="Compatibility & Languages">
                                        <div className="space-y-2">
                                            <div>
                                                <div className="text-xs text-muted mb-1">Programming Languages</div>
                                                <Chips items={activeItem.programmingLanguages} />
                                            </div>
                                            <div>
                                                <div className="text-xs text-muted mb-1">Operating Systems</div>
                                                <Chips items={activeItem.supportedOperatingSystems} />
                                            </div>
                                            <div>
                                                <div className="text-xs text-muted mb-1">Supported Hardware / Platforms</div>
                                                <Chips items={activeItem.supportedHardwareOrPlatforms} />
                                            </div>
                                        </div>
                                    </Block>
                                </>
                            )}

                            {/* Cross-Module Integration */}
                            {relatedModules.length > 0 && (
                                <Block title="Related learning">
                                    <div className="flex flex-wrap gap-2">
                                        {relatedModules.map((mod) =>
                                            mod.href ? (
                                                <Link key={mod.id} href={mod.href} className="btn text-xs">
                                                    {mod.name}
                                                </Link>
                                            ) : (
                                                <span key={mod.id} className="chip bg-sunk text-xs text-muted">
                                                    {mod.name} (Planned module)
                                                </span>
                                            )
                                        )}
                                    </div>
                                </Block>
                            )}

                            {/* Cross-Reference Links */}
                            {relatedReferences.length > 0 && (
                                <Block title="Related references">
                                    <div className="flex flex-wrap gap-2">
                                        {relatedReferences.map((rel) => (
                                            <button
                                                key={rel.id}
                                                type="button"
                                                onClick={() => setSelectedId(rel.id)}
                                                className="btn text-xs"
                                            >
                                                {rel.name}
                                            </button>
                                        ))}
                                    </div>
                                </Block>
                            )}

                            {/* Sources */}
                            <div className="pt-2 border-t border-line space-y-1">
                                <div className="text-xs font-semibold text-muted">Verification Sources</div>
                                {activeItem.sources.map((src, idx) => (
                                    <p key={`${src.sourceName}-${idx}`} className="text-xs text-muted">
                                        {src.sourceName}
                                        {src.documentSection ? ` (${src.documentSection})` : ''} — verified {src.verificationDate}
                                    </p>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
