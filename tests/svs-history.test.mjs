// SvS history: a state's record, head to head, the strength bars and notes.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const dir = new URL("../data/svs/", import.meta.url);
async function openPage(saved, hash = "#svshist") {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(s => { localStorage.setItem("wosguia.snow", "0"); if (s && !sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("wosguia.v1", JSON.stringify({ open: "2026-07-01", ...s })); } }, saved || null);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash);
  if (hash === "#svshist") await page.waitForSelector('#shBox [data-sh="a"]');
  return { page, errors };
}
const text = p => p.locator("#shBox").innerText().then(t => t.replace(/\s+/g, " "));
async function setState(page, k, v) { await page.fill(`[data-sh="${k}"]`, v); await page.locator(`[data-sh="${k}"]`).blur(); }

test("the data files cover every state and agree on both sides", () => {
  const idx = JSON.parse(readFileSync(new URL("index.json", dir)));
  assert.equal(idx.max, 4642);
  assert.equal(idx.last, "2026-11-07");
  assert.match(idx._about, /free to copy and use/);
  const all = {};
  for (const f of readdirSync(dir).filter(f => /^\d{4}-\d{4}\.json$/.test(f))) Object.assign(all, JSON.parse(readFileSync(new URL(f, dir))).s);
  assert.equal(Object.keys(all).length, 4642);
  let n = 0, bad = 0;
  for (const [st, rows] of Object.entries(all)) for (const [d, o, f] of rows) {
    n++;
    const back = (all[o] || []).find(r => r[0] === d);
    if (!back || back[1] !== +st || (back[2] % 2) === (f % 2)) bad++;
  }
  assert.equal(n, 81490);
  assert.equal(bad, 0);
});

test("state 1532: record, last 6 and most frequent opponents", async () => {
  const { page, errors } = await openPage();
  await setState(page, "a", "1532");
  await page.waitForSelector("#shBox .tgc");
  const t = await text(page);
  assert.match(t, /Castle battle 12–15 · 44%/);
  assert.match(t, /Preparation 8–19 · 30%/);
  assert.match(t, /SvS played 27/);
  assert.match(t, /Latest: 7 Nov 2026 vs State 1455 · preparation won, castle lost\./);
  assert.match(t, /Met most often: State 1497 2× · State 1536 2×/);
  assert.doesNotMatch(t, /vs State 1 /);   // an empty "compare" box stays empty
  assert.deepEqual(errors, []);
});

test("head to head, strength bars and notes", async () => {
  const { page } = await openPage({ sh: { a: 1532 } });
  await page.waitForSelector('#shBox a[data-shb="1497"]');
  await page.click('#shBox a[data-shb="1497"]');
  await page.waitForSelector('[data-shp="pa"]');
  let t = await text(page);
  assert.match(t, /Head to head: met 2× · State 1532 won the castle 1, State 1497 1/);
  assert.match(t, /31 Jan 2026: castle State 1497/);
  assert.match(t, /State 1532 54% 46% State 1497/);
  await page.fill('[data-shp="pa"]', "600, 400");
  await page.fill('[data-shp="pb"]', "250, 150, 100, x");
  t = await text(page);
  assert.match(t, /State 1532 67% 33% State 1497/);
  assert.match(t, /State 1497: 3 players, 500M/);
  await page.fill('[data-shn="1497"]', "Rallies at 14 UTC");
  await page.reload(); await page.waitForSelector('[data-shn="1497"]');
  assert.equal(await page.inputValue('[data-shn="1497"]'), "Rallies at 14 UTC");
  assert.equal(await page.inputValue('[data-shp="pa"]'), "600, 400");
});

test("states that never met, and states with no SvS", async () => {
  const { page } = await openPage({ sh: { a: 1532, b: 1 } });
  await page.waitForFunction(() => /they have never met in SvS/.test(document.getElementById("shBox").innerText));
  await setState(page, "b", "99999");
  await page.waitForFunction(() => /No SvS found for state 99999/.test(document.getElementById("shBox").innerText));
});

test("bad saved values don't crash or inject", async () => {
  const { page, errors } = await openPage({ sh: { a: "<img src=x onerror=window.__p=1>", b: -5, pa: 12, n: "x" } });
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.__p), undefined);
  assert.doesNotMatch(await text(page), /NaN|undefined/);
  assert.deepEqual(errors, []);
});

test("three languages, and your state from My data is used", async () => {
  const { page } = await openPage({ estado: "1532" });
  await page.waitForSelector("#shBox .tgc");
  for (const [l, h, w] of [["es", "Historial de SvS", /Batalla del castillo 12–15/], ["tr", "SvS geçmişi", /Kale savaşı 12–15/]]) {
    await page.click(`.lang button[data-lang="${l}"]`);
    await page.waitForFunction(re => new RegExp(re).test(document.getElementById("shBox").innerText.replace(/\s+/g, " ")), w.source);
    assert.equal((await page.locator('section[data-v="svshist"] h2').textContent()).trim(), h);
  }
});

test("search finds SvS history", async () => {
  const { page } = await openPage(null, "#home");
  await page.click("#qBtn"); await page.fill("#q", "svs history");
  await page.waitForSelector("#qList li");
  assert.match(await page.locator("#qList").textContent(), /SvS history/);
});
