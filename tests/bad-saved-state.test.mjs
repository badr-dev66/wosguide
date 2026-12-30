// Broken or old saved values (also from a pasted backup code) must not crash the calculators,
// show NaN, or run HTML.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });

async function openWith(hash, saved, ready) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(s => { localStorage.setItem("wosguia.snow", "0"); localStorage.setItem("wosguia.v1", JSON.stringify({ open: "2026-07-01", ...s })); }, saved);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash);
  await page.waitForSelector(ready, { timeout: 10000 });
  await page.waitForTimeout(200);
  const text = await page.locator(`section[data-v="${hash.slice(1)}"]`).innerText();
  const pwned = await page.evaluate(() => window.__pwned === 1);
  await ctx.close();
  return { errors, text, pwned };
}
const CASES = [
  ["#training", { trn: { t: "<img src=x onerror=window.__pwned=1>" } }, "#trRes .tgc"],
  ["#training", { trn: { t: 13 } }, "#trRes .tgc"],
  ["#training", { trn: { y: "X" } }, "#trRes .tgc"],
  ["#training", { trn: { t: 11, fc: 12 } }, "#trRes .tgc"],
  ["#costs", { uc: { b: { f: -3 } } }, "#ucBox [data-uct]"],
  ["#costs", { uc: { b: { f: "x" } } }, "#ucBox [data-uct]"],
  ["#costs", { uc: { t: "g", g: { f: -2 } } }, "#ucBox [data-uct]"],
  ["#costs", { uc: { m: { v: 1, on: "x", f: "y", to: -9, x: 3 } } }, '#ucBox [data-ucm="1"][aria-pressed="true"]'],
  ["#costs", { uc: { m: { v: 2 }, n: { f: "y", to: {}, x: 3 } } }, '#ucBox [data-ucm="2"][aria-pressed="true"]'],
  ["#costs", { uc: { m: { v: 2 }, n: { f: 900, to: -9, x: { Embassy: ["a"], Furnace: -5 } } } }, '#ucBox [data-ucm="2"][aria-pressed="true"]'],
  ["#costs", { uc: { m: { v: 1, on: [0, 99, null], f: 900, to: {}, x: { 0: ["a", -5] } } } }, '#ucBox [data-ucm="1"][aria-pressed="true"]'],
  ["#costs", { uc: { t: "zz" } }, '#ucBox [data-uct="b"][aria-pressed="true"]'],
  ["#costs", { uc: { t: "h", h: { ef: 2.5, et: "x" } } }, "#ucBox [data-uct]"],
  ["#herocalc", { hc: { g: [[300, 0], [0, 0], [0, 0], [0, 0]] } }, '#hcBox [data-hc="h"]'],
  ["#herocalc", { hc: { g: [[0, 90], [0, 0], [0, 0], [0, 0]] } }, '#hcBox [data-hc="h"]'],
  ["#herocalc", { hc: { g: [1, 2, 3, 4] } }, '#hcBox [data-hc="h"]'],
  ["#herocalc", { hc: { st: 2.5, w: "x" } }, '#hcBox [data-hc="h"]'],
  ["#research", { rs: { c: "x" } }, '#rsBox [data-rs="c"]'],
  ["#research", { rs: { to: "x", f: -4 } }, '#rsBox [data-rs="c"]'],
];
for (const [hash, saved, ready] of CASES) {
  test(`${hash} with ${JSON.stringify(saved)}`, async () => {
    const { errors, text, pwned } = await openWith(hash, saved, ready);
    assert.deepEqual(errors, []);
    assert.equal(pwned, false);
    assert.doesNotMatch(text, /NaN|undefined|Couldn't load/);
  });
}

test("times round to whole minutes", async () => {
  const { text } = await openWith("#training", { trn: { y: "I", t: 1, n: 598 } }, "#trRes .tgc");
  assert.match(text, /Training time\s+2h 0m/);
  assert.doesNotMatch(text, /60m/);
  const one = await openWith("#training", { trn: { y: "I", t: 1, n: 1 } }, "#trRes .tgc");
  assert.match(one.text, /<1m/);
});

test("a save without a spending profile shows F2P, not undefined", async () => {
  const { chromium, startSite } = await import("./helpers.mjs");
  const site = await startSite(), b = await chromium.launch();
  try {
    const ctx = await b.newContext({ serviceWorkers: "block" });
    await ctx.addInitScript(() => localStorage.setItem("wosguia.v1", JSON.stringify({ open: "2026-07-01", estado: "1532" })));
    const p = await ctx.newPage(); await p.goto(site.base + "#home"); await p.waitForSelector("#sum b");
    const t = await p.locator("#sum").innerText();
    assert.doesNotMatch(t, /undefined/); assert.match(t, /F2P/i);
  } finally { await b.close(); site.server.close(); }
});

test("a save without its hero list still shows My plan", async () => {
  const { chromium, startSite } = await import("./helpers.mjs");
  const site = await startSite(), b = await chromium.launch();
  try {
    for (const stars of [undefined, null, "x", [1, 2]]) {
      const ctx = await b.newContext({ serviceWorkers: "block" });
      await ctx.addInitScript(s => localStorage.setItem("wosguia.v1", JSON.stringify({ open: "2026-07-01", estado: "1532", stars: s })), stars);
      const p = await ctx.newPage(), errors = []; p.on("pageerror", e => errors.push(String(e)));
      await p.goto(site.base + "#guia"); await p.waitForTimeout(400);
      assert.ok((await p.locator("#march").innerText()).trim().length > 0, JSON.stringify(stars));
      assert.deepEqual(errors, [], JSON.stringify(stars));
      await ctx.close();
    }
  } finally { await b.close(); site.server.close(); }
});
