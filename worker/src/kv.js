export function memoryKV() {
  const store = new Map();
  return {
    store,
    async get(key, type) {
      const v = store.get(key);
      if (v == null) return null;
      if (type === "json") {
        try { return JSON.parse(v); } catch { return null; }
      }
      return v;
    },
    async put(key, value) {
      store.set(key, typeof value === "string" ? value : JSON.stringify(value));
    },
    async delete(key) {
      store.delete(key);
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

export async function kvPutJson(kv, key, value) {
  await kv.put(key, JSON.stringify(value));
}
