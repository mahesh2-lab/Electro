---
target: src/components/DashboardClient.tsx
total_score: 24
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
target_identity: "file:C:\\Users\\azure\\Documents\\projects\\Electro\\src\\components\\DashboardClient.tsx"
target_fingerprint: "sha256:008483a1e107ce9292d555e2df576aeff24073ad64cf79ef46202d38570455ef"
target_path: "C:\\Users\\azure\\Documents\\projects\\Electro\\src\\components\\DashboardClient.tsx"
timestamp: 2026-12-14T08-46-28Z
slug: src-components-dashboardclient-tsx
---
# CircuitBench Dashboard Critique and Shape

⚠️ DEGRADED: single-context (sub-agent spawn failed: 400 The requested model is not supported.)

Target: `src/components/DashboardClient.tsx` (slug: `src-components-dashboardclient-tsx`). Product record: `PRODUCT.md`.

## Product initialization

CircuitBench is an authenticated browser-based circuit design and simulation app for hobbyists and makers. The current workflow includes account-owned projects, a circuit editor, schematic and component views, and simulation. The user's pinned goals are to resume, create, and find circuits quickly; keep the clean light style and green accent; and never fabricate projects, community content, or statistics. A unique competitive position is not confirmed. Templates, learning content, and community publishing are not implemented today.

## Dashboard critique

| Current element | Verdict | Reason and recommendation |
|---|---|---|
| Brand masthead, Projects tab, sign-out | MOVE | Put brand and labeled product destinations in the collapsible sidebar. Put account/settings and sign-out at its bottom. |
| “Good to see you” greeting and helper copy | REMOVE | It adds no task information. Keep a direct page title such as “Home.” |
| New project action | KEEP | Preserve as the clear primary action, visible on Home and My Projects. |
| Stats row, Most used part, Circuit snapshot | REMOVE | The user explicitly does not want part/wire statistics. They compete with the three jobs and repeat project details. |
| Large Continue preview plus first library card | MERGE | Keep one compact resume card for the latest project on Home; move the full project collection to My Projects. Never show the same latest project twice on one page. |
| Circuit preview | KEEP | It uses actual project geometry and computes an SVG viewBox around component/wire bounds. Keep it compact and inspect readability for unusually sparse or long circuits; omit count text from visible and accessible card labels. |
| Project library on Home | MOVE | Make it the My Projects page; Home should link there rather than echo the full library. |
| Project name and last-edited metadata | KEEP | These are enough to identify and find work. Remove part/wire count chips. |
| Search, sort, grid/list controls | KEEP / MOVE | Keep on My Projects, where they help find older work; they are unnecessary on Home. |
| Rename hidden in the card menu | MOVE | Keep rename, but expose a clear inline title-edit affordance in the library and editor. The current “Untitled Circuit” default makes easy naming important. |
| Duplicate, export, delete menu | KEEP | Keep secondary actions in a keyboard-accessible menu; retain explicit delete confirmation. |
| Empty state and three-step workflow | MERGE | Use one concise first-run state and one Create project action. Avoid extra helper copy or a hand-drawn “sample” circuit; retain a prompt fallback if a real illustration asset is later supplied. |
| Loading, error, action feedback, no-results states | KEEP / REFINE | Keep retry, clear-search, status and error feedback. Make skeletons match the new layout and ensure errors are user-safe. |
| Admin in navigation | REMOVE | Keep Admin out of the product sidebar; it does not belong in this hobbyist workflow. |

## Design review

**Specificity verdict:** Partly product-specific. Circuit geometry, part art, and the light drafting-canvas treatment fit a circuit workbench. The statistics + featured panel + repeated card structure reads like a generic admin dashboard and obscures the actual jobs. The local dashboard green styling also conflicts with the global blue `--accent` token.

| # | Heuristic | Score / 4 | Key issue |
|---|---|---:|---|
| 1 | Visibility of system status | 3 | Action notices and errors exist; the initial skeleton is not clearly announced to assistive technology. |
| 2 | Match between system and real world | 3 | Circuit labels are familiar to hobbyists; greeting and redundant summary copy are filler. |
| 3 | User control and freedom | 3 | Search can be cleared and rename can be cancelled; deletion has confirmation but no undo. |
| 4 | Consistency and standards | 2 | Dashboard has a separate masthead and hard-coded green styling beside a blue global accent. |
| 5 | Error prevention | 3 | Rename is required/limited and delete is confirmed; naming remains hidden behind a menu. |
| 6 | Recognition rather than recall | 3 | Search and sort are visible, but rename is buried and the app has no persistent page map. |
| 7 | Flexibility and efficiency | 2 | Grid/list and sort help; no dashboard keyboard accelerators or bulk workflow. |
| 8 | Aesthetic and minimalist design | 1 | Stats, snapshot, and repeated latest-project preview compete with resume/create/find. |
| 9 | Error recovery | 2 | Retry and inline feedback exist, but raw service errors can reach the UI and delete has no undo. |
| 10 | Help and documentation | 2 | The empty state gives a three-step explanation, but contextual learning/resources are absent. |
| **Total** | | **24 / 40** | **Acceptable; remove duplicated information and establish clear IA.** |

Cognitive load: **3 of 8 checks fail**—single focus (resume and library compete), hierarchy (stats and snapshot compete with New project), and working memory (the newest project is repeated). The menu is useful progressive disclosure; no single visible control group exceeds four choices.

**What works:** real per-user projects rather than dashboard mock data; a geometry-fitted circuit preview; project CRUD, search/sort/view modes, and explicit load/error/retry feedback.

**Priority issues**

1. **[P1] Duplicated dashboard content.** The latest project is featured and repeated in the library, with counts and a snapshot panel adding noise. Remove the stats/snapshot and keep a single compact resume card on Home.
2. **[P1] No workspace wayfinding.** The dashboard masthead exposes only Projects; the requested Home, My Projects, Community, Templates/Examples, Learn, and Profile/Settings map does not exist. Add a labeled collapsible sidebar with active-page state and a mobile drawer.
3. **[P1] Small secondary text fails contrast.** `#718078` on `#fbfcf9` is 4.03:1 and `#738178` is 3.97:1, below 4.5:1 for normal text. Darken these tokens and verify every text/surface pairing.
4. **[P2] Naming is too hidden.** Rename is only available from a card action menu. Add a visible inline rename affordance without adding a modal to the create flow.
5. **[P2] Motion and mobile controls need a11y polish.** The dashboard skeleton pulse ignores reduced-motion; clear/menu/view controls are 24–36 px. Stop non-essential pulse motion for reduced-motion users and enlarge mobile targets.

**Personas:**
- **Alex, power user:** can search/sort and switch list/grid, but cannot move between workspace areas from the dashboard and must open a menu to rename.
- **Jordan, first-time hobbyist:** sees a clear New project action, but the repeated featured/library structure and multiple headings delay choosing a starting point; current empty copy over-explains.
- **Sam, keyboard/screen-reader user:** focus styles and labeled controls are present, but small low-contrast metadata, unannounced loading, and small icon targets make scanning and activation harder.

## Technical audit

| Dimension | Score / 4 | Evidence |
|---|---:|---|
| Accessibility | 2 | Good labels/focus/error patterns; contrast, reduced-motion skeleton, initial loading announcement, and target sizes need work. |
| Performance | 3 | `React.memo` and `useMemo` reduce repeated preview work; all owned projects and previews are still rendered together, with no paging/virtualization. |
| Theming | 2 | Root tokens exist, but dashboard rules use many literal colors and the global blue accent conflicts with the pinned green accent. Dark mode is not a stated requirement. |
| Responsive design | 3 | Three/two/one-column breakpoints and wrapped mobile controls exist; icon controls are small and the dashboard has no requested mobile drawer yet. |
| Implementation integrity | 2 | Real project data and CRUD underpin the page, but duplicated project information and absent destinations contradict the intended product structure. |
| **Total** | **12 / 20** | **Acceptable; address the P1 items before release.** |

Verified technical findings: the dashboard's secondary text contrast is below AA; skeleton animation is not disabled in the reduced-motion rule; touch controls are below the preferred 44 px target; `GET /api/projects` returns all of a user's projects and the dashboard renders all cards at once; API failures can return raw Prisma/database detail that the client displays. Use user-safe errors and keep diagnostic detail server-side. Existing focus-visible styles, semantic sections, input labels, error/status roles, and the preview's geometry-based fit are positive. Desktop/mobile visual verification of the dashboard was blocked because `/dashboard` redirected to `/login`; no credentials were supplied or used.

## Live reference check

- **Tinkercad Circuits** — live route loaded. Its client-rendered page exposed navigation/footer but little meaningful circuit-page content in the available snapshot, so detailed interaction patterns could not be verified. Borrow only the beginner-friendly, hands-on entry principle after a direct product review; avoid importing its broader 3D-maker navigation into CircuitBench.
- **Wokwi** — live site accessible. Its public framing emphasizes browser simulation and digital/ESP32/chip work. Borrow the direct “open a simulator and try it” path; avoid chip/silicon-specific claims and complexity for a broader hobby-circuit audience.
- **Flux.ai** — live site accessible. It frames one project across electronics, PCB, firmware, mechanical design, and manufacturing with AI. Borrow the clear project-as-source-of-truth idea; avoid AI-first positioning, professional manufacturing scope, or unsupported engineering claims.
- **CircuitVerse** — live site accessible. It separates simulator launch, tutorials, and community exploration for digital logic. Borrow clear Build / Explore / Learn entry points and real public circuits; avoid fabricated community counts and avoid narrowing CircuitBench to logic gates.

These are pattern references, not layouts or branding to copy.

## Proposed shape (no code)

**Navigation:** collapsible desktop sidebar; drawer on mobile with backdrop, Escape close, focus return, visible labels, and active route state. Brand at top. Primary links: Home, My Projects, Templates & Examples, Community, Learn. Profile & Settings and sign out at bottom. Do not show future destinations as dead/disabled links; add each when its phase is real. Keep the public landing page at `/` separate from signed-in Home.

**Home wireframe:**

```text
┌ Sidebar ─────────┐  Home                         [New project]
│ CircuitBench     │  Continue
│ Home             │  ┌ compact fit-to-circuit preview ──────────┐
│ My Projects      │  │ Project name · edited time       [Resume] │
│ Templates*       │  └───────────────────────────────────────────┘
│ Community*       │  [My Projects →]
│ Learn*           │
│                  │
│ Profile & Settings│
└──────────────────┘
* added when its phase ships
```

No greeting, stats, snapshot, or full project grid on Home. My Projects owns the searchable/sortable grid/list; cards show preview, name, and last-edited date only. Keep New project available there too. Naming is an inline title action; duplicate/export/delete stay secondary.

**Page map and states:**

| Page / route | First-time and empty | Loading | Error / recovery |
|---|---|---|---|
| Home `/dashboard` | One create CTA and compact blank-workbench state; after templates ship, offer a real template path. | Resume-card skeleton matching final layout. | Explain project-load failure safely; Retry. |
| My Projects `/projects` | No projects: Create project; no matches: Clear search. | Card skeletons in selected grid/list shape. | Preserve search and show Retry. |
| Templates & Examples `/templates` | Show only authored, real examples; honest empty state if none. First visit gives one short “start from a template or blank” path. | Template-card skeletons. | Retry and preserve selected category/search. |
| Community `/community` | No published circuits: explain public/private and offer Explore or publish; no invented posts. | Public-circuit skeletons. | Retry; explain if community service is unavailable. |
| Learn `/learn` | First visit offers a real “Start here” learning path; no content means an honest empty state. | Lesson/list skeletons if content is fetched. | Retry failed lesson and return to Learn index. |
| Profile & Settings `/profile` | Show account identity; identify optional missing fields without fabricated defaults. | Account skeleton. | Retry account load; keep sign-out reachable. |

Exclude Starred, Shared, and Trash initially: search/sort covers discovery; collaboration and restoration lack data models/policies. Revisit only when those workflows exist.

**Backend boundary:** Phase 1 can use the existing Prisma-backed project list/create/update/delete API. Profile display can use the existing authenticated session; profile editing/preferences need an explicit API decision. No template or learning data function/content exists today: Phase 2 needs real authored JSON/MDX or a content source; do not seed pretend examples. Static curated content can avoid a database migration. Phase 3 requires a Prisma migration for visibility and public metadata, public browse/search endpoints, authorization and ownership checks, safe private-by-default publishing, and copy/remix that creates a new owned project. Add moderation/reporting and privacy controls before exposing user content. The current project API is authenticated and owner-scoped; it cannot power public browse as-is.

**Delivery phases:** (1) Home, My Projects, collapsible sidebar/mobile drawer, visible naming, and real project states; (2) Templates/Examples plus Learn as curated content, gated on authored material; (3) Community browse/search/open/remix and public/private publishing, after backend schema/API and moderation/privacy work.

## Questions to consider

- Should Home remain limited to the single latest project, with all older work one click away in My Projects? This is the cleanest way to avoid showing project information twice.
- Confirm private-by-default publishing before Phase 3; it is the safer starting point for hobbyist projects.
