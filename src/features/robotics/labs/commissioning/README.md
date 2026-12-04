# Virtual Commissioning

Layer 4, Robotics-only lab. PLC code against a 3D robot cell to find logic bugs before build, then FAT/SAT. Heavier physics (MuJoCo, Gazebo) on a server is a lead decision.

- Phase: 3
- Route: `src/app/robotics/(app)/projects/commissioning/page.tsx`
- Shared engines: state-machine, hmi-instruments, fault-engine
- Research: `docs/research/Sector Research — Robotics, Physical AI & Industrial Automation.pdf` and `docs/robotics-brief.md` (sections 3, 6, 9, 21)

Suggested files: `model.ts` (pure calculation, no React), `model.test.mjs`, `scene.tsx` (3D), `panel.tsx` (controls), `strings.ts` (all text), `index.tsx` (the screen).
