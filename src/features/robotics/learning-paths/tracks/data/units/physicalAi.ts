/**
 * Physical AI track. Research §5.1 gives seven steps for the Physical AI Engineer branch;
 * each step is one unit, in the research order.
 */

import { SRC_LEVELS, explore, lab, q, t, type UnitDef } from '../builder';

export const PHYSICAL_AI_UNITS: UnitDef[] = [
    {
        title: 'Python, PyTorch and Physical AI fundamentals',
        steps: ['Python + PyTorch'],
        level: 'L1',
        minutes: 120,
        description: 'What Physical AI is, how an intelligent robot is structured and the tools used to build learned behaviour.',
        objectives: ['Explain what makes AI "physical"', 'Describe the perceive, plan and act structure of a robot', 'Describe a training loop'],
        topics: [
            t('Physical AI fundamentals', 'Physical AI is AI whose outputs move a machine in the real world, so its errors have physical consequences.', ['Explain how Physical AI differs from software-only AI']),
            t('Intelligent robotic systems', 'An intelligent robot perceives its surroundings, decides or plans and then acts through its actuators.', ['Name the stages between sensing and acting'], { content: 'topic-physical-ai-perception-vision' }),
            t('Python and PyTorch', 'PyTorch is a Python library for building and training neural networks on tensors.', ['Describe the steps of one training iteration'], { refs: ['oss-pytorch'], sources: [SRC_LEVELS] }),
            t('Localisation, SLAM and autonomous navigation (overview)', 'A mobile robot builds a map and estimates its own position on it before planning a route. The research places this skill with the navigation engineer, so it is an optional overview here.', ['Explain what SLAM produces'], { optional: true, content: 'topic-slam-navigation-fleet', machines: ['M4'], refs: ['oss-nav2'], experiments: ['exp-nav-localisation-recovery'] }),
        ],
        activities: [
            explore('knowledge-exploration', 'reference-library', 'Read the PyTorch and ROS 2 entries', ['Open the Reference Library and go to open-source software.', 'Open PyTorch, then ROS 2.', 'Note what each is used for in a learning robot.'], 'You can say which tool trains a model and which one connects it to the robot.'),
        ],
        questions: [
            q('What distinguishes Physical AI from software-only AI?', ['It runs only on large servers', 'Its outputs move a machine in the real world, so errors have physical consequences', 'It never uses sensors', 'It needs no training data'], 1, 'Physical AI acts on the world through a machine.'),
            q('What is a tensor in PyTorch?', ['A multi-dimensional array of numbers', 'A type of robot joint', 'A safety standard', 'A network cable'], 0, 'Tensors hold the data and parameters of a model.'),
            q('Which order describes one training iteration?', ['Update weights, compute loss, forward pass', 'Forward pass, compute loss, update weights', 'Compute loss, forward pass, update weights', 'Update weights, forward pass, compute loss'], 1, 'The model predicts, the loss is computed and the weights are updated.'),
        ],
        competencies: ['robot-learning', 'robotics-fundamentals'],
        modules: ['reference-library'],
        sourceModules: ['mod-pai-perception-fusion'],
    },
    {
        title: 'Reinforcement learning foundations',
        steps: ['RL foundations'],
        level: 'L2',
        minutes: 120,
        description: 'How a robot can learn a behaviour from reward.',
        objectives: ['Define policy, reward and episode', 'Explain exploration and exploitation'],
        topics: [
            t('Reinforcement learning', 'An agent acts, receives a reward and adjusts its behaviour to earn more reward over time.', ['Define reward and episode'], { content: 'topic-rl-vla-sim2real' }),
            t('Robot decision-making: policies and rewards', 'A policy maps what the robot observes to the action it takes, and the reward defines what counts as success.', ['Explain how a badly designed reward leads to unwanted behaviour']),
        ],
        activities: [
            explore('knowledge-exploration', 'industry-map', 'Find Physical AI in the industry domains', ['Open Industry Map and go to the industry overview.', 'Find the domain that covers Physical AI and autonomous robotics.', 'Read what it includes.'], 'You can say where Physical AI sits among the robotics domains.'),
        ],
        questions: [
            q('In reinforcement learning, what is a policy?', ['A safety rule for the cell', 'A mapping from observations to actions', 'A list of spare parts', 'A network protocol'], 1, 'The policy decides the action for each observation.'),
            q('What does the reward signal tell the agent?', ['How good the outcome of its action was', 'The exact action to take next', 'The motor temperature', 'The camera calibration'], 0, 'Reward scores outcomes; it does not give the answer.'),
            q('What is the exploration and exploitation trade-off?', ['Choosing between two cameras', 'Balancing trying new actions against using actions already known to work', 'Choosing between ladder and Structured Text', 'Balancing payload against reach'], 1, 'An agent must try new actions to improve but use known good ones to succeed.'),
        ],
        competencies: ['robot-learning'],
        modules: ['industry-map'],
        sourceModules: ['mod-pai-rl-sim2real'],
    },
    {
        title: 'Simulation and randomisation',
        steps: ['simulation and randomisation'],
        level: 'L3',
        minutes: 120,
        description: 'Why robot learning happens in simulation and how randomisation prepares a policy for reality.',
        objectives: ['Explain why policies are trained in simulation', 'Explain domain randomisation'],
        topics: [
            t('Simulation for robot learning', 'Simulation lets a policy collect experience quickly and safely, in many copies of the scene at once.', ['Give two reasons to train in simulation'], { refs: ['oss-mujoco', 'oss-gazebo', 'oss-drake'], sources: [SRC_LEVELS] }),
            t('Domain randomisation', 'Varying the simulated physics, lighting and appearance makes a policy tolerate the differences it will meet in reality.', ['Name three properties that can be randomised'], { sources: [SRC_LEVELS] }),
            t('Environment perception and sensor simulation', 'Simulated cameras and range sensors give the policy the same kind of input it will have on the real robot.', ['Explain why sensor noise is simulated'], { components: ['3d-camera', 'lidar'], sources: [SRC_LEVELS] }),
        ],
        activities: [
            explore('knowledge-exploration', 'reference-library', 'Compare the simulator entries', ['Open the Reference Library and go to open-source software.', 'Open MuJoCo, Gazebo and Drake.', 'Note what each is suited to.'], 'You can name three simulators and one use of each.'),
        ],
        questions: [
            q('What is domain randomisation?', ['Choosing a random robot brand', 'Varying simulation properties during training so the policy tolerates real-world differences', 'Shuffling the PLC program', 'Random selection of spare parts'], 1, 'Randomisation widens what the policy has seen.'),
            q('Why are robot policies usually trained in simulation first?', ['Experience can be collected quickly and without risk to equipment', 'Simulators need no computer', 'Real robots cannot move', 'It removes the need for testing'], 0, 'Simulation is fast, parallel and safe.'),
            q('What is the "reality gap"?', ['The distance between robot and fence', 'The difference between simulation and the real world that can make a policy fail on hardware', 'A missing spare part', 'A gap in the network'], 1, 'A policy that works in simulation may fail where reality differs.'),
        ],
        competencies: ['robot-learning', 'robot-perception'],
        modules: ['reference-library', 'system-simulation-lab', 'digital-twin'],
        sourceModules: ['mod-pai-rl-sim2real'],
    },
    {
        title: 'Imitation learning',
        steps: ['imitation learning'],
        level: 'L3',
        minutes: 120,
        description: 'Learning from human demonstrations, and how people and robots share a task.',
        objectives: ['Explain imitation learning and its main weakness', 'Describe how a collaborative robot limits contact risk'],
        topics: [
            t('Learning from demonstration', 'A policy is trained to reproduce actions recorded from human demonstrations.', ['Explain why demonstrations must cover the situations the robot will meet'], { content: 'topic-rl-vla-sim2real' }),
            t('Human and robot interaction', 'People demonstrate by guiding or teleoperating the robot, and a collaborative robot limits force and speed when it shares space with them.', ['Name one device that lets a person enable robot motion deliberately'], { components: ['force-torque-sensor', 'enabling-switch'], machines: ['M2'], refs: ['std-iso-10218-1'] }),
        ],
        activities: [
            explore('product-teardown-exploration', 'product-teardowns', 'Explore the collaborative robot', ['Open Product Teardowns, choose Collaborative Robots (Cobots) and open the cobot.', 'Step through its parts.', 'Find the parts that sense contact or torque.'], 'You can point to the parts that let a cobot detect contact.'),
        ],
        questions: [
            q('How does imitation learning train a policy?', ['From recorded demonstrations of the task', 'From the wiring diagram', 'From the motor nameplate', 'From random numbers only'], 0, 'The policy learns to reproduce demonstrated actions.'),
            q('What is a main weakness of imitation learning?', ['It cannot use cameras', 'The policy can fail in situations the demonstrations did not cover', 'It needs no data', 'It only works on conveyors'], 1, 'Outside the demonstrated situations the policy has nothing to copy.'),
            q('How does a collaborative robot reduce the risk of contact with a person?', ['By running faster', 'By limiting force and speed and detecting contact', 'By removing all sensors', 'By disabling the emergency stop'], 1, 'Power and force limiting keeps contact within limits.'),
        ],
        competencies: ['robot-learning', 'safety-awareness'],
        modules: ['product-teardowns'],
        sourceModules: ['mod-pai-rl-sim2real'],
    },
    {
        title: 'Sim-to-real transfer',
        steps: ['sim-to-real'],
        level: 'L4',
        minutes: 150,
        description: 'Moving a policy from simulation to hardware and judging whether it is good enough.',
        objectives: ['Explain sim-to-real transfer', 'Explain sensor fusion', 'Describe how a policy is evaluated'],
        topics: [
            t('Sim-to-real transfer', 'A policy trained in simulation is deployed on the real robot and adjusted where reality differs.', ['Name two causes of sim-to-real failure'], { content: 'topic-rl-vla-sim2real' }),
            t('Sensor fusion', 'Combining several sensors gives a more reliable estimate than any one of them alone.', ['Give one example of two sensors that complement each other'], { content: 'topic-amr-lidar-imu-odometry', components: ['imu', 'force-torque-sensor', 'tactile-sensor'] }),
            t('Evaluating a policy', 'A policy is evaluated over many trials and its failures are grouped by cause.', ['Explain why a single successful trial proves little'], { experiments: ['exp-pai-grasp-robustness'] }),
        ],
        activities: [
            explore('component-identification', 'parts-explorer', 'Read the force/torque and tactile sensor records', ['Open Parts Explorer and open the force/torque sensor.', 'Open the tactile sensor.', 'Compare what each measures.'], 'You can say what each contact sensor adds to a learned manipulation task.'),
            lab('exp-pai-grasp-robustness', 'physical-ai-experiment'),
        ],
        questions: [
            q('What is sim-to-real transfer?', ['Copying a program between two PLCs', 'Deploying a policy trained in simulation on a real robot', 'Moving a robot between two cells', 'Converting a 2D image to 3D'], 1, 'The trained policy is moved to hardware.'),
            q('Why fuse data from several sensors?', ['To use more cables', 'To get a more reliable estimate than any one sensor gives', 'To slow down the controller', 'To avoid calibration'], 1, 'Sensors have different weaknesses, so combining them improves the estimate.'),
            q('How should a learned policy be evaluated before it is trusted?', ['With one successful trial', 'Over many trials in varied conditions, with failures grouped by cause', 'By reading its source code only', 'By checking the robot colour'], 1, 'Reliability can only be judged from many varied trials.'),
        ],
        competencies: ['robot-learning', 'sensor-integration'],
        modules: ['parts-explorer', 'ai-vision-lab'],
        sourceModules: ['mod-pai-rl-sim2real', 'mod-pai-perception-fusion'],
        practicalAssessments: ['assess-pai-policy'],
    },
    {
        title: 'Vision-language-action and foundation models',
        steps: ['VLA/foundation models'],
        level: 'L4',
        minutes: 120,
        description: 'Large pretrained models that take images and instructions and produce robot actions, and how they are deployed safely.',
        objectives: ['Describe what a vision-language-action model does', 'Explain why learned behaviour is monitored and bounded'],
        topics: [
            t('Vision-language-action models', 'A vision-language-action model takes camera images and a language instruction and outputs robot actions, and is fine-tuned for a specific robot and task.', ['State the inputs and the output of a vision-language-action model'], { content: 'topic-rl-vla-sim2real', sources: [SRC_LEVELS] }),
            t('Safe deployment of learned behaviour', 'Learned behaviour is monitored in use and kept inside limits enforced by independent safety functions.', ['Explain why the safety system must not depend on the learned model'], { refs: ['std-iso-10218-1', 'std-iso-13849-1'], sources: [SRC_LEVELS] }),
        ],
        activities: [
            explore('knowledge-exploration', 'reference-library', 'Read the safety standards a learned system must still meet', ['Open the Reference Library and go to standards.', 'Open ISO 10218-1 and ISO 13849-1.', 'Note what each covers.'], 'You can name two standards that still apply to a robot running a learned policy.'),
        ],
        questions: [
            q('What are the inputs of a vision-language-action model?', ['Motor currents only', 'Camera images and a language instruction', 'A wiring diagram', 'PLC tags only'], 1, 'The model maps images and an instruction to actions.'),
            q('What is fine-tuning?', ['Adjusting a pretrained model with data from the specific robot and task', 'Tightening a mechanical joint', 'Tuning a PID loop', 'Calibrating a camera lens'], 0, 'Fine-tuning adapts a general model to a specific use.'),
            q('Why must safety functions stay independent of a learned model?', ['The model output cannot be guaranteed in every situation', 'Safety functions slow down training', 'The model has no inputs', 'It is only a cost-saving measure'], 0, 'Protection of people must not rely on behaviour that cannot be guaranteed.'),
        ],
        competencies: ['robot-learning', 'safety-awareness'],
        modules: ['reference-library'],
        sourceModules: ['mod-pai-rl-sim2real'],
    },
    {
        title: 'Learned-manipulation project',
        steps: ['learned-manipulation project'],
        level: 'L5',
        minutes: 180,
        description: 'A complete learned manipulation task: grasping varied objects reliably.',
        objectives: ['Combine perception, a learned grasp policy and motion planning', 'Report policy robustness honestly'],
        topics: [
            t('Intelligent manipulation', 'Learned grasping handles objects that vary in shape and position, using vision and contact sensing.', ['Explain what sensing a robust grasp depends on'], { content: 'topic-motion-planning-grasping', components: ['adaptive-gripper', 'force-torque-sensor'], machines: ['M13'], experiments: ['exp-pai-grasp-robustness'] }),
            t('Motion planning around a learned policy', 'A motion planner keeps the motion collision-free while the learned policy chooses where and how to grasp.', ['Explain which part of the task the planner handles'], { refs: ['oss-moveit2'] }),
        ],
        activities: [
            explore('component-identification', 'parts-explorer', 'Choose a gripper for a learned grasping task', ['Open Parts Explorer and filter by the family "End effector".', 'Compare the adaptive gripper, the soft gripper and the vacuum gripper.', 'Decide which suits varied objects and why.'], 'You can justify a gripper choice for objects of varied shape.'),
            lab('exp-pai-grasp-robustness', 'physical-ai-experiment'),
        ],
        questions: [
            q('In a learned grasping cell, what does the motion planner contribute?', ['It trains the policy', 'It keeps the motion to the chosen grasp free of collisions', 'It measures grip force', 'It labels the images'], 1, 'The planner handles collision-free motion.'),
            q('Which evidence best supports a claim that a grasp policy is robust?', ['One successful video', 'Success rate over many trials with varied objects and conditions', 'The size of the neural network', 'The price of the camera'], 1, 'Robustness is a statistical claim.'),
            q('Why is contact sensing useful in learned manipulation?', ['It detects slip and contact forces that vision cannot see', 'It replaces the camera completely', 'It powers the gripper', 'It speeds up the network'], 0, 'Force and tactile sensing reveal what happens at contact.'),
        ],
        competencies: ['robot-learning', 'robot-perception', 'commissioning'],
        modules: ['parts-explorer', 'ai-vision-lab'],
        sourceModules: ['mod-pai-planning-grasping'],
        practicalAssessments: ['assess-pai-grasp', 'assess-pai-policy'],
    },
];
