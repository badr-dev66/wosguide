// Real dates on Today, gift codes that end, the folded Timeline, and "can I move there?" on Transfer.
// Every page here opens at a fixed time, so the checks don't depend on the day they run.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
async function openAt(time, hash, { state = {}, extra = {}, lang = "en", width = 360, tz = "Europe/Madrid" } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width, height: 780 }, timezoneId: tz });
  await ctx.route(u => !u.href.startsWith(site.base), r => r.abort());
  await ctx.addInitScript(o => { if (sessionStorage.k) return; sessionStorage.k = 1; for (const k in o) localStorage.setItem(k, o[k]); },
    { "wosguia.snow": "0", "wosguia.v1": JSON.stringify({ estado: "1532", open: "2024-07-30", openSrc: "me", perfil: "f2p", stars: {}, lang, ...state }), ...extra });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.clock.setFixedTime(new Date(time));
  await page.goto(site.base + hash); await page.waitForTimeout(250);
  return { page, errors, ctx };
}
const big = page => page.locator("#hoyBig a").allInnerTexts();

test("Today: SvS, State Transfer and King of Icefield on their real dates", async () => {
  const at = async t => { const o = await openAt(t, "#hoy"); assert.deepEqual(o.errors, []); return big(o.page); };
  let b = await at("2026-12-30T08:00:00Z");
  assert.equal(b.length, 3);
  assert.match(b[0], /SvS castle battle[\s\S]*Sat,? 2 Jan, 13:00 \(12:00 UTC\)[\s\S]*Day 3 · Beast slay/);
  assert.match(b[1], /State Transfer[\s\S]*Sun,? 3 Jan – Sat,? 9 Jan/);
  assert.match(b[2], /King of Icefield[\s\S]*Mon,? 11 Jan – Sun,? 17 Jan/);
  b = await at("2027-01-02T09:00:00Z"); assert.match(b[0], /Day 5 · Power boost/);
  b = await at("2027-01-02T11:00:00Z"); assert.match(b[0], /portals are open/);
  b = await at("2027-01-06T10:00:00Z"); assert.match(b[0], /State Transfer[\s\S]*Now: Invitations/); assert.match(b.join(), /SvS castle battle[\s\S]*Sat,? 30 Jan[\s\S]*Preparation starts Mon,? 25 Jan/);
  b = await at("2027-01-12T10:00:00Z"); assert.ok(!b.join().includes("State Transfer"), "a finished transfer is gone"); assert.match(b[0], /King of Icefield/);
  b = await at("2027-01-19T10:00:00Z"); assert.match(b.join(), /King of Icefield[\s\S]*Mon,? 8 Feb/);
});

test("Today: the SvS day is the player's own day, not the UTC one", async () => {
  const { page } = await openAt("2026-12-30T08:00:00Z", "#hoy", { tz: "Pacific/Auckland" });
  assert.match((await big(page))[0], /Sun,? 3 Jan, 01:00 \(12:00 UTC\)/);
});

test("Today: a state too young for these events doesn't get them", async () => {
  const { page, errors } = await openAt("2026-12-30T08:00:00Z", "#hoy", { state: { estado: "4900", open: "2026-12-01" } });
  assert.equal(await page.locator("#hoyBig a").count(), 0);
  assert.deepEqual(errors, []);
});

test("example schedule uses the game's days, also for samples saved by an earlier version", async () => {
  const days = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#evEd .edr")].map((r, i) => {
    const name = r.querySelector("[data-en]").value, cal = document.querySelector(`#calBox [data-cal="${i}"]`).closest("label"); // "Sample" is marked in the calendar list
    return [name + i, new Date(r.querySelector("[data-et]").value).toISOString().slice(0, 16) + (cal.querySelector("em") ? " s" : "")];
  })));
  const { page } = await openAt("2026-12-30T08:00:00Z", "#hoy");
  const d = await days(page);
  assert.equal(d["SvS6"], "2027-01-02T12:00");
  assert.equal(d["Crazy Joe2"], "2027-01-12T19:00 s"); assert.equal(d["Crazy Joe3"], "2026-12-31T19:00 s");
  assert.equal(d["Foundry Battle4"], "2027-01-10T14:00 s"); assert.equal(d["Canyon Clash5"], "2027-01-23T14:00 s");
  const old = [{ n: "Bear Trap 1", t: "2026-12-29T20:30", e: 2 }, { n: "SvS", t: "2027-01-04T13:00", e: 28, s: 1 }, { n: "Foundry Battle", t: "2027-01-03T18:00", e: 14 }];
  const { page: p2 } = await openAt("2026-12-30T08:00:00Z", "#hoy", { extra: { "wosguia.events": JSON.stringify(old) } });
  assert.deepEqual(await days(p2), { "Bear Trap 10": "2026-12-29T19:30", "SvS1": "2027-01-02T12:00", "Foundry Battle2": "2027-01-03T17:00" }, "only the untouched sample moves");
  // the Thursday Crazy Joe stays on Thursday when the Tuesday one was set by the player, or deleted
  const thu = { n: "Crazy Joe", t: "2026-12-31T20:00", e: 14, s: 1 }, tue = { n: "Crazy Joe", t: "2027-01-05T21:00", e: 14 };
  for (const l of [[tue, thu], [thu]]) {
    const { page: p3 } = await openAt("2026-12-30T08:00:00Z", "#hoy", { extra: { "wosguia.events": JSON.stringify(l) } });
    assert.equal(Object.values(await days(p3)).at(-1), "2026-12-31T19:00 s");
  }
});

test("gift codes show their last day and go away after it", async () => {
  const src = await (await fetch(site.base)).text();
  const codes = JSON.parse(/const CODES=(\[[^\]]*\])/.exec(src)[1]);
  const end = Object.fromEntries([.../const CODES_END=\{([^}]*)\}/.exec(src)[1].matchAll(/(\w+):"([^"]+)"/g)].map(m => [m[1], m[2]]));
  // the daily job may already have dropped a dated code from CODES: then there is nothing left to check for it
  for (const [c, day] of Object.entries(end).filter(([c]) => codes.includes(c))) for (const h of ["#hoy", "#codigos"]) {
    const box = h === "#hoy" ? "#hoyCodes" : "#codeList";
    const { page, ctx } = await openAt(day + "T12:00:00Z", h);
    const shown = (await page.locator(box + " .code", { hasText: c }).innerText());
    assert.match(shown, /Ends today/); await ctx.close();
    const { page: p2, errors, ctx: c2 } = await openAt(new Date(Date.parse(day) + 864e5 + 1000).toISOString(), h);
    assert.equal(await p2.locator(box + " .code", { hasText: c }).count(), 0, c + " is over");
    assert.ok(!(await p2.evaluate(() => weekText())).includes(c));
    assert.deepEqual(errors, []); await c2.close();
  }
});

test("Timeline: what is already unlocked is folded, what comes next is first", async () => {
  const { page } = await openAt("2026-12-30T08:00:00Z", "#linea", { state: { open: "2026-08-02" } });
  assert.match(await page.locator("#lineBox .tlp summary").innerText(), /Already unlocked \(\d+\)/);
  assert.equal(await page.locator("#lineBox .tlp").evaluate(d => d.open), false);
  assert.match(await page.locator("#lineBox > .tml > div").first().innerText(), /Day 155/);
  assert.ok(await page.locator("#lineBox > .tml > .next").count() === 1);
});

test("Transfer: can I move there?", async () => {
  const { page, errors } = await openAt("2026-12-30T08:00:00Z", "#transfer");
  assert.match(await page.locator("#tgWhen").innerText(), /Starts in 3d 16h/);
  const ask = async n => { await page.fill("#tgTo", n); await page.locator("#tgTo").dispatchEvent("change"); return page.locator("#tgAns").innerText(); };
  assert.match(await ask("1400"), /Yes, same group\.[\s\S]*group 8\./);
  assert.doesNotMatch(await page.locator("#tgBox").innerText(), /predict/); // the official list is in
  assert.match(await ask("1700"), /No, different groups\. State 1532 is in group 8 and state 1700 in group 9/);
  assert.match(await ask("1310"), /Not in this transfer\. State 1310/);
  assert.match(await ask("1532"), /your own state/);
  assert.equal((await ask("")).trim(), "");
  await ask("1400"); await page.click("#tgAns a");
  await page.waitForFunction(() => /State 1532 vs State 1400/.test(document.getElementById("shBox").innerText));
  const { page: p2 } = await openAt("2027-01-08T10:00:00Z", "#transfer");
  assert.match(await p2.locator(".tph .on").innerText(), /Open transfer/);
  const { page: p3, errors: e3 } = await openAt("2027-01-10T00:00:00Z", "#transfer");
  assert.match(await p3.locator("#tgBox").innerText(), /next transfer aren't out yet[\s\S]*Last transfer · 3–9 Jan 2027/);
  assert.equal(await p3.locator("#tgTo").count(), 0);
  assert.deepEqual([...errors, ...e3], []);
});

test("Transfer: states of the group, best recent SvS record first, matching the SvS page", async () => {
  const { page, errors } = await openAt("2026-12-30T08:00:00Z", "#transfer");
  await page.click("#tgSee"); await page.waitForSelector(".tgr");
  const rows = await page.$$eval(".tgr tr:not(:first-child)", t => t.map(r => ({ n: +r.querySelector("a").dataset.tgsh, me: r.className === "me", l: r.cells[1].innerText.split(" of ").map(Number), a: r.cells[2].innerText.split(" of ").map(Number) })));
  assert.equal(rows.length, 11, "ten, and the player's own state");
  assert.deepEqual(rows.filter(r => r.me).map(r => r.n), [1532]);
  const top = rows.slice(0, 10);
  assert.ok(top.every(r => r.n >= 1313 && r.n <= 1680));
  assert.ok(top.every((r, i) => !i || top[i - 1].l[0] / top[i - 1].l[1] >= r.l[0] / r.l[1]));
  await page.click("#tgMore"); await page.waitForFunction(() => document.querySelectorAll(".tgr tr").length > 25);
  await page.click(`.tgr a[data-tgsh="${top[0].n}"]`);
  await page.waitForFunction(n => document.getElementById("shBox").innerText.includes("State 1532 vs State " + n), top[0].n);
  const cmp = await page.locator("#shBox").innerText();
  assert.ok(cmp.includes(`${top[0].l[0]}–${top[0].l[1] - top[0].l[0]}`), "same last castles as SvS history");
  assert.deepEqual(errors, []);
});

test("Transfer: damaged saved numbers do no harm", async () => {
  for (const tgt of ["<img src=x onerror=window.__p=1>", { a: 1 }, null, -5, "99999999"]) {
    const { page, errors, ctx } = await openAt("2026-12-30T08:00:00Z", "#transfer", { state: { tgt, tgs: tgt } });
    assert.deepEqual(errors, []); assert.equal(await page.evaluate(() => window.__p), undefined); await ctx.close();
  }
});

test("a typed power stays with its own state", async () => {
  const { page, errors } = await openAt("2026-12-30T08:00:00Z", "#transfer", { state: { tgt: "1500", sh: { a: "1532", b: "1400", pa: "420", pb: "390" } } });
  await page.click("#tgAns a");
  await page.waitForFunction(() => /1532 vs State 1500/.test(document.getElementById("shBox").innerText));
  assert.deepEqual(await page.$$eval("[data-shp]", i => i.map(x => x.value)), ["420", ""]);
  await page.fill('[data-sh="a"]', "1600"); await page.locator('[data-sh="a"]').dispatchEvent("change");
  await page.waitForFunction(() => /1600 vs State 1500/.test(document.getElementById("shBox").innerText));
  assert.equal(await page.inputValue('[data-shp="pa"]'), "");
  assert.deepEqual(errors, []);
});

test("calendar: SvS starts ticked only when the state is old enough", async () => {
  for (const [open, want] of [["2024-07-30", true], ["2026-12-01", false]]) {
    const { page } = await openAt("2026-12-30T08:00:00Z", "#hoy", { state: { open } });
    await page.click("#calSum");
    assert.equal(await page.locator("#calBox label", { hasText: "SvS" }).locator("input").isChecked(), want, open);
  }
});

test("pages left open follow the clock, and the field in use stays", async () => {
  const open = async (t, hash) => {
    const ctx = await browser.newContext({ serviceWorkers: "block" }); const page = await ctx.newPage();
    await page.addInitScript(() => localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "1532", open: "2024-07-30", openSrc: "me", perfil: "f2p", stars: {} })));
    await page.clock.install({ time: new Date(t) }); await page.goto(site.base + hash); return page;
  };
  const page = await open("2027-01-02T23:58:30Z", "#transfer");
  await page.focus("#tgTo"); await page.keyboard.type("14");
  assert.match(await page.locator("#tgWhen").innerText(), /Starts/);
  await page.clock.runFor(150000);
  assert.match(await page.locator("#tgWhen").innerText(), /On now/);
  assert.match(await page.locator(".tph .on").innerText(), /Pre-Transfer/);
  assert.equal(await page.inputValue("#tgTo"), "14");
  const p2 = await open("2026-12-31T23:58:30Z", "#codigos"), before = await p2.locator("#codeList .code").count();
  const dated = await p2.locator("#codeList .code", { hasText: "Ends today" }).count();
  await p2.clock.runFor(150000);
  assert.equal(await p2.locator("#codeList .code").count(), before - dated);
});

test("the changed pages fit a phone in every language, with nothing left in English", async () => {
  for (const lang of ["en", "es", "tr"]) for (const h of ["#hoy", "#transfer", "#linea"]) {
    const { page, errors, ctx } = await openAt("2026-12-30T08:00:00Z", h, { lang, state: { tgt: "1400" }, width: 320 });
    if (h === "#transfer") { await page.click("#tgSee"); await page.waitForSelector(".tgr"); }
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(w <= 320, `${lang} ${h}: ${w}`);
    const t = await page.locator("main").innerText();
    assert.ok(!/undefined|NaN|\[object/.test(t), `${lang} ${h}`);
    if (lang !== "en") assert.ok(!/Big dates|Can I|same group|Ends |Starts |Already|Where can|Last castles|Pre-Transfer/.test(t), `${lang} ${h}`);
    const small = await page.$$eval("#hoyCodes button, #hoyBig a, #tgBox button, .tgr a, .tlp summary", b => b.filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).map(x => x.textContent));
    assert.deepEqual(small, [], `${lang} ${h}`);
    assert.deepEqual(errors, []); await ctx.close();
  }
});
