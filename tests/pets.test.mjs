// The Pets page: what is out in the player's state, the skills, and the link to the costs.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const DATA = JSON.parse(readFileSync(new URL("../data/upgrades.json", import.meta.url)));
const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
async function openPage(hash, state, width = 390) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width, height: 844 } });
  await ctx.route(u => !u.href.startsWith(site.base), r => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + "codes/");
  await page.evaluate(s => { localStorage.setItem("wosguia.snow", "0"); if (s) localStorage.setItem("wosguia.v1", JSON.stringify(s)); }, state);
  await page.goto(site.base + hash);
  return { page, errors, ctx };
}

test("the page has the same 14 pets, levels and requirements as the cost data", async () => {
  const { page, errors, ctx } = await openPage("#pets");
  const got = await page.$$eval("#petBox details", a => a.map(x => [x.querySelector("summary b").textContent, x.textContent.replace(/\s+/g, " ")]));
  assert.deepEqual(got.map(g => g[0]), DATA.pets.map(p => p[0]));
  const timeline = readFileSync(new URL("../index.html", import.meta.url), "utf8").match(/const TLM=[\s\S]*?\]\];/)[0];
  DATA.pets.forEach((p, i) => {
    const t = got[i][1], day = +/about state day (\d+)/.exec(t)[1];
    assert.match(t, new RegExp(`Highest level: ${p[2]} `.trim()), p[0]);
    if (p[4] >= 0) { assert.equal(p[4], i - 1); assert.ok(t.includes(`${got[i - 1][0]} at level ${p[5]},`), p[0]); }
    // the day is the one on the Timeline
    assert.ok([...timeline.matchAll(/\[(\d+),\["([^"]*)"/g)].some(m => +m[1] === day && m[2].includes(p[0])), p[0]);
  });
  assert.deepEqual(errors, []); await ctx.close();
});

test("it follows the player's state day, and asks for the state when there is none", async () => {
  let { page, ctx } = await openPage("#pets", { open: ago(150), openSrc: "me", estado: "1532", stars: {} });
  assert.match(await page.textContent("#petBox .weak"), /State day 150: 9 of 14 pets are out.*Next: Iron Rhino, Saber-tooth Tiger, in about 47 days.*Snow Ape at level 30/);
  assert.equal(await page.locator("#petBox .tag.on").count(), 9);
  await ctx.close();
  ({ page, ctx } = await openPage("#pets", { open: ago(900), openSrc: "me", estado: "100", stars: {} }));
  assert.match(await page.textContent("#petBox .weak"), /14 of 14 pets are out$/);
  await ctx.close();
  ({ page, ctx } = await openPage("#pets"));
  assert.equal(await page.locator('#petBox .weak a[href="#datos"]').count(), 1);
  assert.equal(await page.locator("#petBox .tag").count(), 0);
  await ctx.close();
});

test("a state opened from a shared link is named", async () => {
  const { page, errors, ctx } = await openPage(`#st=1532.${ago(150)}`, { open: ago(900), openSrc: "me", estado: "100", stars: {} });
  await page.click('#lineBox a[href="#pets"]');
  assert.match(await page.textContent("#petBox .weak"), /viewing State 1532 from a shared link.*State day 150: 9 of 14/);
  assert.deepEqual(errors, []); await ctx.close();
});

test("the cost button opens that pet with the right goal", async () => {
  const { page, errors, ctx } = await openPage("#pets");
  for (const [name, goal] of [["Cave Hyena", "10 · advanced"], ["Giant Tapir", "15"], ["Cave Lion", "30"], ["Frostscale Chameleon", "10 · advanced"]]) {
    await page.evaluate(() => { location.hash = "#pets"; });
    const card = page.locator("#petBox details", { has: page.locator("summary b", { hasText: name }) });
    await card.locator("summary").click(); await card.locator("[data-petc]").click();
    await page.waitForSelector('[data-uc="pi"]');
    assert.deepEqual(await page.$$eval('[data-uc="pi"],[data-uc="pf"],[data-uc="pt"]', a => a.map(x => x.selectedOptions[0].textContent)), [name, "1", goal]);
  }
  assert.deepEqual(errors, []); await ctx.close();
});

test("search and the Timeline lead to it", async () => {
  const { page, ctx } = await openPage("#linea");
  await page.click('#lineBox a[href="#pets"]');
  await page.waitForFunction(() => document.querySelector('section[data-v="pets"]').classList.contains("on"));
  await page.evaluate(() => { location.hash = "#home"; });
  await page.click("#qBtn"); await page.fill("#q", "pets");
  assert.equal(await page.locator("#qList li b").first().textContent(), "Pets");
  await ctx.close();
});

test("it fits phones and computers in every language, with everything open", async () => {
  await Promise.all(["en", "es", "tr"].flatMap(l => [320, 390, 1280].map(async w => {
    const { page, errors, ctx } = await openPage(`?lang=${l}#pets`, { open: ago(150), openSrc: "me", estado: "1532", stars: {} }, w);
    await page.$$eval("#petBox details", a => a.forEach(x => { x.open = true; }));
    const r = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth, raw: /undefined|NaN|\[object/.test(document.body.innerText), small: [...document.querySelectorAll("#petBox a.btn,#petBox summary")].filter(b => b.getBoundingClientRect().height < 40).length }));
    assert.deepEqual(r, { wide: false, raw: false, small: 0 }, l + w);
    assert.deepEqual(errors, []); await ctx.close();
  })));
});
