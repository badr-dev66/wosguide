// Troop training: cost, time and power of training or promoting troops.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
async function openPage(hash = "#training") {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash);
  if (hash === "#training") await page.waitForSelector('#trBox [data-tr="y"]');
  return { page, errors };
}
const result = p => p.evaluate(() => document.querySelector("#trRes").innerText.replace(/\s+/g, " "));

test("10,000 Infantry T10, then with the camp at FC 5", async () => {
  const { page, errors } = await openPage();
  let t = await result(page);
  assert.match(t, /Meat 27,880,000 Wood 20,910,000 Coal 4,880,000 Iron 1,020,000/);
  assert.match(t, /Training time 17d 14h/);
  assert.match(t, /Power gained \+660,000/);
  await page.selectOption('[data-tr="fc"]', "5");
  assert.match(await result(page), /Power gained \+940,000/);
  assert.deepEqual(errors, []);
});

test("typing a number keeps the box focused and updates the result", async () => {
  const { page } = await openPage();
  await page.fill("#trN", "");
  await page.locator("#trN").pressSequentially("250");
  assert.equal(await page.evaluate(() => document.activeElement.id), "trN");
  assert.match(await result(page), /Meat 697,000/);
  await page.click('button.qp[data-qv="100000"]');
  assert.match(await result(page), /Meat 278,800,000/);
});

test("promoting Marksman T11 to T12 at FC 5", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-tr="y"]', "M");
  await page.selectOption('[data-tr="t"]', "12");
  await page.selectOption('[data-tr="m"]', "p");
  await page.selectOption('[data-tr="fc"]', "5");
  await page.fill("#trN", "1");
  const t = await result(page);
  assert.match(t, /Meat 2,173 Wood 3,223 Coal 535 Iron 165/);
  assert.match(t, /Power gained \+64/);
  assert.doesNotMatch(t, /Training time/);
});

test("low tiers show the camp level they need", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-tr="t"]', "9");
  assert.match(await page.locator("#trBox").innerText(), /Needs the camp at level 26/);
  assert.equal(await page.locator('[data-tr="fc"]').count(), 0);
});

test("choices are kept and the page works in three languages", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-tr="y"]', "L");
  await page.reload(); await page.waitForSelector('#trBox [data-tr="y"]');
  assert.equal(await page.inputValue('[data-tr="y"]'), "L");
  for (const [l, w, m] of [["es", "Entrenar tropas", /Carne/], ["tr", "Birlik eğitimi", /Et /]]) {
    await page.click(`.lang button[data-lang="${l}"]`);
    assert.equal((await page.locator('section[data-v="training"] h2').textContent()).trim(), w);
    const t = await result(page);
    assert.match(t, m);
    assert.doesNotMatch(t, /undefined|NaN/);
  }
});

test("the older tracker that saves under S.tr still works next to it", async () => {
  const { page, errors } = await openPage();
  await page.click('button.qp[data-qv="50000"]');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.v1")));
  assert.equal(saved.trn.n, 50000);
  assert.ok(!saved.tr || !("n" in saved.tr));
  assert.deepEqual(errors, []);
});

test("search finds troop training", async () => {
  const { page } = await openPage("#home");
  await page.click("#qBtn"); await page.fill("#q", "train troops");
  await page.waitForSelector("#qList li");
  assert.match(await page.locator("#qList").textContent(), /Troop training/);
});
