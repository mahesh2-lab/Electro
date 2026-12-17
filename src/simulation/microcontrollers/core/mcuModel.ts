import type { PlacedPart } from '../../../types/circuit';
import { formatValueWithUnit } from '../../../utils/units';
import type { DeviceSimulationModel } from '../../models';
import type { BoardDefinition, McuPinDefinition } from './types';

export function resolveGroundPinIds(board: BoardDefinition): readonly string[] {
  if (board.electrical.groundPinIds && board.electrical.groundPinIds.length > 0) {
    return board.electrical.groundPinIds;
  }
  const derived = board.pins
    .filter((p) => p.capabilities.includes('ground'))
    .map((p) => p.pinId);
  return derived.length > 0 ? derived : ['gnd1'];
}

function isGpioPin(pin: McuPinDefinition): boolean {
  return (
    pin.capabilities.includes('digital') || pin.capabilities.includes('analog')
  );
}

function isBoardPowered(
  board: BoardDefinition,
  part: PlacedPart,
  primaryGndPin: string,
  nodeV?: Record<string, number>,
  getNet?: (pinId: string) => string
): boolean {
  if (Boolean(part.properties.usbPowered ?? true)) return true;
  if (nodeV && getNet) {
    const vinPin = board.pins.find((p) => p.pinId === 'vin' || p.pinId === 'vsys' || p.pinId === 'vbus');
    if (vinPin) {
      const vVin = (nodeV[getNet(vinPin.pinId)] ?? 0) - (nodeV[getNet(primaryGndPin)] ?? 0);
      const minExternalV = board.vcc >= 4.5 ? 6.0 : Math.max(1.8, board.vcc + 0.3);
      if (vVin >= minExternalV) return true;
    }
  }
  return false;
}

/**
 * Builds an MCU-neutral MNA simulation model directly from a BoardDefinition's
 * pins and electrical specifications. Works for any MCU voltage level (5V AVR, 3.3V ARM/ESP32).
 */
export function createMicrocontrollerMnaModel(
  board: BoardDefinition
): DeviceSimulationModel {
  const groundPins = resolveGroundPinIds(board);
  const primaryGnd = groundPins[0] ?? 'gnd1';
  const internalShorts: [string, string][] = groundPins
    .slice(1)
    .map((pinId) => [primaryGnd, pinId]);
  for (const pin of board.pins) {
    if (pin.netAliasOf) internalShorts.push([pin.pinId, pin.netAliasOf]);
  }
  const gpioPins = board.pins.filter(isGpioPin);
  const elec = board.electrical;
  const gOut = 1 / elec.outputImpedanceOhms;
  const gPullUp = 1 / elec.pullUpImpedanceOhms;
  const gPullDown = 1 / (elec.pullDownImpedanceOhms ?? elec.pullUpImpedanceOhms);
  const gHiZ = 1 / elec.inputHiZImpedanceOhms;
  const rails = elec.powerRails ?? [];
  const primaryVccPin = elec.primaryVccPinId ?? rails.find((r) => r.kind === 'power')?.pinId ?? '5v';
  const primaryVccSpec = rails.find((r) => r.pinId === primaryVccPin);
  const primaryVccNominal = primaryVccSpec?.nominalVoltage ?? board.vcc;
  const primaryVccG = primaryVccSpec ? 1 / primaryVccSpec.impedanceOhms : 10;
  const railMaxCurrent = primaryVccSpec?.maxCurrentA ?? elec.maxRailCurrentA ?? 0.5;
  const builtInLedPin = elec.builtInLedPinId ?? 'd13';

  return {
    isPowerSource: true,
    groundPriority: 3,
    getGroundPinId: () => primaryGnd,
    isActiveSupply: (part) => Boolean(part.properties.usbPowered ?? true),
    getInternalShorts: () => internalShorts,
    stamp: ({ part, nodeV, getNet, addConductance, addCurrentSource, mcuContext }) => {
      const gndNet = getNet(primaryGnd);
      const powered = isBoardPowered(board, part, primaryGnd, nodeV, getNet);

      for (const rail of rails) {
        const railNet = getNet(rail.pinId);
        if (powered) {
          const g =
            rail.kind === 'reset'
              ? 1 / (rail.pullUpImpedanceOhms ?? 10_000)
              : 1 / Math.max(1e-4, rail.impedanceOhms);
          addConductance(railNet, gndNet, g);
          addCurrentSource(gndNet, railNet, rail.nominalVoltage * g);
        } else {
          addConductance(railNet, gndNet, gHiZ);
        }
      }

      const heldInReset = Boolean(mcuContext?.heldInResetByPart?.[part.id]);
      const partPins = mcuContext?.pinStatesByPart[part.id];

      for (const pin of gpioPins) {
        const pinNet = getNet(pin.pinId);
        if (!powered || heldInReset) {
          addConductance(pinNet, gndNet, gHiZ);
          continue;
        }

        const st = partPins?.[pin.pinId];
        if (!st || st.mode === 'input' || st.mode === 'analog' || st.mode === 'disconnected') {
          addConductance(pinNet, gndNet, gHiZ);
        } else if (st.mode === 'input_pullup') {
          addConductance(pinNet, gndNet, gPullUp);
          addCurrentSource(gndNet, pinNet, elec.logicHighV * gPullUp);
        } else if (st.mode === 'input_pulldown') {
          addConductance(pinNet, gndNet, gPullDown);
        } else if (st.mode === 'output_high') {
          const vTarget = st.drivenVoltage || elec.logicHighV;
          addConductance(pinNet, gndNet, gOut);
          addCurrentSource(gndNet, pinNet, vTarget * gOut);
        } else if (st.mode === 'output_low') {
          addConductance(pinNet, gndNet, gOut);
        } else {
          addConductance(pinNet, gndNet, gHiZ);
        }
      }
    },
    finalizeOutput: ({
      part,
      partLabel,
      nodeV,
      pinVoltages,
      getNet,
      addWarning,
      mcuContext,
    }) => {
      const powered = isBoardPowered(board, part, primaryGnd, nodeV, getNet);
      const heldInReset = Boolean(mcuContext?.heldInResetByPart?.[part.id]);
      const partPins = mcuContext?.pinStatesByPart[part.id];
      const visual = mcuContext?.visualByPart?.[part.id];

      const vGnd = pinVoltages[primaryGnd] ?? 0;
      const currents: Record<string, number> = {};
      const mcuPinModes: Record<string, string> = {};
      const overPins: string[] = [];

      for (const pin of gpioPins) {
        const vRel = (pinVoltages[pin.pinId] ?? vGnd) - vGnd;
        const st = partPins?.[pin.pinId];
        mcuPinModes[pin.pinId] = powered && !heldInReset && st ? st.mode : 'input';

        if (powered && !heldInReset && st) {
          if (st.mode === 'output_high') {
            const iOut = ((st.drivenVoltage || elec.logicHighV) - vRel) * gOut;
            currents[pin.pinId] = iOut;
            if (Math.abs(iOut) > elec.maxPinCurrentA * 1.05) {
              overPins.push(
                `${pin.pinId.toUpperCase()} (${formatValueWithUnit(Math.abs(iOut), 'A')})`
              );
            }
          } else if (st.mode === 'output_low') {
            const iOut = -vRel * gOut;
            currents[pin.pinId] = iOut;
            if (Math.abs(iOut) > elec.maxPinCurrentA * 1.05) {
              overPins.push(
                `${pin.pinId.toUpperCase()} (${formatValueWithUnit(Math.abs(iOut), 'A')})`
              );
            }
          } else if (st.mode === 'input_pullup') {
            currents[pin.pinId] = (elec.logicHighV - vRel) * gPullUp;
          } else if (st.mode === 'input_pulldown') {
            currents[pin.pinId] = -vRel * gPullDown;
          } else {
            currents[pin.pinId] = -vRel * gHiZ;
          }
        } else {
          currents[pin.pinId] = 0;
        }
      }

      const vPrimaryRail = (pinVoltages[primaryVccPin] ?? vGnd) - vGnd;
      const iPrimaryRail = powered
        ? Math.max(0, (primaryVccNominal - vPrimaryRail) * primaryVccG)
        : 0;
      currents[primaryVccPin] = iPrimaryRail;
      const railOvercurrent = powered && iPrimaryRail > railMaxCurrent * 1.1;

      if (overPins.length > 0 || railOvercurrent) {
        addWarning({
          id: `warn-mcu-oc-${part.id}`,
          severity: 'warning',
          code: 'OVERCURRENT',
          message:
            overPins.length > 0
              ? `${partLabel} GPIO overcurrent on ${overPins.join(', ')} (exceeds ${Math.round(elec.maxPinCurrentA * 1000)} mA ${board.mcu} pin limit; add a series resistor).`
              : `${partLabel} ${primaryVccPin.toUpperCase()} regulator current (${formatValueWithUnit(iPrimaryRail, 'A')}) exceeds ${Math.round(railMaxCurrent * 1000)} mA limit.`,
          partIds: [part.id],
          componentIds: [part.id],
        });
      }

      const ledPinState = partPins?.[builtInLedPin];
      const vLedPin = (pinVoltages[builtInLedPin] ?? vGnd) - vGnd;
      const mcuLedBrightness =
        visual?.builtInLedDuty !== undefined
          ? visual.builtInLedDuty
          : ledPinState?.mode === 'output_high'
            ? ledPinState.dutyCycle
            : powered && vLedPin > elec.logicHighV * 0.5
              ? 1
              : 0;

      return {
        currents,
        supplyVoltage: powered ? Math.max(0, vPrimaryRail) : 0,
        supplyCurrent: iPrimaryRail,
        supplyMode: powered ? 'CV' : 'OFF',
        mcuPowered: powered,
        mcuLedBrightness: powered ? mcuLedBrightness : 0,
        mcuTxActive: Boolean(powered && visual?.txActive),
        mcuRxActive: Boolean(powered && visual?.rxActive),
        mcuPinModes,
        overcurrent: overPins.length > 0 || railOvercurrent,
      };
    },
  };
}
