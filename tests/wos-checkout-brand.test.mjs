// Mocked entry-point tests for the WOS-only, opt-in Stripe Checkout brand.
import test from "node:test";
import assert from "node:assert/strict";
import { createApp, memoryKV } from "../worker/src/index.js";

const sessionUrl = "https://checkout.stripe.com/c/pay/cs_test_mock";
const paymentLink = "https://buy.stripe.com/mock";
const success = () => Response.json({ url: sessionUrl, id: "cs_test_mock" });

async function checkout(env = {}, responder = success, body = {}) {
  const calls = [];
  const app = createApp({
    kv: memoryKV(),
    env: { STRIPE_SECRET_KEY: "sk_test_mock", ...env },
    fetchImpl: async (url, opts) => {
      calls.push({ url, method: opts.method, headers: new Headers(opts.headers), form: new URLSearchParams(opts.body) });
      return responder(calls.length);
    }
  });
  const result = await app.handle(new Request("https://worker.example/api/checkout", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://wosguide.org" },
    body: JSON.stringify(body)
  }));
  return { status: result.status, response: await result.json(), calls };
}

function assertContract(call) {
  assert.equal(call.url, "https://api.stripe.com/v1/checkout/sessions");
  assert.equal(call.method, "POST");
  assert.equal(call.headers.get("authorization"), "Bearer sk_test_mock");
  assert.equal(call.headers.get("content-type"), "application/x-www-form-urlencoded");
  assert.equal(call.form.get("mode"), "payment");
  assert.equal(call.form.get("line_items[0][quantity]"), "1");
  assert.equal(call.form.get("success_url"), "https://wosguide.org/?pass_session={CHECKOUT_SESSION_ID}#rally");
  assert.equal(call.form.get("cancel_url"), "https://wosguide.org/#rally");
}

function assertInlinePrice(call) {
  assert.equal(call.form.get("line_items[0][price_data][currency]"), "eur");
  assert.equal(call.form.get("line_items[0][price_data][unit_amount]"), "1500");
  assert.equal(call.form.get("line_items[0][price_data][product_data][name]"), "Founding Alliance Pass");
}

function assertUnbranded(call) {
  assertContract(call);
  assert.equal(call.form.has("branding_settings[display_name]"), false);
  assert.equal(call.headers.has("stripe-version"), false);
}

function assertBranded(call) {
  assertContract(call);
  assert.equal(call.form.get("branding_settings[display_name]"), "WOS Guide");
  assert.equal(call.headers.get("stripe-version"), "2026-12-16.endive");
}

test("default and explicit off retain the legacy checkout, ignoring client-supplied branding", async () => {
  for (const supplied of [{}, { STRIPE_CHECKOUT_WOS_BRANDING: "0" }]) {
    const { status, response, calls } = await checkout(supplied, success, { branding_settings: { display_name: "Other brand" } });
    assert.equal(status, 200);
    assert.deepEqual(response, { url: sessionUrl });
    assert.equal(calls.length, 1);
    assertUnbranded(calls[0]);
    assertInlinePrice(calls[0]);
  }
});

test("opt-in is scoped to new hosted sessions and retains the one-time €15 contract", async () => {
  const { status, response, calls } = await checkout({ STRIPE_CHECKOUT_WOS_BRANDING: "1" });
  assert.equal(status, 200);
  assert.deepEqual(response, { url: sessionUrl });
  assert.equal(calls.length, 1);
  assertBranded(calls[0]);
  assertInlinePrice(calls[0]);
});

test("configured one-time Stripe price ID still takes precedence", async () => {
  const { calls, status } = await checkout({ STRIPE_CHECKOUT_WOS_BRANDING: "1", STRIPE_PRICE_ID: "price_mock" });
  assert.equal(status, 200);
  assertBranded(calls[0]);
  assert.equal(calls[0].form.get("line_items[0][price]"), "price_mock");
  assert.equal(calls[0].form.has("line_items[0][price_data][unit_amount]"), false);
});

test("definite branding validation rejection retries exactly once using the existing request", async () => {
  for (const param of ["branding_settings", "branding_settings[display_name]"]) {
    const { status, response, calls } = await checkout({ STRIPE_CHECKOUT_WOS_BRANDING: "1" }, n =>
      n === 1 ? Response.json({ error: { type: "invalid_request_error", code: "parameter_unknown", param } }, { status: 400 }) : success());
    assert.equal(status, 200);
    assert.deepEqual(response, { url: sessionUrl });
    assert.equal(calls.length, 2);
    assertBranded(calls[0]);
    assertUnbranded(calls[1]);
    assertInlinePrice(calls[1]);
  }
});

test("unrelated validation errors are not retried; existing checkout failure remains", async () => {
  const { status, response, calls } = await checkout({ STRIPE_CHECKOUT_WOS_BRANDING: "1" }, () =>
    Response.json({ error: { type: "invalid_request_error", param: "line_items[0][price]" } }, { status: 400 }));
  assert.equal(status, 502);
  assert.deepEqual(response, { error: "checkout_failed" });
  assert.equal(calls.length, 1);
});

test("provider 500 retains configured fallback without retry; network failures aren't retried", async () => {
  const failure = await checkout({ STRIPE_CHECKOUT_WOS_BRANDING: "1", STRIPE_PAYMENT_LINK_URL: paymentLink }, () =>
    Response.json({ error: { type: "api_error" } }, { status: 500 }));
  assert.equal(failure.status, 200);
  assert.deepEqual(failure.response, { url: paymentLink });
  assert.equal(failure.calls.length, 1);

  const dropped = await checkout({ STRIPE_CHECKOUT_WOS_BRANDING: "1" }, () => { throw new Error("mock network error"); });
  assert.equal(dropped.status, 500);
  assert.deepEqual(dropped.response, { error: "server_error" });
  assert.equal(dropped.calls.length, 1);
});

test("legacy fallback remains after the single branding-rejection retry fails", async () => {
  const { status, response, calls } = await checkout({ STRIPE_CHECKOUT_WOS_BRANDING: "1", STRIPE_PAYMENT_LINK_URL: paymentLink }, n =>
    n === 1 ? Response.json({ error: { type: "invalid_request_error", param: "branding_settings" } }, { status: 400 })
      : Response.json({ error: { type: "api_error" } }, { status: 500 }));
  assert.equal(status, 200);
  assert.deepEqual(response, { url: paymentLink });
  assert.equal(calls.length, 2);
  assertUnbranded(calls[1]);
});

test("Payment Link fallback and unavailable checkout do not send any Stripe request without credentials", async () => {
  const configured = await checkout({ STRIPE_SECRET_KEY: "", STRIPE_CHECKOUT_WOS_BRANDING: "1", STRIPE_PAYMENT_LINK_URL: paymentLink });
  assert.equal(configured.status, 200);
  assert.deepEqual(configured.response, { url: paymentLink });
  assert.equal(configured.calls.length, 0);
  const unavailable = await checkout({ STRIPE_SECRET_KEY: "", STRIPE_CHECKOUT_WOS_BRANDING: "1" });
  assert.equal(unavailable.status, 503);
  assert.deepEqual(unavailable.response, { error: "checkout_unavailable" });
  assert.equal(unavailable.calls.length, 0);
});
