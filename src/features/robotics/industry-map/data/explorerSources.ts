/**
 * Task 2 Industry Map: shared source references and evidence helpers.
 */

import type { SourceReference } from '../../knowledge/schemas/types';
import { INSUFFICIENT_INFORMATION, type Evidenced } from '../schemas/explorer';

export const DOC_MAIN = 'Sector Research — Robotics, Physical AI & Industrial Automation';
export const DOC_CLASS = 'Robot_Classification_Parts_and_Customisation_Professional_Reference.pdf';

export const research = (section: string, page?: number, evidenceType: SourceReference['evidenceType'] = 'finding', note?: string): SourceReference => ({
    documentName: DOC_MAIN,
    section,
    page,
    evidenceType,
    note,
});

export const classRef = (section: string, note?: string): SourceReference => ({
    documentName: DOC_CLASS,
    section,
    evidenceType: 'finding',
    note,
});

export const verified = <T>(value: T, ...sources: SourceReference[]): Evidenced<T> => ({ value, evidence: 'Verified', sources });
export const inferred = <T>(value: T, ...sources: SourceReference[]): Evidenced<T> => ({ value, evidence: 'Inferred', sources });
export const generic = <T>(value: T): Evidenced<T> => ({ value, evidence: 'Generic', sources: [] });

/** A detail the sources do not establish. Labelled Generic because it carries no research claim. */
export const unverifiedText = (): Evidenced<string> => ({ value: INSUFFICIENT_INFORMATION, evidence: 'Generic', sources: [] });
export const unverifiedList = (): Evidenced<string[]> => ({ value: [INSUFFICIENT_INFORMATION], evidence: 'Generic', sources: [] });

export const SRC = {
    topClasses: research('§2.6.1', 11, 'fact', 'IFR Sources & Methods 2025 / ISO 8373:2021'),
    structure: research('§2.6.2', 12),
    actuation: research('§2.6.3', 13),
    mobility: research('§2.6.4', 14),
    control: research('§2.6.5', 14),
    sensing: research('§2.6.6', 14),
    eoat: research('§2.6.7', 15),
    applications: research('§2.6.8', 15, 'fact', 'IFR Sources & Methods 2025, Table 1.2'),
    standards: research('§2.6.15', 18),
    safetyCategories: research('§2.6.14', 17, 'fact'),
    communication: research('§2.2 (Communication row)', 9),
    edgeMes: research('§3.3 (Edge/IPC and MES connector)', 21),
    fleetManager: research('§3.4 (Fleet manager)', 22),
    robotLifecycle: research('§6.0.1', 53),
    cellLifecycle: research('§6.0.2', 54),
    lifecycleIntro: research('§6.0', 52, 'fact', 'OSHA OTM IV-4: risk assessment repeated at each phase'),
    digitalFactory: research('§7', 58, 'platform', 'Four-zone digital factory is a platform design stated in the research'),
    objectTable: research('§7 (object table)', 58, 'platform'),
    intralogistics: research('§9.3 (P5 AMR intralogistics)', 71),
    families: classRef('§1 Robot Classification: Categories and Types'),
    familyEquipment: classRef('§3 Additional Equipment by Robot Category'),
    classificationRule: classRef('§1 (classification rule) and §11 (research notes)'),
};
