import type {
    KnowledgeDataset,
    KnowledgeRelationship,
    RelationshipType,
    EntityKind,
} from '../schemas/types';
import { INDUSTRIES } from '../industries/data';
import { DOMAINS } from '../domains/data';
import { CLASSIFICATIONS } from '../classifications/data';
import { MACHINES } from '../machines/data';
import { SUBSYSTEMS } from '../subsystems/data';
import { COMPONENTS } from '../components/index';
import { WORKFLOWS } from '../workflows/data';
import { FAILURES } from '../failures/data';
import { ROLES } from '../roles/data';

export const DEFAULT_KNOWLEDGE_DATASET: KnowledgeDataset = {
    industries: INDUSTRIES,
    domains: DOMAINS,
    classifications: CLASSIFICATIONS,
    machines: MACHINES,
    subsystems: SUBSYSTEMS,
    components: COMPONENTS,
    workflows: WORKFLOWS,
    failures: FAILURES,
    roles: ROLES,
};

/**
 * Builds a deduplicated knowledge graph from all domain catalogues.
 * Pure function so tests can also pass custom/corrupted datasets.
 */
export function buildKnowledgeRelationships(
    dataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET
): KnowledgeRelationship[] {
    const relationships: KnowledgeRelationship[] = [];
    const seen = new Set<string>();

    const add = (
        type: RelationshipType,
        fromKind: EntityKind,
        fromId: string,
        toKind: EntityKind,
        toId: string,
        description?: string
    ) => {
        const key = `${type}:${fromKind}:${fromId}->${toKind}:${toId}`;
        if (seen.has(key)) return;
        seen.add(key);
        relationships.push({
            id: key,
            type,
            fromKind,
            fromId,
            toKind,
            toId,
            description,
        });
    };

    // 1. Industry -> Domain & Industry -> Machine
    for (const ind of dataset.industries) {
        for (const domainId of ind.relevantDomainIds) {
            add('INDUSTRY_USES_DOMAIN', 'industry', ind.id, 'domain', domainId);
        }
        for (const machineId of ind.typicalMachineIds) {
            add('INDUSTRY_USES_MACHINE', 'industry', ind.id, 'machine', machineId);
        }
    }

    // 2. Domain -> Classification
    for (const dom of dataset.domains) {
        for (const clsId of dom.classificationIds) {
            add('DOMAIN_HAS_CLASSIFICATION', 'domain', dom.id, 'classification', clsId);
        }
    }

    // 3. Classification -> Parent/Child & Classification -> Machine
    for (const cls of dataset.classifications) {
        add('DOMAIN_HAS_CLASSIFICATION', 'domain', cls.domainId, 'classification', cls.id);
        if (cls.parentId) {
            add('CLASSIFICATION_PARENT_OF', 'classification', cls.parentId, 'classification', cls.id);
        }
        for (const childId of cls.childIds ?? []) {
            add('CLASSIFICATION_PARENT_OF', 'classification', cls.id, 'classification', childId);
        }
        for (const machineId of cls.relatedMachineIds) {
            add('CLASSIFICATION_CLASSIFIES_MACHINE', 'classification', cls.id, 'machine', machineId);
        }
    }

    // 4. Machine -> Subsystem & Machine -> Classification & Machine -> Workflow
    for (const machine of dataset.machines) {
        for (const clsId of machine.classificationIds) {
            add('CLASSIFICATION_CLASSIFIES_MACHINE', 'classification', clsId, 'machine', machine.id);
        }
        for (const subId of machine.subsystemIds) {
            add('MACHINE_HAS_SUBSYSTEM', 'machine', machine.id, 'subsystem', subId);
        }
        for (const wfId of machine.typicalWorkflowIds) {
            add('MACHINE_IN_WORKFLOW', 'machine', machine.id, 'workflow', wfId);
        }
    }

    // 5. Subsystem -> Component & Subsystem -> Machine
    for (const sub of dataset.subsystems) {
        for (const machineId of sub.parentMachineIds) {
            add('MACHINE_HAS_SUBSYSTEM', 'machine', machineId, 'subsystem', sub.id);
        }
        for (const compId of sub.componentIds) {
            add('SUBSYSTEM_CONTAINS_COMPONENT', 'subsystem', sub.id, 'component', compId);
        }
    }

    // 6. Component -> Subsystem, Component -> Component, Component -> Failure, Component -> Role
    for (const comp of dataset.components) {
        for (const subId of comp.connections.parentSubsystemIds) {
            add('SUBSYSTEM_CONTAINS_COMPONENT', 'subsystem', subId, 'component', comp.id);
        }
        for (const peerId of comp.connections.connectedComponentIds) {
            add('COMPONENT_CONNECTS_COMPONENT', 'component', comp.id, 'component', peerId);
        }
        for (const failureId of comp.failureKnowledge.failureIds) {
            add('COMPONENT_HAS_FAILURE', 'component', comp.id, 'failure', failureId);
        }
        for (const roleId of comp.relatedRoleIds) {
            add('COMPONENT_USED_BY_ROLE', 'component', comp.id, 'role', roleId);
        }
    }

    // 7. Workflow -> Machine
    for (const wf of dataset.workflows) {
        for (const machineId of wf.machineIds) {
            add('MACHINE_IN_WORKFLOW', 'machine', machineId, 'workflow', wf.id);
        }
    }

    // 8. Failure -> Component
    for (const failure of dataset.failures) {
        for (const compId of failure.affectedComponentIds) {
            add('COMPONENT_HAS_FAILURE', 'component', compId, 'failure', failure.id);
        }
    }

    // 9. Role -> Component
    for (const role of dataset.roles) {
        for (const compId of role.relatedComponentIds) {
            add('COMPONENT_USED_BY_ROLE', 'component', compId, 'role', role.id);
        }
    }

    return relationships;
}

export const KNOWLEDGE_RELATIONSHIPS: KnowledgeRelationship[] = buildKnowledgeRelationships(
    DEFAULT_KNOWLEDGE_DATASET
);

export function getRelationshipsForEntity(
    kind: EntityKind,
    id: string,
    relationships: KnowledgeRelationship[] = KNOWLEDGE_RELATIONSHIPS
): KnowledgeRelationship[] {
    return relationships.filter(
        (r) => (r.fromKind === kind && r.fromId === id) || (r.toKind === kind && r.toId === id)
    );
}
