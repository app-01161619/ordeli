// Generates Google Play listing images from the real app running against sample data.
//   node store-assets/generate.mjs          (needs Playwright, see docs/LAUNCH_CHECKLIST.md)
// Output: store-assets/screenshots/*.png (1080x1920) and store-assets/feature-graphic-1024x500.png
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadChromium, startServer, FAKE_MODULE } from "../tests/e2e/helpers.mjs";
import { SELLER, SESSION, USER_ID } from "../tests/e2e/fixtures.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, "screenshots");
fs.mkdirSync(shots, { recursive: true });

const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const daysAhead = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const FLOWS = {
  mug: ["Design & layout", "Printing", "Quality check", "Packing"],
  keychain: ["Design", "Laser cutting", "Assembly", "Quality check", "Packing"],
  invite: ["Design draft", "Customer approval", "Printing", "Cutting & finishing", "Packing"],
  sticker: ["Design", "Printing", "Cutting", "Packing"],
  shirt: ["Design", "Printing", "Pressing", "Packing"],
  tote: ["Design", "Printing", "Packing"]
};
const snapshot = (key) => FLOWS[key].map((name, i) => ({ stage_order: i + 1, name }));
const logs = (n, orderId) => Array.from({ length: n }, (_, k) => ({ id: `${orderId}-l${k}`, stage_order: k + 1, action: "finished", occurred_at: hoursAgo(20 - k * 3) }));

const EVENT_ID = uuid(900);
const ORDERS = [
  { n: 1051, name: "Angela Reyes", product: "Custom Mug", flow: "mug", qty: 4, price: 180, done: 1, paid: 300, age: 5 },
  { n: 1050, name: "Jomar Santos", product: "Acrylic Keychain", flow: "keychain", qty: 20, price: 45, done: 2, paid: 450, proof: "pending_verification", age: 9 },
  { n: 1049, name: "Bea Villanueva", product: "Wedding Invitations", flow: "invite", qty: 100, price: 38, done: 3, paid: 1900, age: 26 },
  { n: 1048, name: "Carlo Mendoza", product: "Sticker Pack", flow: "sticker", qty: 10, price: 95, done: 4, paid: 950, event: true, age: 30 },
  { n: 1047, name: "Liza Tan", product: "Custom T-Shirt", flow: "shirt", qty: 3, price: 350, done: 4, paid: 1050, event: true, age: 48 },
  { n: 1046, name: "Ramon Cruz", product: "Tote Bag", flow: "tote", qty: 6, price: 220, done: 0, paid: 660, age: 52 },
  { n: 1045, name: "Joy Navarro", product: "Custom Mug", flow: "mug", qty: 2, price: 180, done: 2, paid: 360, age: 60 }
];

function tables() {
  const orders = [], order_items = [], payments = [];
  ORDERS.forEach((o, index) => {
    const id = uuid(100 + index);
    const itemId = uuid(200 + index);
    const item = { id: itemId, order_id: id, seller_id: USER_ID, product_name: o.product, quantity: o.qty, unit_price: o.price, total_price: o.qty * o.price, workflow_snapshot: snapshot(o.flow), cancelled_at: null, stage_logs: logs(o.done, itemId), qr_code_id: uuid(300 + index), created_at: hoursAgo(o.age) };
    orders.push({ id, seller_id: USER_ID, order_number: o.n, customer_id: uuid(400 + index), created_at: hoursAgo(o.age), cancelled_at: null, handed_over_at: null, event_id: o.event ? EVENT_ID : null, fulfillment_type: o.event ? "location" : "not_selected", pickup_status: o.event ? "scheduled" : "not_scheduled", customers: { id: uuid(400 + index), name: o.name, phone: `0917${String(1230000 + o.n)}` }, events: null, order_items: [item] });
    order_items.push(item);
    payments.push({ id: uuid(500 + index), order_id: id, seller_id: USER_ID, amount: o.paid, payment_type: "downpayment", payment_method: index % 2 ? "digital_wallet" : "cash", proof_status: o.proof || null, created_at: hoursAgo(o.age - 1) });
  });
  return {
    sellers: [{ ...SELLER, shop_latitude: 14.6501, shop_longitude: 121.0501 }],
    production_members: [], orders, order_items, payments,
    events: [{ id: EVENT_ID, seller_id: USER_ID, name: "Weekend Bazaar Pickup", location: "Maginhawa St., Quezon City", event_date: daysAhead(3), start_time: "10:00", end_time: "16:00", status: "upcoming" }],
    sms_update_drafts: [
      { id: uuid(600), seller_id: USER_ID, order_id: uuid(103), status: "pending", message_text: "Hi Carlo! Your Sticker Pack order is ready for pickup.", created_at: hoursAgo(1), orders: { order_number: 1048, customers: { name: "Carlo Mendoza", phone: "09171231048" } } },
      { id: uuid(601), seller_id: USER_ID, order_id: uuid(104), status: "pending", message_text: "Hi Liza! Your T-Shirt order is ready for pickup.", created_at: hoursAgo(2), orders: { order_number: 1047, customers: { name: "Liza Tan", phone: "09171231047" } } }
    ],
    products: [
      { id: uuid(700), seller_id: USER_ID, name: "Custom Mug", default_price: 180, image_path: null, customer_cancellable_until_stage: null, is_active: true },
      { id: uuid(701), seller_id: USER_ID, name: "Acrylic Keychain", default_price: 45, image_path: null, customer_cancellable_until_stage: null, is_active: true },
      { id: uuid(702), seller_id: USER_ID, name: "Wedding Invitations", default_price: 38, image_path: null, customer_cancellable_until_stage: null, is_active: true }
    ],
    production_stages: [
      ...FLOWS.keychain.map((name, i) => ({ id: uuid(800 + i), product_id: uuid(701), name, stage_order: i + 1 })),
      ...FLOWS.invite.map((name, i) => ({ id: uuid(820 + i), product_id: uuid(702), name, stage_order: i + 1 }))
    ],
    qr_codes: [], customers: []
  };
}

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
  const data = tables();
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
