/**
 * Task 4 Parts Explorer: component connection explorer.
 *
 * WHICH components are connected comes from the existing component records
 * (connections.connectedComponentIds). The KIND of connection is not recorded there, so it is
 * inferred from the functional roles of the two components by the fixed rules below and is
 * always labelled Inferred, with the rule shown to the learner.
 */

import type { ExplorerComponentRecord, PartsExplorerDataset } from '../schemas/types';
import { DEFAULT_PARTS_EXPLORER_DATASET } from '../relationships/engine';
import type { EvidenceLabel } from '../../industry-map/schemas/explorer';
import { getConnectionRole, type ConnectionRole } from './classification';

export type ConnectionType = 'mechanical' | 'electrical' | 'signal' | 'communication' | 'control' | 'feedback' | 'power';

export const CONNECTION_TYPE_LABEL: Record<ConnectionType, string> = {
    mechanical: 'Mechanical connection',
    electrical: 'Electrical connection',
    signal: 'Signal connection',
    communication: 'Communication connection',
    control: 'Control relationship',
    feedback: 'Feedback relationship',
    power: 'Power relationship',
};

export interface ComponentConnection {
    fromId: string;
    toId: string;
    toName: string;
    type: ConnectionType;
    /** Why this type was chosen. */
    rule: string;
    /** Evidence that the two components are connected at all. */
    linkEvidence: EvidenceLabel;
    /** The connection type is always derived. */
    typeEvidence: 'Inferred';
    /** True when both records list each other. */
    reciprocal: boolean;
}

const is = (r: ConnectionRole, ...set: ConnectionRole[]) => set.includes(r);
const pair = (a: ConnectionRole, b: ConnectionRole, x: ConnectionRole[], y: ConnectionRole[]) => (is(a, ...x) && is(b, ...y)) || (is(b, ...x) && is(a, ...y));

/** Fixed, order-independent rules. The first match wins. */
export function classifyConnection(a: ConnectionRole, b: ConnectionRole): { type: ConnectionType; rule: string } {
    if (a === 'cabling' || b === 'cabling') return { type: 'electrical', rule: 'The harness carries power and signals to the component.' };
    if (pair(a, b, ['feedback'], ['drive', 'controller', 'safety-logic'])) return { type: 'feedback', rule: 'A measuring device reports to a drive or controller.' };
    if (pair(a, b, ['feedback'], ['actuator', 'transmission', 'tool', 'structure'])) return { type: 'mechanical', rule: 'A measuring device is mounted on the part it measures.' };
    if (pair(a, b, ['actuator'], ['drive'])) return { type: 'power', rule: 'A drive supplies controlled power to a motor.' };
    if (pair(a, b, ['valve'], ['actuator', 'tool'])) return { type: 'power', rule: 'A valve supplies air to a pneumatic actuator or tool.' };
    if (pair(a, b, ['power'], ['actuator', 'drive', 'controller', 'io', 'sensor', 'safety-device', 'safety-logic', 'network', 'hmi', 'tool', 'valve', 'power', 'transmission', 'feedback', 'structure'])) return { type: 'power', rule: 'A power or supply device feeds the other component.' };
    if (pair(a, b, ['controller', 'safety-logic'], ['drive'])) return { type: 'control', rule: 'A controller commands a drive.' };
    if (pair(a, b, ['controller', 'io', 'safety-logic'], ['valve', 'tool'])) return { type: 'control', rule: 'A controller output operates a valve or tool.' };
    if (pair(a, b, ['controller'], ['actuator'])) return { type: 'control', rule: 'A controller commands an actuator.' };
    if (pair(a, b, ['safety-device'], ['safety-logic', 'controller', 'io'])) return { type: 'signal', rule: 'A safety device sends its state to the safety logic.' };
    if (pair(a, b, ['sensor'], ['io', 'controller', 'safety-logic'])) return { type: 'signal', rule: 'A sensor sends its signal to an input or controller.' };
    if (pair(a, b, ['network'], ['controller', 'io', 'hmi', 'drive', 'network', 'sensor', 'safety-logic', 'safety-device'])) return { type: 'communication', rule: 'A network device carries data for the other component.' };
    if (pair(a, b, ['controller', 'safety-logic'], ['controller', 'io', 'hmi', 'safety-logic'])) return { type: 'communication', rule: 'Controllers, I/O and operator panels exchange data.' };
    if (pair(a, b, ['hmi'], ['io', 'drive'])) return { type: 'communication', rule: 'An operator panel exchanges data with the device.' };
    if (pair(a, b, ['actuator', 'transmission', 'tool', 'structure'], ['actuator', 'transmission', 'tool', 'structure'])) return { type: 'mechanical', rule: 'Both are mechanical parts joined in the load path.' };
    if (pair(a, b, ['sensor'], ['structure', 'tool', 'actuator', 'transmission'])) return { type: 'mechanical', rule: 'A sensor is mounted on or observes the mechanical part.' };
    if (pair(a, b, ['safety-device'], ['structure', 'safety-device', 'hmi'])) return { type: 'mechanical', rule: 'A safety device is fitted to the guard, panel or pendant.' };
    if (pair(a, b, ['sensor'], ['sensor', 'safety-device'])) return { type: 'signal', rule: 'The devices are used together in one sensing arrangement.' };
    return { type: 'electrical', rule: 'The components are wired together; no more specific rule applies.' };
}

function buildConnections(component: ExplorerComponentRecord, dataset: PartsExplorerDataset): ComponentConnection[] {
    const byId = new Map(dataset.components.map((c) => [c.id, c]));
    const outgoing = new Set(component.base.connections.connectedComponentIds);
    const incoming = dataset.components.filter((c) => c.id !== component.id && c.base.connections.connectedComponentIds.includes(component.id)).map((c) => c.id);
    const all = [...new Set([...outgoing, ...incoming])].filter((id) => id !== component.id && byId.has(id));
    const roleA = getConnectionRole(component);
    return all
        .map((id) => {
            const other = byId.get(id)!;
            const roleB = getConnectionRole(other);
            // The current sensor measures motor phase current: an electrical link, not a mounting.
            const currentSensing = [component.id, id].includes('motor-current-sensor') && (roleA === 'actuator' || roleB === 'actuator');
            const { type, rule } = currentSensing ? { type: 'electrical' as ConnectionType, rule: 'The sensor measures the motor phase current.' } : classifyConnection(roleA, roleB);
            const listedByResearchRecord = (outgoing.has(id) && component.coverageStatus === 'research-verified') || (incoming.includes(id) && other.coverageStatus === 'research-verified');
            return {
                fromId: component.id,
                toId: id,
                toName: other.name,
                type,
                rule,
                linkEvidence: (listedByResearchRecord ? 'Verified' : 'Generic') as EvidenceLabel,
                typeEvidence: 'Inferred' as const,
                reciprocal: outgoing.has(id) && incoming.includes(id),
            };
        })
        .sort((x, y) => x.type.localeCompare(y.type) || x.toName.localeCompare(y.toName));
}

/** All connections of a component (listed by it, or by another component pointing at it). */
export function getComponentConnections(componentId: string, dataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET): ComponentConnection[] {
    const component = dataset.components.find((c) => c.id === componentId);
    return component ? buildConnections(component, dataset) : [];
}

/** Connected component records (no duplication: the existing records are returned). */
export function getRelatedComponents(componentId: string, dataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET): ExplorerComponentRecord[] {
    const ids = new Set(getComponentConnections(componentId, dataset).map((c) => c.toId));
    return dataset.components.filter((c) => ids.has(c.id));
}

/**
 * Shortest chain of connected components between two components (breadth-first), for example
 * servo motor → absolute encoder → servo drive → robot controller. Returns [] when no chain exists.
 */
export function findConnectionPath(fromId: string, toId: string, dataset: PartsExplorerDataset = DEFAULT_PARTS_EXPLORER_DATASET): ComponentConnection[] {
    const ids = new Set(dataset.components.map((c) => c.id));
    if (!ids.has(fromId) || !ids.has(toId) || fromId === toId) return [];
    const previous = new Map<string, ComponentConnection>();
    const visited = new Set([fromId]);
    const queue = [fromId];
    while (queue.length) {
        const current = queue.shift()!;
        for (const edge of getComponentConnections(current, dataset)) {
            if (visited.has(edge.toId)) continue;
            visited.add(edge.toId);
            previous.set(edge.toId, edge);
            if (edge.toId === toId) {
                const path: ComponentConnection[] = [];
                let cur = toId;
                while (cur !== fromId) {
                    const e = previous.get(cur)!;
                    path.unshift(e);
                    cur = e.fromId;
                }
                return path;
            }
            queue.push(edge.toId);
        }
    }
    return [];
}
