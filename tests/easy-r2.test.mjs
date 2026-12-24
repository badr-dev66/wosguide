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

// ---------- Task 1: Tools ----------
test("tools: answer first", async () => {
  const { page } = await openPage("#tools");
  assert.ok(await before(page, "#shRes", "#shStar"), "shard answer above inputs");
  assert.ok(await before(page, "#spRes", "#spIn"), "speedup answer above inputs");
});

test("tools: needed-time quick picks", async () => {
  const { page } = await openPage("#tools");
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
  const { page } = await openPage("#tools");
  const bad = await page.$$eval("section[data-v=tools] button", bs => bs.filter(b => b.offsetParent && (b.closest("label") || b.getBoundingClientRect().height < 44)).length);
  assert.equal(bad, 0);
});

// ---------- Task 2: Spend smart ----------
test("spend: answer first", async () => {
  const { page } = await openPage("#gasto");
  assert.ok(await before(page, "#pkOut", "#pkRows"), "pack verdict above the item rows");
  assert.ok(await before(page, "#upOut", "#upFc"), "upgrade answer above the inputs");
});

test("spend: weekly Fire Crystal quick picks", async () => {
  const { page } = await openPage("#gasto");
  const was = await text(page, "#upOut");
  for (const v of [100, 300, 500, 150]) {
    await page.click(`button.qp[data-qsel="#upFcW"][data-qv="${v}"]`);
    assert.equal(await page.inputValue("#upFcW"), String(v));
  }
  await page.click('button.qp[data-qsel="#upFcW"][data-qv="500"]');
  assert.notEqual(await text(page, "#upOut"), was, "answer changes");
});
