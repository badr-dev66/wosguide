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
  await page.selectOption('[data-hc="gl0"]', "120");   // goggles, empower 20
  await page.selectOption('[data-hc="gm0"]', "10");    // mastery 5.1, +52%
  await page.selectOption('[data-hc="gl1"]', "100");   // gloves, Mythic 100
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
  await page.fill("#q", "widget");
  await page.waitForSelector("#qList li");
  assert.match(await page.locator("#qList li").first().textContent(), /Hero calculator/);
});
