# Cirkit logo design workflow (CodeMCP)

## Where we are today

- Mark: `public/favicon.svg` (mint branching nodes on dark green). It can read as a generic "share" icon.
- PNG icons: `public/assets/brand/icon-{180,192,512}.png`
- Name and tagline: `src/lib/brand.ts`; asset URLs: `src/lib/siteAssets.ts`
- Colours: tile `#0B2E22`, mint `#6EE7B7`, landing green `#15803d` / `#16a34a`, ink `#0d1b14`, LED amber `#f59e0b` (404 art)
- App UI accent is blue `#1e5a8a` (`src/styles/ui-primitives.css`), unlike the green mark and landing page
- Fonts: Inter, JetBrains Mono
- Mark sizes in UI: 20 (landing), 22 (editor, 404), 26 (login), 32 (sidebar)
- Name risk: "Cirkit Designer" (cirkitdesigner.com) is an existing online circuit design and simulation tool

## Stages

Each stage ends with a gate. Do not continue until the owner approves it.

### 0. Name check (before any drawing)
- Review the overlap with Cirkit Designer; search trademark registers in target markets and domains.
- Get legal advice if the product will be public or commercial.
- **Gate:** keep the name, or rename.

### 1. Brief
- CodeMCP: `get_project_context`, `get_memory`, `search_code`
- Audience: students, hobbyists, makers.
- Personality: precise, approachable, hands-on.
- Decide: green or blue as the brand colour.
- **Gate:** one-page brief approved.

### 2. Concepts
- CodeMCP: `write_file` to `design-assets/originals/brand/concepts/`
- Three distinct monochrome SVGs on a 24x24 grid:
  - A. **Trace C**: a letter C drawn as a PCB trace with a pad at each end
  - B. **Live LED**: a simplified diode symbol with one light ray
  - C. **Closed loop**: a square circuit loop broken by one component
- Avoid: thin detail, gradients, text inside the mark, look-alikes of other tools.
- **Gate:** choose one (at most two) to refine.

### 3. Preview and test
- CodeMCP: `write_file` a preview page at `public/brand-preview.html`, then `browser_start` (`npm run dev`, port 3000, path `/brand-preview.html`), `browser_screenshot`, `browser_close`
- Show each concept at 16, 20, 22, 26, 32, 180 and 512 px; on light, dark and single colour; beside the word "Cirkit" in Inter.
- Acceptance:
  - [ ] Recognisable at 16 px
  - [ ] Works in one colour
  - [ ] Graphic contrast at least 3:1
  - [ ] Three test users do not mistake it for a share or network icon
- **Gate:** final direction approved.

### 4. Refine
- Align to the grid, balance optically, define clear space (one pad diameter).
- Produce: mark, horizontal lockup, mono version, maskable 512 px icon (keep content in the central 80% circle).
- Convert wordmark text to paths.
- **Gate:** final artwork approved.

### 5. Roll out
- Work on a branch.
- Keep the path `/favicon.svg` and overwrite its contents.
- Replace the 180, 192 and 512 PNGs (export with Sharp).
- If colours change, update `src/app/manifest.ts` and the CSS tokens.
- A maskable icon also needs a `purpose: "maskable"` entry in the manifest; update `src/lib/__tests__/seo.test.ts` if the size list changes.
- Retake showcase screenshots that show the old mark (originals in `design-assets/originals/`, then `npm run assets:optimize`).
- Delete `public/brand-preview.html`.

### 6. Verify and hand off
- `npm run assets:check`, `npm run assets:audit`, `npm run typecheck`, `npm test`, `npm run build`
- CodeMCP browser: check landing, login, editor, sidebar, 404 and the browser tab, on desktop and mobile.
- Update `docs/asset-management.md`; save decisions with `record_memory`.
