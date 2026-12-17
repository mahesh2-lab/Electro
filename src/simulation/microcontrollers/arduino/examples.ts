import type { SketchFile } from './sketch';

export const DEFAULT_ARDUINO_INO = `// Blink LED on D13 (built-in LED + external LED on pin 13)
void setup() {
  pinMode(13, OUTPUT);
  Serial.begin(9600);
  Serial.println("Arduino Uno ready");
}

void loop() {
  digitalWrite(13, HIGH);
  Serial.println("LED ON");
  delay(500);
  digitalWrite(13, LOW);
  Serial.println("LED OFF");
  delay(500);
}
`;

export interface ArduinoSketchExample {
  id: string;
  label: string;
  description: string;
  files: SketchFile[];
}

const LCD_DRIVER = `const uint8_t LCD_ADDRESS = 0x27;
const uint8_t LCD_BACKLIGHT = 0x08;
const uint8_t LCD_ENABLE = 0x04;

void writeNibble(uint8_t nibble, bool data) {
  uint8_t value = (nibble & 0xF0) | LCD_BACKLIGHT | (data ? 0x01 : 0x00);
  Wire.beginTransmission(LCD_ADDRESS);
  Wire.write(value | LCD_ENABLE);
  Wire.write(value);
  Wire.endTransmission();
}

void writeLcdByte(uint8_t value, bool data) {
  writeNibble(value & 0xF0, data);
  writeNibble(value << 4, data);
}

void lcdCommand(uint8_t value) { writeLcdByte(value, false); }
void lcdCharacter(char value) { writeLcdByte(value, true); }`;

const LCD_PRINT = `void lcdPrint(const char *text) { while (*text) lcdCharacter(*text++); }

void lcdPrintNumber(unsigned int value) {
  char digits[5];
  uint8_t count = 0;
  do {
    digits[count++] = '0' + value % 10;
    value /= 10;
  } while (value && count < sizeof(digits));
  while (count) lcdCharacter(digits[--count]);
}`;

export const ARDUINO_SKETCH_EXAMPLES: readonly ArduinoSketchExample[] = [
  {
    id: 'tmp36-temperature',
    label: 'TMP36 Temperature (A0)',
    description: 'Reads the simulated TMP36 output on A0 and prints temperature in °C.',
    files: [{ name: 'sketch.ino', content: `const int TEMP_PIN = A0;\n\nvoid setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  float voltage = analogRead(TEMP_PIN) * (5.0 / 1023.0);\n  float temperatureC = (voltage - 0.5) * 100.0;\n  Serial.print("Temperature: ");\n  Serial.print(temperatureC, 1);\n  Serial.println(" C");\n  delay(250);\n}\n` }],
  },
  {
    id: 'i2c-lcd-16x2',
    label: 'I²C LCD 16×2 (0x27)',
    description: 'Writes text to a PCF8574-backed 16×2 LCD over Wire on A4/SDA and A5/SCL.',
    files: [{ name: 'sketch.ino', content: `#include <Wire.h>

${LCD_DRIVER}

void lcdPrint(const char *text) {
  while (*text) lcdCharacter(*text++);
}

void setup() {
  Serial.begin(9600);
  Wire.begin();
  delay(50);
  writeNibble(0x30, false);
  delay(5);
  writeNibble(0x30, false);
  delay(1);
  writeNibble(0x30, false);
  writeNibble(0x20, false);
  lcdCommand(0x28); // 4-bit, two line, 5x8 font
  lcdCommand(0x0C); // display on, cursor off
  lcdCommand(0x06); // advance cursor after each character
  lcdCommand(0x01); // clear display
  delay(2);
  lcdCommand(0x80);
  lcdPrint("Hello, Cirkit!");
  lcdCommand(0xC0);
  lcdPrint("I2C LCD ready");
}

void loop() {
  delay(1000);
}
` }],
  },
  {
    id: 'ldr-light-level',
    label: 'Photoresistor Divider (A0)',
    description: 'Connect 5V → photoresistor → A0; add a 10 kΩ resistor from A0 to GND.',
    files: [{ name: 'sketch.ino', content: `// Wire: 5V -> photoresistor -> A0 -> 10k resistor -> GND\nconst int LDR_PIN = A0;\n\nvoid setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int raw = analogRead(LDR_PIN);\n  int lightPercent = map(raw, 0, 1023, 0, 100);\n  Serial.print("Light level: ");\n  Serial.print(lightPercent);\n  Serial.println("%");\n  delay(250);\n}\n` }],
  },
  {
    id: 'ldr-i2c-lcd',
    label: 'LDR Reading on I²C LCD',
    description: 'Displays the photoresistor ADC value and light percentage on a 16×2 I²C LCD at 0x27.',
    files: [{ name: 'sketch.ino', content: `// Wire: 5V -> photoresistor -> A0; A0 -> 10 kΩ resistor -> GND
// I²C LCD: SDA -> A4, SCL -> A5, VCC -> 5V, GND -> GND
#include <Wire.h>

const int LDR_PIN = A0;
${LCD_DRIVER}
${LCD_PRINT}

void setup() {
  Serial.begin(9600);
  Wire.begin();
  delay(50);
  writeNibble(0x30, false); delay(5);
  writeNibble(0x30, false); delay(1);
  writeNibble(0x30, false);
  writeNibble(0x20, false);
  lcdCommand(0x28); // 4-bit, two-line display
  lcdCommand(0x0C); // display on, cursor off
  lcdCommand(0x06); // move cursor right after each character
  lcdCommand(0x01); delay(2);
}

void loop() {
  int raw = analogRead(LDR_PIN);
  int lightPercent = map(raw, 0, 1023, 0, 100);

  lcdCommand(0x80);
  lcdPrint("Raw: ");
  lcdPrintNumber(raw);
  lcdPrint("    ");

  lcdCommand(0xC0);
  lcdPrint("Light: ");
  lcdPrintNumber(lightPercent);
  lcdPrint("%     ");

  Serial.print("Raw: ");
  Serial.print(raw);
  Serial.print(" | Light: ");
  Serial.print(lightPercent);
  Serial.println("%");

  delay(250);
}
` }],
  },
  {
    id: 'ldr-tmp36-i2c-lcd',
    label: 'LDR + TMP36 on I²C LCD',
    description: 'Reads the LDR on A0 and TMP36 on A1, displays both on the LCD, and streams readings to Serial.',
    files: [{ name: 'sketch.ino', content: `// LDR divider: 5V -> LDR -> A0 -> 10 kΩ -> GND
// TMP36: + -> 5V, Vout -> A1, - -> GND
// I2C LCD: SDA -> A4, SCL -> A5, VCC -> 5V, GND -> GND
#include <Wire.h>

const int LDR_PIN = A0;
const int TMP36_PIN = A1;
${LCD_DRIVER}
${LCD_PRINT}

void lcdPrintTemperature(float value) {
  int tenths = (int)(value * 10.0 + (value >= 0 ? 0.5 : -0.5));
  if (tenths < 0) { lcdCharacter('-'); tenths = -tenths; }
  lcdPrintNumber(tenths / 10);
  lcdCharacter('.');
  lcdCharacter('0' + tenths % 10);
}

void setup() {
  Serial.begin(9600);
  Wire.begin();
  delay(50);
  writeNibble(0x30, false); delay(5);
  writeNibble(0x30, false); delay(1);
  writeNibble(0x30, false);
  writeNibble(0x20, false);
  lcdCommand(0x28);
  lcdCommand(0x0C);
  lcdCommand(0x06);
  lcdCommand(0x01); delay(2);
}

void loop() {
  int ldrRaw = analogRead(LDR_PIN);
  int lightPercent = map(ldrRaw, 0, 1023, 0, 100);
  float voltage = analogRead(TMP36_PIN) * (5.0 / 1023.0);
  float temperatureC = (voltage - 0.5) * 100.0;

  lcdCommand(0x80);
  lcdPrint("T:");
  lcdPrintTemperature(temperatureC);
  lcdPrint("C L:");
  lcdPrintNumber(lightPercent);
  lcdPrint("%   ");
  lcdCommand(0xC0);
  lcdPrint("A0:");
  lcdPrintNumber(ldrRaw);
  lcdPrint(" A1:");
  lcdPrintNumber(analogRead(TMP36_PIN));
  lcdPrint("   ");

  Serial.print("Temperature: ");
  Serial.print(temperatureC, 1);
  Serial.print(" C | Light: ");
  Serial.print(lightPercent);
  Serial.print("% (A0=");
  Serial.print(ldrRaw);
  Serial.println(")");
  delay(250);
}
` }],
  },
  {
    id: 'ldr-digital-module',
    label: 'Digital LDR (A0 + D2)',
    description: 'Wire VCC/GND, AO to A0, and DO to D2. DO is HIGH in darkness below the module threshold.',
    files: [{ name: 'sketch.ino', content: `const int LDR_ANALOG = A0;\nconst int LDR_DIGITAL = 2;\n\nvoid setup() {\n  pinMode(LDR_DIGITAL, INPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int raw = analogRead(LDR_ANALOG);\n  bool dark = digitalRead(LDR_DIGITAL);\n  Serial.print("Light AO: "); Serial.print(raw);\n  Serial.print(" | "); Serial.println(dark ? "Dark (DO HIGH)" : "Bright (DO LOW)");\n  delay(250);\n}\n` }],
  },
  {
    id: 'pir-motion',
    label: 'PIR Motion (D2)',
    description: 'Reads the simulated PIR digital output and reports motion events.',
    files: [{ name: 'sketch.ino', content: `const int PIR_PIN = 2;\n\nvoid setup() {\n  pinMode(PIR_PIN, INPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  Serial.println(digitalRead(PIR_PIN) ? "Motion detected" : "No motion");\n  delay(200);\n}\n` }],
  },
  {
    id: 'ir-obstacle',
    label: 'IR Obstacle (D2)',
    description: 'Reads the simulated IR obstacle output and reports when an object is detected.',
    files: [{ name: 'sketch.ino', content: `const int SENSOR_PIN = 2;\n\nvoid setup() {\n  pinMode(SENSOR_PIN, INPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  Serial.println(digitalRead(SENSOR_PIN) ? "Obstacle detected" : "Clear");\n  delay(200);\n}\n` }],
  },
  {
    id: 'digital-sensors-i2c-lcd',
    label: 'Digital Sensors + I²C LCD',
    description: 'Shows Digital LDR, PIR, and IR obstacle states on a 16×2 I²C LCD and Serial Monitor.',
    files: [{ name: 'sketch.ino', content: `// Digital LDR: AO -> A0, DO -> D2
// PIR OUT -> D3; IR obstacle OUT -> D4
// Share 5V and GND with all sensors.
// I2C LCD: SDA -> A4, SCL -> A5, VCC -> 5V, GND -> GND
#include <Wire.h>
#include <stdio.h>

const int LDR_AO_PIN = A0;
const int LDR_DO_PIN = 2;
const int PIR_PIN = 3;
const int IR_PIN = 4;
${LCD_DRIVER}
void lcdPrint(const char *text) { while (*text) lcdCharacter(*text++); }

void lcdWriteLine(uint8_t address, const char *text) {
  lcdCommand(address);
  uint8_t count = 0;
  while (*text && count < 16) {
    lcdCharacter(*text++);
    count++;
  }
  while (count++ < 16) lcdCharacter(' ');
}

void setup() {
  pinMode(LDR_DO_PIN, INPUT);
  pinMode(PIR_PIN, INPUT);
  pinMode(IR_PIN, INPUT);
  Serial.begin(9600);
  Wire.begin();

  delay(50);
  writeNibble(0x30, false); delay(5);
  writeNibble(0x30, false); delay(1);
  writeNibble(0x30, false);
  writeNibble(0x20, false);
  lcdCommand(0x28); // 4-bit, two-line LCD
  lcdCommand(0x0C); // Display on, cursor off
  lcdCommand(0x06); // Move cursor right
  lcdCommand(0x01); delay(2);
}

void loop() {
  int lightRaw = analogRead(LDR_AO_PIN);
  bool dark = digitalRead(LDR_DO_PIN) == HIGH;
  bool motion = digitalRead(PIR_PIN) == HIGH;
  bool obstacle = digitalRead(IR_PIN) == HIGH;

  char topLine[17];
  snprintf(topLine, sizeof(topLine), "LDR:%s PIR:%s",
           dark ? "DARK" : "LIT", motion ? "YES" : "NO");
  lcdWriteLine(0x80, topLine);
  lcdWriteLine(0xC0, obstacle ? "IR:BLOCKED" : "IR:CLEAR");

  Serial.print("LDR AO=");
  Serial.print(lightRaw);
  Serial.print(" DO=");
  Serial.print(dark ? "DARK" : "LIT");
  Serial.print(" | PIR=");
  Serial.print(motion ? "MOTION" : "CLEAR");
  Serial.print(" | IR=");
  Serial.println(obstacle ? "BLOCKED" : "CLEAR");

  delay(250);
}
` }],
  },
  {
    id: 'blink',
    label: 'Blink (D13)',
    description: 'Toggles D13 and prints state to Serial Monitor.',
    files: [{ name: 'sketch.ino', content: DEFAULT_ARDUINO_INO }],
  },
  {
    id: 'button-led',
    label: 'Button + LED (D2 -> D13)',
    description: 'Reads push button on D2 (INPUT_PULLUP) and drives LED on D13.',
    files: [
      {
        name: 'sketch.ino',
        content: `const int BUTTON_PIN = 2;
const int LED_PIN = 13;

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int pressed = (digitalRead(BUTTON_PIN) == LOW);
  digitalWrite(LED_PIN, pressed ? HIGH : LOW);
  Serial.println(pressed ? "Button PRESSED" : "Button RELEASED");
  delay(100);
}
`,
      },
    ],
  },
  {
    id: 'pot-pwm',
    label: 'Potentiometer -> PWM LED (A0 -> D9)',
    description: 'Reads analog voltage on A0 and dims an LED on PWM pin D9.',
    files: [
      {
        name: 'sketch.ino',
        content: `const int POT_PIN = A0;
const int PWM_LED_PIN = 9;

void setup() {
  pinMode(PWM_LED_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(POT_PIN);
  int duty = map(raw, 0, 1023, 0, 255);
  analogWrite(PWM_LED_PIN, duty);
  Serial.print("A0=");
  Serial.print(raw);
  Serial.print(" PWM=");
  Serial.println(duty);
  delay(100);
}
`,
      },
    ],
  },
  {
    id: 'serial-echo',
    label: 'Serial Echo & Control',
    description: 'Reads Serial input ("1"/"0") to control D13 and echoes commands.',
    files: [
      {
        name: 'sketch.ino',
        content: `void setup() {
  pinMode(13, OUTPUT);
  Serial.begin(9600);
  Serial.println("Send '1' to turn ON D13, '0' to turn OFF:");
}

void loop() {
  if (Serial.available() > 0) {
    char ch = Serial.read();
    if (ch == '1') {
      digitalWrite(13, HIGH);
      Serial.println("D13 -> HIGH");
    } else if (ch == '0') {
      digitalWrite(13, LOW);
      Serial.println("D13 -> LOW");
    } else if (ch != '\\r' && ch != '\\n') {
      Serial.print("Echo: ");
      Serial.println(ch);
    }
  }
}
`,
      },
    ],
  },
];

export const DEFAULT_RP2040_INO = `// Blink LED on GP25 (Raspberry Pi Pico onboard LED) + external LED
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
  Serial1.begin(115200);
  Serial.println("Raspberry Pi Pico ready");
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  Serial.println("Pico LED ON");
  delay(250);
  digitalWrite(LED_BUILTIN, LOW);
  Serial.println("Pico LED OFF");
  delay(250);
}
`;

export const RP2040_SKETCH_EXAMPLES: readonly ArduinoSketchExample[] = [
  {
    id: 'pico-tmp36-temperature',
    label: 'TMP36 Temperature (A0 / GP26)',
    description: 'Reads the simulated TMP36 output on A0 and prints temperature in °C.',
    files: [{ name: 'sketch.ino', content: `const int TEMP_PIN = A0;\n\nvoid setup() {\n  Serial1.begin(115200);\n}\n\nvoid loop() {\n  float voltage = analogRead(TEMP_PIN) * (3.3 / 4095.0);\n  float temperatureC = (voltage - 0.5) * 100.0;\n  Serial1.print("Temperature: ");\n  Serial1.print(temperatureC, 1);\n  Serial1.println(" C");\n  delay(250);\n}\n` }],
  },
  {
    id: 'pico-ldr-light-level',
    label: 'Photoresistor Divider (A0 / GP26)',
    description: 'Connect 3V3 → photoresistor → A0; add a 10 kΩ resistor from A0 to GND.',
    files: [{ name: 'sketch.ino', content: `// Wire: 3V3 -> photoresistor -> A0 -> 10k resistor -> GND\nconst int LDR_PIN = A0; // GP26\n\nvoid setup() {\n  Serial1.begin(115200);\n}\n\nvoid loop() {\n  int raw = analogRead(LDR_PIN);\n  int lightPercent = map(raw, 0, 4095, 0, 100);\n  Serial1.print("Light level: ");\n  Serial1.print(lightPercent);\n  Serial1.println("%");\n  delay(250);\n}\n` }],
  },
  {
    id: 'pico-ldr-digital-module',
    label: 'Digital LDR (A0 + GP14)',
    description: 'Wire VCC/GND, AO to A0 (GP26), and DO to GP14. DO is HIGH in darkness below the threshold.',
    files: [{ name: 'sketch.ino', content: `const int LDR_ANALOG = A0; // GP26\nconst int LDR_DIGITAL = 14; // GP14\n\nvoid setup() {\n  pinMode(LDR_DIGITAL, INPUT);\n  Serial1.begin(115200);\n}\n\nvoid loop() {\n  int raw = analogRead(LDR_ANALOG);\n  bool dark = digitalRead(LDR_DIGITAL);\n  Serial1.print("Light AO: "); Serial1.print(raw);\n  Serial1.print(" | "); Serial1.println(dark ? "Dark (DO HIGH)" : "Bright (DO LOW)");\n  delay(250);\n}\n` }],
  },
  {
    id: 'pico-pir-motion',
    label: 'PIR Motion (GP14)',
    description: 'Reads the simulated PIR digital output and reports motion events.',
    files: [{ name: 'sketch.ino', content: `const int PIR_PIN = 14;\n\nvoid setup() {\n  pinMode(PIR_PIN, INPUT);\n  Serial1.begin(115200);\n}\n\nvoid loop() {\n  Serial1.println(digitalRead(PIR_PIN) ? "Motion detected" : "No motion");\n  delay(200);\n}\n` }],
  },
  {
    id: 'pico-blink',
    label: 'Pico Blink (GP25 LED)',
    description: 'Blinks the onboard GP25 LED and prints status to Serial Monitor.',
    files: [{ name: 'sketch.ino', content: DEFAULT_RP2040_INO }],
  },
  {
    id: 'pico-button-led',
    label: 'Pico Button + LED (GP14 -> GP15)',
    description: 'Reads push button on GP14 (INPUT_PULLUP) and drives LED on GP15.',
    files: [
      {
        name: 'sketch.ino',
        content: `const int BUTTON_PIN = 14;
const int LED_PIN = 15;

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  Serial1.begin(115200);
}

void loop() {
  bool pressed = (digitalRead(BUTTON_PIN) == LOW);
  digitalWrite(LED_PIN, pressed ? HIGH : LOW);
  Serial1.println(pressed ? "Button PRESSED" : "Button RELEASED");
  delay(50);
}
`,
      },
    ],
  },
  {
    id: 'pico-pot-pwm',
    label: 'Pico Pot -> PWM LED (A0/GP26 -> GP2)',
    description: 'Reads 10/12-bit ADC voltage on A0 (GP26) and dims an LED on GP2 PWM.',
    files: [
      {
        name: 'sketch.ino',
        content: `const int POT_PIN = A0; // GP26
const int PWM_LED_PIN = 2; // GP2

void setup() {
  pinMode(PWM_LED_PIN, OUTPUT);
  analogWriteFreq(1000);
  Serial1.begin(115200);
}

void loop() {
  int raw = analogRead(POT_PIN);
  int duty = map(raw, 0, 1023, 0, 255);
  analogWrite(PWM_LED_PIN, duty);
  Serial1.print("GP26=");
  Serial1.print(raw);
  Serial1.print(" PWM=");
  Serial1.println(duty);
  delay(50);
}
`,
      },
    ],
  },
  {
    id: 'pico-serial-echo',
    label: 'Pico Serial Echo (GP0/GP1 UART)',
    description: 'Reads Serial1 (GP0/GP1) or USB Serial commands ("1"/"0") for GP25 LED.',
    files: [
      {
        name: 'sketch.ino',
        content: `void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial1.begin(115200);
  Serial1.println("Pico UART ready: send 1/0");
}

void loop() {
  if (Serial1.available() > 0) {
    char ch = Serial1.read();
    if (ch == '1') {
      digitalWrite(LED_BUILTIN, HIGH);
      Serial1.println("LED -> HIGH");
    } else if (ch == '0') {
      digitalWrite(LED_BUILTIN, LOW);
      Serial1.println("LED -> LOW");
    }
  }
}
`,
      },
    ],
  },
];

export const ESP32_SKETCH_EXAMPLES: readonly ArduinoSketchExample[] = [
  {
    id: 'esp32-tmp36-ldr-i2c-lcd',
    label: 'TMP36 + LDR + I²C LCD',
    description: 'Reads ADC1 pins GPIO36 and GPIO34, then displays both readings on an I²C LCD.',
    files: [{ name: 'sketch.ino', content: `// TMP36: 3V3 -> +, OUT -> GPIO36 (VP), - -> GND
// LDR module: VCC -> 3V3, AO -> GPIO34, GND -> GND
// I2C LCD: SDA -> GPIO21, SCL -> GPIO22, VCC -> 3V3, GND -> GND
#include <Wire.h>

const int TEMP_PIN = 36; // ADC1; usable while Wi-Fi is active
const int LDR_PIN = 34;  // ADC1 input-only pin
const uint8_t LCD_ADDRESS = 0x27;
const uint8_t LCD_BACKLIGHT = 0x08;
const uint8_t LCD_ENABLE = 0x04;

void lcdWriteNibble(uint8_t nibble, bool data) {
  uint8_t value = (nibble & 0xF0) | LCD_BACKLIGHT | (data ? 0x01 : 0x00);
  Wire.beginTransmission(LCD_ADDRESS);
  Wire.write(value | LCD_ENABLE);
  Wire.write(value);
  Wire.endTransmission();
}

void lcdWriteByte(uint8_t value, bool data) {
  lcdWriteNibble(value & 0xF0, data);
  lcdWriteNibble(value << 4, data);
}

void lcdCommand(uint8_t value) { lcdWriteByte(value, false); }
void lcdCharacter(char value) { lcdWriteByte(value, true); }
void lcdPrint(const char *text) { while (*text) lcdCharacter(*text++); }

void lcdPrintTemperature(float value) {
  char text[8];
  dtostrf(value, 5, 1, text);
  lcdPrint(text);
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  Wire.begin(21, 22);
  delay(50);
  lcdWriteNibble(0x30, false); delay(5);
  lcdWriteNibble(0x30, false); delay(1);
  lcdWriteNibble(0x30, false);
  lcdWriteNibble(0x20, false);
  lcdCommand(0x28);
  lcdCommand(0x0C);
  lcdCommand(0x06);
  lcdCommand(0x01); delay(2);
}

void loop() {
  // analogReadMilliVolts uses the ESP32 ADC calibration data when available.
  const uint32_t millivolts = analogReadMilliVolts(TEMP_PIN);
  const float temperatureC = ((float)millivolts - 500.0f) / 10.0f;
  const int lightRaw = analogRead(LDR_PIN);
  const int lightPercent = map(lightRaw, 0, 4095, 0, 100);

  lcdCommand(0x80);
  lcdPrint("Temp:");
  lcdPrintTemperature(temperatureC);
  lcdPrint("C     ");
  lcdCommand(0xC0);
  lcdPrint("Light:");
  char lightText[5];
  snprintf(lightText, sizeof(lightText), "%3d%%", lightPercent);
  lcdPrint(lightText);
  lcdPrint("      ");

  Serial.printf("Temperature: %.1f C (%lu mV) | Light: %d%% (ADC %d)\\n",
                temperatureC, (unsigned long)millivolts, lightPercent, lightRaw);
  delay(500);
}
` }],
  },
  {
    id: 'esp32-gpio-blink',
    label: 'GPIO 2 blink',
    description: 'Toggles ESP32 GPIO 2 so a wired LED can be simulated.',
    files: [{ name: 'sketch.ino', content: `const int LED_PIN = 2;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  Serial.println("GPIO 2 HIGH");
  delay(500);
  digitalWrite(LED_PIN, LOW);
  Serial.println("GPIO 2 LOW");
  delay(500);
}
` }],
  },
  {
    id: 'esp32-wifi-status',
    label: 'ESP32 Wi-Fi connection',
    description: 'Connects to Cirkit’s simulated open Wi-Fi network and prints the DHCP address.',
    files: [{ name: 'sketch.ino', content: `#include <WiFi.h>

// Keep this aligned with the board's default editable Wi-Fi SSID.
const char* WIFI_SSID = "Cirkit-ESP32";

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID);
  Serial.print("Connecting to ");
  Serial.println(WIFI_SSID);
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("Wi-Fi connected. IP: ");
    Serial.println(WiFi.localIP());
    delay(5000);
  } else {
    Serial.println("Waiting for simulated Wi-Fi...");
    delay(1000);
  }
}
` }],
  },
  {
    id: 'esp32-wifi-http',
    label: 'Wi-Fi DNS + HTTP check',
    description: 'Checks the configured Wi-Fi network, DNS, and outbound TCP/HTTP through the ESP emulator relay.',
    files: [{ name: 'sketch.ino', content: `#include <WiFi.h>

// Match the ESP32 board's editable Wi-Fi SSID and password properties.
const char* WIFI_SSID = "Cirkit-ESP32";
const char* WIFI_PASSWORD = "";

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Joining ");
  Serial.println(WIFI_SSID);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Waiting for simulated Wi-Fi...");
    delay(1000);
    return;
  }

  Serial.print("Wi-Fi IP: ");
  Serial.println(WiFi.localIP());
  WiFiClient client;
  Serial.println("Opening example.com:80");
  if (!client.connect("example.com", 80)) {
    Serial.println("TCP/DNS failed. Check that the ESP emulator relay is running.");
  } else {
    client.print("GET / HTTP/1.1\\r\\nHost: example.com\\r\\nConnection: close\\r\\n\\r\\n");
    const unsigned long deadline = millis() + 5000;
    while (client.connected() && millis() < deadline) {
      while (client.available()) Serial.write(client.read());
      delay(10);
    }
    client.stop();
  }
  delay(10000);
}
` }],
  },
];

export function getExamplesForBoard(boardId?: string): readonly ArduinoSketchExample[] {
  if (boardId === 'rpi-pico') return RP2040_SKETCH_EXAMPLES;
  if (boardId === 'esp32-devkit-v1') return ESP32_SKETCH_EXAMPLES;
  return ARDUINO_SKETCH_EXAMPLES;
}

export function createDefaultSketchFiles(boardId?: string): SketchFile[] {
  if (boardId === 'rpi-pico') {
    return [{ name: 'sketch.ino', content: DEFAULT_RP2040_INO }];
  }
  if (boardId === 'esp32-devkit-v1') {
    return ESP32_SKETCH_EXAMPLES.find((example) => example.id === 'esp32-wifi-status')?.files.map((file) => ({ ...file }))
      ?? [{ name: 'sketch.ino', content: DEFAULT_ARDUINO_INO }];
  }
  return [{ name: 'sketch.ino', content: DEFAULT_ARDUINO_INO }];
}
