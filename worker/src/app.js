import { corsHeaders, originAllowed, withCors } from "./cors.js";
import { newEditToken, newPassKey, newRosterId, sha256Hex, timingSafeEqual } from "./crypto.js";
import { maskWebhook, parseDiscordWebhook, postDiscord } from "./discord.js";
import { kvGetJson, kvPutJson } from "./kv.js";
import { deleteRedeem, getRedeem, putRedeem } from "./redeem.js";
import { createCheckoutSession, verifyStripeSignature } from "./stripe.js";
import {
  MAX_BODY,
  MAX_CALLUP,
  MAX_ROSTER_BODY,
  clip,
  editTokenFrom,
  jsonType,
  parseJson,
  passKeyFrom,
  readBody,
  sanitizeRoster,
  validAlliance,
  validPassKey,
  validRosterId,
  validSessionId
} from "./validate.js";

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

const siteOf = env => String(env.PUBLIC_SITE || "https://wosguide.org").replace(/\/$/, "");

async function loadPass(kv, key) {
  if (!validPassKey(key)) return null;
  const hash = await sha256Hex(key);
  const rec = await kvGetJson(kv, "pass:" + hash);
  if (!rec || rec.active === false) return null;
  return { hash, rec };
}

async function requirePass(kv, req, body) {
  const key = passKeyFrom(req, body);
  if (!key) return { error: json(401, { error: "pass_required" }) };
  const pass = await loadPass(kv, key);
  if (!pass) return { error: json(401, { error: "invalid_pass" }) };
  return { pass, key };
}

async function requireEdit(kv, req, body, id) {
  const auth = await requirePass(kv, req, body);
  if (auth.error) return auth;
  const token = editTokenFrom(req, body);
  if (!token) return { error: json(401, { error: "edit_token_required" }) };
  const roster = await kvGetJson(kv, "roster:" + id);
  if (!roster) return { error: json(404, { error: "not_found" }) };
  const got = await sha256Hex(token);
  if (!timingSafeEqual(got, roster.editTokenHash || "")) return { error: json(403, { error: "bad_edit_token" }) };
  if (roster.passKeyHash && !timingSafeEqual(roster.passKeyHash, auth.pass.hash)) {
    return { error: json(403, { error: "pass_mismatch" }) };
  }
  return { ...auth, roster, token };
}

const SESSION_TTL_SEC = 20 * 60;

function sessionTtl(env) {
  const n = Number(env.PASS_SESSION_TTL_SEC);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : SESSION_TTL_SEC;
}

function expectedAmount(env) {
  const n = Number(env.PASS_AMOUNT_CENTS);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 1500;
}

function paidSessionOk(session, env) {
  return session.mode === "payment"
    && String(session.currency || "").toLowerCase() === "eur"
    && Number(session.amount_total) === expectedAmount(env);
}

async function issuePass(kv, env, sessionId, alliance) {
  const existing = await kvGetJson(kv, "session:" + sessionId);
  if (existing && (existing.passKey || existing.claimed || existing.passHash)) return existing;
  const passKey = newPassKey();
  const hash = await sha256Hex(passKey);
  const issuedAt = new Date().toISOString();
  const ttl = sessionTtl(env);
  const rec = {
    tier: "founding",
    alliance: validAlliance(alliance) || "",
    issuedAt,
    sessionId,
    active: true
  };
  await kvPutJson(kv, "pass:" + hash, rec);
  const session = {
    passKey,
    passHash: hash,
    issuedAt,
    tier: "founding",
    claimed: false,
    expiresAt: new Date(Date.now() + ttl * 1000).toISOString()
  };
  await kvPutJson(kv, "session:" + sessionId, session, { expirationTtl: ttl });
  return session;
}

function publicRoster(id, rec, hasDiscordWebhook) {
  return {
    id,
    roster: rec.roster,
    updatedAt: rec.updatedAt,
    hasDiscordWebhook: !!hasDiscordWebhook
  };
}

export function createApp({ kv, env = {}, fetchImpl = fetch } = {}) {
  if (!kv) throw new Error("kv required");

  async function handle(req) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = req.method.toUpperCase();

    if (method === "OPTIONS") {
      const { ok } = originAllowed(req, env);
      if (!ok) return withCors(req, env, json(403, { error: "origin_denied" }));
      return new Response(null, { status: 204, headers: corsHeaders(req, env) });
    }

    const webhook = path === "/api/stripe/webhook";
    if (!webhook) {
      const { ok } = originAllowed(req, env);
      if (!ok) return withCors(req, env, json(403, { error: "origin_denied" }));
    }

    try {
      const res = await route(req, url, path, method);
      return webhook ? res : withCors(req, env, res);
    } catch {
      const res = json(500, { error: "server_error" });
      return webhook ? res : withCors(req, env, res);
    }
  }

  async function readJson(req, max = MAX_BODY) {
    if (!jsonType(req)) return { error: json(415, { error: "json_required" }) };
    const body = await readBody(req, max);
    if (body.error) return { error: json(413, { error: "too_large" }) };
    const obj = parseJson(body.text);
    if (!obj) return { error: json(400, { error: "invalid_json" }) };
    return { obj, text: body.text };
  }

  async function route(req, url, path, method) {
    if (method === "POST" && path === "/api/checkout") return checkout(req);
    if (method === "POST" && path === "/api/stripe/webhook") return webhook(req);
    if (method === "GET" && path === "/api/pass/from-session") return fromSession(url);
    if (method === "POST" && path === "/api/pass/verify") return verify(req);
    if (method === "POST" && path === "/api/rosters") return createRoster(req);
    const rosterMatch = /^\/api\/rosters\/([^/]+)$/.exec(path);
    if (rosterMatch) {
      const id = rosterMatch[1];
      if (!validRosterId(id)) return json(400, { error: "bad_id" });
      if (method === "GET") return getRoster(id);
      if (method === "PUT") return putRoster(req, id);
      if (method === "DELETE") return deleteRoster(req, id);
    }
    const discordMatch = /^\/api\/rosters\/([^/]+)\/discord$/.exec(path);
    if (discordMatch) {
      const id = discordMatch[1];
      if (!validRosterId(id)) return json(400, { error: "bad_id" });
      if (method === "PUT") return putDiscord(req, id);
      if (method === "DELETE") return deleteDiscord(req, id);
    }
    const callupMatch = /^\/api\/rosters\/([^/]+)\/discord\/callup$/.exec(path);
    if (callupMatch && method === "POST") {
      const id = callupMatch[1];
      if (!validRosterId(id)) return json(400, { error: "bad_id" });
      return callup(req, id);
    }
    if (path === "/api/redeem" && ["GET", "PUT", "DELETE"].includes(method)) return redeem(req, method);
    return json(404, { error: "not_found" });
  }

  // Only the holder of a Pass that the site owner has allowed ("redeem": true) can read or change a list.
  async function redeem(req, method) {
    const parsed = method === "PUT" ? await readJson(req) : { obj: {} };
    if (parsed.error) return parsed.error;
    const auth = await requirePass(kv, req, {});
    if (auth.error) return auth.error;
    if (auth.pass.rec.redeem !== true) return json(403, { error: "redeem_not_allowed" });
    const { hash } = auth.pass;
    if (method === "DELETE") {
      await deleteRedeem(kv, hash);
      return json(200, { deleted: true });
    }
    if (method === "PUT") await putRedeem(kv, hash, parsed.obj);
    return json(200, await getRedeem(kv, hash));
  }

  async function checkout(req) {
    const parsed = await readJson(req);
    if (parsed.error) return parsed.error;
    const site = siteOf(env);
    const created = await createCheckoutSession({
      env,
      fetchImpl,
      successUrl: site + "/?pass_session={CHECKOUT_SESSION_ID}#rally",
      cancelUrl: site + "/#rally"
    });
    if (created.error) return json(created.status || 502, { error: created.error });
    return json(200, { url: created.url });
  }

  async function webhook(req) {
    const secret = env.STRIPE_WEBHOOK_SECRET || "";
    if (!secret) return json(503, { error: "webhook_unconfigured" });
    const raw = await readBody(req, MAX_BODY);
    if (raw.error) return json(413, { error: "too_large" });
    const checked = await verifyStripeSignature(raw.text, req.headers.get("stripe-signature") || "", secret);
    if (!checked.ok) return json(400, { error: "bad_signature" });
    const event = parseJson(raw.text);
    if (!event) return json(400, { error: "invalid_json" });
    if (event.type === "checkout.session.completed") {
      const session = event.data && event.data.object ? event.data.object : {};
      const sessionId = typeof session.id === "string" ? session.id : "";
      if (session.payment_status === "paid" && validSessionId(sessionId)) {
        if (!paidSessionOk(session, env)) return json(200, { received: true, issued: false, error: "session_mismatch" });
        const alliance = session.metadata && session.metadata.alliance ? session.metadata.alliance : "";
        await issuePass(kv, env, sessionId, alliance);
        return json(200, { received: true, issued: true });
      }
    }
    return json(200, { received: true });
  }

  async function fromSession(url) {
    const sessionId = url.searchParams.get("session_id") || "";
    if (!validSessionId(sessionId)) return json(400, { error: "bad_session" });
    const rec = await kvGetJson(kv, "session:" + sessionId);
    if (!rec) return json(404, { error: "pending" });
    if (rec.expiresAt && Date.parse(rec.expiresAt) <= Date.now()) {
      await kv.delete("session:" + sessionId);
      return json(410, { error: "expired" });
    }
    if (rec.claimed || !rec.passKey) return json(410, { error: "claimed" });
    const key = rec.passKey;
    rec.claimed = true;
    delete rec.passKey;
    const ttl = sessionTtl(env);
    await kvPutJson(kv, "session:" + sessionId, rec, { expirationTtl: ttl });
    return json(200, { key, tier: rec.tier || "founding", issuedAt: rec.issuedAt });
  }

  async function verify(req) {
    const parsed = await readJson(req);
    if (parsed.error) return parsed.error;
    const key = typeof parsed.obj.key === "string" ? parsed.obj.key.trim() : passKeyFrom(req, parsed.obj);
    if (!validPassKey(key)) return json(401, { error: "invalid_pass" });
    const pass = await loadPass(kv, key);
    if (!pass) return json(401, { error: "invalid_pass" });
    const want = validAlliance(parsed.obj.alliance);
    if (want) {
      if (pass.rec.alliance && pass.rec.alliance !== want) return json(403, { error: "alliance_mismatch" });
      if (!pass.rec.alliance) {
        pass.rec.alliance = want;
        await kvPutJson(kv, "pass:" + pass.hash, pass.rec);
      }
    }
    return json(200, {
      active: true,
      tier: pass.rec.tier || "founding",
      alliance: pass.rec.alliance || "",
      issuedAt: pass.rec.issuedAt,
      redeem: pass.rec.redeem === true
    });
  }

  async function createRoster(req) {
    const parsed = await readJson(req, MAX_ROSTER_BODY);
    if (parsed.error) return parsed.error;
    const auth = await requirePass(kv, req, parsed.obj);
    if (auth.error) return auth.error;
    const id = newRosterId();
    const editToken = newEditToken();
    const updatedAt = new Date().toISOString();
    const rec = {
      roster: sanitizeRoster(parsed.obj.roster || parsed.obj),
      passKeyHash: auth.pass.hash,
      editTokenHash: await sha256Hex(editToken),
      updatedAt
    };
    await kvPutJson(kv, "roster:" + id, rec);
    return json(200, {
      id,
      editToken,
      shareUrl: siteOf(env) + "/?roster=" + id + "#rally",
      updatedAt
    });
  }

  async function getRoster(id) {
    const rec = await kvGetJson(kv, "roster:" + id);
    if (!rec) return json(404, { error: "not_found" });
    const hook = await kv.get("discord:" + id);
    return json(200, publicRoster(id, rec, !!hook));
  }

  async function putRoster(req, id) {
    const parsed = await readJson(req, MAX_ROSTER_BODY);
    if (parsed.error) return parsed.error;
    const auth = await requireEdit(kv, req, parsed.obj, id);
    if (auth.error) return auth.error;
    const updatedAt = new Date().toISOString();
    auth.roster.roster = sanitizeRoster(parsed.obj.roster || parsed.obj);
    auth.roster.updatedAt = updatedAt;
    await kvPutJson(kv, "roster:" + id, auth.roster);
    return json(200, { id, updatedAt, shareUrl: siteOf(env) + "/?roster=" + id + "#rally" });
  }

  async function deleteRoster(req, id) {
    const parsed = jsonType(req) ? await readJson(req) : { obj: {} };
    if (parsed.error) return parsed.error;
    const auth = await requireEdit(kv, req, parsed.obj || {}, id);
    if (auth.error) return auth.error;
    await kv.delete("roster:" + id);
    await kv.delete("discord:" + id);
    return json(200, { deleted: true, id });
  }

  async function putDiscord(req, id) {
    const parsed = await readJson(req);
    if (parsed.error) return parsed.error;
    const auth = await requireEdit(kv, req, parsed.obj, id);
    if (auth.error) return auth.error;
    const url = parseDiscordWebhook(parsed.obj.url || parsed.obj.webhook || "");
    if (!url) return json(400, { error: "invalid_webhook" });
    await kv.put("discord:" + id, url);
    return json(200, { configured: true, masked: maskWebhook(url) });
  }

  async function deleteDiscord(req, id) {
    const parsed = jsonType(req) ? await readJson(req) : { obj: {} };
    if (parsed.error) return parsed.error;
    const auth = await requireEdit(kv, req, parsed.obj || {}, id);
    if (auth.error) return auth.error;
    await kv.delete("discord:" + id);
    return json(200, { configured: false });
  }

  async function callup(req, id) {
    const parsed = await readJson(req);
    if (parsed.error) return parsed.error;
    const auth = await requireEdit(kv, req, parsed.obj, id);
    if (auth.error) return auth.error;
    const raw = String(parsed.obj.content ?? parsed.obj.message ?? "");
    if (raw.length > MAX_CALLUP) return json(400, { error: "message_too_long" });
    const content = clip(raw, MAX_CALLUP);
    if (!content) return json(400, { error: "bad_message" });
    const hook = await kv.get("discord:" + id);
    const url = parseDiscordWebhook(hook || "");
    if (!url) return json(409, { error: "webhook_missing" });
    const delivered = await postDiscord(fetchImpl, url, content);
    return json(delivered.ok ? 200 : 502, {
      delivered: delivered.ok,
      status: delivered.status
    });
  }

  return { handle };
}
