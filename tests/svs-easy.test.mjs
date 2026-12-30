// SvS page: points first, presets, speedups in hours, folds.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const SVDEF = { cs: 6000, rs: 4000, gs: 8000, fc: 300, rfc: 5, fcs: 400, sig: 2, bok: 500, pt: 6, bst: 20, mit: 3, t10: 3000, spin: 0, myt: 0, awm: 0, wid: 0, ess: 0, chg: 0, chd: 0, chs: 0, dpl: 0, pol: 0, aly: 0, amb: 0 };
const HOURS = new Set(["cs", "rs", "gs"]);

// Fixed to a week without SvS, as the page follows the preparation day
async function openPage(hash = "#svs", inv, time = "2027-01-13T09:00:00Z", store) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  if (inv) await ctx.addInitScript(v => localStorage.setItem("wosguia.svsinv", v), JSON.stringify(inv));
  if (store) await ctx.addInitScript(o => { for (const [k, v] of Object.entries(o)) if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, store);
  const page = await ctx.newPage(), errors = [];
  await page.clock.setFixedTime(new Date(time));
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

test("jump order: points, checklist, battle day", async () => {
  const { page } = await openPage();
  const order = await page.$$eval(".svs-jumps a", as => as.map(a => a.dataset.svsJump));
  assert.deepEqual(order, ["points", "check", "battle"]);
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

test("charms are never on Day 5, the only day chief gear scores", async () => {
  const { page } = await openPage();
  const days = await page.$$eval("#svsList details", ds => ds.map(d => d.textContent));
  assert.match(days[4], /Chief gear \(the only day it scores\)/);
  assert.doesNotMatch(days[4], /charm/i);
  for (const d of [0, 2, 3]) assert.match(days[d], /Chief charms/, `day ${d + 1}`);
});

test("preparation day 3: today is open and items move to a day that still scores", async () => {
  const { page, errors } = await openPage("#svs", undefined, "2026-12-30T09:00:00Z");
  assert.match(await page.locator("#svNow").innerText(), /Today: Day 3/);
  assert.deepEqual(await page.$$eval("#svsList details", ds => ds.map(d => d.open)), [false, false, true, false, false]);
  assert.match(await page.locator("#svsList details").nth(2).locator("summary").innerText(), /Today/);
  const rows = await page.$$eval("#svOut .dayrow", r => r.map(x => x.innerText.replace(/\s+/g, " ")));
  assert.equal(rows.length, 3);
  assert.match(rows[2], /Day 5.*Construction speedups.*Fire Crystals/);
  assert.match(rows[0], /Expert Sigils/);
  assert.match(await page.locator("#svOut .res").textContent(), /2,724,000 points from today on/);
  assert.deepEqual(errors, []);
});

test("day 4: what can't score any more is named and left out", async () => {
  const { page } = await openPage("#svs", undefined, "2026-12-31T00:00:00Z");
  assert.match(await page.locator("#svOut").innerText(), /No longer scores this week: Expert Sigils, Books of Knowledge, Polar Terror rallies you start, Beast kills/);
  assert.deepEqual(await page.$$eval("#svPush option", o => o.map(x => x.value)), ["5"]);
});

test("the days change at the right minute, and Saturday 10:00 UTC is battle day", async () => {
  for (const [t, re] of [["2026-12-27T23:59:00Z", /Preparation starts/], ["2026-12-28T00:00:00Z", /Day 1/], ["2027-01-02T09:59:00Z", /Day 5/], ["2027-01-02T10:00:00Z", /Battle day/], ["2027-01-02T21:59:00Z", /Battle day/], ["2027-01-02T22:01:00Z", /Preparation starts/]]) {
    const { page } = await openPage("#svs", undefined, t);
    assert.match(await page.locator("#svNow").innerText(), re, t);
  }
});

test("battle day card opens from its link with the four times", async () => {
  const { page, errors } = await openPage("#svs-battle", undefined, "2026-12-30T09:00:00Z");
  const t = await page.locator("#svsBattleCard").innerText();
  for (const h of ["10:00 UTC", "12:00 UTC", "17:00 UTC", "22:00 UTC"]) assert.ok(t.includes(h), h);
  assert.match(t, /Saturday 2 January/);
  assert.deepEqual(errors, []);
});

test("ticks stay during one SvS and clear for the next", async () => {
  const old = { "wosguia.svs": JSON.stringify({ "0-1": true }) };
  const { page } = await openPage("#svs", undefined, "2026-12-30T09:00:00Z", old);
  const on = () => page.locator('[data-sv="0-1"]').isChecked();
  assert.equal(await on(), true, "ticks from before this change are kept");
  await page.reload(); assert.equal(await on(), true);
  await page.clock.setFixedTime(new Date("2027-01-03T09:00:00Z"));
  // the page was still open when the battle ended: a new tick doesn't carry the old ones over
  await page.locator("#svsList details").nth(0).evaluate(d => { d.open = true; });
  assert.equal(await on(), true);
  await page.locator('[data-sv="0-0"]').check();
  for (const again of [false, true]) {
    if (again) await page.reload();
    assert.deepEqual([await page.locator('[data-sv="0-0"]').isChecked(), await on()], [true, false]);
  }
  await page.clock.setFixedTime(new Date("2027-01-31T09:00:00Z"));
  await page.reload(); assert.equal(await page.locator('[data-sv="0-0"]').isChecked(), false);
});

test("no text on the site sends charms to Day 5", async () => {
  const { page } = await openPage();
  const html = await page.content();
  assert.doesNotMatch(html, /charm (materials|upgrades)[^".:]*(for|on) SvS Day 5/i);
  assert.match(html, /Save charm materials for SvS Day 1, 3 or 4/);
});

test("charm and chief gear materials score on their own days", async () => {
  const zero = Object.fromEntries(Object.keys(SVDEF).map(k => [k, 0]));
  const inv = { ...zero, chg: 100, chd: 10, chs: 2, dpl: 10, pol: 100, aly: 5000, amb: 3 };
  const rows = async time => { const { page, errors } = await openPage("#svs", inv, time); assert.deepEqual(errors, []);
    return { r: await page.$$eval("#svOut .dayrow", r => r.map(x => x.innerText.replace(/\s+/g, " "))), t: await page.locator("#svOut").innerText() }; };
  const charms = /488,000/, gear = /100,800/; // 110 x 2,800 + 2 x 90,000; 14,400 + 28,800 + 14,400 + 43,200
  let x = await rows();
  assert.match(x.r[0], charms); assert.match(x.r[4], gear);
  x = await rows("2026-12-31T09:00:00Z"); // day 4: the last day for charms
  assert.match(x.r[0], charms); assert.match(x.r[1], gear);
  x = await rows("2027-01-01T09:00:00Z"); // day 5: charms are over
  assert.match(x.r[0], gear); assert.match(x.t, /No longer scores this week: Charm Guides, Charm Designs, Charm Secrets/);
});

test("the page warns that cancelling takes points back", async () => {
  const { page } = await openPage();
  assert.match(await page.locator("#svCancel").innerText(), /Don't cancel during preparation/);
});
