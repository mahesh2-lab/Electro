import type {
  McuExecutionSliceResult,
  McuRuntimeDiagnostics,
  McuRuntimeSnapshot,
} from '../microcontrollers/core/types';

export type McuWorkerRequest =
  | {
      type: 'init';
      requestId: number;
      boardId: string;
    }
  | {
      type: 'loadFirmware';
      requestId: number;
      hex: string;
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
    }
  | {
      type: 'stepInstruction';
      requestId: number;
      pinVoltages: Record<string, number>;
      connectedPins: Record<string, boolean>;
      vcc: number;
      aref?: number;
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
