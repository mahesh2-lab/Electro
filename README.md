<div align="center">

<img src="./assets/readme/hero-banner.jpg" alt="Cheerful flat cartoon electronics workbench with the friendly mint-green Cirkit LED mascot sitting beside a glowing deep-emerald circuit board, resistors, jumper wires, battery pack, microcontroller, and multimeter" width="100%" />

<br />
<br />

<img src="./public/favicon.svg" alt="Cirkit logo: rounded deep-emerald square with mint circuit nodes" width="56" height="56" />

# Cirkit

**Build & Test Circuits Online** ⚡

A friendly browser-based electronics playground where you place parts, connect wires, and watch your circuits come to life — before you ever touch real hardware.

</div>

---

## 💡 What is Cirkit?

<img src="./assets/readme/mascot-led.jpg" alt="Cirkit's friendly mint-green LED mascot smiling and waving with its little curved wire legs" width="140" align="right" />

Ever wanted to poke around with LEDs, resistors, batteries, or microcontrollers without worrying about burning out a part (or your fingers)?

**Cirkit is your safe digital workbench.** Drag parts onto the grid, snap wires between pins, flip switches, and turn dials to see what happens right away. Mistakes don't fry anything here — they just teach you something cool.

Whether you're a student lighting up your very first LED, a hobbyist sketching out an idea, or just curious how electricity flows in a loop, Cirkit is built to make tinkering feel approachable and fun.

<br clear="right" />

---

## ✨ Why you'll love it

- **⚡ Live results as you wire and adjust** — Watch voltages, currents, LEDs, and meters respond right away when you connect wires or change part values.
- **🛡️ Friendly safety alerts** — Get an instant heads-up if an LED gets too much power or a battery hits its limit, so you can fix it before building for real.
- **🧰 50 ready-to-use parts** — Everything from resistors, batteries, switches, and LEDs to sensors, logic gates, a multimeter, and microcontrollers.
- **👀 Four handy views** — Switch smoothly between the **Circuit Builder**, **Clean Diagram**, **Parts List**, and **Parts Library** without leaving your workspace.
- **📄 One-click exports** — Download a crisp diagram image (`.SVG`) or a print-ready `.PDF` whenever you want to share or print your circuit.
- **🤖 Microcontroller simulation** — Experiment with **Arduino Uno** and **Raspberry Pi Pico** (with additional boards like Arduino Nano, Arduino Pro Mini, and ESP32 DevKit V1 also defined in the parts registry and simulation folder).

---

## 🚀 Your first circuit

Building your first working circuit takes just three simple steps:

1. **Place** — Drag a power supply, a resistor, and an LED onto the dotted grid.
2. **Wire** — Click between pins to connect them into a complete loop (`+` → resistor → LED → `−`).
3. **Light!** — Start the simulation and watch your LED glow — safely!

<div align="center">
  <img src="./assets/readme/first-circuit-comic.jpg" alt="Three-panel cartoon comic showing the mint-green LED mascot: 1. Place parts onto a dotted grid, 2. Wire colorful connections between pins, and 3. Light! jumping happily as the LED glows" width="100%" />
</div>

---

## 👀 Take a peek

Here's a look at Cirkit's four views in action:

| Circuit Builder | Clean Diagram |
| :---: | :---: |
| <img src="./public/showcase/circuit-live.webp" alt="Cirkit Circuit Builder view showing a 10 V power supply, two resistors, and a multimeter wired together with the component library docked on the right" width="100%" /> | <img src="./public/showcase/schematic-view.webp" alt="Cirkit Clean Diagram schematic view of a motor and LED testbench with Download .SVG and Download .PDF export buttons" width="100%" /> |
| Place parts, connect wires, and watch your circuit run live. | A neat wiring diagram you can save as an SVG or print as a PDF. |

| Parts List | Parts Library |
| :---: | :---: |
| <img src="./public/showcase/component-list.webp" alt="Cirkit Parts List table displaying every component, its category, properties, and position in the circuit" width="100%" /> | <img src="./public/showcase/admin-registry.webp" alt="Cirkit Parts Library view showing registered components, pin coordinates, and editable properties" width="100%" /> |
| Every part and setting organized in one clear table. | Browse ready-to-use components with clear details and pin layouts. |

> *Note: These screenshots are existing captures from `public/showcase/`. Newer builds use the **Cirkit** name and include **50** components in `devices.json`.*

---

## 🧪 Try these first

Not sure what to build yet? Open one of the built-in starter circuits and lessons to learn by doing:

### Starter circuits

| Starter circuit | Level | What you'll explore |
| :--- | :--- | :--- |
| **Light an LED safely** | Getting started | Add a series resistor (150 Ω with a 5 V supply) to keep LED current within its rated range. |
| **Measure a voltage divider** | Building confidence | Use two equal 10 kΩ resistors on a 10 V supply to create and measure half of the supply voltage. |
| **Explore a potentiometer** | Building confidence | Adjust the wiper position and watch how the output voltage changes on a multimeter. |

### Beginner lessons

- **Start with a complete circuit** *(Beginner, 3 min)* — Learn how a source, a load, and a closed path work together.
- **Choose a resistor for an LED** *(Beginner, 4 min)* — Estimate a series resistor from the supply voltage and LED ratings using `R = (Vs − Vf) / I`.
- **Read a voltage divider** *(Intermediate, 4 min)* — Use two series resistors to create a lower voltage at their junction and measure it.

---

## 💻 Run it yourself

Cirkit is a Next.js app backed by PostgreSQL (via Prisma). You can spin it up locally in just a few commands:

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Start PostgreSQL** (using the included `docker-compose.yml`)

   ```bash
   docker compose up -d db
   ```

3. **Set your environment variables** in a local `.env` file (never commit secrets!):

   - `DATABASE_URL` — PostgreSQL connection string pointing to your `circuitbench` database on `localhost:5432`.
   - `BETTER_AUTH_SECRET` — A random secret string for signing auth sessions.
   - `BETTER_AUTH_URL` — Defaults to `http://localhost:3000` locally.
   - Optional OAuth, email, and MCU flags (see the technical details block below).

4. **Generate the Prisma client & run migrations**

   ```bash
   npm run db:generate
   npm run db:migrate
   ```

5. **Start the dev server**

   ```bash
   npm run dev
   ```

Open `http://localhost:3000` in your browser and start wiring!

---

<details>
<summary><strong>🔧 Under the hood (extra technical details)</strong></summary>

### Tech stack (from `package.json`)

- **Framework:** Next.js 16, React 19, TypeScript
- **Styling & motion:** Tailwind CSS v4, Motion, Lucide icons, Inter & JetBrains Mono
- **State & editor:** Zustand, Monaco Editor (`@monaco-editor/react`), Three.js
- **Database & auth:** Prisma + PostgreSQL, Better Auth
- **Microcontroller emulators:** `avr8js` (AVR / Arduino) and `rp2040js` (RP2040 / Raspberry Pi Pico)
- **Testing & lint:** Vitest, ESLint

### Simulation engine (`src/simulation/`)

- `netlist.ts` — Tracks electrical connections across wires and pins.
- `mnaSolver.ts` — Solves the circuit using Modified Nodal Analysis (Gaussian elimination with partial pivoting).
- `models.ts` — Device simulation models and component behavior.
- `simulation.worker.ts` / `simulationRunner.ts` — Runs simulation work smoothly in the background.
- `diagnostics/` — Checks for issues and generates circuit warnings.
- `microcontrollers/` — Contains Arduino (Uno, Nano, Pro Mini), Raspberry Pi Pico (RP2040), and ESP32 DevKit V1 support.

### Parts registry (`devices.json` — 50 components total)

| Category | Count |
| :--- | ---: |
| Input | 12 |
| Output | 9 |
| Logic | 8 |
| Microcontrollers | 6 |
| Basic | 5 |
| Digital Sensors | 3 |
| Power | 3 |
| Prototyping | 2 |
| Analog Sensors | 1 |
| Instruments | 1 |

### Environment variables referenced in the codebase

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection URL used by Prisma (`prisma/schema.prisma`) |
| `BETTER_AUTH_SECRET` | Session signing secret for Better Auth |
| `BETTER_AUTH_URL` | Base URL for auth callbacks (defaults to `http://localhost:3000`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional Google sign-in |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Optional GitHub sign-in |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Optional email delivery for verification codes |
| `ENABLE_RP2040` / `ENABLE_ESP32` | Optional feature flags for RP2040 and ESP32 microcontroller boards (`src/lib/mcuAvailability.ts`) |
| `ENABLE_SEARCH_INDEXING` | Optional SEO indexing flag |
| `NEXT_PUBLIC_DICEBEAR_AVATAR_ENDPOINT` | Optional avatar endpoint override |

### Common npm scripts

```bash
npm run dev           # Start local dev server
npm run build         # Build production bundle
npm run start         # Start production server
npm run lint          # Run ESLint
npm run typecheck     # Run TypeScript type checks
npm run test          # Run Vitest unit tests
npm run db:generate   # Generate Prisma client
npm run db:migrate    # Apply Prisma migrations
npm run assets:check  # Validate static assets
```

</details>

---

## 🎉 Join the fun

<div align="center">
  <img src="./assets/readme/mascot-waving.jpg" alt="Cirkit's mint-green LED mascot winking and waving enthusiastically from a deep-emerald circuit pad surrounded by sparkles and tiny resistor doodles" width="130" />
</div>

Found a bug, spotted a weird circuit reading, or have an idea for a new component or starter lesson? Contributions, bug reports, and friendly feedback are always welcome — open an issue or pull request in the repository and say hi!

*No `LICENSE` file is currently present in this repository.*
