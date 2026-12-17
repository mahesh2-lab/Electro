import { microcontrollerRegistry } from '../core/MicrocontrollerRegistry';
import type { BoardDefinition, McuPinDefinition } from '../core/types';

// ESP32-WROOM-32 DevKit V1 38-pin carrier. Flash bus pads remain visible in
// the artwork where present, but are deliberately not exposed as usable GPIO.
const pin = (pinId: string, label: string, gpioNumber?: number, capabilities: McuPinDefinition['capabilities'] = ['digital']): McuPinDefinition => ({
  pinId, label, gpioNumber, arduinoPin: gpioNumber, capabilities,
});

export const ESP32_DEVKIT_V1_PINS: readonly McuPinDefinition[] = [
  // Left header, top to bottom.
  pin('3v3','3V3',undefined,['power']), pin('en','EN',undefined,['reset']),
  pin('vp','VP / GPIO36',36,['digital','analog']), pin('vn','VN / GPIO39',39,['digital','analog']),
  pin('d34','GPIO34',34,['digital','analog']), pin('d35','GPIO35',35,['digital','analog']),
  pin('d32','GPIO32',32,['digital','analog','pwm']), pin('d33','GPIO33',33,['digital','analog','pwm']),
  pin('d25','GPIO25',25,['digital','analog','pwm']), pin('d26','GPIO26',26,['digital','analog','pwm']),
  pin('d27','GPIO27',27,['digital','analog','pwm']), pin('d14','GPIO14',14,['digital','analog','pwm','spi']),
  pin('d12','GPIO12',12,['digital','analog','pwm','spi']), pin('gnd1','GND',undefined,['ground']),
  pin('d13','GPIO13',13,['digital','analog','pwm','spi']), pin('d9','GPIO9 (FLASH RESERVED)',undefined,[]),
  pin('d10','GPIO10 (FLASH RESERVED)',undefined,[]), pin('d11','GPIO11 (FLASH RESERVED)',undefined,[]),
  pin('vin','5V',undefined,['power']),
  // Right header, top to bottom.
  pin('gnd2','GND',undefined,['ground']), pin('d23','GPIO23',23,['digital','pwm','spi']),
  pin('d22','GPIO22',22,['digital','pwm','i2c']), pin('tx0','TX0 / GPIO1',1,['digital','uart_rx','uart_tx']),
  pin('rx0','RX0 / GPIO3',3,['digital','uart_rx','uart_tx']), pin('d21','GPIO21',21,['digital','pwm','i2c']),
  pin('gnd3','GND',undefined,['ground']), pin('d19','GPIO19',19,['digital','pwm','spi']),
  pin('d18','GPIO18',18,['digital','pwm','spi']), pin('d5','GPIO5',5,['digital','pwm','spi']),
  pin('d17','GPIO17',17,['digital','pwm','uart_rx','uart_tx']), pin('d16','GPIO16',16,['digital','pwm','uart_rx','uart_tx']),
  pin('d4','GPIO4',4,['digital','analog','pwm']), pin('d0','GPIO0',0,['digital','analog','pwm']),
  pin('d2','GPIO2',2,['digital','analog','pwm']), pin('d15','GPIO15',15,['digital','analog','pwm','spi']),
  pin('d8','GPIO8 (FLASH RESERVED)',undefined,[]), pin('d7','GPIO7 (FLASH RESERVED)',undefined,[]),
  pin('d6','GPIO6 (FLASH RESERVED)',undefined,[]),
];

export const ESP32_DEVKIT_V1_BOARD: BoardDefinition = {
  id:'esp32-devkit-v1', deviceId:'esp32-devkit-v1', name:'ESP32 DevKit V1 (38-pin)', mcu:'ESP32-WROOM-32',
  architecture:'xtensa-lx6', runtimeBackendId:'esp32-wasm', supportStatus:'experimental', fqbn:'esp32:esp32:esp32',
  clockHz:240_000_000, vcc:3.3, flashBytes:4_194_304, sramBytes:520_192, eepromBytes:0, adcResolutionBits:12,
  adcReferenceV:3.3, defaultSerialBaud:115200, supportedFirmwareFormats:['elf','bin'],
  toolchains:[{id:'arduino-cli-esp32',label:'Arduino C++ (ESP32)',framework:'arduino',targetId:'esp32:esp32:esp32',outputFormat:'bin',sourceExtensions:['.ino','.h','.hpp','.c','.cpp']}],
  availablePeripherals:{
    gpio:'emulated', adc:'emulated', pwm:'emulated', uart:'emulated',
    i2c:'emulated', spi:'partial', timers:'emulated', interrupts:'emulated',
    wifi:'partial', ble:'partial', dac:'unsupported', touch:'unsupported',
  },
  wifiSimulation:{ssid:'Cirkit-ESP32',password:'',internetAccess:false,relayUrl:''},
  electrical:{logicHighV:3.3,logicLowMaxV:0.825,logicHighMinV:2.475,outputImpedanceOhms:40,pullUpImpedanceOhms:45_000,pullDownImpedanceOhms:45_000,inputHiZImpedanceOhms:1e8,maxPinCurrentA:0.012,builtInLedPinId:'d2',primaryVccPinId:'3v3',groundPinIds:['gnd1','gnd2','gnd3'],powerRails:[{pinId:'3v3',nominalVoltage:3.3,impedanceOhms:0.2,kind:'power'},{pinId:'vin',nominalVoltage:5,impedanceOhms:0.2,kind:'power'}]},
  pins:ESP32_DEVKIT_V1_PINS,
};

microcontrollerRegistry.registerBoard(ESP32_DEVKIT_V1_BOARD);
