import {
  AVRTWI,
  twiConfig,
  type CPU,
  type TWIEventHandler,
} from 'avr8js';

export interface I2cWriteEvent {
  address: number;
  bytes: number[];
}

/** Connects the ATmega328P TWI peripheral to I²C devices in the circuit. */
export class AVRTWIAdapter {
  readonly twi: AVRTWI;
  private slaveAddresses = new Set<number>();
  private activeAddress: number | null = null;
  private transactionBytes: number[] = [];
  private writeEvents: I2cWriteEvent[] = [];

  constructor(cpu: CPU, clockHz: number) {
    this.twi = new AVRTWI(cpu, twiConfig, clockHz);
    this.twi.eventHandler = this.createEventHandler();
  }

  setSlaveAddresses(addresses: readonly number[] = []): void {
    this.slaveAddresses = new Set(
      addresses.filter((address) => Number.isInteger(address) && address >= 0 && address <= 0x7f)
    );
  }

  drainWriteEvents(): I2cWriteEvent[] {
    const events = this.writeEvents;
    this.writeEvents = [];
    return events;
  }

  private createEventHandler(): TWIEventHandler {
    return {
      start: (repeated) => {
        if (repeated) this.flushTransaction();
        this.twi.completeStart();
      },
      stop: () => {
        this.flushTransaction();
        this.activeAddress = null;
        this.twi.completeStop();
      },
      connectToSlave: (address, write) => {
        const found = this.slaveAddresses.has(address);
        this.activeAddress = found && write ? address : null;
        this.transactionBytes = [];
        this.twi.completeConnect(found);
      },
      writeByte: (value) => {
        if (this.activeAddress !== null) this.transactionBytes.push(value & 0xff);
        this.twi.completeWrite(this.activeAddress !== null);
      },
      readByte: () => this.twi.completeRead(0xff),
    };
  }

  private flushTransaction(): void {
    if (this.activeAddress !== null && this.transactionBytes.length > 0) {
      this.writeEvents.push({
        address: this.activeAddress,
        bytes: this.transactionBytes,
      });
    }
    this.transactionBytes = [];
  }
}
