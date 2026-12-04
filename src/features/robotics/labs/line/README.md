# Production Line Lab

Layer 4, Robotics-only lab. Discrete-event conveyor line with robot cells: arrival rate, station times, queues, bottlenecks, OEE dashboard.

- Phase: 3
- Route: `src/app/robotics/(app)/labs/line/page.tsx`
- Shared engines: hmi-instruments (OEE dashboard)
- Research: §9.2 conveyor line, §9.3 end-to-end process simulation, §21 High value in `docs/research/`; summary in `docs/robotics-brief.md`
- Modes (research §7): Learn, Explore, Operate, Program, Commission, Fault finding, Optimise. Use the ones that fit this lab.

Suggested files: `model.ts` (pure calculation, no React), `model.test.mjs`, `scene.tsx` (3D), `panel.tsx` (controls), `strings.ts` (all text), `index.tsx` (the screen).
