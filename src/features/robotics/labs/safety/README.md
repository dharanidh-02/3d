# Safety Lab

Layer 4, Robotics-only lab. Light curtain and area scanner placement with the safety-distance calculation, stop categories, cell entry and lockout procedures. Training only, not authorisation.

- Phase: 2
- Route: `src/app/robotics/(app)/labs/safety/page.tsx`
- Shared engines: procedure-safety
- Research: `docs/research/Sector Research — Robotics, Physical AI & Industrial Automation.pdf` and `docs/robotics-brief.md` (sections 3, 6, 9, 21)

Suggested files: `model.ts` (pure calculation, no React), `model.test.mjs`, `scene.tsx` (3D), `panel.tsx` (controls), `strings.ts` (all text), `index.tsx` (the screen).
