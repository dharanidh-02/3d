/**
 * Task 4 Parts Explorer: validation of the catalogue layer (types, connections,
 * specifications and units, failure records, learning links).
 */

import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../relationships/engine';
import type { PartsExplorerDataset } from '../schemas/types';
import { getComponentConnections } from './connections';
import { getComponentSpecificationTable, getComponentTroubleshooting, isValidUnit } from './detail';
import { EXPERIMENTS, TROUBLESHOOTING_EXERCISES } from '../../robotics-labs/data/index';
import { RESEARCH_NAMED_COMPONENTS } from '../data/researchNamedComponents';

export interface CatalogueIssue {
    code: string;
    componentId: string;
    message: string;
}

export interface CatalogueValidationReport {
    valid: boolean;
    totals: { components: number; connections: number; specificationRows: number; unverifiedSpecifications: number; troubleshootingRecords: number };
    errors: CatalogueIssue[];
}

export function validatePartsCatalogue(dataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET): CatalogueValidationReport {
    const errors: CatalogueIssue[] = [];
    const err = (code: string, componentId: string, message: string) => errors.push({ code, componentId, message });
    const ids = new Set<string>();
    const machines = new Set<string>(DEFAULT_KNOWLEDGE_DATASET.machines.map((m) => m.id));
    const subsystems = new Set(DEFAULT_KNOWLEDGE_DATASET.subsystems.map((s) => s.id));
    const f1Failures = new Set(DEFAULT_KNOWLEDGE_DATASET.failures.map((f) => f.id));
    const experiments = new Set(EXPERIMENTS.map((e) => e.id));
    const exercises = new Set(TROUBLESHOOTING_EXERCISES.map((t) => t.id));
    const allIds = new Set(dataset.components.map((c) => c.id));
    /** The Task 4 records written as general engineering knowledge: no numeric ratings allowed. */
    const generalRecords = new Set(RESEARCH_NAMED_COMPONENTS.map((c) => c.id));

    let connections = 0;
    let rows = 0;
    let unverified = 0;
    let troubleshooting = 0;

    for (const c of dataset.components) {
        if (ids.has(c.id)) err('DUPLICATE_ID', c.id, 'Duplicate component id.');
        ids.add(c.id);
        if (!c.name.trim() || !c.base.identity.description.trim()) err('INCOMPLETE', c.id, 'Name and description are required.');
        if (!c.base.purpose.whyItExists.trim() || !c.base.workingPrinciple.operatingMechanism.trim()) err('INCOMPLETE', c.id, 'Purpose and working principle are required.');
        if (!c.base.sources.length) err('MISSING_SOURCES', c.id, 'Component has no source reference.');
        for (const s of c.base.sources) if (!s.documentName || !s.section) err('MISSING_SECTION', c.id, 'Source needs a document and section.');
        for (const m of c.base.connections.compatibleMachineIds) if (!machines.has(m)) err('MISSING_REFERENCE', c.id, `Unknown machine "${m}".`);
        for (const s of c.base.connections.parentSubsystemIds) if (!subsystems.has(s)) err('MISSING_REFERENCE', c.id, `Unknown subsystem "${s}".`);
        for (const o of c.base.connections.connectedComponentIds) {
            if (!allIds.has(o)) err('MISSING_REFERENCE', c.id, `Connected component "${o}" does not exist.`);
            if (o === c.id) err('SELF_CONNECTION', c.id, 'A component cannot connect to itself.');
        }
        for (const f of c.base.failureKnowledge.failureIds) if (!f1Failures.has(f)) err('MISSING_REFERENCE', c.id, `Unknown failure "${f}".`);
        if (generalRecords.has(c.id) && /\d+\s?(V|A|W|Nm|rpm|kg|bar)\b/.test(c.base.technicalInformation.specifications.join(' '))) {
            err('UNSOURCED_NUMBER', c.id, 'A general-engineering record must not state numeric ratings.');
        }

        const conns = getComponentConnections(c.id, dataset);
        connections += conns.length;
        for (const e of conns) if (!allIds.has(e.toId)) err('MISSING_REFERENCE', c.id, `Connection target "${e.toId}" does not exist.`);

        const table = getComponentSpecificationTable(c.id);
        rows += table.rows.length;
        unverified += table.unverified.length;
        for (const r of table.rows) {
            if (r.unit && !isValidUnit(r.unit)) err('INVALID_UNIT', c.id, `Unknown unit "${r.unit}" on "${r.name}".`);
            if (r.min !== null && r.max !== null && r.min > r.max) err('INVALID_RANGE', c.id, `Range min > max on "${r.name}".`);
            if (r.evidence !== 'Generic' && !r.sources.length) err('MISSING_SOURCES', c.id, `Specification "${r.name}" has no source.`);
            if (!r.value.trim()) err('EMPTY_SPECIFICATION', c.id, `Specification "${r.name}" is empty.`);
        }

        const records = getComponentTroubleshooting(c.id);
        troubleshooting += records.length;
        const seen = new Set<string>();
        for (const t of records) {
            if (seen.has(t.failureId)) err('DUPLICATE_FAILURE', c.id, `Failure "${t.failureId}" listed twice.`);
            seen.add(t.failureId);
            if (t.componentId !== c.id) err('WRONG_COMPONENT', c.id, `Failure "${t.failureId}" points at another component.`);
            if (!t.sources.length) err('MISSING_SOURCES', c.id, `Failure "${t.failureId}" has no source.`);
            for (const e of t.relatedExperimentIds) if (!experiments.has(e)) err('MISSING_REFERENCE', c.id, `Unknown experiment "${e}".`);
            for (const e of t.relatedExerciseIds) if (!exercises.has(e)) err('MISSING_REFERENCE', c.id, `Unknown exercise "${e}".`);
        }
    }
    for (const p of dataset.internalParts) if (!allIds.has(p.componentId)) err('ORPHAN_INTERNAL_PART', p.id, `Internal part belongs to unknown component "${p.componentId}".`);

    return { valid: errors.length === 0, totals: { components: dataset.components.length, connections, specificationRows: rows, unverifiedSpecifications: unverified, troubleshootingRecords: troubleshooting }, errors };
}
