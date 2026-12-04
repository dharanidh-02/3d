# Fault engine (plan engine E3)

Layer 3, shared engine: built once, used by labs and modules in several sectors.

What it does: fault library, fault injection, symptom spread, hidden ground truth, hint budget, Guided/Standard/Expert levels.

Used by: Industry Scenarios in all sectors (robot encoder and servo faults, battery isolation faults, cooling pump failures, PV string faults, drone link loss)

Owner: Aerospace junior

Rules
1. Pure TypeScript logic with no React and no 3D inside the engine (`*.ts`), plus tests (`*.test.mjs`). Screens import it.
2. Ship one example from this sector and one from another sector, so the interface stays general.
3. No sector words in type names (`Interlock`, not `RobotInterlock`).
