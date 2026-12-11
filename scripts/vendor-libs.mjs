#!/usr/bin/env node
/*
  Downloads the third-party libraries Ordelook uses into ./vendor so they are served from your own
  domain instead of public CDNs. Run it ONCE on a computer with internet, then deploy:

      node scripts/vendor-libs.mjs

  Needs Node 18 or newer. The app works with or without these files: it tries ./vendor first and
  falls back to the CDN if a file is missing.

  After you have deployed and confirmed the app works (scanner, QR cards, map, sign-in), you can
  tighten the security policy by removing the CDN hosts. See docs/LAUNCH_CHECKLIST.md, "Self-host the libraries".
*/
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "vendor");

const FILES = [
  // name in /vendor, source URL (pinned versions)
  ["supabase.umd.js", "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.115.0/dist/umd/supabase.js"],
  ["qrcode.min.js", "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"],
  ["html5-qrcode.min.js", "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js"],
  ["leaflet.js", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"],
  ["leaflet.css", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"],
  ["images/marker-icon.png", "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png"],
  ["images/marker-icon-2x.png", "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png"],
  ["images/marker-shadow.png", "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png"],
  ["images/layers.png", "https://unpkg.com/leaflet@1.9.4/dist/images/layers.png"],
  ["images/layers-2x.png", "https://unpkg.com/leaflet@1.9.4/dist/images/layers-2x.png"]
];

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log("Usage: node scripts/vendor-libs.mjs\nDownloads the third-party libraries into ./vendor (needs internet). See the header of this file.");
  process.exit(0);
}

let failed = 0;
const manifest = [];
for (const [name, url] of FILES) {
  try {
    const response = await fetch(url, { redirect: "follow" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length < 200) throw new Error("file is suspiciously small");
    const target = path.join(out, name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, body);
    const sha256 = createHash("sha256").update(body).digest("hex");
    manifest.push({ file: `vendor/${name}`, source: url, bytes: body.length, sha256 });
    console.log(`ok    ${name}  (${(body.length / 1024).toFixed(1)} KB)`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${name}: ${error.message}\n      ${url}`);
  }
}

if (manifest.length) {
  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, "VERSIONS.json"), JSON.stringify({ downloadedAt: new Date().toISOString(), files: manifest }, null, 2) + "\n");
}

if (failed) {
  console.error(`\n${failed} file(s) failed. Run the script again; the app still works from the CDN until every file is present.`);
  process.exit(1);
}
console.log("\nDone. Deploy the project, then follow docs/LAUNCH_CHECKLIST.md > Self-host the libraries.");
