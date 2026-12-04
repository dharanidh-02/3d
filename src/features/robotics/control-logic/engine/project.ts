/**
 * Task 10 Control Logic Lab: working with a project (compile in either language, run its
 * scenario, save the learner's edits) and the link to the System Simulation Lab.
 */

import type { PlcProject, ScenarioStep } from '../data/projects';
import { analyseSingularity, forwardKinematics } from '../../system-simulation/engine/kinematics';
import { distance } from '../../system-simulation/engine/math';
import { GENERIC_SIX_AXIS, POSE_PRESETS } from '../../system-simulation/engine/robot';
import { compileLadder, type LadderProgram } from './ladder';
import { isBlockType, type CompileResult, type SymbolType, type Value, type VariableDeclaration } from './program';
import { createPlc, runScans, setInput, startPlc, type PlcState } from './runtime';
import { compileStructuredText } from './structuredText';

export type Language = 'ladder' | 'structured-text';

export const LANGUAGE_LABEL: Record<Language, string> = { ladder: 'Ladder Logic', 'structured-text': 'Structured Text' };

/** The learner's working copy of a project's programs. */
export interface ProjectWork {
    projectId: string;
    language: Language;
    ladder: LadderProgram;
    structuredText: string;
    /** Internal variables, timers and counters the learner added for the ladder program. */
    extraVariables: VariableDeclaration[];
}

export function starterWork(project: PlcProject, language: Language = 'ladder'): ProjectWork {
    return { projectId: project.id, language, ladder: project.ladder, structuredText: project.structuredText, extraVariables: [] };
}

const VARIABLE_TYPES: SymbolType[] = ['BOOL', 'INT', 'REAL', 'TIME', 'TON', 'TOF', 'CTU'];

/** Adds an internal variable for the ladder program. Returns an error message instead when the name is not usable. */
export function addWorkVariable(project: PlcProject, work: ProjectWork, name: string, type: SymbolType): ProjectWork | string {
    const trimmed = name.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmed)) return 'A name starts with a letter and uses only letters, digits and underscores.';
    if (!VARIABLE_TYPES.includes(type)) return 'Unknown type.';
    if ([...project.variables, ...work.extraVariables].some((v) => v.name === trimmed)) return `"${trimmed}" already exists.`;
    const address = `M-${project.variables.filter((v) => v.kind === 'internal').length + work.extraVariables.length + 1}`;
    return { ...work, extraVariables: [...work.extraVariables, { name: trimmed, type, kind: 'internal', address, description: isBlockType(type) ? `${type} added by the learner` : 'Added by the learner' }] };
}

/** Ladder uses the project variables plus the learner's; Structured Text declares its own in VAR. */
export function compileWork(project: PlcProject, work: ProjectWork): CompileResult {
    return work.language === 'ladder' ? compileLadder(work.ladder, [...project.variables, ...work.extraVariables]) : compileStructuredText(work.structuredText, project.variables);
}

export interface ScenarioStepResult {
    step: ScenarioStep;
    passed: boolean;
    /** Outputs that differ from the expectation: name, expected and actual value. */
    differences: { name: string; expected: Value; actual: Value | undefined }[];
    scan: number;
}

export interface ScenarioResult {
    compiled: boolean;
    passed: boolean;
    steps: ScenarioStepResult[];
    /** Set when the program stopped with a runtime error. */
    fault: string | null;
}

/** Runs the project's scenario from a fresh PLC on a compiled program. Deterministic. */
export function runScenario(project: PlcProject, compiled: CompileResult): ScenarioResult {
    if (!compiled.ok || !compiled.program) return { compiled: false, passed: false, steps: [], fault: null };
    let state: PlcState = startPlc(createPlc(compiled.variables));
    const steps: ScenarioStepResult[] = [];
    for (const step of project.scenario) {
        for (const [name, value] of Object.entries(step.set ?? {})) state = setInput(state, compiled.variables, name, value);
        state = runScans(compiled.program, compiled.variables, state, step.scans);
        const differences = Object.entries(step.expect)
            .filter(([name, expected]) => state.outputs[name] !== expected)
            .map(([name, expected]) => ({ name, expected, actual: state.outputs[name] }));
        steps.push({ step, passed: differences.length === 0 && state.status === 'running', differences, scan: state.scan });
        if (state.status !== 'running') break;
    }
    return { compiled: true, passed: steps.length === project.scenario.length && steps.every((s) => s.passed), steps, fault: state.fault };
}

/* ---------------- Link to the System Simulation Lab ---------------- */

const HOME_TOLERANCE_M = 0.005;

export interface RobotSignals {
    /** The tool is within 5 mm of its home position. */
    RobotAtHome: boolean;
    /** The pose is clear of every singularity band. */
    RobotClearOfSingularity: boolean;
    pose: string;
}

/**
 * Robot state signals calculated by the System Simulation Lab's kinematics engine for a
 * joint configuration. Used to drive PLC inputs from a robot pose instead of a manual toggle.
 */
export function robotSignals(joints: number[], pose = 'Custom pose'): RobotSignals {
    const model = GENERIC_SIX_AXIS;
    const tool = forwardKinematics(model, joints).position;
    const home = forwardKinematics(model, model.home).position;
    return { RobotAtHome: distance(tool, home) <= HOME_TOLERANCE_M, RobotClearOfSingularity: analyseSingularity(model, joints).level === 'clear', pose };
}

/** The System Simulation Lab's pose presets with the signals each one produces. */
export function robotPoseSignals(): (RobotSignals & { presetId: string })[] {
    return POSE_PRESETS.map((p) => ({ presetId: p.id, ...robotSignals(p.joints, p.name) }));
}

/* ---------------- Saving ---------------- */

interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

const KEY_PREFIX = 'robotics.control-logic.v1.';

/** A usable working copy, or null when the stored value is missing, malformed or for another project. */
export function parseStoredWork(raw: string | null, project: PlcProject): ProjectWork | null {
    if (!raw) return null;
    try {
        const v = JSON.parse(raw) as Partial<ProjectWork>;
        if (!v || v.projectId !== project.id || typeof v.structuredText !== 'string' || (v.language !== 'ladder' && v.language !== 'structured-text')) return null;
        const rungs = v.ladder?.rungs;
        if (!Array.isArray(rungs) || !rungs.every((r) => r && typeof r.id === 'string' && Array.isArray(r.groups) && Array.isArray(r.outputs) && r.groups.every((g) => g && Array.isArray(g.branches) && g.branches.every((b) => b && Array.isArray(b.elements))))) return null;
        const extra = Array.isArray(v.extraVariables) ? v.extraVariables.filter((x) => x && typeof x.name === 'string' && VARIABLE_TYPES.includes(x.type) && x.kind === 'internal') : [];
        return { projectId: project.id, language: v.language, ladder: { rungs }, structuredText: v.structuredText, extraVariables: extra };
    } catch {
        return null;
    }
}

/** Learner edits are kept in this browser only: the platform has no sign-in or project store yet. */
export class BrowserProjectStore {
    constructor(private readonly storage: KeyValueStorage | null = typeof window === 'undefined' ? null : window.localStorage) {}
    load(project: PlcProject): ProjectWork | null {
        return this.storage ? parseStoredWork(this.storage.getItem(KEY_PREFIX + project.id), project) : null;
    }
    save(work: ProjectWork): void {
        if (!this.storage) throw new Error('The project cannot be saved: browser storage is not available.');
        this.storage.setItem(KEY_PREFIX + work.projectId, JSON.stringify(work));
    }
    clear(projectId: string): void {
        this.storage?.removeItem(KEY_PREFIX + projectId);
    }
}
