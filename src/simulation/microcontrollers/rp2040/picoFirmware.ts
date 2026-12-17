import type { FirmwareArtifact } from '../core/types';

const FLASH_START_ADDRESS = 0x10000000;

const UF2_MAGIC_START0 = 0x0a324655;
const UF2_MAGIC_START1 = 0x9e5d5157;
const UF2_MAGIC_END = 0x0ab16f30;
const UF2_FLAG_NOFLASH = 0x00000001;
const UF2_FLAG_FAMILY_ID_PRESENT = 0x00002000;
const RP2040_UF2_FAMILY_ID = 0xe48bff56;

const ELF_MAGIC0 = 0x7f;
const ELF_MAGIC1 = 0x45;
const ELF_MAGIC2 = 0x4c;
const ELF_MAGIC3 = 0x46;
const ELF_PT_LOAD = 1;

export interface ParsedRp2040Firmware {
  /** Flash image segments written starting at FLASH_START_ADDRESS (0x10000000) */
  flashWrites: Array<{ offset: number; data: Uint8Array }>;
  /** Initial boot PC override when loading raw/un-boot2 ELF; undefined lets B1 bootrom boot flash[0] */
  entryPointOverride?: number;
}

export function decodeBase64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function parseUf2ToFlashWrites(
  bytes: Uint8Array,
  flashCapacityBytes: number
): ParsedRp2040Firmware {
  if (bytes.byteLength < 512 || bytes.byteLength % 512 !== 0) {
    throw new Error(
      `Invalid UF2 size (${bytes.byteLength} bytes); expected a non-empty multiple of 512 bytes.`
    );
  }

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flashWrites: Array<{ offset: number; data: Uint8Array }> = [];
  const blockCount = bytes.byteLength / 512;
  let declaredBlockCount: number | undefined;
  const seenBlockNumbers = new Set<number>();

  for (let blockOffset = 0; blockOffset < bytes.byteLength; blockOffset += 512) {
    const magic0 = dv.getUint32(blockOffset, true);
    const magic1 = dv.getUint32(blockOffset + 4, true);
    const flags = dv.getUint32(blockOffset + 8, true);
    const targetAddr = dv.getUint32(blockOffset + 12, true);
    const payloadSize = dv.getUint32(blockOffset + 16, true);
    const blockNumber = dv.getUint32(blockOffset + 20, true);
    const totalBlocks = dv.getUint32(blockOffset + 24, true);
    const familyId = dv.getUint32(blockOffset + 28, true);
    const magicEnd = dv.getUint32(blockOffset + 508, true);

    if (
      magic0 !== UF2_MAGIC_START0 ||
      magic1 !== UF2_MAGIC_START1 ||
      magicEnd !== UF2_MAGIC_END
    ) {
      throw new Error(`Invalid UF2 block header at offset ${blockOffset}.`);
    }

    if (totalBlocks === 0 || totalBlocks !== blockCount || blockNumber >= totalBlocks) {
      throw new Error(`Invalid UF2 block numbering at offset ${blockOffset}.`);
    }
    if (declaredBlockCount !== undefined && declaredBlockCount !== totalBlocks) {
      throw new Error('UF2 blocks disagree about the total block count.');
    }
    declaredBlockCount = totalBlocks;
    if (seenBlockNumbers.has(blockNumber)) {
      throw new Error(`Duplicate UF2 block number ${blockNumber}.`);
    }
    seenBlockNumbers.add(blockNumber);

    if ((flags & UF2_FLAG_FAMILY_ID_PRESENT) === 0 || familyId !== RP2040_UF2_FAMILY_ID) {
      throw new Error(`UF2 block at offset ${blockOffset} is missing the RP2040 family identifier.`);
    }

    if ((flags & UF2_FLAG_NOFLASH) !== 0) {
      continue;
    }

    if (payloadSize === 0 || payloadSize > 476) {
      throw new Error(`UF2 block payloadSize (${payloadSize}) exceeds 476 bytes.`);
    }

    const flashEnd = FLASH_START_ADDRESS + flashCapacityBytes;
    if (targetAddr < FLASH_START_ADDRESS || targetAddr + payloadSize > flashEnd) {
      throw new Error(`UF2 flash block at offset ${blockOffset} targets memory outside RP2040 flash.`);
    }

    const start = targetAddr - FLASH_START_ADDRESS;
    const end = start + payloadSize;
    if (flashWrites.some((write) => start < write.offset + write.data.length && end > write.offset)) {
      throw new Error(`Overlapping UF2 flash block at offset ${blockOffset}.`);
    }
    flashWrites.push({
      offset: start,
      data: bytes.slice(blockOffset + 32, blockOffset + 32 + payloadSize),
    });
  }

  if (flashWrites.length === 0) {
    throw new Error('UF2 image contained no writable RP2040 flash blocks.');
  }

  return { flashWrites };
}

export function parseElf32ToFlashWrites(
  bytes: Uint8Array,
  flashCapacityBytes: number
): ParsedRp2040Firmware {
  if (
    bytes.byteLength < 52 ||
    bytes[0] !== ELF_MAGIC0 ||
    bytes[1] !== ELF_MAGIC1 ||
    bytes[2] !== ELF_MAGIC2 ||
    bytes[3] !== ELF_MAGIC3
  ) {
    throw new Error('Invalid ELF header.');
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eiClass = bytes[4];
  const eiData = bytes[5];
  const eMachine = dv.getUint16(18, true);
  const eVersion = dv.getUint32(20, true);
  const eEntry = dv.getUint32(24, true);
  const eEhSize = dv.getUint16(40, true);
  if (eiClass !== 1 || eiData !== 1 || eMachine !== 40 || eVersion !== 1) {
    throw new Error('Only 32-bit little-endian ARM ELF files are supported.');
  }
  if (eEhSize < 52) throw new Error('Invalid ELF header size.');

  const phoff = dv.getUint32(28, true);
  const phentsize = dv.getUint16(42, true);
  const phnum = dv.getUint16(44, true);
  if (phentsize < 32 || phoff + phentsize * phnum > bytes.byteLength) {
    throw new Error('ELF program header table is out of bounds.');
  }

  const flashWrites: Array<{ offset: number; data: Uint8Array }> = [];
  for (let i = 0; i < phnum; i++) {
    const off = phoff + i * phentsize;
    const pType = dv.getUint32(off, true);
    if (pType !== ELF_PT_LOAD) continue;
    const pOffset = dv.getUint32(off + 4, true);
    const pPaddr = dv.getUint32(off + 12, true);
    const pVaddr = dv.getUint32(off + 8, true);
    const pFilesz = dv.getUint32(off + 16, true);
    const pMemsz = dv.getUint32(off + 20, true);

    const loadAddr = pPaddr || pVaddr;
    if (pFilesz > pMemsz || pOffset + pFilesz > bytes.byteLength) {
      throw new Error(`ELF loadable segment ${i} has invalid file or memory bounds.`);
    }
    if (pFilesz > 0 && loadAddr >= FLASH_START_ADDRESS && loadAddr < FLASH_START_ADDRESS + flashCapacityBytes) {
      if (loadAddr + pFilesz > FLASH_START_ADDRESS + flashCapacityBytes) {
        throw new Error(`ELF loadable segment ${i} exceeds RP2040 flash capacity.`);
      }
      const start = loadAddr - FLASH_START_ADDRESS;
      const end = start + pFilesz;
      if (flashWrites.some((write) => start < write.offset + write.data.length && end > write.offset)) {
        throw new Error(`ELF loadable segment ${i} overlaps another flash segment.`);
      }
      flashWrites.push({
        offset: start,
        data: bytes.slice(pOffset, pOffset + pFilesz),
      });
    }
  }

  if (flashWrites.length === 0) {
    throw new Error('ELF image contained no PT_LOAD segments targeting RP2040 flash.');
  }

  const entryAddress = eEntry & ~1;
  const entryInFlash =
    entryAddress >= FLASH_START_ADDRESS &&
    entryAddress < FLASH_START_ADDRESS + flashCapacityBytes &&
    flashWrites.some((write) => entryAddress >= FLASH_START_ADDRESS + write.offset && entryAddress < FLASH_START_ADDRESS + write.offset + write.data.length);
  if (!entryInFlash) throw new Error('ELF entry point does not target a loaded RP2040 flash segment.');

  return { flashWrites, entryPointOverride: entryAddress };
}

export function parseRp2040Firmware(
  firmware: FirmwareArtifact | string,
  flashCapacityBytes: number
): ParsedRp2040Firmware {
  if (typeof firmware === 'string') {
    throw new Error(
      'RP2040 runtime requires a typed FirmwareArtifact ("uf2", "bin", or "elf"); raw string Intel HEX is unsupported.'
    );
  }

  if (
    firmware.format !== 'uf2' &&
    firmware.format !== 'bin' &&
    firmware.format !== 'elf'
  ) {
    throw new Error(
      `RP2040 runtime does not support firmware format "${firmware.format}". Supported formats: uf2, bin, elf.`
    );
  }

  const bytes =
    firmware.encoding === 'base64'
      ? decodeBase64ToBytes(firmware.payload)
      : new TextEncoder().encode(firmware.payload);

  if (firmware.format !== 'bin' && firmware.encoding !== 'base64') {
    throw new Error(`${firmware.format.toUpperCase()} firmware must use base64 binary encoding.`);
  }
  if (firmware.format === 'bin' && firmware.encoding !== 'base64') {
    throw new Error('BIN firmware must use base64 binary encoding.');
  }

  if (firmware.format === 'uf2') {
    return parseUf2ToFlashWrites(bytes, flashCapacityBytes);
  }
  if (firmware.format === 'elf') {
    return parseElf32ToFlashWrites(bytes, flashCapacityBytes);
  }

  if (bytes.byteLength === 0 || bytes.byteLength > flashCapacityBytes) {
    throw new Error(
      `Raw BIN image size (${bytes.byteLength} bytes) exceeds RP2040 flash (${flashCapacityBytes} bytes).`
    );
  }
  return {
    flashWrites: [{ offset: 0, data: bytes }],
  };
}
