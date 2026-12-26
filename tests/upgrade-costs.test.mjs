// Upgrade costs: buildings, chief gear, charms and hero gear, from data/upgrades.json.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const DATA = JSON.parse(readFileSync(new URL("../data/upgrades.json", import.meta.url)));
async function openPage() {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + "#costs");
  await page.waitForSelector("#ucBox [data-uct]");
  return { page, errors };
}
// The results without the dropdown option lists.
const result = p => p.evaluate(() => { const c = document.querySelector("#ucBox .tl").cloneNode(true); c.querySelectorAll("label").forEach(x => x.remove()); const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) out.push(w.currentNode.data); return out.join(" ").replace(/\s+/g, " "); });

test("the data file has the buildings and every upgrade step", () => {
  assert.equal(DATA.buildings.length, 18);
  assert.equal(DATA.buildings[0].n, "Furnace");
  assert.equal(DATA.buildings[0].r.length, 80);
  assert.equal(DATA.gear.length, 150);
  assert.equal(DATA.charm.length, 75);
  assert.equal(DATA.hero.enh.length, 100);
  assert.equal(DATA.hero.mast.length, 84);
  assert.equal(DATA.hero.emp.length, 100);
  assert.match(DATA._about, /MIT License/);
});

test("Furnace 25 to 30 adds up the five levels", async () => {
  const { page, errors } = await openPage();
  const t = await result(page);
  assert.match(t, /Furnace: Level 25 → Level 30/);
  assert.match(t, /Wood 970,000,000/);
  assert.match(t, /Coal 198,000,000/);
  assert.match(t, /Iron 49,500,000/);
  assert.match(t, /Build time: 149d 5h/);
  await page.selectOption('[data-uc="bt"]', { label: "FC 5" });
  assert.match(await result(page), /Fire Crystals 5,715/);
  assert.deepEqual(errors, []);
});

test("changing the building resets the goal to its top level", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-uc="bi"]', { label: "Barricade" });
  assert.match(await result(page), /Barricade: .* → Level 10/);
});

test("chief gear: materials, SvS points and pieces", async () => {
  const { page } = await openPage();
  await page.click('[data-uct="g"]');
  let t = await result(page);
  assert.match(t, /Nothing yet → Mythic T1 1★/);
  assert.match(t, /Hardened Alloy 239,500 Polishing Solution 2,400 Design Plans 900/);
  assert.match(t, /points 3,114,000/);
  await page.selectOption('[data-uc="gn"]', "6");
  t = await result(page);
  assert.match(t, /Hardened Alloy 1,437,000/);
  assert.match(t, /points 18,684,000/);
  assert.match(t, /\+8% Defense with 3 pieces/);
});

test("charms count 70 points per score point", async () => {
  const { page } = await openPage();
  await page.click('[data-uct="c"]');
  const t = await result(page);
  assert.match(t, /Charm Guide 345 Charm Design 510/);
  assert.match(t, /points 2,187,500/);
});

test("hero gear: enhancement, mastery and empowerment", async () => {
  const { page } = await openPage();
  await page.click('[data-uct="h"]');
  assert.match(await result(page), /Enhancement XP 73,320/);
  await page.selectOption('[data-uc="hmt"]', "84");
  await page.selectOption('[data-uc="hpt"]', "100");
  await page.selectOption('[data-uc="hn"]', "4");
  const t = await result(page);
  assert.match(t, /Enhancement XP 2,297,480/);
  assert.match(t, /Essence Stones 8,400/);
  assert.match(t, /Mythic Hero Gear Chests 360/);
  assert.match(t, /Mithril 600/);
});

test("choices are kept and work in three languages", async () => {
  const { page } = await openPage();
  await page.click('[data-uct="c"]');
  await page.reload(); await page.waitForSelector("#ucBox [data-uct]");
  assert.equal(await page.getAttribute('[data-uct="c"]', "aria-pressed"), "true");
  for (const [l, w, m] of [["es", "Costes de mejora", /Guía de amuleto/], ["tr", "Geliştirme maliyetleri", /Tılsım Rehberi/]]) {
    await page.click(`.lang button[data-lang="${l}"]`);
    assert.equal((await page.locator('section[data-v="costs"] h2').textContent()).trim(), w);
    const t = await result(page);
    assert.match(t, m);
    assert.doesNotMatch(t, /undefined|NaN/);
  }
});

test("search finds upgrade costs", async () => {
  const { page } = await openPage();
  await page.goto(site.base + "#home");
  await page.click("#qBtn"); await page.fill("#q", "fire crystal");
  await page.waitForSelector("#qList li");
  assert.match(await page.locator("#qList").textContent(), /Upgrade costs/);
});
