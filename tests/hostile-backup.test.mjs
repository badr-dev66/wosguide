// A pasted backup code from a stranger must not run code, and a damaged one must not break any page.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startSite } from "./helpers.mjs";

let server, base, browser;
before(async () => { ({ server, base } = await startSite()); browser = await chromium.launch(); });
after(async () => { await browser?.close(); server?.close(); });

const X = `"'><img src=x onerror="window.__ran=1">`;
const roster = v => ({ cur: 0, list: [{ name: v, mode: v, leaders: v, march: v, ej: v, mem: [{ n: v, h: [v] }],
  fs: [{ n: v, l: v, p: v, a: v, c: v }], cs: [{ n: v, l: v, p: v, a: v, c: v }],
  fg: { v: 2, as: { [String(v)]: v }, rep: [v, v, v, v], pos: { fo: [v, v], p1: v }, m15: v }, cc: { v: 2, as: { [String(v)]: v }, fuel: [v, v], voice: v, home: v } }] });
const state = v => ({ estado: v, open: "2024-07-28", ej: false, perfil: v, lang: "en", openSrc: v, stars: { Molly: v, [String(v)]: v }, furn: v, gsub: "charms", glens: v, sqm: v, tgs: v,
  gq: [v, v, v, v, v, v], ccF: v, ccT: v, ccN: v, ccG: v, ccD: v, ccS: v,
  bear: { i: v, l: v, m: v, cap: v, ms: v, n: v, ri: v, rl: v, cyc: v, nx: v, nx2: v }, tr: { need: v, have: v, wk: v, cur: v, pw: v, cap: v },
  trn: { y: v, t: v, n: v, fc: v, m: v }, uc: { t: v, b: { i: v, f: v, to: v }, g: v, m: { v: 1, on: [0, v], f: v, to: v, x: { 0: [v, v], 1: v } } }, hc: { h: v, st: v, tr: v, w: v, sh: v, g: [v, v, v, v] },
  rs: { c: v, n: v, f: v, to: v }, goal: { k: v, st: v, lv: v, ms: v, sp: v, mi: v, lo: v, hi: v, am: v }, sh: { a: v, b: v, pa: v, pb: v, n: { 1: v } }, wa: { troop: v, inf: { [String(v)]: v }, fcs: v } });
const backup = v => ({ "wosguia.v1": state(v), "wosguia.rosters": roster(v), "wosguia.events": [{ n: v, t: v, e: v }, { n: v, t: "2026-12-27T14:00", e: v }, v],
  "wosguia.pack": { price: v, rows: [["fc", v], [v, v], v], pre: v }, "wosguia.svsinv": { cs: v, fc: v }, "wosguia.svs": { "0-0": v }, "wosguia.me": { n: v, h: v },
  "wosguia.stats": { s: [{ d: v, r: { [String(v)]: v } }, { d: v, r: { [String(v)]: 5 } }, v] }, "wosguia.codes": v });
const bare = v => Object.fromEntries(Object.keys(backup(1)).map(k => [k, v]));

const CASES = { "HTML in every field": backup(X), "huge numbers": backup(1e99), "negative numbers": backup(-7), "null in every field": backup(null), "objects in every field": backup({ a: 1 }), "text in every field": backup("x"),
  "every key null": bare(null), "every key a list of null": bare([null]), "every key a number": bare(7), "a member list without leaders": { "wosguia.rosters": { cur: 0, list: [{ mem: [{ n: 5 }] }] } } };

for (const [name, saved] of Object.entries(CASES))
  test(name, async () => {
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", e => errors.push(`${new URL(page.url()).hash} ${e.message}`));
    await page.goto(base + "#datos");
    const text = Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, JSON.stringify(v)]));
    await page.fill("#bkIn", "WGB1:" + Buffer.from(JSON.stringify(text)).toString("base64"));
    await Promise.all([page.waitForEvent("load"), page.click("#bkLoad")]);
    const views = await page.$$eval("section[data-v]", l => l.map(s => s.dataset.v));
    assert.ok(views.length > 20);
    for (const v of views) {
      await page.evaluate(v => { location.hash = v; }, v);
      await page.waitForTimeout(60);
      assert.ok(await page.locator(`section[data-v="${v}"]`).evaluate(e => e.classList.contains("on") && e.innerText.trim().length > 0), v + " is blank");
    }
    for (const g of await page.$$eval("[data-gs]", l => l.map(b => b.dataset.gs))) { await page.evaluate(g => { location.hash = "gear"; document.querySelector(`[data-gs="${g}"]`).click(); }, g); await page.waitForTimeout(30); }
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => window.__ran), undefined, "code from the backup ran");
    assert.equal(await page.locator('img[src="x"]').count(), 0);
    await ctx.close();
  });
