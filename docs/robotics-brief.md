# Sector Brief: Robotics, Physical AI & Industrial Automation

Sources digested: main research reference (105 pages, 23-section shared structure), Phase I "Market research and architecture", Phase I "Robot Classification, Parts and Customisation Reference", Phase II "Project PoC and Modules". Section numbers (§) refer to the main research document.

Evidence labels used in the source: [Fact] cited, [Finding] practice/docs, [Interpretation] authors' view, [Platform] proposed capability, [Assumption] unverified planning input, [Validate] needs SME/employer/legal check. Engine tiers T0 Visual, T1 Logic, T2 Reduced-order physics, T3 Engineering physics, T4 High fidelity. Learner depth L1 Visual, L2 Interactive, L3 Behavioral, L4 Engineering simulation, L5 Digital twin (recorded/synthetic telemetry only, never a live customer robot), L6 End-to-end engineering environment. Tiers and levels are independent (an L4 experience can run on a T2 engine).

---

## 1. Summary

## 2. Industry hierarchy (condensed)

**Domains → subdomains (§2.1)**
- Industrial manipulation: articulated 6-axis, SCARA, delta/parallel, Cartesian/gantry, palletising, heavy payload, cleanroom/explosion-proof.
- Collaborative robotics: power-and-force-limited (PFL), hand-guided, speed-and-separation monitoring, safety-rated monitored stop.
- Mobile robotics: AGV, AMR, autonomous forklifts, mobile manipulators, field robots.
- Humanoids and legged: bipeds, quadrupeds, wheeled humanoids.
- Service/specialised: surgical, agricultural, inspection, cleaning, underwater, space, lab automation.
- Industrial automation: PLC/PAC, motion control, drives, pneumatics, HMI/SCADA, MES, OT networking.
- Perception: 2D/3D vision, LiDAR, force/torque, tactile.
- Physical AI: learned perception, RL/imitation, foundation/VLA models, sim + synthetic data, fleet learning.
- Digital factory: offline programming (OLP), virtual commissioning (VC), discrete-event simulation (DES), plant twins.

**System drill-down (§7 scene graph):** Factory → production line → robot cell → robot arm → joint 2 → servo motor / strain-wave gearbox / absolute encoder / brake → controller cabinet → servo drive → safety board → PLC rack → I/O modules → conveyor → photo-eye → camera + light → safety laser scanner → light curtain → interlocked door → HMI → Ethernet switch → MES screen.

**Robot cell subsystems (§2.2):** manipulator, end effector (EOAT), robot controller, cell controller (PLC/safety PLC/HMI), material flow, perception, safety, power and utilities, communication, software, AI/ML, operations. AMR decomposition (§2.3): chassis/drive, power/BMS, sensing, compute, autonomy software, fleet layer, safety.

**Generic abstraction (§2.4):** structure → actuation → sensing (proprioceptive/exteroceptive) → computing → power → comms → perception → state estimation → planning → control → AI → safety → software → application. System views: mechanical, electrical, electronics, firmware, software, AI/ML, control, communication, safety, operational.

**Taxonomy (§2.6):** twelve independent tag axes (class, kinematic architecture, actuation, mobility, control mode, programming method, sensing, EOAT, IFR application code 110–905, ISIC customer industry, materials/form factor, safety category). The Phase I classification reference adds a broader 12-family robot catalogue (industrial, ground mobile, aerial, aquatic, medical, agricultural, service/domestic, humanoid, educational, soft/bio-inspired, wearable/exoskeleton, extreme-environment) with a rule "apply multiple tags".

**Lifecycles (§6.0):** OEM product lifecycle (research → design → type testing → manufacturing → service → remanufacture) and the cell lifecycle where most jobs sit (feasibility → URS → risk assessment → design → software → VC → build → FAT → install → SAT → production → maintenance → improvement → decommission).

## 3. Key systems and components

Suggested level = deepest realistic level per §9.4 plus my read of where the first useful experience sits.

| Item | What it is | Why a learner cares | Suggested level |
|---|---|---|---|
| Servo motor (PMSM) | Converts 3-phase current to joint torque via field-oriented control | Core of every joint; torque/speed/thermal/winding fault | L1 explode → L4 torque-speed + thermal lumped model |
| Gearbox (strain-wave, cycloidal, planetary) | Multiplies torque, low backlash | Backlash, stiffness, wear drive accuracy and failures | L1 animated meshing → L4 ratio/backlash; L5 wear trend only partly |
| Absolute encoder + backup battery | Measures joint angle incl. after power loss | Classic field fault: flat battery → lost mastering | L3 (battery/remaster logic) |
| Holding brake | Spring-applied, electrically released | Prevents arm fall in E-stop; brake test routine | L2–L3 |
| Servo drive / amplifier | PWM bridge, cascaded current/velocity/position loops | Loop tuning, Bode plots, fault codes | L4 (PID/Bode/step) |
| Robot controller | Kinematics, interpolation, safety, runs program | Frames, payload, singularities | L4–L6 |
| Vacuum gripper | Venturi/pump, cups, vacuum switch | Holding force vs mass, leaks, case drops | L4 (holding-force + safety-factor calc) |
| Finger gripper | Electric/pneumatic jaws | Grip force, finger design | L3–L4 |
| Force/torque sensor | Strain gauges on flexure, 6-axis wrench | Peg-in-hole, collision detection, hand guiding | L3–L4 |
| PLC | Cyclic scan (read → execute → write) | Largest employer group; sequencing, interlocks | L6 |
| Remote I/O, IO-Link | Fieldbus-digitised signals | Wiring faults, I/O checkout | L3–L4 |
| VFD + conveyor | Speed control, part flow | Jams, throughput, line balance | L4 (DES) |
| Photo-eye / proximity | Part presence | Misalignment, dirty lens faults | L3 |
| Pneumatic valve + cylinder | Fast linear motion | Pressure, leak faults | L3 |
| HMI | Operator screens bound to PLC tags | Alarms, modes, recipes; HMI design task | L3–L6 |
| 2D/3D camera + lighting | Locate, inspect, guide | Lighting drift, calibration, false rejects | L4 (synthetic images) |
| Safety laser scanner | ToF, protective/warning fields, OSSD | Field design from ISO 13855 stopping distance | L4 (ray-cast + calc) |
| Light curtain + interlocks | Beam array, safety relay | Resolution, muting, bypass misuse | L4 |
| Safety PLC / relay | Dual-channel, diagnostics, STO | Single-channel fault detection | L4 |
| Industrial Ethernet switch | EtherCAT/PROFINET/EtherNet/IP | Link loss, misnamed device, VLANs | L3–L4 |
| Edge/MES connector | OPC UA/MQTT gateways, historian | OEE dashboard, data latency | L5 (tag replay) |
| LiDAR, IMU + wheel encoders | AMR ranging and odometry | Reflective surfaces, wheel slip, drift | L4 |
| SLAM / localisation, planner | Map, pose, paths | Lost robot after layout change | L4–L6 (Nav2-style) |
| Fleet manager | Task allocation, traffic | Congestion vs fleet size | L5 (fleet replay) |
| Robot battery + charger | Li-ion with BMS, dock | Runtime vs duty, opportunity charging | L4 |

Machine catalogue (§3.5): 14 machines M1–M14 (industrial arm system, PFL cobot, SCARA/delta picker, AMR, AGV/forklift, PLC cell + HMI, safety laser scanner, light curtain + guarding, vision system, arc welding cell, vacuum gripper, finger gripper, 6-axis F/T sensor, palletising cell), each with identity, signals/parameters and safety/maintenance/failure tables. Six machines are documented at operator level from public manuals (§3.6: ABB IRC5 pendant, UR5e, MiR250, Siemens S7-1500 + TIA, SICK nanoScan3, Cognex In-Sight), always to be shown as generic, unbranded versions unless licensed. About 15 assets need high fidelity (arms, AMR, reducers, motors, encoders, grippers, scanners, controller cabinet, PLC rack); the rest can come from a modular functional-fidelity kit.

## 4. Roles and career pathway

The source lists 22 roles in depth (§4.1–4.2; it says 23) and about 60 across the wider ecosystem (§4.3), each tagged Core (full role simulation), Support (agent or content in others' scenarios) or Not represented.

| Role (Core unless noted) | What they do | Core skills |
|---|---|---|
| Robotics engineer (generalist) | Specify, build, test robot systems end to end | Kinematics, control, ROS 2, Python/C++, simulation |
| Robot controls engineer | Servo/force/whole-body control | PID/Bode, system ID, MPC, MATLAB/ros2_control |
| Automation (PLC) engineer | Line sequences, interlocks, HMIs, alarms | IEC 61131-3 ladder/ST, PackML, drives, fieldbus |
| Robot programmer / application engineer | Paths, I/O handshakes, process params | Frames, teaching, OLP, cycle-time optimisation |
| Mechanical design engineer | Grippers, fixtures, guarding | CAD, FEA, load calcs, GD&T |
| Electrical / controls hardware engineer | Cabinets, power, safety circuits | Schematics, breaker sizing, IEC 60204-1, dual-channel E-stop |
| Integration engineer | Make robot, PLC, vision, safety, MES work as one | I/O mapping, handshakes, networks |
| Commissioning engineer | Site checkout, SAT, punch lists, operator training | Systematic checkout, safety validation |
| Functional safety engineer | Risk assessment, PL verification | ISO 12100/13849/10218/13855, scanner config |
| Field service / customer support | Diagnose and repair at site or remotely | Log reading, root cause, customer handling |
| Robotics/automation technician, operator | Operate, maintain, calibrate, troubleshoot | LOTO, fault finding, pendants, HMIs, CMMS |
| Perception / computer vision engineer | Detection, pose, inspection, calibration | OpenCV, PyTorch, Open3D, hand-eye calibration |
| Physical AI / ML (robot learning) engineer | Train and evaluate learned policies | RL/IL, domain randomisation, Isaac Lab, MuJoCo |
| ROS / robot software, navigation engineer | Nodes, Nav2, SLAM, fleet behaviour | ROS 2, C++/Python, Nav2, testing/CI |
| Simulation / digital twin engineer | Virtual cells, VC, twins | Physics engines, OPC UA, DES, URDF/USD |
| Manufacturing / process engineer | OEE, bottlenecks, line balancing | Lean, OEE, DES, SPC |
| Test, calibration (Support), maintenance engineer | FAT/SAT, ISO 9283, PM strategy | Test design, metrology, RCM |
| Support-only examples | Systems engineer, electronics, firmware, reliability, OT security, data engineer, UX (HMI), PM, sales engineer | Appear as AI agents or side tasks |
| Not represented | Materials, chemical, platform/cloud/MLOps, UI/industrial design, trainers | Low simulation value or covered by other sectors |

Each role has entry-level vs advanced expectations and a "practical skill to show before employment" (for example: tuning report with stability margins; PLC program for a simulated line with fault recovery; virtual SAT with punch-list closure; diagnosis log from injected faults; risk assessment + PL verification for a simulated cell).

**Pathway (§5):** Foundation → Intermediate → Advanced → Professional across 12 areas (maths, physics, programming, fundamentals, domain, tools, simulation, AI/ML, control, testing, safety, standards). Linear Robotics Engineer path: maths → physics → programming → electronics/sensors → actuators → kinematics → control → ROS 2 → simulation → perception → planning → AI → safety → integration → project. Branches: Automation Engineer (I/O → pneumatics → VFDs → PLC LD→ST→SFC → HMI/SCADA → networks → safety circuits → VC), Perception, Physical AI, Technician. §5.2 maps 14 skills to a virtual task each (IK → teach a path avoiding wrist singularity; safety distance → size a scanner field). Certifications: vendor/PLC/functional-safety/OT-security courses [Validate].

## 5. Workflows, failures, tools, standards

**Workflows (§6)**
- Robot cell delivery (integrator): requirement → concept/layout → robot selection → EOAT → mech/elec design → controller config → sensor integration → programming → VC → risk assessment/safety design → safety validation → FAT → install → SAT → ramp-up → monitoring → maintenance. Each stage has who/inputs/tools/decisions/outputs/validation/common mistakes/failure points (for example "forgetting gripper mass in payload", "testing FAT with ideal parts only", "twin too simple to catch timing bugs").
- Other: AMR deployment, vision inspection, Physical AI policy development, preventive maintenance, changeover, fault recovery, safety validation, Kaizen line improvement.
- Seven end-to-end processes (§9.3): P1 palletising, P2 robotic arc welding, P3 CNC tending with cobot, P4 vision-guided pick and inspection, P5 AMR intralogistics, P6 cell design-to-commissioning, P7 robot remanufacture teardown. P6 → P3/P1 can chain into one continuous journey.

**Failure catalogue (§10):** 20 failures across hardware, sensor, software/AI, communication, power, control, environmental, configuration, human error and safety events, each Failure → Symptoms → Data → Diagnosis → Root cause → Fix → Verification, nearly all reproducible virtually. Examples: servo failure, gearbox backlash, encoder battery/cable, vision degradation, stuck PLC step, sim-to-real policy failure, network loss, loop instability, TCP error, AMR localisation loss, wrong payload, scanner field misconfigured, restart without root cause, LOTO skipped, person enters cell in auto. Difficulty: guided (symptom highlighted, hints), standard (alarm code only), expert (intermittent, misleading secondary alarm, production-loss counter, time pressure).

**Tools (§11):** commercial industry tools (SolidWorks/NX, EPLAN, TIA Portal/Studio 5000/TwinCAT, MATLAB/Simulink, Process Simulate/Visual Components/RoboDK) are taught by workflow and replaced in-platform by our own editors, twin and mock MES; open tools are embedded or containerised.

**Open-source recommendations (§12):** Adopt ROS 2 (Lyrical Luth LTS to 2031), Gazebo, MuJoCo (primary controls/RL), Drake, MoveIt 2/OMPL, Nav2, Rapier (T2 in browser), three.js or Babylon.js (pick one), glTF for web with USD/URDF/MJCF as source, open62541 (OPC UA), OpenCV/Open3D/PyTorch, LeRobot-type frameworks. Isaac Sim/Lab selectively (needs RTX GPUs). Watch Newton. OpenPLC: evaluate, but build our own browser IEC 61131-3 interpreter (GPL-3.0 licence reasons).

**Standards (§13):** ISO 12100 (risk), ISO 10218-1/-2:2025 (now absorbs ISO/TS 15066 cobot limits), ISO 13849-1/-2 and IEC 62061 (PL/SIL), ISO 13855 (safety distance S = K×T + C), IEC 60204-1 (stop categories 0/1/2), ISO 3691-4 and ANSI/A3 R15.08 (AGV/AMR), ISO/CD 25785-1 (dynamically stable robots, draft), ISO 9283 (accuracy/repeatability), ISO 9409 (flange), IEC 61131-3, IEC 61499, PackML, ISA-95, OPC UA Robotics (OPC 40010), ISO 23247 (twin), VDI/VDE 3693 (VC), IEC 62443 (OT security), EU Machinery Regulation 2023/1230. Protocols: EtherCAT, PROFINET, EtherNet/IP, Modbus, CANopen, IO-Link, OPC UA, MQTT, DDS, FSoE/PROFIsafe/CIP Safety. Live electrical work, LOTO authorisation, safety sign-off and AMR site validation need employer/legal authority; the platform teaches reasoning but cannot grant authorisation. Standards full texts are paywalled and must be licensed before teaching specific clauses.

## 6. Simulation, digital twin and 3D plan

**3D environment (§7):** one digital factory with four zones (production line with robot cells, logistics area with AMRs, engineering bay with workbench/cabinet/test cell, control room). Interaction legend: view, rotate, zoom, isolate, explode, inspect, configure, connect, disconnect, replace, test, simulate, troubleshoot. Per-cell mode set (benchmark-aligned): **Learn → Explore → Operate → Program → Commission → Fault finding → Optimise**. Each part has a stable ID linking to component library and knowledge graph. Every machine follows the chain real machine → 3D → part cards → controls → sensors → parameters → process → outputs → monitoring → failure states → troubleshooting → maintenance → assessment (§7.1, worked for M1, M2, M4, M6, M7, M9, M10, M14).

**Capability matrix (§7.2):** 20 learner capabilities × 8 machines rated Verified / Realistically simulatable / Simplification / Not practical. Not practical: torque feel, grease and cable routing, weld-pool physics in a browser, opening sealed scanners or cobot joints. Maintenance and part replacement are mostly "procedure steps, not feel".

**Engine split (§9.2, §12):**
- Browser (T0–T2, every learner): three.js/Babylon.js scene, kinematics, Rapier or MuJoCo-WASM (WASM bindings are work in progress), own IEC 61131-3 interpreter, safety/interlock engine, discrete-event line model, ray-cast scanner model + ISO 13855 calculator, discrete-time PID + lumped motor/thermal models, synthetic images + OpenCV/ONNX.
- Server (T3 on demand): Gazebo + ROS 2 containers, MuJoCo for control/RL, Drake, MoveIt 2, Nav2, streamed to browser.
- GPU (T4, advanced Physical AI only): Isaac Sim/Lab sessions, streamed.
- Co-simulation via FMI/FMU; agent-based (Mesa-type) for AMR fleets; DES (SimPy-type) for flow/OEE; data-driven AI surrogate for gear wear (vendor data proprietary).

**Digital twin (§8):** robot-cell twin defined by asset, representation (URDF/USD, I/O map, programs, topology), parameters, state, sensors, telemetry (joint currents/temps at 10–100 Hz), behaviour, history, failure, maintenance and performance state. Five twin types: visualization-only, data-driven (log replay), physics-based, hybrid (physics corrected by data, e.g. wear model fitted to current signatures), interactive engineering twin (PLC drives twin; learner finds logic bugs). The source calls the interactive engineering twin (virtual commissioning) the most job-relevant; visualization-only twins "should never be the end state".

## 7. Practical tasks, projects, job simulations, assessment

**Practical tasks (§14), 14 typed tasks** (design, configuration, testing, debugging, troubleshooting, optimisation, maintenance, integration, performance, safety validation, AI, navigation), each with starting state, constraints and evaluation. Examples: robot selection for palletising (20 kg, 12 picks/min); scanner field configuration; I/O checkout with a deliberate wiring error; PLC sequence stuck in step 7; intermittent encoder alarm (unnecessary parts replaced count against score); cut cycle time 6.6 s → ≤ 6.0 s; E-stop/door interlock validation incl. single-channel fault.

**Projects (§15), 16 graded projects:** Beginner (1 know-the-cell: tour + 30 part cards; 2 teach pick-and-place on virtual pendant; 3 conveyor sorting in ladder), Intermediate (4 FK/IK workbook; 5 servo tuning under payload change, overshoot < 5%, settle < 150 ms; 6 vision inspection recall ≥ 98%; 7 integrated pick cell with safety, VC + FAT; 8 AMR warehouse 95% mission success, 3 robots; 9 cobot risk assessment), Advanced (10 two-robot assembly line; 11 3D bin picking; 12 learned grasping 90% on unseen objects; 13 VC of a palletising line with 5 seeded bugs; 14 predictive maintenance of gearbox wear; 15 OT security hardening), Professional (16 customer cell bid and delivery, accepted by an AI panel).

**Role-based job simulations (§16), 12:** controls engineer (40% heavier part, 38 Hz resonance after retune), automation engineer (reject station, race condition double reject), integration engineer (FAT week with 12 punch items, hidden wiring swap), perception engineer (night-shift accuracy drop), safety engineer (fence-free cobot request), field service (failing battery + chafed cable), Physical AI (policy fails on shiny bottles), navigation (lost after racking change), technician (alarm storm on 3-robot line), simulation engineer (5 seeded bugs), systems engineer (conflicting AI stakeholders), process engineer (OEE 62% → 75%, hidden micro-stops). Each emits a competency evidence record (tasks, decisions, data consulted, metrics, report quality, reviewer comments).

**AI and multi-agent (§17):** principle "AI for judgement, explanation and role-play; solvers for kinematics, PLC execution, safety logic, physics and numeric scoring". Agents: tutor (answers only from curated knowledge, cites part card), engineering assistant (hints, never completes graded tasks), troubleshooting agent (Socratic, must not reveal root cause, hint budget recorded), design reviewer (rule checks first), simulation analyst (must cite data points), safety reviewer (labelled training feedback, not approval), test engineer agent, PM agent, career mentor, interviewer (rubric + human review option), scenario generator (generated scenarios must pass a solver/consistency check). Multi-agent integrator team: customer, systems, mechanical (late/flawed design), electrical (wiring mistake), controls, safety (can block release), test, PM. Bounded by scripted scenario states.

**Assessment (§18):** 11 dimensions (knowledge, system understanding, decisions, configuration, simulation, troubleshooting, design, optimisation, safety, documentation, communication), each with method and measurable evidence (for example troubleshooting = time to root cause, steps, unnecessary swaps, hints used). Competency levels L0 Aware (terminology ≥ 80%) → L1 Explorer → L2 Operator → L3 Practitioner → L4 Job-ready → L5 Advanced. Job-ready per role [Platform, Validate]: two Intermediate+ projects, one role simulation passed, three standard faults solved without hints, documentation rubric ≥ 70%. Certificates must say "demonstrated in simulation" and list physical competences still required (§19: pendant feel near a moving robot, wiring/termination, live electrical measurement, final tuning, mechanical repair, site commissioning, safety sign-off).

## 8. Sector platform requirements and reusable capabilities

**Sector-specific requirements (§21)**

Essential:
- Articulated-robot 3D models with kinematic trees, explode and part cards.
- Kinematics and joint-level motion in browser (instant feedback for jogging/teaching/paths).
- Virtual teach pendant with mode and enabling-switch logic.
- IEC 61131-3 editor and interpreter (ladder + ST minimum); automation is the largest employer group.
- I/O and interlock engine tying robot, PLC, sensors and safety together.
- Safety-device models (scanner fields, light curtains, E-stop circuits).
- Fault-injection library for robot cells.
- HMI/alarm simulation.

High value: ROS 2 + Gazebo/MuJoCo containers with browser bridge; servo-loop simulation with Bode/step tools; synthetic vision data and model training; discrete-event line simulation with OEE; virtual commissioning (PLC coupled to twin); AMR navigation and fleet simulation.

Useful: GPU Physical AI labs (Isaac Lab); OT network and security scenarios; OLP import from CAD; multi-agent project team.

Optional: VR headset mode; connection to physical remote lab robots; humanoid whole-body control labs.

**Reusable platform capabilities (§22), common core vs robotics-specific**

| Capability | Common (all sectors) | Robotics-specific |
|---|---|---|
| 3D engine | Browser renderer, explode/isolate/inspect, part cards, guided tours, measurement overlays | Kinematic-tree rendering, frame/axis overlays, joint gizmos |
| Component library | Part schema (what, why, how, connections, data, roles, failures), versioning | Joints, grippers, drives, PLC modules, safety devices |
| Digital twin engine | Asset–parameter–state–telemetry model, data replay, physics/data hybrid hooks | URDF/USD import, robot state and I/O binding |
| Simulation orchestration | Browser solvers + server engines, FMI co-sim, session mgmt, streaming | MuJoCo, Gazebo/ROS 2, Isaac containers |
| Workflow engine | Branching procedures, approvals, checklists, MOP/SOP steps | Cell delivery, FAT/SAT, LOTO |
| Scenario engine | Initial states, events, timers, stakeholder agents | Customer briefs, production targets |
| Failure engine | Fault definitions, symptoms, data signatures, difficulty, hint budget | Encoder, servo, vacuum, network, safety faults |
| Logic/control engine | State machines, timers, interlocks | IEC 61131-3 interpreter, robot program interpreter |
| Knowledge graph | Component–system–role–skill–task relations | Robotics ontology (12 tag axes) |
| Assessment engine | Rubrics, automated checks, evidence records, competency levels | Cycle time, tracking error, pick success |
| Career engine | Role frameworks, pathways, portfolio | Robotics role frameworks |
| AI agent framework | Tutor, troubleshooting coach, reviewer, team agents, grounding, guardrails | Robotics prompts and rule sets |
| Analytics | Learner telemetry, scenario difficulty calibration | Robotics task analytics |

The source notes the robot-cell work exercises nearly every common capability, so it is a good test of the shared core (explicitly "not a recommendation on build order").

Additional reusable schemas from Phase I: an 11-section "robot type" detail page (overview, learn from scratch, classification/structure, parts and equipment, how it works, build from scratch, reverse engineering, customise, simulation/testing, resources, projects) and a per-component record (name, subsystem, essential/optional/integrated/model-specific status, quantity when verified, specs, interfaces, compatible alternatives, required driver/accessories, safety warnings, manufacturer/part number/datasheet/CAD/source URL), with every reverse-engineering finding marked verified / observed / inferred / unknown. The main doc's evidence rule (Known / Reasonably inferred / Requires SME / Safe educational approximation) is equally reusable.

## 9. Phase I/II PoC: what the team proposes first

**Phase I market research:** compares ABB RobotStudio, FANUC ROBOGUIDE, NVIDIA Isaac Sim, RoboDK, Siemens TIA Portal, The Construct, Gazebo, Hugging Face LeRobot. Finding: simulation, Physical AI, factory automation and education are offered separately; opportunity is one journey that connects robot construction, simulation, AI concepts and industrial automation, with theory tied to virtual experiments. An architecture figure is referenced but not present in the extracted text.

**Phase I classification reference:** 12 robot families with subtypes, a shared parts-and-equipment library across 10 subsystems, extra equipment per family, the 11-section robot-type page, "build from scratch" (11 steps) and "reverse engineering" (10 steps) research techniques, customisation options across 9 areas with compatibility checks, and a catalogue navigation tree.

**Phase II project flow (9 steps):** industry/domain → robot classification → machine/equipment → subsystems/components → working principles → 3D exploration → simulation/digital twin → fault analysis → engineering workflow and competency. Ten research modules: (1) industry and application catalogue, (2) robot/system classification, (3) machine reference profiles, (4) component cards and relationship maps, (5) working principles, (6) 3D interaction and activity catalogue, (7) simulation capability map, (8) fault scenarios and diagnostic paths, (9) workflow/safety/standards reference, (10) competency and assessment map.

**Proposed PoC: Servo Motor Exploration.** Sequence: select servo and place it in a robot → explore assembled motor in 3D → explode and label stator, rotor, magnets, windings, encoder, shaft, housing → open part cards (purpose, principle, connections, signals, failure modes) → explore torque/speed/current/temperature behaviour → demonstrate a winding fault → assess by identify/explain/interpret/select-diagnostic-step. A 7-point validation checklist (labels, part info, working principle, parameters with units/assumptions, bounded fault model, assessment, sourced facts vs assumptions). Explicitly "a proposed PoC definition, not a claim that anything is built"; motor reference model, geometry, ratings and fault response still need a datasheet or SME.

**Disagreements and tensions with the main research**
- **Scope breadth.** Phase I lists 12 robot families, including aerial, underwater, medical, agricultural, exoskeleton and space. The main doc covers only industrial manipulation, cobots, AMR/AGV and automation in depth. It assigns aerial to the aerospace sector document and treats humanoid/legged as exploration-only (§7.3 "not a job-task asset"). Phase I's catalogue would multiply content without matching depth.
- **"Build from scratch" and "Customise" features** (Phase I) have no counterpart in the main doc's requirements or simulation plan. Compatibility checks and expected effects need engineering rule sets that nobody has specified, and they move the product toward a robot-design configurator rather than job readiness.
- **Competitor list** omits the tools closest to this platform for PLC/automation learning (Factory I/O-type virtual factory trainers, CODESYS, Visual Components/Process Simulate, Webots, MuJoCo), and Indian training providers. It has no pricing or learner-segment analysis.
- **Consistent points:** the PoC reuses the main doc's T0–T4 / L1–L6 scales, the component-card fields and the "label fidelity honestly" rule. The servo-motor card in §3.1 already specifies "inject winding fault", so PoC and research agree at component level.

## 10. Open decisions, gaps, contradictions

**Items explicitly [Validate] / [Assumption] needing owner or SME decision**
1. Standards licensing: teaching specific clauses of ISO 10218, 13849, 13855 (the scanner-field lab depends on the 13855 formula) requires licensed texts.
2. Exact licences for Newton and LeRobot-type frameworks before redistribution; Isaac Sim/Lab GPU cost per learner session.
4. Employer acceptance of simulation-based competency evidence per country, and the job-ready thresholds (two projects, one role sim, three unaided faults, documentation rubric ≥ 70%).
5. Reliability of AI role-play assessment (inter-rater agreement with human experts) and learner acceptance of multi-agent teams.
6. Per-role physical follow-up statement on certificates (the source proposes supervised-hours wording) needs employer/training-centre validation.
7. All "Inferred" rows in the machine safety/maintenance/failure tables (§3.5.3) need vendor-manual confirmation before being used as assessed content.
9. Gear wear / remaining-life data is proprietary; any wear model must be a labelled surrogate.
10. Salary/demand per country and certification recognition.
11. Servo PoC: reference motor model, geometry, ratings, parameter ranges and winding-fault response still to be chosen and sourced.

**Unverified in the source (§23):** vendor pendant menus and alarm codes; full cobot safety-limit tables; AMR weekly maintenance intervals; weld parameter windows and consumable intervals; OEM factory layouts and test limits; gear wear data; ANSI/A3 R15.08 Type A/B/C definitions.

**Gaps, contradictions and weak spots**
- **Level-name collision.** "L1–L6" (simulation depth) and "L0–L5" (competency) use the same letter with different meanings. The Phase II doc also says "T0–T4 and L1–L6 are not interchangeable". We need distinct labels in product (for example depth D1–D6 and competency C0–C5).
- **Role count:** the text says 23 in-depth roles; the tables list 22.
- **Scope drift between documents:** 12 robot families (Phase I) versus 14 industrial machines (main). Aerial is explicitly delegated to another sector document, but Phase I includes it. We need an owner decision on sector boundaries before content work starts.
- **PoC does not exercise the hard parts.** The essential differentiators (PLC interpreter, I/O/interlock engine, safety logic, fault injection, pendant) are untested by the servo PoC. The risk sits in the logic/integration engines, not in 3D explode.
- **Telemetry for L5 twins:** no source of recorded robot logs is identified. In practice L5 will run on synthetic telemetry, so it must be labelled as such.
- **Weld (M10) and humanoid content** are intentionally shallow (L4 max, rule-based). If marketing leans on "Physical AI" and humanoids, depth will not match the promise; Physical AI work is server/GPU-bound and costly.
- **Branding:** most operator-level facts are drawn from named vendors (ABB, UR, MiR, Siemens, SICK, Cognex). We must present generic equivalents without imitating vendor UIs, consistent with our existing realism and no-impersonation rules.
- **Safety-critical teaching risk:** content teaching LOTO, safety distances and E-stop validation must carry clear "training only, not authorisation" framing (as with Capstone's practice-simulation disclaimer). The AI safety reviewer must never read as approval.
- **No content volumes:** the documents specify structures (14 machines, 20 failures, 14 tasks, 16 projects, 12 job sims, 22+ roles, about 15 high-fidelity assets) but no question-bank or part-card counts, apart from the project-level target of "30 part cards" for the beginner cell tour.
- **Phase I market table** lacks the closest education competitors for virtual PLC/factory training and has no positioning on price or learner segment.
