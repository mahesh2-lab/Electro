// Verify the production build on loopback; never notify search engines.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const port = process.env.SEO_TEST_PORT ?? "3100";
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  BETTER_AUTH_URL: "https://cirkit.heymahesh.in",
  BETTER_AUTH_SECRET: "local-seo-test-not-a-production-secret-only",
  DATABASE_URL: "postgresql://seo:seo@127.0.0.1:5432/seo_test",
};

for (const indexed of [false, true]) {
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", port], {
    env: { ...env, ENABLE_SEARCH_INDEXING: String(indexed) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let ready = false;
  const exited = once(server, "exit");
  server.stdout.on("data", (chunk) => {
    process.stdout.write(chunk);
    if (String(chunk).includes("Ready")) ready = true;
  });
  try {
    for (let attempt = 0; !ready && server.exitCode === null && attempt < 120; attempt++) await delay(250);
    if (!ready) throw new Error("Local production server did not start");
    console.log(`Verifying ${indexed ? "indexing enabled" : "staging locked"} (loopback only)`);
    const check = spawn(process.execPath, ["scripts/check-seo.mjs", base, ...(indexed ? ["--indexed"] : [])], { stdio: "inherit" });
    const [code] = await once(check, "exit");
    if (code !== 0) throw new Error(`SEO checks failed: ${code}`);
  } finally {
    server.kill();
    await exited;
  }
}
