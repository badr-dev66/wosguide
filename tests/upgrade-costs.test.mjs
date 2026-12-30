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
const unfold = (p, inside) => p.evaluate(sel => { for (let d = document.querySelector(sel).closest("details"); d; d = d.parentElement.closest("details")) d.open = true; }, inside);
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

test("several buildings: three camps and the Embassy from FC4 to FC7", async () => {
  const { page, errors } = await openPage();
  await page.click('[data-ucm="1"]');
  const tot = () => page.locator("#ucTot").innerText().then(x => x.replace(/\s+/g, " "));
  assert.match(await tot(), /^Fire Crystals 5,833 Refined Fire Crystals 218 /);
  assert.match(await result(page), /Embassy 910 Fire Crystals \+ 32 Refined/);
  assert.match(await result(page), /Lancer Camp 1,641 Fire Crystals \+ 62 Refined/);
  assert.match(await result(page), /Furnace is not in this total/);
  // adding the Furnace
  await page.click('[data-ucon="0"]');
  assert.match(await tot(), /^Fire Crystals 9,488 Refined Fire Crystals 368 /);
  assert.doesNotMatch(await result(page), /Furnace is not in this total/);
  await page.click('[data-ucon="0"]');
  // one building already at FC 5
  await page.click("#ucEach > summary");
  await page.selectOption('[data-ucx="f"][data-ucb="1"]', { label: "FC 5" });
  assert.match(await tot(), /^Fire Crystals 5,418 Refined Fire Crystals 218 /);
  // what the player already has, kept after a reload
  await page.fill('[data-ucown="ucFc"]', "5000"); await page.press('[data-ucown="ucFc"]', "Tab");
  assert.match(await page.locator("#ucFcMiss").innerText(), /418 FC and 218 Refined/);
  await page.reload(); await page.waitForSelector("#ucFcMiss");
  assert.match(await tot(), /^Fire Crystals 5,418 /);
  assert.ok(await page.locator('[data-ucx="f"][data-ucb="1"]').isVisible(), "a building at its own level is not hidden");
  // "All from" puts every building on the same level again
  await page.selectOption('[data-uc="mf"]', { label: "FC 6" });
  assert.match(await tot(), /^Fire Crystals 1,728 Refined Fire Crystals 130 /);
  assert.deepEqual(errors, []);
});

test("several buildings: lower tops, War Academy and nothing picked", async () => {
  const { page, errors } = await openPage();
  await page.click('[data-ucm="1"]');
  for (const i of [1, 4, 5, 6]) await page.click(`[data-ucon="${i}"]`);
  assert.match(await result(page), /Pick at least one building/);
  await page.click('[data-ucon="2"]');
  assert.match(await result(page), /Research Center Already at its top level/);
  await page.click("#ucEach > summary");
  await page.selectOption('[data-uc="mf"]', { label: "Level 30" });
  await page.click('[data-ucon="7"]');
  assert.match(await page.locator('[data-ucx="f"][data-ucb="7"] option:checked').innerText(), /Not built/);
  await page.selectOption('[data-uc="mt"]', { label: "Level 10" });
  assert.doesNotMatch(await result(page), /undefined|NaN/);
  assert.deepEqual(errors, []);
});

test("Refined Crystals planner: weeks and cost at each pace", async () => {
  const { page, errors } = await openPage();
  const row = m => page.locator(`[data-rfp="${m}"]`).innerText().then(x => x.replace(/\s+/g, " "));
  await unfold(page, "#rfN");
  await page.fill("#rfN", "218");
  // one speed shows, the others are folded and stay open while typing
  const seen = () => page.$$eval("[data-rfp]", r => r.filter(x => x.checkVisibility()).map(x => x.dataset.rfp));
  assert.deepEqual(await seen(), ["20"]);
  await page.click("#rfOut summary");
  await page.fill("#rfN", ""); await page.fill("#rfN", "218");
  assert.equal((await seen()).length, 6, "still open after emptying the field");
  await page.click('.lang button[data-lang="es"]'); await page.click('.lang button[data-lang="en"]');
  assert.deepEqual(await seen(), ["20", "1", "14", "40", "60", "94"]);
  // 26 a week: 19 x 20 + 10, then 6 half-price at 25 = 540 for 20 x 1.45 + 6 x 2.15 = 41.9
  assert.match(await row(20), /540 Fire Crystals for about 42 Refined Time with average luck 5 weeks \+ 1 day Fire Crystals spent 2,810/);
  assert.match(await row(1), /70 Fire Crystals for about 10 Refined/);
  assert.match(await row(14), /330 Fire Crystals for about 29 Refined/);
  assert.match(await row(40), /1,690 Fire Crystals for about 91 Refined/);
  assert.match(await row(60), /3,780 Fire Crystals for about 156 Refined/);
  assert.match(await row(94), /8,710 Fire Crystals for about 279 Refined Time with average luck 1 day /);
  // kept after a reload; zero and silly numbers don't break it
  await page.reload(); await page.waitForSelector("#rfN", { state: "attached" });
  await unfold(page, "#rfN");
  assert.equal(await page.inputValue("#rfN"), "218");
  for (const v of ["1", "-5", "99999999", ""]) { await page.fill("#rfN", v); assert.doesNotMatch(await page.locator("#rfOut").innerText(), /NaN|undefined|Infinity/); }
  assert.match(await page.locator("#rfOut").innerText(), /Type how many/);
  await page.fill("#rfN", "99999999"); await page.press("#rfN", "Tab");
  assert.equal(await page.inputValue("#rfN"), "99999");
  for (const l of ["es", "tr"]) { await page.click(`.lang button[data-lang="${l}"]`); assert.doesNotMatch(await page.locator("#rfBox").innerText(), /NaN|undefined|Super Refinement works/); }
  assert.deepEqual(errors, []);
});

test("the building calculator sends its missing Refined to the planner", async () => {
  const { page } = await openPage();
  assert.equal(await page.locator("[data-rfuse]").count(), 0);
  await page.click('[data-ucm="1"]');
  await page.fill('[data-ucown="ucRfc"]', "18"); await page.press('[data-ucown="ucRfc"]', "Tab");
  await page.click("[data-rfuse]");
  assert.equal(await page.inputValue("#rfN"), "200");
  assert.equal(await page.evaluate(() => document.activeElement.id), "rfN");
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

test("the building planners show only under Buildings", async () => {
  const { page, errors } = await openPage();
  const shown = () => page.evaluate(() => ["h_rfc", "h_upg", "h_speed"].filter(k => document.querySelector(`[data-i="${k}"]`).offsetParent));
  const all = ["h_rfc", "h_upg", "h_speed"];
  assert.deepEqual(await shown(), all);
  for (const t of ["g", "c", "h", "p"]) { await page.click(`[data-uct="${t}"]`); assert.deepEqual(await shown(), [], t); }
  await page.reload(); await page.waitForSelector("#ucBox [data-uct]");
  assert.deepEqual(await shown(), [], "Pets after a reload");
  await page.click('[data-uct="b"]');
  assert.deepEqual(await shown(), all);
  // from the Pets page
  await page.goto(site.base + "#pets");
  await page.locator("#petBox details:has([data-petc]) > summary").first().click();
  await page.locator("[data-petc]").first().click();
  await page.waitForSelector('[data-uct="p"][aria-pressed="true"]');
  assert.deepEqual(await shown(), []);
  assert.deepEqual(errors, []);
});

test("a link to a planner opens it when another tab was saved", async () => {
  const { page } = await openPage();
  for (const k of ["h_rfc", "h_upg", "h_speed"]) {
    await page.click('[data-uct="p"]');
    assert.equal(await page.locator(`details:has(> summary [data-i="${k}"])`).getAttribute("open"), null, k + " starts folded");
    await page.evaluate(k => { location.hash = "#costs~" + k; }, k);
    await page.waitForFunction(k => { const e = document.querySelector(`[data-i="${k}"]`); if (!e.offsetParent) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight && e.closest("details").open; }, k);
  }
  // choosing Pets afterwards sticks, also when the page is drawn again
  await page.click('[data-uct="p"]');
  await page.click('.lang button[data-lang="es"]');
  assert.equal(await page.getAttribute('[data-uct="p"]', "aria-pressed"), "true");
});

test("the page is short on a phone and the biggest totals fit their boxes", async () => {
  const { page } = await openPage();
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight) < 2000);
  await page.click('[data-ucm="1"]');
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight) < 2600);
  for (const i of DATA.buildings.keys()) if (await page.getAttribute(`[data-ucon="${i}"]`, "aria-pressed") !== "true") await page.click(`[data-ucon="${i}"]`);
  await page.selectOption('[data-uc="mf"]', "-1");
  await page.selectOption('[data-uc="mt"]', { label: "FC 10" });
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.deepEqual(await page.$$eval("#ucTot b", b => b.filter(x => x.scrollWidth > x.clientWidth).map(x => x.textContent)), [], String(width));
  }
});
