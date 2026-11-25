// Bundles src/main.ts → dist/main.js and copies public/. Uses src/firebase-config.ts
// (git-ignored) if present, otherwise the placeholder example.
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";

const real = "src/firebase-config.ts";
const config = existsSync(real) ? real : "src/firebase-config.example.ts";
const shout = (lines) => {
  const bar = "!".repeat(72);
  console.warn(`\n\x1b[41;97;1m${bar}\x1b[0m`);
  for (const l of lines) console.warn(`\x1b[31;1m!!  ${l}\x1b[0m`);
  console.warn(`\x1b[41;97;1m${bar}\x1b[0m\n`);
};
if (config !== real) {
  shout([`WARNING: ${real} not found — using the PLACEHOLDER ${config}.`, "The dashboard will NOT connect to Firebase.", `Fix: cp ${config} ${real}  and fill in the Firebase web config.`]);
} else if (/firebaseConfig\s*=\s*\{[^}]*REPLACE_ME/.test(readFileSync(real, "utf8"))) {
  shout([`WARNING: ${real} still contains REPLACE_ME values.`]);
}
console.log("Firebase config: " + config);

mkdirSync("dist", { recursive: true });
cpSync("public", "dist", { recursive: true });
await build({
  entryPoints: ["src/main.ts"], bundle: true, format: "esm", target: "es2022",
  outfile: "dist/main.js", minify: true, alias: { "@firebase-config": "./" + config }, logLevel: "info",
});
