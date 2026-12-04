/**
 * Task 3 Product Teardowns: key concepts for each machine product, from Sector Research §3.5
 * and §3.6 (operator-level documentation). Vendor examples in the research are described
 * generically. Values the research marks "Needs SME" are not given; the card says so instead.
 * The servo motor's concepts come from its Parts Explorer record (see teardownConfig.ts).
 */

import type { KeyConcept, Notice } from '../module/types';

const R = (section: string, page: number) => `Sector Research §${section}, p. ${page}`;

export const PRODUCT_CONCEPTS: Record<string, KeyConcept[]> = {
    'product-robot-arm': [
        {
            id: 'arm-modes',
            title: 'Operating modes',
            body: 'Manual reduced speed limits the tool to 250 mm/s or less while the enabling device is held. Manual full speed starts at 3% speed and is hold-to-run. In automatic mode the enabling device is bypassed and jogging is not possible; programs are often started by a PLC.',
            evidence: 'Verified',
            sources: [R('3.6.1', 29)],
        },
        {
            id: 'arm-enabling',
            title: 'Three-position enabling device',
            body: 'The enabling device on the pendant must be held in its centre position for motion in manual mode. Releasing it, or pressing it fully, gives a protective stop. Cobots use the same principle.',
            evidence: 'Verified',
            sources: [R('3.6.1', 29)],
        },
        {
            id: 'arm-safety-chain',
            title: 'Safety chain',
            body: 'E-stops, guard doors, the enabling device and the general stop are in a safety chain. Opening any of them stops the motors. After an E-stop the latched device is reset, then Motors On is pressed again. The wiring of the chain is not documented in the research and needs expert review.',
            evidence: 'Verified',
            sources: [R('3.6.1', 30)],
        },
        {
            id: 'arm-frames',
            title: 'Frames and payload',
            body: 'The controller holds a tool frame (TCP), a work-object or user frame and the payload (mass, centre of gravity, inertia). Entering the wrong payload and jogging in the wrong coordinate frame are listed as common operator errors.',
            evidence: 'Verified',
            sources: [R('3.6.1', 29), R('3.6.1', 30)],
        },
        {
            id: 'arm-encoder-battery',
            title: 'Encoder backup battery',
            body: 'The multi-turn encoder backup battery is replaced yearly with the controller powered on. If position data is lost the robot must be remastered. Reducer grease is changed every 3 years at 3,840 hours a year, more often under heavier use.',
            evidence: 'Verified',
            sources: [R('3.6.1', 30)],
        },
    ],
    'product-cobot': [
        {
            id: 'cobot-pfl',
            title: 'Power and force limiting (PFL)',
            body: 'A PFL cobot is a 6 to 7 axis serial arm with drives built into each joint (frameless motors, strain-wave gears, dual encoders, joint electronics) and safety I/O. It can work next to people without fixed fencing only after a risk assessment of the application.',
            evidence: 'Verified',
            sources: [R('3.5.1', 22)],
        },
        {
            id: 'cobot-safety-functions',
            title: 'Configurable safety functions',
            body: 'The research example has 21 configurable safety functions rated PLd Category 3, with safety I/O for E-stop (stop category 1), safeguard stop (category 2) and enabling-device stop (category 2), using paired redundant signals. Counts and ratings differ between models.',
            evidence: 'Verified',
            sources: [R('3.6.2', 31)],
        },
        {
            id: 'cobot-limits',
            title: 'Safety limits',
            body: 'Limits are set for speed, force, power, momentum, stopping time and stopping distance, together with safety planes. The research did not read the full limit table, so no limit value is given here. Public information insufficient to verify this detail.',
            evidence: 'Verified',
            sources: [R('3.6.2', 32)],
        },
        {
            id: 'cobot-freedrive',
            title: 'Freedrive (hand guiding)',
            body: 'The arm is taught by guiding it by hand, enabled through the enabling buttons or a freedrive button. Freedrive can be constrained: free, in a plane, translation only or rotation only.',
            evidence: 'Verified',
            sources: [R('3.6.2', 31)],
        },
        {
            id: 'cobot-risk',
            title: 'Risk assessment comes first',
            body: 'Treating a cobot as safe without an application risk assessment is listed as a common error. Maintenance includes stopping-performance tests and log review; a payload left at the wrong value causes protective stops.',
            evidence: 'Verified',
            sources: [R('3.6.2', 32), R('3.5.3', 26)],
        },
    ],
    'product-amr': [
        {
            id: 'amr-modes',
            title: 'Operating-mode key and start-up',
            body: 'A key on the top panel selects Autonomous, Locked or Manual. After power-on the robot starts in a protective stop and the operator presses Resume. Manual stop and Power buttons sit on the same panel.',
            evidence: 'Verified',
            sources: [R('3.6.3', 32)],
        },
        {
            id: 'amr-maps',
            title: 'Maps, zones and missions',
            body: 'A map is recorded by driving the robot or imported from a floor plan, then cleaned. Markers, positions, forbidden zones and hazard zones are added, and missions are built on top of the map.',
            evidence: 'Verified',
            sources: [R('3.6.3', 33)],
        },
        {
            id: 'amr-sensing',
            title: 'What the robot monitors',
            body: 'Safety scanners, 3D cameras, proximity sensors and the battery. The E-stop cuts drive and top-module power; after release the operator presses Resume.',
            evidence: 'Verified',
            sources: [R('3.6.3', 33)],
        },
        {
            id: 'amr-lights',
            title: 'Status lights',
            body: 'In the research example: blue for manual or off, yellow while starting, red when stopped, flashing yellow when personnel detection is muted and flashing red for a critically low battery. Colours are model-specific.',
            evidence: 'Verified',
            sources: [R('3.6.3', 33)],
        },
        {
            id: 'amr-failures',
            title: 'Typical problems',
            body: 'A robot that is lost is handled by Try/Catch missions that alert staff. Blocked paths and low battery are other common problems. Maintenance intervals were not read in the research. Public information insufficient to verify this detail.',
            evidence: 'Inferred',
            sources: [R('3.6.3', 33)],
        },
    ],
    'product-safety-scanner': [
        {
            id: 'scanner-fields',
            title: 'Protective and warning fields',
            body: 'The protective field triggers a safe stop (up to 3.0 m in the research example). The warning field is not a safety function (up to 10 m). A reference contour and contour detection can also be monitored.',
            evidence: 'Verified',
            sources: [R('3.6.5', 35)],
        },
        {
            id: 'scanner-switching',
            title: 'Field switching',
            body: 'Field sets are assigned to monitoring cases and switched by control inputs. The switching time must be planned so the new field is active before the hazard arrives.',
            evidence: 'Verified',
            sources: [R('3.6.5', 35)],
        },
        {
            id: 'scanner-applications',
            title: 'Applications',
            body: 'Stationary hazardous-area protection (horizontal, 50 to 70 mm resolution), hazardous-point protection (vertical, 20 to 40 mm), access protection, and mobile use on AGVs with a scan plane about 150 mm above the floor.',
            evidence: 'Verified',
            sources: [R('3.6.5', 35)],
        },
        {
            id: 'scanner-checks',
            title: 'Commissioning and periodic checks',
            body: 'At commissioning a test object is moved to every field edge and the check is documented on a checklist; it is repeated after any change. A thorough check is made at least yearly, with daily visual and function checks in many applications. On an error or a failed check the machine is shut down and qualified safety staff inspect it.',
            evidence: 'Verified',
            sources: [R('3.6.5', 35)],
        },
    ],
    'product-plc-cell': [
        {
            id: 'plc-leds',
            title: 'Reading the controller status',
            body: 'On the research example the CPU shows green RUN, yellow STOP, and yellow MAINT when forcing is active. HMI alarm screens are project-specific and need expert review.',
            evidence: 'Verified',
            sources: [R('3.6.4', 34)],
        },
        {
            id: 'plc-diagnostics',
            title: 'Engineering diagnostics',
            body: 'The engineering tool has an online diagnostics view (diagnostic buffer, cycle time, memory, network status), watch tables, force tables and an online/offline block comparison.',
            evidence: 'Verified',
            sources: [R('3.6.4', 34)],
        },
        {
            id: 'plc-troubleshooting',
            title: 'Troubleshooting order',
            body: 'If the CPU is in STOP, read the diagnostic buffer and hardware diagnostics. If it is in RUN but the cell misbehaves, check module LEDs and I/O, go online, compare blocks and test with a watch table. Force only with care, then remove the forces. Leaving outputs forced is a known operator error.',
            evidence: 'Verified',
            sources: [R('3.6.4', 34)],
        },
        {
            id: 'plc-packml',
            title: 'Machine states (PackML)',
            body: 'Many packaging lines use the PackML state model: Idle, Starting, Execute, Holding and Held, Suspending and Suspended, Stopping and Stopped, Aborting and Aborted, Clearing and Resetting, with Production, Maintenance and Manual modes.',
            evidence: 'Verified',
            sources: [R('3.6.4', 34)],
        },
    ],
};

/** Notices shown above the workspace. Safety notices are worded so the view is never mistaken for validation. */
export const PRODUCT_NOTICES: Record<string, Notice[]> = {
    'product-robot-arm': [
        {
            tone: 'info',
            text: 'The hierarchy is grouped by subsystem. Individual links and joints are not separate records in the Parts Explorer data, so they are not drawn as parts; the reducers, motors and encoders that drive the joints are.',
        },
    ],
    'product-cobot': [
        {
            tone: 'warn',
            text: 'This teardown explains how a cobot is built. It does not show that any robot or application is collaborative, certified or safe to work beside. That needs a risk assessment of the application and the manufacturer documentation.',
        },
    ],
    'product-safety-scanner': [
        {
            tone: 'warn',
            text: 'Educational view only. It is not a safety validation tool and it does not size, configure or verify protective fields. Field sizes, response times and wiring come from the manufacturer documentation and the risk assessment, and are checked by qualified safety staff.',
        },
        {
            tone: 'info',
            text: 'The Parts Explorer data holds no internal parts for the scanner, so the hierarchy stops at the scanner and the safety devices that act on its outputs. The concepts below are taken from the research instead.',
        },
    ],
    'product-plc-cell': [
        {
            tone: 'info',
            text: 'A PLC cell is a system of separate equipment, not one product. Its parts are shown as a system-level assembly; no internal construction is invented.',
        },
    ],
};
