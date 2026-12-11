// Run with:  node --test tests/
// Exercises the Worker's account-deletion and Android asset-links routes against a mocked Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";

const USER_ID = "11111111-2222-4333-8444-555555555555";
const MEMBER_ID = "99999999-8888-4777-8666-555555555555";
const BASE = "https://example.supabase.co";

function makeEnv(extra = {}) {
  return {
    SUPABASE_URL: BASE,
    SUPABASE_SECRET_KEY: "service-key",
    ENABLE_ACCOUNT_DELETION: "true",
    ASSETS: { fetch: async () => new Response("asset", { status: 200 }) },
    ...extra
  };
}

function request(path, { method = "POST", token = "good-token", body = { confirm: "DELETE" } } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request(`https://ordeli.test${path}`, { method, headers, body: method === "POST" ? JSON.stringify(body) : undefined });
}

// Installs a fake fetch that records every upstream call and answers from `handlers`.
function mockUpstream(overrides = {}) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || "GET";
    calls.push({ url: String(url), method, headers: init.headers || {}, body: init.body });
    const key = `${method} ${String(url).replace(BASE, "")}`;
    for (const [pattern, handler] of Object.entries({ ...defaults, ...overrides })) {
      if (key.startsWith(pattern)) return handler(init);
    }
    return new Response("{}", { status: 404 });
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

const removedPayload = {
  payment_proofs: ["incoming/abc/proof1.jpg", "../escape.jpg", "seller/p2.png"],
  production_proofs: ["stage/one.jpg"],
  product_images: [],
  shop_logos: ["logo.png"],
  member_user_ids: [MEMBER_ID, USER_ID]
};

const defaults = {
  "GET /auth/v1/user": (init) => String(init.headers?.Authorization).includes("good-token")
    ? Response.json({ id: USER_ID, email: "seller@example.com" })
    : new Response("{}", { status: 401 }),
  "POST /rest/v1/rpc/delete_seller_account_data": () => Response.json(removedPayload),
  "DELETE /auth/v1/admin/users/": () => new Response("{}", { status: 200 }),
  "DELETE /storage/v1/object/": () => Response.json([])
};

test("deletion stays disabled until the flag is set", async () => {
  const up = mockUpstream();
  try {
    const response = await worker.fetch(request("/api/delete-account"), makeEnv({ ENABLE_ACCOUNT_DELETION: "" }));
    assert.equal(response.status, 501);
    assert.equal((await response.json()).code, "disabled");
    assert.equal(up.calls.length, 0);
  } finally { up.restore(); }
});

test("only POST is accepted", async () => {
  const response = await worker.fetch(request("/api/delete-account", { method: "GET" }), makeEnv());
  assert.equal(response.status, 405);
});

test("requires a bearer token and the DELETE confirmation", async () => {
  const up = mockUpstream();
  try {
    assert.equal((await worker.fetch(request("/api/delete-account", { token: "" }), makeEnv())).status, 401);
    assert.equal((await worker.fetch(request("/api/delete-account", { body: { confirm: "yes" } }), makeEnv())).status, 400);
    assert.equal(up.calls.length, 0);
  } finally { up.restore(); }
});

test("rejects an invalid or expired token without deleting anything", async () => {
  const up = mockUpstream();
  try {
    const response = await worker.fetch(request("/api/delete-account", { token: "bad-token" }), makeEnv());
    assert.equal(response.status, 401);
    assert.ok(!up.calls.some((c) => c.method === "DELETE" || c.url.includes("/rpc/")));
  } finally { up.restore(); }
});

test("happy path deletes data, logins and files, using ONLY the verified user id", async () => {
  const up = mockUpstream();
  try {
    const response = await worker.fetch(
      request("/api/delete-account", { body: { confirm: "DELETE", userId: "00000000-0000-4000-8000-000000000000", p_seller_id: "evil" } }),
      makeEnv()
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.ok, true);
    assert.equal(result.storageFailures, 0);

    const rpc = up.calls.find((c) => c.url.includes("/rpc/delete_seller_account_data"));
    assert.deepEqual(JSON.parse(rpc.body), { p_seller_id: USER_ID });

    const adminDeletes = up.calls.filter((c) => c.method === "DELETE" && c.url.includes("/auth/v1/admin/users/")).map((c) => c.url.split("/").pop());
    assert.deepEqual(adminDeletes, [MEMBER_ID, USER_ID]); // team login first, owner last, owner never twice

    const order = up.calls.map((c) => (c.url.includes("/rpc/") ? "rpc" : c.url.includes("/admin/users/") ? "auth" : c.url.includes("/storage/") ? "storage" : "user"));
    assert.ok(order.indexOf("rpc") < order.indexOf("auth") && order.indexOf("auth") < order.indexOf("storage"));

    const storage = up.calls.filter((c) => c.url.includes("/storage/v1/object/"));
    const proofCall = storage.find((c) => c.url.endsWith("/payment-proofs"));
    assert.deepEqual(JSON.parse(proofCall.body).prefixes, ["incoming/abc/proof1.jpg", "seller/p2.png"]); // traversal path filtered out
    assert.ok(storage.some((c) => c.url.endsWith("/shop-logos")));
    assert.ok(!storage.some((c) => c.url.endsWith("/product-images"))); // nothing to delete
  } finally { up.restore(); }
});

test("a failed database step changes nothing else", async () => {
  const up = mockUpstream({ "POST /rest/v1/rpc/delete_seller_account_data": () => Response.json({ code: "23503", message: "fk" }, { status: 409 }) });
  try {
    const response = await worker.fetch(request("/api/delete-account"), makeEnv());
    assert.equal(response.status, 500);
    assert.equal((await response.json()).code, "failed");
    assert.ok(!up.calls.some((c) => c.method === "DELETE"), "no sign-in record or file may be deleted");
  } finally { up.restore(); }
});

test("reports clearly when the SQL upgrade has not been run", async () => {
  const up = mockUpstream({ "POST /rest/v1/rpc/delete_seller_account_data": () => Response.json({ code: "PGRST202", message: "not found" }, { status: 404 }) });
  try {
    const response = await worker.fetch(request("/api/delete-account"), makeEnv());
    assert.equal(response.status, 501);
    assert.equal((await response.json()).code, "not_installed");
    assert.ok(!up.calls.some((c) => c.method === "DELETE"));
  } finally { up.restore(); }
});

test("is safe to retry: no shop data left still removes the sign-in record", async () => {
  const up = mockUpstream({ "POST /rest/v1/rpc/delete_seller_account_data": () => Response.json({ code: "P0002", message: "Seller not found." }, { status: 400 }) });
  try {
    const response = await worker.fetch(request("/api/delete-account"), makeEnv());
    assert.equal(response.status, 200);
    const adminDeletes = up.calls.filter((c) => c.method === "DELETE" && c.url.includes("/admin/users/"));
    assert.equal(adminDeletes.length, 1);
    assert.ok(adminDeletes[0].url.endsWith(USER_ID));
  } finally { up.restore(); }
});

test("tells the user when only the sign-in record is left behind", async () => {
  const up = mockUpstream({ "DELETE /auth/v1/admin/users/": (init) => new Response("{}", { status: 500 }) });
  try {
    const response = await worker.fetch(request("/api/delete-account"), makeEnv());
    assert.equal(response.status, 502);
    assert.equal((await response.json()).code, "partial");
  } finally { up.restore(); }
});

test("assetlinks.json is built from variables and ignores malformed fingerprints", async () => {
  const unconfigured = await worker.fetch(new Request("https://ordeli.test/.well-known/assetlinks.json"), makeEnv());
  assert.equal(unconfigured.status, 404);

  const good = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, "0").toUpperCase()).join(":");
  const env = makeEnv({ ANDROID_PACKAGE_NAME: "com.example.ordeli", ANDROID_SHA256_FINGERPRINTS: `${good.toLowerCase()}, not-a-fingerprint` });
  const response = await worker.fetch(new Request("https://ordeli.test/.well-known/assetlinks.json"), env);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /application\/json/);
  const body = await response.json();
  assert.equal(body[0].target.package_name, "com.example.ordeli");
  assert.deepEqual(body[0].target.sha256_cert_fingerprints, [good]);
  assert.deepEqual(body[0].relation, ["delegate_permission/common.handle_all_urls"]);
});

// ---------------------------------------------------------------------------------------------
// Push notifications: the name people see, and the contact address push services receive
// ---------------------------------------------------------------------------------------------

async function makePushFixtures() {
  const vapid = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", vapid.privateKey);
  const toB64Url = (bytes) => Buffer.from(bytes).toString("base64url");
  const fromB64Url = (text) => new Uint8Array(Buffer.from(text, "base64url"));
  const publicRaw = new Uint8Array([4, ...fromB64Url(jwk.x), ...fromB64Url(jwk.y)]);
  const device = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const devicePublic = new Uint8Array(await crypto.subtle.exportKey("raw", device.publicKey));
  return {
    vapidPublic: toB64Url(publicRaw),
    vapidPrivate: jwk.d,
    subscription: { id: "sub-1", endpoint: "https://push.example.test/send/abc", p256dh: toB64Url(devicePublic), auth_key: toB64Url(crypto.getRandomValues(new Uint8Array(16))) },
    fromB64Url
  };
}

async function sendPush(extraEnv = {}, body = { seller_id: USER_ID, body: "Payment received" }) {
  const fixtures = await makePushFixtures();
  const captured = { push: null, payloadWasEncrypted: false };
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.startsWith(`${BASE}/rest/v1/push_subscriptions`) && (init.method || "GET") === "GET") return Response.json([fixtures.subscription]);
    if (target === fixtures.subscription.endpoint) { captured.push = { headers: init.headers, bytes: init.body?.length }; return new Response("", { status: 201 }); }
    return new Response("{}", { status: 404 });
  };
  try {
    const env = makeEnv({ VAPID_PUBLIC_KEY: fixtures.vapidPublic, VAPID_PRIVATE_KEY: fixtures.vapidPrivate, PUSH_TRIGGER_SECRET: "s3cret", ...extraEnv });
    const request = new Request("https://ordelook.test/api/send-push", { method: "POST", headers: { "Content-Type": "application/json", "x-ordeli-push-secret": "s3cret" }, body: JSON.stringify(body) });
    const response = await worker.fetch(request, env);
    return { response, captured, fromB64Url: fixtures.fromB64Url };
  } finally { globalThis.fetch = original; }
}

function vapidClaims(authorization, fromB64Url) {
  const token = /t=([^,]+)/.exec(authorization)[1];
  return JSON.parse(Buffer.from(fromB64Url(token.split(".")[1])).toString("utf8"));
}

test("push notifications go out with the new contact address by default", async () => {
  const { response, captured, fromB64Url } = await sendPush();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { sent: 1, stale_removed: 0, total: 1 });
  assert.ok(captured.push, "the push reached the push service");
  assert.ok(captured.push.bytes > 0, "the message is encrypted");
  const claims = vapidClaims(captured.push.headers.Authorization, fromB64Url);
  assert.equal(claims.sub, "mailto:support@ordelook.com");
  assert.equal(claims.aud, "https://push.example.test");
});

test("the push contact address can be set, and a bad value falls back safely", async () => {
  let result = await sendPush({ VAPID_SUBJECT: "mailto:help@ordelook.app" });
  assert.equal(vapidClaims(result.captured.push.headers.Authorization, result.fromB64Url).sub, "mailto:help@ordelook.app");
  result = await sendPush({ VAPID_SUBJECT: "https://ordelook.app/contact" });
  assert.equal(vapidClaims(result.captured.push.headers.Authorization, result.fromB64Url).sub, "https://ordelook.app/contact");
  result = await sendPush({ VAPID_SUBJECT: "not an address" });
  assert.equal(vapidClaims(result.captured.push.headers.Authorization, result.fromB64Url).sub, "mailto:support@ordelook.com");
});

test("push notifications still require the shared secret the database sends", async () => {
  const request = new Request("https://ordelook.test/api/send-push", { method: "POST", headers: { "Content-Type": "application/json", "x-ordeli-push-secret": "wrong" }, body: JSON.stringify({ seller_id: USER_ID, body: "x" }) });
  const response = await worker.fetch(request, makeEnv({ PUSH_TRIGGER_SECRET: "s3cret" }));
  assert.equal(response.status, 401);
});
