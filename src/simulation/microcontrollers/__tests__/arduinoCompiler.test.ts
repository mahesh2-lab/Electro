import { describe, expect, it } from 'vitest';
import { ArduinoCliCompiler } from '../arduino/compiler/ArduinoCompiler';

describe('ArduinoCliCompiler (real arduino-cli integration)', () => {
  const compiler = new ArduinoCliCompiler();

  it('compiles an Arduino Uno sketch into a valid Intel HEX artifact and caches repeat builds', async () => {
    const sketch = [
      {
        name: 'sketch.ino',
        content: `
void setup() {
  pinMode(13, OUTPUT);
}
void loop() {
  digitalWrite(13, HIGH);
}
`,
      },
    ];

    const res1 = await compiler.compile({
      fqbn: 'arduino:avr:uno',
      files: sketch,
    });

    expect(res1.ok).toBe(true);
    expect(res1.hex).toBeTruthy();
    expect(res1.hex).toContain(':00000001FF');
    expect(res1.flashBytesUsed).toBeGreaterThan(100);
    expect(res1.cached).toBe(false);

    const res2 = await compiler.compile({
      fqbn: 'arduino:avr:uno',
      files: sketch,
    });
    expect(res2.ok).toBe(true);
    expect(res2.cached).toBe(true);
    expect(res2.hex).toBe(res1.hex);
  }, 105_000);

  it('compiles a multi-file sketch with .ino, .h, and .cpp files', async () => {
    const res = await compiler.compile({
      fqbn: 'arduino:avr:uno',
      files: [
        {
          name: 'sketch.ino',
          content: `#include "helper.h"
void setup() { initLed(); }
void loop() { setLed(true); }
`,
        },
        {
          name: 'helper.h',
          content: `#pragma once
void initLed();
void setLed(bool on);
`,
        },
        {
          name: 'helper.cpp',
          content: `#include <Arduino.h>
#include "helper.h"
void initLed() { pinMode(13, OUTPUT); }
void setLed(bool on) { digitalWrite(13, on ? HIGH : LOW); }
`,
        },
      ],
    });

    expect(res.ok).toBe(true);
    expect(res.hex).toContain(':00000001FF');
  }, 105_000);

  it('returns structured compiler error diagnostics when sketch has syntax errors', async () => {
    const res = await compiler.compile({
      fqbn: 'arduino:avr:uno',
      files: [
        {
          name: 'sketch.ino',
          content: `void setup() {
  unknownFunctionCall()
}
void loop() {}
`,
        },
      ],
    });

    expect(res.ok).toBe(false);
    expect(res.hex).toBeNull();
    expect(res.diagnostics.length).toBeGreaterThan(0);
    expect(res.diagnostics[0].severity).toBe('error');
    expect(res.diagnostics[0].file).toBe('sketch.ino');
    expect(res.diagnostics[0].line).toBeGreaterThanOrEqual(2);
  }, 105_000);
});
