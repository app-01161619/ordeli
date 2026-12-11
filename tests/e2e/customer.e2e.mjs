// Customer tracking page (what the seller's customers see after scanning a QR code).
import test from "node:test";
import assert from "node:assert/strict";
import { loadChromium, startServer, FAKE_MODULE, sleep } from "./helpers.mjs";
import { AUDIT_FN } from "./contrast-audit.mjs";

let browser, server;
test.before(async () => { server = await startServer(); browser = await (await loadChromium()).launch(); });
test.after(async () => { await browser?.close(); await server?.close(); });

const TOKEN = "abcdef0123456789abcdef0123456789";

function trackingPayload({ latitude = null, longitude = null } = {}) {
  return {
    shop: { name: "Kulay Crafts", address: "12 Maginhawa St., Quezon City", latitude, longitude, logo_path: null },
    order: { order_number: 1001, created_at: new Date().toISOString(), cancelled_at: null, handed_over_at: null, fulfillment_type: "shop", pickup_status: "not_scheduled", event_id: null, pickup_branch_id: null },
    pickup_branch: null,
    item: { id: "i1", product_name: "Custom Mug", quantity: 2, total_price: 360, cancelled_at: null, production_completed: true, production_stages: [{ stage_order: 1, name: "Design", status: "finished" }], product_image_path: null },
    order_items: [{ id: "i1", product_name: "Custom Mug", quantity: 2, total_price: 360, cancelled: false, production_status: "completed" }],
    payment: { total: 360, paid: 360, remaining: 0, status: "fully_paid", history: [] }
  };
}

async function openCustomer(payload, { actions = null, settings = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  if (settings) await context.addInitScript((s) => localStorage.setItem("ordeli-settings-v1", JSON.stringify(s)), settings);
  await context.addInitScript(({ payload, actions }) => {
    window.__fake = { tables: {}, session: null, rpcs: {
      get_customer_fulfillment: () => ({ data: { fulfillment_type: "shop", shop: payload.shop, branches: [] }, error: null }),
      get_customer_post_purchase_actions: () => ({ data: actions, error: null }),
      get_customer_payment_proof: () => ({ data: null, error: null }),
      cancel_customer_order_item: () => ({ data: { ok: true }, error: null })
    } };
  }, { payload, actions });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  await page.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\//, (route) => route.fulfill({ contentType: "text/javascript", body: FAKE_MODULE }));
  await page.route("**/rest/v1/rpc/get_customer_tracking", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) }));
  await page.goto(`${server.url}/t/${TOKEN}`, { waitUntil: "load" });
  await page.waitForSelector("#trackingContent:not([hidden])", { timeout: 10000 });
  return { page, context, errors };
}

test("a shop with no saved map location shows its address but no broken map link", async () => {
  const { page, context, errors } = await openCustomer(trackingPayload());
  await page.waitForSelector(".fulfillment-saved-message");
  assert.match(await page.textContent(".fulfillment-saved-message"), /12 Maginhawa St\./);
  assert.equal(await page.locator(".fulfillment-map-link").count(), 0, "no 'null,null' map link");
  assert.equal(await page.locator('a[href*="google.com/maps"]').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a shop with a saved map location offers a working directions link", async () => {
  const { page, context } = await openCustomer(trackingPayload({ latitude: 14.6501, longitude: 121.0501 }));
  await page.waitForSelector(".fulfillment-map-link");
  const href = await page.getAttribute(".fulfillment-map-link", "href");
  assert.match(href, /destination=14\.6501%2C121\.0501$/);
  await context.close();
});

test("cancelling an item asks in a friendly dialog, and 'Keep it' changes nothing", async () => {
  const { page, context, errors } = await openCustomer(trackingPayload(), { actions: { cancellation: { available: true, hint: "You can still cancel this item." }, review: null } });
  await page.waitForSelector("#customerCancellationBox:not([hidden])");
  const rpcCalls = () => page.evaluate(() => window.__fake.calls.filter((c) => c.name === "cancel_customer_order_item"));

  await page.click("#customerCancelItemButton");
  await page.waitForSelector(".cust-dialog");
  assert.match(await page.textContent(".cust-dialog"), /cannot be undone/);
  await page.click(".cust-dialog >> text=Keep it");
  assert.equal(await page.locator(".cust-dialog").count(), 0);
  assert.equal((await rpcCalls()).length, 0);

  await page.click("#customerCancelItemButton");
  await page.click(".cust-dialog >> text=Cancel product");
  await page.waitForFunction(() => window.__fake.calls.some((c) => c.name === "cancel_customer_order_item"));
  assert.equal((await rpcCalls()).length, 1);
  assert.equal((await rpcCalls())[0].args.p_public_token, TOKEN);
  assert.deepEqual(errors, []);
  await context.close();
});


function progressPayload(done, total = 5) {
  const payload = trackingPayload();
  payload.item.production_completed = done >= total;
  payload.item.production_stages = Array.from({ length: total }, (_, i) => ({ stage_order: i + 1, name: `Step ${i + 1}`, status: i < done ? "finished" : i === done ? "in_progress" : "upcoming", finished_at: i < done ? new Date().toISOString() : null }));
  payload.order_items[0].production_status = done >= total ? "completed" : "in_progress";
  return payload;
}

test("the page shows the shop's initials, the Ordelook logo, and a progress ring", async () => {
  const { page, context, errors } = await openCustomer(progressPayload(3));
  assert.equal(await page.getAttribute("#trackingShopLogoWrap", "data-initials"), "KC");
  assert.equal(await page.locator(".tracking-brand .logo-badge svg").count(), 1);
  assert.equal((await page.textContent("#trackingProgressText")).trim(), "3/5");
  assert.equal(await page.getAttribute("#trackingProgressRing", "aria-label"), "3 of 5 steps finished");
  await page.waitForFunction(() => getComputedStyle(document.getElementById("trackingProgressRing")).getPropertyValue("--ring").trim() === "60", null, { timeout: 4000 });
  assert.equal(await page.locator(".tracking-stage-row.is-finished").count(), 3);
  assert.equal(await page.locator(".tracking-stage-row.is-in_progress").count(), 1);
  assert.equal(await page.locator(".tracking-stage-row.is-upcoming").count(), 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a finished order gets a one-time celebration, not on every visit", async () => {
  const { page, context } = await openCustomer(progressPayload(5));
  await page.waitForSelector(".confetti-layer i", { timeout: 4000 });
  assert.equal(await page.locator("#trackingProgressRing.is-complete").count(), 1);
  await page.waitForFunction(() => !document.querySelector(".confetti-layer"), null, { timeout: 4000 });
  await page.reload();
  await page.waitForSelector("#trackingContent:not([hidden])");
  await sleep(1500);
  assert.equal(await page.locator(".confetti-layer").count(), 0, "already celebrated in this session");
  await context.close();
});

test("an order still in progress does not celebrate", async () => {
  const { page, context } = await openCustomer(progressPayload(2));
  await sleep(1500);
  assert.equal(await page.locator(".confetti-layer").count(), 0);
  await context.close();
});

test("the tracking page is readable in light and dark, in every color theme", async () => {
  const failures = [];
  for (const accent of ["ube", "mango", "calamansi", "dagat", "rosas"]) {
    for (const theme of ["light", "dark"]) {
      const { page, context } = await openCustomer(progressPayload(3), { settings: { theme, accent, paletteVersion: 2 } });
      await sleep(1600);
      const problems = await page.evaluate(AUDIT_FN);
      problems.forEach((p) => failures.push(`${accent}/${theme}: ${p.el} "${p.text}" ${p.ratio} < ${p.need}`));
      await context.close();
    }
  }
  assert.deepEqual(failures, []);
});
