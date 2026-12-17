import { describe, expect, it } from 'vitest';
import type { FirmwareArtifact } from '../core/types';
import {
  parseElf32ToFlashWrites,
  parseRp2040Firmware,
  parseUf2ToFlashWrites,
} from '../rp2040/picoFirmware';

const FLASH_START = 0x10000000;
const FLASH_BYTES = 2 * 1024 * 1024;
const RP2040_FAMILY_ID = 0xe48bff56;

function makeUf2Block(options: { blockNumber?: number; target?: number; familyId?: number } = {}): Uint8Array {
  const block = new Uint8Array(512);
  const view = new DataView(block.buffer);
  view.setUint32(0, 0x0a324655, true);
  view.setUint32(4, 0x9e5d5157, true);
  view.setUint32(8, 0x2000, true);
  view.setUint32(12, options.target ?? FLASH_START, true);
  view.setUint32(16, 4, true);
  view.setUint32(20, options.blockNumber ?? 0, true);
  view.setUint32(24, 1, true);
  view.setUint32(28, options.familyId ?? RP2040_FAMILY_ID, true);
  block.set([1, 2, 3, 4], 32);
  view.setUint32(508, 0x0ab16f30, true);
  return block;
}

function makeElf(options: { machine?: number; programOffset?: number } = {}): Uint8Array {
  const elf = new Uint8Array(0x104);
  const view = new DataView(elf.buffer);
  elf.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1]);
  view.setUint16(16, 2, true);
  view.setUint16(18, options.machine ?? 40, true);
  view.setUint32(20, 1, true);
  view.setUint32(24, FLASH_START, true);
  view.setUint32(28, 52, true);
  view.setUint16(40, 52, true);
  view.setUint16(42, 32, true);
  view.setUint16(44, 1, true);
  view.setUint32(52, 1, true);
  view.setUint32(56, options.programOffset ?? 0x100, true);
  view.setUint32(60, FLASH_START, true);
  view.setUint32(64, FLASH_START, true);
  view.setUint32(68, 4, true);
  view.setUint32(72, 4, true);
  elf.set([1, 2, 3, 4], 0x100);
  return elf;
}

function artifact(format: 'uf2' | 'elf' | 'bin', bytes: Uint8Array): FirmwareArtifact {
  return {
    format,
    boardId: 'rpi-pico',
    toolchainId: 'arduino-cli-rp2040',
    payload: Buffer.from(bytes).toString('base64'),
    encoding: 'base64',
  };
}

describe('RP2040 firmware artifact validation', () => {
  it('accepts an RP2040 UF2 block with valid numbering and maps its flash payload', () => {
    const parsed = parseUf2ToFlashWrites(makeUf2Block(), FLASH_BYTES);
    expect(parsed.flashWrites).toHaveLength(1);
    expect([...parsed.flashWrites[0].data]).toEqual([1, 2, 3, 4]);
  });

  it('rejects UF2 images for another family and blocks targeting outside flash', () => {
    expect(() =>
      parseUf2ToFlashWrites(makeUf2Block({ familyId: 0 }), FLASH_BYTES)
    ).toThrow(/RP2040 family/i);
    expect(() =>
      parseUf2ToFlashWrites(makeUf2Block({ target: FLASH_START - 4 }), FLASH_BYTES)
    ).toThrow(/outside RP2040 flash/i);
  });

  it('validates ELF machine, program table bounds and returns the entry point', () => {
    const parsed = parseElf32ToFlashWrites(makeElf(), FLASH_BYTES);
    expect(parsed.entryPointOverride).toBe(FLASH_START);
    expect([...parsed.flashWrites[0].data]).toEqual([1, 2, 3, 4]);
    expect(() => parseElf32ToFlashWrites(makeElf({ machine: 3 }), FLASH_BYTES)).toThrow(/ARM ELF/i);
    expect(() => parseElf32ToFlashWrites(makeElf({ programOffset: 0xfffffff0 }), FLASH_BYTES)).toThrow(/bounds/i);
  });

  it('requires binary artifact encoding for RP2040 ELF, UF2 and BIN formats', () => {
    expect(() =>
      parseRp2040Firmware(
        { ...artifact('bin', new Uint8Array([1])), encoding: 'utf-8', payload: 'x' },
        FLASH_BYTES
      )
    ).toThrow(/base64 binary encoding/i);
  });
});
