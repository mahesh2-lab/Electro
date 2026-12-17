# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Hobbyists, students, and makers designing, simulating, and learning electronic circuits and microcontroller projects in the browser. They need one workspace to wire components, write firmware, inspect schematics and parts lists, run live simulations, and return to saved projects before building with physical hardware.

## Product Purpose

CircuitBench (currently branded **Cirkit** in parts of the live UI; see Brand Commitments) is a browser-based electronics design and simulation tool built on Next.js, React, Prisma, PostgreSQL, and Better Auth. Success means a user can create, wire, code, simulate, inspect, share, and revisit a circuit design in the browser.

## Positioning

A unified browser workbench combining visual circuit wiring, clean schematic and parts-list views, real-time circuit simulation with diagnostics, and integrated multi-microcontroller firmware execution (Arduino/AVR, RP2040, and ESP32) alongside starter templates, lessons, and project sharing. No external competitive claim beyond these implemented capabilities should be assumed.

## Operating Context

- **Public entry**: Landing page at `/` (`src/app/(landing)/page.tsx`) with sign-in (`/login`) and sign-up (`/signup`) powered by Better Auth (`/api/auth/[...all]`).
- **Authenticated workspace** (`src/app/(app)/(workspace)/`):
  - **Home & library**: `/dashboard` and `/projects` for managing account-owned projects.
  - **Editor workbench** (`(editor)/`): `/editor` (visual circuit canvas + dockable panels + Monaco code editor), `/schematic` (clean wiring diagram with export), and `/components` (parts list table).
  - **Guided content**: `/templates` (3 starter circuit templates) and `/learn` + `/learn/[slug]` (3 structured circuit lessons).
  - **Sharing & discovery**: `/community` + `/community/[projectId]` (published projects and remixing) and `/gallery` + `/gallery/[projectId]` (public gallery and forking), backed by project `visibility` and `publishedAt` fields in Prisma.
  - **Account**: `/profile` for user details and persisted `BetaSettings`.
- **Persistence**: Users, sessions, accounts, beta settings, devices, and projects are stored in PostgreSQL via Prisma (`prisma/schema.prisma`). No guest workspace is intended.

## Capabilities and Constraints

- **Component registry**: 50 devices in `devices.json` across 10 categories (`Power`, `Basic`, `Input`, `Output`, `Instruments`, `Logic`, `Microcontrollers`, `Digital Sensors`, `Analog Sensors`, `Prototyping`), also served via `/api/devices` and `/devices.json`.
- **Circuit simulation**: Real-time electrical solving, automatic wire/net tracking, and actionable safety warnings/diagnostics, with schematic export.
- **Microcontroller simulation**:
  - **AVR / Arduino** (`avr8js`): Arduino Uno, Nano, and Pro Mini with GPIO, ADC, Timer, Serial, and TWI/I2C LCD adapters, plus Arduino examples/libraries and compilation routes (`/api/arduino/compile`, `/api/mcu/compile`).
  - **RP2040** (`rp2040js`): Raspberry Pi Pico runtime with GPIO, ADC, and Serial adapters running in a Web Worker.
  - **ESP32**: ESP32 DevKit V1 runtime (`esp_emu` WebAssembly) running in a Web Worker.
  - **Remote sandbox gateway**: `/api/mcu/session` is an authenticated proxy for an optional external containerized emulator runner configured via `MCU_SANDBOX_RUNNER_URL`. It returns `501` when unconfigured and never runs native emulators inside the Next.js server process.
- **Content grounding**: Templates (`src/content/templates.ts`) and lessons (`src/content/lessons.ts`) each currently provide 3 items (*Light an LED safely*, *Measure a voltage divider*, *Explore a potentiometer*; *Start with a complete circuit*, *Choose a resistor for an LED*, *Read a voltage divider*). Do not fabricate users, testimonials, community projects, or usage statistics.

## Brand Commitments

- **Name reconciliation needed**: `package.json`, `CONTEXT.md`, `DESIGN.md`, and prior product docs use **CircuitBench**, whereas `src/app/(landing)/layout.tsx`, `src/app/(landing)/page.tsx`, `src/app/(app)/layout.tsx`, and the `X-Cirkit-User-Id` header use **Cirkit**. Standardize on one name across product copy and metadata.
- **Theme & accent reconciliation needed**: Keep a clean, light engineering-tool style. The landing page uses a green palette (`#0B2E22`, `#6EE7B7`, `#f6f8f6`), while the global workspace stylesheet (`src/styles/index.css`) uses a blue `--accent` (`#1e5a8a`) alongside `--sim-green` (`#166534`). Align the workspace accent token with the intended brand palette rather than assuming they match.

## Evidence on Hand

- App routes and metadata: `src/app/(landing)/`, `src/app/(app)/`, and `src/app/api/`.
- Database schema: `prisma/schema.prisma`.
- Device catalog: `devices.json` (50 devices across 10 categories).
- Guided content: `src/content/templates.ts` and `src/content/lessons.ts`.
- Simulation & MCU architecture: `src/simulation/microcontrollers/` and `src/simulation/workers/`.
- Visual tokens & editor layout: `src/styles/index.css` and `DESIGN.md`.
- Landing page circuit preview artwork is illustrative, not evidence of real user projects or usage stats.

## Product Principles

- Keep building, wiring, coding, and simulating circuits as the core workflow.
- Let users resume, create, find, and share their own work without duplicating project information.
- Ground every view in real data and honest status messaging (including unconfigured external runners and empty community/project states).
- Keep controls compact and neutral so the circuit canvas and schematic remain the primary focus.

## Accessibility & Inclusion

The interface must remain responsive, keyboard accessible, and readable at accessible contrast across landing, workspace, editor, and learning views.
