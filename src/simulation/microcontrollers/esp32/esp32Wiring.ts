import type { BoardDefinition } from '../core/types';
import { pinKey } from '../../netlist';

const DEFAULT_SPI_DATA_PINS = [
  { mosi: 23, miso: 19 }, // VSPI
  { mosi: 13, miso: 12 }, // HSPI
] as const;

/** True when a default ESP32 SPI bus has a physical MOSI-to-MISO jumper. */
export function hasEsp32SpiLoopback(
  board: BoardDefinition,
  partId: string,
  pinNetMap: Record<string, string>,
): boolean {
  return DEFAULT_SPI_DATA_PINS.some(({ mosi, miso }) => {
    const mosiPin = board.pins.find((pin) => pin.gpioNumber === mosi);
    const misoPin = board.pins.find((pin) => pin.gpioNumber === miso);
    if (!mosiPin || !misoPin) return false;
    const mosiNet = pinNetMap[pinKey(partId, mosiPin.pinId)];
    const misoNet = pinNetMap[pinKey(partId, misoPin.pinId)];
    return Boolean(mosiNet && misoNet && mosiNet === misoNet);
  });
}
