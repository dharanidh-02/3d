/**
 * Perception track. Research §5.1 gives eight steps for the Perception Engineer branch;
 * each step is one unit, in the research order.
 */

import { SRC_TASKS, explore, lab, q, t, type UnitDef } from '../builder';

export const PERCEPTION_UNITS: UnitDef[] = [
    {
        title: 'Linear algebra for perception',
        steps: ['Linear algebra'],
        level: 'L1',
        minutes: 90,
        description: 'The vectors, matrices and transformations used to describe images and 3D geometry.',
        objectives: ['Use matrices to describe rotation and translation', 'Explain how transformations are chained between frames'],
        topics: [
            t('Vectors and matrices', 'Points are vectors, and rotations and scalings are matrices that act on them.', ['Explain what multiplying a vector by a matrix does']),
            t('Transformations between frames', 'A transformation combines a rotation and a translation, and transformations are chained to move a point from one frame to another.', ['Chain two transformations in the correct order'], { content: 'topic-coordinate-frames-dof' }),
        ],
        activities: [
            explore('knowledge-exploration', 'industry-map', 'Find where robot vision is used', ['Open Industry Map and go to the applications.', 'Find an application that uses a camera.', 'Note what the camera has to locate or inspect.'], 'You can name one application of robot vision and what the camera must find.'),
        ],
        questions: [
            q('What does multiplying two transformation matrices do?', ['Adds their translations only', 'Combines the two transformations into one', 'Deletes the rotation', 'Converts metres to millimetres'], 1, 'Matrix multiplication composes transformations.'),
            q('What does a rotation matrix do to the length of a vector?', ['Doubles it', 'Halves it', 'Leaves it unchanged', 'Sets it to zero'], 2, 'A pure rotation preserves length.'),
            q('What does a homogeneous transformation combine?', ['Rotation and translation', 'Colour and brightness', 'Voltage and current', 'Speed and torque'], 0, 'A homogeneous transformation holds a rotation and a translation in one matrix.'),
        ],
        competencies: ['robot-perception'],
        modules: ['industry-map'],
    },
    {
        title: 'Image processing',
        steps: ['image processing'],
        level: 'L1',
        minutes: 120,
        description: 'What a digital image is and the basic operations that prepare it for measurement or detection.',
        objectives: ['Describe a digital image', 'Explain thresholding, filtering and edge detection', 'Explain why lighting is controlled'],
        topics: [
            t('Computer vision fundamentals', 'A digital image is a grid of pixels, each holding a brightness or colour value.', ['Describe what a pixel stores'], { content: 'topic-physical-ai-perception-vision' }),
            t('Filtering, thresholding and edges', 'Filtering reduces noise, thresholding separates object from background and edge detection finds boundaries.', ['Choose an operation to separate a part from its background'], { refs: ['oss-opencv'] }),
            t('Lighting and image quality', 'Stable, well-chosen lighting gives a repeatable image; a change in lighting can make a working inspection fail.', ['Explain how a lighting change affects a vision result'], { components: ['industrial-lighting'], experiments: ['exp-vision-lighting-robustness'] }),
        ],
        activities: [
            explore('knowledge-exploration', 'reference-library', 'Read the OpenCV entry', ['Open the Reference Library and go to open-source software.', 'Open OpenCV.', 'Note what it is used for.'], 'You can say what OpenCV provides.'),
        ],
        questions: [
            q('What does thresholding do to an image?', ['Separates pixels into two groups by a brightness limit', 'Increases the camera resolution', 'Measures distance to the object', 'Trains a neural network'], 0, 'Thresholding classifies each pixel as above or below a limit.'),
            q('Why is lighting controlled in machine vision?', ['To save energy', 'So that the image is repeatable and the features stay visible', 'To cool the camera', 'To increase network speed'], 1, 'Uncontrolled lighting changes the image and the result.'),
            q('What is a pixel?', ['A type of lens', 'The smallest element of a digital image, holding a brightness or colour value', 'A unit of torque', 'A robot joint'], 1, 'An image is a grid of pixels.'),
        ],
        competencies: ['machine-vision'],
        modules: ['reference-library', 'ai-vision-lab'],
        sourceModules: ['mod-pai-perception-fusion'],
    },
    {
        title: 'Camera models and calibration',
        steps: ['camera models and calibration'],
        level: 'L2',
        minutes: 120,
        description: 'The parts of a camera system, and the calibrations that make its measurements usable by a robot.',
        objectives: ['Name the parts of a machine vision system', 'Explain camera calibration', 'Explain hand-eye calibration'],
        topics: [
            t('Camera systems', 'A machine vision system is a camera, a lens, lighting and a controller that processes the image.', ['Explain what the lens choice changes'], { components: ['2d-camera', 'camera-lens', 'vision-controller'], machines: ['M9'] }),
            t('Camera calibration', 'Calibration finds the camera parameters and lens distortion using images of a known target.', ['Explain why a known target is needed'], { components: ['calibration-target'] }),
            t('Hand-eye calibration', 'Hand-eye calibration relates the camera frame to the robot frame so that a seen position can be reached.', ['Explain what goes wrong when hand-eye calibration is poor'], { experiments: ['exp-vision-camera-integration'], sources: [SRC_TASKS] }),
        ],
        activities: [
            explore('component-identification', 'parts-explorer', 'Identify the parts of a machine vision system', ['Open Parts Explorer and filter by the family "Perception and vision".', 'Open the 2D camera, camera lens, calibration target and vision controller.', 'Note what each one is for.'], 'You can name each part of a vision system and its job.'),
            lab('exp-vision-camera-integration', 'sensor-experiment'),
        ],
        questions: [
            q('What does camera calibration find?', ['The camera parameters and the lens distortion', 'The robot payload', 'The network address of the camera', 'The colour of the part'], 0, 'Calibration estimates the camera model, including distortion.'),
            q('What is the purpose of hand-eye calibration?', ['To relate the camera frame to the robot frame', 'To focus the lens', 'To set the exposure time', 'To train a detector'], 0, 'The research task: perform hand-eye calibration to reduce pick error.', SRC_TASKS),
            q('What does the choice of lens mainly set?', ['The field of view and working distance', 'The PLC scan time', 'The gripper force', 'The motor speed'], 0, 'Focal length sets how much of the scene is imaged at a given distance.'),
        ],
        competencies: ['machine-vision', 'sensor-integration'],
        modules: ['parts-explorer', 'ai-vision-lab'],
        sourceModules: ['mod-pai-perception-fusion'],
        practicalAssessments: ['assess-pai-vision'],
    },
    {
        title: '3D geometry',
        steps: ['3D geometry'],
        level: 'L2',
        minutes: 120,
        description: 'How depth is recovered from images and what a 3D camera measures.',
        objectives: ['Explain how two views give depth', 'Compare 2D and 3D cameras'],
        topics: [
            t('Depth perception', 'A single image loses distance; depth is recovered from a second view or from projected light.', ['Explain why one image alone does not give distance']),
            t('Stereo and triangulation', 'A point seen from two positions shifts between the views, and the size of the shift gives its distance.', ['Explain what disparity is'], { components: ['3d-camera'] }),
        ],
        activities: [
            explore('component-identification', 'parts-explorer', 'Compare 2D and 3D cameras', ['Open Parts Explorer and open the 2D camera.', 'Open the 3D camera.', 'Compare what each measures and where each is used.'], 'You can say when a 3D camera is needed instead of a 2D camera.'),
        ],
        questions: [
            q('How does a stereo camera estimate depth?', ['From the shift of a point between two views', 'From the colour of the object', 'From the camera temperature', 'From the PLC scan time'], 0, 'The shift (disparity) between views is larger for near points.'),
            q('Why can a single 2D image not give the absolute distance to an unknown object?', ['The image is too bright', 'Depth is lost when the scene is projected onto the image', 'The camera has too many pixels', 'The lens is round'], 1, 'Projection keeps direction but loses distance.'),
            q('What does a 3D camera output?', ['Only a list of colours', 'Distance information for points in the scene', 'A wiring diagram', 'Motor current'], 1, 'A 3D camera gives depth for the scene, often as a depth image or point cloud.'),
        ],
        competencies: ['robot-perception', 'machine-vision'],
        modules: ['parts-explorer'],
    },
    {
        title: 'Deep learning for vision',
        steps: ['deep learning'],
        level: 'L3',
        minutes: 150,
        description: 'Learned vision: classification, detection, segmentation and tracking, and how a model is validated.',
        objectives: ['Distinguish classification, detection and segmentation', 'Explain precision and recall', 'Explain why validation data is kept separate'],
        topics: [
            t('Classification, detection and segmentation', 'Classification labels an image, detection locates objects with boxes and segmentation labels each pixel.', ['Choose the task type for a given inspection or picking problem'], { refs: ['oss-pytorch'] }),
            t('Training and validation', 'A detector is trained on labelled images and validated on held-out images; precision and recall describe its errors.', ['Explain the difference between precision and recall'], { experiments: ['exp-vision-lighting-robustness'], sources: [SRC_TASKS] }),
            t('Object tracking (overview)', 'Tracking follows the same object from frame to frame, for example a part moving on a conveyor.', ['Explain why tracking is needed for moving parts'], { optional: true }),
        ],
        activities: [
            explore('knowledge-exploration', 'reference-library', 'Read the PyTorch entry', ['Open the Reference Library and go to open-source software.', 'Open PyTorch.', 'Note what it is used for.'], 'You can say what PyTorch provides.'),
            lab('exp-vision-lighting-robustness', 'sensor-experiment'),
        ],
        questions: [
            q('Which task gives a label to every pixel of an image?', ['Classification', 'Detection', 'Segmentation', 'Calibration'], 2, 'Segmentation assigns a class to each pixel.'),
            q('A detector reports many objects that are not really there. Which measure is low?', ['Precision', 'Recall', 'Resolution', 'Frame rate'], 0, 'Precision is the share of reported detections that are correct.'),
            q('Why are validation images kept out of training?', ['To make training shorter', 'To measure how the model performs on images it has not seen', 'To reduce the file size', 'To calibrate the lens'], 1, 'The research task: train a detector and validate on held-out images.', SRC_TASKS),
        ],
        competencies: ['machine-vision', 'robot-learning'],
        modules: ['reference-library', 'ai-vision-lab'],
        sourceModules: ['mod-pai-perception-fusion'],
    },
    {
        title: 'Point clouds',
        steps: ['point clouds'],
        level: 'L3',
        minutes: 120,
        description: 'Working with 3D measurements from depth cameras and LiDAR.',
        objectives: ['Describe a point cloud', 'Explain how LiDAR measures distance', 'Explain why point clouds are filtered'],
        topics: [
            t('Point clouds', 'A point cloud is a set of 3D points measured on the surfaces of a scene.', ['Describe what one point of a point cloud holds'], { components: ['3d-camera'] }),
            t('LiDAR', 'LiDAR measures distance with laser light and builds a scan of the surroundings.', ['Name one use of LiDAR on a mobile robot'], { content: 'topic-amr-lidar-imu-odometry', components: ['lidar'], machines: ['M4', 'M7'], experiments: ['exp-nav-localisation-recovery'] }),
        ],
        activities: [
            explore('component-identification', 'parts-explorer', 'Read the LiDAR record', ['Open Parts Explorer and open the LiDAR.', 'Read how it works and what it connects to.', 'Read its failure modes.'], 'You can explain what a LiDAR measures and one way it fails.'),
            lab('exp-nav-localisation-recovery', 'simulation-activity'),
        ],
        questions: [
            q('What is a point cloud?', ['A set of 3D points measured on the surfaces of a scene', 'A group of network devices', 'A list of PLC tags', 'A type of gripper'], 0, 'Each point has a 3D position.'),
            q('How does a LiDAR measure distance?', ['With sound waves', 'With laser light', 'With air pressure', 'With a magnetic field'], 1, 'LiDAR measures distance using laser light.'),
            q('Why is a point cloud often downsampled or filtered before use?', ['To change its colour', 'To remove noise and reduce the data to process', 'To increase the laser power', 'To calibrate the robot'], 1, 'Filtering removes outliers and makes processing fast enough.'),
        ],
        competencies: ['robot-perception', 'sensor-integration'],
        modules: ['parts-explorer', 'site-mission-planner'],
        sourceModules: ['mod-mob-architecture-sensors'],
    },
    {
        title: 'Pose estimation',
        steps: ['pose estimation'],
        level: 'L3',
        minutes: 120,
        description: 'Finding where an object is and how it is oriented, and passing that to the robot.',
        objectives: ['Define an object pose', 'Explain how a pose reaches the robot in its own frame'],
        topics: [
            t('Object pose', 'A pose is the position and orientation of an object, six values in 3D space.', ['State what a pose contains']),
            t('Sensor integration: from camera to robot', 'The vision controller sends the pose to the robot controller, which must receive it in the robot frame.', ['List the calibrations a correct pick depends on'], { components: ['vision-controller', 'robot-controller'], experiments: ['exp-vision-camera-integration'] }),
        ],
        activities: [
            explore('knowledge-exploration', 'parts-explorer', 'Trace the camera to the robot controller', ['Open Parts Explorer and open the 2D camera.', 'In the connection explorer, trace a chain to the robot controller.', 'Note each device on the way.'], 'You can describe how a vision result reaches the robot.'),
        ],
        questions: [
            q('What does the pose of an object consist of?', ['Its colour and size', 'Its position and orientation', 'Its weight and material', 'Its price and supplier'], 1, 'Pose = position plus orientation.'),
            q('Before a robot can pick at a pose found by a camera, the pose must be:', ['Expressed in the robot coordinate frame', 'Printed on paper', 'Converted to a colour image', 'Sent to the HMI only'], 0, 'The robot moves in its own frame, so the camera result must be transformed into it.'),
            q('A vision-guided robot picks consistently a few millimetres to one side. What is the most likely cause?', ['The gripper is the wrong colour', 'A calibration error between camera and robot', 'The PLC scan is too fast', 'The conveyor is too long'], 1, 'A constant offset points to calibration, not to detection noise.'),
        ],
        competencies: ['robot-perception', 'sensor-integration'],
        modules: ['parts-explorer', 'ai-vision-lab'],
        sourceModules: ['mod-pai-perception-fusion'],
    },
    {
        title: 'Bin-picking project',
        steps: ['bin-picking project'],
        level: 'L4',
        minutes: 180,
        description: 'A complete perception application: picking randomly placed parts from a bin.',
        objectives: ['Order the stages of a bin-picking pipeline', 'Explain how a grasp is chosen and what happens when none is found'],
        topics: [
            t('Perception for robotic applications: bin picking', 'Bin picking images the bin in 3D, finds part poses, chooses a grasp and plans a collision-free motion.', ['Order the stages of the pipeline'], { components: ['3d-camera', 'vacuum-gripper'], machines: ['M9', 'M1'] }),
            t('Grasp selection and robustness', 'A grasp is chosen for reachability and stability, and the cell needs a defined response when no valid grasp is found.', ['Describe a safe response to a failed pick'], { content: 'topic-motion-planning-grasping', experiments: ['exp-pai-grasp-robustness'] }),
        ],
        activities: [
            explore('knowledge-exploration', 'industry-map', 'Find a vision-guided picking application', ['Open Industry Map and go to the applications.', 'Find a picking or handling application.', 'Note the machines and components it uses.'], 'You can describe the equipment of a vision-guided picking application.'),
            lab('exp-pai-grasp-robustness', 'physical-ai-experiment'),
        ],
        questions: [
            q('Which order of stages is correct for bin picking?', ['Plan motion, capture image, choose grasp, find poses', 'Capture image, find part poses, choose grasp, plan motion', 'Choose grasp, plan motion, capture image, find poses', 'Find poses, capture image, plan motion, choose grasp'], 1, 'The scene is imaged first, then poses, grasp and motion follow.'),
            q('Why does random bin picking need 3D sensing?', ['Parts lie at unknown heights and orientations', 'Parts are always flat', '3D cameras are cheaper', 'The robot has no encoders'], 0, 'Height and tilt of each part must be measured.'),
            q('What should the cell do when no valid grasp is found?', ['Force a pick anyway', 'Follow a defined response such as re-imaging the bin or calling the operator', 'Switch off the safety devices', 'Increase robot speed'], 1, 'A defined recovery avoids collisions and dropped parts.'),
        ],
        competencies: ['robot-perception', 'machine-vision', 'commissioning'],
        modules: ['industry-map', 'ai-vision-lab'],
        sourceModules: ['mod-pai-planning-grasping'],
        practicalAssessments: ['assess-pai-grasp'],
    },
];
