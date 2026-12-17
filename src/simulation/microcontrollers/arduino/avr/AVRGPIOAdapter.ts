import {
  AVRIOPort,
  PinState,
  portBConfig,
  portCConfig,
  portDConfig,
  type CPU,
} from 'avr8js';
import type {
  AvrPortName,
  McuPinDefinition,
  McuPinElectricalState,
  McuPinMode,
} from '../../core/types';

export const AVR_OUTPUT_IMPEDANCE_OHMS = 30;
export const AVR_PULLUP_IMPEDANCE_OHMS = 35_000;
export const AVR_INPUT_HIZ_OHMS = 1e8;

const CMOS_HIGH_THRESHOLD_V = 3.0;
const CMOS_LOW_THRESHOLD_V = 1.5;

interface TrackedPinAccum {
  def: McuPinDefinition & { port: AvrPortName; bit: number };
  lastState: PinState;
  lastChangeCycle: number;
  highCycles: number;
  transitions: number;
  lastSampledHigh: boolean;
  connected: boolean;
  lastPwmDutyCycle?: number;
  lastPwmFrequencyHz?: number;
  lastPwmCycle?: number;
  lastPulseRisingCycle?: number;
  lastPulseWidthCycles?: number;
  lastPulsePeriodCycles?: number;
  repeatingPulse?: boolean;
  lastPulseEdgeCycle?: number;
}

/**
 * Bridges avr8js AVRIOPort (Ports B, C, D) with cycle-accurate PWM/toggle duty tracking
 * and electrical input sampling (respecting INPUT, INPUT_PULLUP, and floating pins).
 */
export class AVRGPIOAdapter {
  readonly portB: AVRIOPort;
  readonly portC: AVRIOPort;
  readonly portD: AVRIOPort;

  private readonly ports: Record<AvrPortName, AVRIOPort>;
  private readonly trackedPins = new Map<string, TrackedPinAccum>();
  private readonly portPinIndex: Record<AvrPortName, (TrackedPinAccum | undefined)[]> = {
    B: new Array(8),
    C: new Array(8),
    D: new Array(8),
  };

  private sliceStartCycle = 0;

  constructor(
    private readonly cpu: CPU,
    pins: readonly McuPinDefinition[],
    private readonly vcc = 5.0
  ) {
    this.portB = new AVRIOPort(cpu, portBConfig);
    this.portC = new AVRIOPort(cpu, portCConfig);
    this.portD = new AVRIOPort(cpu, portDConfig);
    this.ports = { B: this.portB, C: this.portC, D: this.portD };

    for (const pin of pins) {
      if (!pin.port || pin.bit === undefined) continue;
      const tracked: TrackedPinAccum = {
        def: pin as McuPinDefinition & { port: AvrPortName; bit: number },
        lastState: this.ports[pin.port].pinState(pin.bit),
        lastChangeCycle: cpu.cycles,
        highCycles: 0,
        transitions: 0,
        lastSampledHigh: false,
        connected: false,
      };
      this.trackedPins.set(pin.pinId, tracked);
      this.portPinIndex[pin.port][pin.bit] = tracked;
    }

    this.attachPortListener('B', this.portB);
    this.attachPortListener('C', this.portC);
    this.attachPortListener('D', this.portD);
  }

  private attachPortListener(portName: AvrPortName, port: AVRIOPort): void {
    port.addListener(() => {
      const now = this.cpu.cycles;
      const list = this.portPinIndex[portName];
      for (let bit = 0; bit < 8; bit++) {
        const tracked = list[bit];
        if (!tracked) continue;
        const nextState = port.pinState(bit);
        if (nextState !== tracked.lastState) {
          const dt = Math.max(0, now - tracked.lastChangeCycle);
          if (tracked.lastState === PinState.High) {
            tracked.highCycles += dt;
          }
          if (
            (tracked.lastState === PinState.High && nextState === PinState.Low) ||
            (tracked.lastState === PinState.Low && nextState === PinState.High)
          ) {
            tracked.transitions++;
            tracked.lastPulseEdgeCycle = now;
            if (nextState === PinState.High) {
              const rise = tracked.lastPulseRisingCycle;
              if (rise !== undefined && now > rise) {
                // A single HIGH-LOW-HIGH sequence can be an ordinary button change.
                const period = now - rise;
                const previous = tracked.lastPulsePeriodCycles;
                tracked.repeatingPulse = previous !== undefined && Math.abs(period - previous) <= previous * 0.1;
                tracked.lastPulsePeriodCycles = period;
              }
              tracked.lastPulseRisingCycle = now;
            } else if (tracked.lastPulseRisingCycle !== undefined) {
              tracked.lastPulseWidthCycles = now - tracked.lastPulseRisingCycle;
            }
          }
          tracked.lastState = nextState;
          tracked.lastChangeCycle = now;
          if (nextState === PinState.InputPullUp && !tracked.connected) {
            tracked.lastSampledHigh = true;
            port.setPin(bit, true);
          }
        }
      }
    });
  }

  beginSlice(): void {
    const now = this.cpu.cycles;
    this.sliceStartCycle = now;
    for (const tracked of this.trackedPins.values()) {
      tracked.lastState = this.ports[tracked.def.port].pinState(tracked.def.bit);
      tracked.lastChangeCycle = now;
      tracked.highCycles = 0;
      tracked.transitions = 0;
    }
  }

  applyExternalInputs(
    voltages: Record<string, number>,
    connectedPins: Record<string, boolean> = {},
    vcc = this.vcc
  ): void {
    const pullupThreshold = Math.min(2.2, vcc * 0.45);
    const highThresh = Math.min(CMOS_HIGH_THRESHOLD_V, vcc * 0.6);
    const lowThresh = Math.min(CMOS_LOW_THRESHOLD_V, vcc * 0.3);

    for (const tracked of this.trackedPins.values()) {
      const { pinId, port, bit } = tracked.def;
      const avrPort = this.ports[port];
      const state = avrPort.pinState(bit);
      const isConnected = connectedPins[pinId] ?? false;
      tracked.connected = isConnected;

      if (state === PinState.High || state === PinState.Low) {
        // Driven by MCU itself; keep internal sample synchronized
        tracked.lastSampledHigh = state === PinState.High;
        continue;
      }

      if (state === PinState.InputPullUp) {
        if (!isConnected) {
          tracked.lastSampledHigh = true;
          avrPort.setPin(bit, true);
        } else {
          const v = voltages[pinId] ?? vcc;
          const nextHigh = v >= pullupThreshold;
          tracked.lastSampledHigh = nextHigh;
          avrPort.setPin(bit, nextHigh);
        }
        continue;
      }

      // PinState.Input (Hi-Z)
      if (!isConnected) {
        // Floating input: do NOT coerce disconnected pins to LOW blindly;
        // retain prior/floating electrical sample and mark floating in diagnostics.
        avrPort.setPin(bit, tracked.lastSampledHigh);
        continue;
      }

      const v = voltages[pinId] ?? 0;
      let nextHigh = tracked.lastSampledHigh;
      if (v >= highThresh) {
        nextHigh = true;
      } else if (v <= lowThresh) {
        nextHigh = false;
      }
      tracked.lastSampledHigh = nextHigh;
      avrPort.setPin(bit, nextHigh);
    }
  }

  collectSliceStates(clockHz: number, vcc = this.vcc): {
    pinStates: Record<string, McuPinElectricalState>;
    floatingInputPins: string[];
  } {
    const now = this.cpu.cycles;
    const totalSliceCycles = Math.max(1, now - this.sliceStartCycle);
    const pinStates: Record<string, McuPinElectricalState> = {};
    const floatingInputPins: string[] = [];

    for (const tracked of this.trackedPins.values()) {
      const { pinId, port, bit } = tracked.def;
      const state = this.ports[port].pinState(bit);
      const dt = Math.max(0, now - tracked.lastChangeCycle);
      const totalHighCycles =
        tracked.highCycles + (state === PinState.High ? dt : 0);

      let mode: McuPinMode;
      let drivenVoltage = 0;
      let dutyCycle = 0;
      let impedanceOhms = AVR_INPUT_HIZ_OHMS;
      let pwmFrequencyHz: number | undefined;
      let floating = false;
      const pulseIsFresh = tracked.repeatingPulse && tracked.lastPulseEdgeCycle !== undefined &&
        now - tracked.lastPulseEdgeCycle <= clockHz * 0.06 &&
        tracked.lastPulseWidthCycles !== undefined &&
        tracked.lastPulsePeriodCycles !== undefined &&
        tracked.lastPulsePeriodCycles > 0;

      if (pulseIsFresh && (state === PinState.High || state === PinState.Low)) {
        dutyCycle = Math.max(0, Math.min(1, tracked.lastPulseWidthCycles! / tracked.lastPulsePeriodCycles!));
        pwmFrequencyHz = clockHz / tracked.lastPulsePeriodCycles!;
        mode = dutyCycle >= 0.5 ? 'output_high' : 'output_low';
        drivenVoltage = dutyCycle * vcc;
        impedanceOhms = AVR_OUTPUT_IMPEDANCE_OHMS;
      } else if (tracked.transitions >= 2 && (state === PinState.High || state === PinState.Low)) {
        dutyCycle = Math.max(0, Math.min(1, totalHighCycles / totalSliceCycles));
        mode = dutyCycle >= 0.5 ? 'output_high' : 'output_low';
        drivenVoltage = dutyCycle * vcc;
        impedanceOhms = AVR_OUTPUT_IMPEDANCE_OHMS;
        const sliceSec = totalSliceCycles / clockHz;
        if (sliceSec > 0) {
          pwmFrequencyHz = Math.round((tracked.transitions / 2) / sliceSec);
        }
        tracked.lastPwmDutyCycle = dutyCycle;
        tracked.lastPwmFrequencyHz = pwmFrequencyHz;
        tracked.lastPwmCycle = now;
      } else if (
        tracked.lastPwmDutyCycle !== undefined &&
        tracked.lastPwmCycle !== undefined &&
        now - tracked.lastPwmCycle <= clockHz * 0.005 &&
        (state === PinState.High || state === PinState.Low)
      ) {
        // Deterministic stepping can end on a short slice wholly inside one
        // PWM phase. Keep the most recent full-waveform measurement for at
        // most 5 ms so the final phase does not turn a PWM output into a DC
        // low/high reading. A persistent digital write naturally expires.
        dutyCycle = tracked.lastPwmDutyCycle;
        pwmFrequencyHz = tracked.lastPwmFrequencyHz;
        mode = dutyCycle >= 0.5 ? 'output_high' : 'output_low';
        drivenVoltage = dutyCycle * vcc;
        impedanceOhms = AVR_OUTPUT_IMPEDANCE_OHMS;
      } else if (state === PinState.High) {
        mode = 'output_high';
        drivenVoltage = vcc;
        dutyCycle = 1;
        impedanceOhms = AVR_OUTPUT_IMPEDANCE_OHMS;
      } else if (state === PinState.Low) {
        mode = 'output_low';
        drivenVoltage = 0;
        dutyCycle = 0;
        impedanceOhms = AVR_OUTPUT_IMPEDANCE_OHMS;
      } else if (state === PinState.InputPullUp) {
        mode = 'input_pullup';
        drivenVoltage = vcc;
        dutyCycle = 1;
        impedanceOhms = AVR_PULLUP_IMPEDANCE_OHMS;
      } else {
        mode = 'input';
        drivenVoltage = 0;
        dutyCycle = 0;
        impedanceOhms = AVR_INPUT_HIZ_OHMS;
        if (!tracked.connected) {
          floating = true;
          floatingInputPins.push(pinId);
        }
      }

      pinStates[pinId] = {
        pinId,
        mode,
        drivenVoltage,
        driverVoltageNominal: vcc,
        dutyCycle,
        ...(pwmFrequencyHz !== undefined ? { pwmFrequencyHz } : {}),
        impedanceOhms,
        ...(floating ? { floating: true } : {}),
        sampledHigh: tracked.lastSampledHigh,
      };
    }

    return { pinStates, floatingInputPins };
  }
}
