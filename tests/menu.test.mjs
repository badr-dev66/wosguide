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
  ally: "svs svshist foundry canyon bear rally stats chat-templates handoff",
  hero: "heroes herocalc gear tropas training academy",
  grow: "power costs research",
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

test("home tiles", async () => {
  const { page } = await openPage("#home");
  for (const h of ["#academy", "#chat-templates"])
    assert.ok(await page.locator(`#homeBox a[href="${h}"]`).count() > 0, h);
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
  assert.equal(await page.locator('section[data-v="herocalc"] #shRes').count(), 1, "hero shards on the Hero calculator");
  assert.equal(await page.locator('section[data-v="costs"] #spRes').count(), 1, "speedups on Upgrade costs");
  assert.equal(await page.locator('section[data-v="costs"] #upOut').count(), 1, "Furnace planner on Upgrade costs");
  assert.equal(await page.locator('section[data-v="gasto"] #upOut').count(), 0);
  assert.equal(await page.locator('section[data-v="tools"]').count(), 0, "no grab-bag Tools page");
  await page.waitForFunction(() => document.querySelectorAll("#spIn input").length > 0 && document.querySelectorAll("#upFrom option").length > 0);
  await page.evaluate(() => { location.hash = "#herocalc"; });
  await page.waitForFunction(() => document.querySelectorAll("#shStar option").length > 0);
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

test("home tile descriptions fit the new pages", async () => {
  const { page } = await openPage("#home");
  const wa = await page.locator('#homeBox a[href="#academy"]').first().textContent();
  assert.ok(/shards/i.test(wa), wa);
  assert.equal(await page.locator('#homeBox a[href="#tools"]').count(), 0);
  assert.equal(await page.locator("#homeBox .hbrowse details").count(), 5, "one fold per menu group");
});

test("chat art lives with the templates", async () => {
  const { page } = await openPage("#chat-templates");
  assert.equal(await page.locator('section[data-v="chat-templates"] #artBox').count(), 1);
  assert.equal(await page.locator('section[data-v="tools"] #artBox').count(), 0);
  assert.ok((await page.locator("#artBox").textContent()).trim().length > 0, "art is drawn");
});

test("no text sends players to Tools for the SvS checklist", async () => {
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const s of ["Tools › SvS checklist", "SvS checklist in Tools", "Tools tab has the day-by-day checklist",
    "Herramientas › checklist SvS", "checklist del SvS en Herramientas", "En Herramientas tienes el checklist",
    "Araçlar › SvS listesi", "Araçlar'daki SvS", "Araçlar sekmesinde gün gün liste"])
    assert.ok(!html.includes(s), s);
});
