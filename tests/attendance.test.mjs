// Attendance for Foundry and Canyon: untick who missed, save, count over battles, edit, delete, and survive damaged data.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const row = (n, l = 0) => ({ n, l, p: 100, a: 0, c: 0 });
const roster = o => ({ name: "A", mode: "atk", leaders: "", march: 2, mem: [], ...o });
async function openPage(hash, list, lang = "en") {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, timezoneId: "America/New_York" }), errors = [];
  await ctx.route(u => !u.href.startsWith(site.base), r => r.abort());
  await ctx.addInitScript(([lang, list]) => { if (localStorage.getItem("wosguia.v1")) return; localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "", open: "2026-01-01", perfil: "f2p", stars: {}, ej: false, lang })); localStorage.setItem("wosguia.rosters", JSON.stringify({ cur: 0, list })); }, [lang, list]);
  const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
  await page.clock.setFixedTime(new Date("2027-01-10T18:00:00Z"));
  await page.goto(site.base + hash); await page.waitForTimeout(250);
  return { page, errors };
}
const saved = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem("wosguia.rosters")).list[0].at?.[k], k);
const day = (page, k, d) => page.locator(`[data-atd="${k}"]`).fill(d);

for (const [hash, k, key] of [["#foundry", "f", "fs"], ["#canyon", "c", "cs"]]) test(`${hash}: misses are counted over battles and shown next to the name`, async () => {
  const { page, errors } = await openPage(hash, [roster({ [key]: [row("Ana"), row("Omar"), row("Zoë", 1)] })]);
  await page.click(`#at${k}Box summary`);
  await page.evaluate(k => { window.dateField = document.querySelector(`[data-atd="${k}"]`); }, k); await day(page, k, "2027-01-03");
  assert.equal(await page.evaluate(() => dateField.isConnected), true, "the date wheel is not redrawn while in use"); await page.uncheck(`[data-aton="${k}"][data-n="Omar"]`);
  assert.match(await page.textContent(`#at${k}N`), /2 of 3 came/);
  await page.click(`[data-atsave="${k}"]`); assert.equal(await page.textContent(`#at${k}Msg`), "Saved.");
  await day(page, k, "2027-01-10"); assert.equal(await page.isChecked(`[data-aton="${k}"][data-n="Omar"]`), true, "a new battle starts with everyone ticked");
  await page.uncheck(`[data-aton="${k}"][data-n="Omar"]`); await page.uncheck(`[data-aton="${k}"][data-n="Zoë"]`); await page.click(`[data-atsave="${k}"]`);
  assert.deepEqual(await saved(page, k), [{ d: "2027-01-10", m: [["Ana", 1], ["Omar", 0], ["Zoë", 0]] }, { d: "2027-01-03", m: [["Ana", 1], ["Omar", 0], ["Zoë", 1]] }]);
  assert.deepEqual(await page.$$eval(`#at${k}Box .atm`, e => [...e[0].children].map(x => x.textContent)), ["Omarmissed 2 of 2", "Zoëmissed 1 of 2"]);
  assert.match(await page.textContent(".fjt"), /Omar.*missed 2 of 2/);
  assert.equal(await page.isVisible(`[data-atsave="${k}"]`), true, "the box stays open");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.reload(); await page.waitForTimeout(250); assert.match(await page.textContent(".fjt"), /Omar.*missed 2 of 2/);
  assert.deepEqual(errors, []);
});

test("saving the same day twice corrects it instead of counting twice; edit keeps that battle's names; delete asks first", async () => {
  const { page } = await openPage("#foundry", [roster({ fs: [row("Ana"), row("Omar")] })]);
  await page.click("#atfBox summary"); await page.uncheck('[data-n="Ana"]'); await page.click("[data-atsave]");
  await page.check('[data-n="Ana"]'); await page.click("[data-atsave]");
  assert.deepEqual(await saved(page, "f"), [{ d: "2027-01-10", m: [["Ana", 1], ["Omar", 1]] }]);
  await page.click("#fjClr"); await page.click("#fjClr");
  assert.equal((await saved(page, "f")).length, 1, "clearing sign-ups keeps attendance");
  await page.click("[data-ated]"); await page.uncheck('[data-n="Omar"]'); await page.click("[data-atsave]");
  assert.deepEqual((await saved(page, "f"))[0].m, [["Ana", 1], ["Omar", 0]]);
  await page.click("[data-atdel]"); assert.equal((await saved(page, "f")).length, 1);
  await page.click("[data-atdel]"); assert.deepEqual(await saved(page, "f"), []);
});

test("a future day is refused, only the last 20 battles stay, and an older one is not reported as saved", async () => {
  const at = { f: Array.from({ length: 20 }, (_, i) => ({ d: `2026-12-${String(i + 5).padStart(2, "0")}`, m: [["Ana", 1]] })), c: [] };
  const { page } = await openPage("#foundry", [roster({ fs: [row("Ana")], at })]);
  await page.click("#atfBox summary"); await day(page, "f", "2027-02-01");
  assert.match(await page.textContent("#atfMsg"), /today or an earlier day/); assert.equal(await page.inputValue('[data-atd="f"]'), "2027-01-10");
  await page.click("[data-atsave]"); const b = await saved(page, "f"); assert.deepEqual([b.length, b[0].d, b[19].d], [20, "2027-01-10", "2026-12-06"]);
  await day(page, "f", "2026-11-01"); await page.click("[data-atsave]");
  assert.match(await page.textContent("#atfMsg"), /Not saved/); assert.equal((await saved(page, "f")).length, 20);
});

test("damaged attendance data and names with code in them do no harm, in all languages", async () => {
  const bad = [null, 7, { d: "2027-13-40", m: [] }, { d: 5, m: [] }, { d: "2027-01-03", m: [null, [5, 1], ["", 1], ["<img src=x onerror=alert(1)>", 0]] }, { d: "2027-01-03", m: [["Twice", 0]] }];
  for (const lang of ["en", "es", "tr"]) {
    const { page, errors } = await openPage("#foundry", [roster({ at: { f: bad, c: "x" } })], lang);
    await page.click("#atfBox summary");
    assert.equal(await page.locator("#atfBox img").count(), 0); assert.equal(await page.locator("[data-ated]").count(), 1);
    assert.doesNotMatch(await page.textContent("#atfBox"), /undefined|NaN|Twice/); assert.deepEqual(errors, []);
  }
});
