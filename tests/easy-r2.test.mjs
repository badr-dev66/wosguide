// Round 2 of easy inputs: Tools, Spend smart, Transfer, Troops, Bear Hunt.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });

async function openPage(hash, ctx) {
  ctx ||= await browser.newContext({ serviceWorkers: "block" });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash);
  await page.waitForTimeout(250);
  return { page, errors, ctx };
}
const before = (page, a, b) => page.evaluate(([a, b]) =>
  !!(document.querySelector(a).compareDocumentPosition(document.querySelector(b)) & Node.DOCUMENT_POSITION_FOLLOWING), [a, b]);
const text = (page, sel) => page.locator(sel).textContent();

// ---------- Task 1: calculators (shards on the Hero calculator, speedups on Upgrade costs) ----------
test("tools: answer first", async () => {
  const { page } = await openPage("#herocalc");
  assert.ok(await before(page, "#shRes", "#shStar"), "shard answer above inputs");
  await page.evaluate(() => { location.hash = "#costs"; }); await page.waitForTimeout(150);
  assert.ok(await before(page, "#spRes", "#spIn"), "speedup answer above inputs");
});

test("tools: needed-time quick picks", async () => {
  const { page } = await openPage("#costs");
  // sample speedups add up to 2d 4h 40m
  await page.click('button[data-spneed="4320"]');
  assert.deepEqual([await page.inputValue("#spD"), await page.inputValue("#spH"), await page.inputValue("#spM")], ["3", "0", "0"]);
  const short = await text(page, "#spNote");
  await page.click('button[data-spneed="480"]');
  assert.deepEqual([await page.inputValue("#spD"), await page.inputValue("#spH")], ["0", "8"]);
  assert.notEqual(await text(page, "#spNote"), short, "note switches from short to spare");
  for (const m of [60, 1440, 10080]) assert.equal(await page.locator(`button[data-spneed="${m}"]`).count(), 1);
});

test("tools: tap buttons are 44px and outside labels", async () => {
  const { page } = await openPage("#costs");
  const bad = await page.$$eval("section[data-v=costs] .tl:has(#spRes) button, section[data-v=costs] .tl:has(#upOut) button", bs => bs.filter(b => b.offsetParent && (b.closest("label") || b.getBoundingClientRect().height < 44)).length);
  assert.equal(bad, 0);
});

// ---------- Task 2: Spend smart ----------
test("spend: answer first", async () => {
  const { page } = await openPage("#gasto");
  assert.ok(await before(page, "#pkOut", "#pkRows"), "pack verdict above the item rows");
  await page.evaluate(() => { location.hash = "#costs"; }); await page.waitForTimeout(150);
  assert.ok(await before(page, "#upOut", "#upFc"), "upgrade answer above the inputs");
});

test("spend: weekly Fire Crystal quick picks", async () => {
  const { page } = await openPage("#costs");
  const was = await text(page, "#upOut");
  for (const v of [100, 300, 500, 150]) {
    await page.click(`button.qp[data-qsel="#upFcW"][data-qv="${v}"]`);
    assert.equal(await page.inputValue("#upFcW"), String(v));
  }
  await page.click('button.qp[data-qsel="#upFcW"][data-qv="500"]');
  assert.notEqual(await text(page, "#upOut"), was, "answer changes");
});

// ---------- Task 3: Transfer ----------
test("transfer: answer first", async () => {
  const { page } = await openPage("#transfer");
  assert.ok(await before(page, "#trOut", '[data-tr="need"]'));
});

test("transfer: steps change, save and survive a reload", async () => {
  const { page } = await openPage("#transfer");
  const step = (k, d) => page.click(`button.qs[data-qsel='[data-tr="${k}"]'][data-qd="${d}"]`);
  await step("have", -1);
  assert.equal(await page.inputValue('[data-tr="have"]'), "0", "− at 0 stays 0");
  await step("have", 1); await step("have", 1);
  await step("need", -1);
  await step("wk", 1);
  const out = await text(page, "#trOut");
  await page.reload(); await page.waitForTimeout(250);
  assert.deepEqual([await page.inputValue('[data-tr="need"]'), await page.inputValue('[data-tr="have"]'), await page.inputValue('[data-tr="wk"]')], ["7", "2", "4"]);
  assert.equal(await text(page, "#trOut"), out);
});

test("transfer: power cap folded", async () => {
  const { page } = await openPage("#transfer");
  assert.equal(await page.locator('details [data-tr="pw"]').count(), 1);
  assert.equal(await page.locator('details [data-tr="cap"]').count(), 1);
});

test("transfer: estimate then step", async () => {
  const { page } = await openPage("#transfer");
  await page.click("#trEst >> xpath=..//summary");
  await page.click('[data-est="25"]');
  await page.click(`button.qs[data-qsel='[data-tr="need"]'][data-qd="1"]`);
  assert.equal(await page.inputValue('[data-tr="need"]'), "26");
});

test("transfer: tap buttons are 44px and outside labels", async () => {
  const { page } = await openPage("#transfer");
  const bad = await page.$$eval("#transferBox button", bs => bs.filter(b => b.offsetParent && (b.closest("label") || b.getBoundingClientRect().height < 44)).map(b => b.textContent));
  assert.deepEqual(bad, []);
});

test("transfer: power fold opens when power was saved", async () => {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript(() => { const s = JSON.parse(localStorage.getItem("wosguia.v1") || "null"); if (!s) { const d = new Date(); d.setDate(d.getDate() - 150); localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "", open: d.toISOString().slice(0, 10), perfil: "f2p", stars: {}, ej: false, tr: { pw: 120, cap: 100 } })); } });
  const { page } = await openPage("#transfer", ctx);
  assert.notEqual(await page.locator('details:has([data-tr="pw"])').getAttribute("open"), null);
});

// ---------- Task 4: Troops ----------
test("troops: march size quick picks", async () => {
  const { page } = await openPage("#tropas");
  for (const v of [50000, 150000, 200000, 100000]) {
    await page.click(`button.qp[data-qsel="#tTot"][data-qv="${v}"]`);
    assert.equal(await page.inputValue("#tTot"), String(v));
  }
  await page.click('button.qp[data-qsel="#tTot"][data-qv="200000"]');
  assert.match(await text(page, "#tBars"), /160,000/, "Bear Trap 80% of 200,000");
});

// ---------- Task 5: Bear Hunt ----------
test("bear: marches pick changes rows and saves", async () => {
  const { page } = await openPage("#bear");
  const rows = () => page.locator("#bOut").evaluate(e => (e.textContent.match(/Join march \d/g) || []).length);
  await page.click(`button.qp[data-qsel='[data-b="n"]'][data-qv="2"]`);
  assert.equal(await page.inputValue('[data-b="n"]'), "2");
  assert.equal(await rows(), 2);
  await page.click(`button.qp[data-qsel='[data-b="n"]'][data-qv="6"]`);
  assert.equal(await rows(), 6);
  await page.reload(); await page.waitForTimeout(250);
  assert.equal(await page.inputValue('[data-b="n"]'), "6", "saved");
});

test("bear: I don't lead", async () => {
  const { page } = await openPage("#bear");
  await page.fill('[data-b="cap"]', "50000"); await page.locator('[data-b="cap"]').dispatchEvent("input");
  await page.click(`button.qp[data-qsel='[data-b="cap"]'][data-qv="0"]`);
  assert.equal(await page.inputValue('[data-b="cap"]'), "0");
});

test("bear: hunt is now", async () => {
  const { page } = await openPage("#bear");
  await page.click("#bNow");
  const v = await page.inputValue('[data-b="nx"]');
  assert.match(v, /^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
  const now = await page.evaluate(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
  assert.ok(v.startsWith(now), v);
  assert.ok((await text(page, "#bNext")).trim().length > 0, "next hunts shown");
  await page.reload(); await page.waitForTimeout(250);
  assert.equal(await page.inputValue('[data-b="nx"]'), v, "saved");
});

test("bear: tap buttons are 44px and outside labels", async () => {
  const { page } = await openPage("#bear");
  const bad = await page.$$eval("#bearBox button", bs => bs.filter(b => b.offsetParent && (b.closest("label") || b.getBoundingClientRect().height < 44)).map(b => b.textContent));
  assert.deepEqual(bad, []);
});

test("round 2 pages in three languages", async () => {
  const { page, errors } = await openPage("#costs");
  for (const l of ["es", "tr", "en"]) {
    await page.click(`[data-lang="${l}"]`);
    for (const v of ["costs", "herocalc", "gasto", "transfer", "tropas", "bear"]) {
      await page.evaluate(v => { location.hash = "#" + v }, v); await page.waitForTimeout(150);
      for (const b of await page.locator(`section[data-v="${v}"] .qrow button, section[data-v="${v}"] #bNow`).all()) assert.ok((await b.textContent()).trim(), v);
    }
  }
  assert.equal(await page.locator("#bNow").textContent() !== "", true);
  assert.deepEqual(errors, []);
});

test("transfer: open folds stay open after an estimate tap", async () => {
  const { page } = await openPage("#transfer");
  await page.click('details:has([data-tr="pw"]) > summary');
  await page.click("#trEst >> xpath=..//summary");
  await page.click('[data-est="11"]');
  assert.notEqual(await page.locator('details:has([data-tr="pw"])').getAttribute("open"), null);
});
