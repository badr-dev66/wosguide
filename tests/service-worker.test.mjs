// Browser test for the offline cache in sw.js.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startSite } from "./helpers.mjs";

let server, base, browser;
let failing = null; // a path the server answers with a 500, as a broken deploy or host outage would

before(async () => {
  ({ server, base } = await startSite((p, res) => {
    if (p !== failing) return false;
    res.writeHead(500, { "content-type": "text/html" }).end("<title>Server error</title>");
    return true;
  }));
  browser = await chromium.launch();
});

after(async () => { await browser?.close(); server?.close(); });

test("offline visits get the last good page, not a cached server error", async () => {
  const ctx = await browser.newContext();
  await ctx.route(u => !u.href.startsWith(base), r => r.abort()); // no fonts or analytics
  const page = await ctx.newPage();

  // Install the service worker and wait until it controls the page.
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller), "service worker should control the page");

  // A good visit is saved for offline use.
  await page.goto(base + "codes/");
  assert.match(await page.title(), /gift codes/i);

  // The server then fails once while the player is still online.
  failing = "/codes/";
  const bad = await page.goto(base + "codes/");
  assert.equal(bad.status(), 500);
  failing = null;

  // Offline, the player should see the saved gift codes page, not the error.
  await ctx.setOffline(true);
  await page.goto(base + "codes/");
  assert.match(await page.title(), /gift codes/i);
  await ctx.close();
});

test("one visit is enough to open the site and its calculators offline", async () => {
  const ctx = await browser.newContext();
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  const page = await ctx.newPage();
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.goto(base + "#costs");
  await page.reload();
  await page.waitForSelector("#ucBox [data-uct]");
  await ctx.close();
});
