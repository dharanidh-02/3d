# Robot Arm Lab

Layer 4, Robotics-only lab. Jog a 6-axis arm (joint, world and tool frames), simple inverse kinematics, reach limits and singularity warnings, and a virtual teach pendant with modes and an enabling switch.

- Phase: 1 (the Robotics main lab)
- Route: `src/app/robotics/(app)/labs/robot-arm/page.tsx`
- Shared engines: state-machine
- Research: `docs/research/Sector Research — Robotics, Physical AI & Industrial Automation.pdf` and `docs/robotics-brief.md` (sections 3, 6, 9, 21)

Suggested files: `model.ts` (pure calculation, no React), `model.test.mjs`, `scene.tsx` (3D), `panel.tsx` (controls), `strings.ts` (all text), `index.tsx` (the screen).
