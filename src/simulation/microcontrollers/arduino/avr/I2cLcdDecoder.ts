import type { I2cWriteEvent } from './AVRTWIAdapter';

export interface I2cLcdState {
  lines: [string, string];
  backlight: boolean;
}

/** Decodes the common PCF8574 backpack + HD44780 4-bit LCD layout. */
export class I2cLcdDecoder {
  private display = Array.from({ length: 32 }, () => ' ');
  private addressCounter = 0;
  private pendingNibble: { value: number; data: boolean } | null = null;
  private enableWasHigh = false;
  private backlight = true;

  consume(event: I2cWriteEvent): I2cLcdState {
    for (const value of event.bytes) this.writePort(value);
    return this.getState();
  }

  getState(): I2cLcdState {
    return {
      lines: [this.display.slice(0, 16).join(''), this.display.slice(16, 32).join('')],
      backlight: this.backlight,
    };
  }

  private writePort(value: number): void {
    this.backlight = Boolean(value & 0x08);
    const enable = Boolean(value & 0x04);
    if (this.enableWasHigh && !enable) {
      const nibble = (value >> 4) & 0x0f;
      const isData = Boolean(value & 0x01);
      if (this.pendingNibble === null) {
        this.pendingNibble = { value: nibble, data: isData };
      } else {
        const byte = (this.pendingNibble.value << 4) | nibble;
        if (this.pendingNibble.data === isData) {
          if (isData) this.writeCharacter(byte);
          else this.writeCommand(byte);
        }
        this.pendingNibble = null;
      }
    }
    this.enableWasHigh = enable;
  }

  private writeCommand(value: number): void {
    if (value === 0x01 || value === 0x02) {
      this.display.fill(' ');
      this.addressCounter = 0;
    } else if (value & 0x80) {
      this.addressCounter = value & 0x7f;
    }
  }

  private writeCharacter(value: number): void {
    const row = this.addressCounter >= 0x40 ? 1 : 0;
    const column = this.addressCounter - (row === 1 ? 0x40 : 0);
    if (column >= 0 && column < 16) this.display[row * 16 + column] = String.fromCharCode(value);
    this.addressCounter = (this.addressCounter + 1) & 0x7f;
  }
}
