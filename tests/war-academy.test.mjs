// War Academy "path to T11" planner: data checks and browser tests.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
export function waData() {
  const m = /<script type="application\/json" id="waData">([\s\S]*?)<\/script>/.exec(HTML);
  assert.ok(m, "waData block is in index.html");
  return JSON.parse(m[1]);
}

test("table is well formed", () => {
  const W = waData();
  assert.ok(W.src && W.src.length > 5, "has a source");
  assert.match(W.checked, /^\d{4}-\d\d-\d\d$/);
  assert.deepEqual(Object.keys(W.troops).sort(), ["inf", "lan", "tir"]);
  for (const [t, tr] of Object.entries(W.troops)) {
    const ok = ([id, lv], where) => {
      assert.ok(tr.nodes[id], `${t}: ${where} names ${id}`);
      assert.ok(Number.isInteger(lv) && lv >= 1 && lv <= tr.nodes[id].lv.length, `${t}: ${where} level ${lv} of ${id}`);
    };
    assert.ok(tr.goal.length > 0, `${t}: has a goal`);
    tr.goal.forEach(g => ok(g, "goal"));
    for (const [id, n] of Object.entries(tr.nodes)) {
      assert.equal(n.n.length, 3, `${t}.${id}: 3 names`);
      n.n.forEach(s => assert.ok(typeof s === "string" && s));
      n.lv.forEach((r, k) => {
        for (const f of ["fcs", "steel", "days", "fc"]) assert.ok(Number.isFinite(r[f]) && r[f] >= 0, `${t}.${id}[${k}].${f}`);
        r.req.forEach(q => ok(q, `${id}[${k}].req`));
      });
    }
    // no loops: walking requirements from the goal never revisits a (node, level) on one path
    const walk = (id, lv, path) => {
      const key = id + ":" + lv;
      assert.ok(!path.has(key), `${t}: loop at ${key}`);
      const p = new Set(path).add(key);
      const n = tr.nodes[id];
      for (let k = 0; k < lv; k++) n.lv[k].req.forEach(([q, ql]) => { if (q !== id) walk(q, ql, p); });
    };
    tr.goal.forEach(([id, lv]) => walk(id, lv, new Set()));
  }
});

// ---------- browser tests ----------
import { before, after } from "node:test";
import { chromium, startSite } from "./helpers.mjs";

let server, base, browser;
before(async () => { ({ server, base } = await startSite()); browser = await chromium.launch(); });
after(async () => { await browser?.close(); server?.close(); });

async function openPage(hash = "#academy") {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base + hash);
  if (hash === "#academy") await page.waitForSelector("#waRes");
  return { page, errors };
}

// What is left on the path to the goal, worked out independently from the data.
export function expectLeft(troop, lv = {}) {
  const tr = waData().troops[troop], target = {};
  const need = (id, L) => {
    if ((target[id] || 0) >= L) return;
    target[id] = L;
    for (let k = 0; k < L; k++) tr.nodes[id].lv[k].req.forEach(([q, ql]) => need(q, ql));
  };
  tr.goal.forEach(([id, L]) => need(id, L));
  let fcs = 0, steel = 0, days = 0;
  for (const [id, L] of Object.entries(target))
    for (let k = Math.min(lv[id] || 0, L); k < L; k++) { const r = tr.nodes[id].lv[k]; fcs += r.fcs; steel += r.steel; days += r.days; }
  return { fcs, steel, days: Math.round(days), target };
}
const num = n => n.toLocaleString("en-GB");
const res = page => page.locator("#waRes").textContent();
const note = page => page.locator("#waNote").textContent();

test("path totals from zero", async () => {
  const { page, errors } = await openPage();
  const e = expectLeft("inf");
  assert.equal(e.fcs, 13421); // matches the published per-troop total
  const t = await res(page);
  assert.ok(t.includes(num(e.fcs)), t);
  assert.ok(t.includes(num(e.steel)), t);
  assert.ok(t.includes(String(e.days)), t);
  assert.deepEqual(errors, []);
});

test("having shards lowers what is left", async () => {
  const { page } = await openPage();
  await page.fill("#waFcs", "1000");
  assert.ok((await res(page)).includes(num(expectLeft("inf").fcs - 1000)));
});

test("all done", async () => {
  const { page } = await openPage();
  const { target } = expectLeft("inf");
  for (const [id, L] of Object.entries(target)) await page.fill(`#waLv input[data-wa="${id}"]`, String(L));
  const t = await res(page);
  assert.ok(t.includes("T11 unlocked"), t);
  assert.ok(!t.includes(num(expectLeft("inf").fcs)), t);
});

test("bad input counts as zero", async () => {
  const { page } = await openPage();
  for (const v of ["-5", "abc"]) {
    await page.locator("#waFcs").evaluate((el, v) => { el.type = "text"; el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }, v);
    const t = await res(page);
    assert.ok(t.includes(num(expectLeft("inf").fcs)), v + ": " + t);
    assert.ok(!/NaN/.test(t + await note(page)), v);
  }
});

test("no weekly rate", async () => {
  const { page } = await openPage();
  await page.fill("#waFcsW", "");
  const n = await note(page);
  assert.ok(n.includes("add shards per week") && !n.includes("· —"), n);
  assert.ok(!n.includes("Infinity"), n);
});

test("weeks at your pace", async () => {
  const { page } = await openPage();
  await page.fill("#waFcsW", "400");
  assert.ok((await note(page)).includes(`${Math.ceil(expectLeft("inf").fcs / 400)} weeks`));
});

test("source shown", async () => {
  const { page } = await openPage();
  const W = waData(), s = await page.locator("#waSrc").textContent();
  assert.ok(s.includes(W.src) && s.includes(W.checked), s);
});

const lvBox = (page, id) => page.locator(`#waLv input[data-wa="${id}"]`);

test("levels survive", async () => {
  const { page } = await openPage();
  await lvBox(page, "flame_squad").fill("4");
  await lvBox(page, "flame_strike").fill("2");
  await page.selectOption("#waTroop", "lan");
  assert.equal(await lvBox(page, "flame_squad").inputValue(), "0", "Lancer has its own levels");
  await page.selectOption("#waTroop", "inf");
  assert.equal(await lvBox(page, "flame_squad").inputValue(), "4");
  await page.reload();
  await page.waitForSelector("#waRes");
  assert.equal(await page.inputValue("#waTroop"), "inf");
  assert.equal(await lvBox(page, "flame_strike").inputValue(), "2");
  assert.ok((await res(page)).includes(num(expectLeft("inf", { flame_squad: 4, flame_strike: 2 }).fcs)));
});

test("three languages", async () => {
  const { page } = await openPage();
  await page.click('[data-lang="es"]');
  assert.equal(await page.locator('h3[data-i="h_wa"]').textContent(), "Academia de Guerra: camino a T11");
  let t = await res(page);
  assert.ok(t.includes("de acero") && !t.includes("Steel"), t);
  await page.click('[data-lang="tr"]');
  assert.equal(await page.locator('h3[data-i="h_wa"]').textContent(), "Savaş Akademisi: T11 yolu");
  t = await res(page);
  assert.ok(t.includes("Çelik") && !t.includes("Steel"), t);
  assert.equal(await page.locator("#waTroop option:checked").textContent(), "Piyade");
});

test("restore from backup", async () => {
  const { page } = await openPage();
  await lvBox(page, "flame_squad").fill("5");
  const saved = await page.evaluate(() => localStorage.getItem("wosguia.v1"));
  const code = "WGB1:" + Buffer.from(JSON.stringify({ "wosguia.v1": saved })).toString("base64");
  const fresh = (await openPage("#datos")).page;
  await fresh.fill("#bkIn", code);
  await Promise.all([fresh.waitForEvent("load"), fresh.click("#bkLoad")]);
  await fresh.evaluate(() => { location.hash = "#academy"; });
  await fresh.waitForSelector("#waRes");
  assert.equal(await lvBox(fresh, "flame_squad").inputValue(), "5");
});

test("Timeline links to the planner", async () => {
  const { page } = await openPage("#linea");
  const a = page.locator('#lineBox a[href="#academy"]');
  assert.ok(await a.count() > 0, "day-220 tip links to the planner");
  await a.first().click();
  await page.waitForSelector("#waRes");
});

test("a saved level named like a built-in does not break the Tools tab", async () => {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  await ctx.addInitScript(() => localStorage.setItem("wosguia.v1", JSON.stringify({
    estado: "", open: "2026-07-01", perfil: "f2p", stars: {}, ej: false, lang: "en",
    wa: { troop: "inf", inf: { constructor: 1, toString: 2, flame_squad: 3 } } })));
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base + "#academy");
  await page.waitForSelector("#waRes");
  assert.deepEqual(errors, []);
  await page.evaluate(() => { location.hash = "#herocalc"; });
  await page.waitForFunction(() => document.querySelectorAll("#shStar option").length > 0);
  assert.deepEqual(errors, []);
  assert.equal(await lvBox(page, "flame_squad").inputValue(), "3");
});

test("Helios done means T11 unlocked", async () => {
  const { page } = await openPage();
  await lvBox(page, "helios_infantry").fill("1");
  const t = await res(page);
  assert.ok(t.includes("T11 unlocked"), t);
  assert.equal(await note(page), "");
});

// ---------- easy inputs ----------
test("result comes first", async () => {
  const { page } = await openPage();
  const before = await page.evaluate(() => {
    const r = document.getElementById("waRes"), l = document.getElementById("waLv");
    return !!(r.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  assert.ok(before, "#waRes is above the level boxes");
});

test("presets fill levels", async () => {
  const { page } = await openPage();
  const tr = waData().troops.inf;
  await page.click('[data-wap="near"]');
  const { target } = expectLeft("inf");
  for (const [id, L] of Object.entries(target))
    assert.equal(await lvBox(page, id).inputValue(), String(id === "helios_infantry" ? 0 : L), id);
  assert.ok((await res(page)).includes(num(tr.nodes.helios_infantry.lv[0].fcs)), await res(page));
  await page.reload(); await page.waitForSelector("#waRes");
  assert.equal(await lvBox(page, "flame_legion").inputValue(), "12", "saved");
  await page.click('[data-wap="half"]');
  assert.equal(await lvBox(page, "helios_infantry").inputValue(), "0");
  const lv = {};
  for (const id of Object.keys(tr.nodes)) lv[id] = +(await lvBox(page, id).inputValue());
  const left = expectLeft("inf", lv).fcs;
  const all = expectLeft("inf").fcs;
  assert.ok(left > all * 0.3 && left < all * 0.7, `halfway leaves ${left} of ${all}`);
  await page.click('[data-wap="start"]');
  for (const id of Object.keys(tr.nodes)) assert.equal(await lvBox(page, id).inputValue(), "0", id);
});

test("steppers stay in range", async () => {
  const { page } = await openPage();
  const minus = page.locator('button[data-wastep="-1"][data-wa-for="flame_squad"]');
  const plus = page.locator('button[data-wastep="1"][data-wa-for="flame_squad"]');
  await minus.click();
  assert.equal(await lvBox(page, "flame_squad").inputValue(), "0");
  for (let i = 0; i < 7; i++) await plus.click();
  assert.equal(await lvBox(page, "flame_squad").inputValue(), "5");
  await minus.click();
  assert.equal(await lvBox(page, "flame_squad").inputValue(), "4");
  assert.ok((await res(page)).includes(num(expectLeft("inf", { flame_squad: 4 }).fcs)));
});

test("weekly quick picks", async () => {
  const { page } = await openPage();
  for (const w of [100, 250, 500, 1000]) {
    await page.click(`button[data-wawk="${w}"]`);
    assert.equal(await page.inputValue("#waFcsW"), String(w));
    assert.ok((await note(page)).includes(`${Math.ceil(expectLeft("inf").fcs / w)} weeks`));
  }
});

test("tips folded", async () => {
  const { page } = await openPage();
  assert.equal(await page.locator('section[data-v="academy"] details [data-i="waTip1"]').count(), 1);
  assert.ok(await page.locator('[data-i="waSub"]').isVisible());
});

test("easy controls in three languages", async () => {
  const { page, errors } = await openPage();
  await page.click('[data-lang="es"]');
  const es = await page.locator('[data-wap="start"]').textContent();
  await page.click('[data-lang="tr"]');
  const tr = await page.locator('[data-wap="start"]').textContent();
  await page.click('[data-lang="en"]');
  const en = await page.locator('[data-wap="start"]').textContent();
  assert.ok(en && es && tr && en !== es && es !== tr, [en, es, tr].join(" | "));
  assert.deepEqual(errors, []);
});

test("tapping a research name does not change its level", async () => {
  const { page } = await openPage();
  await lvBox(page, "flame_squad").fill("5"); await lvBox(page, "flame_squad").dispatchEvent("input");
  await page.locator('label[for="wa_flame_squad"]').click();
  assert.equal(await lvBox(page, "flame_squad").inputValue(), "5");
  assert.ok(await page.evaluate(() => document.querySelector('#waLv input[data-wa="flame_squad"]').labels.length > 0), "box has a label");
  assert.match(await page.locator('button[data-wastep="-1"][data-wa-for="flame_squad"]').getAttribute("aria-label"), /Flame Squad/);
});

test("quick-pick buttons are big enough to tap", async () => {
  const { page } = await openPage();
  const h = await page.locator('button[data-wawk="100"]').evaluate(e => e.getBoundingClientRect().height);
  assert.ok(h >= 44, `height ${h}`);
});

test("tips give the daily shard exchange in three languages", async () => {
  const seen = new Set();
  for (const l of ["en", "es", "tr"]) {
    const { page } = await openPage();
    await page.click(`.lang button[data-lang="${l}"]`);
    const t = await page.locator('[data-v="academy"] li[data-i="waTip4"]').textContent();
    assert.match(t, /5[.,]000/); assert.match(t, /280/);
    seen.add(t);
  }
  assert.equal(seen.size, 3);
});

test("sources line is in the page's language", async () => {
  const want = { en: /shards, Steel\) and .*requirements/, es: /fragmentos, acero\) y .*requisitos/, tr: /parçalar, Çelik\) ve .*gereksinimler/ };
  for (const [l, re] of Object.entries(want)) {
    const { page } = await openPage();
    await page.click(`.lang button[data-lang="${l}"]`);
    const t = await page.locator("#waSrc").textContent();
    assert.match(t, re, t);
    if (l !== "en") assert.doesNotMatch(t, / and |requirements/, t);
  }
});
