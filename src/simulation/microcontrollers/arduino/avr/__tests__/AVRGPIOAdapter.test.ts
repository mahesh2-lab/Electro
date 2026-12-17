import { CPU, portBConfig } from 'avr8js';
import { expect, it } from 'vitest';
import { ARDUINO_UNO_BOARD } from '../../boards/ArduinoUno';
import { AVRGPIOAdapter } from '../AVRGPIOAdapter';

it('distinguishes an isolated digital change from a repeating servo pulse on D9', () => {
  const cpu = new CPU(new Uint16Array(16_384), 2_048);
  const gpio = new AVRGPIOAdapter(cpu, ARDUINO_UNO_BOARD.pins);
  const d9 = 1 << 1;
  cpu.writeData(portBConfig.DDR, d9);
  function sample(micros: number, high: boolean) {
    gpio.beginSlice();
    cpu.cycles += micros * 16;
    cpu.writeData(portBConfig.PORT, high ? d9 : 0);
    return gpio.collectSliceStates(16_000_000).pinStates.d9;
  }

  sample(0, true);
  sample(1500, false);
  expect(sample(18500, true).dutyCycle).toBe(1);
  sample(1500, false);
  const pulse = sample(18500, true);
  expect(pulse.pwmFrequencyHz).toBe(50);
  expect(pulse.dutyCycle).toBeCloseTo(0.075, 5);
  expect(sample(2000, false).dutyCycle).toBeCloseTo(0.1, 5);
  expect(sample(70000, false).dutyCycle).toBe(0);
});
