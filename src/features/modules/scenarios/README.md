# Industry Scenarios

Layer 2, shared module: the same screen in all 5 sectors. Only the content file changes.

- Content format: `types.ts` in this folder
- Sector content: `src/features/<sector>/content/scenarios.ts`
- Route: `src/app/<sector>/(app)/scenarios/page.tsx`

Rules
1. No sector-only words or logic in this folder. It must work for every sector by swapping the content file.
2. Read the sector and its content only from `@/sector.config` (`SECTOR`, `CONTENT`); never import a sector folder directly.
3. If the format in `types.ts` is missing a field you need, ask the lead. Do not fork the module.
