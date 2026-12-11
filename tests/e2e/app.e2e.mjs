// Run with:  node --test tests/e2e/
// (needs Playwright: npm i -D playwright && npx playwright install chromium)
import test from "node:test";
import assert from "node:assert/strict";
import { loadChromium, startServer, openSeller, sleep } from "./helpers.mjs";
import { buildTables, makeOrder, USER_ID, SELLER } from "./fixtures.mjs";

let browser, server;
test.before(async () => {
  server = await startServer();
  browser = await (await loadChromium()).launch();
});
test.after(async () => { await browser?.close(); await server?.close(); });

const visibleScreens = (page) => page.evaluate(() => [...document.querySelectorAll(".screen")].filter((s) => !s.hidden).map((s) => s.id));
const calls = (page) => page.evaluate(() => window.__fake.calls);

test("seller shell: bottom navigation moves between sections and highlights where you are", async () => {
  const { page, context, errors } = await openSeller(browser, server.url);
  await page.waitForSelector("#homeScreen:not([hidden])");
  assert.equal(await page.locator("#bottomNav").isVisible(), true);
  assert.equal(await page.locator('#bottomNav [data-nav="home"].is-active').count(), 1);

  await page.click('#bottomNav [data-nav="orders"]');
  await page.waitForSelector("#ordersScreen:not([hidden])");
  assert.equal(await page.locator('#bottomNav [data-nav="orders"].is-active').count(), 1);

  await page.click('#bottomNav [data-nav="events"]');
  await page.waitForSelector("#eventsScreen:not([hidden])");
  assert.equal(await page.locator('#bottomNav [data-nav="events"].is-active').count(), 1);

  await page.click('#bottomNav [data-nav="more"]');
  await page.waitForSelector("#homeMenu:not([hidden])");
  assert.equal(await page.getAttribute('#bottomNav [data-nav="more"]', "aria-expanded"), "true");
  await page.click("#homeMenuSettingsButton");
  await page.waitForSelector("#settingsScreen:not([hidden])");
  assert.equal(await page.locator('#bottomNav [data-nav="more"].is-active').count(), 1, "Settings belongs to More");

  await page.click('#bottomNav [data-nav="scan"]');
  await page.waitForSelector("#scannerScreen:not([hidden])");
  assert.equal(await page.locator("#bottomNav").isVisible(), false, "the scanner is a focus screen");
  assert.deepEqual(errors, []);
  await context.close();
});

test("dashboard counts every open order, not just the latest 40", async () => {
  const tables = buildTables({ orderCount: 0 });
  for (let n = 1; n <= 120; n += 1) {
    const made = makeOrder(n, { paid: 50 });
    tables.orders.push(made.order); tables.order_items.push(made.item); tables.payments.push(...made.payments);
  }
  const { page, context, errors } = await openSeller(browser, server.url, { tables });
  await page.waitForFunction(() => document.getElementById("attentionProduction")?.textContent.trim() === "120", null, { timeout: 8000 });
  assert.equal((await page.textContent("#attentionProduction")).trim(), "120");

  const c = await calls(page);
  const orderQueries = c.filter((x) => x.kind === "from" && x.table === "orders");
  assert.ok(orderQueries.some((q) => q.filters.some((f) => f[0] === "is" && f[1] === "cancelled_at") && q.filters.some((f) => f[0] === "is" && f[1] === "handed_over_at")), "loads all open orders");
  const paymentQueries = c.filter((x) => x.kind === "from" && x.table === "payments" && x.op === "select");
  assert.ok(paymentQueries.length >= 2, "payments are fetched in chunks of 100 ids");
  assert.ok(paymentQueries.every((q) => q.filters.every((f) => f[0] !== "in" || f[2].length <= 100)));
  assert.deepEqual(errors, []);
  await context.close();
});

test("first visit does not announce a fake 'new version'", async () => {
  const { page, context } = await openSeller(browser, server.url, { signedIn: false, hash: "#login", serviceWorkers: "allow" });
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active, null, { timeout: 8000 });
  await sleep(1500);
  assert.equal(await page.locator(".ordeli-update-banner").count(), 0);
  await context.close();
});

test("shop setup works without a map location and saves empty coordinates as null", async () => {
  const tables = buildTables();
  tables.sellers = [{ ...SELLER, shop_name: null, shop_address: null }];
  const { page, context, errors } = await openSeller(browser, server.url, { tables, hash: "#shop-setup" });
  await page.waitForSelector("#shopSetupScreen:not([hidden])");
  assert.equal(await page.getAttribute("#shopLatitude", "required"), null);
  assert.equal(await page.getAttribute("#shopLongitude", "required"), null);
  await page.fill("#shopName", "Kulay Crafts");
  await page.fill("#shopAddress", "Quezon City");
  await page.click("#saveShopButton");
  await page.waitForSelector("#homeScreen:not([hidden])", { timeout: 8000 });
  const update = (await calls(page)).find((x) => x.table === "sellers" && x.op === "update");
  assert.ok(update, "the shop was saved");
  assert.equal(update.payload.shop_latitude, null);
  assert.equal(update.payload.shop_longitude, null);
  assert.equal(update.payload.shop_name, "Kulay Crafts");
  assert.deepEqual(errors, []);
  await context.close();
});

test("half-filled coordinates are rejected with a clear message", async () => {
  const tables = buildTables();
  tables.sellers = [{ ...SELLER, shop_name: null, shop_address: null }];
  const { page, context } = await openSeller(browser, server.url, { tables, hash: "#shop-setup" });
  await page.waitForSelector("#shopSetupScreen:not([hidden])");
  await page.fill("#shopName", "Kulay Crafts");
  await page.fill("#shopAddress", "Quezon City");
  await page.fill("#shopLatitude", "14.65");
  await page.click("#saveShopButton");
  await page.waitForFunction(() => /both latitude and longitude/i.test(document.getElementById("shopSetupMessage").textContent));
  assert.equal(await page.locator("#shopSetupScreen").isVisible(), true);
  assert.equal((await calls(page)).filter((x) => x.table === "sellers" && x.op === "update").length, 0);
  await context.close();
});

test("settings: password change works and legal links are present", async () => {
  const { page, context, errors } = await openSeller(browser, server.url, { hash: "#settings" });
  await page.waitForSelector("#settingsScreen:not([hidden])");
  assert.equal(await page.locator('#settingsScreen a[href="/privacy.html"]').count(), 1);
  assert.equal(await page.locator('#settingsScreen a[href="/terms.html"]').count(), 1);
  assert.equal(await page.locator("#settingsSupportLink").isVisible(), false, "hidden until a support email is configured");
  await page.fill("#settingsPassword", "new-password-123");
  await page.fill("#settingsPasswordConfirm", "new-password-123");
  await page.click("#settingsPasswordButton");
  await page.waitForFunction(() => /updated|changed|success/i.test(document.getElementById("settingsPasswordMessage").textContent));
  assert.deepEqual(await page.evaluate(() => window.__fake.authCalls), [{ updateUser: ["password"] }]);
  assert.deepEqual(errors, []);
  await context.close();
});

// ---------------------------------------------------------------------------------------------
// Payments, offline queue
// ---------------------------------------------------------------------------------------------

const queueRows = (page) => page.evaluate(() => new Promise((resolve) => {
  const open = indexedDB.open("ordeli-offline");
  open.onsuccess = () => {
    const request = open.result.transaction("sync_queue").objectStore("sync_queue").getAll();
    request.onsuccess = () => resolve(request.result.map((r) => ({ id: r.id, type: r.type, status: r.status, lastError: r.lastError, amount: r.payload?.amount, clientPaymentId: r.clientPaymentId })));
  };
}));

async function goOffline(page, context) {
  await context.setOffline(true);
  await page.evaluate(() => { window.__fake.offline = true; });
}
async function goOnline(page, context) {
  await page.evaluate(() => { window.__fake.offline = false; });
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
}
async function openFirstOrder(page) {
  await page.waitForSelector("#ordersScreen:not([hidden])");
  await page.click("text=Open Order");
  await page.waitForSelector("#orderDetailScreen:not([hidden])");
  await page.waitForSelector("#addPaymentButton");
}
async function recordPayment(page, amount) {
  await page.click("#addPaymentButton");
  await page.fill("#paymentAmount", String(amount));
  await page.selectOption("#paymentType", "cash");
  await page.click("#savePaymentButton");
}

test("a payment recorded offline is saved, shown as waiting, and synced exactly once", async () => {
  const tables = buildTables({ orderCount: 1, paid: 100 }); // total 360, paid 100
  const { page, context, errors } = await openSeller(browser, server.url, { tables, hash: "#orders" });
  await openFirstOrder(page);

  await goOffline(page, context);
  await recordPayment(page, 100);
  await page.waitForFunction(() => /Waiting to sync/.test(document.getElementById("paymentList").textContent), null, { timeout: 8000 });
  assert.match(await page.textContent("#paymentList"), /₱100\.00/);

  const waiting = await queueRows(page);
  assert.equal(waiting.length, 1);
  assert.equal(waiting[0].type, "record_payment");
  assert.equal(waiting[0].status, "waiting");
  assert.equal(waiting[0].amount, 100);
  assert.match(waiting[0].clientPaymentId, /^[0-9a-f-]{36}$/);
  assert.equal((await page.evaluate(() => window.__fake.tables.payments.length)), 1, "nothing reached the server while offline");

  // The balance already reflects the saved payment, so it cannot be paid twice.
  await page.click("#addPaymentButton");
  await page.fill("#paymentAmount", "200");
  await page.click("#savePaymentButton");
  await page.waitForFunction(() => /cannot exceed the remaining balance/i.test(document.getElementById("paymentMessage").textContent));
  await page.click("#cancelPaymentButton");

  await goOnline(page, context);
  await page.waitForFunction(() => window.__fake.tables.payments.length === 2, null, { timeout: 10000 });
  await page.waitForFunction(() => window.__fake.calls.filter((c) => c.name === "seller_record_payment_idempotent").length >= 1);
  const rpcCalls = (await calls(page)).filter((c) => c.kind === "rpc" && c.name === "seller_record_payment_idempotent" && !c.args.__offlineAttempt);
  const delivered = rpcCalls.filter((c) => c.args.p_client_payment_id === waiting[0].clientPaymentId);
  assert.equal(delivered.length, 1, "the saved payment was delivered once");
  assert.equal(delivered[0].args.p_amount, 100);
  assert.equal(delivered[0].args.p_payment_method, "cash");

  await page.waitForFunction(async () => {
    const rows = await new Promise((r) => { const o = indexedDB.open("ordeli-offline"); o.onsuccess = () => { const q = o.result.transaction("sync_queue").objectStore("sync_queue").getAll(); q.onsuccess = () => r(q.result); }; });
    return rows.every((row) => row.status === "synced");
  }, null, { timeout: 10000 });

  // Retrying the very same saved payment (for example after a dropped connection) must not pay twice.
  const retry = await page.evaluate(async (id) => {
    const client = (await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.115.0/+esm")).createClient();
    return client.rpc("seller_record_payment_idempotent", { p_client_payment_id: id, p_order_id: window.__fake.tables.orders[0].id, p_amount: 100, p_payment_method: "cash", p_payment_type: "additional" });
  }, waiting[0].clientPaymentId);
  assert.equal(retry.data.deduplicated, true);
  assert.equal(await page.evaluate(() => window.__fake.tables.payments.length), 2, "still exactly one new payment");
  assert.deepEqual(errors, []);
  await context.close();
});

test("without the database upgrade, online payments still work through the original two-step call", async () => {
  const tables = buildTables({ orderCount: 1, paid: 100 });
  const { page, context, errors } = await openSeller(browser, server.url, { tables, hash: "#orders" });
  await page.evaluate(() => { window.__fake.missingRpcs = ["seller_record_payment_idempotent"]; });
  await openFirstOrder(page);
  await recordPayment(page, 60);
  await page.waitForFunction(() => window.__fake.tables.payments.length === 2, null, { timeout: 8000 });
  const names = (await calls(page)).filter((c) => c.kind === "rpc").map((c) => c.name);
  assert.ok(names.includes("seller_record_payment") && names.includes("set_seller_payment_method"));
  assert.equal((await queueRows(page)).length, 0, "nothing is queued for an online payment");
  assert.equal(await page.evaluate(() => window.__fake.tables.payments[1].payment_method), "cash");
  assert.deepEqual(errors, []);
  await context.close();
});

test("a saved payment that cannot sync explains why and can be discarded", async () => {
  const tables = buildTables({ orderCount: 1, paid: 100 });
  const { page, context } = await openSeller(browser, server.url, { tables, hash: "#orders" });
  await openFirstOrder(page);
  await goOffline(page, context);
  await recordPayment(page, 50);
  await page.waitForFunction(() => /Waiting to sync/.test(document.getElementById("paymentList").textContent));

  await page.evaluate(() => { window.__fake.missingRpcs = ["seller_record_payment_idempotent"]; });
  await goOnline(page, context);
  await page.waitForFunction(async () => {
    const rows = await new Promise((r) => { const o = indexedDB.open("ordeli-offline"); o.onsuccess = () => { const q = o.result.transaction("sync_queue").objectStore("sync_queue").getAll(); q.onsuccess = () => r(q.result); }; });
    return rows.some((row) => row.status === "error" && /latest database update/.test(row.lastError || ""));
  }, null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => window.__fake.tables.payments.length), 1, "nothing was recorded");

  await page.click("#connectivityIndicator");
  await page.waitForSelector("#offlineSyncRecoveryPanel");
  assert.match(await page.textContent("#offlineSyncRecoveryPanel"), /Payment ₱50\.00/);
  await page.click("#offlineSyncRecoveryPanel >> text=Discard");
  await page.click(".app-dialog >> text=Discard payment");
  await page.waitForFunction(async () => {
    const rows = await new Promise((r) => { const o = indexedDB.open("ordeli-offline"); o.onsuccess = () => { const q = o.result.transaction("sync_queue").objectStore("sync_queue").getAll(); q.onsuccess = () => r(q.result); }; });
    return rows.every((row) => row.status === "discarded");
  });
  await page.waitForFunction(() => !/Waiting to sync/.test(document.getElementById("paymentList").textContent));
  await context.close();
});

// ---------------------------------------------------------------------------------------------
// Account deletion
// ---------------------------------------------------------------------------------------------

async function startDeletion(page) {
  await page.waitForSelector("#settingsScreen:not([hidden])");
  await page.click("#settingsDeleteAccountButton");
  await page.waitForSelector(".app-dialog");
}

test("deleting an account sends the signed-in token, clears this device, and returns to sign-in", async () => {
  const { page, context, errors } = await openSeller(browser, server.url, { hash: "#settings" });
  let received = null;
  await page.route("**/api/delete-account", async (route) => {
    received = { method: route.request().method(), auth: route.request().headers().authorization, body: route.request().postDataJSON() };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, storageFailures: 0 }) });
  });
  await startDeletion(page);
  await page.click('.app-dialog button:text-is("Continue")');
  await page.waitForSelector(".app-dialog-input");
  await page.fill(".app-dialog-input", "DELETE");
  await page.click(".app-dialog >> text=Delete forever");
  await page.waitForSelector(".app-dialog >> text=Account deleted");
  await page.click('.app-dialog button:text-is("OK")');
  await page.waitForSelector("#loginScreen:not([hidden])");
  assert.deepEqual(received, { method: "POST", auth: "Bearer test-token", body: { confirm: "DELETE" } });
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^sb-.+-auth-token$/.test(k)).length), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("deleting an account does nothing unless the user confirms twice", async () => {
  const { page, context } = await openSeller(browser, server.url, { hash: "#settings" });
  let requests = 0;
  await page.route("**/api/delete-account", (route) => { requests += 1; route.fulfill({ status: 200, body: "{}" }); });

  await startDeletion(page);
  await page.click(".app-dialog >> text=Keep my account");
  await sleep(300);
  assert.equal(await page.locator(".app-dialog").count(), 0);

  await startDeletion(page);
  await page.click('.app-dialog button:text-is("Continue")');
  await page.fill(".app-dialog-input", "delete");
  await page.click(".app-dialog >> text=Delete forever");
  await sleep(400);
  assert.equal(requests, 0, "lower-case text is not a confirmation");
  assert.equal(await page.locator("#settingsScreen").isVisible(), true);
  await context.close();
});

test("when instant deletion is switched off, the user is offered an email request instead", async () => {
  const { page, context } = await openSeller(browser, server.url, { hash: "#settings" });
  await page.route("**/js/config.js", (route) => route.fulfill({ contentType: "text/javascript", body: 'window.ORDELI_CONFIG={publicOrigin:"",supportEmail:"help@example.com",businessName:"Test Shop"};' }));
  await page.reload();
  await page.waitForSelector("#settingsScreen:not([hidden])");
  assert.equal(await page.locator("#settingsSupportLink").isVisible(), true);
  assert.match(await page.getAttribute("#settingsSupportLink", "href"), /^mailto:help@example\.com/);
  await page.route("**/api/delete-account", (route) => route.fulfill({ status: 501, contentType: "application/json", body: JSON.stringify({ code: "disabled", error: "off" }) }));
  await startDeletion(page);
  await page.click('.app-dialog button:text-is("Continue")');
  await page.fill(".app-dialog-input", "DELETE");
  await page.click(".app-dialog >> text=Delete forever");
  await page.waitForSelector(".app-dialog >> text=Send a deletion request to support by email");
  await page.click(".app-dialog >> text=Not now");
  assert.equal(await page.locator("#settingsScreen").isVisible(), true, "the account is still there");
  await context.close();
});

// ---------------------------------------------------------------------------------------------
// Quick-start stage templates
// ---------------------------------------------------------------------------------------------

test("stage templates fill a new workflow, and are hidden once stages exist", async () => {
  const tables = buildTables();
  tables.products = [
    { id: "aaaaaaaa-0000-4000-8000-000000000001", seller_id: USER_ID, name: "Custom Mug", default_price: 180, image_path: null, customer_cancellable_until_stage: null, is_active: true },
    { id: "aaaaaaaa-0000-4000-8000-000000000002", seller_id: USER_ID, name: "Sticker Pack", default_price: 95, image_path: null, customer_cancellable_until_stage: null, is_active: true }
  ];
  tables.production_stages = [
    { id: "bbbbbbbb-0000-4000-8000-000000000001", product_id: "aaaaaaaa-0000-4000-8000-000000000002", name: "Printing", stage_order: 1 }
  ];
  const { page, context, errors } = await openSeller(browser, server.url, { tables, hash: "#products" });
  await page.waitForSelector("#productsScreen:not([hidden])");
  await page.waitForSelector("text=Custom Mug");

  // Product without stages: templates are offered.
  await page.locator(".product-card, .product-row, #productList > *").filter({ hasText: "Custom Mug" }).first().locator("button", { hasText: /stages/i }).first().click();
  await page.waitForSelector("#workflowScreen:not([hidden])");
  await page.click("#workflowCreateButton");
  await page.waitForSelector("#workflowTemplates:not([hidden])");
  await page.click('[data-workflow-template="print"]');
  const names = await page.locator("#stageList input").evaluateAll((inputs) => inputs.map((i) => i.value));
  assert.deepEqual(names, ["Design & layout", "Printing", "Quality check", "Packing"]);

  // Typing something first asks before replacing it.
  await page.click('[data-workflow-template="simple"]');
  await page.waitForSelector(".app-dialog >> text=Replace the stages you typed");
  await page.click(".app-dialog >> text=Keep mine");
  assert.deepEqual(await page.locator("#stageList input").evaluateAll((inputs) => inputs.map((i) => i.value)), names);
  await page.click('[data-workflow-template="simple"]');
  await page.click(".app-dialog >> text=Use template");
  assert.deepEqual(await page.locator("#stageList input").evaluateAll((inputs) => inputs.map((i) => i.value)), ["Preparing", "Quality check", "Ready to hand over"]);

  // Product that already has stages: never offered, so saved workflows are not overwritten.
  await page.evaluate(() => { location.hash = "#products"; });
  await page.waitForSelector("#productsScreen:not([hidden])");
  await page.locator("#productList > *").filter({ hasText: "Sticker Pack" }).first().locator("button", { hasText: /stages/i }).first().click();
  await page.waitForSelector("#workflowScreen:not([hidden])");
  await page.waitForFunction(() => document.querySelectorAll("#stageList input").length > 0 || !document.getElementById("workflowEditorCard").hidden || true);
  assert.equal(await page.locator("#workflowTemplates").isVisible(), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("an order that finished production and is fully paid counts as ready for pickup", async () => {
  const tables = buildTables({ orderCount: 0 });
  const finished = makeOrder(1, { paid: 360 }); // total ₱360, fully paid
  finished.item.stage_logs = [1, 2, 3].map((n) => ({ id: `log-${n}`, stage_order: n, action: "finished", occurred_at: new Date().toISOString() }));
  finished.order.order_items = [finished.item];
  const inProgress = makeOrder(2, { paid: 100 });
  tables.orders.push(finished.order, inProgress.order);
  tables.order_items.push(finished.item, inProgress.item);
  tables.payments.push(...finished.payments, ...inProgress.payments);

  const { page, context, errors } = await openSeller(browser, server.url, { tables });
  await page.waitForFunction(() => document.getElementById("attentionReady")?.textContent.trim() === "1", null, { timeout: 8000 });
  assert.equal((await page.textContent("#attentionReady")).trim(), "1", "the finished, paid order is ready for pickup");
  assert.equal((await page.textContent("#attentionProduction")).trim(), "1", "only the unfinished order is still in production");
  assert.deepEqual(errors, []);
  await context.close();
});
