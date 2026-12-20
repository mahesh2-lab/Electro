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

Topics are intent-based hypotheses, not measured demand or rankings. Public guides are read-only; interactive lessons and projects still require authentication. Metadata, canonical URLs, Open Graph and Twitter images, site/app structured data and breadcrumbs are maintained in the source. Draft policies, authentication, and private application routes are excluded from the sitemap and have noindex metadata. Do not remove authentication; crawler directives are not security controls.

## Deployment

Keep indexing off during staging and until legal and operational review is complete. In the actual production runtime environment set:

```dotenv
BETTER_AUTH_URL=https://cirkit.heymahesh.in
ENABLE_SEARCH_INDEXING=true
# Optional: use the verification token Google supplies for a URL-prefix property.
# GOOGLE_SITE_VERIFICATION=
```

Both the exact HTTPS origin and explicit opt-in are required. Configure DNS, a valid HTTPS certificate and HTTP-to-HTTPS redirects at the reverse proxy. Redirect any alternate public host to the canonical domain. Recreate the application container to apply changes to the runtime environment.

Before submission, open all seven public pages anonymously. Check that their title, canonical, description, social preview and robots tags are correct, that navigation works and that private URLs still redirect to authentication. Check /robots.txt and /sitemap.xml (seven public URLs), and make sure the favicon and social image return HTTP 200. Check an unknown tutorial returns 404. Inspect the deployed homepage with a search-engine user agent.

Verify ownership in Google Search Console (DNS verification for a domain property or the supplied meta token for the URL-prefix property). Submit https://cirkit.heymahesh.in/sitemap.xml and use URL Inspection on the homepage and guides. Optionally submit the same sitemap to Bing Webmaster Tools after ownership verification.

Run mobile and desktop Lighthouse on the real HTTPS site; inspect LCP, INP, CLS, response latency and image delivery. Measure field performance once enough traffic is available. Monitor Search Console indexing and impressions, fix crawl errors, and improve guides from actual search queries. Indexing or search position is not guaranteed. No tracking pixels or analytics have been added; evaluate consent requirements before adding analytics.
