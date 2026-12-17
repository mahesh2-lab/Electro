/**
 * Side-effect registration entry point for all Cirkit microcontroller
 * board metadata definitions. Keeps board metadata lightweight and free of
 * emulator runtime bundles (avr8js, rp2040js) so SSR and UI bundles stay slim.
 */
import '../arduino/boards/ArduinoUno';
import '../arduino/boards/ArduinoNano';
import '../arduino/boards/ArduinoProMini';
import '../rp2040/RaspberryPiPico';
import '../esp32/ESP32DevKitV1';

export { ARDUINO_UNO_BOARD } from '../arduino/boards/ArduinoUno';
export { ARDUINO_NANO_BOARD } from '../arduino/boards/ArduinoNano';
export { ARDUINO_PRO_MINI_BOARD } from '../arduino/boards/ArduinoProMini';
export { ARDUINO_PRO_MINI_3V3_BOARD } from '../arduino/boards/ArduinoProMini';
export { RASPBERRY_PI_PICO_BOARD } from '../rp2040/RaspberryPiPico';
export { ESP32_DEVKIT_V1_BOARD } from '../esp32/ESP32DevKitV1';
