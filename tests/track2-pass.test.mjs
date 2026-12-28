// Track 2 Founding Alliance Pass: Worker HMAC/KV/rosters/Discord plus frontend gating.
// Run: node --test --test-concurrency=1 tests/*.test.mjs
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { chromium, startSite } from "./helpers.mjs";
import { createApp, memoryKV, hmacSha256Hex, parseDiscordWebhook } from "../worker/src/index.js";

const SECRET = "whsec_test_secret_value";
const STRIPE_KEY = "sk_test_do_not_leak";
const HOOK = "https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_TOKEN";
const ENV = {
  ALLOWED_ORIGINS: "https://wosguide.org,http://127.0.0.1",
  PUBLIC_SITE: "https://wosguide.org",
  STRIPE_SECRET_KEY: STRIPE_KEY,
  STRIPE_WEBHOOK_SECRET: SECRET,
  STRIPE_PRICE_ID: ""
};

function appWith(extra = {}) {
  const kv = extra.kv || memoryKV();
  const calls = extra.calls || [];
  const fetchImpl = extra.fetchImpl || (async (url, opt) => {
    calls.push({ url: String(url), opt });
    if (String(url).startsWith("https://api.stripe.com/")) {
      return Response.json({ id: "cs_test_checkout1", url: "https://checkout.stripe.com/c/pay/cs_test_checkout1" });
    }
    if (String(url).startsWith("https://discord.com/api/webhooks/") || String(url).startsWith("https://discordapp.com/api/webhooks/")) {
      return new Response(null, { status: 204 });
    }
    throw new Error("unexpected fetch " + url);
  });
  const env = { ...ENV, ...(extra.env || {}) };
  return { kv, calls, app: createApp({ kv, env, fetchImpl }), env };
}

async function sign(body, secret = SECRET, t = Math.floor(Date.now() / 1000)) {
  const v1 = await hmacSha256Hex(secret, t + "." + body);
  return `t=${t},v1=${v1}`;
}

function req(path, { method = "GET", body, headers = {}, origin = "https://wosguide.org" } = {}) {
  const h = new Headers(headers);
  if (origin) h.set("origin", origin);
  if (body != null && !h.has("content-type")) h.set("content-type", "application/json");
  return new Request("https://worker.test" + path, {
    method,
    headers: h,
    body: body == null ? undefined : typeof body === "string" ? body : JSON.stringify(body)
  });
}

async function jsonOf(res) {
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, text, headers: res.headers };
}

async function issuePass(app, sessionId = "cs_test_paid_session") {
  const payload = JSON.stringify({
    type: "checkout.session.completed",
    data: { object: { id: sessionId, payment_status: "paid" } }
  });
  const res = await app.handle(new Request("https://worker.test/api/stripe/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": await sign(payload) },
    body: payload
  }));
  assert.equal(res.status, 200);
  const got = await jsonOf(await app.handle(req("/api/pass/from-session?session_id=" + sessionId, { origin: "" })));
  assert.equal(got.status, 200);
  return got.data.key;
}

test("Stripe webhook accepts a valid HMAC-SHA256 signature and issues a Pass", async () => {
  const { app } = appWith();
  const key = await issuePass(app);
  assert.match(key, /^WOS-PASS-[A-Za-z0-9_-]{20,64}$/);
  const verified = await jsonOf(await app.handle(req("/api/pass/verify", { method: "POST", body: { key, alliance: "WOS" } })));
  assert.equal(verified.status, 200);
  assert.equal(verified.data.active, true);
  assert.equal(verified.data.tier, "founding");
  assert.equal(verified.data.alliance, "WOS");
  assert.ok(verified.data.issuedAt);
});

test("Stripe webhook rejects a bad signature, tampered body, and expired timestamp", async () => {
  const { app } = appWith();
  const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: "cs_test_paid_session", payment_status: "paid" } } });
  const good = await sign(payload);
  const bad = await jsonOf(await app.handle(new Request("https://worker.test/api/stripe/webhook", {
    method: "POST", headers: { "stripe-signature": "t=1,v1=deadbeef" }, body: payload
  })));
  assert.equal(bad.status, 400);
  const tampered = await jsonOf(await app.handle(new Request("https://worker.test/api/stripe/webhook", {
    method: "POST", headers: { "stripe-signature": good }, body: payload.replace("paid", "unpaid")
  })));
  assert.equal(tampered.status, 400);
  const expiredSig = await sign(payload, SECRET, Math.floor(Date.now() / 1000) - 3600);
  const expired = await jsonOf(await app.handle(new Request("https://worker.test/api/stripe/webhook", {
    method: "POST", headers: { "stripe-signature": expiredSig }, body: payload
  })));
  assert.equal(expired.status, 400);
});

test("Stripe webhook replay is idempotent and unpaid sessions issue nothing", async () => {
  const { app } = appWith();
  const key1 = await issuePass(app, "cs_test_replay_session");
  const key2 = await issuePass(app, "cs_test_replay_session");
  assert.equal(key1, key2);
  const unpaid = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: "cs_test_unpaid_session", payment_status: "unpaid" } } });
  const res = await app.handle(new Request("https://worker.test/api/stripe/webhook", {
    method: "POST", headers: { "stripe-signature": await sign(unpaid) }, body: unpaid
  }));
  assert.equal(res.status, 200);
  const missing = await jsonOf(await app.handle(req("/api/pass/from-session?session_id=cs_test_unpaid_session")));
  assert.equal(missing.status, 404);
});

test("checkout creates a €15 EUR session and never returns the Stripe secret", async () => {
  const { app, calls } = appWith();
  const got = await jsonOf(await app.handle(req("/api/checkout", { method: "POST", body: {} })));
  assert.equal(got.status, 200);
  assert.equal(got.data.url, "https://checkout.stripe.com/c/pay/cs_test_checkout1");
  assert.equal(got.text.includes(STRIPE_KEY), false);
  assert.equal(calls.length, 1);
  assert.match(calls[0].opt.body, /mode=payment/);
  assert.match(calls[0].opt.body, /unit_amount%5D=1500|unit_amount]=1500|price_data%5D%5Bunit_amount%5D=1500/);
  assert.match(decodeURIComponent(calls[0].opt.body), /pass_session=\{CHECKOUT_SESSION_ID\}/);
  assert.equal(String(calls[0].opt.headers.authorization).includes(STRIPE_KEY), true);
});

test("checkout falls back to STRIPE_PAYMENT_LINK_URL when no secret is set", async () => {
  const { app } = appWith({ env: { STRIPE_SECRET_KEY: "", STRIPE_PAYMENT_LINK_URL: "https://buy.stripe.com/test_fallback" } });
  const got = await jsonOf(await app.handle(req("/api/checkout", { method: "POST", body: {} })));
  assert.equal(got.status, 200);
  assert.equal(got.data.url, "https://buy.stripe.com/test_fallback");
});

test("Pass verify rejects unknown keys and alliance mismatches", async () => {
  const { app } = appWith();
  const key = await issuePass(app, "cs_test_alliance_bind");
  const bad = await jsonOf(await app.handle(req("/api/pass/verify", { method: "POST", body: { key: "WOS-PASS-notARealKeyValue0001" } })));
  assert.equal(bad.status, 401);
  await app.handle(req("/api/pass/verify", { method: "POST", body: { key, alliance: "AAA" } }));
  const mismatch = await jsonOf(await app.handle(req("/api/pass/verify", { method: "POST", body: { key, alliance: "BBB" } })));
  assert.equal(mismatch.status, 403);
});

test("roster CRUD works and public GET never leaks editToken, pass hash, or Discord URL", async () => {
  const { app } = appWith();
  const key = await issuePass(app, "cs_test_roster_crud");
  const created = await jsonOf(await app.handle(req("/api/rosters", {
    method: "POST",
    headers: { authorization: "Bearer " + key },
    body: { roster: { name: "Bear", mode: "atk", leaders: "Kai", march: 2, mem: [{ n: "Ana", h: ["Jessie"] }] } }
  })));
  assert.equal(created.status, 200);
  assert.match(created.data.id, /^[A-Za-z0-9_-]{16,22}$/);
  assert.ok(created.data.editToken);
  assert.equal(created.data.shareUrl, "https://wosguide.org/?roster=" + created.data.id + "#rally");

  const pub = await jsonOf(await app.handle(req("/api/rosters/" + created.data.id)));
  assert.equal(pub.status, 200);
  assert.equal(pub.data.roster.mem[0].n, "Ana");
  assert.equal(pub.data.hasDiscordWebhook, false);
  assert.equal("editToken" in pub.data, false);
  assert.equal(pub.text.includes(created.data.editToken), false);
  assert.equal(pub.text.includes("passKeyHash"), false);
  assert.equal(pub.text.includes("discord.com/api/webhooks"), false);

  const wrong = await jsonOf(await app.handle(req("/api/rosters/" + created.data.id, {
    method: "PUT",
    headers: { authorization: "Bearer " + key, "x-edit-token": "wrong-token-value-000" },
    body: { roster: { name: "Nope", mem: [] } }
  })));
  assert.equal(wrong.status, 403);

  const updated = await jsonOf(await app.handle(req("/api/rosters/" + created.data.id, {
    method: "PUT",
    headers: { authorization: "Bearer " + key, "x-edit-token": created.data.editToken },
    body: { roster: { name: "Bear 2", mode: "gar", leaders: "Lena", march: 3, mem: [{ n: "Omar", h: ["Patrick"] }] } }
  })));
  assert.equal(updated.status, 200);
  const again = await jsonOf(await app.handle(req("/api/rosters/" + created.data.id)));
  assert.equal(again.data.roster.name, "Bear 2");
  assert.equal(again.data.roster.mode, "gar");

  const del = await jsonOf(await app.handle(req("/api/rosters/" + created.data.id, {
    method: "DELETE",
    headers: { authorization: "Bearer " + key, "x-edit-token": created.data.editToken },
    body: {}
  })));
  assert.equal(del.status, 200);
  const gone = await jsonOf(await app.handle(req("/api/rosters/" + created.data.id)));
  assert.equal(gone.status, 404);
});

test("Discord webhook validation blocks SSRF and non-Discord hosts", async () => {
  assert.equal(parseDiscordWebhook(HOOK), HOOK);
  assert.equal(parseDiscordWebhook("https://discordapp.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_TOKEN")?.startsWith("https://discordapp.com/"), true);
  for (const bad of [
    "http://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_TOKEN",
    "https://evil.example/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_TOKEN",
    "https://discord.com.evil.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_TOKEN",
    "https://127.0.0.1/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_TOKEN",
    "https://discord.com/api/webhooks/123/short",
    "https://user:pass@discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_TOKEN"
  ]) assert.equal(parseDiscordWebhook(bad), null, bad);
});

test("Discord webhook is stored server-side and call-up proxies without leaking the URL", async () => {
  const calls = [];
  const { app } = appWith({ calls });
  const key = await issuePass(app, "cs_test_discord_session");
  const created = await jsonOf(await app.handle(req("/api/rosters", {
    method: "POST",
    headers: { authorization: "Bearer " + key },
    body: { roster: { name: "Foundry", mem: [{ n: "Ana", h: [] }] } }
  })));
  const id = created.data.id, token = created.data.editToken;
  const blocked = await jsonOf(await app.handle(req("/api/rosters/" + id + "/discord", {
    method: "PUT",
    headers: { authorization: "Bearer " + key, "x-edit-token": token },
    body: { url: "https://example.com/steal" }
  })));
  assert.equal(blocked.status, 400);

  const saved = await jsonOf(await app.handle(req("/api/rosters/" + id + "/discord", {
    method: "PUT",
    headers: { authorization: "Bearer " + key, "x-edit-token": token },
    body: { url: HOOK }
  })));
  assert.equal(saved.status, 200);
  assert.equal(saved.data.configured, true);
  assert.equal(saved.text.includes(HOOK), false);
  assert.equal(saved.text.includes("abcdefghijklmnopqrstuvwxyz_TOKEN"), false);

  const pub = await jsonOf(await app.handle(req("/api/rosters/" + id)));
  assert.equal(pub.data.hasDiscordWebhook, true);
  assert.equal(pub.text.includes("discord.com/api/webhooks"), false);

  const sent = await jsonOf(await app.handle(req("/api/rosters/" + id + "/discord/callup", {
    method: "POST",
    headers: { authorization: "Bearer " + key, "x-edit-token": token },
    body: { content: "Foundry call-up tonight" }
  })));
  assert.equal(sent.status, 200);
  assert.equal(sent.data.delivered, true);
  assert.equal(sent.text.includes(HOOK), false);
  const discordCall = calls.find(c => c.url === HOOK);
  assert.ok(discordCall);
  assert.equal(JSON.parse(discordCall.opt.body).content, "Foundry call-up tonight");

  const removed = await jsonOf(await app.handle(req("/api/rosters/" + id + "/discord", {
    method: "DELETE",
    headers: { authorization: "Bearer " + key, "x-edit-token": token },
    body: {}
  })));
  assert.equal(removed.status, 200);
  const after = await jsonOf(await app.handle(req("/api/rosters/" + id)));
  assert.equal(after.data.hasDiscordWebhook, false);
});

test("CORS allowlist rejects unknown origins and JSON content-type is required", async () => {
  const { app } = appWith();
  const denied = await jsonOf(await app.handle(req("/api/pass/verify", {
    method: "POST", origin: "https://evil.example", body: { key: "WOS-PASS-notARealKeyValue0001" }
  })));
  assert.equal(denied.status, 403);
  const plain = await jsonOf(await app.handle(req("/api/checkout", {
    method: "POST", headers: { "content-type": "text/plain" }, body: "{}"
  })));
  assert.equal(plain.status, 415);
});

let site, browser;
before(async () => {
  site = await startSite();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  site?.server.close();
});

async function openPage(path, { api, lang } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await ctx.route(u => {
    const href = u.href;
    if (href.startsWith(site.base)) return false;
    if (api && href.startsWith(api)) return false;
    return true;
  }, r => r.abort());
  if (api) await ctx.addInitScript(base => { window.WOS_API_BASE = base; }, api);
  if (lang) await ctx.addInitScript(l => localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "", open: "2026-07-01", perfil: "f2p", stars: {}, ej: false, lang: l })), lang);
  const page = await ctx.newPage();
  const errors = [], cons = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") cons.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  await page.goto(site.base + path);
  await page.waitForSelector("html.rdy");
  return { page, ctx, errors, cons };
}

test("unconfigured API base: rally and foundry stay usable with no network or console errors", async () => {
  const hits = [];
  const { page, ctx, errors, cons } = await openPage("#rally");
  page.on("request", r => { if (!r.url().startsWith(site.base) && !r.url().startsWith("data:")) hits.push(r.url()); });
  await page.goto(site.base + "#rally");
  await page.waitForSelector("#passBox");
  assert.equal(await page.locator("#passVerify").isDisabled(), true);
  assert.equal(await page.locator("#passBuy").isDisabled(), true);
  assert.match(await page.locator("#passHint").textContent(), /not configured yet/i);
  await page.click("#rostExp");
  assert.ok(await page.locator("#rostCode").count());
  await page.goto(site.base + "#foundry");
  await page.waitForSelector("#fdCall");
  assert.equal(await page.locator("#fdCallDiscord").isHidden(), true);
  const layout = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth, rally: !!document.getElementById("passBox") }));
  assert.equal(layout.wide, false);
  await page.goto(site.base + "#rally");
  const rallyWide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(rallyWide, false);
  assert.deepEqual(errors, []);
  assert.deepEqual(cons.filter(t => !/Failed to load resource|net::ERR_/.test(t)), []);
  assert.deepEqual(hits, []);
  await ctx.close();
});

test("white-label gating: #noBrand and sheetPng keep the watermark without an active Pass", async () => {
  const { page, ctx, errors } = await openPage("#rally");
  try {
    await page.click("#noBrand");
    assert.equal(await page.locator("#noBrand").isChecked(), false);
    assert.equal(await page.locator("#brandNeed").isHidden(), false);
    assert.match(await page.locator("#brandNeed").textContent(), /Founding Alliance Pass/);
    const gated = await page.evaluate(async () => {
      const hidden = hideBrand();
      const blob = await sheetPng("Foundry", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 340"></svg>', "Plan line");
      return { hidden, active: passActive(), size: blob.size, brand: brandLine() };
    });
    assert.equal(gated.active, false);
    assert.equal(gated.hidden, false);
    assert.match(gated.brand, /wosguide\.org/);
    assert.ok(gated.size > 100);
    const src = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    assert.match(src, /hideBrand\(\)\?"":`<text[^`]*wosguide\.org/);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test("configured Pass, cloud roster share, Discord webhook, and ?roster viewer flow", async () => {
  const live = appWith({
    env: { ALLOWED_ORIGINS: new URL(site.base).origin, PUBLIC_SITE: "https://wosguide.org" }
  });
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const url = `http://127.0.0.1:${server.address().port}${req.url}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v) headers.set(k, Array.isArray(v) ? v.join(",") : String(v));
    const request = new Request(url, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body });
    const response = await live.app.handle(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const api = `http://127.0.0.1:${server.address().port}`;
  const key = await issuePass(live.app, "cs_test_browser_session");

  const leader = await openPage("#rally", { api });
  let viewer;
  try {
  await leader.page.fill("#passKey", key);
  await leader.page.fill("#passAlly", "WOS");
  await leader.page.click("#passVerify");
  await leader.page.waitForFunction(() => /Pass active/.test(document.getElementById("passMsg").textContent));
  await leader.page.click("#noBrand");
  assert.equal(await leader.page.locator("#noBrand").isChecked(), true);
  const branded = await leader.page.evaluate(() => ({ hidden: hideBrand(), brand: brandLine() }));
  const marked = await leader.page.evaluate(async () => {
    const blob = await sheetPng("Foundry", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 340"></svg>', "Plan line");
    return blob.size;
  });
  assert.ok(marked > 100);
  assert.equal(branded.hidden, true);
  assert.equal(branded.brand, "");

  await leader.page.click("#cloudSave");
  await leader.page.waitForFunction(() => /saved/i.test(document.getElementById("cloudMsg").textContent));
  const cloud = await leader.page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.cloud")));
  assert.match(cloud.id, /^[A-Za-z0-9_-]{16,22}$/);
  assert.ok(cloud.editToken);
  assert.equal(cloud.shareUrl.includes("?roster=" + cloud.id), true);

  await leader.page.goto(site.base + "#foundry");
  await leader.page.waitForSelector("#discordUrl");
  await leader.page.fill("#discordUrl", HOOK);
  await leader.page.click("#discordSave");
  await leader.page.waitForFunction(() => /Webhook saved/.test(document.getElementById("discordMsg").textContent));
  assert.equal(await leader.page.inputValue("#discordUrl"), "");
  const stored = await leader.page.evaluate(() => JSON.stringify(localStorage));
  assert.equal(stored.includes("discord.com/api/webhooks"), false);
  assert.equal(stored.includes("abcdefghijklmnopqrstuvwxyz_TOKEN"), false);
  const backup = await leader.page.evaluate(() => bkCode());
  assert.equal(backup.includes("discord.com/api/webhooks"), false);
  assert.equal(backup.includes(HOOK), false);

  await leader.page.fill("#fdCallDay", "2026-12-27");
  await leader.page.fill("#fdCallTime", "14:00");
  await leader.page.fill("#fdCallTeam", "Legion 1");
  await leader.page.fill("#fdCallStarters", "Ana, Omar");
  await leader.page.waitForFunction(() => !document.getElementById("fdCallDiscord").hidden);
  await leader.page.click("#fdCallDiscord");
  await leader.page.waitForFunction(() => /Sent to Discord/.test(document.getElementById("fdCallStatus").textContent));

  viewer = await openPage("?roster=" + cloud.id + "#rally", { api });
  await viewer.page.waitForFunction(() => /read-only|Shared roster/.test(document.getElementById("shareView").textContent || ""));
  assert.match(await viewer.page.locator("#shareView").textContent(), /read-only/);
  assert.deepEqual(leader.errors, []);
  assert.deepEqual(viewer.errors, []);
  } finally {
    await leader.ctx.close();
    await viewer?.ctx.close();
    server.close();
  }
});

test("i18n Pass copy is present in EN, ES and TR", async () => {
  for (const [lang, title] of [["en", "Founding Alliance Pass"], ["es", "Pase de Alianza Fundadora"], ["tr", "Kurucu İttifak Kartı"]]) {
    const { page, ctx } = await openPage("#rally", { lang });
    assert.equal((await page.locator("#passTitle").textContent()).trim(), title);
    await ctx.close();
  }
});
