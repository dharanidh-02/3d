# Industry Skills: How the Sector Projects Are Structured

There are five sectors:
- EV Batteries & Energy Storage
- AI Data Center Engineering
- Renewable Energy & Smart Grids
- Robotics, Physical AI & Industrial Automation
- Aerospace & Drones

All five are built the same way: the same screens and engines, with different content. This document explains that structure. It has no time estimates.

---

## 1. Four layers

```
 LAYER 4  Sector labs       unique to one sector              src/features/<sector>/labs/
 LAYER 3  Shared engines    built once, used by many sectors  src/features/engines/
 LAYER 2  Shared modules    same screen, sector content       src/features/modules/ + src/features/<sector>/content/
 LAYER 1  Frame             nav, top bar, theme, icons        src/platform/ + src/features/sector-shell/ (do not edit)
```

Example: **Product Teardowns** is one module.
- EV shows a battery pack.
- AI Data Center shows a GPU server rack.
- Robotics shows a servo motor and a cobot.
- Aerospace shows a quadcopter.

The screen, controls, explode slider, part cards and guided tour stay the same; only the content file changes. The research for every sector sets one benchmark for depth: a board-level 3D lab where the learner explodes the product into parts, opens a card per part, takes a guided tour, and works through modes such as Learn, Explore, Operate and Fault finding.

---

## 2. Layer 2: shared modules

| # | Module | Route | Content file | Research sections |
|---|---|---|---|---|
| S1 | Industry Map: hierarchy, classification, lifecycle | `/map` | `map.ts` | §1, §2, §6, §7 |
| S2 | Product Teardowns | `/products` | `products.ts` | §3, §7 |
| S3 | Parts Explorer | `/parts` | `parts.ts` | §3 |
| S4 | Learning Paths + Glossary | `/paths`, `/glossary` | `tracks.ts`, `glossary.ts` | §5, §11, §12, §13 |
| S5 | Role Explorer | `/career` | `roles.ts` | §4, §5 |
| S6 | Industry Scenarios (fault cases) | `/scenarios` | `scenarios.ts` | §10 |
| S7 | Capstone (projects and job simulations) | `/capstone` | `capstone.ts` | §15, §16 |
| S8 | Exam Prep | `/prep` | `prep.ts` | §13, §18 |
| S9 | My Progress + Certificates | `/progress` | none | §18, §19 |

The content format for each module is in `src/features/modules/<module>/types.ts`. Every content item has an `id`, an `evidence` label and, where verified, `sources`.

---

## 3. Layer 3: shared engines

Each engine is built by one junior and used by everyone. The owner builds it so that it works for at least one other sector too.

| # | Engine | What it does | Owner |
|---|---|---|---|
| E3 | Fault engine (`fault-engine/`) | Fault library, injection, symptom spread, hidden ground truth, hint budget, Guided/Standard/Expert levels | Aerospace & Drones junior |
| E4 | State-machine and alarm engine (`state-machine/`) | Modes, interlocks, sequences, timers; alarms with priority, latching and acknowledge | AI Data Center junior |
| E5 | Network solver (`network-solver/`) | Electrical flow on a graph plus a lumped thermal and fluid network | EV Batteries junior |
| E6 | Procedure and safety gate (`procedure-safety/`) | Step-by-step procedures (SOP, MOP, lockout, permit), hold points; one unsafe step fails the task | Renewables junior |
| E7 | HMI and instruments kit (`hmi-instruments/`) | Generic, unbranded panels, alarm lists, trends, SPC charts, virtual meters | Robotics junior |

The team lead owns the other engines:
- the 3D kit;
- the machine/tool contract;
- the solver service on a server;
- the twin and time-series store;
- grading and the skill record;
- the AI tutor.

The sector projects use these through the frame and do not build them.

---

## 4. Layer 4: sector labs

Each project's `docs/NAV_VALIDATION.md` lists every lab and the research section behind it. The Phase 1 main lab for each sector:

| Sector | Phase 1 main lab |
|---|---|
| EV Batteries & Energy Storage | Cell & Pack Lab, Pre-charge Lab |
| AI Data Center Engineering | Power Chain Lab (grid → UPS → PDU → rack → chip) |
| Renewable Energy & Smart Grids | PV String Lab ("Afternoon Power Drop" mission) |
| Robotics, Physical AI & Industrial Automation | Robot Arm Lab (jog, frames, teach pendant) |
| Aerospace & Drones | Flight-Controller Bench |

---

## 5. Phases

| Phase | Goal | What is built |
|---|---|---|
| 1 Launch | Each sector is explorable and trusted, running in the browser | Every shared module filled with sector content, plus the main lab |
| 2 Hands-on | Each sector has operable labs | Shared engines E3–E7 and the Phase 2 labs, plus a Capstone per sector |
| 3 Industry grade | Server-grade models, twins, employer use | The Phase 3 labs on the solver service and the twin store |

Phase 1 content targets, per sector:

| Content | Target |
|---|---|
| Industry Map stages | full lifecycle (12–16) |
| Products | 4–6 |
| Parts | 80–120 |
| Learning Paths | 3 tracks × 10 units, about 150 questions |
| Roles | the full list from the research |
| Scenarios | 8 |
| Glossary terms | 80 |
| Exam Prep questions | 150 |

---

## 6. Standards every sector follows

| # | Topic | Standard |
|---|---|---|
| R1 | Level names | **T0–T4** = engine tier. **Depth 1–6** = how deep an experience goes (Visual … End-to-end). **Competency** = named levels (Aware, Guided, Independent, Proficient, Job-ready). Never use "L1–L6" for two different things. |
| R2 | Learning loop | Learn → Explore → Operate → Break → Fix → Prove. A lab may use its research §7 mode set where it maps onto this loop. |
| R3 | Honesty labels | Every fact or part is labelled Verified, Inferred or Generic (invented). Every made-up number is labelled "Practice simulation". |
| R4 | "Digital twin" | Only an experience with stored asset history (Depth 5) is called a twin; anything else is a simulation. |
| R5 | Certificates | Every certificate says "Demonstrated in simulation. Not a licence or authorisation." |
| R6 | Vendor brands | Panels and screens are generic and unbranded unless licensed. |
| R7 | Sector boundaries | Drones belong to Aerospace; space is adjacency only. BESS assets are owned by EV and reused by Renewables. |
| R8 | India coverage | Each sector adds an India layer: BIS/AIS-156 (EV), CEA/Grid-India/MNRE (grids), DGCA (drones), ITI/Bharat Skills/NSQF (all). |
| R9 | Code | Next.js + React; 3D with React Three Fiber. Team proof-of-concept code is ported into this structure, not used as is. |
| R10 | Look | No emoji. Line icons from `src/platform/ui/Glyph.tsx`. Use the existing classes (`card`, `btn`, `chip`, `text-muted`, `bg-sunk`, `border-line`). |
