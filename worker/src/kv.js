export function memoryKV() {
  const store = new Map();
  const expires = new Map();
  const alive = key => {
    const until = expires.get(key);
    if (until && Date.now() > until) {
      store.delete(key);
      expires.delete(key);
      return false;
    }
    return store.has(key);
  };
  return {
    store,
    async get(key, type) {
      if (!alive(key)) return null;
      const v = store.get(key);
      if (v == null) return null;
      if (type === "json") {
        try { return JSON.parse(v); } catch { return null; }
      }
      return v;
    },
    async put(key, value, opts) {
      store.set(key, typeof value === "string" ? value : JSON.stringify(value));
      if (opts && Number(opts.expirationTtl) > 0) expires.set(key, Date.now() + Number(opts.expirationTtl) * 1000);
      else expires.delete(key);
    },
    async list({ prefix = "" } = {}) {
      return { keys: [...store.keys()].filter(k => k.startsWith(prefix) && alive(k)).sort().map(name => ({ name })), list_complete: true };
    },
    async delete(key) {
      store.delete(key);
      expires.delete(key);
    }
  };
}

export async function kvGetJson(kv, key) {
  const v = await kv.get(key, "json");
  if (v && typeof v === "object") return v;
  const raw = await kv.get(key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function kvPutJson(kv, key, value, opts) {
  await kv.put(key, JSON.stringify(value), opts);
}
