/**
 * Pure TypeScript Intel HEX parser using Uint8Array/Uint16Array (zero Node Buffer dependency).
 * Works identically in browser Web Workers, Node.js, and Vitest.
 */
export function parseIntelHex(hex: string, maxFlashBytes = 32_768): Uint8Array {
  const flash = new Uint8Array(maxFlashBytes);
  flash.fill(0xff);

  let highAddress = 0;
  let sawEof = false;
  let highestAddr = 0;

  const lines = hex.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line[0] !== ':') {
      throw new Error(`Invalid Intel HEX line ${i + 1}: missing ':' prefix.`);
    }
    if (line.length < 11 || (line.length - 1) % 2 !== 0) {
      throw new Error(`Invalid Intel HEX line ${i + 1}: malformed length.`);
    }

    const byteCount = Number.parseInt(line.slice(1, 3), 16);
    const addr = Number.parseInt(line.slice(3, 7), 16);
    const recordType = Number.parseInt(line.slice(7, 9), 16);
    const expectedLen = 1 + 2 + 4 + 2 + byteCount * 2 + 2;
    if (
      !Number.isFinite(byteCount) ||
      !Number.isFinite(addr) ||
      !Number.isFinite(recordType) ||
      line.length !== expectedLen
    ) {
      throw new Error(`Invalid Intel HEX line ${i + 1}: record length mismatch.`);
    }

    let sum = byteCount + (addr >> 8) + (addr & 0xff) + recordType;
    const data = new Uint8Array(byteCount);
    for (let b = 0; b < byteCount; b++) {
      const val = Number.parseInt(line.slice(9 + b * 2, 11 + b * 2), 16);
      if (!Number.isFinite(val)) {
        throw new Error(`Invalid Intel HEX line ${i + 1}: non-hex byte.`);
      }
      data[b] = val;
      sum += val;
    }
    const checksum = Number.parseInt(line.slice(9 + byteCount * 2), 16);
    const computed = (0x100 - (sum & 0xff)) & 0xff;
    if (checksum !== computed) {
      throw new Error(
        `Intel HEX checksum mismatch on line ${i + 1}: expected 0x${computed.toString(16)}, got 0x${checksum.toString(16)}.`
      );
    }

    switch (recordType) {
      case 0x00: {
        const base = highAddress + addr;
        for (let b = 0; b < byteCount; b++) {
          const target = base + b;
          if (target >= maxFlashBytes) {
            throw new Error(
              `Firmware image exceeds ATmega328P flash capacity (${maxFlashBytes} bytes).`
            );
          }
          flash[target] = data[b];
          if (target + 1 > highestAddr) highestAddr = target + 1;
        }
        break;
      }
      case 0x01:
        sawEof = true;
        break;
      case 0x02:
        if (byteCount !== 2) {
          throw new Error(`Invalid extended segment address on line ${i + 1}.`);
        }
        highAddress = ((data[0] << 8) | data[1]) << 4;
        break;
      case 0x04:
        if (byteCount !== 2) {
          throw new Error(`Invalid extended linear address on line ${i + 1}.`);
        }
        highAddress = ((data[0] << 8) | data[1]) << 16;
        break;
      case 0x03:
      case 0x05:
        // Start address records are ignored for AVR flash loading
        break;
      default:
        throw new Error(`Unsupported Intel HEX record type 0x${recordType.toString(16)} on line ${i + 1}.`);
    }

    if (sawEof) break;
  }

  if (!sawEof) {
    throw new Error('Invalid Intel HEX: missing EOF (:00000001FF) record.');
  }
  if (highestAddr === 0) {
    throw new Error('Intel HEX image contains no program bytes.');
  }

  return flash;
}

export function parseIntelHexToProgMem(hex: string, maxFlashBytes = 32_768): Uint16Array {
  const bytes = parseIntelHex(hex, maxFlashBytes);
  return new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
}
