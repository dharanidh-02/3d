# Motion Control Lab

Layer 4, Robotics-only lab. Joint servo loop: motor + gearbox + cascaded PI loops; step response, Bode plot, notch filter; tracking error and thermal margin.

- Phase: 2
- Route: `src/app/robotics/(app)/labs/motion/page.tsx`
- Shared engines: hmi-instruments (plots)
- Research: §9.2 joint servo loop, §16 Robot Controls Engineer job simulation, §21 High value in `docs/research/`; summary in `docs/robotics-brief.md`
- Modes (research §7): Learn, Explore, Operate, Program, Commission, Fault finding, Optimise. Use the ones that fit this lab.

Suggested files: `model.ts` (pure calculation, no React), `model.test.mjs`, `scene.tsx` (3D), `panel.tsx` (controls), `strings.ts` (all text), `index.tsx` (the screen).
