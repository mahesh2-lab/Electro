/// <reference lib="webworker" />

import '../microcontrollers/rp2040/RaspberryPiPico';
import '../microcontrollers/rp2040/RP2040Runtime';
import { attachMcuWorkerHandler } from './workerMessageHandler';

attachMcuWorkerHandler();
