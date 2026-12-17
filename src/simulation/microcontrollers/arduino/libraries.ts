export interface ArduinoLibraryEntry {
  name: string;
  include: string;
  description: string;
  /** Libraries shipped with the board core do not need a Library Manager install. */
  bundled?: boolean;
}

export const COMMON_ARDUINO_LIBRARIES: readonly ArduinoLibraryEntry[] = [
  { name: 'Adafruit LED Backpack Library', include: 'Adafruit_LEDBackpack.h', description: 'Drive LED matrices and seven segment displays.' },
  { name: 'Adafruit LiquidCrystal', include: 'Adafruit_LiquidCrystal.h', description: 'Control character LCD displays.' },
  { name: 'EEPROM', include: 'EEPROM.h', description: 'Read and write data stored in EEPROM.', bundled: true },
  { name: 'IRremote', include: 'IRremote.hpp', description: 'Send and receive infrared remote control signals.' },
  { name: 'LiquidCrystal', include: 'LiquidCrystal.h', description: 'Control HD44780 character LCD displays.', bundled: true },
  { name: 'LiquidCrystal I2C', include: 'LiquidCrystal_I2C.h', description: 'Control I2C character LCD displays.' },
  { name: 'Keypad', include: 'Keypad.h', description: 'Read button presses from a matrix keypad.' },
  { name: 'Adafruit NeoPixel', include: 'Adafruit_NeoPixel.h', description: 'Control addressable NeoPixel LEDs.' },
  { name: 'Servo', include: 'Servo.h', description: 'Control hobby servo motors.' },
  { name: 'SoftwareSerial', include: 'SoftwareSerial.h', description: 'Create a serial port on other digital pins.', bundled: true },
  { name: 'Wire', include: 'Wire.h', description: 'Communicate with I2C devices.', bundled: true },
  { name: 'SD', include: 'SD.h', description: 'Read and write files on SD cards.', bundled: true },
  { name: 'SPI', include: 'SPI.h', description: 'Communicate with SPI devices.', bundled: true },
  { name: 'Stepper', include: 'Stepper.h', description: 'Control stepper motors.', bundled: true },
  { name: 'OneWire', include: 'OneWire.h', description: 'Communicate with OneWire sensors.' },
  { name: 'DHT sensor library', include: 'DHT.h', description: 'Read DHT11 and DHT22 temperature and humidity sensors.' },
  { name: 'Adafruit GFX Library', include: 'Adafruit_GFX.h', description: 'Graphics primitives for supported displays.' },
];

export const BUNDLED_ARDUINO_LIBRARY_NAMES = new Set(
  COMMON_ARDUINO_LIBRARIES.filter((library) => library.bundled).map((library) => library.name.toLowerCase())
);
