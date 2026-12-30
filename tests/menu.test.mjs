// Menu layout: headings, page order, and the pages they open.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startSite } from "./helpers.mjs";

let server, base, browser;
before(async () => { ({ server, base } = await startSite()); browser = await chromium.launch(); });
after(async () => { await browser?.close(); server?.close(); });

async function openPage(hash = "") {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base + hash);
  return { page, errors };
}
const onView = (page, v) => page.waitForFunction(v => document.querySelector(`section[data-v="${v}"]`)?.classList.contains("on"), v);

const ORDER = {
  start: "home hoy guia linea codigos datos",
  ally: "svs svshist foundry canyon bear rally stats chat-templates",
  hero: "heroes herocalc gear pets tropas training academy",
  grow: "costs research",
  spend: "gasto tiendas transfer",
};

test("menu order", async () => {
  const { page } = await openPage();
  const got = await page.$$eval(".tabs a", as => as.map(a => [a.dataset.g, a.dataset.v || a.dataset.x]));
  for (const [g, want] of Object.entries(ORDER)) {
    const have = got.filter(x => x[0] === g).map(x => x[1]);
    // alliance pages with an event are sorted by the next event, so only check what is there
    if (g === "ally") assert.deepEqual([...have].sort(), want.split(" ").sort(), g);
    else assert.equal(have.join(" "), want, g);
  }
  assert.equal(got.length, Object.values(ORDER).join(" ").split(" ").length, "no page left out or extra");
});

test("headings open their first page", async () => {
  const { page } = await openPage("#costs");
  for (const [i, g] of ["start", "ally", "hero", "grow", "spend"].entries()) {
    const v = await page.$eval(`.tabs a[data-g="${g}"]`, a => a.dataset.v);
    await page.locator("#grps a").nth(i).click();
    await onView(page, v);
  }
});

test("every menu link has a name in every language", async () => {
  const { page } = await openPage();
  for (const l of ["en", "es", "tr"]) {
    await page.click(`[data-lang="${l}"]`);
    const names = await page.$$eval(".tabs a", as => as.map(a => a.textContent.trim()));
    for (const n of names) assert.ok(n && n !== "undefined", `${l}: ${JSON.stringify(names)}`);
  }
});

test("old links still work", async () => {
  const { page, errors } = await openPage("#tools~h_wa");
  await onView(page, "academy");
  await page.waitForFunction(() => location.hash === "#academy");
  assert.ok(await page.locator("#waRes").isVisible());
  await page.evaluate(() => { location.hash = "#chat-templates"; });
  await onView(page, "chat-templates");
  assert.ok(await page.locator("#tpOut").isVisible());
  assert.deepEqual(errors, []);
});

test("search opens the new pages", async () => {
  const { page } = await openPage();
  for (const [q, v] of [["war academy", "academy"], ["chat templates", "chat-templates"]]) {
    await page.fill("#q", q);
    await page.press("#q", "Enter");
    await onView(page, v);
  }
});

test("new pages in three languages", async () => {
  const { page, errors } = await openPage("#academy");
  for (const [l, t] of [["es", "Academia de Guerra"], ["tr", "Savaş Akademisi"]]) {
    await page.click(`[data-lang="${l}"]`);
    assert.equal((await page.locator('section[data-v="academy"] h2').textContent()).trim(), t);
  }
  await page.evaluate(() => { location.hash = "#chat-templates"; });
  await onView(page, "chat-templates");
  assert.deepEqual(errors, []);
});

test("calculators live with what they are for", async () => {
  const { page } = await openPage("#costs");
  assert.equal(await page.locator("#shRes, #shStar").count(), 0, "no second shard calculator: the Hero calculator has it");
  assert.equal(await page.locator('section[data-v="costs"] #spRes').count(), 1, "speedups on Upgrade costs");
  assert.equal(await page.locator('section[data-v="costs"] #upOut').count(), 1, "Furnace planner on Upgrade costs");
  assert.equal(await page.locator('section[data-v="gasto"] #upOut').count(), 0);
  assert.equal(await page.locator('section[data-v="tools"]').count(), 0, "no grab-bag Tools page");
  await page.waitForFunction(() => document.querySelectorAll("#spIn input").length > 0 && document.querySelectorAll("#upFrom option").length > 0);
  await page.evaluate(() => { location.hash = "#herocalc"; });
  await page.waitForSelector('#hcBox [data-hc="sh"]');
});

test("old Tools links open the right page", async () => {
  for (const [h, v] of [["#tools", "costs"], ["#tools~h_shard", "herocalc"], ["#gasto~h_upg", "costs"]]) {
    const { page, errors } = await openPage(h);
    await onView(page, v);
    assert.deepEqual(errors, []);
  }
});

test("search finds the moved calculators", async () => {
  const { page } = await openPage();
  for (const [q, v] of [["speedup", "costs"], ["hero shards", "herocalc"], ["fire crystal planner", "costs"]]) {
    await page.fill("#q", q);
    await page.press("#q", "Enter");
    await onView(page, v);
  }
});

test("home is short: no second menu and no repeat boxes", async () => {
  const { page } = await openPage("#home");
  assert.equal(await page.locator('#homeBox a[href="#tools"]').count(), 0);
  assert.equal(await page.locator("#homeBox .hbrowse").count(), 0, "the top menu already lists every page");
  assert.equal(await page.locator("#homeBox .hq").count(), 0, "day and generation are already in the top bar");
  assert.equal(await page.locator("#homeBox .hlaunch-grid a").count(), 4, "quick access stays");
  assert.equal(await page.locator("#shareBtn").count(), 1, "share stays");
});

test("phone: quick access is one wide tile, two side by side, one wide, all readable", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  for (const lang of ["en", "tr"]) {
    await page.goto(base + "#home");
    await page.evaluate(l => document.querySelector(`[data-lang="${l}"]`)?.click(), lang);
    await page.waitForSelector("#homeBox .hlaunch-grid a");
    const boxes = await page.$$eval("#homeBox .hlaunch-grid a", as => as.map(a => { const r = a.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }));
    assert.equal(new Set(boxes.map(b => b[0])).size, 3, lang + " three rows");
    assert.ok(boxes[0][1] > 340 && boxes[3][1] > 340, lang + " Today and Codes are wide");
    for (const [, w, h] of boxes) { assert.ok(w > 150, lang + " wide enough " + w); assert.ok(h < 230, lang + " not squeezed " + h); }
  }
  await ctx.close();
});

test("upgrade tips fold away inside My plan, and old #power links open them", async () => {
  const { page, errors } = await openPage("#power");
  await onView(page, "guia");
  assert.equal(await page.locator("#powerTips details.fold").count(), 3);
  assert.equal(await page.locator("#powerTips details[open]").count(), 0, "tips start closed");
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => { const r = document.querySelector('[data-i="tab_power"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), "the tips are in view");
  await page.locator("#powerTips details.fold summary").first().click();
  assert.equal(await page.locator("#powerTips ol.pwr li").first().isVisible(), true);
  assert.deepEqual(errors, []);
});

test("spend smart: top 5 packs, the rest behind Show all", async () => {
  const { page } = await openPage("#gasto");
  await page.waitForSelector("#pkRank .tbars");
  const shown = await page.locator("#pkRank > .tbars > *").count();
  assert.equal(shown, 5);
  const more = page.locator("#pkRank details summary");
  const n = Number((await more.textContent()).match(/Show (\d+) more/)[1]);
  await more.click();
  assert.equal(await page.locator("#pkRank details .tbars > *").count(), n, "the count matches what opens");
  assert.equal(await page.locator('[data-svs-jump="page"]').count(), 0, "no stray SvS button");
});

test("one heading style: page titles have no emoji in front", async () => {
  const { page } = await openPage("#power");
  for (const v of ["stats", "guia", "transfer", "heroes", "datos"]) {
    await page.evaluate(v => { location.hash = "#" + v; }, v);
    await page.waitForTimeout(400);
    for (const lang of ["en"]) {
      const bad = await page.evaluate(v => [...document.querySelectorAll(`section[data-v="${v}"] h2`)].map(h => h.textContent.trim()).filter(t => /^\p{Extended_Pictographic}/u.test(t)), v);
      assert.deepEqual(bad, [], v + " " + lang);
    }
  }
});

test("removed parts are gone, and the old R4 Handoff link goes Home", async () => {
  const { page } = await openPage("#chat-templates");
  assert.equal(await page.locator("#artBox, [data-art]").count(), 0);
  assert.equal(await page.locator('.tabs a[href*="handoff"]').count(), 0);
  await page.goto(base + "r4-handoff.html");
  await page.waitForURL(base);
});

test("R4 Handoff: a draft saved on the device can still be read and copied, and is not erased", async () => {
  const { page, errors } = await openPage("#home");
  const task = (o) => ({ taskName: "", priority: "1", owner: "", backup: "", date: "", time: "", notes: "", ...o });
  const saved = (lang, tasks) => page.evaluate(v => localStorage.setItem("wosguia.r4Handoff.v1", v), JSON.stringify({ lang, tasks }));
  await saved("es", [task({ taskName: "Abrir la trampa <b>", owner: "Oficial Uno", backup: "Oficial Dos", date: "2027-01-02", time: "19:00", notes: "Avisar antes", priority: "2" }), task({}), task({ notes: "Solo nota", date: "2027-01-03" })]);
  await page.goto(base + "r4-handoff.html");
  const text = await page.locator("#out").inputValue();
  for (const t of ["1. [Urgente] Abrir la trampa <b>", "Oficial Uno", "Oficial Dos", "2027-01-02 19:00 UTC", "Avisar antes", "Solo nota", "2027-01-03"]) assert.ok(text.includes(t), t);
  assert.ok(await page.evaluate(() => localStorage.getItem("wosguia.r4Handoff.v1")));
  await saved("en", [task({}), task({}), task({})]);
  await page.goto(base + "r4-handoff.html");
  await page.waitForURL(base);
  assert.deepEqual(errors, []);
});

test("charms: levels saved in the old Gear calculator move to Upgrade costs once", async () => {
  const { page } = await openPage("#home");
  const key = "wosguia.v1";
  const open = async (o) => {
    await page.evaluate(([k, o]) => { const s = JSON.parse(localStorage.getItem(k) || '{"open":"2026-08-01"}'); delete s.uc; localStorage.setItem(k, JSON.stringify(Object.assign(s, o))); }, [key, o]);
    await page.goto(base + "?m" + JSON.stringify(o).length + "#gear");
    await page.click('[data-gs="charms"]');
    await page.click("[data-charmcost]");
    await page.waitForSelector('[data-uc="cf"]');
    const lab = k => page.$eval(`[data-uc="${k}"]`, e => e.selectedOptions[0].textContent.trim());
    return [await lab("cf"), await lab("ct"), await lab("cn")];
  };
  assert.deepEqual(await open({ ccF: 5, ccT: 12, ccN: 6, ccS: 7 }), ["Level 5", "Level 12", "6"]);
  assert.equal(await page.locator('[data-ucown="ccS"]').inputValue(), "7");
  assert.equal(await page.evaluate(k => "ccT" in JSON.parse(localStorage.getItem(k)), key), false);
  assert.deepEqual(await open({ ccF: 0, ccT: 18, ccN: 1 }), ["Nothing yet", "Level 18", "1"]);
  assert.equal((await open({ ccF: 3, ccT: 8, ccN: 18 }))[0], "Nothing yet", "the old starting values are not a choice");
});

test("heroes: the generation calendar starts folded and opens", async () => {
  const { page } = await openPage("#heroes");
  assert.equal(await page.locator("#hBody").isVisible(), false);
  await page.click("#hCal summary");
  assert.equal(await page.locator("#hBody tr").first().isVisible(), true);
});

test("charms: Gear sends to Upgrade costs, which counts what the player already has", async () => {
  const { page, errors } = await openPage("#gear");
  await page.click('[data-gs="charms"]');
  assert.equal(await page.locator("#ccFrom").count(), 0);
  await page.click("[data-charmcost]");
  await onView(page, "costs");
  await page.waitForSelector('[data-ucown="ccG"]');
  await page.selectOption('[data-uc="cf"]', "2");
  const to = await page.$$eval('[data-uc="ct"] option', os => os.find(o => o.textContent.trim() === "Level 8").value);
  await page.selectOption('[data-uc="ct"]', to);
  await page.selectOption('[data-uc="cn"]', "18");
  assert.equal(await page.locator("#ucMiss").count(), 0, "nothing typed, nothing extra shown");
  await page.fill('[data-ucown="ccG"]', "1520"); await page.press('[data-ucown="ccG"]', "Tab");
  assert.match(await page.locator("#ucMiss").innerText(), /10,000 Guides, 25,200 Designs/);
  await page.fill('[data-ucown="ccG"]', "11520"); await page.press('[data-ucown="ccG"]', "Tab");
  await page.fill('[data-ucown="ccD"]', "25200"); await page.press('[data-ucown="ccD"]', "Tab");
  assert.match(await page.locator("#ucMiss").innerText(), /enough/);
  assert.deepEqual(errors, []);
});

test("foundry: the Discord setup is hidden without the Pass", async () => {
  const { page } = await openPage("#foundry");
  assert.equal(await page.locator("#discordBox").isVisible(), false);
});

test("no text sends players to Tools for the SvS checklist", async () => {
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const s of ["Tools › SvS checklist", "SvS checklist in Tools", "Tools tab has the day-by-day checklist",
    "Herramientas › checklist SvS", "checklist del SvS en Herramientas", "En Herramientas tienes el checklist",
    "Araçlar › SvS listesi", "Araçlar'daki SvS", "Araçlar sekmesinde gün gün liste"])
    assert.ok(!html.includes(s), s);
});

test("Arena gear chest: every week in every language, never once per season", async () => {
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const s of ["Gear Chest (12,000, one per week)", "12.000, uno por semana", "12.000, haftada bir", "Arena gear chest every week", "de la Arena cada semana", "sandığını her hafta al"]) assert.ok(html.includes(s), s);
  for (const s of ["12,000, one per season", "12.000, uno por temporada", "12.000, sezonda bir", "gear chest every season", "sandığını her sezon al"]) assert.ok(!html.includes(s), s);
});
