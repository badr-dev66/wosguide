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

async function openPage(hash = "#tools") {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base + hash);
  await page.waitForSelector("#waRes");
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
  assert.ok(n.includes("—"), n);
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
