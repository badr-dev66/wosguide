// King of Icefield guide: dates, the day that is open, points, three languages and the ways in.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
async function openAt(time, { hash = "#koi", state = {}, lang = "en", width = 360, tz = "Europe/Madrid", ticks = false } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width, height: 780 }, timezoneId: tz });
  await ctx.route(u => !u.href.startsWith(site.base), r => r.abort());
  await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); },
    { "wosguia.snow": "0", "wosguia.v1": JSON.stringify({ estado: "1532", open: "2024-07-30", openSrc: "me", perfil: "f2p", stars: {}, lang, ...state }) });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await (ticks ? page.clock.install({ time: new Date(time) }) : page.clock.setFixedTime(new Date(time)));
  await page.goto(site.base + hash); await (ticks ? page.locator("#koiDays").waitFor() : page.waitForTimeout(200));
  return { page, errors };
}
const openDay = page => page.locator("#koiDays details[open] summary").allInnerTexts();

test("before it starts: date, what to save, and the hero of the state's generation", async () => {
  const { page, errors } = await openAt("2026-12-30T08:00:00Z");
  const t = await page.innerText("#koiBox");
  assert.match(t, /Starts: Mon,? 11 Jan, 01:00 \(00:00 UTC\)/);
  assert.match(t, /Save before it starts/);
  assert.match(t, /SvS preparation starts on Mon,? 25 Jan/);
  // state day 895 on 11 January 2027: generation 12
  assert.match(t, /shards of Ligeia/);
  assert.equal(await page.locator("#koiDays details").count(), 7);
  assert.match(await page.locator('.tabs a[aria-current="page"]').innerText(), /Today/);
  assert.equal(await page.title(), "King of Icefield | WOS Guide");
  assert.deepEqual(errors, []);
});

test("during the event: today's day is open, and it changes at 00:00 UTC", async () => {
  let { page } = await openAt("2027-01-13T23:59:00Z");
  assert.match((await openDay(page)).join(), /^Wednesday · Basic Skills Up Today$/);
  assert.ok(!(await page.innerText("#koiBox")).includes("Save before it starts"));
  ({ page } = await openAt("2027-01-14T00:01:00Z"));
  assert.match((await openDay(page)).join(), /^Thursday · Combat Training Today$/);
  ({ page } = await openAt("2027-01-17T23:00:00Z", { tz: "America/New_York" }));
  assert.match((await openDay(page)).join(), /^Sunday · Hero Development Today$/);
  ({ page } = await openAt("2027-01-18T00:01:00Z"));
  assert.match(await page.innerText("#koiBox"), /Starts: Mon,? 8 Feb/);
});

test("a young state is told it comes later; without a state no hero is named", async () => {
  let { page } = await openAt("2026-12-30T08:00:00Z", { state: { estado: "4900", open: "2026-12-01" } });
  assert.match(await page.innerText("#koiBox"), /too young[\s\S]*day 80/);
  ({ page } = await openAt("2026-12-30T08:00:00Z", { state: { estado: "", open: "", ej: true } }));
  assert.match(await page.innerText("#koiBox"), /shards of the event's hero/);
});

test("the event hero depends on the event's date, not on the hour or the time zone", async () => {
  // opened 25 August 2024: state day 869 on 11 January 2027, the first day of generation 12; a day later it is still 11
  for (const tz of ["Europe/Madrid", "Pacific/Auckland", "America/Los_Angeles"]) for (const time of ["2027-01-11T08:00:00Z", "2027-01-11T16:00:00Z"])
    for (const [open, hero] of [["2024-08-25", "Ligeia"], ["2024-08-26", "Lloyd"]]) {
      const { page } = await openAt(time, { tz, state: { open } });
      assert.ok((await page.innerText("#koiBox")).includes("shards of " + hero), [tz, time, open].join());
      await page.context().close();
    }
});

test("an open page follows the time: next event, and a state that gets old enough", async () => {
  let { page } = await openAt("2026-12-30T08:00:00Z", { ticks: true });
  await page.clock.fastForward(20 * 864e5); // 19 January, after the event
  assert.match(await page.innerText("#koiBox"), /Starts: Mon,? 8 Feb/);
  ({ page } = await openAt("2026-12-31T12:00:00Z", { ticks: true, state: { estado: "4900", open: "2026-10-13" } }));
  assert.match(await page.innerText("#koiBox"), /too young/);
  await page.clock.fastForward(864e5);
  assert.match(await page.innerText("#koiBox"), /Starts: Mon,? 11 Jan/);
});

test("each item in the points list is on the days that name it", async () => {
  const { page } = await openAt("2026-12-30T08:00:00Z");
  await page.click("#koiPts summary");
  const rows = Object.fromEntries((await page.locator("#koiPts li").allInnerTexts()).map(x => { const [n, d, p] = x.split("\n").filter(Boolean); return [n, [d, p]]; }));
  assert.deepEqual(rows["Mithril"], ["Tue, Thu, Fri", "144,000*"]);
  assert.deepEqual(rows["Lucky Wheel spin"], ["Tue, Wed", "8,000"]);
  assert.deepEqual(rows["Design Plan"], ["Sat, Sun", "1,440"]);
  assert.deepEqual(rows["Charm Guide or Design"], ["Mon, Wed, Thu", "2,800"]);
  assert.deepEqual(rows["Fire Crystal"], ["Mon, Tue, Fri, Sun", "2,000"]);
  assert.deepEqual(rows["T12 troop"], ["Thu, Sat", "61"]);
  assert.deepEqual(rows["Expert skill speedup, 1 minute (not with gems)"], ["Mon, Tue, Wed, Fri, Sun", "30"]);
  assert.match(await page.innerText("#koiPts"), /some still list 40,000/);
  await page.evaluate(() => document.querySelectorAll("#koiDays details").forEach(d => { d.open = true; }));
  const days = await page.locator("#koiDays details").allInnerTexts();
  assert.match(days[1], /Expert Sigils[\s\S]*Fire Crystals and speedups again/);
  assert.match(days[2], /Expert Sigils[\s\S]*only for Expert skills/);
});

test("Today, Spend smart and search lead to the guide", async () => {
  const { page, errors } = await openAt("2027-01-12T10:00:00Z", { hash: "#hoy" });
  const big = page.locator('#hoyBig a[href="#koi"]');
  assert.match(await big.innerText(), /Today: Hero Development/);
  await big.click(); await page.locator("#koiDays").waitFor();
  await page.evaluate(() => { location.hash = "#gasto"; });
  assert.equal(await page.locator('#evGuide a[href="#koi"]').count(), 1);
  assert.equal(await page.evaluate(() => searchFind("icefield")[0].hash), "#koi");
  assert.deepEqual(errors, []);
});

test("fits a small phone in three languages, with nothing left in English", async () => {
  for (const lang of ["en", "es", "tr"]) for (const width of [320, 390]) {
    const { page, errors } = await openAt("2027-01-12T10:00:00Z", { lang, width });
    await page.evaluate(() => document.querySelectorAll("#koiBox details").forEach(d => { d.open = true; }));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang} ${width}`);
    const t = await page.innerText("#koiBox");
    assert.ok(!/undefined|NaN/.test(t), lang);
    if (lang !== "en") assert.ok(!/\b(the|shards|Speedups|Today|score)\b/.test(t), lang);
    assert.deepEqual(await page.$$eval("#koiBox summary", s => s.filter(x => x.getBoundingClientRect().height < 44).length), 0, lang);
    assert.deepEqual(errors, []);
  }
});
