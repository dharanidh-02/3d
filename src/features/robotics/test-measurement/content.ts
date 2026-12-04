/**
 * Task 13 Test & Measurement Lab: learning content and links to other modules.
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

export const MODULE_ID = 'test-measurement-lab';

export interface MeasurementSource extends SourceReference {
    /** Text that appears on the cited page of the research. */
    match: string;
}

const s = (match: string, section: string, page: number): MeasurementSource => ({ documentName: DOC_MAIN, section, page, evidenceType: 'finding', match });

export type NoteTopic = 'checkout' | 'instruments' | 'signals';

export interface MeasurementNote {
    id: string;
    title: string;
    text: string;
    topics: NoteTopic[];
    glossaryTermIds: string[];
    evidence: EvidenceLabel;
    sources: MeasurementSource[];
}

export const MEASUREMENT_NOTES: MeasurementNote[] = [
    { id: 'io-checkout', title: 'I/O checkout', text: 'In an I/O checkout every input and output of a wired cell is toggled and its mapping verified against the I/O list, before any production run. The research lists it as a commissioning task whose result is a completed checklist with every point verified, and names skipping it as the mistake that lets wiring faults show up under production.', topics: ['checkout'], glossaryTermIds: ['input-output', 'plc'], evidence: 'Verified', sources: [s('Toggle each I/O,', '§14', 84), s('Skipping I/O', '§6.1', 57)] },
    { id: 'virtual-instruments', title: 'Virtual instruments', text: 'The research plans measurement tools such as a multimeter as functional tools whose values are returned from the simulation model. The readings in this lab are calculated in that way: they are not measurements and carry no accuracy or calibration.', topics: ['instruments'], glossaryTermIds: [], evidence: 'Verified', sources: [s('Multimeter,', '§7.3', 65)] },
    { id: 'digital-signals', title: 'Digital signals', text: 'A digital input has two states. The controller reads HIGH when the voltage at its terminal is above a switching threshold and LOW when it is below. A sensor, its wire and the input form one loop, so a fault anywhere in the loop changes what the controller reads.', topics: ['checkout', 'signals'], glossaryTermIds: ['input-output', 'photoelectric-sensor'], evidence: 'Generic', sources: [] },
    { id: 'series-loop', title: 'Voltage in a series loop', text: 'In a series loop the same current flows through every part, and the supply voltage divides in proportion to the resistances. A closed contact and a good wire drop almost nothing, so nearly the full supply voltage appears across the input. An open part carries no current: the full voltage sits before it and none after it.', topics: ['instruments'], glossaryTermIds: [], evidence: 'Generic', sources: [] },
    { id: 'resistance-continuity', title: 'Resistance and continuity', text: 'Resistance and continuity are measured with the circuit switched off, because the meter applies its own test voltage. A good wire or closed contact reads close to zero and gives a tone; an open path reads over limit (OL).', topics: ['instruments'], glossaryTermIds: [], evidence: 'Generic', sources: [] },
    { id: 'analog-loop', title: 'Analog signals and the 4 to 20 mA loop', text: 'An analog signal carries a value, not a state. A common form is a current loop in which 4 mA stands for the bottom of the range and 20 mA for the top. Across a shunt resistor the current becomes a voltage the controller measures; a current near zero means a broken loop, not a low value.', topics: ['instruments', 'signals'], glossaryTermIds: ['input-output'], evidence: 'Generic', sources: [] },
    { id: 'waveforms', title: 'Waveforms and the oscilloscope', text: 'An oscilloscope draws voltage against time. The time base sets how much time the screen shows, and the trigger starts each sweep at the same point of the signal so that a repeating waveform stands still. The period is read from the screen, and the frequency is one divided by the period.', topics: ['instruments', 'signals'], glossaryTermIds: ['encoder'], evidence: 'Generic', sources: [] },
    { id: 'troubleshooting', title: 'Signal troubleshooting', text: 'The research describes debugging a stopped sequence by monitoring the controller online and cross-referencing its signals. Work from the symptom to the signal: compare the device, the input and the output, then measure where the two sides of a part disagree.', topics: ['signals'], glossaryTermIds: ['plc', 'scan-cycle'], evidence: 'Inferred', sources: [s('Monitor online,', '§14', 84)] },
];

/** How the virtual instruments differ from real ones. */
export const INSTRUMENT_DIFFERENCES: string[] = [
    'Every reading is calculated from a circuit model with invented component values (Practice simulation). Nothing is measured.',
    'The multimeter has no ranges, input resistance, lead resistance, accuracy or calibration. It cannot be damaged by a wrong setting.',
    'Only DC voltage, resistance and continuity are offered. The bench has no AC circuit, so AC voltage is not available.',
    'The oscilloscope shows an ideal square wave with instant edges: no noise, rise time, probe loading or bandwidth limit.',
    'The oscilloscope takes the present pulse frequency as constant across the screen.',
    'The PLC scans every 100 ms of simulated time, so the pulse signal is shown at the sensor, not as a PLC input.',
    'Working on live equipment needs training, the right tools and authorisation. This lab teaches the reasoning only.',
];

export const TUTOR_LIMITS = 'The tutor can explain instruments, signals and checkout. It cannot produce a reading, change the simulation or decide a test result.';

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
        'control-logic-lab': 'The PLC engine and language that run the bench program',
        'machine-operation-lab': 'Operate the robot cell whose signals are monitored here',
        'system-simulation-lab': 'The robot model behind the joint-angle signals',
        'safety-procedures-lab': 'The safety devices behind the safety signals',
        glossary: 'Terms used in this lab',
        'monitoring-data-lab': 'Reuses the timestamped signal recorder of this lab',
        'industry-scenarios': 'Signal troubleshooting in an industrial setting',
    };
    return Object.keys(detail).flatMap((id) => {
        const mod = registry.find((m) => m.id === id);
        if (!mod) return [];
        const built = mod.implementation === 'built' && !!mod.href;
        return [{ id, name: mod.name, href: built ? mod.href : null, built, icon: mod.icon, detail: detail[id] }];
    });
}

export const getNotes = (topic: NoteTopic): MeasurementNote[] => MEASUREMENT_NOTES.filter((n) => n.topics.includes(topic));
export const termName = (id: string): string | null => GLOSSARY_TERMS.find((t) => t.id === id)?.term ?? null;
