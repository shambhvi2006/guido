// Bundles the extension into dist/ with esbuild, then copies static files.
// Load dist/ in chrome://extensions → Load unpacked.
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";

// GUIDO_FIREBASE_CONFIG lets tests build with a fake config (e2e/firebase-config.fake.ts).
const REAL = process.env.GUIDO_FIREBASE_CONFIG || "src/firebase-config.ts";
const EXAMPLE = "src/firebase-config.example.ts";
const shout = (lines) => {
  const bar = "!".repeat(72);
  console.warn(`\n\x1b[41;97;1m${bar}\x1b[0m`);
  for (const l of lines) console.warn(`\x1b[31;1m!!  ${l}\x1b[0m`);
  console.warn(`\x1b[41;97;1m${bar}\x1b[0m\n`);
};

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

// Use the real config if present (git-ignored), else the placeholder example — loudly.
let configFile = REAL;
if (!existsSync(REAL)) {
  configFile = EXAMPLE;
  shout([
    `WARNING: ${REAL} not found — using the PLACEHOLDER ${EXAMPLE}.`,
    "AI, App Check and the family link will NOT work in this build.",
    `Fix: cp ${EXAMPLE} ${REAL}  and fill in the Firebase web config.`,
  ]);
} else if (/firebaseConfig\s*=\s*\{[^}]*REPLACE_ME/.test(readFileSync(REAL, "utf8"))) {
  shout([`WARNING: ${REAL} still contains REPLACE_ME values.`, "Fill in every field from the Firebase console before loading the extension."]);
}
console.log(`Firebase config: ${configFile}`);
if (configFile === REAL && /appCheckSiteKey\s*=\s*"REPLACE_ME"/.test(readFileSync(REAL, "utf8"))) {
  console.warn("\x1b[33mNote: appCheckSiteKey is REPLACE_ME — fine while you use the App Check DEBUG token; a real reCAPTCHA v3 key is needed only for non-debug App Check.\x1b[0m");
}

await build({
  entryPoints: {
    sidepanel: "src/sidepanel.ts",
    content: "src/content.ts",
    background: "src/background.ts",
  },
  bundle: true,
  minify: true,
  format: "iife",
  target: "chrome139",
  outdir: "dist",
  alias: { "@firebase-config": `./${configFile}` },
  logLevel: "info",
});

cpSync("public", "dist", { recursive: true });

// Everything Chrome needs must be in dist/: fail the build if anything is missing.
const manifest = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
const needed = new Set([
  "manifest.json",
  manifest.background?.service_worker,
  manifest.side_panel?.default_path,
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
if (configFile !== REAL) console.warn("\x1b[31;1m(Reminder: this build uses the PLACEHOLDER Firebase config.)\x1b[0m");
