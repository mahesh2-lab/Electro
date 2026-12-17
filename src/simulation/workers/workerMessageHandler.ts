import { microcontrollerRegistry } from '../microcontrollers/core/MicrocontrollerRegistry';
import type { MicrocontrollerRuntime } from '../microcontrollers/core/types';
import type {
  McuWorkerRequest,
  McuWorkerResponse,
} from './SimulationWorkerProtocol';

/**
 * Attaches the standard Web Worker message loop for a dedicated emulator worker.
 * Each backend worker registers only its own board + runtime backend, preventing
 * cross-emulator bundle bloat.
 */
export function attachMcuWorkerHandler(): void {
  let runtime: MicrocontrollerRuntime | null = null;

  const reply = (msg: McuWorkerResponse): void => {
    self.postMessage(msg);
  };

  self.onmessage = (event: MessageEvent<McuWorkerRequest>) => {
    const msg = event.data;
    try {
      switch (msg.type) {
        case 'init': {
          runtime?.dispose();
          runtime = microcontrollerRegistry.createRuntime(msg.boardId);
          if (msg.wifiSimulation) runtime.configureWifiSimulation?.(msg.wifiSimulation);
          runtime.initialize();
          reply({
            type: 'ack',
            requestId: msg.requestId,
            snapshot: runtime.getState(),
            capabilities: runtime.capabilities,
          });
          break;
        }
        case 'loadFirmware': {
          if (!runtime) throw new Error('MCU runtime is not initialized.');
          runtime.loadFirmware(msg.firmware);
          reply({
            type: 'ack',
            requestId: msg.requestId,
            snapshot: runtime.getState(),
            capabilities: runtime.capabilities,
          });
          break;
        }
        case 'start': {
          if (!runtime) throw new Error('MCU runtime is not initialized.');
          runtime.start?.();
          reply({
            type: 'ack',
            requestId: msg.requestId,
            snapshot: runtime.getState(),
            capabilities: runtime.capabilities,
          });
          break;
        }
        case 'stop': {
          runtime?.stop?.();
          reply({
            type: 'ack',
            requestId: msg.requestId,
            snapshot: runtime?.getState(),
          });
          break;
        }
        case 'stepSlice': {
          if (!runtime) throw new Error('MCU runtime is not initialized.');
          if (msg.serialRxBytes && msg.serialRxBytes.length > 0) {
            if (!runtime.capabilities.hasSerialMonitor) {
              throw new Error(
                `Backend "${runtime.backendId}" does not expose a Serial/UART channel.`
              );
            }
            runtime.sendSerialBytes(msg.serialRxBytes);
          }
          runtime.setPinInputVoltages(
            msg.pinVoltages,
            msg.connectedPins,
            msg.vcc,
            msg.aref,
            msg.i2cSlaveAddresses,
            msg.spiLoopback
          );
          const result = runtime.executeCycles(msg.cycles);
          reply({ type: 'sliceResult', requestId: msg.requestId, result });
          break;
        }
        case 'stepInstruction': {
          if (!runtime) throw new Error('MCU runtime is not initialized.');
          if (!runtime.capabilities.canStepInstruction) {
            throw new Error(
              `Backend "${runtime.backendId}" does not support single-instruction stepping.`
            );
          }
          runtime.setPinInputVoltages(
            msg.pinVoltages,
            msg.connectedPins,
            msg.vcc,
            msg.aref,
            msg.i2cSlaveAddresses
          );
          const result = runtime.stepInstruction();
          reply({ type: 'sliceResult', requestId: msg.requestId, result });
          break;
        }
        case 'serialRx': {
          if (!runtime) throw new Error('MCU runtime is not initialized.');
          if (!runtime.capabilities.hasSerialMonitor) {
            throw new Error(
              `Backend "${runtime.backendId}" does not expose a Serial/UART channel.`
            );
          }
          runtime.sendSerialBytes(msg.bytes);
          reply({ type: 'ack', requestId: msg.requestId });
          break;
        }
        case 'pause': {
          if (runtime && !runtime.capabilities.canPauseResume) {
            throw new Error(
              `Backend "${runtime.backendId}" does not support pause/resume.`
            );
          }
          runtime?.pause();
          reply({
            type: 'ack',
            requestId: msg.requestId,
            snapshot: runtime?.getState(),
          });
          break;
        }
        case 'resume': {
          if (runtime && !runtime.capabilities.canPauseResume) {
            throw new Error(
              `Backend "${runtime.backendId}" does not support pause/resume.`
            );
          }
          runtime?.resume();
          reply({
            type: 'ack',
            requestId: msg.requestId,
            snapshot: runtime?.getState(),
          });
          break;
        }
        case 'reset': {
          runtime?.reset();
          reply({
            type: 'ack',
            requestId: msg.requestId,
            snapshot: runtime?.getState(),
          });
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
}
