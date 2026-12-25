// The sample day, heroes and members must never pass for the player's own.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startSite } from "./helpers.mjs";

let server, base, browser;
before(async () => { ({ server, base } = await startSite()); browser = await chromium.launch(); });
after(async () => { await browser?.close(); server?.close(); });

async function openPage(hash = "", saved = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", acceptDownloads: true });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  await ctx.addInitScript(o => { if (sessionStorage.seeded) return; sessionStorage.seeded = 1; for (const [k, v] of Object.entries(o)) localStorage.setItem(k, JSON.stringify(v)); }, saved);
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(base + hash);
  return page;
}
const state = page => page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.v1")));
const go = async (page, hash) => { await page.goto(base + hash); await page.waitForTimeout(100); };
const bannerShown = page => page.locator("#demo").isVisible();
const code = (tag, o) => tag + ":" + Buffer.from(JSON.stringify(o)).toString("base64");

test("using a tool first doesn't turn the sample day into the player's own", async () => {
  const page = await openPage("#bear");
  await page.fill('[data-b="ms"]', "90000");
  await page.reload();
  assert.ok(await bannerShown(page), "still marked as sample");
  await go(page, "#datos");
  await page.click('[data-p="alto"]');
  await page.fill("#fEstado", "2000");
  assert.equal((await state(page)).open, "2024-11-01");
  assert.ok(!await bannerShown(page));
});

test("typing a number with no estimate drops the day of the shorter number", async () => {
  const page = await openPage("#datos");
  await page.locator("#fEstado").pressSequentially("9999"); // passes through 999
  assert.notEqual(Number(await page.inputValue("#fDia")), 0);
  assert.equal(await page.inputValue("#fDia"), "150");
  assert.ok(await bannerShown(page), "the day is the sample again");
});

test("the sample heroes go once the player enters a state or a hero", async () => {
  let page = await openPage("#datos");
  await page.fill("#fEstado", "1532");
  assert.deepEqual((await state(page)).stars, {});
  page = await openPage("#datos");
  await page.click('#hEdit [data-h="Jessie"][data-k="4"]');
  assert.deepEqual((await state(page)).stars, { Jessie: 4 });
});

test("sample heroes left behind by an earlier version are cleaned, real ones are kept", async () => {
  const sample = { Molly: 4, Sergey: 3, Bahiti: 4, Alonso: 2, Mia: 1 }, own = { estado: "1532", open: "2024-07-30", ej: false };
  let page = await openPage("#guia", { "wosguia.v1": { ...own, stars: sample } });
  assert.doesNotMatch(await page.innerText("#march"), /Alonso|Sergey ★/);
  page = await openPage("#guia", { "wosguia.v1": { ...own, stars: { ...sample, Molly: 5 } } });
  assert.match(await page.innerText("#march"), /Molly|Alonso|Sergey/);
});

test("a shared state used as mine is no longer sample data", async () => {
  const page = await openPage("#st=1532.2024-07-28");
  await page.click("#vsUse");
  const s = await state(page);
  assert.deepEqual([s.ej, s.estado, s.open], [false, "1532", "2024-07-28"]);
  assert.ok(!await bannerShown(page));
});

for (const [name, hash, box, btn, tag] of [["Foundry", "#foundry", "#fjPaste", "#fjImp", "WF1"], ["Canyon", "#canyon", "#cjPaste", "#cjImp", "WC1"]])
  test(`${name} sign-ups replace the sample members`, async () => {
    const page = await openPage(hash);
    await page.fill(box, code(tag, { n: "Kara", l: 0, p: 50, a: 0, c: 1 }));
    await page.click(btn);
    await go(page, "#rally");
    assert.equal(await page.locator("#mList .mrow").count(), 1);
    assert.equal(await page.inputValue("#rLeaders"), "");
  });

test("changing the sample roster keeps the sample note until the sample members are gone", async () => {
  const page = await openPage("#rally");
  await page.fill("#rLeaders", "Kara");
  await page.reload();
  assert.match(await page.innerText("#mHint"), /sample members/);
  while (await page.locator("#mList .mrow").count()) { await page.locator("#mList summary").first().click(); await page.locator("#mList [data-del]").first().click(); }
  assert.doesNotMatch(await page.innerText("#mHint"), /sample members/);
});

test("battle plans leave sample members out and don't mention Pro", async () => {
  const page = await openPage("#foundry");
  assert.doesNotMatch(await page.innerText("#fgBox"), /Sofia|Yuki/);
  await page.evaluate(() => { const make = URL.createObjectURL; URL.createObjectURL = b => { (window.__blobs ??= []).push(b); return make.call(URL, b); }; });
  await page.click("#fgImg");
  await page.waitForFunction(() => window.__blobs?.length);
  const svg = await page.evaluate(() => window.__blobs[0].text());
  assert.match(svg, /wosguide\.org/);
  assert.doesNotMatch(svg, /\bPro\b|Sofia/);
  assert.doesNotMatch(await page.content(), /paid Pro|Pro tier/);
});

test("no colour codes or missing words show in any language", async () => {
  for (const lang of ["en", "es", "tr"]) {
    const page = await openPage("", { "wosguia.v1": { estado: "1532", open: "2024-07-30", perfil: "f2p", stars: { Jessie: 5 }, ej: false, lang } });
    for (const v of await page.$$eval("section[data-v]", l => l.map(s => s.dataset.v))) {
      await go(page, "#" + v);
      assert.doesNotMatch(await page.locator(`section[data-v="${v}"]`).evaluate(e => e.textContent), /#[0-9a-f]{6}\b|undefined|\bNaN\b/, `${lang} ${v}`);
    }
    await go(page, "#gear");
    for (const g of await page.$$eval("[data-gs]", l => l.map(b => b.dataset.gs))) {
      await page.click(`[data-gs="${g}"]`);
      assert.doesNotMatch(await page.locator("#gPanel").evaluate(e => e.textContent), /#[0-9a-f]{6}\b|undefined|\bNaN\b/, `${lang} gear ${g}`);
    }
  }
});
