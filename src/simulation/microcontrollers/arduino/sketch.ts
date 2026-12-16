import type { PlacedPart } from '../../../types/circuit';

export interface SketchFile {
  name: string;
  content: string;
}

export interface ArduinoSketchState {
  boardId: string;
  fqbn: string;
  files: SketchFile[];
  activeFile: string;
}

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

export const ARDUINO_SKETCH_EXAMPLES: readonly ArduinoSketchExample[] = [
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

export const SKETCH_FILES_PROP = 'sketchFiles';
export const SKETCH_ACTIVE_FILE_PROP = 'activeFile';
export const COMPILED_HEX_PROP = 'compiledHex';
export const COMPILED_HASH_PROP = 'compiledHash';

const VALID_FILENAME_RE = /^[a-zA-Z0-9_.-]+\.(ino|h|hpp|c|cpp)$/;

export function isValidSketchFileName(name: string): boolean {
  return (
    name.length > 0 &&
    name.length <= 64 &&
    !name.includes('..') &&
    VALID_FILENAME_RE.test(name)
  );
}

export function createDefaultSketchFiles(): SketchFile[] {
  return [{ name: 'sketch.ino', content: DEFAULT_ARDUINO_INO }];
}

export function parseSketchFilesFromPart(part: PlacedPart | undefined): SketchFile[] {
  const raw = part?.properties?.[SKETCH_FILES_PROP];
  if (typeof raw === 'string' && raw.trim().length > 0) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean: SketchFile[] = [];
        const seen = new Set<string>();
        for (const item of parsed) {
          if (
            typeof item === 'object' &&
            item !== null &&
            typeof (item as SketchFile).name === 'string' &&
            typeof (item as SketchFile).content === 'string'
          ) {
            const name = (item as SketchFile).name.trim();
            if (isValidSketchFileName(name) && !seen.has(name)) {
              seen.add(name);
              clean.push({ name, content: (item as SketchFile).content });
            }
          }
        }
        if (clean.length > 0) {
          if (!clean.some((f) => f.name.endsWith('.ino'))) {
            clean.unshift({ name: 'sketch.ino', content: DEFAULT_ARDUINO_INO });
          }
          return clean;
        }
      }
    } catch {
      // fallback to default sketch
    }
  }
  return createDefaultSketchFiles();
}

export function serializeSketchFiles(files: readonly SketchFile[]): string {
  return JSON.stringify(files);
}

export function hashSketchFiles(files: readonly SketchFile[], fqbn = 'arduino:avr:uno'): string {
  let h = 2166136261;
  const input = `${fqbn}\n${files.map((f) => `${f.name}\0${f.content}`).join('\0\0')}`;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
