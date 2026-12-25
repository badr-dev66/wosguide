// State day estimated from the state number (Frostline / Mobalyst dates), with the player's own day winning.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
async function openPage(lang) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + "#datos"); await page.waitForTimeout(250);
  if (lang) { await page.click(`.lang button[data-lang="${lang}"]`); await page.waitForTimeout(100); }
  return { page, errors };
}
const open = page => page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.v1") || "{}").open);
const typeState = async (page, v) => { await page.fill("#fEstado", v); await page.locator("#fEstado").dispatchEvent("input"); };

test("a dated state fills the opening date and says it is an estimate", async () => {
  const { page, errors } = await openPage();
  await typeState(page, "1000");
  assert.equal(await open(page), "2024-03-24");
  assert.match(await page.locator("#stEst").textContent(), /estimate/i);
  const want = await page.evaluate(() => String(Math.round((new Date(new Date().toDateString()) - new Date(2024, 2, 24)) / 864e5)));
  assert.equal(await page.inputValue("#fDia"), want);
  assert.deepEqual(errors, []);
});

test("states between two dates are worked out in between", async () => {
  const { page } = await openPage();
  await typeState(page, "1125");
  assert.equal(await open(page), "2024-04-25");
});

test("a day typed by the player wins, with a button to use the estimate", async () => {
  const { page } = await openPage();
  await page.fill("#fDia", "300"); await page.locator("#fDia").dispatchEvent("change");
  const mine = await open(page);
  await typeState(page, "2000");
  assert.equal(await open(page), mine, "own day kept");
  const btn = page.locator("#stUse");
  assert.ok(await btn.isVisible());
  await btn.click();
  assert.equal(await open(page), "2024-11-01");
  assert.ok(!(await btn.isVisible()), "button gone once used");
  await typeState(page, "2250");
  assert.equal(await open(page), "2024-12-20", "back to following the state number");
});

test("no estimate below the first dated state or for states that don't exist yet", async () => {
  const { page } = await openPage();
  const before = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 150); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
  await typeState(page, "20");
  assert.equal(await open(page), before, "sample date untouched");
  assert.match(await page.locator("#stEst").textContent(), /No date for state 20/);
  await typeState(page, "9999");
  assert.equal(await open(page), before);
  assert.match(await page.locator("#stEst").textContent(), /No date for state 9999/);
  await typeState(page, "");
  assert.equal((await page.locator("#stEst").textContent()).trim(), "", "no message with no state");
});

test("newer than the last dated state: a rougher estimate", async () => {
  const { page } = await openPage();
  await typeState(page, "4800");
  const o = await open(page);
  assert.ok(o > "2026-08-22" && o < "2027-01-01", o);
  assert.match(await page.locator("#stEst").textContent(), /week/i);
});

test("estimate text in three languages", async () => {
  const seen = new Set();
  for (const l of ["en", "es", "tr"]) {
    const { page } = await openPage(l);
    await typeState(page, "1000");
    seen.add((await page.locator("#stEst").textContent()).trim());
  }
  assert.equal(seen.size, 3);
});

test("someone who saved a day before this keeps it, and is offered the estimate", async () => {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript(() => { if (!localStorage.getItem("wosguia.v1")) localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "", open: "2024-01-01", perfil: "f2p", stars: {} })); });
  const page = await ctx.newPage();
  await page.goto(site.base + "#datos"); await page.waitForTimeout(250);
  await typeState(page, "1000");
  assert.equal(await open(page), "2024-01-01");
  assert.ok(await page.locator("#stUse").isVisible());
});

test("after an estimate, a reload still follows the state number", async () => {
  const { page } = await openPage();
  await typeState(page, "1000");
  await page.reload(); await page.waitForTimeout(250);
  await typeState(page, "1250");
  assert.equal(await open(page), "2024-05-27");
});
