const te = new TextEncoder();

export const MAX_BODY = 48 * 1024;
export const MAX_ROSTER_BODY = 64 * 1024;
export const MAX_CALLUP = 2000;

export function jsonType(req) {
  const ct = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  return ct === "application/json";
}

export async function readBody(req, max = MAX_BODY) {
  const len = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(len) && len > max) return { error: "too_large" };
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.byteLength > max) return { error: "too_large" };
  return { text: new TextDecoder().decode(buf), bytes: buf };
}

export function parseJson(text) {
  try {
    const o = JSON.parse(text);
    return o && typeof o === "object" && !Array.isArray(o) ? o : null;
  } catch {
    return null;
  }
}

export function clip(s, n) {
  return String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, n);
}

export function validPassKey(k) {
  return typeof k === "string" && /^WOS-PASS-[A-Za-z0-9_-]{20,64}$/.test(k);
}

export function validRosterId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_-]{16,22}$/.test(id);
}

export function validSessionId(id) {
  return typeof id === "string" && /^cs_[A-Za-z0-9_]{8,200}$/.test(id);
}

export function validAlliance(s) {
  const t = clip(s, 32);
  return t;
}

export function sanitizeRoster(input) {
  const o = input && typeof input === "object" ? input : {};
  const memIn = Array.isArray(o.mem) ? o.mem : [];
  const mem = memIn.slice(0, 100).map(m => {
    const row = m && typeof m === "object" ? m : {};
    const heroes = Array.isArray(row.h) ? row.h : [];
    return {
      n: clip(row.n, 30),
      h: heroes.filter(h => typeof h === "string").map(h => clip(h, 40)).filter(Boolean).slice(0, 12)
    };
  }).filter(m => m.n);
  return {
    name: clip(o.name, 24) || "Roster",
    mode: o.mode === "gar" ? "gar" : "atk",
    leaders: clip(o.leaders, 1000),
    march: Math.max(1, Math.min(6, Math.round(Number(o.march) || 2))),
    mem
  };
}

export function passKeyFrom(req, body) {
  const auth = req.headers.get("authorization") || "";
  const bearer = /^Bearer\s+(\S+)/i.exec(auth);
  const header = req.headers.get("x-pass-key") || "";
  const fromBody = body && typeof body.passKey === "string" ? body.passKey : "";
  const key = (bearer && bearer[1]) || header || fromBody;
  return validPassKey(key) ? key : "";
}

export function editTokenFrom(req, body) {
  const header = req.headers.get("x-edit-token") || "";
  const fromBody = body && typeof body.editToken === "string" ? body.editToken : "";
  const t = header || fromBody;
  return typeof t === "string" && t.length >= 16 && t.length <= 128 ? t : "";
}

export function utf8Len(s) {
  return te.encode(String(s)).byteLength;
}
