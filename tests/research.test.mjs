// Research calculator, from data/research.json.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const DATA = JSON.parse(readFileSync(new URL("../data/research.json", import.meta.url)));
async function openPage(hash = "#research") {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash);
  if (hash === "#research") await page.waitForSelector('#rsBox [data-rs="c"]');
  return { page, errors };
}
// The results without the dropdown option lists, one space between texts.
const result = p => p.evaluate(() => { const c = document.querySelector("#rsBox .tl").cloneNode(true); c.querySelectorAll("label").forEach(x => x.remove()); const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) out.push(w.currentNode.data); return out.join(" ").replace(/\s+/g, " "); });

test("the data file has every research line and level", () => {
  assert.equal(DATA.nodes.length, 290);
  assert.equal(DATA.nodes.reduce((a, n) => a + n.l.length, 0), 2646);
  assert.deepEqual(DATA.cats.slice(0, 3), ["Battle", "Economy", "Growth"]);
  assert.match(DATA._about, /MIT License/);
});

test("one research from nothing to level 3, then from level 1", async () => {
  const { page, errors } = await openPage();
  let t = await result(page);
  assert.match(t, /Assault Techniques I: Not started → Level 3/);
  assert.match(t, /Meat 46,700 Wood 46,700 Coal 9,300 Iron 2,340 Steel 2,740/);
  assert.match(t, /Research time 19m/);
  assert.match(t, /Research Center needed Level 7/);
  assert.match(t, /Troops Lethality \+1\.5%/);
  await page.selectOption('[data-rs="f"]', "1");
  t = await result(page);
  assert.match(t, /Meat 38,000/);
  assert.match(t, /Troops Lethality \+1%/);
  assert.deepEqual(errors, []);
});

test("the whole Battle tree adds up every level", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-rs="n"]', "-1");
  const t = await result(page);
  assert.match(t, /Battle · everything/);
  assert.match(t, /Meat 901,401,200/);
  assert.match(t, /Steel 16,438,900/);
  assert.match(t, /Infantry Attack \+111\.75%/);
  assert.match(t, /Troops Deployment Capacity \+32,200/);
});

test("a War Academy tree links to the T11 page", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-rs="c"]', { label: "T12 Infantry" });
  const t = await result(page);
  assert.match(t, /Fire Crystal Shards/);
  assert.match(t, /Instant/);
  assert.equal(await page.locator('#rsBox a[href="#academy"]').count(), 1);
});

test("choices are kept and work in three languages", async () => {
  const { page } = await openPage();
  await page.selectOption('[data-rs="c"]', { label: "Growth" });
  await page.reload(); await page.waitForSelector('#rsBox [data-rs="c"]');
  for (const [l, w, m] of [["es", "Calculadora de investigación", /Crecimiento/], ["tr", "Araştırma hesaplayıcı", /Büyüme/]]) {
    await page.click(`.lang button[data-lang="${l}"]`);
    assert.equal((await page.locator('section[data-v="research"] h2').textContent()).trim(), w);
    assert.match(await page.locator('[data-rs="c"] option:checked').textContent(), m);
    assert.doesNotMatch(await result(page), /undefined|NaN/);
  }
});

test("search finds the research calculator", async () => {
  const { page } = await openPage("#home");
  await page.click("#qBtn"); await page.fill("#q", "research");
  await page.waitForSelector("#qList li");
  assert.match(await page.locator("#qList").textContent(), /Research/);
});
