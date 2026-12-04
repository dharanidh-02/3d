# Vision Lab

Layer 4, Robotics-only lab. Machine-vision station: camera pose, lens, ring light, calibration plate; synthetic images and a detection model; accuracy under lighting changes.

- Phase: 3
- Route: `src/app/robotics/(app)/labs/vision/page.tsx`
- Shared engines: none yet
- Research: §3.6.6 machine vision (M9), §9.2 vision station, §19 perception row, §21 High value in `docs/research/`; summary in `docs/robotics-brief.md`
- Modes (research §7): Learn, Explore, Operate, Program, Commission, Fault finding, Optimise. Use the ones that fit this lab.

Suggested files: `model.ts` (pure calculation, no React), `model.test.mjs`, `scene.tsx` (3D), `panel.tsx` (controls), `strings.ts` (all text), `index.tsx` (the screen).
