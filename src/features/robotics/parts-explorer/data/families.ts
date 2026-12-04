import type { ComponentFamilyRecord } from '../schemas/types';

const DOC_MAIN = 'Sector Research — Robotics, Physical AI & Industrial Automation';

export const COMPONENT_FAMILIES: ComponentFamilyRecord[] = [
    {
        id: 'manipulator-and-motion',
        name: 'Manipulator and Motion Components',
        description:
            'Motors, precision reducers, encoders, holding brakes, servo drives, robot controllers, teach pendants, and linear transmission elements.',
        categoryIds: [
            'mechanical-transmission-elements',
            'rotary-motors',
            'linear-motion-and-couplings',
            'precision-gearboxes',
            'position-encoders',
            'motion-drives-and-controllers',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.1', page: 19, evidenceType: 'finding' }],
    },
    {
        id: 'automation-and-material-flow',
        name: 'Automation and Material Flow Components',
        description:
            'PLCs, PACs, remote I/O, IO-Link masters, VFDs, conveyors, discrete sensors, pneumatics, HMIs, and industrial Ethernet switches.',
        categoryIds: [
            'power-distribution-and-protection',
            'plc-and-io',
            'conveyors-and-pneumatics',
            'discrete-presence-sensors',
            'industrial-networks-and-hmi',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.2, §3.3', page: 20, evidenceType: 'finding' }],
    },
    {
        id: 'perception-and-vision',
        name: 'Perception and Vision Components',
        description:
            '2D/3D cameras, industrial lighting, vision controllers, LiDAR, ultrasonic sensors, IMUs, force/torque sensors, and tactile arrays.',
        categoryIds: [
            'vision-and-lighting',
            'ranging-and-inertial-sensors',
            'force-and-tactile-sensors',
        ],
        sources: [{ documentName: DOC_MAIN, section: '§3.3, §3.4', page: 21, evidenceType: 'finding' }],
    },
    {
        id: 'safety',
        name: 'Safety Components',
        description:
            'Electro-sensitive protective equipment (scanners, light curtains, safety mats), safety PLCs, safety relays, E-stops, and door interlocks.',
        categoryIds: ['safety-sensing', 'safety-control-and-interlocks'],
        sources: [{ documentName: DOC_MAIN, section: '§3.3, §13', page: 21, evidenceType: 'fact' }],
    },
    {
        id: 'mobile-robotics',
        name: 'Mobile Robotics Components',
        description:
            'Wheel encoders, Li-ion battery packs and BMS, charging docks, navigation guidance sensors, mobile robot controllers, and fleet managers.',
        categoryIds: ['mobile-power-and-charging', 'mobile-autonomy-and-fleet'],
        sources: [{ documentName: DOC_MAIN, section: '§3.4', page: 21, evidenceType: 'finding' }],
    },
    {
        id: 'end-effector',
        name: 'End-Effector Components',
        description:
            'Mechanical jaw grippers, vacuum and magnetic grippers, automatic tool changers, and process tools (welding, dispensing, screwdriving, spindle).',
        categoryIds: ['mechanical-grippers', 'vacuum-and-magnetic-eoat', 'process-eoat-and-changers'],
        sources: [{ documentName: DOC_MAIN, section: '§2.2, §2.6.7', page: 15, evidenceType: 'finding' }],
    },
];
