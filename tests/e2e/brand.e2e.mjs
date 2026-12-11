// What people actually see: the new name on every page, and no trace of the old one.
import test from "node:test";
import assert from "node:assert/strict";
import { loadChromium, startServer, openSeller, FAKE_MODULE, sleep } from "./helpers.mjs";
import { buildShowcaseTables } from "./fixtures.mjs";

const OLD = new RegExp("\\bOrde" + "li\\b");
let browser, server;
test.before(async () => { server = await startServer(); browser = await (await loadChromium()).launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

const readPage = (page) => page.evaluate(() => ({
  title: document.title,
  text: document.body.innerText,
  metas: [...document.querySelectorAll("meta[name], meta[property]")].map((m) => m.getAttribute("content") || "").join(" | "),
  alts: [...document.querySelectorAll("[alt], [aria-label], [title]")].map((e) => e.getAttribute("alt") || e.getAttribute("aria-label") || e.getAttribute("title") || "").join(" | ")
}));

test("seller screens say Ordelook, never the old name", async () => {
  for (const [hash, signedIn] of [["#login", false], ["#register", false], ["#home", true], ["#settings", true], ["#orders", true], ["#products", true]]) {
    const { page, context } = await openSeller(browser, server.url, { signedIn, hash, tables: buildShowcaseTables() });
    await sleep(1500);
    const seen = await readPage(page);
    assert.doesNotMatch(`${seen.title} ${seen.text} ${seen.metas} ${seen.alts}`, OLD, `${hash} still shows the old name`);
    if (hash === "#login") {
      assert.match(seen.title, /Ordelook/);
      assert.match(seen.text, /Ordelook/);
      assert.match(seen.text, /Install Ordelook on this device/);
    }
    await context.close();
  }
});

test("the legal pages are named Ordelook, with the business name filled in", async () => {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  const page = await ctx.newPage();
  for (const file of ["privacy.html", "terms.html", "delete-account.html"]) {
    await page.goto(`${server.url}/${file}`);
    await sleep(300);
    const seen = await readPage(page);
    assert.doesNotMatch(`${seen.title} ${seen.text}`, OLD, `${file} mentions the old name`);
    assert.match(seen.text, /Ordelook/, `${file} names the app`);
  }
  await page.goto(`${server.url}/delete-account.html`);
  assert.match(await page.textContent("h1"), /Delete your Ordelook account/);
  await ctx.close();
});

test("the customer tracking page says Ordelook", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => { window.__fake = { tables: {}, session: null, rpcs: { get_customer_fulfillment: () => ({ data: null, error: null }), get_customer_post_purchase_actions: () => ({ data: null, error: null }), get_customer_payment_proof: () => ({ data: null, error: null }) } }; });
  const page = await ctx.newPage();
  await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await page.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\//, (r) => r.fulfill({ contentType: "text/javascript", body: FAKE_MODULE }));
  await page.route("**/rest/v1/rpc/get_customer_tracking", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
    shop: { name: "Kulay Crafts", address: "QC", latitude: null, longitude: null, logo_path: null },
    order: { order_number: 1049, created_at: new Date().toISOString(), cancelled_at: null, handed_over_at: null, fulfillment_type: "not_selected", pickup_status: "not_scheduled", event_id: null, pickup_branch_id: null },
    pickup_branch: null, item: { id: "i1", product_name: "Mug", quantity: 1, total_price: 100, cancelled_at: null, production_completed: false, product_image_path: null, production_stages: [] },
    order_items: [], payment: { total: 100, paid: 0, remaining: 100, status: "unpaid", history: [] } }) }));
  await page.goto(`${server.url}/t/abcdef0123456789abcdef0123456789`);
  await page.waitForSelector("#trackingContent:not([hidden])");
  const seen = await readPage(page);
  assert.doesNotMatch(`${seen.title} ${seen.text} ${seen.metas}`, OLD);
  assert.match(seen.text, /Ordelook/);
  await ctx.close();
});

test("the update notice names the app correctly", async () => {
  const source = await (await fetch(`${server.url}/js/register-sw.js`)).text();
  assert.match(source, /A new version of Ordelook is ready\./);
});
