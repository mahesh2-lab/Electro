import { additionalProductGuides, additionalTutorialGuides } from "./seoAdditionalGuides";

export interface SeoGuide {
  path: string;
  title: string;
  description: string;
  heading: string;
  sections: { heading: string; paragraphs: string[]; links?: { path: string; label: string }[] }[];
  references?: { title: string; url: string }[];
  relatedPaths?: string[];
}

export const arduinoGuide: SeoGuide = {
  path: "/arduino-simulator",
  title: "Online Arduino Simulator | Cirkit",
  description: "Explore Arduino Uno, Nano and Pro Mini circuits in Cirkit. Connect virtual components, write AVR sketches and test your circuit in a browser.",
  heading: "Online Arduino simulator",
  references: [
    { title: "Arduino documentation: Blink", url: "https://docs.arduino.cc/built-in-examples/basics/Blink" },
    { title: "Arduino documentation: Blink Without Delay", url: "https://docs.arduino.cc/built-in-examples/digital/BlinkWithoutDelay/" },
  ],
  sections: [
    { heading: "Build a virtual Arduino circuit", paragraphs: [
      "Cirkit provides a browser workbench for connecting an Arduino board to electronic components. Start with a supported AVR-based Uno, Nano or Pro Mini, add an LED and a series resistor, and connect the circuit to a digital output and ground.",
      "Use the schematic view to check connections and the component list to review parts and values. You can save the project in your account and return to it as you learn.",
    ] },
    { heading: "Try a blinking LED sketch", paragraphs: [
      "In the Arduino code panel, set your selected digital pin to OUTPUT in setup(). In loop(), alternate digitalWrite(pin, HIGH) and digitalWrite(pin, LOW), with a delay between each change. Make sure the pin in your sketch matches the pin you wired.",
      "Sketch compilation requires the configured compiler service. After compilation, run the simulation and observe the LED. If it does not blink, check the pin number, LED polarity, ground connection and series resistance.",
    ] },
    { heading: "Which boards are supported?", paragraphs: [
      "The AVR targets are Arduino Uno, Nano and Pro Mini. ESP32 and Raspberry Pi Pico are experimental and are not available in the standard production configuration. Simulation is an educational model; verify timing, peripheral behavior and component ratings on real hardware before relying on a design.",
    ] },
    { heading: "Test the sketch systematically", paragraphs: [
      "Start with a single LED and one output pin so wiring and firmware errors are easy to separate. If compilation fails, resolve the first compiler diagnostic before changing the circuit. If compilation succeeds but the LED remains off, check the selected board, ground connection and LED polarity. Compare the displayed current with your expected resistor-limited current.",
      "Once the basic loop works, change the on-time while keeping the off-time constant. Predict the result before running the simulation. This is a useful way to learn how a small code change affects hardware behavior.",
    ], links: [{ path: "/electronics-tutorials/arduino-led-blink", label: "Follow the Arduino blink tutorial" }, { path: "/electronics-tutorials/choose-an-led-resistor", label: "Calculate a current-limiting resistor" }] },
  ],
};

export const breadboardGuide: SeoGuide = {
  path: "/breadboard-simulator",
  title: "Virtual Breadboard Simulator Online | Cirkit",
  description: "Practice breadboard wiring with virtual resistors, LEDs, switches and power supplies. Design and inspect low-voltage electronics circuits in Cirkit.",
  heading: "Virtual breadboard simulator",
  references: [
    { title: "SparkFun Learn: Anatomy of a breadboard", url: "https://learn.sparkfun.com/tutorials/how-to-use-a-breadboard/anatomy-of-a-breadboard" },
  ],
  sections: [
    { heading: "Understand breadboard connections", paragraphs: [
      "A solderless breadboard groups holes into electrically connected strips. The center gap separates the two sides, which lets you place an integrated circuit without joining its opposite pins. Power rails are useful for distributing supply and ground, but physical breadboards sometimes split their rails; always check the actual board.",
      "In Cirkit, place a virtual breadboard and components, then use wires to connect their terminals. The circuit engine resolves the electrical connections, while the schematic view helps you inspect the circuit independently of its physical arrangement.",
    ] },
    { heading: "Practice an LED circuit", paragraphs: [
      "Start with a low-voltage DC source, a resistor and an LED. Connect the positive supply through the resistor to the LED anode and return the cathode to the negative terminal. Select a resistor suitable for the LED current and supply voltage.",
      "Run the simulation. Try opening the connection or adding a switch and observe the difference. If the LED is off, check the continuity of the loop, the polarity and the component settings.",
    ] },
    { heading: "Move from wiring to understanding", paragraphs: [
      "Try a voltage divider or a switch-controlled circuit next. Use the parts list and schematic to understand how the connections change. A simulation is useful for exploring ideas, but it does not replace safe component selection and testing of physical low-voltage circuits.",
    ] },
    { heading: "Common breadboard wiring mistakes", paragraphs: [
      "Check whether two terminals share a connected strip when you expect them to be isolated. A resistor must bridge separate electrical nodes to have an effect. Check that the supply and return rails connect to the correct side of the circuit and that both LED terminals occupy the intended nodes.",
      "If a component does not respond, simplify the circuit to the source, resistor and LED. Inspect the schematic, compare your expected current with the meter reading, and add the remaining components one at a time.",
    ], links: [{ path: "/electronics-tutorials/start-with-a-loop", label: "Learn how a complete circuit works" }, { path: "/electronics-tutorials/multimeter", label: "Practice virtual meter readings" }] },
  ],
};

export const tutorialHub: SeoGuide = {
  path: "/electronics-tutorials",
  title: "Electronics Tutorials for Beginners | Cirkit",
  description: "Learn basic electronics with clear tutorials on closed circuits, LED resistors and voltage dividers, then practice in the Cirkit simulator.",
  heading: "Electronics tutorials for beginners",
  references: [
    { title: "OpenStax College Physics: Ohm's law and simple circuits", url: "https://openstax.org/books/college-physics/pages/20-2-ohms-law-resistance-and-simple-circuits" },
  ],
  sections: [
    { heading: "Learn by building circuits", paragraphs: [
      "Start with the relationship between voltage, current and a complete circuit. Each guide introduces a concept, shows how to reason about a simple low-voltage circuit, and explains what to check in the simulator.",
      "Read the tutorials without an account. Sign in to open the interactive lessons, experiment with virtual components and save your projects.",
    ] },
    { heading: "Recommended learning order", paragraphs: [
      "First, learn why a circuit needs a complete conductive path and how a switch interrupts current. Next, calculate a series resistor for an LED using the supply voltage and the intended current. Finally, work through the voltage divider example to see how resistance sets an output voltage and how a connected load changes it.",
    ] },
    { heading: "Check your understanding with virtual measurements", paragraphs: [
      "Predict what a meter should show before you run a simulation. Compare your prediction with the result, change one component value, and explain what changed. Use the schematic to trace connections and the parts list to confirm values. Keep experiments to low-voltage educational circuits and verify real components against their datasheets.",
    ] },
    { heading: "Build a foundation before coding", paragraphs: [
      "Start with Ohm’s law, then compare series and parallel connections. Use a virtual meter to check each result before moving on to microcontroller projects. Once you understand a simple LED circuit, try controlling it with an Arduino digital output.",
      "Each topic is useful on its own, but the concepts build on one another: resistance sets current, connections determine how voltage is distributed, and a digital output changes a circuit state. Keep a record of predictions, measurements and the changes you made.",
    ], links: [{ path: "/electronics-tutorials/ohms-law", label: "Study Ohm’s law" }, { path: "/electronics-tutorials/series-vs-parallel", label: "Compare resistor arrangements" }, { path: "/electronics-tutorials/arduino-led-blink", label: "Try an Arduino LED blink" }] },
  ],
};

export const interactiveTutorialGuides: SeoGuide[] = [
  {
    path: "/electronics-tutorials/start-with-a-loop",
    title: "How an Electrical Circuit Works | Cirkit",
    description: "Understand closed and open circuits, sources, loads and current with a simple LED circuit and practical simulation exercises.",
    heading: "How does an electrical circuit work?",
    references: [
      { title: "OpenStax Physics: Ohm's law and series circuits", url: "https://openstax.org/books/physics/pages/19-section-summary" },
    ],
    sections: [
      { heading: "Sources, loads and a complete path", paragraphs: [
        "A circuit needs an energy source, a load and a conductive path between the source terminals. Voltage is a difference in electrical potential. Current describes the rate of flow of electric charge, and a load uses electrical energy to do something such as producing light.",
        "A closed switch completes a path and an open switch interrupts it. In a simple series circuit, the same current flows through each component. A wire drawn with several bends is still one electrical connection if its endpoints are linked.",
      ] },
      { heading: "Build a simple virtual circuit", paragraphs: [
        "Place a low-voltage DC source, a suitably sized resistor and an LED in the simulator. Wire the supply positive to the resistor, the resistor to the LED anode, and the LED cathode back to supply negative. Run the simulation and inspect the result.",
        "Add a switch in series and compare the open and closed states. If the LED remains off, inspect the loop for missing connections and verify the LED orientation. Do not connect the two supply terminals directly together.",
      ] },
      { heading: "What to learn next", paragraphs: [
        "The resistor is essential because an LED is not a simple fixed resistance. Learn how to estimate a current-limiting resistance in the next tutorial before experimenting with different supply voltages.",
      ] },
      { heading: "Predict and observe", paragraphs: [
        "Choose a 5 V virtual source and a resistor of known value. Predict what happens when a switch opens the loop. An open path interrupts current even though a voltage difference may still exist across the switch. Close the switch and compare the result.",
        "Use the schematic to see whether you have accidentally connected the supply directly to its return. A circuit that looks connected visually may not have the intended electrical nodes. Change only one connection at a time when troubleshooting.",
      ], links: [{ path: "/electronics-tutorials/ohms-law", label: "Learn the voltage-current relationship" }] },
    ],
  },
  {
    path: "/electronics-tutorials/choose-an-led-resistor",
    title: "How to Calculate an LED Resistor | Cirkit",
    description: "Calculate an LED current-limiting resistor using supply voltage, LED forward voltage and desired current. Follow a worked example.",
    heading: "How to calculate a resistor for an LED",
    references: [
      { title: "OpenStax Physics: Resistance and electrical power equations", url: "https://openstax.org/books/physics/pages/19-key-equations" },
      { title: "Arduino documentation: Blink LED example", url: "https://docs.arduino.cc/built-in-examples/basics/Blink" },
    ],
    sections: [
      { heading: "The series resistor formula", paragraphs: [
        "A resistor in series with an LED limits the current. Estimate resistance with R = (Vs − Vf) / I, where Vs is supply voltage, Vf is the LED forward voltage and I is the intended current in amperes. Choose values within the component datasheet limits.",
        "For an illustrative 5 V supply, 2 V forward voltage and 10 mA target, R = (5 − 2) / 0.010 = 300 ohms. A nearby higher standard value of 330 ohms gives an estimated 9.1 mA under these assumptions.",
      ] },
      { heading: "Check resistor power and real component limits", paragraphs: [
        "The resistor dissipates power according to P = I²R. At about 9.1 mA through 330 ohms, this is about 0.027 W. Select a suitable rated resistor with margin, and account for supply and LED variation. The forward voltage changes with the actual device and current.",
      ] },
      { heading: "Try the calculation in Cirkit", paragraphs: [
        "Place a DC source, resistor and LED in series. Set the virtual resistor to your calculated value. Run the simulation and compare current readings for different resistance values. Watch for model warnings; they are not a certification that a physical circuit is safe.",
      ] },
      { heading: "Compare resistor values", paragraphs: [
        "Using the same illustrative 5 V supply and 2 V forward-voltage assumption, 470 ohms gives about 6.4 mA. Compare that with the earlier 330 ohm estimate. A larger resistance reduces the estimated current; actual LED forward voltage varies, so consult the LED datasheet rather than treating this assumption as universal.",
        "Record the predicted values and then inspect the virtual current meter for each resistor. Check the resistor's power rating and the source's limits before selecting parts for a physical experiment.",
      ], links: [{ path: "/electronics-tutorials/ohms-law", label: "Review Ohm’s law and units" }] },
    ],
  },
  {
    path: "/electronics-tutorials/read-a-voltage-divider",
    title: "Voltage Divider Formula and Example | Cirkit",
    description: "Learn the two-resistor voltage divider formula, calculate its output voltage and understand how a connected load affects the result.",
    heading: "Voltage divider formula and example",
    references: [
      { title: "SparkFun Learn: Ideal voltage divider", url: "https://learn.sparkfun.com/tutorials/voltage-dividers/ideal-voltage-divider" },
      { title: "OpenStax Physics: Series and parallel circuits", url: "https://openstax.org/books/physics/pages/19-section-summary" },
    ],
    sections: [
      { heading: "Calculate an unloaded voltage divider", paragraphs: [
        "Connect R1 between the input and output node, and R2 between that node and ground. For an ideal unloaded divider, Vout = Vin × R2 / (R1 + R2). The output is measured relative to ground, not across the upper resistor.",
        "With a 10 V input and two 10 kilohm resistors, their equal resistances divide the voltage in half: Vout = 5 V. The series current is 10 V / 20 kilohms, or 0.5 mA.",
      ] },
      { heading: "Understand loading", paragraphs: [
        "A load connected across the output and ground sits in parallel with R2. For example, a 10 kilohm load makes the effective lower resistance 5 kilohms when R2 is also 10 kilohms. The output becomes approximately 3.33 V, rather than 5 V.",
        "A divider is useful for understanding signal levels, but generally is not a substitute for a regulated power supply. Its output depends on the connected load.",
      ] },
      { heading: "Measure the result in the simulator", paragraphs: [
        "Place two resistors and a DC source, then connect a virtual multimeter in voltage mode between the junction and ground. Compare the reading before and after adding a load resistor. Check that every connection matches the intended schematic.",
      ] },
      { heading: "Change the ratio, then add a load", paragraphs: [
        "Try a 5 V source with 1 kΩ above the output node and 2 kΩ below it. The unloaded ideal output is about 3.33 V. Exchange the two resistor values and predict the result: the ideal output becomes about 1.67 V. Compare each with the simulator's voltage reading.",
        "When you attach a load, calculate the parallel resistance of the lower leg and the load before reusing the divider equation. This helps explain why a voltage divider is suitable for some signal measurements but not for powering arbitrary loads.",
      ], links: [{ path: "/electronics-tutorials/series-vs-parallel", label: "Review parallel resistance" }] },
    ],
  },
];

export const tutorialGuides = [...interactiveTutorialGuides, ...additionalTutorialGuides];
export const seoGuides = [arduinoGuide, breadboardGuide, ...additionalProductGuides, tutorialHub, ...tutorialGuides];
