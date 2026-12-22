# Cirkit technical SEO audit — 2026-12-21

## Site identity and scope

| Fact | Evidence |
|---|---|
| Brand: Cirkit; legacy package name CircuitBench | `src/lib/brand.ts`, `package.json` |
| Canonical production origin: https://cirkit.heymahesh.in (configured; live DNS/TLS not verified) | `src/lib/seo.ts`, `docs/seo-launch.md` |
| Browser electronics workbench, circuit wiring, simulation, schematics, parts list, firmware and saved projects | `PRODUCT.md`, `src/app/(landing)/page.tsx`, `src/components/LandingClient.tsx` |
| Audience: hobbyists, students and makers; international English audience is an inference | `PRODUCT.md`, both root layouts (lang=en) |
| Operator located in India, according to draft policy; no verified business premises or local service area | `src/content/legal.ts`, `src/lib/legal.ts` |
| Goal: educational discovery leading to account signup and saved circuit projects | landing CTAs, `src/app/(app)/(workspace)/layout.tsx` |
| Next.js 16.5.1 App Router, React 19, TypeScript, Tailwind, Motion, Prisma/PostgreSQL, Better Auth, Monaco, AVR/RP2040 engines | `package.json`, `prisma/schema.prisma`, simulation source, production build |
| ESP32/Pico experimental; availability is deployment-dependent | `src/content/seoGuides.ts`, `docker-compose.prod.yml` |

Keywords below are intent hypotheses, not researched search-volume estimates. No changes to existing URLs, authentication, features or visual layouts were made.

## Route inventory

Paths below are relative to the canonical origin. Rendering classification verified by the successful Next.js Webpack build. Source convention: every human-facing row is a page.tsx at the stated relative path under the named route group, unless noted.

| URL | Rendering | Source (under src/app) | Existing SEO / policy |
|---|---|---|---|
| / | Dynamic SSR plus client hydration | (landing)/page.tsx | Unique public meta, conditional indexing, canonical, OG, Twitter, WebSite/WebApplication |
| /arduino-simulator | Dynamic SSR | (landing)/arduino-simulator | Public guide metadata, breadcrumb |
| /breadboard-simulator | Dynamic SSR | (landing)/breadboard-simulator | Same, unique metadata |
| /electronics-tutorials | Dynamic SSR | (landing)/electronics-tutorials | Tutorial hub |
| /electronics-tutorials/[slug] | Dynamic SSR, content lookup | (landing)/electronics-tutorials/[slug] | Unique metadata, breadcrumb, notFound on unknown; 3 valid slugs below |
| /acceptable-use | Static | (landing)/acceptable-use | Unique title, description, canonical, noindex draft |
| /community-guidelines | Static | (landing)/community-guidelines | Same |
| /contact | Static | (landing)/contact | Same |
| /cookies | Static | (landing)/cookies | Same |
| /copyright | Static | (landing)/copyright | Same |
| /disclaimer | Static | (landing)/disclaimer | Same |
| /privacy | Static | (landing)/privacy | Same |
| /terms | Static | (landing)/terms | Same |
| /login | Dynamic SSR | (app)/login | Sign-in title, inherited noindex |
| /signup | Dynamic SSR | (app)/signup | Signup title, inherited noindex |
| /dashboard | Dynamic SSR/client | (app)/(workspace)/dashboard | Private title, noindex, auth |
| /projects | Dynamic SSR/client | (app)/(workspace)/projects | Same |
| /editor | Dynamic SSR/client | (app)/(workspace)/(editor)/editor | Same |
| /schematic | Dynamic SSR/client | (app)/(workspace)/(editor)/schematic | Same |
| /components | Dynamic SSR/client | (app)/(workspace)/(editor)/components | Same; missing original robots exclusion fixed |
| /profile | Dynamic SSR | (app)/(workspace)/profile | Private title, noindex, auth |
| /templates | Dynamic SSR/client | (app)/(workspace)/templates | Private title, noindex, auth |
| /learn | Dynamic SSR/client | (app)/(workspace)/learn | Private title, noindex, auth |
| /learn/[slug] | Dynamic SSR | (app)/(workspace)/learn/[slug] | Lesson metadata, noindex, auth, unknown lesson notFound; same three slugs as tutorials |
| /gallery | Dynamic SSR/client fetch | (app)/(workspace)/gallery | Private title/noindex, auth |
| /gallery/[projectId] | Dynamic SSR/client fetch | (app)/(workspace)/gallery/[projectId] | Generic public circuit title but noindex/auth; invalid project client error |
| /community | Dynamic redirect | (app)/(workspace)/community | Redirect to /gallery, after auth |
| /community/[projectId] | Dynamic redirect | (app)/(workspace)/community/[projectId] | Redirect to gallery detail, after auth |
| /_not-found (internal) | Static | Next generated, (app)/not-found.tsx | Noindex/404 by framework; verify runtime |
| /robots.txt | Dynamic handler | robots.ts | Explicit launch lock or crawl rules |
| /sitemap.xml | Dynamic handler | sitemap.ts | 7 content-driven URLs when unlocked |
| /manifest.webmanifest | Static handler | manifest.ts | New browser metadata, no ranking target |
| /devices.json | Dynamic handler | devices.json/route.ts | Catalog JSON; excluded from robots and new noindex header |

All API routes are dynamic handlers at `src/app/api/<path>/route.ts`, not search pages; original /api/ robots exclusion and no-store retained; new X-Robots-Tag noindex header covers them. Inventory: /api/account/export, /api/account/social-delete, /api/arduino/compile, /api/auth/[...all], /api/community, /api/community/[projectId], /api/community/[projectId]/remix, /api/community/[projectId]/report, /api/devices, /api/gallery, /api/gallery/[projectId], /api/gallery/[projectId]/fork, /api/health, /api/mcu/compile, /api/mcu/session, /api/projects, /api/projects/[projectId], /api/projects/[projectId]/visibility, /api/signup-verification.

## Prioritized audit

| Priority | Effort | Finding and outcome |
|---|---|---|
| High | Low | Indexing intentionally disabled unless ENABLE_SEARCH_INDEXING=true and BETTER_AUTH_URL matches canonical HTTPS. Preserve pending legal and launch approval; do not enable staging. |
| High | Medium | Draft privacy/terms and children's consent review explicitly pending. Keep all eight legal/support draft pages noindex and excluded; owner/legal review required. |
| High | Medium | Production DNS/TLS, redirects, status, headers and canonical host are not proven by repository. Owner should verify reverse proxy and deployment. |
| High | Low | No rendered SEO regression test originally. Added seo:check for raw HTML metadata, H1, internal links, redirects to login, real 404s and crawl policy; run each deployment. |
| Medium | Low | /components missing from robots exclusions; added; APIs and device JSON now send noindex header. Robots disallow alone does not prevent URL-only indexing; authentication remains primary. If private URL-only listings appear, use removal tools and permit recrawl of a noindex response where appropriate. |
| Medium | Low | Missing Bing verification, theme colors, manifest and Apple/raster icons. Implemented using the existing brand mark. Google verification retained. |
| Medium | Low | Tutorials used website OG type and breadcrumb only. Added article OG type and Article, WebPage, CollectionPage schema as appropriate. No invented author/date/reviews/ratings. |
| Medium | Low | Sitemap lacked image details. Added four actual homepage screenshots. No fake lastmod timestamps; update only from real revision dates. No video sitemap without public videos. |
| Medium | Low | Tutorial hub had one short intro section. Expanded with learning sequence and practical measurement advice. |
| Medium | Low | IndexNow not supported. Added explicit, validated post-deploy command, not activated or submitted. |
| Medium | Medium | Home is dynamic due to session-aware CTA and hydrates Motion, interactive circuit demo and scroll artwork. Already uses Next Image, responsive sizes, dimensions, local WOFF2 swap and lazy below-fold images. Profile LCP/INP/CLS before code splitting, reduced-motion or animation changes; no design changes without approval. No field measurements available. |
| Medium | Medium | Missing dedicated About/operator page and editorial source/date information. Draft contact existing; propose truthful about page and editorial review process with owner approval. Do not invent author credentials or changes dates. |
| Medium | Medium | Public gallery is authenticated; exposing public gallery for discovery requires feature/privacy/moderation approval. Missing projects show client error within private workspace, not an indexable soft 404. |
| Medium | Medium | Analytics/conversion events absent from inspected landing source. Choose privacy-respecting analytics and review consent first; then track signup completion and first successful simulation without sending circuit contents or identifiers. |
| Low | Low | Stable canonical links remove tracking parameter duplication; default Next trailing-slash handling. Capitals/alternate hosts and redirect loops require live proxy verification; no URL changes proposed. |
| Low | Low | Existing meaningful screenshot alt text, decorative logo empty alt, skip link, main and headings. Need real keyboard, contrast, touchscreen and mobile performance checks; no claim of full accessibility compliance. |
| Low | Low | One English locale; hreflang not needed. No location storefront, pricing/variants, events or public video; local business, product feeds, map, Event, Video and review schema not applicable. |
| Low | Low | Existing security headers (next.config.mjs), no API caching, public asset caching, local fonts. CDN, compression, production database latency and mixed content need deployed check. |

## Public search page map

| URL | Primary intent/topic | Title | Description | H1 | Schema after |
|---|---|---|---|---|---|
| / | online circuit simulator | Online Circuit Simulator & Designer \| Cirkit | Design, wire and simulate electronic circuits online with Cirkit. Explore Arduino boards, breadboards, virtual components and electronics tutorials. | Online Circuit Simulator | WebSite, WebApplication |
| /arduino-simulator | online Arduino simulator | Online Arduino Simulator \| Cirkit | Explore Arduino Uno, Nano and Pro Mini circuits in Cirkit. Connect virtual components, write AVR sketches and test your circuit in a browser. | Online Arduino simulator | WebPage, BreadcrumbList |
| /breadboard-simulator | virtual breadboard simulator | Virtual Breadboard Simulator Online \| Cirkit | Practice breadboard wiring with virtual resistors, LEDs, switches and power supplies. Design and inspect low-voltage electronics circuits in Cirkit. | Virtual breadboard simulator | WebPage, BreadcrumbList |
| /electronics-tutorials | electronics tutorials for beginners | Electronics Tutorials for Beginners \| Cirkit | Learn basic electronics with clear tutorials on closed circuits, LED resistors and voltage dividers, then practice in the Cirkit simulator. | Electronics tutorials for beginners | CollectionPage, BreadcrumbList |
| /electronics-tutorials/start-with-a-loop | how electrical circuits work | How an Electrical Circuit Works \| Cirkit | Understand closed and open circuits, sources, loads and current with a simple LED circuit and practical simulation exercises. | How does an electrical circuit work? | WebPage, Article, BreadcrumbList |
| /electronics-tutorials/choose-an-led-resistor | LED resistor calculation | How to Calculate an LED Resistor \| Cirkit | Calculate an LED current-limiting resistor using supply voltage, LED forward voltage and desired current. Follow a worked example. | How to calculate a resistor for an LED | WebPage, Article, BreadcrumbList |
| /electronics-tutorials/read-a-voltage-divider | voltage divider formula | Voltage Divider Formula and Example \| Cirkit | Learn the two-resistor voltage divider formula, calculate its output voltage and understand how a connected load affects the result. | Voltage divider formula and example | WebPage, Article, BreadcrumbList |

All 7 already had unique titles <=60 and descriptions <=155, tested after changes. No keyword target/schema for auth, private or draft routes; metadata source for draft pages is `src/components/LegalPage.tsx`, `src/content/legal.ts`, `src/lib/legal.ts`; private page metadata in own page files and (app)/layout.tsx. Do not index duplicate interactive lesson versions.

## 90-day plan

- Days 1–30: resolve launch/legal blockers, verify DNS and ownership, submit sitemap, validate all seven URLs; monitor index coverage and query impressions. Improve existing tutorial examples with honest screenshots, circuit diagrams and verified datasheet references. Seek feedback from instructors and maker communities without unsolicited link spam.
- Days 31–60: proposed new pages, subject to approval: Ohm's law practical guide, series vs parallel circuits, multimeter simulation, Arduino LED blink troubleshooting, GPIO basics. Link each to the tutorial hub and relevant current guide. Offer teachers a reusable lab exercise and seek voluntary resource-page mentions. Validate keywords in Search Console and keyword tools before publication.
- Days 61–90: proposed content: simulator comparison grounded in current verifiable features, breadboard wiring mistakes, resistor sizing, beginner circuit projects and documentation. Publish ESP32/Pico content only after actual production feature support is confirmed. Contact relevant open-source projects and educational blogs with useful original examples, not link exchanges, fake reviews or purchased links. Track referring domains and meaningful referral sessions.

## Monthly maintenance

- Verify index coverage, sitemap, robots, canonical URLs, rich-result diagnostics, redirects, 404s, HTTPS expiration and host variants.
- Run npm run seo:check, npm run assets:check, targeted SEO tests and production build.
- Compare impressions, clicks, CTR, relevant queries, and signup/conversion counts if approved analytics exists. Monitor mobile Core Web Vitals (targets LCP <=2.5 s, INP <=200 ms, CLS <=0.1 at 75th percentile). Investigate regressions.
- Review stale tutorial instructions, supported hardware, accessibility, source links, policy changes, and new content's internal links. Update genuine last-reviewed dates when applicable.
- Review spam/security, uptime, database and compile latency; no crawl directives replace authentication.

## Owner actions

1. Complete legal/consent review before publicly enabling indexing; confirm operator details and final policy text.
2. Confirm canonical host, DNS, certificate and redirect rules. Follow docs/seo-launch.md. Only in approved production set BETTER_AUTH_URL to the canonical origin and ENABLE_SEARCH_INDEXING=true; keep other environments private and indexing disabled.
3. Verify Google Search Console and Bing Webmaster Tools ownership via DNS or supplied meta tokens; submit sitemap. Do not publish tokens other than public verification values as intended.
4. Run the rendered checks on deployed HTTPS and Lighthouse/mobile/browser accessibility tests. Set up privacy-conscious analytics only after consent review. IndexNow optionally after deploying the key proof file; never submit staging.
5. Approve new public content/routes, gallery exposure, and design/performance changes separately.

## Changed files

- Root layouts, manifest.ts, public/assets/brand/icon-{180,192,512}.png: matching browser and device metadata.
- (landing)/page.tsx: Bing token support alongside Google.
- robots.ts, next.config.mjs: crawler exclusions and HTTP noindex for machine endpoints.
- sitemap.ts: image entries for real homepage assets.
- lib/seo.ts, components/SeoGuidePage.tsx: schema and article sharing semantics.
- content/seoGuides.ts: educational hub copy.
- lib/__tests__/seo.test.ts, scripts/check-seo.mjs, scripts/submit-indexnow.mjs, package.json: regressions and explicit deployment operations.
- docs/seo-launch.md and this report: launch/maintenance guidance.

No live rankings, search volumes, backlinks, competitor analysis, production response times, CWV field data, analytics, verified business listings, or search-engine account access were available. No changes to existing URLs or auth.

## Verification results

- Working tree was clean before implementation. No production deployment, commit or push was requested.
- Default Turbopack build failed with Windows access-denied creating the Prisma junction in .next/node_modules. The supported Webpack fallback (`npm run build -- --webpack`) compiled, type-checked, generated all routes and passed after correcting a test type assertion.
- SEO unit tests: 6/6 passed (previous source contained 5 tests). Asset check: 34 source asset URLs, 51 files, 3.49 MiB; passed.
- Application test suite limited to src: 264/285 passed; 21 failed in 4 AVR/Pico compiler integration suites. Output included Windows Illegal System DLL Relocation errors from native compiler executables; not changed by this SEO work.
- Unrestricted npm test also discovered repeated third-party security-audit skill tests outside src, including failures; stopped that duplicated run rather than changing discovery or hiding failures.
- Rendered smoke check attempted against next start, which reported ready, but the localhost HTTP request timed out. End-to-end metadata/status/link checks remain to be executed outside this sandbox.
- Before/after: 7 -> 7 index-eligible pages (when launched), 0 -> 4 sitemap image references, SVG-only favicon -> SVG plus PNG favicon and apple icon, 0 -> 1 manifest, 1 -> 2 supported search verification providers, 0 -> 3 tutorial Article schema nodes, 0 -> 1 rendered site check command, 0 -> 1 opt-in IndexNow command. No measured ranking or Core Web Vitals improvement claimed.

## Follow-up implementation

- Moved the static SVG hero component to server rendering and passed it into the interactive landing component. No visual redesign; CSS animation remains. The measured Webpack homepage-specific minified JS chunk decreased from 75,429 bytes to 63,759 bytes (11,670 bytes, approximately 15.5%). This is not a measurement of total transferred bytes or Core Web Vitals; server-rendered SVG is transferred as markup.
- Disabled speculative prefetch for anonymous links that require authentication. Normal click navigation, existing links and the server-side session guard remain.
- Added a no-JavaScript fallback for initially transparent scroll-reveal content; normal animation is unchanged.
- Added visible references to the six public guides using verified Arduino documentation, SparkFun tutorials and OpenStax physics material. Article structured data includes citations that match visible links. No made-up credentials or publication dates.
- Added rendered-content tests for the anonymous homepage, guide heading/link/reference integrity, and draft policy noindex. Expanded the HTTP checker to cover exact sitemap inventory, metadata asset availability, manifest, draft/auth exclusions, private redirects, tracking-parameter canonicals, machine noindex headers, and actual missing-route status codes.
- Found that anonymous workspace requests originally returned HTTP 200 plus a streamed client-side redirect to /login. Proxy now issues a temporary HTTP 307 with noindex and private/no-store for GET/HEAD requests to matched workspace routes without a Better Auth session cookie. Cookie presence is only an optimization: existing authoritative session verification in the workspace layout remains mandatory. API origin enforcement is unchanged.
- Local HTTP staging and simulated launch checks use isolated loopback processes and process-only environment flags, not production changes.

Follow-up verification: final Webpack production build and TypeScript passed; 27/27 targeted SEO/content/proxy tests passed; changed-file ESLint and asset checks passed. The expanded HTTP checker passed in both local staging and simulated launch modes, including 7 public pages, 8 draft policies, 6 linked internal targets, 6 metadata assets, 2 auth pages, 10 anonymous workspace routes, tracking-parameter canonical checks, 2 missing-page 404s, and 2 machine noindex checks. The previous loopback timeout was resolved after reconnecting. Authenticated browser flows and field CWV still require production-like verification. No production submission or environment file change.

## Approved remaining implementation (2026-12-21)

The following supersedes the earlier seven-page inventory. Eight additional pages are dynamic SSR, use the common guide template, canonical and launch-controlled metadata, and do not require an account to read. Interactive exercises still require authentication; the four new tutorials are read-only and do not link to nonexistent interactive lessons. The dynamic `[slug]` route now has seven valid slugs. A new static `/share/[slug]` PNG endpoint generates one 1200×630 card per public URL; it is a media endpoint, not a sitemap page. Unmatched-route 404s have server-rendered public recovery links using Next's documented experimental globalNotFound convention for multiple root layouts. Unknown tutorial slugs return a real 404 with noindex; Next currently serves its error shell for these dynamic misses rather than server-rendering the custom recovery links. The segment fallback is defined but its browser hydration behavior was not verified.

| URL | Primary intent | Title | Description | H1 | Schema |
|---|---|---|---|---|---|
| /circuit-design-software | browser circuit design software | Browser-Based Circuit Design Software \| Cirkit | Plan electronic circuits in your browser. Place virtual components, inspect wiring and parts values, simulate behavior and revisit saved designs. | Browser-based circuit design software | WebPage, BreadcrumbList |
| /logic-gate-simulator | online logic gate simulator | Online Logic Gate Simulator \| Cirkit | Explore AND, OR, NOT, XOR and other logic gates in a virtual circuit. Predict truth-table outputs, switch inputs and test digital logic. | Online logic gate simulator | WebPage, BreadcrumbList |
| /schematic-editor | circuit schematic editor | Online Circuit Schematic Editor \| Cirkit | Inspect a circuit as a schematic, trace connections, review component values and export diagrams for your electronics projects in Cirkit. | Online circuit schematic editor | WebPage, BreadcrumbList |
| /about | about Cirkit | About Cirkit \| Circuit Design and Simulation | Learn what Cirkit does, who it is built for, how the electronics workspace helps you learn, and where to find support. | About Cirkit | AboutPage, BreadcrumbList |
| /electronics-tutorials/ohms-law | Ohm's law formula | Ohm's Law Formula and Examples \| Cirkit | Understand voltage, current and resistance using Ohm's law. Calculate a worked example and check your predictions in a virtual circuit. | Ohm's law: voltage, current and resistance | Article, WebPage, BreadcrumbList |
| /electronics-tutorials/series-vs-parallel | series vs parallel circuits | Series vs Parallel Circuits \| Cirkit | Compare series and parallel resistor circuits, calculate equivalent resistance and predict how voltage and current change in each arrangement. | Series vs parallel circuits | Article, WebPage, BreadcrumbList |
| /electronics-tutorials/arduino-led-blink | Arduino LED blink tutorial | Arduino LED Blink Tutorial \| Cirkit | Build an Arduino LED blink circuit, understand digital outputs and timing, and troubleshoot a virtual AVR sketch before testing hardware. | Arduino LED blink tutorial | Article, WebPage, BreadcrumbList |
| /electronics-tutorials/multimeter | virtual multimeter tutorial | How to Use a Virtual Multimeter \| Cirkit | Learn to distinguish voltage, current and resistance measurements, and practice reading a virtual meter in simple low-voltage circuits. | How to use a virtual multimeter | Article, WebPage, BreadcrumbList |

Other changes: expanded existing guide content; real revision date, visible tutorial dates and schema; image sitemap includes ten home screenshots and illustrated guide images; contextual internal links and tutorial hub; skip-to-content link and responsive accessible guide images. Only adjacent scroll-story frames initially mount rather than all six (rapid scroll may briefly wait for a new frame). Robots now permits crawlers to see noindex machine catalog responses and workspace redirects; APIs remain disallowed; the staging disallow-all remains. No changes to existing URLs, user authentication or private publishing features.

Sources: `src/content/seoGuides.ts`, `src/content/seoAdditionalGuides.ts`, `src/components/SeoGuidePage.tsx`, `src/lib/seo.ts`, `src/app/share/[slug]/route.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/components/LandingScrollStory.tsx`, `src/app/(landing)/not-found.tsx`, `src/app/global-not-found.tsx`, `.github/workflows/seo.yml`, `lighthouserc.cjs`. The new page route files live under `src/app/(landing)`; existing dynamic tutorial route reads the shared content inventory.

Remaining owner/deployment work: final legal/contact review; production canonical DNS/TLS/redirect verification; Search Console/Bing verification and sitemap submissions; optional IndexNow ownership; approved consent-aware analytics and conversion tracking; real device/browser and field CWV measurement; sustained editorial work and earned backlinks. Preserve dynamic public HTML while launch controls depend on runtime environment; only immutable build output and existing public media are cached. No CDN, analytics provider or unverified operator credentials were added. Revise the 90-day plan to promote and validate the four now-implemented tutorial topics rather than creating duplicate pages.

Measured follow-up: public index-eligible inventory 7 → 15; unique per-page social cards 0 → 15; tutorial articles 3 → 7; homepage sitemap screenshots 4 → 10; targeted tests 27 → 36; homepage animation's initial mounted images 6 → 2 (this is not a transfer-size or web-vital measurement). The generated social cards use unique page text and the existing product screenshot, not invented per-tutorial images. The build generated all 15 static PNG endpoints. Both staging and simulated-launch HTTP crawls passed all 15 pages, 8 drafts, 6 linked internal targets, 20 metadata assets in staging and 30 in simulated launch, along with authentication, redirects and machine directives. The asset check passed (34 source asset URLs, 51 files, 3.49 MiB). GitHub Actions and Lighthouse are configured but not yet run on hosted CI; lab thresholds are advisory, and live INP/LCP/CLS remain unmeasured.
