// Generates Google Play listing images from the real app running against sample data.
//   node store-assets/generate.mjs          (needs Playwright, see docs/LAUNCH_CHECKLIST.md)
// Output: store-assets/screenshots/*.png (1080x1920) and store-assets/feature-graphic-1024x500.png
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadChromium, startServer, FAKE_MODULE } from "../tests/e2e/helpers.mjs";
import { SELLER, SESSION, USER_ID, buildShowcaseTables, SHOWCASE_FLOWS as FLOWS } from "../tests/e2e/fixtures.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const shots = path.join(here, "screenshots");
fs.mkdirSync(shots, { recursive: true });

const server = await startServer();
const browser = await (await loadChromium()).launch();
const VIEW = { width: 360, height: 640 };
const settle = (page, ms = 900) => page.waitForTimeout(ms);
async function capture(page, name, { scrollTo = 0 } = {}) {
  await settle(page);
  await page.evaluate((y) => window.scrollTo(0, y), scrollTo);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shots, name) });
  console.log("saved", name);
}
async function withSeller(hash, { dark = false, run }) {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3, serviceWorkers: "block" });
  const data = buildShowcaseTables();
  await context.addInitScript(({ data, session, dark }) => {
    window.__fake = { tables: JSON.parse(JSON.stringify(data)), session };
    localStorage.setItem("sb-test-auth-token", JSON.stringify(session));
    localStorage.setItem("ordeli-settings-v1", JSON.stringify({ theme: dark ? "dark" : "light", accent: "blue", font: "system", textSize: "default", compact: false }));
    localStorage.setItem("ordeli-getting-started-dismissed", "true");
  }, { data, session: SESSION, dark });
  const page = await context.newPage();
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  await page.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\//, (route) => route.fulfill({ contentType: "text/javascript", body: FAKE_MODULE }));
  await page.goto(`${server.url}/${hash}`, { waitUntil: "load" });
  await run(page);
  await context.close();
}

await withSeller("#home", { run: async (page) => { await page.waitForSelector("#homeScreen:not([hidden])"); await settle(page, 1500); await capture(page, "1-dashboard.png"); } });
await withSeller("#orders", { run: async (page) => { await page.waitForSelector("#ordersScreen:not([hidden])"); await settle(page, 1500); await capture(page, "2-order-queue.png"); } });
await withSeller("#orders", { run: async (page) => {
  await page.waitForSelector("#ordersScreen:not([hidden])");
  await page.locator("text=Open Order").nth(2).click();
  await page.waitForSelector("#orderDetailScreen:not([hidden])");
  await settle(page, 1500);
  await capture(page, "3-order-detail.png");
} });
await withSeller("#products", { run: async (page) => {
  await page.waitForSelector("#productsScreen:not([hidden])");
  await page.waitForSelector("text=Custom Mug");
  await page.locator("#productList > *").filter({ hasText: "Custom Mug" }).first().locator("button", { hasText: /stages/i }).first().click();
  await page.waitForSelector("#workflowScreen:not([hidden])");
  await page.click("#workflowCreateButton");
  await page.waitForSelector("#workflowTemplates:not([hidden])");
  await page.click('[data-workflow-template="print"]');
  await settle(page, 700);
  await capture(page, "4-production-stages.png", { scrollTo: 330 });
} });
await withSeller("#home", { dark: true, run: async (page) => { await page.waitForSelector("#homeScreen:not([hidden])"); await settle(page, 1500); await capture(page, "5-dark-mode.png"); } });

await withSeller("#settings", { run: async (page) => {
  await page.waitForSelector("#paletteSwatches");
  await page.locator("#paletteSwatches").scrollIntoViewIfNeeded();
  await settle(page, 600);
  const top = await page.evaluate(() => Math.max(0, document.getElementById("paletteSwatches").getBoundingClientRect().top + window.scrollY - 150));
  await capture(page, "7-color-themes.png", { scrollTo: top });
} });

// Customer tracking page
{
  const payload = {
    shop: { name: "Kulay Crafts", address: "12 Maginhawa St., Quezon City", latitude: 14.6501, longitude: 121.0501, logo_path: null },
    order: { order_number: 1049, created_at: hoursAgo(26), cancelled_at: null, handed_over_at: null, fulfillment_type: "not_selected", pickup_status: "not_scheduled", event_id: null, pickup_branch_id: null },
    pickup_branch: null,
    item: { id: "i1", product_name: "Wedding Invitations", quantity: 100, total_price: 3800, cancelled_at: null, production_completed: false, product_image_path: null,
      production_stages: FLOWS.invite.map((name, i) => ({ stage_order: i + 1, name, status: i < 3 ? "finished" : i === 3 ? "in_progress" : "upcoming", finished_at: i < 3 ? hoursAgo(20 - i * 4) : null })) },
    order_items: [{ id: "i1", product_name: "Wedding Invitations", quantity: 100, total_price: 3800, cancelled: false, production_status: "in_progress" }],
    payment: { total: 3800, paid: 1900, remaining: 1900, status: "partially_paid", history: [{ id: "p1", amount: 1900, payment_type: "downpayment", proof_status: "confirmed", payment_method: "digital_wallet", created_at: hoursAgo(25), source: "customer" }] }
  };
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 3, serviceWorkers: "block" });
  await context.addInitScript(() => {
    window.__fake = { tables: {}, session: null, rpcs: {
      get_customer_fulfillment: () => ({ data: null, error: null }),
      get_customer_post_purchase_actions: () => ({ data: null, error: null }),
      get_customer_payment_proof: () => ({ data: null, error: null })
    } };
  });
  const page = await context.newPage();
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  await page.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\//, (route) => route.fulfill({ contentType: "text/javascript", body: FAKE_MODULE }));
  await page.route("**/rest/v1/rpc/get_customer_tracking", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) }));
  await page.goto(`${server.url}/t/abcdef0123456789abcdef0123456789`, { waitUntil: "load" });
  await page.waitForSelector("#trackingContent:not([hidden])");
  await capture(page, "6-customer-tracking.png");
  await context.close();
}

await browser.close();
await server.close();
console.log("done");
