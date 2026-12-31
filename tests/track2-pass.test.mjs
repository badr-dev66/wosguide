// Track 2 Founding Alliance Pass: Worker HMAC/KV/rosters/Discord plus frontend gating.
// Run: node --test --test-concurrency=1 tests/*.test.mjs
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { chromium, startSite } from "./helpers.mjs";
import worker, { createApp, memoryKV, hmacSha256Hex, parseDiscordWebhook } from "../worker/src/index.js";
import { sanitizeRoster } from "../worker/src/validate.js";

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

function paidSession(sessionId, extra = {}) {
  return {
    id: sessionId,
    payment_status: "paid",
    mode: "payment",
    currency: "eur",
    amount_total: 1500,
    ...extra
  };
}

async function postWebhook(app, object) {
  const payload = JSON.stringify({ type: "checkout.session.completed", data: { object } });
  return app.handle(new Request("https://worker.test/api/stripe/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": await sign(payload) },
    body: payload
  }));
}

async function issuePass(app, sessionId = "cs_test_paid_session") {
  const res = await postWebhook(app, paidSession(sessionId));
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
  const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: paidSession("cs_test_paid_session") } });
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
  const { app, kv } = appWith();
  assert.equal((await postWebhook(app, paidSession("cs_test_replay_session"))).status, 200);
  const first = await kv.get("session:cs_test_replay_session", "json");
  assert.equal((await postWebhook(app, paidSession("cs_test_replay_session"))).status, 200);
  const second = await kv.get("session:cs_test_replay_session", "json");
  assert.equal(first.passKey, second.passKey);
  const claimed = await jsonOf(await app.handle(req("/api/pass/from-session?session_id=cs_test_replay_session", { origin: "" })));
  assert.equal(claimed.status, 200);
  assert.equal(claimed.data.key, first.passKey);
  const unpaid = await postWebhook(app, paidSession("cs_test_unpaid_session", { payment_status: "unpaid" }));
  assert.equal(unpaid.status, 200);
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

test("default API base points at the live Pass Worker", async () => {
  const { page, ctx, errors } = await openPage("#rally");
  await page.waitForSelector("#passBox");
  assert.equal(await page.locator('meta[name="wos-api-base"]').getAttribute("content"), "https://wosguide-pass.badrboutrika.workers.dev");
  assert.equal(await page.locator("#passBuy").isDisabled(), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("unconfigured API base: rally and foundry stay usable with no network or console errors", async () => {
  const hits = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(site.base), r => r.abort());
  await ctx.route(u => {
    if (!u.href.startsWith(site.base)) return false;
    return u.pathname === "/" || u.pathname === "/index.html";
  }, async route => {
    const res = await route.fetch();
    const body = (await res.text()).replace('content="https://wosguide-pass.badrboutrika.workers.dev"', 'content=""');
    await route.fulfill({ response: res, body });
  });
  const page = await ctx.newPage();
  const errors = [], cons = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") cons.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  await page.goto(site.base + "#rally");
  await page.waitForSelector("html.rdy");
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

test("hiding the 'Made with' line is free and off by default; plan pictures keep the site name without a Pass", async () => {
  const { page, ctx, errors } = await openPage("#rally");
  try {
    assert.equal(await page.locator("#noBrand").isChecked(), false);
    assert.match(await page.evaluate(() => brandLine()), /Made with WOS Guide/);
    await page.click("#noBrand");
    await page.reload();
    await page.waitForSelector("html.rdy");
    assert.equal(await page.locator("#noBrand").isChecked(), true);
    const gated = await page.evaluate(async () => {
      const hidden = hideBrand();
      const blob = await sheetPng("Foundry", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 340"></svg>', "Plan line");
      return { hidden, active: passActive(), size: blob.size, brand: brandLine() };
    });
    assert.equal(gated.active, false);
    assert.equal(gated.hidden, false);
    assert.equal(gated.brand, "");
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
  const cloudMap = await leader.page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.cloud")));
  const cloud = Object.values(cloudMap).find(x => x && x.id);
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
  assert.equal(backup.includes(key), false);
  assert.equal(backup.includes(cloud.editToken), false);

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

test("the Pass text matches what the Worker saves: Rally roster yes, Foundry and Canyon data no", async () => {
  const row = { n: "Ana", l: 0, p: 100, a: 3, c: 0 };
  const kept = sanitizeRoster({ name: "A", mode: "gar", leaders: "Lena", march: 3, mem: [{ n: "Ana", h: ["Patrick"] }],
    fs: [row], cs: [row], fg: { as: { Ana: 1 } }, cc: { as: { Ana: 1 } }, at: { f: [{ d: "2026-12-27", m: [["Ana", 1]] }], c: [] } });
  assert.deepEqual(kept, { name: "A", mode: "gar", leaders: "Lena", march: 3, mem: [{ n: "Ana", h: ["Patrick"] }] });
  for (const [lang, not, stay] of [["en", /Foundry and Canyon sign-ups, plans and attendance are not saved online/, /Foundry and Canyon sign-ups, plans and attendance stay on this phone/],
    ["es", /asistencia de Foundry y Canyon no se guardan en línea/, /asistencia de Foundry y Canyon se quedan en este móvil/],
    ["tr", /Foundry ve Canyon .* çevrimiçi kaydedilmez/, /Foundry ve Canyon .* bu telefonda kalır/]]) {
    const { page, ctx } = await openPage("#rally", { lang });
    assert.match(await page.locator("#passHint").textContent(), not);
    assert.match(await page.locator("#cloudHint").textContent(), stay);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await ctx.close();
  }
});

async function serveApp(live) {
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
  return { server, api: `http://127.0.0.1:${server.address().port}` };
}

test("fix 1: ?roster= loads a transient view and does not overwrite the local roster", async () => {
  const live = appWith({ env: { ALLOWED_ORIGINS: new URL(site.base).origin } });
  const { server, api } = await serveApp(live);
  const key = await issuePass(live.app, "cs_test_share_view");
  const created = await jsonOf(await live.app.handle(req("/api/rosters", {
    method: "POST", origin: "", headers: { authorization: "Bearer " + key },
    body: { roster: { name: "SharedBear", mode: "atk", leaders: "Kai", march: 2, mem: [{ n: "SharedAna", h: ["Jessie"] }] } }
  })));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await ctx.route(u => !(u.href.startsWith(site.base) || u.href.startsWith(api)), r => r.abort());
  await ctx.addInitScript(base => { window.WOS_API_BASE = base; }, api);
  await ctx.addInitScript(() => {
    localStorage.setItem("wosguia.snow", "0");
    localStorage.setItem("wosguia.rosters", JSON.stringify({ cur: 0, list: [{ name: "Mine", mode: "atk", leaders: "Lena", march: 2, mem: [{ n: "LocalOmar", h: ["Jasser"] }] }] }));
  });
  const page = await ctx.newPage();
  try {
    await page.goto(site.base + "?roster=" + created.data.id + "#rally");
    await page.waitForFunction(() => /read-only|Shared roster/.test(document.getElementById("shareView").textContent || ""));
    assert.match(await page.locator("#mList").innerText(), /SharedAna/);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.rosters")));
    assert.equal(saved.list[0].mem[0].n, "LocalOmar");
    assert.equal(await page.locator("#shareImport").isHidden(), false);
    await page.click("#shareImport");
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.rosters")));
    assert.equal(after.list[0].mem[0].n, "LocalOmar");
    assert.equal(after.list.some(r => r.mem.some(m => m.n === "SharedAna")), true);
  } finally {
    await ctx.close();
    server.close();
  }
});

test("fix 2: pending pass_session stays in the URL and retries until the webhook writes the key", async () => {
  const live = appWith({ env: { ALLOWED_ORIGINS: new URL(site.base).origin } });
  const { server, api } = await serveApp(live);
  const pageCtx = await openPage("?pass_session=cs_test_pending_retry#rally", { api });
  try {
    await pageCtx.page.waitForFunction(() => /Activating Pass/.test(document.getElementById("passMsg").textContent || ""));
    assert.match(pageCtx.page.url(), /pass_session=cs_test_pending_retry/);
    assert.equal((await postWebhook(live.app, paidSession("cs_test_pending_retry"))).status, 200);
    await pageCtx.page.waitForFunction(() => /Pass active/.test(document.getElementById("passMsg").textContent || ""), null, { timeout: 10000 });
    assert.equal(pageCtx.page.url().includes("pass_session="), false);
  } finally {
    await pageCtx.ctx.close();
    server.close();
  }
});

test("fix 3: cloud credentials stay scoped to each local roster across switch and create", async () => {
  const live = appWith({ env: { ALLOWED_ORIGINS: new URL(site.base).origin } });
  const { server, api } = await serveApp(live);
  const key = await issuePass(live.app, "cs_test_cloud_scope");
  const leader = await openPage("#rally", { api });
  try {
    await leader.page.fill("#passKey", key);
    await leader.page.click("#passVerify");
    await leader.page.waitForFunction(() => /Pass active/.test(document.getElementById("passMsg").textContent));
    await leader.page.click("#cloudSave");
    await leader.page.waitForFunction(() => /saved/i.test(document.getElementById("cloudMsg").textContent));
    const first = await leader.page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.cloud")));
    const firstCloud = Object.values(first).find(x => x && x.id);
    await leader.page.click("#rostNew");
    await leader.page.fill("#rostName", "Second");
    await leader.page.evaluate(() => { document.getElementById("cloudMsg").textContent = ""; });
    await leader.page.click("#cloudSave");
    await leader.page.waitForFunction(() => /saved/i.test(document.getElementById("cloudMsg").textContent));
    const both = await leader.page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.cloud")));
    const ids = Object.values(both).map(x => x && x.id).filter(Boolean);
    assert.equal(ids.length, 2);
    assert.equal(new Set(ids).size, 2);
    assert.equal(ids.includes(firstCloud.id), true);
    await leader.page.click(`#rostSel [data-ro="0"]`);
    const restored = await leader.page.evaluate(() => {
      const map = JSON.parse(localStorage.getItem("wosguia.cloud"));
      const rosters = JSON.parse(localStorage.getItem("wosguia.rosters"));
      return map[rosters.list[0].rid];
    });
    assert.equal(restored.id, firstCloud.id);
    assert.equal(restored.editToken, firstCloud.editToken);
  } finally {
    await leader.ctx.close();
    server.close();
  }
});

test("fix 4: roster sanitizer keeps the full supported hero set", () => {
  const heroes = ["Gwen", "Hendrik", "Ligeia", "Estrella", "Eleanor", "Jessie", "Jasser", "Jeronimo", "Seo-yoon", "Viveca", "Hank", "Patrick", "Sergey", "Lumak Bokan"];
  const clean = sanitizeRoster({ name: "Gar", mode: "gar", mem: [{ n: "Ana", h: heroes }] });
  assert.equal(clean.mem[0].h.length, 14);
  assert.equal(clean.mem[0].h.includes("Sergey"), true);
  assert.equal(clean.mem[0].h.includes("Lumak Bokan"), true);
});

test("fix 5 frontend: oversized call-up shows a clear length error", async () => {
  const live = appWith({ env: { ALLOWED_ORIGINS: new URL(site.base).origin } });
  const { server, api } = await serveApp(live);
  const key = await issuePass(live.app, "cs_test_callup_ui");
  const leader = await openPage("#rally", { api });
  try {
    await leader.page.fill("#passKey", key);
    await leader.page.click("#passVerify");
    await leader.page.waitForFunction(() => /Pass active/.test(document.getElementById("passMsg").textContent));
    await leader.page.click("#cloudSave");
    await leader.page.waitForFunction(() => /saved/i.test(document.getElementById("cloudMsg").textContent));
    await leader.page.goto(site.base + "#foundry");
    await leader.page.fill("#discordUrl", HOOK);
    await leader.page.click("#discordSave");
    await leader.page.waitForFunction(() => /Webhook saved/.test(document.getElementById("discordMsg").textContent));
    await leader.page.evaluate(() => { document.getElementById("fdCallPreview").value = "x".repeat(2001); });
    await leader.page.click("#fdCallDiscord");
    await leader.page.waitForFunction(() => /too long/i.test(document.getElementById("fdCallStatus").textContent || ""));
    assert.match(await leader.page.locator("#fdCallStatus").textContent(), /2,000|2000/);
  } finally {
    await leader.ctx.close();
    server.close();
  }
});

test("fix 5: oversized Discord call-ups are rejected instead of truncated", async () => {
  const calls = [];
  const { app } = appWith({ calls });
  const key = await issuePass(app, "cs_test_callup_len");
  const created = await jsonOf(await app.handle(req("/api/rosters", {
    method: "POST", headers: { authorization: "Bearer " + key },
    body: { roster: { name: "Foundry", mem: [{ n: "Ana", h: [] }] } }
  })));
  await app.handle(req("/api/rosters/" + created.data.id + "/discord", {
    method: "PUT",
    headers: { authorization: "Bearer " + key, "x-edit-token": created.data.editToken },
    body: { url: HOOK }
  }));
  const tooLong = await jsonOf(await app.handle(req("/api/rosters/" + created.data.id + "/discord/callup", {
    method: "POST",
    headers: { authorization: "Bearer " + key, "x-edit-token": created.data.editToken },
    body: { content: "x".repeat(2001) }
  })));
  assert.equal(tooLong.status, 400);
  assert.equal(tooLong.data.error, "message_too_long");
  assert.equal(calls.some(c => c.url === HOOK), false);
});

test("fix 6: WGB1 backups omit Pass keys and cloud edit tokens", async () => {
  const { page, ctx } = await openPage("#rally");
  try {
    await page.evaluate(() => {
      localStorage.setItem("wosguia.pass", JSON.stringify({ key: "WOS-PASS-abcdefghijklmnopqrstuvwx", alliance: "WOS" }));
      localStorage.setItem("wosguia.cloud", JSON.stringify({ rabc: { id: "cloudidcloudid12", editToken: "edit-token-secret-value", shareUrl: "https://wosguide.org/?roster=cloudidcloudid12#rally" } }));
    });
    const backup = await page.evaluate(() => bkCode());
    const decoded = Buffer.from(backup.slice(5), "base64").toString("utf8");
    assert.equal(decoded.includes("wosguia.pass"), false);
    assert.equal(decoded.includes("wosguia.cloud"), false);
    assert.equal(decoded.includes("WOS-PASS-abcdefghijklmnopqrstuvwx"), false);
    assert.equal(decoded.includes("edit-token-secret-value"), false);
  } finally {
    await ctx.close();
  }
});

test("fix 7: from-session is pending, then one-time claim, then 410 on replay or expiry", async () => {
  const { app, kv } = appWith({ env: { PASS_SESSION_TTL_SEC: 1200 } });
  const pending = await jsonOf(await app.handle(req("/api/pass/from-session?session_id=cs_test_claim_once", { origin: "" })));
  assert.equal(pending.status, 404);
  assert.equal(pending.data.error, "pending");
  assert.equal((await postWebhook(app, paidSession("cs_test_claim_once"))).status, 200);
  const first = await jsonOf(await app.handle(req("/api/pass/from-session?session_id=cs_test_claim_once", { origin: "" })));
  assert.equal(first.status, 200);
  assert.match(first.data.key, /^WOS-PASS-/);
  const replay = await jsonOf(await app.handle(req("/api/pass/from-session?session_id=cs_test_claim_once", { origin: "" })));
  assert.equal(replay.status, 410);
  const rec = await kv.get("session:cs_test_claim_once", "json");
  rec.expiresAt = new Date(Date.now() - 1000).toISOString();
  rec.claimed = false;
  rec.passKey = first.data.key;
  await kv.put("session:cs_test_claim_once", JSON.stringify(rec));
  const expired = await jsonOf(await app.handle(req("/api/pass/from-session?session_id=cs_test_claim_once", { origin: "" })));
  assert.equal(expired.status, 410);
});

test("fix 8: webhook ignores paid sessions with the wrong amount, currency, or mode", async () => {
  const { app } = appWith();
  for (const extra of [{ amount_total: 999 }, { currency: "usd" }, { mode: "subscription" }]) {
    const id = "cs_test_mismatch_" + Object.keys(extra)[0];
    const res = await jsonOf(await postWebhook(app, paidSession(id, extra)));
    assert.equal(res.status, 200);
    assert.equal(res.data.issued, false);
    const missing = await jsonOf(await app.handle(req("/api/pass/from-session?session_id=" + id, { origin: "" })));
    assert.equal(missing.status, 404);
  }
});

test("fix 9: production Worker fails closed when WOS_KV is missing", async () => {
  const res = await worker.fetch(new Request("https://worker.test/api/checkout", { method: "POST" }), {});
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: "Storage binding WOS_KV is not configured" });
});

test("legacy roster rid is persisted and cloud credentials survive reload", async () => {
  const live = appWith({ env: { ALLOWED_ORIGINS: new URL(site.base).origin } });
  const { server, api } = await serveApp(live);
  const key = await issuePass(live.app, "cs_test_legacy_rid");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await ctx.route(u => !(u.href.startsWith(site.base) || u.href.startsWith(api)), r => r.abort());
  await ctx.addInitScript(base => { window.WOS_API_BASE = base; }, api);
  await ctx.addInitScript(() => {
    localStorage.setItem("wosguia.snow", "0");
    if (!localStorage.getItem("wosguia.rosters")) {
      localStorage.setItem("wosguia.rosters", JSON.stringify({
        cur: 0,
        list: [{ name: "Legacy", mode: "atk", leaders: "Kai", march: 2, mem: [{ n: "Ana", h: ["Jessie"] }] }]
      }));
    }
  });
  const page = await ctx.newPage();
  try {
    await page.goto(site.base + "#rally");
    await page.waitForSelector("html.rdy");
    const loaded = await page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.rosters")));
    assert.ok(loaded.list[0].rid, "migrated rid persisted on load");
    await page.fill("#passKey", key);
    await page.click("#passVerify");
    await page.waitForFunction(() => /Pass active/.test(document.getElementById("passMsg").textContent));
    await page.click("#cloudSave");
    await page.waitForFunction(() => /saved/i.test(document.getElementById("cloudMsg").textContent));
    await page.goto(site.base + "#foundry");
    await page.fill("#discordUrl", HOOK);
    await page.click("#discordSave");
    await page.waitForFunction(() => /Webhook saved/.test(document.getElementById("discordMsg").textContent));
    const before = await page.evaluate(() => {
      const rosters = JSON.parse(localStorage.getItem("wosguia.rosters"));
      const clouds = JSON.parse(localStorage.getItem("wosguia.cloud"));
      return { rid: rosters.list[0].rid, cloud: clouds[rosters.list[0].rid] };
    });
    assert.ok(before.rid);
    assert.ok(before.cloud.id);
    assert.ok(before.cloud.editToken);
    assert.equal(before.cloud.hasDiscord, true);
    await page.goto(site.base + "#rally");
    await page.waitForSelector("html.rdy");
    const after = await page.evaluate(() => {
      const rosters = JSON.parse(localStorage.getItem("wosguia.rosters"));
      const clouds = JSON.parse(localStorage.getItem("wosguia.cloud"));
      return { rid: rosters.list[0].rid, cloud: clouds[rosters.list[0].rid] };
    });
    assert.equal(after.rid, before.rid);
    assert.equal(after.cloud.id, before.cloud.id);
    assert.equal(after.cloud.editToken, before.cloud.editToken);
    assert.equal(after.cloud.hasDiscord, true);
  } finally {
    await ctx.close();
    server.close();
  }
});

test("pass_session polling stops after the max attempt window", async () => {
  const live = appWith({ env: { ALLOWED_ORIGINS: new URL(site.base).origin } });
  const { server, api } = await serveApp(live);
  const pageCtx = await openPage("?pass_session=cs_test_poll_timeout#rally", { api });
  try {
    await pageCtx.page.waitForFunction(() => /timed out/i.test(document.getElementById("passMsg").textContent || ""), null, { timeout: 15000 });
    assert.match(await pageCtx.page.locator("#passMsg").textContent(), /Refresh this page to try again/);
    assert.equal(/Activating Pass/.test(await pageCtx.page.locator("#passMsg").textContent()), false);
  } finally {
    await pageCtx.ctx.close();
    server.close();
  }
});

test("cloud deletion rejects missing or mismatched edit authorization", async () => {
  const { app, kv } = appWith();
  const key = await issuePass(app, "cs_test_delete_auth"), other = await issuePass(app, "cs_test_delete_auth2");
  const auth = { authorization: "Bearer " + key };
  const make = async name => (await jsonOf(await app.handle(req("/api/rosters", {
    method: "POST", headers: auth, body: { roster: { name, mem: [] } }
  })))).data;
  const one = await make("One"), two = await make("Two"), url = "/api/rosters/" + one.id;
  const edit = { ...auth, "x-edit-token": one.editToken };
  assert.equal((await app.handle(req(url + "/discord", { method:"PUT", headers:edit, body:{url:HOOK} }))).status,200);
  assert.equal((await app.handle(req(url,{method:"DELETE",body:{}}))).status,401);
  assert.equal((await app.handle(req(url,{method:"DELETE",headers:auth,body:{}}))).status,401);
  assert.equal((await app.handle(req(url,{method:"DELETE",headers:{authorization:"Bearer "+other,"x-edit-token":one.editToken},body:{}}))).status,403);
  assert.equal((await app.handle(req(url,{method:"DELETE",headers:{...auth,"x-edit-token":two.editToken},body:{}}))).status,403);
  assert.equal(await kv.get("discord:"+one.id),HOOK);
  assert.equal((await app.handle(req(url))).status,200);
  assert.equal((await app.handle(req(url,{method:"DELETE",headers:edit,body:{}}))).status,200);
  assert.equal(await kv.get("discord:"+one.id),null);
  assert.equal((await app.handle(req(url))).status,404);
  assert.equal((await app.handle(req("/api/rosters/"+two.id))).status,200);
});

test("Rallies cloud delete needs confirmation, retains keys on failure, and keeps local plans", async () => {
  const live=appWith({env:{ALLOWED_ORIGINS:new URL(site.base).origin}}),{server,api}=await serveApp(live);
  const key=await issuePass(live.app,"cs_test_delete_browser"), leader=await openPage("#rally",{api});
  let viewer;
  try {
    assert.equal(await leader.page.locator("#cloudDelete").isHidden(),true);
    await leader.page.fill("#passKey",key);await leader.page.click("#passVerify");
    await leader.page.waitForFunction(()=>/Pass active/.test(document.getElementById("passMsg").textContent));
    await leader.page.fill("#rostName","Keep Local");await leader.page.click("#cloudSave");
    await leader.page.waitForFunction(()=>/saved/i.test(document.getElementById("cloudMsg").textContent));
    const cloud=await leader.page.evaluate(()=>{
      const row=JSON.parse(localStorage.getItem("wosguia.rosters")).list[0];
      return JSON.parse(localStorage.getItem("wosguia.cloud"))[row.rid];
    });
    const url="/api/rosters/"+cloud.id,edit={authorization:"Bearer "+key,"x-edit-token":cloud.editToken};
    assert.equal((await live.app.handle(req(url+"/discord",{method:"PUT",origin:"",headers:edit,body:{url:HOOK}}))).status,200);
    assert.equal(await live.kv.get("discord:"+cloud.id),HOOK);
    await leader.page.click("#rostNew");await leader.page.fill("#rostName","Second Local");
    await leader.page.evaluate(()=>document.getElementById("cloudMsg").textContent="");
    await leader.page.click("#cloudSave");
    await leader.page.waitForFunction(()=>/saved/i.test(document.getElementById("cloudMsg").textContent));
    const second=await leader.page.evaluate(()=>{
      const row=JSON.parse(localStorage.getItem("wosguia.rosters")).list[1];
      return JSON.parse(localStorage.getItem("wosguia.cloud"))[row.rid];
    });
    await leader.page.click('#rostSel [data-ro="0"]');await leader.page.click("#rostDel");
    assert.match(await leader.page.locator("#rostMsg").textContent(),/Delete the cloud roster first/);
    assert.equal(await leader.page.inputValue("#rostName"),"Keep Local");
    viewer=await openPage("?roster="+cloud.id+"#rally",{api});
    await viewer.page.waitForFunction(()=>/read-only/.test(document.getElementById("shareView").textContent));
    assert.equal(await viewer.page.locator("#cloudDelete").isHidden(),true);
    const dialog=choice=>leader.page.once("dialog", async d=>{assert.match(d.message(),/local roster stays/);await d[choice]()});
    dialog("dismiss");await leader.page.click("#cloudDelete");
    assert.equal((await live.app.handle(req(url,{origin:""}))).status,200);
    // A one-time synthetic failure of the first KV delete keeps the retry path.
    const realDelete=live.kv.delete.bind(live.kv);let failOnce=true;
    live.kv.delete=async k=>{if(failOnce&&k==="discord:"+cloud.id){failOnce=false;throw Error("synthetic KV failure")}return realDelete(k)};
    dialog("accept");await leader.page.click("#cloudDelete");
    await leader.page.waitForFunction(()=>/could not be confirmed/.test(document.getElementById("cloudMsg").textContent));
    assert.equal((await live.app.handle(req(url,{origin:""}))).status,200);
    assert.equal(await live.kv.get("discord:"+cloud.id),HOOK);
    const retained=await leader.page.evaluate(()=>{
      const row=JSON.parse(localStorage.getItem("wosguia.rosters")).list[0];
      return JSON.parse(localStorage.getItem("wosguia.cloud"))[row.rid];
    });
    assert.equal(retained.id,cloud.id);assert.equal(retained.editToken,cloud.editToken);
    dialog("accept");await leader.page.click("#cloudDelete");
    await leader.page.waitForFunction(()=>/deletion confirmed/.test(document.getElementById("cloudMsg").textContent));
    assert.equal((await live.app.handle(req(url,{origin:""}))).status,404);
    assert.equal(await live.kv.get("discord:"+cloud.id),null);
    assert.equal((await live.app.handle(req("/api/rosters/"+second.id,{origin:""}))).status,200);
    assert.equal(await leader.page.locator("#cloudDelete").isHidden(),true);
    assert.equal(await leader.page.locator("#cloudCopy").isDisabled(),true);
    const preserved=await leader.page.evaluate(()=>{
      const roster=JSON.parse(localStorage.getItem("wosguia.rosters"));
      const map=JSON.parse(localStorage.getItem("wosguia.cloud"));
      return {local:roster.list.map(r=>r.name),first:map[roster.list[0].rid],second:map[roster.list[1].rid]};
    });
    assert.deepEqual(preserved.local,["Keep Local","Second Local"]);
    assert.equal(preserved.first.id,"");assert.equal(preserved.first.editToken,"");
    assert.equal(preserved.second.id,second.id);
    assert.equal(await leader.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(leader.errors,[]);
  } finally {await leader.ctx.close();await viewer?.ctx.close();server.close()}
});
