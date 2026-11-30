const SUPABASE_URL = "https://kbgdxhshxkhuelbxlggc.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_KJDx4oVgNF6z_5SYvyI-uw_h58jlimx";

function readPersistedSession() {
  try {
    const keys = Object.keys(localStorage).filter((key) => /^sb-.+-auth-token$/.test(key));
    for (const key of keys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed?.user?.id) return parsed;
      if (parsed?.currentSession?.user?.id) return parsed.currentSession;
      if (parsed?.session?.user?.id) return parsed.session;
    }
  } catch (_) {}
  return null;
}

function offlineError() {
  return new Error("Supabase network access is unavailable while offline.");
}

let client = null;
let clientPromise = null;
const pendingAuthListeners = new Set();

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => { script.remove(); reject(new Error(`Unable to load ${src}`)); };
    document.head.appendChild(script);
  });
}

// Prefer the copy hosted with the app (created by scripts/vendor-libs.mjs); fall back to the public CDN.
async function loadSupabaseModule() {
  try {
    if (!window.supabase?.createClient) await loadScript("/vendor/supabase.umd.js");
    if (window.supabase?.createClient) return { createClient: window.supabase.createClient };
  } catch (_) {}
  return import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.115.0/+esm");
}

async function ensureSupabase() {
  if (client) return client;
  if (!navigator.onLine) throw offlineError();
  if (clientPromise) return clientPromise;
  clientPromise = (async () => {
    try {
      const mod = await loadSupabaseModule();
      client = mod.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      for (const callback of pendingAuthListeners) {
        try { client.auth.onAuthStateChange(callback); } catch (_) {}
      }
      pendingAuthListeners.clear();
      return client;
    } finally {
      clientPromise = null;
    }
  })();
  return clientPromise;
}

const auth = {
  async getSession() {
    if (!navigator.onLine) return { data: { session: readPersistedSession() }, error: null };
    try {
      const c = await ensureSupabase();
      return await c.auth.getSession();
    } catch (error) {
      const persisted = readPersistedSession();
      return persisted ? { data: { session: persisted }, error: null } : { data: { session: null }, error };
    }
  },
  async refreshSession() {
    if (!navigator.onLine) return { data: { session: readPersistedSession() }, error: null };
    const c = await ensureSupabase();
    return c.auth.refreshSession();
  },
  async getUser() {
    const result = await this.getSession();
    return { data: { user: result?.data?.session?.user || null }, error: result?.error || null };
  },
  async signOut() {
    try {
      if (client) return await client.auth.signOut();
    } catch (error) {
      return { error };
    }
    try {
      const keys = Object.keys(localStorage).filter((key) => /^sb-.+-auth-token$/.test(key));
      keys.forEach((key) => localStorage.removeItem(key));
    } catch (_) {}
    return { error: null };
  },
  async signInWithPassword(...args) { return (await ensureSupabase()).auth.signInWithPassword(...args); },
  async signUp(...args) { return (await ensureSupabase()).auth.signUp(...args); },
  async signInWithOAuth(...args) { return (await ensureSupabase()).auth.signInWithOAuth(...args); },
  async updateUser(...args) { return (await ensureSupabase()).auth.updateUser(...args); },
  onAuthStateChange(callback) {
    if (client) return client.auth.onAuthStateChange(callback);
    pendingAuthListeners.add(callback);
    return { data: { subscription: { unsubscribe() { pendingAuthListeners.delete(callback); } } } };
  }
};

export const supabase = {
  auth,
  from(...args) { if (!client) throw offlineError(); return client.from(...args); },
  rpc(...args) { if (!client) throw offlineError(); return client.rpc(...args); },
  storage: { from(...args) { if (!client) throw offlineError(); return client.storage.from(...args); } }
};

export { readPersistedSession, ensureSupabase };
