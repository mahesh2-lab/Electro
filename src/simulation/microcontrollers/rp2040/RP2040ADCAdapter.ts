import type { RP2040 } from 'rp2040js';
import type { McuPinDefinition } from '../core/types';

/**
 * Maps Cirkit analog voltages on Pico ADC pins (GP26/ADC0..GP28/ADC2) into
 * rp2040js RPADC 12-bit integer channelValues (0..4095) referenced to ADC_VREF (default 3.3V).
 */
export class RP2040ADCAdapter {
  private readonly channelToPinId = new Map<number, string>();
  private readonly lastVoltages: Record<string, number> = {};

  constructor(
    private readonly rp2040: RP2040,
    pins: readonly McuPinDefinition[],
    private readonly defaultVref = 3.3
  ) {
    for (const pin of pins) {
      if (pin.adcChannel !== undefined) {
        this.channelToPinId.set(pin.adcChannel, pin.pinId);
        this.rp2040.adc.channelValues[pin.adcChannel] = 0;
        this.lastVoltages[pin.pinId] = 0;
      }
    }
  }

  applyAnalogVoltages(
    voltages: Record<string, number>,
    connectedPins: Record<string, boolean> = {},
    vref = this.defaultVref
  ): void {
    const safeVref =
      Number.isFinite(vref) && vref > 0.5 ? Math.min(3.6, vref) : this.defaultVref;

    for (const [channel, pinId] of this.channelToPinId.entries()) {
      const v = connectedPins[pinId] ? (voltages[pinId] ?? 0) : 0;
      const clampedV = Math.max(0, Math.min(safeVref, Number.isFinite(v) ? v : 0));
      const counts = Math.max(
        0,
        Math.min(4095, Math.round((clampedV / safeVref) * 4095))
      );
      this.rp2040.adc.channelValues[channel] = counts;
      this.lastVoltages[pinId] = clampedV;
    }
  }

  getChannelVoltages(): Record<string, number> {
    return { ...this.lastVoltages };
  }
}
