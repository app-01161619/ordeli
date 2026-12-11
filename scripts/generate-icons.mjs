#!/usr/bin/env node
/*
  Draws the Ordelook app icon (the scan corners + progress ring + marker) and writes every size the app and
  Google Play need. Change the colors below and run it again to rebrand.

      node scripts/generate-icons.mjs

  Needs Playwright (npm i -D playwright && npx playwright install chromium).
*/
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadChromium } from "../tests/e2e/helpers.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COLORS = { from: "#8B5CFF", to: "#4F2BC9", marker: "#FFB020" };

// The same drawing as logoMark() in js/illustrations.js, scaled from a 64 to a 512 grid.
const glyph = `
  <g fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="28.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M112 176v-32a32 32 0 0 1 32-32h32M336 112h32a32 32 0 0 1 32 32v32M400 336v32a32 32 0 0 1-32 32h-32M176 400h-32a32 32 0 0 1-32-32v-32"/>
  </g>
  <path d="M340.8 193.6A104 104 0 1 0 360 256" fill="none" stroke="#fff" stroke-width="51.2" stroke-linecap="round"/>
  <circle cx="329.6" cy="180.8" r="35.2" fill="${COLORS.marker}"/>`;

const defs = `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${COLORS.from}"/><stop offset="1" stop-color="${COLORS.to}"/></linearGradient>
    <radialGradient id="h" cx=".28" cy=".2" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  </defs>`;

const svg = (rounded) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}
  <rect width="512" height="512" ${rounded ? 'rx="116"' : ""} fill="url(#g)"/>
  <rect width="512" height="512" ${rounded ? 'rx="116"' : ""} fill="url(#h)"/>${glyph}
</svg>`;

const OUTPUTS = [
  { file: "icons/icon-192.png", size: 192, rounded: true },
  { file: "icons/icon-512.png", size: 512, rounded: true },
  { file: "icons/icon-512-maskable.png", size: 512, rounded: false },
  { file: "icons/apple-touch-icon.png", size: 180, rounded: false },
  { file: "icons/favicon-32.png", size: 32, rounded: true },
  { file: "store-assets/play-store-icon-512.png", size: 512, rounded: false }
];

fs.mkdirSync(path.join(root, "icons"), { recursive: true });
fs.mkdirSync(path.join(root, "store-assets"), { recursive: true });
fs.writeFileSync(path.join(root, "icons/icon.svg"), svg(true) + "\n");

const browser = await (await loadChromium()).launch();
for (const { file, size, rounded } of OUTPUTS) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(rounded).replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: path.join(root, file), omitBackground: rounded, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  console.log("wrote", file);
}
await browser.close();
