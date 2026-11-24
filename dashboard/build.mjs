// Bundles src/main.ts → dist/main.js and copies public/. Uses src/firebase-config.ts
// (git-ignored) if present, otherwise the placeholder example.
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync } from "node:fs";

const real = "src/firebase-config.ts";
const config = existsSync(real) ? real : "src/firebase-config.example.ts";
if (config !== real) console.warn("Using placeholder Firebase config: " + config);

mkdirSync("dist", { recursive: true });
cpSync("public", "dist", { recursive: true });
await build({
  entryPoints: ["src/main.ts"], bundle: true, format: "esm", target: "es2022",
  outfile: "dist/main.js", minify: true, alias: { "@firebase-config": "./" + config }, logLevel: "info",
});
