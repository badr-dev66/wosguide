// The gift codes live in two files: they must match, and both must say when the list is old.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, startSite } from "./helpers.mjs";

const read = p => readFile(new URL("../" + p, import.meta.url), "utf8");

test("both gift code lists and dates are the same", async () => {
  const main = await read("index.html"), page = await read("codes/index.html");
  const [, list, date] = /const CODES=(\[[^\]]*\]),CODES_CHECKED="([^"]+)"/.exec(main);
  assert.deepEqual([...page.matchAll(/<code>([^<]+)<\/code>/g)].map(m => m[1]), JSON.parse(list));
  assert.deepEqual([...page.matchAll(/data-c="([^"]+)"/g)].map(m => m[1]), JSON.parse(list));
  assert.equal(/<!--CHECKED-->([^<]+)</.exec(page)[1], date);
});

test("the codes page warns after 48 hours", async () => {
  const { server, base } = await startSite(), browser = await chromium.launch();
  try {
    const checked = Date.parse(/<!--CHECKED-->([^<]+)</.exec(await read("codes/index.html"))[1] + "T00:00:00Z");
    for (const [hours, shown] of [[47, false], [49, true]]) {
      const ctx = await browser.newContext({ serviceWorkers: "block" });
      await ctx.route(u => !u.href.startsWith(base), r => r.abort());
      const page = await ctx.newPage();
      await page.clock.setFixedTime(checked + hours * 36e5);
      await page.goto(base + "codes/");
      assert.equal(await page.locator("#old").isVisible(), shown, `${hours} hours`);
      await ctx.close();
    }
  } finally { await browser.close(); server.close(); }
});

test("the codes page hides a code after its last day", async () => {
  const main = await read("index.html"), codes = JSON.parse(/const CODES=(\[[^\]]*\])/.exec(main)[1]);
  const ends = [.../const CODES_END=\{([^}]*)\}/.exec(main)[1].matchAll(/"?(\w+)"?:"([^"]+)"/g)].map(m => [m[1], m[2]]).filter(([c]) => codes.includes(c));
  const onPage = [...(await read("codes/index.html")).matchAll(/<li data-end="([^"]+)"><code>([^<]+)/g)].map(m => [m[2], m[1]]);
  assert.deepEqual(onPage.sort(), [...ends].sort(), "same last days as CODES_END");
  const { server, base } = await startSite(), browser = await chromium.launch();
  try {
    for (const [code, day] of ends) for (const [at, shown] of [[-1000, true], [0, false]]) {
      const page = await browser.newPage({ serviceWorkers: "block" });
      await page.clock.setFixedTime(Date.parse(day) + 864e5 + at);
      await page.goto(base + "codes/");
      assert.equal(await page.locator(`[data-c="${code}"]`).isVisible(), shown, `${code} ${at}`);
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
});
