// Team Alfa ideas (ALFA-78): Start here, codes on Today, smaller phone top, new names,
// alliance tabs by next event, floating search, Goals inside Upgrade tips.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
async function openPage(hash = "", { viewport, init } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: viewport || { width: 360, height: 740 } });
  await ctx.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash); await page.waitForTimeout(250);
  return { page, errors };
}
const saved = () => localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "1532", open: "2024-07-20", openSrc: "me", perfil: "f2p", stars: {} }));

test("new players get a Start here box on Home; it is gone once the state is saved", async () => {
  const { page, errors } = await openPage("#home");
  const box = page.locator(".hstart");
  assert.ok(await box.isVisible());
  assert.deepEqual(await box.locator("a").evaluateAll(as => as.map(a => a.getAttribute("href"))), ["#datos", "#hoy", "#guia"]);
  const { page: p2 } = await openPage("#home", { init: saved });
  assert.equal(await p2.locator(".hstart").count(), 0);
  assert.deepEqual(errors, []);
});

test("the site opens on Today once the state is saved, and Home before that", async () => {
  const { page } = await openPage("");
  assert.ok(await page.locator('section[data-v="home"]').isVisible());
  const { page: p2 } = await openPage("", { init: saved });
  assert.ok(await p2.locator('section[data-v="hoy"]').isVisible());
});

test("Today shows the gift codes with copy buttons", async () => {
  const { page } = await openPage("#hoy");
  const n = await page.locator("#hoyCodes [data-code]").count();
  assert.ok(n > 0);
  assert.ok(await page.locator('#hoyCodes a[href="#codigos"]').isVisible());
});

test("phones: the page starts much higher", async () => {
  for (const h of ["#home", "#svs", "#bear"]) {
    const { page } = await openPage(h);
    const y = await page.evaluate(() => [...document.querySelectorAll("section[data-v]")].find(x => x.offsetParent).getBoundingClientRect().top);
    assert.ok(y < 290, `${h}: ${y}`);
  }
  const { page } = await openPage("#home");
  const hs = await page.$$eval("#grps a, .tabs a:not([hidden])", as => as.map(a => a.getBoundingClientRect().height));
  assert.ok(hs.every(x => x >= 40), hs.join(","));
});

test("clearer names in three languages", async () => {
  const { page } = await openPage("#home", { viewport: { width: 1200, height: 900 } });
  const want = { en: ["My plan", "Upgrade tips"], es: ["Mi plan", "Consejos de mejora"], tr: ["Planım", "Geliştirme ipuçları"] };
  for (const [l, names] of Object.entries(want)) {
    await page.click(`.lang button[data-lang="${l}"]`);
    const got = await page.$$eval('.tabs a[data-v="guia"], section[data-v="guia"] [data-i="tab_power"]', as => as.map(a => a.textContent.trim()));
    assert.deepEqual(got, names, l);
  }
});

test("alliance tabs: the next event comes first, with its day", async () => {
  const { page } = await openPage("#svs");
  const tabs = await page.$$eval('.tabs a[data-g="ally"]', as => as.map(a => [a.dataset.v || a.dataset.x, a.dataset.when || ""]));
  const times = await page.evaluate(() => ["svs", "foundry", "canyon", "bear"].map(v => [v, allyNext(v)?.getTime() ?? Infinity]));
  const order = [...times].sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const ev = tabs.filter(x => x[0] !== "svshist");
  assert.deepEqual(ev.slice(0, 4).map(x => x[0]), order);
  assert.ok(ev.slice(0, 4).every(x => x[1]), JSON.stringify(tabs));
  assert.equal(ev[4][0], "rally", "pages without an event come after");
  const i = tabs.findIndex(x => x[0] === "svs");
  assert.equal(tabs[i + 1][0], "svshist", "SvS history sits right after SvS");
});

test("floating search button appears after scrolling and brings the search back", async () => {
  const { page } = await openPage("#hoy");
  assert.ok(!(await page.locator("#qFab").isVisible()));
  await page.evaluate(() => scrollTo(0, 1500)); await page.waitForTimeout(150);
  assert.ok(await page.locator("#qFab").isVisible());
  await page.click("#qFab"); await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => document.activeElement.id), "q");
});

test("Goals lives inside Gear, and old #goal links still work", async () => {
  const { page } = await openPage("#gear");
  assert.equal(await page.locator("#goalBox").isVisible(), false);
  await page.click('[data-gs="goal"]');
  assert.ok(await page.locator('section[data-v="gear"] #goalBox').isVisible());
  assert.equal(await page.locator('.tabs a[data-v="goal"]').count(), 0);
  const { page: p2 } = await openPage("#goal");
  await p2.waitForFunction(() => location.hash === "#gear");
  assert.ok(await p2.locator("#goalBox").isVisible());
  await p2.goto(site.base + "#hoy"); await p2.waitForTimeout(200);
  await p2.click("#qBtn"); await p2.fill("#q", "mastery");
  assert.match(await p2.locator("#qList li").first().textContent(), /^Goals/);
  await p2.press("#q", "Enter");
  await p2.waitForFunction(() => location.hash === "#gear");
  assert.ok(await p2.locator("#goalBox").isVisible());
});

test("phones: the menu headings show a short name next to the icon", async () => {
  const { page } = await openPage("#home");
  const t = await page.$$eval("#grps a", as => as.map(a => a.innerText.trim()));
  assert.deepEqual(t, ["Start", "Alliance", "Heroes", "Upgrade", "Spend"], JSON.stringify(t));
});
