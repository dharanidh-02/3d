# PLC and HMI Lab

Layer 4, Robotics-only lab. Ladder logic and structured text editor and interpreter (IEC 61131-3 subset), scan cycle, force table, I/O and interlocks between robot, PLC and safety, plus the operator HMI with alarms (research §3.6.4, §21 Essential: HMI/alarm simulation). The biggest single build item in the research.

- Phase: 2
- Route: `src/app/robotics/(app)/labs/plc/page.tsx`
- Shared engines: state-machine, hmi-instruments
- Research: `docs/research/Sector Research — Robotics, Physical AI & Industrial Automation.pdf` and `docs/robotics-brief.md` (sections 3, 6, 9, 21)

Suggested files: `model.ts` (pure calculation, no React), `model.test.mjs`, `scene.tsx` (3D), `panel.tsx` (controls), `strings.ts` (all text), `index.tsx` (the screen).
