/// <reference lib="webworker" />

import '../microcontrollers/arduino/boards/ArduinoUno';
import '../microcontrollers/arduino/avr/AVRRuntime';
import { microcontrollerRegistry } from '../microcontrollers/core/MicrocontrollerRegistry';
import type { MicrocontrollerRuntime } from '../microcontrollers/core/types';
import type {
  McuWorkerRequest,
  McuWorkerResponse,
} from './SimulationWorkerProtocol';

let runtime: MicrocontrollerRuntime | null = null;

function reply(msg: McuWorkerResponse): void {
  self.postMessage(msg);
}

self.onmessage = (event: MessageEvent<McuWorkerRequest>) => {
  const msg = event.data;
  try {
    switch (msg.type) {
      case 'init': {
        runtime?.dispose();
        runtime = microcontrollerRegistry.createRuntime(msg.boardId);
        runtime.initialize();
        reply({ type: 'ack', requestId: msg.requestId, snapshot: runtime.getState() });
        break;
      }
      case 'loadFirmware': {
        if (!runtime) throw new Error('MCU runtime is not initialized.');
        runtime.loadFirmware(msg.hex);
        reply({ type: 'ack', requestId: msg.requestId, snapshot: runtime.getState() });
        break;
      }
      case 'stepSlice': {
        if (!runtime) throw new Error('MCU runtime is not initialized.');
        if (msg.serialRxBytes && msg.serialRxBytes.length > 0) {
          runtime.sendSerialBytes(msg.serialRxBytes);
        }
        runtime.setPinInputVoltages(
          msg.pinVoltages,
          msg.connectedPins,
          msg.vcc,
          msg.aref
        );
        const result = runtime.executeCycles(msg.cycles);
        reply({ type: 'sliceResult', requestId: msg.requestId, result });
        break;
      }
      case 'stepInstruction': {
        if (!runtime) throw new Error('MCU runtime is not initialized.');
        runtime.setPinInputVoltages(
          msg.pinVoltages,
          msg.connectedPins,
          msg.vcc,
          msg.aref
        );
        const result = runtime.stepInstruction();
        reply({ type: 'sliceResult', requestId: msg.requestId, result });
        break;
      }
      case 'serialRx': {
        if (!runtime) throw new Error('MCU runtime is not initialized.');
        runtime.sendSerialBytes(msg.bytes);
        reply({ type: 'ack', requestId: msg.requestId });
        break;
      }
      case 'pause': {
        runtime?.pause();
        reply({ type: 'ack', requestId: msg.requestId, snapshot: runtime?.getState() });
        break;
      }
      case 'resume': {
        runtime?.resume();
        reply({ type: 'ack', requestId: msg.requestId, snapshot: runtime?.getState() });
        break;
      }
      case 'reset': {
        runtime?.reset();
        reply({ type: 'ack', requestId: msg.requestId, snapshot: runtime?.getState() });
        break;
      }
      case 'getDiagnostics': {
        if (!runtime) throw new Error('MCU runtime is not initialized.');
        reply({
          type: 'diagnostics',
          requestId: msg.requestId,
          diagnostics: runtime.getDiagnostics(),
          snapshot: runtime.getState(),
        });
        break;
      }
      case 'dispose': {
        runtime?.dispose();
        runtime = null;
        reply({ type: 'ack', requestId: msg.requestId });
        break;
      }
    }
  } catch (err) {
    reply({
      type: 'error',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
