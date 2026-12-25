// Run against a running Next.js server, preferably a production build.
// No authentication, mutations, or external link requests are performed.
const base = new URL(process.argv[2] ?? "http://localhost:3000");
const canonical = "https://cirkit.heymahesh.in";
const expectIndex = process.argv.includes("--indexed");
const errors = [];
const check = (condition, message) => { if (!condition) errors.push(message); };
const auditTarget = (pathname, search = "") => {
  // Assign URL components so a pathname cannot replace the audit origin.
  const url = new URL(base.origin);
  url.pathname = pathname;
  url.search = search;
  return url.href;
};
const request = (url) => {
  if (!["http:", "https:"].includes(url.protocol) || url.origin !== base.origin) {
    throw new Error("Refusing to fetch outside the audit origin");
  }
  return fetch(url, { redirect: "manual", headers: { "User-Agent": "Googlebot" }, signal: AbortSignal.timeout(30000) });
};
const htmlOnly = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((value) => value !== undefined);
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map(([tag]) => tag);
const meta = (html, name) => tags(html, "meta").find((tag) => attr(tag, "name") === name || attr(tag, "property") === name);
const hasCanonical = (html, path) => tags(html, "link").some((tag) => {
  if (attr(tag, "rel") !== "canonical") return false;
  try { return new URL(attr(tag, "href")).href === new URL(path, canonical).href; }
  catch { return false; }
});
const expectedPages = [
  "/", "/arduino-simulator", "/breadboard-simulator", "/electronics-tutorials",
  "/electronics-tutorials/start-with-a-loop",
  "/electronics-tutorials/choose-an-led-resistor",
  "/electronics-tutorials/read-a-voltage-divider",
  "/circuit-design-software", "/logic-gate-simulator", "/schematic-editor", "/about",
  "/electronics-tutorials/ohms-law", "/electronics-tutorials/series-vs-parallel",
  "/electronics-tutorials/arduino-led-blink", "/electronics-tutorials/multimeter",
];
const draftPages = ["/acceptable-use", "/community-guidelines", "/contact", "/cookies", "/copyright", "/disclaimer", "/privacy", "/terms"];
const queue = ["/"];
const seen = new Set();
const titles = new Set();
const descriptions = new Set();
const links = new Set();
const assets = new Set();
const shareImages = new Set();
const publicGuide = (path) => expectedPages.includes(path) || /^\/electronics-tutorials\/[^/]+$/.test(path);
while (queue.length) {
  const path = queue.shift();
  if (seen.has(path)) continue;
  seen.add(path);
  const res = await request(new URL(path, base));
  check(res.status === 200, `${path}: expected 200, got ${res.status}`);
  const html = htmlOnly(await res.text());
  const title = html.match(/<title>([^<]+)<\/title>/i)?.[1];
  const description = attr(meta(html, "description") ?? "", "content");
  check(title && !titles.has(title), `${path}: missing or duplicate title`);
  check(description && !descriptions.has(description), `${path}: missing or duplicate description`);
  titles.add(title);
  descriptions.add(description);
  check(tags(html, "h1").length === 1, `${path}: expected one H1`);
  check(tags(html, "html").some((tag) => attr(tag, "lang") === "en"), `${path}: missing English language`);
  check(hasCanonical(html, path), `${path}: wrong canonical`);
  check(Boolean(meta(html, "og:image") && meta(html, "twitter:card")), `${path}: missing social metadata`);
  const shareImage = attr(meta(html, "og:image") ?? "", "content");
  check(shareImage && !shareImages.has(shareImage), `${path}: missing or duplicate social image`);
  shareImages.add(shareImage);
  check(Boolean(meta(html, "viewport") && meta(html, "theme-color")), `${path}: missing viewport or theme color`);
  for (const name of ["og:image", "twitter:image"]) {
    const src = attr(meta(html, name) ?? "", "content");
    if (src) {
      const url = new URL(src, base);
      check([canonical, base.origin].includes(url.origin), `${path}: unexpected external social image`);
      if ([canonical, base.origin].includes(url.origin)) assets.add(auditTarget(url.pathname, url.search));
    }
  }
  for (const tag of tags(html, "link")) {
    if (["icon", "apple-touch-icon", "manifest"].includes(attr(tag, "rel"))) {
      const href = attr(tag, "href");
      if (href) {
        const url = new URL(href, base);
        if ([canonical, base.origin].includes(url.origin)) assets.add(auditTarget(url.pathname, url.search));
      }
    }
  }
  check((attr(meta(html, "robots") ?? "", "content") ?? "").includes(expectIndex ? "index" : "noindex") && (!expectIndex || !attr(meta(html, "robots") ?? "", "content")?.includes("noindex")), `${path}: unexpected robots policy`);
  for (const tag of tags(html, "a")) {
    const href = attr(tag, "href");
    if (!href) continue;
    const url = new URL(href.replaceAll("&amp;", "&"), new URL(path, base));
    if (url.origin !== base.origin) continue;
    if (url.hash && url.pathname === path && !url.search) {
      check([...html.matchAll(/<[a-z][^>]*>/gi)].some(([tag]) => attr(tag, "id") === url.hash.slice(1)), `${path}: missing anchor ${url.hash}`);
    }
    if (publicGuide(url.pathname)) queue.push(url.pathname);
    else links.add(auditTarget(url.pathname, url.search));
  }
}
for (const path of draftPages) {
  const res = await request(new URL(path, base));
  const html = htmlOnly(await res.text());
  check(res.status === 200 && tags(html, "h1").length === 1, `${path}: draft missing or invalid H1`);
  check(Boolean(html.match(/<title>[^<]+<\/title>/i) && attr(meta(html, "description") ?? "", "content")), `${path}: draft missing metadata`);
  check((attr(meta(html, "robots") ?? "", "content") ?? "").includes("noindex"), `${path}: draft must stay noindex`);
  check(hasCanonical(html, path), `${path}: wrong draft canonical`);
  links.delete(auditTarget(path));
}
for (const target of links) {
  const url = new URL(target);
  const path = url.pathname + url.search;
  const res = await request(url);
  const location = res.headers.get("location");
  check(res.status === 200 || ([301, 302, 307, 308].includes(res.status) && location && new URL(location, base).pathname === "/login"), `${path}: broken internal link (${res.status})`);
  await res.body?.cancel();
}
for (const path of ["/login", "/signup"]) {
  const res = await request(new URL(path, base));
  const html = htmlOnly(await res.text());
  check(res.status === 200 && (attr(meta(html, "robots") ?? "", "content") ?? "").includes("noindex"), `${path}: authentication page must stay noindex`);
}
for (const path of ["/dashboard", "/projects", "/editor", "/schematic", "/components", "/profile", "/templates", "/learn", "/gallery", "/community"]) {
  const res = await request(new URL(path, base));
  const location = res.headers.get("location");
  check([301, 302, 307, 308].includes(res.status) && location && new URL(location, base).pathname === "/login", `${path}: anonymous request must redirect to sign-in`);
  await res.body?.cancel();
}
const trackingQuery = await request(new URL("/arduino-simulator?utm_source=seo-check", base));
check(trackingQuery.ok && hasCanonical(htmlOnly(await trackingQuery.text()), "/arduino-simulator"), "Tracking parameters must not change canonical URL");
for (const path of ["/electronics-tutorials/seo-test-missing-slug", "/seo-test-missing-route"]) {
  const res = await request(new URL(path, base));
  check(res.status === 404, `${path}: expected real 404, got ${res.status}`);
  const html = htmlOnly(await res.text());
  check((attr(meta(html, "robots") ?? "", "content") ?? "").includes("noindex"), `${path}: 404 must be noindex`);
  if (path === "/seo-test-missing-route") check(tags(html, "h1").length === 1 && tags(html, "a").some((tag) => attr(tag, "href") === "/electronics-tutorials"), `${path}: missing public recovery links`);
}
const robots = await (await request(new URL("/robots.txt", base))).text();
const sitemap = await (await request(new URL("/sitemap.xml", base))).text();
check(expectIndex ? robots.includes("Sitemap:") : /Disallow:\s*\/(?:\r?\n|$)/.test(robots), "Unexpected robots.txt");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
check(expectIndex
  ? sitemapUrls.length === expectedPages.length && expectedPages.every((path) => sitemapUrls.includes(canonical + path))
  : sitemapUrls.length === 0, "Unexpected sitemap URLs");
if (expectIndex) {
  for (const [, imageUrl] of sitemap.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)) {
    const url = new URL(imageUrl);
    check(url.origin === canonical, "Unexpected image sitemap origin");
    if (url.origin === canonical) assets.add(auditTarget(url.pathname));
  }
}
check(expectedPages.every((path) => seen.has(path)) && seen.size === expectedPages.length, "Public page inventory differs from links reachable from home");
const manifestResponse = await request(new URL("/manifest.webmanifest", base));
check(manifestResponse.ok, "Manifest is unavailable");
if (manifestResponse.ok) {
  const manifest = await manifestResponse.json();
  check(manifest.name === "Cirkit" && manifest.start_url === "/", "Unexpected manifest identity");
  for (const icon of manifest.icons ?? []) {
    const url = new URL(icon.src, base);
    if (url.origin === base.origin) assets.add(auditTarget(url.pathname, url.search));
  }
}
for (const target of assets) {
  const url = new URL(target);
  const path = url.pathname + url.search;
  const response = await request(url);
  check(response.ok, `${path}: broken metadata asset (${response.status})`);
  if (path.startsWith("/share/") && response.ok) {
    const bytes = Buffer.from(await response.arrayBuffer());
    check(response.headers.get("content-type")?.startsWith("image/png") && bytes.length > 24 && bytes.readUInt32BE(16) === 1200 && bytes.readUInt32BE(20) === 630, `${path}: expected 1200x630 PNG social card`);
  } else await response.body?.cancel();
}
for (const path of ["/devices.json", "/api/devices"]) {
  const devices = await request(new URL(path, base));
  check(devices.headers.get("x-robots-tag")?.includes("noindex"), `${path}: machine endpoint missing noindex header`);
  await devices.body?.cancel();
}
console.log(`Checked ${seen.size} public pages, ${draftPages.length} drafts, ${links.size} internal targets and ${assets.size} metadata assets.`);
if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; }
