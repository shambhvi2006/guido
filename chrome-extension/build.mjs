// Bundles the extension into dist/ with esbuild, then copies static files.
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

// Use the real config if present (git-ignored), else the placeholder example.
const configFile = existsSync("src/firebase-config.ts") ? "src/firebase-config.ts" : "src/firebase-config.example.ts";
console.log(`Firebase config: ${configFile}`);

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
console.log("Built dist/ — load it at chrome://extensions → Load unpacked.");
