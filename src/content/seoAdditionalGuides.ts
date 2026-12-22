import type { SeoGuide } from "./seoGuides";

const physics = { title: "OpenStax Physics: Circuit equations", url: "https://openstax.org/books/physics/pages/19-key-equations" };
const series = { title: "OpenStax Physics: Series and parallel circuits", url: "https://openstax.org/books/physics/pages/19-section-summary" };
const blink = { title: "Arduino documentation: Blink", url: "https://docs.arduino.cc/built-in-examples/basics/Blink" };
const meter = { title: "SparkFun Learn: How to use a multimeter", url: "https://learn.sparkfun.com/tutorials/how-to-use-a-multimeter/introduction" };

export const additionalProductGuides: SeoGuide[] = [
  {
    path: "/circuit-design-software", title: "Browser-Based Circuit Design Software | Cirkit",
    description: "Plan electronic circuits in your browser. Place virtual components, inspect wiring and parts values, simulate behavior and revisit saved designs.",
    heading: "Browser-based circuit design software",
    relatedPaths: ["/schematic-editor", "/breadboard-simulator", "/electronics-tutorials", "/about"],
    sections: [
      { heading: "Plan a circuit before assembling it", paragraphs: ["Begin with a purpose: for example, an indicator LED that lights when a switch closes. In Cirkit, place a low-voltage supply, switch, resistor and LED. Wire the terminals to form a complete loop. Each component has settings you can inspect and adjust without replacing physical parts.", "Unlike a drawing alone, a simulated design lets you compare predicted voltage and current with model results. Save the project to your account so the circuit can be reopened, revised and tested later."] },
      { heading: "Move between design views", paragraphs: ["Use the visual workbench for physical-style placement and wiring, then inspect the same design in the schematic view. The component list helps you review the quantities and values used by the project. Export the schematic when you need a diagram for notes or an assignment."], links: [{ path: "/schematic-editor", label: "Explore the schematic editor" }] },
      { heading: "Validate the design", paragraphs: ["Run a simulation, change one setting at a time and compare the result with your calculations. Check diagnostics and meter readings before selecting real components. Models are educational approximations rather than a guarantee of hardware performance; check datasheets, tolerances and physical safety requirements separately."] },
    ],
  },
  {
    path: "/logic-gate-simulator", title: "Online Logic Gate Simulator | Cirkit",
    description: "Explore AND, OR, NOT, XOR and other logic gates in a virtual circuit. Predict truth-table outputs, switch inputs and test digital logic.",
    heading: "Online logic gate simulator",
    references: [{ title: "SparkFun Learn: Logic levels", url: "https://learn.sparkfun.com/tutorials/logic-levels" }],
    relatedPaths: ["/electronics-tutorials/start-with-a-loop", "/circuit-design-software", "/arduino-simulator"],
    sections: [
      { heading: "Understand input and output states", paragraphs: ["A logic gate maps digital inputs to an output. A binary input is represented as 0 or 1; real electrical logic uses voltage ranges, not universal fixed voltages. For two inputs A and B, an AND gate outputs 1 only when both are 1. OR outputs 1 if at least one is 1, and XOR outputs 1 if exactly one is 1. NOT inverts its input."] },
      { heading: "Make a truth-table experiment", paragraphs: ["Cirkit includes AND, OR, NOT, NAND, NOR, XOR, XNOR and buffer gate components. Open the workspace, place a gate, wire appropriate power and input sources, and inspect the output with a suitable virtual indicator or instrument. Test every input combination (00, 01, 10, 11 for two inputs), record the result, and compare it with the predicted truth table.", "Repeat with a NAND gate, whose output is the inverse of AND. Try combining gates to see how intermediate outputs affect the final state. Avoid floating inputs; check the component pin labels."] },
      { heading: "From a truth table to a circuit", paragraphs: ["Keep each test small enough to understand independently. Once the individual gates behave as expected, connect outputs to inputs and test the entire circuit again. Check real logic-level thresholds, supply requirements and timing against the intended device documentation."] },
    ],
  },
  {
    path: "/schematic-editor", title: "Online Circuit Schematic Editor | Cirkit",
    description: "Inspect a circuit as a schematic, trace connections, review component values and export diagrams for your electronics projects in Cirkit.",
    heading: "Online circuit schematic editor",
    relatedPaths: ["/circuit-design-software", "/breadboard-simulator", "/electronics-tutorials/start-with-a-loop"],
    sections: [
      { heading: "Read the electrical connections", paragraphs: ["A schematic describes how terminals connect, rather than exactly where they sit on a breadboard. A clear diagram makes it easier to follow the path from the supply through a load and back. Build and edit the project in Cirkit's visual workbench, then open its schematic view to inspect the same circuit from another perspective."] },
      { heading: "Review before exporting", paragraphs: ["Check polarity, connection points and component values. Trace individual connections through the circuit and compare them with the intended design. Use the component view to check parts and values before exporting a diagram. The schematic view represents your circuit; it is not a replacement for the workbench where components are placed and wired."] },
      { heading: "Use the diagram to troubleshoot", paragraphs: ["For an LED that does not light, trace the complete loop and inspect the resistor and LED orientation. Run the simulation and compare the meter readings with the expected behavior. Save the revised project so the schematic and workbench remain consistent."], links: [{ path: "/electronics-tutorials/choose-an-led-resistor", label: "Calculate an LED resistor" }] },
    ],
  },
  {
    path: "/about", title: "About Cirkit | Circuit Design and Simulation",
    description: "Learn what Cirkit does, who it is built for, how the electronics workspace helps you learn, and where to find support.",
    heading: "About Cirkit",
    relatedPaths: ["/circuit-design-software", "/electronics-tutorials", "/arduino-simulator"],
    sections: [
      { heading: "A workspace for learning electronics", paragraphs: ["Cirkit is a browser-based electronics design and simulation tool for hobbyists, students and makers. Its purpose is to help you assemble, understand, and revisit circuit designs before working with physical hardware."] },
      { heading: "What you can do", paragraphs: ["Place virtual components, connect terminals, inspect schematics and component values, and run simulations. Use starter examples and tutorials to build confidence at your own pace. Sign in to save and revisit projects in your workspace."] },
      { heading: "Scope and support", paragraphs: ["Simulation models are approximations and do not establish that a real circuit is safe or compatible. The currently supported microcontroller and component capabilities depend on the deployed configuration. If you have questions about the tool or need account support, use the contact page."], links: [{ path: "/contact", label: "Contact Cirkit" }, { path: "/disclaimer", label: "Read the simulation disclaimer" }] },
    ],
  },
];

export const additionalTutorialGuides: SeoGuide[] = [
  {
    path: "/electronics-tutorials/ohms-law", title: "Ohm’s Law Formula and Examples | Cirkit",
    description: "Understand voltage, current and resistance using Ohm’s law. Calculate a worked example and check your predictions in a virtual circuit.",
    heading: "Ohm’s law: voltage, current and resistance", references: [physics],
    relatedPaths: ["/electronics-tutorials/start-with-a-loop", "/electronics-tutorials/choose-an-led-resistor", "/electronics-tutorials/series-vs-parallel"],
    sections: [
      { heading: "The equation", paragraphs: ["For an ohmic resistor, V = I × R, where V is the voltage across it in volts, I is the current through it in amperes and R is resistance in ohms. Rearranging gives I = V / R and R = V / I. Convert milliamperes to amperes before calculating: 10 mA is 0.010 A."] },
      { heading: "Work a numerical example", paragraphs: ["With 5 V across a 1,000 ohm resistor, I = 5 / 1,000 = 0.005 A, or 5 mA. Raising the resistance to 2,000 ohms at the same voltage reduces the current to 2.5 mA. Resistor power is P = V × I; the first example dissipates 0.025 W. Actual component ratings and temperature matter."] },
      { heading: "Compare calculation with simulation", paragraphs: ["In Cirkit, create a low-voltage source and resistor circuit. Measure voltage across the resistor and current in its series path. Change resistance and observe the current. Do not treat LEDs or other nonlinear components as fixed resistors; their behavior depends on current and voltage."], links: [{ path: "/electronics-tutorials/choose-an-led-resistor", label: "Apply Ohm’s law to an LED" }] },
    ],
  },
  {
    path: "/electronics-tutorials/series-vs-parallel", title: "Series vs Parallel Circuits | Cirkit",
    description: "Compare series and parallel resistor circuits, calculate equivalent resistance and predict how voltage and current change in each arrangement.",
    heading: "Series vs parallel circuits", references: [series, physics],
    relatedPaths: ["/electronics-tutorials/ohms-law", "/electronics-tutorials/read-a-voltage-divider", "/electronics-tutorials/multimeter"],
    sections: [
      { heading: "Series resistors", paragraphs: ["Components connected end to end in one path carry the same current. For two resistors, the total resistance is R1 + R2. With a 5 V source and two 1 kΩ resistors in series, the total is 2 kΩ and current is 2.5 mA. The voltage drop across each equal resistor is 2.5 V."] },
      { heading: "Parallel resistors", paragraphs: ["Parallel branches share the same two connection nodes, so their voltage is equal. Equivalent resistance is 1 / (1/R1 + 1/R2). Two 1 kΩ resistors in parallel have 500 Ω equivalent resistance. At 5 V, each branch carries 5 mA and total source current is 10 mA."] },
      { heading: "Compare in Cirkit", paragraphs: ["Build both low-voltage examples and predict the two current readings before starting simulation. In the parallel example, open one branch and observe that the other remains connected. In the series example, opening a connection stops current in the entire path. Inspect the schematic to verify which connection nodes are shared."], links: [{ path: "/electronics-tutorials/read-a-voltage-divider", label: "Continue with voltage dividers" }] },
    ],
  },
  {
    path: "/electronics-tutorials/arduino-led-blink", title: "Arduino LED Blink Tutorial | Cirkit",
    description: "Build an Arduino LED blink circuit, understand digital outputs and timing, and troubleshoot a virtual AVR sketch before testing hardware.",
    heading: "Arduino LED blink tutorial", references: [blink],
    relatedPaths: ["/arduino-simulator", "/electronics-tutorials/choose-an-led-resistor", "/logic-gate-simulator"],
    sections: [
      { heading: "Prepare a virtual circuit", paragraphs: ["Choose an AVR Arduino Uno, Nano or Pro Mini from the virtual parts library. Connect an LED in series with a suitable current-limiting resistor between a digital output and ground. Check LED polarity and the board's voltage rating. Use the pin number you actually connected in your sketch."] },
      { heading: "Understand the program", paragraphs: ["In setup(), configure the selected pin with pinMode(pin, OUTPUT). In loop(), set it HIGH with digitalWrite, wait with delay, set it LOW and wait again. A 500 millisecond delay in each state gives an approximate one-second cycle. Compilation requires the configured compiler service. Run the compiled firmware and observe whether the virtual LED changes state."] },
      { heading: "Troubleshoot a sketch", paragraphs: ["First check compiler messages, then confirm that the selected target and pin match the circuit. Inspect the ground and LED orientation, and compare the model reading with your estimate. Try changing the two delays separately to make the on and off times different. An onboard LED may use a different pin on different boards, so consult the board documentation before transferring the sketch."], links: [{ path: "/arduino-simulator", label: "Explore Arduino simulator capabilities" }] },
    ],
  },
  {
    path: "/electronics-tutorials/multimeter", title: "How to Use a Virtual Multimeter | Cirkit",
    description: "Learn to distinguish voltage, current and resistance measurements, and practice reading a virtual meter in simple low-voltage circuits.",
    heading: "How to use a virtual multimeter", references: [meter, physics],
    relatedPaths: ["/electronics-tutorials/ohms-law", "/electronics-tutorials/series-vs-parallel", "/electronics-tutorials/read-a-voltage-divider"],
    sections: [
      { heading: "Voltage is measured across two points", paragraphs: ["A voltmeter measures potential difference. In a low-voltage virtual circuit, connect the meter across the component or between a node and the reference ground, then select the appropriate voltage measurement. Predict the sign and magnitude before running the model."] },
      { heading: "Current follows a circuit path", paragraphs: ["An ammeter measures current flowing through a path, so a current measurement requires the instrument in series. Never place a real ammeter directly across a power supply. Use a low-voltage virtual circuit to compare the current through a resistor with Ohm's law. Model capabilities and the actual meter's modes determine which readings are available."] },
      { heading: "Check readings systematically", paragraphs: ["Start with a known source and resistor. Compare the displayed units with your calculation; milliamperes and amperes differ by a factor of 1,000. If the reading is unexpected, verify the selected mode, wire endpoints and values. Make resistance measurements only with power disconnected when working with real equipment, following its manual."], links: [{ path: "/electronics-tutorials/read-a-voltage-divider", label: "Practice measuring a voltage divider" }] },
    ],
  },
];
