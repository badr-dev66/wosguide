import { hmacSha256Hex, timingSafeEqual } from "./crypto.js";

export const STRIPE_TOLERANCE_SEC = 300;

export function parseStripeSignature(header) {
  const out = { t: "", v1: [] };
  for (const part of String(header || "").split(",")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === "t") out.t = v;
    if (k === "v1" && v) out.v1.push(v);
  }
  return out;
}

export async function verifyStripeSignature(rawBody, header, secret, nowSec = Math.floor(Date.now() / 1000), tolerance = STRIPE_TOLERANCE_SEC) {
  if (!secret || !header) return { ok: false, reason: "missing" };
  const parsed = parseStripeSignature(header);
  if (!/^\d+$/.test(parsed.t) || !parsed.v1.length) return { ok: false, reason: "malformed" };
  const ts = Number(parsed.t);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > tolerance) return { ok: false, reason: "expired" };
  const expected = await hmacSha256Hex(secret, parsed.t + "." + rawBody);
  const match = parsed.v1.some(sig => timingSafeEqual(sig.toLowerCase(), expected.toLowerCase()));
  return match ? { ok: true } : { ok: false, reason: "mismatch" };
}

function formBody(fields) {
  return Object.entries(fields)
    .filter(([, v]) => v != null && v !== "")
    .map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(String(v)))
    .join("&");
}

export async function createCheckoutSession({ env, fetchImpl, successUrl, cancelUrl }) {
  const secret = env.STRIPE_SECRET_KEY || "";
  const paymentLink = env.STRIPE_PAYMENT_LINK_URL || "";
  if (!secret) {
    if (paymentLink && /^https:\/\/(buy\.)?stripe\.com\//.test(paymentLink)) {
      return { fallback: true, url: paymentLink };
    }
    return { error: "checkout_unavailable", status: 503 };
  }
  const fields = {
    mode: "payment",
    success_url: successUrl,
    cancel_url: cancelUrl,
    "line_items[0][quantity]": "1"
  };
  if (env.STRIPE_PRICE_ID) {
    fields["line_items[0][price]"] = env.STRIPE_PRICE_ID;
  } else {
    fields["line_items[0][price_data][currency]"] = "eur";
    fields["line_items[0][price_data][unit_amount]"] = "1500";
    fields["line_items[0][price_data][product_data][name]"] = "Founding Alliance Pass";
  }
  // This hosted Checkout Session override is deliberately opt-in. The API
  // version is request-scoped; account-wide branding and webhook versions
  // remain untouched.
  const brand = env.STRIPE_CHECKOUT_WOS_BRANDING === "1";
  async function create(branded) {
    const headers = {
      authorization: "Bearer " + secret,
      "content-type": "application/x-www-form-urlencoded"
    };
    const body = { ...fields };
    if (branded) {
      headers["Stripe-Version"] = "2026-12-16.endive";
      body["branding_settings[display_name]"] = "WOS Guide";
    }
    const res = await fetchImpl("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers,
      body: formBody(body)
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return { res, data };
  }

  let { res, data } = await create(brand);
  // A definite invalid-request rejection of the new parameter did not create
  // a session. Retry once with the legacy request to keep checkout usable.
  // Never retry ambiguous failures, unrelated errors or network failures.
  const param = data?.error?.param;
  if (brand && res.status === 400 && data?.error?.type === "invalid_request_error"
    && typeof param === "string" && (param === "branding_settings" || param.startsWith("branding_settings["))) {
    ({ res, data } = await create(false));
  }
  if (!res.ok || !data || typeof data.url !== "string") {
    if (paymentLink && /^https:\/\/(buy\.)?stripe\.com\//.test(paymentLink)) {
      return { fallback: true, url: paymentLink };
    }
    return { error: "checkout_failed", status: 502 };
  }
  return { url: data.url, id: data.id };
}
