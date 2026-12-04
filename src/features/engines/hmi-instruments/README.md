# HMI and instruments kit (plan engine E7)

Layer 3, shared engine: built once, used by labs and modules in several sectors.

What it does: generic, unbranded operator panels, alarm lists, trend charts, SPC charts and virtual meters.

Used by: operator screens, alarm lists and meters in every sector's labs and Industry Scenarios

Owner: Robotics junior

Rules
1. Pure TypeScript logic with no React and no 3D inside the engine (`*.ts`), plus tests (`*.test.mjs`). Screens import it.
2. Ship one example from this sector and one from another sector, so the interface stays general.
3. No sector words in type names (`Interlock`, not `RobotInterlock`).
