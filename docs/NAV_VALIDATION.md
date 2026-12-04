# Robotics left navigation checked against the Sector Research

Checked on 2026-12-01 against `research/Sector Research — Robotics, Physical AI & Industrial Automation.pdf` (105 pages, 23 sections) and the team's Phase I / Phase II documents.

## 1. Every research section has a home

| Research section | Where it lives in the app |
|---|---|
| §1 Industry overview | Industry Map (intro), Dashboard intro |
| §2 Industry hierarchy, classification (2.6.1–2.6.15) | Industry Map |
| §3.1–3.4 Components | Parts Explorer |
| §3.5 Machines catalogue (M1–M14) | Product Teardowns |
| §3.6 Machine operation (M1 robot + pendant, M2 cobot, M4 AMR, M6 PLC + HMI, M7 scanner, M9 vision) | Robot Arm Lab, Mobile Robot Lab, PLC and HMI Lab, Safety Lab, Vision Lab |
| §4 Roles (22 core + ecosystem) | Role Explorer |
| §5 Skills and career pathway | Learning Paths, Role Explorer |
| §6.0 Robot and robot-cell lifecycles | Industry Map |
| §6.1–6.2 Workflows (cell delivery, FAT/SAT) | Virtual Commissioning, Capstone |
| §7 3D environment (digital factory, 4 zones, mode set) | Industry Map (factory view); the mode set is used inside every lab |
| §8 Digital twin | Virtual Commissioning (cell twin) |
| §9.2 Major simulations | Labs (one lab per simulation; see section 2 below) |
| §9.3 End-to-end process simulation | Production Line Lab, Capstone |
| §10 Failure and troubleshooting (20 scenarios) | Industry Scenarios |
| §11 Tools, §12 Open source, §13 Standards | Learning Paths units, Glossary, Exam Prep |
| §14 Practical tasks | Inside the labs (each lab's tasks) |
| §15 Industry projects (16), §16 Role-based job simulations (12) | Capstone |
| §17 AI and multi-agent | AI tutor in the top bar (provided by the platform) |
| §18 Assessment and competency | My Progress, Exam Prep |
| §19 Hardware-free learning | My Progress ("needs supervised physical practice" per role) |
| §20 Industry → platform mapping | Content ids linking map stages, products, parts, roles and scenarios |
| §21 Platform requirements | See section 2 below |
| §22 Reusable capabilities | `src/features/modules/` and `src/features/engines/` |

## 2. §21 requirements and §9.2 simulations against the nav

| §21 priority | Capability | Page | Phase |
|---|---|---|---|
| Essential | Robot 3D models, explode, part cards | Product Teardowns, Parts Explorer | 1 |
| Essential | Kinematics and joint motion in the browser | Robot Arm Lab | 1 |
| Essential | Virtual teach pendant (modes, enabling switch) | Robot Arm Lab | 1 |
| Essential | IEC 61131-3 editor and interpreter (ladder + ST) | PLC and HMI Lab | 2 |
| Essential | I/O and interlock engine (robot, PLC, sensors, safety) | PLC and HMI Lab | 2 |
| Essential | Safety-device models (scanner fields, light curtains, E-stop) | Safety Lab | 2 |
| Essential | Fault-injection library | Industry Scenarios (+ fault engine) | 1 |
| Essential | HMI and alarm simulation | PLC and HMI Lab (+ HMI kit) | 2 |
| High value | ROS 2 + Gazebo/MuJoCo containers | Mobile Robot Lab, Physical AI Lab | 3 |
| High value | Servo-loop simulation, Bode/step | Motion Control Lab | 2 |
| High value | Synthetic vision data and training | Vision Lab | 3 |
| High value | Discrete-event line simulation with OEE | Production Line Lab | 3 |
| High value | Virtual commissioning | Virtual Commissioning | 3 |
| High value | AMR navigation and fleet simulation | Mobile Robot Lab | 3 |
| Useful | GPU Physical AI labs | Physical AI Lab | 3 |
| Useful | OT network and security scenarios | Industry Scenarios (network cases) | 2 |
| Useful | Offline programming import from CAD | Robot Arm Lab (later mode) | 3 |
| Useful | Multi-agent project team | Capstone | 3 |
| Optional | VR, remote physical labs, humanoid whole-body labs | Not planned | |

## 3. Changes made after this check

1. **Added 5 labs that the research lists as major simulations but the first nav missed:**
   - Motion Control Lab (servo loop)
   - Vision Lab
   - Mobile Robot Lab (AMR + fleet)
   - Production Line Lab (discrete-event model, OEE)
   - Physical AI Lab
2. **Renamed PLC Lab to PLC and HMI Lab.** HMI and alarm simulation is a §21 Essential item with no page of its own.
3. **Linked each page to its research sections.** The summaries now cite them, Capstone covers §15 projects and §16 job simulations, and Industry Map includes the §7 digital factory.

## 4. Team Phase II modules mapped to the nav

| Phase II module | Page |
|---|---|
| 1 Industry and application research | Industry Map |
| 2 Robot and system classification | Industry Map |
| 3 Machine and equipment catalogue | Product Teardowns |
| 4 Component-level knowledge | Parts Explorer |
| 5 Engineering principles and operation | Learning Paths, labs |
| 6 3D exploration and guided learning | Product Teardowns |
| 7 Simulation and digital-twin scope | Labs, Virtual Commissioning |
| 8 Fault analysis and troubleshooting | Industry Scenarios |
| 9 Engineering workflows, safety and standards | Industry Map (lifecycle), Safety Lab, Learning Paths |
| 10 Career skills and assessment | Role Explorer, My Progress, Exam Prep |
| PoC: servo motor exploration | Product Teardowns (first product) |

## 5. Open points for the owner

- **PLC phase.** The research calls the PLC interpreter Essential ("automation is the largest employer group"), but the plan puts it in Phase 2 so that Phase 1 stays one main lab per sector. Moving it to Phase 1 is a choice for you.
- **Mode sets.** The research mode set (Learn, Explore, Operate, Program, Commission, Fault finding, Optimise) has 7 modes. Plan standard R2 has 6 steps (Learn, Explore, Operate, Break, Fix, Prove). The two map onto each other, but you need to choose which labels the screens show.
- **Out of scope.** Drones go to Aerospace; humanoids are exploration only.
