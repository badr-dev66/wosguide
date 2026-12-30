// Browser tests for the search box.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startSite } from "./helpers.mjs";

let server, base, browser;

before(async () => {
  ({ server, base } = await startSite());
  browser = await chromium.launch();
});

after(async () => { await browser?.close(); server?.close(); });

async function openPage(hash = "") {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort()); // no fonts or analytics
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base + hash);
  return { page, errors };
}

const firstName = page => page.locator("#qList li").first().locator("b").textContent();
const names = page => page.locator("#qList li b").allTextContents();

test('typing "bear" lists Bear Hunt first', async () => {
  const { page, errors } = await openPage();
  await page.fill("#q", "bear");
  assert.equal(await firstName(page), "Bear Hunt");
  assert.equal(await page.getAttribute("#q", "aria-expanded"), "true");
  assert.deepEqual(errors, []);
});

test("clicking a result opens that tab", async () => {
  const { page } = await openPage();
  await page.fill("#q", "codes");
  await page.locator("#qList li").first().click();
  await page.waitForFunction(() => document.querySelector('section[data-v="codigos"]').classList.contains("on"));
  assert.equal(await page.inputValue("#q"), "");
  assert.equal(await page.locator("#qList").isHidden(), true);
});

test("Enter opens the first result", async () => {
  const { page } = await openPage();
  await page.fill("#q", "troops");
  await page.press("#q", "Enter");
  await page.waitForFunction(() => document.querySelector('section[data-v="tropas"]').classList.contains("on"));
});

test("no match says so and escapes the text", async () => {
  const { page } = await openPage();
  await page.fill("#q", "<b>zzz");
  assert.equal(await page.locator("#qList").isHidden(), true);
  assert.match(await page.textContent("#qMsg"), /<b>zzz/);
  assert.equal(await page.locator("#qMsg b").count(), 0);
});

test("odd characters do not throw", async () => {
  const { page, errors } = await openPage();
  for (const c of ["(", "+", "*", "["]) await page.fill("#q", c);
  assert.deepEqual(errors, []);
});

test("spaces only shows nothing", async () => {
  const { page } = await openPage();
  await page.fill("#q", "   ");
  assert.equal(await page.locator("#qList").isHidden(), true);
  assert.equal(await page.textContent("#qMsg"), "");
});

test("Escape closes the list", async () => {
  const { page } = await openPage();
  await page.fill("#q", "bear");
  await page.press("#q", "Escape");
  assert.equal(await page.locator("#qList").isHidden(), true);
  assert.equal(await page.getAttribute("#q", "aria-expanded"), "false");
});


const inView = (page, sel) => page.evaluate(s => {
  const r = document.querySelector(s).getBoundingClientRect();
  return r.top >= 0 && r.top < innerHeight;
}, sel);
const settle = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function chooseUpgradePlanner(page) {
  await page.fill("#q", "upgrade");
  await page.locator("#qList li", { has: page.locator("b", { hasText: "Upgrade planner" }) }).click();
  await settle(page);
}

test('"fc" finds the Upgrade planner', async () => {
  const { page } = await openPage();
  await page.fill("#q", "fc");
  assert.ok((await names(page)).includes("Upgrade planner"), (await names(page)).join(", "));
});

test("choosing a section result scrolls to it", async () => {
  const { page } = await openPage();
  await chooseUpgradePlanner(page);
  assert.equal(await page.locator('section[data-v="costs"]').getAttribute("class"), "on");
  assert.ok(await inView(page, '[data-i="h_upg"]'));
});

test("choosing it again from the same tab still scrolls", async () => {
  const { page } = await openPage();
  await chooseUpgradePlanner(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.ok(!(await inView(page, '[data-i="h_upg"]')), "planner should start out of view");
  await chooseUpgradePlanner(page);
  assert.ok(await inView(page, '[data-i="h_upg"]'));
});

test("old #chat-templates link still works", async () => {
  const { page } = await openPage("#chat-templates");
  await settle(page);
  assert.equal(await page.locator('section[data-v="chat-templates"]').getAttribute("class"), "on");
  assert.ok(await inView(page, '[data-i="h_tpl"]'));
});

// Same folding rule as the page: lower case, no accents, dotless ı as i.
const fold = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");

test("Spanish search ignores accents", async () => {
  const { page } = await openPage();
  await page.click('[data-lang="es"]');
  await page.fill("#q", "heroes");
  assert.ok((await names(page)).includes("Héroes"), (await names(page)).join(", "));
});

test("Turkish search ignores Turkish letters", async () => {
  const { page } = await openPage();
  await page.click('[data-lang="tr"]');
  const label = (await page.textContent('.tabs a[data-v="bear"]')).trim();
  await page.fill("#q", fold(label));
  assert.equal(await firstName(page), label);
});

test("switching language updates open results", async () => {
  const { page } = await openPage();
  await page.fill("#q", "bear");
  await page.click('[data-lang="es"]');
  assert.equal(await firstName(page), "Caza del oso");
});

test("placeholder is translated", async () => {
  const { page } = await openPage();
  await page.click('[data-lang="es"]');
  assert.equal(await page.getAttribute("#q", "placeholder"), "Buscar herramientas…");
  assert.equal(await page.getAttribute("#q", "aria-label"), "Buscar herramientas…");
});

test("arrow keys move through results and Enter opens the chosen one", async () => {
  const { page } = await openPage();
  await page.fill("#q", "planner");
  const second = await page.locator("#qList li").nth(1).getAttribute("data-hash");
  await page.press("#q", "ArrowDown");
  await page.press("#q", "ArrowDown");
  assert.equal(await page.getAttribute("#q", "aria-activedescendant"), "qo1");
  assert.equal(await page.getAttribute("#qo1", "aria-selected"), "true");
  await page.press("#q", "Enter");
  const view = second.slice(1).split("~")[0];
  await page.waitForFunction(v => document.querySelector(`section[data-v="${v}"]`).classList.contains("on"), view);
});

test("ArrowUp from the first wraps to the last", async () => {
  const { page } = await openPage();
  await page.fill("#q", "planner");
  const last = await page.locator("#qList li").last().getAttribute("id");
  await page.press("#q", "ArrowUp");
  assert.equal(await page.getAttribute("#q", "aria-activedescendant"), last);
});

test("result count is announced", async () => {
  const { page } = await openPage();
  await page.fill("#q", "bear");
  assert.match(await page.textContent("#qMsg"), /^\d+ results?$/);
});

test("tapping the menu instead of a result closes the list", async () => {
  const { page } = await openPage();
  await page.fill("#q", "gift");
  await page.locator("#grps a").nth(1).click();
  await page.waitForFunction(() => location.hash !== "");
  await settle(page);
  assert.equal(await page.inputValue("#q"), "");
  assert.equal(await page.locator("#qList").isHidden(), true);
});

test('"fc" puts the Upgrade planner first', async () => {
  const { page } = await openPage();
  await page.fill("#q", "fc");
  assert.equal(await firstName(page), "Upgrade planner");
  for (const q of ["refined crystals", "super refinement", "superrefinamiento"]) {
    await page.fill("#q", q);
    assert.equal(await firstName(page), "Refined Crystals planner", q);
  }
});

test("several words match when each one matches", async () => {
  const { page } = await openPage();
  await page.fill("#q", "fire crystal planner");
  assert.equal(await firstName(page), "Upgrade planner");
});

test('Spanish and Turkish words for "code" find Codes first', async () => {
  const { page } = await openPage();
  for (const q of ["codigo", "kod"]) {
    await page.fill("#q", q);
    assert.equal(await firstName(page), "Codes", q);
  }
});

test("helper-suggested keywords find their tab", async () => {
  const { page } = await openPage();
  for (const [q, tab] of [["ipuclari", "My plan"], ["tier list", "Heroes"], ["sunucu", "My data"], ["p2w", "Spend smart"]]) {
    await page.fill("#q", q);
    assert.equal(await firstName(page), tab, q);
  }
});

test("War Academy words find the path to T11 planner", async () => {
  const { page } = await openPage();
  for (const q of ["war academy", "helios", "t11", "academia guerra", "savas akademisi"]) {
    await page.fill("#q", q);
    assert.equal(await firstName(page), "War Academy", q);
  }
  await page.press("#q", "Enter");
  await page.waitForFunction(() => location.hash === "#academy");
});
