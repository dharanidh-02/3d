# Network solver (plan engine E5)

Layer 3, shared engine: built once, used by labs and modules in several sectors.

What it does: electrical flow on a graph (sources, loads, breakers, redundancy paths) plus a lumped thermal/fluid network (pipes, pumps, heat exchangers, cold plates).

Used by: battery pack electrical and thermal model (EV), grid to UPS to rack power chain and liquid cooling loop (AI Data Center), PV string and microgrid (Renewables), drone power system (Aerospace)

Owner: EV Batteries junior

Rules
1. Pure TypeScript logic with no React and no 3D inside the engine (`*.ts`), plus tests (`*.test.mjs`). Screens import it.
2. Ship one example from this sector and one from another sector, so the interface stays general.
3. No sector words in type names (`Interlock`, not `RobotInterlock`).
