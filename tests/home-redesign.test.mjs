// The "Signal fire" home page: state number typed on Home, folded search and bottom menu on phones, daily reset clock.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startSite } from "./helpers.mjs";

let server, base, browser;
before(async () => { ({ server, base } = await startSite()); browser = await chromium.launch(); });
after(async () => { await browser?.close(); server?.close(); });

async function openPage(hash = "#home", { width = 390, saved, now } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width, height: 844 } });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  if (saved) await ctx.addInitScript(s => { if (!localStorage.getItem("wosguia.v1")) localStorage.setItem("wosguia.v1", JSON.stringify(s)); }, saved);
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on("pageerror", e => errors.push(e.message));
  if (now) await page.clock.setFixedTime(new Date(now));
  await page.goto(base + hash);
  return { page, errors };
}
const state = page => page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.v1")));

test("typing the state number on Home saves it and opens Today", async () => {
  const { page, errors } = await openPage();
  await page.fill("#hEstado", "2000");
  await page.press("#hEstado", "Enter");
  await page.waitForFunction(() => location.hash === "#hoy");
  const s = await state(page);
  assert.equal(s.estado, "2000"); assert.equal(s.open, "2024-11-01"); assert.equal(s.ej, false);
  assert.ok(!await page.locator("#demo").isVisible(), "no longer sample data");
  assert.match(await page.innerText("#sum"), /2000/);
  assert.deepEqual(errors, []);
});

test("a state with no known date goes to My data and stays marked as sample", async () => {
  const { page } = await openPage();
  await page.fill("#hEstado", "99999");
  await page.click("#stForm button");
  await page.waitForFunction(() => location.hash === "#datos");
  assert.equal(await page.inputValue("#fEstado"), "99999");
  assert.ok(await page.locator("#demo").isVisible());
});

test("an empty or zero state number saves nothing", async () => {
  const { page } = await openPage();
  for (const v of ["", "0", "abc"]) { await page.fill("#hEstado", v); await page.click("#stForm button"); }
  assert.equal(await page.evaluate(() => location.hash), "#home");
});

test("a state day typed by the player is never replaced by the estimate", async () => {
  const { page } = await openPage("#home", { saved: { open: "2024-07-20", openSrc: "me", ej: false, perfil: "f2p", stars: {} } });
  await page.fill("#hEstado", "2000"); await page.click("#stForm button");
  await page.waitForFunction(() => location.hash === "#hoy");
  assert.equal((await state(page)).open, "2024-07-20");
});

test("phones: the menu sits at the bottom and search opens from the header", async () => {
  const { page } = await openPage();
  const r = await page.$eval("#grps", e => { const r = e.getBoundingClientRect(); return [r.bottom, innerHeight, getComputedStyle(e).position]; });
  assert.equal(r[0], r[1]); assert.equal(r[2], "fixed");
  assert.ok(!await page.locator("#q").isVisible());
  await page.click("#qBtn");
  assert.equal(await page.evaluate(() => document.activeElement.id), "q");
  await page.fill("#q", "bear"); await page.press("#q", "Enter");
  await page.waitForFunction(() => location.hash.startsWith("#bear"));
  await page.locator("#q").waitFor({ state: "hidden" }); // folds away again
});

test("the account line moves between Home and the header", async () => {
  const { page, errors } = await openPage();
  assert.equal(await page.locator("#homeAcc #sum").count(), 1);
  for (const l of ["es", "tr", "en"]) await page.click(`[data-lang="${l}"]`);
  assert.equal(await page.locator("#sum").count(), 1);
  await page.evaluate(() => { location.hash = "#bear"; });
  await page.waitForSelector(".top #sum b");
  await page.evaluate(() => { location.hash = "#home"; });
  await page.waitForSelector("#homeAcc #sum b");
  assert.deepEqual(errors, []);
});

test("daily reset clock counts to 00:00 UTC", async () => {
  const { page } = await openPage("#home", { now: "2026-12-26T13:30:00Z" });
  assert.equal(await page.innerText("#trkT"), "10h 30m");
  assert.equal(await page.locator(".hreset .trk i").count(), 12);
  assert.equal(await page.locator(".hreset .trk i.on").count(), 6);
});

test("nothing is wider than the screen, in three languages", async () => {
  for (const width of [320, 360, 390, 899, 900, 1280]) {
    const { page } = await openPage("#home", { width });
    for (const l of ["en", "es", "tr"]) {
      await page.click(`[data-lang="${l}"]`);
      const o = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.querySelector(".lang").getBoundingClientRect().right - innerWidth]);
      assert.ok(o[0] <= 0 && o[1] <= 0, `${width} ${l} ${o}`);
    }
  }
});

test("phones: the button leaves the furnace in the picture uncovered", async () => {
  for (const width of [320, 390, 430]) {
    const { page } = await openPage("#home", { width });
    for (const l of ["en", "es", "tr"]) {
      await page.click(`[data-lang="${l}"]`);
      const gap = await page.evaluate(() => document.querySelector(".hfire").getBoundingClientRect().bottom - document.querySelector(".hfire .btn").getBoundingClientRect().bottom);
      assert.ok(gap >= width * .6, `${width} ${l}: ${gap}`);
    }
  }
});

test("What's new: every link opens its tool, in three languages", async () => {
  const { page, errors } = await openPage("#home", { now: "2026-12-30T12:00:00Z", saved: { estado: "2000", open: "2024-11-01", ej: false, perfil: "f2p", stars: {} } });
  for (const [l, title] of [["en", "What's new"], ["es", "Novedades"], ["tr", "Yenilikler"]]) {
    await page.click(`[data-lang="${l}"]`);
    assert.equal(await page.innerText("#homeBox .hnew b"), title);
  }
  await page.click('[data-lang="en"]');
  const opens = {
    "King of Icefield": "#koiBox",
    "Only the Furnace": '#ucBox [data-ucm="2"][aria-pressed="true"]',
    "SvS battle plan": "#svsBattleCard",
    "Several buildings": '#ucBox [data-ucm="1"][aria-pressed="true"]',
    "Refined Crystals": "#rfBox",
    "Transfer": "#tgBox",
    "Pets": "#petBox",
  };
  assert.deepEqual(await page.locator("#homeBox .hnew a").allInnerTexts(), Object.keys(opens));
  for (const [view, box] of [["#home", "#homeBox"], ["#hoy", "#hoyNews"]]) for (const [name, sel] of Object.entries(opens)) {
    await page.evaluate(v => { location.hash = v; }, view);
    await page.click(`${box} .hnew a:text-is("${name}")`);
    await page.locator(sel).waitFor();
    await page.waitForFunction(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, sel);
  }
  assert.deepEqual(errors, []);
});

test("What's new: an address opens its option in a new tab too, and Today is wide enough", async () => {
  for (const [hash, k] of [["#costs-several", 1], ["#costs-furnace", 2]]) {
    const { page, errors } = await openPage(hash);
    await page.locator(`#ucBox [data-ucm="${k}"][aria-pressed="true"]`).waitFor();
    assert.deepEqual(errors, []);
  }
  const { page } = await openPage("#hoy", { width: 320, now: "2026-12-30T12:00:00Z" });
  for (const l of ["en", "es", "tr"]) {
    await page.click(`[data-lang="${l}"]`);
    assert.equal(await page.locator("#hoyNews .hnew a").count(), 7);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), l);
  }
});

test("What's new goes away by itself after 30 days", async () => {
  const { page } = await openPage("#home", { now: "2027-01-30T12:00:00Z" });
  await page.locator(".hlaunch").waitFor();
  await page.evaluate(() => { location.hash = "#hoy"; });
  await page.locator("#hoyList").waitFor();
  assert.equal(await page.locator(".hnew").count(), 0);
});
