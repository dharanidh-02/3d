# Mobile Robot Lab

Layer 4, Robotics-only lab. AMR mapping, goals, costmaps, protective fields; fleet size and traffic rules. Heavy simulation (ROS 2 + Gazebo/Nav2) runs on a server: a lead decision with cost.

- Phase: 3
- Route: `src/app/robotics/(app)/labs/mobile/page.tsx`
- Shared engines: fault-engine
- Research: §2.3 AMR decomposition, §3.4 mobile-robot components, §3.6.3 AMR (M4), §9.2 AMR navigation + fleet operations, §21 High value in `docs/research/`; summary in `docs/robotics-brief.md`
- Modes (research §7): Learn, Explore, Operate, Program, Commission, Fault finding, Optimise. Use the ones that fit this lab.

Suggested files: `model.ts` (pure calculation, no React), `model.test.mjs`, `scene.tsx` (3D), `panel.tsx` (controls), `strings.ts` (all text), `index.tsx` (the screen).
