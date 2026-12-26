// Hero calculator: stars, widget and gear, from data/heroes.json.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const DATA = JSON.parse(readFileSync(new URL("../data/heroes.json", import.meta.url)));
async function openPage(hash = "#herocalc", init) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash);
  if (hash === "#herocalc") await page.waitForSelector('#hcBox [data-hc="h"]');
  return { page, errors };
}
const box = p => p.locator("#hcBox").innerText();

test("the data file has every hero, 6 steps per star and 200 gear levels", () => {
  assert.equal(DATA.heroes.length, 68);
  assert.ok(DATA.shards.every(s => s.length === 6));
  assert.equal(DATA.shards.flat().reduce((a, b) => a + b, 0), 1065);
  for (const c of ["I", "L", "M"]) for (const g of ["goggles", "gloves", "belt", "boots"]) assert.equal(DATA.gear[c][g].v.length, 200);
  const j = DATA.heroes.find(h => h.id === "jeronimo");
  assert.deepEqual(j.s, [2128, 2220, 41624, 260.2, 260.2]);
  assert.equal(j.tp.length, 30);
  assert.match(DATA._about, /MIT License/);
});

test("Jeronimo at 4 stars 3/6 with widget level 4", async () => {
  const { page, errors } = await openPage();
  await page.selectOption('[data-hc="h"]', "jeronimo");
  await page.selectOption('[data-hc="st"]', "4");
  await page.selectOption('[data-hc="tr"]', "3");
  await page.selectOption('[data-hc="w"]', "4");
  const t = await box(page);
  assert.match(t, /\+215\.6%/);
  assert.match(t, /next step 100 · to 5 stars 300/);
  assert.match(t, /Attack \+177\.5 · Defense \+232\.5 · Health \+3,487\.5/);
  assert.match(t, /next level 25 · to level 10 225/);
  assert.deepEqual(errors, []);
});

test("a hero without per-star numbers says so instead of guessing", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-hc="h"]', "flint");
  await page.selectOption('[data-hc="st"]', "2");
  await page.selectOption('[data-hc="w"]', "4");
  const t = await box(page);
  assert.match(t, /aren't published for this hero yet/);
  assert.match(t, /Stats for this level aren't published/);
  assert.doesNotMatch(t, /NaN|undefined/);
});

test("gear adds up with mastery, and empowerment bonuses show", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-hc="h"]', "jeronimo");
  await page.click('[data-hcmode="0:2"]');            // goggles: Empower
  await page.click('button.qp[data-qsel="#hcLv0"][data-qv="20"]');  // empower 20
  await page.selectOption('[data-hc="gm0"]', "10");    // mastery 5.1, +52%
  await page.click('[data-hcmode="1:1"]');            // gloves: Mythic
  await page.fill("#hcLv1", "100");
  await page.press("#hcLv1", "Enter");
  await page.locator("#hcLv1").blur();
  const t = await box(page);
  assert.match(t, /Attack \+629 · Defense \+450 · Health \+9,531 · Troop Lethality \+91\.2% · Troop Health \+50%/);
  assert.match(t, /Goggles: Infantry Attack \+20%/);
});

test("choices are kept after a reload, in three languages", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-hc="h"]', "molly");
  await page.selectOption('[data-hc="st"]', "5");
  await page.reload(); await page.waitForSelector('#hcBox [data-hc="h"]');
  assert.equal(await page.inputValue('[data-hc="h"]'), "molly");
  assert.ok(await page.locator('[data-hc="tr"]').isDisabled());
  for (const [l, w] of [["es", "Calculadora de héroe"], ["tr", "Kahraman hesaplayıcı"]]) {
    await page.click(`.lang button[data-lang="${l}"]`);
    assert.equal((await page.locator('section[data-v="herocalc"] h2').textContent()).trim(), w);
    assert.doesNotMatch(await box(page), /undefined|NaN/);
  }
});

test("search finds the hero calculator", async () => {
  const { page } = await openPage("#home");
  await page.click("#qBtn"); await page.fill("#q", "widget");
  await page.waitForSelector("#qList li");
  assert.match(await page.locator("#qList li").first().textContent(), /Hero calculator/);
});

test("gear level: None, Mythic and Empower buttons, then − and + and typing", async () => {
  const { page, errors } = await openPage();
  await page.selectOption('[data-hc="h"]', "jeronimo");
  assert.equal(await page.locator("#hcLv0").count(), 0);          // None: no level box
  await page.click('[data-hcmode="0:1"]');
  assert.equal(await page.inputValue("#hcLv0"), "1");
  await page.click('button.qs[data-qsel="#hcLv0"][data-qd="1"]');
  assert.equal(await page.inputValue("#hcLv0"), "2");
  await page.fill("#hcLv0", "250"); await page.locator("#hcLv0").blur();
  assert.equal(await page.inputValue("#hcLv0"), "100");           // capped at 100
  await page.click('[data-hcmode="0:2"]');                         // Empower keeps the number
  assert.equal(await page.inputValue("#hcLv0"), "100");
  assert.match(await page.locator("#hcBox").innerText(), /Empower level/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.v1")).hc.g[0][0]);
  assert.equal(saved, 200);
  await page.click('[data-hcmode="0:0"]');
  assert.equal(await page.locator("#hcLv0").count(), 0);
  assert.deepEqual(errors, []);
});

test("shards I have: what is still missing", async () => {
  const { chromium, startSite } = await import("./helpers.mjs");
  const site = await startSite(), b = await chromium.launch();
  try {
    const ctx = await b.newContext({ serviceWorkers: "block" });
    await ctx.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("wosguia.v1", JSON.stringify({ open: "2026-07-01", hc: { h: "jeronimo", st: 3, tr: 0 } })); } });
    const p = await ctx.newPage(); await p.goto(site.base + "#herocalc"); await p.waitForSelector('#hcBox [data-hc="sh"]');
    const miss = () => p.locator("#hcShMiss").innerText();
    // 3.0 stars: next step 40, to 5 stars 900
    assert.match(await miss(), /next step: 40 · for 5 stars: 900/);
    await p.fill('[data-hc="sh"]', "100"); await p.locator('[data-hc="sh"]').blur();
    await p.waitForFunction(() => /Still missing for 5 stars: 800/.test(document.getElementById("hcShMiss")?.innerText || ""));
    await p.fill('[data-hc="sh"]', "900"); await p.locator('[data-hc="sh"]').blur();
    await p.waitForFunction(() => /Enough for 5 stars/.test(document.getElementById("hcShMiss")?.innerText || ""));
    await p.reload(); await p.waitForSelector('#hcBox [data-hc="sh"]');
    assert.equal(await p.inputValue('[data-hc="sh"]'), "900");
  } finally { await b.close(); site.server.close(); }
});
