import { afterEach, expect, it, vi } from 'vitest';
import { useCircuitStore } from '../useCircuitStore';
import { useArduinoStore } from '../useArduinoStore';

afterEach(() => {
  vi.unstubAllGlobals();
  useArduinoStore.setState({ compileByPart: {} });
  useCircuitStore.getState().resetProject();
});

it('shares simultaneous starts, reuses firmware after reload and recompiles after edits', async () => {
  const part = { id: 'uno', deviceId: 'arduino-uno', x: 0, y: 0, rotation: 0 as const, properties: {} };
  useCircuitStore.setState({ parts: [part] });
  const storage = new Map();
  vi.stubGlobal('sessionStorage', { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
  const request = vi.fn(async () => Response.json({ ok: true, hex: 'firmware', diagnostics: [] }));
  vi.stubGlobal('fetch', request);
  const start = () => useArduinoStore.getState().ensureCompiledForParts(useCircuitStore.getState().parts);
  expect(await Promise.all([start(), start(), start()])).toEqual([true,true,true]);
  expect(request).toHaveBeenCalledTimes(1);
  expect(useCircuitStore.getState().parts[0].properties).toEqual({});
  useArduinoStore.setState({ compileByPart: {} });
  expect(await start()).toBe(true);
  expect(request).toHaveBeenCalledTimes(1);
  useCircuitStore.getState().updatePartProperty('uno', 'sketchFiles', JSON.stringify([{name:'sketch.ino', content:'void loop(){}'}]));
  expect(await start()).toBe(true);
  expect(request).toHaveBeenCalledTimes(2);
});
