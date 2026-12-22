# Cirkit organic search launch

Canonical domain: https://cirkit.heymahesh.in

## Public search pages

| URL | Primary topic |
| --- | --- |
| / | Online circuit simulator |
| /arduino-simulator | Arduino simulator online |
| /breadboard-simulator | Virtual breadboard simulator |
| /electronics-tutorials | Beginner electronics tutorials |
| /electronics-tutorials/start-with-a-loop | How an electrical circuit works |
| /electronics-tutorials/choose-an-led-resistor | LED resistor calculation |
| /electronics-tutorials/read-a-voltage-divider | Voltage divider formula |
| /circuit-design-software | Browser-based circuit design software |
| /logic-gate-simulator | Online logic gate simulator |
| /schematic-editor | Circuit schematic editor |
| /about | About Cirkit |
| /electronics-tutorials/ohms-law | Ohm's law formula |
| /electronics-tutorials/series-vs-parallel | Series vs parallel circuits |
| /electronics-tutorials/arduino-led-blink | Arduino LED blink tutorial |
| /electronics-tutorials/multimeter | Virtual multimeter tutorial |

Topics are intent-based hypotheses, not measured demand or rankings. Public guides are read-only; interactive lessons and projects still require authentication. Metadata, canonical URLs, Open Graph and Twitter images, site/app structured data and breadcrumbs are maintained in the source. Draft policies, authentication, and private application routes are excluded from the sitemap and have noindex metadata. Do not remove authentication; crawler directives are not security controls.

## Deployment

Keep indexing off during staging and until legal and operational review is complete. In the actual production runtime environment set:

```dotenv
BETTER_AUTH_URL=https://cirkit.heymahesh.in
ENABLE_SEARCH_INDEXING=true
# Optional: use the verification token Google supplies for a URL-prefix property.
# GOOGLE_SITE_VERIFICATION=
# BING_SITE_VERIFICATION=
```

Both the exact HTTPS origin and explicit opt-in are required. Configure DNS, a valid HTTPS certificate and HTTP-to-HTTPS redirects at the reverse proxy. Redirect any alternate public host to the canonical domain. Recreate the application container to apply changes to the runtime environment.

Before submission, open all fifteen public pages anonymously. Check that their title, canonical, description, social preview and robots tags are correct, that navigation works and that private URLs still redirect to authentication. Check /robots.txt and /sitemap.xml (fifteen public URLs), and make sure the favicon and social images return HTTP 200. Check an unknown tutorial returns 404. Inspect the deployed homepage with a search-engine user agent.

Verify ownership in Google Search Console (DNS verification for a domain property or the supplied meta token for the URL-prefix property). Submit https://cirkit.heymahesh.in/sitemap.xml and use URL Inspection on the homepage and guides. Optionally submit the same sitemap to Bing Webmaster Tools after ownership verification.

Run mobile and desktop Lighthouse on the real HTTPS site; inspect LCP, INP, CLS, response latency and image delivery. Measure field performance once enough traffic is available. Monitor Search Console indexing and impressions, fix crawl errors, and improve guides from actual search queries. Indexing or search position is not guaranteed. No tracking pixels or analytics have been added; evaluate consent requirements before adding analytics.

## Repeatable checks and IndexNow

Run `npm run seo:check -- http://localhost:3000` against a running staging build. For the approved production launch, use `npm run seo:check -- https://cirkit.heymahesh.in --indexed`. The check validates rendered metadata, H1s, internal targets, missing URLs, robots and sitemap without executing browser JavaScript.

After indexing is enabled and the check passes, optionally generate an IndexNow key, host its matching UTF-8 text file at the root of the canonical domain, and set `INDEXNOW_KEY` in your shell. Notify participating engines only after meaningful content changes, e.g. `npm run seo:indexnow -- / /arduino-simulator`. The command validates the live sitemap and ownership file before sending anything. Do not submit every URL on every build. See https://www.indexnow.org/documentation for the protocol. Google Search Console sitemap submission is separate.

The expanded SEO checker also verifies the eight draft policy pages, authentication page noindex, anonymous workspace redirects, tracking query canonical normalization, manifest and metadata images, and the machine endpoint noindex response headers. Update its expected public route list whenever you intentionally add or remove indexable content. The unauthenticated workspace HTTP redirect is deliberately temporary (307); the existing session verification continues to run for requests with cookies.

Run `npm run seo:test`, `npm run build -- --webpack`, and `npm run seo:local` before release. The last command starts isolated loopback servers for both launch policies and uses disposable test configuration; it never deploys, writes to a production database or sends a search notification. The GitHub Actions workflow automates these checks and adds advisory Lighthouse mobile accessibility/performance tests. Lighthouse's total blocking time is a lab proxy, not INP field data. Keep the content revision date in `src/lib/seo.ts` tied to meaningful edits; do not update it for every deployment. Public HTML remains dynamically rendered so the runtime indexing flag cannot be frozen into a build artifact. The page-specific social PNGs are statically generated.
