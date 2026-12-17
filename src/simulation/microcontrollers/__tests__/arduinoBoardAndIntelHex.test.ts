import { describe, expect, it } from 'vitest';
import '../arduino/boards/ArduinoUno';
import '../arduino/avr/AVRRuntime';
import {
  ARDUINO_UNO_ADC_PINS,
  ARDUINO_UNO_GPIO_PINS,
  ARDUINO_UNO_PIN_BY_ID,
} from '../arduino/boards/ArduinoPinMap';
import { ARDUINO_UNO_BOARD } from '../arduino/boards/ArduinoUno';
import {
  parseIntelHex,
  parseIntelHexToProgMem,
} from '../arduino/avr/intelHex';
import {
  parseCompilerDiagnostics,
} from '../arduino/compiler/CompilerDiagnostics';
import { validateCompilationRequest } from '../arduino/compiler/ArduinoCompiler';
import {
  DEFAULT_ARDUINO_INO,
  hashSketchFiles,
  isValidSketchFileName,
  parseSketchFilesFromPart,
  serializeSketchFiles,
} from '../arduino/sketch';
import { microcontrollerRegistry } from '../core/MicrocontrollerRegistry';

describe('Arduino Uno board definition & registry', () => {
  it('registers Arduino Uno R3 in MicrocontrollerRegistry by boardId, deviceId, and FQBN', () => {
    expect(microcontrollerRegistry.isMicrocontrollerDevice('arduino-uno')).toBe(true);
    expect(microcontrollerRegistry.getBoard('arduino-uno')).toBe(ARDUINO_UNO_BOARD);
    expect(microcontrollerRegistry.getBoardByDeviceId('arduino-uno')).toBe(ARDUINO_UNO_BOARD);
    expect(microcontrollerRegistry.getBoardByFqbn('arduino:avr:uno')).toBe(ARDUINO_UNO_BOARD);
  });

  it('defines complete ATmega328P pin mappings for D0-D13, A0-A5, PWM, UART, SPI, I2C, and Power/GND', () => {
    expect(ARDUINO_UNO_BOARD.mcu).toBe('ATmega328P');
    expect(ARDUINO_UNO_BOARD.clockHz).toBe(16_000_000);
    expect(ARDUINO_UNO_GPIO_PINS).toHaveLength(20); // D0..D13 (14) + A0..A5 (6)
    expect(ARDUINO_UNO_ADC_PINS).toHaveLength(6); // A0..A5

    const d13 = ARDUINO_UNO_PIN_BY_ID.get('d13');
    expect(d13).toMatchObject({ port: 'B', bit: 5 });

    const d9 = ARDUINO_UNO_PIN_BY_ID.get('d9');
    expect(d9?.pwmTimer).toBe('OC1A');
    expect(d9?.capabilities).toContain('pwm');

    const a4 = ARDUINO_UNO_PIN_BY_ID.get('a4');
    const a5 = ARDUINO_UNO_PIN_BY_ID.get('a5');
    expect(a4?.capabilities).toContain('i2c');
    expect(a5?.capabilities).toContain('i2c');

    const d0 = ARDUINO_UNO_PIN_BY_ID.get('d0');
    const d1 = ARDUINO_UNO_PIN_BY_ID.get('d1');
    expect(d0?.capabilities).toContain('uart_rx');
    expect(d1?.capabilities).toContain('uart_tx');
  });
});

describe('Pure TypeScript Intel HEX parser', () => {
  it('parses valid Intel HEX data and EOF records into flash Uint16Array', () => {
    // :04 0000 00 0C94 3400 => checksum = 0x100 - ((4+0+0+0+0x0C+0x94+0x34+0x00)&0xFF) = 0x28
    const validHex = [
      ':040000000C94340028',
      ':00000001FF',
    ].join('\n');

    const flashBytes = parseIntelHex(validHex, 1024);
    expect(flashBytes[0]).toBe(0x0c);
    expect(flashBytes[1]).toBe(0x94);
    expect(flashBytes[2]).toBe(0x34);
    expect(flashBytes[3]).toBe(0x00);
    expect(flashBytes[4]).toBe(0xff);

    const progMem = parseIntelHexToProgMem(validHex, 1024);
    expect(progMem[0]).toBe(0x940c);
    expect(progMem[1]).toBe(0x0034);
  });

  it('rejects checksum mismatches, missing EOF, and flash overflow', () => {
    expect(() =>
      parseIntelHex(':040000000C94340000\n:00000001FF', 1024)
    ).toThrow(/checksum/i);

    expect(() =>
      parseIntelHex(':040000000C94340028', 1024)
    ).toThrow(/EOF/i);

    expect(() =>
      parseIntelHex(':040000000C94340028\n:00000001FF', 2)
    ).toThrow(/exceeds/i);
  });
});

describe('Sketch persistence, validation & compiler diagnostics', () => {
  it('validates sketch filenames and prevents path traversal', () => {
    expect(isValidSketchFileName('sketch.ino')).toBe(true);
    expect(isValidSketchFileName('driver.cpp')).toBe(true);
    expect(isValidSketchFileName('helper.h')).toBe(true);
    expect(isValidSketchFileName('../secret.h')).toBe(false);
    expect(isValidSketchFileName('dir/file.cpp')).toBe(false);
    expect(isValidSketchFileName('bad.js')).toBe(false);
  });

  it('round-trips sketch files through PlacedPart.properties and hashes deterministically', () => {
    const files = [
      { name: 'sketch.ino', content: DEFAULT_ARDUINO_INO },
      { name: 'defs.h', content: '#define PIN 13\n' },
    ];
    const parsed = parseSketchFilesFromPart({
      id: 'u1',
      deviceId: 'arduino-uno',
      x: 0,
      y: 0,
      rotation: 0,
      properties: { sketchFiles: serializeSketchFiles(files) },
    });
    expect(parsed).toEqual(files);
    expect(hashSketchFiles(files)).toBe(hashSketchFiles(files));
    expect(hashSketchFiles(files)).not.toBe(
      hashSketchFiles([{ name: 'sketch.ino', content: 'void setup(){} void loop(){}' }])
    );
  });

  it('validates compilation requests and blocks unsafe includes or unsupported FQBNs', () => {
    const ok = validateCompilationRequest({
      fqbn: 'arduino:avr:uno',
      files: [{ name: 'sketch.ino', content: 'void setup(){} void loop(){}' }],
    });
    expect(ok.fqbn).toBe('arduino:avr:uno');

    for (const fqbn of [
      'arduino:avr:nano',
      'arduino:avr:pro:cpu=16MHzatmega328',
      'arduino:avr:pro:cpu=8MHzatmega328',
      'esp32:esp32:esp32',
    ]) {
      expect(validateCompilationRequest({
        fqbn,
        files: [{ name: 'sketch.ino', content: 'void setup(){} void loop(){}' }],
      }).fqbn).toBe(fqbn);
    }

    expect(() =>
      validateCompilationRequest({
        fqbn: 'esp32:esp32:unsupported',
        files: [{ name: 'sketch.ino', content: 'void setup(){} void loop(){}' }],
      })
    ).toThrow(/Unsupported board FQBN/i);

    expect(() =>
      validateCompilationRequest({
        fqbn: 'arduino:avr:uno',
        files: [{ name: 'sketch.ino', content: '#include "/etc/passwd"\nvoid setup(){}\nvoid loop(){}' }],
      })
    ).toThrow(/Disallowed #include/i);
  });

  it('parses GCC / arduino-cli stderr diagnostics accurately', () => {
    const stderr = [
      'C:\\Temp\\sketch\\sketch.ino:4:12: error: expected ";" before "}" token',
      'C:\\Temp\\sketch\\helper.cpp:9:3: warning: unused variable "x" [-Wunused-variable]',
    ].join('\n');

    const diags = parseCompilerDiagnostics(stderr);
    expect(diags).toEqual([
      expect.objectContaining({
        file: 'sketch.ino',
        line: 4,
        column: 12,
        severity: 'error',
      }),
      expect.objectContaining({
        file: 'helper.cpp',
        line: 9,
        column: 3,
        severity: 'warning',
      }),
    ]);
  });
});
