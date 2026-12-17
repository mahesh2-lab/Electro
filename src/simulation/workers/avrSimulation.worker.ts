/// <reference lib="webworker" />

import '../microcontrollers/arduino/boards/ArduinoUno';
import '../microcontrollers/arduino/boards/ArduinoNano';
import '../microcontrollers/arduino/boards/ArduinoProMini';
import '../microcontrollers/arduino/avr/AVRRuntime';
import { attachMcuWorkerHandler } from './workerMessageHandler';

attachMcuWorkerHandler();
