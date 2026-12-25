// Fixes from the Team Alfa site check (ALFA-77).
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
async function openPage(hash, lang, viewport) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: viewport || { width: 390, height: 800 } });
  await ctx.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + "#" + hash); await page.waitForTimeout(250);
  if (lang) { await page.click(`.lang button[data-lang="${lang}"]`); await page.waitForTimeout(100); }
  return { page, errors };
}

test("War Academy Halfway gives a possible position for every troop type", async () => {
  const { page, errors } = await openPage("academy");
  for (const t of ["inf", "lan", "tir"]) {
    await page.selectOption("#waTroop", t); await page.waitForTimeout(50);
    await page.click('[data-wap="half"]');
    const note = await page.locator("#waNote").textContent();
    assert.doesNotMatch(note, /first/i, `${t}: ${note}`);
    assert.equal(await page.getAttribute('[data-wap="half"]', "aria-pressed"), "true", `${t} stays highlighted`);
  }
  assert.deepEqual(errors, []);
});

test("Transfer: a window that is over is called the last transfer", async () => {
  const { page } = await openPage("transfer");
  const txt = await page.locator("#tgBox .tgg").textContent();
  assert.match(txt, /Last transfer · 6–12 Dec 2026/);
  assert.doesNotMatch(txt, /Current/);
});

test("Turkish: hero lines and the Canyon map legend are translated", async () => {
  const { page } = await openPage("canyon", "tr");
  const lg = await page.locator(".cclg").textContent();
  assert.match(lg, /merkeze giden kırmızı ok/);
  assert.doesNotMatch(lg, /red arrow|Attack/);
  const { page: h } = await openPage("heroes", "tr");
  const body = await h.locator('section[data-v="heroes"]').textContent();
  assert.doesNotMatch(body, /Raises your damage|Lethality and damage procs/);
});

test("Foundry call-up uses the same name as the page in Turkish", async () => {
  const { page } = await openPage("foundry", "tr");
  assert.doesNotMatch(await page.locator('section[data-v="foundry"]').textContent(), /Dökümhane/);
});

test("Rallies hero buttons are big enough to tap", async () => {
  const { page } = await openPage("rally");
  const hs = await page.$$eval(".jch button", bs => bs.filter(b => b.offsetParent).map(b => b.getBoundingClientRect().height));
  assert.ok(hs.length > 0);
  assert.ok(hs.every(x => x >= 44), hs.join(","));
});
