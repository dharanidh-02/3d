/**
 * Task 1 Dashboard: the 27 modules of the Robotics Timeline Plan, in Timeline order.
 *
 * This does not replace the navigation registry (features/robotics/sector.ts). Each Timeline
 * name has a route in the navigation (features/robotics/sector.ts lists the same 27 in the same
 * order and groups; a test checks that). `navGroup` is the sidebar group.
 *
 * `implementation` must match the route file: 'placeholder' while the page renders
 * ModulePlaceholder. A test checks every entry against src/app/robotics/(app).
 */

import type { DashboardModuleDefinition } from './types';

const NONE = { kind: 'none' } as const;
const labs = (...labIds: string[]) => ({ kind: 'labs', labIds }) as const;

export const DASHBOARD_MODULES: DashboardModuleDefinition[] = [
    {
        number: 1, id: 'dashboard', name: 'Dashboard', category: 'Start here', navGroup: 'Main Navigation', href: '/home', relatedHrefs: [], implementation: 'built', icon: 'nav-dashboard', progressSource: NONE,
        description: 'Your progress, the next learning step and every module of the sector.',
        mappingNote: 'Nav "Dashboard" (sector root).',
    },
    {
        number: 2, id: 'industry-map', name: 'Industry Map', category: 'Knowledge and Reference', navGroup: 'Main Navigation', href: '/map', relatedHrefs: [], implementation: 'built', icon: 'nav-map', progressSource: NONE,
        description: 'The 12 robot families by research class, the four-zone digital factory with equipment models, the scene graph drill-down, and the separate robot and robot-cell lifecycles.',
        mappingNote: 'Nav "Industry Map". Backend: Features 1 and 2 plus Task 2 (industry-map/queries/explorer.ts, factory.ts, classification.ts).',
    },
    {
        number: 3, id: 'product-teardowns', name: 'Product Teardowns', category: 'Knowledge and Reference', navGroup: 'Main Navigation', href: '/products', relatedHrefs: [], implementation: 'built', icon: 'nav-teardowns', progressSource: NONE,
        description: 'Six products from the servo motor to the PLC cell: interactive schematic with rotate, zoom, explode and isolate, assembly hierarchy, part cards, key concepts and guided tours. 3D models are pending assets.',
        mappingNote: 'Nav "Product Teardowns". Backend: Feature 4 plus Task 3 (product-teardowns/explorer, neutral module in product-teardowns/module, robotics config in product-teardowns/sector).',
    },
    {
        number: 4, id: 'parts-explorer', name: 'Parts Explorer', category: 'Knowledge and Reference', navGroup: 'Main Navigation', href: '/parts', relatedHrefs: [], implementation: 'built', icon: 'nav-parts', progressSource: NONE,
        description: '100 robotics and automation components: search, filters, specifications, connections, internal parts and failures.',
        mappingNote: 'Nav "Parts Explorer". Backend: Feature 3 plus Task 4 (parts-explorer/catalogue).',
    },
    {
        number: 5, id: 'reference-library', name: 'Reference Library', category: 'Knowledge and Reference', navGroup: 'Main Navigation', href: '/references', relatedHrefs: [], implementation: 'built', icon: 'nav-glossary', progressSource: NONE,
        description: 'Standards, tools and open-source references for robotics and automation.',
        mappingNote: 'Nav "Reference Library". Backend: reference-library.',
    },
    {
        number: 6, id: 'learning-paths', name: 'Learning Paths', category: 'Learning and Assessment', navGroup: 'Main Navigation', href: '/paths', relatedHrefs: [], implementation: 'built', icon: 'nav-paths', progressSource: { kind: 'learning-paths' },
        description: 'Foundation to professional tracks, unit by unit, with prerequisites.',
        mappingNote: 'Nav "Learning Paths". Backend: learning-paths/tracks (Task 6), built on Feature 5.',
    },
    {
        number: 7, id: 'glossary', name: 'Glossary', category: 'Learning and Assessment', navGroup: 'Main Navigation', href: '/terms', relatedHrefs: [], implementation: 'built', icon: 'nav-glossary', progressSource: NONE,
        description: 'Robotics and automation terms in plain words.',
        mappingNote: 'Own sidebar entry at /terms; /glossary redirects to it.',
    },
    {
        number: 8, id: 'exam-prep', name: 'Exam Prep', category: 'Learning and Assessment', navGroup: 'Main Navigation', href: '/prep', relatedHrefs: [], implementation: 'built', icon: 'nav-prep', progressSource: NONE,
        description: 'Practice questions, topic-wise practice, mock tests and revision of the questions you got wrong.',
        mappingNote: 'Nav "Exam Prep".',
    },
    {
        number: 9, id: 'system-simulation-lab', name: 'System Simulation Lab', category: 'Simulation and Digital Twin', navGroup: 'Engineering Laboratories', href: '/labs/simulation', relatedHrefs: [], implementation: 'built', icon: 'robo-signal', progressSource: NONE,
        description: 'Robot kinematics, joint motion, workspace and singularities on a six-axis arm, plus a servo-loop simulation with step response and Bode plots.',
        mappingNote: 'Route /labs/simulation. Code: system-simulation.',
    },
    {
        number: 10, id: 'control-logic-lab', name: 'Control Logic Lab', category: 'Industrial Automation', navGroup: 'Engineering Laboratories', href: '/labs/plc', relatedHrefs: [], implementation: 'built', icon: 'robo-plc', progressSource: labs('lab-plc-hmi'),
        description: 'PLC Ladder Logic and Structured Text on one simulated PLC: scan cycle, I/O, timers, counters and interlocks, with six guided projects.',
        mappingNote: 'Matched to nav "PLC and HMI Lab" (inferred).',
    },
    {
        number: 11, id: 'machine-operation-lab', name: 'Machine Operation Lab', category: 'Robotics Engineering', navGroup: 'Engineering Laboratories', href: '/labs/robot-arm', relatedHrefs: [], implementation: 'built', icon: 'robo-arm', progressSource: labs('lab-industrial-robot', 'lab-robotic-manipulator'),
        description: 'Operate a simulated robot cell: virtual teach pendant, Manual and Automatic modes, enabling switch, emergency stop and reset, cell HMI and alarms. Training simulation only.',
        mappingNote: 'Matched to nav "Robot Arm Lab" (inferred). Code: machine-operation.',
    },
    {
        number: 12, id: 'safety-procedures-lab', name: 'Safety & Procedures Lab', category: 'Industrial Automation', navGroup: 'Engineering Laboratories', href: '/labs/safety', relatedHrefs: [], implementation: 'built', icon: 'robo-safety', progressSource: labs('lab-machine-safety'),
        description: 'Safety scanner fields, a light curtain and the emergency-stop chain on a simulated robot cell, with scenarios in which any unsafe step fails. Cell-entry and lockout procedures stay hidden until expert-approved. Training simulation only.',
        mappingNote: 'Matched to nav "Safety Lab" (inferred).',
    },
    {
        number: 13, id: 'test-measurement-lab', name: 'Test & Measurement Lab', category: 'Robotics Engineering', navGroup: 'Engineering Laboratories', href: '/labs/motion', relatedHrefs: [], implementation: 'built', icon: 'robo-signal', progressSource: labs('lab-servo-motion', 'lab-sensors-actuators'),
        description: 'I/O checkout of a simulated station, a virtual multimeter and oscilloscope, signal traces and fault scenarios, with guided test exercises and a test report. Readings are calculated, not measured.',
        mappingNote: 'Matched to nav "Motion Control Lab" (inferred); also counts the Sensors and Actuators lab experiments.',
    },
    {
        number: 14, id: 'monitoring-data-lab', name: 'Monitoring & Data Lab', category: 'Industrial Automation', navGroup: 'Engineering Laboratories', href: '/labs/monitoring', relatedHrefs: [], implementation: 'built', icon: 'robo-line', progressSource: NONE,
        description: 'OEE trends, alarm logs, cycle-time analysis and historical machine events from the simulated robot cell. Training simulation only.',
        mappingNote: 'Nav "Monitoring & Data Lab". Code: monitoring-data.',
    },
    {
        number: 15, id: 'networks-protocols-lab', name: 'Networks & Protocols Lab', category: 'Industrial Automation', navGroup: 'Engineering Laboratories', href: '/labs/networks', relatedHrefs: [], implementation: 'built', icon: 'robo-commissioning', progressSource: NONE,
        description: 'A protocol explorer with comparison, a simulated plant network with devices, links and connections, eight network faults to diagnose and six defensive OT security scenarios. Message-flow simulation only.',
        mappingNote: 'No matching page in the navigation.',
    },
    {
        number: 16, id: 'build-repair-bench', name: 'Build & Repair Bench', category: 'Robotics Engineering', navGroup: 'Engineering Laboratories', href: '/labs/repair-bench', relatedHrefs: [], implementation: 'built', icon: 'nav-parts', progressSource: labs('lab-robotics-fundamentals', 'lab-end-effector-gripper'),
        description: 'Six guided activities on a simulated bench: gripper change, motor swap, remastering, build from scratch, customisation and reverse engineering, each checked for order, tools and compatibility. Training simulation only.',
        mappingNote: 'No matching page. Progress counts the Fundamentals and Gripper lab experiments (inferred).',
    },
    {
        number: 17, id: 'ai-vision-lab', name: 'AI & Vision Lab', category: 'Physical AI and Intelligent Robotics', navGroup: 'Engineering Laboratories', href: '/labs/vision', relatedHrefs: ['/labs/physical-ai'], implementation: 'built', icon: 'robo-vision', progressSource: labs('lab-machine-vision', 'lab-physical-ai'),
        description: 'Machine vision on synthetic images (preprocessing, blob analysis, comparison with a reference) and Physical AI grasping as precomputed sequences from a simple model. No trained model and no robot are involved.',
        mappingNote: 'Matched to nav "Vision Lab", with "Physical AI Lab" as a related page (inferred).',
    },
    {
        number: 18, id: 'design-studio', name: 'Design Studio', category: 'Robotics Engineering', navGroup: 'Engineering Studios', href: '/studios/design', relatedHrefs: [], implementation: 'placeholder', icon: 'robo-arm', progressSource: NONE,
        description: 'Robot selection, gripper and cell design tasks.',
        mappingNote: 'No matching page in the navigation.',
    },
    {
        number: 19, id: 'safety-reliability-studio', name: 'Safety & Reliability Studio', category: 'Industrial Automation', navGroup: 'Engineering Studios', href: '/studios/safety-reliability', relatedHrefs: [], implementation: 'placeholder', icon: 'robo-safety', progressSource: NONE,
        description: 'Risk assessment and reliability analysis.',
        mappingNote: 'No matching page in the navigation.',
    },
    {
        number: 20, id: 'site-mission-planner', name: 'Site & Mission Planner', category: 'Physical AI and Intelligent Robotics', navGroup: 'Engineering Studios', href: '/labs/mobile', relatedHrefs: [], implementation: 'placeholder', icon: 'robo-amr', progressSource: labs('lab-mobile-robotics', 'lab-autonomous-navigation'),
        description: 'Map a site, plan AMR missions and fleets, and recover navigation.',
        mappingNote: 'Matched to nav "Mobile Robot Lab" (inferred).',
    },
    {
        number: 21, id: 'process-production-lab', name: 'Process & Production Lab', category: 'Industrial Automation', navGroup: 'Engineering Studios', href: '/labs/line', relatedHrefs: [], implementation: 'placeholder', icon: 'robo-line', progressSource: labs('lab-production-line'),
        description: 'Conveyor lines with robot cells, bottlenecks and OEE.',
        mappingNote: 'Matched to nav "Production Line Lab" (inferred).',
    },
    {
        number: 22, id: 'digital-twin', name: 'Digital Twin', category: 'Simulation and Digital Twin', navGroup: 'Engineering Studios', href: '/studios/digital-twin', relatedHrefs: [], implementation: 'placeholder', icon: 'robo-commissioning', progressSource: NONE,
        description: 'A robot cell with stored asset history (Depth 5).',
        mappingNote: 'No matching page. Standard R4 reserves "digital twin" for experiences with stored asset history.',
    },
    {
        number: 23, id: 'virtual-commissioning', name: 'Virtual Commissioning', category: 'Simulation and Digital Twin', navGroup: 'Engineering Studios', href: '/projects/commissioning', relatedHrefs: [], implementation: 'placeholder', icon: 'robo-commissioning', progressSource: labs('lab-virtual-commissioning'),
        description: 'Run PLC code against a simulated cell to find logic bugs before build.',
        mappingNote: 'Nav "Virtual Commissioning".',
    },
    {
        number: 24, id: 'industry-scenarios', name: 'Industry Scenarios', category: 'Projects and Career Development', navGroup: 'Learning & Career', href: '/scenarios', relatedHrefs: [], implementation: 'placeholder', icon: 'nav-scenarios', progressSource: NONE,
        description: 'Fault cases from the field: find the root cause, fix and verify.',
        mappingNote: 'Nav "Industry Scenarios".',
    },
    {
        number: 25, id: 'capstone', name: 'Capstone', category: 'Projects and Career Development', navGroup: 'Learning & Career', href: '/capstone', relatedHrefs: [], implementation: 'placeholder', icon: 'nav-capstone', progressSource: NONE,
        description: 'Industry projects and role-based job simulations from start to finish.',
        mappingNote: 'Nav "Capstone".',
    },
    {
        number: 26, id: 'role-explorer', name: 'Role Explorer', category: 'Projects and Career Development', navGroup: 'Learning & Career', href: '/career', relatedHrefs: [], implementation: 'placeholder', icon: 'nav-career', progressSource: NONE,
        description: 'The core robotics roles: what each does, skills, tools and expectations.',
        mappingNote: 'Nav "Role Explorer".',
    },
    {
        number: 27, id: 'my-progress', name: 'My Progress', category: 'Learning and Assessment', navGroup: 'Learning & Career', href: '/progress', relatedHrefs: [], implementation: 'placeholder', icon: 'nav-progress', progressSource: NONE,
        description: 'Competency by skill, supervised practice still needed, and certificates.',
        mappingNote: 'Nav "My Progress".',
    },
];

export const DASHBOARD_CATEGORIES = [
    'Start here',
    'Knowledge and Reference',
    'Learning and Assessment',
    'Robotics Engineering',
    'Industrial Automation',
    'Simulation and Digital Twin',
    'Physical AI and Intelligent Robotics',
    'Projects and Career Development',
] as const;

export const NAV_GROUPS = ['Main Navigation', 'Engineering Laboratories', 'Engineering Studios', 'Learning & Career'] as const;
