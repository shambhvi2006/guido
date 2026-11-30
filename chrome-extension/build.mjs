// Bundles the extension into dist/ with esbuild, then copies static files.
// Load dist/ in chrome://extensions → Load unpacked.
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

// The DEFAULT brain: Gemini via Firebase AI Logic (hybrid: Gemini Nano on-device, cloud fallback).
// Uses the git-ignored src/firebase-config.ts (or GUIDO_FIREBASE_CONFIG for tests), else the placeholder.
const FB_REAL = process.env.GUIDO_FIREBASE_CONFIG || "src/firebase-config.ts";
const FB_EXAMPLE = "src/firebase-config.example.ts";
const fbConfig = existsSync(FB_REAL) ? FB_REAL : FB_EXAMPLE;
if (fbConfig === FB_EXAMPLE) {
  console.warn("\x1b[41;97;1m WARNING: src/firebase-config.ts not found — Gemini (the default brain) will NOT work in this build. \x1b[0m\n  Fix: cp src/firebase-config.example.ts src/firebase-config.ts and fill in the Firebase web config.");
} else if (/firebaseConfig\s*=\s*\{[^}]*REPLACE_ME/.test(readFileSync(FB_REAL, "utf8"))) {
  console.warn("\x1b[31;1mWARNING: src/firebase-config.ts still has REPLACE_ME values: the Gemini (Firebase) brain won't work.\x1b[0m");
}
console.log(`Firebase brain config: ${fbConfig}`);
await build({
  entryPoints: { "firebase-brain": "src/firebase-brain.ts" },
  bundle: true,
  minify: true,
  format: "esm",
  target: "chrome116",
  outdir: "dist",
  alias: { "@firebase-config": `./${fbConfig}` },
  logLevel: "info",
});

await build({
  entryPoints: {
    sidepanel: "src/sidepanel.ts",
    content: "src/content.ts",
    background: "src/background.ts",
  },
  bundle: true,
  minify: true,
  format: "iife",
  target: "chrome116",
  outdir: "dist",
  logLevel: "info",
});

cpSync("public", "dist", { recursive: true });

// Everything Chrome needs must be in dist/: fail the build if anything is missing.
const manifest = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
const needed = new Set([
  "manifest.json",
  manifest.background?.service_worker,
  manifest.side_panel?.default_path,
  "firebase-brain.js",
  ...(manifest.content_scripts ?? []).flatMap((c) => c.js ?? []),
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {}),
].filter(Boolean));
const html = readFileSync(`dist/${manifest.side_panel.default_path}`, "utf8");
for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) needed.add(m[1]);
const missing = [...needed].filter((f) => !existsSync(`dist/${f}`));
if (missing.length) {
  console.error(`\x1b[31;1mBuild incomplete — missing in dist/: ${missing.join(", ")}\x1b[0m`);
  process.exit(1);
}
console.log(`Checked dist/: ${needed.size} files Chrome needs are present.`);
console.log(`Built ${process.cwd()}/dist — load it at chrome://extensions → Load unpacked.`);
