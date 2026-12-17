import type {
  FirmwareArtifact,
  McuExecutionSliceResult,
  McuRuntimeDiagnostics,
  McuRuntimeSnapshot,
  RuntimeCapabilities,
} from '../microcontrollers/core/types';
import type { McuWifiSimulationConfig } from './McuExecutionSession';

export type McuWorkerRequest =
  | {
      type: 'init';
      requestId: number;
      boardId: string;
      wifiSimulation?: McuWifiSimulationConfig;
    }
  | {
      type: 'loadFirmware';
      requestId: number;
      firmware: FirmwareArtifact | string;
    }
  | {
      type: 'start';
      requestId: number;
    }
  | {
      type: 'stop';
      requestId: number;
    }
  | {
      type: 'stepSlice';
      requestId: number;
      cycles: number;
      pinVoltages: Record<string, number>;
      connectedPins: Record<string, boolean>;
      vcc: number;
      aref?: number;
      serialRxBytes?: number[];
      i2cSlaveAddresses?: number[];
      spiLoopback?: boolean;
    }
  | {
      type: 'stepInstruction';
      requestId: number;
      pinVoltages: Record<string, number>;
      connectedPins: Record<string, boolean>;
      vcc: number;
      aref?: number;
      i2cSlaveAddresses?: number[];
    }
  | {
      type: 'serialRx';
      requestId: number;
      bytes: number[];
    }
  | {
      type: 'pause';
      requestId: number;
    }
  | {
      type: 'resume';
      requestId: number;
    }
  | {
      type: 'reset';
      requestId: number;
    }
  | {
      type: 'getDiagnostics';
      requestId: number;
    }
  | {
      type: 'dispose';
      requestId: number;
    };

export type McuWorkerResponse =
  | {
      type: 'ack';
      requestId: number;
      snapshot?: McuRuntimeSnapshot;
      capabilities?: RuntimeCapabilities;
    }
  | {
      type: 'sliceResult';
      requestId: number;
      result: McuExecutionSliceResult;
    }
  | {
      type: 'diagnostics';
      requestId: number;
      diagnostics: McuRuntimeDiagnostics;
      snapshot: McuRuntimeSnapshot;
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };
