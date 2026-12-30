// Event reminders (calendar file and Google links), the SvS match picture, and pet upgrade costs.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const DATA = JSON.parse(readFileSync(new URL("../data/upgrades.json", import.meta.url)));
async function openPage(hash, seed = {}, tz = "Europe/Istanbul") {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, timezoneId: tz, acceptDownloads: true });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + "codes/");
  await page.evaluate(s => { localStorage.setItem("wosguia.snow", "0"); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, seed);
  await page.goto(site.base + hash);
  return { page, errors, ctx };
}
const EVENTS = [{ n: "Bear Trap 1", t: "2026-12-01T16:00", e: 2 }, { n: "Foundry, Legion 1; go", t: "2026-12-06T17:00", e: 14 }, { n: "Old one-time", t: "2026-01-01T10:00", e: 0 }];
const file = async (page, click) => { const [d] = await Promise.all([page.waitForEvent("download"), click()]); return { name: d.suggestedFilename(), data: readFileSync(await d.path()) }; };

test("the calendar file repeats each event at the right game time and links back", async () => {
  const { page, errors, ctx } = await openPage("#hoy", { "wosguia.events": EVENTS });
  await page.click("#calSum");
  assert.equal(await page.locator("#calBox [data-cal]").count(), 2); // a finished one-time event isn't offered
  await page.selectOption("#calMin", "30");
  const f = await file(page, () => page.click("#calGet")), t = f.data.toString("utf8");
  assert.equal(f.name, "wos-events.ics");
  assert.ok(t.startsWith("BEGIN:VCALENDAR\r\n") && t.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(t), "every line ends with CRLF");
  for (const l of t.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75, l);
  const u = t.replace(/\r\n /g, ""), ev = u.split("BEGIN:VEVENT").slice(1);
  assert.equal(ev.length, 2);
  assert.match(ev[0], /DTSTART:\d{8}T130000Z/); // 16:00 in Istanbul is 13:00 UTC
  assert.match(ev[0], /RRULE:FREQ=DAILY;INTERVAL=2\r/);
  assert.match(ev[0], /TRIGGER:-PT30M/);
  assert.match(ev[0], /URL:https:\/\/wosguide\.org\/#bear\r/);
  assert.match(ev[1], /SUMMARY:Foundry\\, Legion 1\\; go\r/);
  const start = /DTSTART:(\d{4})(\d\d)(\d\d)T/.exec(ev[0]), day = Date.UTC(start[1], start[2] - 1, start[3]) / 864e5;
  assert.equal((day - Date.UTC(2026, 11, 1) / 864e5) % 2, 0); // still on its every-2-days rhythm
  assert.deepEqual(errors, []); await ctx.close();
});

test("Google links carry the event, and follow the ticks", async () => {
  const { page, ctx } = await openPage("#hoy", { "wosguia.events": EVENTS });
  await page.click("#calSum");
  const q = new URL(await page.locator("#calG a").first().getAttribute("href")).searchParams;
  assert.equal(q.get("text"), "Bear Trap 1"); assert.equal(q.get("recur"), "RRULE:FREQ=DAILY;INTERVAL=2");
  assert.match(q.get("dates"), /^\d{8}T130000Z\/\d{8}T133000Z$/);
  await page.locator("#calBox [data-cal]").first().uncheck();
  assert.equal(await page.locator("#calG a").count(), 1);
  await ctx.close();
});

test("sample times are never added unless the player ticks them", async () => {
  const { page, ctx } = await openPage("#hoy");
  await page.click("#calSum");
  // SvS has the same date for everyone, so it isn't a sample and starts ticked
  const svs = page.locator("#calBox label", { hasText: "SvS" }).locator("input");
  assert.equal(await page.locator("#calBox [data-cal]:checked").count(), 1); assert.ok(await svs.isChecked());
  await svs.uncheck();
  await page.click("#calGet");
  assert.match(await page.textContent("#calMsg"), /Tick at least one event/);
  // setting one real time ticks that event only, and that survives a reload
  await page.evaluate(() => { document.getElementById("evEd").closest("details").open = true; });
  await page.fill('#evEd [data-et="0"]', "2027-01-03T20:00"); await page.press('#evEd [data-et="0"]', "Tab");
  await page.reload(); await page.click("#calSum");
  assert.deepEqual(await page.locator("#calBox [data-cal]:checked").evaluateAll(a => a.map(x => x.dataset.cal)), ["0", "6"]);
  await ctx.close();
});

test("the match picture is a 2160 px PNG with the numbers from the page", async () => {
  const { page, errors, ctx } = await openPage("#svshist", { "wosguia.v1": { open: "2026-07-01", estado: "1532", stars: {}, sh: { a: "1532", b: "1127" } } });
  await page.waitForSelector("#shImg");
  await page.evaluate(() => { const o = URL.createObjectURL; URL.createObjectURL = x => { if (x.type === "image/svg+xml") window.__svg = x.text(); return o.call(URL, x); }; });
  const f = await file(page, () => page.click("#shImg"));
  assert.equal(f.name, "svs-1532-vs-1127.png");
  assert.equal(f.data.readUInt32BE(16), 2160); assert.equal(f.data.readUInt32BE(20), 2160);
  const svg = await page.evaluate(() => window.__svg);
  for (const x of ["12–15", "44%", "30–1", "97%", "never met", "wosguide.org"]) assert.ok(svg.includes(x), x);
  assert.deepEqual(errors, []); await ctx.close();
});

test("pet data: 14 pets, and totals that match the source", () => {
  assert.equal(DATA.pets.length, 14);
  const total = k => DATA.petLv[k].reduce((o, r) => [o[0] + r[0], ...[0, 1, 2].map(j => o[j + 1] + (r[2]?.[j] || 0)), o[4] + (r[3] || 0)], [0, 0, 0, 0, 0]);
  assert.deepEqual(total(50), [28875, 240, 60, 10, 11000]);
  assert.deepEqual(total(100), [834625, 2990, 600, 310, 71750]);
  for (const [k, t] of Object.entries(DATA.petLv)) { assert.equal(t.length, +k); t.forEach((r, i) => assert.equal(r.length, (i + 1) % 10 ? 2 : 5)); }
  for (const p of DATA.pets) assert.ok(DATA.petLv[p[2]] && p[4] < 14);
});

test("pets: costs, points and stats, and an advance is a step of its own", async () => {
  const { page, errors, ctx } = await openPage("#costs");
  await page.click('[data-uct="p"]');
  const txt = () => page.locator("#ucBox .tl").evaluate(e => { const c = e.cloneNode(true); c.querySelectorAll("label").forEach(x => x.remove()); return c.innerHTML.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "); });
  // the source's own example: Cave Hyena 1 to 25 = 7,145 food, 45 manuals, +2.05% attack, +147,600 power, 75,000 SvS points
  await page.selectOption('[data-uc="pf"]', { label: "1" }); await page.selectOption('[data-uc="pt"]', { label: "25" });
  let t = await txt();
  for (const x of [/Pet Food 7,145 /, /Taming Manuals 45 /, /points 75,000 /, /0\.05% → 2\.1%/, /≈ \+147,600/, /Furnace 18, about state day 25/]) assert.match(t, x);
  await page.selectOption('[data-uc="pi"]', { label: "Cave Lion" });
  await page.selectOption('[data-uc="pf"]', { label: "10" }); await page.selectOption('[data-uc="pt"]', { label: "10 · advanced" });
  t = await txt();
  assert.match(t, /Taming Manuals 35 /); assert.ok(!/Pet Food \d/.test(t)); assert.match(t, /Snow Leopard at level 15/);
  assert.deepEqual(errors, []); await ctx.close();
});

test("the three additions fit a phone in every language", async () => {
  await Promise.all(["en", "es", "tr"].map(async lang => {
    const { page, errors, ctx } = await openPage(`?lang=${lang}#hoy`, { "wosguia.v1": { open: "2026-07-01", estado: "1532", stars: {}, sh: { a: "1532", b: "1127" }, uc: { t: "p" } } });
    await page.click("#calSum");
    const ok = () => page.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth, raw: /undefined|NaN|\[object/.test(document.body.innerText) }));
    assert.deepEqual(await ok(), { wide: false, raw: false });
    await page.goto(site.base + "#costs"); await page.waitForSelector('[data-uc="pi"]'); assert.deepEqual(await ok(), { wide: false, raw: false });
    await page.goto(site.base + "#svshist"); await page.waitForSelector("#shImg"); assert.deepEqual(await ok(), { wide: false, raw: false });
    assert.deepEqual(errors, []); await ctx.close();
  }));
});
