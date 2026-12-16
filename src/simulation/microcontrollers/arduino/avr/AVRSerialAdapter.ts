import { AVRUSART, usart0Config, type CPU } from 'avr8js';

const MAX_RX_QUEUE_BYTES = 4096;

/**
 * Bridges avr8js AVRUSART (USART0 on ATmega328P) with a non-blocking TX/RX stream
 * for the Serial Monitor UI.
 */
export class AVRSerialAdapter {
  readonly usart: AVRUSART;
  private txBuffer: number[] = [];
  private readonly rxQueue: number[] = [];
  private txPulseSlices = 0;
  private rxPulseSlices = 0;

  constructor(cpu: CPU, clockHz: number) {
    this.usart = new AVRUSART(cpu, usart0Config, clockHz);

    this.usart.onByteTransmit = (byte) => {
      this.txBuffer.push(byte & 0xff);
      this.txPulseSlices = 4;
    };

    this.usart.onRxComplete = () => {
      this.pumpNextRxByte();
    };
  }

  enqueueRxBytes(bytes: readonly number[]): void {
    for (const raw of bytes) {
      if (this.rxQueue.length >= MAX_RX_QUEUE_BYTES) break;
      this.rxQueue.push(raw & 0xff);
    }
    if (bytes.length > 0) {
      this.rxPulseSlices = 4;
    }
    this.pumpNextRxByte();
  }

  pumpNextRxByte(): void {
    if (this.rxQueue.length === 0) return;
    if (this.usart.rxBusy) return;
    const next = this.rxQueue.shift();
    if (next !== undefined) {
      this.usart.writeByte(next);
      this.rxPulseSlices = 4;
    }
  }

  drainSlice(): {
    txBytes: number[];
    txActive: boolean;
    rxActive: boolean;
    baudRate: number;
  } {
    this.pumpNextRxByte();
    const txBytes = this.txBuffer;
    this.txBuffer = [];

    const txActive = this.txPulseSlices > 0;
    const rxActive = this.rxPulseSlices > 0;
    if (this.txPulseSlices > 0) this.txPulseSlices--;
    if (this.rxPulseSlices > 0) this.rxPulseSlices--;

    return {
      txBytes,
      txActive,
      rxActive,
      baudRate: this.usart.baudRate || 9600,
    };
  }

  reset(): void {
    this.txBuffer = [];
    this.rxQueue.length = 0;
    this.txPulseSlices = 0;
    this.rxPulseSlices = 0;
    this.usart.reset();
  }
}
