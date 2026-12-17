import { GPIOPinState, type RP2040 } from 'rp2040js';
import type {
  McuPinDefinition,
  McuPinElectricalState,
  McuPinMode,
} from '../core/types';
import { PICO_BUILTIN_LED_GPIO, PICO_BUILTIN_LED_PIN_ID } from './PicoPinMap';

export const RP2040_OUTPUT_IMPEDANCE_OHMS = 40;
export const RP2040_PULLUP_IMPEDANCE_OHMS = 50_000;
export const RP2040_PULLDOWN_IMPEDANCE_OHMS = 50_000;
export const RP2040_INPUT_HIZ_OHMS = 1e8;

interface TrackedRpGpio {
  pinId: string;
  gpioIndex: number;
  lastState: GPIOPinState;
  lastChangeNanos: number;
  highNanos: number;
  transitions: number;
  lastSampledHigh: boolean;
  connected: boolean;
}

/**
 * Bridges rp2040js GPIOPin instances (GP0..GP28 + GP25 onboard LED) with
 * nanosecond-resolution duty cycle accumulation (supporting WFI/sleep delays
 * and hardware PWM channels) and 3.3V Pull-Up / Pull-Down / Floating states.
 */
export class RP2040GPIOAdapter {
  private readonly tracked = new Map<string, TrackedRpGpio>();
  private readonly unsubscribers: Array<() => void> = [];
  private sliceStartNanos = 0;

  constructor(
    private readonly rp2040: RP2040,
    pins: readonly McuPinDefinition[],
    private readonly vcc = 3.3
  ) {
    const entries: Array<{ pinId: string; gpioIndex: number }> = [];
    for (const p of pins) {
      if (p.gpioNumber !== undefined) {
        entries.push({ pinId: p.pinId, gpioIndex: p.gpioNumber });
      }
    }
    if (!entries.some((e) => e.pinId === PICO_BUILTIN_LED_PIN_ID)) {
      entries.push({
        pinId: PICO_BUILTIN_LED_PIN_ID,
        gpioIndex: PICO_BUILTIN_LED_GPIO,
      });
    }

    for (const { pinId, gpioIndex } of entries) {
      const gpioPin = this.rp2040.gpio[gpioIndex];
      if (!gpioPin) continue;

      const entry: TrackedRpGpio = {
        pinId,
        gpioIndex,
        lastState: gpioPin.value,
        lastChangeNanos: this.rp2040.clock.nanos,
        highNanos: 0,
        transitions: 0,
        lastSampledHigh: false,
        connected: false,
      };
      this.tracked.set(pinId, entry);

      const unsub = gpioPin.addListener((nextState) => {
        const now = this.rp2040.clock.nanos;
        if (nextState !== entry.lastState) {
          const dt = Math.max(0, now - entry.lastChangeNanos);
          if (entry.lastState === GPIOPinState.High) {
            entry.highNanos += dt;
          }
          if (
            (entry.lastState === GPIOPinState.High &&
              nextState === GPIOPinState.Low) ||
            (entry.lastState === GPIOPinState.Low &&
              nextState === GPIOPinState.High)
          ) {
            entry.transitions++;
          }
          entry.lastState = nextState;
          entry.lastChangeNanos = now;

          if (!entry.connected) {
            if (nextState === GPIOPinState.InputPullUp) {
              entry.lastSampledHigh = true;
              gpioPin.setInputValue(true);
            } else if (nextState === GPIOPinState.InputPullDown) {
              entry.lastSampledHigh = false;
              gpioPin.setInputValue(false);
            }
          }
        }
      });
      this.unsubscribers.push(() => {
        unsub();
      });
    }
  }

  beginSlice(): void {
    const now = this.rp2040.clock.nanos;
    this.sliceStartNanos = now;
    for (const entry of this.tracked.values()) {
      const gpioPin = this.rp2040.gpio[entry.gpioIndex];
      if (!gpioPin) continue;
      entry.lastState = gpioPin.value;
      entry.lastChangeNanos = now;
      entry.highNanos = 0;
      entry.transitions = 0;
    }
  }

  applyExternalInputs(
    voltages: Record<string, number>,
    connectedPins: Record<string, boolean> = {},
    vcc = this.vcc
  ): void {
    const highThresh = Math.min(2.0, vcc * 0.6);
    const lowThresh = Math.min(0.8, vcc * 0.25);
    const midThresh = vcc * 0.45;

    for (const entry of this.tracked.values()) {
      const gpioPin = this.rp2040.gpio[entry.gpioIndex];
      if (!gpioPin) continue;

      const state = gpioPin.value;
      const isConnected = connectedPins[entry.pinId] ?? false;
      entry.connected = isConnected;

      if (state === GPIOPinState.High || state === GPIOPinState.Low) {
        entry.lastSampledHigh = state === GPIOPinState.High;
        continue;
      }

      if (state === GPIOPinState.InputPullUp) {
        if (!isConnected) {
          entry.lastSampledHigh = true;
          gpioPin.setInputValue(true);
        } else {
          const v = voltages[entry.pinId] ?? vcc;
          const nextHigh = v >= midThresh;
          entry.lastSampledHigh = nextHigh;
          gpioPin.setInputValue(nextHigh);
        }
        continue;
      }

      if (state === GPIOPinState.InputPullDown) {
        if (!isConnected) {
          entry.lastSampledHigh = false;
          gpioPin.setInputValue(false);
        } else {
          const v = voltages[entry.pinId] ?? 0;
          const nextHigh = v >= midThresh;
          entry.lastSampledHigh = nextHigh;
          gpioPin.setInputValue(nextHigh);
        }
        continue;
      }

      // Hi-Z input or BusKeeper
      if (!isConnected) {
        gpioPin.setInputValue(entry.lastSampledHigh);
        continue;
      }

      const v = voltages[entry.pinId] ?? 0;
      let nextHigh = entry.lastSampledHigh;
      if (v >= highThresh) {
        nextHigh = true;
      } else if (v <= lowThresh) {
        nextHigh = false;
      }
      entry.lastSampledHigh = nextHigh;
      gpioPin.setInputValue(nextHigh);
    }
  }

  collectSliceStates(vcc = this.vcc): {
    pinStates: Record<string, McuPinElectricalState>;
    floatingInputPins: string[];
  } {
    const now = this.rp2040.clock.nanos;
    const totalSliceNanos = Math.max(1, now - this.sliceStartNanos);
    const pinStates: Record<string, McuPinElectricalState> = {};
    const floatingInputPins: string[] = [];

    for (const entry of this.tracked.values()) {
      const gpioPin = this.rp2040.gpio[entry.gpioIndex];
      if (!gpioPin) continue;

      const state = gpioPin.value;
      const dt = Math.max(0, now - entry.lastChangeNanos);
      const totalHighNanos =
        entry.highNanos + (state === GPIOPinState.High ? dt : 0);

      let mode: McuPinMode;
      let drivenVoltage = 0;
      let dutyCycle = 0;
      let impedanceOhms = RP2040_INPUT_HIZ_OHMS;
      let pwmFrequencyHz: number | undefined;
      let floating = false;

      if (
        entry.transitions >= 2 &&
        (state === GPIOPinState.High || state === GPIOPinState.Low)
      ) {
        dutyCycle = Math.max(0, Math.min(1, totalHighNanos / totalSliceNanos));
        mode = dutyCycle >= 0.5 ? 'output_high' : 'output_low';
        drivenVoltage = dutyCycle * vcc;
        impedanceOhms = RP2040_OUTPUT_IMPEDANCE_OHMS;
        const sliceSec = totalSliceNanos / 1e9;
        if (sliceSec > 0) {
          pwmFrequencyHz = Math.round(entry.transitions / 2 / sliceSec);
        }
      } else if (state === GPIOPinState.High) {
        mode = 'output_high';
        drivenVoltage = vcc;
        dutyCycle = 1;
        impedanceOhms = RP2040_OUTPUT_IMPEDANCE_OHMS;
      } else if (state === GPIOPinState.Low) {
        mode = 'output_low';
        drivenVoltage = 0;
        dutyCycle = 0;
        impedanceOhms = RP2040_OUTPUT_IMPEDANCE_OHMS;
      } else if (state === GPIOPinState.InputPullUp) {
        mode = 'input_pullup';
        drivenVoltage = vcc;
        dutyCycle = 1;
        impedanceOhms = RP2040_PULLUP_IMPEDANCE_OHMS;
      } else if (state === GPIOPinState.InputPullDown) {
        mode = 'input_pulldown';
        drivenVoltage = 0;
        dutyCycle = 0;
        impedanceOhms = RP2040_PULLDOWN_IMPEDANCE_OHMS;
      } else {
        mode = 'input';
        drivenVoltage = 0;
        dutyCycle = 0;
        impedanceOhms = RP2040_INPUT_HIZ_OHMS;
        if (!entry.connected && entry.pinId !== PICO_BUILTIN_LED_PIN_ID) {
          floating = true;
          floatingInputPins.push(entry.pinId);
        }
      }

      pinStates[entry.pinId] = {
        pinId: entry.pinId,
        mode,
        drivenVoltage,
        driverVoltageNominal: vcc,
        dutyCycle,
        ...(pwmFrequencyHz !== undefined ? { pwmFrequencyHz } : {}),
        impedanceOhms,
        ...(floating ? { floating: true } : {}),
        sampledHigh: entry.lastSampledHigh,
      };
    }

    return { pinStates, floatingInputPins };
  }

  dispose(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
