# Cirkit launch gates — 21 December 2026

Do not treat this checklist as a legal opinion or an authorization to publish. No production database, DNS, firewall or deployment was modified during the local audit.

| Phase | Local implementation | Release gate |
| --- | --- | --- |
| 1 | Draft policies, signup terms acceptance, cookie disclosures | Operator/legal review, confirm processor regions, retention, cookie inventory and required consent using real production network trace. |
| 2 | Export, password-confirmed deletion, session revocation, browser reset; signup no longer asks for age | Test with two disposable staging accounts and verify deletion/backup retention. Child privacy, consent and contractual capacity review is a release blocker because age and parental consent are not verified. |
| 3 | Origin checks, security headers, bounded compilation, public data projection | Follow production-compiler-isolation.md; verify actual rootless jobs, HTTPS and strict CSP compatibility. Run dependency audit with registry access. |
| 4 | License selection, rights confirmation, restricted remix, attribution, reporting and operator removal | Deploy migration; test with disposable accounts, confirm report review and appeals process and third-party asset rights. |
| 5 | Keyboard skip link, labeled report form, responsive action wrapping and focus styles | Test keyboard-only, screen reader, zoom, touch and 320/375/768/1280px layouts in actual browser. The circuit canvas requires separate accessibility evaluation; no WCAG conformance claim. |
| 6 | Robots, sitemap, noindex on private application and draft pages | Confirm real HTTPS domain, assess Lighthouse/Network/Core Web Vitals in staging. Only enable search indexing when approved. |
| 7 | Docker readiness healthcheck, bounded log rotation, compiler deployment guide | Verify backups and restore, DB migration/test, reverse proxy, SSL, resource and uptime alerts, compiler health and restart behavior. |
| 8 | Local test/type/lint run | All release gates above must pass on staging before making public. |

## Community operations

Apply migrations with `npm run db:migrate` on the intended staging database after a verified backup; repeat only when authorized on production. Do not use `prisma db push` to bypass migration history. A Prisma client matching the schema must be generated as part of building the image.

The report queue is operator-only via Docker exec (requires operator host access):

```sh
docker compose -f docker-compose.prod.yml exec electro node scripts/moderate-community.mjs list
docker compose -f docker-compose.prod.yml exec electro node scripts/moderate-community.mjs dismiss REPORT_ID
docker compose -f docker-compose.prod.yml exec electro node scripts/moderate-community.mjs remove REPORT_ID
docker compose -f docker-compose.prod.yml exec electro node scripts/moderate-community.mjs restore PROJECT_ID
```

Review reports regularly. Removal hides the circuit and prevents republishing that project; it does not delete the owner's private circuit or previously created copies. Restore removes the restriction but leaves the circuit private. Contact the affected owner through the support process as appropriate; no automatic notifications are sent. Reports are deduplicated per user, project and category. Further evidence can be sent to the published support address. Never paste report details into public logs or issue trackers. This is a manual queue, not automated copyright adjudication, and cannot prevent manual export/import or recreation of a circuit.

Licensing defaults to all rights reserved. Publishing requires explicit rights confirmation; in-app remixing is available only for an open license. The selected open license is retained for subsequent publishing and native duplication. Remixes retain creator names and a link to the originating project; private firmware and notes are not licensed via the gallery. Independently review attribution for complex derivative works and all third-party assets before launch.

## SEO and monitoring

Set `BETTER_AUTH_URL` to the final HTTPS origin. Search indexing is opted out by default; add `ENABLE_SEARCH_INDEXING=true` to the application runtime environment only after legal and launch approval. The sitemap includes the landing page and six public educational guides; signed-in and draft pages remain noindex. Verify the resulting robots.txt, sitemap.xml and page metadata from the deployed domain. Do not rely on robots.txt for access control.

The container checks `/api/health` against the database. Restrict this route at the reverse proxy to trusted monitoring clients and rate-limit it; the local container check does not need public access. Docker marks unhealthy containers but does not automatically restart them for healthcheck failure. Configure an external monitor/alert and check both the web and isolated compiler service. Protect monitoring credentials and sanitize logs. Log rotation is enabled, not centralized alert delivery.

Before launch run `npm run typecheck`, `npx eslint src`, `npx vitest run src`, `npm run build`, `npm audit --omit=dev` and the production smoke checks. Record actual results and owners for all remaining release gates.

### Local verification record

Follow the updated [WSL verification runbook](wsl-launch-verification.md) for outstanding Linux and production checks. The local Webpack production build (`npm run build -- --webpack`) subsequently succeeded; the default Turbopack build remains to be verified in Linux. WSL and Docker engine access were denied from the audit session. Public page responsive checks passed at four viewport widths. The intended production origin is `https://cirkit.heymahesh.in`.

- Type checking, source lint, Prisma schema validation and Docker Compose configuration passed.
- Broad source run: 239 passed, 21 failed (260 total at the time of the run). The failing firmware integration suites report Windows `Illegal System DLL Relocation` from AVR/Pico compiler executables. Do not skip those tests to claim a passing release. Repeat on the intended Linux toolchain.
- Next.js production build failed at the Windows junction creation step (access denied). Build on Linux before deployment.
- Dependency audit subsequently reached the registry: 6 findings (5 high, 1 moderate), involving Prisma CLI's configuration dependencies (`effect`, `deepmerge-ts`) and Monaco/DOMPurify. A compatible `npm audit fix --package-lock-only --ignore-scripts --omit=dev` did not resolve them. Prisma's suggested fix is a major upgrade; Monaco also contains the sanitizer in its distributed browser assets, so an npm-only override is not sufficient. Keep this gate open until remediation is tested.
- Prisma generated type declarations, but Windows prevented replacing the loaded query-engine DLL. Stop the local process holding the DLL before regenerating, or build the client fresh in the Linux image. The schema migration has not been applied here.
