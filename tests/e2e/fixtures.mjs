// Shared data for the end-to-end tests.
export const USER_ID = "11111111-1111-4111-8111-111111111111";
export const SELLER = {
  id: USER_ID, email: "maria@kulay.ph", login_method: "email", google_id: null,
  shop_name: "Kulay Crafts", shop_address: "Quezon City, Metro Manila",
  shop_logo_path: null, shop_latitude: null, shop_longitude: null
};
export const SESSION = { access_token: "test-token", refresh_token: "r", expires_at: 4102444800, user: { id: USER_ID, email: SELLER.email } };

const WORKFLOW = [{ stage_order: 1, name: "Design" }, { stage_order: 2, name: "Printing" }, { stage_order: 3, name: "Packing" }];
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// A unfinished order (no stage logs yet) so it counts as an open production task.
export function makeOrder(n, { paid = 0, price = 180, qty = 2, createdHoursAgo } = {}) {
  const id = uuid(n);
  const item = { id: uuid(10000 + n), order_id: id, seller_id: USER_ID, product_name: "Custom Mug", quantity: qty, unit_price: price, total_price: price * qty, workflow_snapshot: WORKFLOW, cancelled_at: null, stage_logs: [], qr_code_id: null, created_at: hoursAgo(createdHoursAgo ?? n) };
  const order = {
    id, seller_id: USER_ID, order_number: 1000 + n, customer_id: uuid(20000 + n), created_at: hoursAgo(createdHoursAgo ?? n),
    cancelled_at: null, handed_over_at: null, event_id: null, fulfillment_type: "not_selected", pickup_status: "not_scheduled",
    customers: { id: uuid(20000 + n), name: `Customer ${n}`, phone: `0917${String(1000000 + n)}` },
    events: null, order_items: [item]
  };
  const payments = paid > 0 ? [{ id: uuid(30000 + n), order_id: id, seller_id: USER_ID, amount: paid, payment_type: "downpayment", payment_method: "cash", proof_status: null, created_at: hoursAgo(n) }] : [];
  return { order, item, payments };
}

export function buildTables({ orderCount = 3, paid = 100 } = {}) {
  const orders = [], items = [], payments = [];
  for (let n = 1; n <= orderCount; n += 1) {
    const made = makeOrder(n, { paid });
    orders.push(made.order); items.push(made.item); payments.push(...made.payments);
  }
  return { sellers: [{ ...SELLER }], production_members: [], orders, order_items: items, payments, events: [], sms_update_drafts: [], qr_codes: [], customers: [] };
}

// ---- A believable shop used for screenshots and visual checks ----
const hoursAgoShow = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const daysAheadShow = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const uuidShow = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const SHOWCASE_FLOWS = {
  mug: ["Design & layout", "Printing", "Quality check", "Packing"],
  keychain: ["Design", "Laser cutting", "Assembly", "Quality check", "Packing"],
  invite: ["Design draft", "Customer approval", "Printing", "Cutting & finishing", "Packing"],
  sticker: ["Design", "Printing", "Cutting", "Packing"],
  shirt: ["Design", "Printing", "Pressing", "Packing"],
  tote: ["Design", "Printing", "Packing"]
};
const snapshot = (key) => SHOWCASE_FLOWS[key].map((name, i) => ({ stage_order: i + 1, name }));
const logs = (n, orderId) => Array.from({ length: n }, (_, k) => ({ id: `${orderId}-l${k}`, stage_order: k + 1, action: "finished", occurred_at: hoursAgoShow(20 - k * 3) }));

export const SHOWCASE_EVENT_ID = uuidShow(900);
const SHOWCASE_ORDERS = [
  { n: 1051, name: "Angela Reyes", product: "Custom Mug", flow: "mug", qty: 4, price: 180, done: 1, paid: 300, age: 5 },
  { n: 1050, name: "Jomar Santos", product: "Acrylic Keychain", flow: "keychain", qty: 20, price: 45, done: 2, paid: 450, proof: "pending_verification", age: 9 },
  { n: 1049, name: "Bea Villanueva", product: "Wedding Invitations", flow: "invite", qty: 100, price: 38, done: 3, paid: 1900, age: 26 },
  { n: 1048, name: "Carlo Mendoza", product: "Sticker Pack", flow: "sticker", qty: 10, price: 95, done: 4, paid: 950, event: true, age: 30 },
  { n: 1047, name: "Liza Tan", product: "Custom T-Shirt", flow: "shirt", qty: 3, price: 350, done: 4, paid: 1050, event: true, age: 48 },
  { n: 1046, name: "Ramon Cruz", product: "Tote Bag", flow: "tote", qty: 6, price: 220, done: 0, paid: 660, age: 52 },
  { n: 1045, name: "Joy Navarro", product: "Custom Mug", flow: "mug", qty: 2, price: 180, done: 2, paid: 360, age: 60 }
];

export function buildShowcaseTables() {
  const orders = [], order_items = [], payments = [];
  SHOWCASE_ORDERS.forEach((o, index) => {
    const id = uuidShow(100 + index);
    const itemId = uuidShow(200 + index);
    const item = { id: itemId, order_id: id, seller_id: USER_ID, product_name: o.product, quantity: o.qty, unit_price: o.price, total_price: o.qty * o.price, workflow_snapshot: snapshot(o.flow), cancelled_at: null, stage_logs: logs(o.done, itemId), qr_code_id: uuidShow(300 + index), created_at: hoursAgoShow(o.age) };
    orders.push({ id, seller_id: USER_ID, order_number: o.n, customer_id: uuidShow(400 + index), created_at: hoursAgoShow(o.age), cancelled_at: null, handed_over_at: null, event_id: o.event ? SHOWCASE_EVENT_ID : null, fulfillment_type: o.event ? "location" : "not_selected", pickup_status: o.event ? "scheduled" : "not_scheduled", customers: { id: uuidShow(400 + index), name: o.name, phone: `0917${String(1230000 + o.n)}` }, events: null, order_items: [item] });
    order_items.push(item);
    payments.push({ id: uuidShow(500 + index), order_id: id, seller_id: USER_ID, amount: o.paid, payment_type: "downpayment", payment_method: index % 2 ? "digital_wallet" : "cash", proof_status: o.proof || null, created_at: hoursAgoShow(o.age - 1) });
  });
  return {
    sellers: [{ ...SELLER, shop_latitude: 14.6501, shop_longitude: 121.0501 }],
    production_members: [], orders, order_items, payments,
    events: [{ id: SHOWCASE_EVENT_ID, seller_id: USER_ID, name: "Weekend Bazaar Pickup", location: "Maginhawa St., Quezon City", event_date: daysAheadShow(3), start_time: "10:00", end_time: "16:00", status: "upcoming" }],
    sms_update_drafts: [
      { id: uuidShow(600), seller_id: USER_ID, order_id: uuidShow(103), status: "pending", message_text: "Hi Carlo! Your Sticker Pack order is ready for pickup.", created_at: hoursAgoShow(1), orders: { order_number: 1048, customers: { name: "Carlo Mendoza", phone: "09171231048" } } },
      { id: uuidShow(601), seller_id: USER_ID, order_id: uuidShow(104), status: "pending", message_text: "Hi Liza! Your T-Shirt order is ready for pickup.", created_at: hoursAgoShow(2), orders: { order_number: 1047, customers: { name: "Liza Tan", phone: "09171231047" } } }
    ],
    products: [
      { id: uuidShow(700), seller_id: USER_ID, name: "Custom Mug", default_price: 180, image_path: null, customer_cancellable_until_stage: null, is_active: true },
      { id: uuidShow(701), seller_id: USER_ID, name: "Acrylic Keychain", default_price: 45, image_path: null, customer_cancellable_until_stage: null, is_active: true },
      { id: uuidShow(702), seller_id: USER_ID, name: "Wedding Invitations", default_price: 38, image_path: null, customer_cancellable_until_stage: null, is_active: true }
    ],
    production_stages: [
      ...SHOWCASE_FLOWS.keychain.map((name, i) => ({ id: uuidShow(800 + i), product_id: uuidShow(701), name, stage_order: i + 1 })),
      ...SHOWCASE_FLOWS.invite.map((name, i) => ({ id: uuidShow(820 + i), product_id: uuidShow(702), name, stage_order: i + 1 }))
    ],
    qr_codes: [], customers: []
  };
}

