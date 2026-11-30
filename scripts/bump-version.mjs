#!/usr/bin/env node
/*
  Changes the cache-busting version everywhere it appears, so installed apps pick up a new release.

      node scripts/bump-version.mjs              (next version automatically)
      node scripts/bump-version.mjs 2026-12-01-01

  Run it before every deploy that changes app files. If you forget, people who already installed
  the app can keep running old files until their service worker updates.
*/
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILES = [
  "sw.js", "js/boot.js", "js/register-sw.js", "index.html",
  "customer/index.html", "privacy.html", "terms.html", "delete-account.html"
];

const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const match = /const CACHE_VERSION = "ordeli-v(\d{4}-\d{2}-\d{2}-\d{2})"/.exec(read("sw.js"));
if (!match) { console.error("Could not find CACHE_VERSION in sw.js."); process.exit(1); }
const current = match[1];

function nextVersion() {
  const today = new Date().toISOString().slice(0, 10);
  const [y, m, d, n] = current.split("-");
  return `${y}-${m}-${d}` === today ? `${today}-${String(Number(n) + 1).padStart(2, "0")}` : `${today}-01`;
}
const next = process.argv[2] || nextVersion();
if (!/^\d{4}-\d{2}-\d{2}-\d{2}$/.test(next)) { console.error("Version must look like 2026-12-01-01."); process.exit(1); }
if (next === current) { console.error(`Already at ${current}.`); process.exit(1); }

let total = 0;
for (const file of FILES) {
  const before = read(file);
  const count = before.split(current).length - 1;
  if (!count) continue;
  fs.writeFileSync(path.join(root, file), before.split(current).join(next));
  total += count;
  console.log(`${String(count).padStart(2)} x  ${file}`);
}

// Sanity check: the file the service worker caches must be the file the boot script loads.
const boot = /app\.js\?v=([\d-]+)/.exec(read("js/boot.js"))?.[1];
const shell = /\/js\/app\.js\?v=([\d-]+)/.exec(read("sw.js"))?.[1];
if (boot !== next || shell !== next) { console.error(`Version mismatch after bump (boot ${boot}, service worker ${shell}).`); process.exit(1); }
console.log(`\n${current} -> ${next}  (${total} replacements). Deploy now.`);
