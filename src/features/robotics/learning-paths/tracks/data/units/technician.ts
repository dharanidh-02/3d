/**
 * Technician track. Research §5.1 gives six steps for the Technician branch. They are kept in
 * the research order. Four further units (marked by empty `steps`) are PROPOSED by this
 * curriculum to cover the Timeline topics the research sequence does not name; they are
 * labelled as proposed everywhere they are shown.
 */

import { research } from '../../../../industry-map/data/explorerSources';
import { SRC_LEVELS, explore, lab, q, t, type UnitDef } from '../builder';

const SRC_SAFETY_LEVEL = research('§5.1', 50, 'finding', 'Safety at Foundation level: hazard awareness, E-stops, LOTO concept');
const SRC_RCA = research('§5.2', 52, 'finding', 'Root-cause analysis: technician and field service task');

export const TECHNICIAN_UNITS: UnitDef[] = [
    {
        title: 'Workshop safety',
        steps: ['Workshop safety'],
        level: 'L0',
        minutes: 90,
        description: 'The hazards of robots and automated machines, and the rules that keep a technician safe.',
        objectives: ['Recognise the hazards of a robot cell', 'Explain emergency stop, guarding and lockout'],
        topics: [
            t('Hazards around robots and machines', 'A robot can move suddenly, fast and with high force anywhere in its reach, and stored energy remains after power is off.', ['List the main hazards inside a robot cell'], { content: 'topic-robotics-safety-fundamentals' }),
            t('Emergency stop, guarding and lockout', 'Guards and interlocks keep people out during automatic operation, the emergency stop removes the hazard, and lockout keeps energy isolated during work.', ['Explain what lockout protects against'], { components: ['emergency-stop', 'perimeter-guarding', 'safety-interlock', 'main-disconnect'], experiments: ['exp-safety-estop-interlock-validation'], sources: [SRC_SAFETY_LEVEL] }),
        ],
        activities: [
            explore('safety-exercise', 'parts-explorer', 'Identify the safety devices of a robot cell', ['Open Parts Explorer and filter by the family "Safety".', 'Open the emergency stop, the safety interlock and the perimeter guarding.', 'Read what each one does and how it fails.'], 'You can name the safety devices of a cell and the job of each.'),
            lab('exp-fund-servo-disassembly-sequence', 'safety-exercise'),
        ],
        questions: [
            q('What is the purpose of lockout and tagout?', ['To speed up maintenance', 'To keep energy isolated so that the machine cannot start while someone is working on it', 'To label spare parts', 'To record cycle time'], 1, 'Lockout prevents unexpected start-up and release of energy.'),
            q('What should happen when the interlocked door of a robot cell is opened in automatic mode?', ['The robot continues at full speed', 'Hazardous motion stops', 'The alarm history is deleted', 'The program restarts'], 1, 'The interlock removes the hazard when the guard is opened.'),
            q('After an emergency stop is released, the machine should:', ['Restart immediately by itself', 'Stay stopped until it is deliberately reset and restarted', 'Run at half speed', 'Switch to manual mode automatically'], 1, 'Releasing the button must not restart the machine.'),
        ],
        competencies: ['safety-awareness'],
        modules: ['parts-explorer', 'safety-procedures-lab'],
        sourceModules: ['mod-fund-sensors-safety'],
        practicalAssessments: ['assess-fund-safety'],
    },
    {
        title: 'Electrical and mechanical basics',
        steps: ['electrical and mechanical basics'],
        level: 'L0',
        minutes: 120,
        description: 'The electrical and mechanical fundamentals a technician uses every day.',
        objectives: ['Apply basic circuit rules', 'Identify common mechanical transmission elements', 'Describe basic electrical measurements'],
        topics: [
            t('Electrical fundamentals', 'Voltage, current and resistance, and how they behave in series and parallel circuits.', ['State how current behaves in a series circuit'], { sources: [SRC_LEVELS] }),
            t('Mechanical fundamentals', 'Bearings support rotating shafts, and belts, couplings and gears pass motion from one shaft to another.', ['Name the job of a bearing, a belt, a coupling and a gearbox'], { components: ['rolling-bearing', 'timing-belt-drive', 'mechanical-couplings', 'gearbox'], sources: [SRC_LEVELS] }),
            t('Basic electrical measurement (overview)', 'A multimeter measures voltage, current, resistance and continuity.', ['Explain what a continuity test shows'], { optional: true }),
        ],
        activities: [
            explore('component-identification', 'parts-explorer', 'Identify mechanical transmission elements', ['Open Parts Explorer and search for "bearing", then "belt", then "coupling".', 'Open each record.', 'Read what it does and how it fails.'], 'You can recognise the common transmission elements and a typical failure of each.'),
        ],
        questions: [
            q('In a series circuit, the current is:', ['Different in every component', 'The same through every component', 'Always zero', 'Highest in the last component'], 1, 'There is only one path, so the same current flows through each component.'),
            q('What is a bearing for?', ['Supporting a rotating shaft with low friction', 'Measuring shaft angle', 'Supplying current to a motor', 'Sealing compressed air'], 0, 'A bearing carries the load of a rotating shaft with low friction.'),
            q('What does a continuity test with a multimeter show?', ['Motor speed', 'Whether there is a complete electrical path between two points', 'Air pressure', 'Network address'], 1, 'Continuity confirms an unbroken conductor.'),
        ],
        competencies: ['robotics-fundamentals', 'component-identification'],
        modules: ['parts-explorer'],
    },
    {
        title: 'Drawings and wiring',
        steps: ['drawings'],
        level: 'L1',
        minutes: 90,
        description: 'Reading the electrical and mechanical drawings that describe a machine, and following its wiring.',
        objectives: ['Read a wiring diagram', 'Follow a connection from device to device', 'Check units on a drawing'],
        topics: [
            t('Electrical drawings and wiring diagrams', 'A wiring diagram shows which terminal of each device is connected to which.', ['Find a device and its terminals on a diagram'], { refs: ['tool-eplan-electrical'], sources: [SRC_LEVELS] }),
            t('Wiring and connections', 'Cables and connectors are labelled so that every wire on the machine can be matched to the drawing.', ['Explain why wires and terminals are labelled'], { components: ['dress-pack', 'digital-io-module'] }),
            t('Mechanical drawings and units', 'A mechanical drawing gives dimensions, tolerances and the units they are stated in.', ['Check the unit of a dimension before using it'], { refs: ['tool-solidworks-cad'], sources: [SRC_LEVELS] }),
        ],
        activities: [
            explore('knowledge-exploration', 'parts-explorer', 'Trace a connection path', ['Open Parts Explorer and open the digital I/O module.', 'In the connection explorer, trace a chain to a sensor and to the PLC.', 'Note the type of each connection.'], 'You can follow a signal path device by device, as you would on a wiring diagram.'),
        ],
        questions: [
            q('What does a wiring diagram show?', ['The colour of the machine', 'How the terminals of the devices are connected to each other', 'The price of each part', 'The robot program'], 1, 'It shows the connections between device terminals.'),
            q('Why are wires and terminals labelled?', ['For decoration', 'So that each wire on the machine can be matched to the drawing', 'To increase current capacity', 'To reduce cable length'], 1, 'Labels make fault finding and replacement reliable.'),
            q('Before using a dimension from a drawing you should check:', ['The unit it is stated in', 'The paper size', 'The name of the printer', 'The room temperature'], 0, 'A value is meaningless without its unit.'),
        ],
        competencies: ['component-identification', 'troubleshooting'],
        modules: ['parts-explorer', 'reference-library'],
    },
    {
        title: 'Machine and component identification',
        steps: [],
        level: 'L1',
        minutes: 90,
        description: 'Recognising the machines of a plant and the main components of each.',
        objectives: ['Identify the common machines of a robotics plant', 'Identify the main components of an industrial robot system'],
        topics: [
            t('Machine identification', 'The common machines are the industrial robot, the collaborative robot, the mobile robot and the PLC-controlled cell.', ['Recognise each machine and state what it is used for'], { machines: ['M1', 'M2', 'M4', 'M6'], experiments: ['exp-fund-robot-system-identification'] }),
            t('Component identification', 'Every machine is built from recognisable components such as motors, controllers, pendants and sensors.', ['Identify the main components of an industrial robot system'], { content: 'topic-robot-anatomy-classification', components: ['servo-motor', 'robot-controller', 'teach-pendant', 'plc'] }),
        ],
        activities: [
            explore('product-teardown-exploration', 'product-teardowns', 'Explore the industrial robot arm', ['Open Product Teardowns and open the 6-axis articulated arm.', 'Step through its assemblies.', 'Name each main assembly and what it does.'], 'You can name the main assemblies of an industrial robot.'),
            lab('exp-fund-robot-system-identification', 'component-identification'),
        ],
        questions: [
            q('Which three parts make up an industrial articulated robot system?', ['Arm, controller and teach pendant', 'Conveyor, camera and printer', 'Battery, wheels and charger', 'Valve, cylinder and filter'], 0, 'The catalogue describes the system as arm, controller and teach pendant.', research('§3.5', undefined, 'finding', 'Machine catalogue M1')),
            q('How does an autonomous mobile robot (AMR) differ from an automated guided vehicle (AGV)?', ['An AMR navigates without a fixed guide path', 'An AMR has no battery', 'An AGV has no wheels', 'An AGV cannot carry loads'], 0, 'An AGV follows fixed guidance; an AMR plans its own route.'),
            q('What is the role of the PLC in an automated cell?', ['It lights the cell', 'It runs the control program that sequences the machine', 'It lifts the parts', 'It stores compressed air'], 1, 'The PLC executes the control logic of the cell.'),
        ],
        competencies: ['component-identification', 'robot-classification'],
        modules: ['product-teardowns', 'industry-map', 'machine-operation-lab'],
        sourceModules: ['mod-fund-anatomy'],
        practicalAssessments: ['assess-fund-terminology'],
    },
    {
        title: 'Motors, drives and feedback devices',
        steps: [],
        level: 'L1',
        minutes: 120,
        description: 'The motion components a technician inspects, tests and replaces most often.',
        objectives: ['Explain what motors, drives and feedback devices do', 'Recognise a wiring error after a replacement'],
        topics: [
            t('Motors and drives', 'A drive powers and controls a motor: a servo drive for a servo motor and a variable frequency drive for an induction motor.', ['Match a motor type to its drive'], { content: 'topic-servo-motor-fundamentals', components: ['servo-motor', 'servo-drive-amplifier', 'variable-frequency-drive'], experiments: ['exp-servo-internal-identification'] }),
            t('Sensors and feedback devices', 'Encoders report shaft position to the drive, and sensors report the state of the machine to the controller.', ['Explain what the drive does with the encoder signal'], { content: 'topic-gearboxes-and-encoders', components: ['absolute-encoder', 'proximity-sensor', 'photoelectric-sensor'], experiments: ['exp-servo-direction-fault'] }),
        ],
        activities: [
            explore('product-teardown-exploration', 'product-teardowns', 'Take the servo motor apart', ['Open Product Teardowns and open the 6-axis articulated arm.', 'In Explore, select the J2 servo motor and explode it.', 'Find the feedback device and the brake.'], 'You can find the feedback device and the brake inside a servo motor.'),
            lab('exp-servo-internal-identification', 'component-identification'),
            lab('exp-servo-direction-fault', 'fault-diagnosis'),
        ],
        questions: [
            q('What does the encoder on a servo motor report?', ['Motor temperature', 'Shaft position', 'Supply voltage', 'Air pressure'], 1, 'The encoder is the position feedback device.'),
            q('A motor runs in the wrong direction after it has been replaced. What should be checked first?', ['The paint colour', 'The order of the motor phase connections and the feedback wiring', 'The HMI language', 'The conveyor length'], 1, 'Wrongly ordered connections reverse the direction.'),
            q('Which device sets the speed of an AC induction motor?', ['A variable frequency drive', 'A light curtain', 'A teach pendant', 'A vacuum ejector'], 0, 'A variable frequency drive controls induction-motor speed.'),
        ],
        competencies: ['component-identification', 'motion-kinematics'],
        modules: ['product-teardowns', 'parts-explorer', 'test-measurement-lab'],
        sourceModules: ['mod-fund-kinematics-actuation', 'mod-ind-joint-drivetrain'],
    },
    {
        title: 'Robot operation and jogging',
        steps: ['robot operation and jogging'],
        level: 'L2',
        minutes: 120,
        description: 'Operating a robot safely from the teach pendant.',
        objectives: ['Explain the operating modes of a robot', 'Jog a robot in joint and Cartesian frames', 'Explain the enabling switch'],
        topics: [
            t('Teach pendant and operating modes', 'In manual mode the robot moves at reduced speed and only while the enabling switch is held; in automatic mode it runs its program behind closed guards.', ['Explain the difference between manual and automatic mode'], { content: 'topic-robot-controllers-pendants', components: ['teach-pendant', 'enabling-switch', 'robot-controller'], machines: ['M1'] }),
            t('Jogging in joint and Cartesian frames', 'Joint jogging turns one axis at a time; Cartesian jogging moves the tool along the axes of a chosen frame.', ['Choose joint or Cartesian jogging for a given move'], { content: 'topic-coordinate-frames-dof', experiments: ['exp-robot-teach-points'] }),
        ],
        activities: [
            explore('knowledge-exploration', 'parts-explorer', 'Read the teach pendant and enabling switch records', ['Open Parts Explorer and open the teach pendant.', 'Open the enabling switch.', 'Read what each one does and how they are connected.'], 'You can explain why a robot only moves in manual mode while the enabling switch is held.'),
            lab('exp-robot-teach-points', 'machine-operation-exercise'),
        ],
        questions: [
            q('What does a three-position enabling switch do?', ['It permits motion only while held in its middle position', 'It selects the robot program', 'It measures payload', 'It resets the encoder'], 0, 'Releasing it or squeezing it fully stops the motion.'),
            q('What does joint jogging move?', ['The tool along a straight line', 'One robot axis at a time', 'The conveyor', 'All axes to the home position'], 1, 'Joint jog turns a single axis.'),
            q('Why is robot speed limited in manual mode?', ['To save energy', 'To reduce the risk to the person working close to the robot', 'To extend the warranty', 'To cool the pendant'], 1, 'Reduced speed gives the person time to react.'),
        ],
        competencies: ['robot-programming', 'safety-awareness'],
        modules: ['parts-explorer', 'machine-operation-lab'],
        sourceModules: ['mod-ind-controller-programming'],
    },
    {
        title: 'Preventive maintenance',
        steps: ['preventive maintenance'],
        level: 'L2',
        minutes: 120,
        description: 'Planned work that keeps a robot reliable.',
        objectives: ['Describe typical preventive maintenance tasks', 'Explain the consequence of a lost encoder backup', 'Keep a useful maintenance record'],
        topics: [
            t('Preventive maintenance tasks', 'Planned inspection, lubrication, backup battery replacement and checks of brakes, cables and reducers prevent unplanned stops.', ['List the checks made on a robot joint'], { content: 'topic-robot-maintenance-troubleshooting', components: ['harmonic-drive', 'holding-brake', 'absolute-encoder'], experiments: ['exp-robot-joint-preventive-maintenance'] }),
            t('Maintenance records', 'A record of what was checked, measured and changed lets the next person see a trend.', ['State what a maintenance record should contain']),
        ],
        activities: [
            explore('knowledge-exploration', 'industry-map', 'Find maintenance in the robot lifecycle', ['Open Industry Map and go to the robot lifecycle.', 'Find the operation and maintenance stages.', 'Read what happens in each.'], 'You can say where maintenance sits in the life of a robot.'),
            lab('exp-robot-joint-preventive-maintenance', 'machine-operation-exercise'),
        ],
        questions: [
            q('What is the purpose of preventive maintenance?', ['To repair the machine after it fails', 'To prevent failures by planned inspection and service', 'To increase the payload rating', 'To change the robot program'], 1, 'Planned work prevents unplanned stops.'),
            q('What happens if the backup supply of an absolute encoder is lost?', ['Nothing changes', 'The robot can lose its position reference and need remastering', 'The robot becomes faster', 'The gripper opens'], 1, 'The stored position reference is lost and the axis must be mastered again.'),
            q('What must be done before maintenance inside a robot cell?', ['Increase the robot speed', 'Isolate and lock out the energy sources', 'Disable the alarms', 'Remove the guarding permanently'], 1, 'Lockout comes first.'),
        ],
        competencies: ['troubleshooting', 'safety-awareness'],
        modules: ['industry-map', 'build-repair-bench', 'machine-operation-lab'],
        sourceModules: ['mod-ind-tuning-maintenance'],
    },
    {
        title: 'Calibration, testing and measurement',
        steps: [],
        level: 'L2',
        minutes: 120,
        description: 'Making a robot accurate again and proving it with measurements.',
        objectives: ['Explain mastering, tool and frame calibration', 'Record a measurement with its unit and limit'],
        topics: [
            t('Calibration: mastering, tool and frames', 'Mastering sets the axis zero positions, tool calibration sets the tool centre point and frame calibration sets the workpiece frame.', ['Say which calibration is needed after a gripper change'], { content: 'topic-robot-programming-calibration', experiments: ['exp-robot-tcp-frame-calibration'] }),
            t('Testing and measurement', 'A test result is a measured value with its unit, compared with an acceptance limit.', ['Record a measurement so that another person can check it'], { components: ['motor-current-sensor', 'load-cell', 'linear-encoder'] }),
        ],
        activities: [
            explore('knowledge-exploration', 'parts-explorer', 'Read a specification table with units', ['Open Parts Explorer and open a component with a specifications section.', 'Read each row with its unit.', 'Note which details are stated as not verifiable.'], 'You can read a specification row correctly, including its unit and its evidence label.'),
            lab('exp-robot-tcp-frame-calibration', 'machine-operation-exercise'),
        ],
        questions: [
            q('What is the tool centre point (TCP)?', ['The centre of the robot base', 'The reference point of the tool that the robot positions', 'The middle of the conveyor', 'The centre of the control cabinet'], 1, 'The robot positions and orients the TCP.'),
            q('Why is the tool recalibrated after a gripper is changed?', ['The new tool has a different reference point, so taught positions would be reached wrongly', 'The motor needs more current', 'The network address changes', 'The safety relay resets'], 0, 'A different tool geometry moves the TCP.'),
            q('A complete measurement record contains the value and:', ['Only the date', 'Its unit and the acceptance limit it is compared with', 'The colour of the instrument', 'The name of the supplier only'], 1, 'Value, unit and limit make a result checkable.'),
        ],
        competencies: ['commissioning', 'troubleshooting'],
        modules: ['parts-explorer', 'test-measurement-lab'],
        sourceModules: ['mod-ind-controller-programming'],
    },
    {
        title: 'Fault finding',
        steps: ['fault finding'],
        level: 'L3',
        minutes: 150,
        description: 'A systematic way to get from an alarm to a root cause.',
        objectives: ['Apply a systematic fault-finding method', 'Separate a symptom from a root cause', 'Diagnose an intermittent fault'],
        topics: [
            t('A systematic fault-finding method', 'Make the machine safe, collect the symptoms and alarm history, form a hypothesis, test it by measurement and confirm the fix.', ['Order the steps of a fault-finding method'], { content: 'topic-robot-maintenance-troubleshooting', sources: [SRC_RCA] }),
            t('Common faults', 'Overheating, vibration and encoder alarms each have several possible causes that are separated by measurement.', ['Name two possible causes of a servo motor overheating'], { components: ['servo-motor', 'absolute-encoder'], experiments: ['exp-servo-overheating-diagnosis', 'exp-servo-encoder-intermittent-alarm'] }),
        ],
        activities: [
            explore('fault-diagnosis', 'parts-explorer', 'Read the failure and troubleshooting section of the servo motor', ['Open Parts Explorer and open the servo motor.', 'Open its failures and troubleshooting section.', 'For one failure, read the symptoms, the causes and the checks.'], 'You can describe one servo motor failure from symptom to check.'),
            lab('exp-servo-overheating-diagnosis', 'fault-diagnosis'),
            lab('exp-servo-encoder-intermittent-alarm', 'fault-diagnosis'),
        ],
        questions: [
            q('What is the first step when a machine has stopped with a fault?', ['Replace the most expensive part', 'Make the machine safe and collect the symptoms and alarm history', 'Restart it repeatedly', 'Delete the alarm log'], 1, 'Safety and evidence come before any change.'),
            q('What is a root cause?', ['The first alarm on the screen', 'The underlying reason that, once corrected, stops the fault from returning', 'The part that is easiest to replace', 'The last thing the operator did'], 1, 'Fixing a symptom lets the fault return.'),
            q('How is an intermittent fault best approached?', ['By waiting for it to disappear', 'By using logs and measurements over time to find the conditions under which it occurs', 'By replacing every part', 'By disabling the alarm'], 1, 'The research task: solve an intermittent encoder alarm from logs and measurements.', SRC_RCA),
        ],
        competencies: ['troubleshooting'],
        modules: ['parts-explorer', 'test-measurement-lab', 'industry-scenarios'],
        sourceModules: ['mod-ind-tuning-maintenance'],
        practicalAssessments: ['assess-ind-fault'],
    },
    {
        title: 'Component replacement',
        steps: [],
        level: 'L3',
        minutes: 120,
        description: 'Replacing a component safely and proving the machine afterwards.',
        objectives: ['Follow a safe replacement sequence', 'Carry out the checks needed after a replacement'],
        topics: [
            t('Safe replacement procedure', 'The energy is locked out and the axis is supported before a motor or brake is removed, and parts come off in a defined order.', ['Explain why an axis is supported before its motor is removed'], { components: ['servo-motor', 'holding-brake'], experiments: ['exp-fund-servo-disassembly-sequence'] }),
            t('Checks after replacement', 'After a replacement the direction, the calibration and the function are checked at low speed before production restarts.', ['List the checks made before a replaced axis returns to production'], { experiments: ['exp-servo-direction-fault', 'exp-robot-tcp-frame-calibration'] }),
        ],
        activities: [
            explore('product-teardown-exploration', 'product-teardowns', 'Follow the servo motor removal order', ['Open Product Teardowns, open the 6-axis articulated arm and switch to Repair.', 'Choose the J2 motor fault and remove the parts in a workable order.', 'Note which parts must come off before the motor can be reached.'], 'You can explain why parts are removed in a set order before a servo motor can be replaced.'),
            lab('exp-fund-servo-disassembly-sequence', 'component-identification'),
            lab('exp-servo-direction-fault', 'fault-diagnosis'),
        ],
        questions: [
            q('Why must a robot axis be supported before its motor or brake is removed?', ['To keep it clean', 'Because the axis can fall under gravity once the brake no longer holds it', 'To reduce noise', 'To protect the paint'], 1, 'The brake holds the axis; without it the arm can drop.'),
            q('After replacing a motor, the first test run should be:', ['At full production speed', 'At low speed, checking direction and position', 'Without any guards', 'With the alarms disabled'], 1, 'Errors show safely at low speed.'),
            q('Why is a replacement recorded?', ['So that the history of the machine shows what was changed and when', 'To increase motor torque', 'To change the network address', 'It is not necessary'], 0, 'The record supports later fault finding.'),
        ],
        competencies: ['troubleshooting', 'safety-awareness', 'component-identification'],
        modules: ['product-teardowns', 'build-repair-bench'],
        sourceModules: ['mod-ind-tuning-maintenance'],
    },
];
