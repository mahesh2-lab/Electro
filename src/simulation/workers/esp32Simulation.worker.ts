/// <reference lib="webworker" />

import '../microcontrollers/boards';
import { microcontrollerRegistry } from '../microcontrollers/core/MicrocontrollerRegistry';
import { runtimeBackendRegistry } from '../microcontrollers/core/RuntimeBackendRegistry';
import { ESP32Runtime, setESP32EmulatorConstructor } from '../microcontrollers/esp32/ESP32Runtime';
import { ESP32RuntimeBackend } from '../microcontrollers/esp32/ESP32Runtime';
import init, { WasmEmulator } from '../microcontrollers/esp32/vendor/esp_emu.js';
import type { McuWorkerRequest } from './SimulationWorkerProtocol';
import { attachMcuWorkerHandler } from './workerMessageHandler';

const queuedRequests: McuWorkerRequest[] = [];
let runtimeHandler: ((event: MessageEvent<McuWorkerRequest>) => void) | null = null;

self.onmessage = (event: MessageEvent<McuWorkerRequest>) => {
  if (runtimeHandler) {
    runtimeHandler(event);
  } else {
    queuedRequests.push(event.data);
  }
};

async function initializeEsp32Worker(): Promise<void> {
  // The generated glue resolves its adjacent .wasm through `new URL(..., import.meta.url)`.
  // Keep that asset beside the glue so Turbopack can bundle and rewrite the URL.
  await init();
  setESP32EmulatorConstructor(WasmEmulator);
  runtimeBackendRegistry.registerBackend(ESP32RuntimeBackend);
  microcontrollerRegistry.registerRuntimeFactory(
    'esp32-devkit-v1',
    (board) => new ESP32Runtime(board),
  );

  attachMcuWorkerHandler();
  const handler = self.onmessage;
  if (!handler) throw new Error('ESP32 worker message handler was not registered.');
  runtimeHandler = (event) => handler.call(self, event);
  for (const request of queuedRequests.splice(0)) {
    runtimeHandler(new MessageEvent('message', { data: request }));
  }
}

void initializeEsp32Worker().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  const replyError = (request: McuWorkerRequest): void => {
    self.postMessage({
      type: 'error',
      requestId: request.requestId,
      message: `ESP32 emulator failed to initialize: ${message}`,
    });
  };
  for (const request of queuedRequests.splice(0)) replyError(request);
  self.onmessage = (event: MessageEvent<McuWorkerRequest>) => replyError(event.data);
});
