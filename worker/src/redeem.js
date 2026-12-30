// Redeems the site's gift codes for the members on a private list, slowly, through the official gift code service.
// It never pretends to be a browser and never works around a refusal: if the service blocks it, the list pauses.
//
// KV:
//   redeem:<hash>     the list, written only by its owner: { on, resumedAt, members: [{ id, state, name, on }] }
//   redeemlog:<hash>  the results, written only by the timer: { checkedAt, codes, dead, done, tries, paused }
import { kvGetJson, kvPutJson } from "./kv.js";
import { md5Hex } from "./md5.js";
import { clip } from "./validate.js";

const API = "https://wos-giftcode-api.centurygame.com/api/gift_code";
// Signs the request. The value comes from the public wos-giftcode script; the official page hides its own code, so it could not be confirmed there.
const SIGN = "tB87#kPtkxqOS2";
export const MAX_MEMBERS = 100;
const PER_RUN = 40;          // requests per timer run; the free Workers plan allows 50
const GAP_MS = 2000;         // pause between two requests
const RUN_MS = 200 * 1000;   // the timer runs every 5 minutes, so a run must end well before the next one
const MAX_TRIES = 5;

// err_code of the service -> what it means for this member
const MEMBER = { 40008: "had", 40011: "had", 40020: "state", 40001: "player", 40006: "level", 40017: "spend", 40018: "vip" };
// err_code -> the code itself is over for everyone
const DEAD = { 40007: "expired", 40014: "unknown", 40005: "used_up" };

export function sanitizeRedeem(input) {
  const o = input && typeof input === "object" ? input : {};
  const seen = new Set();
  const members = [];
  for (const m of Array.isArray(o.members) ? o.members : []) {
    if (!m || typeof m !== "object") continue;
    const id = String(m.id ?? "").trim(), state = String(m.state ?? "").trim();
    if (!/^[1-9]\d{4,14}$/.test(id) || !/^[1-9]\d{0,4}$/.test(state) || seen.has(id)) continue;
    seen.add(id);
    members.push({ id, state, name: clip(m.name, 30), on: m.on !== false });
    if (members.length === MAX_MEMBERS) break;
  }
  return { on: o.on === true, members };
}

export function signedBody(fields) {
  const plain = Object.keys(fields).sort().map(k => k + "=" + fields[k]).join("&");
  return new URLSearchParams({ sign: md5Hex(plain + SIGN), ...fields }).toString();
}

// The codes the site publishes, without the ones whose last day (UTC) is over.
export function readCodes(html, now) {
  const part = /<!--CODES-->([\s\S]*?)<!--\/CODES-->/.exec(html);
  if (!part) return null;
  return [...part[1].matchAll(/<li(?: data-end="(\d{4}-\d{2}-\d{2})")?><code>([A-Za-z0-9]{3,30})<\/code>/g)]
    .filter(m => !m[1] || now < Date.parse(m[1] + "T00:00:00Z") + 864e5)
    .map(m => m[2]);
}

// One request. Returns { member }, { dead }, { retry } or { stop }.
export async function redeemOnce(fetchImpl, member, code, now) {
  let res, data;
  try {
    res = await fetchImpl(API, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "gift-code-redeemer/1.0" },
      body: signedBody({ fid: member.id, cdk: code, kid: member.state, time: String(Math.floor(now / 1000)) }),
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    return { retry: "offline" };
  }
  if (res.status === 429) return { stop: "slow_down" };
  if (res.status >= 500) return { retry: "offline" };
  if (!res.ok) return { stop: "blocked" };
  try { data = await res.json(); } catch { return { stop: "blocked" }; }
  const msg = String(data?.msg ?? "").replace(/\.$/, "").toUpperCase(), err = Number(data?.err_code);
  if (msg === "SUCCESS") return { member: "got" };
  // Refused as a whole (bad signature, no session): trying again would not be welcome.
  if (msg.includes("SIGN ERROR") || msg === "NOT LOGIN") return { stop: "blocked" };
  if (DEAD[err]) return { dead: DEAD[err] };
  // 40001 is a general "bad parameters" answer: it only means the player when it says so.
  if (MEMBER[err] && (err !== 40001 || msg.includes("NOT EXIST"))) return { member: MEMBER[err] };
  if (err === 40019 || err === 40004) return { retry: "busy" };
  return { retry: "unknown" };
}

const slot = (m, code) => m.id + "." + m.state + "." + code;
// A wrong ID or state fails for every code, so the member waits until the owner corrects it.
const wrong = (log, m) => Object.keys(log.done).some(k => k.startsWith(m.id + "." + m.state + ".") && ["state", "player"].includes(log.done[k]));

const emptyLog = () => ({ checkedAt: "", codes: [], dead: {}, done: {}, tries: {}, paused: null });

async function loadLog(kv, hash) {
  return { ...emptyLog(), ...(await kvGetJson(kv, "redeemlog:" + hash)) };
}

const pausedNow = (rec, log) => !!log.paused && !(Date.parse(rec.resumedAt || 0) > Date.parse(log.paused.at));

export async function getRedeem(kv, hash) {
  const rec = (await kvGetJson(kv, "redeem:" + hash)) || { on: false, members: [] };
  const log = await loadLog(kv, hash);
  return {
    on: rec.on,
    paused: pausedNow(rec, log) ? log.paused.why : "",
    checkedAt: log.checkedAt,
    codes: log.codes.map(c => ({ code: c, dead: log.dead[c] || "" })),
    members: rec.members.map(m => ({
      ...m,
      results: Object.fromEntries(log.codes.filter(c => log.done[slot(m, c)]).map(c => [c, log.done[slot(m, c)]]))
    }))
  };
}

export async function putRedeem(kv, hash, input, now = Date.now()) {
  const old = await kvGetJson(kv, "redeem:" + hash);
  const rec = sanitizeRedeem(input);
  // Only the owner lifts a pause: by turning it on again or with "resume".
  rec.resumedAt = rec.on && (!old?.on || input.resume === true) ? new Date(now).toISOString() : old?.resumedAt || "";
  await kvPutJson(kv, "redeem:" + hash, rec);
}

export async function deleteRedeem(kv, hash) {
  await kv.delete("redeem:" + hash);
  await kv.delete("redeemlog:" + hash);
}

export async function runRedeem({ kv, env = {}, fetchImpl = fetch, now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)) }) {
  // One list call finds every member list. The free Workers KV plan allows 1,000 a day and the timer makes 288.
  const names = (await kv.list({ prefix: "redeem" })).keys.map(k => k.name);
  const index = names.filter(k => k.startsWith("redeem:")).map(k => k.slice(7));
  // Results left behind by a list deleted during a run.
  for (const k of names) if (k.startsWith("redeemlog:") && !index.includes(k.slice(10))) await kv.delete(k);
  if (!index.length) return;
  const started = now();
  // Each run starts with another list, so one long list can't hold up the rest.
  const from = Math.floor(started / 300000) % index.length;
  let left = PER_RUN, codes = null, sent = 0, stopped = "", offline = 0;
  for (const hash of [...index.slice(from), ...index.slice(0, from)]) {
    if (stopped || left <= 0 || now() - started > RUN_MS) break;
    const rec = await kvGetJson(kv, "redeem:" + hash);
    if (!rec?.on) continue;
    const pass = await kvGetJson(kv, "pass:" + hash);
    if (!pass || pass.active === false || pass.redeem !== true) continue;
    const log = await loadLog(kv, hash), before = JSON.stringify(log);
    if (pausedNow(rec, log)) continue;
    log.paused = null;
    if (!codes) {
      const res = await fetchImpl(String(env.PUBLIC_SITE || "https://wosguide.org").replace(/\/$/, "") + "/codes/").catch(() => null);
      codes = res?.ok ? readCodes(await res.text(), now()) : null;
      if (!codes) return;
    }
    log.codes = codes;
    // Forget results of codes the site no longer lists and of people who left the list.
    const keep = new Set(rec.members.flatMap(m => codes.map(c => slot(m, c))));
    for (const part of [log.done, log.tries]) for (const k of Object.keys(part)) if (!keep.has(k)) delete part[k];
    for (const c of Object.keys(log.dead)) if (!codes.includes(c)) delete log.dead[c];

    // At most one request per member and run: the service limits how often one player can redeem.
    for (const m of rec.members.filter(m => m.on)) {
      if (stopped || left <= 0 || now() - started > RUN_MS) break;
      if (wrong(log, m)) continue;
      const code = codes.find(c => !log.dead[c] && !log.done[slot(m, c)]);
      if (!code) continue;
      if (sent++) await sleep(GAP_MS);
      // The owner may have deleted the list, switched it off or changed this member since the run began.
      const cur = await kvGetJson(kv, "redeem:" + hash);
      if (!cur?.on) break;
      if (!cur.members.some(x => x.on && x.id === m.id && x.state === m.state)) continue;
      left--;
      const k = slot(m, code), r = await redeemOnce(fetchImpl, m, code, now());
      offline = r.retry === "offline" ? offline + 1 : 0;
      if (r.member) log.done[k] = r.member;
      else if (r.dead) log.dead[code] = r.dead;
      else if (r.stop) {
        stopped = r.stop;
        if (r.stop === "blocked") log.paused = { why: "blocked", at: new Date(now()).toISOString() };
      } else if (r.retry === "offline") {
        if (offline >= 3) stopped = "offline"; // the service is down: that is nobody's failed try
      } else {
        log.tries[k] = (log.tries[k] || 0) + 1;
        if (log.tries[k] >= MAX_TRIES) log.done[k] = "failed";
      }
      if (log.done[k]) delete log.tries[k];
    }
    // checkedAt alone is not worth a write every 5 minutes: once an hour is enough.
    const changed = JSON.stringify(log) !== before;
    if (!(await kvGetJson(kv, "redeem:" + hash))) continue; // deleted meanwhile: keep nothing
    if (changed || !(started - Date.parse(log.checkedAt) < 36e5)) {
      log.checkedAt = new Date(now()).toISOString();
      await kvPutJson(kv, "redeemlog:" + hash, log);
    }
  }
}
