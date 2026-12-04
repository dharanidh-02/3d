# Physical AI Lab

Layer 4, Robotics-only lab. Learned grasping with domain randomisation (Isaac Lab / MuJoCo); success rate, failure cases, sim-to-real limits. Needs GPU servers: a lead decision with cost.

- Phase: 3
- Route: `src/app/robotics/(app)/labs/physical-ai/page.tsx`
- Shared engines: none yet
- Research: §9.2 learned grasping, §17, §19 Physical AI row, §21 Useful in `docs/research/`; summary in `docs/robotics-brief.md`
- Modes (research §7): Learn, Explore, Operate, Program, Commission, Fault finding, Optimise. Use the ones that fit this lab.

Suggested files: `model.ts` (pure calculation, no React), `model.test.mjs`, `scene.tsx` (3D), `panel.tsx` (controls), `strings.ts` (all text), `index.tsx` (the screen).
