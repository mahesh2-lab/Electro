import { AVRADC, adcConfig, type CPU } from 'avr8js';
import type { McuPinDefinition } from '../../core/types';

/**
 * Bridges CircuitBench analog pin node voltages (A0..A5, 5V/AVCC, AREF)
 * into avr8js AVRADC peripheral channels.
 */
export class AVRADCAdapter {
  readonly adc: AVRADC;
  private readonly channelToPinId = new Map<number, string>();
  private readonly lastVoltages: Record<string, number> = {};

  constructor(cpu: CPU, pins: readonly McuPinDefinition[], defaultVcc = 5.0) {
    this.adc = new AVRADC(cpu, adcConfig);
    this.adc.avcc = defaultVcc;
    this.adc.aref = defaultVcc;

    for (const pin of pins) {
      if (pin.adcChannel !== undefined) {
        this.channelToPinId.set(pin.adcChannel, pin.pinId);
        this.adc.channelValues[pin.adcChannel] = 0;
        this.lastVoltages[pin.pinId] = 0;
      }
    }
  }

  applyAnalogVoltages(
    voltages: Record<string, number>,
    connectedPins: Record<string, boolean> = {},
    vcc = 5.0,
    aref?: number
  ): void {
    this.adc.avcc = Math.max(1.8, Math.min(5.5, vcc));
    if (connectedPins.aref && aref !== undefined && Number.isFinite(aref)) {
      this.adc.aref = Math.max(0, Math.min(5.5, aref));
    } else {
      this.adc.aref = this.adc.avcc;
    }

    for (const [channel, pinId] of this.channelToPinId.entries()) {
      const v = connectedPins[pinId] ? (voltages[pinId] ?? 0) : 0;
      const clamped = Math.max(0, Math.min(5.5, Number.isFinite(v) ? v : 0));
      this.adc.channelValues[channel] = clamped;
      this.lastVoltages[pinId] = clamped;
    }
  }

  getChannelVoltages(): Record<string, number> {
    return { ...this.lastVoltages };
  }
}
