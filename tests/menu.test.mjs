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
  ally: "svs foundry canyon bear rally stats chat-templates handoff",
  grow: "power heroes tropas gear goal academy",
  spend: "gasto tiendas transfer tools",
};

test("menu order", async () => {
  const { page } = await openPage();
  const got = await page.$$eval(".tabs a", as => as.map(a => [a.dataset.g, a.dataset.v || a.dataset.x]));
  for (const [g, want] of Object.entries(ORDER))
    assert.equal(got.filter(x => x[0] === g).map(x => x[1]).join(" "), want, g);
  assert.equal(got.length, Object.values(ORDER).join(" ").split(" ").length, "no page left out or extra");
});

test("headings open their first page", async () => {
  const { page } = await openPage("#tools");
  for (const [i, v] of ["home", "svs", "power", "gasto"].entries()) {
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
