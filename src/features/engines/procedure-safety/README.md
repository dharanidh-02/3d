# Procedure and safety gate (plan engine E6)

Layer 3, shared engine: built once, used by labs and modules in several sectors.

What it does: step-by-step procedures (SOP, lockout/tagout, permit-to-work) with hold points; any unsafe step fails the task.

Used by: robot cell entry and lockout, HV de-energisation, data-center MOPs, grid switching and permit-to-work, MRO release

Owner: Renewables junior

Rules
1. Pure TypeScript logic with no React and no 3D inside the engine (`*.ts`), plus tests (`*.test.mjs`). Screens import it.
2. Ship one example from this sector and one from another sector, so the interface stays general.
3. No sector words in type names (`Interlock`, not `RobotInterlock`).
