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
