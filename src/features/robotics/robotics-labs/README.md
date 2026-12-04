# Feature 6: Robotics Labs (backend only)

Layer 4, Robotics-only. Pure TypeScript: lab and experiment catalogue, experiment workflow, the engineering calculation engine, observation recording, troubleshooting, deterministic assessment and learner progress. There is no UI here. The screens in `labs/<lab>/` will import from `robotics-labs/index.ts`.

| Folder | Contents |
|---|---|
| `schemas/` | All types |
| `data/` | 14 labs, 35 experiments, 111 parameters, 42 calculations, 11 troubleshooting exercises, 5 assessment profiles |
| `engineering/` | Deterministic formulas and the parameter validation and calculation engine |
| `workflow/` | Experiment state machine (9 states) and the 13 lifecycle stages |
| `assessment/` | Weighted, deterministic scoring with a safety gate |
| `execution/` | `RoboticsLabsService` and the persistence port (in-memory adapter by default) |
| `queries/` | Catalogue retrieval, equipment integration (Features 3 and 4) and traceability |
| `relationships/` | Lab and experiment relationship graph |
| `ai/` | Grounded context for the platform AI tutor, plus an output guard. The AI never calculates or scores. |
| `validators/` | Referential integrity checks against Features 1–5 |

Rules kept here:
- Model-specific values (rated payload, the standard's K and C, alarm thresholds, backlash limits) are `configurable` and have no default.
- Every invented number is a "Practice simulation" value.
- Every assessment result carries "Demonstrated in simulation. Not a licence or authorisation."

## Run the tests

The project has no test runner package, so compile with `tsc` and run Node's built-in runner:

```bash
OUT=.tmp-tests && npx tsc --outDir $OUT --module commonjs --moduleResolution node --target ES2020 --strict --skipLibCheck --noEmit false --incremental false --rootDir src/features/robotics $(find src/features/robotics/{knowledge,industry-map,parts-explorer,product-teardowns,learning-paths,robotics-labs} -name "*.ts") && echo '{"type":"commonjs"}' > $OUT/package.json && node --test $OUT/*/__tests__/*.test.js
```
