import { rolldown } from "rolldown";

const bundle = await rolldown({
  input: "src/simulation/microcontrollers/core/compilerJob.ts",
  platform: "node",
  plugins: [{
    name: "compiler-job-server-only",
    resolveId(id) { if (id === "server-only") return "\0server-only"; },
    load(id) { if (id === "\0server-only") return "export {};"; },
  }],
});
await bundle.write({ file: "dist/compiler-job.mjs", format: "esm" });
await bundle.close();
