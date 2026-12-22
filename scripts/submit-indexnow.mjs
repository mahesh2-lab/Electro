// Explicit post-deploy action. Never submit staging, private, or arbitrary URLs.
const origin = "https://cirkit.heymahesh.in";
const key = process.env.INDEXNOW_KEY;
const paths = [...new Set(process.argv.slice(2))];
if (!key || !/^[a-zA-Z0-9-]{8,128}$/.test(key) || paths.length === 0) {
  throw new Error("Set INDEXNOW_KEY and supply the changed public page paths.");
}
const get = (path) => fetch(new URL(path, origin), { redirect: "error", signal: AbortSignal.timeout(15000) });
const sitemap = await get("/sitemap.xml");
if (!sitemap.ok) throw new Error("Cannot read production sitemap.");
const allowed = new Set([...((await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g))].map((match) => match[1]));
const urlList = paths.map((path) => {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("Supply absolute site paths, not URLs.");
  const url = new URL(path, origin);
  if (url.origin !== origin || !allowed.has(url.href)) throw new Error("Only URLs in the live production sitemap may be submitted.");
  return url.href;
});
const keyLocation = `${origin}/${key}.txt`;
const proof = await get(`/${key}.txt`);
if (!proof.ok || (await proof.text()).trim() !== key) throw new Error("IndexNow ownership file is not ready.");
const response = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(origin).host, key, keyLocation, urlList }),
  redirect: "error",
  signal: AbortSignal.timeout(15000),
});
if (![200, 202].includes(response.status)) throw new Error(`IndexNow rejected request: HTTP ${response.status}`);
console.log(`IndexNow accepted ${urlList.length} URL notification(s): HTTP ${response.status}. Indexing is not guaranteed.`);
