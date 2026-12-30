// Automatic gift codes: the slow timer on the Worker (against a pretend game service) and the private member list on the Codes page.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium, startSite } from "./helpers.mjs";
import { createApp, memoryKV, sha256Hex } from "../worker/src/index.js";
import { md5Hex } from "../worker/src/md5.js";
import { readCodes, runRedeem, sanitizeRedeem, signedBody } from "../worker/src/redeem.js";

const OWNER = "WOS-PASS-madeUpOwnerKey_00000001", BUYER = "WOS-PASS-madeUpBuyerKey_00000002";
const GAME = "https://wos-giftcode-api.centurygame.com/api/gift_code";
const T0 = Date.parse("2026-12-31T10:00:00Z");
const PAGE = codes => `<ul><!--CODES-->\n${codes.map(c => `<li><code>${c}</code><button data-c="${c}">Copy</button></li>`).join("\n")}\n<!--/CODES--></ul>`;
const ANA = { id: "100000001", state: "1234", name: "Ana" }, OMAR = { id: "100000002", state: "1234", name: "Omar" };

async function setup({ codes = ["NEWCODE"], answer = () => ({ msg: "SUCCESS", err_code: 20000 }) } = {}) {
  const kv = memoryKV(), sent = [], waits = [], w = { codes, answer, t: T0 };
  await kv.put("pass:" + await sha256Hex(OWNER), JSON.stringify({ tier: "founding", active: true, redeem: true }));
  await kv.put("pass:" + await sha256Hex(BUYER), JSON.stringify({ tier: "founding", active: true }));
  const env = { ALLOWED_ORIGINS: "https://wosguide.org", PUBLIC_SITE: "https://wosguide.org" };
  const app = createApp({ kv, env });
  const call = async (method, body, key = OWNER) => {
    const res = await app.handle(new Request("https://worker.test/api/redeem", { method, headers: { "content-type": "application/json", ...(key ? { authorization: "Bearer " + key } : {}) }, body: body && JSON.stringify(body) }));
    return { status: res.status, data: await res.json() };
  };
  const fetchImpl = async (url, opt) => {
    if (url === "https://wosguide.org/codes/") return new Response(PAGE(w.codes));
    assert.equal(url, GAME);
    const f = Object.fromEntries(new URLSearchParams(opt.body));
    sent.push({ ...f, headers: opt.headers });
    const a = await w.answer(f, sent.length);
    if (a instanceof Error) throw a;
    return a instanceof Response ? a : Response.json(a);
  };
  const run = async () => { w.t += 300000; await runRedeem({ kv, env, fetchImpl, now: () => w.t, sleep: async ms => { waits.push(ms); w.t += ms } }) };
  return { kv, app, call, run, sent, waits, w };
}

test("requests are signed like the official form, and MD5 matches Node's", () => {
  for (const s of ["", "a", "é€".repeat(40), "x".repeat(55), "x".repeat(56), "x".repeat(64)]) assert.equal(md5Hex(s), createHash("md5").update(s).digest("hex"));
  const f = Object.fromEntries(new URLSearchParams(signedBody({ fid: "1", cdk: "C", kid: "2", time: "3" })));
  assert.equal(f.sign, createHash("md5").update("cdk=C&fid=1&kid=2&time=3tB87#kPtkxqOS2").digest("hex"));
});

test("the codes come from the site's own page, without the ended ones", () => {
  const html = readFileSync(new URL("../codes/index.html", import.meta.url), "utf8");
  const shown = [...html.matchAll(/data-c="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(readCodes(html, 0), shown);
  const one = '<!--CODES--><li data-end="2026-12-30"><code>OLD1</code></li><li><code>KEEP1</code></li><!--/CODES-->';
  assert.deepEqual(readCodes(one, Date.parse("2026-12-30T23:00Z")), ["OLD1", "KEEP1"]);
  assert.deepEqual(readCodes(one, T0), ["KEEP1"]);
  assert.equal(readCodes("<html>error</html>", T0), null);
});

test("only an allowed Pass can read or change a list, and each Pass sees only its own", async () => {
  const s = await setup();
  assert.equal((await s.call("GET", null, "")).status, 401);
  assert.equal((await s.call("GET", null, "WOS-PASS-unknownKey_000000000009")).status, 401);
  assert.equal((await s.call("PUT", { on: true, members: [ANA] }, BUYER)).status, 403);
  await s.call("PUT", { on: true, members: [ANA] });
  const other = "WOS-PASS-madeUpOtherKey_00000003";
  await s.kv.put("pass:" + await sha256Hex(other), JSON.stringify({ active: true, redeem: true }));
  assert.deepEqual((await s.call("GET", null, other)).data.members, []);
});

test("the list is cleaned: bad IDs, bad States and repeats are dropped, at most 100 members", () => {
  const got = sanitizeRedeem({ on: true, members: [ANA, { ...ANA, name: "Twice" }, { id: "12ab", state: "1" }, { id: "100000003", state: "x" }, null] });
  assert.deepEqual(got.members, [{ ...ANA, on: true }]);
  assert.equal(sanitizeRedeem({ members: Array.from({ length: 130 }, (_, i) => ({ id: String(200000000 + i), state: "9" })) }).members.length, 100);
  assert.equal(sanitizeRedeem({ on: "yes" }).on, false);
});

test("a new code is redeemed once for the selected members only, with a pause between requests", async () => {
  const s = await setup();
  await s.call("PUT", { on: true, members: [ANA, OMAR, { id: "100000003", state: "77", name: "Lia", on: false }] });
  await s.run(); await s.run();
  assert.deepEqual(s.sent.map(x => [x.fid, x.kid, x.cdk]), [[ANA.id, "1234", "NEWCODE"], [OMAR.id, "1234", "NEWCODE"]]);
  assert.deepEqual(s.waits, [2000]);
  assert.equal(/mozilla|chrome/i.test(JSON.stringify(s.sent[0].headers)), false);
  const { data } = await s.call("GET");
  assert.deepEqual(data.members.map(m => m.results), [{ NEWCODE: "got" }, { NEWCODE: "got" }, {}]);
  s.w.codes = ["NEXT1", "NEWCODE"];
  await s.run();
  assert.deepEqual(s.sent.slice(2).map(x => x.cdk), ["NEXT1", "NEXT1"]);
});

test("nothing is sent while it is switched off or the Pass is not allowed", async () => {
  const s = await setup();
  await s.call("PUT", { on: false, members: [ANA] });
  await s.run();
  await s.call("PUT", { on: true, members: [ANA] });
  await s.kv.put("pass:" + await sha256Hex(OWNER), JSON.stringify({ active: true }));
  await s.run();
  assert.equal(s.sent.length, 0);
});

test("one request per member and run, and no more than 40 requests in a run", async () => {
  const s = await setup({ codes: ["AAA1", "BBB1"] });
  await s.call("PUT", { on: true, members: Array.from({ length: 60 }, (_, i) => ({ id: String(300000000 + i), state: "5" })) });
  await s.run();
  assert.equal(s.sent.length, 40);
  assert.equal(new Set(s.sent.map(x => x.fid)).size, 40);
  for (let i = 0; i < 5; i++) await s.run();
  assert.equal(new Set(s.sent.map(x => x.fid + x.cdk)).size, 120);
  assert.equal(s.sent.length, 120);
});

test("a wrong State stops that member until it is corrected; an expired code stops for everyone", async () => {
  const s = await setup({ codes: ["AAA1", "OLD1"], answer: f => f.cdk === "OLD1" ? { msg: "TIME ERROR.", err_code: 40007 } : f.kid === "9" ? { msg: "USER INFO ERROR.", err_code: 40020 } : { msg: "RECEIVED.", err_code: 40008 } });
  await s.call("PUT", { on: true, members: [ANA, { ...OMAR, state: "9" }] });
  await s.run(); await s.run(); await s.run();
  assert.equal(s.sent.length, 3); // Ana AAA1, Omar AAA1, Ana OLD1
  let { data } = await s.call("GET");
  assert.deepEqual(data.members.map(m => m.results), [{ AAA1: "had" }, { AAA1: "state" }]);
  assert.deepEqual(data.codes, [{ code: "AAA1", dead: "" }, { code: "OLD1", dead: "expired" }]);
  await s.call("PUT", { on: true, members: [ANA, OMAR] });
  await s.run();
  ({ data } = await s.call("GET"));
  assert.deepEqual(data.members[1].results, { AAA1: "had" });
});

test("if the game's site refuses, the list pauses until the owner tries again", async () => {
  const s = await setup({ answer: () => new Response("no", { status: 403 }) });
  await s.call("PUT", { on: true, members: [ANA, OMAR] });
  await s.run(); await s.run();
  assert.equal(s.sent.length, 1);
  assert.equal((await s.call("GET")).data.paused, "blocked");
  await s.call("PUT", { on: true, members: [ANA] }); // an ordinary change does not lift the pause
  await s.run();
  assert.equal(s.sent.length, 1);
  s.w.answer = () => ({ msg: "SUCCESS", err_code: 20000 });
  const app = createApp({ kv: s.kv, env: {} });
  const realNow = Date.now; Date.now = () => s.w.t;
  try {
    await app.handle(new Request("https://worker.test/api/redeem", { method: "PUT", headers: { "content-type": "application/json", authorization: "Bearer " + OWNER }, body: JSON.stringify({ on: true, resume: true, members: [ANA] }) }));
  } finally { Date.now = realNow }
  await s.run();
  const { data } = await s.call("GET");
  assert.equal(data.paused, "");
  assert.deepEqual(data.members[0].results, { NEWCODE: "got" });
});

test("too many requests ends the run; a busy player is tried 5 times; an outage is nobody's failed try", async () => {
  const s = await setup({ answer: () => new Response("", { status: 429 }) });
  await s.call("PUT", { on: true, members: [ANA, OMAR] });
  await s.run();
  assert.equal(s.sent.length, 1);
  s.w.answer = () => new Error("down");
  for (let i = 0; i < 8; i++) await s.run();
  assert.deepEqual((await s.call("GET")).data.members[0].results, {});
  s.sent.length = 0;
  s.w.answer = f => f.fid === ANA.id ? { msg: "TOO FREQUENT.", err_code: 40019 } : { msg: "SUCCESS", err_code: 20000 };
  for (let i = 0; i < 8; i++) await s.run();
  assert.equal(s.sent.filter(x => x.fid === ANA.id).length, 5);
  assert.deepEqual((await s.call("GET")).data.members.map(m => m.results.NEWCODE), ["failed", "got"]);
});

test("deleting the list removes every Player ID from the server", async () => {
  const s = await setup();
  await s.call("PUT", { on: true, members: [ANA] });
  await s.run();
  assert.equal((await s.call("DELETE")).status, 200);
  assert.equal(JSON.stringify([...s.kv.store]).includes(ANA.id), false);
  await s.run();
  assert.equal(s.sent.length, 1);
});

test("a list deleted during a run gets no more requests and leaves nothing behind", async () => {
  const s = await setup();
  await s.call("PUT", { on: true, members: [ANA, OMAR] });
  s.w.answer = async () => { await s.call("DELETE"); return { msg: "SUCCESS", err_code: 20000 } };
  await s.run();
  assert.equal(s.sent.length, 1);
  assert.equal(/10000000\d/.test(JSON.stringify([...s.kv.store])), false);
  await s.kv.put("redeemlog:orphan", JSON.stringify({ done: { [ANA.id]: "got" } }));
  await s.run();
  assert.equal(await s.kv.get("redeemlog:orphan"), null);
});

test("two Passes that save their first list at the same moment are both served", async () => {
  const s = await setup(), other = "WOS-PASS-madeUpOtherKey_00000003";
  await s.kv.put("pass:" + await sha256Hex(other), JSON.stringify({ active: true, redeem: true }));
  await Promise.all([s.call("PUT", { on: true, members: [ANA] }), s.call("PUT", { on: true, members: [OMAR] }, other)]);
  await s.run();
  assert.deepEqual(s.sent.map(x => x.fid).sort(), [ANA.id, OMAR.id]);
});

let browser, site;
before(async () => { site = await startSite(); browser = await chromium.launch() });
after(async () => { await browser?.close(); site?.server.close() });

async function open(s, key, lang = "en") {
  const ctx = await browser.newContext({ locale: "en-GB", viewport: { width: 390, height: 844 } });
  const errors = [];
  await ctx.route(u => !u.href.startsWith(site.base), async route => {
    const rq = route.request(), u = new URL(rq.url());
    if (u.host !== "worker.test") return route.abort();
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*, authorization, content-type", "access-control-allow-methods": "*, PUT, DELETE" };
    if (rq.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const h = rq.headers();
    const res = await s.app.handle(new Request(u.href, { method: rq.method(), headers: { "content-type": "application/json", ...(h.authorization ? { authorization: h.authorization } : {}) }, body: rq.postData() || undefined }));
    return route.fulfill({ status: res.status, headers: { ...cors, "content-type": "application/json" }, body: await res.text() });
  });
  await ctx.addInitScript(([k, lang]) => { localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "1532", open: "2024-07-30", openSrc: "me", perfil: "f2p", stars: {}, lang })); localStorage.setItem("wosguia.snow", "0"); window.WOS_API_BASE = "https://worker.test"; if (k && !localStorage.getItem("wosguia.pass")) localStorage.setItem("wosguia.pass", JSON.stringify({ key: k })) }, [key, lang]);
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + "#codigos");
  return { ctx, page, errors };
}

test("the Codes page shows the card only to an allowed Pass", async () => {
  const s = await setup();
  for (const key of ["", BUYER]) {
    const { ctx, page, errors } = await open(s, key);
    await page.waitForFunction(k => !k || passActive(), key);
    assert.equal(await page.locator("#acBox").isVisible(), false);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("add members, choose who, switch on, see results, delete; no Player ID stays on the phone", async () => {
  const s = await setup({ answer: f => f.fid === OMAR.id ? { msg: "USER INFO ERROR.", err_code: 40020 } : { msg: "SUCCESS", err_code: 20000 } });
  const { ctx, page, errors } = await open(s, OWNER);
  await page.fill("#acIn", "Ana 100000001 1234\nOmar, 100000002\nT1 Lia 100000003 77\nno numbers");
  await page.fill("#acSt", "1234");
  await page.click("#acAdd");
  assert.match(await page.textContent("#acMsg"), /agreed/);
  await page.check("#acOk");
  await page.click("#acAdd");
  await page.waitForSelector("[data-acm='2']");
  assert.match(await page.textContent("#acMsg"), /3 added\. 1 lines/);
  assert.equal(await page.inputValue("#acIn"), "no numbers");
  await page.click("[data-acm='2']");
  await page.waitForFunction(() => /2 of 3 selected/.test(document.getElementById("acBox").textContent));
  await page.click("#acOn");
  await page.waitForFunction(() => /2 waiting|Waiting/.test(document.querySelector("#acBox .acl").textContent) && document.getElementById("acOn").checked);
  for (let i = 0; i < 50 && !(await s.call("GET")).data.on; i++) await page.waitForTimeout(50);
  assert.deepEqual((await s.call("GET")).data.members.map(m => [m.name, m.id, m.state, m.on]), [["Ana", ANA.id, "1234", true], ["Omar", OMAR.id, "1234", true], ["T1 Lia", "100000003", "77", false]]);
  await s.run();
  await page.click("#acRef");
  await page.waitForFunction(() => /1 done/.test(document.getElementById("acBox").textContent));
  assert.match(await page.textContent("#acBox"), /wrong State or ID/);
  const stored = await page.evaluate(() => JSON.stringify(localStorage) + bkCode());
  assert.equal(/10000000[123]/.test(stored), false);
  if (process.env.SHOT) await page.locator("#acBox").screenshot({ path: process.env.SHOT });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.click("#acDel"); await page.click("#acDel");
  await page.waitForFunction(() => /deleted/.test(document.getElementById("acMsg").textContent));
  assert.equal(JSON.stringify([...s.kv.store]).includes(ANA.id), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("names from the server can't add HTML, and the card is translated", async () => {
  const s = await setup();
  await s.call("PUT", { on: true, members: [{ ...ANA, name: "<img src=x onerror=1>" }] });
  for (const [l, re] of [["es", /Códigos automáticos/], ["tr", /Otomatik kodlar/]]) {
    const { ctx, page, errors } = await open(s, OWNER, l);
    await page.waitForSelector("[data-acm]");
    assert.match(await page.textContent("#acBox"), re);
    assert.equal(await page.locator("#acBox img").count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
