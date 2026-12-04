/**
 * Task 2 Industry Map: learning modules and glossary terms related to each lifecycle stage.
 *
 * The research lifecycle tables (§6.0.1, §1 with §6.1 and §6.0.2) do not name platform modules. Every link here is a
 * platform mapping and is labelled Inferred in the UI.
 */

export interface StageLinks {
    moduleIds: string[];
    glossaryIds: string[];
}

const l = (moduleIds: string[], glossaryIds: string[] = []): StageLinks => ({ moduleIds, glossaryIds });

export const STAGE_LINKS: Record<string, StageLinks> = {
    'rl-research': l(['reference-library', 'ai-vision-lab'], ['physical-ai']),
    'rl-requirements': l(['parts-explorer', 'reference-library'], ['payload', 'repeatability']),
    'rl-design': l(['product-teardowns', 'parts-explorer', 'design-studio'], ['servo-motor', 'reducer']),
    'rl-modelling-simulation': l(['system-simulation-lab', 'digital-twin'], ['digital-twin', 'forward-kinematics']),
    'rl-prototyping': l(['build-repair-bench', 'system-simulation-lab'], ['closed-loop-control']),
    'rl-verification-type-testing': l(['test-measurement-lab', 'safety-procedures-lab', 'reference-library'], ['repeatability', 'iso-10218']),
    'rl-industrialisation': l(['process-production-lab'], ['industrial-automation']),
    'rl-manufacturing': l(['product-teardowns', 'build-repair-bench'], ['mastering']),
    'rl-launch-sales': l(['reference-library', 'learning-paths']),
    'rl-service': l(['build-repair-bench', 'parts-explorer']),
    'rl-end-of-life': l(['build-repair-bench', 'product-teardowns']),
    'cl-business-case': l(['system-simulation-lab', 'monitoring-data-lab'], ['offline-programming', 'robot-cell']),
    'cl-requirements': l(['reference-library'], ['mes']),
    'cl-concept-layout': l(['system-simulation-lab', 'design-studio'], ['offline-programming', 'robot-cell']),
    'cl-robot-tooling-selection': l(['parts-explorer', 'product-teardowns', 'design-studio'], ['end-effector', 'payload']),
    'cl-mech-elec-design': l(['parts-explorer', 'networks-protocols-lab', 'design-studio'], ['input-output']),
    'cl-controls-programming': l(['control-logic-lab', 'machine-operation-lab', 'ai-vision-lab'], ['plc', 'hmi', 'machine-vision']),
    'cl-simulation-vc': l(['virtual-commissioning', 'control-logic-lab', 'system-simulation-lab'], ['virtual-commissioning', 'digital-twin']),
    'cl-risk-safety-design': l(['safety-procedures-lab', 'reference-library', 'safety-reliability-studio'], ['risk-assessment', 'performance-level']),
    'cl-build-fat': l(['build-repair-bench', 'test-measurement-lab', 'safety-procedures-lab'], ['factory-acceptance-test']),
    'cl-installation-sat': l(['test-measurement-lab', 'safety-procedures-lab', 'networks-protocols-lab'], ['site-acceptance-test', 'mastering', 'tool-centre-point', 'industrial-ethernet']),
    'cl-ramp-up': l(['machine-operation-lab', 'monitoring-data-lab'], ['oee']),
    'cl-operation-maintenance': l(['machine-operation-lab', 'monitoring-data-lab', 'build-repair-bench'], ['oee', 'hmi', 'mastering']),
    'cl-continuous-improvement': l(['monitoring-data-lab', 'process-production-lab'], ['oee', 'risk-assessment']),
    'cl-redeployment-decommissioning': l(['build-repair-bench', 'safety-procedures-lab'], ['lockout-tagout']),
};
