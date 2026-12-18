import { BRAND_NAME } from "../lib/brand";

export interface CircuitLesson {
  slug: string;
  title: string;
  summary: string;
  level: "Beginner" | "Intermediate";
  readTime: string;
  sections: {
    heading: string;
    paragraphs: string[];
    steps?: string[];
  }[];
  templateId?: string;
}

export const circuitLessons: CircuitLesson[] = [
  {
    slug: "start-with-a-loop",
    title: "Start with a complete circuit",
    summary:
      "Learn how a source, a load, and a closed path work together.",
    level: "Beginner",
    readTime: "3 min",
    sections: [
      {
        heading: "A circuit needs a path",
        paragraphs: [
          "A source provides electrical energy, a load uses it, and conductors connect them in a loop. Current flows when there is a complete path from one source terminal to the other.",
          "An open switch breaks that path. Closing the switch completes it. A wire that joins two points on the same circuit connects them electrically, even if the drawn route bends.",
        ],
      },
      {
        heading: `Try it in ${BRAND_NAME}`,
        paragraphs: [
          "Start with a low-voltage supply, a resistor, and an LED. Connect the supply positive terminal through the resistor and LED to the supply negative terminal, then run the simulation.",
        ],
        steps: [
          "Place the parts so their terminals are easy to reach.",
          "Connect the supply positive terminal to one end of the resistor.",
          "Connect the other resistor terminal to the LED anode, then connect the LED cathode to supply negative.",
          "Run the simulation and inspect the LED and current warnings.",
        ],
      },
    ],
    templateId: "led-current-limiter",
  },
  {
    slug: "choose-an-led-resistor",
    title: "Choose a resistor for an LED",
    summary:
      "Estimate a series resistor from the supply voltage and LED ratings.",
    level: "Beginner",
    readTime: "4 min",
    sections: [
      {
        heading: "Limit the current",
        paragraphs: [
          "An LED has a forward voltage and a maximum current. A series resistor drops the remaining voltage and limits current. For a first estimate, use R = (Vs − Vf) / I, where Vs is the supply voltage, Vf is the LED forward voltage, and I is the target current.",
          "For a 5 V supply, a 2 V LED, and a 20 mA target, the estimate is (5 − 2) / 0.020 = 150 Ω. Check the resistor's power rating and the component limits before building a physical circuit.",
        ],
      },
      {
        heading: "Check the circuit",
        paragraphs: [
          "The simulator can show whether the LED conducts and whether a component warning appears. Treat the calculation as a starting point; real LEDs vary, and a physical design should include suitable ratings and margin.",
        ],
      },
    ],
    templateId: "led-current-limiter",
  },
  {
    slug: "read-a-voltage-divider",
    title: "Read a voltage divider",
    summary:
      "Use two series resistors to create a lower voltage at their junction.",
    level: "Intermediate",
    readTime: "4 min",
    sections: [
      {
        heading: "Find the midpoint voltage",
        paragraphs: [
          "With R1 connected from the supply to the output, and R2 from the output to ground, the ideal unloaded output is Vout = Vin × R2 / (R1 + R2). Equal resistors split the supply in half.",
          "For a 10 V supply and two 10 kΩ resistors, the ideal output is 5 V. A connected load can draw current and change that voltage, so the unloaded formula is not a substitute for checking the complete circuit.",
        ],
      },
      {
        heading: "Measure it",
        paragraphs: [
          "Connect a multimeter in voltage mode between the resistor junction and the supply negative terminal. The meter reading should be close to the calculated value for this unloaded divider.",
        ],
      },
    ],
    templateId: "measure-a-voltage-divider",
  },
];

export function getCircuitLesson(slug: string): CircuitLesson | undefined {
  return circuitLessons.find((lesson) => lesson.slug === slug);
}
