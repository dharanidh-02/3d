/**
 * Task 3 Product Teardowns: catalogue cards and Program-mode practice programmes, by product id.
 *
 * Programmes name only controls the product's simulation has; the tests run each one from the
 * simulation's initial state. Speeds and set points in them are Practice simulation values.
 */

import type { ProductCard } from '../module/types';
import type { Programme } from '../module/programme';

const IMAGE_NOTE = 'Illustration of a generic product of this kind. It is not a specific manufacturer’s product, and the picture’s source is not recorded in the project.';

export const PRODUCT_CARDS: Record<string, ProductCard> = {
    'product-servo-motor': {
        title: 'Industrial Servo Motor',
        summary: 'Three-phase permanent-magnet servo motor with stator, rotor, holding brake and encoder.',
        image: '/images/products/industrial-servo-motor.jpg',
        imageNote: IMAGE_NOTE,
    },
    'product-robot-arm': {
        title: 'Six-Axis Industrial Robot',
        summary: 'Articulated six-axis arm with joint reducers, controller cabinet and teach pendant.',
        image: '/images/products/six-axis-robot.jpg',
        imageNote: IMAGE_NOTE,
    },
    'product-cobot': {
        title: 'Collaborative Robot',
        summary: 'Power and force limiting robot with joint modules, force-torque sensor and gripper.',
        image: '/images/products/collaborative-robot.jpg',
        imageNote: IMAGE_NOTE,
    },
    'product-amr': {
        title: 'Autonomous Mobile Robot (AMR)',
        summary: 'Differential-drive platform with navigation lidar, safety scanners, battery and dock.',
        image: '/images/products/amr.jpg',
        imageNote: IMAGE_NOTE,
    },
    'product-safety-scanner': {
        title: 'Safety Laser Scanner',
        summary: 'Time-of-flight scanner with rotating mirror, two evaluation channels and OSSD outputs.',
        image: '/images/products/safety-laser-scanner.jpg',
        imageNote: IMAGE_NOTE,
    },
    'product-plc-cell': {
        title: 'PLC Automation Cell',
        summary: 'PLC and safety PLC cabinet with remote I/O, Ethernet switch, HMI panel and conveyor.',
        image: '/images/products/plc-automation-cell.jpg',
        imageNote: IMAGE_NOTE,
    },
};

export const PRODUCT_PROGRAMMES: Record<string, Programme> = {
    'product-servo-motor': {
        title: 'Start-up and speed command',
        style: 'Drive start-up sequence, run through the drive controls',
        steps: [
            { id: 's1', label: '1. Switch on the supply', detail: 'Power the drive and the 24 V control supply.', actions: [['power', true]] },
            { id: 's2', label: '2. Release the holding brake', detail: 'Energise the brake coil so the spring-applied brake lets the shaft turn.', actions: [['brake', true]] },
            { id: 's3', label: '3. Enable the drive', detail: 'Close the current and speed loops; the stator is energised and holds the shaft.', actions: [['enable', true]] },
            { id: 's4', label: '4. Set the speed command', detail: 'Command 600 rpm (Practice simulation value).', actions: [['speed', 600]] },
            { id: 's5', label: '5. Start the motion', detail: 'The shaft ramps to the commanded speed while the encoder reports its position.', actions: [['start']] },
        ],
    },
    'product-robot-arm': {
        title: 'Automatic pick-and-place cycle',
        style: 'Controller start-up and cycle start, run through the controller and pendant controls',
        steps: [
            { id: 'r1', label: '1. Switch on the controller', detail: 'Power the controller cabinet.', actions: [['power', true]] },
            { id: 'r2', label: '2. Select automatic mode', detail: 'Turn the mode selector to Automatic. The guard gate must stay closed.', actions: [['mode', 'auto']] },
            { id: 'r3', label: '3. Motors on', detail: 'The drives energise the joint motors and release their holding brakes.', actions: [['motors', true]] },
            { id: 'r4', label: '4. Cycle start', detail: 'Run the stored pick-and-place path.', actions: [['cycle-start']] },
        ],
    },
    'product-cobot': {
        title: 'Demonstration task',
        style: 'Start-up and program play, run through the control box and pendant controls',
        steps: [
            { id: 'c1', label: '1. Switch on', detail: 'Boot the control box and its safety system.', actions: [['power', true]] },
            { id: 'c2', label: '2. Release the brakes', detail: 'Arm on: each joint module releases its brake.', actions: [['motors', true]] },
            { id: 'c3', label: '3. Play the program', detail: 'Run the demonstration waypoints under the collaborative safety limits.', actions: [['run']] },
        ],
    },
    'product-amr': {
        title: 'Transport mission',
        style: 'Start-up and mission dispatch, run through the robot and fleet controls',
        steps: [
            { id: 'a1', label: '1. Switch on', detail: 'Boot the controller, navigation lidar and safety scanners.', actions: [['power', true]] },
            { id: 'a2', label: '2. Select autonomous mode', detail: 'Turn the mode key to Autonomous.', actions: [['mode', 'autonomous']] },
            { id: 'a3', label: '3. Resume from the start-up stop', detail: 'After start-up the robot waits in a protective stop until the operator confirms the area is clear.', actions: [['resume']] },
            { id: 'a4', label: '4. Start the mission', detail: 'The fleet manager sends the robot along its route.', actions: [['mission', true]] },
        ],
    },
    'product-safety-scanner': {
        title: 'Guarded machine start',
        style: 'Scanner start-up and machine release, run through the scanner and machine controls',
        steps: [
            { id: 'sc1', label: '1. Switch on the scanner', detail: 'Start the mirror motor, laser and both evaluation channels.', actions: [['power', true]] },
            { id: 'sc2', label: '2. Reset the restart interlock', detail: 'After power-up the outputs stay off until a deliberate reset with the field clear.', actions: [['reset']] },
            { id: 'sc3', label: '3. Run the machine', detail: 'With the protective field clear and the OSSDs on, the machine may run.', actions: [['machine-run', true]] },
        ],
    },
    'product-plc-cell': {
        title: 'Conveyor start',
        style: 'Cabinet start-up and HMI start, run through the cabinet and HMI controls',
        steps: [
            { id: 'p1', label: '1. Switch on the cabinet', detail: 'Power the 24 V supply, PLC and safety PLC.', actions: [['power', true]] },
            { id: 'p2', label: '2. Put the CPU in RUN', detail: 'The CPU starts its scan: read inputs, run the program, write outputs.', actions: [['cpu-mode', 'run']] },
            { id: 'p3', label: '3. Press Start on the HMI', detail: 'The program latches the conveyor output while the guard is closed and the safety circuit is OK.', actions: [['start']] },
        ],
    },
};
