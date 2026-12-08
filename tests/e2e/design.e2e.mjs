// The visual design: color themes, dark mode, motion, illustrations, and readability.
import test from "node:test";
import assert from "node:assert/strict";
import { loadChromium, startServer, openSeller, sleep } from "./helpers.mjs";
import { buildTables, buildShowcaseTables } from "./fixtures.mjs";
import { runAudit } from "./contrast-audit.mjs";

let browser, server;
test.before(async () => { server = await startServer(); browser = await (await loadChromium()).launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

const cssVar = (page, name, el = "documentElement") => page.evaluate(([n, e]) => getComputedStyle(e === "body" ? document.body : document.documentElement).getPropertyValue(n).trim(), [name, el]);
const seedSettings = (context, settings) => context.addInitScript((s) => { if (!localStorage.getItem("ordeli-settings-v1")) localStorage.setItem("ordeli-settings-v1", JSON.stringify(s)); }, settings);

test("picking a color theme changes the whole app and is remembered", async () => {
  const { page, context, errors } = await openSeller(browser, server.url, { hash: "#settings" });
  await page.waitForSelector("#settingsScreen:not([hidden])");
  const before = await cssVar(page, "--primary");
  await page.click('#paletteSwatches [data-palette="mango"]');
  await page.waitForFunction((was) => getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() !== was, before);
  assert.equal(await cssVar(page, "--primary"), "#D0450A");
  assert.equal(await page.getAttribute('#paletteSwatches [data-palette="mango"]', "aria-checked"), "true");
  assert.equal(await page.getAttribute('#paletteSwatches [data-palette="ube"]', "aria-checked"), "false");
  await page.reload();
  await page.waitForSelector("#settingsScreen:not([hidden])");
  assert.equal(await cssVar(page, "--primary"), "#D0450A", "remembered after a reload");
  assert.deepEqual(errors, []);
  await context.close();
});

test("dark mode keeps the chosen color theme (it used to turn everything blue)", async () => {
  const { page, context } = await openSeller(browser, server.url, { hash: "#home" });
  await page.evaluate(() => localStorage.setItem("ordeli-settings-v1", JSON.stringify({ theme: "dark", accent: "rosas", paletteVersion: 2 })));
  await page.reload();
  await page.waitForSelector("#homeScreen:not([hidden])");
  assert.equal(await cssVar(page, "--primary"), "#FF6FA5");
  assert.equal(await cssVar(page, "--primary", "body"), "#FF6FA5", "the page content sees it too, not only the root element");
  assert.equal(await cssVar(page, "--background"), "#1a1c20", "dark gray, not black");
  const disc = await page.evaluate(() => getComputedStyle(document.querySelector(".bottom-nav-scan-disc")).backgroundImage);
  assert.match(disc, /rgb\(168, 30, 90\)|rgb\(106, 18, 56\)/, "the scan button follows the theme");
  await context.close();
});

test("settings saved by older versions move to the new color themes", async () => {
  for (const [old, expected] of [["blue", "ube"], ["purple", "ube"], ["green", "calamansi"], ["orange", "mango"]]) {
    const { page, context } = await openSeller(browser, server.url, { signedIn: false, hash: "#login" });
    await page.evaluate((a) => localStorage.setItem("ordeli-settings-v1", JSON.stringify({ theme: "light", accent: a })), old);
    await page.reload();
    await page.waitForSelector("#loginScreen:not([hidden])");
    assert.equal(await page.getAttribute("html", "data-ordeli-palette"), expected, `${old} -> ${expected}`);
    await context.close();
  }
});

test("the sign-in screen has the logo, and empty screens have illustrations", async () => {
  const empty = buildTables({ orderCount: 0 });
  const { page, context, errors } = await openSeller(browser, server.url, { signedIn: false, hash: "#login" });
  await page.waitForSelector("#loginScreen:not([hidden])");
  assert.equal(await page.locator("#loginScreen .logo-badge svg").count(), 1);
  await context.close();

  const seller = await openSeller(browser, server.url, { tables: empty, hash: "#events" });
  await seller.page.waitForSelector("#eventsEmptyState:not([hidden])");
  assert.equal(await seller.page.locator("#eventsEmptyState svg.illo").count(), 1);
  assert.deepEqual(seller.errors, errors.filter(() => false));
  await seller.context.close();
});

test("order cards show who it is for and how far along it is", async () => {
  const { page, context, errors } = await openSeller(browser, server.url, { tables: buildShowcaseTables(), hash: "#orders" });
  await page.waitForSelector(".compact-order-card");
  const first = page.locator(".compact-order-card").first();
  assert.ok(await first.getAttribute("data-kind"), "cards carry their status for color-coding");
  assert.equal(await first.locator(".avatar").count(), 1);
  assert.match(await first.locator(".avatar").textContent(), /^[A-Z]{1,2}$/);
  // Joy Navarro's mug order has 2 of 4 steps done in the sample shop.
  const joy = page.locator(".compact-order-card", { hasText: "Joy Navarro" });
  assert.equal(await joy.locator(".order-progress-bar i").count(), 4);
  assert.equal(await joy.locator(".order-progress-bar i.is-done").count(), 2);
  assert.match(await joy.locator(".order-progress small").textContent(), /2 of 4 steps/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("the dashboard numbers roll up to their exact value", async () => {
  const { page, context } = await openSeller(browser, server.url, { tables: buildShowcaseTables(), hash: "#home" });
  await page.waitForFunction(() => document.getElementById("attentionReady")?.dataset.shown === "2", null, { timeout: 8000 });
  assert.equal((await page.textContent("#attentionReady")).trim(), "2");
  await context.close();
});

test("people who ask for less motion get no animation and no confetti", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
  const page = await ctx.newPage();
  await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await page.goto(`${server.url}/privacy.html`);
  const result = await page.evaluate(async () => {
    const { celebrate, animateCount } = await import("/js/delight.js");
    const el = document.createElement("span");
    animateCount(el, 42);
    celebrate();
    return { text: el.textContent, confetti: document.querySelectorAll(".confetti-layer").length };
  });
  assert.deepEqual(result, { text: "42", confetti: 0 });
  await ctx.close();

  const { page: p2, context: c2 } = await openSeller(browser, server.url, { hash: "#home" });
  await p2.waitForSelector("#homeScreen:not([hidden])");
  await p2.evaluate(async () => { const { celebrate } = await import("/js/delight.js"); celebrate({ count: 12 }); });
  assert.equal(await p2.locator(".confetti-layer i").count(), 12, "with normal motion the burst appears");
  await p2.waitForFunction(() => !document.querySelector(".confetti-layer"), null, { timeout: 4000 });
  await c2.close();
});

test("every screen is readable in light and dark (WCAG AA), in the default color theme", async () => {
  const empty = buildShowcaseTables(); empty.orders = []; empty.order_items = []; empty.payments = []; empty.events = []; empty.sms_update_drafts = []; empty.products = []; empty.production_stages = [];
  const screens = [
    { name: "home", hash: "#home" }, { name: "orders", hash: "#orders" },
    { name: "order-detail", hash: "#orders", prep: async (p) => { await p.locator("text=Open Order").nth(2).click(); await p.waitForSelector("#orderDetailScreen:not([hidden])"); } },
    { name: "products", hash: "#products" }, { name: "events", hash: "#events" }, { name: "updates", hash: "#updates" },
    { name: "reviews", hash: "#reviews" }, { name: "settings", hash: "#settings" }, { name: "qr", hash: "#qr" }, { name: "team", hash: "#team" },
    { name: "empty-events", hash: "#events", tables: empty }, { name: "login", hash: "#login", signedIn: false }
  ];
  const results = await runAudit({ screens });
  const failures = results.flatMap((r) => r.problems.map((p) => `${r.theme}/${r.screen}: ${p.el} "${p.text}" ${p.ratio} < ${p.need}`));
  assert.deepEqual(failures, []);
});

test("the other four color themes are readable too", async () => {
  const screens = [{ name: "home", hash: "#home" }, { name: "orders", hash: "#orders" }, { name: "login", hash: "#login", signedIn: false }];
  const results = await runAudit({ palettes: ["__skip__", "mango", "calamansi", "dagat", "rosas"], screens, onlyFirstPalette: screens.map((s) => s.name) });
  const failures = results.flatMap((r) => r.problems.map((p) => `${r.accent}/${r.theme}/${r.screen}: ${p.el} "${p.text}" ${p.ratio} < ${p.need}`));
  assert.deepEqual(failures, []);
});
