// Design checks: fields share one look, names and options aren't cut off, group titles are readable, snow stays behind the text.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });

async function openPage(hash, { width = 390, lang = "en", mem = [] } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width, height: 844 } });
  await ctx.route(u => !u.href.startsWith(site.base), r => r.abort());
  await ctx.addInitScript(([lang, mem]) => {
    localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "", open: "2026-01-01", perfil: "f2p", stars: {}, ej: false, lang }));
    if (mem.length) localStorage.setItem("wosguia.rosters", JSON.stringify({ cur: 0, list: [{ name: "Test", mode: "atk", leaders: "", march: 1, mem }] }));
  }, [lang, mem]);
  const page = await ctx.newPage();
  await page.goto(site.base + hash);
  await page.waitForTimeout(300);
  return page;
}
const bg = (page, sel) => page.locator(sel).evaluate(e => getComputedStyle(e).backgroundColor);

test("the Alliance stats box looks like the other fields", async () => {
  const page = await openPage("#stats");
  assert.equal(await bg(page, "#stIn"), await bg(page, "body"));
  assert.equal(await page.locator("#stIn").evaluate(e => getComputedStyle(e).borderRadius), "8px");
});

test("long player names wrap in the Foundry and Canyon groups", async () => {
  for (const hash of ["#foundry", "#canyon"]) {
    const page = await openPage(hash, { mem: [{ n: "xXVeryLongPlayerName_ofDoom", h: [] }] });
    const cut = await page.locator(".fgm>div>span").evaluateAll(l => l.map(e => e.scrollWidth > e.clientWidth + 1));
    assert.ok(cut.length, hash + " lists the member");
    assert.ok(!cut.includes(true), hash);
  }
});

test("pack items show their whole name on a phone", async () => {
  for (const lang of ["en", "es", "tr"]) {
    const page = await openPage("#gasto", { lang });
    assert.equal(await page.locator(".pkr select").count(), 4, lang);
    const cut = await page.locator(".pkr select").evaluateAll(l => l.filter(s => { const c = getComputedStyle(s), x = document.createElement("canvas").getContext("2d"); x.font = c.font; return x.measureText(s.selectedOptions[0].text).width > s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - 4; }).map(s => s.selectedOptions[0].text));
    assert.deepEqual(cut, [], lang);
  }
});

test("folded cards have no empty space and are easy to tap", async () => {
  const page = await openPage("#foundry");
  const h = await page.locator("details.tl:not([open]):visible").evaluateAll(l => l.map(e => [e.offsetHeight, e.querySelector("summary").offsetHeight]));
  assert.ok(h.length);
  for (const [card, tap] of h) { assert.ok(card - tap <= 16, `card ${card}, tap ${tap}`); assert.ok(tap >= 44); }
});

test("snow is behind the text, and in front of the picture only on Home", async () => {
  const z = page => page.locator("#snow").evaluate(e => +getComputedStyle(e).zIndex);
  assert.equal(await z(await openPage("#hoy")), -1);
  const home = await openPage("#home");
  const s = await z(home), t = await home.locator(".hfire .in").evaluate(e => +getComputedStyle(e).zIndex);
  assert.ok(s > 0 && t > s);
  const foot = await home.locator("main>p:visible").evaluateAll(l => l.map(e => +getComputedStyle(e).zIndex || 0));
  assert.ok(foot.length && foot.every(f => f > s), "footer text is above the snow: " + foot);
  // the menu bar at the bottom still takes taps on Home, over the page
  const hit = await home.evaluate(() => { scrollTo(0, 900); return !!document.elementFromPoint(innerWidth / 2, innerHeight - 25).closest("#grps"); });
  assert.ok(hit);
});
