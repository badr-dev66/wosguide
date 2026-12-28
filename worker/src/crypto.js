const te = new TextEncoder();

export function bytesToHex(buf) {
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex) {
  const s = String(hex || "");
  if (s.length % 2 || /[^0-9a-f]/i.test(s)) return null;
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function b64url(bytes) {
  let bin = "";
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (const b of u8) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function randomBytes(n) {
  const out = new Uint8Array(n);
  crypto.getRandomValues(out);
  return out;
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", te.encode(String(text)));
  return bytesToHex(digest);
}

export async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    te.encode(String(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, te.encode(String(message)));
  return bytesToHex(sig);
}

// Constant-time equality. Length differences still walk the longer buffer.
export function timingSafeEqual(a, b) {
  const aa = typeof a === "string" ? te.encode(a) : a instanceof Uint8Array ? a : new Uint8Array(a || []);
  const bb = typeof b === "string" ? te.encode(b) : b instanceof Uint8Array ? b : new Uint8Array(b || []);
  const len = Math.max(aa.length, bb.length);
  let diff = aa.length ^ bb.length;
  for (let i = 0; i < len; i++) diff |= (aa[i] || 0) ^ (bb[i] || 0);
  return diff === 0;
}

export async function timingSafeEqualSecret(a, b) {
  const [ha, hb] = await Promise.all([sha256Hex(String(a ?? "")), sha256Hex(String(b ?? ""))]);
  return timingSafeEqual(ha, hb);
}

export function newPassKey() {
  return "WOS-PASS-" + b64url(randomBytes(24));
}

export function newRosterId() {
  return b64url(randomBytes(16)); // 22 chars
}

export function newEditToken() {
  return b64url(randomBytes(24));
}
