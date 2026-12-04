import type { ComponentLearningProfile, LearningActivityRef } from '../schemas/types';
import { EXPLORER_COMPONENTS } from './components';
import { INTERNAL_PARTS } from './internalParts';
import { OPERATING_PARAMETERS } from './parameters';
import { COMPONENT_FAILURES } from './failures';

function buildActivitiesForComponent(componentId: string, name: string): LearningActivityRef[] {
    return [
        {
            id: `act-${componentId}-identify`,
            componentId,
            type: 'identify-component',
            title: `Identify ${name} in a cell`,
            prompt: `Locate the ${name} within the robotic cell architecture and state its family and subsystem.`,
            expectedOutcome: `Correctly identifies ${name} and its parent subsystem.`,
        },
        {
            id: `act-${componentId}-connections`,
            componentId,
            type: 'trace-connections',
            title: `Trace ${name} signals and connections`,
            prompt: `Trace the mechanical, electrical, and communication interfaces of the ${name}.`,
            expectedOutcome: `Maps input/output signals and connected components accurately.`,
        },
        {
            id: `act-${componentId}-diagnose`,
            componentId,
            type: 'select-diagnostic-approach',
            title: `Diagnose ${name} fault symptoms`,
            prompt: `Given an alarm or abnormal behaviour on the ${name}, select the appropriate first diagnostic check.`,
            expectedOutcome: `Selects root-cause inspection before blind part replacement.`,
        },
    ];
}

export const COMPONENT_LEARNING_PROFILES: ComponentLearningProfile[] = EXPLORER_COMPONENTS.map(
    (comp) => {
        const parts = INTERNAL_PARTS.filter((p) => p.componentId === comp.id);
        const params = OPERATING_PARAMETERS.filter((p) => p.relatedComponentIds.includes(comp.id));
        const failures = COMPONENT_FAILURES.filter((f) => f.affectedComponentIds.includes(comp.id));

        return {
            componentId: comp.id,
            whatIsIt: comp.base.identity.description,
            whyIsItUsed: comp.base.purpose.whyItExists,
            howDoesItWork: comp.base.workingPrinciple.operatingMechanism,
            whatAreInternalParts:
                parts.length > 0
                    ? `Key internal assemblies: ${parts.map((p) => p.name).join(', ')}.`
                    : 'Internal sub-assemblies depend on specific OEM model; refer to manufacturer teardown.',
            howIsItConnected: `Connects to: ${comp.base.connections.connectedComponentIds.join(', ') || 'cell controller'}; interfaces: ${comp.base.connections.interfaces.join(', ')}.`,
            importantSpecificationsSummary: comp.base.technicalInformation.specifications.join(' | '),
            affectingParametersSummary:
                params.length > 0
                    ? params.map((p) => `${p.name} (${p.unit})`).join(', ')
                    : comp.base.technicalInformation.operatingParameters.join(', '),
            whatCanGoWrong:
                failures.length > 0
                    ? failures.map((f) => f.name).join('; ')
                    : comp.base.failureKnowledge.commonFailures.join('; '),
            howToDiagnose: comp.base.failureKnowledge.diagnosticMethods.join('; '),
            whereUsedInIndustry: comp.base.purpose.industrialApplications.join(', '),
            activities: buildActivitiesForComponent(comp.id, comp.name),
            sources: comp.base.sources,
        };
    }
);
