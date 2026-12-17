import type { BoardDefinition, McuPinElectricalState } from './types';

export function buildFullPinStateMap(
  board: BoardDefinition,
  currentVcc: number,
  gpioStates: Record<string, McuPinElectricalState>
): Record<string, McuPinElectricalState> {
  const out: Record<string, McuPinElectricalState> = { ...gpioStates };
  const railMap = new Map(
    (board.electrical.powerRails ?? []).map((r) => [r.pinId, r])
  );

  for (const pin of board.pins) {
    if (out[pin.pinId]) continue;
    const rail = railMap.get(pin.pinId);
    if (rail && (rail.kind === 'power' || rail.kind === 'ioref')) {
      out[pin.pinId] = {
        pinId: pin.pinId,
        mode: 'power',
        drivenVoltage:
          rail.pinId === board.electrical.primaryVccPinId
            ? currentVcc
            : rail.nominalVoltage,
        dutyCycle: 1,
        impedanceOhms: rail.impedanceOhms,
      };
    } else if (pin.capabilities.includes('ground')) {
      out[pin.pinId] = {
        pinId: pin.pinId,
        mode: 'ground',
        drivenVoltage: 0,
        dutyCycle: 0,
        impedanceOhms: 0.01,
      };
    } else {
      out[pin.pinId] = {
        pinId: pin.pinId,
        mode: 'input',
        drivenVoltage: 0,
        dutyCycle: 0,
        impedanceOhms: board.electrical.inputHiZImpedanceOhms,
      };
    }
  }
  return out;
}
