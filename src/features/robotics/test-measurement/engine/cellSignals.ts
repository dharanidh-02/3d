/**
 * Task 13 Test & Measurement Lab: the signals of the practice robot cell, read from the
 * engines of the other labs. Nothing is simulated here:
 *   - PLC inputs and outputs : the cell PLC program of the Control Logic Lab, as run by the
 *                              Machine Operation engine (getCellIo)
 *   - machine and alarm state: the Machine Operation engine
 *   - safety-device states   : the Safety & Procedures Lab cell
 *   - joint angles           : the System Simulation Lab robot model
 */

import { getActiveAlarms, getCellIo } from '../../machine-operation/engine/machine';
import { curtainEvaluation, estopChainHealthy, isRunning, scannerZone, type SafetyCellState } from '../../safety-procedures/engine/cell';
import { toDeg } from '../../system-simulation/engine/math';
import { GENERIC_SIX_AXIS } from '../../system-simulation/engine/robot';
import type { SignalSample } from './signals';

export const ROBOT_CELL_NAME = 'Practice robot cell 1 (shared engines)';

export function robotCellSignals(cell: SafetyCellState): SignalSample[] {
    const digital = (id: string, name: string, group: string, on: boolean, labels?: [string, string]): SignalSample => ({ id, name, group, type: 'digital', value: on ? 1 : 0, unit: '', labels });
    const samples: SignalSample[] = getCellIo(cell.machine).map((p) => digital(`PLC.${p.name}`, `${p.name} (${p.kind === 'input' ? 'PLC input' : 'PLC output'} ${p.address})`, p.kind === 'input' ? 'Cell PLC inputs' : 'Cell PLC outputs', p.value === true));
    const zone = scannerZone(cell);
    samples.push(
        digital('SAFE.estop-chain', 'Emergency-stop chain', 'Safety devices', estopChainHealthy(cell), ['Open', 'Closed']),
        digital('SAFE.estop-latch', 'Emergency stop latch', 'Safety devices', cell.machine.estopLatched, ['Not latched', 'Latched']),
        digital('SAFE.protective-latch', 'Protective stop latch', 'Safety devices', cell.protectiveLatched, ['Not latched', 'Latched']),
        digital('SAFE.scanner-protective', 'Scanner protective field', 'Safety devices', zone === 'protective', ['Clear', 'Occupied']),
        digital('SAFE.scanner-warning', 'Scanner warning field', 'Safety devices', zone === 'warning', ['Clear', 'Occupied']),
        digital('SAFE.curtain', 'Light curtain outputs', 'Safety devices', curtainEvaluation(cell).status === 'clear', ['OFF', 'ON']),
        digital('MACH.running', 'Program running', 'Machine', isRunning(cell), ['Stopped', 'Running'])
    );
    samples.push({ id: 'MACH.speed', name: 'Program speed', group: 'Machine', type: 'analog', value: cell.machine.speedPercent, unit: '%' });
    samples.push({ id: 'MACH.alarms', name: 'Active machine alarms', group: 'Machine', type: 'analog', value: getActiveAlarms(cell.machine).length, unit: '' });
    GENERIC_SIX_AXIS.joints.forEach((joint, i) => samples.push({ id: `ROBOT.${joint.id}`, name: `${joint.name} angle`, group: 'Robot joints', type: 'analog', value: toDeg(cell.machine.robot.joints[i]), unit: 'deg' }));
    return samples;
}
