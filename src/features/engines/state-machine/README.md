# State-machine and alarm engine (plan engine E4)

Layer 3, shared engine: built once, used by labs and modules in several sectors.

What it does: modes, interlocks, sequences and timers; alarms with priority, latching and acknowledge.

Used by: robot pendant modes and PLC interlocks, BMS and contactor sequences, UPS/ATS/generator/CDU sequences, breaker switching, drone dock states

Owner: AI Data Center junior

Rules
1. Pure TypeScript logic with no React and no 3D inside the engine (`*.ts`), plus tests (`*.test.mjs`). Screens import it.
2. Ship one example from this sector and one from another sector, so the interface stays general.
3. No sector words in type names (`Interlock`, not `RobotInterlock`).
