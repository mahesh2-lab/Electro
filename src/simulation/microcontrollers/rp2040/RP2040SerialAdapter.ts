import { USBCDC, type RP2040 } from 'rp2040js';

const MAX_RX_QUEUE_BYTES = 4096;

/**
 * Bridges BOTH RP2040 USB-CDC (`Serial` in Arduino sketches) and UART0 (`Serial1` on GP0/GP1)
 * with Cirkit's Serial Monitor TX/RX stream.
 */
export class RP2040SerialAdapter {
  readonly cdc: USBCDC;
  private txBuffer: number[] = [];
  private readonly rxQueue: number[] = [];
  private txPulseSlices = 0;
  private rxPulseSlices = 0;
  private usbConnected = false;

  constructor(private readonly rp2040: RP2040) {
    this.rp2040.uart[0].onByte = (byte) => {
      this.txBuffer.push(byte & 0xff);
      this.txPulseSlices = 4;
    };

    this.cdc = new USBCDC(this.rp2040.usbCtrl);
    this.cdc.onDeviceConnected = () => {
      this.usbConnected = true;
    };
    this.cdc.onSerialData = (buf) => {
      for (let i = 0; i < buf.length; i++) {
        this.txBuffer.push(buf[i] & 0xff);
      }
      if (buf.length > 0) {
        this.txPulseSlices = 4;
      }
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
    this.pumpRxBytes();
  }

  pumpRxBytes(): void {
    while (this.rxQueue.length > 0) {
      const next = this.rxQueue.shift();
      if (next === undefined) break;
      if (this.usbConnected) {
        this.cdc.sendSerialByte(next);
      }
      this.rp2040.uart[0].feedByte(next);
      this.rxPulseSlices = 4;
    }
  }

  drainSlice(): {
    txBytes: number[];
    txActive: boolean;
    rxActive: boolean;
    baudRate: number;
  } {
    this.pumpRxBytes();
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
      baudRate: this.rp2040.uart[0].baudRate || 115200,
    };
  }
}
