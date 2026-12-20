export interface SeoGuide {
  path: string;
  title: string;
  description: string;
  heading: string;
  sections: { heading: string; paragraphs: string[] }[];
}

export const arduinoGuide: SeoGuide = {
  path: "/arduino-simulator",
  title: "Online Arduino Simulator | Cirkit",
  description: "Explore Arduino Uno, Nano and Pro Mini circuits in Cirkit. Connect virtual components, write AVR sketches and test your circuit in a browser.",
  heading: "Online Arduino simulator",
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
  ],
};

export const breadboardGuide: SeoGuide = {
  path: "/breadboard-simulator",
  title: "Virtual Breadboard Simulator Online | Cirkit",
  description: "Practice breadboard wiring with virtual resistors, LEDs, switches and power supplies. Design and inspect low-voltage electronics circuits in Cirkit.",
  heading: "Virtual breadboard simulator",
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
  ],
};

export const tutorialHub: SeoGuide = {
  path: "/electronics-tutorials",
  title: "Electronics Tutorials for Beginners | Cirkit",
  description: "Learn basic electronics with clear tutorials on closed circuits, LED resistors and voltage dividers, then practice in the Cirkit simulator.",
  heading: "Electronics tutorials for beginners",
  sections: [
    { heading: "Learn by building circuits", paragraphs: [
      "Start with the relationship between voltage, current and a complete circuit. Each guide introduces a concept, shows how to reason about a simple low-voltage circuit, and explains what to check in the simulator.",
      "Read the tutorials without an account. Sign in to open the interactive lessons, experiment with virtual components and save your projects.",
    ] },
  ],
};

export const tutorialGuides: SeoGuide[] = [
  {
    path: "/electronics-tutorials/start-with-a-loop",
    title: "How an Electrical Circuit Works | Cirkit",
    description: "Understand closed and open circuits, sources, loads and current with a simple LED circuit and practical simulation exercises.",
    heading: "How does an electrical circuit work?",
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
    ],
  },
  {
    path: "/electronics-tutorials/choose-an-led-resistor",
    title: "How to Calculate an LED Resistor | Cirkit",
    description: "Calculate an LED current-limiting resistor using supply voltage, LED forward voltage and desired current. Follow a worked example.",
    heading: "How to calculate a resistor for an LED",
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
    ],
  },
  {
    path: "/electronics-tutorials/read-a-voltage-divider",
    title: "Voltage Divider Formula and Example | Cirkit",
    description: "Learn the two-resistor voltage divider formula, calculate its output voltage and understand how a connected load affects the result.",
    heading: "Voltage divider formula and example",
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
    ],
  },
];

export const seoGuides = [arduinoGuide, breadboardGuide, tutorialHub, ...tutorialGuides];
