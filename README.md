# Robotics, Physical AI & Industrial Automation (Industry Skills)

The Robotics sector project. It comes with a ready frame: left navigation, top bar, colours, fonts and dark mode. Every page exists as a placeholder; you build them one by one.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000 opens the Robotics dashboard
npm run lint
npx tsc --noEmit
```

## Read first

1. `docs/STRUCTURE.md`: how all 5 sectors are structured (layers, phases, who owns what, standards R1-R9)
2. `docs/robotics-brief.md`: a summary of the Robotics research
3. `docs/research/`: the full Sector Research PDF, plus a `.txt` copy you can search
4. `docs/team/`: the team's Phase I and Phase II documents
5. `docs/NAV_VALIDATION.md`: how every page maps to the research sections

## How the project is organised: 4 layers

```
src/
├─ app/                                   ROUTES (pages only, no logic)
│  ├─ layout.tsx                          root: fonts, theme
│  ├─ page.tsx                            redirects / to /robotics
│  └─ robotics/(app)/                     every Robotics page, inside the sector frame
│     ├─ layout.tsx                       the frame (left nav + top bar)
│     ├─ page.tsx                         Dashboard
│     ├─ products/ parts/ map/            Explore
│     ├─ paths/ glossary/                 Learning Paths (+ glossary tab)
│     ├─ labs/robot-arm/ plc/ safety/ motion/ vision/ mobile/ line/ physical-ai/   Labs
│     ├─ scenarios/                       Scenarios
│     ├─ projects/commissioning/ capstone/        Projects
│     ├─ progress/ prep/                  Credentials
│     ├─ career/                          Careers
│     └─ settings/ search/                platform pages (provided by the frame)
│
├─ sector.config.ts                       the ONE file that says "this project is Robotics"
│
├─ platform/                              LAYER 1: the shared frame. DO NOT EDIT.
│  ├─ engine-shell/EngineFrame.tsx        left nav, top bar, phone drawer, 3D workspace mode
│  ├─ engine-shell/chrome.tsx             logo, theme switch, Exit button
│  ├─ ui/Glyph.tsx                        line icons by id (no emoji)
│  ├─ styles/engine.css                   colours, buttons, cards, chips (.le-root)
│  └─ theme/useTheme.ts                   light / dark
│
└─ features/
   ├─ sector-shell/                       the sector frame, nav, dashboard, placeholder page
   │                                      (same code in all 5 sector projects)
   ├─ modules/                            LAYER 2: shared modules, same screen in every sector
   │  ├─ types.ts                         fields every content item has (id, evidence, sources)
   │  ├─ industry-map/ teardowns/ parts/ learning-paths/ glossary/
   │  ├─ roles/ scenarios/ capstone/ exam-prep/ progress/
   │  └─ <module>/types.ts                the content format for that module
   ├─ engines/                            LAYER 3: shared engines, built once for all sectors
   │  ├─ fault-engine/                    E3
   │  ├─ state-machine/                   E4
   │  ├─ hmi-instruments/                 E7 (owned by the Robotics junior)
   │  └─ procedure-safety/                E6
   └─ robotics/                           LAYER 4: everything that is only Robotics
      ├─ sector.ts                        every page: label, icon, nav group, layer, phase
      ├─ content/                         Robotics content for the shared modules
      │  ├─ products.ts parts.ts map.ts tracks.ts glossary.ts
      │  ├─ roles.ts scenarios.ts capstone.ts prep.ts
      │  └─ index.ts
      └─ labs/                            Robotics-only labs
         ├─ robot-arm/                    Phase 1 main lab
         ├─ plc/ safety/ motion/          Phase 2
         ├─ vision/ mobile/ line/ physical-ai/   Phase 3
         └─ commissioning/                Phase 3 (Projects)
```

Each folder has a `README.md` saying what goes there.

## What to work on, in order

**Phase 1**
1. **Content first.** Fill the files in `src/features/robotics/content/` from the research PDF, in the format of each `types.ts`. Each file has one sample entry. Phase 1 targets:

   | Content | Target |
   |---|---|
   | Products | 4-6 |
   | Parts | 80-120 |
   | Tracks | 3 tracks x 10 units, about 150 questions |
   | Roles | the full list from the research |
   | Scenarios | 8 |
   | Glossary terms | about 80 |
   | Exam Prep questions | about 150 |

   Mark every item `evidence: 'verified' | 'inferred' | 'generic'` and add sources for verified items.
2. **Robot Arm Lab** (`labs/robot-arm`): the Robotics main lab for Phase 1.
3. **HMI and instruments kit** (`engines/hmi-instruments`): the shared engine you own for all sectors.

**Phases 2 and 3** follow `docs/STRUCTURE.md`.

## Rules

**Where your work goes**
- Put your work only in `src/features/robotics/` and `src/app/robotics/(app)/`.
- The shared folders change only when the lead approves: `src/platform/`, `src/features/sector-shell/`, `src/features/modules/` and `src/features/engines/`.
- To change a shared module or engine, ask the lead first.

**No new packages**
- Do not add npm packages (state libraries, UI kits, chart or 3D libraries, databases) without the lead's approval.
- 3D uses the packages already installed: `three`, `@react-three/fiber` and `@react-three/drei`, at the versions in `package.json`. Do not upgrade them.
- Icons come from `lucide-react` through `src/platform/ui/Glyph.tsx`.

1. **Do not edit `src/platform/`.** It is the shared frame, the same in every sector; the lead maintains it.
2. **Shared modules and engines must stay sector-neutral.** No robotics words or logic in `features/modules/` or `features/engines/`. Read the sector only from `@/sector.config`.
3. **Use the sector link helpers.** Inside the sector, use `Link`, `useRouter` and `usePathname` from `@/features/sector-shell/nav` with short hrefs (`/labs/plc`), never the full `/robotics/...` URL.
4. **Adding a page** means:
   - add it to `features/robotics/sector.ts` (the nav updates by itself);
   - add a route folder under `app/robotics/(app)/`.
5. **Professional look.**
   - No emoji anywhere. Icons come from `platform/ui/Glyph.tsx`; ask the lead to add an id.
   - No brand logo: the top-left mark is a sector placeholder (`SectorMark`). Use the existing classes: `card`, `btn`, `chip`, `text-muted`, `bg-sunk`, `border-line`.
6. **Honest labels.**
   - Made-up numbers are labelled "Practice simulation".
   - Vendor screens are generic and unbranded.
   - Certificates say "Demonstrated in simulation. Not a licence or authorisation."
7. **Level names (STRUCTURE.md R1).** Never call two different things "L1-L6".
   - **T0-T4** is the engine tier.
   - **Depth 1-6** is how deep an experience goes.
   - **Competency** uses the named levels: Aware, Guided, Independent, Proficient, Job-ready.
