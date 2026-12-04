import type { KnowledgeDataset } from '../../knowledge/schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../../knowledge/relationships/graph';
import type {
    IndustryMapDataset,
    IndustryMapEdge,
    IndustryMapEntityKind,
    IndustryMapRelationshipType,
} from '../schemas/types';
import { SYSTEMS } from '../data/systems';
import { LIFECYCLE_STAGES, INDUSTRY_WORKFLOWS } from '../data/workflows';
import { INDUSTRY_ROLES } from '../data/roles';
import { CAREER_SKILLS } from '../data/skills';
import {
    SIMULATION_SCENARIOS,
    ASSESSMENTS,
    THIRTEEN_STEP_MAPPINGS,
} from '../data/mappings';

export const DEFAULT_INDUSTRY_MAP_DATASET: IndustryMapDataset = {
    systems: SYSTEMS,
    lifecycleStages: LIFECYCLE_STAGES,
    workflows: INDUSTRY_WORKFLOWS,
    roles: INDUSTRY_ROLES,
    skills: CAREER_SKILLS,
    simulations: SIMULATION_SCENARIOS,
    assessments: ASSESSMENTS,
    mappings: THIRTEEN_STEP_MAPPINGS,
};

/**
 * Builds the deduplicated Industry Map relationship graph bridging Feature 1
 * (Industries, Domains, Classifications, Machines, Subsystems, Components, Failures)
 * and Feature 2 (Systems, Workflows, Roles, Career Skills, Scenarios, Assessments).
 */
export function buildIndustryMapEdges(
    mapDataset: IndustryMapDataset = DEFAULT_INDUSTRY_MAP_DATASET,
    knowledgeDataset: KnowledgeDataset = DEFAULT_KNOWLEDGE_DATASET
): IndustryMapEdge[] {
    const edges: IndustryMapEdge[] = [];
    const seen = new Set<string>();

    const add = (
        type: IndustryMapRelationshipType,
        fromKind: IndustryMapEntityKind,
        fromId: string,
        toKind: IndustryMapEntityKind,
        toId: string
    ) => {
        const key = `${type}:${fromKind}:${fromId}->${toKind}:${toId}`;
        if (seen.has(key)) return;
        seen.add(key);
        edges.push({ id: key, type, fromKind, fromId, toKind, toId });
    };

    // 1. Industry <-> Domain (from Feature 1)
    for (const ind of knowledgeDataset.industries) {
        for (const domainId of ind.relevantDomainIds) {
            add('INDUSTRY_DOMAIN', 'industry', ind.id, 'domain', domainId);
        }
    }

    // 2. Domain <-> Classification (from Feature 1)
    for (const dom of knowledgeDataset.domains) {
        for (const clsId of dom.classificationIds) {
            add('DOMAIN_CLASSIFICATION', 'domain', dom.id, 'classification', clsId);
        }
    }
    for (const cls of knowledgeDataset.classifications) {
        add('DOMAIN_CLASSIFICATION', 'domain', cls.domainId, 'classification', cls.id);
    }

    // 3. Industry <-> System, System <-> Machine, System <-> Workflow
    for (const sys of mapDataset.systems) {
        for (const indId of sys.industryIds) {
            add('INDUSTRY_SYSTEM', 'industry', indId, 'system', sys.id);
        }
        for (const machineId of sys.machineIds) {
            add('SYSTEM_MACHINE', 'system', sys.id, 'machine', machineId);
        }
        for (const wfId of sys.workflowIds) {
            add('SYSTEM_WORKFLOW', 'system', sys.id, 'workflow', wfId);
        }
    }

    // 4. Machine <-> Subsystem, Machine <-> Failure (from Feature 1)
    for (const machine of knowledgeDataset.machines) {
        for (const subId of machine.subsystemIds) {
            add('MACHINE_SUBSYSTEM', 'machine', machine.id, 'subsystem', subId);
        }
        for (const failId of machine.failureIds) {
            add('MACHINE_FAILURE', 'machine', machine.id, 'failure', failId);
        }
    }

    // 5. Subsystem <-> Component (from Feature 1)
    for (const sub of knowledgeDataset.subsystems) {
        for (const compId of sub.componentIds) {
            add('SUBSYSTEM_COMPONENT', 'subsystem', sub.id, 'component', compId);
        }
    }

    // 6. Workflow <-> Role & System <-> Workflow
    for (const wf of mapDataset.workflows) {
        for (const sysId of wf.systemIds) {
            add('SYSTEM_WORKFLOW', 'system', sysId, 'workflow', wf.id);
        }
        for (const roleId of wf.responsibleRoleIds) {
            add('WORKFLOW_ROLE', 'workflow', wf.id, 'role', roleId);
        }
    }

    // 7. Role <-> Career Skill
    for (const role of mapDataset.roles) {
        for (const skillId of role.careerSkillIds) {
            add('ROLE_SKILL', 'role', role.id, 'skill', skillId);
        }
    }
    for (const skill of mapDataset.skills) {
        for (const roleId of skill.roleIds) {
            add('ROLE_SKILL', 'role', roleId, 'skill', skill.id);
        }
    }

    // 8. Failure <-> Simulation Scenario
    for (const sim of mapDataset.simulations) {
        add('FAILURE_SCENARIO', 'failure', sim.failureId, 'scenario', sim.id);
    }

    // 9. Simulation Scenario <-> Assessment
    for (const assess of mapDataset.assessments) {
        add('SCENARIO_ASSESSMENT', 'scenario', assess.scenarioId, 'assessment', assess.id);
    }

    return edges;
}

export const INDUSTRY_MAP_EDGES: IndustryMapEdge[] = buildIndustryMapEdges(
    DEFAULT_INDUSTRY_MAP_DATASET,
    DEFAULT_KNOWLEDGE_DATASET
);

export function getForwardRelationships(
    kind: IndustryMapEntityKind,
    id: string,
    edges: IndustryMapEdge[] = INDUSTRY_MAP_EDGES
): IndustryMapEdge[] {
    return edges.filter((e) => e.fromKind === kind && e.fromId === id);
}

export function getReverseRelationships(
    kind: IndustryMapEntityKind,
    id: string,
    edges: IndustryMapEdge[] = INDUSTRY_MAP_EDGES
): IndustryMapEdge[] {
    return edges.filter((e) => e.toKind === kind && e.toId === id);
}

export function getRelationshipsForNode(
    kind: IndustryMapEntityKind,
    id: string,
    edges: IndustryMapEdge[] = INDUSTRY_MAP_EDGES
): IndustryMapEdge[] {
    return edges.filter(
        (e) => (e.fromKind === kind && e.fromId === id) || (e.toKind === kind && e.toId === id)
    );
}
