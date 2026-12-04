import type {
    IndustryRecord,
    DomainRecord,
    ClassificationRecord,
    MachineRecord,
    SubsystemRecord,
    ComponentRecord,
    WorkflowRecord,
    FailureRecord,
    RoleRecord,
    SearchResultItem,
    KnowledgeDataset,
} from '../schemas/types';
import { DEFAULT_KNOWLEDGE_DATASET } from '../relationships/graph';

const ds = DEFAULT_KNOWLEDGE_DATASET;

// ---------------------------------------------------------------------------
// Industries
// ---------------------------------------------------------------------------
export function getAllIndustries(dataset: KnowledgeDataset = ds): IndustryRecord[] {
    return dataset.industries;
}

export function getIndustryById(id: string, dataset: KnowledgeDataset = ds): IndustryRecord | undefined {
    return dataset.industries.find((i) => i.id === id);
}

export function getIndustriesByClassification(
    classificationId: string,
    dataset: KnowledgeDataset = ds
): IndustryRecord[] {
    return dataset.industries.filter((i) => i.relatedClassificationIds.includes(classificationId));
}

// ---------------------------------------------------------------------------
// Domains
// ---------------------------------------------------------------------------
export function getAllDomains(dataset: KnowledgeDataset = ds): DomainRecord[] {
    return dataset.domains;
}

export function getDomainById(id: string, dataset: KnowledgeDataset = ds): DomainRecord | undefined {
    return dataset.domains.find((d) => d.id === id);
}

export function getDomainsByIndustry(
    industryId: string,
    dataset: KnowledgeDataset = ds
): DomainRecord[] {
    const industry = getIndustryById(industryId, dataset);
    if (!industry) return [];
    const allowed = new Set(industry.relevantDomainIds);
    return dataset.domains.filter((d) => allowed.has(d.id));
}

// ---------------------------------------------------------------------------
// Classifications
// ---------------------------------------------------------------------------
export function getAllClassifications(dataset: KnowledgeDataset = ds): ClassificationRecord[] {
    return dataset.classifications;
}

export function getClassificationById(
    id: string,
    dataset: KnowledgeDataset = ds
): ClassificationRecord | undefined {
    return dataset.classifications.find((c) => c.id === id);
}

export function getClassificationsByDomain(
    domainId: string,
    dataset: KnowledgeDataset = ds
): ClassificationRecord[] {
    return dataset.classifications.filter((c) => c.domainId === domainId);
}

export function getChildClassifications(
    parentId: string,
    dataset: KnowledgeDataset = ds
): ClassificationRecord[] {
    return dataset.classifications.filter((c) => c.parentId === parentId);
}

// ---------------------------------------------------------------------------
// Machines (M1–M14)
// ---------------------------------------------------------------------------
export function getAllMachines(dataset: KnowledgeDataset = ds): MachineRecord[] {
    return dataset.machines;
}

export function getMachineById(
    machineId: string,
    dataset: KnowledgeDataset = ds
): MachineRecord | undefined {
    return dataset.machines.find((m) => m.id === machineId);
}

export function getMachinesByIndustry(
    industryId: string,
    dataset: KnowledgeDataset = ds
): MachineRecord[] {
    const industry = getIndustryById(industryId, dataset);
    if (!industry) return [];
    const allowed = new Set(industry.typicalMachineIds);
    return dataset.machines.filter((m) => allowed.has(m.id) || m.industryIds.includes(industryId));
}

export function getMachinesByClassification(
    classificationId: string,
    dataset: KnowledgeDataset = ds
): MachineRecord[] {
    const cls = getClassificationById(classificationId, dataset);
    const allowed = new Set(cls?.relatedMachineIds ?? []);
    return dataset.machines.filter(
        (m) => m.classificationIds.includes(classificationId) || allowed.has(m.id)
    );
}

export function getMachinesByComponent(
    componentId: string,
    dataset: KnowledgeDataset = ds
): MachineRecord[] {
    const comp = getComponentById(componentId, dataset);
    const compat = new Set(comp?.connections.compatibleMachineIds ?? []);
    return dataset.machines.filter((m) => m.componentIds.includes(componentId) || compat.has(m.id));
}

// ---------------------------------------------------------------------------
// Subsystems
// ---------------------------------------------------------------------------
export function getAllSubsystems(dataset: KnowledgeDataset = ds): SubsystemRecord[] {
    return dataset.subsystems;
}

export function getSubsystemById(
    subsystemId: string,
    dataset: KnowledgeDataset = ds
): SubsystemRecord | undefined {
    return dataset.subsystems.find((s) => s.id === subsystemId);
}

export function getSubsystemsByMachine(
    machineId: string,
    dataset: KnowledgeDataset = ds
): SubsystemRecord[] {
    const machine = getMachineById(machineId, dataset);
    if (!machine) return [];
    const allowed = new Set(machine.subsystemIds);
    return dataset.subsystems.filter(
        (s) => allowed.has(s.id) || s.parentMachineIds.includes(machine.id)
    );
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------
export function getAllComponents(dataset: KnowledgeDataset = ds): ComponentRecord[] {
    return dataset.components;
}

export function getComponentById(
    componentId: string,
    dataset: KnowledgeDataset = ds
): ComponentRecord | undefined {
    return dataset.components.find((c) => c.id === componentId);
}

export function getComponentsBySubsystem(
    subsystemId: string,
    dataset: KnowledgeDataset = ds
): ComponentRecord[] {
    const sub = getSubsystemById(subsystemId, dataset);
    if (!sub) return [];
    const allowed = new Set(sub.componentIds);
    return dataset.components.filter(
        (c) => allowed.has(c.id) || c.connections.parentSubsystemIds.includes(subsystemId)
    );
}

export function getComponentsByMachine(
    machineId: string,
    dataset: KnowledgeDataset = ds
): ComponentRecord[] {
    const machine = getMachineById(machineId, dataset);
    if (!machine) return [];
    const allowed = new Set(machine.componentIds);
    return dataset.components.filter(
        (c) => allowed.has(c.id) || c.connections.compatibleMachineIds.includes(machine.id)
    );
}

export function getConnectedComponents(
    componentId: string,
    dataset: KnowledgeDataset = ds
): ComponentRecord[] {
    const comp = getComponentById(componentId, dataset);
    if (!comp) return [];
    const allowed = new Set(comp.connections.connectedComponentIds);
    return dataset.components.filter((c) => allowed.has(c.id));
}

// ---------------------------------------------------------------------------
// Failures, Roles, Workflows
// ---------------------------------------------------------------------------
export function getAllFailures(dataset: KnowledgeDataset = ds): FailureRecord[] {
    return dataset.failures;
}

export function getFailuresByComponent(
    componentId: string,
    dataset: KnowledgeDataset = ds
): FailureRecord[] {
    const comp = getComponentById(componentId, dataset);
    if (!comp) return [];
    const allowed = new Set(comp.failureKnowledge.failureIds);
    return dataset.failures.filter(
        (f) => allowed.has(f.id) || f.affectedComponentIds.includes(componentId)
    );
}

export function getAllRoles(dataset: KnowledgeDataset = ds): RoleRecord[] {
    return dataset.roles;
}

export function getRolesByComponent(
    componentId: string,
    dataset: KnowledgeDataset = ds
): RoleRecord[] {
    const comp = getComponentById(componentId, dataset);
    if (!comp) return [];
    const allowed = new Set(comp.relatedRoleIds);
    return dataset.roles.filter(
        (r) => allowed.has(r.id) || r.relatedComponentIds.includes(componentId)
    );
}

export function getAllWorkflows(dataset: KnowledgeDataset = ds): WorkflowRecord[] {
    return dataset.workflows;
}

export function getWorkflowsByMachine(
    machineId: string,
    dataset: KnowledgeDataset = ds
): WorkflowRecord[] {
    const machine = getMachineById(machineId, dataset);
    if (!machine) return [];
    const allowed = new Set(machine.typicalWorkflowIds);
    return dataset.workflows.filter(
        (w) => allowed.has(w.id) || w.machineIds.includes(machine.id)
    );
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------
export function searchRoboticsKnowledge(
    query: string,
    dataset: KnowledgeDataset = ds
): SearchResultItem[] {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];

    const results: SearchResultItem[] = [];

    const scoreMatch = (fields: Array<{ field: string; text: string; weight: number }>) => {
        let score = 0;
        const matchedFields: string[] = [];
        for (const item of fields) {
            const lower = item.text.toLowerCase();
            if (lower === normalized) {
                score += item.weight * 3;
                matchedFields.push(item.field);
            } else if (lower.includes(normalized)) {
                score += item.weight;
                matchedFields.push(item.field);
            }
        }
        return { score, matchedFields };
    };

    for (const ind of dataset.industries) {
        const { score, matchedFields } = scoreMatch([
            { field: 'id', text: ind.id, weight: 5 },
            { field: 'name', text: ind.name, weight: 5 },
            { field: 'description', text: ind.description, weight: 2 },
            { field: 'applications', text: ind.mainApplications.join(' '), weight: 3 },
        ]);
        if (score > 0) {
            results.push({ kind: 'industry', id: ind.id, name: ind.name, description: ind.description, matchedFields, score });
        }
    }

    for (const dom of dataset.domains) {
        const { score, matchedFields } = scoreMatch([
            { field: 'id', text: dom.id, weight: 5 },
            { field: 'name', text: dom.name, weight: 5 },
            { field: 'description', text: dom.description, weight: 2 },
            { field: 'applications', text: dom.applications.join(' '), weight: 3 },
        ]);
        if (score > 0) {
            results.push({ kind: 'domain', id: dom.id, name: dom.name, description: dom.description, matchedFields, score });
        }
    }

    for (const cls of dataset.classifications) {
        const { score, matchedFields } = scoreMatch([
            { field: 'id', text: cls.id, weight: 5 },
            { field: 'name', text: cls.name, weight: 5 },
            { field: 'category', text: cls.category, weight: 3 },
            { field: 'description', text: cls.description, weight: 2 },
            { field: 'applications', text: cls.typicalApplications.join(' '), weight: 3 },
        ]);
        if (score > 0) {
            results.push({
                kind: 'classification',
                id: cls.id,
                name: cls.name,
                category: cls.category,
                description: cls.description,
                matchedFields,
                score,
            });
        }
    }

    for (const machine of dataset.machines) {
        const { score, matchedFields } = scoreMatch([
            { field: 'id', text: machine.id, weight: 6 },
            { field: 'name', text: machine.name, weight: 5 },
            { field: 'category', text: machine.category, weight: 3 },
            { field: 'description', text: machine.description, weight: 2 },
            { field: 'applications', text: machine.applications.join(' '), weight: 3 },
        ]);
        if (score > 0) {
            results.push({
                kind: 'machine',
                id: machine.id,
                name: machine.name,
                category: machine.category,
                description: machine.description,
                matchedFields,
                score,
            });
        }
    }

    for (const sub of dataset.subsystems) {
        const { score, matchedFields } = scoreMatch([
            { field: 'id', text: sub.id, weight: 5 },
            { field: 'name', text: sub.name, weight: 5 },
            { field: 'description', text: sub.description, weight: 2 },
        ]);
        if (score > 0) {
            results.push({ kind: 'subsystem', id: sub.id, name: sub.name, description: sub.description, matchedFields, score });
        }
    }

    for (const comp of dataset.components) {
        const { score, matchedFields } = scoreMatch([
            { field: 'id', text: comp.id, weight: 5 },
            { field: 'name', text: comp.identity.name, weight: 5 },
            { field: 'category', text: comp.identity.category, weight: 3 },
            { field: 'description', text: comp.identity.description, weight: 2 },
            { field: 'applications', text: comp.purpose.industrialApplications.join(' '), weight: 3 },
        ]);
        if (score > 0) {
            results.push({
                kind: 'component',
                id: comp.id,
                name: comp.identity.name,
                category: comp.identity.category,
                description: comp.identity.description,
                matchedFields,
                score,
            });
        }
    }

    for (const wf of dataset.workflows) {
        const { score, matchedFields } = scoreMatch([
            { field: 'id', text: wf.id, weight: 5 },
            { field: 'name', text: wf.name, weight: 5 },
            { field: 'category', text: wf.category, weight: 3 },
            { field: 'description', text: wf.description, weight: 2 },
        ]);
        if (score > 0) {
            results.push({ kind: 'workflow', id: wf.id, name: wf.name, category: wf.category, description: wf.description, matchedFields, score });
        }
    }

    for (const fail of dataset.failures) {
        const { score, matchedFields } = scoreMatch([
            { field: 'id', text: fail.id, weight: 5 },
            { field: 'name', text: fail.name, weight: 5 },
            { field: 'category', text: fail.type, weight: 3 },
            { field: 'symptoms', text: fail.symptoms.join(' '), weight: 2 },
        ]);
        if (score > 0) {
            results.push({ kind: 'failure', id: fail.id, name: fail.name, category: fail.type, description: fail.symptoms.join('; '), matchedFields, score });
        }
    }

    for (const role of dataset.roles) {
        const { score, matchedFields } = scoreMatch([
            { field: 'id', text: role.id, weight: 5 },
            { field: 'name', text: role.name, weight: 5 },
            { field: 'description', text: role.description, weight: 2 },
        ]);
        if (score > 0) {
            results.push({ kind: 'role', id: role.id, name: role.name, category: role.coverage, description: role.description, matchedFields, score });
        }
    }

    return results.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}
