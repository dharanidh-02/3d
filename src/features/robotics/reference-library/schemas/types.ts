/**
 * Task 5: Reference Library — Core Schemas & TypeScript Interfaces
 *
 * Covers Standards (ISO 10218, ISO 13849, IEC 61131, IEC 62443 + related),
 * Engineering Tools, Open-Source Software, Resource Access Management,
 * Search/Filtering, Cross-Module Integration, and Evidence Validation.
 */

import type { MachineId } from '../../knowledge/schemas/types';

export type EvidenceLabel = 'Verified' | 'Inferred' | 'Generic';

export type ReferenceCategory =
    | 'industrial-robotics-standards'
    | 'functional-safety-standards'
    | 'plc-and-industrial-control-standards'
    | 'industrial-cybersecurity-standards'
    | 'engineering-tools'
    | 'open-source-software';

export type ResourceKind = 'standard' | 'tool' | 'software';

export type ResourceAccessType =
    | 'official-landing-page'
    | 'legally-accessible-publication'
    | 'public-summary'
    | 'educational-explanation'
    | 'internal-project-note';

export type ResourceAvailability = 'Commercial / Paywalled' | 'Free / Open Access' | 'Open Source' | 'Freemium / Academic';

export type VerificationStatus = 'verified-official' | 'research-verified' | 'requires-validation';

export interface ReferenceSourceMetadata {
    sourceName: string;
    sourceUrl?: string;
    verificationDate: string;
    documentSection?: string;
    evidence: EvidenceLabel;
}

export interface ResourceAccessRecord {
    officialLandingPage: string;
    publisher: string;
    editionOrVersion: string;
    publicationDate: string;
    availabilityStatus: ResourceAvailability;
    accessType: ResourceAccessType;
    externalDocumentUrl?: string;
    summary: string;
    copyrightNotice: string;
}

/** Section 4 & 5: Standards Catalogue */
export interface StandardRecord {
    id: string;
    kind: 'standard';
    name: string;
    standardNumber: string;
    family: 'ISO 10218' | 'ISO 13849' | 'IEC 61131' | 'IEC 62443' | 'Related Safety & Machinery';
    category:
        | 'industrial-robotics-standards'
        | 'functional-safety-standards'
        | 'plc-and-industrial-control-standards'
        | 'industrial-cybersecurity-standards';
    description: string;
    technicalDomain: string;
    scope: string;
    mainPurpose: string;
    keyConcepts: string[];
    relevantApplications: string[];
    relatedModuleIds: string[];
    relatedMachineIds: MachineId[];
    relatedComponentIds: string[];
    relatedRoleIds: string[];
    relatedLearningPathIds: string[];
    relatedWorkflowIds: string[];
    editionInfo: string;
    publisher: string;
    officialUrl: string;
    access: ResourceAccessRecord;
    sources: ReferenceSourceMetadata[];
    evidence: EvidenceLabel;
    verificationStatus: VerificationStatus;
}

/** Section 7: Engineering Tools Catalogue */
export type ToolCategory =
    | 'robot-simulation'
    | 'cad-and-mechanical-design'
    | 'electrical-cad'
    | 'robot-programming'
    | 'plc-programming'
    | 'industrial-automation'
    | 'digital-twin'
    | 'computer-vision'
    | 'ai-and-machine-learning'
    | 'robotics-middleware'
    | 'network-analysis'
    | 'diagnostics-and-testing';

export interface EngineeringToolRecord {
    id: string;
    kind: 'tool';
    name: string;
    category: 'engineering-tools';
    toolCategory: ToolCategory;
    description: string;
    mainPurpose: string;
    keyCapabilities: string[];
    supportedPlatforms: string[];
    supportedFileFormats: string[];
    relatedWorkflowIds: string[];
    relatedStandardIds: string[];
    relatedModuleIds: string[];
    relatedSoftwareIds: string[];
    officialWebsite: string;
    documentationUrl: string;
    licensingInfo: string;
    classification: 'open-source' | 'proprietary' | 'mixed';
    isProposedAddition: boolean;
    sources: ReferenceSourceMetadata[];
    evidence: EvidenceLabel;
}

/** Section 8: Open-Source Software Catalogue */
export type SoftwareCategory =
    | 'robotics-middleware'
    | 'robot-simulation'
    | 'motion-planning'
    | 'computer-vision'
    | 'industrial-automation'
    | 'plc-development'
    | 'robot-description-and-modelling'
    | 'navigation'
    | 'ai-and-machine-learning'
    | 'digital-twin-and-visualisation';

export interface OpenSourceSoftwareRecord {
    id: string;
    kind: 'software';
    name: string;
    category: 'open-source-software';
    softwareCategory: SoftwareCategory;
    description: string;
    primaryUseCase: string;
    mainFeatures: string[];
    supportedOperatingSystems: string[];
    programmingLanguages: string[];
    supportedHardwareOrPlatforms: string[];
    repositoryUrl: string;
    documentationUrl: string;
    license: string;
    maintenanceStatus: string;
    relatedStandardIds: string[];
    relatedModuleIds: string[];
    sources: ReferenceSourceMetadata[];
    evidence: EvidenceLabel;
}

export type UnifiedReferenceItem =
    | StandardRecord
    | EngineeringToolRecord
    | OpenSourceSoftwareRecord;

export interface ReferenceFilterCriteria {
    category?: ReferenceCategory;
    standardFamily?: StandardRecord['family'];
    technicalDomain?: string;
    classification?: 'open-source' | 'proprietary' | 'mixed';
    license?: string;
    availability?: ResourceAvailability;
    moduleId?: string;
}

export interface ReferenceSearchResult {
    item: UnifiedReferenceItem;
    matchedFields: string[];
    score: number;
}

export interface ReferenceValidationIssue {
    severity: 'error' | 'warning';
    code: string;
    entityId?: string;
    message: string;
}

export interface ReferenceValidationReport {
    valid: boolean;
    totals: {
        standards: number;
        tools: number;
        software: number;
        totalReferences: number;
        verifiedCount: number;
    };
    errors: ReferenceValidationIssue[];
    warnings: ReferenceValidationIssue[];
}
