import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { SESSION, buildTables } from "./fixtures.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "../..");
export const FAKE_MODULE = fs.readFileSync(path.join(here, "fake-supabase.js"), "utf8");

const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".json": "application/json" };

export async function loadChromium() {
  try { return (await import("playwright")).chromium; } catch (_) {}
  return createRequire("/opt/npm-tools/")("playwright").chromium;
}

// The real security headers from _headers, so tests catch anything the site's own policy would block
// (inline styles, images or scripts from hosts that are not allowed).
function loadSecurityHeaders() {
  const text = fs.readFileSync(path.join(ROOT, "_headers"), "utf8").replace(/\r/g, "");
  const block = text.split(/\n(?=\S)/).find((part) => part.startsWith("/*")) || "";
  const headers = {};
  for (const line of block.split("\n").slice(1)) {
    const match = /^\s+([A-Za-z-]+):\s*(.+)$/.exec(line);
    if (match) headers[match[1]] = match[2].trim();
  }
  return headers;
}
const SECURITY_HEADERS = loadSecurityHeaders();

export function startServer() {
  const overrides = new Map();
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (overrides.has(p)) { res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "text/plain" }); res.end(overrides.get(p)); return; }
    if (p.startsWith("/t/")) p = "/customer/index.html";
    if (p.endsWith("/")) p += "index.html";
    if (!path.extname(p)) { const alt = p + ".html"; if (fs.existsSync(path.join(ROOT, alt))) p = alt; }
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || /(^|\/)(tests|docs|scripts|supabase|\.git)(\/|$)/.test(p)) { res.writeHead(404); res.end("not found"); return; }
    fs.readFile(file, (error, data) => {
      if (error) { res.writeHead(404); res.end("not found"); return; }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store", ...SECURITY_HEADERS });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({
    url: `http://localhost:${server.address().port}`,
    override: (p, body) => overrides.set(p, body),
    close: () => new Promise((r) => server.close(r))
  })));
}

/**
 * Opens a seller page against the fake backend.
 * options.signedIn (default true), options.tables, options.serviceWorkers ("block" | "allow")
 */
export async function openSeller(browser, base, options = {}) {
  const { signedIn = true, tables = buildTables(), serviceWorkers = "block", viewport = { width: 390, height: 844 }, hash = "#home" } = options;
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers });
  await context.addInitScript(({ tables, session, signedIn }) => {
    if (!window.__fake) {
      window.__fake = { tables: JSON.parse(JSON.stringify(tables)), session: signedIn ? session : null };
    }
    if (signedIn) localStorage.setItem("sb-test-auth-token", JSON.stringify(session));
  }, { tables, session: SESSION, signedIn });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error" && !/Failed to load resource|net::ERR/.test(message.text())) errors.push(message.text()); });
  // Playwright runs the most recently registered matching route first, so the catch-all goes first.
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  await page.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\//, (route) => route.fulfill({ contentType: "text/javascript", body: FAKE_MODULE }));
  await page.goto(`${base}/${hash}`, { waitUntil: "load" });
  return { page, context, errors };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
