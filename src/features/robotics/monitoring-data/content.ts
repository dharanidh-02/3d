/**
 * Task 14 Monitoring & Data Lab: learning content and links to other modules.
 *
 * Evidence on a note describes its TEXT:
 *   Verified : the cited research passage states it.
 *   Inferred : the research names the subject at the cited place; the wording is standard
 *              engineering teaching text.
 *   Generic  : general engineering knowledge, not established by the project research.
 */

import { DASHBOARD_MODULES } from '../dashboard/registry';
import type { DashboardModuleDefinition } from '../dashboard/types';
import { GLOSSARY_TERMS } from '../glossary/data/terms';
import { DOC_MAIN } from '../industry-map/data/explorerSources';
import type { EvidenceLabel } from '../industry-map/schemas/explorer';
import type { SourceReference } from '../knowledge/schemas/types';

export const MODULE_ID = 'monitoring-data-lab';

export interface MonitoringSource extends SourceReference {
    /** Text that appears on the cited page of the research. */
    match: string;
}

const s = (match: string, section: string, page: number): MonitoringSource => ({ documentName: DOC_MAIN, section, page, evidenceType: 'finding', match });

export type NoteTopic = 'overview' | 'oee' | 'alarms' | 'cycles' | 'history';

export interface MonitoringNote {
    id: string;
    title: string;
    text: string;
    topics: NoteTopic[];
    glossaryTermIds: string[];
    evidence: EvidenceLabel;
    sources: MonitoringSource[];
}

export const MONITORING_NOTES: MonitoringNote[] = [
    { id: 'oee', title: 'Overall equipment effectiveness', text: 'The research defines equipment performance by OEE = availability x performance x quality, together with cycle time. Each factor is a fraction, so OEE can never be higher than its lowest factor.', topics: ['overview', 'oee'], glossaryTermIds: ['oee'], evidence: 'Verified', sources: [s('OEE = availability', '§2.6.13', 17)] },
    { id: 'availability', title: 'Availability', text: 'Availability is the share of the planned production time in which the machine actually ran: operating time divided by planned production time. Time lost to stops is downtime. A planned stop is taken out of the planned time, so it does not lower availability.', topics: ['oee', 'history'], glossaryTermIds: ['oee'], evidence: 'Generic', sources: [] },
    { id: 'performance', title: 'Performance', text: 'Performance compares what was produced with what the operating time allows at the ideal cycle time: ideal cycle time times total units, divided by operating time. Slow running and short stops between cycles lower it.', topics: ['oee', 'cycles'], glossaryTermIds: ['oee'], evidence: 'Generic', sources: [] },
    { id: 'quality', title: 'Quality', text: 'Quality is the share of the produced units that are good: good units divided by total units. A unit that is rejected still used the machine time it took to make.', topics: ['oee'], glossaryTermIds: ['oee'], evidence: 'Generic', sources: [] },
    { id: 'monitoring', title: 'Monitoring systems', text: 'The research lists the monitoring layer of a cell as HMI, SCADA and an OEE dashboard with an alarm list, showing live KPIs, trends and alarms. Such a system only organises what the machine reports: its figures are as good as the events behind them.', topics: ['overview'], glossaryTermIds: ['hmi', 'scada', 'mes'], evidence: 'Verified', sources: [s('Live KPIs, trends, alarms', '§7', 59)] },
    { id: 'alarm-history', title: 'Alarm history and patterns', text: 'The research gives the same alarm repeating after a restart without root cause as a failure pattern, found in the alarm history as a pattern of repeated resets. Counting how often each alarm occurs, and which alarms only follow others, separates causes from consequences.', topics: ['alarms'], glossaryTermIds: ['hmi'], evidence: 'Verified', sources: [s('Same alarm', '§10', 78)] },
    { id: 'cycle-time', title: 'Cycle time and variation', text: 'Cycle time is the time from the start of one production cycle to its completion. The average shows the pace; the spread shows how steady the process is. A cycle is called long only against a stated limit, here a multiple of the ideal cycle time.', topics: ['cycles'], glossaryTermIds: ['oee'], evidence: 'Generic', sources: [] },
    { id: 'historical-data', title: 'Historical data', text: 'The research lists the historical data of a robot cell as cycle logs, alarm history, maintenance records and quality results. Kept with their timestamps, they let a stop be traced from its first event to the restart.', topics: ['history', 'overview'], glossaryTermIds: ['digital-twin'], evidence: 'Verified', sources: [s('Cycle logs, alarm history, maintenance records,', '§8.1', 67)] },
];

/** The assumptions behind every figure on the page. Shown to the learner. */
export const CALCULATION_ASSUMPTIONS: string[] = [
    'Planned production time starts at the first accepted Start. Before it nothing is counted.',
    'After that, any time in which the cell is not producing is downtime, unless the stop was declared as a planned stop. Planned-stop time is left out of the planned production time.',
    'Downtime runs until production is running again, so it includes the time to reset and to return the robot to home.',
    'The ideal cycle time is the time the robot program takes at 100 % speed with no stop, measured from the simulation model.',
    'A unit is counted when its cycle completes. A cycle that is stopped or aborted produces no unit.',
    'A unit is counted as rejected only while the simulated quality fault is switched on. The cell has no inspection model.',
    'A time range always ends at the present simulated time. Units belong to the range in which their cycle ended.',
    'A value that cannot be calculated is shown as "No data". It is never replaced by zero or by an estimate.',
];

export const DATA_ORIGIN_NOTE = 'Three kinds of data appear here. Live session and practice production run: generated by the cell simulation. Exercise 1: five configured figures. Stored records: results you recorded in other labs in this browser. None is data from a real plant.';
export const TUTOR_LIMITS = 'The tutor can explain OEE, alarms and cycle time. It cannot produce production figures or check your answers: every number on this page is calculated by the application.';

export interface ModuleLink {
    id: string;
    name: string;
    href: string | null;
    built: boolean;
    icon: string;
    detail: string;
}

export function getModuleLinks(registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): ModuleLink[] {
    const detail: Record<string, string> = {
        'machine-operation-lab': 'The machine, alarm and event engine monitored here',
        'safety-procedures-lab': 'The cell that runs the cycles and latches the stops',
        'control-logic-lab': 'The PLC program whose outputs are recorded',
        'test-measurement-lab': 'The signal recorder and trace chart reused here',
        'system-simulation-lab': 'The robot model behind the joint signals',
        glossary: 'Terms used in this lab',
        'digital-twin': 'Will reuse the cycle, alarm and event history collected here',
        'industry-scenarios': 'Alarm and downtime troubleshooting in an industrial setting',
    };
    return Object.keys(detail).flatMap((id) => {
        const mod = registry.find((m) => m.id === id);
        if (!mod) return [];
        const built = mod.implementation === 'built' && !!mod.href;
        return [{ id, name: mod.name, href: built ? mod.href : null, built, icon: mod.icon, detail: detail[id] }];
    });
}

export const getNotes = (topic: NoteTopic): MonitoringNote[] => MONITORING_NOTES.filter((n) => n.topics.includes(topic));
export const termName = (id: string): string | null => GLOSSARY_TERMS.find((t) => t.id === id)?.term ?? null;
