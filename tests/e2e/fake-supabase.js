/*
  Test double for @supabase/supabase-js. The end-to-end tests serve this file in place of the CDN
  module, so the real app runs in a real browser without touching a real database.
  All state lives on window.__fake and is set up by the tests.
*/
const fake = (window.__fake = window.__fake || {});
fake.tables ||= {};
fake.calls ||= [];
fake.missingRpcs ||= [];
fake.offline = Boolean(fake.offline);
fake.paymentClaims ||= {};
fake.authCalls ||= [];

const networkError = () => ({ message: "TypeError: Failed to fetch", details: "", hint: "", code: "" });
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

function matches(row, [op, col, val]) {
  const v = row[col];
  switch (op) {
    case "eq": return String(v) === String(val);
    case "neq": return String(v) !== String(val);
    case "is": return val === null ? v === null || v === undefined : v === val;
    case "notnull": return v !== null && v !== undefined;
    case "in": return (val || []).map(String).includes(String(v));
    case "gte": return v >= val;
    case "lte": return v <= val;
    case "gt": return v > val;
    case "lt": return v < val;
    default: return true;
  }
}

function makeBuilder(table) {
  const s = { table, filters: [], orders: [], limit: null, one: false, maybe: false, op: "select", payload: null, count: null };
  const add = (op) => (col, val) => { s.filters.push([op, col, val]); return b; };
  const b = {
    select(_cols, opts) { if (opts?.count) s.count = opts.count; return b; },
    insert(p) { s.op = "insert"; s.payload = p; return b; },
    update(p) { s.op = "update"; s.payload = p; return b; },
    upsert(p) { s.op = "upsert"; s.payload = p; return b; },
    delete() { s.op = "delete"; return b; },
    eq: add("eq"), neq: add("neq"), is: add("is"), in: add("in"),
    gte: add("gte"), lte: add("lte"), gt: add("gt"), lt: add("lt"),
    not(col, op, val) { if (op === "is" && val === null) s.filters.push(["notnull", col]); return b; },
    ilike() { return b; }, or() { return b; }, contains() { return b; }, match() { return b; }, range() { return b; },
    order(col, opts) { s.orders.push([col, opts?.ascending !== false]); return b; },
    limit(n) { s.limit = n; return b; },
    single() { s.one = true; return b; },
    maybeSingle() { s.maybe = true; return b; },
    then(resolve, reject) { return run().then(resolve, reject); }
  };

  async function run() {
    fake.calls.push({ kind: "from", table: s.table, op: s.op, filters: s.filters.map((f) => [...f]), payload: s.payload, limit: s.limit });
    if (fake.offline) return { data: null, error: networkError() };
    const rows = (fake.tables[s.table] ||= []);
    let out;
    if (s.op === "select") {
      out = rows.filter((r) => s.filters.every((f) => matches(r, f)));
      for (const [col, asc] of [...s.orders].reverse()) {
        out = [...out].sort((a, c) => (a[col] > c[col] ? 1 : a[col] < c[col] ? -1 : 0) * (asc ? 1 : -1));
      }
      if (s.limit != null) out = out.slice(0, s.limit);
    } else if (s.op === "update") {
      out = rows.filter((r) => s.filters.every((f) => matches(r, f)));
      out.forEach((r) => Object.assign(r, s.payload));
    } else if (s.op === "insert" || s.op === "upsert") {
      const list = Array.isArray(s.payload) ? s.payload : [s.payload];
      out = list.map((p) => ({ id: uid(), ...p }));
      rows.push(...out);
    } else if (s.op === "delete") {
      out = rows.filter((r) => s.filters.every((f) => matches(r, f)));
      fake.tables[s.table] = rows.filter((r) => !out.includes(r));
    }
    if (s.one) return out.length ? { data: out[0], error: null } : { data: null, error: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" } };
    if (s.maybe) return { data: out[0] ?? null, error: null };
    return { data: out, error: null, count: s.count ? out.length : undefined };
  }
  return b;
}

const defaultRpcs = {
  get_current_actor: (_a, f) => ({ data: { actor_type: "seller", user_id: f.session.user.id, seller_id: f.session.user.id, role: "seller" }, error: null }),
  seller_record_payment_idempotent: (args, f) => {
    const existing = f.paymentClaims[args.p_client_payment_id];
    if (existing) return { data: { payment_id: existing, deduplicated: true }, error: null };
    const payment = { id: uid(), order_id: args.p_order_id, seller_id: f.session.user.id, amount: args.p_amount, payment_type: args.p_payment_type, payment_method: args.p_payment_method, proof_status: null, created_at: new Date().toISOString() };
    (f.tables.payments ||= []).push(payment);
    f.paymentClaims[args.p_client_payment_id] = payment.id;
    return { data: { payment_id: payment.id, deduplicated: false }, error: null };
  },
  seller_record_payment: (args, f) => {
    const payment = { id: uid(), order_id: args.p_order_id, seller_id: f.session.user.id, amount: args.p_amount, payment_type: args.p_payment_type, payment_method: null, proof_status: null, created_at: new Date().toISOString() };
    (f.tables.payments ||= []).push(payment);
    return { data: { payment_id: payment.id }, error: null };
  },
  set_seller_payment_method: (args, f) => {
    const payment = (f.tables.payments || []).find((p) => p.id === args.p_payment_id);
    if (payment) payment.payment_method = args.p_payment_method;
    return { data: null, error: null };
  }
};

const client = {
  from: (table) => makeBuilder(table),
  async rpc(name, args) {
    fake.calls.push({ kind: "rpc", name, args });
    if (fake.offline) return { data: null, error: networkError() };
    if (fake.missingRpcs.includes(name)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
    const handler = fake.rpcs?.[name] || defaultRpcs[name];
    if (!handler) return { data: null, error: null };
    return handler(args || {}, fake);
  },
  auth: {
    async getSession() { return { data: { session: fake.session || null }, error: null }; },
    async refreshSession() { return { data: { session: fake.session || null }, error: null }; },
    async getUser() { return { data: { user: fake.session?.user || null }, error: null }; },
    onAuthStateChange(cb) { setTimeout(() => cb("INITIAL_SESSION", fake.session || null), 0); return { data: { subscription: { unsubscribe() {} } } }; },
    async signOut() { fake.authCalls.push("signOut"); fake.session = null; try { Object.keys(localStorage).filter((k) => /^sb-.+-auth-token$/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (_) {} return { error: null }; },
    async updateUser(attrs) { fake.authCalls.push({ updateUser: Object.keys(attrs) }); return { data: { user: fake.session?.user }, error: null }; },
    async signInWithPassword() { return { data: { session: fake.session }, error: null }; },
    async signUp() { return { data: { session: null, user: null }, error: null }; },
    async signInWithOAuth() { return { data: {}, error: null }; }
  },
  storage: {
    from: (bucket) => ({
      async createSignedUrl(path) { return { data: { signedUrl: `https://files.test/${bucket}/${path}` }, error: null }; },
      async upload(path) { fake.calls.push({ kind: "upload", bucket, path }); return { data: { path }, error: null }; },
      getPublicUrl(path) { return { data: { publicUrl: `https://files.test/${bucket}/${path}` } }; },
      async download() { return { data: new Blob(["x"]), error: null }; },
      async remove() { return { data: [], error: null }; },
      async list() { return { data: [], error: null }; }
    })
  },
  channel() { const c = { on() { return c; }, subscribe() { return c; }, unsubscribe() {} }; return c; },
  removeChannel() {}
};

export function createClient() { return client; }
export default { createClient };
