// Snow effect: on by default, a toggle that is remembered, off for reduced motion, never blocks taps.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });

async function openPage(opts = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...opts });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + "#home");
  await page.waitForTimeout(300);
  return { page, errors };
}
const on = page => page.evaluate(() => { const c = document.getElementById("snow"); return !!c && getComputedStyle(c).display !== "none"; });

test("snow falls by default and never blocks taps", async () => {
  const { page, errors } = await openPage();
  assert.ok(await on(page));
  const c = await page.evaluate(() => { const s = getComputedStyle(document.getElementById("snow")); return [s.pointerEvents, s.position]; });
  assert.deepEqual(c, ["none", "fixed"]);
  // a tap in the middle of the page reaches the page, not the snow
  const hit = await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2).id);
  assert.notEqual(hit, "snow");
  // flakes are being drawn
  const drawn = await page.evaluate(() => { const c = document.getElementById("snow"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; });
  assert.ok(drawn, "some flakes drawn");
  assert.deepEqual(errors, []);
});

test("the snow button turns it off and the choice is remembered", async () => {
  const { page } = await openPage();
  const btn = page.locator("#snowBtn");
  assert.equal(await btn.getAttribute("aria-pressed"), "true");
  await btn.click();
  assert.equal(await btn.getAttribute("aria-pressed"), "false");
  assert.equal(await on(page), false);
  await page.reload(); await page.waitForTimeout(300);
  assert.equal(await on(page), false, "still off after reload");
  await page.locator("#snowBtn").click();
  assert.ok(await on(page));
  const h = await btn.evaluate(b => b.getBoundingClientRect().height);
  assert.ok(h >= 40, `height ${h}`);
});

test("off by default when the phone asks for reduced motion", async () => {
  const { page } = await openPage({ reducedMotion: "reduce" });
  assert.equal(await on(page), false);
  assert.equal(await page.locator("#snowBtn").getAttribute("aria-pressed"), "false");
});

test("snow button is named in three languages", async () => {
  const { page } = await openPage();
  const names = [];
  for (const l of ["es", "tr", "en"]) { await page.click(`[data-lang="${l}"]`); names.push(await page.locator("#snowBtn").getAttribute("aria-label")); }
  assert.equal(new Set(names).size, 3, names.join(" | "));
});
