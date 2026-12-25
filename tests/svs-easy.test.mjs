// SvS page: points first, presets, speedups in hours, folds.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const SVDEF = { cs: 6000, rs: 4000, gs: 8000, fc: 300, rfc: 5, fcs: 400, sig: 2, bok: 500, pt: 6, bst: 20, mit: 3, t10: 3000 };
const HOURS = new Set(["cs", "rs", "gs"]);

async function openPage(hash = "#svs", inv) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  if (inv) await ctx.addInitScript(v => localStorage.setItem("wosguia.svsinv", v), JSON.stringify(inv));
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash);
  await page.waitForSelector("#svOut .res");
  return { page, errors };
}
const box = (page, k) => page.locator(`#svIn input[data-sk="${k}"]`);
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.svsinv") || "{}"));
const after_ = (page, a, b) => page.evaluate(([a, b]) =>
  !!(document.querySelector(a).compareDocumentPosition(document.querySelector(b)) & Node.DOCUMENT_POSITION_FOLLOWING), [a, b]);

test("one SvS points tool: the Budget is gone", async () => {
  const { page, errors } = await openPage();
  assert.equal(await page.locator("#svBudget, #svbFold, #svbpBox").count(), 0);
  assert.equal(await page.locator("#svsPointsCard").count(), 1);
  assert.deepEqual(errors, []);
});

test("item boxes folded, result above them", async () => {
  const { page } = await openPage();
  assert.equal(await page.locator("details#svItems #svIn").count(), 1);
  assert.ok(await after_(page, "#svOut", "#svItems"), "#svOut above the item fold");
});

test("account presets", async () => {
  const { page } = await openPage();
  const shown = (k, v) => String(HOURS.has(k) ? +(v / 60).toFixed(2) : v);
  for (const [p, f] of [["small", v => Math.round(v / 2)], ["big", v => v * 3], ["mid", v => v]]) {
    await page.click(`[data-svpre="${p}"]`);
    const s = await saved(page);
    for (const [k, v] of Object.entries(SVDEF)) {
      assert.equal(s[k], f(v), `${p}.${k} saved`);
      assert.equal(await box(page, k).inputValue(), shown(k, f(v)), `${p}.${k} shown`);
    }
  }
  const mid = await page.locator("#svOut .res").textContent();
  await page.click('[data-svpre="big"]');
  assert.notEqual(await page.locator("#svOut .res").textContent(), mid, "total updates");
});

test("speedups in hours", async () => {
  const { page } = await openPage("#svs", { cs: 6000, rs: 90 });
  await page.click("#svItems summary");
  assert.equal(await box(page, "cs").inputValue(), "100");
  assert.equal(await box(page, "rs").inputValue(), "1.5");
  assert.match(await page.locator('#svIn label:has([data-sk="cs"]) span').textContent(), /hours/);
  await box(page, "cs").fill("50");
  assert.equal((await saved(page)).cs, 3000);
  await page.click('[data-lang="es"]');
  assert.match(await page.locator('#svIn label:has([data-sk="cs"]) span').textContent(), /horas/);
});

test("same total as before for the same items", async () => {
  // 2,724,000 is today's total for the sample items (Pro shows the same total)
  const { page } = await openPage();
  assert.match(await page.locator("#svOut .res").textContent(), /2,724,000/);
});

test("old Budget links open the points planner", async () => {
  const { page, errors } = await openPage("#svs-budget");
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => location.hash), "#svs-points");
  assert.ok(await page.locator("#svsPointsCard").isVisible());
  assert.deepEqual(errors, []);
});

test("jump order: points, checklist", async () => {
  const { page } = await openPage();
  const order = await page.$$eval(".svs-jumps a", as => as.map(a => a.dataset.svsJump));
  assert.deepEqual(order, ["points", "check"]);
});

test("SvS in three languages", async () => {
  const { page, errors } = await openPage();
  const t = [];
  for (const l of ["es", "tr", "en"]) { await page.click(`[data-lang="${l}"]`); t.push(await page.locator('[data-svpre="small"]').textContent()); }
  assert.ok(t.every(Boolean) && new Set(t).size === 3, t.join(" | "));
  assert.deepEqual(errors, []);
});

test("folds show an open/closed arrow", async () => {
  const { page } = await openPage();
  for (const id of ["svItems"]) {
    const arrow = () => page.evaluate(id => getComputedStyle(document.querySelector(`#${id}>summary`), "::before").content, id);
    assert.match(await arrow(), /▸/, id);
    await page.click(`#${id}>summary`);
    assert.match(await arrow(), /▾/, id + " open");
  }
});

